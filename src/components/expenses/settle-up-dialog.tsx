"use client";

import { useTransition } from "react";
import { ArrowRight, Check, CheckCircle2, Loader2, Undo2 } from "lucide-react";
import { toast } from "sonner";
import type { Payment } from "@/lib/balances";
import type { Member, Settlement } from "@/lib/types";
import { deleteSettlement, recordSettlements } from "@/lib/actions/settlements";
import { formatMoney } from "@/lib/money";
import { formatRelativeTime } from "@/lib/dates";
import { MemberAvatar } from "@/components/member-avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export function SettleUpDialog({
  open,
  onOpenChange,
  householdId,
  currency,
  members,
  payments,
  settlements,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  householdId: string;
  currency: string;
  members: Member[];
  payments: Payment[];
  settlements: Settlement[];
}) {
  const [isPending, startTransition] = useTransition();
  const memberMap = new Map(members.map((m) => [m.id, m]));
  const nameOf = (id: string) => memberMap.get(id)?.display_name ?? "Former member";

  function settleOne(p: Payment) {
    startTransition(async () => {
      const res = await recordSettlements(householdId, [
        { from: p.from, to: p.to, amount_cents: p.amountCents },
      ]);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        `Settled ${formatMoney(p.amountCents, currency)} (${nameOf(p.from)} → ${nameOf(p.to)})`,
      );
    });
  }

  function settleAll() {
    if (payments.length === 0) return;
    startTransition(async () => {
      const res = await recordSettlements(
        householdId,
        payments.map((p) => ({ from: p.from, to: p.to, amount_cents: p.amountCents })),
      );
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Everyone is squared up!");
      onOpenChange(false);
    });
  }

  function undoSettlement(s: Settlement) {
    startTransition(async () => {
      const res = await deleteSettlement(householdId, s.id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Settlement undone");
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md max-h-[88dvh] overflow-y-auto rounded-2xl">
        <DialogHeader>
          <DialogTitle>Settle up</DialogTitle>
          <DialogDescription>
            Minimum transfers needed to bring everyone’s balance to zero.
          </DialogDescription>
        </DialogHeader>

        {payments.length === 0 ? (
          <div className="rounded-2xl bg-positive-soft/75 border border-positive/20 p-5 text-center space-y-1.5">
            <CheckCircle2 className="size-7 text-positive mx-auto" />
            <p className="font-semibold">Everyone is already squared up</p>
            <p className="text-xs text-muted-foreground">No payments needed right now.</p>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="space-y-2">
              {payments.map((p) => {
                const fromName = nameOf(p.from);
                const toName = nameOf(p.to);
                return (
                  <div
                    key={`${p.from}->${p.to}`}
                    className="rounded-xl border bg-card p-3 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-1.5 text-sm">
                        <MemberAvatar name={fromName} size="xs" />
                        <span className="font-semibold truncate">{fromName}</span>
                        <ArrowRight className="size-3.5 text-muted-foreground shrink-0" />
                        <MemberAvatar name={toName} size="xs" />
                        <span className="font-semibold truncate">{toName}</span>
                      </div>
                      <p className="text-base font-extrabold tabular text-foreground pl-0.5">
                        {formatMoney(p.amountCents, currency)}
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      disabled={isPending}
                      onClick={() => settleOne(p)}
                    >
                      <Check className="size-3.5" />
                      Mark paid
                    </Button>
                  </div>
                );
              })}
            </div>

            {payments.length > 1 && (
              <Button
                type="button"
                size="lg"
                className="w-full"
                disabled={isPending}
                onClick={settleAll}
                id="settle-all-btn"
              >
                {isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  `Mark all ${payments.length} as settled`
                )}
              </Button>
            )}
          </div>
        )}

        {settlements.length > 0 && (
          <div className="pt-3 border-t space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Recent settlements
            </p>
            <div className="space-y-1.5">
              {settlements.slice(0, 6).map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between gap-2 rounded-xl bg-muted/45 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-medium truncate">
                      {nameOf(s.from_member)} → {nameOf(s.to_member)} ·{" "}
                      <span className="font-bold tabular">
                        {formatMoney(s.amount_cents, currency)}
                      </span>
                    </p>
                    <p className="text-muted-foreground">{formatRelativeTime(s.created_at)}</p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    disabled={isPending}
                    onClick={() => undoSettlement(s)}
                    title="Undo settlement"
                    aria-label="Undo settlement"
                    className="text-muted-foreground hover:text-destructive shrink-0"
                  >
                    <Undo2 className="size-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
