# edge-web

The door for people. It gives staff one address, ends TLS and hands each request to the right screen or backend. It checks nothing and keeps nothing. It is a plain NGINX Deployment with a configuration written by hand, which is your call. The path names and the place of Keycloak are a proposal.

## Diagram

Anatomy of edge-web, the door for staff, a plain NGINX Deployment. Staff browsers come in over HTTPS. The door works in three steps. The listener ends TLS, the route match picks the longest path prefix, and the forward step passes the request on as plain HTTP with the path, the token and the body unchanged. It sends to the web bundles and the backends in the apps namespace, to the ledger in core, to Keycloak in platform and to Superset from phase 8. It is built from configuration files in git, one for the server and one per app, which Kustomize packs into a ConfigMap, and it publishes telemetry. Token checks, rate limits, sessions and CORS rules are left to others.

Frames: edge-web, one deployable door, a plain NGINX Deployment.

Columns and groups: Who comes in, What it does with a request, in order, Where it sends, What it is built from, What it leaves alone.

| Box | Title | Lines |
| --- | --- | --- |
| c1 | Staff browsers | Angular screens, HTTPS / REST, JSON, file uploads / a WebSocket per screen / sign-in at Keycloak |
| s1 | 1. Listener | ends TLS, one host name for staff / takes HTTP and WebSocket upgrades / certificate from a Secret / body limit for the largest upload |
| s2 | 2. Route match | the longest path prefix wins / /{app}/ goes to a web bundle / /api/{app}/ goes to a backend / no path is rewritten |
| s3 | 3. Forward | plain HTTP inside the cluster / path, token and body untouched / Host kept, upgrade headers set / no request is sent twice |
| k1 | Configuration files | door.conf, the one server block / routes/{app}.conf, one per app / kept in git, in the door folder |
| k2 | ConfigMap from Kustomize | packs those files for the pod / its name ends in a content hash / a change rolls the door out |
| k3 | Telemetry | request counts for Prometheus / request time in the access log / no query string in the access log |
| n1 | Left to others | token and role checks, every backend does its own / rate limits, staff are few and signed in / sessions and sticky routing, screens use WebSockets only / CORS rules, screens and their APIs share one origin |
| n2 | When the door restarts | a route change restarts it too / open WebSockets drop / every screen reconnects / and reloads its list by itself |
| t1 | apps, web bundles | /onboarding/, /credit/, / /compliance/, /products/ |
| t2 | apps, backends | /api/onboarding/ / /api/credit/ / /api/compliance/ / /api/products/ |
| t3 | core, ledger | /ledger/ / /api/ledger/ |
| t4 | platform, Keycloak | /auth/, sign-in pages / and screen tokens |
| t5 | apps, Superset | /analytics/, / from phase 8 |

| From | To | Kind |
| --- | --- | --- |
| c1 Staff browsers | s1 1. Listener | REST or WebSocket |
| s1 1. Listener | s2 2. Route match | call inside the process |
| s2 2. Route match | s3 3. Forward | call inside the process |
| s3 3. Forward | t1 apps, web bundles | REST or WebSocket |
| s3 3. Forward | t2 apps, backends | REST or WebSocket |
| s3 3. Forward | t3 core, ledger | REST or WebSocket |
| s3 3. Forward | t4 platform, Keycloak | REST or WebSocket |
| s3 3. Forward | t5 apps, Superset | REST or WebSocket |
| k1 Configuration files | k2 ConfigMap from Kustomize | files and secrets |
| k2 ConfigMap from Kustomize | s2 2. Route match | files and secrets |
| s3 3. Forward | k3 Telemetry | call inside the process |

Legend: lilac bar, a ready-made part that is only configured. The dashed frame is one deployable door. It holds no business rule and no data.

#### Must do

- Give staff one address for every screen, every screen API and the sign-in pages.
- Send /{app}/ to the Angular bundle of an app and /api/{app}/ to its backend.
- Pass WebSocket upgrades through, so open screens get their pushes.
- End TLS, so nothing leaves a browser unencrypted.

#### Must hold

