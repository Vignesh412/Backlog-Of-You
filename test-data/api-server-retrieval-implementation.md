API server retrieval implementation

Introduction

The Backlog of You retrieves saved evidence for a question. The API server owns chunking, embedding, filtering, ranking, and citation verification. This file is a readable source derived from the real implementation in `artifacts/api-server/src/lib/research/pipeline.ts`, so the retrieval system can be tested against its own technical design.

Method

The function `retrieveEvidenceWithMode` supports three modes: `dense`, `sparse`, and `hybrid`. The environment variable `RESEARCH_RETRIEVAL_MODE` selects the production mode. Dense remains the default until a labeled evaluation shows that hybrid retrieval improves Recall@5 for the current corpus.

Dense retrieval embeds the question with OpenAI `text-embedding-3-small` and compares it with persisted 768-dimensional chunk embeddings using cosine similarity. Optional `paperId` and `section` filters are applied before ranking.

Sparse retrieval tokenizes normal words and technical identifiers. It preserves identifiers containing characters such as `.`, `_`, `/`, `@`, `:`, `+`, and `-`, so literal queries for names such as `retrieveEvidenceWithMode`, `RESEARCH_RETRIEVAL_MODE`, and `text-embedding-3-small` are not dependent on semantic similarity alone. Its BM25-style score includes an additional boost for an exact identifier match.

Hybrid retrieval combines the dense and sparse rankings with reciprocal-rank fusion. The implementation uses an RRF rank constant of 60. Hybrid is a candidate mode, not an automatic claim of improvement.

Results

The developer evaluation endpoint runs the same labeled questions through dense, sparse, and hybrid retrieval. It reports overall Recall@5 and identifier-heavy Recall@5 separately. The interface recommends enabling hybrid only when its measured Recall@5 is greater than dense retrieval on the labeled set. If it does not win, dense remains enabled.

Limitations

Retrieved passages are candidates, not verified answers. A separate Citation Prosecutor checks whether cited passages support the generated claim. Unsupported answers are suppressed. Mem0 progress can help interpret a user question, but it cannot replace saved source evidence.
