# ledger

The first service drawn on the pattern. Operation, event and table names are a proposal. Once you approve them, they are the names an agent must use.

## Diagram

Anatomy of the ledger. Operations staff call its REST endpoints, payments-api calls BookOrder over gRPC, and five Kafka topics are read. Seven command handlers and six event handlers in Application and four query handlers in Infrastructure work on the aggregates Account with its Card, JournalEntry, Correction and Break. The service writes the database ledger, publishes the topics postings and accounts through its outbox, uses the OpenBao key card-token and pushes breaks to the ledger screen. It calls no other service.

Frames: ledger, one deployable service.

Columns and groups: What comes in, Ledger.Api, Ledger.Application, Ledger.Infrastructure, What it reaches, Ledger.Domain, handlers call aggregates.

Strips across the service: mediator and its pipeline, from the chassis, ports, interfaces the core owns.

| Box | Title | Lines |
| --- | --- | --- |
| c1 | Operations staff | browser, through NGINX / REST and JSON |
| c2 | payments-api | gRPC, deadline 5 s, / its service client token |
| c3 | Topics it reads | customers, loans / card.transactions / clearing.transfers / alerts.ops |
| a1 | REST endpoints | GET /accounts/{number} / GET /accounts/{number}/postings / GET /breaks / GET and POST /corrections / POST .../approval, .../rejection / operations, operations-approver |
| a2 | gRPC service | LedgerService / BookOrder / called by payments-api only |
| a3 | Kafka consumers | customers / loans / card.transactions / clearing.transfers / alerts.ops / consumer group ledger |
| a5 | Host | settings from environment, / checked at start / health checks, token checks, / telemetry |
| p2 | Command handlers | OpenAccount, ForgetCustomer / BookOrder, may refuse / BookReceived, never refuses / PayOutLoan / PostCorrection, ApproveCorrection / RejectCorrection, RecordBreak |
| p3 | Queries | GetAccount / ListPostings / ListBreaks / ListCorrections |
| p4 | Event handlers | customer.registered, customer.erased / loan.approved / transaction.received / transfer.received / alert.raised / each one sends one command |
| d1 | Aggregates | Account with its Card, one card per current account / JournalEntry with its Postings, which sum to zero / Correction, with an author and a different approver / Break, a reconciliation difference with a status |
| d2 | Value objects | Money, Iban / AccountNumber / CardToken / IdempotencyKey |
| d3 | Domain events | AccountOpened / CardIssued, EntryBooked / AccountRefused / PayoutCompleted / PayoutRefused |
| i1 | EF Core | accounts, cards / journal_entries, postings / corrections, breaks / journal is insert and read only |
| iq | Query handlers | four, on LedgerDbContext / balance comes from the view |
| i4 | gRPC clients (empty on purpose) | none |
| i5 | Storage and secrets | OpenBao key card-token / no bucket |
| i6 | Screen push | LedgerHub, break raised |
| i2 | Inbox, outbox and relay | table inbox, keyed by event id / table outbox, role ledger_relay / postings, one per posting / accounts, the saga answers |
| r1 | Database ledger | in cluster records, / balance is a view |
| r3 | Other services (empty on purpose) | none |
| r4 | OpenBao | transit, HMAC only |
| r5 | Ledger screen | over a WebSocket |
| r2 | Topics it writes | postings, key account / accounts, key customer |
| strip1 | mediator and its pipeline, from the chassis |  |
| strip2 | ports, interfaces the core owns |  |

