# Pipeline

How events become one timeline per customer, alerts for three teams and statistics for managers, without a name ever reaching the warehouse. It is Python code in one repository, run by one Airflow, and it is not a service. Table names and the mapping per topic are a proposal.

## Diagram

Anatomy of the pipeline in three frames, one per kind of DAG. Every 15 minutes one DAG per topic reads its records topic from Kafka, the pseudonymise library turns numbers into tokens with OpenBao and cleans transfer titles, and the rows land in the timeline schema of the warehouse. Five minutes after each tick one DAG runs every rule on the timeline, stores new alert keys in the alerts schema, and its publish task sends them to the alert topic of each team, where the services of the teams read them. Every night the anonymise job turns the timeline into the statistics schema, and another job asks products for the product list. One Airflow runs all of it, each task in a pod of its own.

Frames: Every 15 minutes, per topic, 5 minutes after each tick, one DAG, Every night.

| Box | Title | Lines |
| --- | --- | --- |
| k1 | Records topics | nine topics on Kafka / Kafka user pipeline / group pipeline |
| k2 | OpenBao | HMAC with three keys / one batch call per key / keys never leave it |
| k3 | Data engineers | the Airflow screen / read the warehouse / role data-engineer |
| c1 | 1. Consume | reads from the committed offset / up to the end as the run began / a broken event goes to dlt.pipeline / commits only after the insert |
| c2 | 2. Pseudonymise | numbers become tokens, by OpenBao / titles go through Presidio / in memory, inside the same task / one library for every topic |
| c3 | 3. Timeline | event, one row per event id / account, the bridge to the customer / customer, the profile in bands / tokens only, never a name |
| r1 | 4. Rules | every SQL file in rules/ / counts in business time / returns key and evidence / one run at a time |
| r2 | 5. Alerts | unique on the alert key / a known key adds nothing / also the outbox / tokens and references only |
| r3 | 6. Publish | last task of the same DAG / sends unpublished alerts / to the topic of the team / then marks them as sent |
| af | Airflow 3, one for all three | every task runs in a pod of its own, at most four at once / a scheduler, a DAG processor and an API server, runs kept in the platform cluster |
| n2 | 7. Anonymise | ages become bands / dates become months / amounts become ranges / groups under five go |
| n3 | 8. Statistics | fact_turnover / fact_alert_outcome / dimension tables / read by Grafana only |
| n1 | Product list | asks products over gRPC / replaces the dictionary / no customer data |
| t1 | Alert topics | alerts.aml / alerts.credit / alerts.ops / one per team |
| t2 | Team services | store a case, a warning / or a break, then push |
| p1 | products | ListProducts / client pipeline |

| From | To | Kind |
| --- | --- | --- |
| k1 Records topics | c1 1. Consume | Kafka event |
| c1 1. Consume | c2 2. Pseudonymise | call inside the process |
| c2 2. Pseudonymise | k2 OpenBao | files and secrets |
| c2 2. Pseudonymise | c3 3. Timeline | SQL |
| c3 3. Timeline | r1 4. Rules | SQL |
| r1 4. Rules | r2 5. Alerts | SQL |
| r2 5. Alerts | r3 6. Publish | SQL |
| r3 6. Publish | t1 Alert topics | Kafka event |
| t1 Alert topics | t2 Team services | Kafka event |
| c3 3. Timeline | n2 7. Anonymise | SQL |
| n2 7. Anonymise | n3 8. Statistics | SQL |
| n1 Product list | p1 products | gRPC |

Legend: lilac bar, written once and shared by every DAG, or only configured. Each dashed frame is one kind of DAG with its own schedule. The brighter boxes are schemas of the warehouse.

#### Must do

- Read every records topic and keep every event once, under tokens instead of names and numbers.
- Join everything a customer did, from every source, into one timeline.
- Run every rule after each load and turn each new finding into one alert for the right team.
- Send each alert to its team as an event, with its evidence.
- Turn the timeline into statistics in which nobody can be singled out.

#### Must hold

