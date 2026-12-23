# System map

Read it top to bottom. Staff and other systems call the services, every service keeps its own database and most write their facts to Kafka, and Airflow turns those facts into alerts that travel back through Kafka to the right team. Pick a layer to see one kind of connection, or click any box for its card.

System map. Nine services, each a box with its own database, sit in the namespaces apps, core and ingest behind NGINX and APISIX. Every service except products writes its own Kafka topics. The ledger reads customers, loans, card and clearing events and answers on accounts, which onboarding and credit read. Airflow reads every records topic and the product list, pseudonymises them into a customer timeline, runs SQL rules and publishes alerts to one topic per team, which compliance, credit and the ledger read. White arrows are REST calls over HTTP and lime arrows are gRPC calls between services. Keycloak, OpenBao, PostgreSQL, SeaweedFS and telemetry sit at the bottom, and layers show how each part uses them.

## Boxes on the map

| Id | Label | Kind |
| --- | --- | --- |
| people | People, bank staff | actor |
| edgeweb | NGINX, edge-web | gw |
| edgeapi | APISIX, edge-api | gw |
| machines | Machines, other systems | actor |
| apps | apps | ns |
| core | core | ns |
| ingest | ingest | ns |
| products | products, catalog, Java + Angular, products | svc |
| credit | credit, loans, C# + Angular, credit | svc |
| onboarding | onboarding, KYC, C# + Angular, onboarding | svc |
| compliance | compliance, AML, C# + Angular, compliance | svc |
| ledger | ledger, double-entry, C# + Angular, ledger | svc core |
| payments | payments, orders, C#, no screen, payments | svc |
| cards | cards, card processor, C#, no screen, cards | svc |
| clearing | clearing, Elixir files, C#, no screen, clearing | svc |
| external | external, lists, rates, C#, no screen, external | svc |
| kafka | Kafka | band |
| pipeline | pipeline, Airflow 3 jobs, code in one DAG repo, not services, airflow | ns |
| consume | consume, one DAG per topic | step |
| pseudo | pseudonymise, ids become tokens | step p2 |
| timeline | Customer timeline, warehouse, by token | zone |
| rules | rules, SQL in git | step p2 |
| alerts | Alerts, also the outbox | zone |
| anon | anonymise, groups of 5 or more | step p1 |
| stats | Statistics, warehouse | zone |
| superset | Superset, from phase 8 | gw |
| kc | Keycloak, sign-in, tokens | plat |
| bao | OpenBao, secrets, HMAC keys | plat |
| pg | PostgreSQL, CloudNativePG | pgg |
| pgrec | records, pg | pgs |
| pgwh | warehouse, pg | pgs |
| pgplat | platform, pg | pgs |
| s3 | SeaweedFS, files, S3 API | plat |
| obs | Telemetry, OTel Collector, Prometheus,, Grafana, later Tempo, Loki | plat |

## Connections

Every row is one line on the map. The kind says what travels on it.

### HTTP

REST and JSON over HTTP, only at the edge. Staff reach each app and the ledger screen through NGINX, outside systems reach the system APIs through APISIX, and open screens keep a WebSocket for updates. The compliance screen also asks onboarding whose token it is this way.

| From | To | Label |
| --- | --- | --- |
| People, bank staff | NGINX, edge-web |  |
| Machines, other systems | APISIX, edge-api |  |
| NGINX, edge-web | apps |  |
| NGINX, edge-web | ledger, double-entry | ledger screen |
| NGINX, edge-web | Superset, from phase 8 | dashboards |
| APISIX, edge-api | ingest |  |

### gRPC

Backend to backend, always gRPC on HTTP/2 with Protobuf messages, a client token from Keycloak and a deadline on every call. The Java catalog and the Python pipeline speak it too. Two calls show only on this layer, onboarding and credit reading the catalog.

| From | To | Label |
| --- | --- | --- |
| pipeline, Airflow 3 jobs, code in one DAG repo, not services | products, catalog | product list, nightly |
| payments, orders | ledger, double-entry | book |
| onboarding, KYC | compliance, AML | screen |
| payments, orders | compliance, AML | screen |
| credit, loans | onboarding, KYC | customer |

### Events

