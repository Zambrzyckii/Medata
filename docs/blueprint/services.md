# Services

Every part has the same card, so an agent building one module gets a complete brief. Banking cards carry a plain explanation of the business behind them, and the glossary tab collects every term.

### edge-web

_Front doors, Infrastructure, Your call_

**NGINX**

Front door for staff. Ends TLS, sends /{app}/ to each Angular bundle and /api/{app}/ to its backend, and passes WebSocket upgrades through for screen updates. Holds no business logic and passes the Keycloak token through untouched.

- **Receives**
  - HTTPS from browsers
- **Sends**
  - HTTP and WebSocket to the apps and core namespaces
  - /analytics/ to Superset, from phase 8
- **Owns**
  - Routes, one configuration file per app
- **Access**
  - Public. Every backend checks the token itself.
- **Started by**
  - Every browser request
- **Leads to**
  - Nothing on its own

> Your call, both NGINX and running it as a plain Deployment with a configuration written by hand. NGINX Gateway Fabric was my proposal.

Show on map

### edge-api

_Front doors, Infrastructure, Your call_

**Apache APISIX**

Front door for other systems. Checks each client token, limits request rate and size per client and sends each system type to its own API.

- **Receives**
  - Calls and files from other systems
- **Sends**
  - Requests to the four system APIs
- **Owns**
  - Routes and plugins declared in YAML, standalone mode without etcd
- **Access**
  - One OAuth2 client per outside system, client credentials
- **Started by**
  - A system sends data
- **Leads to**
  - The matching system API

> A separate door means a flood from one system cannot slow down staff, and system rules never mix with browser rules.

Show on map

### onboarding-app

_Apps for people, C# + Angular, My proposal_

**Angular app + ASP.NET Core backend**

Know your customer, KYC. Before a bank opens an account it must establish who the customer is, what they do and where their money comes from. The Polish AML act calls these checks financial security measures.

An advisor fills in the customer form with PESEL, name, address, ID document, occupation, declared monthly income and expected monthly turnover, and attaches a scan of the ID. On save the backend asks compliance to screen the name, gets the customer token from OpenBao and stores the customer as account pending, together with an outbox row. The ledger reads the customers event and opens the account and a card. When the accounts event comes back, the customer turns active and the advisor's screen shows the IBAN without a reload.

- **Receives**
  - Forms from advisors
  - Customer lookups by token from the compliance screen, over REST with the analyst's own token
  - Customer lookups from credit-app, over gRPC
  - Topic accounts, account opened or refused
- **Sends**
  - SQL to its own database
  - ID scans to SeaweedFS, under pending/ until the customer is saved
  - Name screening to compliance-app, over gRPC
  - Product reads from products, over gRPC
  - customers topic, through its outbox
  - Screen updates over SignalR
- **Owns**
  - Database onboarding with customers and their status, KYC profiles, document keys, the inbox and the outbox
  - Topic customers, with only the fields the warehouse and the ledger need
- **Access**
  - Role advisor
  - Role aml-analyst, for lookups by token only
  - Service client of credit-app, for customer lookups
  - Kafka user onboarding, writes customers, reads accounts
- **Started by**
  - An advisor saves a customer
- **Leads to**
  - The ledger opens the account, and the pipeline reads the customer within 15 minutes
- **Screens**
  - Sign in, Customer search, Customer and KYC form, Documents, Account status, opening or open

> It assigns the customer number that every other module uses. It is also the only service that can turn a customer token back into a customer, by looking up its own customer_token column. Opening an account is a saga, a chain of local transactions joined by events, so a slow ledger never leaves a saved customer without an account or with a false answer.

Show on map

### credit-app

_Apps for people, C# + Angular, My proposal_

**Angular app + ASP.NET Core backend**

Loans. A credit analyst checks whether a customer can repay, from income, employer and payslips, and decides. After the money is paid out, the bank keeps watching for early signs of trouble, called early warning.

An analyst fills in the loan application with amount, term, income and employer, and attaches payslips. A second person approves the decision, and the application turns approved, payout pending, together with an outbox row. The ledger reads the loans event, opens a loan account and pays the money out, and the accounts event tells credit-app the loan is paid. Early warnings arrive on alerts.credit and appear on open screens without a reload.

- **Receives**
  - Forms from credit analysts
  - Topic alerts.credit
  - Topic accounts, loan paid out or refused
