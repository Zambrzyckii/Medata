# credit app

The Angular app of credit-app, used by credit analysts. No code of it exists yet. This sheet names its pages, its routes, what each page calls and what its two pushes do. Everything else follows the screen anatomy. Names are a proposal.

## Diagram

Page map of the credit app. An analyst opens the app under /credit/ and lands on the list of loan applications. From the list the analyst reaches the form for a new application and the page of one application. From that page the analyst reaches the decision form and a payslip. A list of early warnings links each warning to its application. Adding a payslip, approving a decision and rejecting it are buttons on the application page. A rejection opens one field for its reason. The push file listens to CreditHub. A changed application makes the list and its open page load again, and a new warning makes the warning list load again. Every page calls the Api class, which calls the REST face of credit-app under /api/credit/. The list of loan products comes from there too, and credit-app asks products for it over gRPC.

Frames: The credit app, served under /credit/, Pages, one class per file.

| Box | Title | Lines |
| --- | --- | --- |
| u2 | Shared library | look and errors / sign-in, role guard / the push client |
| u1 | A person | opens /credit/ / role credit-analyst / lands on applications |
| h1 | credit-app, hub | CreditHub / one WebSocket per tab / kind and id only |
| g1 | application-create-page.ts | route applications/new / POST /applications / customer number, product, amount / 201 leads to the new application |
| g2 | decision-create-page.ts | route .../decision / POST /applications/{id}/decision / approve or reject, with a reason / then it waits for a second person |
| g3 | Three buttons without a page | add a payslip, as multipart / approve and reject, for an approver / who did not prepare the decision / reject opens one field, the reason |
| g4 | application-list-page.ts | route applications, the first page / GET /applications by status / loads again on application changed |
| g5 | application-details-page.ts | route applications/{id} / GET /applications/{id} / name, decision and payslips / loads again when its id is pushed |
| g6 | document-details-page.ts | route .../payslips/{documentId} / GET the payslip, with the token / shown from memory, not by a link / gone when the page is left |
| g7 | warning-list-page.ts | route warnings / GET /warnings, newest first / loads again on warning raised / a warning links to its application |
| g8 | Two pushes, three pages | application changed carries the application id, and the list and its open page load again / warning raised carries the warning id, and the warning list loads again / a form that was changed is left alone and only says so |
| s0 | push.ts | listens to CreditHub / two kinds of push / each carries one id / also says load again |
| s1 | app.ts, the shell | header links to two lists / one place for errors / starts at applications / routes carry a role guard |
| s2 | models.ts | application and decision / warnings and documents / amounts and income are text / status is a name, as text |
| s3 | api.ts | ten methods in all / all under /api/credit / one lists loan products / returns Observables |
| x2 | products, gRPC | ListProducts, one kind / asked by credit-app / never by the browser |
| x1 | credit-app, REST | under /api/credit/ / applications and warnings / JSON, and one multipart |

| From | To | Kind |
| --- | --- | --- |
| u1 A person | g4 application-list-page.ts | link a person follows |
| g4 application-list-page.ts | g1 application-create-page.ts | link a person follows |
| g4 application-list-page.ts | g5 application-details-page.ts | link a person follows |
| g5 application-details-page.ts | g2 decision-create-page.ts | link a person follows |
| g5 application-details-page.ts | g6 document-details-page.ts | link a person follows |
| g7 warning-list-page.ts | g5 application-details-page.ts | link a person follows |
| h1 credit-app, hub | s0 push.ts | REST or WebSocket |
| s0 push.ts | g7 warning-list-page.ts | call inside the process |
| s1 app.ts, the shell | a shared line | call inside the process |
| a shared line | s3 api.ts | call inside the process |
| s3 api.ts | x1 credit-app, REST | REST or WebSocket |
| x1 credit-app, REST | x2 products, gRPC | gRPC |

Legend: lilac bar, comes from the shared library and is not written again. Three dots in a route stand for applications/{id}. Every page opens for the role credit-analyst only.

#### Must do

- Let an analyst open a loan application for an existing customer.
- Let an analyst add payslips and look at them.
- Let an analyst prepare a decision with a reason, and let an approver who did not prepare it approve it or reject it with a reason.
- Show whether an approved loan is paid out or refused by the ledger, without a reload.
- Show early warnings with their evidence, each linked to its application.

#### Must hold

- Everything the screen anatomy holds applies here. Only what is special to this app follows.
- The app never suggests a decision. It shows the application, the payslips and the warnings, and a person decides.
- A change of an application is on its open page within 2 seconds of its commit, without a reload.
- After a reconnect the open list or page loads again, because a push sent meanwhile is lost.
- An application is shown while onboarding-app is silent. Only the name is missing, and the page says so.
- The approve and the reject button are missing for the author of the decision. The backend refuses the author anyway.
- An application, a payslip, a decision and a rejection are sent once. Their buttons are off while the request runs.
- A push for the open application does not wipe a reason that is being typed. The page only says that the application changed.
- A payslip is asked for with the token, and it is gone from memory when its page is left.
- Amount and income are never numbers in the app. They stay text.
- No name, no income and no employer goes to a storage of the browser, to the console or into a route.
- A person without the role credit-analyst sees the no-access page and nothing else.

