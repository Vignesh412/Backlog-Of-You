import { useState, useRef, useEffect } from "react"
import { motion } from "framer-motion"
import {
  useImportBookmarks,
  useImportGithubStars,
  useImportGithubRepos,
  useImportManual,
  useImportYoutube,
  useImportYoutubeWatchLater,
  useGetYoutubeOAuthStatus,
  useDisconnectYoutubeOAuth,
  getGetYoutubeOAuthStatusQueryKey,
  useGetImportStatus,
  getGetImportStatusQueryKey
} from "@workspace/api-client-react"
import { useQueryClient } from "@tanstack/react-query"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@workspace/backlog-ds/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@workspace/backlog-ds/components/ui/tabs"
import { Button } from "@workspace/backlog-ds/components/ui/button"
import { Input } from "@workspace/backlog-ds/components/ui/input"
import { Textarea } from "@workspace/backlog-ds/components/ui/textarea"
import { Upload, Github, Youtube, PenLine, Loader2, CheckCircle2, AlertCircle, Link2Off, KeyRound } from "lucide-react"
import { useToast } from "@workspace/backlog-ds/hooks/use-toast"
import { useLocation, useSearch } from "wouter"

// Manage the owner-session state (signed cookie from the server).
function useOwnerSession() {
  const [initialized, setInitialized] = useState<boolean | null>(null) // null = loading
  const [pinIsConfigured, setPinIsConfigured] = useState(true)

  useEffect(() => {
    fetch("/api/auth/session", { credentials: "include" })
      .then(r => r.json())
      .then((data: { initialized: boolean; pinIsConfigured?: boolean }) => {
        setInitialized(data.initialized)
        if (typeof data.pinIsConfigured === "boolean") setPinIsConfigured(data.pinIsConfigured)
      })
      .catch(() => setInitialized(false))
  }, [])

  const establishSession = async (pin: string): Promise<{ ok: boolean; error?: string }> => {
    try {
      const res = await fetch("/api/auth/session", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin }),
      })
      if (res.ok) {
        setInitialized(true)
        return { ok: true }
      }
      const data = await res.json() as { error?: string }
      return { ok: false, error: data.error ?? "Invalid PIN" }
    } catch {
      return { ok: false, error: "Could not reach the server." }
    }
  }

  return { initialized, pinIsConfigured, establishSession }
}