- It adds at most 10 ms to a request at the 95th percentile.
- It checks no token and keeps no session. Every backend checks the token itself.
- It never changes a path, a token or a body. The Host header reaches the backend as the browser sent it.
- It sends no request twice.
- A QUERY request passes like any other method, with its body. A test in phase 1 proves it.
- A token never reaches its access log, not even inside the address of a WebSocket.
- It needs no sticky routing. Any replica of a backend can take any request.
- Screens and their APIs share one origin, so no CORS rule exists.
- Its body limit is at least the largest scan or payslip a screen may upload.
- After a restart of the door every screen reconnects and reloads its list by itself.
- A new app needs one new route file and no change to any other route file.
- A route file arrives together with the Service it names, because the door does not start when a name is unknown.

### What it is configured with

| Object | Kind | Holds | Rule |
| --- | --- | --- | --- |
| door.conf | NGINX configuration file | the one server block, with the HTTPS listener, the staff host name, the certificate files, the body limit, the log format and the headers every route shares | One for the whole door. It includes every file of the routes folder and holds a location for every other path, which answers 404 |
| routes/{app}.conf | NGINX configuration file, one per app | two prefix locations, /{app}/ to the web Service and /api/{app}/ to the backend Service | proxy_pass names the Service and no path, so the path goes on as the browser sent it. No location uses a regular expression, so the longest prefix wins |
| ConfigMap | made by the configMapGenerator of Kustomize | door.conf and every route file | Its name ends in a hash of its content. A changed file gives a new name, and the Deployment rolls out again |
| Deployment | Kubernetes Deployment, in the edge namespace | the stock NGINX image, with the ConfigMap and the certificate Secret mounted as files | No image is built for the door. The route files are mounted outside conf.d, because the image reads every file there as a server of its own |
| Service | Kubernetes Service of type LoadBalancer | the address staff reach from the laptop | cloud-provider-kind, a program that runs on the laptop beside the cluster, gives it an address. Without that program the Service stays pending |
| Certificate Secret | Kubernetes Secret | the certificate and the key of the staff host name | Mounted as two files that door.conf names |

### Routes

> A hub lives under the API prefix of its app, so the same location carries it. The compliance screen asks /api/onboarding/ whose token it is, with a token that names both audiences.

| Public path | Goes to | Namespace | Carries |
| --- | --- | --- | --- |
| /onboarding/ and /api/onboarding/ | the onboarding web bundle and onboarding-app | apps | the Angular bundle, REST, uploads of ID scans and CustomerHub |
| /credit/ and /api/credit/ | the credit web bundle and credit-app | apps | the bundle, REST, uploads of payslips and CreditHub |
| /compliance/ and /api/compliance/ | the compliance web bundle and compliance-app | apps | the bundle, REST and CaseHub |
| /products/ and /api/products/ | web/catalog and products | apps | the bundle and REST |
| /ledger/ and /api/ledger/ | the back-office web bundle and ledger | core | the bundle, REST and LedgerHub |
| /auth/realms/ and /auth/resources/ | Keycloak | platform | sign-in pages and the token requests of the screens. The admin console is not routed |
| /analytics/ | Superset | apps | from phase 8, with its route file |

### A request, step by step

- 1. The browser opens a TLS connection to the staff host name, and the listener ends it.
- 2. The door picks the location with the longest matching path prefix. A path that matches no route gets 404.
- 3. It forwards the request as plain HTTP to the Service behind that location. Path, token and body are unchanged, and the Host header is the one the browser sent.
- 4. The backend checks the token and answers. The door passes the answer back.
- 5. For a WebSocket the door sets the two upgrade headers itself, because NGINX does not pass them on by default, and then carries bytes both ways until one side closes.

### When something is down

| What is down | What staff see |
| --- | --- |
| One backend | An error from the door for that app only. Every other app keeps working |
| Keycloak | Signed-in staff keep working until their token runs out. Nobody new can sign in |
| The door itself | Nothing loads. Open WebSockets drop, and screens reconnect when it is back |
| A Service that was deleted and made again | Errors for that app until the door restarts. NGINX keeps the address it read when it started |

### Not in this design yet

