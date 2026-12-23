# external-data-api

Reference data from outside, lists and exchange rates. After the cut of bureau reports it only takes data in. Operation, event and table names are a proposal.

## Diagram

Anatomy of external-data-api. Data providers call two REST endpoints through APISIX. No gRPC caller and no Kafka topic comes in. Two command handlers in Application work on the aggregates ListVersion and RatesOfDay, and there is no query. The service puts list files into the bucket screening-lists, writes the database external and publishes the topics sanction.lists and fx.rates through its outbox. It calls no other service and has no screen.

Frames: external-data-api, one deployable service.

Columns and groups: What comes in, ExternalData.Api, ExternalData.Application, ExternalData.Infrastructure, What it reaches, ExternalData.Domain, handlers call aggregates.

Strips across the service: mediator and its pipeline, from the chassis, ports, interfaces the core owns.

| Box | Title | Lines |
| --- | --- | --- |
| c1 | Data providers | systems, through APISIX, / REST, JSON and files |
| c2 | gRPC callers (empty on purpose) | none |
| c3 | Topics it reads (empty on purpose) | none |
| a1 | REST endpoints | POST /lists/{name}, the file / POST /rates / one client per provider, / roles ingest-lists, ingest-rates |
| a2 | gRPC service (empty on purpose) | none |
| a3 | Kafka consumers (empty on purpose) | none |
| a5 | Host | settings from environment, / checked at start / health checks, token checks, / telemetry |
| p2 | Command handlers | PublishList, stores the file first / PublishRates |
| p3 | Queries (empty on purpose) | none |
| p4 | Event handlers (empty on purpose) | none |
| d1 | Aggregates | ListVersion, one received file of one list / RatesOfDay, the exchange rates of one day |
| d2 | Value objects | ListName, ListKind / CurrencyPair / FileHash |
| d3 | Domain events | ListPublished / RatePublished |
| i1 | EF Core | list_versions / exchange_rates |
| iq | Query handlers (empty on purpose) | none |
| i4 | gRPC clients (empty on purpose) | none |
| i5 | Storage and secrets | screening-lists, write / no key in OpenBao |
| i6 | Screen push (empty on purpose) | none |
| i2 | Inbox, outbox and relay | no inbox, it reads no topic / table outbox / sanction.lists, key list name / fx.rates, key currency pair |
| r1 | Database external | in cluster records, / no customer data |
| r3 | Other services (empty on purpose) | none |
| r4 | SeaweedFS | bucket screening-lists |
| r5 | Open screens (empty on purpose) | none |
| r2 | Topics it writes | sanction.lists / fx.rates |
| strip1 | mediator and its pipeline, from the chassis |  |
| strip2 | ports, interfaces the core owns |  |

| From | To | Kind |
| --- | --- | --- |
| c1 Data providers | a1 REST endpoints | REST or WebSocket |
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
| i1 EF Core | r1 Database external | SQL |
| iq Query handlers | r1 Database external | SQL, optional or indirect |
| i4 gRPC clients | r3 Other services | gRPC, optional or indirect |
| i5 Storage and secrets | r4 SeaweedFS | files and secrets |
| i6 Screen push | r5 Open screens | REST or WebSocket, optional or indirect |
| p4 Event handlers | d1 Aggregates | call inside the process |
| d3 Domain events | i2 Inbox, outbox and relay | call inside the process |
| i2 Inbox, outbox and relay | r2 Topics it writes | Kafka event |

Legend: lilac bar, comes from the chassis package and is not written again. The dashed frame is one deployable service. Project references point inwards, Api and Infrastructure know Application, Application knows Domain, Domain knows nothing.

#### Must do

- Take a sanctions or PEP list as a file and announce it, so compliance-app replaces its copy.
- Take the exchange rates of a day and publish them for the pipeline.

#### Must hold

- POST /rates answers 202 within 200 ms at the 95th percentile, and POST /lists within 2 seconds for a file of 10 MB.
- A list event never carries the list. It carries the key of the file, its version and its hash.
- The file is in the bucket before its event is announced, so a reader never gets a key to nothing.
- The same file sent twice makes one version and one event.
- Data is accepted while Kafka is down. Its events wait in the outbox.
- The service holds no customer data. A list names sanctioned people and PEPs, which is public data.