| From | To | Kind |
| --- | --- | --- |
| c1 Operations staff | a1 REST endpoints | REST or WebSocket |
| c2 payments-api | a2 gRPC service | gRPC |
| c3 Topics it reads | a3 Kafka consumers | Kafka event |
| a1 REST endpoints | strip1 mediator and its pipeline, from the chassis | call inside the process |
| a2 gRPC service | strip1 mediator and its pipeline, from the chassis | call inside the process |
| a3 Kafka consumers | strip1 mediator and its pipeline, from the chassis | call inside the process |
| strip1 mediator and its pipeline, from the chassis | p2 Command handlers | call inside the process |
| strip1 mediator and its pipeline, from the chassis | p3 Queries | call inside the process |
| strip1 mediator and its pipeline, from the chassis | p4 Event handlers | call inside the process |
| p2 Command handlers | strip2 ports, interfaces the core owns | call inside the process |
| p3 Queries | strip2 ports, interfaces the core owns | call inside the process |
| p4 Event handlers | strip2 ports, interfaces the core owns | call inside the process |
| strip2 ports, interfaces the core owns | i1 EF Core | call inside the process |
| strip2 ports, interfaces the core owns | iq Query handlers | call inside the process |
| strip2 ports, interfaces the core owns | i4 gRPC clients | call inside the process, optional or indirect |
| strip2 ports, interfaces the core owns | i5 Storage and secrets | call inside the process |
| strip2 ports, interfaces the core owns | i6 Screen push | call inside the process |
| i1 EF Core | r1 Database ledger | SQL |
| iq Query handlers | r1 Database ledger | SQL |
| i4 gRPC clients | r3 Other services | gRPC, optional or indirect |
| i5 Storage and secrets | r4 OpenBao | files and secrets |
| i6 Screen push | r5 Ledger screen | REST or WebSocket |
| p4 Event handlers | d1 Aggregates | call inside the process |
| d3 Domain events | i2 Inbox, outbox and relay | call inside the process |
| i2 Inbox, outbox and relay | r2 Topics it writes | Kafka event |

Legend: lilac bar, comes from the chassis package and is not written again. The dashed frame is one deployable service. Project references point inwards, Api and Infrastructure know Application, Application knows Domain, Domain knows nothing.

#### Must do

- Open a current account and issue its card when a customer is registered.
- Book a payment order while payments-api waits, or refuse it.
- Book every card transaction and clearing transfer it reads, once.
- Open a loan account and pay the loan out when a loan is approved.
- Show accounts, postings and reconciliation breaks to operations, and take corrections that a second person approves or rejects.
- Forget a customer when onboarding says the customer was erased.

#### Must hold

- BookOrder answers within 200 ms at the 95th percentile, well inside the 5 second deadline of its caller.
- The postings of an entry always sum to zero. The database refuses an entry that does not.
- A payment order never takes a customer account below zero. Card and clearing facts are always booked, because that money already moved.
- The same Idempotency-Key or the same event id books once, however often it arrives.
- Journal rows are never updated or deleted. A mistake is fixed by a reversal entry.
- A customer gets one current account, however many customers events arrive for them.
- An account opens within 5 seconds of its customers event while Kafka is up.
- Two replicas book in parallel. Each booking topic has two partitions, and the events of one card or one account stay in one of them.
- Every entry names the user or the system that asked for it.
- A correction never waits for ever. An approver approves it, or rejects it with a reason. The two cannot both succeed, and the second one is refused because the correction does not wait any more.

### Entities

| Entity | Kind | Key fields | Rule |
| --- | --- | --- | --- |
| Account | aggregate | number, IBAN, kind current, loan, suspense, clearing or other internal, currency, owner's customer number, status | One current account per customer, never deleted. One suspense and one clearing account for the bank |
| Card | entity inside Account | card token, last four digits | One per current account. The full number is never stored |
| JournalEntry | aggregate | id, idempotency key, business time, reference, requested by | At least two postings that sum to zero, never changed once saved |
| Posting | entity inside JournalEntry | account number, amount as Money, debit or credit | Exists only inside its entry |
| Correction | aggregate | debit account, credit account, amount, reason, the entry it reverses if any, the break it settles if any, author, approver, status, and who rejected it and why if rejected | Waiting, then Booked or Rejected. Booked only after a different person approves it. A rejected one is never booked and never changed |
| Break | aggregate | alert key, reference, evidence, status | Closes by itself when the booking it waits for arrives, or when the correction that settles it is booked. It stays open when that correction is rejected |
| Balance | database view, not an entity | account number, sum of its postings | Never stored, never edited |

