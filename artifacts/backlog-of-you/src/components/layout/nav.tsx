import { Link, useLocation } from "wouter";
import { cn } from "@workspace/backlog-ds/lib/utils";

export function Nav() {
  const [location] = useLocation();

  return (
    <header className="sticky top-0 z-50 w-full border-b border-border/40 bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container mx-auto px-4 md:px-8 h-16 flex items-center justify-between">
        <Link
          href="/"
          className="flex items-center gap-2 transition-opacity hover:opacity-80"
        >
          <span className="font-serif text-xl italic tracking-tight text-primary">
            The Backlog of You
          </span>
        </Link>
        <nav className="flex items-center gap-3 sm:gap-6 text-sm font-medium text-muted-foreground overflow-x-auto">
          <Link
            href="/"
            className={cn(
              "transition-colors hover:text-foreground",
              location === "/" ? "text-foreground" : "",
            )}
          >
            Today
          </Link>
          <Link
            href="/intentions"
            className={cn(
              "transition-colors hover:text-foreground",
              location.startsWith("/intentions") ? "text-foreground" : "",
            )}
          >
            Decisions
          </Link>
          <Link
            href="/inbox"
            className={cn(
              "transition-colors hover:text-foreground",
              location === "/inbox" ? "text-foreground" : "",
            )}
          >
            Inbox
          </Link>
          <Link
            href="/closed"
            className={cn(
              "transition-colors hover:text-foreground",
              location === "/closed" ? "text-foreground" : "",
            )}
          >
            Closed
          </Link>
          <Link
            href="/import"
            className={cn(
              "transition-colors hover:text-foreground px-3 py-1.5 rounded-md bg-secondary/50",
              location === "/import" ? "bg-secondary text-foreground" : "",
            )}
          >
            Add
          </Link>
        </nav>
      </div>
    </header>
  );
}
