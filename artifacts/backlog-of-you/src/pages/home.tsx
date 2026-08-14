import { Button } from "@workspace/backlog-ds/components/ui/button"
import { useQueryClient } from "@tanstack/react-query"
import { Link } from "wouter"
import { useState } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { useGetTodayRescue, useSubmitFeedback, getGetTodayRescueQueryKey, useGetCoachHint, usePostOnDemandRescue } from "@workspace/api-client-react"
import { Loader2, ExternalLink, ArrowRight, Check, X, Clock, Sparkles } from "lucide-react"

function ItemThumbnail({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false)
  if (failed) return null
  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="w-full max-h-56 object-cover rounded-xl mb-6 opacity-90"
    />
  )
}

type TimeOption = {
  value: "quick" | "medium" | "deep"
  label: string
  description: string
}

const TIME_OPTIONS: TimeOption[] = [
  { value: "quick", label: "10 minutes", description: "A quick win" },
  { value: "medium", label: "An hour", description: "Something meatier" },
  { value: "deep", label: "The afternoon", description: "Go deep" },
]

export default function Home() {
  const queryClient = useQueryClient()
  const { data: todayData, isLoading: isLoadingToday } = useGetTodayRescue({
    query: {
      queryKey: getGetTodayRescueQueryKey(),
      refetchInterval: (query) => {
        const d = query.state.data
        if (!d?.hasRescue) return 30000
        if (d.item && !d.item.displayTitle) return 4000
        return false
      }
    }
  })

  const { data: hintData } = useGetCoachHint(todayData?.rescue?.id ?? 0, {
    query: {
      enabled: !!todayData?.rescue?.id,
      queryKey: ["coach-hint", todayData?.rescue?.id]
    }
  })

  const submitFeedback = useSubmitFeedback()

  const handleFeedback = (feedback: 'done' | 'dismissed' | 'snoozed') => {
    if (!todayData?.item?.id) return
    submitFeedback.mutate(
      { id: todayData.item.id, data: { feedback } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getGetTodayRescueQueryKey() })
        }
      }
    )
  }

  if (isLoadingToday) {
    return (
      <div className="flex h-[calc(100vh-4rem)] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    )
  }

  if (!todayData?.hasRescue || !todayData.item) {
    return (
      <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center p-6">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: "easeOut" }}
          className="max-w-md text-center space-y-8"
        >
          <div className="space-y-4">
            <h1 className="text-4xl font-serif text-foreground">A quiet moment.</h1>
            <p className="text-lg text-muted-foreground leading-relaxed">
              Your backlog is empty today. It might be because you've cleared everything, or because we're still processing your recent imports.
            </p>
          </div>
          <div className="pt-8">
            <Link href="/import" className="inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium h-11 px-8 bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm transition-colors gap-2">
              Import memories
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </motion.div>
      </div>
    )
  }

  const { item, rescue } = todayData
  const title = item.displayTitle ?? item.rawText

  return (
    <div className="container mx-auto px-4 md:px-8 py-12 md:py-16 max-w-6xl">
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-12 lg:gap-20 items-start">

        {/* ── Left column: Today's Rescue ── */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
          className="space-y-10"
        >
          {item.displayImageUrl && (
            <ItemThumbnail src={item.displayImageUrl} alt={title} />
          )}

          <div className="space-y-3">
            {item.displaySourceName && (
              <p className="text-xs font-medium tracking-widest uppercase text-primary/60">
                {item.displaySourceName}
              </p>
            )}
            <p className="text-sm font-medium tracking-wide uppercase text-primary/80">Today's Rescue</p>
            <h1 className="text-4xl md:text-5xl font-serif leading-tight">
              {title}
            </h1>
            {item.displayTitle && item.displayTitle !== item.rawText && item.rawText.length < 120 && (
              <p className="text-base text-muted-foreground mt-1">{item.rawText}</p>
            )}
            {item.url && (
              <a
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors mt-2"
              >
                <ExternalLink className="h-4 w-4" />
                <span className="underline underline-offset-4 decoration-border">Open original link</span>
              </a>
            )}
          </div>

          {rescue?.curatorReasoning && (
            <div className="pl-6 border-l-2 border-primary/20 py-2">
              <p className="text-lg md:text-xl text-muted-foreground italic leading-relaxed">
                "{rescue.curatorReasoning}"
              </p>
            </div>
          )}

          {hintData?.hint && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.4, duration: 0.6 }}
              className="bg-secondary/30 rounded-xl p-6 text-foreground"
            >
              <p className="text-xs font-medium mb-2 text-muted-foreground uppercase tracking-widest">A gentle first step</p>
              <p className="text-md">{hintData.hint}</p>
            </motion.div>
          )}

          <div className="pt-10 flex flex-wrap gap-4 items-center justify-start border-t border-border/50">
            <Button
              onClick={() => handleFeedback('done')}
              size="lg"
              className="gap-2 text-base h-12 px-8 bg-foreground text-background hover:bg-foreground/90 rounded-full"
              disabled={submitFeedback.isPending}
            >
              <Check className="h-5 w-5" />
              Done
            </Button>
            <Button
              onClick={() => handleFeedback('snoozed')}
              variant="outline"
              size="lg"
              className="gap-2 text-base h-12 px-6 rounded-full border-border/60 hover:bg-secondary/50"
              disabled={submitFeedback.isPending}
            >
              <Clock className="h-4 w-4 text-muted-foreground" />
              Snooze a bit
            </Button>
            <Button
              onClick={() => handleFeedback('dismissed')}
              variant="ghost"
              size="lg"
              className="gap-2 text-base h-12 px-6 rounded-full text-muted-foreground hover:text-destructive hover:bg-destructive/10"
              disabled={submitFeedback.isPending}
            >
              <X className="h-4 w-4" />
              Not for me anymore
            </Button>
          </div>
        </motion.div>

        {/* ── Right column: I've got some time ── */}
        <IveGotSomeTime excludeItemId={item.id} />
      </div>
    </div>
  )
}

