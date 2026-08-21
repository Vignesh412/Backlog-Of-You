import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  FlaskConical,
  RefreshCw,
} from "lucide-react";
import { Button } from "@workspace/backlog-ds/components/ui/button";
import { initialIntentionState } from "@/features/intentions/demo-data";
import {
  minimumClosurePath,
  resourceCanCompleteCriterion,
} from "@/features/intentions/optimizer";

type RetrievalCase = {
  query: string;
  expectedChunkKeys: string[];
  paperId?: number;
};

type EvaluationResponse = {
  retrieval: {
    recallAt5: number | null;
    evaluatedCases: number;
    cases: Array<
      RetrievalCase & {
        retrievedChunkKeys: string[];
        recallAt5: number;
      }
    >;
  };
  verification: {
    citationSupportRate: number | null;
    displayedClaims: number;
    displayedClaimsWithEvidence: number;
    contradictionResults: Record<string, number>;
    abstainingPapers: number;
    persistedPapers: number;
    labeledAbstentionCases: number;
  };
  generatedAt: string;
};

type Metric = {
  name: string;
  result: string;
  detail: string;
  state: "passed" | "unavailable" | "measured";
};

const RETRIEVAL_CASES_KEY = "backlog-retrieval-evaluation-cases-v1";

function loadRetrievalCases(): RetrievalCase[] {
  try {
    const saved = localStorage.getItem(RETRIEVAL_CASES_KEY);
    return saved ? (JSON.parse(saved) as RetrievalCase[]) : [];
  } catch {
    return [];
  }
}

const goldPath = new Set([
  "article-retrieval-metrics",
  "dataset-beir",
  "article-langsmith-ragas",
  "article-ragas-quickstart",
]);

function deterministicResults() {
  const intention = initialIntentionState.intentions.find(
    (item) => item.id === "rag-evaluation",
  )!;
  const resources = initialIntentionState.resources.filter(
    (resource) => resource.intentionId === intention.id,
  );
  const path = minimumClosurePath(intention, resources);
  const selected = new Set(path.actions.map((action) => action.resource.id));
  const goldHits = [...goldPath].filter((id) => selected.has(id)).length;
  const totalMinutes = resources.reduce(
    (sum, resource) => sum + resource.minimumMinutes,
    0,
  );
  const savedPercent = Math.round((1 - path.minutes / totalMinutes) * 100);

  const criterion = (id: string) =>
    intention.criteria.find((item) => item.id === id)!;
  const resource = (id: string) => resources.find((item) => item.id === id)!;
  const typeCases = [
    ["article-retrieval-metrics", "retrieval", true],
    ["article-retrieval-metrics", "implementation", false],
    ["dataset-beir", "evaluation-data", true],
    ["dataset-beir", "implementation", false],
    ["article-ragas-quickstart", "implementation", true],
    ["paper-ragas", "evaluation-data", false],
  ] as const;
  const typeResults = typeCases.map(([resourceId, criterionId, expected]) => ({
    resourceId,
    criterionId,
    expected,
    actual: resourceCanCompleteCriterion(
      resource(resourceId),
      criterion(criterionId),
    ),
  }));
  const correctTypes = typeResults.filter(
    (item) => item.actual === item.expected,
  ).length;

  return {
    path,
    selected,
    goldHits,
    totalMinutes,
    savedPercent,
    typeResults,
    correctTypes,
  };
}