### Entities

| Entity | Kind | Key fields | Rule |
| --- | --- | --- | --- |
| ListVersion | aggregate | list name, version, kind sanctions or pep, object key, hash of the file, received at | A new file makes a new version. The same hash as the last version makes none |
| RatesOfDay | aggregate | day, base currency, one rate per currency pair | One per day. The first one received stays |

### API

> Paths are relative to /reference/, the prefix APISIX routes to this service. The role names are a proposal. The page only says there is one client per provider.

| Face | Operation | Asked by | Answer or effect |
| --- | --- | --- | --- |
| REST | POST /lists/{name} with the file as its body and the kind sanctions or pep | a list provider, role ingest-lists | 202 with the new version. The same file again gets 202 and the old version. 503 when the bucket is silent |
| REST | POST /rates with the day, the base currency and one rate per currency pair | a rate provider, role ingest-rates | 202 once stored. The same day again gets 202 and changes nothing |
| Storage | PUT of the list file to the bucket screening-lists | PublishList | The file, under its list name and version |
| Event out | list.published on sanction.lists, key list name | compliance-app | List name, version, kind, object key and hash |
| Event out | rate.published on fx.rates, key currency pair | pipeline | Day, currency pair and rate, one event per pair |

### PublishList, step by step

- 1. The endpoint checks the client token and the role ingest-lists and sends PublishList with the file.
- 2. The handler computes the hash of the file. The same hash as the last version of that list is answered 202, and nothing else happens.
- 3. It puts the file into the bucket under the list name and the next version.
- 4. It saves the new version together with its outbox row, in one transaction, and answers 202.
- 5. The relay publishes list.published, and compliance-app fetches the file by its key.

### Not in this design yet

| Topic | State |
| --- | --- |
| A corrected exchange rate | The first rates of a day stay. Nothing replaces them |
| Bureau reports | Cut on purpose, together with the gRPC face this service had for them |

### Folders

> Two features, Lists and Rates. They share a service because both are reference data without customer data, not because they share a rule.

#### ExternalData.Api

```text
Endpoints/
  Lists/
    ListsEndpoints.cs
  Rates/
    RatesEndpoints.cs
    PublishRatesRequest.cs
Program.cs
```

> Each group has its own role policy.

#### ExternalData.Application

```text
Lists/
  PublishList/
    PublishListCommand.cs
    PublishListHandler.cs
Rates/
  PublishRates/
    PublishRatesCommand.cs
    PublishRatesHandler.cs
    PublishRatesValidator.cs
IntegrationEvents/
  ListPublishedV1.cs
  RatePublishedV1.cs
  ReferenceEventMapper.cs
Ports/
  IListFiles.cs
DependencyInjection.cs
```

> Two commands, no query and no event handler.

#### ExternalData.Domain

```text
Lists/
  ListVersion.cs
  ListName.cs
  ListKind.cs
  FileHash.cs
  IListVersionRepository.cs
  Events/
Rates/
  RatesOfDay.cs
  CurrencyPair.cs
  IRatesRepository.cs
  Events/
```

> No Shared folder, because the two features share no type.

#### ExternalData.Infrastructure

```text
Persistence/
  ExternalDataDbContext.cs
  Lists/
    ListVersionRepository.cs
    ListVersionConfiguration.cs
  Rates/
    RatesRepository.cs
    RatesOfDayConfiguration.cs
  Migrations/
Storage/
  ListFiles.cs
DependencyInjection.cs
```

> No Queries, Clients, Secrets or Push folder.

### Hard spots

#### A list too big for an event

_My proposal_

The file goes to the bucket, and the event carries its key, version and hash. That is the claim check pattern.

> Instead of sending the list through Kafka, where one message would be far too large.

#### The file before the event

_My proposal_

The bucket is written first and the version row with its outbox row second. An event can only exist for a file that is already there.

> Instead of announcing first, which could send compliance-app to a file that is not there yet.

#### The same list sent twice

_My proposal_

The hash of the file is compared with the last version of that list. An unchanged file makes no new version and no event.

> Instead of a reload in compliance-app for nothing.

#### Two kinds of data in one service

_My proposal_

Lists and Rates are two features with their own folders and no shared rule.

> Instead of two tiny services, each with its own database, pipeline and memory.
