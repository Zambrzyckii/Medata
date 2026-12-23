# compliance-app

The service that answers both payments-api and onboarding-app, and the first one with every way in, REST, gRPC and Kafka. This sheet covers the backend. The Angular screen gets its own. Operation, event and table names are a proposal.

## Diagram

Anatomy of the compliance-app backend. AML analysts call its REST endpoints through NGINX, onboarding-app and payments-api call ScreenName over gRPC, and the topics alerts.aml and sanction.lists are read. Six command handlers and two event handlers in Application work on the aggregates Case and ScreeningHit, and two query handlers in Infrastructure read them. The service writes the database compliance, reads the bucket screening-lists, publishes the topic aml.cases through its outbox and pushes new cases to the case screens. It calls no other service.

Frames: compliance-app, the backend.

Columns and groups: What comes in, Compliance.Api, Compliance.Application, Compliance.Infrastructure, What it reaches, Compliance.Domain, handlers call aggregates.

Strips across the service: mediator and its pipeline, from the chassis, ports, interfaces the core owns.

| Box | Title | Lines |
| --- | --- | --- |
| c1 | AML analysts | browser, through NGINX / REST and JSON |
| c2 | gRPC callers | onboarding-app / payments-api, within 2 s |
| c3 | Topics it reads | alerts.aml / sanction.lists |
| a1 | REST endpoints | GET /cases, GET /cases/{id} / POST /cases/{id}/closure / POST /cases/{id}/report / POST /cases/{id}/report/approval / POST .../report/rejection / roles aml-analyst, aml-approver |
| a2 | gRPC service | ComplianceService / ScreenName / called by onboarding-app / and payments-api |
| a3 | Kafka consumers | alerts.aml / sanction.lists / consumer group compliance |
| a5 | Host | settings from environment, / checked at start / health checks, token checks, / telemetry |
| p2 | Command handlers | ScreenName, writes only on a hit / OpenCase, CloseCase / PrepareReport, ApproveReport / RejectReport / ReloadList |
| p3 | Queries | ListCases / GetCase |
| p4 | Event handlers | alert.raised / list.published / each one sends one command |
| d1 | Aggregates | Case, opened by an alert or by a sanctions hit / closed by a person, reported after a second approval / ScreeningHit, one per screened reference |
| d2 | Value objects | CustomerToken / AlertKey / ScreeningResult / CaseOutcome |
| d3 | Domain events | CaseOpened / ReportPrepared / ReportRejected / CaseClosed |
| i1 | EF Core | cases, decisions / screening_hits / list_entries, trigram index |
| iq | Query handlers | ListCases, GetCase / on ComplianceDbContext |
| i4 | gRPC clients (empty on purpose) | none |
| i5 | Storage and secrets | screening-lists, read only / no key in OpenBao |
| i6 | Screen push | CaseHub, case opened |
| i2 | Inbox, outbox and relay | table inbox, keyed by event id / table outbox / aml.cases, opened and closed |
| r1 | Database compliance | in cluster records, / holds real names |
| r3 | Other services (empty on purpose) | none |
| r4 | SeaweedFS | bucket screening-lists |
| r5 | Case screens | over a WebSocket |
| r2 | Topics it writes | aml.cases, key case id, / no names |
| strip1 | mediator and its pipeline, from the chassis |  |
| strip2 | ports, interfaces the core owns |  |

| From | To | Kind |
| --- | --- | --- |
| c1 AML analysts | a1 REST endpoints | REST or WebSocket |
| c2 gRPC callers | a2 gRPC service | gRPC |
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
| i1 EF Core | r1 Database compliance | SQL |
| iq Query handlers | r1 Database compliance | SQL |
| i4 gRPC clients | r3 Other services | gRPC, optional or indirect |
| i5 Storage and secrets | r4 SeaweedFS | files and secrets |
| i6 Screen push | r5 Case screens | REST or WebSocket |
| p4 Event handlers | d1 Aggregates | call inside the process |
| d3 Domain events | i2 Inbox, outbox and relay | call inside the process |
| i2 Inbox, outbox and relay | r2 Topics it writes | Kafka event |

Legend: lilac bar, comes from the chassis package and is not written again. The dashed frame is one deployable service. Project references point inwards, Api and Infrastructure know Application, Application knows Domain, Domain knows nothing.

#### Must do

