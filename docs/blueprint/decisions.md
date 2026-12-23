# Decisions

What you decided, where the design hits a limit, and the choices that are still open. Every open card has my pick and why. Your answer moves a card from pink to blue.

## Waiting for your decision

#### Nothing is open

> Every card that stood here has been decided and moved to your decisions.

## Corrections and limits

#### gRPC needs its own load balancing

A Kubernetes Service spreads connections, and a gRPC client keeps one. Left alone, every call from one pod lands on the same replica. Each client resolves a headless Service and rotates over the pods.

#### Keys come from the producer's own data

An event can only carry a key its writer knows when it writes. onboarding did not know the account when it saved the customer, and cards-api never knows it. The ledger opens accounts and issues cards, so it publishes the link on accounts.

#### Money is summed only from postings

A card payment arrives as a card event and again as the posting the ledger books from it. Rules take amounts only from postings, the other topics add details.

#### An outage is not a poison message

Three failures in a row during a database restart say nothing about the event. Readers pause on outages and send only events that can never work to the dead-letter topic.

#### Rules count in business time

The simulator plays a day in minutes. A rule that says 48 hours counts the business time every event carries, never the clock of the machine.

#### Every alert has an identity

Without an alert key a customer above a threshold gets a new alert every 15 minutes. With the key it is one alert per rule, customer and period.

#### One Kafka node can lose seconds

Kafka acknowledges before the data reaches the disk and relies on replication for safety. A pod restart keeps the data, a crash of the whole laptop may drop the last seconds, and republishing from the outbox covers that.

#### Memory decides the order

An estimate puts phase 1 near 7 GB against about 6 GB free. Tempo, Loki and Superset wait, and each phase measures before it adds more.

#### Volume is not the reason for Kafka

A simulated bank sends far fewer messages than RabbitMQ handles, and RabbitMQ's topic exchanges already route messages by topic. Kafka earns its place with a retained log, many independent readers and reading again after a bug.

#### A service's database is private

The first banking round let Airflow read export views in every service's database. In a microservice design nobody reads another service's tables, so facts now leave as events.

#### Celery on Kafka is experimental

Celery lists Kafka as an experimental broker. Without RabbitMQ, Airflow runs every task in a pod of its own.

#### Kafka holds personal data

Records topics carry customer numbers and account numbers for seven days, so Kafka is part of the bank records, with an access list on every topic.

#### Screening cannot run on tokens

Sanctions and PEP checks match names fuzzily, which only works on real text. They run in compliance, before pseudonymisation, and only a flag moves on.

#### Card fraud in real time is out of scope

Blocking a card payment before it is approved takes milliseconds, while this pipeline runs every 15 minutes. It fits AML monitoring, which banks run in batches.

#### A balance is computed, never edited

The ledger stores postings and derives balances from them. A wrong posting is cancelled by a reversal entry.

#### Money is never a double

LabTest keeps its ranges as double. In the product catalog limits and fees become BigDecimal, and every amount in C# is a decimal.

#### The system flags, a person decides

GDPR article 22 protects people from decisions with legal effects made only by automated processing. Alerts and early warnings go to a person, who decides on reports, loans and blocks.

#### Agent-built modules change a project rule

CLAUDE.md in the repository still says you type all code by hand. You decided that agents write the code, so that line is rewritten in the cleanup of main, before the first agent starts.

#### This replaces the medical direction everywhere

VISION, ARCHITECTURE, README and the catalog entities are medical. After you approve this blueprint they need a rewrite and an ADR.

#### Real banks do not receive JSON

Card networks speak ISO 8583 messages and clearing houses have their own file formats. JSON shaped after them is fine for a simulator.

#### Airflow keeps pipelines as code, not as rows

DAGs are Python files in git. Postgres holds every run and task, not the pipeline definitions.

#### The community ingress-nginx controller is retired

Its last fixes came in March 2026. NGINX stays, as a plain NGINX deployment with no controller.

#### Prometheus alone keeps only metrics

Traces and logs need an OpenTelemetry Collector, Tempo, Loki and Grafana beside Prometheus.

#### Eureka, Config Server and Spring Cloud Gateway duplicate Kubernetes

Service DNS, ConfigMaps with OpenBao and the two front doors do their jobs.

## Your calls, as I understood them

#### Banking instead of medicine, with a ledger

_Your call_

A bank's data and compliance platform with a small core ledger. The blocks and the loop stay as they were.

#### Two inputs

_Your call_

People are bank staff. Machines are other systems such as online banking, the card processor and the clearing house.

#### Two front doors

_Your call_

Staff through NGINX, other systems through Apache APISIX.

#### Apps for people are mostly forms

_Your call_

Angular forms saved straight into each app's own Postgres. SeaweedFS only for attachments such as ID scans and payslips.

