import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowUp,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Sparkles,
} from "lucide-react";
import { Link } from "wouter";
import { Button } from "@workspace/backlog-ds/components/ui/button";
import { Textarea } from "@workspace/backlog-ds/components/ui/textarea";
import { useIntentionState } from "@/features/intentions/store";
import { memoryUserId } from "@/features/memory/client";

type Citation = {
  chunkId: number;
  chunkKey: string;
  paperId: number;
  paperTitle: string;
  sourceUrl?: string | null;
  section: string;
  page: number | null;
  excerpt: string;
};

type AssistantAnswer = {
  status: "SUPPORTED" | "PARTIALLY_SUPPORTED" | "INSUFFICIENT_EVIDENCE";
  answer: string;
  citations: Citation[];
  rememberedContext: string[];
  suggestedQuestions: string[];
};

type Message =
  | { id: string; role: "user"; content: string }
  | ({ id: string; role: "assistant" } & AssistantAnswer);

const starters = [
  "What do my saved sources say about this?",
  "What is still missing before this feels done?",
  "Which source should I use next, and why?",
];

function promptsFor(kind?: string) {
  if (kind === "DECIDE")
    return [
      "What options does this resource help me compare?",
      "What trade-offs should shape my choice?",
      "What does this support strongly enough for me to decide?",
    ];
  if (kind === "BUILD")
    return [
      "Turn the useful parts into a practical outline.",
      "What should I create from this resource?",
      "What details are still missing before I can make it?",
    ];
  if (kind === "DO")
    return [
      "Walk me through the steps I should take.",
      "What should I verify before I run this?",
      "What result should I record when I finish?",
    ];
  return [
    "Explain the main idea in plain language.",
    "Which part should I focus on for my current goal?",
    "What limitations or conditions should I keep in mind?",
  ];
}

function messageKey(intentionId: string, resourceId?: string) {
  return `backlog-assistant-v1-${intentionId}-${resourceId ?? "all"}`;
}

