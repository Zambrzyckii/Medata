# Flows

Eight journeys through the system, drawn as sequence diagrams. Read each one top to bottom. The list underneath says what keeps the journey safe when something fails.

## An advisor onboards a customer

The start of every customer. The name is screened while the advisor waits, then the account opens as a saga, two local transactions joined by events, and the screen updates when it is done.

Participants: Advisor, onboarding, compliance, OpenBao, SeaweedFS, Kafka, ledger.

1. Advisor calls onboarding: POST customer + KYC form
2. onboarding does this by itself: role advisor, form valid
3. onboarding calls compliance: gRPC, screen name and birth date
4. compliance answers onboarding: no hit
5. onboarding calls OpenBao: HMAC of customer number
6. OpenBao answers onboarding: customer_token
7. onboarding calls SeaweedFS: PUT ID scan under pending/
8. onboarding does this by itself: INSERT customer, account pending, outbox row
9. onboarding answers Advisor: 202 Accepted, account opening
10. onboarding sends, without waiting, Kafka: customers event, by the outbox relay
11. Kafka sends, without waiting, ledger: ledger reads customers
12. ledger does this by itself: inbox, open account, issue card, outbox row
13. ledger sends, without waiting, Kafka: accounts event, account opened
14. Kafka sends, without waiting, onboarding: onboarding reads accounts
15. onboarding does this by itself: customer active, IBAN stored, scan moved out of pending/
16. onboarding answers Advisor: SignalR push, account open

### What must hold

- The name is screened before any account exists, so a sanctioned person never gets one.
- A screening hit stops the onboarding and opens a case in compliance instead.
- The advisor gets 202 and the truth, account opening, never a 201 that a later timeout could turn into a lie.
- Each step is one local transaction with its outbox row, and each reader has an inbox, so a crash anywhere resumes the saga instead of breaking it.
- If the ledger refuses, the accounts event says so and onboarding marks the customer refused, which is the saga's compensating step.
- The ID scan waits under pending/ until its customer is saved, and a nightly sweep removes scans that never got one.

## A transfer is booked

A fictional customer sends a transfer in online banking, played by bank-simulator. This is a request the bank may refuse, so every step waits for an answer, each within its own time limit.

Participants: Online banking, APISIX, payments-api, compliance, ledger, ledger DB, Kafka.

1. Online banking calls APISIX: POST /orders, Idempotency-Key
2. APISIX does this by itself: client token, rate limit
3. APISIX calls payments-api: forward
4. payments-api does this by itself: INSERT order, key unique, IBAN checksum valid
5. payments-api calls compliance: gRPC, screen recipient name, 2 s
6. compliance answers payments-api: no hit
7. payments-api calls ledger: gRPC, book entry, same key, 5 s
8. ledger calls ledger DB: lock account, check balance
9. ledger calls ledger DB: INSERT entry, 2 postings, outbox row
10. ledger answers payments-api: 201, entry id
11. payments-api answers Online banking: accepted
12. ledger sends, without waiting, Kafka: postings events, one per posting

### What must hold

- An order retried with the same Idempotency-Key gets the first answer, because the key has a unique index in payments-api and in the ledger.
- Each gRPC call carries a deadline. When screening does not answer within 2 seconds the order is refused with 503 and Retry-After, never booked unscreened.
- The account row is locked while the balance is checked, so two orders at once cannot spend the same money.
- When the money is not there the order is refused, not queued.
- The two postings sum to zero, and the database refuses an entry that does not.
- The entry and its outbox row are one transaction, so the pipeline sees every booked posting.

## A clearing session arrives

Transfers from other banks arrive as one file per session. They already happened, so the bank must book them all, exactly once.

Participants: Clearing house, APISIX, clearing-api, SeaweedFS, Kafka, ledger.

