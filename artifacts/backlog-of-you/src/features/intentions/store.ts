import { useEffect, useState } from "react";
import { initialIntentionState } from "./demo-data";
import type { CompletionCriterion, Intention, IntentionState } from "./types";
import { resourceCanCompleteCriterion } from "./optimizer";

const KEY = "backlog-intentions-v8";
const LEGACY_KEYS = [
  "backlog-intentions-v7",
  "backlog-intentions-v6",
  "backlog-intentions-v5",
  "backlog-intentions-v4",
  "backlog-intentions-v3",
  "backlog-intentions-v2",
  "backlog-intentions-v1",
];
const OLD_SEEDED_RESOURCE_IDS = new Set([
  "paper-ragas",
  "paper-ares",
  "paper-ragchecker",
  "paper-rag",
  "paper-lost-middle",
  "repo-ragas",
  "repo-ares",
  "repo-ragchecker",
  "repo-deepeval",
  "docs-deepeval",
  "dataset-beir",
  "dataset-kilt",
  "video-rag-overview",
  "video-open-rag-eval",
  "video-ragas-workshop",
  "video-rag-metrics",
  "article-pinecone-ragas",
  "article-langsmith-ragas",
  "article-retrieval-metrics",
  "article-rag-eval-overview",
  "article-ragas-quickstart",
]);
const SEED_INTENTION_ID = initialIntentionState.intentions[0].id;
const SEEDED_RESOURCE_IDS = new Set(
  initialIntentionState.resources.map((resource) => resource.id),
);
const DUMMY_INTENTION_IDS = new Set(["langgraph", "old-kubernetes"]);
const DUMMY_RESOURCE_IDS = new Set([
  "video-retrieval",
  "article-chunking",
  "video-faithfulness",
  "paper-faithfulness",
  "repo-eval",
  "article-recall",
  "video-metrics",
  "repo-complex",
  "paper-incomplete",
  "article-irrelevant",
]);
const load = (): IntentionState => {
  try {
    const current = localStorage.getItem(KEY);
    const saved =
      current ??
      LEGACY_KEYS.map((key) => localStorage.getItem(key)).find(Boolean);
    if (!saved) return initialIntentionState;
    const parsed = JSON.parse(saved) as IntentionState;
    const savedSeedIntention = current
      ? parsed.intentions.find((item) => item.id === SEED_INTENTION_ID)
      : undefined;
    const savedSeedResources = new Map(
      current
        ? parsed.resources
            .filter((item) => SEEDED_RESOURCE_IDS.has(item.id))
            .map((item) => [item.id, item])
        : [],
    );
    const seededIntentions = initialIntentionState.intentions.map((item) =>
      item.id === SEED_INTENTION_ID && savedSeedIntention
        ? {
            ...item,
            title: savedSeedIntention.title,
            inferredPurpose: savedSeedIntention.inferredPurpose,
            status: savedSeedIntention.status,
            closedAt: savedSeedIntention.closedAt,
            criteria: item.criteria.map((criterion) => {
              const savedCriterion = savedSeedIntention.criteria.find(
                (savedItem) => savedItem.id === criterion.id,
              );
              return savedCriterion
                ? {
                    ...criterion,
                    status: savedCriterion.status,
                    userApproved: savedCriterion.userApproved,
                    completionNote: savedCriterion.completionNote,
                  }
                : criterion;
            }),
          }
        : item,
    );
    const seededResources = initialIntentionState.resources.map((item) => ({
      ...item,
      consumed: savedSeedResources.get(item.id)?.consumed ?? item.consumed,
    }));
    const intentions = parsed.intentions.filter(
      (item) =>
        !item.demo &&
        item.id !== SEED_INTENTION_ID &&
        item.id !== "rag-evaluation" &&
        !DUMMY_INTENTION_IDS.has(item.id),
    );
    const intentionIds = new Set(intentions.map((item) => item.id));
    const resources = parsed.resources.filter(
      (item) =>
        !item.demo &&
        !SEEDED_RESOURCE_IDS.has(item.id) &&
        !OLD_SEEDED_RESOURCE_IDS.has(item.id) &&
        !DUMMY_RESOURCE_IDS.has(item.id) &&
        (!item.intentionId || intentionIds.has(item.intentionId)),
    );
    return {
      intentions: [...seededIntentions, ...intentions],
      resources: [...seededResources, ...resources],
    };
  } catch {
    return initialIntentionState;
  }
};

