import { db, researchPapersTable } from "@workspace/db";
import { openai } from "@workspace/integrations-openai-ai-server";
import { recallUserContext } from "../memory";
import { retrieveEvidence } from "./pipeline";

export type GroundedChatStatus =
  "SUPPORTED" | "PARTIALLY_SUPPORTED" | "INSUFFICIENT_EVIDENCE";

type ChatIntention = {
  id: string;
  title: string;
  purpose: string;
  criteria: Array<{ id: string; description: string; status?: string }>;
};

type ChatMessage = { role: "user" | "assistant"; content: string };
type ChatResource = {
  id: string;
  title: string;
  url?: string;
  action?: string;
  recommendedPart?: string;
  minutes?: number;
  savedEvidence?: Array<{
    criterion: string;
    evidence: string;
    coverage?: string;
  }>;
};

type DraftAnswer = {
  answer?: string;
  cited_chunk_keys?: string[];
  suggested_questions?: string[];
};

type Verification = {
  status?: "SUPPORTED" | "PARTIALLY_SUPPORTED" | "UNSUPPORTED";
  reason?: string;
  supported_chunk_keys?: string[];
  corrected_answer?: string;
};

function parseJson<T>(text: string): T {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) throw new Error("The model did not return structured JSON");
  return JSON.parse(match[0]) as T;
}

async function complete<T>(prompt: string) {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await openai.chat.completions.create({
        model: "gpt-5-nano",
        response_format: { type: "json_object" },
        reasoning_effort: "minimal",
        verbosity: "low",
        max_completion_tokens: attempt === 0 ? 2400 : 4000,
        messages: [
          {
            role: "user",
            content:
              attempt === 0
                ? prompt
                : `${prompt}\n\nYour previous response was empty or invalid. Return one complete JSON object only.`,
          },
        ],
      });
      const content = response.choices[0]?.message?.content?.trim();
      if (!content) throw new Error("The model returned an empty response");
      return parseJson<T>(content);
    } catch (error) {
      lastError = error;
    }
  }
  throw new Error("A grounded answer could not be completed right now", {
    cause: lastError,
  });
}

function settleWithin<T>(
  promise: Promise<T>,
  milliseconds: number,
  fallback: T,
) {
  return Promise.race([
    promise.catch(() => fallback),
    new Promise<T>((resolve) =>
      setTimeout(() => resolve(fallback), milliseconds),
    ),
  ]);
}

const fallbackQuestions = [
  "What does my collection support most strongly?",
  "What is still missing from this intention?",
  "Which saved source should I use next?",
];