- A fact is in the timeline at most 20 minutes after it reached Kafka. A consume run starts every 15 minutes and finishes within 5.
- An alert is on its topic at most 25 minutes after the fact that caused it reached Kafka, while every consume run finishes within 5 minutes.
- An event read twice is stored once, and a finding found twice is one alert.
- No name, PESEL, address, IBAN, account number or card number is ever written to the warehouse.
- The same customer gets the same token from every source, today and after a restart.
- A rule run again over the same timeline raises no new alert.
- A missed tick loses nothing. A run reads from its committed offset, so the next run takes what the missed one left.
- The pipeline may be down for up to 7 days without losing an event, which is how long the topics keep them.
- A stopped pipeline never stops a service. Only new alerts and statistics wait.
- A broken topic never stops the others, because each has its own DAG.
- At most four task pods run at once, and only one of them holds the language model.
- A task pod starts within 30 seconds, and that time is part of the 5 minutes of a run.
- A task pod carries only the secrets of its own job. A rules pod cannot ask OpenBao for a token.
- The log of a task outlives its pod, and it holds no personal data.
- One tick carries up to 90 000 events, the 100 per second the backbone allows, and each run still finishes within 5 minutes.
- The pipeline raises alerts and never closes them. A person closes a case, and the ledger closes a break.
- Statistics show no group smaller than five customers.
- Each job has its own database role and sees only the schemas it needs.

### Tables in the warehouse

| Table | Schema | Holds | Rule |
| --- | --- | --- | --- |
| event | timeline | event id, customer token, account token, business time, source, kind posting or notice, amount, counterparty token, reference, and the tick that loaded it | Unique on the event id. A row carries the customer token when its event names a customer, and the account token when it names an account |
| account | timeline | account token to customer token, and card token to account token | The bridge. Filled from the accounts topic. Rules join through it when they read |
| customer | timeline | token, age band, segment, declared income, expected turnover, flags | One row per customer token, replaced when the profile changes |
| product | timeline | product code, name, kind and limits | Replaced whole every night from products. No customer data |
| rate | timeline | currency pair, rate, day | Stored as it arrives on fx.rates. No customer data |
| load | timeline | topic, tick, events loaded, finished at | One row per finished consume run. It tells the rules how far each topic has been read |
| alert | alerts | alert key, rule, team, severity, token or reference, evidence, business time, published at | Unique on the alert key. Published at is filled in after Kafka confirms |
| fact and dimension tables | statistics | turnover per product and month, alert outcomes per rule, in bands and ranges | Rebuilt whole every night. No group under five |

### DAGs

> A DAG is one scheduled job of Airflow. The nine consume DAGs are generated from topics.yaml, the same file that creates the topics. They read customers, loans, aml.cases, postings, accounts, payment.orders, card.transactions, clearing.transfers and fx.rates.

| DAG | Runs | Tasks | Reads | Writes |
| --- | --- | --- | --- | --- |
| consume-{topic}, nine of them | every 15 minutes, one run at a time | one task that reads, pseudonymises and inserts | its topic | timeline, and dlt.pipeline for a broken event |
| rules | 5 minutes after each tick, one run at a time | run the rules, then publish | timeline | alerts, then alerts.aml, alerts.credit and alerts.ops |
| products | once a night | load the product list | products, over gRPC | timeline.product |
| anonymise | once a night | rebuild the statistics | timeline | statistics |

### One event, from topic to alert

- 1. At a quarter-hour tick Airflow starts one run of every consume DAG, and each task gets a pod of its own. No second run of a DAG starts beside one that is still going.
- 2. The task reads its topic from the committed offset up to the end as it was when the run began, and checks every event against its schema.
- 3. pseudonymise turns customer numbers, account numbers and IBANs into tokens, with one batch call to OpenBao per key, and sends transfer titles through Presidio.
- 4. One transaction inserts the rows, skips event ids it already has, and writes the load row of this run.
- 5. Only then the task commits its offsets to Kafka.
- 6. Five minutes after the tick the rules DAG runs every rule. Each returns alert keys with their evidence, and only new keys become rows in alerts.
- 7. The publish task sends every unpublished alert to the topic of its team, as alert.raised, and marks it after Kafka confirms.
- 8. The service of the team reads the alert, stores a case, a warning or a break, and pushes it to open screens.

### What each topic becomes

> Amounts land only as postings, so no money is counted twice. Files such as ID scans never leave the bank records.