### Pages

| Page | Route under /credit/ | Calls, under /api/credit unless it says more | Opens for | After it is done |
| --- | --- | --- | --- | --- |
| application-list-page | applications | GET /applications with a status | credit-analyst | stays, and loads again on application changed |
| application-create-page | applications/new | GET /loan-products for the choice, then POST /applications | credit-analyst | goes to the new application |
| application-details-page | applications/{id} | GET /applications/{id}. Its buttons send POST /applications/{id}/payslips, POST /applications/{id}/decision/approval and POST /applications/{id}/decision/rejection | credit-analyst | stays, and loads again after each action and when its id is pushed |
| decision-create-page | applications/{id}/decision | POST /applications/{id}/decision | credit-analyst | goes to the application |
| document-details-page | applications/{id}/payslips/{documentId} | GET /applications/{id}/payslips/{documentId} | credit-analyst | stays |
| warning-list-page | warnings | GET /warnings | credit-analyst | stays, and loads again on warning raised |
| none | the bare base path | nothing | credit-analyst | redirects to applications |
| no-access-page | any route, for a person without the role | nothing | every signed-in person | stays |
| not-found-page | any other path | nothing | credit-analyst | stays |

### api.ts

> Paths are relative to /api/credit, the base address of the class. No method leaves it.

| Method | Call | Returns |
| --- | --- | --- |
| getApplications(status) | GET /applications, with the status | ApplicationList |
| getApplication(id) | GET /applications/{id} | LoanApplication |
| openApplication(payload) | POST /applications | LoanApplication |
| addPayslip(id, file) | POST /applications/{id}/payslips, as multipart | nothing |
| getPayslip(id, documentId) | GET /applications/{id}/payslips/{documentId} | the bytes of the payslip |
| prepareDecision(id, payload) | POST /applications/{id}/decision | nothing |
| approveDecision(id) | POST /applications/{id}/decision/approval | nothing |
| rejectDecision(id, payload) | POST /applications/{id}/decision/rejection | nothing |
| getWarnings() | GET /warnings | WarningList |
| getLoanProducts() | GET /loan-products | LoanProductList |

### A loan, from the form to the payout, step by step

- 1. An analyst opens the form, picks a loan product and types the customer number, the amount, the term, the income and the employer.
- 2. POST /applications goes out once. The answer 201 carries the application as Draft, and the app goes to its page.
- 3. The analyst adds the payslips on that page, one file at a time.
- 4. The analyst opens the decision form, chooses approve and types the reason. The application now says decided, and it waits.
- 5. An approver opens the application. The approve button is there, because the approver did not prepare the decision.
- 6. Approve asks once and sends POST /applications/{id}/decision/approval. The page says approved, payout pending.
- 7. The ledger pays out and answers on accounts. credit-app turns the application Paid out and pushes application changed with its id.
- 8. push.ts hands the id to the open page. It is its own, so the page loads again and shows paid out with the loan account.
- 9. Had the ledger refused, the same push would lead to payout refused.
- 10. Had the approver not agreed in step 6, reject would open one field for the reason and send POST /applications/{id}/decision/rejection. The application would be a Draft again, and the analyst would prepare a new decision.

### Forms

> The app checks only what saves a round trip. The limits of the product are checked by the backend, because comparing amounts needs arithmetic the app does not do. The form shows the limits of the chosen product as text.

| Form | Field | Input | Checked in the app |
| --- | --- | --- | --- |
| application | customer number | text | required |
| application | loan product | a choice from the list that credit-app returns, loan products that are not withdrawn | required |
| application | amount, declared income | text | required, digits with at most one decimal point, no sign |
| application | term in months | whole number | required, at least 1 |
| application | employer | text | required |
| decision | outcome | a choice of approve or reject | required |
| decision | reason | text | required |
| payslip, on the application page | file | one file | required |
| rejection, on the application page | reason | text | required |

### models.ts

> The credit sheet names its entities and not its REST answers. These shapes are a proposal, and they bind the backend once you accept them. Amount, income and the limits of a product are strings. The customer name is null while onboarding-app is silent. Author and approver hold the user name the token carries. The decision is null in a Draft.

| Interface | Fields |
| --- | --- |
| ApplicationSummary | id, customerNumber, productCode, amount, status |
| ApplicationList | applications |
| LoanApplication | id, customerNumber, customerName, productCode, amount, currency, termMonths, declaredIncome, employer, status, loanAccount, decision, rejectedDecisions, documents |
| Decision | outcome, reason, author, approver, preparedAt, approvedAt, rejectedBy, rejectionReason, rejectedAt |
| DocumentSummary | id, kind, uploadedBy, time |
| ApplicationPayload | customerNumber, productCode, amount, termMonths, declaredIncome, employer |
| DecisionPayload | outcome, reason |
| ReasonPayload | reason |
| EarlyWarning | id, applicationId, rule, evidence, raisedAt |
| WarningList | warnings |
| LoanProduct | code, name, currency, lowerLimit, upperLimit, longestTermMonths |
| LoanProductList | products |

