# payments-api

The first service that calls others. It has no screen and reads no topic, so five slots are empty on purpose. Operation, event and table names are a proposal.

## Diagram

Anatomy of payments-api. The online banking channel calls two REST endpoints through APISIX. No gRPC caller and no Kafka topic comes in. Two command handlers in Application work on the aggregate PaymentOrder, and one query handler in Infrastructure reads it. Through gRPC clients the service asks compliance-app to screen a name and the ledger to book the order. It writes the database payments and publishes the topic payment.orders through its outbox. It has no bucket, no key of its own and no screen.

Frames: payments-api, one deployable service.

Columns and groups: What comes in, Payments.Api, Payments.Application, Payments.Infrastructure, What it reaches, Payments.Domain, handlers call aggregates.

Strips across the service: mediator and its pipeline, from the chassis, ports, interfaces the core owns.

| Box | Title | Lines |
| --- | --- | --- |
| c1 | Online banking | a system, through APISIX, / REST, JSON, client token |
| c2 | gRPC callers (empty on purpose) | none |
| c3 | Topics it reads (empty on purpose) | none |
| a1 | REST endpoints | POST /orders / GET /orders/{id} / header Idempotency-Key required / client online-banking, / role ingest-payments |
| a2 | gRPC service (empty on purpose) | none |
| a3 | Kafka consumers (empty on purpose) | none |
| a5 | Host | settings from environment, / checked at start / health, token checks, telemetry / job ResumeBooking, on a timer |
| p2 | Command handlers | PlaceOrder, commits three times / ResumeBooking, sent by the timer job |
| p3 | Queries | GetOrder |
| p4 | Event handlers (empty on purpose) | none |
| d1 | Aggregates | PaymentOrder, one transfer with its status / Received, Screened, then Booked or Refused / a final status never changes |
| d2 | Value objects | Money, Iban / IdempotencyKey / OrderId / RefusalReason |
| d3 | Domain events | OrderBooked / OrderRefused |
| i1 | EF Core | table orders / unique index on idempotency_key |
| iq | Query handlers | GetOrder / on PaymentsDbContext |
| i4 | gRPC clients | compliance-app, ScreenName, 2 s / ledger, BookOrder, 5 s |
| i5 | Storage and secrets (empty on purpose) | none |
| i6 | Screen push (empty on purpose) | none |
| i2 | Inbox, outbox and relay | no inbox, it reads no topic / table outbox / payment.orders, one event / per final order |
| r1 | Database payments | in cluster records, / orders and outbox |
| r3 | Other services | compliance-app / ledger |
| r4 | Storage, secrets (empty on purpose) | none |
| r5 | Open screens (empty on purpose) | none |
| r2 | Topics it writes | payment.orders, / key debtor account |
| strip1 | mediator and its pipeline, from the chassis |  |
| strip2 | ports, interfaces the core owns |  |

| From | To | Kind |
| --- | --- | --- |
| c1 Online banking | a1 REST endpoints | REST or WebSocket |
| c2 gRPC callers | a2 gRPC service | gRPC, optional or indirect |
| c3 Topics it reads | a3 Kafka consumers | Kafka event, optional or indirect |
| a1 REST endpoints | strip1 mediator and its pipeline, from the chassis | call inside the process |
| a2 gRPC service | strip1 mediator and its pipeline, from the chassis | call inside the process, optional or indirect |
| a3 Kafka consumers | strip1 mediator and its pipeline, from the chassis | call inside the process, optional or indirect |
| strip1 mediator and its pipeline, from the chassis | p2 Command handlers | call inside the process |
| strip1 mediator and its pipeline, from the chassis | p3 Queries | call inside the process |
| strip1 mediator and its pipeline, from the chassis | p4 Event handlers | call inside the process, optional or indirect |
| p2 Command handlers | strip2 ports, interfaces the core owns | call inside the process |
| p3 Queries | strip2 ports, interfaces the core owns | call inside the process |
| p4 Event handlers | strip2 ports, interfaces the core owns | call inside the process, optional or indirect |
| strip2 ports, interfaces the core owns | i1 EF Core | call inside the process |
| strip2 ports, interfaces the core owns | iq Query handlers | call inside the process |
| strip2 ports, interfaces the core owns | i4 gRPC clients | call inside the process |
| strip2 ports, interfaces the core owns | i5 Storage and secrets | call inside the process, optional or indirect |
| strip2 ports, interfaces the core owns | i6 Screen push | call inside the process, optional or indirect |
| i1 EF Core | r1 Database payments | SQL |
| iq Query handlers | r1 Database payments | SQL |
| i4 gRPC clients | r3 Other services | gRPC |
| i5 Storage and secrets | r4 Storage, secrets | files and secrets, optional or indirect |
| i6 Screen push | r5 Open screens | REST or WebSocket, optional or indirect |
| p4 Event handlers | d1 Aggregates | call inside the process |
| d3 Domain events | i2 Inbox, outbox and relay | call inside the process |
| i2 Inbox, outbox and relay | r2 Topics it writes | Kafka event |