| Topic | Becomes | Tokens made here | Presidio |
| --- | --- | --- | --- |
| customers | the row of that customer in timeline.customer, and a notice | customer token | no |
| accounts | rows in timeline.account, the bridge | account token, and the customer token it belongs to | no |
| postings | one posting row each, the only rows whose amounts are summed | account token, counterparty token | yes, the title |
| payment.orders | a notice with the outcome of the order | account token, counterparty token | yes, the title |
| clearing.transfers | a notice with the reference, for reconciliation | account token, counterparty token | yes, the title |
| card.transactions | a notice with merchant category and country | none, the card token arrives ready | no |
| loans | a notice per application and decision | customer token | no |
| aml.cases | a notice with the rule and the outcome | none, the customer token arrives ready | no |
| fx.rates | a row in timeline.rate | none | no |

### What a rule is

| Part | Rule |
| --- | --- |
| File | rules/{team}/{rule}.sql, one query per rule. The folder names the team, and the team names the topic |
| Returns | alert key, token or reference, severity and the evidence rows |
| Alert key | the rule, the token or reference, and the period, so one finding is one alert however often the rule runs |
| Time | windows count in the business time of the events, never in the clock of the machine |
| Freshness | a rule that compares two topics only looks at ticks both topics have finished, read from timeline.load |
| What it may read | the timeline schema only |
| What it never does | decide. A rule flags, and a person decides |

### Roles and secrets

> A pod mounts only the secrets of its job. It lives for one task, so a rotated password needs no restart.

| Who | May | Signs in with |
| --- | --- | --- |
| consume tasks | read the nine records topics, write dlt.pipeline, write timeline, ask OpenBao for HMACs with the three token keys | the Kafka user pipeline, the database role pipeline_consume and the service account pipeline-consume, the only one OpenBao gives the token keys to |
| rules and publish | read timeline, write alerts, write the three alert topics | the Kafka user pipeline, the database role pipeline_rules and the service account pipeline-rules |
| products job | call ListProducts, replace timeline.product | the service client pipeline from Keycloak, the role pipeline_consume and the service account pipeline-consume |
| anonymise | read timeline, write statistics | the database role pipeline_anonymise and the service account pipeline-anonymise |
| Data engineers | open the Airflow screen, read all three schemas | Keycloak, role data-engineer |
| Grafana | read statistics | a read-only role |

### When something fails

| What happens | What the pipeline does | What a person sees |
| --- | --- | --- |
| Kafka, OpenBao or the warehouse is down | The task fails before its commit, and Airflow tries it again. The offset has not moved, so the same events are read again | A failed task in Airflow, and the age of the timeline rises on the dashboard |
| An event breaks its schema | It goes to dlt.pipeline with the reason, and the run goes on | An alert on the first event of a dead-letter topic |
| A task dies after the insert, before the commit | The next run reads the same events, and the timeline skips their ids | Nothing |
| A consume run takes longer than 15 minutes | No second run starts beside it | An alert |
| The rules run before a slow consume run has finished | A rule that compares two topics leaves that tick out. The finding comes one run later | The alert up to 15 minutes later |
| Publish dies after sending, before marking | The alert is sent again, and the service of the team skips the id it already has | Nothing |
| Presidio misses a name | The name reaches the warehouse inside a title | Nothing, which is why the first run must prove that it catches Polish names |
| The scheduler is killed in the middle of a run | Task pods keep running, and the scheduler takes them over when it is back | Nothing, apart from a late start of the next runs |
| A task pod is killed in the middle of a run | Airflow tries the task again in a new pod. The offset has not moved, so the same events are read again | A second try in the run history |
| The cluster has no memory for another pod | The pod waits until memory is free, and the run finishes later | A slow run, and an alert when it passes 15 minutes |

### Where the code lives

> One repository, the DAG repository, and one image. The image holds Airflow, the DAGs, the library, the rules and the language model, and every task pod starts from it.

| Folder | Holds |
| --- | --- |
| dags/ | one file that makes a consume DAG per topic from topics.yaml, and one file each for rules, products and anonymise |
| pipeline/consume/ | the Kafka reader, the schema check and the insert |
| pipeline/pseudonymise/ | the shared library, one mapping per topic, the OpenBao client and the Presidio wrapper |
| pipeline/rules/ | the runner that executes rule files and inserts new alert keys, and the publisher |
| rules/{team}/ | one SQL file per rule |
| pipeline/anonymise/ | the queries that rebuild the statistics |
| migrations/ | the schemas timeline, alerts and statistics |
| deploy/ | the pod template every task pod starts from, and one service account per kind of job |
| tests/ | a mapping test per topic, a rule test per rule on a small timeline, and one whole consume run against Kafka and PostgreSQL in containers |

