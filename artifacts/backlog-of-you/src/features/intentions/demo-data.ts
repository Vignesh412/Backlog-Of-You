import type { IntentionState, ResourceType } from "./types";

const criteria = [
  {
    id: "retrieval",
    description: "Choose useful retrieval-quality metrics",
    kind: "DECIDE" as const,
    status: "PARTIALLY_COVERED" as const,
    userApproved: true,
  },
  {
    id: "faithfulness",
    description: "Understand faithfulness and hallucination checks",
    kind: "KNOW" as const,
    status: "PARTIALLY_COVERED" as const,
    userApproved: true,
  },
  {
    id: "evaluation-data",
    description: "Design a representative evaluation dataset",
    kind: "BUILD" as const,
    status: "MISSING" as const,
    userApproved: true,
  },
  {
    id: "implementation",
    description: "Run an automated evaluation in code",
    kind: "DO" as const,
    status: "MISSING" as const,
    userApproved: true,
  },
];

const resource = (
  id: string,
  type: ResourceType,
  title: string,
  url: string,
  action: string,
  minutes: number,
  contributions: Array<[string, "STRONG" | "PARTIAL" | "WEAK", number]>,
  extras: Partial<IntentionState["resources"][number]> = {},
): IntentionState["resources"][number] => ({
  id,
  type,
  title,
  url,
  intentionId: "rag-evaluation",
  assignmentConfidence: "CONFIDENT",
  consumed: false,
  minimumAction: action,
  actionKind: "LEARN",
  minimumMinutes: minutes,
  contributions: contributions.map(([criterionId, coverage, confidence]) => ({
    criterionId,
    coverage,
    confidence,
    evidence: evidenceFor(id, criterionId),
  })),
  uniqueValue: [],
  ...extras,
});

const evidenceFor = (resourceId: string, criterionId: string) => {
  const evidence: Record<string, Record<string, string>> = {
    "paper-ragas": {
      retrieval:
        "Section 3 defines context precision and context recall for judging whether retrieval returned relevant supporting context.",
      faithfulness:
        "Section 3 defines faithfulness as whether claims in an answer can be inferred from the retrieved context.",
    },
    "paper-ares": {
      faithfulness:
        "The framework evaluates answer faithfulness with learned judges and reports how those checks are validated.",
      "evaluation-data":
        "The evaluation setup combines synthetic examples with a smaller human-labeled set for dependable scoring.",
    },
    "paper-ragchecker": {
      retrieval:
        "Section 3 separates retriever recall and precision errors at claim level, making retrieval failures diagnosable.",
      faithfulness:
        "Section 3 distinguishes hallucinated claims from claims correctly supported by retrieved passages.",
    },
    "article-pinecone-ragas": {
      retrieval:
        "The metrics section shows how context precision and recall reveal whether the retriever returns useful passages.",
      faithfulness:
        "The evaluation walkthrough uses faithfulness to check whether generated claims are supported by context.",
      implementation:
        "The worked example connects a RAG pipeline to RAGAS and runs the selected metrics on test questions.",
    },
    "article-langsmith-ragas": {
      faithfulness:
        "The walkthrough evaluates answer faithfulness and records results in LangSmith for repeatable comparison.",
      implementation:
        "The continuous-evaluation section shows how to run RAGAS scores as part of an ongoing test workflow.",
      "evaluation-data":
        "The example uses question, answer, context, and ground-truth fields, but does not fully cover dataset representativeness.",
    },
    "article-retrieval-metrics": {
      retrieval:
        "The guide compares precision, recall, MRR, and NDCG and explains which retrieval behavior each metric reveals.",
    },
    "article-ragas-quickstart": {
      implementation:
        "The official quickstart provides a runnable evaluation using Dataset, EvaluationDataset, and RAGAS metrics.",
      "evaluation-data":
        "The example shows the fields required for a small test set, but not how to make that set representative.",
    },
    "dataset-beir": {
      "evaluation-data":
        "BEIR provides diverse retrieval tasks and datasets that can be used to test performance across domains.",
      retrieval:
        "The benchmark reports retrieval effectiveness with common ranking metrics across heterogeneous datasets.",
    },
    "repo-ragas": {
      implementation:
        "The quickstart contains runnable code for loading an evaluation dataset, selecting metrics, and producing scores.",
      "evaluation-data":
        "The repository documents the question, retrieved context, response, and reference fields used by evaluations.",
    },
  };
  return (
    evidence[resourceId]?.[criterionId] ??
    "This saved item addresses this part of your goal, but the exact passage has not been added yet."
  );
};

