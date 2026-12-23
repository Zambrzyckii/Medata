# Screen anatomy

How every Angular app of the bank is built, so that five apps read as if one person wrote them. It is the pattern web/catalog already follows, with sign-in, errors and push added from a shared library. The sheet of each app names its pages. Names are a proposal.

## Diagram

Anatomy of one Angular app. A person opens the app in a browser tab through edge-web, which sends the base path of the app to a web image that only serves the bundle. Inside the bundle the start files set up the router, the HTTP client and sign-in, the shell shows the signed-in person and one place for errors, and the routes lead to pages. Pages keep their state in signals, call one Api class and listen to push streams. The Api class calls the backend of the app over REST, and in one named case a second backend. The push file listens to the hub of the backend over one WebSocket. Four pieces come from a shared library and are the same in every app, the look, the error handling, the push client and the sign-in at Keycloak.

Frames: One Angular app, served under /{app}/.

Columns and groups: From the shared library, the same in every app.

| Box | Title | Lines |
| --- | --- | --- |
| p1 | A person | one browser tab / opens /{app}/ / one role or several |
| p2 | edge-web | /{app}/ to the bundle / /api/{app}/ to the API / changes no path |
| p3 | Web image | NGINX with the bundle / index.html for a path / it does not know / proxies nothing |
| a1 | main.ts and app.config.ts | start the app, without zones / router, HTTP client, two interceptors / sign-in runs before the first page / no address of any environment |
| a2 | app.ts, the shell | header with the name of the person / sign out / one place for error messages / router outlet for the pages |
| a3 | app.routes.ts | one line per page / static paths before paths with a parameter / a role guard on every route / all under the base path /{app}/ |
| b1 | {thing}-list-page.ts | loads through Api, keeps rows in a signal / more rows by cursor / loads again on a push / loads again after a reconnect |
| b2 | {thing}-details-page.ts | one record by the id in the route / actions are buttons that call Api / a button the role may not use is hidden / loads again after every action |
| b3 | {thing}-create-page.ts | typed reactive form / getRawValue() is the payload / a file travels as multipart / a refusal is shown at the form |
| c1 | api.ts | one class, one method per endpoint / returns an Observable, holds no state / every path starts with /api/{app} |
| c2 | models.ts | interfaces that mirror the backend shapes / a list is wrapped in an object / amounts are decimal text |
| c3 | push.ts | names the hub and its kinds of push / one stream per kind, carrying the id / one stream that says load again |
| s1 | Look | one stylesheet for every app / page frame, table, form row / no component library |
| s2 | Errors | one message per failed call / 401 starts sign-in again / shown in the shell |
| s3 | Push client | one WebSocket per tab / WebSockets only / reconnects without end / fresh token on every connect |
| s4 | Sign-in | code flow with PKCE / token refreshed in time / token added to API calls / role guard for routes |
| x2 | Its backend, REST | under /api/{app}/ / checks token and role / answers JSON |
| x4 | A second backend | another API prefix / only where a sheet says so |
| x3 | Its backend, hub | one WebSocket / kind and id only |
| x1 | Keycloak | sign-in pages under /auth/ / one public client per app / roles inside the token |

| From | To | Kind |
| --- | --- | --- |
| p1 A person | a1 main.ts and app.config.ts | REST or WebSocket |
| p1 A person | p2 edge-web | REST or WebSocket |
| p2 edge-web | p3 Web image | REST or WebSocket |
| a1 main.ts and app.config.ts | a2 app.ts, the shell | call inside the process |
| a2 app.ts, the shell | a3 app.routes.ts | call inside the process |
| a3 app.routes.ts | b2 {thing}-details-page.ts | call inside the process |
| b1 {thing}-list-page.ts | c1 api.ts | call inside the process |
| c3 push.ts | b1 {thing}-list-page.ts | call inside the process |
| c1 api.ts | x2 Its backend, REST | REST or WebSocket |
| c1 api.ts | x4 A second backend | REST or WebSocket |
| x3 Its backend, hub | c3 push.ts | REST or WebSocket |
| s4 Sign-in | x1 Keycloak | REST or WebSocket |

Legend: lilac bar, comes from the shared library and is not written again. The dashed frame is one bundle. Names in braces stand for the app and for the thing a page shows.

#### Must do

- Let a person do every action their role has in one backend, and nothing else.
- Send people to Keycloak to sign in, and never ask for a password itself.
- Show a refusal of the backend in words a person can act on.
- Change an open page when a push says its data changed.
- Look and behave the same in all five apps.

#### Must hold