- Screen a name against the sanctions and PEP lists while onboarding-app or payments-api waits.
- Open a case by itself when screening finds a sanctions hit.
- Turn every AML alert into a case and show it on open case queues at once.
- Let an analyst close a case with a reason, or prepare a report that a second person approves or rejects.
- Replace a list when external-data-api announces a new one.
- Publish what happened to every case, without names.

#### Must hold

- ScreenName answers within 100 ms at the 95th percentile, far inside the 2 second deadline of its callers.
- Every replica screens against the same lists. They live in the database, never only in memory.
- Screening never sees half a list. A reload replaces the old list in one transaction.
- The same reference screened twice gets the same answer and opens one case.
- An alert read twice opens one case.
- A case from an alert stores the customer token only, and the backend never calls onboarding-app.
- A case is closed only by a person. The approver of a report is a different person than its author, and the backend checks it.
- A new case reaches open queues within 2 seconds of its commit.
- A case shows its evidence while the warehouse is down, because the evidence came with the alert.
- Names stay in this database. Events, pushes, logs and traces carry none.
- A prepared report never waits for ever. An approver approves it, or rejects it with a reason. The two cannot both succeed, and the second one is refused because the report does not wait any more.

### Entities

| Entity | Kind | Key fields | Rule |
| --- | --- | --- | --- |
| Case | aggregate | id, kind alert or screening, customer token, alert key, rule, severity, evidence, screening hit id, status, outcome | Opened by the system, closed only by a person. The status moves forward only, Open, Report prepared, Closed. One step goes back. A rejected report returns the case to Open |
| Decision | entity inside Case | kind closure, report, approval or rejection, person, time, reason | Appended, never changed. An approval and a rejection name a different person than the report |
| ScreeningHit | aggregate | id, purpose, reference, screened name, birth date, list name, matched entry, score, result | One per purpose and reference. Holds a real name, so it never leaves this database |
| ListEntry | reference data, not an aggregate | list name, version, name, birth date, kind sanctions or pep | Replaced as a whole list by ReloadList, read only by the matcher |

### API

> REST paths are relative to /api/compliance/. Event types that other services write are proposals until their own sheets are drawn. Who is behind a token is asked by the screen at onboarding-app, never by this backend.

| Face | Operation | Asked by | Answer or effect |
| --- | --- | --- | --- |
| gRPC | ScreenName with the name, the birth date if known, the purpose onboarding or payment, and the caller's reference | onboarding-app and payments-api | clear, pep or sanctions. A sanctions hit also stores the hit and opens a case |
| REST | GET /cases | case screen, role aml-analyst | Cases by status, oldest first, paged with a cursor |
| REST | GET /cases/{id} | case screen, role aml-analyst | The case with its evidence and, for an alert, the customer token |
| REST | POST /cases/{id}/closure | role aml-analyst | The case is closed as a false alarm, with a reason |
| REST | POST /cases/{id}/report | role aml-analyst | A report that waits for approval |
| REST | POST /cases/{id}/report/approval | role aml-approver, not the author | The case is closed as reported |
| REST | POST /cases/{id}/report/rejection with a reason | role aml-approver, not the author | The case returns to Open, and the rejected report stays among its decisions. Nothing is published |
| Event in | alert.raised on alerts.aml | rules job | A case with the token and the evidence, pushed to open queues |
| Event in | list.published on sanction.lists | external-data-api | The file is fetched from the bucket and the list replaced |
| Event out | case.opened and case.closed on aml.cases, key case id | pipeline | The rule or the screening purpose, the token when there is one, and the outcome |
| Push | case opened, on CaseHub | open case screens | The id of the case |

### ScreenName, step by step

- 1. The gRPC method checks the caller's client token and sends ScreenName.
- 2. The handler looks for a stored hit with the same purpose and reference. If there is one, its answer is returned and nothing else happens.
- 3. The matcher compares the name with the list entries inside PostgreSQL and returns the best match above the threshold.
- 4. No match answers clear, and nothing is written.
- 5. A PEP match answers pep. The hit is stored, and no case is opened.
- 6. A sanctions match answers sanctions. The hit, a case and its outbox row are saved in one transaction.
- 7. After the commit the case id is pushed to open case queues.

### Not in this design yet

| Topic | State |
| --- | --- |
| Sending a report to GIIF | The approved report stays in the database. No sending is designed |
| The above-threshold report | Planned for the last build phase, not drawn here |

### Folders