1. Clearing house calls APISIX: POST session file
2. APISIX calls clearing-api: forward
3. clearing-api calls SeaweedFS: PUT raw file
4. clearing-api does this by itself: sum and count match the control totals
5. clearing-api does this by itself: INSERT transfers + outbox, one transaction
6. clearing-api answers Clearing house: 202 Accepted
7. clearing-api sends, without waiting, Kafka: clearing.transfers, one event per transfer
8. Kafka sends, without waiting, ledger: ledger reads the next events
9. ledger does this by itself: inbox knows the id? skip, else book
10. ledger does this by itself: commit the offset after booking

### What must hold

- Transfers and their outbox rows are written in one transaction, so no transfer is stored without its event.
- The ledger remembers every event id in an inbox, so an event read twice books once.
- The ledger commits its offset only after booking. After a crash it reads the same events again, and the inbox makes that safe.
- A transfer that can never be booked goes to the ledger's dead-letter topic, so one bad transfer does not stop the others. An outage only pauses the reader.
- A file whose totals do not match is refused whole, never booked in part.

## Airflow reads a topic and pseudonymises

Every 15 minutes the postings DAG takes the new events and turns them into timeline rows. Every other topic has its own DAG, generated from the same topics file.

Participants: Airflow scheduler, Python task, Kafka, OpenBao, Warehouse.

1. Airflow scheduler does this by itself: every 15 minutes, DAG consume-postings
2. Airflow scheduler calls Python task: run task
3. Python task calls Kafka: poll from the committed offset
4. Kafka answers Python task: new events
5. Python task does this by itself: Presidio cleans transfer titles, pool of one
6. Python task calls OpenBao: HMAC batch of accounts
7. OpenBao answers Python task: tokens
8. Python task calls Warehouse: INSERT timeline rows, skip known ids
9. Python task calls Kafka: commit offset
10. Python task answers Airflow scheduler: success
11. Airflow scheduler does this by itself: rules run five minutes after the tick

### What must hold

- The offset is committed only after the insert, so a failed run reads the same events again.
- Each event id is unique in the timeline, so an event read twice is stored once.
- No name, PESEL, IBAN or card number is ever written to the warehouse. Pseudonymisation happens in memory before the insert.
- Only one task at a time loads the Polish language model, through a pool with one slot.
- Amounts land only as postings, while card, clearing and payment events add details, so no money is counted twice.
- Each topic has its own DAG, so a broken card stream never stops the postings.

## An alert reaches the analyst

Transactions from systems and what the customer declared at onboarding meet in the timeline. A rule finds the mismatch, and the analyst's screen shows it with its evidence as soon as compliance stores the case.

Participants: Airflow task, Warehouse, Kafka, compliance, Analyst, onboarding.

1. Airflow task calls Warehouse: run each rule query
2. Warehouse answers Airflow task: alert keys, tokens, evidence
3. Airflow task calls Warehouse: INSERT new alert keys only
4. Airflow task sends, without waiting, Kafka: alerts.aml, with the evidence
5. Airflow task calls Warehouse: mark published after Kafka confirms
6. Kafka sends, without waiting, compliance: compliance reads alerts.aml
7. compliance does this by itself: case stored with the token, inbox row
8. compliance answers Analyst: SignalR push, new case
9. Analyst calls compliance: open case
10. compliance answers Analyst: evidence and token
11. Analyst calls onboarding: GET customer by token, analyst's token
12. onboarding answers Analyst: customer number, name
13. Analyst does this by itself: 48 000 zł this month, declared 4 000 zł

### What must hold

- The alert carries its evidence, so compliance needs nothing else from the warehouse.
- A rule that fires every run makes one alert, because the alert key has a unique index.
- The case is stored with the token only, so an onboarding restart cannot push alerts onto the dead-letter topic.
- Only onboarding can turn the token back into a customer. It answers the analyst's screen, so the two backends never call each other in a circle.
- An alert is marked published only after Kafka confirms. A crash in between sends it twice, and compliance skips an alert id it already has.
- Closing a case with a report needs a second analyst, the four-eyes rule.
- The case outcome goes back on aml.cases, so false alarms per rule can be counted and the rule tuned.

