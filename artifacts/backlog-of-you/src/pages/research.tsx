import { useState } from "react";
import { Link, useLocation } from "wouter";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clock3,
  FileText,
  FlaskConical,
  Plus,
  Sparkles,
  Upload,
} from "lucide-react";
import { Button } from "@workspace/backlog-ds/components/ui/button";
import { Input } from "@workspace/backlog-ds/components/ui/input";
import { Textarea } from "@workspace/backlog-ds/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@workspace/backlog-ds/components/ui/dialog";
import { initialResearchState } from "@/features/research/demo-data";
import {
  buildSession,
  decomposeDecision,
  prosecute,
  retrieve,
} from "@/features/research/rag";
import { daysWaiting, useResearchState } from "@/features/research/store";
import type {
  ResearchPaper,
  ResearchPriority,
} from "@/features/research/types";

const priorityCopy: Record<ResearchPriority, string> = {
  READ: "READ",
  SKIM: "SKIM",
  LATER: "LATER",
  ARCHIVE: "LIKELY SAFE TO ARCHIVE",
};
const priorityStyle: Record<ResearchPriority, string> = {
  READ: "bg-primary text-primary-foreground",
  SKIM: "bg-amber-100 text-amber-900",
  LATER: "bg-secondary text-muted-foreground",
  ARCHIVE: "border border-border text-muted-foreground",
};

export default function ResearchPage() {
  const [location] = useLocation();
  const id = location.match(/^\/research\/paper\/([^/]+)$/)?.[1];
  const research = useResearchState();
  if (id) {
    const paper = research.state.papers.find((value) => value.id === id);
    return paper ? (
      <PaperDetail
        paper={paper}
        papers={research.state.papers}
        focus={research.state.settings.focus}
        archived={research.state.archivedIds.includes(id)}
        onArchive={() => research.archivePaper(id)}
        onKeep={() => research.keepPaper(id)}
      />
    ) : (
      <ResearchNotFound />
    );
  }
  return <ResearchDashboard {...research} />;
}

