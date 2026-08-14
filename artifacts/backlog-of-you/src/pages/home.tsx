import { motion } from "framer-motion"
import { useGetTodayRescue, useSubmitFeedback, getGetTodayRescueQueryKey, useGetCoachHint } from "@workspace/api-client-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { useQueryClient } from "@tanstack/react-query"
import { Link } from "wouter"
import { useEffect, useState } from "react"
import { Loader2, ExternalLink, ArrowRight, Check, X, Clock } from "lucide-react"

export default function Home() {
  const queryClient = useQueryClient()
  const { data: todayData, isLoading: isLoadingToday, refetch } = useGetTodayRescue({
    query: {
      queryKey: getGetTodayRescueQueryKey(),
      refetchInterval: (query) => {
        // If there's no item, but the system might be categorizing, poll.
        // If there's an item, stop polling.
        return query.state.data?.hasRescue ? false : 30000; 
      }
    }
  })

  const { data: hintData, isLoading: isLoadingHint } = useGetCoachHint(todayData?.rescue?.id ?? 0, {
    query: {
      enabled: !!todayData?.rescue?.id,
      queryKey: ["coach-hint", todayData?.rescue?.id]
    }
  })

  const submitFeedback = useSubmitFeedback()

  const handleFeedback = (feedback: 'done' | 'dismissed' | 'snoozed') => {
    if (!todayData?.item?.id) return;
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

  return (
    <div className="container mx-auto px-4 md:px-8 py-12 md:py-24 max-w-3xl">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
        className="space-y-12"
      >
        <div className="space-y-2">
          <p className="text-sm font-medium tracking-wide uppercase text-primary/80">Today's Rescue</p>
          <h1 className="text-4xl md:text-5xl lg:text-6xl font-serif leading-tight">
            {item.rawText}
          </h1>
          {item.url && (
            <a 
              href={item.url} 
              target="_blank" 
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors mt-4"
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
            <p className="text-sm font-medium mb-2 text-muted-foreground uppercase tracking-widest text-xs">A gentle first step</p>
            <p className="text-md">{hintData.hint}</p>
          </motion.div>
        )}

        <div className="pt-12 flex flex-wrap gap-4 items-center justify-start border-t border-border/50">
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
    </div>
  )
}