export const initialIntentionState: IntentionState = {
  intentions: [
    {
      id: "rag-evaluation",
      title: "Build a reliable RAG evaluation process",
      inferredPurpose:
        "Learn how to separate retrieval failures from generation failures and turn the result into a repeatable test suite.",
      confidence: "CONFIDENT",
      status: "ACTIVE",
      createdAt: new Date().toISOString(),
      criteria,
    },
  ],
  resources: [
    resource(
      "paper-ragas",
      "paper",
      "RAGAS: Automated Evaluation of Retrieval Augmented Generation",
      "https://arxiv.org/abs/2309.15217",
      "Read the metrics and experiments",
      18,
      [
        ["retrieval", "STRONG", 0.94],
        ["faithfulness", "STRONG", 0.94],
      ],
      { source: "arXiv", uniqueValue: ["reference-free evaluation metrics"] },
    ),
    resource(
      "paper-ares",
      "paper",
      "ARES: An Automated Evaluation Framework for RAG Systems",
      "https://aclanthology.org/2024.naacl-long.20/",
      "Read the framework and evaluation setup",
      22,
      [
        ["faithfulness", "STRONG", 0.92],
        ["evaluation-data", "STRONG", 0.9],
      ],
      {
        source: "ACL Anthology",
        uniqueValue: [
          "prediction-powered inference",
          "synthetic training data",
        ],
      },
    ),
    resource(
      "paper-ragchecker",
      "paper",
      "RAGChecker: A Fine-grained Framework for Diagnosing RAG",
      "https://arxiv.org/abs/2408.08067",
      "Read the diagnostic metrics",
      20,
      [
        ["retrieval", "STRONG", 0.95],
        ["faithfulness", "STRONG", 0.95],
      ],
      {
        source: "arXiv",
        uniqueValue: ["claim-level retriever and generator diagnosis"],
      },
    ),
    resource(
      "paper-rag",
      "paper",
      "Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks",
      "https://arxiv.org/abs/2005.11401",
      "Read the model and retrieval setup",
      20,
      [["retrieval", "PARTIAL", 0.78]],
      { source: "arXiv", uniqueValue: ["foundational RAG architecture"] },
    ),
    resource(
      "paper-lost-middle",
      "paper",
      "Lost in the Middle: How Language Models Use Long Contexts",
      "https://aclanthology.org/2024.tacl-1.9/",
      "Read the position-sensitivity results",
      14,
      [["evaluation-data", "PARTIAL", 0.75]],
      {
        source: "ACL Anthology",
        uniqueValue: ["evidence-position failure condition"],
      },
    ),
    resource(
      "repo-ragas",
      "github",
      "vibrantlabsai/ragas",
      "https://github.com/vibrantlabsai/ragas",
      "Run the quickstart",
      25,
      [
        ["implementation", "STRONG", 0.96],
        ["evaluation-data", "PARTIAL", 0.82],
      ],
      {
        source: "GitHub",
        actionKind: "DO",
        uniqueValue: ["maintained RAGAS implementation"],
      },
    ),
    resource(
      "repo-ares",
      "github",
      "stanford-futuredata/ARES",
      "https://github.com/stanford-futuredata/ARES",
      "Review and run an example evaluation",
      30,
      [
        ["implementation", "STRONG", 0.92],
        ["evaluation-data", "STRONG", 0.9],
      ],
      { source: "GitHub", actionKind: "DO" },
    ),
    resource(
      "repo-ragchecker",
      "github",
      "amazon-science/RAGChecker",
      "https://github.com/amazon-science/RAGChecker",
      "Run the tutorial",
      30,
      [
        ["implementation", "STRONG", 0.94],
        ["retrieval", "STRONG", 0.9],
      ],
      { source: "GitHub", actionKind: "DO" },
    ),
    resource(
      "repo-deepeval",
      "github",
      "confident-ai/deepeval",
      "https://github.com/confident-ai/deepeval",
      "Run one RAG test with pytest",
      25,
      [
        ["implementation", "STRONG", 0.95],
        ["faithfulness", "STRONG", 0.87],
      ],
      {
        source: "GitHub",
        actionKind: "DO",
        uniqueValue: ["CI-oriented testing workflow"],
      },
    ),
    resource(
      "docs-deepeval",
      "article",
      "DeepEval RAG evaluation guide",
      "https://github.com/confident-ai/deepeval/blob/main/docs/guides/guides-rag-evaluation.mdx",
      "Follow the end-to-end example",
      15,
      [
        ["implementation", "STRONG", 0.91],
        ["retrieval", "STRONG", 0.88],
      ],
      { source: "GitHub documentation", actionKind: "DO" },
    ),
    resource(
      "dataset-beir",
      "dataset",
      "BEIR benchmark datasets",
      "https://github.com/beir-cellar/beir",
      "Create a 10-query evaluation set using the BEIR task format",
      8,
      [
        ["evaluation-data", "STRONG", 0.9],
        ["retrieval", "STRONG", 0.91],
      ],
      { source: "GitHub", actionKind: "BUILD" },
    ),
    resource(
      "dataset-kilt",
      "dataset",
      "KILT benchmark",
      "https://github.com/facebookresearch/KILT",
      "Review the benchmark tasks",
      15,
      [["evaluation-data", "STRONG", 0.88]],
      { source: "GitHub" },
    ),
    resource(
      "video-rag-overview",
      "youtube",
      "RAG From Scratch: Part 1 (Overview)",
      "https://www.youtube.com/watch?v=wd7TZ4w1mSw",
      "Watch the architecture overview",
      12,
      [["retrieval", "PARTIAL", 0.82]],
      {
        source: "LangChain on YouTube",
        uniqueValue: ["clear end-to-end RAG architecture overview"],
      },
    ),
    resource(
      "video-open-rag-eval",
      "youtube",
      "A Deep Dive Into Automated RAG Evaluation with open-rag-eval",
      "https://www.youtube.com/watch?v=_e6QJASe8VI",
      "Watch the metrics and live demonstration",
      14,
      [
        ["retrieval", "STRONG", 0.89],
        ["faithfulness", "STRONG", 0.91],
        ["implementation", "PARTIAL", 0.82],
      ],
      {
        source: "Arize AI on YouTube",
        uniqueValue: ["reference-free relevance and hallucination demo"],
      },
    ),
    resource(
      "video-ragas-workshop",
      "youtube",
      "RAG with LangChain and RAG Evaluation with RAGAS",
      "https://www.youtube.com/watch?v=Anr1br0lLz8",
      "Watch the evaluation and dataset sections",
      25,
      [
        ["retrieval", "STRONG", 0.92],
        ["faithfulness", "STRONG", 0.91],
        ["evaluation-data", "STRONG", 0.88],
        ["implementation", "STRONG", 0.9],
      ],
      {
        source: "AI Makerspace on YouTube",
        uniqueValue: ["full practical RAGAS walkthrough"],
      },
    ),
    resource(
      "video-rag-metrics",
      "youtube",
      "RAG Evaluation: Context Precision, Faithfulness, and Noise Sensitivity",
      "https://www.youtube.com/watch?v=bB56BaQIBm4",
      "Watch the metrics discussion",
      22,
      [
        ["retrieval", "STRONG", 0.9],
        ["faithfulness", "STRONG", 0.92],
      ],
      {
        source: "AI Makerspace on YouTube",
        uniqueValue: ["noise-sensitivity coverage"],
      },
    ),
    resource(
      "article-pinecone-ragas",
      "article",
      "Metrics-Driven Agent Development with RAGAS",
      "https://www.pinecone.io/learn/series/rag/ragas/",
      "Read the metrics and evaluation sections",
      12,
      [
        ["retrieval", "STRONG", 0.92],
        ["faithfulness", "STRONG", 0.9],
        ["implementation", "PARTIAL", 0.84],
      ],
      {
        source: "Pinecone Learn",
        uniqueValue: ["compact RAGAS implementation walkthrough"],
      },
    ),
    resource(
      "article-langsmith-ragas",
      "article",
      "Evaluating RAG pipelines with Ragas and LangSmith",
      "https://blog.langchain.dev/evaluating-rag-pipelines-with-ragas-langsmith/",
      "Read the metrics and continuous-evaluation sections",
      10,
      [
        ["faithfulness", "STRONG", 0.9],
        ["implementation", "STRONG", 0.88],
        ["evaluation-data", "PARTIAL", 0.82],
      ],
      {
        source: "LangChain Blog",
        uniqueValue: ["continuous evaluation workflow"],
      },
    ),
    resource(
      "article-retrieval-metrics",
      "article",
      "Evaluation Metrics for Search and Recommendation Systems",
      "https://weaviate.io/blog/retrieval-evaluation-metrics",
      "Choose the retrieval metrics you will use",
      7,
      [["retrieval", "STRONG", 0.95]],
      {
        source: "Weaviate Blog",
        actionKind: "DECIDE",
        uniqueValue: ["concise traditional retrieval-metrics reference"],
      },
    ),
    resource(
      "article-rag-eval-overview",
      "article",
      "An Overview on RAG Evaluation",
      "https://weaviate.io/blog/rag-evaluation",
      "Skim the metric map",
      12,
      [
        ["retrieval", "STRONG", 0.88],
        ["faithfulness", "STRONG", 0.88],
        ["evaluation-data", "PARTIAL", 0.78],
      ],
      {
        source: "Weaviate Blog",
        uniqueValue: ["indexing, retrieval, and generation metric map"],
      },
    ),
    resource(
      "article-ragas-quickstart",
      "article",
      "Evaluate a Simple RAG with Ragas",
      "https://docs.ragas.io/en/stable/getstarted/rag_eval/",
      "Run the official quickstart once",
      12,
      [
        ["implementation", "STRONG", 0.94],
        ["evaluation-data", "PARTIAL", 0.84],
      ],
      {
        source: "Ragas Documentation",
        actionKind: "DO",
        uniqueValue: ["short official quickstart"],
      },
    ),
  ],
};
