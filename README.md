# Medata

[![Build](https://github.com/Zambrzyckii/medata/actions/workflows/build.yml/badge.svg)](https://github.com/Zambrzyckii/medata/actions/workflows/build.yml)

**Medata** is a bank's data and compliance platform with a small core ledger, built as microservices on Kubernetes. It is a learning project about architecture: how services talk, fail and scale. The banking domain is only the material.

## Status

The design is finished and nothing of it is built yet. The code in this repository is still the system from the seven labs of the course *Internet Services Architectures* (Gdańsk University of Technology): two Spring Boot services, a Spring Cloud gateway, discovery and config server, and an Angular app. Phase 0 of the build order turns that catalog into the first service of the platform.

The lab system as it was presented is under the tags `lab-1` to `lab-7`.

## Design

- [Blueprint](docs/blueprint/README.md), the design and its source of truth
- [System map](docs/blueprint/system-map.md), every part and every connection
- [Deep dives](docs/blueprint/deep-dives), one sheet per service, door and screen
- [Decisions](docs/blueprint/decisions.md), what was decided
- [Build order](docs/blueprint/build-order.md), the phases from 0 to 9
- [ADRs](docs/en/adr), the decision records, with ADR-004 on the change of direction

## Running the lab system

```bash
docker compose up --build
```

Then open `http://localhost:4200`. Only Docker with the Compose plugin is required. Credentials can be overridden by copying `.env.example` to `.env`.

This section changes with phase 0 and goes away in phase 1, when a local kind cluster replaces compose.