> Three features, Screening, Cases and Lists.

#### Compliance.Api

```text
Endpoints/
  Cases/
    CasesEndpoints.cs
    CloseCaseRequest.cs
    PrepareReportRequest.cs
    RejectReportRequest.cs
Grpc/
  ComplianceGrpcService.cs
Consumers/
  AmlAlertsConsumer.cs
  SanctionListsConsumer.cs
Hubs/
  CaseHub.cs
Program.cs
```

> Screening has no REST endpoint. It is asked over gRPC only.

#### Compliance.Application

```text
Screening/
  ScreenName/
    ScreenNameCommand.cs
    ScreenNameHandler.cs
    ScreenNameValidator.cs
Cases/
  OpenCase/
    OpenCaseCommand.cs
    OpenCaseHandler.cs
    AlertRaisedHandler.cs
  CloseCase/
  PrepareReport/
  ApproveReport/
  RejectReport/
  ListCases/
  GetCase/
Lists/
  ReloadList/
    ReloadListCommand.cs
    ReloadListHandler.cs
    ListPublishedHandler.cs
IntegrationEvents/
  CaseOpenedV1.cs
  CaseClosedV1.cs
  CaseEventMapper.cs
Ports/
  INameMatcher.cs
  IListFiles.cs
  IListStore.cs
  ICaseNotifier.cs
DependencyInjection.cs
```

> ScreenName is a command, because a hit changes state. ListCases and GetCase are queries.

#### Compliance.Domain

```text
Cases/
  Case.cs
  Decision.cs
  CaseId.cs
  CaseKind.cs
  CaseStatus.cs
  CaseOutcome.cs
  ICaseRepository.cs
  CaseErrors.cs
  Events/
Screening/
  ScreeningHit.cs
  ScreeningResult.cs
  IScreeningHitRepository.cs
Shared/
  CustomerToken.cs
  AlertKey.cs
```

> Lists has no folder here, because a list entry is reference data and holds no rule.

#### Compliance.Infrastructure

```text
Persistence/
  ComplianceDbContext.cs
  Cases/
    CaseRepository.cs
    CaseConfiguration.cs
    DecisionConfiguration.cs
  Screening/
    ScreeningHitRepository.cs
    ScreeningHitConfiguration.cs
  Lists/
    ListStore.cs
    ListEntryConfiguration.cs
  Migrations/
Queries/
  Cases/
    ListCases/
      ListCasesHandler.cs
    GetCase/
      GetCaseHandler.cs
Matching/
  TrigramNameMatcher.cs
Storage/
  ListFiles.cs
Push/
  CaseNotifier.cs
DependencyInjection.cs
```

> No Clients folder, because the backend calls no other service.

### Hard spots

#### Where fuzzy matching runs

_My proposal_

Inside PostgreSQL, with the pg_trgm extension and a trigram index on the list entries. Every replica asks the same table.

> Instead of an index in memory. A list event is read by one replica only, so the other one would keep screening against the old list.

#### A list too big for an event

_My proposal_

The event carries only the key of the file. ReloadList fetches the file from the bucket and replaces the entries of that list in one transaction, so a screening sees the old list or the new one.

> Instead of sending the list through Kafka, or loading it row by row while screenings run.

#### The same name screened twice

_My proposal_

A unique index on purpose and reference. A repeated call finds the stored hit and returns its answer, so a retried order opens no second case.

> Instead of matching again, which could answer differently after a list reload and open two cases for one order.

#### A PEP is not a sanctioned person

_My proposal_

A PEP match is stored and answered as pep, and no case is opened. The caller decides what to do with the flag.

> Instead of one yes or no answer, which would either block every politician or hide them.

#### Who is behind a token

_My proposal_

The case stores the token only. The analyst's browser asks onboarding-app for the customer, with the analyst's own token.

> Instead of a call from this backend to onboarding-app, which would make the two services depend on each other in a circle.

#### The key of aml.cases

_Your call_

The topic is keyed by the case id, so the events of one case stay in order. The customer token travels as a field when the case has one.

> Instead of the customer number, which this service never holds. A screening case has no customer at all.

#### A report the approver does not accept

_Your call_

RejectReport appends a rejection with its reason and returns the case to Open. The rejected report stays among the decisions, and an analyst closes the case or prepares a new report.

> Instead of a report that waits for ever, or of deleting it, which would lose who wrote what.
