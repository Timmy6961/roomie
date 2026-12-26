/** Shared domain types (mirror the Postgres schema). Money is integer cents. */

export type Household = {
  id: string;
  name: string;
  currency: string;
  invite_code: string;
  has_password: boolean;
  created_at: string;
};

export type Member = {
  id: string;
  household_id: string;
  display_name: string;
  archived_at: string | null;
  created_at: string;
};

export type Split = { member_id: string; share_cents: number };

export type SplitMode = "equal" | "custom";

export type Expense = {
  id: string;
  description: string;
  amount_cents: number;
  paid_by: string;
  split_mode: SplitMode;
  receipt_path: string | null;
  spent_on: string;
  recurring_id: string | null;
  created_by: string | null;
  created_at: string;
  splits: Split[];
};

export type Recurrence = "none" | "weekly" | "monthly";

export type Chore = {
  id: string;
  title: string;
  description: string | null;
  assigned_to: string | null;
  due_date: string | null;
  recurrence: Recurrence;
  rotate: boolean;
  completed_at: string | null;
  completed_by: string | null;
  created_at: string;
};

export type Settlement = {
  id: string;
  from_member: string;
  to_member: string;
  amount_cents: number;
  created_by: string | null;
  created_at: string;
};

export type RecurringExpense = {
  id: string;
  description: string;
  amount_cents: number;
  paid_by: string;
  split_mode: SplitMode;
  splits: Split[];
  interval: "weekly" | "monthly";
  next_due_date: string;
  active: boolean;
  created_at: string;
};

export type ActivityKind =
  | "household_created"
  | "member_joined"
  | "member_removed"
  | "expense_added"
  | "expense_edited"
  | "expense_deleted"
  | "chore_added"
  | "chore_completed"
  | "settlement"
  | "recurring_skipped";

export type Activity = {
  id: number;
  actor_id: string | null;
  kind: ActivityKind;
  payload: Record<string, unknown>;
  created_at: string;
};

export type ActionResult<T = null> = { ok: true; data: T } | { ok: false; error: string };
