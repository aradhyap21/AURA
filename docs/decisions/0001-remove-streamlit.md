# ADR 0001: Remove Streamlit

Status: accepted · Date: 2026-12-16

## Context

The v1 UI was a Streamlit demo. It had broken interactions, kept no data between visits, had no accounts, reran the script on every click (losing quiz results) and hid the project's strongest ideas: topic priority, Bloom progression and misconception detection.

## Decision

Delete the Streamlit frontend (commit "Remove Streamlit frontend ahead of redesign") and build a hosted multi-user web app. The v2 single-endpoint FastAPI `main.py` is also removed, because `backend/` supersedes it.

## Alternatives considered

- Fix Streamlit state with `session_state`: still single-user, no accounts, limited layout and SEO control.
- Gradio or NiceGUI: same limits for a polished multi-screen product.

## Consequences

- A real frontend and backend must be built (ADRs 0002, 0005).
- The v1 modules survive in `research/pipeline_v1` but have no UI.
- Old features not carried over: concept map (a non-goal for now).
