# cards-api

The thinnest service. It takes a fact that already happened, hides the card number and passes the fact on. Most slots are empty on purpose, and it still has the same four projects. Operation, event and table names are a proposal.

## Diagram

Anatomy of cards-api. The card processor calls one REST endpoint through APISIX. No gRPC caller and no Kafka topic comes in. One command handler in Application works on the aggregate CardTransaction, and there is no query. The service asks OpenBao for a card token, writes the database cards and publishes the topic card.transactions through its outbox. It calls no other service, owns no bucket and has no screen.

Frames: cards-api, one deployable service.

Columns and groups: What comes in, Cards.Api, Cards.Application, Cards.Infrastructure, What it reaches, Cards.Domain, handlers call aggregates.

Strips across the service: mediator and its pipeline, from the chassis, ports, interfaces the core owns.

| Box | Title | Lines |
| --- | --- | --- |
| c1 | Card processor | a system, through APISIX, / REST, JSON, client token |
| c2 | gRPC callers (empty on purpose) | none |
| c3 | Topics it reads (empty on purpose) | none |
| a1 | REST endpoints | POST /transactions / one transaction per request / client card-processor, / role ingest-cards |
| a2 | gRPC service (empty on purpose) | none |
| a3 | Kafka consumers (empty on purpose) | none |
| a5 | Host | settings from environment, / checked at start / health checks, token checks, / telemetry |
| p2 | Command handlers | ReceiveTransaction, asks OpenBao first |
| p3 | Queries (empty on purpose) | none |
| p4 | Event handlers (empty on purpose) | none |
| d1 | Aggregates | CardTransaction, a fact that already happened / stored once, never changed, never refused |
| d2 | Value objects | Money / CardToken, LastFour / MerchantCategory / Country |
| d3 | Domain events | TransactionReceived |
| i1 | EF Core | table transactions / unique index on the processor id |
| iq | Query handlers (empty on purpose) | none |
| i4 | gRPC clients (empty on purpose) | none |
| i5 | Storage and secrets | OpenBao key card-token / no bucket |
| i6 | Screen push (empty on purpose) | none |
| i2 | Inbox, outbox and relay | no inbox, it reads no topic / table outbox / card.transactions, / key card token |
| r1 | Database cards | in cluster records, / no card numbers |
| r3 | Other services (empty on purpose) | none |
| r4 | OpenBao | transit, HMAC only |
| r5 | Open screens (empty on purpose) | none |
| r2 | Topics it writes | card.transactions, / key card token |
| strip1 | mediator and its pipeline, from the chassis |  |
| strip2 | ports, interfaces the core owns |  |

| From | To | Kind |
| --- | --- | --- |
| c1 Card processor | a1 REST endpoints | REST or WebSocket |
| c2 gRPC callers | a2 gRPC service | gRPC, optional or indirect |
| c3 Topics it reads | a3 Kafka consumers | Kafka event, optional or indirect |
| a1 REST endpoints | strip1 mediator and its pipeline, from the chassis | call inside the process |
| a2 gRPC service | strip1 mediator and its pipeline, from the chassis | call inside the process, optional or indirect |
| a3 Kafka consumers | strip1 mediator and its pipeline, from the chassis | call inside the process, optional or indirect |
| strip1 mediator and its pipeline, from the chassis | p2 Command handlers | call inside the process |
| strip1 mediator and its pipeline, from the chassis | p3 Queries | call inside the process, optional or indirect |
| strip1 mediator and its pipeline, from the chassis | p4 Event handlers | call inside the process, optional or indirect |
| p2 Command handlers | strip2 ports, interfaces the core owns | call inside the process |
| p3 Queries | strip2 ports, interfaces the core owns | call inside the process, optional or indirect |
| p4 Event handlers | strip2 ports, interfaces the core owns | call inside the process, optional or indirect |
| strip2 ports, interfaces the core owns | i1 EF Core | call inside the process |
| strip2 ports, interfaces the core owns | iq Query handlers | call inside the process, optional or indirect |
| strip2 ports, interfaces the core owns | i4 gRPC clients | call inside the process, optional or indirect |
| strip2 ports, interfaces the core owns | i5 Storage and secrets | call inside the process |
| strip2 ports, interfaces the core owns | i6 Screen push | call inside the process, optional or indirect |
| i1 EF Core | r1 Database cards | SQL |
| iq Query handlers | r1 Database cards | SQL, optional or indirect |
| i4 gRPC clients | r3 Other services | gRPC, optional or indirect |
| i5 Storage and secrets | r4 OpenBao | files and secrets |
| i6 Screen push | r5 Open screens | REST or WebSocket, optional or indirect |
| p4 Event handlers | d1 Aggregates | call inside the process |
| d3 Domain events | i2 Inbox, outbox and relay | call inside the process |
| i2 Inbox, outbox and relay | r2 Topics it writes | Kafka event |

