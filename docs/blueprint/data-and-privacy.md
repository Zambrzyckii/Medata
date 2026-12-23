# Data and privacy

Data moves through four places. Each has exactly one kind of writer, and the further down the loop it goes, the less it says about any one customer.

#### Bank records

Identifies customers

Forms, money and data from other systems, with full identity in the databases and customer numbers in the topics

- **Lives in**
  - Each service's own database in the records cluster, its topics in Kafka, and SeaweedFS for files
- **Written by**
  - The service itself, each only its own. Only the ledger books money
- **Read by**
  - The service itself. Others get only its API answers and its events
- **Kept**
  - At least five years after the customer relationship ends in the databases, outbox rows 30 days, seven days in Kafka

#### Customer timeline

Tokens only, linkable with the key

Every event of every customer from every source, under one token

- **Lives in**
  - Warehouse Postgres, schema timeline
- **Written by**
  - pseudonymise
- **Read by**
  - rules and anonymise jobs, data engineers
- **Kept**
  - Until the customer's bank records are deleted, then removed by token

#### Alerts

Tokens only, linkable with the key

Possible problems per customer or per reference, with the evidence that triggered them

- **Lives in**
  - Warehouse Postgres, schema alerts, and the alert topics
- **Written by**
  - rules job
- **Read by**
  - The publish task, which sends each alert to its team's topic
- **Kept**
  - Until a person closes the case, then archived with it

#### Statistics

Nobody can be singled out

Management tables in bands, ranges and months

- **Lives in**
  - Warehouse Postgres, schema statistics
- **Written by**
  - anonymise job
- **Read by**
  - Superset
- **Kept**
  - Rebuilt every night

#### The warehouse finds what, the bank records know who

An alert about nobody helps nobody. If no one could link a token back to a customer, the alert would never reach an analyst who can act on it.

So the timeline is pseudonymised, not anonymised. The warehouse only knows tokens, and a stolen copy says nothing about who anyone is. An alert travels to its team with the token, and only onboarding, which already knows every customer, can say whose token it is.

> The link exists only where the identity already is. This pattern is called a blind index.

#### How a customer number becomes a token

> The token is an HMAC, a one-way fingerprint made with a secret key. Nobody can turn a token back into a customer number. Account numbers and card numbers get tokens the same way, each with its own key.

## What happens to each kind of data

| Data | In bank records | Pseudonymise, into the timeline | Anonymise, into statistics |
| --- | --- | --- | --- |
| KYC profile | PESEL, name, address, ID number, birth date, occupation, declared income and turnover | Customer number becomes a token, identity never published, birth date becomes an age band, income and turnover stay | Counts per age band, segment and month, groups under five dropped |
| Posting | Account number, amount, date, title, business time | Account becomes a token, joined to its customer through the bridge table, amount, date and reference stay | Turnover per product and month, amounts as ranges |
| Transfer title | Free text, often with names | Cleaned by Presidio | Left out |
| Counterparty in another bank | Name and IBAN | IBAN becomes a token, name never published | Left out |
| Card transaction | Card token from the door, merchant, amount | Card token, merchant category and country stay, joined to the account the ledger issued the card for | Turnover per merchant category and month |
| Loan application | Amount, term, income, employer | Employer dropped, the rest stays under the token | Counts and amount ranges per product |
| ID scan, payslip | The file in SeaweedFS | Never leaves the bank records | Never |

#### Card numbers never enter a database or a topic

cards-api turns the card number into a token with the card-token key before anything is stored or published, and keeps only the last four digits for display.

> PCI DSS, the card industry's security standard, accepts a keyed hash, an index token, truncation or strong encryption for a stored card number.

#### Kafka is part of the bank records

Records topics carry customer numbers and account numbers, so Kafka sits on the pink side. Producers send only the fields the warehouse keeps, never names, PESEL or ID numbers. Topics keep events for seven days, and each topic has an access list.

> A transfer title can still contain a name, which is why pseudonymise runs Presidio on it.

#### Screening needs real names

Matching Kowalski to Kowalsky on a sanctions list is fuzzy matching on text, which is impossible on HMAC tokens. Screening runs in compliance, on the bank records side, and only the flag travels on.

#### Open details for the builder

OpenBao prefixes every HMAC with its key version, such as vault:v1:. Tokens keep that prefix, so after a key rotation old and new tokens can be told apart and recomputed.

The AML act sets its reporting threshold in euro. Which exchange rate converts it into złoty must be read from the act before the structuring rule is written.

#### Erasure waits for the AML retention

The AML act keeps customer records for five years after the relationship ends. While that duty lasts, GDPR article 17 paragraph 3 point b lets the bank refuse to erase them. After it, a retention job in each service deletes the customer, and onboarding publishes customer.erased on customers, so the ledger, the pipeline and every other reader delete or anonymise their copy.

> Kafka and the dead-letter topics keep seven days, outbox rows 30 days, traces and logs a few days, so those places clean themselves.

#### Telemetry carries no personal data

Spans keep only allowlisted attributes, request bodies are never recorded, and logs pass the same filter. A log line with a PESEL is one careless call away, which is why the filter sits in the chassis and not in each service.

### Who may touch which place

| Who | Bank records | Timeline | Alerts | Statistics |
| --- | --- | --- | --- | --- |
| Each service | own database and own topics only | no | its team's alerts, as events | no |
| consume and pseudonymise jobs | read records topics | write | no | no |
| rules job | no | reads | writes and publishes | no |
| anonymise job | no | reads | no | writes |
| Superset, later | no | no | no | reads |
| Data engineers | no | reads | reads | reads |
| Managers | no | no | no | through Superset |

Diagram: onboarding or a pseudonymise job sends a customer number to OpenBao, which computes an HMAC with a key that never leaves it and returns a token. Labels on it: Customer number, 0012345, fictional, OpenBao transit, key customer-token, never leaves here, Token, ct_7f3a9c41e2, HMAC, token, Same customer, same token in every module.
