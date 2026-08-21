import { useEffect, useState } from "react";
import { demoResearchActivity, initialResearchState } from "./demo-data";
import type { ResearchPaper, ResearchState } from "./types";

const KEY = "backlog-research-v2";

function load(): ResearchState {
  try {
    const value = localStorage.getItem(KEY);
    if (!value) return initialResearchState;
    const parsed = JSON.parse(value) as ResearchState;
    return {
      ...parsed,
      activity: parsed.activity?.length
        ? parsed.activity
        : demoResearchActivity,
    };
  } catch {
    return initialResearchState;
  }
}

export function useResearchState() {
  const [state, setState] = useState<ResearchState>(load);
  const [backendConnected, setBackendConnected] = useState(false);
  const [backendLoading, setBackendLoading] = useState(true);
  useEffect(() => localStorage.setItem(KEY, JSON.stringify(state)), [state]);

  const refreshRemote = async () => {
    try {
      const [papersResponse, settingsResponse, activityResponse] =
        await Promise.all([
          fetch("/api/research/papers"),
          fetch("/api/research/settings"),
          fetch("/api/research/activity"),
        ]);
      if (!papersResponse.ok || !settingsResponse.ok || !activityResponse.ok)
        throw new Error("Research API unavailable");
      const summaries = (await papersResponse.json()) as Array<
        Record<string, unknown>
      >;
      const details = await Promise.all(
        summaries.map(async (summary) => {
          const response = await fetch(`/api/research/papers/${summary.id}`);
          return response.ok
            ? (response.json() as Promise<Record<string, unknown>>)
            : summary;
        }),
      );
      const settings = (await settingsResponse.json()) as {
        focus?: string;
        question?: string;
      };
      const activity = (await activityResponse.json()) as Array<
        Record<string, unknown>
      >;
      setState({
        settings: {
          focus: settings.focus ?? "",
          question: settings.question ?? "",
        },
        papers: details.map(mapServerPaper),
        archivedIds: details
          .filter((paper) => paper.archived)
          .map((paper) => String(paper.id)),
        completedSectionIds: [],
        activity: activity.map((item) => ({
          id: String(item.id),
          type:
            item.activityType === "paper_archived"
              ? "paper_archived"
              : "session_completed",
          date: String(item.createdAt),
          title: String(item.title),
          detail: String(item.detail),
          paperId: item.paperId == null ? undefined : String(item.paperId),
        })),
      });
      setBackendConnected(true);
    } catch {
      setBackendConnected(false);
    } finally {
      setBackendLoading(false);
    }
  };

  useEffect(() => {
    void refreshRemote();
  }, []);

  return {
    state,
    backendConnected,
    backendLoading,
    refreshRemote,
    setSettings: (settings: ResearchState["settings"]) => {
      setState((current) => ({ ...current, settings }));
      if (backendConnected)
        void fetch("/api/research/settings", {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(settings),
        });
    },
    addPaper: (paper: ResearchPaper) => {
      if (!backendConnected) {
        setState((current) => ({
          ...current,
          papers: [paper, ...current.papers],
        }));
        return;
      }
      void fetch("/api/research/papers/text", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          title: paper.title,
          reasonSaved: paper.reasonSaved,
          text: paper.chunks
            .map((chunk) => `${chunk.section}\n${chunk.text}`)
            .join("\n\n"),
        }),
      }).then(() => setTimeout(() => void refreshRemote(), 1200));
    },
    addPdf: async (file: File, title: string, reasonSaved: string) => {
      if (!backendConnected)
        throw new Error("PDF analysis requires the research API");
      const query = new URLSearchParams({ title, reasonSaved });
      const response = await fetch(`/api/research/papers/pdf?${query}`, {
        method: "POST",
        headers: { "content-type": "application/pdf" },
        body: file,
      });
      if (!response.ok)
        throw new Error(
          ((await response.json()) as { error?: string }).error ??
            "PDF upload failed",
        );
      await refreshRemote();
      setTimeout(() => void refreshRemote(), 2000);
    },
    archivePaper: (id: string) =>
      setState((current) => {
        if (backendConnected) {
          void fetch(`/api/research/papers/${id}/archive`, {
            method: "POST",
          }).then(() => refreshRemote());
          return current;
        }
        const paper = current.papers.find((value) => value.id === id);
        if (!paper || current.archivedIds.includes(id)) return current;
        return {
          ...current,
          archivedIds: [...current.archivedIds, id],
          activity: [
            {
              id: `archive-${Date.now()}`,
              type: "paper_archived",
              date: new Date().toISOString(),
              title: paper.title,
              detail:
                "Likely safe to let go — archived with your final approval.",
              paperId: id,
            },
            ...(current.activity ?? []),
          ],
        };
      }),
    keepPaper: (id: string) =>
      setState((current) => ({
        ...current,
        archivedIds: current.archivedIds.filter((value) => value !== id),
      })),
    completeSession: (minutes: number, paperIds: string[]) => {
      if (backendConnected) {
        void fetch("/api/research/activity/session", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ minutes, paperIds }),
        }).then(() => refreshRemote());
        return;
      }
      setState((current) => ({
        ...current,
        activity: [
          {
            id: `session-${Date.now()}`,
            type: "session_completed",
            date: new Date().toISOString(),
            title: "Research recovery completed",
            detail: `${minutes} minutes · ${paperIds.length} paper${paperIds.length === 1 ? "" : "s"} progressed.`,
          },
          ...(current.activity ?? []),
        ],
      }));
    },
    resetDemo: () => setState(initialResearchState),
  };
}