### Not in this design yet

| Topic | State |
| --- | --- |
| Erasing a customer | customer.erased arrives with the retention job. Which rows of the timeline and of alerts go with a token is not designed |
| The above-threshold report | Phase 8 names it. How the monthly list reaches compliance is not designed |
| A changed rule | A rule whose query changes keeps its old alerts. Whether the alert key carries a rule version is open |
| Rotating a token key | Each token is stored with its key version. What happens to the timeline when a key rotates is not designed |
| Old rows | Nothing removes timeline rows or published alerts yet |
| Nine task pods within 5 minutes | Nine consume tasks through four slots mean three rounds of pod starts. Whether that fits is measured in phase 5. If it does not, the rules move further from the tick |
| A way to the Airflow screen | The staff door has no route for it |

### Hard spots

#### Python jobs, run by Airflow

_Your call_

Reading, pseudonymising, rules and anonymising are Python code in one repository, run by one Airflow.

> Instead of a service per step. Jobs are not microservices.

#### One consume DAG per topic

_Your call_

Every records topic has its own DAG, and everything after reading is shared, so tokens match across modules.

> Instead of one DAG for all topics, where a broken card stream would stop the postings.

#### A pod per task

_Your call_

The KubernetesExecutor starts one pod for every task, and the pod ends with its task. At most four run at once, and a pool with one slot lets only one of them load the language model.

> Instead of the LocalExecutor, which runs tasks as processes inside the scheduler pod and costs less memory and no pod start.

#### Offsets are committed after the insert

_My proposal_

A task commits to Kafka only after its rows and its load row are in the warehouse.

> Instead of committing first, which loses events when the insert fails. The price is reading some events twice, and the unique event id absorbs that.

#### A run reads to a fixed end

_My proposal_

A consume task notes the end of each partition when it starts and stops there.

> Instead of reading until the topic is quiet, which never happens on a busy topic and would let a run grow without limit.

#### One group, partitions taken by hand

_My proposal_

All consume tasks use the group pipeline, and each takes the partitions of its own topic itself.

> Instead of subscribing, where every short task that joins or leaves makes Kafka share out the partitions of the group again.

#### No catch-up runs

_My proposal_

A missed tick is not run again. The next run reads everything since the committed offset.

> Instead of one run per missed interval, which suits data cut by time. This data is cut by offset.

#### Pseudonymise is a library, not a task

_My proposal_

It runs inside the consume task, in memory, between reading and inserting.

> Instead of a task of its own, which would have to hand real names from one task to the next through Airflow or a file.

#### The bridge is joined when reading

_My proposal_

A posting row keeps its account token. Rules find the customer through timeline.account when they run.

> Instead of copying the customer token into every row at insert, which fails when a posting is read before the account it belongs to.

#### Rules wait for both sides

_My proposal_

timeline.load records every finished run. A rule that compares two topics only looks at ticks both have finished.

> Instead of counting 15 minutes on a clock. Business time is compressed, so only finished runs say what has been read.

#### Rules run on a clock, not on a signal

_My proposal_

The rules DAG starts 5 minutes after each tick.

> Instead of starting when every consume DAG has finished, which would stop all rules when one topic is broken.

#### The alerts table is the outbox

_My proposal_

The rules task inserts alerts, and the publish task of the same DAG sends the unpublished ones in order.

> Instead of sending from the rule run itself, where a crash between Kafka and the database loses an alert or doubles it.

#### One image, DAGs inside

_My proposal_

CI builds one image with Airflow, the DAGs, the library and the rules. The scheduler, the DAG processor and every task pod start from it.

> Instead of pulling DAG files from git inside the cluster, which needs git credentials there and lets code change without a deployment.

#### One identity per kind of job

_My proposal_

consume, rules and anonymise pods each run under their own service account, with their own database role and only their own secrets. OpenBao gives the token keys to consume pods only.

> Instead of one identity for the whole pipeline. A rule file with a mistake can reach neither the timeline nor a token key.

#### Task logs go to SeaweedFS

_My proposal_

A task pod writes its log to the bucket airflow-logs, and the Airflow screen reads it from there.

> Instead of a shared volume that every task pod and the API server would have to mount. Without either, a log is gone when its pod is.

#### The pod start is part of the budget

_My proposal_

A task pod needs time to start before it reads anything. The four slots and the 5 minutes of a run include that time.

> Instead of pretending that tasks start at once.