- **Sends**
  - SQL to its own database
  - Payslips to SeaweedFS
  - Customer lookups to onboarding-app, over gRPC
  - Product reads from products, over gRPC
  - loans topic, through its outbox
  - Screen updates over SignalR
- **Owns**
  - Database credit with applications, decisions, early warnings, document keys, the inbox and the outbox
  - Topic loans
- **Access**
  - Roles credit-analyst and credit-approver
  - Kafka user credit, writes loans, reads alerts.credit and accounts
- **Started by**
  - An analyst saves an application
- **Leads to**
  - The loans topic, and a payout once approved
- **Screens**
  - Sign in, Application form, Decision with a second approver, Early warnings with evidence

> The system never decides on a loan by itself. GDPR article 22 gives people the right not to be subject to a decision based only on automated processing that has legal effects for them.

Show on map

### compliance-app

_Apps for people, C# + Angular, My proposal_

**Angular app + ASP.NET Core backend**

Anti-money laundering, AML. A bank must watch for money that comes from crime or funds terrorism and report it to GIIF, the Polish financial intelligence authority. A sanctions list names people and companies nobody may do business with. A PEP is a politically exposed person, who gets closer checks.

AML analysts work through alerts and screening hits. An alert arrives on alerts.aml with its evidence and a customer token, and the backend stores it as a case with the token only, in the same transaction as its inbox row. Open case queues get the new case pushed over SignalR. When an analyst opens the case, the screen asks onboarding-app whose token it is, with the analyst's own token. The analyst closes it with a reason or prepares a report, which a second analyst approves. The backend also screens names against sanctions and PEP lists for onboarding and payment orders.

- **Receives**
  - Screening requests from onboarding-app and payments-api, over gRPC
  - Topics alerts.aml and sanction.lists
- **Sends**
  - SQL to its own database
  - aml.cases topic, with screening hits and case outcomes
  - Screen updates over SignalR
- **Owns**
  - Database compliance with cases, decisions, screening hits, the current lists, the inbox and the outbox
  - Topic aml.cases
- **Access**
  - Roles aml-analyst and aml-approver
  - Service clients of onboarding-app and payments-api, for screening
  - Kafka user compliance, writes aml.cases, reads alerts.aml and sanction.lists
  - Read-only S3 credential for the bucket screening-lists
- **Started by**
  - A new alert or a screening hit
- **Leads to**
  - A case for an analyst
- **Screens**
  - Sign in, Case queue, Case with customer and evidence, Second approval for reports

> Screening runs here because fuzzy name matching needs real names. The backend never calls onboarding, so the two services do not depend on each other in a circle. The screen joins both answers in the browser, which is called UI composition. Case outcomes go back to the warehouse, so you can count how many alerts of each rule were false alarms.

Show on map

### products

_Apps for people, Java + Angular, Your call_

**Spring Boot + the existing Angular web/catalog**

The bank's product catalog. Which accounts, cards and loans exist, with their fees, limits and interest rates. Built by merging category and lab-test into one service with one database, then renaming them to ProductCategory and Product.

- **Receives**
  - Reads from the catalog screen, over REST
  - Edits from product admins
  - Reads from onboarding-app and credit-app, over gRPC
  - The product list, read by the pipeline over gRPC once a night
- **Sends**
  - SQL to its own database
- **Owns**
  - Database products, categories and products joined by a real foreign key
- **Access**
  - Read for every signed-in role, write for product-admin
  - Read for the service clients of onboarding-app, credit-app and the pipeline
- **Started by**
  - An admin edits a product
- **Leads to**
  - The product dictionary in the warehouse, the next night

> It holds no customer data and writes no topic. Backends and the pipeline read it over gRPC, and the same proto file generates the Java server and the C# and Python clients, so one contract works across three languages. The pipeline reads the whole list once a night, so the Java service needs no outbox for now. Spring gRPC 1.0.x supports Spring Boot 4.0.x, which the catalog runs today as 4.0.8. From Spring Boot 4.1 the gRPC starters ship inside Spring Boot itself, and the catalog moves to that line during the merge. Rules use its limits, for example the expected turnover of a student account.

Show on map

### ledger

_The ledger, C# + Angular, Your call_

**ASP.NET Core + Angular back-office screen**

Double-entry bookkeeping. Every movement of money is a journal entry with at least two postings, one taking money from an account and one adding it to another, and they always sum to zero. A balance is never edited. It is the sum of an account's postings.

