# ADR 0006: AI provider abstraction, NVIDIA NIM with a heuristic fallback

Status: accepted · Date: 2026-12-16

## Context

Generation (notes, MCQs, written prompts, marking, Ask) was tied to one hosted model and a leaked key. Development, tests and demos should not need a network or a paid key, and the product should degrade gracefully when the provider fails.

## Decision

Define an `AIProvider` interface (`generate_notes`, `generate_mcqs`, `generate_written`, `mark_written`, `answer`, `describe_image`). Implement `NimProvider` (OpenAI SDK against `integrate.api.nvidia.com`, Llama 3.1 8B Instruct, JSON prompts with defensive parsing) and `HeuristicProvider` (offline, extractive: TF-IDF sentences, cloze MCQs, keyword marking, retrieval answers). `AI_PROVIDER=auto|nim|heuristic`; auto uses NIM when `NVIDIA_API_KEY` is set. A failed NIM call falls back to the heuristic result for that call.

## Alternatives considered

- Call NIM directly everywhere: untestable offline, a single point of failure.
- Local LLM: GPU and memory cost per deployment (see ADR 0007).
- Heuristic only: lower quality; kept as the baseline and fallback.

## Consequences

- The product runs with no key; tests are deterministic.
- Heuristic questions are lower quality, but grounded in the source text.
- Other providers can be added without touching routers.
