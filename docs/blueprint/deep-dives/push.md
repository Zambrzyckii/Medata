# Push to screens

How a committed change reaches a browser tab that is already open, even when the tab is connected to another replica than the one that made the change. A Redis backplane carries it between replicas. The push is only a hint, and the screen fetches the facts over REST. Names of groups and prefixes are a proposal.

## Diagram

Anatomy of the push to open screens. In the replica where a change happens, the handler calls the notifier port, the notifier puts the push into a buffer, and after the commit the pipeline hands the buffer to the hub context. The Redis backplane of SignalR publishes the push to Redis, which stores nothing and hands it to every replica of the same app. In every replica the backplane receives it and the hub sends the kind and the id to one group of the browsers connected to that replica. The screen then fetches the details over REST, and after every reconnect it reloads its whole list.

Frames: The replica where the change happens, Redis, one pod, Every replica of the app.

Columns and groups: In the browser.

| Box | Title | Lines |
| --- | --- | --- |
| a1 | 1. Handler | a command or an event changes something / it calls the notifier port of its service / it never touches the hub |
| a2 | 2. Notifier | turns the call into kind, id and group / puts it into the push buffer of this call / nothing leaves before the commit |
| a3 | 3. After the commit | the pipeline hands the buffer to the hub context / a rollback throws the buffer away / a failed send is logged, the command stands |
| d1 | Publish and subscribe | takes a push from one replica / hands it to every replica / of the same app / one channel prefix per app |
| d2 | Not a queue | nothing is stored / what nobody hears is gone / the tables stay the truth |
| d3 | Built from | one pod without a volume / shared by the apps with a hub |
| r1 | 4. Backplane | the Redis backplane package of SignalR / every replica subscribes when it starts / when Redis is back it tells screens to reload |
| r2 | 5. Hub | sends kind and id to one group / each replica serves its own browsers / a connection joins the group of its role |
| r3 | Token check | the same token and role as the REST API / an expired token closes the connection |
| s1 | Open screens | one WebSocket per screen, / through edge-web, / WebSockets only |
| s2 | 6. On a push | fetch the details over REST / the role is checked again there |
| s3 | After a reconnect | reload the whole list, / pushes sent meanwhile are lost |

| From | To | Kind |
| --- | --- | --- |
| a1 1. Handler | a2 2. Notifier | call inside the process |
| a2 2. Notifier | a3 3. After the commit | call inside the process |
| a3 3. After the commit | d1 Publish and subscribe | Redis message |
| d1 Publish and subscribe | r1 4. Backplane | Redis message |
| r1 4. Backplane | r2 5. Hub | call inside the process |
| r2 5. Hub | s2 6. On a push | REST or WebSocket |

Legend: lilac bar, comes from the chassis package or from the SignalR package and is not written again. The first and the third frame are replicas of the same app. One replica can be both at once.

#### Must do

- Tell an open screen that something it shows has changed, so nobody has to press reload.
- Reach a screen whichever replica its browser is connected to.
- Never show a person what their role may not see.

#### Must hold

- A push reaches open screens within 2 seconds of the commit, at the 95th percentile.
- A push is sent only after its change committed. A change that rolled back pushes nothing.
- A push carries the kind of change and an id. No name, no amount and no token.
- A push is a hint and never the truth. A screen that missed every push still shows the right data after a reload.
- A push may be lost, when a replica dies right after its commit or while Redis is down. Nothing else is lost with it.
- After every reconnect, and after Redis comes back, a screen reloads its list.
- A screen receives only the kinds of change its role may see, and fetching the details checks the role again.
- An expired token closes the WebSocket, and the screen reconnects with a fresh one.
- A second replica needs no code change. The backplane is there from the first replica on.
- A send that fails is logged and counted and never fails the command. Commands and queries work without Redis.
- One Redis serves the four apps with a hub, and a push of one app never reaches the screens of another.
- Redis carries pushes only. No service keeps a cache, a lock or a session there.
- The door needs no sticky routing, because every screen uses WebSockets only and skips the negotiate request.

### What travels

| Thing | From and to | Holds | Rule |
| --- | --- | --- | --- |
| Buffered push | from the notifier to the pipeline, inside one call | kind, id and group | Lives in memory until the commit. A rollback or a crash drops it |
| Backplane message | from one replica to every replica of the same app, through Redis | the push, in the format of SignalR | Published under the channel prefix of the app. Never stored |
| Push message | from a hub to the browsers of one group | kind and id | The kind is the name of the method the screen listens for. One kind, reload, is the same in every hub |
| Group | inside one hub, across its replicas | the connections that share a role | Set by the hub from the token when a connection opens. A screen cannot choose it. It is built again on reconnect |
| Connection | one browser tab to one replica | the token it was opened with | Closed when the token expires |

### Who pushes what

> A hub lives under the API prefix of its app. products has no hub. The paths a screen asks afterwards are relative to that prefix.

| Hub | Pushed when | Goes to | The screen then asks |
| --- | --- | --- | --- |
| CustomerHub in onboarding-app | a customer turns Active or Refused | open advisor screens, with the customer number | GET /customers/{number} |
| CreditHub in credit-app | a warning is raised, or an application is paid out or refused | open credit screens, with the id of the warning or the application | GET /warnings, or GET /applications/{id} |
| CaseHub in compliance-app | a case is opened | open case screens, with the id of the case | GET /cases |
| LedgerHub in ledger | a reconciliation break is raised | open ledger screens, with the id of the break | GET /breaks |

### One push, step by step