function ResearchDashboard({
  state,
  setSettings,
  addPaper,
  addPdf,
  completeSession,
  backendConnected,
}: ReturnType<typeof useResearchState>) {
  const [editingFocus, setEditingFocus] = useState(false);
  const [budget, setBudget] = useState(30);
  const [showSession, setShowSession] = useState(false);
  const active = state.papers.filter(
    (paper) => !state.archivedIds.includes(paper.id),
  );
  const fullMinutes = active.reduce(
    (sum, paper) => sum + paper.estimatedMinutes * 4,
    0,
  );
  const focused = active.filter(
    (paper) => paper.priority === "READ" || paper.priority === "SKIM",
  );
  const session = buildSession(active, budget);

  if (showSession)
    return (
      <RecoverySession
        budget={budget}
        session={session}
        onBack={() => setShowSession(false)}
        onComplete={() =>
          completeSession(
            session.used,
            session.items.map((item) => item.id),
          )
        }
      />
    );

  return (
    <div className="container mx-auto px-4 md:px-8 py-10 md:py-16 max-w-6xl">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="space-y-14"
      >
        <section className="flex flex-col md:flex-row md:items-end justify-between gap-8 border-b border-border/50 pb-12">
          <div className="space-y-4 max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[.18em] text-primary">
              <FlaskConical className="h-4 w-4" /> Research mode
            </div>
            <h1 className="text-4xl md:text-6xl leading-[1.05]">
              Your research backlog,
              <br />
              <span className="italic text-primary/70">
                made readable again.
              </span>
            </h1>
            <p className="text-lg text-muted-foreground leading-relaxed max-w-xl">
              Spend your reading time where it matters. Every recommendation
              below is tied to a passage we can show you.
            </p>
          </div>
          <div className="flex flex-col items-end gap-2">
            <AddPaperDialog
              onAdd={addPaper}
              onAddPdf={addPdf}
              backendConnected={backendConnected}
            />
            <span className="text-xs text-muted-foreground">
              {backendConnected
                ? "Paper analysis is ready"
                : "Saved paper collection"}
            </span>
          </div>
        </section>

        <section className="grid lg:grid-cols-[1fr_320px] gap-10 lg:gap-16">
          <div className="space-y-10">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-px rounded-2xl overflow-hidden border border-border/50 bg-border/50">
              <Metric value={`${active.length}`} label="papers waiting" />
              <Metric value={formatMinutes(fullMinutes)} label="full reading" />
              <Metric value={`${focused.length}`} label="worth attention" />
              <Metric
                value={formatMinutes(
                  focused.reduce((sum, p) => sum + p.estimatedMinutes, 0),
                )}
                label="focused reading"
              />
            </div>

            <div className="space-y-5">
              <div className="flex items-end justify-between gap-4">
                <div>
                  <h2 className="text-3xl">Worth your attention now</h2>
                  <p className="text-muted-foreground mt-1">
                    The smallest useful reading, not the whole pile.
                  </p>
                </div>
                <span className="text-sm text-muted-foreground">
                  Real papers and sources
                </span>
              </div>
              <div className="divide-y divide-border/50 border-y border-border/50">
                {active.map((paper) => (
                  <PaperRow key={paper.id} paper={paper} />
                ))}
              </div>
            </div>
          </div>

          <aside className="space-y-8">
            <div className="rounded-2xl border border-border/60 bg-card/50 p-6 space-y-5">
              <div className="flex items-center justify-between">
                <p className="text-xs uppercase tracking-widest text-muted-foreground">
                  Current research focus
                </p>
                <button
                  onClick={() => setEditingFocus(!editingFocus)}
                  className="text-xs text-primary hover:underline"
                >
                  {editingFocus ? "Done" : "Update"}
                </button>
              </div>
              {editingFocus ? (
                <div className="space-y-3">
                  <Textarea
                    value={state.settings.focus}
                    onChange={(e) =>
                      setSettings({ ...state.settings, focus: e.target.value })
                    }
                  />
                  <Textarea
                    value={state.settings.question}
                    onChange={(e) =>
                      setSettings({
                        ...state.settings,
                        question: e.target.value,
                      })
                    }
                  />
                </div>
              ) : (
                <>
                  <p className="font-serif text-xl leading-snug">
                    {state.settings.focus}
                  </p>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    Trying to figure out: {state.settings.question}
                  </p>
                </>
              )}
            </div>
            <div className="rounded-2xl bg-foreground text-background p-6 space-y-6">
              <div>
                <p className="text-xs uppercase tracking-widest opacity-60 mb-2">
                  How much time do you have?
                </p>
                <h3 className="text-2xl">Build a reading recovery.</h3>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {[15, 30, 60, 120].map((value) => (
                  <button
                    key={value}
                    onClick={() => setBudget(value)}
                    className={`rounded-full px-3 py-2 text-sm transition ${budget === value ? "bg-background text-foreground" : "bg-background/10 hover:bg-background/20"}`}
                  >
                    {value < 60 ? `${value}m` : `${value / 60}h`}
                  </button>
                ))}
                <button
                  onClick={() => setBudget(240)}
                  className={`col-span-2 rounded-full px-3 py-2 text-sm ${budget === 240 ? "bg-background text-foreground" : "bg-background/10"}`}
                >
                  Weekend
                </button>
              </div>
              <Button
                onClick={() => setShowSession(true)}
                className="w-full bg-background text-foreground hover:bg-background/90 gap-2"
              >
                Build my reading session <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </aside>
        </section>
      </motion.div>
    </div>
  );
}

