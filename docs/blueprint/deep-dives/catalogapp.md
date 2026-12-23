# catalog app

The Angular app of products, and the only app that already has code. It is web/catalog, which still speaks of lab tests. This sheet names its pages, its routes, what each page calls and what changes in the code that is there. Everything else follows the screen anatomy. Names are a proposal.

## Diagram

Page map of the catalog app. A person opens the app under /products/ and lands on the category list. From the list a person reaches the details of a category, and a product admin also reaches the forms that create and rename a category. From the details of a category a person reaches the details of a product, and a product admin also reaches the forms that create and change a product. Two actions have no page, deleting a category and withdrawing a product. Every page calls the Api class, which calls the REST face of products under /api/products/. The shell takes the look, the error handling and the sign-in from the shared library, and the app has no push.

Frames: The catalog app, served under /products/, Pages, one class per file.

| Box | Title | Lines |
| --- | --- | --- |
| u1 | A person | opens /products/ / every role reads / an admin also changes |
| u2 | Shared library | look and errors / sign-in, role guard / no push client here |
| g1 | category-list-page.ts | route categories / GET /categories / opens for every signed-in role / admin sees add, edit and delete |
| g2 | category-details-page.ts | route categories/{categoryId} / GET the category and its products / opens for every signed-in role / admin sees add, edit and withdraw |
| g3 | product-details-page.ts | route .../products/{productId} / GET /products/{id} / opens for every signed-in role / admin sees edit and withdraw |
| g4 | category-create-page.ts | route categories/new / POST /categories / opens for product-admin only / name and kind, the kind is set once |
| g5 | product-create-page.ts | route .../products/new / POST /categories/{id}/products / opens for product-admin only / rate and term only for a loan |
| g6 | product-edit-page.ts | route .../products/{productId}/edit / GET, then PUT /products/{id} / opens for product-admin only / code and currency cannot change |
| g7 | category-edit-page.ts | route categories/{categoryId}/edit / GET, then PUT /categories/{id} / opens for product-admin only / only the name can change |
| g8 | Two buttons without a page | a category is deleted from the list, with DELETE /categories/{id} / a product is withdrawn from two pages, with POST /products/{id}/withdrawal / each asks once, and the page loads again after the answer |
| s1 | app.ts, app.config.ts, app.routes.ts | the shell, with one place for errors / sign-in runs before the first page / the bare base path goes to categories / no push.ts, products has no hub |
| s2 | models.ts | Category, Product and their payloads / kind and status are names, as text / amounts and rates are text too / one payload to create, one to change |
| s3 | api.ts | ten methods, one per endpoint / every path starts with /api/products / no method deletes a product / returns Observables, holds no state |
| x1 | products, REST | under /api/products/ / every role may read / product-admin may write / answers JSON |

| From | To | Kind |
| --- | --- | --- |
| u1 A person | g1 category-list-page.ts | link a person follows |
| g1 category-list-page.ts | g2 category-details-page.ts | link a person follows |
| g2 category-details-page.ts | g3 product-details-page.ts | link a person follows |
| g1 category-list-page.ts | g4 category-create-page.ts | link a person follows |
| g2 category-details-page.ts | g5 product-create-page.ts | link a person follows |
| g3 product-details-page.ts | g6 product-edit-page.ts | link a person follows |
| g1 category-list-page.ts | g7 category-edit-page.ts | link a person follows |
| g2 category-details-page.ts | g6 product-edit-page.ts | link a person follows |
| s1 app.ts, app.config.ts, app.routes.ts | a shared line | call inside the process |
| a shared line | s3 api.ts | call inside the process |
| s3 api.ts | x1 products, REST | REST or WebSocket |
| s1 app.ts, app.config.ts, app.routes.ts | u2 Shared library | call inside the process |

Legend: lilac bar, comes from the shared library and is not written again. Three dots in a route stand for categories/{categoryId}. Admin stands for the role product-admin.

#### Must do