The single source of truth for money. Holds customer accounts, loan accounts and the bank's internal accounts, books journal entries and issues one card per current account. It opens accounts when a customer is saved and pays loans out when a loan is approved, both from events. Payment orders still ask it over gRPC and wait, because the channel waits for yes or no. Operations staff use its screen to look up accounts, resolve reconciliation breaks and post corrections.

- **Receives**
  - Bookings from payments-api, over gRPC
  - Topics customers and loans, which open accounts and pay loans out
  - Topics card.transactions and clearing.transfers, booked through its inbox
  - Topic alerts.ops, reconciliation breaks
- **Sends**
  - SQL to its own database
  - postings topic, one event per posting, through its outbox
  - accounts topic, account opened, card issued, loan paid out or refused
  - Screen updates over SignalR
- **Owns**
  - Database ledger with accounts, cards, journal entries, postings, the inbox and the outbox. A balance is a view over postings
  - Topics postings and accounts
  - A suspense account for card payments with an unknown card
  - A clearing account for payment orders to other banks
- **Access**
  - Service client of payments-api
  - Roles operations and operations-approver for the screen
  - Kafka user ledger
  - OpenBao key card-token, to issue card tokens
- **Started by**
  - A booking request or an event that asks for money to move
- **Leads to**
  - The postings and accounts topics
- **Screens**
  - Account lookup, Postings of an account, Reconciliation breaks, Correction entry with a second approver

> Entries are append-only. The role ledger_app may insert and read journal tables, never update or delete them, and a separate role ledger_relay may only mark and delete outbox rows. A mistake is fixed by a reversal entry, which Polish banks call storno. Every booking request carries the user who asked for it, so the journal can say who moved the money. A card number is a test BIN, the customer number, the account's sequence for that customer and a Luhn check digit. That rule lives with the shared fixtures, so the simulator pays with the very cards the ledger issued, while the ledger keeps only the token and the last four digits.

Show on map

### payments-api

_APIs for systems, C#, My proposal_

**ASP.NET Core, no screen**

Receives payment orders from the online banking channel, one transfer each, in a JSON shape modelled on ISO 20022 pain.001. Stores the order under its Idempotency-Key, checks the IBAN, asks compliance to screen the recipient's name within 2 seconds, then asks the ledger to book it within 5 seconds, both over gRPC with a deadline. The ledger may refuse when the money is not there.

- **Receives**
  - POST /orders from APISIX, with an Idempotency-Key header
- **Sends**
  - Screening to compliance-app, over gRPC
  - Booking request to the ledger, over gRPC
  - payment.orders topic, through its outbox
- **Owns**
  - Database payments with orders, their status, a unique index on the Idempotency-Key and the outbox
  - Topic payment.orders
- **Access**
  - Client online-banking with role ingest-payments
- **Started by**
  - A customer sends a transfer in online banking
- **Leads to**
  - A journal entry in the ledger

> Synchronous because a payment order is a request the bank may refuse, and the channel waits for yes or no. When screening does not answer in time the order is refused with 503 and Retry-After, never booked unscreened. A call is repeated only when the callee was unreachable, the gRPC status UNAVAILABLE.

Show on map

### cards-api

_APIs for systems, C#, My proposal_

**ASP.NET Core, no screen**

Receives card transactions from the card processor, purchases, ATM withdrawals and cash deposits at deposit machines. Replaces the card number with a token at the door, keeps the last four digits and stores the transaction together with an outbox row. It does not know which account a card belongs to.

- **Receives**
  - POST /transactions from APISIX
- **Sends**
  - card.transactions topic keyed by card token, through its outbox, read by the ledger and the pipeline
- **Owns**
  - Database cards with transactions, card token, merchant category, country and the outbox
  - Topic card.transactions
- **Access**
  - Client card-processor with role ingest-cards
  - OpenBao key card-token only
- **Started by**
  - A customer pays by card
- **Leads to**
  - A journal entry, once the ledger finds the card's account

> An event, not a request, because the payment already happened at the card network. The bank books it, it cannot refuse it here. The ledger issued the card, so the ledger looks up its account, and a card it does not know is booked to a suspense account for operations.

Show on map

### clearing-api

_APIs for systems, C#, My proposal_

**ASP.NET Core, no screen**

Clearing. Transfers between banks are not sent one by one. In Poland the clearing house KIR collects transfers in złoty in its Elixir system and exchanges them in sessions during each business day. After a session each bank receives a file with the transfers for its customers.