export default function ImportPage() {
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const [, setLocation] = useLocation()
  const search = useSearch()
  const { initialized: sessionInitialized, pinIsConfigured, establishSession } = useOwnerSession()

  const [isImporting, setIsImporting] = useState(false)
  const [connectingYoutube, setConnectingYoutube] = useState(false)
  const [pin, setPin] = useState("")
  const [pinError, setPinError] = useState("")
  const [submittingPin, setSubmittingPin] = useState(false)

  const importBookmarks = useImportBookmarks()
  const importGithub = useImportGithubStars()
  const importGithubRepos = useImportGithubRepos()
  const importYoutube = useImportYoutube()
  const importManual = useImportManual()
  const importWatchLater = useImportYoutubeWatchLater()
  const disconnectYoutube = useDisconnectYoutubeOAuth()

  const { data: oauthStatus, isLoading: oauthLoading } = useGetYoutubeOAuthStatus({
    query: {
      queryKey: getGetYoutubeOAuthStatusQueryKey(),
      staleTime: 30_000,
    }
  })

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

  // Parse URL search params on mount
  const searchParams = new URLSearchParams(search)
  const defaultTab = searchParams.get("tab") ?? "github"
  const oauthJustConnected = searchParams.get("connected") === "1"
  const oauthError = searchParams.get("oauth_error")

  // Show toast after OAuth redirect
  useEffect(() => {
    if (oauthJustConnected) {
      toast({ title: "YouTube connected", description: "Your Watch Later list is ready to import." })
      queryClient.invalidateQueries({ queryKey: getGetYoutubeOAuthStatusQueryKey() })
      // Clean URL without losing the tab
      setLocation("/import?tab=youtube", { replace: true })
    }
    if (oauthError) {
      toast({
        variant: "destructive",
        title: "YouTube connection failed",
        description: decodeURIComponent(oauthError),
      })
      setLocation("/import?tab=youtube", { replace: true })
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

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

  const handleSubmitPin = async () => {
    if (!pin.trim()) return
    setSubmittingPin(true)
    setPinError("")
    const result = await establishSession(pin.trim())
    setSubmittingPin(false)
    if (result.ok) {
      setPin("")
      queryClient.invalidateQueries({ queryKey: getGetYoutubeOAuthStatusQueryKey() })
    } else {
      setPinError(result.error ?? "Invalid PIN")
    }
  }

  const handleConnectYoutube = async () => {
    setConnectingYoutube(true)
    try {
      const res = await fetch("/api/imports/youtube-oauth/start", { credentials: "include" })
      const data = await res.json() as { url?: string; error?: string }
      if (data.url) {
        window.location.href = data.url
      } else {
        toast({
          variant: "destructive",
          title: "Cannot connect",
          description: data.error ?? "OAuth is not configured on the server.",
        })
      }
    } catch {
      toast({ variant: "destructive", title: "Connection failed", description: "Could not reach the server." })
    } finally {
      setConnectingYoutube(false)
    }
  }

  const handleImportWatchLater = () => {
    importWatchLater.mutate(undefined, {
      onSuccess: onImportSuccess,
      onError: onImportError,
    })
  }

  const handleDisconnectYoutube = () => {
    disconnectYoutube.mutate(undefined, {
      onSuccess: () => {
        toast({ title: "Disconnected", description: "Your YouTube account has been unlinked." })
        queryClient.invalidateQueries({ queryKey: getGetYoutubeOAuthStatusQueryKey() })
      },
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

        <Tabs defaultValue={defaultTab} className="w-full">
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
                <CardDescription>
                  Connect your Google account to import your Watch Later list automatically, or paste URLs manually.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">

                {/* PIN gate — shown when the owner session is not established */}
                {sessionInitialized === false && (
                  <div className="rounded-xl border border-border/60 bg-secondary/20 p-5 space-y-4">
                    <div className="flex items-center gap-2 text-sm font-medium">
                      <KeyRound className="h-4 w-4 shrink-0 text-muted-foreground" />
                      Enter your owner PIN to unlock YouTube import
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {pinIsConfigured
                        ? "Enter the OWNER_PIN you set in your server environment."
                        : "No OWNER_PIN is configured — check your server logs for the auto-generated PIN."}
                    </p>
                    <div className="flex gap-2">
                      <Input
                        type="password"
                        placeholder="Owner PIN"
                        value={pin}
                        onChange={e => { setPin(e.target.value); setPinError("") }}
                        onKeyDown={e => e.key === "Enter" && handleSubmitPin()}
                        className="h-10 bg-background"
                      />
                      <Button
                        onClick={handleSubmitPin}
                        disabled={!pin.trim() || submittingPin}
                        className="h-10 px-6 shrink-0"
                      >
                        {submittingPin ? <Loader2 className="h-4 w-4 animate-spin" /> : "Unlock"}
                      </Button>
                    </div>
                    {pinError && <p className="text-xs text-destructive">{pinError}</p>}
                  </div>
                )}

                {/* OAuth section — shown only after session is established */}
                {sessionInitialized === null ? (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Loading…
                  </div>
                ) : sessionInitialized && oauthLoading ? (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Checking connection…
                  </div>
                ) : sessionInitialized && oauthStatus?.connected ? (
                  /* Connected state */
                  <div className="space-y-4">
                    <div className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-400 font-medium">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      Google account connected
                    </div>
                    <div className="rounded-xl border border-border/60 bg-secondary/20 p-5 space-y-4">
                      <div className="space-y-1">
                        <p className="font-medium text-sm">Import Watch Later</p>
                        <p className="text-xs text-muted-foreground">
                          Fetches every video in your Watch Later playlist and adds it to your backlog.
                          Already-imported videos are skipped.
                        </p>
                      </div>
                      <Button
                        onClick={handleImportWatchLater}
                        disabled={importWatchLater.isPending}
                        className="w-full h-11 gap-2"
                      >
                        {importWatchLater.isPending ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            Fetching Watch Later…
                          </>
                        ) : (
                          <>
                            <Youtube className="h-4 w-4" />
                            Import Watch Later
                          </>
                        )}
                      </Button>
                    </div>
                    <div className="flex justify-end">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-8 text-xs text-muted-foreground gap-1.5"
                        onClick={handleDisconnectYoutube}
                        disabled={disconnectYoutube.isPending}
                      >
                        <Link2Off className="h-3.5 w-3.5" />
                        Disconnect Google account
                      </Button>
                    </div>
                  </div>
                ) : (
                  /* Not connected state */
                  <div className="space-y-4">
                    {!oauthStatus?.configured && (
                      <div className="flex items-start gap-2 rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 p-4 text-sm text-amber-800 dark:text-amber-300">
                        <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
                        <div>
                          <p className="font-medium">Google OAuth not configured</p>
                          <p className="text-xs mt-1">
                            Set <code className="bg-amber-100 dark:bg-amber-900/50 px-1 rounded">GOOGLE_CLIENT_ID</code> and{" "}
                            <code className="bg-amber-100 dark:bg-amber-900/50 px-1 rounded">GOOGLE_CLIENT_SECRET</code> in the server environment to enable Watch Later import.
                          </p>
                        </div>
                      </div>
                    )}
                    <div className="rounded-xl border border-border/60 bg-secondary/20 p-5 space-y-4">
                      <div className="space-y-1">
                        <p className="font-medium text-sm">Import Watch Later automatically</p>
                        <p className="text-xs text-muted-foreground">
                          Connect your Google account once and import your entire Watch Later playlist with one click. Titles and thumbnails are fetched directly from YouTube — no paste needed.
                        </p>
                      </div>
                      <Button
                        onClick={handleConnectYoutube}
                        disabled={connectingYoutube || !oauthStatus?.configured}
                        variant="outline"
                        className="w-full h-11 gap-2"
                      >
                        {connectingYoutube ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            Redirecting…
                          </>
                        ) : (
                          <>
                            <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                              <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                              <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                              <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                              <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                            </svg>
                            Connect with Google
                          </>
                        )}
                      </Button>
                    </div>
                  </div>
                )}

                {/* Divider */}
                <div className="flex items-center gap-4">
                  <div className="flex-1 h-px bg-border/60" />
                  <span className="text-xs text-muted-foreground uppercase tracking-widest">or paste manually</span>
                  <div className="flex-1 h-px bg-border/60" />
                </div>

                {/* Manual paste — always available */}
                <div className="space-y-3">
                  <Textarea
                    placeholder="https://youtube.com/watch?v=..."
                    value={youtubeUrls}
                    onChange={(e) => setYoutubeUrls(e.target.value)}
                    className="min-h-[140px] resize-none bg-secondary/20 p-4"
                  />
                  <div className="flex justify-end">
                    <Button
                      onClick={handleYoutube}
                      disabled={!youtubeUrls || importYoutube.isPending}
                      variant="outline"
                      className="px-8 h-10"
                    >
                      {importYoutube.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Import URLs"}
                    </Button>
                  </div>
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