Facts after they happened. Each service writes its own topics through an outbox and each reader keeps its own position. The ledger reads new customers and approved loans and answers on accounts, and alerts travel back to the teams the same way.

| From | To | Label |
| --- | --- | --- |
| credit, loans | Kafka |  |
| onboarding, KYC | Kafka |  |
| compliance, AML | Kafka |  |
| ledger, double-entry | Kafka |  |
| ledger, double-entry | Kafka |  |
| payments, orders | Kafka |  |
| cards, card processor | Kafka |  |
| clearing, Elixir files | Kafka |  |
| external, lists, rates | Kafka |  |
| external, lists, rates | Kafka |  |
| Kafka | credit, loans |  |
| Kafka | credit, loans |  |
| Kafka | onboarding, KYC |  |
| Kafka | compliance, AML |  |
| Kafka | compliance, AML |  |
| Kafka | ledger, double-entry |  |
| Kafka | ledger, double-entry |  |
| Kafka | ledger, double-entry |  |
| Kafka | ledger, double-entry |  |
| Kafka | ledger, double-entry |  |
| Kafka | consume, one DAG per topic | every 15 minutes |
| Alerts, also the outbox | Kafka | publish by team |
| Alerts, also the outbox | Kafka |  |
| Alerts, also the outbox | Kafka |  |

### Databases

Where SQL runs. Each service speaks SQL only to its own database, the cylinder in its box. Every service database lives in the records cluster, the pipeline writes the warehouse, and Keycloak and Airflow keep their data in the platform cluster.

| From | To | Label |
| --- | --- | --- |
| apps | records | every service database |
| core | records |  |
| ingest | records |  |
| pipeline, Airflow 3 jobs, code in one DAG repo, not services | warehouse | warehouse schemas |
| pipeline, Airflow 3 jobs, code in one DAG repo, not services | platform | Airflow metadata |
| Keycloak, sign-in, tokens | platform | Keycloak data |

### Files

Files go to SeaweedFS over its S3 API, never into Postgres or Kafka. The apps keep ID scans, payslips and the sanctions lists they load, clearing-api keeps raw session files and external-data-api stores new lists.

| From | To | Label |
| --- | --- | --- |
| apps | SeaweedFS, files, S3 API | ID scans, payslips, list files |
| ingest | SeaweedFS, files, S3 API | clearing files, sanctions lists |

### Keycloak

Staff sign in through an OpenID Connect redirect to Keycloak, systems and services get a client token from it, and every backend checks each token with Keycloak's public keys. Airflow, Superset and Grafana use the same sign-in.

| From | To | Label |
| --- | --- | --- |
| People, bank staff | Keycloak, sign-in, tokens |  |
| Machines, other systems | Keycloak, sign-in, tokens |  |
| APISIX, edge-api | Keycloak, sign-in, tokens |  |
| apps | Keycloak, sign-in, tokens |  |
| core | Keycloak, sign-in, tokens | backends check tokens |
| ingest | Keycloak, sign-in, tokens |  |
| pipeline, Airflow 3 jobs, code in one DAG repo, not services | Keycloak, sign-in, tokens | Airflow sign-in |
| Superset, from phase 8 | Keycloak, sign-in, tokens |  |
| Telemetry, OTel Collector, Prometheus, | Keycloak, sign-in, tokens | Grafana sign-in |

### OpenBao

External Secrets reads each service's database password from OpenBao, which rotates it every day, and pods read it from a mounted file. onboarding-app, cards-api, the ledger and pseudonymise compute tokens with transit keys that never leave OpenBao.

| From | To | Label |
| --- | --- | --- |
| apps | OpenBao, secrets, HMAC keys |  |
| core | OpenBao, secrets, HMAC keys | database passwords and transit keys |
| ingest | OpenBao, secrets, HMAC keys |  |
| pseudonymise, ids become tokens | OpenBao, secrets, HMAC keys | HMAC batches |
| OpenBao, secrets, HMAC keys | records |  |

### Telemetry

Every service and Airflow send traces, metrics and logs over OTLP to the collector. Prometheus also scrapes Kafka consumer lag, Postgres and SeaweedFS, and Grafana shows all of it. Tempo and Loki join in later phases.

