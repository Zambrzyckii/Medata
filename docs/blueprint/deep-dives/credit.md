# credit-app

The second saga with the ledger. Nobody calls it, so its gRPC face is empty. This sheet covers the backend. The Angular screen gets its own. Operation, event and table names are a proposal.

## Diagram

Anatomy of the credit-app backend. Credit analysts call its REST endpoints through NGINX. No gRPC caller comes in, and the topics alerts.credit and accounts are read. Seven command handlers and three event handlers in Application work on the aggregates LoanApplication and EarlyWarning, and four query handlers in Infrastructure read them. Through gRPC clients the service asks onboarding-app for a customer and products for a product. It writes the database credit, keeps payslips in the bucket documents-credit, publishes the topic loans through its outbox and pushes warnings and payout results to credit screens.

Frames: credit-app, the backend.

Columns and groups: What comes in, Credit.Api, Credit.Application, Credit.Infrastructure, What it reaches, Credit.Domain, handlers call aggregates.

Strips across the service: mediator and its pipeline, from the chassis, ports, interfaces the core owns.

| Box | Title | Lines |
| --- | --- | --- |
| c1 | Credit analysts | browser, through NGINX / REST and JSON |
| c2 | gRPC callers (empty on purpose) | none |
| c3 | Topics it reads | alerts.credit / accounts |
| a1 | REST endpoints | POST and GET /applications / GET /applications/{id} / .../payslips, .../decision / its /approval and /rejection / GET /warnings, /loan-products / credit-analyst, credit-approver |
| a2 | gRPC service (empty on purpose) | none |
| a3 | Kafka consumers | alerts.credit / accounts / consumer group credit |
| a5 | Host | settings from environment, / checked at start / health, token checks, telemetry / job SweepPendingFiles, nightly |
| p2 | Command handlers | OpenApplication, asks onboarding first / AttachPayslip, PrepareDecision / ApproveDecision, RejectDecision / MarkPaidOut, MarkPayoutRefused / RecordWarning, SweepPendingFiles |
| p3 | Queries | ListApplications, GetApplication / GetDocument / ListWarnings / ListLoanProducts |
| p4 | Event handlers | payout.completed, payout.refused / alert.raised / other types on accounts are skipped / each one sends one command |
| d1 | Aggregates | LoanApplication with its Decisions and Documents / decided by one person, approved by another / EarlyWarning, attached to its application |
| d2 | Value objects | Money, Term / CustomerNumber / ApplicationId / DecisionOutcome |
| d3 | Domain events | ApplicationOpened / LoanApproved / LoanRejected / LoanPaidOut / PayoutRefused |
| i1 | EF Core | applications, decisions / documents, holding object keys / early_warnings |
| iq | Query handlers | five, four on CreditDbContext / two ask another service |
| i4 | gRPC clients | onboarding-app, GetCustomer / products, GetProduct / products, ListProducts |
| i5 | Storage and secrets | bucket documents-credit / no key in OpenBao |
| i6 | Screen push | CreditHub, warning or payout |
| i2 | Inbox, outbox and relay | table inbox, keyed by event id / table outbox / loans, key customer number |
| r1 | Database credit | in cluster records, / applications, decisions, / warnings, no names |
| r3 | Other services | onboarding-app / products |
| r4 | SeaweedFS | bucket documents-credit |
| r5 | Credit screens | over a WebSocket |
| r2 | Topics it writes | loans, / key customer number |
| strip1 | mediator and its pipeline, from the chassis |  |
| strip2 | ports, interfaces the core owns |  |

