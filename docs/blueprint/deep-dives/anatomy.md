# Service anatomy

The inside of every C# service. Each service that follows repeats this picture with its own names, so an agent fills in slots and invents no structure.

## Diagram

Anatomy of a C# service. REST callers, gRPC callers and Kafka topics enter through the Api project. The mediator and its pipeline from the chassis pass each request to a command or event handler in the Application project, which calls aggregates in the Domain project, or to a query handler in the Infrastructure project, which reads the database directly. Through ports the handlers reach EF Core repositories, gRPC clients, storage and the screen push. Inbox and outbox rows commit with the change, and the relay publishes the outbox to Kafka.

Frames: Any C# service, one deployable unit.

Columns and groups: What comes in, Service.Api, Service.Application, Service.Infrastructure, What it reaches, Service.Domain, handlers call aggregates.

Strips across the service: mediator and its pipeline, from the chassis, ports, interfaces the core owns.

| Box | Title | Lines |
| --- | --- | --- |
| c1 | REST callers | a browser through NGINX, / a system through APISIX |
| c2 | gRPC callers | other backends, with a / deadline and a token |
| c3 | Topics it reads | one consumer group, / named after the service, / one position per topic |
| a1 | REST endpoints | one endpoint per screen action / check the token and the role / send a command or a query / answer errors as problem details / hold no business rules |
| a2 | gRPC service | one method per question / another backend may ask / generated from the proto file / sends a command or a query |
| a3 | Kafka consumers | one consumer per topic / check the event schema / hand the event to the mediator / commit the offset afterwards / pause on an outage / dead-letter a broken event |
| a5 | Host | settings from environment, / checked at start / health checks, token checks, / telemetry |
| p2 | Command handlers | one class per command / load one aggregate and call it / save in one transaction / return a value or a named refusal / never call another handler |
| p3 | Queries | one record per question / one result shape per question / no handler class here, / it lives in Infrastructure |
| p4 | Event handlers | one class per event type / turn the event into one command / send it, with the event id / the pipeline skips a known id / inbox row and change commit together |
| d1 | Aggregates | guard their own rules, changed only through methods / created by a factory method, no public setters / raise a domain event for every fact that happened / know nothing of the database, HTTP, gRPC or Kafka |
| d2 | Value objects | Money, Iban, typed ids / immutable records that / validate themselves |
| d3 | Domain events | named in the past tense, / kept on the aggregate / until it is saved |
| i1 | EF Core | one DbContext per service / one repository per aggregate / mapping in configuration classes / migrations run in a Job |
| iq | Query handlers | one class per query, no tracking / read the DbContext directly |
| i4 | gRPC clients | generated from proto files / deadline, token, round robin |
| i5 | Storage and secrets | SeaweedFS over the S3 API / OpenBao for tokens and keys |
| i6 | Screen push | SignalR hub of its own app |
| i2 | Inbox, outbox and relay | inbox, a row per handled event id / outbox, a row per domain event / both commit with the change / the relay publishes after commit |
| r1 | Own database | in cluster records, / nobody else connects, / written through / repositories, read by / query handlers |
| r3 | Other services | only those named / in its sheet |
| r4 | Storage, secrets | its own bucket and keys |
| r5 | Open screens | over a WebSocket |
| r2 | Topics it writes | only its own, / one writer per topic |
| strip1 | mediator and its pipeline, from the chassis |  |
| strip2 | ports, interfaces the core owns |  |

| From | To | Kind |
| --- | --- | --- |
| c1 REST callers | a1 REST endpoints | REST or WebSocket |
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
| strip2 ports, interfaces the core owns | i4 gRPC clients | call inside the process |
| strip2 ports, interfaces the core owns | i5 Storage and secrets | call inside the process |
| strip2 ports, interfaces the core owns | i6 Screen push | call inside the process |
| i1 EF Core | r1 Own database | SQL |
| iq Query handlers | r1 Own database | SQL |
| i4 gRPC clients | r3 Other services | gRPC |
| i5 Storage and secrets | r4 Storage, secrets | files and secrets |
| i6 Screen push | r5 Open screens | REST or WebSocket |
| p4 Event handlers | d1 Aggregates | call inside the process |
| d3 Domain events | i2 Inbox, outbox and relay | call inside the process |
| i2 Inbox, outbox and relay | r2 Topics it writes | Kafka event |

Legend: lilac bar, comes from the chassis package and is not written again. The dashed frame is one deployable service. Project references point inwards, Api and Infrastructure know Application, Application knows Domain, Domain knows nothing.

#### Must do

- Answer its own screen or an outside system over REST.
- Answer other backends over gRPC.
- React to every event on the topics it reads, once in effect.
- Publish every fact that leaves it as an event, through the outbox.
- Push a change to open screens when a person is waiting for it.

#### Must hold