### API

> REST paths are relative to /api/ledger/, the prefix NGINX routes to this service. Event types that other services write are proposals until their own sheets are drawn.

| Face | Operation | Asked by | Answer or effect |
| --- | --- | --- | --- |
| gRPC | BookOrder, with idempotency key, debit account, credit account, amount, reference and requested by | payments-api | The entry id, or FAILED_PRECONDITION with the reason, insufficient funds or unknown account. A creditor IBAN of another bank is credited to the clearing account |
| REST | GET /accounts/{number} | ledger screen | The account with its balance |
| REST | GET /accounts/{number}/postings | ledger screen | Its postings, newest first, paged with a cursor |
| REST | GET /breaks | ledger screen | Open reconciliation breaks with their evidence |
| REST | GET /corrections | ledger screen | Corrections with their status, so an approver finds the waiting ones |
| REST | POST /corrections | role operations | A correction that waits for approval |
| REST | POST /corrections/{id}/approval | role operations-approver, not the author | The correction is booked as a journal entry |
| REST | POST /corrections/{id}/rejection with a reason | role operations-approver, not the author | The correction turns Rejected and is never booked. A break it was to settle stays open. Nothing is published |
| Event in | customer.registered on customers | onboarding-app | A current account is opened and its card issued, once per customer, or refused for a minor or an unknown currency. customer.updated is skipped |
| Event in | customer.erased on customers | onboarding-app | The customer number is cleared from that customer's accounts. The journal stays |
| Event in | loan.approved on loans | credit-app | A loan account is opened and the money paid out, or the payout is refused |
| Event in | transaction.received on card.transactions | cards-api | Entry booked. An unknown card is booked to the suspense account |
| Event in | transfer.received on clearing.transfers | clearing-api | Entry booked. An unknown account is booked to the suspense account |
| Event in | alert.raised on alerts.ops | rules job | Break stored and pushed to open screens |
| Event out | posting.booked on postings, key account number | pipeline | One event per posting |
| Event out | account.opened, account.refused, card.issued, payout.completed and payout.refused on accounts, key customer number | onboarding-app, credit-app, pipeline | The answer to an account or a payout request |
| Push | break raised, on LedgerHub | open ledger screens | The id of the break |

### Folders

> Four features, Accounts, Journal, Corrections and Breaks. A command folder holds its command, its handler, its validator and the event handlers that send it. A query folder holds the query and its result shape.

#### Ledger.Api

```text
Endpoints/
  Accounts/
    AccountsEndpoints.cs
  Breaks/
    BreaksEndpoints.cs
  Corrections/
    CorrectionsEndpoints.cs
    PostCorrectionRequest.cs
    RejectCorrectionRequest.cs
Grpc/
  LedgerGrpcService.cs
Consumers/
  CustomersConsumer.cs
  LoansConsumer.cs
  CardTransactionsConsumer.cs
  ClearingTransfersConsumer.cs
  OpsAlertsConsumer.cs
Hubs/
  LedgerHub.cs
Program.cs
```

> The postings of an account are served by AccountsEndpoints.

#### Ledger.Application

```text
Accounts/
  OpenAccount/
    OpenAccountCommand.cs
    OpenAccountHandler.cs
    OpenAccountValidator.cs
    CustomerRegisteredHandler.cs
  ForgetCustomer/
  GetAccount/
Journal/
  BookOrder/
  BookReceived/
  PayOutLoan/
  ListPostings/
Corrections/
  PostCorrection/
  ApproveCorrection/
  RejectCorrection/
  ListCorrections/
Breaks/
  RecordBreak/
  ListBreaks/
IntegrationEvents/
Ports/
  ICardTokens.cs
  ILedgerNotifier.cs
DependencyInjection.cs
```

> OpenAccount is written out, and every other command folder has the same files. GetAccount and the three List folders are queries.

#### Ledger.Domain