| Topic | State |
| --- | --- |
| Who issues the certificate | A certificate made once by hand is enough on a laptop. Nothing renews it |
| A start page | No route matches the bare address of the door |
| Operator screens | Grafana, the Airflow screen and the Keycloak admin console are not routed through this door |
| The largest upload | No sheet names a size for a scan or a payslip yet, so the body limit has no number to follow. Without a set limit NGINX refuses a body over 1 MB |

### Hard spots

#### A plain NGINX and no controller

_Your call_

The door is one NGINX Deployment. Its configuration is door.conf and one route file per app, written by hand and kept in git.

> Instead of NGINX Gateway Fabric, which writes the same configuration from Gateway API objects through a control plane. Less infrastructure stands before the architecture itself.

#### No path is rewritten

_My proposal_

The door forwards the path it received. A backend maps its endpoints under /api/{app}/ itself.

> Instead of cutting the prefix at the door. One path then shows in the browser, the OpenAPI file, the logs and the Location header of a 201.

#### One route file per app

_Your call_

Each app has its own file in the Kustomize folder of the door, with its two locations. door.conf includes them all.

> Instead of one long file that every new module edits. Also instead of a file in the folder of each app, which would make the door collect its configuration from many folders.

#### What door.conf sets by hand

_My proposal_

It passes the two upgrade headers of a WebSocket, keeps the Host header as the browser sent it, logs the path without the query string and sets the body limit.

> Instead of the defaults. NGINX by itself drops the upgrade headers, puts the Service name into the Host header, logs the whole address and refuses a body over 1 MB.

#### A token inside a WebSocket address

_My proposal_

A browser cannot set a header on a WebSocket, so the SignalR client sends the token in the address. The log format of the door writes the path without the query string.

> Instead of the default log line, which would store a working token for every open screen.

#### No sticky routing

_My proposal_

Screens use WebSockets only and skip the negotiate request, so a connection is a single WebSocket, which stays on one replica by nature. A plain request carries its token and may land anywhere.

> Instead of session persistence, which would tie every person to one replica.

#### Keycloak under the same address

_My proposal_

Sign-in pages are served under /auth/ on the staff host name, and Keycloak is told its one public address.

> Instead of a second host name, which would need CORS rules for the token requests of the screens. Every token then names the same issuer, whichever way it was asked for.

#### No token check at this door

_My proposal_

The door lets every request through, and each backend checks the token and the role itself.

> Instead of a second check here, which would be one more place to keep roles in step.

#### No retry and no timeout per route

_My proposal_

The door passes no request on to another server after a failure, and it keeps the timeouts of NGINX. An open screen stays connected, because its hub sends a ping every 15 seconds and the door closes a connection only after 60 silent seconds.

> Instead of retries, which could send a POST twice. Both numbers are defaults, of SignalR and of NGINX, so neither is configured.

#### A route change is a rollout

_Your call_

A changed file gives the ConfigMap a new name, so the Deployment starts a new pod with the new routes. Open WebSockets drop, and the screens reconnect.

> Instead of a reload inside the running pod, which needs something that watches the files. A route changes only when an app arrives.

#### Service names are read at the start

_Your call_

NGINX looks every Service name up once, when it starts, and does not start when one is unknown. So a route file arrives together with its Service, and phase 1 has the routes of products and Keycloak only.

> Instead of a lookup for every request, which needs a resolver and a variable in every route.

#### Counts as metrics, time in the log

_Your call_

The NGINX Prometheus exporter runs beside NGINX in the pod and publishes request and connection counts. The access log holds the time of each request and the time its backend took.

> Instead of latency metrics, which a plain NGINX does not publish. The 10 ms target is read from the log.

#### No span from the door

_Your call_

The door adds no span to a trace, so a trace starts at the backend that takes the request.

> Instead of the OpenTelemetry module of NGINX, which would be one more part to load and configure. Whether the stock image carries it is not checked.

#### QUERY passes like any other method

_Your call_

The search of onboarding uses the QUERY method with a body. The door holds no list of allowed methods, and a test in phase 1 sends one QUERY through.

> Instead of assuming it. Whether NGINX passes QUERY is not confirmed, so the test decides, and POST /customers/search is the fallback.
