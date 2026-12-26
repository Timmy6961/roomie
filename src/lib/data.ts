import "server-only";
import { db } from "@/lib/supabase/server";
import { netFromTotals, simplifyDebts, type MemberBalance, type MemberTotals, type Payment } from "@/lib/balances";
import type { Activity, Chore, Expense, Member, RecurringExpense, Settlement } from "@/lib/types";

/**
 * Read-side data access. Callers MUST have already checked access with
 * `requireAccess` / `getAccess` — these functions trust the household id.
 */

export const EXPENSE_PAGE_SIZE = 30;

const EXPENSE_SELECT =
  "id, description, amount_cents, paid_by, split_mode, receipt_path, spent_on, recurring_id, created_by, created_at, expense_splits(member_id, share_cents)";

type ExpenseRow = Omit<Expense, "splits"> & {
  expense_splits: { member_id: string; share_cents: number }[];
};

const toExpense = ({ expense_splits, ...rest }: ExpenseRow): Expense => ({
  ...rest,
  amount_cents: Number(rest.amount_cents),
  splits: expense_splits.map((s) => ({ member_id: s.member_id, share_cents: Number(s.share_cents) })),
});

function must<T>(res: { data: T | null; error: { message: string } | null }, what: string): T {
  if (res.error) throw new Error(`Could not load ${what}: ${res.error.message}`);
  return res.data as T;
}

export async function getMembers(householdId: string): Promise<Member[]> {
  return must(
    await db()
      .from("members")
      .select("id, household_id, display_name, archived_at, created_at")
      .eq("household_id", householdId)
      .order("created_at")
      .order("id"),
    "members",
  );
}

/** Expenses newest-first, keyset-paginated by (created_at, id). */
export async function getExpenses(householdId: string, before?: { created_at: string; id: string }) {
  let q = db()
    .from("expenses")
    .select(EXPENSE_SELECT)
    .eq("household_id", householdId)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(EXPENSE_PAGE_SIZE + 1);
  if (before) {
    q = q.or(`created_at.lt.${before.created_at},and(created_at.eq.${before.created_at},id.lt.${before.id})`);
  }
  const rows = must(await q, "expenses") as unknown as ExpenseRow[];
  const hasMore = rows.length > EXPENSE_PAGE_SIZE;
  return { expenses: rows.slice(0, EXPENSE_PAGE_SIZE).map(toExpense), hasMore };
}

export async function getExpense(householdId: string, expenseId: string): Promise<Expense | null> {
  const row = must(
    await db().from("expenses").select(EXPENSE_SELECT).eq("household_id", householdId).eq("id", expenseId).maybeSingle(),
    "expense",
  ) as unknown as ExpenseRow | null;
  return row ? toExpense(row) : null;
}

export async function getBalances(householdId: string): Promise<{
  balances: MemberBalance[];
  payments: Payment[];
  totalSpentCents: number;
}> {
  const totals = must(
    await db().rpc("household_totals", { p_household_id: householdId }),
    "balances",
  ) as MemberTotals[];
  const balances = totals.map(netFromTotals);
  return {
    balances,
    payments: simplifyDebts(balances),
    totalSpentCents: balances.reduce((sum, b) => sum + b.paidCents, 0),
  };
}

export async function getChores(householdId: string) {
  const [open, done] = await Promise.all([
    db()
      .from("chores")
      .select("*")
      .eq("household_id", householdId)
      .is("completed_at", null)
      .order("due_date", { ascending: true, nullsFirst: false })
      .order("created_at"),
    db()
      .from("chores")
      .select("*")
      .eq("household_id", householdId)
      .not("completed_at", "is", null)
      .order("completed_at", { ascending: false })
      .limit(15),
  ]);
  return {
    open: must(open, "chores") as Chore[],
    done: must(done, "chores") as Chore[],
  };
}

export async function getSettlements(householdId: string, limit = 20): Promise<Settlement[]> {
  const rows = must(
    await db()
      .from("settlements")
      .select("id, from_member, to_member, amount_cents, created_by, created_at")
      .eq("household_id", householdId)
      .order("created_at", { ascending: false })
      .limit(limit),
    "settlements",
  ) as Settlement[];
  return rows.map((r) => ({ ...r, amount_cents: Number(r.amount_cents) }));
}

export async function getRecurring(householdId: string): Promise<RecurringExpense[]> {
  const rows = must(
    await db()
      .from("recurring_expenses")
      .select("id, description, amount_cents, paid_by, split_mode, splits, interval, next_due_date, active, created_at")
      .eq("household_id", householdId)
      .eq("active", true)
      .order("next_due_date"),
    "recurring expenses",
  ) as RecurringExpense[];
  return rows.map((r) => ({ ...r, amount_cents: Number(r.amount_cents) }));
}

export async function getActivity(householdId: string, limit = 40): Promise<Activity[]> {
  return must(
    await db()
      .from("activity")
      .select("id, actor_id, kind, payload, created_at")
      .eq("household_id", householdId)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(limit),
    "activity",
  );
}