export function useIntentionState() {
  const [state, setState] = useState<IntentionState>(load);
  useEffect(() => localStorage.setItem(KEY, JSON.stringify(state)), [state]);
  const updateIntention = (id: string, update: Partial<Intention>) =>
    setState((current) => ({
      ...current,
      intentions: current.intentions.map((intention) =>
        intention.id === id ? { ...intention, ...update } : intention,
      ),
    }));
  return {
    state,
    updateIntention,
    createIntention: (title: string) =>
      setState((current) => ({
        ...current,
        intentions: [
          {
            id: `intention-${Date.now()}`,
            title,
            inferredPurpose: title,
            confidence: "CONFIDENT",
            status: "ACTIVE",
            createdAt: new Date().toISOString(),
            criteria: [],
          },
          ...current.intentions,
        ],
      })),
    closeIntention: (id: string, abandoned = false) =>
      updateIntention(id, {
        status: abandoned ? "ABANDONED" : "COMPLETED",
        closedAt: new Date().toISOString(),
      }),
    reopenIntention: (id: string) =>
      setState((current) => ({
        intentions: current.intentions.map((intention) =>
          intention.id === id
            ? {
                ...intention,
                status: "ACTIVE",
                closedAt: undefined,
                criteria: intention.criteria.map((criterion) => ({
                  ...criterion,
                  status:
                    criterion.status === "COVERED"
                      ? "PARTIALLY_COVERED"
                      : criterion.status,
                  userApproved: false,
                })),
              }
            : intention,
        ),
        resources: current.resources.map((resource) =>
          resource.intentionId === id
            ? { ...resource, consumed: false }
            : resource,
        ),
      })),
    moveResource: (resourceId: string, intentionId: string | null) =>
      setState((current) => ({
        ...current,
        resources: current.resources.map((resource) =>
          resource.id === resourceId
            ? {
                ...resource,
                intentionId,
                assignmentConfidence: intentionId ? "CONFIDENT" : "UNCLEAR",
              }
            : resource,
        ),
      })),
    updateCriterion: (intentionId: string, criterion: CompletionCriterion) =>
      setState((current) => ({
        ...current,
        intentions: current.intentions.map((intention) =>
          intention.id === intentionId
            ? {
                ...intention,
                criteria: intention.criteria.map((item) =>
                  item.id === criterion.id ? criterion : item,
                ),
              }
            : intention,
        ),
      })),
    completeAction: (
      intentionId: string,
      resourceId: string,
      completionNote?: string,
    ) =>
      setState((current) => {
        const resource = current.resources.find(
          (item) => item.id === resourceId,
        );
        if (!resource) return current;
        const helpedCriteria = new Set(
          resource.contributions
            .filter((contribution) => {
              const criterion = current.intentions
                .find((item) => item.id === intentionId)
                ?.criteria.find((item) => item.id === contribution.criterionId);
              return (
                contribution.coverage !== "WEAK" &&
                !!criterion &&
                resourceCanCompleteCriterion(resource, criterion)
              );
            })
            .map((contribution) => contribution.criterionId),
        );
        return {
          resources: current.resources.map((item) =>
            item.id === resourceId ? { ...item, consumed: true } : item,
          ),
          intentions: current.intentions.map((intention) =>
            intention.id === intentionId
              ? {
                  ...intention,
                  criteria: intention.criteria.map((criterion) =>
                    helpedCriteria.has(criterion.id)
                      ? {
                          ...criterion,
                          status: "COVERED",
                          userApproved: true,
                          completionNote:
                            completionNote?.trim() || criterion.completionNote,
                        }
                      : criterion,
                  ),
                }
              : intention,
          ),
        };
      }),
    mergeIntentions: (sourceId: string, targetId: string) =>
      setState((current) => ({
        intentions: current.intentions
          .filter((item) => item.id !== sourceId)
          .map((item) =>
            item.id === targetId
              ? {
                  ...item,
                  criteria: [
                    ...item.criteria,
                    ...(current.intentions
                      .find((source) => source.id === sourceId)
                      ?.criteria.filter(
                        (c) =>
                          !item.criteria.some(
                            (existing) =>
                              existing.description === c.description,
                          ),
                      ) ?? []),
                  ],
                }
              : item,
          ),
        resources: current.resources.map((resource) =>
          resource.intentionId === sourceId
            ? { ...resource, intentionId: targetId }
            : resource,
        ),
      })),
  };
}