- The first page is on screen within 2 seconds of opening the app, the sign-in redirect not counted.
- A page that needs one query shows its data within 300 ms of the click, at the 95th percentile.
- An open list changes within 2 seconds of the commit that changed it.
- The first download of an app stays under 500 kB, the warning line web/catalog already has.
- The bundle holds no address of any environment. Every path is relative to the origin it was loaded from.
- The app writes the token to no storage. Only the SignalR client puts it into an address, the one of its WebSocket.
- The app checks roles only to hide what would be refused. The backend decides.
- A form is sent once. Its button is off while the request runs, and the app never repeats a POST by itself.
- A push never overwrites what a person is typing.
- Nothing a person typed is lost by a 503 or a lost network.
- No page keeps data after it is left, so there is no shared cache to go stale.
- Every field has a label, and every action can be reached with the keyboard.
- No name or number of a customer goes to the console.
- Every app runs on the major version of Angular that the shared package names.
- A published version of the shared package never changes. A fix gets a new version.
- The token of the package registry is in no image layer and in no commit.

### What lives where

| Thing | Lives in | Rule |
| --- | --- | --- |
| Rows of a list | a signal in the page | Gone when the page is left. Loaded again on a push and after a reconnect |
| A form | a typed reactive form in the page | getRawValue() is the payload. A file travels as multipart |
| The signed-in person | the sign-in piece of the shared library | Name and roles, read from the token. Shown in the shell |
| The token | the memory of the tab | Refreshed shortly before it expires. Gone when the tab closes |
| The hub connection | the push client, one per tab | Opened after sign-in, closed with the tab |
| An error to show | the shell, or the form that caused it | One message at a time, in plain words |

### The five apps

> Every app gets its own sheet for its pages. The paths below are the ones edge-web already routes.

| App | Opened at | Calls | Hub | Roles |
| --- | --- | --- | --- | --- |
| catalog, today web/catalog | /products/ | /api/products/ | none | every signed-in role reads, product-admin changes |
| onboarding | /onboarding/ | /api/onboarding/ | CustomerHub | advisor |
| credit | /credit/ | /api/credit/ | CreditHub | credit-analyst, credit-approver |
| compliance | /compliance/ | /api/compliance/, and one lookup at /api/onboarding/ | CaseHub | aml-analyst, aml-approver |
| back-office | /ledger/ | /api/ledger/ | LedgerHub | operations, operations-approver |

### One click, step by step

- 1. A person opens application 42 in the credit app. The guard of the route checks the role in the token.
- 2. The page asks Api for the application, and the interceptor adds the token to the call.
- 3. The page shows the record. The approve button is there only for the role credit-approver, and not for the author of the decision.
- 4. The click turns the button off and sends POST /applications/42/decision/approval.
- 5. On success the page loads the record again. On a 403 or a 409 the shell shows the reason, and the page loads the record again too.
- 6. Meanwhile the push application changed, with the id 42, reaches every other open credit app. A page that shows 42 loads it again.

### Routes of an app

> Static paths stand before paths with a parameter, because the first match wins. The guard of a route names the role that may open it.

| Path under the base path | Page | Asks the backend |
| --- | --- | --- |
| /{things} | {thing}-list-page | GET /{things}, more rows by cursor |
| /{things}/new | {thing}-create-page | POST /{things} |
| /{things}/{id} | {thing}-details-page | GET /{things}/{id}, and one POST per action |
| /{things}/{id}/edit | {thing}-edit-page | GET to fill the form, PUT to save |
| the bare base path | none | redirects to the first list |
| any other path | not-found-page | nothing |
| a path the role may not open | no-access-page | nothing. The page names the roles the path needs |

### Where the code lives

> File names carry no component suffix, as in web/catalog. A path that starts with app/ sits under src/ of the workspace.

| Path | Holds |
| --- | --- |
| web/{app}/, with its own package.json and angular.json | one Angular workspace per app, as web/catalog is today |
| web/{app}/.npmrc | maps the scope of the shared package to GitHub Packages and reads the token from the environment. It holds no token |
| src/main.ts and app/app.config.ts | the start of the app and its providers |
| app/app.ts with app.html and app.css | the shell |
| app/app.routes.ts | every route of the app |
| app/api.ts and app/models.ts | every endpoint and every shape the app uses |
| app/push.ts | the hub of the app and its kinds of push |
| app/{feature}/ | the pages of one feature, one class per file, template inline |
| web/{app}/Dockerfile and nginx/ | the web image |
| web/shared/, a workspace of its own | the shared library, with sign-in, the two interceptors, the role guard, the push client, the error banner and the stylesheet |

### Who answers what

> Errors arrive as problem details, and the text shown comes from their title and detail.

| Answer | Means | What the app does |
| --- | --- | --- |
| 400 | the request broke a rule of the form | shows the messages of the problem details at the fields |
| 401 | the sign-in has ended | starts sign-in again and comes back to the same page |
| 403 | the role may not do this | says so in the shell. The button should not have been there |
| 404 | the record does not exist | the page says that nothing was found |
| 409 | it exists already, or someone changed it first | shows the reason and loads the record again |
| 422 | the bank refuses, for example after a sanctions hit | shows the reason at the form |
| 503, or no answer | a part behind the door is silent | says try again shortly, and keeps what was typed |

### Packages that arrive