| From | To | Kind |
| --- | --- | --- |
| c1 Credit analysts | a1 REST endpoints | REST or WebSocket |
| c2 gRPC callers | a2 gRPC service | gRPC, optional or indirect |
| c3 Topics it reads | a3 Kafka consumers | Kafka event |
| a1 REST endpoints | strip1 mediator and its pipeline, from the chassis | call inside the process |
| a2 gRPC service | strip1 mediator and its pipeline, from the chassis | call inside the process, optional or indirect |
| a3 Kafka consumers | strip1 mediator and its pipeline, from the chassis | call inside the process |
| strip1 mediator and its pipeline, from the chassis | p2 Command handlers | call inside the process |
| strip1 mediator and its pipeline, from the chassis | p3 Queries | call inside the process |
| strip1 mediator and its pipeline, from the chassis | p4 Event handlers | call inside the process |
| p2 Command handlers | strip2 ports, interfaces the core owns | call inside the process |
| p3 Queries | strip2 ports, interfaces the core owns | call inside the process |
| p4 Event handlers | strip2 ports, interfaces the core owns | call inside the process |
| strip2 ports, interfaces the core owns | i1 EF Core | call inside the process |
| strip2 ports, interfaces the core owns | iq Query handlers | call inside the process |
| strip2 ports, interfaces the core owns | i4 gRPC clients | call inside the process |
| strip2 ports, interfaces the core owns | i5 Storage and secrets | call inside the process |
| strip2 ports, interfaces the core owns | i6 Screen push | call inside the process |
| i1 EF Core | r1 Database credit | SQL |
| iq Query handlers | r1 Database credit | SQL |
| i4 gRPC clients | r3 Other services | gRPC |
| i5 Storage and secrets | r4 SeaweedFS | files and secrets |
| i6 Screen push | r5 Credit screens | REST or WebSocket |
| p4 Event handlers | d1 Aggregates | call inside the process |
| d3 Domain events | i2 Inbox, outbox and relay | call inside the process |
| i2 Inbox, outbox and relay | r2 Topics it writes | Kafka event |

Legend: lilac bar, comes from the chassis package and is not written again. The dashed frame is one deployable service. Project references point inwards, Api and Infrastructure know Application, Application knows Domain, Domain knows nothing.

#### Must do

- Take a loan application for an existing customer, with amount, term, income, employer and payslips.
- Record the analyst's decision and let a second person approve it or reject it with a reason.
- Announce an approved loan, so the ledger pays it out, and show when it is paid or refused.
- Show early warnings about customers with a loan, with their evidence.

#### Must hold

- The system never approves or rejects a loan by itself. GDPR article 22 forbids a decision made only by a machine.
- No decision takes effect without two different people. The backend checks that the approver is not the author.
- An application is opened only for a customer whom onboarding-app knows and reports as Active.
- An approved loan always ends Paid out or Payout refused, however long the ledger is down.
- An application is still shown while onboarding-app is silent, without the name.
- No customer name is stored here. It is asked from onboarding-app each time an application is shown.
- An alert read twice makes one warning.
- A new warning reaches open credit screens within 2 seconds of its commit.
- A command answers within 200 ms at the 95th percentile, and OpenApplication within 400 ms because it asks two services.
- Events on loans carry no income, no employer and no payslip.
- The list of loan products answers within 300 ms at the 95th percentile. It asks products each time, and it answers 503 when products is silent.
- A prepared decision never waits for ever. An approver approves it, or rejects it with a reason. The two cannot both succeed, and the second one is refused because the decision does not wait any more.

### Entities

| Entity | Kind | Key fields | Rule |
| --- | --- | --- | --- |
| LoanApplication | aggregate | id, customer number, product code, amount as Money, term in months, declared income, employer, status, loan account once paid | Draft, Decided, then Approved or Rejected, then Paid out or Payout refused. The status moves forward only. One step goes back. A decision that the approver rejects returns Decided to Draft |
| Decision | entity inside LoanApplication | outcome approve or reject, reason, author, then the approver, or the person who rejected it and why, times | Prepared by one person, then approved or rejected by another, and never changed after that. Never made by the system. An application keeps its rejected decisions |
| Document | entity inside LoanApplication | id, kind payslip, object key, uploaded by, time | The file lives in the bucket. The row holds only its key |
| EarlyWarning | aggregate | id, alert key, application id, customer token, rule, evidence, raised at | One per alert key. Attached to the application named in its evidence |

### API

> REST paths are relative to /api/credit/. Every outgoing call has a deadline of 1 second.

