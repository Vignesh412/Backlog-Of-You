import { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "wouter";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronRight,
  Circle,
  Clock3,
  FileQuestion,
  GitFork,
  ExternalLink,
  Inbox,
  Pencil,
  Plus,
  RotateCcw,
  Upload,
  X,
} from "lucide-react";
import { Button } from "@workspace/backlog-ds/components/ui/button";
import { Input } from "@workspace/backlog-ds/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@workspace/backlog-ds/components/ui/dialog";
import {
  minimumClosurePath,
  resourceCanCompleteCriterion,
  safeToSkip,
} from "@/features/intentions/optimizer";
import { useIntentionState } from "@/features/intentions/store";
import type {
  ClosureAction,
  CompletionCriterion,
  Intention,
  IntentionResource,
} from "@/features/intentions/types";
import {
  recallIntentionMemories,
  rememberCompletion,
  rememberUpdatedChoice,
  type RecalledMemory,
} from "@/features/memory/client";
import { ResourceChatSheet } from "@/components/resource-chat-sheet";

const resourceIcon: Record<string, string> = {
  youtube: "Video",
  article: "Article",
  github: "GitHub",
  dataset: "Dataset",
  paper: "Paper",
  text: "Note",
};

function supportForCriterion(
  criterion: CompletionCriterion,
  resources: IntentionResource[],
) {
  const contributions = resources
    .flatMap((resource) =>
      resource.contributions
        .filter((item) => item.criterionId === criterion.id)
        .map((item) => ({ resource, contribution: item })),
    )
    .sort((a, b) => b.contribution.confidence - a.contribution.confidence);
  const strong = contributions.filter(
    (item) => item.contribution.coverage === "STRONG",
  );
  const partial = contributions.filter(
    (item) => item.contribution.coverage === "PARTIAL",
  );
  return {
    level: strong.length ? "STRONG" : partial.length ? "PARTIAL" : "NONE",
    contributions: strong.length ? strong : partial,
  } as const;
}

const criterionKindLabel = {
  KNOW: "Learn",
  DO: "Do",
  BUILD: "Make",
  DECIDE: "Decide",
} as const;

const criterionCopy = {
  KNOW: {
    ready: "You have what you need",
    why: "What can teach me this?",
    evidence: "What can teach you this",
    start: "Read the suggested section, then confirm when it makes sense.",
    continue: "Finish the suggested section, then confirm that it makes sense.",
  },
  DECIDE: {
    ready: "You have what you need",
    why: "What can help me choose?",
    evidence: "What can help you choose",
    start: "Compare the suggested options and make your choice.",
    continue: "Finish comparing the options and record your choice.",
  },
  BUILD: {
    ready: "Enough to start",
    why: "What can help me make this?",
    evidence: "What gives you enough to make this",
    start: "Use the suggested example or template to create the first version.",
    continue: "Finish the first usable version and mark it created.",
  },
  DO: {
    ready: "Something you can run",
    why: "What can I actually run?",
    evidence: "What you can actually run",
    start: "Run the suggested quickstart once and record that it worked.",
    continue: "Finish the run and mark it completed.",
  },
} as const;