Receives the session file, stores it unchanged in SeaweedFS, checks its control totals and stores each transfer as a row together with an outbox row.

- **Receives**
  - POST /sessions/{id} from APISIX, one file per session
- **Sends**
  - The raw file to SeaweedFS
  - clearing.transfers topic, one event per transfer, through its outbox
- **Owns**
  - Database clearing with sessions, control totals, transfers and the outbox
  - Topic clearing.transfers
- **Access**
  - Client clearing-house with role ingest-clearing
- **Started by**
  - A clearing session ends
- **Leads to**
  - Journal entries, and reconciliation in the next rules run

> A file whose totals do not match is refused whole, never booked in part.

Show on map

### external-data-api

_APIs for systems, C#, My proposal_

**ASP.NET Core, no screen**

Receives reference data from outside. Sanctions and PEP lists are stored as files in SeaweedFS and announced on sanction.lists. Exchange rates go to fx.rates.

- **Receives**
  - POST /lists and /rates from APISIX
- **Sends**
  - List files to SeaweedFS
  - fx.rates and sanction.lists topics, through its outbox
- **Owns**
  - Database external with exchange rates, received lists and the outbox
  - Topics fx.rates and sanction.lists
- **Access**
  - One client per provider
- **Started by**
  - A provider publishes new data
- **Leads to**
  - compliance-app reloads its lists, the pipeline updates its rates

> A sanctions list can be far bigger than one event should be. The event carries only the file's key, and compliance fetches the file itself, which is called the claim check pattern. Exchange rates matter because the AML threshold is set in euro, while accounts here are in złoty.

Show on map

### bank-simulator

_APIs for systems, Python, My proposal_

**Python**

Plays every outside system with fictional data for the same fictional customers that onboarding knows. Customers sending transfers, the card processor, clearing sessions with transfers from other banks, sanctions lists with a few planted test names and daily exchange rates. Some customers are scripted to act like money mules or to split cash deposits, so the rules have something to find. It plays compressed business days, so a month of behaviour passes in about an hour, and every event carries its business time.

- **Sends**
  - Calls and files through APISIX
- **Owns**
  - Fictional customers, their cards and behaviour scripts, from the shared fixtures
- **Access**
  - One client per system type
- **Started by**
  - A timer, one compressed business day at a time
- **Leads to**
  - The whole system path

> Needed because there is no real bank. Its first job is one correct business day. It becomes the load test only in the last phase.

Show on map

### Airflow

_Pipeline, Python, Your call_

**Apache Airflow 3**

Runs the pipeline jobs. One consume DAG per records topic runs every 15 minutes, all generated from one topics file. The rules DAG runs once, five minutes after each tick, never twice at the same time, and anonymise runs nightly. Each task runs in a pod of its own, started by the KubernetesExecutor, at most four at once.

- **Receives**
  - Schedules
  - Manual runs from the Airflow screen
- **Sends**
  - Python tasks, one pod each
- **Owns**
  - DAG files in git, consume DAGs generated from topics.yaml
  - Metadata database in the platform cluster, with every run and task
  - A pool presidio with one slot, so only one task at a time loads the language model
- **Access**
  - Role data-engineer for the Airflow screen, signed in through Keycloak
- **Started by**
  - Schedules
- **Leads to**
  - consume, pseudonymise, rules, anonymise

> Airflow jobs are not microservices. They are Python code in one repository, run by one Airflow, while Postgres keeps their runs and history.

Show on map

### consume

_Pipeline, Python, My proposal_

**Python jobs, one DAG per topic**

Reads the events a topic received since the offset it committed last time, with a plain Kafka client and its own commit, and tags every record with source, kind, business time and sensitivity. Commits the new offset only after the warehouse insert succeeded. A small extra job reads the product list from products over gRPC once a night.

- **Topics**
  - customers, loans and aml.cases from the apps
  - postings and accounts from the ledger, postings the busiest
  - payment.orders, card.transactions and clearing.transfers from the system APIs
  - fx.rates as it is, and the product list over gRPC, because they hold no customer data
- **Access**
  - Kafka user pipeline, reads every records topic
  - Service client pipeline, reads the product list
- **Started by**
  - Its schedule, every 15 minutes
- **Leads to**
  - pseudonymise

> A failed run reads the same events again, and the timeline skips event ids it already has. Only the three topics with free text run Presidio. Files such as ID scans never leave the bank records.