```text
Accounts/
  Account.cs
  Card.cs
  AccountNumber.cs
  CardToken.cs
  Iban.cs
  IAccountRepository.cs
  AccountErrors.cs
  Events/
Journal/
  JournalEntry.cs
  Posting.cs
  IdempotencyKey.cs
  IJournalRepository.cs
  JournalErrors.cs
  Events/
Corrections/
  Correction.cs
  ICorrectionRepository.cs
  CorrectionErrors.cs
Breaks/
  Break.cs
  IBreakRepository.cs
Shared/
  Money.cs
```

> Events of Accounts are AccountOpened, AccountRefused and CardIssued. Events of Journal are EntryBooked, PayoutCompleted and PayoutRefused.

#### Ledger.Infrastructure

```text
Persistence/
  LedgerDbContext.cs
  Accounts/
    AccountRepository.cs
    AccountConfiguration.cs
    CardConfiguration.cs
  Journal/
    JournalRepository.cs
    JournalEntryConfiguration.cs
    PostingConfiguration.cs
  Corrections/
    CorrectionRepository.cs
    CorrectionConfiguration.cs
  Breaks/
    BreakRepository.cs
    BreakConfiguration.cs
  Migrations/
Queries/
  Accounts/
    GetAccount/
      GetAccountHandler.cs
  Journal/
    ListPostings/
      ListPostingsHandler.cs
  Corrections/
    ListCorrections/
      ListCorrectionsHandler.cs
  Breaks/
    ListBreaks/
      ListBreaksHandler.cs
Secrets/
  CardTokens.cs
Push/
  LedgerNotifier.cs
DependencyInjection.cs
```

> No Clients and no Storage folder, because the ledger calls no service and owns no bucket.

### Hard spots

#### Two orders spend the same money

_My proposal_

BookOrder locks the row of the debit account, checks the balance and inserts the entry in one transaction.

> Instead of an optimistic version check, which turns every clash into a retry for the caller.

#### A balance nobody may edit

_My proposal_

The balance is a view that sums postings. If the sum gets slow, a snapshot table with the last posting id is added later.

> Instead of a balance column, which would need an update next to an insert-only journal.

#### Booking in order on two replicas

_My proposal_

The booking topics are keyed by card token and by account number, so the events of one card or one account stay in order in one partition. The row lock on the account settles a clash between partitions.

> Instead of a lock service shared by the replicas.

#### A card or an account the ledger does not know

_My proposal_

The fact is booked to the suspense account, and operations clears it. Only an event that fails validation goes to dlt.ledger.

> Instead of the dead-letter topic for both, because the money did move.

#### A command that needs two aggregates

_My proposal_

PayOutLoan opens the loan account and books the payout entry in one transaction, and BookOrder reads the balance of an account before it inserts an entry. Both aggregates live in the same database, so one transaction covers them.

> Instead of two commands joined by an event, which could leave a loan account without its money.

#### An order to another bank

_Your call_

BookOrder credits the internal clearing account when the creditor IBAN carries another bank's code. The ledger knows its own bank code from a setting.

> Instead of refusing the order as unknown account. No outgoing clearing file is built, so the money stays on the clearing account.

#### A payout nobody can receive

_My proposal_

The payout is refused with payout.refused when the customer has no open current account, and credit-app marks the loan.

> Instead of waiting for an account that may never open.

#### When the ledger refuses an account

_Your call_

In two cases. The customer is under 18 on the business day of the event, or the account currency is one the ledger keeps no books for. PLN is the only one at the start, taken from a setting. account.refused carries the reason.

> Instead of a branch nobody can reach. Onboarding checks neither rule, so both cases really travel through the saga.

#### A correction the approver does not accept

_Your call_

RejectCorrection stores who rejected it and why, and the correction ends as Rejected. It is never booked, and a break it was to settle stays open. The author enters a new correction.

> Instead of a correction that waits for ever, or of one that is deleted, which would lose who proposed what. A correction cannot be edited, so nothing goes back to a draft.
