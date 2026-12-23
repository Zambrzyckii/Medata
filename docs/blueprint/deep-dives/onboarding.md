# onboarding-app

Where every customer starts, and the first half of the account saga that the ledger finishes. Every slot of the pattern is in use. This sheet covers the backend. The Angular screen gets its own. Operation, event and table names are a proposal.

## Diagram

Anatomy of the onboarding-app backend. Advisors and the compliance screen call its REST endpoints through NGINX, credit-app calls GetCustomer over gRPC, and the topic accounts is read. Five command handlers and two event handlers in Application work on the aggregate Customer, and four query handlers in Infrastructure read it. Through gRPC clients the service asks compliance-app to screen a name and products for a product. It writes the database onboarding, keeps ID scans in the bucket documents-onboarding, gets customer tokens from OpenBao, publishes the topic customers through its outbox and pushes status changes to advisor screens.

Frames: onboarding-app, the backend.

Columns and groups: What comes in, Onboarding.Api, Onboarding.Application, Onboarding.Infrastructure, What it reaches, Onboarding.Domain, handlers call aggregates.

Strips across the service: mediator and its pipeline, from the chassis, ports, interfaces the core owns.

| Box | Title | Lines |
| --- | --- | --- |
| c1 | Advisors, AML analysts | browsers, through NGINX / REST and JSON |
| c2 | gRPC callers | credit-app, / customer lookups |
| c3 | Topics it reads | accounts |
| a1 | REST endpoints | POST and QUERY /customers / GET /customers/{number} / PUT .../kyc, .../documents/{id} / GET /customers/by-token/{token} / GET /account-products / roles advisor, aml-analyst |
| a2 | gRPC service | OnboardingService / GetCustomer / called by credit-app only |
| a3 | Kafka consumers | accounts / consumer group onboarding |
| a5 | Host | settings from environment, / checked at start / health, token checks, telemetry / job SweepPendingScans, nightly |
| p2 | Command handlers | RegisterCustomer, calls out, saves once / UpdateKyc / ActivateCustomer / RefuseCustomer / SweepPendingScans |
| p3 | Queries | SearchCustomers / GetCustomer / GetCustomerByToken / GetDocument / ListAccountProducts |
| p4 | Event handlers | account.opened / account.refused / other types on accounts are skipped / each one sends one command |
| d1 | Aggregates | Customer with its KycProfile and Documents / Pending, then Active or Refused / the customer number and the token never change |
| d2 | Value objects | CustomerNumber / CustomerToken / Pesel, Iban / Money |
| d3 | Domain events | CustomerRegistered / KycChanged / CustomerActivated / CustomerRefused |
| i1 | EF Core | customers, kyc_profiles / documents, holding object keys / sequence customer_number |
| iq | Query handlers | four on OnboardingDbContext / one asks products |
| i4 | gRPC clients | compliance-app, ScreenName, 2 s / products, GetProduct / products, ListProducts |
| i5 | Storage and secrets | bucket documents-onboarding / OpenBao key customer-token |
| i6 | Screen push | CustomerHub, status changed |
| i2 | Inbox, outbox and relay | table inbox, keyed by event id / table outbox / customers, key customer number |
| r1 | Database onboarding | in cluster records, / the only place / that maps a token / to a customer |
| r3 | Other services | compliance-app / products |
| r4 | SeaweedFS, OpenBao | ID scans, / tokens by HMAC |
| r5 | Advisor screens | over a WebSocket |
| r2 | Topics it writes | customers, / key customer number |
| strip1 | mediator and its pipeline, from the chassis |  |
| strip2 | ports, interfaces the core owns |  |