Show on map

### pseudonymise

_Pipeline, Python, Your call_

**One shared Python library**

Shared by every consume DAG, so every source gets the same tokens and a customer connects across modules. Replaces customer numbers, account numbers and IBANs with tokens from OpenBao and removes everything else that points at a person.

- **Per kind of data**
  - KYC profiles. The customer number becomes a token, birth date becomes an age band, income and expected turnover stay
  - Accounts. Each account opened adds a row to the bridge table, account token to customer token, and each card issued adds card token to account token
  - Postings. Account numbers become account tokens, amounts, dates and references stay
  - Transfer titles. Free text goes through Microsoft Presidio, because people write names into titles. The first run must prove it catches Polish names
  - Counterparties in other banks. Their IBAN becomes a token with the same key as our accounts
  - Card transactions. The card token stays, merchant category and country stay
  - Screening. Only the flags sanctions hit and PEP stay
- **Access**
  - May ask OpenBao for HMACs, writes the timeline
- **Started by**
  - A consume task
- **Leads to**
  - The customer timeline

> It works in memory. Nothing that names a person is ever written to the warehouse. The bridge table is what puts a posting on an account onto its customer's timeline, and because our own accounts and counterparties share one key, a transfer between two of our customers links both timelines.

Show on map

### Customer timeline

_Pipeline, Data, My proposal_

**Warehouse Postgres, schema timeline**

One timeline per customer token. Every posting, card payment, KYC change, loan application, screening flag and case outcome from every source, ordered by business time. Amounts are summed only from postings. Card, clearing and payment events add details such as merchant category, country and counterparty.

- **Owns**
  - timeline.event, event id, customer token, account token, business time, source, kind posting or notice, amount, counterparty token, reference
  - timeline.account, account token to customer token, and card token to account token
  - timeline.customer, token, age band, segment, declared income, expected turnover, flags
- **Access**
  - Written by pseudonymise, read by the rules and anonymise jobs and data engineers
- **Started by**
  - pseudonymise
- **Leads to**
  - Rules and statistics

> Tokens only. Still personal data under GDPR, so a customer's rows are deleted by token when the bank records are.

Show on map

### rules

_Pipeline, Python, My proposal_

**Python job running SQL rules**

Runs once, five minutes after each consume tick, never twice at the same time. Runs every rule, each one SQL query kept in git, which returns an alert key, the token or reference, and the evidence. A new key becomes an alert, a known key changes nothing. Time windows count in business time, never in the clock of the machine. AML, credit and reconciliation rules share the same mechanics and differ only in the team that gets the alert.

- **Example rules**
  - Turnover does not match the profile. Money coming in this month is more than three times the turnover the customer declared at onboarding. Transactions from systems meet the human form here
  - Structuring. Three or more cash deposits within seven days, each just under the reporting threshold, together above it
  - Money mule. At least 90% of the money that came in leaves within 48 hours, to a counterparty first seen in the last 30 days
  - Fan-in. Ten or more different senders to one account opened less than 90 days ago
  - Early warning. A customer with a loan whose regular salary stopped arriving two months ago
  - Reconciliation break. A clearing transfer older than one 15-minute cycle with no matching posting, or the other way round, matched by reference and amount. The break closes itself when the match arrives
- **Access**
  - Reads the timeline and the product dictionary, writes alerts
- **Started by**
  - Five minutes after each consume tick
- **Leads to**
  - Alerts, published to the team's topic

> Example rules with example thresholds, to be tuned. The alert key is the rule, the token or reference, and the period, so a customer above a threshold all month gets one alert, not one per run. Rules only flag. A person decides, which is how banks run transaction monitoring.

Show on map

### Alerts

_Alerts and statistics, Data, My proposal_

**Warehouse Postgres, schema alerts**

Alerts per customer token, or per reference for reconciliation, with the rule, severity, team, alert key and the evidence records. A unique index on the alert key stops duplicates. The table also works as the outbox. A publish task sends each new alert to its team's topic and marks it published after Kafka confirms.

- **Receives**
  - Inserts from the rules job
- **Sends**
  - alerts.aml for compliance-app
  - alerts.credit for credit-app
  - alerts.ops for the ledger
- **Access**
  - Written by the rules job and its publish task
- **Started by**
  - rules
- **Leads to**
  - The case queue of the right team

> Tokens and references only. The evidence travels with the alert, so the team's service needs nothing else from the warehouse. AML alerts never close themselves, a person closes the case. Reconciliation breaks close when the match arrives.

