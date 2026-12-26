"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Lock, Plus, X, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { createHousehold } from "@/lib/actions/household";
import { CURRENCIES, type CurrencyCode } from "@/lib/money";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export function CreateHouseholdForm() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [householdName, setHouseholdName] = useState("");
  const [currency, setCurrency] = useState<CurrencyCode>("EUR");
  const [yourName, setYourName] = useState("");
  const [housemates, setHousemates] = useState<string[]>([]);
  const [draftMate, setDraftMate] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  function addDraftMates(raw: string) {
    const pieces = raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (pieces.length === 0) return;

    setHousemates((prev) => {
      const seen = new Set([
        yourName.trim().toLowerCase(),
        ...prev.map((x) => x.toLowerCase()),
      ]);
      const next = [...prev];
      for (const p of pieces) {
        if (!seen.has(p.toLowerCase()) && next.length < 19) {
          seen.add(p.toLowerCase());
          next.push(p);
        }
      }
      return next;
    });
    setDraftMate("");
  }

  function removeMate(name: string) {
    setHousemates((prev) => prev.filter((x) => x !== name));
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    // Include anything still sitting in the housemate input box.
    const extra = draftMate
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const allOthers = [...housemates];
    for (const n of extra) {
      if (!allOthers.some((x) => x.toLowerCase() === n.toLowerCase())) {
        allOthers.push(n);
      }
    }

    startTransition(async () => {
      try {
        const res = await createHousehold({
          name: householdName,
          currency,
          yourName,
          others: allOthers,
          password: showPassword ? password : undefined,
        });

        if (!res.ok) {
          setError(res.error);
          toast.error(res.error);
          return;
        }

        toast.success("Household ready — share the link!");
        router.push(`/h/${res.data.id}?created=1`);
      } catch {
        const msg = "Could not reach the server. Please try again.";
        setError(msg);
        toast.error(msg);
      }
    });
  }

  return (
    <form
      onSubmit={onSubmit}
      className="surface p-5 sm:p-6 space-y-4 animate-[var(--animate-rise)]"
      id="create-household-form"
    >
      <div className="space-y-1">
        <h2 className="text-lg font-bold tracking-tight">Start a household</h2>
        <p className="text-sm text-muted-foreground">
          Takes 15 seconds. You can add or rename people anytime.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-[1fr_112px] gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="household-name">Household name</Label>
          <Input
            id="household-name"
            placeholder="e.g. Maple St. 4B"
            value={householdName}
            onChange={(e) => setHouseholdName(e.target.value)}
            maxLength={60}
            required
            autoComplete="off"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="household-currency">Currency</Label>
          <Select value={currency} onValueChange={(v) => setCurrency(v as CurrencyCode)}>
            <SelectTrigger id="household-currency" className="h-11 rounded-xl bg-card w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CURRENCIES.map((c) => (
                <SelectItem key={c.code} value={c.code}>
                  {c.code}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="your-name">Your name</Label>
        <Input
          id="your-name"
          placeholder="e.g. Alex"
          value={yourName}
          onChange={(e) => setYourName(e.target.value)}
          maxLength={40}
          required
          autoComplete="given-name"
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="housemate-input">
          Housemates <span className="font-normal text-muted-foreground">(optional)</span>
        </Label>
        <div className="flex gap-2">
          <Input
            id="housemate-input"
            placeholder="Sam, Maya…"
            value={draftMate}
            onChange={(e) => setDraftMate(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === ",") {
                e.preventDefault();
                addDraftMates(draftMate);
              }
            }}
            maxLength={80}
            autoComplete="off"
          />
          <Button
            type="button"
            variant="secondary"
            size="icon-lg"
            aria-label="Add housemate"
            onClick={() => addDraftMates(draftMate)}
            disabled={!draftMate.trim()}
            className="h-11 w-11 shrink-0"
          >
            <Plus className="size-4" />
          </Button>
        </div>

        {housemates.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {housemates.map((m) => (
              <span
                key={m}
                className="inline-flex items-center gap-1 rounded-full bg-accent px-2.5 py-1 text-xs font-medium text-accent-foreground"
              >
                {m}
                <button
                  type="button"
                  onClick={() => removeMate(m)}
                  className="rounded-full p-0.5 hover:bg-foreground/10"
                  aria-label={`Remove ${m}`}
                >
                  <X className="size-3" />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="pt-0.5">
        {!showPassword ? (
          <button
            type="button"
            onClick={() => setShowPassword(true)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            <Lock className="size-3.5" />
            Add optional household password
          </button>
        ) : (
          <div className="space-y-1.5 rounded-xl bg-muted/60 p-3">
            <div className="flex items-center justify-between">
              <Label htmlFor="household-password" className="text-xs">
                Household password (optional)
              </Label>
              <button
                type="button"
                onClick={() => {
                  setShowPassword(false);
                  setPassword("");
                }}
                className="text-xs text-muted-foreground hover:text-foreground"
              >
                Remove
              </button>
            </div>
            <Input
              id="household-password"
              type="password"
              placeholder="At least 4 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={4}
              maxLength={100}
            />
          </div>
        )}
      </div>

      {error && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {error}
        </p>
      )}

      <Button type="submit" size="xl" className="w-full" disabled={isPending} id="create-household-submit">
        {isPending ? (
          <>
            <Loader2 className="size-4 animate-spin" />
            Creating household…
          </>
        ) : (
          <>
            Create household &amp; get link
            <ArrowRight className="size-4" />
          </>
        )}
      </Button>
    </form>
  );
}