| From | To | Kind |
| --- | --- | --- |
| c1 Advisors, AML analysts | a1 REST endpoints | REST or WebSocket |
| c2 gRPC callers | a2 gRPC service | gRPC |
| c3 Topics it reads | a3 Kafka consumers | Kafka event |
| a1 REST endpoints | strip1 mediator and its pipeline, from the chassis | call inside the process |
| a2 gRPC service | strip1 mediator and its pipeline, from the chassis | call inside the process |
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
| i1 EF Core | r1 Database onboarding | SQL |
| iq Query handlers | r1 Database onboarding | SQL |
| i4 gRPC clients | r3 Other services | gRPC |
| i5 Storage and secrets | r4 SeaweedFS, OpenBao | files and secrets |
| i6 Screen push | r5 Advisor screens | REST or WebSocket |
| p4 Event handlers | d1 Aggregates | call inside the process |
| d3 Domain events | i2 Inbox, outbox and relay | call inside the process |
| i2 Inbox, outbox and relay | r2 Topics it writes | Kafka event |

Legend: lilac bar, comes from the chassis package and is not written again. The dashed frame is one deployable service. Project references point inwards, Api and Infrastructure know Application, Application knows Domain, Domain knows nothing.

#### Must do

- Register a customer from the advisor's form and the ID scan, after the name has been screened.
- Assign the customer number and the customer token that every other part uses.
- Announce every new customer, so the ledger opens the account, and show the advisor when it is open or refused.
- Let an advisor find a customer and change the KYC profile.
- Tell the compliance screen whose token it is, and tell credit-app who a customer is.

#### Must hold

- POST /customers answers 202 within 600 ms at the 95th percentile while compliance, OpenBao and the bucket are healthy.
- No customer is stored unscreened. When compliance does not answer within 2 seconds the advisor gets 503, and nothing is stored.
- The advisor gets 202 and the truth, account opening, never a 201 that a later timeout could turn into a lie.
- A saved customer always ends Active or Refused, however long the ledger is down.
- One PESEL gives one customer. The customer number and the token never change.
- Names, PESEL, addresses and ID numbers stay in this database. Events, pushes, logs and traces carry none.
- The token lookup answers the role aml-analyst only, and returns the customer number and the name only.
- No scan stays under pending/ for more than a day.
- A status change reaches the advisor's open screen within 2 seconds of its commit.
- GetCustomer answers credit-app within 100 ms at the 95th percentile.
- The list of account products answers within 300 ms at the 95th percentile. It asks products each time, and it answers 503 when products is silent.
- A search text never sits in an address. It travels in the body of a QUERY, so no log and no trace has to be told to leave it out.

### Entities

| Entity | Kind | Key fields | Rule |
| --- | --- | --- | --- |
| Customer | aggregate | customer number, customer token with its key version, PESEL, name, birth date, address, ID document number, account product code, account currency, status, refusal reason, IBAN once open | Pending, then Active or Refused. One customer per PESEL. The number and the token never change |
| KycProfile | entity inside Customer | occupation, declared monthly income, expected monthly turnover, PEP flag | Changed only through its customer, and every change is announced |
| Document | entity inside Customer | id, kind, object key, uploaded by, time | The file lives in the bucket. The row holds only its key |

### API

> REST paths are relative to /api/onboarding/. QUERY is the HTTP method of RFC 10008, a read that carries its criteria in the body. The OpenAPI file of this service is written in version 3.2, the first that has a query operation.

