# onboarding app

The Angular app of onboarding-app, used by advisors. No code of it exists yet. This sheet names its pages, its routes, what each page calls and what its one push does. Everything else follows the screen anatomy. Names are a proposal.

## Diagram

Page map of the onboarding app. An advisor opens the app under /onboarding/ and lands on the customer search. From the search the advisor reaches the registration form and the page of one customer. From the customer page the advisor reaches the KYC form and a document. The push file listens to CustomerHub, and a status change makes the search run again and the customer page load again. Every page calls the Api class, which calls the REST face of onboarding-app under /api/onboarding/. The list of account products comes from there too, and onboarding-app asks products for it over gRPC.

Frames: The onboarding app, served under /onboarding/, Pages, one class per file.

| Box | Title | Lines |
| --- | --- | --- |
| u2 | Shared library | look and errors / sign-in, role guard / the push client |
| u1 | A person | opens /onboarding/ / role advisor / lands on the search |
| h1 | onboarding-app, hub | CustomerHub / one WebSocket per tab / kind and id only |
| g1 | customer-create-page.ts | route customers/new / POST /customers, as multipart / the KYC form and the ID scan / 202 leads to the customer page |
| g2 | kyc-edit-page.ts | route .../kyc / GET the customer, then PUT the KYC / occupation, income and turnover / a push leaves a changed form alone |
| g3 | One push, three reactions | status changed carries the number / the search runs again / the customer page loads again / a changed KYC form only says so |
| g4 | customer-list-page.ts | route customers, the first page / QUERY /customers, text in the body / more rows by cursor / shows number, name and status |
| g5 | customer-details-page.ts | route customers/{number} / GET /customers/{number} / status, IBAN once open, documents / loads again on status changed |
| g6 | document-details-page.ts | route .../documents/{id} / GET the scan, with the token / shown from memory, not by a link / gone when the page is left |
| s0 | push.ts | listens to CustomerHub / one kind, status changed / carries the customer number / also says load again |
| s1 | app.ts, the shell | header links to two pages / one place for errors / base path goes to customers / routes carry a role guard |
| s2 | models.ts | Customer and KycProfile / summaries and a page of them / income and turnover are text / status is a name, as text |
| s3 | api.ts | six methods in all / all under /api/onboarding / one lists account products / returns Observables |
| x2 | products, gRPC | ListProducts, one kind / asked by onboarding-app / never by the browser |
| x1 | onboarding-app, REST | under /api/onboarding/ / role advisor only / JSON, and one multipart |

| From | To | Kind |
| --- | --- | --- |
| u1 A person | g4 customer-list-page.ts | link a person follows |
| g4 customer-list-page.ts | g5 customer-details-page.ts | link a person follows |
| g5 customer-details-page.ts | g6 document-details-page.ts | link a person follows |
| g4 customer-list-page.ts | g1 customer-create-page.ts | link a person follows |
| g5 customer-details-page.ts | g2 kyc-edit-page.ts | link a person follows |
| h1 onboarding-app, hub | s0 push.ts | REST or WebSocket |
| s0 push.ts | g4 customer-list-page.ts | call inside the process |
| s1 app.ts, the shell | a shared line | call inside the process |
| a shared line | s3 api.ts | call inside the process |
| s3 api.ts | x1 onboarding-app, REST | REST or WebSocket |
| x1 onboarding-app, REST | x2 products, gRPC | gRPC |

Legend: lilac bar, comes from the shared library and is not written again. Three dots in a route stand for customers/{number}. Every page opens for the role advisor only.

#### Must do

- Let an advisor find a customer by number, name or PESEL.
- Let an advisor register a customer with the KYC form and the ID scan.
- Show the advisor whether the account is still opening, open or refused, without a reload.
- Let an advisor change the KYC profile of a customer.
- Let an advisor look at the documents of a customer.

#### Must hold

- Everything the screen anatomy holds applies here. Only what is special to this app follows.
- The advisor sees account opening after the 202, and never a success that a later answer could take back.
- A status change is on an open customer page within 2 seconds of its commit, without a reload.
- After a reconnect the open page loads again, because a push sent meanwhile is lost.
- The registration is sent once. Its button is off while the request runs, and a 503 keeps the form and the chosen file.
- Names, PESEL, addresses and ID numbers live only in the signals of the open page. None of them goes to a storage of the browser, to the console or into a route.
- The app never receives the customer token. Advisors work with the customer number.
- A scan is asked for with the token, and it is gone from memory when its page is left.
- Income and turnover are never numbers in the app. They stay text.
- The PEP flag is shown and never typed.
- A person without the role advisor sees the no-access page and nothing else.

