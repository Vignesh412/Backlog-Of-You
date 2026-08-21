import { useState } from "react";
import { motion } from "framer-motion";
import {
  useGetBuckets,
  getGetBucketsQueryKey,
  useClearAllItems,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@workspace/backlog-ds/components/ui/accordion";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@workspace/backlog-ds/components/ui/alert-dialog";
import { Button } from "@workspace/backlog-ds/components/ui/button";
import { Loader2, ExternalLink, Trash2 } from "lucide-react";
import { useToast } from "@workspace/backlog-ds/hooks/use-toast";
import { Link } from "wouter";
import { daysWaiting, useResearchState } from "@/features/research/store";

function ItemThumbnail({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="w-10 h-10 rounded-md object-cover shrink-0 bg-secondary"
    />
  );
}

function TitleShimmer() {
  return (
    <div className="space-y-1.5 animate-pulse">
      <div className="h-3.5 bg-muted rounded w-3/4" />
      <div className="h-3 bg-muted rounded w-1/2" />
    </div>
  );
}

function isRawUrl(s: string): boolean {
  return /^https?:\/\//i.test(s);
}

const EFFORT_LABELS: Record<string, string> = {
  quick: "~15 min",
  medium: "~1 hr",
  deep: "Weekend",
};

export default function Backlog() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const {
    data: bucketsResponse,
    isLoading,
    isError,
  } = useGetBuckets({
    query: { queryKey: getGetBucketsQueryKey() },
  });
  const clearAll = useClearAllItems();
  const { state: researchState } = useResearchState();
  const researchPapers = researchState.papers.filter(
    (paper) => !researchState.archivedIds.includes(paper.id),
  );
  // A frontend-only local preview can receive Vite's HTML fallback for /api.
  // Never let an unexpected transport response crash the archive experience.
  const buckets = Array.isArray(bucketsResponse) ? bucketsResponse : [];
  const apiUnavailable =
    isError ||
    (bucketsResponse !== undefined && !Array.isArray(bucketsResponse));

  const handleClear = () => {
    clearAll.mutate(undefined, {
      onSuccess: ({ deleted }) => {
        queryClient.invalidateQueries({ queryKey: getGetBucketsQueryKey() });
        toast({
          title: "Backlog cleared",
          description: `${deleted} item${deleted !== 1 ? "s" : ""} removed.`,
        });
      },
      onError: () => {
        toast({
          variant: "destructive",
          title: "Couldn't clear backlog",
          description: "Please try again.",
        });
      },
    });
  };

  if (isLoading) {
    return (
      <div className="flex h-[calc(100vh-4rem)] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if ((apiUnavailable || buckets.length === 0) && researchPapers.length === 0) {
    return (
      <div className="container mx-auto px-4 md:px-8 py-16 max-w-3xl text-center">
        <h1 className="text-3xl font-serif mb-4">Your backlog is quiet.</h1>
        <p className="text-muted-foreground">
          Nothing here right now. Try importing some things you wanted to get
          to.
        </p>
      </div>
    );
  }

  const totalItems = buckets.reduce((sum, b) => sum + b.count, 0);

  return (
    <div className="container mx-auto px-4 md:px-8 py-12 md:py-24 max-w-4xl">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
        className="space-y-12"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-4xl font-serif">The Archive</h1>
            <p className="text-muted-foreground">
              Everything you've saved, waiting patiently for its day.
            </p>
          </div>

          {totalItems > 0 && (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  className="shrink-0 text-muted-foreground hover:text-destructive hover:bg-destructive/10 mt-1 gap-2"
                >
                  <Trash2 className="h-4 w-4" />
                  Clear all
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>
                    Clear your entire backlog?
                  </AlertDialogTitle>
                  <AlertDialogDescription>
                    This will permanently delete all {totalItems} item
                    {totalItems !== 1 ? "s" : ""} — including history and coach
                    hints. There's no undo.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Keep it</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={handleClear}
                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  >
                    Yes, clear everything
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
        </div>

        {researchPapers.length > 0 && (
          <section className="border-y border-border/60 py-2">
            <div className="flex items-center gap-4 py-6">
              <span className="text-lg font-serif text-foreground">
                You intended to research
              </span>
              <span className="text-sm bg-secondary px-3 py-1 rounded-full text-muted-foreground">
                {researchPapers.length} papers
              </span>
            </div>
            <div className="grid gap-2 pb-8">
              {researchPapers.map((paper) => (
                <Link
                  key={paper.id}
                  href={`/research/paper/${paper.id}`}
                  className="group flex items-start justify-between gap-5 p-4 rounded-lg hover:bg-secondary/30 transition-colors"
                >
                  <div className="min-w-0">
                    <h3 className="font-medium text-foreground group-hover:text-primary transition-colors">
                      {paper.title}
                    </h3>
                    <p className="text-sm text-muted-foreground mt-1">
                      {paper.reasonSaved}
                    </p>
                    <p className="text-xs text-muted-foreground/60 mt-2">
                      Saved {daysWaiting(paper.dateSaved)} days ago · Research
                      collection
                    </p>
                  </div>
                  <span className="shrink-0 text-xs uppercase tracking-wider text-primary/70">
                    {paper.priority}
                    {paper.priority === "READ" || paper.priority === "SKIM"
                      ? ` · ${paper.estimatedMinutes} min`
                      : ""}
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}

        {buckets.length > 0 && (
          <Accordion type="multiple" className="w-full">
            {buckets.map((bucket) => (
              <AccordionItem
                key={bucket.intentType}
                value={bucket.intentType}
                className="border-b-border/60 py-2"
              >
                <AccordionTrigger className="hover:no-underline py-6">
                  <div className="flex items-center gap-4 text-left">
                    <span className="text-lg font-serif text-foreground">
                      You intended to {bucket.intentType}
                    </span>
                    <span className="text-sm bg-secondary px-3 py-1 rounded-full text-muted-foreground">
                      {bucket.count} items
                    </span>
                  </div>
                </AccordionTrigger>
                <AccordionContent className="pt-2 pb-8">
                  <div className="grid gap-4">
                    {bucket.items.map((item) => {
                      // displayTitle is null while enrichment is in-flight for new imports.
                      // If it's a raw URL (enrichment gave up), prefer whySavedSummary if
                      // available, otherwise fall back to rawText.
                      const enrichmentPending =
                        item.displayTitle === null && item.url !== null;
                      const titleIsRawUrl =
                        item.displayTitle != null &&
                        isRawUrl(item.displayTitle);
                      const title = enrichmentPending
                        ? null
                        : titleIsRawUrl
                          ? (item.whySavedSummary ?? item.rawText)
                          : (item.displayTitle ?? item.rawText);

                      return (
                        <div
                          key={item.id}
                          className="group flex items-start gap-4 p-4 rounded-lg hover:bg-secondary/30 transition-colors"
                        >
                          {item.displayImageUrl && title && (
                            <ItemThumbnail
                              src={item.displayImageUrl}
                              alt={title}
                            />
                          )}

                          <div className="flex-1 min-w-0 space-y-1">
                            <div className="flex items-start gap-2">
                              <div className="flex-1 min-w-0">
                                {enrichmentPending ? (
                                  <TitleShimmer />
                                ) : (
                                  <h3 className="font-medium text-foreground line-clamp-2 leading-snug">
                                    {title}
                                  </h3>
                                )}
                                {item.displaySourceName &&
                                  !enrichmentPending && (
                                    <p className="text-xs text-muted-foreground/60 mt-0.5">
                                      {item.displaySourceName}
                                    </p>
                                  )}
                              </div>
                              {item.url && (
                                <a
                                  href={item.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="shrink-0 text-muted-foreground hover:text-primary mt-0.5 opacity-0 group-hover:opacity-100 transition-opacity"
                                >
                                  <ExternalLink className="h-3 w-3" />
                                </a>
                              )}
                            </div>
                            {item.whySavedSummary &&
                              !enrichmentPending &&
                              !titleIsRawUrl && (
                                <p className="text-sm text-muted-foreground leading-relaxed">
                                  {item.whySavedSummary}
                                </p>
                              )}
                          </div>

                          {item.effortLevel && (
                            <div className="shrink-0 pt-0.5">
                              <span className="text-xs uppercase tracking-wider text-muted-foreground/60 whitespace-nowrap">
                                {EFFORT_LABELS[item.effortLevel] ??
                                  item.effortLevel}
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        )}
      </motion.div>
    </div>
  );
}