| Face | Operation | Asked by | Answer or effect |
| --- | --- | --- | --- |
| REST | POST /applications with customer number, product code, amount, term, income and employer | role credit-analyst | 201 with the application as Draft. 422 when onboarding-app does not know the customer or the customer is not Active. 400 when the product is unknown, withdrawn or no loan, or when the amount or the term is outside its limits |
| REST | GET /applications and GET /applications/{id} | role credit-analyst | Applications by status, or one application with its decision, its documents and the customer's name |
| REST | POST /applications/{id}/payslips and GET /applications/{id}/payslips/{documentId} | role credit-analyst | A payslip is stored in the bucket, or streamed back through the backend |
| REST | POST /applications/{id}/decision | role credit-analyst | A decision to approve or to reject, with a reason, that waits for approval |
| REST | POST /applications/{id}/decision/approval | role credit-approver, not the author | The application turns Approved, payout pending, or Rejected |
| REST | POST /applications/{id}/decision/rejection with a reason | role credit-approver, not the author | The application returns to Draft, and the rejected decision stays in its history. Open screens are told that the application changed. Nothing is published on loans |
| REST | GET /warnings | role credit-analyst | Early warnings with their evidence, newest first |
| REST | GET /loan-products | role credit-analyst, from the application form | Loan products that are not withdrawn, with code, name, currency, amount limits and longest term. 503 when products is silent |
| gRPC out | GetCustomer on onboarding-app | OpenApplication and GetApplication | Name and status. The name is shown and never stored |
| gRPC out | GetProduct on products with the loan product code | OpenApplication | The product with its kind, status, amount limits and longest term, or not found |
| gRPC out | ListProducts on products with the kind loan | ListLoanProducts | The loan products with their status. Withdrawn ones are left out before the answer |
| Event in | payout.completed on accounts | ledger | The application turns Paid out and stores the loan account |
| Event in | payout.refused on accounts | ledger | The application turns Payout refused, the compensating step of the saga |
| Event in | alert.raised on alerts.credit | rules job | A warning attached to the application named in the evidence, pushed to open screens |
| Event out | loan.applied, loan.approved and loan.rejected on loans, key customer number | ledger, pipeline | Application id, customer number, product code, amount, term and status. The ledger pays out on loan.approved only |
| Timer | SweepPendingFiles, nightly | the job inside the service | The same rule as for ID scans in onboarding-app |
| Push | warning raised and application changed, on CreditHub | open credit screens | The id of the warning or of the application |

### The payout saga, step by step

- 1. An analyst prepares a decision to approve, with a reason.
- 2. An approver who is not the author approves it. The application turns Approved, payout pending, and loan.approved goes to the outbox in the same transaction.
- 3. The ledger reads loan.approved, opens the loan account and books the payout to the customer's current account.
- 4. The ledger answers payout.completed or payout.refused on accounts.
- 5. credit-app reads the answer through its inbox and turns the application Paid out or Payout refused.
- 6. Open credit screens are told that the application changed.

### Not in this design yet

| Topic | State |
| --- | --- |
| Bureau reports | Cut on purpose. The analyst decides from the form and the payslips |
| Repaying a loan | Nothing books instalments or interest. The early warning rule only watches whether the salary still arrives |
| Closing an early warning | Nothing marks a warning as handled yet |
| Retention of applications | credit-app does not read the customers topic, so it needs its own retention job. None is designed |

### Folders

> Three features, Applications, Warnings and Products. There is no Grpc folder in Api, because nobody calls this service.

#### Credit.Api

```text
Endpoints/
  Applications/
    ApplicationsEndpoints.cs
    OpenApplicationRequest.cs
    PrepareDecisionRequest.cs
    RejectDecisionRequest.cs
  Warnings/
    WarningsEndpoints.cs
  Products/
    ProductsEndpoints.cs
Consumers/
  CreditAlertsConsumer.cs
  AccountsConsumer.cs
Hubs/
  CreditHub.cs
Jobs/
  SweepPendingFilesJob.cs
Program.cs
```

> Payslips and the decision are endpoints of the Applications group.

#### Credit.Application