### Pages

| Page | Route under /onboarding/ | Calls, under /api/onboarding unless it says more | Opens for | After it is done |
| --- | --- | --- | --- | --- |
| customer-list-page | customers | QUERY /customers, with the search text in the body | advisor | stays, and runs the search again on status changed |
| customer-create-page | customers/new | GET /account-products for the choice, then POST /customers as multipart | advisor | goes to the page of the new customer |
| customer-details-page | customers/{number} | GET /customers/{number} | advisor | stays, and loads again on status changed with its own number |
| kyc-edit-page | customers/{number}/kyc | GET /customers/{number}, then PUT /customers/{number}/kyc | advisor | goes to the customer |
| document-details-page | customers/{number}/documents/{id} | GET /customers/{number}/documents/{id} | advisor | stays |
| none | the bare base path | nothing | advisor | redirects to customers |
| no-access-page | any route, for a person without the role | nothing | every signed-in person | stays |
| not-found-page | any other path | nothing | advisor | stays |

### api.ts

> Paths are relative to /api/onboarding, the base address of the class. No method leaves it. The search is the one call that is no GET, POST or PUT. It goes out through the general request method of HttpClient, which has no shortcut for QUERY.

| Method | Call | Returns |
| --- | --- | --- |
| searchCustomers(text, cursor) | QUERY /customers, with the search text and the cursor of the last page in the body | CustomerPage |
| getCustomer(number) | GET /customers/{number} | Customer |
| registerCustomer(form, scan) | POST /customers, as multipart | RegistrationAnswer |
| updateKyc(number, payload) | PUT /customers/{number}/kyc | nothing |
| getDocument(number, id) | GET /customers/{number}/documents/{id} | the bytes of the scan |
| getAccountProducts() | GET /account-products | AccountProductList |

### Registering a customer, step by step

- 1. The advisor opens the form. The page asks onboarding-app for the account products, and onboarding-app asks products.
- 2. The advisor fills the form and picks the scan. Send turns the button off, and POST /customers goes out once, as multipart.
- 3. The answer 202 carries the customer number and the status account opening. The app goes to the page of that customer.
- 4. The page shows the customer as Pending, with the words account opening.
- 5. The ledger answers on accounts. onboarding-app turns the customer Active and pushes status changed with the number.
- 6. push.ts hands the number to the page. It is its own, so the page asks GET /customers/{number} again and shows the IBAN.
- 7. Had the ledger refused, the same push would lead to the status Refused with the reason of the ledger.
- 8. If the WebSocket was down in between, the reconnect makes the page load again, so the advisor still sees the truth.

### Forms

> The app checks only what saves a round trip. The backend checks everything again, and its refusal wins. Neither form has a field for the PEP flag.

| Form | Field | Input | Checked in the app |
| --- | --- | --- | --- |
| registration | name, address, ID document number, occupation | text | required |
| registration | PESEL | text | required, 11 digits. The backend checks the checksum and the birth date |
| registration | birth date | date | required |
| registration | account product | a choice from the list that onboarding-app returns, account products that are not withdrawn | required |
| registration | declared monthly income, expected monthly turnover | text | required, digits with at most one decimal point, no sign |
| registration | ID scan | one file | required |
| KYC | occupation, declared monthly income, expected monthly turnover | the same inputs as in the registration | the same checks |

### models.ts

> The onboarding sheet names its entities and not its REST answers. These shapes are a proposal, and they bind the backend once you accept them. Income and turnover are strings. The status is the name of the backend enum, as a string. The customer answer carries no token and no object key of a document.

| Interface | Fields |
| --- | --- |
| CustomerSummary | number, name, status |
| CustomerPage | customers, nextCursor |
| Customer | number, name, pesel, birthDate, address, idDocumentNumber, accountProductCode, accountCurrency, status, refusalReason, iban, kyc, documents |
| KycProfile | occupation, declaredMonthlyIncome, expectedMonthlyTurnover, pep |
| DocumentSummary | id, kind, uploadedBy, time |
| RegistrationForm | name, pesel, birthDate, address, idDocumentNumber, accountProductCode, occupation, declaredMonthlyIncome, expectedMonthlyTurnover |
| RegistrationAnswer | customerNumber, status |
| KycPayload | occupation, declaredMonthlyIncome, expectedMonthlyTurnover |
| CustomerSearchPayload | text, cursor |
| AccountProduct | code, name, currency |
| AccountProductList | products |

### Refusals and answers this app shows

