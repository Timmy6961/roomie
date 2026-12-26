"use server";

import { z } from "zod";
import { requireAccess } from "@/lib/access";
import { getBalances, getChores, getMembers, getRecurring } from "@/lib/data";
import { formatMoney } from "@/lib/money";
import { todayIso } from "@/lib/dates";
import { run, UserError } from "@/lib/actions/util";

const emailSchema = z.string().trim().email("Enter a valid email address");

/**
 * Sends a clean summary email (unpaid balances + overdue/due chores + due
 * recurring bills) via Resend. Works out of the box when RESEND_API_KEY is
 * configured; fails with a helpful message otherwise.
 */
export async function sendReminderEmail(householdId: string, toEmail: string) {
  return run(async () => {
    const household = await requireAccess(householdId);
    const to = emailSchema.parse(toEmail);

    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) {
      throw new UserError(
        "Email reminders need RESEND_API_KEY configured in your environment variables. Copy the text summary instead!",
      );
    }

    const [{ payments }, { open: openChores }, members, recurring] = await Promise.all([
      getBalances(householdId),
      getChores(householdId),
      getMembers(householdId),
      getRecurring(householdId),
    ]);

    const nameOf = (id: string | null) =>
      members.find((m) => m.id === id)?.display_name ?? "Anyone";
    const today = todayIso();
    const dueChores = openChores.filter((c) => c.due_date && c.due_date <= today);
    const dueRecurring = recurring.filter((r) => r.next_due_date <= today);

    const siteUrl = (
      process.env.NEXT_PUBLIC_SITE_URL ||
      (process.env.VERCEL_PROJECT_PRODUCTION_URL
        ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
        : process.env.VERCEL_URL
          ? `https://${process.env.VERCEL_URL}`
          : "http://localhost:3000")
    ).replace(/\/$/, "");
    const householdUrl = `${siteUrl}/h/${householdId}`;

    const lines: string[] = [];
    lines.push(`${household.name} — quick check-in`);
    lines.push("");

    if (payments.length > 0) {
      lines.push("Who owes whom:");
      for (const p of payments) {
        lines.push(
          `  • ${nameOf(p.from)} → ${nameOf(p.to)}: ${formatMoney(p.amountCents, household.currency)}`,
        );
      }
      lines.push("");
    } else {
      lines.push("Balances: everyone is squared up!");
      lines.push("");
    }

    if (dueChores.length > 0) {
      lines.push("Overdue or due today:");
      for (const c of dueChores) {
        lines.push(`  • ${c.title} (${nameOf(c.assigned_to)} — due ${c.due_date})`);
      }
      lines.push("");
    } else if (openChores.length > 0) {
      lines.push(`Open chores (${openChores.length}):`);
      for (const c of openChores.slice(0, 6)) {
        lines.push(
          `  • ${c.title} (${nameOf(c.assigned_to)}${c.due_date ? ` — due ${c.due_date}` : ""})`,
        );
      }
      lines.push("");
    }

    if (dueRecurring.length > 0) {
      lines.push("Recurring bills ready to log:");
      for (const r of dueRecurring) {
        lines.push(
          `  • ${r.description}: ${formatMoney(r.amount_cents, household.currency)} (paid by ${nameOf(r.paid_by)})`,
        );
      }
      lines.push("");
    }

    lines.push(`Open household: ${householdUrl}`);

    const from = process.env.RESEND_FROM || "Roomie <onboarding@resend.dev>";
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject: `${household.name}: balances & chores check-in`,
        text: lines.join("\n"),
      }),
    });

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      console.error("[roomie] Resend error:", res.status, body);
      throw new UserError("Could not send email right now. Check your Resend settings.");
    }

    return null;
  });
}
