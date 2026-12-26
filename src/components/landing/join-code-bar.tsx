"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { findHouseholdByCode } from "@/lib/actions/household";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function JoinCodeBar() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [isPending, startTransition] = useTransition();

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!code.trim()) return;
    startTransition(async () => {
      try {
        const res = await findHouseholdByCode(code);
        if (!res.ok) {
          toast.error(res.error);
          return;
        }
        router.push(`/h/${res.data.id}`);
      } catch {
        toast.error("Could not reach the server. Please try again.");
      }
    });
  }

  return (
    <form onSubmit={onSubmit} className="surface p-4 flex flex-col sm:flex-row sm:items-center gap-3">
      <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground shrink-0">
        <KeyRound className="size-4 text-primary" />
        <span>Have an invite code?</span>
      </div>
      <div className="flex flex-1 gap-2">
        <Input
          id="join-invite-code"
          placeholder="e.g. K7M4P2"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          maxLength={12}
          className="font-mono uppercase tracking-wider h-10"
          aria-label="Household invite code"
        />
        <Button type="submit" variant="secondary" disabled={isPending || code.trim().length < 4} id="join-code-submit">
          {isPending ? <Loader2 className="size-4 animate-spin" /> : "Open"}
        </Button>
      </div>
    </form>
  );
}
