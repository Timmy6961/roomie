"use client";

import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="min-h-dvh flex items-center justify-center px-4">
      <div className="surface max-w-sm w-full p-7 text-center space-y-4">
        <div className="mx-auto inline-flex size-11 items-center justify-center rounded-2xl bg-negative-soft text-negative">
          <AlertTriangle className="size-5" />
        </div>
        <div className="space-y-1">
          <h1 className="font-bold text-lg">Something went wrong</h1>
          <p className="text-sm text-muted-foreground">
            Please reload the page. Your data is safe.
          </p>
        </div>
        <Button type="button" onClick={reset} size="lg" className="w-full">
          <RotateCcw className="size-4" />
          Try again
        </Button>
      </div>
    </div>
  );
}
