# products

The one Java service, and the one you write by hand. It has the same four layers as the C# services, as packages of one Maven module, and Spring does the work the chassis does elsewhere. It reads and writes no topic. Names are a proposal.

## Diagram

Anatomy of the products service, written in Java with Spring Boot. Staff call its REST controllers through NGINX from the catalog screen, and onboarding-app, credit-app and the pipeline call ProductsService over gRPC. No Kafka topic is read. Six command handlers in the application package work on the aggregates Product and ProductCategory, and five query handlers in the infrastructure package read them. The service writes the database products. It calls no other service, owns no bucket and no key, pushes to no screen and writes no topic, so it has no inbox, no outbox and no domain events.

Frames: products, one deployable service, in Java.

Columns and groups: What comes in, products.api, products.application, products.infrastructure, What it reaches, products.domain, handlers call aggregates.

Strips across the service: handler interfaces, found by Spring by generic type, ports, interfaces the core owns.

| Box | Title | Lines |
| --- | --- | --- |
| c1 | Catalog screen | staff, through NGINX, / REST and JSON |
| c2 | gRPC callers | onboarding-app, / credit-app, the pipeline |
| c3 | Topics it reads (empty on purpose) | none |
| a1 | REST controllers | /categories, /categories/{id} / /categories/{id}/products / /products, /products/{id} / /products/{id}/withdrawal / read for every signed-in role / write for product-admin |
| a2 | gRPC service | ProductsService / GetProduct, by its code / ListProducts, all or one kind / three service clients only |
| a3 | Kafka consumers (empty on purpose) | none |
| a5 | Host | Spring Boot starts everything, / settings from environment, / checked at start / health, token checks, telemetry |
| p2 | Command handlers | CreateCategory, RenameCategory / DeleteCategory / CreateProduct, ChangeProduct / WithdrawProduct / each one runs in one transaction |
| p3 | Queries | ListCategories, GetCategory / ListProducts, GetProduct / GetProductByCode / run by classes in infrastructure |
| p4 | Event handlers (empty on purpose) | none |
| d1 | Aggregates | Product, changed only through its methods / ProductCategory, fixed kind, deleted only when empty / both carry JPA annotations, nothing from Spring |
| d2 | Value objects | ProductCode, a record / ProductKind, an enum / ProductStatus, an enum / BigDecimal for amounts |
| d3 | Domain events (empty on purpose) | none |
| i1 | Spring Data JPA | tables categories, products / a real foreign key / Flyway migrations |
| iq | Query handlers | five, one class per query / return records, not entities |
| i4 | gRPC clients (empty on purpose) | none |
| i5 | Storage and secrets (empty on purpose) | none |
| i6 | Screen push (empty on purpose) | none |
| i2 | Inbox, outbox and relay (empty on purpose) | none |
| r1 | Database products | in cluster records, / two tables, / no customer data |
| r3 | Other services (empty on purpose) | none |
| r4 | Storage, secrets (empty on purpose) | none |
| r5 | Open screens (empty on purpose) | none |
| r2 | Topics it writes (empty on purpose) | none |
| strip1 | handler interfaces, found by Spring by generic type |  |
| strip2 | ports, interfaces the core owns |  |

| From | To | Kind |
| --- | --- | --- |
| c1 Catalog screen | a1 REST controllers | REST or WebSocket |
| c2 gRPC callers | a2 gRPC service | gRPC |
| c3 Topics it reads | a3 Kafka consumers | Kafka event, optional or indirect |
| a1 REST controllers | strip1 handler interfaces, found by Spring by generic type | call inside the process |
| a2 gRPC service | strip1 handler interfaces, found by Spring by generic type | call inside the process |
| a3 Kafka consumers | strip1 handler interfaces, found by Spring by generic type | call inside the process, optional or indirect |
| strip1 handler interfaces, found by Spring by generic type | p2 Command handlers | call inside the process |
| strip1 handler interfaces, found by Spring by generic type | p3 Queries | call inside the process |
| strip1 handler interfaces, found by Spring by generic type | p4 Event handlers | call inside the process, optional or indirect |
| p2 Command handlers | strip2 ports, interfaces the core owns | call inside the process |
| p3 Queries | strip2 ports, interfaces the core owns | call inside the process |
| p4 Event handlers | strip2 ports, interfaces the core owns | call inside the process, optional or indirect |
| strip2 ports, interfaces the core owns | i1 Spring Data JPA | call inside the process |
| strip2 ports, interfaces the core owns | iq Query handlers | call inside the process |
| strip2 ports, interfaces the core owns | i4 gRPC clients | call inside the process, optional or indirect |
| strip2 ports, interfaces the core owns | i5 Storage and secrets | call inside the process, optional or indirect |
| strip2 ports, interfaces the core owns | i6 Screen push | call inside the process, optional or indirect |
| i1 Spring Data JPA | r1 Database products | SQL |
| iq Query handlers | r1 Database products | SQL |
| i4 gRPC clients | r3 Other services | gRPC, optional or indirect |
| i5 Storage and secrets | r4 Storage, secrets | files and secrets, optional or indirect |
| i6 Screen push | r5 Open screens | REST or WebSocket, optional or indirect |
| p4 Event handlers | d1 Aggregates | call inside the process |
| d3 Domain events | i2 Inbox, outbox and relay | call inside the process, optional or indirect |
| i2 Inbox, outbox and relay | r2 Topics it writes | Kafka event, optional or indirect |

