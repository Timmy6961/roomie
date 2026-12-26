/**
 * Balance math for Roost.
 *
 * Everything is integer cents. A member's NET balance is:
 *
 *     net = Σ expenses they paid
 *         - Σ their share of every expense
 *         + Σ settlements they paid out
 *         - Σ settlements they received
 *
 *   net > 0  → the group owes them money
 *   net < 0  → they owe the group money
 *   Σ net over all members is always exactly 0.
 *
 * The four sums are aggregated in Postgres (`household_totals`) so the result
 * is exact regardless of how many expenses a household has. `computeBalances`
 * below is the equivalent from raw rows — used for tests and as executable
 * documentation of the formula.
 *
 * "Simplified debts" turns the nets into the smallest practical list of
 * payments with the classic greedy algorithm: repeatedly match the person who
 * owes the most with the person who is owed the most. This yields at most
 * (n − 1) payments, never asks anyone to pay someone they don't need to pay
 * more than once, and is optimal or near-optimal for household-sized groups.
 */

export type MemberTotals = {
  member_id: string;
  paid_cents: number;
  share_cents: number;
  settled_out: number;
  settled_in: number;
};

export type MemberBalance = {
  memberId: string;
  /** Total this person has paid for shared expenses. */
  paidCents: number;
  /** This person's share of all shared expenses (their real spending). */
  shareCents: number;
  /** Net position after settlements. >0 = is owed, <0 = owes. */
  netCents: number;
};

export type Payment = { from: string; to: string; amountCents: number };

export function netFromTotals(t: MemberTotals): MemberBalance {
  const paid = Number(t.paid_cents);
  const share = Number(t.share_cents);
  return {
    memberId: t.member_id,
    paidCents: paid,
    shareCents: share,
    netCents: paid - share + Number(t.settled_out) - Number(t.settled_in),
  };
}

export type BalanceExpense = {
  amount_cents: number;
  paid_by: string;
  splits: { member_id: string; share_cents: number }[];
};

export type BalanceSettlement = {
  from_member: string;
  to_member: string;
  amount_cents: number;
};

/** Reference implementation from raw rows (mirrors `household_totals`). */
export function computeBalances(
  memberIds: string[],
  expenses: BalanceExpense[],
  settlements: BalanceSettlement[],
): MemberBalance[] {
  const totals = new Map<string, MemberTotals>();
  const get = (id: string) => {
    let t = totals.get(id);
    if (!t) {
      t = { member_id: id, paid_cents: 0, share_cents: 0, settled_out: 0, settled_in: 0 };
      totals.set(id, t);
    }
    return t;
  };
  memberIds.forEach(get);

  for (const e of expenses) {
    get(e.paid_by).paid_cents += e.amount_cents;
    for (const s of e.splits) get(s.member_id).share_cents += s.share_cents;
  }
  for (const s of settlements) {
    get(s.from_member).settled_out += s.amount_cents;
    get(s.to_member).settled_in += s.amount_cents;
  }
  return [...totals.values()].map(netFromTotals);
}

/**
 * Greedy debt simplification. Input nets must sum to zero (they always do
 * when produced from consistent data).
 */
export function simplifyDebts(balances: Pick<MemberBalance, "memberId" | "netCents">[]): Payment[] {
  const debtors = balances
    .filter((b) => b.netCents < 0)
    .map((b) => ({ id: b.memberId, amount: -b.netCents }));
  const creditors = balances
    .filter((b) => b.netCents > 0)
    .map((b) => ({ id: b.memberId, amount: b.netCents }));

  const payments: Payment[] = [];

  while (debtors.length && creditors.length) {
    // Largest first keeps the number of payments minimal in practice and makes
    // results deterministic. Tie-break on id for stability.
    debtors.sort((a, b) => b.amount - a.amount || a.id.localeCompare(b.id));
    creditors.sort((a, b) => b.amount - a.amount || a.id.localeCompare(b.id));

    const d = debtors[0];
    const c = creditors[0];
    const amount = Math.min(d.amount, c.amount);

    if (amount > 0) payments.push({ from: d.id, to: c.id, amountCents: amount });

    d.amount -= amount;
    c.amount -= amount;
    if (d.amount === 0) debtors.shift();
    if (c.amount === 0) creditors.shift();
  }

  return payments;
}

/**
 * Split `totalCents` equally between `memberIds`. Leftover cents (from
 * indivisible amounts) go to the first members in the list, so the shares
 * always add up to the exact total. E.g. 1000 / 3 → 334, 333, 333.
 */
export function splitEqually(totalCents: number, memberIds: string[]) {
  const n = memberIds.length;
  if (n === 0) return [];
  const base = Math.floor(totalCents / n);
  const remainder = totalCents - base * n;
  return memberIds.map((member_id, i) => ({
    member_id,
    share_cents: base + (i < remainder ? 1 : 0),
  }));
}
