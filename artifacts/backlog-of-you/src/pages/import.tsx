import { useState, useRef, useEffect } from "react"
import { motion } from "framer-motion"
import {
  useImportBookmarks,
  useImportGithubStars,
  useImportGithubRepos,
  useImportManual,
  useImportYoutube,
  useGetImportStatus,
  getGetImportStatusQueryKey
} from "@workspace/api-client-react"
import { useQueryClient } from "@tanstack/react-query"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@workspace/backlog-ds/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@workspace/backlog-ds/components/ui/tabs"
import { Button } from "@workspace/backlog-ds/components/ui/button"
import { Input } from "@workspace/backlog-ds/components/ui/input"
import { Textarea } from "@workspace/backlog-ds/components/ui/textarea"
import { Upload, Github, Youtube, PenLine, Loader2 } from "lucide-react"
import { useToast } from "@workspace/backlog-ds/hooks/use-toast"
import { useLocation } from "wouter"

export default function ImportPage() {
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const [, setLocation] = useLocation()

  const [isImporting, setIsImporting] = useState(false)

  const importBookmarks = useImportBookmarks()
  const importGithub = useImportGithubStars()
  const importGithubRepos = useImportGithubRepos()
  const importYoutube = useImportYoutube()
  const importManual = useImportManual()

  const { data: status } = useGetImportStatus({
    query: {
      queryKey: getGetImportStatusQueryKey(),
      refetchInterval: isImporting ? 2000 : false,
    }
  })

  const fileInputRef = useRef<HTMLInputElement>(null)
  const [githubRepos, setGithubRepos] = useState("")
  const [githubUsername, setGithubUsername] = useState("")
  const [youtubeUrls, setYoutubeUrls] = useState("")
  const [manualText, setManualText] = useState("")

  useEffect(() => {
    if (status && isImporting && !status.isProcessing && status.pending === 0) {
      setIsImporting(false)
      toast({ title: "Import complete", description: "Your intentions have been gathered." })
      setTimeout(() => setLocation("/"), 1500)
    }
  }, [status, isImporting, setLocation, toast])

  const onImportSuccess = (result: { imported: number; skipped: number; message: string; jobStarted: boolean }) => {
    if (result.imported === 0) {
      toast({ title: "Nothing new", description: "All items were already in your backlog." })
      return
    }
    if (result.jobStarted) {
      setIsImporting(true)
    } else {
      toast({ title: "Import complete", description: `Added ${result.imported} items.` })
      setTimeout(() => setLocation("/"), 1000)
    }
  }

  const onImportError = (err?: unknown) => {
    const msg = err instanceof Error ? err.message : undefined
    toast({
      variant: "destructive",
      title: "Import failed",
      description: msg ?? "Check the input and try again.",
    })
  }

  const handleBookmarks = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = (event) => {
      const htmlContent = event.target?.result as string
      if (htmlContent) {
        importBookmarks.mutate({ data: { htmlContent } }, {
          onSuccess: onImportSuccess,
          onError: onImportError,
        })
      }
    }
    reader.readAsText(file)
  }

  const handleGithubRepos = () => {
    const repos = githubRepos.split("\n").map(l => l.trim()).filter(Boolean)
    if (repos.length === 0) return
    importGithubRepos.mutate({ data: { repos } }, {
      onSuccess: onImportSuccess,
      onError: onImportError,
    })
  }

  const handleGithubStars = () => {
    if (!githubUsername.trim()) return
    importGithub.mutate({ data: { username: githubUsername.trim() } }, {
      onSuccess: onImportSuccess,
      onError: onImportError,
    })
  }

  const handleYoutube = () => {
    if (!youtubeUrls) return
    importYoutube.mutate({ data: { content: youtubeUrls } }, {
      onSuccess: onImportSuccess,
      onError: onImportError,
    })
  }

  const handleManual = () => {
    if (!manualText) return
    importManual.mutate({ data: { text: manualText } }, {
      onSuccess: onImportSuccess,
      onError: onImportError,
    })
  }

  if (isImporting) {
    return (
      <div className="container mx-auto px-4 md:px-8 py-12 md:py-24 max-w-3xl">
        <Card className="border-primary/20 bg-primary/5">
          <CardContent className="py-12 flex flex-col items-center justify-center text-center space-y-6">
            <Loader2 className="h-12 w-12 animate-spin text-primary" />
            <div className="space-y-2">
              <h3 className="text-xl font-medium">Processing your backlog...</h3>
              <p className="text-muted-foreground">
                Organizing and understanding your saved items.
                <br />
                This quiet work takes a moment.
              </p>
            </div>
            {status && (
              <div className="text-sm font-medium text-muted-foreground">
                {status.categorized} / {status.total} categorized
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="container mx-auto px-4 md:px-8 py-12 md:py-24 max-w-3xl">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
        className="space-y-8"
      >
        <div className="text-center space-y-4 mb-12">
          <h1 className="text-4xl font-serif">Gather Your Intentions</h1>
          <p className="text-lg text-muted-foreground">
            Bring in the things you meant to get back to.
          </p>
        </div>

        <Tabs defaultValue="github" className="w-full">
          <TabsList className="grid w-full grid-cols-4 h-14 bg-secondary/50 rounded-xl p-1 mb-8">
            <TabsTrigger value="github" className="rounded-lg data-[state=active]:bg-background shadow-sm">
              <Github className="h-4 w-4 mr-2 hidden sm:block" />
              GitHub
            </TabsTrigger>
            <TabsTrigger value="bookmarks" className="rounded-lg data-[state=active]:bg-background shadow-sm">
              <Upload className="h-4 w-4 mr-2 hidden sm:block" />
              Bookmarks
            </TabsTrigger>
            <TabsTrigger value="youtube" className="rounded-lg data-[state=active]:bg-background shadow-sm">
              <Youtube className="h-4 w-4 mr-2 hidden sm:block" />
              YouTube
            </TabsTrigger>
            <TabsTrigger value="manual" className="rounded-lg data-[state=active]:bg-background shadow-sm">
              <PenLine className="h-4 w-4 mr-2 hidden sm:block" />
              Paste
            </TabsTrigger>
          </TabsList>

          {/* ── GitHub ── */}
          <TabsContent value="github">
            <Card className="border-border/60 shadow-sm">
              <CardHeader>
                <CardTitle className="font-sans text-xl">GitHub Repositories</CardTitle>
                <CardDescription>Add specific repos you want to revisit.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Specific repos */}
                <div className="space-y-3">
                  <Textarea
                    placeholder={"facebook/react\nhttps://github.com/vercel/next.js\nopenai/openai-python"}
                    value={githubRepos}
                    onChange={(e) => setGithubRepos(e.target.value)}
                    className="min-h-[140px] resize-none bg-secondary/20 p-4 font-mono text-sm"
                  />
                  <p className="text-xs text-muted-foreground">
                    One repo per line — paste a GitHub URL or type <code className="bg-secondary px-1 rounded">owner/repo</code>. Max 50 repos.
                  </p>
                  <div className="flex justify-end">
                    <Button
                      onClick={handleGithubRepos}
                      disabled={!githubRepos.trim() || importGithubRepos.isPending}
                      className="px-8 h-10"
                    >
                      {importGithubRepos.isPending
                        ? <Loader2 className="h-4 w-4 animate-spin" />
                        : "Add repos"}
                    </Button>
                  </div>
                </div>

                {/* Divider */}
                <div className="flex items-center gap-4">
                  <div className="flex-1 h-px bg-border/60" />
                  <span className="text-xs text-muted-foreground uppercase tracking-widest">or</span>
                  <div className="flex-1 h-px bg-border/60" />
                </div>

                {/* Bulk stars by username */}
                <div className="space-y-3">
                  <p className="text-sm text-muted-foreground">Import all your public starred repos by username.</p>
                  <div className="flex gap-2">
                    <Input
                      placeholder="e.g. torvalds"
                      value={githubUsername}
                      onChange={(e) => setGithubUsername(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && handleGithubStars()}
                      className="h-10 bg-secondary/20"
                    />
                    <Button
                      onClick={handleGithubStars}
                      disabled={!githubUsername.trim() || importGithub.isPending}
                      variant="outline"
                      className="h-10 px-6 shrink-0"
                    >
                      {importGithub.isPending
                        ? <Loader2 className="h-4 w-4 animate-spin" />
                        : "Import stars"}
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* ── Bookmarks ── */}
          <TabsContent value="bookmarks">
            <Card className="border-border/60 shadow-sm">
              <CardHeader>
                <CardTitle className="font-sans text-xl">Browser Bookmarks</CardTitle>
                <CardDescription>Export your bookmarks to an HTML file and upload it here.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="border-2 border-dashed border-border hover:border-primary/50 transition-colors rounded-xl p-12 text-center cursor-pointer bg-secondary/20 hover:bg-secondary/40 flex flex-col items-center justify-center gap-4"
                >
                  <Upload className="h-8 w-8 text-muted-foreground" />
                  <div className="space-y-1">
                    <p className="font-medium text-foreground">Click to select HTML file</p>
                    <p className="text-sm text-muted-foreground">Standard bookmark exports from Chrome, Firefox, or Safari</p>
                  </div>
                </div>
                <input
                  type="file"
                  accept=".html"
                  ref={fileInputRef}
                  className="hidden"
                  onChange={handleBookmarks}
                />
              </CardContent>
            </Card>
          </TabsContent>

          {/* ── YouTube ── */}
          <TabsContent value="youtube">
            <Card className="border-border/60 shadow-sm">
              <CardHeader>
                <CardTitle className="font-sans text-xl">YouTube Videos</CardTitle>
                <CardDescription>Paste YouTube URLs you meant to watch — one per line.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <Textarea
                  placeholder="https://youtube.com/watch?v=..."
                  value={youtubeUrls}
                  onChange={(e) => setYoutubeUrls(e.target.value)}
                  className="min-h-[200px] resize-none bg-secondary/20 p-4"
                />
                <div className="flex justify-end">
                  <Button
                    onClick={handleYoutube}
                    disabled={!youtubeUrls || importYoutube.isPending}
                    className="px-8 h-10"
                  >
                    {importYoutube.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Import"}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* ── Manual ── */}
          <TabsContent value="manual">
            <Card className="border-border/60 shadow-sm">
              <CardHeader>
                <CardTitle className="font-sans text-xl">Manual Entry</CardTitle>
                <CardDescription>Paste anything you meant to read, watch, or do. One per line.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <Textarea
                  placeholder={"Read about zero knowledge proofs\nhttps://example.com/article"}
                  value={manualText}
                  onChange={(e) => setManualText(e.target.value)}
                  className="min-h-[200px] resize-none bg-secondary/20 p-4"
                />
                <div className="flex justify-end">
                  <Button
                    onClick={handleManual}
                    disabled={!manualText || importManual.isPending}
                    className="px-8 h-10"
                  >
                    {importManual.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Import"}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </motion.div>
    </div>
  )
}