export default function IntentionsPage() {
  const [location] = useLocation();
  const store = useIntentionState();
  const id = location.match(/^\/intentions\/([^/?#]+)/)?.[1];
  if (id) {
    const intention = store.state.intentions.find((item) => item.id === id);
    return intention ? (
      <IntentionDetail intention={intention} {...store} />
    ) : (
      <NotFound />
    );
  }
  if (location === "/inbox") return <InboxPage {...store} />;
  if (location === "/closed") return <ClosedPage {...store} />;
  if (location === "/intentions") return <AllIntentions {...store} />;
  return <TodayIntentions {...store} />;
}

function TodayIntentions({ state }: ReturnType<typeof useIntentionState>) {
  const active = state.intentions
    .filter((item) => item.status === "ACTIVE")
    .map((intention) => ({
      intention,
      path: minimumClosurePath(intention, state.resources),
    }))
    .sort((a, b) => a.path.minutes - b.path.minutes)
    .slice(0, 3);
  const activeCount = state.intentions.filter(
    (item) => item.status === "ACTIVE",
  ).length;
  return (
    <Page>
      <header className="max-w-3xl space-y-5">
        <p className="text-xs font-semibold uppercase tracking-[.18em] text-primary">
          Today
        </p>
        <h1 className="text-5xl md:text-6xl leading-tight">
          {activeCount === 0 ? (
            <>Nothing needs your attention right now.</>
          ) : activeCount === 1 ? (
            <>
              One engineering decision is worth
              <br />
              coming back to.
            </>
          ) : (
            <>
              {activeCount} engineering decisions are worth
              <br />
              coming back to.
            </>
          )}
        </h1>
        <p className="text-xl text-muted-foreground">
          {activeCount === 0
            ? "When something becomes worth continuing, it will appear here."
            : "Continue from the next unresolved trade-off—not from the beginning."}
        </p>
        <p className="max-w-2xl border-l-2 border-primary/50 pl-4 text-sm leading-relaxed text-muted-foreground">
          For engineering leaders: turn scattered technical research into a
          decision, an artifact, or a verified next action—not another reading list.
        </p>
      </header>
      <section className="space-y-5">
        <h2 className="text-2xl">
          {activeCount === 0
            ? "You’re clear for now"
            : "Decision worth returning to"}
        </h2>
        {active.map(({ intention, path }) => (
          <Link
            key={intention.id}
            href={`/intentions/${intention.id}`}
            className="group block rounded-2xl border border-border/60 bg-card/40 p-6 md:p-8 hover:border-primary/40 transition"
          >
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="min-w-0">
                <p className="text-xs uppercase tracking-widest text-muted-foreground mb-2">
                  {
                    state.resources.filter(
                      (r) => r.intentionId === intention.id,
                    ).length
                  }{" "}
                  saved resources ·{" "}
                  {
                    intention.criteria.filter((c) => c.status !== "COVERED")
                      .length
                  }{" "}
                  gaps remaining
                </p>
                <h3 className="text-3xl group-hover:text-primary transition">
                  {intention.title}
                </h3>
                <p className="text-muted-foreground mt-3">
                  Next:{" "}
                  {path.actions[0]?.resource.minimumAction ??
                    "Clarify what done means"}
                </p>
              </div>
              <div className="shrink-0 md:text-right">
                <p className="font-serif text-2xl">
                  {path.minutes ? `~${path.minutes} min` : "Needs clarity"}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  {path.canClose ? "to closure" : "best known path"}
                </p>
                <ArrowRight className="h-5 w-5 ml-auto mt-4 opacity-0 group-hover:opacity-100" />
              </div>
            </div>
          </Link>
        ))}
      </section>
      <p className="text-center text-muted-foreground italic">
        The rest can wait.
      </p>
    </Page>
  );
}

function AllIntentions({
  state,
  createIntention,
}: ReturnType<typeof useIntentionState>) {
  const active = state.intentions.filter((item) => item.status === "ACTIVE");
  return (
    <Page>
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[.18em] text-primary mb-3">
            Engineering decisions
          </p>
          <h1 className="text-5xl">
            {state.resources.length} saved signals.
            <br />
            <span className="italic text-primary">
              {active.length} open {active.length === 1 ? "decision" : "decisions"}.
            </span>
          </h1>
          <p className="text-lg text-muted-foreground mt-4">
            Turn technical research into the next decision your team can act on.
          </p>
        </div>
        <CreateIntention onCreate={createIntention} />
      </header>
      <div className="divide-y divide-border/60 border-y border-border/60">
        {active.map((intention) => {
          const path = minimumClosurePath(intention, state.resources);
          const resources = state.resources.filter(
            (r) => r.intentionId === intention.id,
          );
          return (
            <Link
              key={intention.id}
              href={`/intentions/${intention.id}`}
              className="group grid md:grid-cols-[1fr_auto] gap-5 py-7 hover:px-3 transition-all"
            >
              <div>
                <div className="flex items-center gap-2 text-xs uppercase tracking-widest text-muted-foreground mb-2">
                  <span>
                    {intention.confidence === "CONFIDENT"
                      ? "Grouped around one goal"
                      : "Check whether these belong together"}
                  </span>
                </div>
                <h2 className="text-3xl group-hover:text-primary transition">
                  {intention.title}
                </h2>
                <p className="text-muted-foreground mt-2">
                  {resources.length} resources ·{" "}
                  {
                    intention.criteria.filter((c) => c.status === "COVERED")
                      .length
                  }{" "}
                  covered ·{" "}
                  {
                    intention.criteria.filter(
                      (c) => c.status === "PARTIALLY_COVERED",
                    ).length
                  }{" "}
                  partial ·{" "}
                  {
                    intention.criteria.filter((c) => c.status === "MISSING")
                      .length
                  }{" "}
                  missing
                </p>
              </div>
              <div className="md:text-right">
                <p className="font-serif text-xl">
                  {path.minutes
                    ? `~${path.minutes} min`
                    : "Not enough evidence"}
                </p>
                <p className="text-xs text-muted-foreground">
                  shortest known path
                </p>
              </div>
            </Link>
          );
        })}
      </div>
    </Page>
  );
}

function IntentionDetail({
  intention,
  state,
  updateIntention,
  updateCriterion,
  completeAction,
  closeIntention,
  moveResource,
  mergeIntentions,
}: { intention: Intention } & ReturnType<typeof useIntentionState>) {
  const [, navigate] = useLocation();
  const initialParams = new URLSearchParams(window.location.search);
  const requestedView = initialParams.get("view");
  const requestedMinutes = Number(initialParams.get("minutes"));
  const [editing, setEditing] = useState(false),
    [title, setTitle] = useState(intention.title),
    [budget, setBudget] = useState(
      requestedMinutes > 0 ? requestedMinutes : Infinity,
    ),
    [view, setView] = useState<"overview" | "plan" | "sources">(
      requestedView === "plan" || requestedView === "sources"
        ? requestedView
        : "overview",
    );
  const [recalledMemories, setRecalledMemories] = useState<RecalledMemory[]>(
    [],
  );
  const [chatSelection, setChatSelection] = useState<{
    resource: IntentionResource;
    minutes: number;
  } | null>(null);
  const [memoryState, setMemoryState] = useState<
    "loading" | "ready" | "unavailable"
  >("loading");
  const resources = state.resources.filter(
    (resource) => resource.intentionId === intention.id,
  );
  const path = useMemo(
    () => minimumClosurePath(intention, resources, budget),
    [intention, resources, budget],
  );
  const fullPath = useMemo(
    () => minimumClosurePath(intention, resources),
    [intention, resources],
  );
  const skipped = safeToSkip(intention, resources, path.actions);
  const supportedCriteria = intention.criteria.filter(
    (criterion) => supportForCriterion(criterion, resources).level === "STRONG",
  );
  const openCriteria = intention.criteria.filter(
    (criterion) => criterion.status !== "COVERED",
  );
  const closureReady =
    intention.criteria.length > 0 &&
    intention.criteria.every((criterion) => criterion.status === "COVERED");
  const recordedCriteria = intention.criteria.filter((criterion) =>
    criterion.completionNote?.trim(),
  );
  const rememberedByCriterion = useMemo(() => {
    const relevant = new Map<string, RecalledMemory>();
    recalledMemories.forEach((memory) => {
      const criterionId = memory.metadata?.criterionId;
      if (criterionId && !relevant.has(criterionId))
        relevant.set(criterionId, memory);
    });
    return relevant;
  }, [recalledMemories]);
  const rememberedOpenCriteria = intention.criteria.filter(
    (criterion) =>
      criterion.status !== "COVERED" && rememberedByCriterion.has(criterion.id),
  );
  useEffect(() => {
    let active = true;
    setMemoryState("loading");
    recallIntentionMemories(intention)
      .then((memories) => {
        if (!active) return;
        setRecalledMemories(memories);
        setMemoryState("ready");
      })
      .catch(() => {
        if (active) setMemoryState("unavailable");
      });
    return () => {
      active = false;
    };
  }, [intention.id]);
  const applyRememberedProgress = () => {
    rememberedOpenCriteria.forEach((criterion) => {
      const memory = rememberedByCriterion.get(criterion.id);
      updateCriterion(intention.id, {
        ...criterion,
        status: "COVERED",
        userApproved: true,
        completionNote: memory?.memory,
      });
    });
  };
  const completeAndRemember = (
    resource: IntentionResource,
    completionNote?: string,
  ) => {
    const completedCriteria = intention.criteria.filter((criterion) =>
      resource.contributions.some(
        (contribution) =>
          contribution.criterionId === criterion.id &&
          contribution.coverage !== "WEAK" &&
          resourceCanCompleteCriterion(resource, criterion),
      ),
    );
    completeAction(intention.id, resource.id, completionNote);
    void Promise.allSettled(
      completedCriteria.map((criterion) =>
        rememberCompletion({
          intention,
          criterion,
          resource,
          completionNote,
        }),
      ),
    );
  };
  const updateRememberedChoice = (
    criterion: CompletionCriterion,
    choice: string,
  ) => {
    updateCriterion(intention.id, {
      ...criterion,
      status: "COVERED",
      userApproved: true,
      completionNote: choice,
    });
    void rememberUpdatedChoice({ intention, criterion, choice }).catch(() => {
      // The local choice remains usable if personal memory is unavailable.
    });
  };
  const saveTitle = () => {
    updateIntention(intention.id, { title });
    setEditing(false);
  };
  const showRecommendedPath = () => {
    const recommendedBudget = [15, 30, 60].find(
      (minutes) => minutes >= fullPath.minutes,
    );
    setBudget(recommendedBudget ?? Infinity);
    setView("plan");
  };
  const finishIntention = () => {
    closeIntention(intention.id);
    navigate("/closed");
  };
  return (
    <Page>
      <Link
        href="/intentions"
        className="inline-flex items-center gap-2 text-sm text-muted-foreground"
      >
        <ArrowLeft className="h-4 w-4" /> All decisions
      </Link>
      <header className="space-y-5 border-b border-border/60 pb-10">
        <p className="text-xs uppercase tracking-widest text-primary">
          Active engineering decision
        </p>
        {editing ? (
          <div className="flex gap-3">
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="text-xl"
            />
            <Button onClick={saveTitle}>Save</Button>
          </div>
        ) : (
          <div className="flex items-start gap-3">
            <h1 className="text-5xl leading-tight">{intention.title}</h1>
            <button
              onClick={() => setEditing(true)}
              className="text-muted-foreground mt-2"
            >
              <Pencil className="h-4 w-4" />
            </button>
          </div>
        )}
        <p className="text-lg text-muted-foreground">
          Evidence, constraints, and next actions for a decision your team can defend.
        </p>
        <p className="text-sm">{resources.length} saved resources</p>
      </header>
      {rememberedOpenCriteria.length > 0 && (
        <section className="mt-6 flex flex-col gap-4 rounded-2xl border border-primary/25 bg-primary/5 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-medium">
              I remember {rememberedOpenCriteria.length}{" "}
              {rememberedOpenCriteria.length === 1 ? "thing" : "things"} you
              already finished.
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              Review the details below. Keep them only if they are still true.
            </p>
          </div>
          <Button onClick={applyRememberedProgress}>
            Keep previous progress
          </Button>
        </section>
      )}
      {memoryState === "unavailable" && (
        <p className="mt-4 text-xs text-muted-foreground">
          Personal memory is unavailable right now. Your intention still works
          normally.
        </p>
      )}
      <nav className="sticky top-20 z-10 -mt-5 rounded-full border border-border/70 bg-background/95 p-1.5 shadow-sm backdrop-blur flex gap-1 w-fit">
        {(["overview", "plan", "sources"] as const).map((item) => (
          <button
            key={item}
            onClick={() => setView(item)}
            className={`rounded-full px-5 py-2 text-sm font-medium capitalize transition-colors ${view === item ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground hover:bg-secondary/50"}`}
          >
            {item === "plan" ? "Next steps" : item}
            {item === "sources" ? ` (${resources.length})` : ""}
          </button>
        ))}
      </nav>
      {view === "overview" && (
        <>
          <section className="rounded-3xl bg-foreground text-background p-7 md:p-10">
            <p className="text-sm opacity-65">
              You collected {resources.length} pieces of evidence for this decision.
            </p>
            <h2 className="mt-2 text-3xl md:text-5xl leading-tight">
              {closureReady
                ? `${resources.length} saved → ready to close`
                : `${resources.length} saved → ${fullPath.actions.length} needed now`}
            </h2>
            <div className="mt-7 border-y border-background/15 py-5">
              <p className="font-medium">
                {intention.criteria.length} things make this decision ready
              </p>
              <p className="mt-1 text-sm opacity-70">
                You have enough to move {supportedCriteria.length} forward ·{" "}
                {openCriteria.length} still need your confirmation
              </p>
            </div>
            <div className="mt-6">
              {closureReady ? (
                <div>
                  <p>
                    <strong>Your path is complete.</strong> Everything you said
                    would make this intention complete has now been covered.
                  </p>
                  <RecordedProgress
                    criteria={recordedCriteria}
                    className="mt-5 border-background/15 bg-background/10"
                  />
                  <Button
                    onClick={finishIntention}
                    className="mt-5 bg-background text-foreground hover:bg-background/90"
                  >
                    Close this loop <ArrowRight className="h-4 w-4 ml-2" />
                  </Button>
                </div>
              ) : (
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <p>
                    <strong>Shortest path forward:</strong> ~{fullPath.minutes}{" "}
                    minutes · {fullPath.actions.length}{" "}
                    {fullPath.actions.length === 1 ? "resource" : "resources"}
                  </p>
                  <Button
                    onClick={showRecommendedPath}
                    className="bg-background text-foreground hover:bg-background/90"
                  >
                    Show me the {fullPath.minutes}-minute path{" "}
                    <ArrowRight className="h-4 w-4 ml-2" />
                  </Button>
                </div>
              )}
            </div>
          </section>
          <Section label="Decision context">
            <blockquote className="border-l-2 border-primary/30 pl-5 text-xl italic">
              {intention.inferredPurpose}
            </blockquote>
            {intention.confidence !== "CONFIDENT" && (
              <p className="text-sm text-muted-foreground mt-3">
                This was inferred tentatively. Rename it if I misunderstood.
              </p>
            )}
          </Section>
          {(intention.owner || intention.team || intention.decisionDeadline) && (
            <section className="grid gap-3 rounded-2xl border border-border/70 bg-secondary/20 p-5 sm:grid-cols-3">
              <DecisionFact label="Owner" value={intention.owner} />
              <DecisionFact label="Team" value={intention.team} />
              <DecisionFact label="Decision point" value={intention.decisionDeadline} />
            </section>
          )}
          {intention.constraints && intention.constraints.length > 0 && (
            <Section label="Non-negotiable constraints">
              <div className="grid gap-2 sm:grid-cols-2">
                {intention.constraints.map((constraint) => (
                  <div key={constraint} className="rounded-xl border border-border/70 bg-background p-4 text-sm">
                    {constraint}
                  </div>
                ))}
              </div>
            </Section>
          )}
          <Section label="What a responsible decision requires">
            <p className="text-sm text-muted-foreground mb-4">
              These are the checks I think should be satisfied before you commit the team. You remain in control.
            </p>
            <div className="space-y-2">
              {intention.criteria.map((criterion) => (
                <CriterionRow
                  key={criterion.id}
                  criterion={criterion}
                  resources={resources}
                  onChange={(value) => updateCriterion(intention.id, value)}
                  onUpdateChoice={(criterion, choice) =>
                    updateRememberedChoice(criterion, choice)
                  }
                />
              ))}
            </div>
          </Section>
        </>
      )}
      {view === "sources" && (
        <>
          <RagEvidencePanel intention={intention} resources={resources} />
        </>
      )}
      {view === "plan" && (
        <>
          <section className="rounded-2xl border border-primary/25 bg-primary/5 p-6 md:p-8">
            <p className="text-xs uppercase tracking-widest text-primary">
              What to do next
            </p>
            <h2 className="text-3xl md:text-4xl mt-2">
              {closureReady
                ? "You completed everything in this path."
                : `You saved ${resources.length} resources. You only need ${budget === Infinity ? fullPath.actions.length : path.actions.length} right now.`}
            </h2>
            <p className="text-muted-foreground mt-3">
              {closureReady
                ? "There are no more steps to recommend. Close the loop when you’re ready."
                : "These are the smallest useful steps that move you toward done."}
            </p>
          </section>
          {closureReady ? (
            <section className="rounded-2xl bg-foreground p-7 text-background md:p-9">
              <p className="text-xs uppercase tracking-widest opacity-65">
                Path complete
              </p>
              <h3 className="mt-2 text-3xl">You may be done.</h3>
              <p className="mt-2 max-w-2xl opacity-75">
                Everything you said would make this intention complete has now
                been covered.
              </p>
              <RecordedProgress
                criteria={recordedCriteria}
                className="mt-6 border-background/15 bg-background/10"
              />
              <Button
                onClick={finishIntention}
                className="mt-6 bg-background text-foreground hover:bg-background/90"
              >
                Close this loop <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </section>
          ) : (
            <Section label="Shortest path to closure">
              <div className="flex flex-wrap gap-2 mb-6">
                <span className="text-sm mr-2 self-center">I have</span>
                {[15, 30, 60].map((value) => (
                  <button
                    key={value}
                    onClick={() => setBudget(value)}
                    className={`rounded-full px-4 py-2 text-sm border ${budget === value ? "bg-foreground text-background" : "border-border"}`}
                  >
                    {value} min
                  </button>
                ))}
                <button
                  onClick={() => setBudget(Infinity)}
                  className={`rounded-full px-4 py-2 text-sm border ${budget === Infinity ? "bg-foreground text-background" : "border-border"}`}
                >
                  Enough time
                </button>
              </div>
              <div className="mb-6 rounded-xl bg-secondary/35 px-4 py-3 text-sm">
                {budget === Infinity ? (
                  <p>
                    <strong>Complete path:</strong> {fullPath.actions.length}{" "}
                    clickable {fullPath.actions.length === 1 ? "link" : "links"}
                    , about {fullPath.minutes} minutes total.
                  </p>
                ) : (
                  <p>
                    <strong>Best use of {budget} minutes:</strong>{" "}
                    {path.actions.length} clickable{" "}
                    {path.actions.length === 1 ? "link" : "links"} taking about{" "}
                    {path.minutes} minutes
                    {path.uncoveredCriteria.length
                      ? `. ${path.uncoveredCriteria.length} ${path.uncoveredCriteria.length === 1 ? "step remains" : "steps remain"} for later.`
                      : ". This is enough to finish the path."}
                  </p>
                )}
              </div>
              {path.actions.length ? (
                <div className="space-y-3">
                  {path.actions.map((action, index) => (
                    <ActionCard
                      key={action.resource.id}
                      action={action.resource}
                      index={index}
                      criteria={intention.criteria}
                      onComplete={(completionNote) =>
                        completeAndRemember(action.resource, completionNote)
                      }
                      onAsk={() =>
                        setChatSelection({
                          resource: action.resource,
                          minutes:
                            budget === Infinity
                              ? action.resource.minimumMinutes
                              : budget,
                        })
                      }
                    />
                  ))}
                  <div className="flex justify-between border-t border-border pt-5 text-sm">
                    <strong>~{path.minutes} minutes</strong>
                    <span className="text-muted-foreground">
                      {path.canClose
                        ? "takes care of everything still open"
                        : `${path.uncoveredCriteria.length} gap remains`}
                    </span>
                  </div>
                  {path.uncoveredCriteria.length > 0 && (
                    <div className="rounded-xl border border-primary/25 bg-primary/5 p-5">
                      <p className="font-medium">
                        Your saved resources cannot finish every part yet.
                      </p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        They may explain the following, but they do not give you
                        the right kind of next action:
                      </p>
                      <ul className="mt-3 space-y-1 text-sm">
                        {path.uncoveredCriteria.map((criterionId) => (
                          <li key={criterionId}>
                            •{" "}
                            {intention.criteria.find(
                              (criterion) => criterion.id === criterionId,
                            )?.description ?? criterionId}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              ) : (
                <p className="rounded-xl bg-secondary/40 p-5 text-muted-foreground">
                  I don’t have a clear next step yet. Add another useful source
                  or clarify what would make this feel done.
                </p>
              )}
            </Section>
          )}
        </>
      )}
      {view === "sources" && (
        <>
          <Section label="What you’ve collected for this">
            <div className="space-y-2">
              {resources.map((resource) => (
                <div
                  key={resource.id}
                  className="rounded-xl border border-border/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-xs uppercase tracking-widest text-muted-foreground">
                      {resourceIcon[resource.type]}
                    </p>
                    {resource.url ? (
                      <a
                        href={resource.url}
                        target="_blank"
                        rel="noreferrer"
                        className="font-medium mt-1 inline-block text-primary hover:underline underline-offset-4"
                      >
                        {resource.title}
                      </a>
                    ) : (
                      <p className="font-medium mt-1">{resource.title}</p>
                    )}
                    {resource.userReason && (
                      <p className="text-sm text-muted-foreground mt-1">
                        You wrote: “{resource.userReason}”
                      </p>
                    )}
                    {resource.type === "github" && resource.url && (
                      <a
                        href={resource.url}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-2 inline-flex items-center gap-1.5 text-sm font-medium text-foreground hover:text-primary"
                      >
                        Open GitHub <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </div>
                  <select
                    value={intention.id}
                    onChange={(event) =>
                      moveResource(resource.id, event.target.value || null)
                    }
                    className="rounded-md border border-border bg-background px-3 py-2 text-sm"
                  >
                    <option value="">Move to Inbox</option>
                    {state.intentions
                      .filter((item) => item.status === "ACTIVE")
                      .map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.title}
                        </option>
                      ))}
                  </select>
                </div>
              ))}
            </div>
            <MergeControl
              intention={intention}
              candidates={state.intentions.filter(
                (item) => item.status === "ACTIVE" && item.id !== intention.id,
              )}
              onMerge={(targetId) => mergeIntentions(intention.id, targetId)}
            />
          </Section>
        </>
      )}
      {view === "plan" && !closureReady && skipped.length > 0 && (
        <Section label="Probably safe to skip">
          <div className="space-y-2">
            {skipped.map((resource) => (
              <div
                key={resource.id}
                className="rounded-xl border border-border/60 p-4"
              >
                {resource.url ? (
                  <a
                    href={resource.url}
                    target="_blank"
                    rel="noreferrer"
                    className="font-medium text-primary hover:underline underline-offset-4"
                  >
                    {resource.title}
                  </a>
                ) : (
                  <p className="font-medium">{resource.title}</p>
                )}
                <p className="text-sm text-muted-foreground mt-1">
                  {skipReason(resource, path.actions, intention)}
                </p>
              </div>
            ))}
          </div>
        </Section>
      )}
      {view === "overview" && (
        <section className="rounded-2xl bg-secondary/35 p-7 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5">
          <div>
            <h3 className="text-2xl">
              {closureReady ? "You may be done." : "Not ready to close yet."}
            </h3>
            <p className="text-muted-foreground mt-1">
              {closureReady
                ? "Based on what you said would make this done, you may have enough."
                : fullPath.canClose
                  ? `There is a clear way forward, but ${intention.criteria.filter((c) => c.status !== "COVERED").length} things still need your confirmation.`
                  : "There are still pieces worth resolving."}
            </p>
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={() => closeIntention(intention.id, true)}
            >
              Let it go
            </Button>
            {closureReady && (
              <Button onClick={finishIntention}>Close this loop</Button>
            )}
          </div>
        </section>
      )}
      {chatSelection && (
        <ResourceChatSheet
          key={`${chatSelection.resource.id}-${chatSelection.minutes}`}
          open
          onOpenChange={(open) => {
            if (!open) setChatSelection(null);
          }}
          intention={intention}
          resource={chatSelection.resource}
          availableMinutes={chatSelection.minutes}
        />
      )}
    </Page>
  );
}

function InboxPage({
  state,
  moveResource,
  createIntention,
}: ReturnType<typeof useIntentionState>) {
  const inbox = state.resources.filter((resource) => !resource.intentionId);
  const [newTitle, setNewTitle] = useState("");
  return (
    <Page>
      <header>
        <p className="text-xs font-semibold uppercase tracking-[.18em] text-primary mb-3">
          Inbox
        </p>
        <h1 className="text-5xl">A few things need your help.</h1>
        <p className="text-lg text-muted-foreground mt-3">
          I won’t force an unclear save into the wrong intention.
        </p>
      </header>
      {inbox.length ? (
        <div className="space-y-4">
          {inbox.map((resource) => (
            <div
              key={resource.id}
              className="rounded-2xl border border-border/60 p-6"
            >
              <p className="text-xs uppercase tracking-widest text-muted-foreground">
                {resourceIcon[resource.type]} · intention unclear
              </p>
              {resource.url ? (
                <a
                  href={resource.url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-2xl mt-2 inline-block text-primary hover:underline underline-offset-4"
                >
                  {resource.title}
                </a>
              ) : (
                <h2 className="text-2xl mt-2">{resource.title}</h2>
              )}
              <p className="text-sm text-muted-foreground mt-2">
                {resource.inferredIntention
                  ? `Possibly: “${resource.inferredIntention}”`
                  : "I couldn't confidently infer what you hoped to do."}
              </p>
              <div className="flex flex-wrap gap-2 mt-5">
                {state.intentions
                  .filter((i) => i.status === "ACTIVE")
                  .map((intention) => (
                    <Button
                      key={intention.id}
                      variant="outline"
                      size="sm"
                      onClick={() => moveResource(resource.id, intention.id)}
                    >
                      Add to {intention.title}
                    </Button>
                  ))}
                <Button variant="ghost" size="sm">
                  Leave in Inbox
                </Button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="text-center py-20">
          <Inbox className="h-8 w-8 mx-auto text-muted-foreground mb-4" />
          <h2 className="text-2xl">Your Inbox is clear.</h2>
        </div>
      )}
      <div className="rounded-xl bg-secondary/35 p-5">
        <p className="text-sm mb-3">Create a different intention</p>
        <div className="flex gap-2">
          <Input
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="What were you trying to do?"
          />
          <Button
            disabled={!newTitle.trim()}
            onClick={() => {
              createIntention(newTitle.trim());
              setNewTitle("");
            }}
          >
            Create
          </Button>
        </div>
      </div>
    </Page>
  );
}

function ClosedPage({
  state,
  reopenIntention,
}: ReturnType<typeof useIntentionState>) {
  const [, navigate] = useLocation();
  const closed = state.intentions.filter((i) => i.status !== "ACTIVE");
  return (
    <Page>
      <header>
        <p className="text-xs font-semibold uppercase tracking-[.18em] text-primary mb-3">
          Closed
        </p>
        <h1 className="text-5xl">Loops you no longer carry.</h1>
        <p className="text-lg text-muted-foreground mt-3">
          Completed, sufficiently understood, tried and rejected, or consciously
          released.
        </p>
      </header>
      <div className="divide-y divide-border/60 border-y border-border/60">
        {closed.map((intention) => (
          <div
            key={intention.id}
            className="flex items-center justify-between gap-5 py-7"
          >
            <div>
              <p className="text-xs uppercase tracking-widest text-muted-foreground">
                {intention.status === "ABANDONED"
                  ? "Consciously let go"
                  : "Completed"}
              </p>
              <h2 className="text-3xl mt-1">{intention.title}</h2>
              <p className="text-sm text-muted-foreground mt-2">
                This one no longer needs to live in the background.
              </p>
            </div>
            <Button
              variant="ghost"
              onClick={() => {
                reopenIntention(intention.id);
                navigate("/");
              }}
              className="gap-2"
            >
              <RotateCcw className="h-4 w-4" /> Reopen
            </Button>
          </div>
        ))}
      </div>
    </Page>
  );
}

function skipReason(
  resource: IntentionResource,
  chosen: ClosureAction[],
  intention: Intention,
) {
  const overlapping = resource.contributions
    .map((contribution) => ({
      contribution,
      criterion: intention.criteria.find(
        (item) => item.id === contribution.criterionId,
      ),
      selected: chosen.find((action) =>
        action.criteriaCovered.includes(contribution.criterionId),
      ),
    }))
    .find((item) => item.selected);
  if (!overlapping?.selected)
    return "This source doesn’t clearly help with anything that is still open.";
  const criterion =
    overlapping.criterion?.description.toLowerCase() ?? "the same goal";
  const savedTime = Math.max(
    0,
    resource.minimumMinutes - overlapping.selected.resource.minimumMinutes,
  );
  const extraHelp = overlapping.selected.criteriaCovered.length - 1;
  return `${resource.title} can help you ${criterion}. ${overlapping.selected.resource.title} covers the same need${extraHelp > 0 ? ` plus ${extraHelp} other ${extraHelp === 1 ? "step" : "steps"}` : " more directly"} in about ${overlapping.selected.resource.minimumMinutes} minutes${savedTime > 0 ? `—saving roughly ${savedTime} minutes` : ""}.`;
}

function CriterionRow({
  criterion,
  resources,
  onChange,
  onUpdateChoice,
}: {
  criterion: CompletionCriterion;
  resources: IntentionResource[];
  onChange: (criterion: CompletionCriterion) => void;
  onUpdateChoice: (criterion: CompletionCriterion, choice: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [choiceDialogOpen, setChoiceDialogOpen] = useState(false);
  const [updatedChoice, setUpdatedChoice] = useState("");
  const covered = criterion.status === "COVERED";
  const support = supportForCriterion(criterion, resources);
  const kind = criterion.kind ?? "KNOW";
  const copy = criterionCopy[kind];
  const completionResources = support.contributions.filter(({ resource }) =>
    resourceCanCompleteCriterion(resource, criterion),
  );
  return (
    <div className="rounded-xl border border-border/60 overflow-hidden">
      <div className="p-4 flex items-center gap-3 hover:bg-secondary/20">
        <button
          aria-label={`Mark ${criterion.description} as ${covered ? "missing" : "covered"}`}
          onClick={() =>
            onChange({
              ...criterion,
              status: covered ? "MISSING" : "COVERED",
              userApproved: true,
            })
          }
          className={`h-6 w-6 shrink-0 rounded-full flex items-center justify-center ${covered ? "bg-primary text-primary-foreground" : "border border-border"}`}
        >
          {covered && <Check className="h-4 w-4" />}
        </button>
        <div className="flex-1">
          <span className="mr-2 rounded-full border border-border px-2 py-0.5 text-[10px] uppercase tracking-widest text-muted-foreground">
            {criterionKindLabel[criterion.kind ?? "KNOW"]}
          </span>
          <span>{criterion.description}</span>
        </div>
        <div className="hidden sm:flex items-center gap-2 text-xs">
          <span className="rounded-full bg-primary/10 px-2.5 py-1 text-primary">
            {support.level === "STRONG"
              ? copy.ready
              : support.level === "PARTIAL"
                ? kind === "BUILD" || kind === "DO"
                  ? "Some guidance saved"
                  : "Some useful material saved"
                : "Nothing useful saved yet"}
          </span>
          <span className="rounded-full bg-secondary px-2.5 py-1 text-muted-foreground">
            {covered
              ? "You finished this"
              : criterion.status === "PARTIALLY_COVERED"
                ? "You started this"
                : "Not done yet"}
          </span>
        </div>
        <button
          onClick={() => setExpanded((value) => !value)}
          className="text-sm font-medium text-primary hover:underline"
        >
          {expanded ? "Hide" : copy.why}
        </button>
      </div>
      {criterion.completionNote && (
        <div className="flex flex-col gap-3 border-t border-border/40 bg-primary/5 px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
          <p>
            <strong>
              {criterion.kind === "DECIDE"
                ? covered
                  ? "Your choice:"
                  : "Previous choice:"
                : criterion.kind === "BUILD"
                  ? "You created:"
                  : criterion.kind === "DO"
                    ? "You completed:"
                    : "What you confirmed:"}
            </strong>{" "}
            {criterion.completionNote}
          </p>
          {criterion.kind === "DECIDE" && (
            <Button
              variant="outline"
              size="sm"
              className="shrink-0"
              onClick={() => {
                setUpdatedChoice("");
                setChoiceDialogOpen(true);
              }}
            >
              Change choice
            </Button>
          )}
        </div>
      )}
      <Dialog open={choiceDialogOpen} onOpenChange={setChoiceDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>What is your new choice?</DialogTitle>
            <DialogDescription>
              Your previous choice will remain in memory as earlier context.
              This new choice becomes the current one for this intention.
            </DialogDescription>
          </DialogHeader>
          <Input
            autoFocus
            value={updatedChoice}
            onChange={(event) => setUpdatedChoice(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && updatedChoice.trim()) {
                onUpdateChoice(criterion, updatedChoice.trim());
                setChoiceDialogOpen(false);
              }
            }}
            placeholder="Enter your new choice"
          />
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              onClick={() => setChoiceDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              disabled={!updatedChoice.trim()}
              onClick={() => {
                onUpdateChoice(criterion, updatedChoice.trim());
                setChoiceDialogOpen(false);
              }}
            >
              Save new choice
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      {expanded && (
        <div className="border-t border-border/60 bg-secondary/25 p-4 text-sm">
          {support.contributions.length ? (
            <>
              <p className="font-medium">{copy.evidence}</p>
              <ul className="mt-3 space-y-3">
                {support.contributions
                  .slice(0, 3)
                  .map(({ resource, contribution }) => (
                    <li
                      key={resource.id}
                      className="border-l-2 border-primary/25 pl-3"
                    >
                      <span className="font-medium">{resource.title}</span>
                      <p className="mt-1 text-muted-foreground">
                        {contribution.evidence}
                      </p>
                    </li>
                  ))}
              </ul>
            </>
          ) : (
            <p>None of your saved items clearly helps with this yet.</p>
          )}
          {!covered && (
            <p className="mt-4 rounded-lg bg-background/70 p-3 text-muted-foreground">
              <strong className="text-foreground">What remains:</strong>{" "}
              {support.level === "NONE"
                ? "Save something that explains this, then try it for yourself."
                : completionResources.length === 0
                  ? "Your saved resources explain this, but none gives you an action that can finish it."
                  : criterion.status === "PARTIALLY_COVERED"
                    ? copy.continue
                    : copy.start}
            </p>
          )}
          {criterion.userApproved && (
            <p className="mt-3 text-muted-foreground">
              You last confirmed this status manually.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function RecordedProgress({
  criteria,
  className = "",
}: {
  criteria: CompletionCriterion[];
  className?: string;
}) {
  if (!criteria.length) return null;
  return (
    <div className={`rounded-2xl border p-5 ${className}`}>
      <p className="text-xs uppercase tracking-widest opacity-65">
        Your recorded progress
      </p>
      <div className="mt-3 space-y-3">
        {criteria.map((criterion) => (
          <div key={criterion.id}>
            <p className="text-sm font-medium">{criterion.description}</p>
            <p className="mt-1 text-sm opacity-75">
              <strong>
                {criterion.kind === "DECIDE"
                  ? "Your choice:"
                  : criterion.kind === "BUILD"
                    ? "You created:"
                    : criterion.kind === "DO"
                      ? "You completed:"
                      : "You confirmed:"}
              </strong>{" "}
              {criterion.completionNote}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

function ActionCard({
  action,
  index,
  criteria,
  onComplete,
  onAsk,
}: {
  action: IntentionResource;
  index: number;
  criteria: CompletionCriterion[];
  onComplete: (completionNote?: string) => void;
  onAsk: () => void;
}) {
  const [confirmationOpen, setConfirmationOpen] = useState(false);
  const [completionNote, setCompletionNote] = useState("");
  const closes = action.contributions.filter((contribution) => {
    const criterion = criteria.find(
      (item) => item.id === contribution.criterionId,
    );
    return !!criterion && resourceCanCompleteCriterion(action, criterion);
  });
  const informs = action.contributions.filter(
    (contribution) =>
      !closes.some((item) => item.criterionId === contribution.criterionId),
  );
  const actionKind = action.actionKind ?? "LEARN";
  const completionLabel =
    actionKind === "LEARN"
      ? "I understand this"
      : actionKind === "DO"
        ? "Mark run completed"
        : actionKind === "BUILD"
          ? "I created this"
          : "I made my choice";
  const asksForDetail = actionKind === "DECIDE" || actionKind === "BUILD";
  const confirmationTitle =
    actionKind === "DECIDE" ? "What did you choose?" : "What did you create?";
  const confirmationDescription =
    actionKind === "DECIDE"
      ? "Save the decision you made so you can return to it later."
      : "Add a short description so this completed step has a useful record.";
  const confirmationPlaceholder =
    actionKind === "DECIDE"
      ? "For example: Recall@5, MRR, and Context Recall"
      : "For example: A 20-query BEIR-style evaluation set";
  const submitCompletion = () => {
    const note = completionNote.trim();
    if (!note) return;
    onComplete(note);
    setCompletionNote("");
    setConfirmationOpen(false);
  };
  return (
    <div className="rounded-2xl border border-border/60 p-5 flex gap-4">
      <span className="font-serif text-3xl text-primary/60">{index + 1}</span>
      <div className="flex-1">
        <p className="text-xs uppercase tracking-widest text-muted-foreground">
          {resourceIcon[action.type]} · {action.source}
        </p>
        {action.url ? (
          <a
            href={action.url}
            target="_blank"
            rel="noreferrer"
            className="text-xl mt-1 inline-block text-primary hover:underline underline-offset-4"
          >
            {action.title}
          </a>
        ) : (
          <h3 className="text-xl mt-1">{action.title}</h3>
        )}
        <p className="font-medium mt-3">{action.minimumAction}</p>
        {action.type === "github" && action.url && (
          <a
            href={action.url}
            target="_blank"
            rel="noreferrer"
            className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-primary/35 px-3 py-1.5 text-sm font-medium text-primary hover:bg-primary hover:text-primary-foreground transition-colors"
          >
            Open GitHub <ExternalLink className="h-3.5 w-3.5" />
          </a>
        )}
        <p className="text-sm text-muted-foreground mt-2">
          Finishes:{" "}
          {closes
            .map(
              (c) =>
                criteria.find((item) => item.id === c.criterionId)?.description,
            )
            .filter(Boolean)
            .join(" · ")}
        </p>
        {informs.length > 0 && (
          <p className="text-sm text-muted-foreground mt-1">
            Also helps you understand:{" "}
            {informs
              .map(
                (contribution) =>
                  criteria.find((item) => item.id === contribution.criterionId)
                    ?.description,
              )
              .filter(Boolean)
              .join(" · ")}
          </p>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          <Button
            size="sm"
            onClick={() =>
              asksForDetail ? setConfirmationOpen(true) : onComplete()
            }
          >
            <Check className="mr-2 h-4 w-4" /> {completionLabel}
          </Button>
          <Button size="sm" variant="outline" onClick={onAsk}>
            Ask about this resource
          </Button>
        </div>
        <Dialog open={confirmationOpen} onOpenChange={setConfirmationOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{confirmationTitle}</DialogTitle>
              <DialogDescription>{confirmationDescription}</DialogDescription>
            </DialogHeader>
            <Input
              autoFocus
              value={completionNote}
              onChange={(event) => setCompletionNote(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") submitCompletion();
              }}
              placeholder={confirmationPlaceholder}
            />
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => setConfirmationOpen(false)}
              >
                Cancel
              </Button>
              <Button
                disabled={!completionNote.trim()}
                onClick={submitCompletion}
              >
                {actionKind === "DECIDE"
                  ? "Save my choice"
                  : "Save and complete"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
      <span className="shrink-0 inline-flex gap-1 text-sm">
        <Clock3 className="h-4 w-4" /> {action.minimumMinutes} min
      </span>
    </div>
  );
}
function CreateIntention({ onCreate }: { onCreate: (title: string) => void }) {
  const [open, setOpen] = useState(false),
    [title, setTitle] = useState("");
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="rounded-full gap-2">
          <Plus className="h-4 w-4" /> New intention
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>What are you trying to close?</DialogTitle>
          <DialogDescription>
            Create the intention first. Resources can be added or moved into it
            afterward.
          </DialogDescription>
        </DialogHeader>
        <Input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Learn how to evaluate RAG systems"
        />
        <Button
          disabled={!title.trim()}
          onClick={() => {
            onCreate(title.trim());
            setOpen(false);
            setTitle("");
          }}
        >
          Create intention
        </Button>
      </DialogContent>
    </Dialog>
  );
}
function MergeControl({
  intention,
  candidates,
  onMerge,
}: {
  intention: Intention;
  candidates: Intention[];
  onMerge: (targetId: string) => void;
}) {
  const [target, setTarget] = useState("");
  if (!candidates.length) return null;
  return (
    <div className="mt-5 pt-5 border-t border-border/60">
      <p className="text-sm text-muted-foreground mb-3">
        If these are really part of the same unfinished thing, merge them.
      </p>
      <div className="flex gap-2">
        <select
          value={target}
          onChange={(event) => setTarget(event.target.value)}
          className="flex-1 rounded-md border border-border bg-background px-3 py-2 text-sm"
        >
          <option value="">Choose another intention…</option>
          {candidates.map((item) => (
            <option key={item.id} value={item.id}>
              {item.title}
            </option>
          ))}
        </select>
        <Button
          variant="outline"
          disabled={!target}
          onClick={() => onMerge(target)}
          className="gap-2"
        >
          <GitFork className="h-4 w-4" /> Merge
        </Button>
      </div>
      <p className="text-xs text-muted-foreground mt-2">
        “{intention.title}” will be folded into the selected intention. Your
        saved items and everything you said would make this done are preserved.
      </p>
    </div>
  );
}
type RagMapping = {
  decision: "EVIDENCE_MAPPED" | "INSUFFICIENT_EVIDENCE";
  missing: string[];
  contributions: Array<{
    criterionId: string;
    paperId: number;
    paperTitle: string;
    coverage: string;
    confidence: number;
    recommendedPart: string;
    estimatedMinutes: number;
    reason: string;
    claims: Array<{
      id: number;
      claim: string;
      verification: string;
      confidence: number;
    }>;
    evidence: Array<{
      chunkId: number;
      page: number | null;
      section: string;
      text: string;
    }>;
  }>;
};

async function responseMessage(response: Response, fallback: string) {
  const body = await response.text();
  if (!body.trim()) return fallback;
  try {
    const parsed = JSON.parse(body) as { error?: unknown };
    return typeof parsed.error === "string" && parsed.error.trim()
      ? parsed.error
      : fallback;
  } catch {
    return fallback;
  }
}

function paperPdfUrl(resource: IntentionResource) {
  if (!resource.url) return undefined;
  if (resource.url.includes("arxiv.org/abs/"))
    return resource.url.replace("/abs/", "/pdf/");
  if (resource.url.includes("aclanthology.org/"))
    return `${resource.url.replace(/\/$/, "")}.pdf`;
  return resource.url;
}

function RagEvidencePanel({
  intention,
  resources,
}: {
  intention: Intention;
  resources: IntentionResource[];
}) {
  const suggestedPapers = resources.filter(
    (resource) => resource.type === "paper" && resource.url,
  );
  const githubResources = resources.filter(
    (resource) => resource.type === "github" && resource.url,
  );
  const [result, setResult] = useState<RagMapping | null>(null),
    [loading, setLoading] = useState(false),
    [error, setError] = useState(""),
    [uploading, setUploading] = useState(false),
    [startingPaperId, setStartingPaperId] = useState<string | null>(null),
    [uploadMessage, setUploadMessage] = useState("");
  const run = async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/research/intentions/contributions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          intention: `${intention.title}. ${intention.inferredPurpose}`,
          criteria: intention.criteria.map(({ id, description }) => ({
            id,
            description,
          })),
        }),
      });
      const body = await response.text();
      if (!response.ok) {
        let message =
          "Paper checking hasn’t been enabled for this preview yet. You can still open every saved source above.";
        if (body.trim()) {
          try {
            const parsed = JSON.parse(body) as { error?: unknown };
            if (typeof parsed.error === "string" && parsed.error.trim())
              message = parsed.error;
          } catch {
            /* keep consumer-safe fallback */
          }
        }
        throw new Error(message);
      }
      if (!body.trim())
        throw new Error(
          "Paper analysis didn't return a result. Please try again.",
        );
      setResult(JSON.parse(body) as RagMapping);
    } catch (cause) {
      setError(
        cause instanceof SyntaxError
          ? "Paper analysis returned an unreadable result. Please try again."
          : cause instanceof Error
            ? cause.message
            : "Paper analysis isn't available right now.",
      );
    } finally {
      setLoading(false);
    }
  };
  const uploadPdf = async (file: File) => {
    setUploading(true);
    setError("");
    setUploadMessage("");
    try {
      const query = new URLSearchParams({
        title: file.name.replace(/\.pdf$/i, ""),
        reasonSaved: `Evidence for: ${intention.title}`,
      });
      const response = await fetch(`/api/research/papers/pdf?${query}`, {
        method: "POST",
        headers: { "content-type": "application/pdf" },
        body: file,
      });
      if (!response.ok)
        throw new Error(
          await responseMessage(
            response,
            "This paper couldn't be added right now. Please try again.",
          ),
        );
      setUploadMessage(
        "Paper added. We’re reading it and checking which parts can help with this intention. This may take a moment.",
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "This paper couldn't be added right now.",
      );
    } finally {
      setUploading(false);
    }
  };
  const analyzeSavedPaper = async (paper: IntentionResource) => {
    const url = paperPdfUrl(paper);
    if (!url) return;
    setStartingPaperId(paper.id);
    setError("");
    setUploadMessage("");
    try {
      const response = await fetch("/api/research/papers/url", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          title: paper.title,
          url,
          reasonSaved: `Source for: ${intention.title}`,
        }),
      });
      if (!response.ok)
        throw new Error(
          await responseMessage(
            response,
            "Paper analysis isn’t enabled in this preview yet.",
          ),
        );
      setUploadMessage(
        `${paper.title} is being checked. When it finishes, use “Find useful pages” below.`,
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Paper analysis isn’t enabled in this preview yet.",
      );
    } finally {
      setStartingPaperId(null);
    }
  };
  return (
    <Section label="Sources for this intention">
      <div className="rounded-2xl border border-border/60 p-6">
        <div>
          <div>
            <h3 className="text-2xl">What you’ve collected for this</h3>
            <p className="text-sm text-muted-foreground mt-1">
              Open the papers and repositories already connected to this goal.
              Backlog can check a saved paper directly and point you to the
              passages most relevant to what you still need to learn.
            </p>
          </div>
        </div>
        {githubResources.length > 0 && (
          <div className="mt-5">
            <div className="flex items-center justify-between gap-3 mb-3">
              <p className="font-medium">GitHub repositories</p>
              <span className="text-xs text-muted-foreground">
                {githubResources.length} saved
              </span>
            </div>
            <div className="grid sm:grid-cols-2 gap-2">
              {githubResources.map((repository) => (
                <a
                  key={repository.id}
                  href={repository.url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-between gap-3 rounded-lg border border-border/60 p-3 hover:border-primary/50 hover:bg-secondary/25 transition-colors"
                >
                  <span className="text-sm font-medium truncate">
                    {repository.title}
                  </span>
                  <ExternalLink className="h-4 w-4 shrink-0 text-primary" />
                </a>
              ))}
            </div>
          </div>
        )}
        {suggestedPapers.length > 0 && (
          <div className="mt-5 rounded-xl bg-secondary/35 p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
              <p className="font-medium">Saved papers</p>
              <p className="text-xs text-muted-foreground">
                Read the PDF or ask Backlog to find the useful pages
              </p>
            </div>
            <div className="space-y-2">
              {suggestedPapers.map((paper, index) => (
                <div
                  key={paper.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-border/50 bg-background/60 p-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{paper.title}</p>
                    <p className="text-xs text-muted-foreground mt-1">
                      {index === 0
                        ? "Recommended starting point"
                        : paper.minimumAction}
                    </p>
                  </div>
                  <div className="shrink-0 flex flex-wrap items-center gap-2">
                    <a
                      href={paperPdfUrl(paper)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline underline-offset-4"
                    >
                      Read PDF <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={!!startingPaperId || uploading}
                      onClick={() => void analyzeSavedPaper(paper)}
                    >
                      {startingPaperId === paper.id
                        ? "Starting…"
                        : "Find useful pages"}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
        {startingPaperId && (
          <p className="mt-3 rounded-xl bg-secondary/40 p-4 text-sm">
            Opening and preparing this paper for analysis…
          </p>
        )}
        {uploadMessage && (
          <p className="mt-3 rounded-xl bg-secondary/40 p-4 text-sm">
            {uploadMessage}
          </p>
        )}
        {error && (
          <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            {error}
          </p>
        )}
        <div className="mt-5 border-t border-border/60 pt-5">
          <p className="font-medium">Want help deciding what to read?</p>
          <div className="grid sm:grid-cols-3 gap-3 mt-3 text-sm">
            <div className="rounded-lg bg-secondary/35 p-3">
              <strong className="block mb-1">1. Choose a saved paper</strong>
              <span className="text-muted-foreground">
                Click “Find useful pages.” No download or re-upload needed.
              </span>
            </div>
            <div className="rounded-lg bg-secondary/35 p-3">
              <strong className="block mb-1">2. We check the pages</strong>
              <span className="text-muted-foreground">
                The paper is compared with your unfinished questions.
              </span>
            </div>
            <div className="rounded-lg bg-secondary/35 p-3">
              <strong className="block mb-1">3. Read only what helps</strong>
              <span className="text-muted-foreground">
                You get the useful section, page, and supporting passage.
              </span>
            </div>
          </div>
        </div>
        <label className="mt-5 flex items-center justify-between gap-4 rounded-xl border border-dashed border-border p-4 cursor-pointer">
          <span className="text-sm">
            <strong>
              {uploading ? "Adding your paper…" : "Have a different paper?"}
            </strong>
            <br />
            <span className="text-muted-foreground">
              Upload only when the paper is not already saved above.
            </span>
          </span>
          <Upload className="h-5 w-5 text-primary" />
          <input
            type="file"
            accept="application/pdf"
            disabled={uploading}
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void uploadPdf(file);
            }}
          />
        </label>
        {uploadMessage && (
          <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">
              Run this after your PDF has finished uploading.
            </p>
            <Button
              onClick={run}
              disabled={loading || uploading || !intention.criteria.length}
            >
              {loading
                ? "Finding useful pages…"
                : result
                  ? "Check again"
                  : "Find useful pages"}
            </Button>
          </div>
        )}
        {result?.decision === "INSUFFICIENT_EVIDENCE" && (
          <div className="mt-5 rounded-xl bg-secondary/40 p-5">
            <p className="font-medium">There isn’t enough here yet.</p>
            <p className="text-sm text-muted-foreground mt-1">
              Your saved papers don’t clearly answer the remaining questions.
              Add another source or refine what “done” means.
            </p>
          </div>
        )}
        {result?.contributions.map((contribution) => (
          <div
            key={`${contribution.paperId}-${contribution.criterionId}`}
            className="mt-5 rounded-xl border border-border/60 p-5 space-y-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs uppercase tracking-widest text-primary">
                  A useful place to start
                </p>
                <h4 className="text-xl mt-1">{contribution.paperTitle}</h4>
                <p className="text-sm text-muted-foreground mt-1">
                  Helps with:{" "}
                  {
                    intention.criteria.find(
                      (c) => c.id === contribution.criterionId,
                    )?.description
                  }
                </p>
              </div>
              <span className="text-sm">
                {contribution.recommendedPart} · ~
                {contribution.estimatedMinutes} min
              </span>
            </div>
            <p className="text-sm">{contribution.reason}</p>
            {contribution.claims.map((claim) => (
              <div key={claim.id} className="rounded-lg bg-secondary/35 p-4">
                <p className="text-xs uppercase tracking-widest text-muted-foreground mb-2">
                  {claim.verification === "SUPPORTED"
                    ? "Backed by this paper"
                    : claim.verification === "PARTIALLY_SUPPORTED"
                      ? "This paper supports part of this"
                      : claim.verification === "CONTRADICTED"
                        ? "This paper says something different"
                        : "Not clearly answered by this paper"}
                </p>
                <p>{claim.claim}</p>
              </div>
            ))}
            {contribution.evidence.map((evidence) => (
              <details key={evidence.chunkId} className="group">
                <summary className="cursor-pointer text-sm font-medium text-primary">
                  Read the supporting passage — {evidence.section}
                  {evidence.page ? `, page ${evidence.page}` : ""}
                </summary>
                <blockquote className="mt-3 border-l-2 border-primary/30 pl-4 text-sm leading-relaxed">
                  “{evidence.text}”
                </blockquote>
                <p className="text-xs text-muted-foreground mt-2">
                  Shown from the original paper so you can judge it for
                  yourself.
                </p>
              </details>
            ))}
          </div>
        ))}
      </div>
    </Section>
  );
}
function Section({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <section>
      <p className="text-xs uppercase tracking-widest text-muted-foreground mb-4">
        {label}
      </p>
      {children}
    </section>
  );
}

function DecisionFact({ label, value }: { label: string; value?: string }) {
  if (!value) return null;
  return (
    <div className="rounded-xl border border-border/60 bg-card/40 p-4">
      <p className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
        {label}
      </p>
      <p className="mt-2 text-base leading-snug">{value}</p>
    </div>
  );
}
function Page({ children }: { children: React.ReactNode }) {
  return (
    <div className="container mx-auto px-4 md:px-8 py-10 md:py-16 max-w-5xl">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="space-y-12"
      >
        {children}
      </motion.div>
    </div>
  );
}
function NotFound() {
  return (
    <Page>
      <FileQuestion className="h-8 w-8 text-muted-foreground" />
      <h1 className="text-4xl">That decision isn’t here.</h1>
      <Link href="/intentions">Return to decisions</Link>
    </Page>
  );
}
