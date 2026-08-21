import { ErrorBoundary } from "@/components/error-boundary";
import { Toaster } from "@workspace/backlog-ds/components/ui/toaster";
import { TooltipProvider } from "@workspace/backlog-ds/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import Home from "@/pages/home";
import Backlog from "@/pages/backlog";
import HistoryPage from "@/pages/history";
import ImportPage from "@/pages/import";
import VideoPage from "@/pages/video";
import ResearchPage from "@/pages/research";
import IntentionsPage from "@/pages/intentions";
import EvaluationPage from "@/pages/evaluation";
import { Nav } from "@/components/layout/nav";
import { Route, Switch, useLocation, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReactNode } from "react";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      refetchOnWindowFocus: false,
    },
  },
});

function Router() {
  const [location] = useLocation();
  const isVideo = location === "/video";

  if (isVideo) {
    return (
      <RoutedErrorBoundary>
        <VideoPage />
      </RoutedErrorBoundary>
    );
  }

  return (
    <div className="min-h-screen flex flex-col font-sans">
      <Nav />
      <main className="flex-1 overflow-x-hidden">
        <RoutedErrorBoundary>
          <Switch>
            <Route path="/" component={IntentionsPage} />
            <Route path="/intentions/:id" component={IntentionsPage} />
            <Route path="/intentions" component={IntentionsPage} />
            <Route path="/inbox" component={IntentionsPage} />
            <Route path="/closed" component={IntentionsPage} />
            <Route path="/backlog" component={Backlog} />
            <Route path="/history" component={HistoryPage} />
            <Route path="/import" component={ImportPage} />
            <Route path="/research/:rest*" component={ResearchPage} />
            <Route path="/research" component={ResearchPage} />
            {import.meta.env.DEV && (
              <Route path="/developer/evaluation" component={EvaluationPage} />
            )}
            <Route path="/video" component={VideoPage} />
            <Route component={NotFound} />
          </Switch>
        </RoutedErrorBoundary>
      </main>
    </div>
  );
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <Router />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