- Show every signed-in person the categories and the products of the bank, with all their terms.
- Let a product admin add a category and choose its kind once.
- Let a product admin rename a category, and delete it while no product points at it.
- Let a product admin add a product to a category and change its name, fee, limits, rate and term.
- Let a product admin withdraw a product. Nothing in the app deletes one.

#### Must hold

- Everything the screen anatomy holds applies here. Only what is special to this app follows.
- An amount or a rate is never a number in the app. It stays text from the form to the request, and from the answer to the page.
- A page that only reads opens for every signed-in role. A form opens for product-admin only.
- A person without product-admin sees no link and no button that changes anything.
- The app has no hub. A page is as fresh as its last load, and it loads again after every action of its own.
- A list arrives whole in one answer, because the catalog holds at most 1 000 products. No page asks for more rows.
- A withdrawn product stays in its list, marked as withdrawn.
- A delete and a withdrawal ask once before they are sent.
- A refusal leaves the form as it was typed, with the reason at the field it is about.

### Pages

| Page | Route under /products/ | Calls, under /api/products | Opens for | After it is done |
| --- | --- | --- | --- | --- |
| category-list-page | categories | GET /categories | every signed-in role | stays, and loads again after a delete |
| category-create-page | categories/new | POST /categories | product-admin | goes to the category list |
| category-details-page | categories/{categoryId} | GET /categories/{id} and GET /categories/{id}/products | every signed-in role | stays, and loads the products again after a withdrawal |
| category-edit-page | categories/{categoryId}/edit | GET /categories/{id}, then PUT /categories/{id} | product-admin | goes to the category list |
| product-create-page | categories/{categoryId}/products/new | GET /categories/{id}, then POST /categories/{id}/products | product-admin | goes to the category |
| product-details-page | categories/{categoryId}/products/{productId} | GET /products/{id} | every signed-in role | stays, and loads again after a withdrawal |
| product-edit-page | categories/{categoryId}/products/{productId}/edit | GET /products/{id}, then PUT /products/{id} | product-admin | goes to the category |
| none | the bare base path | nothing | every signed-in role | redirects to categories |
| no-access-page | a form route opened without the role | nothing | every signed-in role | stays |
| not-found-page | any other path | nothing | every signed-in role | stays |

### api.ts

> Paths are relative to /api/products, the base address of the class. Today the base address is /api.

| Method | Call | Returns | Today |
| --- | --- | --- | --- |
| getCategories() | GET /categories | CategoryList | exists |
| getCategory(id) | GET /categories/{id} | Category | exists |
| createCategory(payload) | POST /categories | Category | exists, and its payload now carries the kind |
| updateCategory(id, payload) | PUT /categories/{id} | nothing | exists, and its payload shrinks to the name |
| deleteCategory(id) | DELETE /categories/{id} | nothing | exists |
| getCategoryProducts(categoryId) | GET /categories/{id}/products | ProductList | getCategoryTests |
| createProduct(categoryId, payload) | POST /categories/{id}/products | Product | createTest |
| getProduct(id) | GET /products/{id} | Product | getTest |
| updateProduct(id, payload) | PUT /products/{id} | nothing | updateTest |
| withdrawProduct(id) | POST /products/{id}/withdrawal | nothing | replaces deleteTest |

### Withdrawing a product, step by step

- 1. A product admin opens the category Loans. The page asks for the category and for its products.
- 2. Every row shows code, name and status. Because the token holds product-admin, a row that is not withdrawn also has the link edit and the button withdraw.
- 3. The click on withdraw asks once whether CASH-LOAN-24 should be withdrawn.
- 4. Yes turns the button off and sends POST /products/{id}/withdrawal.
- 5. The answer 204 makes the page load the products again. The row now says withdrawn and has no withdraw button.
- 6. No other open catalog app hears of it. An advisor sees the change at the next load, and onboarding-app when it next asks GetProduct.

### Forms

> The app checks only what saves a round trip. The backend checks everything again, and its refusal wins. In the edit form the code, the category and the currency are shown and not sent.