Legend: lilac bar, comes from Spring Boot and is not written by hand. The dashed frame is one deployable service and one Maven module. Imports point inwards, api and infrastructure know application, application knows domain, and a test checks it.

#### Must do

- Keep the catalog of account, card and loan products with their fees, limits and interest rates.
- Let a product admin add, change and withdraw products and manage their categories from the catalog screen.
- Tell onboarding-app and credit-app what a product code stands for.
- Hand the whole product list to the pipeline once a night.

#### Must hold

- GetProduct answers within 50 ms at the 95th percentile, far inside the deadlines of its callers.
- A REST read answers within 100 ms and a write within 200 ms at the 95th percentile.
- ListProducts returns the whole catalog in one answer within 1 second, and one kind within 200 ms. The catalog holds at most 1 000 products.
- A product code never changes and is never used twice, because other services store it.
- A product is never deleted. It is withdrawn, and GetProduct still answers for it.
- A category that still has products cannot be deleted.
- Amounts and rates are BigDecimal in Java, numeric in the database and decimal text on the wire. Never a double.
- A change is visible to callers at once, and in the warehouse after the next nightly read.
- Only product-admin writes. Every signed-in role reads over REST, and only the three service clients may call gRPC.
- The service holds no customer data, reads no topic and writes none.
- A second replica needs no code change, and a missing setting stops the start.

### Entities

| Entity | Kind | Key fields | Rule |
| --- | --- | --- | --- |
| Product | aggregate | id, code, name, category, currency, monthly fee, lower and upper limit, status, and for loans the interest rate and the longest term | Changed only through its methods. Code, category and currency never change. The lower limit is never above the upper one, and no amount is negative |
| ProductCategory | aggregate | id, name, kind account, card or loan | The kind is fixed when the category is created. Deleted only when no product points at it |
| ProductCode | value object | upper-case letters, digits and dashes, 3 to 32 characters | Checks itself when created |

### API

> REST paths are relative to /api/products/, the prefix NGINX routes to this service. Lists are not paged, which is an exception to the pattern, because the catalog is small. A list is wrapped in an object, as in the lab code.

| Face | Operation | Asked by | Answer or effect |
| --- | --- | --- | --- |
| REST | GET /categories and GET /categories/{id} | every signed-in role | The categories, or one category. 404 for an unknown id |
| REST | POST /categories, PUT /categories/{id} and DELETE /categories/{id} | role product-admin | 201 with the category, or 204. 409 for a name that is taken or for a category that still has products |
| REST | GET /products and GET /categories/{id}/products | every signed-in role | Products as id, code, name and status |
| REST | GET /products/{id} | every signed-in role | One product with all its terms |
| REST | POST /categories/{id}/products | role product-admin | 201 with the product. 409 for a code that is taken, 400 for terms that break a rule |
| REST | PUT /products/{id} | role product-admin | 204. Name, fee, limits, rate and term may change. Code, category and currency may not |
| REST | POST /products/{id}/withdrawal | role product-admin | 204, and the product turns Withdrawn. Products have no DELETE |
| gRPC | ProductsService.GetProduct with a product code | service clients of onboarding-app and credit-app | The product with its kind, currency, terms and status. NOT_FOUND for an unknown code. A withdrawn product is returned with its status, and the caller refuses it for new business |
| gRPC | ProductsService.ListProducts, with a kind if the caller names one | service clients of onboarding-app, credit-app and the pipeline | Every product, or every product of that kind, in one answer. Withdrawn ones are included with their status, and the caller leaves them out |

### CreateProduct, step by step

- 1. ProductsController checks the role product-admin, builds a CreateProduct command from the request and calls its handler through the CommandHandler interface.
- 2. Spring opens a transaction around the handler, because the handler class is marked transactional.
- 3. The handler loads the category through its repository. An unknown category ends the request with 404.
- 4. It asks the repository whether the code is taken. A taken code ends the request with 409, and a unique index catches two requests that arrive at once.
- 5. It calls Product.create. The aggregate checks its rules and throws a named exception when one is broken.
- 6. The repository saves the product, and the transaction commits when the handler returns.
- 7. One advice class turns each named exception into its 4xx answer. For gRPC one handler bean does the same with status codes.

