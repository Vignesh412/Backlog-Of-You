# Compact evaluation set

This directory makes the seeded AI-behavior checks auditable and reproducible outside the product demo.

Run the set from the repository root:

```bash
pnpm run eval
```

The runner executes [`compact-evaluation-set.json`](compact-evaluation-set.json) against the same completion compatibility and minimum-path functions used by the application.

## What counts as success

A positive case passes when a resource is allowed to complete the matching outcome. For example, a runnable quickstart can support a **Do** criterion.

## What counts as failure prevention

A negative case passes when the product rejects an invalid completion. For example, reading a paper must not complete a **Make** criterion, and creating a dataset must not prove that a **Do** criterion was run.

These negative cases capture a real product failure discovered during development: the early model treated reading an article as sufficient evidence that an action had been completed.

## Engineering-leader decision set

[`engineering-leader-decision-set.json`](engineering-leader-decision-set.json)
tests the focused product scenario: a VP Engineering deciding whether to adopt
LangGraph for a production support agent after incident `INC-2471`, while
respecting `ADR-042`, `SEC-19`, and the `PERF-88` spike plan.

It includes both success and failure expectations for:

- exact internal identifiers and API symbols
- internal constraints joined with public implementation evidence
- option-specific trade-offs rather than generic framework advice
- condition-aware caveats around durable execution and duplicate side effects
- abstention when the saved collection cannot support a compliance claim

These cases are the product-level evaluation contract. The developer screen
measures retrieval against persisted chunks once their paper and chunk IDs are
labeled.

## Scope

The original compact deterministic set measures:

- Learn, Decide, Make, and Do compatibility behavior
- Rejection of mismatched completion evidence
- Selection of the curated 37-minute minimum path

It does not establish general model accuracy. Citation support, contradiction classification, abstention correctness, and intention clustering require separate labeled datasets built from persisted research examples.

## Dense vs sparse vs hybrid retrieval

[`retrieval-comparison-set.json`](retrieval-comparison-set.json) is the first compact retrieval set. It deliberately mixes semantic questions with identifier-heavy questions. Its source is the actual API retrieval design in [`test-data/api-server-retrieval-implementation.md`](../test-data/api-server-retrieval-implementation.md), rather than invented product copy.

To run it:

1. Ingest the Markdown source through pasted-text ingestion.
2. Confirm the resulting section and chunk keys, then add its `paperId` to the cases in the developer evaluation screen.
3. Run the retrieval evaluation at `/developer/evaluation`.
4. Compare dense, sparse, and hybrid Recall@5, including the identifier-only result.

Hybrid is promoted only when it beats dense retrieval on the labeled corpus. A tie or regression keeps dense as the production default.
