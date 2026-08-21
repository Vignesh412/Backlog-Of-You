import type { ResearchPaper, ResearchState } from "./types";

function paper(
  value: Pick<
    ResearchPaper,
    | "id"
    | "title"
    | "authors"
    | "year"
    | "sourceUrl"
    | "priority"
    | "estimatedMinutes"
    | "themes"
    | "whyNow"
    | "uniqueValue"
  > & { reasonSaved: string },
): ResearchPaper {
  return {
    ...value,
    dateSaved: new Date().toISOString(),
    recommendedSections: [],
    missingInformation: ["Upload the PDF for passage-level analysis"],
    labels: ["real source", "not yet analyzed"],
    chunks: [],
    claims: [],
  };
}

export const initialResearchState: ResearchState = {
  settings: {
    focus: "Evaluation of retrieval-augmented generation systems",
    question:
      "How can I distinguish retrieval failures from generation failures and test both reliably?",
  },
  papers: [
    paper({
      id: "ragas",
      title: "RAGAS: Automated Evaluation of Retrieval Augmented Generation",
      authors: [
        "Shahul Es",
        "Jithin James",
        "Luis Espinosa-Anke",
        "Steven Schockaert",
      ],
      year: 2024,
      sourceUrl: "https://arxiv.org/abs/2309.15217",
      priority: "READ",
      estimatedMinutes: 18,
      themes: ["RAG evaluation", "faithfulness", "retrieval"],
      reasonSaved: "Understand reference-free evaluation metrics.",
      whyNow:
        "Introduces metrics for evaluating retrieval and generation without requiring human reference answers.",
      uniqueValue: ["reference-free evaluation"],
    }),
    paper({
      id: "ares",
      title:
        "ARES: An Automated Evaluation Framework for Retrieval-Augmented Generation Systems",
      authors: [
        "Jon Saad-Falcon",
        "Omar Khattab",
        "Christopher Potts",
        "Matei Zaharia",
      ],
      year: 2024,
      sourceUrl: "https://aclanthology.org/2024.naacl-long.20/",
      priority: "READ",
      estimatedMinutes: 22,
      themes: ["RAG evaluation", "synthetic data", "LLM judges"],
      reasonSaved:
        "Compare automated judges with a small labelled validation set.",
      whyNow:
        "Provides a contrasting evaluation design using synthetic examples, lightweight judges, and prediction-powered inference.",
      uniqueValue: [
        "prediction-powered inference",
        "small human-labelled validation set",
      ],
    }),
    paper({
      id: "ragchecker",
      title:
        "RAGChecker: A Fine-grained Framework for Diagnosing Retrieval-Augmented Generation",
      authors: [
        "Dongyu Ru",
        "Lin Qiu",
        "Xiangkun Hu",
        "Tianhang Zhang",
        "Peng Shi",
      ],
      year: 2024,
      sourceUrl: "https://arxiv.org/abs/2408.08067",
      priority: "READ",
      estimatedMinutes: 20,
      themes: ["RAG evaluation", "claim-level diagnosis", "retrieval"],
      reasonSaved: "Separate retriever failures from generator failures.",
      whyNow:
        "Adds claim-level diagnostic metrics for the retriever and generator instead of returning only one overall score.",
      uniqueValue: ["fine-grained retriever and generator diagnosis"],
    }),
    paper({
      id: "original-rag",
      title: "Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks",
      authors: [
        "Patrick Lewis",
        "Ethan Perez",
        "Aleksandra Piktus",
        "Fabio Petroni",
        "Vladimir Karpukhin",
      ],
      year: 2020,
      sourceUrl: "https://arxiv.org/abs/2005.11401",
      priority: "SKIM",
      estimatedMinutes: 20,
      themes: ["RAG", "retrieval", "generation"],
      reasonSaved:
        "Understand the original RAG architecture and evaluation setup.",
      whyNow:
        "Provides the architectural foundation needed to reason about which component an evaluation metric is measuring.",
      uniqueValue: ["foundational RAG formulation"],
    }),
    paper({
      id: "lost-middle",
      title: "Lost in the Middle: How Language Models Use Long Contexts",
      authors: [
        "Nelson F. Liu",
        "Kevin Lin",
        "John Hewitt",
        "Ashwin Paranjape",
        "Michele Bevilacqua",
      ],
      year: 2024,
      sourceUrl: "https://aclanthology.org/2024.tacl-1.9/",
      priority: "SKIM",
      estimatedMinutes: 14,
      themes: ["long context", "evidence position", "evaluation design"],
      reasonSaved: "Include evidence-position sensitivity in the test dataset.",
      whyNow:
        "Shows why evaluation sets should vary where relevant information appears in the supplied context.",
      uniqueValue: ["position-dependent evidence use"],
    }),
  ],
  archivedIds: [],
  completedSectionIds: [],
  activity: [],
};

export const demoPapers = initialResearchState.papers;
export const demoResearchActivity: ResearchState["activity"] = [];
