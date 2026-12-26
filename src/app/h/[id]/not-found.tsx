import Link from "next/link";
import { ArrowLeft, Home } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function HouseholdNotFound() {
  return (
    <div className="min-h-dvh flex flex-col items-center justify-center px-4 text-center">
      <div className="surface max-w-sm w-full p-8 space-y-4">
        <div className="mx-auto inline-flex size-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
          <Home className="size-5" />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-xl font-bold tracking-tight">Household not found</h1>
          <p className="text-sm text-muted-foreground">
            Double-check the invite link from your housemate, or start a fresh household in 15
            seconds.
          </p>
        </div>
        <Button asChild size="lg" className="w-full">
          <Link href="/">
            <ArrowLeft className="size-4" />
            Back to Roomie
          </Link>
        </Button>
      </div>
    </div>
  );
}
