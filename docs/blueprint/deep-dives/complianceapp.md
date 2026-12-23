# compliance app

The Angular app of compliance-app, used by AML analysts. No code of it exists yet. It is the only app that asks two backends. A case comes from compliance-app, and the name behind its token comes from onboarding-app. Everything else follows the screen anatomy. Names are a proposal.

## Diagram

Page map of the compliance app. An analyst opens the app under /compliance/ and lands on the queue of cases. From the queue the analyst reaches the page of one case, and from there the form that closes it as a false alarm and the form that prepares a report. Approving a report and rejecting it are buttons on the case page, for an approver who did not write the report. A rejection opens one field for its reason. The push file listens to CaseHub and makes the queue load again. Every page calls the Api class, which calls the REST face of compliance-app under /api/compliance/ and, to learn whose token a case holds, onboarding-app under /api/onboarding/.

Frames: The compliance app, served under /compliance/, Pages, one class per file.

| Box | Title | Lines |
| --- | --- | --- |
| u2 | Shared library | look and errors / sign-in, role guard / the push client |
| u1 | A person | opens /compliance/ / role aml-analyst / lands on the queue |
| h1 | compliance-app, hub | CaseHub / one WebSocket per tab / kind and id only |
| g1 | One push, one reaction | case opened carries the case id / the queue loads again / an open case stays as it is / a reconnect loads the queue too |
| g2 | case-report-page.ts | route cases/{id}/report / POST /cases/{id}/report / one field, the reason / then the case waits for approval |
| g3 | Two buttons without a page | approve and reject, on the case / both POST under .../report/ / reject opens one field, the reason / an approver only, never the author |
| g4 | case-list-page.ts | route cases, the first page / GET /cases by status, oldest first / more rows by cursor / loads again on case opened |
| g5 | case-details-page.ts | route cases/{id} / GET /cases/{id} / asks onboarding whose token it is / evidence, decisions, four actions |
| g6 | case-closure-page.ts | route cases/{id}/closure / POST /cases/{id}/closure / a false alarm, with a reason / then the case is closed |
| s0 | push.ts | listens to CaseHub / one kind, case opened / carries the id of the case / also says load again |
| s1 | app.ts, the shell | one header link, the queue / one place for errors / base path goes to cases / routes carry a role guard |
| s2 | models.ts | Case, Decision, ScreeningHit / a summary and a page of them / the name, from onboarding / status is a name, as text |
| s3 | api.ts | seven methods in all / six under /api/compliance / one under /api/onboarding / returns Observables |
| x2 | onboarding-app, REST | under /api/onboarding/ / one lookup, by token / answers number and name |
| x1 | compliance-app, REST | under /api/compliance/ / cases and their decisions / answers JSON |

| From | To | Kind |
| --- | --- | --- |
| u1 A person | g4 case-list-page.ts | link a person follows |
| g4 case-list-page.ts | g5 case-details-page.ts | link a person follows |
| g5 case-details-page.ts | g6 case-closure-page.ts | link a person follows |
| g5 case-details-page.ts | g2 case-report-page.ts | link a person follows |
| h1 compliance-app, hub | s0 push.ts | REST or WebSocket |
| s0 push.ts | g4 case-list-page.ts | call inside the process |
| s1 app.ts, the shell | a shared line | call inside the process |
| a shared line | s3 api.ts | call inside the process |
| s3 api.ts | x1 compliance-app, REST | REST or WebSocket |
| s3 api.ts | x2 onboarding-app, REST | REST or WebSocket |

Legend: lilac bar, comes from the shared library and is not written again. The queue is the list of cases. Every page opens for the role aml-analyst only.

#### Must do

- Show the queue of cases by status, oldest first, and show a new case without a reload.
- Show one case with its evidence and its decisions.
- Show whose case it is, when the case holds a customer token.
- Let an analyst close a case as a false alarm, with a reason.
- Let an analyst prepare a report, and let an approver who did not write it approve it or reject it with a reason.

#### Must hold

