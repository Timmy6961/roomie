/**
 * Optional Supabase Edge Function for scheduled reminder emails (via Resend).
 *
 * Deploy with:
 *   supabase functions deploy send-reminders
 *   supabase secrets set RESEND_API_KEY=re_... SITE_URL=https://your-app.vercel.app
 *
 * Trigger with a POST body: { "household_id": "<uuid>", "to": "flat@example.com" }
 * (or call from a Supabase pg_cron schedule).
 */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

Deno.serve(async (req) => {
  if (req.method !== "POST") {
    return new Response("Method Not Allowed", { status: 405 });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const resendKey = Deno.env.get("RESEND_API_KEY");
  const siteUrl = (Deno.env.get("SITE_URL") ?? "http://localhost:3000").replace(/\/$/, "");
  const from = Deno.env.get("RESEND_FROM") ?? "Roomie <onboarding@resend.dev>";

  if (!supabaseUrl || !serviceKey || !resendKey) {
    return Response.json(
      { error: "Missing SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, or RESEND_API_KEY" },
      { status: 500 },
    );
  }

  const { household_id, to } = (await req.json().catch(() => ({}))) as {
    household_id?: string;
    to?: string;
  };
  if (!household_id || !to) {
    return Response.json({ error: "Provide household_id and to" }, { status: 400 });
  }

  const supabase = createClient(supabaseUrl, serviceKey);
  const today = new Date().toISOString().slice(0, 10);

  const [{ data: household }, { data: members }, { data: totals }, { data: overdueChores }] =
    await Promise.all([
      supabase.from("households").select("id, name, currency").eq("id", household_id).single(),
      supabase.from("members").select("id, display_name").eq("household_id", household_id),
      supabase.rpc("household_totals", { p_household_id: household_id }),
      supabase
        .from("chores")
        .select("title, due_date, assigned_to")
        .eq("household_id", household_id)
        .is("completed_at", null)
        .lte("due_date", today),
    ]);

  if (!household) {
    return Response.json({ error: "Household not found" }, { status: 404 });
  }

  const nameOf = (id: string | null) =>
    members?.find((m) => m.id === id)?.display_name ?? "Anyone";

  const unpaid = (totals ?? [])
    .map((t: { member_id: string; paid_cents: number; share_cents: number; settled_out: number; settled_in: number }) => ({
      name: nameOf(t.member_id),
      net: Number(t.paid_cents) - Number(t.share_cents) + Number(t.settled_out) - Number(t.settled_in),
    }))
    .filter((x: { net: number }) => x.net !== 0);

  const lines: string[] = [
    `${household.name} — weekly reminder`,
    "",
    unpaid.length > 0
      ? "Open balances:\n" +
        unpaid
          .map(
            (x: { name: string; net: number }) =>
              `  • ${x.name}: ${x.net > 0 ? "+" : "-"}${(Math.abs(x.net) / 100).toFixed(2)} ${household.currency}`,
          )
          .join("\n")
      : "Balances: everyone is squared up!",
    "",
    (overdueChores?.length ?? 0) > 0
      ? "Chores due or overdue:\n" +
        overdueChores!
          .map((c) => `  • ${c.title} (${nameOf(c.assigned_to)} — due ${c.due_date})`)
          .join("\n")
      : "Chores: nothing overdue.",
    "",
    `Open household: ${siteUrl}/h/${household.id}`,
  ];

  const emailRes = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${resendKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject: `${household.name}: balances & chores reminder`,
      text: lines.join("\n"),
    }),
  });

  if (!emailRes.ok) {
    return Response.json({ error: await emailRes.text() }, { status: 502 });
  }

  return Response.json({ ok: true });
});