#### One API per system type

_Your call_

A separate module with no screen, for payment orders, card transactions, clearing files and outside data.

#### Pipelines start from the source

_Your call_

One consume DAG per source topic. Everything after it is shared, so tokens match across modules.

#### Analysis means alerts about a customer

_Your call_

Rules over transactions and what the customer declared at onboarding, linked by a token that a thief cannot read.

#### How, not what

_Your call_

The system exists to learn architecture. What a service does stays small. How it does it gets the effort, communication between modules, asynchronous processing, scaling and failures.

#### Airflow with Python jobs

_Your call_

Including pseudonymisation and anonymisation.

#### Merge category and lab-test

_Your call_

They change together. Merged, they become the product catalog.

#### C# for modules, Angular for screens

_Your call_

Python only for pipeline jobs, Java only for the merged catalog.

#### Keycloak, OpenBao, Prometheus, Kubernetes, a broker

_Your call_

Identity, secrets, metrics, the cluster and a message broker. The broker is Kafka.

#### A microservice architecture

_Your call_

Each service with clear edges, its own database and its own deployment.

#### The ledger links accounts and cards

_Your call_

It hears about new customers, opens their accounts, issues cards and publishes the link on accounts.

#### Compressed business days

_Your call_

The simulator plays a day in minutes, and every event carries its business time.

#### A shared chassis

_Your call_

One versioned NuGet package for outbox, inbox, failure handling, tokens and telemetry, beside the contracts.

#### Analysts get pushed

_Your call_

New cases, breaks and warnings appear on open screens over SignalR.

#### Failure drills in every phase

_Your call_

Kafka, Keycloak, OpenBao, a Postgres cluster and Airflow are each stopped on purpose once, with the expected result written down.

#### Database passwords rotate, roles stay

_Your call_

Static roles with a password OpenBao rotates, instead of a new role for every pod.

#### Products by call for now

_Your call_

The pipeline reads the product list over gRPC once a night. Log compaction waits for a later round.

#### HTTP at the edge, gRPC inside

_Your call_

Browsers and outside systems speak REST. Backends call each other over gRPC, the Java catalog included.

#### AML alerts never close themselves

_Your call_

A person closes an AML case. Only reconciliation breaks close when the match arrives.

#### DDD, Clean Architecture and CQS

_Your call_

Every C# service has the same four projects, a domain with aggregates, and separate handlers for commands and queries. One database serves both sides. Two databases kept in sync are ruled out.

#### A diagram for every part

_Your call_

Every service and every block gets its own diagram and sheet, even when it repeats the pattern. What is on neither is not part of the design, so an agent has nothing to guess.

#### Own mediator, no MediatR

_Your call_

Requests reach their handlers through a mediator written once in the chassis. MediatR is ruled out because it needs a licence key.

#### Folders by feature

_Your call_

Every project groups its files by feature and use case. No folder is a flat list of handlers, endpoints or repositories.

#### Ready-made parts before hand-written ones

_Your call_

Sign-in, token checks and similar plumbing come from Keycloak and the framework. The mediator is the one piece written by hand.

#### Keycloak is the only sign-in

_Your call_

No service stores users or passwords. The gateway passes the token on, and each service checks it with the token handler of the framework.

#### Orders to other banks are booked

_Your call_

The ledger credits its internal clearing account when the creditor IBAN belongs to another bank. No outgoing clearing file is built.

#### aml.cases is keyed by the case id

_Your call_

compliance-app holds no customer number. The customer token travels as a field when the case has one.

#### The ledger refuses minors and unknown currencies

_Your call_

An account is refused when the customer is under 18 or the currency has no books. Onboarding checks neither, so the refusal branch of the saga has real cases.

#### Bureau reports are cut

_Your call_

The analyst decides from the form and the payslips. external-data-api only takes lists and exchange rates in.

#### Four packages in Java

_Your call_

products gets api, application, domain and infrastructure as packages of one Maven module, with feature folders inside. The flat lab layout goes.

#### Spring Boot 4.1 or newer for products

_Your call_

The catalog moves up during the merge and takes its gRPC starters from Spring Boot itself.

#### A Redis backplane carries the push

_Your call_

The Redis backplane of SignalR takes a push from the replica that made a change to the screens of every replica.

#### A pod per Airflow task

_Your call_

The KubernetesExecutor starts one pod for every task of the pipeline.

#### An Angular app per team

_Your call_

Each team has its own Angular app, with its own bundle, base path and Keycloak client. No shell is shared.

#### A workspace per Angular app

_Your call_

Every app is its own Angular workspace with its own package.json, as web/catalog is today. None is shared.

#### A package registry for shared code

_Your call_

The shared package of the screens is published to a package registry, and every app installs it by its version.

#### GitHub Packages as the registry

_Your call_

