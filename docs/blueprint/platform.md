# Platform

How the parts are packed into Kubernetes, how they reach each other and what holds them together.

**namespace**

#### edge

- edge-web, NGINX
- edge-api, Apache APISIX

**namespace**

#### apps

- onboarding-app, backend + web
- credit-app, backend + web
- compliance-app, backend + web
- products + web/catalog
- Superset, from phase 8

**namespace**

#### core

- ledger, backend + back-office web

**namespace**

#### ingest

- payments-api
- cards-api
- clearing-api
- external-data-api
- bank-simulator

**namespace**

#### kafka

- Strimzi operator
- One Kafka node, broker and controller
- KafkaTopic and KafkaUser objects from git

**namespace**

#### pipeline

- Airflow api-server, scheduler with the KubernetesExecutor and dag-processor, no triggerer
- Task pods, one per running task, at most four at once

**namespace**

#### platform

- Keycloak, with the realm from git
- OpenBao, with a static-key seal
- SeaweedFS
- Redis, one pod without a volume
- CloudNativePG, clusters records, warehouse and platform
- External Secrets Operator

**namespace**

#### observability

- OpenTelemetry Collector
- Prometheus with Strimzi's Kafka Exporter
- Grafana
- Tempo, from phase 6
- Loki, from phase 9

## How parts talk

Four styles cover every arrow on the map. The contract column names the file an agent reads before it writes either side.

| Style | Between | Protocol | Contract | Used when |
| --- | --- | --- | --- | --- |
| Edge call | a browser or an outside system and a service, through NGINX or APISIX | HTTP, REST and JSON | OpenAPI file | someone outside waits for an answer |
| Internal call | one backend and another | gRPC on HTTP/2, Protobuf messages | proto file | a service needs an answer now, within a deadline |
| Event | a service, Kafka and every reader | Kafka, JSON in one envelope | JSON schema | a fact already happened, or the answer can wait |
| Push | a backend and its open screens | SignalR over WebSocket, with a Redis backplane between replicas | the list of hub messages | a screen must change without a reload |

### Rules for calls

- REST and JSON exist only at the edge. A service with a screen answers its own Angular app over REST, through NGINX, and a system API answers outside systems through APISIX.
- Backends call each other over gRPC, the Java catalog and the Python pipeline included. One proto file per service is the contract, and clients for C#, Java and Python are generated from it.
- Every gRPC call has a deadline, and a service passes the time that is left on to the calls it makes. A call is repeated only when the callee was unreachable, and only when repeating it is safe.
- A gRPC client finds the pods through a headless Service and spreads its calls over them itself. A normal Kubernetes Service balances connections, and gRPC keeps a single one.
- A service with both faces listens twice, HTTP/1.1 for REST and HTTP/2 for gRPC, because the two cannot share a port without TLS.
- A gRPC call carries the caller's client token as metadata, and the callee checks its audience like any other token.

## Kafka topics

The map leaves out the version suffix. Each topic has exactly one writer, and each reader is a consumer group named after it. The two topics the ledger books from get two partitions, so two ledger replicas can share the work.

| Topic | Written by | Read by | Key | Partitions | Kept |
| --- | --- | --- | --- | --- | --- |
| customers.v1 | onboarding-app | ledger, pipeline | customer number | 1 | 7 days |
| loans.v1 | credit-app | ledger, pipeline | customer number | 1 | 7 days |
| aml.cases.v1 | compliance-app | pipeline | case id | 1 | 7 days |
| postings.v1 | ledger | pipeline | account number | 1 | 7 days |
| accounts.v1 | ledger | onboarding-app, credit-app, pipeline | customer number | 1 | 7 days |
| payment.orders.v1 | payments-api | pipeline | account number | 1 | 7 days |
| card.transactions.v1 | cards-api | ledger, pipeline | card token | 2 | 7 days |
| clearing.transfers.v1 | clearing-api | ledger, pipeline | account number | 2 | 7 days |
| fx.rates.v1 | external-data-api | pipeline | currency pair | 1 | 7 days |
| sanction.lists.v1 | external-data-api | compliance-app | list name | 1 | 7 days |
| alerts.aml.v1 | rules job | compliance-app | customer token | 1 | 7 days |
| alerts.credit.v1 | rules job | credit-app | customer token | 1 | 7 days |
| alerts.ops.v1 | rules job | ledger | reference | 1 | 7 days |
| dlt.{reader} | each reader | a person, after a Grafana alert | same as the source | 1 | 7 days |

### Rules for events and schedules

