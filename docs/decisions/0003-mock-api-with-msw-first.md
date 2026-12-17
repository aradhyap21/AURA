# ADR 0003: Build the frontend against a mock API (MSW) first

Status: accepted · Date: 2026-12-16

## Context

The backend did not exist beyond one analyze endpoint, but the frontend needed realistic processing, quiz and plan behaviour to be designed and tested. Waiting for the backend would serialise the work.

## Decision

Define the contract in `web/src/lib/api/types.ts` and `client.ts`, and implement it with Mock Service Worker handlers backed by per-user localStorage state and a seeded subject. Processing is a pure function of elapsed time. The mock enforces limits and the learning rules. Switching to the real backend is a base-URL and mode change, not a screen change.

## Alternatives considered

- Hard-code fixtures in components: untestable, drifts from the real shapes.
- A throwaway Express mock server: another process and no browser-level interception.
- Wait for the backend: blocks UI work.

## Consequences

- The frontend ships and is demoable without accounts or a server.
- The backend must match the mock exactly (contract.md, parity rule in testing.md); paired tests keep them aligned.
- Mock logic is duplicated in Python (learning rules are ported once, deliberately, ADR 0008).