Legend: lilac bar, comes from the chassis package and is not written again. The dashed frame is one deployable service. Project references point inwards, Api and Infrastructure know Application, Application knows Domain, Domain knows nothing.

#### Must do

- Take every card transaction the processor sends, a purchase, an ATM withdrawal or a cash deposit.
- Replace the card number with a token before anything is stored or published.
- Publish each transaction once, so the ledger books it and the pipeline reads it.

#### Must hold

- POST /transactions answers 202 within 200 ms at the 95th percentile.
- The card number is never stored, logged, traced or published. Only the token and the last four digits remain.
- The same transaction id of the processor is stored once and published once.
- A transaction is never refused for business reasons. The payment already happened at the card network.
- Transactions are accepted while Kafka or the ledger is down. Their events wait in the outbox.
- When OpenBao is silent the processor gets 503 with Retry-After, and nothing is stored.
- The events of one card reach Kafka in the order they were stored.

### Entities

| Entity | Kind | Key fields | Rule |
| --- | --- | --- | --- |
| CardTransaction | aggregate | id, the processor's transaction id, card token with its key version, last four digits, kind purchase, ATM withdrawal or cash deposit, amount as Money, merchant category, country, business time | Stored once and never changed |

### API

> The path is relative to /cards/, the prefix APISIX routes to this service.

| Face | Operation | Asked by | Answer or effect |
| --- | --- | --- | --- |
| REST | POST /transactions with the processor's transaction id, card number, kind, amount, currency, merchant category, country and business time | card processor, client card-processor with role ingest-cards | 202 once stored. 400 for a bad body, 503 when OpenBao is silent. A repeated transaction id gets 202 again and changes nothing |
| Secret | HMAC of the card number with the OpenBao key card-token | ReceiveTransaction | The card token, the same one the ledger computed when it issued the card |
| Event out | transaction.received on card.transactions, key card token | ledger, pipeline | Card token, kind, amount, merchant category, country and business time. No card number |

### ReceiveTransaction, step by step

- 1. The endpoint checks the client token and the role ingest-cards and sends ReceiveTransaction.
- 2. The validator checks the check digit of the card number, a positive amount and the kind.
- 3. A transaction id the database already knows is answered with 202, and nothing else happens.
- 4. The handler asks OpenBao for the token of the card number and keeps the last four digits.
- 5. It saves the transaction with the token and its outbox row, in one transaction. The card number is dropped here.
- 6. The relay publishes transaction.received, and the ledger finds the account by the token.

### Not in this design yet

| Topic | State |
| --- | --- |
| Rotating the card-token key | A new key version gives new tokens, and the ledger could no longer match the cards it issued. No rotation is designed |

### Folders

> One feature, Transactions. Empty slots have no folder.

#### Cards.Api

```text
Endpoints/
  Transactions/
    TransactionsEndpoints.cs
    ReceiveTransactionRequest.cs
Program.cs
```

> The request type is marked so that the chassis never logs its body.

#### Cards.Application

```text
Transactions/
  ReceiveTransaction/
    ReceiveTransactionCommand.cs
    ReceiveTransactionHandler.cs
    ReceiveTransactionValidator.cs
IntegrationEvents/
  TransactionReceivedV1.cs
  TransactionEventMapper.cs
Ports/
  ICardTokens.cs
DependencyInjection.cs
```

> One command, no query and no event handler.

#### Cards.Domain

```text
Transactions/
  CardTransaction.cs
  CardToken.cs
  LastFour.cs
  TransactionKind.cs
  MerchantCategory.cs
  Country.cs
  ICardTransactionRepository.cs
  Events/
    TransactionReceived.cs
Shared/
  Money.cs
```

> The aggregate has no field for the card number, so nothing can save it by accident.

#### Cards.Infrastructure

```text
Persistence/
  CardsDbContext.cs
  Transactions/
    CardTransactionRepository.cs
    CardTransactionConfiguration.cs
  Migrations/
Secrets/
  CardTokens.cs
DependencyInjection.cs
```

> No Queries, Clients, Storage or Push folder.

### Hard spots

#### The card number stops at the door

_My proposal_

The handler turns it into a token before anything is saved, and the aggregate has no field for it. The chassis keeps the request body out of logs and traces.

> Instead of storing it and hiding it later. A number that was never stored cannot leak.

#### OpenBao is silent

_My proposal_

The processor gets 503 with Retry-After, and nothing is stored.

> Instead of keeping the card number in a queue until OpenBao answers, which would store exactly what must not be stored.

#### The same transaction sent twice

_My proposal_

A unique index on the processor's transaction id. A repeat is answered 202 and publishes nothing.

> Instead of an Idempotency-Key header. The processor already has an id for every transaction.

#### A thin service with four projects

_My proposal_

The domain holds one aggregate and almost no rules, and the layout is still the pattern.

> Instead of a shortcut for small services. An agent builds every service the same way, and a reader finds things in the same place.