```text
Applications/
  OpenApplication/
    OpenApplicationCommand.cs
    OpenApplicationHandler.cs
    OpenApplicationValidator.cs
  AttachPayslip/
  PrepareDecision/
  ApproveDecision/
  RejectDecision/
  MarkPaidOut/
    MarkPaidOutCommand.cs
    MarkPaidOutHandler.cs
    PayoutCompletedHandler.cs
  MarkPayoutRefused/
    MarkPayoutRefusedCommand.cs
    MarkPayoutRefusedHandler.cs
    PayoutRefusedHandler.cs
  SweepPendingFiles/
  ListApplications/
  GetApplication/
  GetDocument/
Warnings/
  RecordWarning/
    RecordWarningCommand.cs
    RecordWarningHandler.cs
    AlertRaisedHandler.cs
  ListWarnings/
Products/
  ListLoanProducts/
IntegrationEvents/
  LoanAppliedV1.cs
  LoanApprovedV1.cs
  LoanRejectedV1.cs
  LoanEventMapper.cs
Ports/
  ICustomers.cs
  IProducts.cs
  IPayslipFiles.cs
  ICreditNotifier.cs
DependencyInjection.cs
```

> Two queries ask another service. GetApplication asks through the port ICustomers, and ListLoanProducts through the port IProducts, which OpenApplication already uses.

#### Credit.Domain

```text
Applications/
  LoanApplication.cs
  Decision.cs
  Document.cs
  ApplicationId.cs
  ApplicationStatus.cs
  DecisionOutcome.cs
  Term.cs
  ILoanApplicationRepository.cs
  ApplicationErrors.cs
  Events/
Warnings/
  EarlyWarning.cs
  IEarlyWarningRepository.cs
Shared/
  Money.cs
  CustomerNumber.cs
```

> The rule that two people decide lives in LoanApplication, not in the endpoint.

#### Credit.Infrastructure

```text
Persistence/
  CreditDbContext.cs
  Applications/
    LoanApplicationRepository.cs
    LoanApplicationConfiguration.cs
    DecisionConfiguration.cs
    DocumentConfiguration.cs
  Warnings/
    EarlyWarningRepository.cs
    EarlyWarningConfiguration.cs
  Migrations/
Queries/
  Applications/
    ListApplications/
    GetApplication/
    GetDocument/
  Warnings/
    ListWarnings/
  Products/
    ListLoanProducts/
Clients/
  Onboarding/
    CustomersClient.cs
  Products/
    ProductsClient.cs
Storage/
  PayslipFiles.cs
Push/
  CreditNotifier.cs
DependencyInjection.cs
```

> No Secrets folder, because the service uses no key of its own.

### Hard spots

#### Whose early warning is it

_My proposal_

The alert carries a token and its evidence, and the evidence names the application id that came from the loans event. The warning is attached by that id, so the token is never turned into a person here.

> Instead of storing customer tokens next to customer numbers, which would break the rule that only onboarding knows whose token is whose.

#### A name that is shown but never stored

_My proposal_

GetApplication asks onboarding-app for the name each time. When onboarding-app is silent, the application is shown without it.

> Instead of copying names. credit-app does not read the customers topic, so it could never erase a copy.

#### Two people for every decision

_My proposal_

PrepareDecision stores the author from the token, and ApproveDecision and RejectDecision refuse the same person. A decision to reject the loan needs the second person too.

> Instead of trusting the role alone. One person may hold both roles.

#### A payout the ledger refuses

_My proposal_

The ledger refuses when the customer has no open current account. The application ends as Payout refused, and an analyst may open a new one later.

> Instead of trying again by itself, which could pay out long after the decision.

#### A read that depends on another service

_My proposal_

GetApplication asks onboarding-app with a deadline of 1 second, and a silent onboarding-app costs only the name.

> Instead of failing the whole screen because one neighbour is down.

#### Bureau reports are cut

_Your call_

The analyst decides from the form and the payslips. external-data-api has no gRPC face and only takes lists and exchange rates in.

> Instead of storing a document and handing it over, which exercises no mechanism the other services do not already show.

#### The product list is not kept

_My proposal_

Every load of the form asks products again. The list is one kind of a small catalog.

> Instead of a copy in memory, which a second replica would not share and which a withdrawal would not reach at once.

#### A decision the approver does not accept

_Your call_

RejectDecision stores who rejected the decision and why, and returns the application to Draft. The rejected decision stays in the history, and the analyst prepares a new one.

> Instead of a decision that waits for ever. Rejecting a decision is not rejecting a loan. A loan is rejected by a decision to reject that a second person approves.