- Everything the screen anatomy holds applies here. Only what is special to this app follows.
- A new case is on an open queue within 2 seconds of its commit, without a reload.
- After a reconnect the queue loads again, because a push sent meanwhile is lost.
- The name of a customer is asked for at onboarding-app, shown on the open case page and sent nowhere. compliance-app never receives it.
- A case opens and shows its evidence while onboarding-app is down. Only the name is missing, and the page says so.
- The queue shows no names.
- The approve and the reject button are missing for the author of the report. The backend refuses the author anyway.
- A closure, a report and a rejection are sent once. Their buttons are off while the request runs.
- No name, no token and no evidence goes to a storage of the browser, to the console or into a route.
- Only a new case is pushed. A report that waits, a rejected report and a closed case show at the next load.
- A person without the role aml-analyst sees the no-access page and nothing else.

### Pages

| Page | Route under /compliance/ | Calls, under /api/compliance unless it says more | Opens for | After it is done |
| --- | --- | --- | --- | --- |
| case-list-page | cases | GET /cases with a status | aml-analyst | stays, and loads again on case opened |
| case-details-page | cases/{id} | GET /cases/{id}, then GET /api/onboarding/customers/by-token/{token} when the case holds a token | aml-analyst | stays, and loads again after an approval or a rejection |
| case-closure-page | cases/{id}/closure | POST /cases/{id}/closure | aml-analyst | goes to the case |
| case-report-page | cases/{id}/report | POST /cases/{id}/report | aml-analyst | goes to the case |
| none | the bare base path | nothing | aml-analyst | redirects to cases |
| no-access-page | any route, for a person without the role | nothing | every signed-in person | stays |
| not-found-page | any other path | nothing | aml-analyst | stays |

### api.ts

> Paths are relative to /api/compliance, the base address of the class. One method leaves it and asks onboarding-app. The token of this app names both backends as its audience.

| Method | Call | Returns |
| --- | --- | --- |
| getCases(status, cursor) | GET /cases, with the status and the cursor of the last page if there is one | CasePage |
| getCase(id) | GET /cases/{id} | Case |
| closeCase(id, payload) | POST /cases/{id}/closure | nothing |
| prepareReport(id, payload) | POST /cases/{id}/report | nothing |
| approveReport(id) | POST /cases/{id}/report/approval | nothing |
| rejectReport(id, payload) | POST /cases/{id}/report/rejection | nothing |
| whoIsBehind(token) | GET /api/onboarding/customers/by-token/{token} | CustomerName |

### A case, from the push to the approval, step by step

- 1. An analyst has the queue open. The rules job raises an alert, and compliance-app opens a case and pushes case opened with its id.
- 2. push.ts hands the id to the queue, which asks GET /cases again. The new case appears.
- 3. The analyst opens the case. The page asks compliance-app and gets the evidence and the customer token.
- 4. The page asks onboarding-app whose token it is, with the token of the analyst. The name appears next to the customer number. compliance-app never sees it.
- 5. The analyst decides that this is no false alarm and opens the report form. The reason is typed, and POST /cases/{id}/report goes out once.
- 6. The case now says report prepared. No push tells an approver.
- 7. An approver opens the case later. The approve button is there, because the approver did not write the report.
- 8. Approve asks once and sends POST /cases/{id}/report/approval. The case is closed as reported.
- 9. Had the approver not agreed, reject would open one field for the reason and send POST /cases/{id}/report/rejection. The case would be open again, with the rejected report among its decisions.

### models.ts

> The compliance sheet names its entities and not its REST answers. These shapes are a proposal, and they bind the backend once you accept them. A case from an alert holds a token and no hit. A case from a screening holds a hit and no token. Person holds the user name the token carries, so that the app can compare it with the signed-in person.

| Interface | Fields |
| --- | --- |
| CaseSummary | id, kind, rule, severity, status, openedAt |
| CasePage | cases, nextCursor |
| Case | id, kind, customerToken, alertKey, rule, severity, evidence, hit, status, outcome, decisions |
| ScreeningHit | purpose, reference, screenedName, birthDate, listName, matchedEntry, score |
| Decision | kind, person, time, reason |
| ReasonPayload | reason |
| CustomerName | customerNumber, name |

### Who sees what

> The compliance sheet lets only aml-analyst read a case, and the lookup at onboarding-app answers that role only. An approver must read the case too, so every approver is an analyst as well. That is your decision.

| On the page | aml-analyst | aml-analyst who is also aml-approver |
| --- | --- | --- |
| The queue, a case, its evidence and the name | shown | shown |
| Close as a false alarm and prepare a report, on an open case | shown | shown |
| Approve and reject, on a case with a prepared report | hidden | shown, unless this person wrote the report |

### Refusals this app shows

