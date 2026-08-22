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

## Scope

This is a compact deterministic MVP set based on the seeded RAG-evaluation intention. It measures:

- Learn, Decide, Make, and Do compatibility behavior
- Rejection of mismatched completion evidence
- Selection of the curated 37-minute minimum path

It does not establish general model accuracy. Retrieval Recall@5, citation support, contradiction classification, abstention correctness, and intention clustering require separate labeled datasets built from persisted research examples.
