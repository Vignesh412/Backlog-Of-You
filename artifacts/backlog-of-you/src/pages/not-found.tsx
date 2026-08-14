import { Link } from "wouter";
import { Button } from "@workspace/backlog-ds/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex flex-col items-center justify-center min-h-[calc(100vh-4rem)] p-4 text-center">
      <h1 className="text-4xl font-serif tracking-tight text-foreground mb-4">
        A Lost Page
      </h1>
      <p className="text-lg text-muted-foreground max-w-md mb-8">
        This path isn't part of your history. Let's return to the present moment.
      </p>
      <Link href="/">
        <Button variant="outline" size="lg">
          Return Today
        </Button>
      </Link>
    </div>
  );
}
