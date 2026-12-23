# Event backbone

How a fact leaves one service and reaches every reader, once in effect and in order. The outbox and the relay sit inside the writer, the inbox inside the reader, and Kafka between them only keeps the log. Table and field names are a proposal.

## Diagram

Anatomy of the event backbone in three frames. In a service that writes, a change and its outbox row commit in one transaction, and a relay inside the service sends unsent rows to Kafka in order. Kafka runs as one node and holds records topics, the answer topic accounts, alert topics and one dead-letter topic per reader. In a service that reads, a consumer takes one event at a time from each partition, the handler writes its change and an inbox row in one transaction, and the offset is committed afterwards. An outage pauses the partition, and an event that can never work goes to the dead-letter topic of the reader. The rules job also writes alerts, and the pipeline also reads every records topic.

Frames: A service that writes, Kafka, one node, A service that reads.

| Box | Title | Lines |
| --- | --- | --- |
| a1 | 1. Change and outbox row | written in one database transaction / the row holds the whole event, ready to send / nothing is sent to Kafka here |
| a2 | 2. Relay | one per service, kept single by an advisory lock / reads unsent rows in the order they were written / sends each with its key, idempotent producer / marks a row only after Kafka confirms |
| a3 | While Kafka is down | the service keeps taking work / rows wait in the outbox / the relay catches up, in order |
| b1 | Records topics | customers, loans, aml.cases / postings, payment.orders / card.transactions / clearing.transfers / fx.rates, sanction.lists |
| b2 | Answer topic | accounts, from the ledger |
| b3 | Alert topics | alerts.aml, alerts.credit, / alerts.ops, from the rules job |
| b4 | Every topic | exactly one writer / a version in its name / a key that picks the partition / kept 7 days, read or not |
| b5 | Dead-letter topics | dlt.{reader}, one per reader / for events that can never work / each with its reason |
| b6 | Built from | Strimzi, one node as broker and controller, nothing replicated / topics, users and access lists from one file, topics.yaml |
| b7 | Read again | a reader may go back to an older offset, its inbox drops the copies |
| c1 | 3. Consumer | one group per reading service, named after it / one event at a time from each partition / a type without a handler is skipped |
| c2 | 4. Handler and inbox row | the change and the event id in one transaction / an id seen before changes nothing / then the offset is committed |
| c3 | When handling fails | an outage pauses the partition and tries again / an event that can never work goes to dlt.{reader} / anything nobody foresaw counts as an outage |
| q1 | The rules job writes too | alerts for the three teams / one alert per alert key, sent once |
| p1 | The pipeline reads too | one DAG per topic, every 15 minutes / commits after the warehouse insert |

| From | To | Kind |
| --- | --- | --- |
| a1 1. Change and outbox row | a2 2. Relay | call inside the process |
| a2 2. Relay | b1 Records topics | Kafka event |
| b2 Answer topic | c1 3. Consumer | Kafka event |
| c1 3. Consumer | c2 4. Handler and inbox row | call inside the process |
| c2 4. Handler and inbox row | c3 When handling fails | call inside the process |
| c3 When handling fails | b5 Dead-letter topics | Kafka event |
| q1 The rules job writes too | a shared line | Kafka event |
| a shared line | p1 The pipeline reads too | Kafka event |

Legend: lilac bar, comes from the chassis package or from Strimzi and is only configured. Each dashed frame is one deployable part. The two outer frames stand for every service that writes or reads.

#### Must do

- Carry every fact that leaves a service to every reader that asked for it.
- Let a reader that was away, or that skipped events, read again from an earlier point.
- Carry alerts from the pipeline back to the teams the same way.
- Keep the order of events that share a key.

#### Must hold