- 1. The consumer of credit-app reads alert.raised on one replica. The handler stores an early warning and calls the notifier port.
- 2. The notifier puts warning raised, the id and the group of credit screens into the push buffer.
- 3. The transaction commits. The pipeline then hands the buffer to the hub context.
- 4. The backplane publishes the push to Redis under the prefix of credit-app, and every replica of credit-app receives it.
- 5. Each replica sends warning raised with the id to the credit screens connected to it. A replica without such screens has nothing to send.
- 6. Each screen fetches the warning over REST, where the role is checked again, and shows it.

### Where the pieces live

> Infrastructure never names the hub class, which lives in Api. Program.cs tells the chassis which hub the service has.

| Piece | Project | Written by |
| --- | --- | --- |
| {Service}Hub | Api, in Hubs | the service. It only puts a new connection into the group of its role |
| I{Service}Notifier | Application, in Ports | the service. One method per kind of push |
| {Service}Notifier | Infrastructure, in Push | the service. It turns a call into kind, id and group and puts it into the push buffer |
| The push buffer and the send after the commit | chassis | nobody again. The pipeline step transaction empties the buffer once its commit succeeded |
| Asking screens to reload after Redis came back | chassis | nobody again |
| The backplane | the Redis package of SignalR | nobody. The chassis configures it with the address, the password and the channel prefix |
| Reading the token of a WebSocket | chassis | nobody again |

### Redis in the cluster

| Question | Answer |
| --- | --- |
| Where it runs | namespace platform, one pod, no volume |
| Who may reach it | onboarding-app, credit-app, compliance-app and ledger, by network policy |
| How a service signs in | one password, kept in OpenBao and mounted as a Secret through External Secrets |
| How apps stay apart | each app publishes under its own channel prefix, which is its service name |
| How it is installed | a plain Deployment in a Kustomize folder, with a memory limit like every other pod |
| When it arrives | phase 3, with the first hub |

### When something fails

| What happens | What the service does | What the screen does |
| --- | --- | --- |
| A browser loses its WebSocket | Nothing | Reconnects by itself and reloads its list |
| Redis is down | The send fails, is logged and counted, and the command still succeeds. The replica connects again by itself | Gets no pushes. When Redis is back it is told to reload |
| A replica dies right after its commit | The push in its buffer is gone | Its own screens reconnect elsewhere and reload. Screens of other replicas see the change at their next reload |
| The door restarts | Nothing | Every screen reconnects and reloads |
| A replica stops | Nothing | Its screens reconnect to another replica and reload |
| A token expires | Closes the connection | Reconnects with a fresh token and reloads |
| The database is down | No change commits, so nothing is pushed | Keeps its last data. Its requests fail until the database is back |

### Not in this design yet

| Topic | State |
| --- | --- |
| A push lost in a crash | Nothing repairs a push that was lost between the commit and the send. The screens of other replicas stay behind until their next reload |
| A push for one person | Every push goes to a group by role. Nothing is addressed to the advisor who registered a customer |
| Browsers without WebSockets | Such a browser gets no push and works by reloading |
| Who else is looking | Nothing shows that another analyst has the same case open |

### Hard spots

#### A Redis backplane between replicas

_Your call_

The Redis backplane of SignalR carries a push from the replica that made the change to the browsers of every replica.

> Instead of LISTEN and NOTIFY in Postgres, which needs a listener written by hand. Instead of one replica per app, which breaks the moment an app is scaled.

#### A push is sent after the commit

_My proposal_

The notifier keeps pushes in a buffer. The pipeline sends them once the transaction has committed, and a rollback throws them away.

> Instead of calling the hub from the handler, which could announce a change that then rolls back. Redis cannot join a database transaction, so a replica that dies between the commit and the send loses that push.

#### A push carries no data

_My proposal_

Only the kind and the id travel. The screen fetches the rest over REST.

> Instead of sending the case or the customer. The REST call checks the role again, and a push that reaches the wrong screen reveals nothing.

#### A lost push is repaired by reloading

_My proposal_

Push is best effort, and Redis keeps nothing. A screen reloads its list after every reconnect, and replicas tell their screens to reload when Redis comes back.

> Instead of sending pushes through the outbox, which would make them certain and up to a second slower. The tables are the truth, and a list is cheap to load.

#### A failed send never fails the command

_My proposal_

When Redis is down SignalR throws. The chassis catches the error, logs it and counts it.

> Instead of letting the error travel up. The change is already committed, and an error would make the caller send it again.

#### WebSockets only, no negotiation

_My proposal_

The client opens a WebSocket directly and skips the negotiate request.

> Instead of the default with fallbacks. With a Redis backplane SignalR needs sticky routing unless every client does both, and the door offers none.

#### An expired token closes the connection

_My proposal_

The hub closes a connection when its token runs out, and the client reconnects with a fresh one.

> Instead of a WebSocket that outlives the sign-in of its user. Pushes sent during the gap are missed, and the reload after the reconnect covers them.

#### Groups come from the token

_My proposal_

A hub puts each connection into the group of its role, read from the token.

> Instead of letting a screen name the groups it wants, which would let anyone listen to anything.

#### One Redis for four apps

_My proposal_

One pod serves the hubs of onboarding-app, credit-app, compliance-app and ledger. Each app has its own channel prefix, so its pushes stay with its own screens.

> Instead of one Redis per app, which would be four pods for a few messages a minute.

#### No volume and one password

_My proposal_

Redis runs as a plain Deployment in the platform namespace, without a volume. The four apps share one password from OpenBao.

> Instead of an operator, replicas or a user per app. Redis holds nothing but passing messages of a kind and an id.