- A query answers within 100 ms and a command within 200 ms at the 95th percentile, measured at the service inside the cluster. Deadlines and timeouts are set from these numbers.
- A command the service accepted is never lost. Its row and its outbox row commit together or not at all.
- An event leaves within one second of the commit while Kafka is up, and waits in the outbox while it is down.
- The same request or the same event arriving twice changes state once.
- Queries and commands keep working while Kafka is down. Only publishing waits.
- A second replica starts with no code change, because nothing lives in memory between requests.
- A wrong or missing setting stops the service at start, not at the first request.
- No personal data in logs or traces.

### Entity style

| Kind | Rule | Example |
| --- | --- | --- |
| Aggregate | Guards its own rules, is changed only through its methods, raises domain events, and is loaded and saved whole, with a version that is checked on save | JournalEntry with its postings |
| Entity inside an aggregate | Reached only through its aggregate, never has a repository of its own | Posting |
| Value object | An immutable record that validates itself when created and is compared by value | Money, Iban |
| Typed id | A record around the raw key, so a customer number cannot be passed where an account number belongs | CustomerNumber |
| Domain event | Past tense, holds only what happened, never leaves the service | EntryBooked |
| Integration event | The published contract. One mapper class turns a domain event into it, and it is versioned with its topic | postings.v1 |

### API style

| Face | Rule |
| --- | --- |
| REST | Paths name resources with nouns. POST sends a command, GET asks a query. Every path starts with the prefix the door routes to the service, and the door never rewrites it. Errors are problem details, RFC 9457. Commands from outside systems carry an Idempotency-Key. Lists are paged with a cursor. |
| gRPC | One service per proto file, unary calls only. Every method has its own request and response message. A refusal is a status code with a reason, never a success that carries an error field. |
| Events | One topic per kind of fact, wrapped in the common envelope. The type is written subject.fact in lower case, for example customer.erased. Its C# record is the same name in Pascal case with the topic version, CustomerErasedV1, so it never shares a name with a domain event. Fields are added, never renamed. |
| Push | The hub sends the kind and the id of what changed. The screen fetches the details over REST, so a push never carries personal data. It is sent after the commit and crosses replicas through a Redis backplane. |

### A command, step by step

- 1. The REST endpoint or the gRPC method checks the token, builds a command and sends it to the mediator. It holds no rules.
- 2. The mediator finds the one handler of that command and runs the pipeline around it. The pipeline validates the command, opens a transaction and logs the call. A sheet names every command that must commit more than once.
- 3. The handler loads one aggregate through its repository and calls one method on it. A sheet names every command that needs a second aggregate.
- 4. The aggregate checks its rules. It changes and raises a domain event, or it returns a refusal.
- 5. Saving writes the aggregate and one outbox row per domain event in the same transaction.
- 6. The adapter maps the result. A refusal becomes a 4xx answer or a gRPC status, never an exception.
- 7. The relay publishes the outbox row after the commit and marks it once Kafka confirms.
- 8. Pushes the handler asked for leave after the commit too, through the hub.

### Who owns which interface

> Api and Application never name a class from Infrastructure. Program.cs is the only place that sees both sides, and it only registers them.

| Interface | Declared in | Implemented in | Called by |
| --- | --- | --- | --- |
| The mediator, IMediator with Send | chassis | chassis | REST endpoints, the gRPC service, Kafka consumers and event handlers |
| ICommandHandler and IEventHandler | chassis | Application, one class per command or event type | the mediator only |
| IQueryHandler | chassis | Infrastructure, one class per query | the mediator only |
| Pipeline steps for validation, inbox, transaction and logging | chassis | chassis | the mediator, around every handler |
| The repository of an aggregate, for example IAccountRepository | Domain, next to its aggregate | Infrastructure | command handlers |
| Ports to the outside, for another service, storage, a secret or the screen push | Application | Infrastructure | command handlers |
| The push buffer and the send after the commit | chassis | chassis | the notifier of a service, and the pipeline step transaction |

### Solution layout

| Project | Holds | May reference |
| --- | --- | --- |
| Service.Domain | aggregates, value objects, domain events, named refusals | nothing |
| Service.Application | commands with their handlers, event handlers, queries with their result shapes, ports, integration event records and the mappers from domain events to them | Domain, chassis abstractions |
| Service.Infrastructure | EF Core, repositories, query handlers, gRPC clients generated from the proto files of the services it calls, S3 and OpenBao clients, the screen notifier | Application, Domain, chassis |
| Service.Api | REST endpoints, the gRPC service generated from its own proto file, Kafka consumers, the SignalR hub, Program.cs | Application, and Infrastructure only to wire it up |

### Tests

| Kind | Proves | Runs against |
| --- | --- | --- |
| Domain unit tests | every rule and every refusal of an aggregate | the domain alone |
| Handler tests | a command changes the right rows and writes the right outbox row, and a query returns the right shape | a real PostgreSQL in a container |
| Consumer tests | an event read twice changes state once, and a broken event reaches the dead-letter topic | real PostgreSQL and Kafka in containers |
| Contract tests | REST answers match the OpenAPI file, gRPC matches the proto file, sample events match their schema | the service started in memory |
| Architecture test | project references point inwards, and Application references no EF Core | the compiled assemblies |