- An event is in Kafka within 1 second of its commit, at the 95th percentile.
- A reader that is up has handled an event within 1 second of its arrival, at the 95th percentile. An answer on accounts is therefore back within 5 seconds.
- A committed change reaches Kafka at least once. It may arrive twice, and it is never lost.
- An event read twice changes state once.
- Events with the same key are handled in the order their changes were committed.
- A service keeps taking work while Kafka is down, and a reader keeps its place while its own database is down.
- A reader that was away for less than 7 days misses nothing. After that the writer sends again from its outbox, which keeps 30 days.
- After a crash of the whole laptop the last seconds may be missing in Kafka. Sending again from the outbox restores them.
- An event that can never work never blocks the events behind it and is never lost. It waits on a dead-letter topic with its reason.
- The laptop cluster carries 100 events per second across all topics with lag near zero.
- A topic has exactly one writer, and a service reads only the topics its Kafka user lists.
- Topics hold customer numbers and account numbers, so Kafka counts as bank records.

### What travels and what is stored

| Thing | Where | Fields | Rule |
| --- | --- | --- | --- |
| Envelope | every event | event id, type as subject.fact, schema version, business time, key and the payload | The same for every topic. The traceparent travels in a Kafka header, not in the body |
| Outbox row | the database of the writer | sequence number, event id, topic, key, the finished envelope, written at, sent at | Written with the change. Sent at is filled in only after Kafka confirms. Kept 30 days |
| Inbox row | the database of the reader | event id, handled at | Written with the change it caused. A second row with the same id cannot exist. Kept as long as the outbox, 30 days |
| Topic | Kafka | name with its version, one writer, partitions, key, retention of 7 days | Declared in topics.yaml. No service creates a topic at start |
| Consumer group | Kafka | the name of the reading service, one offset per partition | Committed by the reader itself, only after its transaction |
| Dead-letter event | dlt.{reader} | the original event, its topic, partition and offset, and the reason | Written by the reader. Read by a person and by the redrive command |

### Topics

> Every name carries the version suffix v1, left out here. The two topics the ledger books from have two partitions, so two ledger replicas share the work.

| Topic | Written by | Read by | Key | Partitions |
| --- | --- | --- | --- | --- |
| customers | onboarding-app | ledger, pipeline | customer number | 1 |
| loans | credit-app | ledger, pipeline | customer number | 1 |
| aml.cases | compliance-app | pipeline | case id | 1 |
| postings | ledger | pipeline | account number | 1 |
| accounts | ledger | onboarding-app, credit-app, pipeline | customer number | 1 |
| payment.orders | payments-api | pipeline | account number | 1 |
| card.transactions | cards-api | ledger, pipeline | card token | 2 |
| clearing.transfers | clearing-api | ledger, pipeline | account number | 2 |
| fx.rates | external-data-api | pipeline | currency pair | 1 |
| sanction.lists | external-data-api | compliance-app | list name | 1 |
| alerts.aml | rules job | compliance-app | customer token | 1 |
| alerts.credit | rules job | credit-app | customer token | 1 |
| alerts.ops | rules job | ledger | reference | 1 |
| dlt.{reader} | each reader | a person, and the redrive command | same as the source | 1 |

### One event, step by step

- 1. A handler changes an aggregate. Saving writes the change and one outbox row per domain event in one transaction.
- 2. The relay, which runs inside the service, reads unsent rows in the order of their sequence numbers.
- 3. It sends each row to its topic with its key. Kafka puts events with the same key into the same partition.
- 4. When Kafka confirms, the relay fills in sent at. A crash before that sends the row again later.
- 5. The consumer of each reading service takes the event from its partition and checks it against its schema.
- 6. The pipeline step inbox opens a transaction, writes the event id and runs the handler. An id that is already there ends the step without a change.
- 7. After the commit the consumer commits its offset. A crash before that reads the event again, and the inbox catches it.

### When something fails