## Reconciliation finds a break

The same rules job compares what the clearing file said with what the ledger booked. A difference becomes an alert for operations, not for compliance.

Participants: Airflow task, Warehouse, Kafka, ledger, Operations.

1. Airflow task calls Warehouse: rule recon-clearing
2. Warehouse does this by itself: clearing rows older than one cycle, left join postings
3. Warehouse answers Airflow task: 1 transfer without an entry
4. Airflow task calls Warehouse: INSERT alert, key by reference
5. Airflow task sends, without waiting, Kafka: alerts.ops
6. Kafka sends, without waiting, ledger: ledger reads alerts.ops
7. ledger does this by itself: break stored, pushed to open screens
8. Operations calls ledger: open breaks
9. ledger answers Operations: break with evidence
10. Operations calls ledger: post correction entry
11. ledger does this by itself: waits for a second person to approve

### What must hold

- Reconciliation works on references and amounts, so it runs on pseudonymised data like any other rule.
- Only transfers older than one 15-minute cycle count, so a posting that lands in the next batch never raises a false break.
- Idempotency stops double bookings at the door, reconciliation catches what still went wrong. Banks rely on both.
- A correction is a new entry, never an edit of an old one.
- The break closes itself when a later run finds both sides matching.

## A reader meets a failure

The ledger reads card transactions through its inbox. One kind of failure goes away by itself, the other never will, and the reader must tell them apart.

Participants: Kafka, ledger reader, ledger DB, Grafana, Operations.

1. Kafka sends, without waiting, ledger reader: card.transactions event
2. ledger reader calls ledger DB: INSERT inbox row and entry
3. ledger DB answers ledger reader: connection refused, records restarting
4. ledger reader does this by itself: outage, pause, back off, readiness red
5. ledger reader calls ledger DB: retry after the backoff
6. ledger DB answers ledger reader: committed
7. ledger reader does this by itself: commit offset, resume
8. Kafka sends, without waiting, ledger reader: next event, card token unknown
9. ledger reader does this by itself: booked to the suspense account
10. Kafka sends, without waiting, ledger reader: event that fails validation
11. ledger reader sends, without waiting, Kafka: dlt.ledger, with the reason
12. Grafana calls Operations: alert, one event on dlt.ledger
13. Operations calls ledger reader: redrive after the fix

### What must hold

- An outage pauses the reader, so nothing is skipped and the order of each account's events holds.
- Only an event that can never work goes to the dead-letter topic.
- A card the ledger does not know is still booked, to a suspense account that operations clears.
- Grafana raises an alert on the first event in a dead-letter topic, and the redrive command sends it back once the cause is fixed.

## A pod gets its database password

No service keeps a password in git or in an image. Each service has one database role, and OpenBao rotates its password every day.

Participants: API pod, External Secrets, OpenBao, Kubernetes API, Postgres.

1. OpenBao does this by itself: unsealed at start with the static key
2. External Secrets calls OpenBao: log in, service account
3. OpenBao calls Kubernetes API: TokenReview
4. Kubernetes API answers OpenBao: valid, namespace ingest
5. External Secrets calls OpenBao: read static role credentials
6. OpenBao answers External Secrets: username, current password
7. External Secrets calls Kubernetes API: update Secret
8. API pod does this by itself: Secret mounted as a file
9. API pod calls Postgres: connect with the file's password
10. OpenBao calls Postgres: ALTER ROLE, new password, every 24 hours
11. API pod does this by itself: password provider rereads the file every minute

### What must hold

- No password sits in git, in compose files or in an image.
- A leaked database password stops working within a day.
- A pod picks up a new password without a restart, because Npgsql's periodic password provider reads the file again.
- Each pod reads only the secrets of its own service account.
- A laptop restart needs nobody to type unseal keys. Anyone who can read Kubernetes Secrets could unseal OpenBao, which is acceptable only on a laptop.
