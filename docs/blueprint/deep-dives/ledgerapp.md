# back-office app

The Angular app of the ledger, used by operations. No code of it exists yet. This sheet names its pages, its routes, what each page calls and what its one push does. Everything else follows the screen anatomy. Names are a proposal.

## Diagram

Page map of the back-office app. A person with the role operations or operations-approver opens the app under /ledger/ and lands on the list of reconciliation breaks. A lookup page leads to the page of one account with its balance and its postings. From a break, from a posting and from the correction list a person with the role operations reaches the correction form. Approving a correction and rejecting it are buttons on the correction list, for an approver who is not its author. A rejection opens one field for its reason. The push file listens to LedgerHub and makes the break list load again. Every page calls the Api class, which calls the REST face of the ledger under /api/ledger/.

Frames: The back-office app, served under /ledger/, Pages, one class per file.

| Box | Title | Lines |
| --- | --- | --- |
| u2 | Shared library | look and errors / sign-in, role guard / the push client |
| u1 | A person | opens /ledger/ / role operations, or / operations-approver |
| h1 | ledger, hub | LedgerHub / one WebSocket per tab / kind and id only |
| g1 | account-lookup-page.ts | route accounts / one field, the account number / calls nothing itself / opens for both roles |
| g2 | account-details-page.ts | route accounts/{number} / GET the account and its postings / older postings come by cursor / a posting links to its reversal |
| g3 | Two buttons without a page | approve and reject, on the list / both POST under /corrections/{id} / reject opens one field, the reason / an approver only, never the author |
| g4 | break-list-page.ts | route breaks, the first page / GET /breaks / loads again on break raised / a break links to its correction |
| g5 | correction-create-page.ts | route corrections/new / POST /corrections / opens for operations only / may carry a break or an entry |
| g6 | correction-list-page.ts | route corrections / GET /corrections / opens for both roles / shows status, author and approver |
| s0 | push.ts | listens to LedgerHub / one kind, break raised / carries the id of the break / also says load again |
| s1 | app.ts, the shell | header links to three pages / one place for errors / base path goes to breaks / routes carry a role guard |
| s2 | models.ts | Account, Posting, Break / Correction and its payload / amounts are text / status is a name, as text |
| s3 | api.ts | seven methods in all / paths start /api/ledger / postings take a cursor / returns Observables |
| x1 | ledger, REST | under /api/ledger/ / both roles may read / operations may correct / approvers say yes or no |

| From | To | Kind |
| --- | --- | --- |
| u1 A person | g4 break-list-page.ts | link a person follows |
| g1 account-lookup-page.ts | g2 account-details-page.ts | link a person follows |
| g2 account-details-page.ts | g5 correction-create-page.ts | link a person follows |
| g4 break-list-page.ts | g5 correction-create-page.ts | link a person follows |
| g6 correction-list-page.ts | g5 correction-create-page.ts | link a person follows |
| h1 ledger, hub | s0 push.ts | REST or WebSocket |
| s0 push.ts | g4 break-list-page.ts | call inside the process |
| s1 app.ts, the shell | a shared line | call inside the process |
| a shared line | s3 api.ts | call inside the process |
| s3 api.ts | x1 ledger, REST | REST or WebSocket |

Legend: lilac bar, comes from the shared library and is not written again. Both roles stands for operations and operations-approver. A break is a reconciliation break.

#### Must do

- Let operations look an account up by its number and see its balance and its postings.
- Show the open reconciliation breaks with their evidence, and show a new one without a reload.
- Let operations enter a correction, alone, for a break or as the reversal of an entry.
- Show every correction with its status, so that an approver finds the waiting ones.
- Let an approver who is not the author approve a correction, or reject it with a reason.

#### Must hold

- Everything the screen anatomy holds applies here. Only what is special to this app follows.
- An open break list shows a new break within 2 seconds of its commit, without a reload.
- After a reconnect the break list loads again, because a push sent meanwhile is lost.
- The app shows no name of a customer. The ledger knows only the customer number.
- An amount is never a number in the app. It stays text from the form to the request, and from the answer to the page.
- The app never calculates a balance. It shows the one the ledger answers.
- The approve and the reject button are missing for the author of a correction. The backend refuses the author anyway.
- A correction and a rejection are sent once. Their buttons are off while the request runs.
- Postings arrive newest first, and older ones arrive by cursor when a person asks.
- Only a new break is pushed. A waiting correction and a closed break show at the next load.
- A person with neither role sees the no-access page and nothing else.