export default function AssistantPage() {
  const { state } = useIntentionState();
  const intentions = state.intentions.filter(
    (item) => item.status === "ACTIVE",
  );
  const initialParams = useMemo(
    () => new URLSearchParams(window.location.search),
    [],
  );
  const initialResourceId = initialParams.get("resource") ?? "";
  const availableMinutes = Number(initialParams.get("minutes")) || undefined;
  const [intentionId, setIntentionId] = useState(
    initialParams.get("intention") ?? intentions[0]?.id ?? "",
  );
  const intention = useMemo(
    () => intentions.find((item) => item.id === intentionId),
    [intentions, intentionId],
  );
  const selectedResource = useMemo(
    () =>
      state.resources.find(
        (item) =>
          item.id === initialResourceId && item.intentionId === intentionId,
      ),
    [state.resources, initialResourceId, intentionId],
  );
  const [messages, setMessages] = useState<Message[]>([]);
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const resourcePrompts = promptsFor(selectedResource?.actionKind);
  const nextStepsHref = intention
    ? `/intentions/${intention.id}?view=plan${availableMinutes ? `&minutes=${availableMinutes}` : ""}`
    : "/intentions";

  useEffect(() => {
    if (!intentionId) return;
    try {
      setMessages(
        JSON.parse(
          localStorage.getItem(messageKey(intentionId, selectedResource?.id)) ??
            "[]",
        ) as Message[],
      );
    } catch {
      setMessages([]);
    }
  }, [intentionId, selectedResource?.id]);

  useEffect(() => {
    if (!intentionId) return;
    localStorage.setItem(
      messageKey(intentionId, selectedResource?.id),
      JSON.stringify(messages),
    );
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [intentionId, messages, selectedResource?.id]);

  async function ask(text = question) {
    const cleaned = text.trim();
    if (!cleaned || loading) return;
    const userMessage: Message = {
      id: crypto.randomUUID(),
      role: "user",
      content: cleaned,
    };
    const prior = messages.slice(-6).map((message) => ({
      role: message.role,
      content: message.role === "user" ? message.content : message.answer,
    }));
    setMessages((current) => [...current, userMessage]);
    setQuestion("");
    setError("");
    setLoading(true);
    try {
      const response = await fetch("/api/research/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: cleaned,
          userId: memoryUserId(),
          history: prior,
          intention: intention
            ? {
                id: intention.id,
                title: intention.title,
                purpose: intention.inferredPurpose,
                criteria: intention.criteria.map((criterion) => ({
                  id: criterion.id,
                  description: criterion.description,
                  status: criterion.status,
                })),
              }
            : undefined,
          resource: selectedResource
            ? {
                id: selectedResource.id,
                title: selectedResource.title,
                url: selectedResource.url,
                action: selectedResource.minimumAction,
                recommendedPart: selectedResource.recommendedPart,
                minutes: availableMinutes,
              }
            : undefined,
        }),
      });
      const responseBody = await response.text();
      let payload: (AssistantAnswer & { error?: string }) | undefined;
      if (responseBody.trim()) {
        try {
          payload = JSON.parse(responseBody) as AssistantAnswer & {
            error?: string;
          };
        } catch {
          throw new Error(
            "The answer service returned an unreadable response. Please try again shortly.",
          );
        }
      }
      if (!response.ok)
        throw new Error(
          payload?.error ||
            "The saved-resource answer service is not available right now. Please try again shortly.",
        );
      if (!payload)
        throw new Error(
          "The saved-resource answer service did not return an answer. Please try again shortly.",
        );
      setMessages((current) => [
        ...current,
        { id: crypto.randomUUID(), role: "assistant", ...payload },
      ]);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Could not answer right now",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-background">
      <section className="border-b border-border/50">
        <div className="container mx-auto max-w-5xl px-5 py-10 md:px-8 md:py-14">
          {selectedResource && intention && (
            <Link
              href={nextStepsHref}
              className="mb-7 inline-flex items-center gap-2 text-sm text-muted-foreground transition hover:text-foreground"
            >
              <ArrowLeft className="h-4 w-4" /> Back to next steps
            </Link>
          )}
          <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
            <div className="max-w-2xl">
              <p className="mb-3 text-xs font-semibold uppercase tracking-[0.24em] text-primary">
                {selectedResource
                  ? "Ask about this resource"
                  : "Ask your backlog"}
              </p>
              <h1 className="font-serif text-4xl tracking-tight text-foreground md:text-6xl">
                Find the answer you saved.
              </h1>
              <p className="mt-4 text-lg leading-relaxed text-muted-foreground">
                {selectedResource
                  ? "Ask while you read, watch, or explore. Answers stay grounded in this resource and point back to the passages available from it."
                  : "Ask about an unfinished intention. Every answer points back to the exact passages in your saved papers."}
              </p>
            </div>
            {!selectedResource && intentions.length > 0 && (
              <label className="grid min-w-64 gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                Asking about
                <select
                  value={intentionId}
                  onChange={(event) => setIntentionId(event.target.value)}
                  className="h-11 rounded-md border border-border bg-background px-3 text-sm font-normal normal-case tracking-normal text-foreground outline-none focus:ring-2 focus:ring-primary/30"
                >
                  {intentions.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.title}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        </div>
      </section>

      <div className="container mx-auto max-w-5xl px-5 py-8 md:px-8">
        {selectedResource && (
          <div className="mb-8 grid overflow-hidden rounded-3xl border border-primary/30 bg-primary/5 md:grid-cols-[1.25fr_0.75fr]">
            <div className="p-6 md:p-8">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
                In focus now
                {availableMinutes
                  ? ` · ${availableMinutes} minutes available`
                  : ""}
              </p>
              <h2 className="mt-2 font-serif text-2xl text-foreground">
                {selectedResource.title}
              </h2>
              <p className="mt-2 text-sm text-muted-foreground">
                {selectedResource.minimumAction}
              </p>
              {selectedResource.recommendedPart && (
                <p className="mt-4 border-l-2 border-primary/40 pl-4 text-sm leading-relaxed text-foreground">
                  Focus on: {selectedResource.recommendedPart}
                </p>
              )}
              {selectedResource.url && (
                <Button asChild variant="outline" className="mt-5">
                  <a
                    href={selectedResource.url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open resource <ExternalLink className="ml-2 h-4 w-4" />
                  </a>
                </Button>
              )}
            </div>
            <div className="border-t border-primary/20 bg-background/55 p-6 md:border-l md:border-t-0 md:p-8">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                Why this now
              </p>
              <p className="mt-3 text-sm leading-relaxed text-foreground">
                This is the smallest useful step Backlog found for moving your
                intention forward with the time you have.
              </p>
              {intention && (
                <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
                  Toward: {intention.title}
                </p>
              )}
            </div>
          </div>
        )}
        {!messages.length ? (
          <div className="grid gap-8 py-8 md:grid-cols-[1fr_1.1fr] md:py-14">
            <div className="rounded-3xl bg-foreground p-8 text-background md:p-10">
              <Sparkles className="mb-12 h-6 w-6 text-primary" />
              <p className="font-serif text-3xl leading-tight md:text-4xl">
                I’ll use what you saved—not make up what isn’t there.
              </p>
              <p className="mt-5 text-sm leading-relaxed text-background/65">
                If this resource does not support an answer, I’ll tell you what
                is missing instead.
              </p>
            </div>
            <div className="flex flex-col justify-center gap-3">
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
                Try asking
              </p>
              {(selectedResource ? resourcePrompts : starters).map(
                (starter) => (
                  <button
                    key={starter}
                    onClick={() => void ask(starter)}
                    className="group flex items-center justify-between rounded-2xl border border-border bg-card p-5 text-left text-base text-foreground transition hover:border-primary/50 hover:bg-primary/5"
                  >
                    {starter}
                    <ArrowUp className="h-4 w-4 rotate-45 text-primary transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </button>
                ),
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-8 pb-8">
            {messages.map((message) =>
              message.role === "user" ? (
                <div
                  key={message.id}
                  className="ml-auto max-w-2xl rounded-3xl bg-secondary px-6 py-5 text-foreground"
                >
                  {message.content}
                </div>
              ) : (
                <article key={message.id} className="max-w-4xl">
                  <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.15em] text-muted-foreground">
                    <span
                      className={`h-2 w-2 rounded-full ${message.status === "SUPPORTED" ? "bg-emerald-600" : message.status === "PARTIALLY_SUPPORTED" ? "bg-amber-500" : "bg-muted-foreground"}`}
                    />
                    {message.status === "SUPPORTED"
                      ? "Supported by your sources"
                      : message.status === "PARTIALLY_SUPPORTED"
                        ? "Partly supported"
                        : "Not enough in your sources"}
                  </div>
                  <p className="font-serif text-2xl leading-relaxed text-foreground md:text-3xl">
                    {message.answer}
                  </p>
                  {message.citations.length > 0 && (
                    <div className="mt-6 grid gap-3 md:grid-cols-2">
                      {message.citations.map((citation) => {
                        const body = (
                          <>
                            <div className="flex items-start justify-between gap-4">
                              <BookOpen className="mt-1 h-4 w-4 shrink-0 text-primary" />
                              {citation.sourceUrl && (
                                <ExternalLink className="h-4 w-4 shrink-0 text-muted-foreground" />
                              )}
                            </div>
                            <p className="mt-4 font-medium text-foreground">
                              {citation.paperTitle}
                            </p>
                            <p className="mt-1 text-xs uppercase tracking-[0.12em] text-muted-foreground">
                              {citation.section}
                              {citation.page ? ` · Page ${citation.page}` : ""}
                            </p>
                            <p className="mt-3 line-clamp-4 text-sm leading-relaxed text-muted-foreground">
                              “{citation.excerpt}”
                            </p>
                          </>
                        );
                        return citation.sourceUrl ? (
                          <a
                            key={citation.chunkId}
                            href={citation.sourceUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="rounded-2xl border border-border bg-card p-5 transition hover:border-primary/50"
                          >
                            {body}
                          </a>
                        ) : (
                          <div
                            key={citation.chunkId}
                            className="rounded-2xl border border-border bg-card p-5"
                          >
                            {body}
                          </div>
                        );
                      })}
                    </div>
                  )}
                  {message.rememberedContext.length > 0 && (
                    <details className="mt-4 text-sm text-muted-foreground">
                      <summary className="cursor-pointer text-primary">
                        Progress I kept in mind
                      </summary>
                      <ul className="mt-2 space-y-1 pl-5">
                        {message.rememberedContext.map((memory) => (
                          <li key={memory}>{memory}</li>
                        ))}
                      </ul>
                    </details>
                  )}
                  {message.suggestedQuestions.length > 0 && (
                    <div className="mt-5 flex flex-wrap gap-2">
                      {message.suggestedQuestions.map((suggestion) => (
                        <button
                          key={suggestion}
                          onClick={() => void ask(suggestion)}
                          className="rounded-full border border-border px-4 py-2 text-sm text-muted-foreground transition hover:border-primary/50 hover:text-foreground"
                        >
                          {suggestion}
                        </button>
                      ))}
                    </div>
                  )}
                </article>
              ),
            )}
            {loading && (
              <div className="flex items-center gap-3 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin text-primary" />
                Checking the passages behind your saved papers…
              </div>
            )}
            <div ref={endRef} />
          </div>
        )}

        {error && (
          <p className="mb-4 rounded-xl bg-destructive/10 p-4 text-sm text-destructive">
            {error}
          </p>
        )}
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void ask();
          }}
          className="sticky bottom-4 rounded-3xl border border-border bg-background/95 p-3 shadow-xl backdrop-blur"
        >
          <div className="flex items-end gap-3">
            <Textarea
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  void ask();
                }
              }}
              placeholder={
                selectedResource
                  ? "Ask a question about this resource…"
                  : "Ask what your saved sources say…"
              }
              className="min-h-12 resize-none border-0 bg-transparent shadow-none focus-visible:ring-0"
            />
            <Button
              type="submit"
              size="icon"
              disabled={loading || question.trim().length < 3}
              className="h-11 w-11 shrink-0 rounded-full"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ArrowUp className="h-4 w-4" />
              )}
            </Button>
          </div>
        </form>
        {selectedResource && intention && (
          <div className="mt-6 flex flex-col gap-4 rounded-2xl bg-foreground p-6 text-background sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
              <div>
                <p className="font-medium">Ready to record what changed?</p>
                <p className="mt-1 text-sm text-background/65">
                  Return to the intention to save your decision, learning,
                  creation, or completed action.
                </p>
              </div>
            </div>
            <Button asChild variant="secondary" className="shrink-0">
              <Link href={nextStepsHref}>Record my progress</Link>
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