| Package | Why | State |
| --- | --- | --- |
| the shared package | the look, the errors, the push client and the sign-in | built in web/shared and installed from GitHub Packages |
| @microsoft/signalr | the client of the hubs | needs your yes before it is installed |
| keycloak-angular, with keycloak-js | sign-in, the token interceptor and the base of the role guard | needs your yes, and a check that it supports Angular 22 |
| nothing else | no store, no component library and no date library | the browser and Angular cover the rest |

### Tests

| Kind | Proves | With |
| --- | --- | --- |
| Page test | a page shows what a fake Api returns, and a refusal lands at the form | Vitest and the Angular test bed, as in web/catalog |
| Api test | every method calls the right path with the right body | the HTTP testing tools of Angular |
| Guard test | a route opens for its role and for no other | a fake sign-in piece |
| Push test | a page loads again on its kind of push, and leaves a changed form alone | a fake push stream |

### Not in this design yet

| Topic | State |
| --- | --- |
| How it looks | No visual design exists. The shared stylesheet starts from what web/catalog has |
| Tests in a real browser | No end-to-end test is planned |
| A start page | Nothing lists the five apps. A person needs the address of theirs |
| Other languages | Every text is English |
| A person with roles in two apps | Each app is its own tab and its own sign-in redirect |

### Hard spots

#### Angular for every screen

_Your call_

Modules are written in C#, and their screens in Angular.

> Instead of a second frontend framework next to it.

#### One app per team

_Your call_

Each team has its own Angular app, with its own bundle, base path and Keycloak client.

> Instead of one shell with a module per team, where every change of one team touches a shared app.

#### A workspace per app

_Your call_

Every app is its own Angular workspace, with its own package.json and its own lock file, as web/catalog is today. web/catalog stays where it is.

> Instead of one workspace for all five, where one Angular version and one lock file bind every team.

#### The shared package comes from a registry

_Your call_

The build of web/shared publishes each version to a package registry, and an app installs it by that version.

> Instead of package files kept in the repository, or a path to the build folder of the library, which carries no version.

#### GitHub Packages holds the packages

_Your call_

The shared package is published to GitHub Packages, under the scope of the account that owns the repository. The sheet Shared packages shows the way and the tokens.

> Instead of a registry of our own beside the cluster, which works offline and needs no token to read.

#### Sign-in through keycloak-angular

_Needs your decision_

The shared library configures keycloak-angular once. It brings the token interceptor, the token refresh and the base of the role guard.

> Instead of keycloak-js alone, where the interceptor and the guard are written by hand. Its support for Angular 22 is not confirmed yet.

#### The shared library is a versioned package

_My proposal_

The workspace web/shared builds one npm package, and every app names the version it uses. It is to the screens what the chassis is to the C# services.

> Instead of copies of the same files in five apps, which drift apart with the first fix.

#### Angular is a peer of the shared package

_My proposal_

The shared package names the Angular version it was built for as a peer dependency, and npm checks it when an app installs.

> Instead of five apps that move to a new Angular version one by one, with nobody noticing.

#### web/catalog is the template

_My proposal_

New apps follow what web/catalog does. Standalone parts, no zones, signals, pages named after what they show, one Api class, one models file and typed reactive forms.

> Instead of a newer style for the new apps. Five apps should read as if one person wrote them.

#### No store

_My proposal_

A page keeps its rows in signals and loads them itself.

> Instead of a store or a shared cache, which a push would have to keep right in every tab.

#### Everything is relative

_My proposal_

The bundle calls /api/{app}, /auth and its hub on the origin it was loaded from.

> Instead of an environment file per stage. One image runs on a laptop and anywhere else.

#### The app hides, the backend refuses

_My proposal_

A route guard and hidden buttons follow the roles in the token.

> Instead of trusting the browser. The same check runs in the backend, and a 403 still gets a message.

#### A button is off while its request runs

_My proposal_

A form cannot be sent twice by a double click.

> Instead of an Idempotency-Key, which a person at a form does not have.

#### A push never touches a form

_My proposal_

A list loads again on its kind of push. A details page loads again when the id is its own, unless its form has been changed, and then it only says so.

> Instead of replacing what a person is typing with fresher data.

#### Errors have one place

_My proposal_

The error interceptor turns every failed call into one message in the shell. A 400 and a 422 also reach the form that caused them.

> Instead of a silent empty list, which is what web/catalog shows today.

#### The web image proxies nothing

_My proposal_

NGINX in the image serves the bundle under its base path and answers an unknown path with index.html.

> Instead of the lab image, which also proxies /api to the gateway. The door does that now.

#### Pages are not loaded lazily

_My proposal_

Routes name their page classes directly, as in web/catalog.

> Instead of a chunk per page. An app has a handful of pages, and the whole of it stays under the size line.

#### An app asks its own backend

_My proposal_

Every app calls one API prefix, its own. Data of another service reaches it through its backend, which asks over gRPC. The compliance app is the one exception, because compliance-app may not call onboarding-app.

> Instead of a browser that calls several services. A token then names one audience, and a rule lives in the service that enforces it.
