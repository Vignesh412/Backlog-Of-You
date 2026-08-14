import { motion } from "framer-motion"
import { useGetBuckets, getGetBucketsQueryKey } from "@workspace/api-client-react"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { Loader2, ExternalLink } from "lucide-react"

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
          {buckets.map((bucket, index) => (
            <AccordionItem 
              key={bucket.intentType} 
              value={bucket.intentType}
              className="border-b-border/60 py-2"
            >
              <AccordionTrigger className="hover:no-underline py-6">
                <div className="flex items-center gap-4 text-left">
                  <span className="text-xl md:text-2xl font-serif text-foreground">
                    You intended to {bucket.intentType}
                  </span>
                  <span className="text-sm bg-secondary px-3 py-1 rounded-full text-muted-foreground">
                    {bucket.count} items
                  </span>
                </div>
              </AccordionTrigger>
              <AccordionContent className="pt-2 pb-8">
                <div className="grid gap-6">
                  {bucket.items.map((item) => (
                    <div 
                      key={item.id} 
                      className="group flex flex-col sm:flex-row sm:items-start gap-3 sm:gap-6 p-4 rounded-lg hover:bg-secondary/30 transition-colors"
                    >
                      <div className="flex-1 space-y-1">
                        <div className="flex items-start gap-2">
                          <h3 className="font-medium text-foreground line-clamp-2">
                            {item.rawText}
                          </h3>
                          {item.url && (
                            <a 
                              href={item.url} 
                              target="_blank" 
                              rel="noopener noreferrer"
                              className="shrink-0 text-muted-foreground hover:text-primary mt-1 opacity-0 group-hover:opacity-100 transition-opacity"
                            >
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </div>
                        {item.whySavedSummary && (
                          <p className="text-sm text-muted-foreground">
                            {item.whySavedSummary}
                          </p>
                        )}
                      </div>
                      <div className="shrink-0">
                        <span className="text-xs uppercase tracking-wider text-muted-foreground/60">
                          {item.status}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </motion.div>
    </div>
  )
}