export async function answerGroundedQuestion(input: {
  question: string;
  intention?: ChatIntention;
  resource?: ChatResource;
  userId?: string;
  history?: ChatMessage[];
}) {
  const retrievalQuery = [
    input.question,
    input.intention?.title,
    input.intention?.purpose,
    input.intention?.criteria.map((item) => item.description).join(" "),
    input.resource?.title,
    input.resource?.action,
    input.resource?.recommendedPart,
  ]
    .filter(Boolean)
    .join("\n");
  const papers = await db.select().from(researchPapersTable);
  const selectedPaper = input.resource
    ? papers.find(
        (paper) =>
          (input.resource?.url &&
            paper.sourceUrl &&
            sameSource(input.resource.url, paper.sourceUrl)) ||
          normalizeTitle(paper.title) === normalizeTitle(input.resource!.title),
      )
    : undefined;
  const canUseSavedEvidenceDirectly = Boolean(
    input.resource && !selectedPaper && input.resource.savedEvidence?.length,
  );
  const [chunks, memories] = await Promise.all([
    canUseSavedEvidenceDirectly
      ? Promise.resolve([])
      : retrieveEvidence(
          retrievalQuery,
          input.resource ? { paperId: selectedPaper?.id ?? -1 } : {},
          8,
        ),
    input.userId
      ? settleWithin(
          recallUserContext({
            userId: input.userId,
            query: retrievalQuery.slice(0, 1000),
            intentionId: input.intention?.id,
            topK: 3,
          }),
          800,
          [],
        )
      : Promise.resolve([]),
  ]);

  const paperById = new Map(papers.map((paper) => [paper.id, paper]));
  const eligible = chunks.filter(
    (chunk) => chunk.score >= 0.2 && paperById.has(chunk.paperId),
  );
  const rememberedContext = memories
    .map((memory) => memory.memory.trim())
    .filter(Boolean)
    .slice(0, 5);

  if (!eligible.length && input.resource?.savedEvidence?.length) {
    return answerFromSavedResourceEvidence(input, rememberedContext);
  }

  if (!eligible.length) {
    return {
      status: "INSUFFICIENT_EVIDENCE" as const,
      answer: input.resource
        ? "This resource doesn't have processed readable content yet. Add its text, transcript, README, or PDF—or wait for processing to finish—then ask again."
        : "I couldn't find a saved passage that supports an answer yet. Add or finish processing a relevant paper, then ask again.",
      citations: [],
      rememberedContext,
      suggestedQuestions: fallbackQuestions,
      verificationReason:
        "No sufficiently relevant persisted chunks were found.",
    };
  }

  const evidence = eligible
    .map((chunk) => {
      const paper = paperById.get(chunk.paperId)!;
      return `[${chunk.chunkKey}] PAPER: ${paper.title}\nSECTION: ${chunk.section}\nPAGE: ${chunk.page ?? "unknown"}\nPASSAGE: ${chunk.text}`;
    })
    .join("\n\n");
  const intention = input.intention
    ? JSON.stringify(input.intention)
    : "No intention was selected.";
  const selectedResource = input.resource
    ? JSON.stringify(input.resource)
    : "No individual source was selected; answer across the collection.";
  const history = (input.history ?? [])
    .slice(-6)
    .map((message) => `${message.role.toUpperCase()}: ${message.content}`)
    .join("\n");

  const draft =
    await complete<DraftAnswer>(`You answer questions about a user's saved research collection. Use ONLY the supplied evidence passages for factual claims. Personal progress may help interpret the question, but it is not research evidence.

Return JSON: {"answer":"", "cited_chunk_keys":[], "suggested_questions":[]}

Rules:
- Answer the question directly in plain consumer language.
- Preserve qualifications and conditions from the passages.
- Put citations only in cited_chunk_keys; cite every consequential claim.
- Never mention RAG, retrieval scores, prompts, embeddings, or internal evaluation.
- If the evidence cannot answer the question, answer exactly: "I couldn't find enough support in your saved sources to answer that yet."
- Suggest at most 3 short follow-up questions that the same collection could answer.

QUESTION: ${input.question}
INTENTION: ${intention}
SELECTED READING: ${selectedResource}
RECENT CONVERSATION:\n${history || "None"}
RECORDED PROGRESS:\n${rememberedContext.join("\n") || "None"}

SAVED EVIDENCE:\n${evidence.slice(0, 60000)}`);

  const allowedKeys = new Set(eligible.map((chunk) => chunk.chunkKey));
  const citedKeys = [...new Set(draft.cited_chunk_keys ?? [])].filter((key) =>
    allowedKeys.has(key),
  );
  if (!draft.answer?.trim() || !citedKeys.length) {
    return {
      status: "INSUFFICIENT_EVIDENCE" as const,
      answer:
        "I couldn't find enough support in your saved sources to answer that yet.",
      citations: [],
      rememberedContext,
      suggestedQuestions: fallbackQuestions,
      verificationReason:
        "The drafted answer did not cite a valid saved passage.",
    };
  }

  const citedEvidence = eligible.filter((chunk) =>
    citedKeys.includes(chunk.chunkKey),
  );
  const verification =
    await complete<Verification>(`You are the Citation Prosecutor. Determine whether every consequential statement in the answer is established by the cited passages—not merely topically related.

Return JSON: {"status":"SUPPORTED|PARTIALLY_SUPPORTED|UNSUPPORTED", "reason":"", "supported_chunk_keys":[], "corrected_answer":""}
Use only supplied passages. Check conditions, scope, datasets, metrics, and qualifications. UNSUPPORTED means the central answer is not established. PARTIALLY_SUPPORTED means a useful, narrower answer is established but some wording overreaches.
For PARTIALLY_SUPPORTED, corrected_answer is required and must remove every unsupported detail while still answering the question. For SUPPORTED, corrected_answer may be empty.

QUESTION: ${input.question}
ANSWER: ${draft.answer}
CITED PASSAGES:\n${citedEvidence
      .map(
        (chunk) =>
          `[${chunk.chunkKey}] ${chunk.section}, page ${chunk.page ?? "unknown"}\n${chunk.text}`,
      )
      .join("\n\n")}`);

  const verifiedKeys = new Set(
    (verification.supported_chunk_keys ?? []).filter((key) =>
      citedKeys.includes(key),
    ),
  );
  const verifiedChunks = citedEvidence.filter((chunk) =>
    verifiedKeys.has(chunk.chunkKey),
  );
  if (
    (verification.status !== "SUPPORTED" &&
      verification.status !== "PARTIALLY_SUPPORTED") ||
    !verifiedChunks.length
  ) {
    return {
      status: "INSUFFICIENT_EVIDENCE" as const,
      answer:
        "I couldn't find enough support in your saved sources to answer that yet.",
      citations: [],
      rememberedContext,
      suggestedQuestions: fallbackQuestions,
      verificationReason:
        verification.reason ||
        "The cited passages did not establish the answer.",
    };
  }

  const verifiedAnswer =
    verification.status === "PARTIALLY_SUPPORTED"
      ? verification.corrected_answer?.trim()
      : draft.answer.trim();
  if (!verifiedAnswer) {
    return {
      status: "INSUFFICIENT_EVIDENCE" as const,
      answer:
        "I couldn't find enough support in your saved sources to answer that yet.",
      citations: [],
      rememberedContext,
      suggestedQuestions: fallbackQuestions,
      verificationReason:
        "The partially supported draft could not be narrowed to verified wording.",
    };
  }

  return {
    status: (verification.status === "PARTIALLY_SUPPORTED"
      ? "PARTIALLY_SUPPORTED"
      : "SUPPORTED") as GroundedChatStatus,
    answer: verifiedAnswer,
    citations: verifiedChunks.map((chunk) => {
      const paper = paperById.get(chunk.paperId)!;
      return {
        chunkId: chunk.id,
        chunkKey: chunk.chunkKey,
        paperId: chunk.paperId,
        paperTitle: paper.title,
        sourceUrl: paper.sourceUrl,
        section: chunk.section,
        page: chunk.page,
        excerpt: chunk.text.slice(0, 700),
      };
    }),
    rememberedContext,
    suggestedQuestions: (draft.suggested_questions ?? [])
      .filter((question) => typeof question === "string" && question.trim())
      .slice(0, 3),
    verificationReason: verification.reason ?? "Citations verified.",
  };
}

