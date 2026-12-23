# Medata

A bank's data and compliance platform with a small core ledger, built as microservices on
Kubernetes. It exists to practise architecture: how services talk, fail and scale. The banking
domain is only the material.

The repository started as a medical laboratory system built over seven course labs. That
history stays reachable through the tags `lab-1` to `lab-7`.

## Start here

- The design and its source of truth: `docs/blueprint/README.md`. Read it before any work.
- The sheet of the part you are building: `docs/blueprint/deep-dives/<part>.md`.
- What is decided and by whom: `docs/blueprint/decisions.md`.
- What to build next: `docs/blueprint/build-order.md`.

## Rules

- Agents write the code. The owner decides and reviews every step.
- Build only what a sheet describes. If something is in neither a diagram table nor a sheet,
  it is not part of the design. Ask instead of inferring.
- Anything marked Your call changes only after the owner decides. Anything marked My proposal
  is built as written and reported when it gets in the way.
- One phase of the build order at a time. A phase is done when its Done when line holds.
- Git follows the owner's global rules: a feature branch, one commit per finished and verified
  step, one imperative English sentence of 3 to 8 words, no AI markers.
- Everything is written in English: code, names, comments, commits and documentation.
  Conversation with the owner is in Polish.
- No package is installed and no test is written unless the owner asks for it.
- No token, password or key goes into git, an image layer, a bundle or a ConfigMap.

## What is in the repository now

The code is still the lab system. It is the source for phase 0 and leaves after it.

- `services/category` and `services/lab-test` are merged into `services/products` in phase 0.
- `services/gateway`, `services/discovery` and `services/config` are retired. Nothing replaces
  them in code. NGINX and APISIX are the doors, and Kubernetes does discovery and configuration.
- `web/catalog` is the Angular app that becomes the products screen.
- `compose.yaml` is cut down for phase 0 and removed in phase 1, when kind takes over.
- `docs/en/adr` holds the decision records. ADR-001 to ADR-003 describe the lab system, and
  ADR-004 records the change of direction.
- The other lab documents and the Polish copies were removed. They stay under the tag `lab-7`.
- `README.md` and the `CLAUDE.md` files inside the service folders still describe the lab
  system. Where they disagree with `docs/blueprint`, the blueprint wins.
