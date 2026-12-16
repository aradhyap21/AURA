# ADR 0007: No BART in the live product

Status: accepted · Date: 2026-12-16

## Context

The v1 pipeline summarised with a fine-tuned BART model. BART needs substantial memory or a GPU per process, which does not fit a hosted multi-user service with cheap CPU instances, and summaries are not the product (priority, notes and quizzes are).

## Decision

Do not run BART or T5 in the live product. Notes and generation come from the AI provider (NIM, or the heuristic fallback). The training, evaluation and inference code stays in `research/` as the research and evaluation record. `torch` and `transformers` are not backend dependencies.

## Alternatives considered

- Serve BART on a GPU: cost and operational burden.
- Distil to a small CPU model: possible later; not needed for v1.

## Consequences

- Small, CPU-only backend image.
- Summarisation quality depends on the provider.
- Research reproducibility is preserved in `research/`.
