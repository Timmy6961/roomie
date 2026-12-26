import { NextRequest, NextResponse } from "next/server";
import { getAccess } from "@/lib/access";
import { getBalances, getMembers } from "@/lib/data";
import { db } from "@/lib/supabase/server";
import { formatMoney } from "@/lib/money";

function csvCell(value: string | number | null | undefined) {
  const s = String(value ?? "");
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/**
 * Exports all household expenses & current balances as a downloadable CSV.
 */
export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const access = await getAccess(id);
  if (access.status !== "ok") {
    return NextResponse.json({ error: "Unauthorized" }, { status: access.status === "locked" ? 401 : 404 });
  }
  const { household } = access;

  const [members, { balances, payments }, expensesRes] = await Promise.all([
    getMembers(id),
    getBalances(id),
    db()
      .from("expenses")
      .select("spent_on, description, amount_cents, paid_by, split_mode, expense_splits(member_id, share_cents)")
      .eq("household_id", id)
      .order("spent_on", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(2000),
  ]);

  if (expensesRes.error) {
    return NextResponse.json({ error: "Could not export data" }, { status: 500 });
  }

  const nameOf = (memberId: string) =>
    members.find((m) => m.id === memberId)?.display_name ?? "Former member";

  const lines: string[] = [];

  // Section 1: Summary balances
  lines.push(["Member", "Paid", "Share", "Net Balance"].map(csvCell).join(","));
  for (const b of balances) {
    lines.push(
      [
        nameOf(b.memberId),
        (b.paidCents / 100).toFixed(2),
        (b.shareCents / 100).toFixed(2),
        (b.netCents / 100).toFixed(2),
      ]
        .map(csvCell)
        .join(","),
    );
  }

  if (payments.length > 0) {
    lines.push("");
    lines.push(["Suggested Settle-Up", "From", "To", "Amount"].map(csvCell).join(","));
    for (const p of payments) {
      lines.push(
        ["Payment", nameOf(p.from), nameOf(p.to), formatMoney(p.amountCents, household.currency)]
          .map(csvCell)
          .join(","),
      );
    }
  }

  // Section 2: Expenses
  lines.push("");
  lines.push(["Date", "Description", "Amount", "Currency", "Paid By", "Split Mode", "Split Details"].map(csvCell).join(","));
  type Row = {
    spent_on: string;
    description: string;
    amount_cents: number;
    paid_by: string;
    split_mode: string;
    expense_splits: { member_id: string; share_cents: number }[];
  };
  for (const e of (expensesRes.data ?? []) as unknown as Row[]) {
    const splitSummary = e.expense_splits
      .map((s) => `${nameOf(s.member_id)}: ${(Number(s.share_cents) / 100).toFixed(2)}`)
      .join("; ");
    lines.push(
      [
        e.spent_on,
        e.description,
        (Number(e.amount_cents) / 100).toFixed(2),
        household.currency,
        nameOf(e.paid_by),
        e.split_mode,
        splitSummary,
      ]
        .map(csvCell)
        .join(","),
    );
  }

  const slug = household.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "household";
  return new NextResponse(lines.join("\n"), {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${slug}-expenses.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
