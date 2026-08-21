import { motion } from "framer-motion"
import { useGetRescueHistory, getGetRescueHistoryQueryKey } from "@workspace/api-client-react"
import { format } from "date-fns"
import { Loader2, ExternalLink } from "lucide-react"
import { useResearchState } from "@/features/research/store"

export default function HistoryPage() {
  const { state: researchState } = useResearchState()
  const researchActivity = researchState.activity ?? []
  const { data: historyResponse, isLoading, isError } = useGetRescueHistory(
    { limit: 50 },
    {
      query: {
        queryKey: getGetRescueHistoryQueryKey({ limit: 50 })
      }
    }
  )
  const history = Array.isArray(historyResponse) ? historyResponse : []
  const apiUnavailable = isError || (historyResponse !== undefined && !Array.isArray(historyResponse))

  if (isLoading) {
    return (
      <div className="flex h-[calc(100vh-4rem)] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    )
  }

  if ((apiUnavailable || history.length === 0) && researchActivity.length === 0) {
    return (
      <div className="container mx-auto px-4 md:px-8 py-16 max-w-3xl text-center">
        <h1 className="text-3xl font-serif mb-4">No history yet.</h1>
        <p className="text-muted-foreground">When an item is rescued and acted upon, it will appear here.</p>
      </div>
    )
  }

  return (
    <div className="container mx-auto px-4 md:px-8 py-12 md:py-24 max-w-3xl">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
        className="space-y-12"
      >
        <div className="space-y-4 border-b border-border/50 pb-8">
          <h1 className="text-4xl font-serif">Echoes</h1>
          <p className="text-lg text-muted-foreground">Past rescues you've encountered.</p>
        </div>

        <div className="space-y-12">
          {researchActivity.map((activity, i) => (
            <motion.div key={activity.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05, duration: 0.5 }}>
              <div className="md:grid md:grid-cols-[6rem_1fr] md:gap-8 md:items-start">
                <div className="mb-3 md:mb-0 md:text-right md:pt-1.5">
                  <span className="text-sm text-muted-foreground/70 font-medium tabular-nums">{format(new Date(activity.date), "MMM d")}</span>
                  <span className="md:block md:mt-1 text-xs uppercase tracking-widest text-primary/60">Research</span>
                </div>
                <div className="space-y-2 border-l border-border/30 pl-6 md:pl-8">
                  {activity.paperId ? <a href={`/research/paper/${activity.paperId}`} className="text-xl md:text-2xl font-serif leading-snug hover:text-primary transition-colors">{activity.title}</a> : <h2 className="text-xl md:text-2xl font-serif leading-snug">{activity.title}</h2>}
                  <p className="text-sm text-muted-foreground leading-relaxed">{activity.detail}</p>
                </div>
              </div>
            </motion.div>
          ))}
          {history.map((log, i) => {
            const title = log.itemTitle
            const feedbackLabel =
              log.userFeedback === "done"
                ? "Completed"
                : log.userFeedback === "snoozed"
                ? "Snoozed"
                : log.userFeedback === "dismissed"
                ? "Dismissed"
                : null

            return (
              <motion.div
                key={log.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.07, duration: 0.5 }}
              >
                <div className="md:grid md:grid-cols-[6rem_1fr] md:gap-8 md:items-start">
                  {/* Date column */}
                  <div className="mb-3 md:mb-0 md:text-right md:pt-1.5 flex md:block items-center gap-3">
                    <span className="text-sm text-muted-foreground/70 font-medium tabular-nums">
                      {format(new Date(log.date), "MMM d")}
                    </span>
                    {feedbackLabel && (
                      <span className="md:block md:mt-1 text-xs uppercase tracking-widest text-primary/60">
                        {feedbackLabel}
                      </span>
                    )}
                  </div>

                  {/* Content column */}
                  <div className="space-y-3 border-l border-border/30 pl-6 md:pl-8">
                    {log.itemDisplaySourceName && (
                      <p className="text-xs font-medium tracking-widest uppercase text-primary/50">
                        {log.itemDisplaySourceName}
                      </p>
                    )}

                    {/* Item title — the main thing that was rescued */}
                    {title ? (
                      log.itemUrl ? (
                        <a
                          href={log.itemUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="group block"
                        >
                          <h2 className="text-xl md:text-2xl font-serif leading-snug group-hover:text-primary transition-colors">
                            {title}
                          </h2>
                          <span className="inline-flex items-center gap-1 mt-1 text-xs text-muted-foreground/60 group-hover:text-muted-foreground transition-colors">
                            <ExternalLink className="h-3 w-3" />
                            Open
                          </span>
                        </a>
                      ) : (
                        <h2 className="text-xl md:text-2xl font-serif leading-snug">{title}</h2>
                      )
                    ) : null}

                    {/* Curator reasoning — secondary, in smaller italic */}
                    {log.curatorReasoning && (
                      <p className="text-sm text-muted-foreground italic leading-relaxed">
                        "{log.curatorReasoning}"
                      </p>
                    )}
                  </div>
                </div>
              </motion.div>
            )
          })}
        </div>
      </motion.div>
    </div>
  )
}
