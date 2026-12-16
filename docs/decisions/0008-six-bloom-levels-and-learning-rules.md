# ADR 0008: Six Bloom levels and the learning rules

Status: accepted · Date: 2026-12-16

## Context

v1 `adaptive_engine.py` had four levels and merged Evaluate and Create. The new product shows progress as a Bloom level per topic and rewards understanding, not lucky guesses.

## Decision

Use six levels (Remember, Understand, Apply, Analyze, Evaluate, Create). MCQs cover 1 to 4, written answers 5 and 6. Two consecutive answers that are correct and confident (confidence >= 3) move up; two consecutive wrong answers move down (never below 1); wrong with confidence >= 4 is a misconception, resolved by a later confident correct answer. Written score >= 70% passes a level. Placement: four questions, pass = correct and confidence >= 3, start at the highest consecutive pass + 1. Status: not tested, weak (level <= 2 or unresolved misconception), in progress (level 3), strong (level >= 4). The rules live in one pure, unit-tested TypeScript module and are ported once to `backend/app/services/learning` with the same test cases.

## Alternatives considered

- Percentage mastery: hides weak spots and rewards guessing.
- Four levels as in v1: cannot express written-answer tiers.
- Rules only on the server: slows UI design and mock testing.

## Consequences

- Behaviour must stay identical in TS and Python; shared test cases guard it.
- Question pools are needed for levels 1 to 4 only.
