"use client";

import { useState } from "react";
import { CheckSquare, Clock, Plus, Receipt, X } from "lucide-react";
import type { MemberBalance, Payment } from "@/lib/balances";
import type {
  Activity,
  Chore,
  Expense,
  Household,
  Member,
  RecurringExpense,
  Settlement,
} from "@/lib/types";
import { todayIso } from "@/lib/dates";
import { CopyLinkButton } from "@/components/household/copy-link-button";
import { BalancesCard } from "@/components/expenses/balances-card";
import { ExpenseList } from "@/components/expenses/expense-list";
import { ExpenseForm } from "@/components/expenses/expense-form";
import { SettleUpDialog } from "@/components/expenses/settle-up-dialog";
import { ChoreSection } from "@/components/chores/chore-section";
import { ActivityFeed } from "@/components/activity/activity-feed";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export function HouseholdDashboard({
  household,
  members,
  meId,
  balances,
  payments,
  totalSpentCents,
  expenses,
  hasMoreExpenses,
  openChores,
  doneChores,
  settlements,
  recurring,
  activity,
  justCreated,
}: {
  household: Household;
  members: Member[];
  meId: string | null;
  balances: MemberBalance[];
  payments: Payment[];
  totalSpentCents: number;
  expenses: Expense[];
  hasMoreExpenses: boolean;
  openChores: Chore[];
  doneChores: Chore[];
  settlements: Settlement[];
  recurring: RecurringExpense[];
  activity: Activity[];
  justCreated: boolean;
}) {
  const [showWelcome, setShowWelcome] = useState(justCreated);
  const [addExpenseOpen, setAddExpenseOpen] = useState(false);
  const [settleOpen, setSettleOpen] = useState(false);
  const [tab, setTab] = useState("money");

  const today = todayIso();
  const overdueChores = openChores.filter((c) => c.due_date && c.due_date < today).length;

  return (
    <div className="space-y-4">
      {/* Celebratory invite banner right after household creation */}
      {showWelcome && (
        <div className="rounded-2xl border border-primary/25 bg-accent/70 p-4 sm:p-5 space-y-3 animate-[var(--animate-rise)]">
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-0.5">
              <p className="font-bold text-base tracking-tight">
                {household.name} is ready — invite your housemates
              </p>
              <p className="text-sm text-muted-foreground">
                Anyone with this link can view balances, add expenses, and check off chores. Code:{" "}
                <span className="font-mono font-semibold text-foreground">
                  {household.invite_code}
                </span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowWelcome(false)}
              className="rounded-lg p-1 text-muted-foreground hover:text-foreground"
              aria-label="Dismiss welcome banner"
            >
              <X className="size-4" />
            </button>
          </div>
          <CopyLinkButton
            householdId={household.id}
            householdName={household.name}
            variant="default"
            size="lg"
            className="w-full sm:w-auto"
          />
        </div>
      )}

      {/* Top live balances summary — always immediately visible */}
      <BalancesCard
        householdName={household.name}
        currency={household.currency}
        members={members}
        balances={balances}
        payments={payments}
        totalSpentCents={totalSpentCents}
        onOpenSettle={() => setSettleOpen(true)}
      />

      {/* Primary action row (desktop + tablet; mobile also gets a sticky bottom bar) */}
      <div className="flex items-center justify-between gap-3">
        <Tabs value={tab} onValueChange={setTab} className="w-full">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <TabsList className="h-11 rounded-xl p-1 w-full sm:w-auto grid grid-cols-3 sm:inline-flex">
              <TabsTrigger value="money" className="rounded-lg gap-1.5 px-3.5 text-sm" id="tab-money">
                <Receipt className="size-3.5" />
                <span>Expenses</span>
              </TabsTrigger>
              <TabsTrigger value="chores" className="rounded-lg gap-1.5 px-3.5 text-sm" id="tab-chores">
                <CheckSquare className="size-3.5" />
                <span>Chores</span>
                {openChores.length > 0 && (
                  <span
                    className={
                      overdueChores > 0
                        ? "ml-0.5 rounded-full bg-negative text-white px-1.5 py-0.2 text-[10px] font-bold tabular"
                        : "ml-0.5 rounded-full bg-primary/15 text-primary px-1.5 py-0.2 text-[10px] font-bold tabular"
                    }
                  >
                    {openChores.length}
                  </span>
                )}
              </TabsTrigger>
              <TabsTrigger value="activity" className="rounded-lg gap-1.5 px-3.5 text-sm" id="tab-activity">
                <Clock className="size-3.5" />
                <span>Activity</span>
              </TabsTrigger>
            </TabsList>

            <Button
              type="button"
              size="lg"
              onClick={() => setAddExpenseOpen(true)}
              className="hidden sm:inline-flex"
              id="add-expense-desktop-btn"
            >
              <Plus className="size-4" />
              Add expense
            </Button>
          </div>

          <TabsContent value="money" className="mt-4">
            <ExpenseList
              householdId={household.id}
              currency={household.currency}
              members={members}
              meId={meId}
              initialExpenses={expenses}
              initialHasMore={hasMoreExpenses}
              recurring={recurring}
              onAddClick={() => setAddExpenseOpen(true)}
            />
          </TabsContent>

          <TabsContent value="chores" className="mt-4">
            <ChoreSection
              householdId={household.id}
              members={members}
              openChores={openChores}
              doneChores={doneChores}
            />
          </TabsContent>

          <TabsContent value="activity" className="mt-4">
            <ActivityFeed activity={activity} members={members} currency={household.currency} />
          </TabsContent>
        </Tabs>
      </div>

      {/* Mobile sticky thumb-reach primary CTA */}
      <div className="sm:hidden fixed inset-x-0 bottom-0 z-30 bg-gradient-to-t from-background via-background/95 to-transparent pt-4 px-4 safe-bottom pointer-events-none">
        <div className="mx-auto max-w-3xl pointer-events-auto">
          <Button
            type="button"
            size="xl"
            className="w-full shadow-[var(--shadow-lift)]"
            onClick={() => setAddExpenseOpen(true)}
            id="add-expense-mobile-btn"
          >
            <Plus className="size-5" />
            Add expense
          </Button>
        </div>
      </div>

      {/* Fast Add Expense modal */}
      <Dialog open={addExpenseOpen} onOpenChange={setAddExpenseOpen}>
        <DialogContent className="sm:max-w-md max-h-[92dvh] overflow-y-auto rounded-2xl">
          <DialogHeader>
            <DialogTitle>Add expense</DialogTitle>
          </DialogHeader>
          <ExpenseForm
            householdId={household.id}
            currency={household.currency}
            members={members}
            meId={meId}
            onDone={() => setAddExpenseOpen(false)}
          />
        </DialogContent>
      </Dialog>

      {/* Settle Up dialog */}
      <SettleUpDialog
        open={settleOpen}
        onOpenChange={setSettleOpen}
        householdId={household.id}
        currency={household.currency}
        members={members}
        payments={payments}
        settlements={settlements}
      />
    </div>
  );
}