### Settings

| Setting | Comes from | Rule |
| --- | --- | --- |
| Addresses of other services, topics, consumer group | environment variables | bound to an options class that is validated at start |
| Keycloak authority and audience | environment variables | no default, so a missing value stops the start |
| Deadlines and timeouts | environment variables | a default in code, taken from the numbers above |
| Database password | a file mounted from a Secret | read again every minute, never an environment variable |
| Client secret for calls to other services | a file mounted from a Secret | read by the chassis, which caches the client token and renews it early |

### Folders

> Folders follow features, never file kinds. One folder holds everything one use case needs, so no folder is a flat list of every handler, every endpoint or every repository. Feature folders are plural, so a namespace never carries the name of its class. Test projects mirror the same folders.

#### Service.Api

```text
Endpoints/
  {Feature}/
    {Feature}Endpoints.cs
    {UseCase}Request.cs
Grpc/
  {Service}GrpcService.cs
Consumers/
  {Topic}Consumer.cs
Hubs/
  {Service}Hub.cs
Program.cs
```

> One route group per feature. One consumer per topic.

#### Service.Application

```text
{Feature}/
  {UseCase}/
    {UseCase}Command.cs
    {UseCase}Handler.cs
    {UseCase}Validator.cs
    {EventType}Handler.cs
  {Question}/
    {Question}Query.cs
    {Question}Result.cs
IntegrationEvents/
  {EventType}.cs
  {EventType}Mapper.cs
Ports/
  I{Outside}.cs
DependencyInjection.cs
```

> An event handler sits in the folder of the command it sends. A query folder holds no handler.

#### Service.Domain

```text
{Aggregates}/
  {Aggregate}.cs
  {ChildEntity}.cs
  {ValueObject}.cs
  I{Aggregate}Repository.cs
  {Aggregate}Errors.cs
  Events/
    {Fact}.cs
Shared/
  Money.cs
```

> Named refusals of an aggregate live in its Errors file.

#### Service.Infrastructure

```text
Persistence/
  {Service}DbContext.cs
  {Aggregates}/
    {Aggregate}Repository.cs
    {Aggregate}Configuration.cs
  Migrations/
Queries/
  {Feature}/
    {Question}/
      {Question}Handler.cs
Clients/
  {OtherService}/
    {OtherService}Client.cs
Storage/
Secrets/
Push/
  {Service}Notifier.cs
DependencyInjection.cs
```

> Queries repeats the feature path of Application. A folder exists only when the service uses that slot.

### Hard spots

#### How a request finds its handler

_Your call_

An own mediator in the chassis. An endpoint sends a command or a query, the mediator finds its one handler in the container and runs the pipeline around it, validation, inbox, transaction and logging.

> Instead of MediatR, which needs a licence key. The mediator is a few small classes, written once in the chassis.

#### Where query handlers live

_Your call_

The query and its result shape stay in Application. The class that runs the query lives in Infrastructure, under Queries and the same feature path, and reads the DbContext directly. Application references no EF Core.

> Instead of an interface over the DbContext declared in Application, which would make Application reference EF Core and see read rows such as a balance view.

#### Who signs people in and who checks

_Your call_

Keycloak is the one place that signs people in and holds users, passwords and roles. The gateway passes the token on untouched. Every service checks it with the JWT bearer handler of ASP.NET Core and checks roles with authorization policies on its route groups. No service stores users.

> Instead of ASP.NET Core Identity, which would be a second user store. Between backends a service sends its own client token, because a token is bound to one audience.

#### How a domain event leaves the service

_My proposal_

The aggregate keeps its domain events. A SaveChanges interceptor in the chassis turns each one into an outbox row through its mapper, inside the same transaction.

> Instead of handlers writing outbox rows by hand, which is easy to forget.

#### How a refusal travels

_My proposal_

A handler returns a result that is a value or a named refusal. The adapter maps it to a 4xx answer or a gRPC status. Exceptions are for bugs and outages only.

> Instead of exceptions for business refusals, which hide the paths that are expected.

#### How queries read

_My proposal_

Query handlers project straight from the DbContext into response shapes, without tracking and without aggregates.

> Instead of loading aggregates only to read them. One database serves both sides, so nothing has to be kept in sync.

#### How handlers are tested

_My proposal_

Against a real PostgreSQL and a real Kafka, started in containers for the test run.

> Instead of an in-memory database or mocks, which accept SQL and transactions that the real database refuses.

#### How REST endpoints are written

_My proposal_

Minimal API endpoints, one file per feature, mapped as one route group.

> Instead of controllers. Either works, because an endpoint only reads the request, sends it to the mediator and maps the result.

#### The project name in code

_My proposal_

A C# project carries the name of its service only, as every sheet draws it, for example Ledger.Domain. The name Medata shows in the Java package com.medata.products and in image names, medata-{service}.

> Instead of a Medata prefix on every C# project, which would lengthen each namespace and say nothing new inside a repository of that name.