| Face | Operation | Asked by | Answer or effect |
| --- | --- | --- | --- |
| REST | POST /customers, multipart with the KYC form and the ID scan | role advisor | 202 with the customer number and the status account opening. 422 after a sanctions hit, 409 for a known PESEL, 503 when screening is silent |
| REST | QUERY /customers, with the search text and the cursor in the body | role advisor | Customers by number, name or PESEL, paged with a cursor. The text never sits in an address |
| REST | GET /customers/{number} | role advisor | The customer with the KYC profile, the status and the IBAN once open |
| REST | PUT /customers/{number}/kyc | role advisor | The profile is changed and announced |
| REST | GET /customers/{number}/documents/{id} | role advisor | The scan, streamed from the bucket through the backend |
| REST | GET /account-products | role advisor, from the registration form | Account products that are not withdrawn, as code, name and currency. 503 when products is silent |
| REST | GET /customers/by-token/{token} | role aml-analyst, from the compliance screen | The customer number and the name, nothing else |
| gRPC | GetCustomer by customer number | credit-app | Name, birth date, status, declared income and IBAN |
| gRPC out | ScreenName on compliance-app with the name, the birth date, the purpose onboarding and the PESEL as reference, deadline 2 s | RegisterCustomer | clear, pep or sanctions |
| gRPC out | GetProduct on products with the account product code | RegisterCustomer | The product with its kind, currency and status, or not found. The account currency is copied from it |
| gRPC out | ListProducts on products with the kind account | ListAccountProducts | The account products with their status. Withdrawn ones are left out before the answer |
| Event in | account.opened on accounts | ledger | The customer turns Active and stores the IBAN |
| Event in | account.refused on accounts | ledger | The customer turns Refused with the ledger's reason, the compensating step of the saga |
| Event out | customer.registered, customer.updated and customer.erased on customers, key customer number | ledger, pipeline | Customer number, status, birth date, product code, account currency, declared income, expected turnover and the PEP flag. No name, PESEL, address or ID number |
| Timer | SweepPendingScans, nightly | the job inside the service | A scan under pending/ older than a day is moved if a customer owns it, and deleted if nobody does |
| Push | status changed, on CustomerHub | open advisor screens | The customer number |

### RegisterCustomer, step by step

- 1. The endpoint checks the role advisor and sends RegisterCustomer with the form and the scan.
- 2. The validator checks the PESEL checksum, the birth date against the PESEL, and that income and turnover are not negative. It does not check the age. That rule belongs to the ledger.
- 3. A PESEL the database already knows ends the request with 409 and the existing customer number. A product that products does not know, that is withdrawn or that is no account ends it with 400. The account currency is copied from the product, and nothing here checks whether the bank keeps books in it. That rule belongs to the ledger too.
- 4. The handler asks compliance to screen the name, with the PESEL as reference. A sanctions hit ends the request with 422, and nothing is stored here. A PEP match sets the flag on the profile.
- 5. It takes the next customer number from the sequence and asks OpenBao for the customer token, the HMAC of that number.
- 6. It puts the scan under pending/ in the bucket.
- 7. It saves the customer as Pending together with its outbox row, in one transaction, and answers 202.
- 8. After the commit it moves the scan out of pending/. If that fails, the nightly job moves it.
- 9. The ledger's answer on accounts turns the customer Active or Refused, and open advisor screens are told.

### Not in this design yet

| Topic | State |
| --- | --- |
| Ending a customer relationship | Nothing closes a customer yet, so the five-year retention clock never starts. The retention job and customer.erased are built together with it |

### Folders

> Three features, Customers, Documents and Products.

#### Onboarding.Api

```text
Endpoints/
  Customers/
    CustomersEndpoints.cs
    RegisterCustomerRequest.cs
    UpdateKycRequest.cs
    SearchCustomersRequest.cs
  Documents/
    DocumentsEndpoints.cs
  Products/
    ProductsEndpoints.cs
Grpc/
  OnboardingGrpcService.cs
Consumers/
  AccountsConsumer.cs
Hubs/
  CustomerHub.cs
Jobs/
  SweepPendingScansJob.cs
Program.cs
```

> The lookup by token is one endpoint of the Customers group, with its own policy.

#### Onboarding.Application

```text
Customers/
  RegisterCustomer/
    RegisterCustomerCommand.cs
    RegisterCustomerHandler.cs
    RegisterCustomerValidator.cs
  UpdateKyc/
  ActivateCustomer/
    ActivateCustomerCommand.cs
    ActivateCustomerHandler.cs
    AccountOpenedHandler.cs
  RefuseCustomer/
    RefuseCustomerCommand.cs
    RefuseCustomerHandler.cs
    AccountRefusedHandler.cs
  SearchCustomers/
  GetCustomer/
  GetCustomerByToken/
Documents/
  GetDocument/
  SweepPendingScans/
Products/
  ListAccountProducts/
IntegrationEvents/
  CustomerRegisteredV1.cs
  CustomerUpdatedV1.cs
  CustomerErasedV1.cs
  CustomerEventMapper.cs
Ports/
  IScreening.cs
  IProducts.cs
  ICustomerTokens.cs
  IScanFiles.cs
  ICustomerNotifier.cs
DependencyInjection.cs
```

