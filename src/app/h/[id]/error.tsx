"use client";

import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function HouseholdError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="surface max-w-md mx-auto mt-10 p-6 text-center space-y-4">
      <div className="mx-auto inline-flex size-11 items-center justify-center rounded-2xl bg-negative-soft text-negative">
        <AlertTriangle className="size-5" />
      </div>
      <div className="space-y-1">
        <h2 className="font-bold text-lg">Couldn&apos;t load household</h2>
        <p className="text-sm text-muted-foreground">
          There was a temporary hiccup reaching the database. Try refreshing in a moment.
        </p>
      </div>
      <Button type="button" onClick={reset} size="lg">
        <RotateCcw className="size-4" />
        Try again
      </Button>
    </div>
  );
}
