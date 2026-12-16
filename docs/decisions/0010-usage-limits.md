# ADR 0010: Usage limits

Status: accepted · Date: 2026-12-16

## Context

A hosted service with AI calls and OCR needs bounds on cost and abuse, and the UI must show friendly messages rather than raw errors.

## Decision

Per student: 10 subjects. Per subject: 30 files and 300 pages/slides. Per file: 50 MB. Ask AURA: 50 messages per day (resets at midnight, by date). Accepted types: pdf, ppt, pptx, doc, docx, txt, jpg, jpeg, png. Limits are defined once in `limits.ts` and `limits.py` with the same friendly messages, enforced by the server (and the mock), and shown as usage meters in the UI. Exceeding a count limit returns 429 `limit_reached`; a rejected file in an upload returns 207 with the other files accepted.

## Alternatives considered

- No limits: unbounded cost.
- Credits or payments: out of scope for v1.
- Looser limits: revisit with real usage data (Ask limit is explicitly adjustable).

## Consequences

- Predictable cost per student.
- The values may change; both implementations must change together.
- Page counts need a reliable estimate at upload time.