function mapServerPaper(value: Record<string, unknown>): ResearchPaper {
  const chunks = Array.isArray(value.chunks)
    ? (value.chunks as Array<Record<string, unknown>>)
    : [];
  const claims = Array.isArray(value.claims)
    ? (value.claims as Array<Record<string, unknown>>)
    : [];
  const chunkId = (id: unknown) => `server-chunk-${String(id)}`;
  return {
    id: String(value.id),
    title: String(value.title ?? "Untitled paper"),
    authors: Array.isArray(value.authors) ? value.authors.map(String) : [],
    year: typeof value.year === "number" ? value.year : null,
    sourceUrl:
      typeof value.sourceUrl === "string" ? value.sourceUrl : undefined,
    dateSaved: String(value.dateSaved ?? new Date().toISOString()),
    reasonSaved: String(value.reasonSaved ?? ""),
    priority: ["READ", "SKIM", "LATER", "ARCHIVE"].includes(
      String(value.priority),
    )
      ? (value.priority as ResearchPaper["priority"])
      : "LATER",
    estimatedMinutes: Number(value.estimatedReadingMinutes) || 10,
    themes: Array.isArray(value.themes) ? value.themes.map(String) : [],
    recommendedSections: Array.isArray(value.recommendedSections)
      ? value.recommendedSections.map(String)
      : [],
    whyNow: String(
      value.recommendationReason ??
        processingCopy(String(value.processingStatus)),
    ),
    uniqueValue: Array.isArray(value.uniqueValue)
      ? value.uniqueValue.map(String)
      : [],
    missingInformation: Array.isArray(value.missingInformation)
      ? value.missingInformation.map(String)
      : [],
    labels:
      value.processingStatus === "complete"
        ? ["evidence verified"]
        : [String(value.processingStatus ?? "processing").replaceAll("_", " ")],
    chunks: chunks.map((chunk) => ({
      id: chunkId(chunk.id),
      paperId: String(value.id),
      page: typeof chunk.page === "number" ? chunk.page : null,
      section: String(chunk.section),
      text: String(chunk.text),
    })),
    claims: claims.map((claim) => ({
      id: String(claim.id),
      paperId: String(value.id),
      text: String(claim.claim),
      type: normalizeClaimType(String(claim.claimType)),
      conditions: Array.isArray(claim.conditions)
        ? claim.conditions.map(String)
        : [],
      evidenceChunkIds: Array.isArray(claim.evidenceChunkIds)
        ? claim.evidenceChunkIds.map(chunkId)
        : [],
      verification: normalizeVerification(String(claim.verificationStatus)),
      confidence: Number(claim.verificationConfidence) || 0,
    })),
  };
}

function processingCopy(status: string) {
  return status === "failed"
    ? "Analysis could not be completed."
    : status === "complete"
      ? "Evidence analysis complete."
      : "Evidence is being parsed, retrieved, and verified.";
}
function normalizeVerification(
  value: string,
): ResearchPaper["claims"][number]["verification"] {
  return [
    "SUPPORTED",
    "PARTIALLY_SUPPORTED",
    "UNSUPPORTED",
    "CONTRADICTED",
  ].includes(value)
    ? (value as ResearchPaper["claims"][number]["verification"])
    : "UNSUPPORTED";
}
function normalizeClaimType(
  value: string,
): ResearchPaper["claims"][number]["type"] {
  return [
    "method",
    "result",
    "limitation",
    "dataset",
    "assumption",
    "conclusion",
  ].includes(value)
    ? (value as ResearchPaper["claims"][number]["type"])
    : "conclusion";
}

export function daysWaiting(date: string) {
  return Math.max(
    0,
    Math.floor((Date.now() - new Date(date).getTime()) / 86400000),
  );
}