| Answer | When | Shown |
| --- | --- | --- |
| 404 to GET /cases/{id} | no case has this id | the page says that nothing was found |
| 404 to the lookup of a token | onboarding-app does not know the token, for example after the customer was erased | the case stays, and the page says that the customer is not known |
| 503 or no answer to the lookup | onboarding-app is silent | the case stays, and the page says that the name is not available now |
| a refusal of a closure or of a report | the case is not open any more | in the shell, and the case loads again |
| a refusal of the approval or of the rejection | the approver wrote the report, or someone answered first | in the shell, and the case loads again |
| 403 | the role is missing | in the shell |

### What arrives when

> The phases are the ones of the Build order tab.

| Phase | Change in the app |
| --- | --- |
| Phase 3 | The queue, the case page and the closure, for cases from screening. The Build order calls it a first case screen |
| Phase 6 | The push, the lookup of a name at onboarding-app, the report and its approval |

### Tests

| Kind | Proves |
| --- | --- |
| Page test, queue | it loads again on case opened and after a reconnect, and asks by the chosen status |
| Page test, case with a token | the name is asked for at onboarding-app and shown, and a failed lookup leaves the case on screen |
| Page test, case from a screening | no lookup is made, and the hit is shown |
| Page test, approval and rejection | both buttons are missing for the author and without the role, and present for another approver. A rejection is sent once, with its reason |
| Page test, forms | a closure and a report are sent once, each with its reason |
| Api test | each of the seven methods calls its path, six under /api/compliance and one under /api/onboarding |
| Guard test | a person without the role aml-analyst lands on the no-access page |

### Not in this design yet

| Topic | State |
| --- | --- |
| A push for a waiting report, a rejected report and a closed case | CaseHub pushes only case opened |
| Who else is looking | Nothing shows that another analyst has the same case open |
| How evidence is laid out | The page prints the fields of the evidence as they arrive |
| What a report contains | Only its reason is designed. Sending it to GIIF is not designed either |
| The above-threshold report | Planned for the last build phase. It has no page yet |

### Hard spots

#### An app of its own

_Your call_

The compliance app is its own Angular app, with its own bundle, the base path /compliance/ and its own Keycloak client.

> Instead of a module in a shell shared with the other teams.

#### Every approver is also an analyst

_Your call_

In the realm, aml-approver is a composite role that includes aml-analyst. The token of an approver carries both, so they can read the case they approve and see whose it is.

> Instead of opening the reads of compliance-app and the lookup at onboarding-app to a second role. Both backends stay as they are.

#### The browser joins the two services

_My proposal_

The case comes from compliance-app and the name from onboarding-app. Only the open page holds both.

> Instead of a call between the two backends, which the compliance sheet rules out, or a copy of the names in compliance-app.

#### A case opens without onboarding

_My proposal_

The lookup is a second call that may fail. The case and its evidence are on screen first, and the name arrives after them.

> Instead of waiting for both, which would make every case depend on onboarding-app.

#### No names in the queue

_My proposal_

The queue shows id, rule, severity and status. A name is asked for when one case is opened.

> Instead of a lookup per row, which would ask onboarding-app once for every case and put many names on one screen.

#### Closure and report are pages

_My proposal_

Each has one field, the reason, and its own route.

> Instead of a dialog on the case page.

#### Approval is a button on the case

_My proposal_

The approver reads the case and the report on one page and approves there. The button asks once.

> Instead of a page of its own.

#### Reject sits next to approve

_My proposal_

Reject opens one field for the reason on the case page, and a send button. The case is open again afterwards.

> Instead of a page of its own. Closure and report start work of an analyst and get a route. A rejection answers a report that is already on the screen.

#### The queue loads whole again

_My proposal_

The push carries the id of the new case, and the queue still asks for its page of cases.

> Instead of adding one row by hand, which could break the order and the cursor.

#### The hit is shown to the analyst

_My proposal_

A case from a screening shows the screened name, the list entry and the score.

> Instead of hiding them. The compliance sheet says a hit never leaves its database, and this sheet reads that as no event and no log.

#### The author sees no approve button

_My proposal_

The app compares the author of the report with the signed-in person and hides approve and reject.

> Instead of showing a button the backend always refuses.

#### The shapes bind the backend

_My proposal_

models.ts is written first, and the REST answers of compliance-app follow it.

> Instead of leaving the fields to whoever builds first.
