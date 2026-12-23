# clearing-api

The service that takes a whole file. One request brings many transfers, and they are taken all together or not at all. Operation, event and table names are a proposal.

## Diagram

Anatomy of clearing-api. The clearing house calls two REST endpoints through APISIX. No gRPC caller and no Kafka topic comes in. One command handler in Application works on the aggregate Session with its Transfers, and one query handler in Infrastructure reads it. The service keeps the raw file in the bucket clearing-files, writes the database clearing and publishes the topic clearing.transfers through its outbox, one event per transfer. It calls no other service and has no screen.

Frames: clearing-api, one deployable service.

Columns and groups: What comes in, Clearing.Api, Clearing.Application, Clearing.Infrastructure, What it reaches, Clearing.Domain, handlers call aggregates.

Strips across the service: mediator and its pipeline, from the chassis, ports, interfaces the core owns.

| Box | Title | Lines |
| --- | --- | --- |
| c1 | Clearing house | a system, through APISIX, / one file per session |
| c2 | gRPC callers (empty on purpose) | none |
| c3 | Topics it reads (empty on purpose) | none |
| a1 | REST endpoints | POST /sessions/{id}, the file / GET /sessions/{id} / client clearing-house, / role ingest-clearing |
| a2 | gRPC service (empty on purpose) | none |
| a3 | Kafka consumers (empty on purpose) | none |
| a5 | Host | settings from environment, / checked at start / health checks, token checks, / telemetry |
| p2 | Command handlers | ReceiveSession, stores the file first |
| p3 | Queries | GetSession |
| p4 | Event handlers (empty on purpose) | none |
| d1 | Aggregates | Session with its Transfers, taken whole or refused whole / count and sum must match the control totals |
| d2 | Value objects | Money, Iban / SessionId / ControlTotals / TransferReference |
| d3 | Domain events | SessionAccepted / SessionRefused / TransferReceived |
| i1 | EF Core | sessions, transfers / unique index on the session id |
| iq | Query handlers | GetSession / on ClearingDbContext |
| i4 | gRPC clients (empty on purpose) | none |
| i5 | Storage and secrets | bucket clearing-files / no key in OpenBao |
| i6 | Screen push (empty on purpose) | none |
| i2 | Inbox, outbox and relay | no inbox, it reads no topic / table outbox / clearing.transfers, / one event per transfer |
| r1 | Database clearing | in cluster records, / sessions, transfers |
| r3 | Other services (empty on purpose) | none |
| r4 | SeaweedFS | bucket clearing-files |
| r5 | Open screens (empty on purpose) | none |
| r2 | Topics it writes | clearing.transfers, / key account number |
| strip1 | mediator and its pipeline, from the chassis |  |
| strip2 | ports, interfaces the core owns |  |

| From | To | Kind |
| --- | --- | --- |
| c1 Clearing house | a1 REST endpoints | REST or WebSocket |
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
| strip2 ports, interfaces the core owns | i4 gRPC clients | call inside the process, optional or indirect |
| strip2 ports, interfaces the core owns | i5 Storage and secrets | call inside the process |
| strip2 ports, interfaces the core owns | i6 Screen push | call inside the process, optional or indirect |
| i1 EF Core | r1 Database clearing | SQL |
| iq Query handlers | r1 Database clearing | SQL |
| i4 gRPC clients | r3 Other services | gRPC, optional or indirect |
| i5 Storage and secrets | r4 SeaweedFS | files and secrets |
| i6 Screen push | r5 Open screens | REST or WebSocket, optional or indirect |
| p4 Event handlers | d1 Aggregates | call inside the process |
| d3 Domain events | i2 Inbox, outbox and relay | call inside the process |
| i2 Inbox, outbox and relay | r2 Topics it writes | Kafka event |

Legend: lilac bar, comes from the chassis package and is not written again. The dashed frame is one deployable service. Project references point inwards, Api and Infrastructure know Application, Application knows Domain, Domain knows nothing.

#### Must do

- Take one file per clearing session and keep it unchanged.
- Check the file against its control totals, and refuse it whole when they do not match.
- Publish every transfer of an accepted file once, so the ledger books it and reconciliation can compare.

#### Must hold

- A file of 1 000 transfers is answered with 202 within 2 seconds at the 95th percentile. A file holds at most 10 000 transfers.
- All transfers of a file are stored with their events in one transaction, or none is.
- A file whose count, sum or any line is wrong is refused whole with 422, never booked in part.
- An accepted session is final. The same file again is answered 202 and changes nothing, and a different file under its id gets 409.
- A refused session may be sent again with a corrected file.
- The raw file is in the bucket before any row is written.
- Files are accepted while Kafka or the ledger is down. Their events wait in the outbox.
- The events of one account reach Kafka in the order of the file.
- Debtor names stay in the raw file and the database. Events carry none.