function PaperRow({ paper }: { paper: ResearchPaper }) {
  return (
    <Link
      href={`/research/paper/${paper.id}`}
      className="group grid md:grid-cols-[1fr_auto] gap-4 py-6 hover:px-3 transition-all"
    >
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2 mb-2">
          <span
            className={`rounded-full px-2.5 py-1 text-[10px] tracking-wider ${priorityStyle[paper.priority]}`}
          >
            {priorityCopy[paper.priority]}
            {paper.priority === "READ" || paper.priority === "SKIM"
              ? ` — ${paper.estimatedMinutes} MIN`
              : ""}
          </span>
          {paper.labels.slice(0, 2).map((label) => (
            <span key={label} className="text-xs text-muted-foreground">
              • {label}
            </span>
          ))}
        </div>
        <h3 className="text-xl md:text-2xl group-hover:text-primary transition-colors">
          {paper.title}
        </h3>
        <p className="mt-2 text-sm text-muted-foreground">
          <span className="italic">You saved it to:</span> {paper.reasonSaved}
        </p>
      </div>
      <div className="flex md:flex-col items-center md:items-end justify-between gap-3 text-xs text-muted-foreground">
        <span>Saved {daysWaiting(paper.dateSaved)} days ago</span>
        <ArrowRight className="h-4 w-4 opacity-0 group-hover:opacity-100 transition-opacity" />
      </div>
    </Link>
  );
}