| What happens | What the backbone does | What a person sees |
| --- | --- | --- |
| Kafka is down | Writers keep working and their outboxes grow. Readers wait | The age of the oldest unsent row rises on the dashboard |
| The database of a reader is down | The reader pauses its partitions, tries again with growing waits and reports not ready | Lag rises, and nothing reaches a dead-letter topic |
| An event cannot be parsed or breaks its schema | The reader writes it to dlt.{reader} with the reason, commits and goes on | An alert on the first event of a dead-letter topic |
| A handler fails for a reason nobody foresaw | It counts as an outage, and the partition waits | An alert when a partition has waited too long |
| The relay crashes right after sending | The row is sent again, and readers drop the copy through the inbox | Nothing |
| The laptop crashes | The last seconds may be missing in Kafka | The republish command sends the outbox rows since a given time again |
| A reader skipped events through a bug | Its group is moved back to an older offset, and the inbox drops what was already handled | Only the skipped events change anything |

### Commands for a person

> Both belong to the chassis. Moving a group back to an older offset is done with Kafka's own tools while the reader is stopped.

| Command | Does | Safe because |
| --- | --- | --- |
| republish | sends the outbox rows of one service since a given time again | readers drop copies through the inbox |
| redrive | gives the events of dlt.{reader} to the handlers of that reader again | the inbox drops what was already handled |

### Not in this design yet

| Topic | State |
| --- | --- |
| Deleting old rows | Outbox and inbox rows are kept 30 days, and no job deletes them yet |
| How long a partition may wait | The alert for a waiting partition has no number |
| More than one Kafka node | The laptop runs one. Nothing in the services would change with three |
| Erasing a customer from Kafka | Events stay 7 days whatever happens. Retention is the only way an event leaves a topic |

### Hard spots

#### At least once, on purpose

_My proposal_

The relay may send a row twice, and a consumer may read an event twice. Every reader drops the copy through its inbox.

> Instead of Kafka transactions for exactly once, which cannot cover the reader's own database anyway.

#### Order starts before Kafka

_My proposal_

Every aggregate has a version that is checked on save. Of two commands on one aggregate one wins and the other fails and is sent again, so their outbox rows get sequence numbers in the order of their commits.

> Instead of trusting partitions alone. A sequence number is taken when a row is written, not when it commits, so two overlapping commands could otherwise leave the service in the wrong order.

#### A bug stops the line

_My proposal_

An error nobody classified counts as an outage. The partition waits, and an alert fires when it has waited too long.

> Instead of sending it to the dead-letter topic, where later events of the same account would overtake it.

#### What goes to the dead-letter topic

_My proposal_

Only an event the reader cannot parse or that breaks its schema. A business surprise, such as an unknown card, is handled by a rule of the service.

> Instead of using the dead-letter topic for anything unexpected. A person has to read every event that lands there.

#### Redrive feeds the reader, not the topic

_My proposal_

The redrive command gives the events of dlt.{reader} to the handlers of that reader again.

> Instead of writing them back to the source topic, which would break the rule of one writer and show the event to every other reader a second time.

#### Reading again does not undo a wrong handling

_My proposal_

Moving a group back helps a reader that skipped events. What it handled wrongly stays, because the inbox remembers it as done.

> Instead of promising a replay that repairs everything. A wrong booking is fixed by a correction, which is what the ledger already does.

#### Schemas are files, not a registry

_My proposal_

One JSON schema per topic lives in the contracts folder. Types are generated from it, and CI checks sample events against it.

> Instead of a schema registry, which is one more thing to run on a laptop.

#### One node, so the outbox is the backup

_My proposal_

Nothing is replicated on the laptop. The outbox keeps 30 days, and one command sends rows since a given time again.

> Instead of three brokers, which the machine cannot hold.

#### Topics come from a file

_My proposal_

topics.yaml lists every topic with its writer, readers, key and partitions. Topic and user objects, access lists, dead-letter topics and the consume DAGs are generated from it.

> Instead of topics a service creates at start, which nobody reviews.

#### The relay is not a pod of its own

_My proposal_

It runs inside the service, and an advisory lock in Postgres keeps one relay active when there are two replicas.

> Instead of a shared relay or change data capture, which would be one more system to learn.
