import { motion } from "framer-motion"
import { useGetRescueHistory, getGetRescueHistoryQueryKey } from "@workspace/api-client-react"
import { format } from "date-fns"
import { Loader2 } from "lucide-react"

export default function HistoryPage() {
  const { data: history, isLoading } = useGetRescueHistory(
    { limit: 50 },
    {
      query: {
        queryKey: getGetRescueHistoryQueryKey({ limit: 50 })
      }
    }
  )

  if (isLoading) {
    return (
      <div className="flex h-[calc(100vh-4rem)] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    )
  }

  if (!history || history.length === 0) {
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

        <div className="space-y-16">
          {history.map((log, i) => (
            <motion.div 
              key={log.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.1, duration: 0.5 }}
              className="relative pl-8 md:pl-0"
            >
              <div className="md:grid md:grid-cols-4 md:gap-8 md:items-start">
                <div className="hidden md:block text-right pt-1">
                  <span className="text-sm text-muted-foreground/80 font-medium">
                    {format(new Date(log.date), "MMM d, yyyy")}
                  </span>
                </div>
                
                {/* Mobile date */}
                <div className="md:hidden absolute left-0 top-1 -ml-2 text-xs text-muted-foreground/60 transform -rotate-90 origin-left whitespace-nowrap">
                  {format(new Date(log.date), "MMM d")}
                </div>

                <div className="md:col-span-3 space-y-4">
                  {log.userFeedback && (
                    <span className="inline-block text-xs uppercase tracking-widest text-primary/70 mb-2">
                      {log.userFeedback === 'done' ? 'Completed' : log.userFeedback}
                    </span>
                  )}
                  {log.curatorReasoning && (
                    <blockquote className="text-xl md:text-2xl font-serif text-foreground leading-snug">
                      "{log.curatorReasoning}"
                    </blockquote>
                  )}
                  {log.coachHint && (
                    <p className="text-sm text-muted-foreground leading-relaxed">
                      {log.coachHint}
                    </p>
                  )}
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      </motion.div>
    </div>
  )
}