| Answer | When | Shown |
| --- | --- | --- |
| 202 to POST /customers | no refusal. The customer is saved and the account is being opened | the app goes to the customer page, which says account opening |
| 409 to POST /customers | the PESEL is known | at the PESEL field, with a link to the customer the answer names |
| 422 to POST /customers | screening found a sanctions hit | at the form, with the neutral reason of the answer and nothing more |
| 400 to POST /customers | the PESEL or the birth date is wrong, or the product is no open account product | at the fields the problem details name |
| 503 to POST /customers | screening is silent | try again shortly. The form keeps what was typed and the chosen file |
| 503 to GET /account-products | products is silent | the form says that the products are not available now, and it cannot be sent |
| 404 to GET /customers/{number} | no customer has this number | the page says that nothing was found |

### What arrives when

> The phases are the ones of the Build order tab.

| Phase | Change in the app |
| --- | --- |
| Phase 3 | All five pages and the push. This is the first app with a hub, so the push client joins the shared package here, as a new version |

### Tests

| Kind | Proves |
| --- | --- |
| Page test, registration | the form is sent once as multipart with the scan, and an amount leaves as the text that was typed |
| Page test, refusals | a 409 shows a link to the known customer, a 422 shows the neutral reason, and a 503 keeps the form |
| Page test, customer | the page loads again on status changed with its own number, ignores another number and loads again after a reconnect |
| Page test, KYC form | a push leaves a changed form alone and says that the customer changed |
| Page test, document | the scan is asked for through Api and shown from what Api returns |
| Api test | each of the six methods calls its path, and the search goes out as a QUERY with its text in the body |
| Guard test | a person without the role advisor lands on the no-access page |

### Not in this design yet

| Topic | State |
| --- | --- |
| Adding a document later | Only the scan of the registration exists |
| Kinds and size of a scan | No sheet names the allowed kinds of file or a largest size |
| Changing a name or an address | PUT changes the KYC profile only |
| Ending a customer relationship | Nothing closes a customer yet, so the app has no such button |
| A search without a text | The onboarding sheet does not say whether QUERY /customers answers without one |
| The lookup of a token | The compliance app asks it, so it belongs to the sheet of that app |

### Hard spots

#### An app of its own

_Your call_

The onboarding app is its own Angular app, with its own bundle, the base path /onboarding/ and its own Keycloak client.

> Instead of a module in a shell shared with the other teams.

#### Where the form gets its products

_Your call_

The advisor picks the account product from a list. The app asks its own backend, and onboarding-app asks products over gRPC.

> Instead of a call from the browser to the catalog. The app keeps one backend and a token with one audience, and the list comes from the service that later refuses a wrong product.

#### How the search text travels

_Your call_

In the body of QUERY /customers, so that a name or a PESEL never sits in an address.

> Instead of GET with the text in the query. The door log and the traces already leave query values out, but only by configuration. Also instead of POST, which says that something changes. POST /customers/search stays the fallback if the door does not pass QUERY.

#### Five pages

_My proposal_

A search, a customer, a registration form, a KYC form and a document.

> Instead of one long page. Each has one route and one job.

#### After the 202 the app shows the customer

_My proposal_

The form goes to the page of the new customer, which says account opening until the push arrives.

> Instead of waiting on the form for an answer that another service gives, seconds or hours later.

#### A scan is fetched, not linked

_My proposal_

The app asks for the scan through Api, with the token, and shows the bytes from memory.

> Instead of a link or an image address. The browser would ask without the token and get a 401.

#### One push, three reactions

_My proposal_

The search runs again, the customer page loads again when the number is its own, and a changed KYC form only says that the customer changed.

> Instead of one rule for every page.

#### The PEP flag is shown, never typed

_My proposal_

Screening sets it, and the forms do not have the field.

> Instead of letting an advisor decide who is politically exposed.

#### Personal data stays on the page

_My proposal_

Names, PESEL and addresses live in the signals of a page and are gone when it is left. The search text is not part of the route.

> Instead of a store, a storage of the browser or an address the history keeps.

#### Money stays text

_My proposal_

Income and turnover are text in the model, in the form control and in the request, as in the catalog app.

> Instead of number inputs. A JavaScript number is a double.

#### The push client joins the shared package here

_My proposal_

This is the first app with a hub. The push client is written for it in phase 3 and published as a new version of the shared package.

> Instead of writing it in phase 1, for an app that has no hub.

#### The shapes bind the backend

_My proposal_

models.ts is written first, and the REST answers of onboarding-app follow it.

> Instead of leaving the fields to whoever builds first.