### From the lab code

> The mapping of unit to currency and of the reference range to limits is a proposal.

| In the labs | Becomes | Change |
| --- | --- | --- |
| TestCategory | ProductCategory | requiresFasting leaves, kind arrives |
| LabTest | Product | code, status, interest rate and longest term arrive |
| LabTest.unit | Product.currency | a three-letter code |
| LabTest.referenceMin and referenceMax, both double | Product.lowerLimit and upperLimit, both BigDecimal | what they limit follows the kind, the expected monthly turnover of an account, the daily spending of a card, the amount of a loan |
| LabTest.price | Product.monthlyFee | stays BigDecimal |
| The copy of test_categories inside lab-test, its /internal endpoints and the event publisher in category | gone | one database and one real foreign key |

### What Spring gives in place of the chassis

| In a C# service | In products | Written by hand |
| --- | --- | --- |
| The mediator finds the handler | Spring injects CommandHandler and QueryHandler by their generic types | two small interfaces |
| Pipeline step transaction | a transaction proxy around each handler class | one annotation per handler |
| Pipeline step validation | rules inside the aggregates and ProductCode | the rules themselves |
| Pipeline steps inbox and outbox | not needed, the service reads and writes no topic | nothing |
| A result value for a refusal | a named exception, mapped in one place per face | the exceptions and two mappers |
| JWT bearer handler and policies | Spring Security as a resource server, for REST and for gRPC | the access rules and a roles converter |
| Options validated at start | a settings class that is validated at start | the class |
| EF Core configuration classes | JPA annotations on the aggregates | the annotations |
| Health checks | Spring Boot Actuator with its liveness and readiness probes | nothing |

### Dependencies that change

> A proposal. Nothing is added to the pom until you say so.

| Dependency | Change | Why |
| --- | --- | --- |
| Eureka client and Config client | leave | Kubernetes Service DNS and ConfigMaps do their jobs |
| H2 | leaves | the service runs and is tested on PostgreSQL only |
| Spring Security with the OAuth2 resource server | arrives | token checks |
| Spring Boot Actuator | arrives | health probes |
| The validation starter | arrives | settings checked at start |
| Spring Boot itself | moves from 4.0.8 to 4.1 or newer, during the merge | its gRPC starters ship inside it from 4.1 |
| The gRPC starters of Spring Boot and the protobuf Maven plugin | arrive with the gRPC face | the server and the classes generated from the proto file |
| A PostgreSQL container for tests | arrives | handler tests |
| Web, Data JPA, Flyway, the PostgreSQL driver, Lombok and springdoc | stay | already in the lab services |

### Tests

> The lab services have no tests today.

| Kind | Proves | Runs against |
| --- | --- | --- |
| Domain unit tests | every rule of Product, ProductCategory and ProductCode | plain Java, no Spring |
| Handler tests | a command changes the right rows, and a query returns the right records | a real PostgreSQL in a container |
| Contract tests | REST answers match the OpenAPI file, and gRPC matches the proto file | the application started for the test |
| Architecture test | imports point inwards, and api imports nothing from infrastructure except to wire it up | the compiled classes |

### Not in this design yet

| Topic | State |
| --- | --- |
| A rotated database password | The C# services read the mounted file again through Npgsql. How the Java connection pool picks up a new password without a restart is not designed, and it must be before OpenBao rotates this role |
| History of terms | A changed fee or limit overwrites the old value. The warehouse knows only what it read each night |
| A cache in the callers | onboarding-app and credit-app ask on every request |

### Folders

> The base package is com.medata.products. Java package names are lower case with no separators, so the folder of CreateProduct is createproduct. Folders shown without files hold the same kind of files as their neighbour.

#### products.api

```text
rest/
  categories/
    CategoriesController.java
    CreateCategoryRequest.java
    RenameCategoryRequest.java
  products/
    ProductsController.java
    CreateProductRequest.java
    ChangeProductRequest.java
  RestExceptions.java
grpc/
  ProductsGrpcService.java
  ProductMessages.java
  GrpcExceptions.java
security/
  RestSecurityConfig.java
  GrpcSecurityConfig.java
  KeycloakRoles.java
```

> A controller or the gRPC service holds no rules. It builds a command or a query and maps the answer.

#### products.application