Legend: lilac bar, comes from the chassis package and is not written again. The dashed frame is one deployable service. Project references point inwards, Api and Infrastructure know Application, Application knows Domain, Domain knows nothing.

#### Must do

- Take one payment order per request from online banking and answer yes or no while the channel waits.
- Check the order itself, both IBAN checksums, a positive amount and the currency.
- Have the creditor's name screened before any money moves.
- Ask the ledger to book the order and pass its refusal on.
- Publish the outcome of every finished order for the pipeline.
- Tell the state of an order when the channel asks.

#### Must hold

- POST /orders answers within 400 ms at the 95th percentile while compliance and the ledger are healthy.
- The worst case is 8 seconds, the two deadlines plus its own work, so the gateway's timeout for this route must be longer.
- The same Idempotency-Key never books twice. The key has a unique index here and in the ledger.
- No order is booked unscreened. When compliance does not answer within 2 seconds the caller gets 503 with Retry-After.
- No database transaction stays open while the service waits for compliance or the ledger.
- An order that reached the ledger always gets its final answer, even when the caller never returns.
- A call is repeated only when the callee was unreachable, the gRPC status UNAVAILABLE.
- A final status never changes.
- Orders are accepted while Kafka is down. Their events wait in the outbox.
- The creditor's name and the title never appear in logs or traces.

### Entities

| Entity | Kind | Key fields | Rule |
| --- | --- | --- | --- |
| PaymentOrder | aggregate | id, idempotency key, hash of the body, debtor IBAN, creditor name, creditor IBAN, amount as Money, title, business time, status, refusal reason, ledger entry id | The status only moves forward, Received, Screened, then Booked or Refused |
| RefusalReason | value object | insufficient funds, unknown account or screening | Set only together with the status Refused |
| IdempotencyKey | value object | the header value | One order per key, enforced by the unique index |

### API

> Paths are relative to /payments/, the prefix APISIX routes to this service.

| Face | Operation | Asked by | Answer or effect |
| --- | --- | --- | --- |
| REST | POST /orders with the header Idempotency-Key and a body of debtor IBAN, creditor name, creditor IBAN, amount, currency, title and business time | online banking, client online-banking with role ingest-payments | One of the answers in the table below |
| REST | GET /orders/{id} | online banking | The order with its status and, once booked, the ledger entry id |
| gRPC out | ScreenName on compliance-app with the creditor name, the purpose payment and the order id as reference, deadline 2 s | PlaceOrder | clear, pep or sanctions. Only sanctions ends the order |
| gRPC out | BookOrder on the ledger with the same idempotency key, both IBANs, the amount, the title as reference and the caller's client id as requested by, deadline 5 s | PlaceOrder and ResumeBooking | The entry id, or a refusal with its reason |
| Timer | ResumeBooking for every order that has been Screened for more than 10 seconds, checked every 10 seconds | the job inside the service | The ledger is asked again with the same key |
| Event out | order.booked and order.refused on payment.orders, key debtor account number | pipeline | One event per finished order |

### PlaceOrder, step by step

- 1. The endpoint checks the token and the role, reads the Idempotency-Key and sends PlaceOrder.
- 2. The validator checks both IBAN checksums, a positive amount and the currency. A bad order gets 400, and nothing is stored.
- 3. The handler inserts the order as Received. The unique index catches a key it has seen, and the stored order is answered or continued.
- 4. It asks compliance to screen the creditor's name, with a deadline of 2 seconds. A sanctions hit ends the order as Refused. No answer ends the request with 503, and the order stays Received.
- 5. It saves the order as Screened and asks the ledger to book it with the same key, with a deadline of 5 seconds.
- 6. The ledger's answer ends the order as Booked or Refused, saved together with its outbox row. No answer ends the request with 503, and the order stays Screened.
- 7. The timer job sends ResumeBooking for every order that has been Screened for more than 10 seconds, and step 6 runs again.