async function answerFromSavedResourceEvidence(
  input: {
    question: string;
    intention?: ChatIntention;
    resource?: ChatResource;
    history?: ChatMessage[];
  },
  rememberedContext: string[],
) {
  const resource = input.resource!;
  const savedEvidence = (resource.savedEvidence ?? []).slice(0, 20);
  const evidence = savedEvidence
    .map(
      (item, index) =>
        `[saved-${index + 1}] CRITERION: ${item.criterion}\nCOVERAGE: ${item.coverage ?? "unknown"}\nSAVED EVIDENCE: ${item.evidence}`,
    )
    .join("\n\n");
  const history = (input.history ?? [])
    .slice(-6)
    .map((message) => `${message.role.toUpperCase()}: ${message.content}`)
    .join("\n");

  const draft =
    await complete<DraftAnswer>(`Answer a question about one saved resource. The resource's extracted evidence summary is supplied below. Use ONLY that summary for factual claims.

Return JSON: {"answer":"", "cited_chunk_keys":[], "suggested_questions":[]}

Rules:
- Answer directly in plain consumer language.
- Do not imply that a summary contains details it does not contain.
- Cite every consequential claim using saved-1, saved-2, and so on.
- Never mention RAG, retrieval scores, prompts, embeddings, or internal evaluation.
- If the summary cannot answer the question, answer exactly: "I couldn't find enough support in this saved resource to answer that yet."
- Suggest at most 3 short follow-up questions this evidence could answer.

QUESTION: ${input.question}
INTENTION: ${JSON.stringify(input.intention ?? {})}
SELECTED RESOURCE: ${JSON.stringify({ title: resource.title, url: resource.url, action: resource.action, recommendedPart: resource.recommendedPart })}
RECENT CONVERSATION:\n${history || "None"}
RECORDED PROGRESS:\n${rememberedContext.join("\n") || "None"}

SAVED RESOURCE EVIDENCE:\n${evidence.slice(0, 50000)}`);

  const allowedKeys = new Set(
    savedEvidence.map((_, index) => `saved-${index + 1}`),
  );
  const citedKeys = [...new Set(draft.cited_chunk_keys ?? [])].filter((key) =>
    allowedKeys.has(key),
  );
  if (!draft.answer?.trim() || !citedKeys.length) {
    return insufficientSavedResourceAnswer(rememberedContext);
  }

  const citedEvidence = citedKeys
    .map((key) => ({ key, item: savedEvidence[Number(key.slice(6)) - 1] }))
    .filter((entry) => entry.item);
  const verification =
    await complete<Verification>(`You are the Citation Prosecutor. Check whether every consequential statement in the answer is established by the cited saved-resource summaries.

Return JSON: {"status":"SUPPORTED|PARTIALLY_SUPPORTED|UNSUPPORTED", "reason":"", "supported_chunk_keys":[], "corrected_answer":""}
Treat these as summaries rather than verbatim source passages. Reject details, certainty, or scope not present in them.
For PARTIALLY_SUPPORTED, corrected_answer is required and must remove every unsupported detail while still answering the question. For SUPPORTED, corrected_answer may be empty.

QUESTION: ${input.question}
ANSWER: ${draft.answer}
CITED SUMMARIES:\n${citedEvidence
      .map(
        ({ key, item }) =>
          `[${key}] CRITERION: ${item.criterion}\nCOVERAGE: ${item.coverage ?? "unknown"}\n${item.evidence}`,
      )
      .join("\n\n")}`);

  const verifiedKeys = new Set(
    (verification.supported_chunk_keys ?? []).filter((key) =>
      citedKeys.includes(key),
    ),
  );
  const verifiedEvidence = citedEvidence.filter(({ key }) =>
    verifiedKeys.has(key),
  );
  if (
    (verification.status !== "SUPPORTED" &&
      verification.status !== "PARTIALLY_SUPPORTED") ||
    !verifiedEvidence.length
  ) {
    return insufficientSavedResourceAnswer(
      rememberedContext,
      verification.reason,
    );
  }

  const verifiedAnswer =
    verification.status === "PARTIALLY_SUPPORTED"
      ? verification.corrected_answer?.trim()
      : draft.answer.trim();
  if (!verifiedAnswer) {
    return insufficientSavedResourceAnswer(
      rememberedContext,
      "The partially supported draft could not be narrowed to verified wording.",
    );
  }

  return {
    status: "PARTIALLY_SUPPORTED" as const,
    answer: verifiedAnswer,
    citations: verifiedEvidence.map(({ key, item }, index) => ({
      chunkId: -(index + 1),
      chunkKey: key,
      paperId: -1,
      paperTitle: resource.title,
      sourceUrl: resource.url,
      section: "Saved resource evidence",
      page: null,
      excerpt: item.evidence.slice(0, 700),
    })),
    rememberedContext,
    suggestedQuestions: (draft.suggested_questions ?? [])
      .filter((question) => typeof question === "string" && question.trim())
      .slice(0, 3),
    verificationReason:
      verification.reason ?? "The saved resource summary supports this answer.",
  };
}

function insufficientSavedResourceAnswer(
  rememberedContext: string[],
  reason = "The saved resource summary did not establish an answer.",
) {
  return {
    status: "INSUFFICIENT_EVIDENCE" as const,
    answer:
      "I couldn't find enough support in this saved resource to answer that yet.",
    citations: [],
    rememberedContext,
    suggestedQuestions: fallbackQuestions,
    verificationReason: reason,
  };
}

function normalizeTitle(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function sameSource(left: string, right: string) {
  const sourceKey = (value: string) => {
    try {
      const url = new URL(value);
      const arxiv = url.pathname.match(/(?:abs|pdf)\/([^/]+?)(?:\.pdf)?$/);
      if (url.hostname.endsWith("arxiv.org") && arxiv)
        return `arxiv:${arxiv[1]}`;
      return `${url.hostname.replace(/^www\./, "")}${url.pathname.replace(/\.pdf$/, "").replace(/\/$/, "")}`;
    } catch {
      return value;
    }
  };
  return sourceKey(left) === sourceKey(right);
}