| From | To | Label |
| --- | --- | --- |
| NGINX, edge-web | Telemetry, OTel Collector, Prometheus, |  |
| APISIX, edge-api | Telemetry, OTel Collector, Prometheus, |  |
| apps | Telemetry, OTel Collector, Prometheus, | OTLP traces, metrics, logs |
| core | Telemetry, OTel Collector, Prometheus, |  |
| ingest | Telemetry, OTel Collector, Prometheus, |  |
| Kafka | Telemetry, OTel Collector, Prometheus, |  |
| pipeline, Airflow 3 jobs, code in one DAG repo, not services | Telemetry, OTel Collector, Prometheus, |  |
| PostgreSQL, CloudNativePG | Telemetry, OTel Collector, Prometheus, | Prometheus scrapes |
| SeaweedFS, files, S3 API | Telemetry, OTel Collector, Prometheus, |  |

### Other lines

| From | To | Label | Kind |
| --- | --- | --- | --- |
| credit, loans | products, catalog | catalog | rpcx |
| onboarding, KYC | products, catalog | catalog | rpcx |
| consume, one DAG per topic | pseudonymise, ids become tokens |  | mem |
| pseudonymise, ids become tokens | Customer timeline, warehouse, by token |  | sqlm |
| Customer timeline, warehouse, by token | rules, SQL in git |  | sqlm |
| rules, SQL in git | Alerts, also the outbox |  | sqlm |
| Customer timeline, warehouse, by token | anonymise, groups of 5 or more |  | sqlm |
| anonymise, groups of 5 or more | Statistics, warehouse |  | sqlm |
| Statistics, warehouse | Superset, from phase 8 | SQL reads | sqlm |

## Namespaces on the map

### Namespace apps

Four services for people, each an Angular app with its own backend and its own database. Arrows between them are gRPC calls with a client token. onboarding, credit and compliance write their own topics, products writes none. onboarding and credit hear back from the ledger on accounts, and credit and compliance read their alert topics. Click a service for its card.

### Namespace core

The ledger alone. Every other module books money through it, and nobody else may write its tables. It opens accounts and pays loans out when it reads customers and loans, and answers on accounts.

### Namespace ingest

One C# API per kind of outside system, with no screen, all behind APISIX. Each keeps its rows in its own database and writes its own topic. Payment orders also call compliance and the ledger directly, because the channel waits for an answer.

## How to read the map

REST calls, gRPC calls, events and the pipeline together. Pick a layer to see one kind of connection, or click any box for its card.

HTTP, REST and JSON

gRPC

Kafka event

SQL

files, S3 API

Keycloak, OpenID Connect

OpenBao

telemetry, OTLP

identifies customers, bank records

tokens only, pseudonymised

nobody can be singled out, anonymised

A cylinder is the service's own Postgres database, a dashed frame is a Kubernetes namespace.

#### How to read the map

Shapes

- A box with a cylinder is one service with its own database. Nothing outside the box touches that database.
- A dashed frame is a Kubernetes namespace.
- A pill is a step of an Airflow job, a rectangle with a colour bar is a table group in the warehouse.

Arrows

- A white arrow is a REST call over HTTP, from a browser or an outside system. A lime arrow is a gRPC call between services. Both wait for an answer.
- An arrow down into Kafka lands on the topic the service writes. An arrow up out of a topic goes to the service that reads it.
- The layer buttons show one kind of connection at a time.

Colour bars

- Pink, identifies customers.
- Lilac, tokens only.
- Sky, nobody can be singled out.

## Sources and groups on the map

### People

**Bank staff in a browser**

Branch advisors, credit analysts, AML analysts and operations staff. Mostly they fill in forms and work through alerts, sometimes they attach a scanned document. Keycloak roles decide what each of them may open.

- **Sends**
  - HTTPS to NGINX, signed in through Keycloak

### Machines

**Other systems, nobody clicking**

Everything that hands in data on its own. The online banking channel sending customers' payment orders, the card processor sending card transactions, the clearing house sending transfers from other banks, and data providers sending sanctions lists and exchange rates.

- **Sends**
  - Calls to APISIX with a client token from Keycloak
  - One file per clearing session
