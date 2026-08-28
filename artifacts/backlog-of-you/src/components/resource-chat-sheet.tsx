import { FormEvent, useRef, useState } from "react";
import {
  ArrowUp,
  BookOpen,
  ExternalLink,
  Loader2,
  Sparkles,
} from "lucide-react";
import { Button } from "@workspace/backlog-ds/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@workspace/backlog-ds/components/ui/sheet";
import { Textarea } from "@workspace/backlog-ds/components/ui/textarea";
import type { Intention, IntentionResource } from "@/features/intentions/types";
import { memoryUserId } from "@/features/memory/client";

type Citation = {
  chunkId: number;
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

function promptsFor(kind?: string) {
  if (kind === "DECIDE")
    return [
      "Which option best fits ADR-042 and SEC-19?",
      "What trade-off would I be accepting with this option?",
      "What evidence is still missing before Friday’s review?",
    ];
  if (kind === "BUILD")
    return [
      "Draft the decision and risks sections of the RFC.",
      "Which owners, rollout checks, and rollback triggers belong in it?",
      "Which claims in the RFC still need evidence?",
    ];
  if (kind === "DO")
    return [
      "Turn PERF-88 into a step-by-step test plan.",
      "How should I test thread_id, restart recovery, and duplicate side effects?",
      "What result would be strong enough to proceed?",
    ];
  return [
    "What does this change about the LangGraph decision?",
    "Which exact API or identifier should the team verify?",
    "What does this source not prove?",
  ];
}

export function ResourceChatSheet({
  open,
  onOpenChange,
  intention,
  resource,
  availableMinutes,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  intention: Intention;
  resource: IntentionResource;
  availableMinutes: number;
}) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const prompts = promptsFor(resource.actionKind);

  async function ask(text = question) {
    const cleaned = text.trim();
    if (!cleaned || loading) return;
    const prior = messages.slice(-6).map((message) => ({
      role: message.role,
      content: message.role === "user" ? message.content : message.answer,
    }));
    setMessages((current) => [
      ...current,
      { id: crypto.randomUUID(), role: "user", content: cleaned },
    ]);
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
          intention: {
            id: intention.id,
            title: intention.title,
            purpose: intention.inferredPurpose,
            criteria: intention.criteria.map((criterion) => ({
              id: criterion.id,
              description: criterion.description,
              status: criterion.status,
            })),
          },
          resource: {
            id: resource.id,
            title: resource.title,
            url: resource.url,
            action: resource.minimumAction,
            recommendedPart: resource.recommendedPart,
            minutes: availableMinutes,
            savedEvidence: resource.contributions.map((contribution) => ({
              criterion:
                intention.criteria.find(
                  (criterion) => criterion.id === contribution.criterionId,
                )?.description ?? contribution.criterionId,
              evidence: contribution.evidence,
              coverage: contribution.coverage,
            })),
          },
        }),
      });
      const body = await response.text();
      let payload: (AssistantAnswer & { error?: string }) | undefined;
      if (body.trim()) {
        try {
          payload = JSON.parse(body) as AssistantAnswer & { error?: string };
        } catch {
          throw new Error(
            "The answer service returned an unreadable response.",
          );
        }
      }
      if (!response.ok)
        throw new Error(
          payload?.error ?? "The answer service is unavailable right now.",
        );
      if (!payload?.answer)
        throw new Error("The answer service did not return an answer.");
      setMessages((current) => [
        ...current,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          status: payload.status,
          answer: payload.answer,
          citations: payload.citations ?? [],
          rememberedContext: payload.rememberedContext ?? [],
          suggestedQuestions: payload.suggestedQuestions ?? [],
        },
      ]);
      requestAnimationFrame(() =>
        endRef.current?.scrollIntoView({ behavior: "smooth" }),
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "I couldn’t answer that right now.",
      );
    } finally {
      setLoading(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void ask();
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex h-full w-[min(94vw,42rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-none"
      >
        <SheetHeader className="border-b border-border/60 px-6 py-6 pr-14">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">
            Ask about this resource
          </p>
          <SheetTitle className="font-serif text-2xl font-normal leading-tight">
            {resource.title}
          </SheetTitle>
          <SheetDescription>
            Answers stay grounded in this source and the constraints of the
            engineering decision.
          </SheetDescription>
          <div className="flex flex-wrap items-center gap-3 pt-2 text-xs text-muted-foreground">
            <span>{resource.minimumMinutes} min step</span>
            {resource.url && (
              <a
                href={resource.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-primary hover:underline"
              >
                Open resource <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto px-6 py-6">
          {messages.length === 0 && (
            <div className="space-y-6">
              <div className="rounded-2xl bg-foreground p-6 text-background">
                <Sparkles className="mb-8 h-5 w-5 text-primary" />
                <p className="font-serif text-2xl leading-snug">
                  Ask while you read, watch, or explore.
                </p>
                <p className="mt-3 text-sm leading-relaxed text-background/65">
                  If the saved content cannot support an answer, I’ll say what
                  is missing.
                </p>
              </div>
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                  Try asking
                </p>
                {prompts.map((prompt) => (
                  <button
                    key={prompt}
                    onClick={() => void ask(prompt)}
                    className="flex w-full items-center justify-between rounded-xl border border-border p-4 text-left text-sm transition hover:border-primary/50 hover:bg-primary/5"
                  >
                    {prompt}
                    <ArrowUp className="h-4 w-4 rotate-45 text-primary" />
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-6">
            {messages.map((message) =>
              message.role === "user" ? (
                <div
                  key={message.id}
                  className="ml-auto max-w-[88%] rounded-2xl bg-secondary px-4 py-3 text-sm"
                >
                  {message.content}
                </div>
              ) : (
                <article key={message.id}>
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                    {message.status === "SUPPORTED"
                      ? "Supported by this resource"
                      : message.status === "PARTIALLY_SUPPORTED"
                        ? "Partly supported"
                        : "Not enough saved content"}
                  </p>
                  <p className="font-serif text-xl leading-relaxed">
                    {message.answer}
                  </p>
                  {message.citations.length > 0 && (
                    <div className="mt-4 space-y-2">
                      {message.citations.map((citation) => (
                        <div
                          key={citation.chunkId}
                          className="rounded-xl border border-border bg-card p-4"
                        >
                          <div className="flex items-center gap-2 text-xs font-medium">
                            <BookOpen className="h-3.5 w-3.5 text-primary" />
                            {citation.section}
                            {citation.page ? ` · Page ${citation.page}` : ""}
                          </div>
                          <p className="mt-2 line-clamp-4 text-xs leading-relaxed text-muted-foreground">
                            “{citation.excerpt}”
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                  {message.suggestedQuestions.length > 0 && (
                    <div className="mt-4 flex flex-wrap gap-2">
                      {message.suggestedQuestions.map((suggestion) => (
                        <button
                          key={suggestion}
                          onClick={() => void ask(suggestion)}
                          className="rounded-full border border-border px-3 py-1.5 text-xs text-muted-foreground hover:border-primary/50 hover:text-foreground"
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
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin text-primary" />
                Checking the saved content…
              </div>
            )}
            {error && (
              <p className="rounded-xl bg-destructive/10 p-4 text-sm text-destructive">
                {error}
              </p>
            )}
            <div ref={endRef} />
          </div>
        </div>

        <form
          onSubmit={submit}
          className="border-t border-border bg-background p-4"
        >
          <div className="flex items-end gap-2 rounded-2xl border border-border bg-card p-2 shadow-sm">
            <Textarea
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  void ask();
                }
              }}
              placeholder="Ask about this resource…"
              className="min-h-11 resize-none border-0 bg-transparent shadow-none focus-visible:ring-0"
            />
            <Button
              type="submit"
              size="icon"
              disabled={loading || question.trim().length < 3}
              className="h-10 w-10 shrink-0 rounded-full"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ArrowUp className="h-4 w-4" />
              )}
            </Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
