"use client";

import { useState } from "react";
import { ArrowRight, CheckCircle2, ChevronDown, ChevronUp, Copy, HandCoins } from "lucide-react";
import { toast } from "sonner";
import type { MemberBalance, Payment } from "@/lib/balances";
import type { Member } from "@/lib/types";
import { formatMoney } from "@/lib/money";
import { MemberAvatar } from "@/components/member-avatar";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function BalancesCard({
  householdName,
  currency,
  members,
  balances,
  payments,
  totalSpentCents,
  onOpenSettle,
}: {
  householdName: string;
  currency: string;
  members: Member[];
  balances: MemberBalance[];
  payments: Payment[];
  totalSpentCents: number;
  onOpenSettle: () => void;
}) {
  const [showBreakdown, setShowBreakdown] = useState(false);

  const memberMap = new Map(members.map((m) => [m.id, m]));
  const nameOf = (id: string) => memberMap.get(id)?.display_name ?? "Former member";

  // Show active members + any archived member that still has a non-zero balance
  const visibleBalances = balances
    .filter((b) => {
      const m = memberMap.get(b.memberId);
      return !m?.archived_at || b.netCents !== 0;
    })
    .sort((a, b) => b.netCents - a.netCents);

  async function copySummary() {
    const lines = [`${householdName} — Balances`];
    if (payments.length === 0) {
      lines.push("Everyone is all squared up!");
    } else {
      for (const p of payments) {
        lines.push(`• ${nameOf(p.from)} owes ${nameOf(p.to)} ${formatMoney(p.amountCents, currency)}`);
      }
    }
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      toast.success("Balances copied as text");
    } catch {
      toast.info(lines.join(" · "));
    }
  }

  return (
    <section className="surface p-5 space-y-4" aria-label="Household balances">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Who owes whom
          </p>
          <p className="text-sm text-muted-foreground mt-0.5 tabular">
            Total shared spend:{" "}
            <span className="font-semibold text-foreground">
              {formatMoney(totalSpentCents, currency)}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          {payments.length > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={copySummary}
              aria-label="Copy balances as text"
              title="Copy balances as text"
              className="text-muted-foreground hover:text-foreground"
            >
              <Copy className="size-4" />
            </Button>
          )}
          <Button
            type="button"
            variant={payments.length > 0 ? "default" : "secondary"}
            size="sm"
            onClick={onOpenSettle}
            id="open-settle-up-btn"
          >
            <HandCoins className="size-4" />
            <span>Settle up</span>
          </Button>
        </div>
      </div>

      {/* Simplified debt list */}
      {payments.length === 0 ? (
        <div className="rounded-xl bg-positive-soft/75 border border-positive/15 px-4 py-3.5 flex items-center gap-3">
          <CheckCircle2 className="size-5 text-positive shrink-0" />
          <div>
            <p className="text-sm font-semibold text-foreground">All squared up</p>
            <p className="text-xs text-muted-foreground">
              {totalSpentCents === 0
                ? "Add your first shared expense to start tracking balances."
                : "Nobody owes anyone anything right now."}
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          {payments.map((p) => {
            const fromName = nameOf(p.from);
            const toName = nameOf(p.to);
            return (
              <div
                key={`${p.from}->${p.to}`}
                className="flex items-center justify-between gap-2 rounded-xl bg-muted/55 px-3.5 py-2.5"
              >
                <div className="flex items-center gap-2 min-w-0 text-sm">
                  <MemberAvatar name={fromName} size="xs" />
                  <span className="font-semibold truncate">{fromName}</span>
                  <ArrowRight className="size-3.5 text-muted-foreground shrink-0" />
                  <MemberAvatar name={toName} size="xs" />
                  <span className="font-semibold truncate">{toName}</span>
                </div>
                <span className="text-sm font-bold tabular text-negative shrink-0">
                  {formatMoney(p.amountCents, currency)}
                </span>
              </div>
            );
          })}
          {payments.length > 1 && (
            <p className="text-[11px] text-muted-foreground px-1">
              Simplified to {payments.length} minimum transfers to settle everyone.
            </p>
          )}
        </div>
      )}

      {/* Per-person totals */}
      {visibleBalances.length > 0 && (
        <div className="pt-1 border-t">
          <button
            type="button"
            onClick={() => setShowBreakdown((v) => !v)}
            className="w-full flex items-center justify-between py-1 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            <span>Per-person totals ({visibleBalances.length})</span>
            {showBreakdown ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
          </button>

          {showBreakdown && (
            <div className="mt-2 space-y-2">
              {visibleBalances.map((b) => {
                const name = nameOf(b.memberId);
                return (
                  <div
                    key={b.memberId}
                    className="flex items-center justify-between gap-3 py-1.5 text-sm"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <MemberAvatar name={name} size="sm" />
                      <div className="min-w-0">
                        <p className="font-medium truncate leading-tight">{name}</p>
                        <p className="text-[11px] text-muted-foreground tabular">
                          Paid {formatMoney(b.paidCents, currency)} · Share{" "}
                          {formatMoney(b.shareCents, currency)}
                        </p>
                      </div>
                    </div>
                    <span
                      className={cn(
                        "rounded-full px-2.5 py-0.5 text-xs font-bold tabular shrink-0",
                        b.netCents > 0
                          ? "bg-positive-soft text-positive"
                          : b.netCents < 0
                            ? "bg-negative-soft text-negative"
                            : "bg-muted text-muted-foreground",
                      )}
                    >
                      {b.netCents === 0
                        ? "Even"
                        : formatMoney(b.netCents, currency, { signed: true })}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
