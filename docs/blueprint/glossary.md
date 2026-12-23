# Glossary

The banking words this design uses, with their Polish names and what they mean in plain language. The last column says where in this system you meet each one.

| Term | In Polish | Plain meaning | Here |
| --- | --- | --- | --- |
| KYC, know your customer | KYC, poznaj swojego klienta | Establishing who a customer is, what they do and where their money comes from, at the start and for as long as they stay | onboarding-app |
| Customer due diligence | środki bezpieczeństwa finansowego | The checks the AML act requires, identifying the customer, the purpose of the relationship and ongoing monitoring | onboarding-app, rules |
| Customer number | numer klienta | The bank's internal id of a customer, shared by every module | onboarding-app, tokens |
| AML | przeciwdziałanie praniu pieniędzy | Detecting money that comes from crime and keeping it out of the bank | rules, compliance-app |
| GIIF | Generalny Inspektor Informacji Finansowej | The Polish authority that receives reports about suspicious and above-threshold transactions | compliance-app, phase 8 |
| Above-threshold transaction | transakcja ponadprogowa | A cash deposit, a cash withdrawal or a transfer above the equivalent of 15 000 euro, reported whether or not it looks suspicious | structuring rule, phase 8 |
| Sanctions list | lista sankcyjna | Names of people and companies nobody may do business with | compliance-app |
| PEP | osoba zajmująca eksponowane stanowisko polityczne | A politically exposed person, who gets closer checks because of bribery risk | compliance-app |
| Structuring | strukturyzacja, smurfing | Splitting cash into deposits just under the threshold to avoid a report | rules |
| Money mule | słup, muł finansowy | A person whose account passes on stolen money, often for a fee | rules |
| Alert, case | alert, sprawa | A rule hit, and the investigation an analyst opens for it | alerts, compliance-app |
| False positive | fałszywy alarm | An alert an analyst closes as harmless. Most transaction monitoring alerts end this way | statistics |
| Four-eyes principle | zasada dwóch par oczu | One person prepares, a different person approves or rejects with a reason | Keycloak roles, every app |
| Ledger | księga główna | The record of every movement of money | ledger |
| Double-entry | podwójny zapis, Winien i Ma | Every entry has postings that sum to zero, so money moves and never appears or disappears | ledger |
| Journal entry, posting | zapis księgowy, księgowanie | One business event, and its single lines on single accounts | ledger |
| Booked balance | saldo księgowe | The sum of all postings on an account | ledger |
| Value date | data waluty | The date from which money counts, which can differ from the booking date | ledger |
| Reversal | storno | A new entry that cancels an earlier one, instead of deleting it | ledger |
| Suspense account | konto przejściowe | An internal account that holds money the bank cannot place yet, until someone finds where it belongs | ledger, unknown cards |
| Interbank clearing account | konto rozrachunków międzybankowych | An internal account that holds money on its way to another bank | ledger, orders to other banks |
| Reconciliation, break | uzgadnianie, niezgodność | Comparing two records of the same money, and a difference found between them | rules, ledger screen |
| Clearing, settlement | rozliczenie, rozrachunek | Collecting and exchanging transfers between banks, then actually moving the money between them | clearing-api |
| Elixir, KIR | Elixir, Krajowa Izba Rozliczeniowa | The Polish clearing house and its system for transfers in złoty, run in sessions on business days | clearing-api |
| IBAN | numer rachunku w formacie IBAN | The international account number, with a checksum that catches typos | ledger, payments-api |
| pain.001, camt.053, MT940 | komunikaty bankowe | Bank message formats. pain.001 is a payment order and camt.053 an account statement, both ISO 20022 XML. MT940 is the older SWIFT statement | payments-api, later |
| PAN, PCI DSS | numer karty, standard PCI DSS | The card number, and the card industry's security standard for storing and handling it | cards-api |
| MCC | kod kategorii akceptanta | A four-digit code saying what kind of business accepted a card payment | cards-api, rules |
| Credit bureau, BIK | Biuro Informacji Kredytowej | A shared register of people's loans and how they repaid them | cut from this design |
| Early warning | wczesne ostrzeganie | Signals that a borrower may stop repaying, noticed before they do | rules, credit-app |
| Banking secrecy | tajemnica bankowa | The duty under the Polish Banking Law to keep customers' information confidential | everywhere, one reason for tokens |
| Right to erasure | prawo do usunięcia danych | A person's GDPR right to have their data deleted. It gives way while a law such as the AML act still requires the bank to keep the records | retention jobs, phase 9 |