### Who sees what

> The credit sheet lets only credit-analyst read. You decided that an AML approver is also an analyst. This sheet proposes the same for the credit roles.

| On the page | credit-analyst | credit-analyst who is also credit-approver |
| --- | --- | --- |
| Applications, payslips, warnings and the name | shown | shown |
| New application, add a payslip and prepare a decision | shown | shown |
| Approve and reject, on an application with a prepared decision | hidden | shown, unless this person prepared the decision |

### Refusals this app shows

| Answer | When | Shown |
| --- | --- | --- |
| 422 to POST /applications | onboarding-app does not know the customer, or the customer is not Active | at the customer number field |
| 400 to POST /applications | the product is no open loan product, or the amount or the term is outside its limits | at the fields the problem details name |
| an application without a name | onboarding-app is silent | the application stays, and the page says that the name is not available now |
| a refusal of a decision | the application is decided already | in the shell, and the application loads again |
| a refusal of the approval or of the rejection | the approver prepared the decision, or someone answered first | in the shell, and the application loads again |
| 403 | the role is missing | in the shell |
| 503 to GET /loan-products | products is silent | the form says that the products are not available now, and it cannot be sent |
| 503, or no answer | a service behind credit-app is silent | try again shortly. The form keeps what was typed |

### What arrives when

> The phases are the ones of the Build order tab.

| Phase | Change in the app |
| --- | --- |
| Phase 7 | All six pages and both pushes, together with credit-app |

### Tests

| Kind | Proves |
| --- | --- |
| Page test, application form | the form is sent once, an amount leaves as the text that was typed, and a 422 lands at the customer number |
| Page test, application | it loads again when its own id is pushed, ignores another id and shows an application without a name |
| Page test, payslip | a file is sent once as multipart, and a payslip is shown from what Api returns |
| Page test, approval and rejection | both buttons are missing for the author and without the role, and present for another approver. A rejection is sent once, and a typed reason survives a push for the same application |
| Page test, warnings | the list loads again on warning raised, and each warning links to its application |
| Api test | each of the ten methods calls its path under /api/credit |
| Guard test | a person without the role credit-analyst lands on the no-access page |

### Not in this design yet

| Topic | State |
| --- | --- |
| Closing an early warning | Nothing marks a warning as handled, so the list only grows |
| Finding a customer | The form takes a customer number that is typed. Nothing here searches by name |
| Changing a draft | No endpoint changes an application after it is opened |
| How evidence is laid out | The page prints the fields of the evidence as they arrive |
| Repaying a loan | Nothing books instalments, so the app shows no schedule |

### Hard spots

#### An app of its own

_Your call_

The credit app is its own Angular app, with its own bundle, the base path /credit/ and its own Keycloak client.

> Instead of a module in a shell shared with the other teams.

#### Where the form gets its products

_Your call_

The analyst picks the loan product from a list. The app asks its own backend, and credit-app asks products over gRPC.

> Instead of a call from the browser to the catalog. It is the same decision as in the onboarding app.

#### Every approver is also an analyst

_My proposal_

The role credit-approver includes credit-analyst, as you decided for the AML roles.

> Instead of opening the reads of credit-app to a second role. The credit sheet names credit-analyst only.

#### The backend brings the name

_My proposal_

credit-app asks onboarding-app for the name and puts it into its answer. The app makes one call.

> Instead of a lookup from the browser, as in the compliance app. credit-app may depend on onboarding-app, and compliance-app may not.

#### The app never suggests

_My proposal_

The app shows facts and sends the decision that a person typed. It ranks nothing and proposes nothing.

> Instead of a score or a hint next to the form. The credit sheet forbids a decision made only by a machine.

#### Six pages

_My proposal_

Two lists, an application, two forms and a payslip.

> Instead of one long page. Each has one route and one job.

#### A payslip is added on the application page

_My proposal_

One file at a time, by a button on the page.

> Instead of files in the first form. An application exists before its payslips.

#### A payslip is fetched, not linked

_My proposal_

The app asks for the payslip through Api, with the token, and shows the bytes from memory.

> Instead of a link. The browser would ask without the token and get a 401.

#### Two pushes, three pages

_My proposal_

A changed application reloads the list and its open page. A new warning reloads the warning list. A form that was changed is left alone.

> Instead of one rule for every page.

#### Money stays text

_My proposal_

Amount and income are text in the model, in the form control and in the request, as in the catalog app.

> Instead of number inputs. A JavaScript number is a double.

#### The author sees no approve button

_My proposal_

The app compares the author of the decision with the signed-in person and hides approve and reject.

> Instead of showing a button the backend always refuses.

#### Reject sits next to approve

_My proposal_

Reject opens one field for the reason on the application page, and a send button. The application is a Draft again afterwards.

> Instead of a page of its own. A rejection answers a decision that is already on the screen. Rejecting a decision is not rejecting the loan.

#### The shapes bind the backend

_My proposal_

models.ts is written first, and the REST answers of credit-app follow it.

> Instead of leaving the fields to whoever builds first.