type OnDemandResult = {
  hasRescue: boolean
  rescue?: {
    id: number
    itemId: number
    date: string
    curatorReasoning?: string | null
    userFeedback?: string | null
    coachHint?: string | null
    triggerType: string
    timeAvailable?: string | null
    createdAt: string
  }
  item?: {
    id: number
    rawText: string
    url?: string | null
    displayTitle?: string | null
    displayImageUrl?: string | null
    displaySourceName?: string | null
    effortLevel?: string | null
    intentType?: string | null
    whySavedSummary?: string | null
    status: string
    createdAt: string
    source: string
  }
}

function IveGotSomeTime({ excludeItemId: _excludeItemId }: { excludeItemId?: number }) {
  const [onDemandResult, setOnDemandResult] = useState<OnDemandResult | null>(null)
  const [limitReached, setLimitReached] = useState(false)
  const [selectedTime, setSelectedTime] = useState<"quick" | "medium" | "deep" | null>(null)

  const postOnDemand = usePostOnDemandRescue()

  const handleSelect = (value: "quick" | "medium" | "deep") => {
    setSelectedTime(value)
    setOnDemandResult(null)
    setLimitReached(false)
    postOnDemand.mutate(
      { data: { timeAvailable: value } },
      {
        onSuccess: (data: unknown) => setOnDemandResult(data as OnDemandResult),
        onError: (err: unknown) => {
          const anyErr = err as { response?: { status?: number } }
          if (anyErr?.response?.status === 429) setLimitReached(true)
        },
      },
    )
  }

  const dismiss = () => {
    setOnDemandResult(null)
    setSelectedTime(null)
  }

  return (
    <motion.div
      initial={{ opacity: 0, x: 12 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1], delay: 0.25 }}
      className={[
        "space-y-6",
        // Mobile: top border separator, same as the old layout
        "border-t border-border/40 pt-10",
        // Desktop: vertical divider on the left, sticky so it follows scroll
        "lg:border-t-0 lg:pt-0 lg:border-l lg:border-border/30 lg:pl-10",
        "lg:sticky lg:top-24",
      ].join(" ")}
    >
      {/* Header */}
      <div className="flex items-center gap-2">
        <Sparkles className="h-4 w-4 text-primary/50" />
        <p className="text-sm font-medium tracking-wide text-foreground">I've got some time</p>
      </div>

      <p className="text-sm text-muted-foreground leading-relaxed">
        How much time do you have right now?
      </p>

      {/* Time option buttons — stacked in the panel */}
      <div className="flex flex-col gap-2">
        {TIME_OPTIONS.map((opt) => (
          <button
            key={opt.value}
            onClick={() => handleSelect(opt.value)}
            disabled={postOnDemand.isPending}
            className={[
              "px-5 py-3 rounded-xl border text-sm font-medium transition-all text-left",
              selectedTime === opt.value
                ? "border-primary bg-primary/10 text-foreground shadow-sm"
                : "border-border/60 hover:border-primary/40 hover:bg-secondary/40 text-foreground",
            ].join(" ")}
          >
            <span className="block">{opt.label}</span>
            <span className="block text-xs opacity-60 mt-0.5">{opt.description}</span>
          </button>
        ))}
      </div>

      {postOnDemand.isPending && (
        <div className="flex items-center gap-2 text-muted-foreground text-sm">
          <Loader2 className="h-4 w-4 animate-spin" />
          Finding something just right…
        </div>
      )}

      {limitReached && (
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="text-sm text-muted-foreground"
        >
          You've reached today's on-demand limit (5 picks). Come back tomorrow!
        </motion.p>
      )}

      <AnimatePresence>
        {onDemandResult && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          >
            {onDemandResult.hasRescue && onDemandResult.rescue && onDemandResult.item ? (
              <div className="rounded-2xl border border-border/50 bg-secondary/10 p-5 space-y-5">
                <div className="space-y-0.5">
                  {onDemandResult.item.displaySourceName && (
                    <p className="text-xs font-medium tracking-widest uppercase text-primary/60">
                      {onDemandResult.item.displaySourceName}
                    </p>
                  )}
                  <p className="text-xs font-medium tracking-wide uppercase text-primary/50">
                    {selectedTime === "quick"
                      ? "Quick pick · ~10 min"
                      : selectedTime === "medium"
                        ? "Your pick · ~1 hour"
                        : "Deep dive · The afternoon"}
                  </p>
                </div>

                {onDemandResult.item.displayImageUrl && (
                  <ItemThumbnail
                    src={onDemandResult.item.displayImageUrl}
                    alt={onDemandResult.item.displayTitle ?? onDemandResult.item.rawText}
                  />
                )}

                <h2 className="text-xl font-serif leading-snug">
                  {onDemandResult.item.displayTitle ?? onDemandResult.item.rawText}
                </h2>

                {onDemandResult.item.url && (
                  <a
                    href={onDemandResult.item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors"
                  >
                    <ExternalLink className="h-4 w-4" />
                    <span className="underline underline-offset-4 decoration-border">Open original link</span>
                  </a>
                )}

                {onDemandResult.rescue.curatorReasoning && (
                  <div className="pl-4 border-l-2 border-primary/20 py-1">
                    <p className="text-sm text-muted-foreground italic leading-relaxed">
                      "{onDemandResult.rescue.curatorReasoning}"
                    </p>
                  </div>
                )}

                <div className="flex flex-wrap gap-3 pt-2 border-t border-border/40">
                  <Button
                    size="sm"
                    className="gap-2 rounded-full bg-foreground text-background hover:bg-foreground/90"
                    onClick={dismiss}
                  >
                    <Check className="h-4 w-4" />
                    Got it, thanks
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="gap-2 rounded-full text-muted-foreground hover:text-foreground"
                    onClick={() => handleSelect(selectedTime!)}
                    disabled={postOnDemand.isPending}
                  >
                    Try another
                  </Button>
                </div>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                No items match that time window right now. Try a different duration.
              </p>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}
