# Service boundaries

A service is everything inside one box on the map, its screen, its code and its database, built and deployed by one agent. Other parts reach it only through its REST API, its gRPC service or its topics. Any arrow that crosses the edge of a box is a contract.

#### Its database is private

No other service reads its tables, and neither does the pipeline. A table can change freely, as long as the API and the events stay the same.

#### Two ways in and out

Questions and commands that need an answer now go through its API, REST for screens and outside systems and gRPC for other services. Facts that already happened leave as events on its own topics. A request that can wait, such as opening an account, travels as an event and gets its answer as an event.

#### One writer per fact

Each topic has exactly one writer. The ledger alone books money and knows which card belongs to which account, and onboarding alone knows whose token is whose.

#### Contracts and the chassis are the only shared code

OpenAPI files, proto files, JSON schemas of the events and the shared fixtures live in one contracts folder. Outbox, inbox, failure handling, token caching and telemetry live in one versioned NuGet package, the chassis. Services never share entity classes or a database.

#### Deployed on its own

Each service has its own image, Kustomize folder, Keycloak client, Kafka user and database role, and pins its own chassis version, so it can be rebuilt and redeployed without the others.

#### What is not a service

Airflow jobs are code in one DAG repository, run by one Airflow. Keycloak, OpenBao, Kafka, Postgres and Redis are shared platform that we configure, not build.

## Who owns what

| Service | Own database | Answers over REST | Answers over gRPC | Calls over gRPC | Writes topic | Reads topics |
| --- | --- | --- | --- | --- | --- | --- |
| onboarding-app | onboarding | its own screen, customer by token for the compliance screen | customer lookup | compliance-app, products | customers | accounts |
| credit-app | credit | its own screen | none | onboarding-app, products | loans | alerts.credit, accounts |
| compliance-app | compliance | its own screen | name screening | none | aml.cases | alerts.aml, sanction.lists |
| products | products | the catalog screen | product catalog and limits | none | none | none |
| ledger | ledger | its own screen | bookings for payment orders | none | postings, accounts | customers, loans, card.transactions, clearing.transfers, alerts.ops |
| payments-api | payments | payment orders from APISIX | none | compliance-app, ledger | payment.orders | none |
| cards-api | cards | card transactions from APISIX | none | none | card.transactions | none |
| clearing-api | clearing | session files from APISIX | none | none | clearing.transfers | none |
| external-data-api | external | lists and rates from APISIX | none | none | fx.rates, sanction.lists | none |
| Airflow jobs, not a service | warehouse schemas | none | none | products, once a night | alerts.aml, alerts.credit, alerts.ops | every records topic |

> Every service also uses Keycloak, OpenBao, Postgres and telemetry. The layers on the map show how.

## Adding a module

Adding a module is the real test of this architecture. Most of the work comes from templates, so a module built by an agent looks like every other one.

| Touch point | Where it lives | Made by |
| --- | --- | --- |
| Code, Dockerfile, health checks, telemetry | the new service folder | dotnet new bank-service, on the chassis |
| OpenAPI file, proto file and event schema | contracts | by hand, then generated types |
| Kustomize folder, service account, network policy rows | deploy | the Kustomize component service-base, given one name |
| Database, roles and the migrations Job | CloudNativePG and OpenBao config | service-base |
| Keycloak client and roles | realm export in git | by hand, one block per service |
| KafkaTopic, KafkaUser, access list, dead-letter topic | kafka folder | one entry in topics.yaml |
| Consume DAG and pseudonymise mapping | DAG repository | DAG generated from topics.yaml, mapping by hand |
| Alert rule and its team | rules/{team}/{rule}.sql | the folder names the team |
| Route file for the screen and its API | the Kustomize folder of edge-web | by hand, one file per app, services with a screen only |
| Access to Redis and a channel prefix | the Kustomize folder of the service | service-base, services with a hub only |
| APISIX route and limits | edge-api config | by hand, system APIs only |
| Lag and freshness panels | Grafana | one dashboard template |
| Simulator script | bank-simulator | by hand, system APIs only |
