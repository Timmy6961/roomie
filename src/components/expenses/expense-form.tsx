"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { Camera, Check, Loader2, Repeat, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import type { Expense, Member, SplitMode } from "@/lib/types";
import { createExpense, deleteExpense, updateExpense } from "@/lib/actions/expenses";
import { splitEqually } from "@/lib/balances";
import {
  centsToInput,
  currencySymbol,
  formatMoney,
  parseAmountToCents,
} from "@/lib/money";
import { todayIso } from "@/lib/dates";
import { MemberAvatar } from "@/components/member-avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

const QUICK_DESCRIPTIONS = ["Groceries", "Rent", "Internet", "Utilities", "Dinner", "Supplies"];

export function ExpenseForm({
  householdId,
  currency,
  members,
  meId,
  existing,
  onDone,
}: {
  householdId: string;
  currency: string;
  members: Member[];
  meId: string | null;
  existing?: Expense | null;
  onDone: () => void;
}) {
  const activeMembers = useMemo(() => members.filter((m) => !m.archived_at), [members]);
  const [isPending, startTransition] = useTransition();

  const defaultPayer =
    existing?.paid_by && activeMembers.some((m) => m.id === existing.paid_by)
      ? existing.paid_by
      : meId && activeMembers.some((m) => m.id === meId)
        ? meId
        : activeMembers[0]?.id ?? "";

  const [amountStr, setAmountStr] = useState(
    existing ? centsToInput(existing.amount_cents) : "",
  );
  const [description, setDescription] = useState(existing?.description ?? "");
  const [paidBy, setPaidBy] = useState(defaultPayer);
  const [splitMode, setSplitMode] = useState<SplitMode>(existing?.split_mode ?? "equal");
  const [selectedIds, setSelectedIds] = useState<string[]>(() => {
    if (existing) {
      const ids = existing.splits
        .filter((s) => s.share_cents > 0)
        .map((s) => s.member_id)
        .filter((id) => activeMembers.some((m) => m.id === id));
      if (ids.length > 0) return ids;
    }
    return activeMembers.map((m) => m.id);
  });

  const [customInputs, setCustomInputs] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    if (existing && existing.split_mode === "custom") {
      for (const s of existing.splits) {
        init[s.member_id] = centsToInput(s.share_cents);
      }
    }
    return init;
  });

  const [spentOn, setSpentOn] = useState(existing?.spent_on ?? todayIso());
  const [repeat, setRepeat] = useState<"none" | "weekly" | "monthly">("none");
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptPreview, setReceiptPreview] = useState<string | null>(null);
  const [keepExistingReceipt, setKeepExistingReceipt] = useState(!!existing?.receipt_path);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const amountCents = useMemo(() => parseAmountToCents(amountStr), [amountStr]);

  const equalSplits = useMemo(() => {
    if (!amountCents || selectedIds.length === 0) return [];
    return splitEqually(amountCents, selectedIds);
  }, [amountCents, selectedIds]);

  const customSummary = useMemo(() => {
    const shares: { member_id: string; share_cents: number }[] = [];
    let sum = 0;
    for (const m of activeMembers) {
      const raw = customInputs[m.id]?.trim();
      if (!raw) continue;
      const cents = parseAmountToCents(raw);
      if (cents) {
        shares.push({ member_id: m.id, share_cents: cents });
        sum += cents;
      }
    }
    const diff = (amountCents ?? 0) - sum;
    return { shares, sum, diff };
  }, [activeMembers, customInputs, amountCents]);

  function toggleMember(id: string) {
    setSelectedIds((prev) => {
      if (prev.includes(id)) {
        if (prev.length === 1) return prev; // always keep at least one person
        return prev.filter((x) => x !== id);
      }
      return [...prev, id];
    });
  }

  function switchToCustom() {
    setSplitMode("custom");
    if (amountCents && Object.keys(customInputs).length === 0) {
      const seed = splitEqually(amountCents, selectedIds);
      const next: Record<string, string> = {};
      for (const s of seed) next[s.member_id] = centsToInput(s.share_cents);
      setCustomInputs(next);
    }
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Photo must be under 5 MB");
      return;
    }
    setReceiptFile(file);
    setKeepExistingReceipt(false);
    setReceiptPreview(URL.createObjectURL(file));
  }

  function clearReceipt() {
    setReceiptFile(null);
    setReceiptPreview(null);
    setKeepExistingReceipt(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!amountCents) {
      setError("Enter an amount greater than 0.");
      return;
    }
    if (!description.trim()) {
      setError("Add a short description (e.g. Groceries).");
      return;
    }
    if (!paidBy) {
      setError("Pick who paid.");
      return;
    }

    const splits = splitMode === "equal" ? equalSplits : customSummary.shares;
    if (splits.length === 0) {
      setError("Pick at least one person to split with.");
      return;
    }
    if (splitMode === "custom" && customSummary.diff !== 0) {
      setError(
        customSummary.diff > 0
          ? `${formatMoney(customSummary.diff, currency)} still left to assign.`
          : `Custom amounts exceed total by ${formatMoney(-customSummary.diff, currency)}.`,
      );
      return;
    }

    const formData = new FormData();
    formData.set(
      "payload",
      JSON.stringify({
        description: description.trim(),
        amount_cents: amountCents,
        paid_by: paidBy,
        split_mode: splitMode,
        splits,
        spent_on: spentOn,
        repeat: existing ? "none" : repeat,
        keep_receipt: keepExistingReceipt,
      }),
    );
    if (receiptFile) {
      formData.set("receipt", receiptFile);
    }

    startTransition(async () => {
      const res = existing
        ? await updateExpense(householdId, existing.id, formData)
        : await createExpense(householdId, formData);

      if (!res.ok) {
        setError(res.error);
        toast.error(res.error);
        return;
      }

      toast.success(
        existing
          ? "Expense updated"
          : `Added ${formatMoney(amountCents, currency)} for ${description.trim()}`,
      );
      onDone();
    });
  }

  function handleDelete() {
    if (!existing) return;
    startTransition(async () => {
      const res = await deleteExpense(householdId, existing.id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Expense deleted");
      onDone();
    });
  }

  if (activeMembers.length === 0) {
    return (
      <div className="surface p-6 text-center space-y-2">
        <p className="font-semibold">Add a person first</p>
        <p className="text-sm text-muted-foreground">
          You need at least one household member before logging expenses.
        </p>
      </div>
    );
  }

  const symbol = currencySymbol(currency);
  const perPersonCents =
    amountCents && selectedIds.length > 0 ? Math.round(amountCents / selectedIds.length) : null;

  return (
    <form onSubmit={handleSubmit} className="space-y-5" id="expense-form">
      {/* Big fast amount entry */}
      <div className="rounded-2xl bg-muted/55 border px-4 py-4 flex items-center justify-center gap-2 focus-within:ring-2 focus-within:ring-ring/40 focus-within:border-ring transition-all">
        <span className="text-3xl sm:text-4xl font-bold text-muted-foreground select-none">
          {symbol}
        </span>
        <input
          id="expense-amount"
          type="text"
          inputMode="decimal"
          placeholder="0.00"
          value={amountStr}
          onChange={(e) => setAmountStr(e.target.value)}
          autoFocus={!existing}
          required
          aria-label="Expense amount"
          className="w-44 sm:w-52 bg-transparent text-4xl sm:text-5xl font-extrabold tracking-tight tabular text-foreground placeholder:text-muted-foreground/40 outline-none"
        />
      </div>

      {/* Description + one-tap chips */}
      <div className="space-y-2">
        <Label htmlFor="expense-description">What was it for?</Label>
        <Input
          id="expense-description"
          placeholder="e.g. Trader Joe's groceries"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={120}
          required
        />
        {!existing && (
          <div className="flex flex-wrap gap-1.5">
            {QUICK_DESCRIPTIONS.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => setDescription(chip)}
                className={cn(
                  "rounded-full px-2.5 py-1 text-xs font-medium border transition-colors",
                  description === chip
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-card text-muted-foreground hover:text-foreground hover:bg-muted",
                )}
              >
                {chip}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Who paid */}
      <div className="space-y-2">
        <Label>Paid by</Label>
        <div className="flex flex-wrap gap-2">
          {activeMembers.map((m) => {
            const active = paidBy === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setPaidBy(m.id)}
                className={cn(
                  "inline-flex items-center gap-2 rounded-full pl-1.5 pr-3.5 py-1.5 text-sm font-medium border transition-all",
                  active
                    ? "bg-primary text-primary-foreground border-primary shadow-xs"
                    : "bg-card text-foreground hover:bg-muted",
                )}
              >
                <MemberAvatar name={m.display_name} size="xs" />
                <span>{m.display_name}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Who owes */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <Label>Split between</Label>
          <div className="inline-flex rounded-lg bg-muted p-0.5 text-xs font-medium">
            <button
              type="button"
              onClick={() => setSplitMode("equal")}
              className={cn(
                "rounded-md px-2.5 py-1 transition-colors",
                splitMode === "equal"
                  ? "bg-card text-foreground shadow-2xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Equal
            </button>
            <button
              type="button"
              onClick={switchToCustom}
              className={cn(
                "rounded-md px-2.5 py-1 transition-colors",
                splitMode === "custom"
                  ? "bg-card text-foreground shadow-2xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Custom
            </button>
          </div>
        </div>

        {splitMode === "equal" ? (
          <div className="space-y-2">
            <div className="flex flex-wrap gap-2">
              {activeMembers.map((m) => {
                const selected = selectedIds.includes(m.id);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => toggleMember(m.id)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full pl-2 pr-3 py-1.5 text-sm font-medium border transition-all",
                      selected
                        ? "bg-accent text-accent-foreground border-primary/35"
                        : "bg-card text-muted-foreground opacity-65 hover:opacity-100",
                    )}
                  >
                    <span
                      className={cn(
                        "inline-flex size-4 items-center justify-center rounded-full border",
                        selected
                          ? "bg-primary border-primary text-primary-foreground"
                          : "border-muted-foreground/40",
                      )}
                    >
                      {selected && <Check className="size-2.5 stroke-[3]" />}
                    </span>
                    <span>{m.display_name}</span>
                  </button>
                );
              })}
            </div>
            {perPersonCents !== null && (
              <p className="text-xs text-muted-foreground tabular">
                {formatMoney(perPersonCents, currency)} each across {selectedIds.length}{" "}
                {selectedIds.length === 1 ? "person" : "people"}
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-2 rounded-2xl border bg-card p-3">
            {activeMembers.map((m) => (
              <div key={m.id} className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <MemberAvatar name={m.display_name} size="xs" />
                  <span className="text-sm font-medium truncate">{m.display_name}</span>
                </div>
                <div className="relative w-28 shrink-0">
                  <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                    {symbol}
                  </span>
                  <Input
                    type="text"
                    inputMode="decimal"
                    placeholder="0.00"
                    value={customInputs[m.id] ?? ""}
                    onChange={(e) =>
                      setCustomInputs((prev) => ({ ...prev, [m.id]: e.target.value }))
                    }
                    className="h-9 pl-7 text-right tabular text-sm"
                    aria-label={`${m.display_name}'s share`}
                  />
                </div>
              </div>
            ))}
            {amountCents !== null && (
              <div className="flex items-center justify-between pt-2 border-t text-xs">
                <span
                  className={cn(
                    "font-semibold tabular",
                    customSummary.diff === 0 ? "text-positive" : "text-negative",
                  )}
                >
                  {customSummary.diff === 0
                    ? "Exact match"
                    : customSummary.diff > 0
                      ? `${formatMoney(customSummary.diff, currency)} remaining`
                      : `${formatMoney(-customSummary.diff, currency)} over total`}
                </span>
                {customSummary.diff > 0 && activeMembers.length > 0 && (
                  <button
                    type="button"
                    className="font-medium text-primary hover:underline"
                    onClick={() => {
                      const target =
                        activeMembers.find((m) => !customInputs[m.id]?.trim()) ??
                        activeMembers[activeMembers.length - 1];
                      const prevCents = parseAmountToCents(customInputs[target.id] ?? "") ?? 0;
                      setCustomInputs((prev) => ({
                        ...prev,
                        [target.id]: centsToInput(prevCents + customSummary.diff),
                      }));
                    }}
                  >
                    Fill remaining
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Receipt, Repeat, Date */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
        <div className="space-y-1.5">
          <Label htmlFor="expense-date" className="text-xs text-muted-foreground">
            Date
          </Label>
          <Input
            id="expense-date"
            type="date"
            value={spentOn}
            onChange={(e) => setSpentOn(e.target.value)}
            className="h-10"
          />
        </div>

        {!existing && (
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground inline-flex items-center gap-1">
              <Repeat className="size-3" />
              Recurring bill?
            </Label>
            <div className="grid grid-cols-3 gap-1 rounded-xl bg-muted p-1">
              {(
                [
                  { value: "none", label: "Once" },
                  { value: "weekly", label: "Weekly" },
                  { value: "monthly", label: "Monthly" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setRepeat(opt.value)}
                  className={cn(
                    "rounded-lg py-1.5 text-xs font-medium transition-colors",
                    repeat === opt.value
                      ? "bg-card text-foreground shadow-2xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Optional receipt photo */}
      <div className="space-y-2">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
          onChange={handleFileChange}
          className="hidden"
          id="expense-receipt-input"
        />

        {receiptPreview || (keepExistingReceipt && existing?.receipt_path) ? (
          <div className="flex items-center gap-3 rounded-xl border bg-card p-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={
                receiptPreview ??
                `/api/h/${householdId}/receipt?path=${encodeURIComponent(existing!.receipt_path!)}`
              }
              alt="Receipt preview"
              className="size-12 rounded-lg object-cover border"
            />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate">
                {receiptFile ? receiptFile.name : "Receipt attached"}
              </p>
              <p className="text-xs text-muted-foreground">Stored privately for this household</p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={clearReceipt}
              aria-label="Remove receipt"
            >
              <X className="size-4" />
            </Button>
          </div>
        ) : (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => fileInputRef.current?.click()}
            className="rounded-xl text-muted-foreground"
          >
            <Camera className="size-4" />
            Add receipt photo (optional)
          </Button>
        )}
      </div>

      {error && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {error}
        </p>
      )}

      <div className="sticky bottom-0 flex items-center gap-2 pt-3 pb-1 -mx-1 px-1 bg-background/95 backdrop-blur-xs">
        {existing && (
          <Button
            type="button"
            variant="destructive"
            size="lg"
            onClick={handleDelete}
            disabled={isPending}
            aria-label="Delete expense"
          >
            <Trash2 className="size-4" />
          </Button>
        )}
        <Button type="submit" size="xl" className="flex-1" disabled={isPending} id="expense-submit">
          {isPending ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              Saving…
            </>
          ) : existing ? (
            "Save changes"
          ) : amountCents ? (
            `Add ${formatMoney(amountCents, currency)} expense`
          ) : (
            "Add expense"
          )}
        </Button>
      </div>
    </form>
  );
}