Show on map

### anonymise

_Alerts and statistics, Python, Your call_

**Python job**

Turns the timeline into statistics. Ages become five-year bands, dates become months, amounts become ranges, and any group smaller than five customers is dropped.

- **Access**
  - Reads the timeline, writes statistics
- **Started by**
  - Nightly
- **Leads to**
  - Statistics

Show on map

### Statistics

_Alerts and statistics, Data, My proposal_

**Warehouse Postgres, schema statistics**

Tables for management questions, such as turnover per product and month, or how many alerts of each rule turned out to be false alarms.

- **Owns**
  - statistics.fact_turnover, fact_alert_outcome
  - statistics.dim_product, dim_date, dim_age_band, dim_segment, dim_rule
- **Access**
  - Read-only for Grafana, and for Superset from phase 8
- **Started by**
  - anonymise
- **Leads to**
  - Grafana dashboards

> Nobody can be singled out.

Show on map

### Superset

_Alerts and statistics, Python, Your call_

**Apache Superset**

Dashboards and free SQL on the statistics for managers, opened through NGINX at /analytics/ and signed in with Keycloak. It comes in phase 8, after Grafana has answered the first questions on the same schema. Its memory is measured before it is added.

- **Receives**
  - Browsers through NGINX
- **Sends**
  - SQL reads on statistics
- **Owns**
  - Saved dashboards, in the platform cluster
- **Access**
  - Roles management and data-engineer
- **Started by**
  - A person opens a dashboard
- **Leads to**
  - Nothing

Show on map

### Kafka

_Platform, Infrastructure, My proposal_

**Apache Kafka on the Strimzi operator, KRaft mode**

An event log. A service appends facts to its own topics, and each reader keeps its own position in them. Unlike a queue, Kafka keeps events after they are read, so the ledger and the pipeline both read the same card transaction, and a reader can go back and read again.

Carries every fact that leaves a service. Records topics hold what the services did, the accounts topic carries the ledger's answers to account requests, and alert topics carry alerts from the pipeline back to the teams. Topics and users are declared in git as KafkaTopic and KafkaUser objects.

- **Receives**
  - Events from each service's outbox relay
  - Alerts from the pipeline's publish task
- **Sends**
  - Events to the ledger, onboarding-app, credit-app, compliance-app and the pipeline
- **Owns**
  - One topic per kind of fact, listed with its partitions in the Platform tab
  - One consumer group per reader, named after it
  - One dead-letter topic per reader, for events that can never be processed
  - Keys chosen per topic, account number for money, customer number for customers and accounts, card token for cards
- **Access**
  - One Kafka user per service, which may write only its own topics and read only the topics it lists
- **Started by**
  - A service commits a change
- **Leads to**
  - Every reader of that topic

> On your laptop it runs as one node that is both broker and controller, so nothing is replicated. Its Java heap must be capped, because the machine has 15 GB of memory. Events in the page cache survive a restart of the Kafka pod but not a crash of the whole machine, and a republish from the outbox covers that.

Show on map

### Keycloak

_Platform, Infrastructure, Your call_

**Identity, OpenID Connect**

Single sign-on for staff and tokens for systems and services.

- **Owns**
  - Realm for the bank, exported to git and imported at start, with one test user per role
  - Public PKCE client per app, audience per backend. The compliance app's token also names onboarding, through an audience mapper, so its screen can ask whose token it is
  - Client per outside system and per provider
  - Service clients for calls between services, and one for the pipeline
  - Roles advisor, credit-analyst, credit-approver, aml-analyst, aml-approver, operations, operations-approver, product-admin, management, data-engineer, platform-admin
- **Access**
  - Admin console for platform-admin only
- **Started by**
  - Every sign-in and token request
- **Leads to**
  - Nothing

> Approver roles back the four-eyes rule. The role aml-approver is a composite role that includes aml-analyst, so an approver can read what they approve. Each backend also checks that the approver is not the person who prepared the item. Services cache their client token and renew it early, so a Keycloak restart does not stop calls between them.

Show on map

### OpenBao

_Platform, Infrastructure, Your call_

**Secrets**

Gives each service a database password that it rotates every day, and computes tokens with keys that never leave it. Unseals itself at start with a static key.