### Pages

| Page | Route under /ledger/ | Calls, under /api/ledger | Opens for | After it is done |
| --- | --- | --- | --- | --- |
| break-list-page | breaks | GET /breaks | both roles | stays, and loads again on the push break raised |
| account-lookup-page | accounts | nothing | both roles | goes to the account that was typed |
| account-details-page | accounts/{number} | GET /accounts/{number} and GET /accounts/{number}/postings | both roles | stays, and adds older postings by cursor |
| correction-list-page | corrections | GET /corrections | both roles | stays, and loads again after an approval or a rejection |
| correction-create-page | corrections/new | POST /corrections | operations | goes to the correction list |
| none | the bare base path | nothing | both roles | redirects to breaks |
| no-access-page | any route, for a person without its role | nothing | every signed-in person | stays |
| not-found-page | any other path | nothing | both roles | stays |

### api.ts

> Paths are relative to /api/ledger, the base address of the class.

| Method | Call | Returns |
| --- | --- | --- |
| getAccount(number) | GET /accounts/{number} | Account |
| getPostings(number, cursor) | GET /accounts/{number}/postings, with the cursor of the last page if there is one | PostingPage |
| getBreaks() | GET /breaks | BreakList |
| getCorrections() | GET /corrections | CorrectionList |
| createCorrection(payload) | POST /corrections | Correction |
| approveCorrection(id) | POST /corrections/{id}/approval | nothing |
| rejectCorrection(id, payload) | POST /corrections/{id}/rejection | nothing |

### A break, from the push to the booking, step by step

- 1. A person with the role operations has the break list open. The rules job raises a break, and the ledger stores it and pushes break raised with its id.
- 2. push.ts hands the id to the break list, which asks GET /breaks again. The new break appears with its evidence.
- 3. The person follows the link of the break. The correction form opens and carries the id of the break.
- 4. The person types the two accounts, the amount and the reason. The button turns off, and POST /corrections is sent once.
- 5. The form goes to the correction list, where the correction waits.
- 6. An approver opens the list later. No push tells them. The approve button is there, because they are not the author.
- 7. Approve asks once and sends POST /corrections/{id}/approval. The ledger books the entry, and the break closes by itself.
- 8. The break leaves the break list at its next load. No push says that a break closed.
- 9. Had the approver not agreed, reject would open one field for the reason and send POST /corrections/{id}/rejection. The correction would end as rejected, and the break would stay open.

### Forms

> The app checks only what saves a round trip. The backend checks everything again, and its refusal wins.

| Form | Field | Input | Checked in the app |
| --- | --- | --- | --- |
| account lookup | account number | text | required |
| correction | debit account and credit account | text, two account numbers | required, and not the same account twice |
| correction | amount | text | required, digits with at most one decimal point, no sign |
| correction | reason | text | required |
| correction | the break it settles | carried by the link of a break, not typed | nothing |
| correction | the entry it reverses | carried by the link of a posting, not typed | nothing |
| rejection, on the correction list | reason | text | required |

### models.ts

> The ledger sheet names its entities and not its REST answers. These shapes are a proposal, and they bind the backend once you accept them. Amounts and the balance are strings. Kind, side and status are the names of the backend enums, as strings. Author and approver hold the user name the token carries, so that the app can compare them with the signed-in person.

| Interface | Fields |
| --- | --- |
| Account | number, iban, kind, currency, ownerCustomerNumber, status, balance |
| Posting | entryId, businessTime, reference, side, amount, currency, requestedBy |
| PostingPage | postings, nextCursor |
| Break | id, alertKey, reference, evidence, status |
| BreakList | breaks |
| Correction | id, debitAccount, creditAccount, amount, reason, reversesEntryId, settlesBreakId, author, approver, status, rejectedBy, rejectionReason |
| CorrectionList | corrections |
| CorrectionPayload | debitAccount, creditAccount, amount, reason, reversesEntryId, settlesBreakId |
| ReasonPayload | reason |

### Who sees what

> A person may hold both roles. Both buttons are still missing on their own corrections.