| Form | Field | Input | Checked in the app |
| --- | --- | --- | --- |
| category, create | name | text | required |
| category, create | kind | a choice of account, card or loan | required |
| category, edit | name | text | required. The kind is shown and not sent |
| product, create | code | text | required, upper-case letters, digits and dashes, 3 to 32 characters |
| product, create | currency | text | required, three upper-case letters |
| product, create and edit | name | text | required |
| product, create and edit | monthly fee, lower limit, upper limit | text | required, digits with at most one decimal point, no sign |
| product, create and edit, loan only | interest rate | text | required, the same shape as an amount |
| product, create and edit, loan only | longest term in months | whole number | required, at least 1 |

### models.ts

> The products sheet does not list its REST answers field by field. These shapes are a proposal, and they bind the backend once you accept them. Amounts and rates are strings. Kind and status are the names of the backend enums, as strings. Rate and term are null unless the kind is loan.

| Interface | Fields | Today |
| --- | --- | --- |
| CategorySummary | id, name, kind | id and name |
| CategoryList | categories | the same |
| Category | id, name, kind | requiresFasting leaves, kind arrives |
| CategoryCreatePayload | name, kind | CategoryPayload, with name and requiresFasting |
| CategoryRenamePayload | name | new |
| ProductSummary | id, code, name, status | TestSummary, with id and name |
| ProductList | products | TestList, with tests |
| Product | id, code, name, category, kind, currency, monthlyFee, lowerLimit, upperLimit, interestRate, longestTermMonths, status | LabTest |
| ProductCreatePayload | code, name, currency, monthlyFee, lowerLimit, upperLimit, interestRate, longestTermMonths | TestPayload |
| ProductUpdatePayload | name, monthlyFee, lowerLimit, upperLimit, interestRate, longestTermMonths | new |

### Who sees what

> Hiding is a courtesy. The backend refuses a write without the role, and that 403 gets its message too.

| On the page | Every signed-in role | product-admin |
| --- | --- | --- |
| Lists and details | shown | shown |
| Add category, edit and delete on the category list | hidden | shown |
| Add product and edit on a category | hidden | shown |
| Withdraw | hidden | shown, on a product that is not withdrawn |
| A form route typed by hand | the no-access page, which names the role product-admin | opens |

### Refusals this app shows

| Answer | When | Shown |
| --- | --- | --- |
| 409 to POST or PUT of a category | the name is taken | at the name field |
| 409 to DELETE of a category | the category still has products | in the shell, and the list stays |
| 409 to POST of a product | the code is taken | at the code field |
| 400 to POST or PUT of a product | the terms break a rule, for example a lower limit above the upper one | at the fields the problem details name |
| 404 | the category or the product does not exist | the page says that nothing was found |
| 403 | the role is missing | in the shell |

### From the lab code

> The four category pages and the routes file keep their names.

| Today in web/catalog | Becomes | Why |
| --- | --- | --- |
| the folder tests with three test pages | the folder products with three product pages | the service keeps products now |
| routes under categories/{categoryId}/tests | routes under categories/{categoryId}/products | the same |
| LabTest, TestSummary, TestList and TestPayload | Product, ProductSummary, ProductList and two payloads | creating and changing send different fields |
| the checkbox requires fasting | a choice of the kind, in the create form only | the kind is fixed when the category is created |
| the delete button of a test and Api.deleteTest | a withdraw button and Api.withdrawProduct | products have no DELETE |
| number inputs and number controls for price and range | text inputs and text controls for fee, limits and rate | a JavaScript number is a double |
| the base address /api in api.ts | /api/products | the door never rewrites a path |
| base href / | base href /products/ | the app is served under its prefix |
| provideHttpClient() alone | sign-in, the token interceptor and the error interceptor | from the shared library |
| the header with the lab title | the shell with the name of the person, sign out and the place for errors | from the screen anatomy |
| NGINX in the image proxies /api/ to the gateway | it serves the bundle only | edge-web routes /api/products/ itself |
| proxy.conf.json sends /api to the lab gateway | it sends /api and /auth to the local door | ng serve still needs one origin |