The packages live in GitHub Packages. Every install needs a token and the internet.

#### A workflow publishes the packages

_Your call_

A tag starts a GitHub Actions workflow that publishes with the token of its run. No person holds a token that may write.

#### An AML approver is also an analyst

_Your call_

The role aml-approver includes aml-analyst, so an approver reads the case and sees whose it is.

#### Forms ask their own backend for products

_Your call_

The onboarding and the credit form get their product list from their own backend, which asks products over gRPC. The browser does not ask the catalog.

#### An approver can also reject

_Your call_

In the ledger, in compliance and in credit an approver who does not agree rejects with a reason. A report and a decision go back to the analyst, and a correction ends as rejected.

#### Customer search goes by QUERY

_Your call_

The search text travels in the body of QUERY /customers, the HTTP method for a read with a body. If the door does not pass it, the search becomes POST /customers/search with the same body.

#### Plain NGINX as the door for staff

_Your call_

The door for staff is a plain NGINX Deployment with a configuration written by hand, one server file and one route file per app. No Gateway API and no controller, so less infrastructure stands before the architecture itself.

#### The project stays Medata, in this repository

_Your call_

The repository keeps its history and the tags lab-1 to lab-7, and the name stays Medata. The medical documents are rewritten before the first agent starts. The lab services leave main after phase 0, because products is merged from two of them.

#### kind as the local cluster

_Your call_

The cluster on the laptop is kind, plain Kubernetes with nothing added. Nothing has to be switched off, and what runs here runs on any Kubernetes.

#### cloud-provider-kind gives the doors an address

_Your call_

Both front doors get a Service of type LoadBalancer, as they would in a cloud. On the laptop cloud-provider-kind serves them, and it runs as long as the cluster is used.

#### Spring Cloud gateway, discovery and config are retired

_Your call_

The door, Service DNS and ConfigMaps with OpenBao do their jobs. The three services leave main after products is merged, compose.yaml follows in phase 1, and labs 4 to 7 stay reachable through their tags.

#### Kafka is the only broker

_Your call_

Every event travels on Kafka, and RabbitMQ is removed. Two independent readers, the ledger and the pipeline, share one retained log and can read it again within seven days.

#### The pipeline reads events, written through an outbox

_Your call_

A service saves a change and its event in one transaction, and a relay moves the event to Kafka. The pipeline reads Kafka only and never logs in to the database of a service.

#### Payment orders wait for the ledger, everything else is an event

_Your call_

payments-api calls BookOrder over gRPC and waits, because an order may be refused. Card transactions and clearing transfers are booked from Kafka through the inbox, and opening an account or paying out a loan runs as a saga.

#### Alerts travel as events, one topic per team

_Your call_

The pipeline sends an alert with its evidence to alerts.aml, alerts.credit or alerts.ops, and the service of that team stores it as its own case. No alerts-api exists, so a team keeps working when the warehouse is down.

#### The ledger keeps books in złoty only

_Your call_

Every account and every entry is in PLN. Exchange rates from fx.rates serve the rules only, for a threshold given in euro. An account keeps its currency field, so a second currency can come later.

#### A rule is one SQL query, run in the batch

_Your call_

Each rule is a file rules/{team}/{rule}.sql in git, run after every load of the pipeline. The rows it returns are the evidence. The simplest form for now, and a stream or a file of parameters can come later.

#### Telemetry arrives in stages

_Your call_

The collector, Prometheus and Grafana come in phase 1, Tempo in phase 6 and Loki in phase 9, because memory is short. Services send traces from the start. Until Loki comes, logs are read with kubectl logs, the access log of the door included.

#### Superset for managers, in a later phase

_Your call_

Managers get Superset on the anonymous statistics schema in phase 8. Grafana shows the first numbers before that. The memory Superset needs is measured before it is added.

#### Agents write the code, you decide

_Your call_

From phase 0 on, agents write the code in this repository from the sheets, and every decision that changes the design comes back to you. The chassis and the ledger of phase 2 go slower, with your review of each step, because they set the pattern the rest repeats.

#### Documentation in English only

_Your call_

Every document in the repository is written in English. The Polish copies of the lab documents stay reachable through the lab tags.

#### The files in the repository are the source of truth

_Your call_

The design lives in docs/blueprint as Markdown, one file per tab and one per deep dive. A change to the design is a change to these files, and the blueprint page is a snapshot of 23 December 2026.

#### How the plain NGINX door is run

_Your call_

Each app has one route file in the folder of the door. A route change rolls the door out again. Service names are read once, at the start. Metrics are counts, and the time of a request is in the access log. The door adds no span to a trace.

#### Query handlers in Infrastructure

_Your call_

A query and its result shape stay in Application, and the class that runs the query lives in Infrastructure. Application references no EF Core.
