import { useState } from "react"
import { motion } from "framer-motion"
import { useGetBuckets, getGetBucketsQueryKey } from "@workspace/api-client-react"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { Loader2, ExternalLink } from "lucide-react"

function ItemThumbnail({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false)
  if (failed) return null
  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="w-10 h-10 rounded-md object-cover shrink-0 bg-secondary"
    />
  )
}

const EFFORT_LABELS: Record<string, string> = {
  quick: "~15 min",
  medium: "~1 hr",
  deep: "Weekend",
}

export default function Backlog() {
  const { data: buckets, isLoading } = useGetBuckets({
    query: {
      queryKey: getGetBucketsQueryKey()
    }
  })

  if (isLoading) {
    return (
      <div className="flex h-[calc(100vh-4rem)] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    )
  }

  if (!buckets || buckets.length === 0) {
    return (
      <div className="container mx-auto px-4 md:px-8 py-16 max-w-3xl text-center">
        <h1 className="text-3xl font-serif mb-4">Your backlog is quiet.</h1>
        <p className="text-muted-foreground">Nothing here right now. Try importing some things you wanted to get to.</p>
      </div>
    )
  }

  return (
    <div className="container mx-auto px-4 md:px-8 py-12 md:py-24 max-w-4xl">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
        className="space-y-12"
      >
        <div className="space-y-4">
          <h1 className="text-4xl font-serif">The Archive</h1>
          <p className="text-lg text-muted-foreground">Everything you've saved, waiting patiently for its day.</p>
        </div>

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
                    const title = item.displayTitle ?? item.rawText
                    return (
                      <div
                        key={item.id}
                        className="group flex items-start gap-4 p-4 rounded-lg hover:bg-secondary/30 transition-colors"
                      >
                        {/* Thumbnail */}
                        {item.displayImageUrl && (
                          <ItemThumbnail src={item.displayImageUrl} alt={title} />
                        )}

                        <div className="flex-1 min-w-0 space-y-1">
                          <div className="flex items-start gap-2">
                            <div className="flex-1 min-w-0">
                              <h3 className="font-medium text-foreground line-clamp-2 leading-snug">
                                {title}
                              </h3>
                              {item.displaySourceName && (
                                <p className="text-xs text-muted-foreground/60 mt-0.5">{item.displaySourceName}</p>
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
                          {item.whySavedSummary && (
                            <p className="text-sm text-muted-foreground leading-relaxed">
                              {item.whySavedSummary}
                            </p>
                          )}
                        </div>

                        {item.effortLevel && (
                          <div className="shrink-0 pt-0.5">
                            <span className="text-xs uppercase tracking-wider text-muted-foreground/60 whitespace-nowrap">
                              {EFFORT_LABELS[item.effortLevel] ?? item.effortLevel}
                            </span>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </motion.div>
    </div>
  )
}