function PaperDetail({
  paper,
  papers,
  focus,
  archived,
  onArchive,
  onKeep,
}: {
  paper: ResearchPaper;
  papers: ResearchPaper[];
  focus: string;
  archived: boolean;
  onArchive: () => void;
  onKeep: () => void;
}) {
  const [evidenceId, setEvidenceId] = useState<string | null>(null);
  const [showDecision, setShowDecision] = useState(false);
  const evidence = paper.chunks.find((chunk) => chunk.id === evidenceId);
  const verified = paper.claims.filter(
    (claim) =>
      claim.verification === "SUPPORTED" ||
      claim.verification === "PARTIALLY_SUPPORTED",
  );
  const retrieved = retrieve(paper.chunks, `${focus} ${paper.reasonSaved}`, 9);
  const overlap = papers.filter(
    (other) =>
      other.id !== paper.id &&
      other.themes.some((theme) => paper.themes.includes(theme)),
  ).length;

  return (
    <div className="container mx-auto px-4 md:px-8 py-10 md:py-16 max-w-4xl">
      <Link
        href="/research"
        className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground mb-10"
      >
        <ArrowLeft className="h-4 w-4" /> Research backlog
      </Link>
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="space-y-12"
      >
        <header className="space-y-4 border-b border-border/50 pb-10">
          <p className="text-sm uppercase tracking-widest text-primary/70">
            You saved this {daysWaiting(paper.dateSaved)} days ago.
          </p>
          {paper.sourceUrl ? (
            <a
              href={paper.sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-block text-primary hover:underline underline-offset-4"
            >
              <h1 className="text-4xl md:text-5xl leading-tight">
                {paper.title}
              </h1>
            </a>
          ) : (
            <h1 className="text-4xl md:text-5xl leading-tight">
              {paper.title}
            </h1>
          )}
          <p className="text-muted-foreground">
            {paper.authors.join(", ")} {paper.year ? `· ${paper.year}` : ""}
          </p>
        </header>
        <Section title="Why you saved it">
          <blockquote className="border-l-2 border-primary/30 pl-5 text-xl italic text-muted-foreground">
            {paper.reasonSaved}
          </blockquote>
        </Section>
        <Section title="Why it may matter now">
          <p className="text-lg leading-relaxed">{paper.whyNow}</p>
        </Section>
        {paper.uniqueValue.length > 0 && (
          <Section title="What appears unique">
            <ul className="grid sm:grid-cols-2 gap-3">
              {paper.uniqueValue.map((value) => (
                <li
                  key={value}
                  className="rounded-xl bg-secondary/40 p-4 flex gap-3"
                >
                  <Sparkles className="h-4 w-4 text-primary mt-1" /> {value}
                </li>
              ))}
            </ul>
          </Section>
        )}
        {paper.missingInformation.length > 0 && (
          <div className="rounded-2xl border border-amber-300/60 bg-amber-50/50 p-6">
            <p className="font-medium mb-2">I don't know yet.</p>
            <p className="text-sm text-muted-foreground mb-3">
              Not enough evidence for a stronger recommendation. I could not
              verify:
            </p>
            <ul className="text-sm space-y-1">
              {paper.missingInformation.map((item) => (
                <li key={item}>— {item}</li>
              ))}
            </ul>
          </div>
        )}
        <Section title="Suggested reading">
          <div className="rounded-2xl bg-foreground text-background p-7 md:p-9">
            <p className="text-sm opacity-60 mb-2">
              Don't read the whole paper.
            </p>
            <h3 className="text-3xl mb-6">Read these parts.</h3>
            <div className="space-y-3">
              {paper.recommendedSections.map((section, index) => (
                <div
                  key={section}
                  className="flex items-center justify-between border-t border-background/15 pt-3"
                >
                  <span>{section}</span>
                  {paper.chunks[index] && (
                    <button
                      onClick={() => setEvidenceId(paper.chunks[index]!.id)}
                      className="text-xs underline underline-offset-4 opacity-70 hover:opacity-100"
                    >
                      Show evidence
                    </button>
                  )}
                </div>
              ))}
            </div>
            <div className="flex items-center gap-2 mt-7 text-sm">
              <Clock3 className="h-4 w-4" /> Approximately{" "}
              {paper.estimatedMinutes} minutes
            </div>
          </div>
        </Section>
        <Section title="Recommendation">
          <div className="flex flex-wrap items-center justify-between gap-5">
            <div>
              <span
                className={`inline-flex rounded-full px-4 py-2 text-xs tracking-widest ${priorityStyle[paper.priority]}`}
              >
                {priorityCopy[paper.priority]}
              </span>
              <p className="mt-3 text-muted-foreground">
                {paper.priority === "ARCHIVE"
                  ? "You've probably learned most of this elsewhere already."
                  : "Still worth coming back to."}
              </p>
            </div>
            <div className="flex gap-3">
              {paper.priority === "ARCHIVE" && (
                <Button
                  variant="outline"
                  onClick={archived ? onKeep : onArchive}
                >
                  {archived ? "Keep anyway" : "Archive"}
                </Button>
              )}
              <Button
                variant="outline"
                onClick={() => setShowDecision(!showDecision)}
              >
                Show how this was decided
              </Button>
            </div>
          </div>
        </Section>
        {showDecision && (
          <div className="rounded-2xl border border-border p-7 space-y-4">
            <h3 className="text-2xl">
              Why Backlog recommended {paper.priority}
            </h3>
            <ol className="space-y-2 text-sm text-muted-foreground">
              <li>
                1. Decomposed the decision into{" "}
                {decomposeDecision(paper, focus).length} evidence questions.
              </li>
              <li>
                2. Retrieved {retrieved.length} relevant, section-aware
                passages.
              </li>
              <li>
                3. Verified {verified.length}/{paper.claims.length} displayable
                claims against source passages.
              </li>
              <li>
                4. Compared this paper against {papers.length - 1} papers in
                your backlog.
              </li>
              <li>
                5. Found {paper.uniqueValue.length || "no"} unique contribution
                {paper.uniqueValue.length === 1 ? "" : "s"} and{" "}
                {paper.missingInformation.length || "no"} missing evidence
                fields.
              </li>
              <li>
                6. Found {overlap} papers with related themes; similarity alone
                was not treated as redundancy.
              </li>
            </ol>
          </div>
        )}
      </motion.div>
      <Dialog
        open={!!evidence}
        onOpenChange={(open) => !open && setEvidenceId(null)}
      >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Verified evidence</DialogTitle>
            <DialogDescription>
              This passage is source evidence, not a generated summary.
            </DialogDescription>
          </DialogHeader>
          {evidence && (
            <div className="space-y-4">
              <dl className="grid grid-cols-[90px_1fr] gap-2 text-sm">
                <dt className="text-muted-foreground">Paper</dt>
                <dd>{paper.title}</dd>
                <dt className="text-muted-foreground">Section</dt>
                <dd>{evidence.section}</dd>
                <dt className="text-muted-foreground">Page</dt>
                <dd>{evidence.page ?? "Not available"}</dd>
              </dl>
              <blockquote className="rounded-xl bg-secondary/50 p-5 leading-relaxed">
                “{evidence.text}”
              </blockquote>
              {(() => {
                const result = prosecute(
                  paper.claims.find((c) =>
                    c.evidenceChunkIds.includes(evidence.id),
                  )?.text ?? evidence.text,
                  [evidence],
                );
                return (
                  <p className="text-xs text-muted-foreground">
                    Citation Prosecutor:{" "}
                    <strong className="text-foreground">{result.status}</strong>{" "}
                    · {Math.round(result.confidence * 100)}% confidence
                  </p>
                );
              })()}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function AddPaperDialog({
  onAdd,
  onAddPdf,
  backendConnected,
}: {
  onAdd: (paper: ResearchPaper) => void;
  onAddPdf: (file: File, title: string, reasonSaved: string) => Promise<void>;
  backendConnected: boolean;
}) {
  const [open, setOpen] = useState(false),
    [title, setTitle] = useState(""),
    [text, setText] = useState(""),
    [reason, setReason] = useState(""),
    [file, setFile] = useState<File | null>(null),
    [saving, setSaving] = useState(false),
    [error, setError] = useState("");
  const reset = () => {
    setOpen(false);
    setTitle("");
    setText("");
    setReason("");
    setFile(null);
    setError("");
  };
  const save = async () => {
    if ((!title.trim() && !file) || (!text.trim() && !file)) return;
    setSaving(true);
    setError("");
    try {
      if (file) await onAddPdf(file, title.trim(), reason.trim());
      else {
        const id = `paper-${Date.now()}`;
        const paragraphs = text.split(/\n\s*\n/).filter(Boolean);
        const chunks = paragraphs.map((value, index) => ({
          id: `${id}-c${index + 1}`,
          paperId: id,
          page: null,
          section: index === 0 ? "Abstract" : `Section ${index + 1}`,
          text: value.trim(),
        }));
        onAdd({
          id,
          title: title.trim(),
          authors: [],
          year: null,
          dateSaved: new Date().toISOString(),
          reasonSaved: reason.trim() || "No original intention captured.",
          priority: "LATER",
          estimatedMinutes: Math.max(
            5,
            Math.ceil(text.split(/\s+/).length / 180),
          ),
          themes: [],
          recommendedSections: [],
          whyNow: backendConnected
            ? "Evidence analysis queued."
            : "Saved locally — source analysis has not been run.",
          uniqueValue: [],
          missingInformation: ["analysis pending"],
          labels: [backendConnected ? "processing" : "offline item"],
          chunks,
          claims: [],
        });
      }
      reset();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Could not add this paper",
      );
    } finally {
      setSaving(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="lg" className="rounded-full gap-2">
          <Plus className="h-4 w-4" /> Add research paper
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="text-2xl">
            Save a paper with its intention.
          </DialogTitle>
          <DialogDescription>
            {backendConnected
              ? "PDFs and pasted text enter the evidence-first analysis pipeline."
              : "The API is offline. Pasted text can be saved locally, but it will not be presented as analyzed evidence."}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <label className="text-sm mb-1.5 block">Paper title</label>
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="What is the paper called?"
            />
          </div>
          <div>
            <label className="text-sm mb-1.5 block">
              What caught your attention?{" "}
              <span className="text-muted-foreground">Optional</span>
            </label>
            <Input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Could be useful for my policy-conflict paper."
            />
          </div>
          <div>
            <label className="text-sm mb-1.5 block">
              Abstract or paper text
            </label>
            <Textarea
              className="min-h-40"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Paste the abstract or extracted text here…"
              disabled={!!file}
            />
          </div>
          <label
            className={`rounded-xl border border-dashed border-border p-5 flex items-center gap-3 text-sm ${backendConnected ? "cursor-pointer" : "opacity-50"}`}
          >
            <Upload className="h-5 w-5" />
            <span>
              <strong>{file ? file.name : "Upload PDF"}</strong>
              <br />
              {backendConnected
                ? "Pages and source locations will be preserved."
                : "Connect the research API to analyze PDFs."}
            </span>
            <input
              type="file"
              accept="application/pdf"
              className="hidden"
              disabled={!backendConnected}
              onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            />
          </label>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <Button
            onClick={save}
            disabled={
              saving || (!file && (!title.trim() || text.trim().length < 80))
            }
            className="w-full"
          >
            {saving
              ? "Adding to the evidence pipeline…"
              : "Save to research backlog"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function RecoverySession({
  budget,
  session,
  onBack,
  onComplete,
}: {
  budget: number;
  session: ReturnType<typeof buildSession>;
  onBack: () => void;
  onComplete: () => void;
}) {
  const [completed, setCompleted] = useState(false);
  if (completed)
    return (
      <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center p-6">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="max-w-lg text-center space-y-6"
        >
          <Check className="h-10 w-10 mx-auto text-primary" />
          <h1 className="text-5xl">You made a dent.</h1>
          <p className="text-xl text-muted-foreground">
            {session.used} minutes · {session.items.length} papers progressed
            <br />
            Your research backlog is a little lighter.
          </p>
          <Button onClick={onBack} size="lg" className="rounded-full">
            Done for today
          </Button>
        </motion.div>
      </div>
    );
  return (
    <div className="container mx-auto px-4 md:px-8 py-10 md:py-16 max-w-3xl">
      <button
        onClick={onBack}
        className="inline-flex items-center gap-2 text-sm text-muted-foreground mb-10"
      >
        <ArrowLeft className="h-4 w-4" /> Research backlog
      </button>
      <div className="space-y-10">
        <header>
          <p className="text-sm uppercase tracking-widest text-primary/70 mb-3">
            Your {budget}-minute research recovery
          </p>
          <h1 className="text-4xl md:text-5xl">
            Only what deserves your time.
          </h1>
        </header>
        <div className="space-y-5">
          {session.items.map((paper, index) => (
            <div
              key={paper.id}
              className="rounded-2xl border border-border/60 p-6"
            >
              <div className="flex gap-4">
                <span className="font-serif text-3xl text-primary/50">
                  {index + 1}
                </span>
                <div className="flex-1">
                  <h2 className="text-2xl">{paper.title}</h2>
                  <p className="text-sm mt-3">
                    <strong>Read:</strong>{" "}
                    {paper.recommendedSections.join(" · ")}
                  </p>
                  <p className="text-sm text-muted-foreground mt-2">
                    Why now: {paper.whyNow}
                  </p>
                  <p className="text-sm mt-4 inline-flex items-center gap-2">
                    <Clock3 className="h-4 w-4" /> {paper.sessionMinutes} min
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
        <div className="flex justify-between text-sm border-t border-border pt-6">
          <span>
            {session.used} minutes used · {session.items.length} papers
            progressed
          </span>
          <span>
            {initialResearchState.papers.length - session.items.length} papers
            can wait
          </span>
        </div>
        <Button
          onClick={() => {
            onComplete();
            setCompleted(true);
          }}
          size="lg"
          className="w-full rounded-full"
        >
          Start this recovery
        </Button>
      </div>
    </div>
  );
}

function Metric({ value, label }: { value: string; label: string }) {
  return (
    <div className="bg-background p-5">
      <p className="font-serif text-3xl">{value}</p>
      <p className="text-xs text-muted-foreground mt-1">{label}</p>
    </div>
  );
}
function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section>
      <p className="text-xs uppercase tracking-widest text-muted-foreground mb-4">
        {title}
      </p>
      {children}
    </section>
  );
}
function ResearchNotFound() {
  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center">
      <FileText className="h-8 w-8 text-muted-foreground mb-4" />
      <h1 className="text-3xl">That paper isn't here.</h1>
      <Link href="/research" className="mt-5 text-primary">
        Return to research backlog
      </Link>
    </div>
  );
}
function formatMinutes(minutes: number) {
  const hours = Math.floor(minutes / 60),
    rest = minutes % 60;
  return hours ? `${hours}h ${rest ? `${rest}m` : ""}`.trim() : `${rest}m`;
}
