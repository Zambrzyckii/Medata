# edge-api

The door for machines. It refuses what carries no genuine token, keeps every route inside its limits and sends each kind of system to its own API. The path prefixes are a proposal.

## Diagram

Anatomy of edge-api, the door for other systems, built on Apache APISIX. Online banking, the card processor, the clearing house and data providers come in over HTTPS with a client token. The door works in four steps. It ends TLS and finds the route, checks the token with Keycloak's public keys, checks the rate and body limits of the route, and forwards the request once and unchanged. It sends to payments-api, cards-api, clearing-api and external-data-api, and token requests to Keycloak. It is built from one file, apisix.yaml, kept in git, and it publishes telemetry. Audience, role, idempotency and every business rule are left to the APIs.

Frames: edge-api, one deployable door, Apache APISIX.

Columns and groups: Who comes in, What it does with a request, in order, Where it sends, What it is built from.

| Box | Title | Lines |
| --- | --- | --- |
| c1 | Online banking | payment orders |
| c2 | Card processor | card transactions |
| c3 | Clearing house | one file per session |
| c4 | Data providers | lists and exchange rates |
| s1 | 1. Listener and route | ends TLS, own host name / one route per system API / matched by path prefix / no path is rewritten / plus a route for tokens |
| s2 | 2. Token check | genuine and not expired, / by Keycloak's public keys / nothing asked per request / no keys means 401 / roles stay with the API |
| s3 | 3. Limits | request rate per route / body size per route / over the rate means 429 / too large means 413 / routes share no budget |
| s4 | 4. Forward | plain HTTP in the cluster / sent once, never repeated / Idempotency-Key untouched / Retry-After passed back / waits longer than the API |
| k1 | apisix.yaml | all routes and plugins / in git, then a ConfigMap / read again when it changes / standalone mode, no etcd |
| k2 | Keycloak's public keys | fetched inside the cluster / kept between requests |
| k3 | Left to the APIs | audience and role / idempotency / every business rule |
| k4 | Telemetry | metrics for Prometheus / traces to the collector / no token in the access log |
| t1 | payments-api | /payments/ |
| t2 | cards-api | /cards/ |
| t3 | clearing-api | /clearing/ |
| t4 | external-data-api | /reference/ |
| t5 | Keycloak | token requests only |

| From | To | Kind |
| --- | --- | --- |
| c1 Online banking | s1 1. Listener and route | REST or WebSocket |
| c2 Card processor | s1 1. Listener and route | REST or WebSocket |
| c3 Clearing house | s1 1. Listener and route | REST or WebSocket |
| c4 Data providers | s1 1. Listener and route | REST or WebSocket |
| s1 1. Listener and route | s2 2. Token check | call inside the process |
| s2 2. Token check | s3 3. Limits | call inside the process |
| s3 3. Limits | s4 4. Forward | call inside the process |
| s4 4. Forward | t1 payments-api | REST or WebSocket |
| s4 4. Forward | t2 cards-api | REST or WebSocket |
| s4 4. Forward | t3 clearing-api | REST or WebSocket |
| s4 4. Forward | t4 external-data-api | REST or WebSocket |
| s4 4. Forward | t5 Keycloak | REST or WebSocket |
| k1 apisix.yaml | s1 1. Listener and route | files and secrets |
| k2 Keycloak's public keys | s2 2. Token check | files and secrets |
| s4 4. Forward | k4 Telemetry | call inside the process |

Legend: The dashed frame is one deployable door. Every part inside is ready-made and only configured. It holds no business rule and no data.

#### Must do

- Give outside systems one address for the four system APIs and for getting a token.
- Refuse a request without a genuine, unexpired token before it reaches an API.
- Limit the request rate and the body size of every route.
- Send each kind of system to its own API.

#### Must hold

- It adds at most 10 ms to a request at the 95th percentile.
- A flood from one system never slows staff, who use the other door, and never starves another route, because every route has its own limits.
- The token check asks Keycloak nothing per request. It uses Keycloak's public keys.
- When those keys cannot be fetched, requests are refused with 401. Nothing is let through unchecked.
- A request over its rate gets 429. That code is never used for an API that is down.
- The door never repeats a request. Repeating is the caller's job, with the same Idempotency-Key.
- Idempotency-Key, Retry-After and the token pass through untouched.
- The door waits longer than the slowest answer an API promises, which is 8 seconds for a payment order.
- The door checks that a token is genuine. The API behind it checks the audience and the role again.
- A route change takes effect without a restart.
- It keeps no file and no request. A session file passes straight through to clearing-api.

### What it is configured with