### Entities

| Entity | Kind | Key fields | Rule |
| --- | --- | --- | --- |
| Session | aggregate | id, object key of the raw file, hash of the file, declared count and sum, status Accepted or Refused, refusal reason, received at | Refused may turn Accepted when a corrected file arrives. Accepted is final. A refused session has no transfers |
| Transfer | entity inside Session | reference, debtor IBAN, debtor name, creditor IBAN, amount as Money, title, business time | Created with its session and never changed |

### API

> Paths are relative to /clearing/, the prefix APISIX routes to this service. The file is plain text, one header line with the count and the sum, then one transfer per line. That format is a proposal.

| Face | Operation | Asked by | Answer or effect |
| --- | --- | --- | --- |
| REST | POST /sessions/{id} with the file as its body | clearing house, client clearing-house with role ingest-clearing | 202 once every transfer is stored. 422 when the totals or a line are wrong, 409 when an accepted session gets a different file, 503 when the bucket is silent |
| REST | GET /sessions/{id} | clearing house | The status, the count and the sum of the session |
| Storage | PUT of the raw file to the bucket clearing-files | ReceiveSession | The file, kept unchanged under its session id and its hash |
| Event out | transfer.received on clearing.transfers, key creditor account number | ledger, pipeline | Reference, session id, creditor IBAN, debtor IBAN, amount, title and business time. No names |

### ReceiveSession, step by step

- 1. The endpoint checks the client token and the role ingest-clearing and sends ReceiveSession with the file.
- 2. An accepted session with that id is answered without more work, 202 for the same file and 409 for a different one. A refused session goes on like a new one.
- 3. The handler puts the raw file into the bucket under the session id and the hash of the file.
- 4. It reads the file and checks every line, both IBAN checksums and a positive amount.
- 5. It compares the count and the sum of the lines with the control totals of the header.
- 6. A wrong file leaves the session Refused with its reason, and the caller gets 422.
- 7. A good file turns the session Accepted with all its transfers and one outbox row per transfer, in one transaction, and the caller gets 202.

### Not in this design yet

| Topic | State |
| --- | --- |
| Outgoing clearing files | Orders to other banks stay on the ledger's clearing account. No file is built for the clearing house |
| The real Elixir format | The file format is a simple one made for this project |

### Folders

> One feature, Sessions.

#### Clearing.Api

```text
Endpoints/
  Sessions/
    SessionsEndpoints.cs
Program.cs
```

> The file is read as a stream and handed to the command.

#### Clearing.Application

```text
Sessions/
  ReceiveSession/
    ReceiveSessionCommand.cs
    ReceiveSessionHandler.cs
    SessionFileReader.cs
  GetSession/
    GetSessionQuery.cs
    SessionResult.cs
IntegrationEvents/
  TransferReceivedV1.cs
  TransferEventMapper.cs
Ports/
  ISessionFiles.cs
DependencyInjection.cs
```

> SessionFileReader turns lines into values. The rules about totals live in the aggregate.

#### Clearing.Domain

```text
Sessions/
  Session.cs
  Transfer.cs
  SessionId.cs
  SessionStatus.cs
  ControlTotals.cs
  TransferReference.cs
  ISessionRepository.cs
  SessionErrors.cs
  Events/
Shared/
  Money.cs
  Iban.cs
```

> Session.Receive builds the transfers and checks the totals in one place.

#### Clearing.Infrastructure

```text
Persistence/
  ClearingDbContext.cs
  Sessions/
    SessionRepository.cs
    SessionConfiguration.cs
    TransferConfiguration.cs
  Migrations/
Queries/
  Sessions/
    GetSession/
      GetSessionHandler.cs
Storage/
  SessionFiles.cs
DependencyInjection.cs
```

> No Clients, Secrets or Push folder.

### Hard spots

#### All or nothing

_My proposal_

One wrong line or one wrong total refuses the whole file, and an accepted file is stored in a single transaction with all its events.

> Instead of taking the good lines. A session is one statement of the clearing house, and half of it is not a statement.

#### The same session sent twice

_My proposal_

A unique index on the session id, and the hash of the file. An accepted session answers 202 to the same file and 409 to a different one. A refused session takes a corrected file.

> Instead of trusting the sender never to repeat a session, or locking a session forever after one bad file.

#### The file before the rows

_My proposal_

The raw file goes to the bucket first, under its session id and hash. If the save fails later, the next try writes the same object again, and a refused file is kept next to its correction.

> Instead of saving rows first, which could leave transfers without the file that proves them.

#### Thousands of events from one request

_My proposal_

One outbox row per transfer, written with the transfers. The relay publishes them in the order of the file.

> Instead of one event for the whole file, which the ledger would have to split and could book only in part.
