# Banking data platform blueprint

A bank's data and compliance platform with a small core ledger, built as microservices. Staff use Angular apps behind NGINX, other systems send payment orders, card transactions and clearing files to their own APIs behind APISIX, and the ledger books every movement of money. Every service keeps its own database, and all but the product catalog publish their facts to Kafka. Airflow reads each topic, swaps identity for a token, builds one timeline per customer and sends alerts back to the team that handles them.

## How to read these files

These files are the design of the platform and its source of truth. They were first written from the blueprint page on 23 December 2026. Since then the page is only a snapshot, and a change to the design is a change to these files.

- **Your call** marks a decision the owner of the project made. It is binding.
- **My proposal** marks a choice the designer made that the owner has not judged yet. Build to it, and report it when it gets in the way.
- **Needs your decision** marks an open point. Ask before building on it.
- A row under a heading such as Not in this design yet names a gap. Nothing may be assumed about it.
- If something is in neither a diagram table nor a sheet, it is not part of the design.

Every deep dive starts with its diagram as two tables. The first lists the boxes, the second lists the lines between them and what travels on each.

## How to change these files

- A correction that makes a sheet match what was decided goes in the same change as the code it concerns.
- Anything marked Your call changes only after the owner decides. Ask first, then edit the sheet and the entry in decisions.md together.
- A gap that gets closed moves out of Not in this design yet into the sheet, marked My proposal until the owner judges it.
- One fact lives in one file. When two files disagree, report it instead of picking one.

## Files

- [System map](system-map.md)
- [Services](services.md)
- [Service boundaries](service-boundaries.md)
- [Flows](flows.md)
- [Data and privacy](data-and-privacy.md)
- [Platform](platform.md)
- [Glossary](glossary.md)
- [Decisions](decisions.md)
- [Build order](build-order.md)

## Deep dives

Still to draw. The rest of CI, beyond the workflow that publishes the packages.

- [Service anatomy](deep-dives/anatomy.md), Any C# service, one deployable unit
- [ledger](deep-dives/ledger.md), ledger, one deployable service
- [payments-api](deep-dives/payments.md), payments-api, one deployable service
- [compliance-app](deep-dives/compliance.md), compliance-app, the backend
- [onboarding-app](deep-dives/onboarding.md), onboarding-app, the backend
- [credit-app](deep-dives/credit.md), credit-app, the backend
- [cards-api](deep-dives/cards.md), cards-api, one deployable service
- [clearing-api](deep-dives/clearing.md), clearing-api, one deployable service
- [external-data-api](deep-dives/external.md), external-data-api, one deployable service
- [products](deep-dives/products.md), products, one deployable service, in Java
- [edge-web](deep-dives/edgeweb.md), edge-web, the door for staff
- [edge-api](deep-dives/edgeapi.md), edge-api, the door for other systems
- [Event backbone](deep-dives/backbone.md), The event backbone
- [Push to screens](deep-dives/push.md), The push to open screens
- [Pipeline](deep-dives/pipeline.md), The pipeline
- [Screen anatomy](deep-dives/screens.md), Anatomy of a screen app
- [Shared packages](deep-dives/packages.md), How shared code travels
- [catalog app](deep-dives/catalogapp.md), The catalog app
- [back-office app](deep-dives/ledgerapp.md), The back-office app of the ledger
- [onboarding app](deep-dives/onboardingapp.md), The onboarding app
- [compliance app](deep-dives/complianceapp.md), The compliance app
- [credit app](deep-dives/creditapp.md), The credit app

One diagram and one sheet for every part, so an agent builds from what is written and never from a guess. If something is on neither, it is not part of the design. A faded slot that says none is empty on purpose.