- A topic's event schema is its contract with every reader, versioned like an API. Fields are added, never renamed in place. A breaking change gets a new topic with the next version, the producer writes both until every reader has moved, and the old one is retired after its retention.
- Every event has the same envelope, an event id, type, schema version, the business time it happened and its key, with the traceparent in a Kafka header. Types for C# and Python are generated from the schemas, and CI checks sample events against them.
- Each service writes a row and its outbox row in one database transaction. One relay per service publishes the outbox, held by a Postgres advisory lock so two replicas never publish at once, with an idempotent producer. A row is marked published only after Kafka confirms and is kept 30 days, so republishing since a given time is one command.
- Every reader keeps an inbox of handled event ids or a unique index, so an event read twice counts once.
- Events with the same key land in one partition and are read in order. Money is keyed by account, customers and accounts by customer number, cards by card token.
- A reader tells two failures apart. When its database or a service it needs is down, it pauses, retries with backoff and reports not ready. Only an event that can never be processed, such as one that fails validation, goes to its dead-letter topic, and a redrive command sends it back once fixed.
- Each consume DAG runs every 15 minutes. The rules DAG runs once, five minutes after each tick.
- Every call and event carries a traceparent header, so one trace follows a transfer from the channel to the alert.

### Traffic rules, everything else denied

| From | To | Why |
| --- | --- | --- |
| edge, NGINX | apps, core | staff reach the apps and the ledger screen, WebSocket upgrades included |
| edge, APISIX | ingest | calls and files from other systems |
| ingest, payments-api | core, ledger | booking requests over gRPC, only from its service account |
| apps, ingest | apps, compliance, onboarding and products | screening, customer lookups and catalog reads, over gRPC |
| pipeline | apps, products | the product list over gRPC, once a night |
| apps, core, ingest | platform, own database, SeaweedFS | their own records and files, compliance also reads screening-lists |
| apps, core, ingest, pipeline | kafka | their topics, with their own Kafka user |
| pipeline | platform, warehouse and OpenBao | tokens and results |
| pipeline, task pods | pipeline, the Airflow API server | task state, since a task never touches the metadata database |
| pipeline | platform, SeaweedFS | task logs, in a bucket of their own |
| apps and core, backends with a hub | platform, Redis | pushes between replicas |
| everything | platform, Keycloak and OpenBao | tokens and secrets |
| everything | observability, collector | telemetry |

#### Kafka in plain words

- A topic is an append-only log. Events stay for the retention time, whether anyone read them or not.
- Every reader is a consumer group with its own position, called an offset, so the ledger and the pipeline read the same card transaction independently.
- Events with the same key land in the same partition and are read in order.
- A consumer group shares a topic's partitions among its replicas. With two partitions at most two replicas work at once, and a third one waits.
- RabbitMQ deletes a message once a reader confirms it. Kafka keeps it, so a reader can go back and read again.

#### Identity in Keycloak

- One realm for the bank, exported to git and imported at start, with a test user per role, so an agent can test one service alone.
- Every Angular app is a public client with code flow and PKCE.
- Every backend checks the audience of the token it receives. The compliance app's token also carries onboarding's audience, because its screen looks up customers by token there.
- Outside systems, providers, calling services and the pipeline use client credentials, and cache their token until shortly before it expires.
- Approver roles back the four-eyes rule, and backends check that the approver is not the author.

#### Secrets and tokens in OpenBao

- Pods log in with their Kubernetes service account.
- Each service has a static database role whose password OpenBao rotates every 24 hours. External Secrets writes it into a Secret mounted as a file, and Npgsql's periodic password provider reads the file again every minute.
- Transit keys customer-token, account-token and card-token only compute HMACs and cannot be exported.
- OpenBao unseals itself at start with a static key, so a laptop restart needs nobody to type unseal keys.
- Strimzi creates one Kafka user and password per service from a KafkaUser object.

#### Telemetry

Services with the OTel SDK

OTel Collector

Prometheus, later Tempo and Loki

Grafana

- Business metrics such as bookings per minute, alerts per rule and reconciliation breaks per session.
- Every stage reports how old its events are, measured from the business time they happened. The oldest unpublished outbox row and the consumer lag per reader tell whether the loop keeps up.
- A consume run longer than 15 minutes and the first event on any dead-letter topic raise an alert.

#### Running it locally

- A kind cluster on your machine.
- cloud-provider-kind runs on the laptop beside it and gives both front doors an address.
- Helm charts for Strimzi, Airflow, Keycloak, OpenBao, SeaweedFS, CloudNativePG and the telemetry stack.
- Kustomize for our own services, for edge-web and for Redis, every pod with memory requests and limits.
- Your machine has 15 GB of memory. An estimate, not a measurement, puts phase 1 near 7 GB, so each phase starts by measuring free memory, and kubectl top is part of its done check.
- Kafka and Keycloak get explicit memory limits, because both size their Java heap from the container limit.
- compose.yaml is cut down to products, its database and web/catalog for phase 0, and leaves main in phase 1, when kind takes over. The lab tags keep their own copy.