| On the page | operations | operations-approver |
| --- | --- | --- |
| Accounts, postings, breaks and corrections | shown | shown |
| New correction, and the links from a break and from a posting | shown | hidden |
| Approve and reject | hidden | shown, on a waiting correction of another author |

### Refusals this app shows

| Answer | When | Shown |
| --- | --- | --- |
| 404 to GET /accounts/{number} | no account has this number | the page says that nothing was found and links back to the lookup |
| a refusal of POST /corrections | the ledger sheet does not list them yet | at the form, in the words of the problem details |
| a refusal of the approval or of the rejection | the approver is the author, or the correction does not wait any more | in the shell, and the list loads again |
| 403 | the role is missing | in the shell |
| 503, or no answer | the ledger is silent | try again shortly, and the form keeps what was typed |

### What arrives when

> The phases are the ones of the Build order tab.

| Phase | Change in the app |
| --- | --- |
| Phase 2 | A proposal. The lookup and the account page, so that the two postings of the first transfer can be seen. The Build order names no screen in this phase |
| Phase 6 | The break list with its push, as the Build order says. The correction pages belong here too, because a correction settles a break. The Build order does not name them |

### Tests

| Kind | Proves |
| --- | --- |
| Page test, break list | it loads again on the push break raised and after a reconnect |
| Page test, correction form | an amount leaves as the text that was typed, and the id from the link of a break travels in the payload |
| Page test, approval and rejection | both buttons are missing for the author and for operations, and present for another approver. A rejection is sent once, with its reason |
| Page test, account | older postings are added by cursor, and a 404 says that nothing was found |
| Api test | each of the seven methods calls its path under /api/ledger |
| Guard test | the form opens for operations only, and a person with neither role lands on the no-access page |

### Not in this design yet

| Topic | State |
| --- | --- |
| A push for a waiting correction and for a closed break | LedgerHub pushes only break raised |
| Finding an account without its number | No search by IBAN or by customer number exists |
| One correction or one break by its id | Only the lists exist, so nothing can link to a single one |
| Filling a reversal | The form carries the id of the entry. The accounts and the amount are still typed |
| The name of the cursor parameter | No sheet names it. It should be the same in every list of the bank |
| The refusals of POST /corrections | The ledger sheet does not list them |
| How evidence is laid out | The page prints the fields of the evidence as they arrive |

### Hard spots

#### An app of its own

_Your call_

The back-office is its own Angular app, with its own bundle, the base path /ledger/ and its own Keycloak client.

> Instead of a module in a shell shared with the other teams.

#### Five pages

_My proposal_

A lookup, an account, the breaks, the corrections and the correction form.

> Instead of a page per endpoint. The lookup calls nothing, and the approval and the rejection are buttons.

#### Breaks are the first page

_My proposal_

The bare base path goes to the break list, the only page whose work arrives by itself.

> Instead of the lookup, which waits for a number.

#### The lookup is a page

_My proposal_

Looking an account up is a page with one field.

> Instead of a search box in the header, which every page would then carry.

#### Approval is a button on the list

_My proposal_

The list shows every field of a correction, so the approver decides there.

> Instead of a details page. The ledger has no endpoint for one correction.

#### Reject sits next to approve

_My proposal_

Reject opens one field for the reason in the row, and a send button. A rejected correction stays in the list with its reason.

> Instead of a page of its own. Approve and reject are the two answers of one person to one row, and the ledger has no endpoint for one correction.

#### A link carries the id

_My proposal_

A correction for a break or for an entry starts from their row, and the id travels into the form as a query parameter.

> Instead of typing an id by hand.

#### The break list loads whole again

_My proposal_

The push carries the id of the new break, and the page still asks for the whole list.

> Instead of asking for one break. The ledger has no endpoint for one.

#### Money stays text

_My proposal_

An amount is text in the model, in the form control and in the request, as in the catalog app.

> Instead of number inputs. A JavaScript number is a double.

#### The author sees no approve button

_My proposal_

The app compares the author of a correction with the signed-in person and hides approve and reject.

> Instead of showing a button the backend always refuses.

#### A page for no access

_My proposal_

A person with neither role lands on one page that names the two roles.

> Instead of a redirect to a list that the same guard would refuse again.

#### The shapes bind the backend

_My proposal_

models.ts is written first, and the REST answers of the ledger follow it.

> Instead of leaving the fields to whoever builds first.
