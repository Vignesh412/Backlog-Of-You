import type {
  ClosureAction,
  CompletionCriterion,
  Intention,
  IntentionResource,
} from "./types";

export function resourceCanCompleteCriterion(
  resource: IntentionResource,
  criterion: CompletionCriterion,
) {
  const kind = criterion.kind ?? "KNOW";
  if (kind === "KNOW") return true;
  if (kind === "DO") return resource.actionKind === "DO";
  if (kind === "BUILD") return resource.actionKind === "BUILD";
  return resource.actionKind === "DECIDE";
}

// Select the smallest set of unfinished actions whose saved-source support
// addresses every part the user has not yet completed.
export function minimumClosurePath(
  intention: Intention,
  resources: IntentionResource[],
  budget = Infinity,
) {
  const missing = new Set(
    intention.criteria
      .filter((c) => c.status === "MISSING" || c.status === "PARTIALLY_COVERED")
      .map((c) => c.id),
  );
  const remaining = resources.filter(
    (resource) => resource.intentionId === intention.id && !resource.consumed,
  );
  const selected: ClosureAction[] = [];
  let minutes = 0;
  while (missing.size) {
    const candidates = remaining
      .filter(
        (resource) =>
          !selected.some((action) => action.resource.id === resource.id),
      )
      .map((resource) => {
        const useful = resource.contributions.filter((c) => {
          const criterion = intention.criteria.find(
            (item) => item.id === c.criterionId,
          );
          return (
            missing.has(c.criterionId) &&
            c.coverage !== "WEAK" &&
            !!criterion &&
            resourceCanCompleteCriterion(resource, criterion)
          );
        });
        const confidence = useful.reduce(
          (sum, contribution) => sum + contribution.confidence,
          0,
        );
        return {
          resource,
          criteriaCovered: useful.map((c) => c.criterionId),
          score: useful.length
            ? confidence / Math.max(1, resource.minimumMinutes)
            : 0,
        };
      })
      .filter(
        (candidate) =>
          candidate.score > 0 &&
          minutes + candidate.resource.minimumMinutes <= budget,
      )
      .sort(
        (a, b) =>
          b.score - a.score ||
          a.resource.minimumMinutes - b.resource.minimumMinutes,
      );
    if (!candidates[0]) break;
    selected.push(candidates[0]);
    minutes += candidates[0].resource.minimumMinutes;
    candidates[0].criteriaCovered.forEach((id) => missing.delete(id));
  }
  return {
    actions: selected,
    minutes,
    uncoveredCriteria: [...missing],
    canClose: missing.size === 0,
  };
}

export function safeToSkip(
  intention: Intention,
  resources: IntentionResource[],
  chosen: ClosureAction[],
) {
  const chosenCoverage = new Set(
    chosen.flatMap((action) => action.criteriaCovered),
  );
  return resources.filter(
    (resource) =>
      resource.intentionId === intention.id &&
      !chosen.some((action) => action.resource.id === resource.id) &&
      resource.contributions.every(
        (contribution) =>
          chosenCoverage.has(contribution.criterionId) ||
          intention.criteria.find((c) => c.id === contribution.criterionId)
            ?.status === "COVERED",
      ),
  );
}