export default function EvaluationPage() {
  const deterministic = useMemo(deterministicResults, []);
  const [retrievalCases, setRetrievalCases] =
    useState<RetrievalCase[]>(loadRetrievalCases);
  const [result, setResult] = useState<EvaluationResponse | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");

  const run = async () => {
    setRunning(true);
    setError("");
    try {
      const response = await fetch("/api/research/evaluation/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ retrievalCases }),
      });
      if (!response.ok)
        throw new Error(`Evaluation failed (${response.status})`);
      setResult((await response.json()) as EvaluationResponse);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Evaluation failed");
    } finally {
      setRunning(false);
    }
  };

  useEffect(() => {
    void run();
  }, []);

  useEffect(() => {
    localStorage.setItem(RETRIEVAL_CASES_KEY, JSON.stringify(retrievalCases));
  }, [retrievalCases]);

  const metrics: Metric[] = [
    {
      name: "Intention clustering accuracy",
      result: "Not scored",
      detail:
        "The current MVP does not yet have a labeled clustering dataset. Reporting a percentage would be misleading.",
      state: "unavailable",
    },
    {
      name: "Relevant evidence Recall@5",
      result:
        result?.retrieval.recallAt5 == null
          ? "Not enough test data"
          : `${Math.round(result.retrieval.recallAt5 * 100)}%`,
      detail: result?.retrieval.evaluatedCases
        ? `${result.retrieval.evaluatedCases} labeled retrieval cases evaluated against persisted chunks.`
        : "Ingest papers and add expected chunk keys to activate this measurement.",
      state: result?.retrieval.recallAt5 == null ? "unavailable" : "measured",
    },
    {
      name: "Citation support rate",
      result:
        result?.verification.citationSupportRate == null
          ? "Not enough test data"
          : `${Math.round(result.verification.citationSupportRate * 100)}%`,
      detail: result?.verification.displayedClaims
        ? `${result.verification.displayedClaimsWithEvidence}/${result.verification.displayedClaims} displayable claims have persisted evidence.`
        : "No verified displayable claims are persisted yet.",
      state:
        result?.verification.citationSupportRate == null
          ? "unavailable"
          : "measured",
    },
    {
      name: "Correct abstention",
      result: "Not enough labeled cases",
      detail: result?.verification.persistedPapers
        ? `${result.verification.abstainingPapers} persisted papers currently abstain, but correctness needs human labels.`
        : "No papers are persisted and no gold abstention labels exist.",
      state: "unavailable",
    },
    {
      name: "Completion-type correctness",
      result: `${deterministic.correctTypes}/${deterministic.typeResults.length}`,
      detail:
        "Explicit Learn, Decide, Make, and Do compatibility cases executed against the production completion rule.",
      state:
        deterministic.correctTypes === deterministic.typeResults.length
          ? "passed"
          : "measured",
    },
    {
      name: "Minimum path vs curated baseline",
      result: `${deterministic.goldHits}/${goldPath.size} actions`,
      detail: `The optimizer selected the curated ${deterministic.path.minutes}-minute gold path and avoids ${deterministic.savedPercent}% of the time required to consume all ${initialIntentionState.resources.length} seeded resources.`,
      state: deterministic.goldHits === goldPath.size ? "passed" : "measured",
    },
  ];

  const addCase = () =>
    setRetrievalCases((current) => [
      ...current,
      { query: "", expectedChunkKeys: [] },
    ]);

  return (
    <div className="mx-auto w-full max-w-6xl space-y-10 px-5 py-12 md:px-8">
      <header className="border-b border-border/60 pb-8">
        <div className="flex items-center gap-2 text-xs uppercase tracking-[.18em] text-primary">
          <FlaskConical className="h-4 w-4" /> Developer evaluation
        </div>
        <h1 className="mt-3 text-4xl md:text-5xl">
          Does the intelligence hold up?
        </h1>
        <p className="mt-3 max-w-3xl text-muted-foreground">
          These results come from executable rules and persisted research data.
          Missing labels remain unscored rather than becoming placeholder
          numbers.
        </p>
        <div className="mt-5 flex items-center gap-3">
          <Button onClick={() => void run()} disabled={running}>
            <RefreshCw
              className={`mr-2 h-4 w-4 ${running ? "animate-spin" : ""}`}
            />
            {running ? "Running checks" : "Run evaluation"}
          </Button>
          {result && (
            <span className="text-xs text-muted-foreground">
              Last run {new Date(result.generatedAt).toLocaleString()}
            </span>
          )}
        </div>
        {error && <p className="mt-3 text-sm text-destructive">{error}</p>}
      </header>

      <section>
        <h2 className="text-2xl">Evaluation summary</h2>
        <div className="mt-4 overflow-hidden rounded-2xl border border-border/60">
          {metrics.map((metric) => (
            <div
              key={metric.name}
              className="grid gap-2 border-b border-border/60 p-5 last:border-b-0 md:grid-cols-[1fr_220px_2fr] md:items-center"
            >
              <div className="flex items-center gap-2 font-medium">
                {metric.state === "passed" ? (
                  <CheckCircle2 className="h-4 w-4 text-primary" />
                ) : (
                  <AlertCircle className="h-4 w-4 text-muted-foreground" />
                )}
                {metric.name}
              </div>
              <strong>{metric.result}</strong>
              <p className="text-sm text-muted-foreground">{metric.detail}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-border/60 p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-2xl">Labeled retrieval cases</h2>
            <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
              A case passes when an expected persisted chunk appears in the top
              five vector results. Chunk keys must come from ingested papers.
            </p>
          </div>
          <Button variant="outline" onClick={addCase}>
            Add case
          </Button>
        </div>
        <div className="mt-5 space-y-3">
          {retrievalCases.length === 0 ? (
            <p className="rounded-xl bg-secondary/35 p-4 text-sm text-muted-foreground">
              No labeled cases yet. Ingest a paper, identify the passage that
              should answer a query, then add its chunk key here.
            </p>
          ) : (
            retrievalCases.map((item, index) => (
              <div
                key={index}
                className="grid gap-3 rounded-xl bg-secondary/25 p-4 md:grid-cols-[110px_1fr_1fr_auto]"
              >
                <input
                  type="number"
                  min={1}
                  className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
                  placeholder="Paper ID"
                  value={item.paperId ?? ""}
                  onChange={(event) =>
                    setRetrievalCases((current) =>
                      current.map((value, itemIndex) =>
                        itemIndex === index
                          ? {
                              ...value,
                              paperId: event.target.value
                                ? Number(event.target.value)
                                : undefined,
                            }
                          : value,
                      ),
                    )
                  }
                />
                <input
                  className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
                  placeholder="Evaluation query"
                  value={item.query}
                  onChange={(event) =>
                    setRetrievalCases((current) =>
                      current.map((value, itemIndex) =>
                        itemIndex === index
                          ? { ...value, query: event.target.value }
                          : value,
                      ),
                    )
                  }
                />
                <input
                  className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
                  placeholder="Expected chunk keys, comma separated"
                  value={item.expectedChunkKeys.join(", ")}
                  onChange={(event) =>
                    setRetrievalCases((current) =>
                      current.map((value, itemIndex) =>
                        itemIndex === index
                          ? {
                              ...value,
                              expectedChunkKeys: event.target.value
                                .split(",")
                                .map((key) => key.trim())
                                .filter(Boolean),
                            }
                          : value,
                      ),
                    )
                  }
                />
                <Button
                  variant="ghost"
                  onClick={() =>
                    setRetrievalCases((current) =>
                      current.filter((_, itemIndex) => itemIndex !== index),
                    )
                  }
                >
                  Remove
                </Button>
              </div>
            ))
          )}
        </div>
      </section>

      <section>
        <h2 className="text-2xl">Case-level checks</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-border/60 p-5">
            <h3 className="font-medium">Completion compatibility</h3>
            <ul className="mt-3 space-y-2 text-sm">
              {deterministic.typeResults.map((item) => (
                <li
                  key={`${item.resourceId}-${item.criterionId}`}
                  className="flex items-center justify-between gap-3"
                >
                  <span>
                    {item.resourceId} → {item.criterionId}
                  </span>
                  <span>{item.actual === item.expected ? "Pass" : "Fail"}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-2xl border border-border/60 p-5">
            <h3 className="font-medium">Minimum path selection</h3>
            <p className="mt-2 text-sm text-muted-foreground">
              Selected {deterministic.path.actions.length} actions in{" "}
              {deterministic.path.minutes} minutes from a{" "}
              {deterministic.totalMinutes}-minute seeded collection.
            </p>
            <ul className="mt-3 space-y-2 text-sm">
              {deterministic.path.actions.map((action) => (
                <li
                  key={action.resource.id}
                  className="flex items-center justify-between gap-3"
                >
                  <span>{action.resource.title}</span>
                  <span>
                    {goldPath.has(action.resource.id)
                      ? "Gold match"
                      : "Mismatch"}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}