### What arrives when

> The phases are the ones of the Build order tab.

| Phase | Change in the app |
| --- | --- |
| Phase 0 | Tests become products in the folders, the routes, the models and Api. The choice of the kind, the withdraw button and money as text arrive. The app still runs in the compose setup of today, without sign-in |
| Phase 1 | The app moves under /products/ behind edge-web. The shared library is born with the look, the errors and the sign-in, and the guards and the hidden buttons arrive with it |
| Phase 3 | Nothing. The push client joins the shared library for the first hub, and the catalog does not use it |

### Tests

> Today the app has one test, which only checks that the shell is created.

| Kind | Proves |
| --- | --- |
| Page test, category list | the three admin controls are missing without the role and present with it |
| Page test, product form | rate and term show only for a loan category, and an amount leaves as the text that was typed |
| Page test, refusals | a 409 for a taken code lands at the code field, and the form keeps its values |
| Page test, withdraw | the button asks first, sends once and loads the list again |
| Api test | each of the ten methods calls its path under /api/products |
| Guard test | the form routes open for product-admin and for no other role |

### Not in this design yet

| Topic | State |
| --- | --- |
| A list of all products | GET /products exists, and no page uses it |
| Search and filters | The lists show everything |
| Changing a withdrawn product | The products sheet does not say whether the backend refuses it. The app offers edit and shows the refusal if one comes |
| Two admins at one product | Nothing tells the second admin that the first one saved |
| Taking a withdrawal back | No endpoint does it |
| History of terms | The page shows the current terms only, because the backend keeps no history |

### Hard spots

#### An app of its own

_Your call_

The catalog is its own Angular app, with its own bundle, the base path /products/ and its own Keycloak client.

> Instead of a module in a shell shared with the other teams.

#### Seven pages, as today

_My proposal_

The four category pages stay, and the three test pages become product pages.

> Instead of a new page layout. The code that exists moves with the fewest changes.

#### Products are reached through their category

_My proposal_

A product page sits under its category in the route, as a test does today.

> Instead of a second list with all products, which GET /products would allow.

#### Withdraw replaces delete

_My proposal_

The delete button of a test becomes a withdraw button, and Api loses its delete method for products.

> Instead of a delete the backend does not have. Other services store product codes.

#### Money stays text

_My proposal_

A fee, a limit or a rate is text in the model, in the form control and in the request. The app checks its shape and never calculates with it.

> Instead of the number inputs and number controls web/catalog uses today. A JavaScript number is a double.

#### The backend compares the limits

_My proposal_

That the lower limit is not above the upper one is checked by the backend only, and its 400 lands at the fields.

> Instead of comparing two amounts in the browser, which needs arithmetic the app does not do.

#### The kind decides the form

_My proposal_

The product form loads the category first and shows rate and term only for a loan.

> Instead of one form with fields that are sometimes ignored.

#### Two payloads per thing

_My proposal_

Creating and changing send different shapes, because kind, code and currency are set once.

> Instead of the one payload per thing web/catalog has today. A form could then send a field the backend must ignore.

#### No push in this app

_My proposal_

The catalog has no push.ts, because products has no hub.

> Instead of a hub for a catalog that changes rarely.

#### A dangerous click asks once

_My proposal_

Delete and withdraw ask before they are sent, through the confirm dialog of the browser.

> Instead of a dialog component of our own, or no question at all as today.

#### The shapes bind the backend

_My proposal_

models.ts is written first, and the REST answers of products follow it.

> Instead of leaving the fields to whoever builds first. The products sheet only says one product with all its terms.

#### The shared library starts here

_My proposal_

The catalog is the first app behind the door. The look, the errors and the sign-in are written for it in phase 1 and reused by the other four.

> Instead of building the library ahead of its first user.