```text
shared/
  CommandHandler.java
  QueryHandler.java
categories/
  createcategory/
    CreateCategoryCommand.java
    CreateCategoryHandler.java
  renamecategory/
  deletecategory/
  listcategories/
    ListCategoriesQuery.java
    CategoryListResult.java
  getcategory/
    GetCategoryQuery.java
    CategoryResult.java
products/
  createproduct/
    CreateProductCommand.java
    CreateProductHandler.java
  changeproduct/
  withdrawproduct/
  listproducts/
    ListProductsQuery.java
    ProductListResult.java
  getproduct/
    GetProductQuery.java
    ProductResult.java
  getproductbycode/
    GetProductByCodeQuery.java
```

> A query folder holds the query and its result record. Its handler class is in infrastructure.

#### products.domain

```text
categories/
  ProductCategory.java
  ProductKind.java
  ProductCategoryRepository.java
  CategoryNameTakenException.java
  CategoryNotEmptyException.java
products/
  Product.java
  ProductCode.java
  ProductStatus.java
  ProductRepository.java
  ProductCodeTakenException.java
  InvalidProductException.java
shared/
  NotFoundException.java
```

> The repository interfaces are plain Java. Nothing here imports Spring.

#### products.infrastructure

```text
persistence/
  categories/
    JpaProductCategoryRepository.java
    ProductCategoryJpa.java
  products/
    JpaProductRepository.java
    ProductJpa.java
queries/
  categories/
    listcategories/
      ListCategoriesHandler.java
    getcategory/
  products/
    listproducts/
    getproduct/
    getproductbycode/
      GetProductByCodeHandler.java
```

> JpaProductRepository implements the domain interface and passes the work to ProductJpa, a Spring Data interface.

#### Outside the four packages

```text
src/main/java/com/medata/products/
  ProductsApplication.java
  ProductsSettings.java
src/main/resources/
  application.properties
  db/migration/
    V1__init.sql
    V2__seed.sql
contracts/, at the repository root
  products.proto
  products.openapi.yaml
```

> The contracts live with every other contract of the platform, not inside the service.

### Hard spots

#### Four packages in the Java service

_Your call_

Four packages that mirror the four C# projects, with feature and use-case folders inside. One Maven module, and a test checks that imports point inwards.

> Instead of the flat lab layout by kind, controller, service, repository, model and dto. The lab convention loses here to the rule about folders by feature.

#### Spring Boot 4.1 or newer

_Your call_

The catalog moves to Spring Boot 4.1 or newer during the merge, and the gRPC starters come from Spring Boot itself. Spring Cloud leaves the pom in the same step.

> Instead of staying on 4.0.8 with Spring gRPC 1.0.x, which also works. endoflife.date lists 31 December 2026 as the end of free fixes for 4.0, and staying would mean one more migration later.

#### No mediator in Java

_My proposal_

A controller asks for CommandHandler or QueryHandler with the types it needs, and Spring injects the one class that implements them. The transaction comes from a proxy around the handler.

> Instead of a hand-written mediator for a single service. In C# the mediator earns its place by running the pipeline, and here Spring already does that.

#### Refusals are exceptions here

_My proposal_

A broken rule throws a named exception. One advice class maps them to 4xx answers, and one handler bean maps them to gRPC status codes.

> Instead of the result value of the C# services. Spring and the lab code both work with exceptions, and a result type would be written by hand for one service.

#### A product is withdrawn, never deleted

_My proposal_

Other services store product codes. A withdrawn product still answers GetProduct with its status, and callers refuse it for new business.

> Instead of the lab's DELETE, which would leave customers and loan applications pointing at nothing.

#### Where the account currency comes from

_My proposal_

A product has one currency. onboarding-app copies it from GetProduct into the customer and into customer.registered, so the form has no currency field.

> Instead of a currency typed on the form, which could contradict the product. The ledger still refuses a currency it keeps no books for.

#### JPA annotations on the aggregates

_My proposal_

Product and ProductCategory carry their mapping themselves. The domain package imports jakarta.persistence and nothing from Spring.

> Instead of a second set of classes for the database with a mapper between them.

#### Setters and builders leave the aggregates

_My proposal_

The lab entities have a public setter and a builder for every field. An aggregate is changed only through methods that check its rules, so both go.

> Instead of rules in a service class, which any other caller can walk around.

#### Money in the proto file

_My proposal_

Fees, limits and rates travel as decimal text.

> Instead of double, which cannot hold 0.10 exactly. Protobuf has no decimal type of its own. The same rule then holds for money in every other proto file.

#### Roles from the Keycloak token

_My proposal_

Spring Security builds authorities from the scope claim by default. A small converter reads the roles claim instead.

> Instead of declaring every role as a scope, which would mix two different things.

#### One list for three callers

_My proposal_

ListProducts takes an optional kind. The pipeline asks for everything. onboarding-app and credit-app ask for one kind, to fill a form.

> Instead of a second RPC, or of a caller that fetches a thousand products to show ten.