### Answers of POST /orders

> Errors are problem details. The same key with the same body gets the stored answer of a finished order, and continues an unfinished one.

| Answer | When | Stored status |
| --- | --- | --- |
| 201 Created | the ledger booked the order | Booked |
| 422 with a reason | insufficient funds, unknown account, or the neutral reason refused after a sanctions hit | Refused |
| 400 | the body fails validation | nothing is stored |
| 409 | the same key arrives with a different body | unchanged |
| 503 with Retry-After | compliance or the ledger did not answer in time | Received or Screened, continued on the next try |
| 401 or 403 | the token or the role is wrong | nothing is stored |

### Folders

> One feature, Orders. The empty slots have no folder, so there is no Grpc, Consumers or Hubs folder in Api and no Storage, Secrets or Push folder in Infrastructure.

#### Payments.Api

```text
Endpoints/
  Orders/
    OrdersEndpoints.cs
    PlaceOrderRequest.cs
Jobs/
  ResumeBookingJob.cs
Program.cs
```

> The job only finds due orders and sends ResumeBooking. It holds no rules.

#### Payments.Application

```text
Orders/
  PlaceOrder/
    PlaceOrderCommand.cs
    PlaceOrderHandler.cs
    PlaceOrderValidator.cs
  ResumeBooking/
    ResumeBookingCommand.cs
    ResumeBookingHandler.cs
  GetOrder/
    GetOrderQuery.cs
    OrderResult.cs
IntegrationEvents/
  OrderBookedV1.cs
  OrderRefusedV1.cs
  OrderEventMapper.cs
Ports/
  IScreening.cs
  ILedger.cs
DependencyInjection.cs
```

> IScreening and ILedger are the ports. The handlers never see a gRPC type.

#### Payments.Domain

```text
Orders/
  PaymentOrder.cs
  OrderId.cs
  OrderStatus.cs
  RefusalReason.cs
  IdempotencyKey.cs
  IPaymentOrderRepository.cs
  OrderErrors.cs
  Events/
    OrderBooked.cs
    OrderRefused.cs
Shared/
  Money.cs
  Iban.cs
```

> One aggregate, so one feature folder.

#### Payments.Infrastructure

```text
Persistence/
  PaymentsDbContext.cs
  Orders/
    PaymentOrderRepository.cs
    PaymentOrderConfiguration.cs
  Migrations/
Queries/
  Orders/
    GetOrder/
      GetOrderHandler.cs
Clients/
  Compliance/
    ScreeningClient.cs
  Ledger/
    LedgerClient.cs
DependencyInjection.cs
```

> Each client implements one port and maps gRPC statuses to named refusals.

### Hard spots

#### A command that calls other services

_My proposal_

PlaceOrder commits three times, on receipt, after screening and at the end, and holds no database transaction while it waits. The mediator skips its transaction step for this command.

> Instead of one transaction around both calls, which would hold a connection and row locks for up to seven seconds.

#### The ledger did not answer in time

_My proposal_

A timeout does not say whether the money moved. The order stays Screened, the caller gets 503 with Retry-After, and the timer job asks the ledger again with the same key until the order is Booked or Refused.

> Instead of trusting the caller to retry. The ledger's unique index on the key makes asking twice safe.

#### The same key arrives again

_My proposal_

A finished order answers exactly as it did the first time. An unfinished order is continued from its status. The same key with a different body gets 409, found by comparing the stored hash of the body.

> Instead of treating a repeat as a new order, which would move the money twice.

#### A sanctions hit

_My proposal_

The order ends as Refused with the neutral reason refused, and compliance opens its case from the screening call itself. The event order.refused carries the real reason, screening.

> Instead of telling the sender about the hit, which would warn the person being checked.

#### Who asked for the booking

_My proposal_

BookOrder carries the caller's client id, online-banking, as requested by. The service trusts the channel that the customer owns the debtor account.

> Instead of a user name, because no member of staff is involved.

#### An order to an account at another bank

_Your call_

The ledger credits its internal clearing account when the creditor IBAN carries another bank's code, and the order ends as Booked. No outgoing clearing file is built.

> Instead of refusing every order that leaves the bank. Unknown account now means a debtor account that does not exist, or a creditor IBAN with our bank code and no account behind it.