| Object | How many | Holds | Rule |
| --- | --- | --- | --- |
| Route | one per row of the table below | a path prefix, the upstream it forwards to and its plugins | Never rewrites the path |
| Token check | a plugin on every route but the token route | Keycloak's discovery address, bearer tokens only, the signature checked with the public keys | Refuses when the keys cannot be fetched |
| Rate limit | a plugin on every route | requests per time window for that route | Answers 429. The plugin answers 503 unless told otherwise, so the code is set by hand |
| Body limit | one per route | the largest body that API promises to take | A session file and a list file need more than a payment order |
| Upstream | one per system API, and one for Keycloak | the Kubernetes Service, a timeout and the number of retries | Retries are zero |
| apisix.yaml | one file | everything above | Kept in git and mounted from a ConfigMap. It must end with the line #END |

### Routes

> A system API maps its endpoints under its prefix, so POST /orders of payments-api is reached as /payments/orders. Numbers for rates and sizes are left out on purpose.

| Public path | Goes to | Token | Limits |
| --- | --- | --- | --- |
| /payments/ | payments-api | required | a rate, and a small body |
| /cards/ | cards-api | required | a rate, and a small body |
| /clearing/ | clearing-api | required | a rate, and a body large enough for one session file |
| /reference/lists/ | external-data-api | required | a rate, and a body large enough for one list file |
| /reference/rates | external-data-api | required | a rate, and a small body |
| the token endpoint of Keycloak, and nothing else of it | Keycloak | none, tokens are handed out here | a strict rate |

### A payment order, step by step

- 1. Online banking asks Keycloak for a token through the token route, with its client id and its secret.
- 2. It sends POST /payments/orders with the token and an Idempotency-Key.
- 3. The door ends TLS and finds the route by the prefix /payments/.
- 4. The token check verifies the signature and the expiry with Keycloak's public keys. A bad token ends here with 401.
- 5. The limits check the rate of this route and the size of the body. Too many requests end here with 429.
- 6. The door forwards the request once to payments-api, unchanged.
- 7. payments-api checks the audience and the role ingest-payments and answers. The door passes the answer back, with Retry-After when the API sent one.

### Who answers what

| Code | Sent by | Means |
| --- | --- | --- |
| 401 | the door | no token, a forged one or an expired one |
| 403 | the API | a genuine token without the audience or the role of this API |
| 413 | the door | the body is larger than this route allows |
| 429 | the door | too many requests on this route. Wait and send again |
| 400, 409 and 422 | the API | the request itself is wrong. The sheet of that API says how |
| 503 with Retry-After | the API | a service the API needs is silent. Send again with the same key |
| 502 or 504 | the door | the API is down or too slow. Send again with the same key |

### Not in this design yet

| Topic | State |
| --- | --- |
| Limits per client | Every route has one client today, so a limit per route is a limit per client. Two list providers would share one |
| Who issues the certificate | The same open point as for edge-web |
| Where a trace starts | At the door or at the API. The telemetry has no sheet yet |

### Hard spots

#### Two checks of one token

_My proposal_

The door checks that the token is genuine and not expired. The API checks the audience and the role.

> Instead of roles at the door. A role rule then lives in one place, next to the code it protects, and an API stays safe when it is called from inside the cluster.

#### Checked with keys, not with a question

_My proposal_

The door verifies the signature with Keycloak's public keys and asks Keycloak nothing per request.

> Instead of asking Keycloak about every token, which would make each request as slow and as fragile as Keycloak.

#### No keys means no entry

_My proposal_

When the door cannot fetch Keycloak's keys it answers 401.

> Instead of letting requests through unchecked. The APIs would still check, but the door must not be the part that fails open.

#### 429 is not the default

_My proposal_

The rate limit of APISIX answers 503 unless told otherwise. The design sets 429.

> Instead of 503, which a caller already reads as an API that is down. Two meanings need two codes.

#### The door never repeats a request

_My proposal_

Retries are set to zero for every upstream. A caller repeats with the same Idempotency-Key.

> Instead of the default, which follows the number of nodes behind the upstream. A repeat the caller never sees would hide exactly what the key exists to make visible.

#### A file that must end properly

_My proposal_

APISIX loads apisix.yaml only when it ends with the line #END, and it looks at the file again every second.

> Instead of an Admin API with etcd. A file cut short is ignored and the old routes stay, which is the safe way to fail.

#### Tokens through the same door

_My proposal_

Outside systems ask for their token through one route of this door, which leads only to the token endpoint.

> Instead of sending systems to the staff door, where their load would mix with staff.

#### Limits per route

_My proposal_

Every route has its own rate and its own body limit.

> Instead of one limit for the whole door, under which the card processor could use up what the clearing house needs.
