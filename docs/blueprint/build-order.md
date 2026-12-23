# Build order

The order in which to build it, each phase ending in something you can click or see. The chassis comes first because every service runs on it, then the ledger, because every other module books through it. Every phase ends with a failure drill, and the first alert about a fictional customer appears in phase 6.

#### Merge the catalog into products

_Phase 0_

One Spring Boot service with both entities and one database, the foreign key restored, the replica table and /internal endpoints removed. Then TestCategory and LabTest become ProductCategory and Product, with limits and fees as BigDecimal. Spring Boot moves to 4.1 or newer in the same step, and Spring Cloud leaves the pom.

Done when

web/catalog lists products through a compose setup cut down to products, its database and the web image.

**Built by**

An agent, with your review of each step

#### Platform skeleton

_Phase 1_

Free memory measured first, with the IDE and a browser open. Then a kind cluster with namespaces and memory limits, CloudNativePG, Strimzi Kafka, SeaweedFS, Keycloak with the realm from git, OpenBao with a static-key seal, and Prometheus with Grafana. products deployed behind NGINX.

Done when

You sign in through Keycloak and see the products at /products/, and a test event written to Kafka can be read back. A QUERY request sent through the door reaches products, whatever products answers. Drill, restart the laptop and see everything come back without typing unseal keys.

**Built by**

Agent, with you reviewing

#### Chassis and ledger

_Phase 2_

The chassis package with the outbox relay, inbox, failure handling, gRPC client defaults, token cache, screen push and telemetry, and the service template. Then the ledger built from it, with two database roles, a migrations Job, cards, and the postings and accounts topics.

Done when

A transfer between two fictional accounts books two postings that sum to zero, and the same request sent twice books once. Drill, stop Kafka during bookings and see the relay catch up with nothing lost.

**Built by**

Agent, with you reviewing closely

#### Onboarding and screening

_Phase 3_

onboarding-app from the template with the KYC form, customer_token, ID scans under pending/ and the account saga. compliance-app with sanctions screening, a hand-seeded test list and a first case screen. Shared fixtures for customers and cards. products gets its gRPC face, written by you in Java. Redis arrives here as the backplane, with the first hub.

Done when

A fictional customer on the test list is stopped and lands in the case queue, everyone else sees opening, then the IBAN. Drill, stop Keycloak and OpenBao for two minutes and see calls go on with cached tokens.

**Built by**

Agent

#### System paths

_Phase 4_

APISIX, payments-api with its gRPC deadlines, cards-api with card tokens, clearing-api, external-data-api, the ledger reading card and clearing topics through its inbox, and bank-simulator playing compressed business days.

Done when

A simulated business day of transfers, card payments and clearing sessions is booked, and a session sent twice books nothing twice. Drill, restart the records cluster mid-day and see readers pause and resume with nothing on a dead-letter topic.

**Built by**

One agent per API

#### Consume and timeline

_Phase 5_

Airflow from its Helm chart with the KubernetesExecutor, the pod template and a service account per kind of job, task logs in SeaweedFS, consume DAGs generated from topics.yaml, the Presidio pool, the pseudonymise library with the bridge table, and the nightly product list over gRPC.

Done when

One customer's KYC profile, postings and card payments sit under one token, and no name, PESEL, IBAN or card number exists anywhere in the warehouse. Drill, kill a consume pod mid-run and see the next try read the same events without doubling them.

**Built by**

Agent

#### Alerts

_Phase 6_

The rules DAG with alert keys and business-time windows, reconciliation with its watermark, alerts published by team, the case screen with its push, identity from onboarding in the analyst's browser, four-eyes approval, breaks in the ledger screen, and Tempo.

Done when

The simulator's money mule shows up as one case with its evidence on an open screen, a test entry removed by hand shows up as a reconciliation break, and one trace follows a transfer to its alert. Drill, publish an alert twice and see one case.

**Built by**

Agent

#### Credit

_Phase 7_

credit-app from the template, the payout saga and the early warning rule.

Done when

A loan is paid out through the saga, and a customer whose salary stops gets an early warning.

**Built by**

Agent

#### Statistics and reporting

_Phase 8_

anonymise job, Grafana dashboards on the statistics schema, then Superset on the same schema, and the above-threshold report found on tokens and completed with names in compliance.

Done when

A manager sees turnover per product by age band with small groups gone, and compliance sees the month's above-threshold transactions with names on its own side.

**Built by**

Agent

#### Hardening

_Phase 9_

Default-deny network policies, Kafka access lists, Loki, freshness dashboards, dead-letter redrive, retention jobs with customer.erased, and a load test with the simulator.

Done when

An event that fails validation lands on a dead-letter topic and the redrive command brings it back once fixed. A customer past retention disappears from every database and from the warehouse.

**Built by**

Agent, with you reviewing
