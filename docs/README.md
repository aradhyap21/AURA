# AURA documentation

| Document | What it covers |
|---|---|
| **Product** | |
| [product/prd.md](product/prd.md) | Product requirements: problem, users, goals, journeys, requirements per screen, learning model, limits, metrics, risks |
| [product/roadmap.md](product/roadmap.md) | Phased roadmap (Now / Next / Later) with rationale, dependencies and size |
| [product/glossary.md](product/glossary.md) | Terms used across product, UI and code |
| **Architecture** | |
| [architecture/overview.md](architecture/overview.md) | System diagram, components, mock vs real mode, request flows |
| [architecture/frontend.md](architecture/frontend.md) | The `web/` app: routes, API client, MSW mock, learning rules, theming |
| [architecture/backend-design.md](architecture/backend-design.md) | The FastAPI backend design (stack, packages, auth, storage, processing, AI providers, endpoints) |
| [architecture/data-model.md](architecture/data-model.md) | Database tables, key fields and relations |
| **API** | |
| [api/contract.md](api/contract.md) | Every endpoint: request, response, status codes, error format, streaming |
| **Decisions** | |
| [decisions/](decisions/) | Architecture decision records 0001 to 0011 |
| **Design** | |
| [design/README.md](design/README.md) | Pointer to the approved design spec, mockups and the frontend build plan |
| **Operations** | |
| [operations/local-development.md](operations/local-development.md) | Running web, backend and both together; environment variables |
| [operations/security.md](operations/security.md) | Secrets policy, leaked-key revocation, auth model, privacy and deletion |
| [operations/testing.md](operations/testing.md) | Vitest, Playwright, pytest: what each covers |
| **Working notes** | |
| [superpowers/](superpowers/) | Approved frontend design spec, mockups and build plan (paths are used by tooling; do not move) |

## Build log
- [Overnight build, 16–17 Dec 2026](build-log/2026-12-17-overnight-build.md): what was built, rulings made, open items. **Start here.**