- **Owns**
  - Kubernetes auth method
  - KV store for static secrets
  - Database engine with one static role per service, its password rotated every 24 hours
  - Transit keys customer-token, account-token and card-token, HMAC only, not exportable, each token stored with its key version
  - Static seal, a 32-byte key in a Kubernetes Secret
- **Access**
  - Each service account reads only its own paths
  - pseudonymise may use all three keys, onboarding-app only customer-token, cards-api and the ledger only card-token
- **Started by**
  - Pod start, a password rotation, a saved customer, a card, a consume task
- **Leads to**
  - Nothing

> With the key in a Kubernetes Secret, anyone who can read Secrets can unseal OpenBao. That is acceptable on a laptop and nowhere else.

Show on map

### PostgreSQL

_Platform, Infrastructure, Your call_

**CloudNativePG operator**

Three clusters. records holds one database per service, warehouse holds the schemas timeline, alerts and statistics, and platform holds Keycloak, Airflow and Superset.

- **Owns**
  - Cluster records, one database per service, each with its own roles
  - Cluster warehouse, timeline, alerts, statistics
  - Cluster platform, keycloak, airflow, superset
- **Access**
  - One application role per service, its password rotated by OpenBao
  - One migration role per service, used by a Kubernetes Job before each deployment
- **Started by**
  - Every service
- **Leads to**
  - Nothing

> One cluster may hold many databases, but each database has exactly one owning service. A restart of records stops every service at once, which is why readers pause on outages instead of giving up.

Show on map

### SeaweedFS

_Platform, Infrastructure, Your call_

**Object storage, S3 API**

Holds files only. ID scans, payslips, raw clearing files and sanctions lists. Every file has a row in Postgres or an event pointing to it. Uploads go under pending/ and move when their row is saved, and a nightly sweep removes what never got one. No job of the pipeline reads them.

- **Owns**
  - Buckets documents-onboarding, documents-credit, clearing-files, screening-lists
  - Bucket airflow-logs, for the task logs of the pipeline
- **Access**
  - S3 credentials per bucket. compliance-app may only read screening-lists, which external-data-api writes. The pipeline reaches airflow-logs only
- **Started by**
  - An upload
- **Leads to**
  - Nothing

Show on map

### Redis

_Platform, Infrastructure, Your call_

**Backplane for SignalR**

A backplane. A browser holds its WebSocket to one replica of a backend, while a change may happen in another replica. The backplane passes a push from the replica that made the change to all of them.

Carries pushes between the replicas of a backend, through publish and subscribe. It stores nothing, and a push that nobody hears is gone.

- **Receives**
  - Pushes from the replica that committed a change
- **Sends**
  - The same push to every replica of that app
- **Owns**
  - Nothing. No volume, no keys and no cache
- **Access**
  - The four backends with a hub, onboarding-app, credit-app, compliance-app and ledger, each under its own channel prefix
  - One password from OpenBao, mounted through External Secrets
- **Started by**
  - A push after a commit
- **Leads to**
  - Hubs send to their browsers

> Redis carries pushes only. The sheet Push to screens in the Deep dives tab holds the whole design.

### Telemetry

_Platform, Infrastructure, Your call_

**OpenTelemetry, Prometheus, Grafana, later Tempo and Loki**

One place for metrics, traces and logs from every part, plus dashboards and alerts. Prometheus and Grafana come first, Tempo when the first alert exists and Loki in hardening, because memory is short.

- **Receives**
  - OTLP from every service and Airflow
  - Consumer lag from Strimzi's Kafka Exporter, Postgres and SeaweedFS metrics, scraped by Prometheus
- **Owns**
  - Collector config with an allowlist of span attributes and no request bodies
  - Prometheus rules, Grafana dashboards
  - A few days of traces and logs, never longer
- **Access**
  - Grafana sign-in through Keycloak
- **Started by**
  - Everything
- **Leads to**
  - Alerts for the platform team

> Every event carries the business time it happened, so each stage reports how old the events it handles are. The oldest unpublished outbox row and the consumer lag show whether the loop keeps up.

Show on map

### gateway, discovery, config

_Retiring, Java, Proposed to retire_

**Spring Cloud Gateway, Eureka, Config Server**

The lab 4 to 7 infrastructure. Kubernetes and the two front doors already do each of their jobs.

- **Owns**
  - Routing moves to NGINX and APISIX
  - Discovery becomes Kubernetes Service DNS
  - Configuration becomes ConfigMaps plus OpenBao

> The tags lab-6 and lab-7 keep them runnable for presentations.