> GetCustomer serves both the advisor's screen and credit-app. Each adapter maps the result to its own shape. ListAccountProducts reads no table. It asks products through the port IProducts, which RegisterCustomer already uses.

#### Onboarding.Domain

```text
Customers/
  Customer.cs
  KycProfile.cs
  Document.cs
  CustomerNumber.cs
  CustomerToken.cs
  Pesel.cs
  CustomerStatus.cs
  ICustomerRepository.cs
  CustomerErrors.cs
  Events/
    CustomerRegistered.cs
    KycChanged.cs
    CustomerActivated.cs
    CustomerRefused.cs
Shared/
  Money.cs
  Iban.cs
```

> One aggregate. Documents is a feature of Application only, because a document row belongs to its customer.

#### Onboarding.Infrastructure

```text
Persistence/
  OnboardingDbContext.cs
  Customers/
    CustomerRepository.cs
    CustomerConfiguration.cs
    KycProfileConfiguration.cs
    DocumentConfiguration.cs
  Migrations/
Queries/
  Customers/
    SearchCustomers/
    GetCustomer/
    GetCustomerByToken/
  Documents/
    GetDocument/
  Products/
    ListAccountProducts/
Clients/
  Compliance/
    ScreeningClient.cs
  Products/
    ProductsClient.cs
Storage/
  ScanFiles.cs
Secrets/
  CustomerTokens.cs
Push/
  CustomerNotifier.cs
DependencyInjection.cs
```

> Every folder of the pattern exists here, because every slot is in use.

### Hard spots

#### A command that calls three services

_My proposal_

RegisterCustomer asks compliance, OpenBao and the bucket before it saves anything, then saves once. The mediator opens no transaction for it. A failure before the save leaves at most an unused number and a scan under pending/.

> Instead of saving first and undoing later, which would put unscreened customers into the database.

#### The same customer sent twice

_My proposal_

A unique index on the PESEL. A second registration gets 409 with the existing customer number, so an advisor who clicks again after a timeout creates nothing.

> Instead of an Idempotency-Key header, which a person at a form does not have.

#### Three event types on customers

_My proposal_

customer.registered asks for an account, customer.updated only informs, and customer.erased asks every reader to forget. The ledger opens accounts on registered only.

> Instead of one customer.saved for everything. A status change would then reach the ledger as a new request, and the two services could answer each other forever.

#### A sanctions hit at the form

_My proposal_

Nothing is stored here. The advisor gets 422 with a neutral reason, and compliance holds the hit and the case. The PESEL as reference stops a second case when the advisor tries again.

> Instead of keeping a refused applicant, which would store data of someone who never became a customer.

#### Who may turn a token into a person

_My proposal_

Only the role aml-analyst, through one endpoint that compares the token with the stored column and returns the number and the name. OpenBao is not asked, because an HMAC cannot be reversed.

> Instead of a lookup that every signed-in role may call, which would undo the pseudonymisation.

#### Moving the scan

_My proposal_

After the commit and outside the transaction. The row holds the final key from the start, and the nightly job moves what was missed.

> Instead of moving inside the transaction, where a storage outage would block every registration.

#### The product list is not kept

_My proposal_

Every load of the form asks products again. The list is one kind of a small catalog.

> Instead of a copy in memory, which a second replica would not share and which a withdrawal would not reach at once.

#### A search with a body

_Your call_

SearchCustomers is a QUERY on /customers. The text and the cursor travel in the body. The endpoint is mapped with MapMethods, because ASP.NET Core has no shortcut for QUERY.

> Instead of GET with the text in the query, which keeps a name or a PESEL out of logs only by configuration. Also instead of POST, which says that something changes.

#### If the door does not pass QUERY

_Your call_

A test in phase 1 sends a QUERY through the door, before this service is built. If it fails, the search becomes POST /customers/search with the same body. One line changes here and one in the app.

> Instead of finding out in phase 3, with the endpoint and its page already written.
