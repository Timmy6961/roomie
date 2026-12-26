"use client";

import { useState, useTransition } from "react";
import {
  Camera,
  ChevronRight,
  Loader2,
  Plus,
  Receipt,
  Repeat,
  SkipForward,
} from "lucide-react";
import { toast } from "sonner";
import type { Expense, Member, RecurringExpense } from "@/lib/types";
import { loadMoreExpenses, logRecurring, skipRecurring } from "@/lib/actions/expenses";
import { formatMoney } from "@/lib/money";
import { formatShortDate, todayIso } from "@/lib/dates";
import { MemberAvatar } from "@/components/member-avatar";
import { ExpenseForm } from "@/components/expenses/expense-form";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export function ExpenseList({
  householdId,
  currency,
  members,
  meId,
  initialExpenses,
  initialHasMore,
  recurring,
  onAddClick,
}: {
  householdId: string;
  currency: string;
  members: Member[];
  meId: string | null;
  initialExpenses: Expense[];
  initialHasMore: boolean;
  recurring: RecurringExpense[];
  onAddClick: () => void;
}) {
  const [extraExpenses, setExtraExpenses] = useState<Expense[]>([]);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [loadingMore, setLoadingMore] = useState(false);
  const [selected, setSelected] = useState<Expense | null>(null);
  const [editing, setEditing] = useState(false);
  const [receiptFailed, setReceiptFailed] = useState(false);
  const [isPending, startTransition] = useTransition();

  const memberMap = new Map(members.map((m) => [m.id, m]));
  const nameOf = (id: string) => memberMap.get(id)?.display_name ?? "Former member";

  // Dedupe in case server revalidated initialExpenses
  const seen = new Set(initialExpenses.map((e) => e.id));
  const expenses = [
    ...initialExpenses,
    ...extraExpenses.filter((e) => !seen.has(e.id)),
  ];

  const today = todayIso();
  const dueRecurring = recurring.filter((r) => r.next_due_date <= today);

  async function handleLoadMore() {
    const last = expenses[expenses.length - 1];
    if (!last || loadingMore) return;
    setLoadingMore(true);
    const res = await loadMoreExpenses(householdId, {
      created_at: last.created_at,
      id: last.id,
    });
    setLoadingMore(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    setExtraExpenses((prev) => [...prev, ...res.data.expenses]);
    setHasMore(res.data.hasMore);
  }

  function handleLogRecurring(rec: RecurringExpense) {
    startTransition(async () => {
      const res = await logRecurring(householdId, rec.id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`Logged ${rec.description} (${formatMoney(rec.amount_cents, currency)})`);
    });
  }

  function handleSkipRecurring(rec: RecurringExpense) {
    startTransition(async () => {
      const res = await skipRecurring(householdId, rec.id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`Skipped ${rec.description} for this cycle`);
    });
  }

  return (
    <div className="space-y-4">
      {/* Visual reminder banner for due recurring expenses */}
      {dueRecurring.length > 0 && (
        <div className="space-y-2">
          {dueRecurring.map((rec) => (
            <div
              key={rec.id}
              className="rounded-2xl border border-warning/30 bg-warning-soft/75 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <span className="mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-xl bg-warning/15 text-warning">
                  <Repeat className="size-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold truncate">
                    {rec.description} ·{" "}
                    <span className="tabular">{formatMoney(rec.amount_cents, currency)}</span>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Recurring {rec.interval} bill due {formatShortDate(rec.next_due_date)} · Paid by{" "}
                    {nameOf(rec.paid_by)}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => handleLogRecurring(rec)}
                  disabled={isPending}
                >
                  Log it
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => handleSkipRecurring(rec)}
                  disabled={isPending}
                  title="Skip this cycle"
                >
                  <SkipForward className="size-3.5" />
                  Skip
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Expenses feed */}
      {expenses.length === 0 ? (
        <div className="surface p-8 text-center space-y-3">
          <div className="mx-auto inline-flex size-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
            <Receipt className="size-5" />
          </div>
          <div className="space-y-1">
            <p className="font-semibold">No expenses yet</p>
            <p className="text-sm text-muted-foreground max-w-xs mx-auto">
              Add groceries, rent, or utilities — takes under 10 seconds and balances update
              immediately.
            </p>
          </div>
          <Button type="button" size="lg" onClick={onAddClick} className="mt-1">
            <Plus className="size-4" />
            Add the first expense
          </Button>
        </div>
      ) : (
        <div className="surface overflow-hidden divide-y">
          {expenses.map((expense) => {
            const payer = nameOf(expense.paid_by);
            const splitCount = expense.splits.length;
            const myShare = meId
              ? expense.splits.find((s) => s.member_id === meId)?.share_cents ?? 0
              : null;

            return (
              <button
                key={expense.id}
                type="button"
                onClick={() => {
                  setSelected(expense);
                  setEditing(false);
                  setReceiptFailed(false);
                }}
                className="w-full px-4 py-3.5 flex items-center gap-3 text-left hover:bg-muted/45 transition-colors group"
              >
                <MemberAvatar name={payer} size="md" />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <p className="text-sm font-semibold truncate">{expense.description}</p>
                    {expense.recurring_id && (
                      <Repeat
                        className="size-3 text-muted-foreground shrink-0"
                        aria-label="Recurring expense"
                      />
                    )}
                    {expense.receipt_path && (
                      <Camera
                        className="size-3 text-muted-foreground shrink-0"
                        aria-label="Has receipt photo"
                      />
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground truncate mt-0.5">
                    {payer} paid · {expense.split_mode === "custom" ? "Custom" : `Split ${splitCount} ways`} ·{" "}
                    {formatShortDate(expense.spent_on)}
                  </p>
                </div>

                <div className="text-right shrink-0">
                  <p className="text-sm font-bold tabular">
                    {formatMoney(expense.amount_cents, currency)}
                  </p>
                  {meId && (
                    <p className="text-[11px] text-muted-foreground tabular">
                      {expense.paid_by === meId
                        ? myShare !== null && expense.amount_cents - myShare > 0
                          ? `lent ${formatMoney(expense.amount_cents - myShare, currency)}`
                          : "you paid"
                        : myShare && myShare > 0
                          ? `your share ${formatMoney(myShare, currency)}`
                          : "not involved"}
                    </p>
                  )}
                </div>
                <ChevronRight className="size-4 text-muted-foreground/50 group-hover:text-muted-foreground shrink-0" />
              </button>
            );
          })}
        </div>
      )}

      {hasMore && (
        <div className="flex justify-center">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleLoadMore}
            disabled={loadingMore}
          >
            {loadingMore ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Loading…
              </>
            ) : (
              "Load older expenses"
            )}
          </Button>
        </div>
      )}

      {/* Expense detail / edit dialog */}
      <Dialog
        open={!!selected}
        onOpenChange={(open) => {
          if (!open) {
            setSelected(null);
            setEditing(false);
          }
        }}
      >
        <DialogContent className="sm:max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl">
          {selected && !editing && (
            <>
              <DialogHeader>
                <DialogTitle className="text-left">{selected.description}</DialogTitle>
              </DialogHeader>
              <div className="space-y-4">
                <div className="rounded-2xl bg-muted/55 p-4 flex items-center justify-between">
                  <div>
                    <p className="text-xs text-muted-foreground">Paid by {nameOf(selected.paid_by)}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatShortDate(selected.spent_on)}
                    </p>
                  </div>
                  <p className="text-2xl font-extrabold tabular">
                    {formatMoney(selected.amount_cents, currency)}
                  </p>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Split ({selected.split_mode})
                  </p>
                  <div className="rounded-xl border divide-y">
                    {selected.splits.map((s) => (
                      <div
                        key={s.member_id}
                        className="px-3.5 py-2.5 flex items-center justify-between text-sm"
                      >
                        <div className="flex items-center gap-2">
                          <MemberAvatar name={nameOf(s.member_id)} size="xs" />
                          <span>{nameOf(s.member_id)}</span>
                        </div>
                        <span className="font-semibold tabular">
                          {formatMoney(s.share_cents, currency)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {selected.receipt_path && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Receipt
                    </p>
                    <a
                      href={`/api/h/${householdId}/receipt?path=${encodeURIComponent(selected.receipt_path)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="block overflow-hidden rounded-xl border bg-muted/40 hover:bg-muted/60 transition-colors"
                    >
                      {receiptFailed ? (
                        <div className="flex items-center gap-2.5 px-4 py-3 text-sm text-muted-foreground">
                          <Camera className="size-4 shrink-0" />
                          <span>Open receipt photo in new tab</span>
                        </div>
                      ) : (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={`/api/h/${householdId}/receipt?path=${encodeURIComponent(selected.receipt_path)}`}
                          alt={`Receipt for ${selected.description}`}
                          onError={() => setReceiptFailed(true)}
                          className="max-h-64 w-full object-contain"
                        />
                      )}
                    </a>
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" onClick={() => setSelected(null)}>
                    Close
                  </Button>
                  <Button type="button" onClick={() => setEditing(true)}>
                    Edit expense
                  </Button>
                </div>
              </div>
            </>
          )}

          {selected && editing && (
            <>
              <DialogHeader>
                <DialogTitle className="text-left">Edit expense</DialogTitle>
              </DialogHeader>
              <ExpenseForm
                householdId={householdId}
                currency={currency}
                members={members}
                meId={meId}
                existing={selected}
                onDone={() => {
                  setSelected(null);
                  setEditing(false);
                }}
              />
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
