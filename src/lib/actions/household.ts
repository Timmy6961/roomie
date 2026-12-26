"use server";

import { z } from "zod";
import {
  getHouseholdRow,
  grantAccessCookie,
  hashPassword,
  isUuid,
  requireAccess,
  setMeCookie,
  getMeId,
  verifyPassword,
} from "@/lib/access";
import { db } from "@/lib/supabase/server";
import { isCurrency } from "@/lib/money";
import { check, refresh, run, UserError } from "@/lib/actions/util";
import type { Member } from "@/lib/types";

const name = (max: number, label: string) =>
  z.string().trim().min(1, `${label} can't be empty`).max(max, `${label} is too long (max ${max})`);

const createSchema = z.object({
  name: name(60, "Household name"),
  currency: z.string().refine(isCurrency, "Pick a currency"),
  yourName: name(40, "Your name"),
  others: z.array(z.string().trim().max(40, "Names are max 40 characters")).max(19, "Max 20 people for now"),
  password: z.string().max(100).optional(),
});

export async function createHousehold(input: z.input<typeof createSchema>) {
  return run(async () => {
    const data = createSchema.parse(input);
    const names = [data.yourName, ...data.others.filter(Boolean)];
    const lower = names.map((n) => n.toLowerCase());
    if (new Set(lower).size !== lower.length) throw new UserError("Each person needs a different name.");

    const pw = data.password?.trim();
    const passwordHash = pw ? await hashPassword(pw) : null;

    const rows = check(
      await db().rpc("create_household", {
        p_name: data.name,
        p_currency: data.currency,
        p_password_hash: passwordHash,
        p_member_names: names,
      }),
      "Could not create household",
    ) as { household_id: string; invite_code: string }[];
    const { household_id } = rows[0];

    // This device is the creator: remember who they are and unlock it.
    const me = check(
      await db().from("members").select("id").eq("household_id", household_id).eq("display_name", data.yourName).single(),
      "Could not load members",
    ) as { id: string };
    await setMeCookie(household_id, me.id);
    if (passwordHash) await grantAccessCookie(household_id, passwordHash);

    return { id: household_id };
  });
}

/** Invite codes are case-insensitive and ignore spaces/dashes. */
export async function findHouseholdByCode(code: string) {
  return run(async () => {
    const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (clean.length < 4) throw new UserError("That code looks too short.");
    const row = check(
      await db().from("households").select("id").eq("invite_code", clean).maybeSingle(),
      "Could not look up code",
    ) as { id: string } | null;
    if (!row) throw new UserError("No household found with that code.");
    return { id: row.id };
  });
}

export async function unlockHousehold(householdId: string, password: string) {
  return run(async () => {
    if (!isUuid(householdId)) throw new UserError("Unknown household.");
    const row = await getHouseholdRow(householdId);
    if (!row) throw new UserError("Unknown household.");
    if (!row.optional_password_hash) return null;
    const ok = await verifyPassword(password, row.optional_password_hash);
    if (!ok) throw new UserError("Wrong password. Ask a housemate for it.");
    await grantAccessCookie(householdId, row.optional_password_hash);
    refresh(householdId);
    return null;
  });
}

const settingsSchema = z.object({
  name: name(60, "Household name"),
  currency: z.string().refine(isCurrency, "Pick a currency"),
});

export async function updateHousehold(householdId: string, input: z.input<typeof settingsSchema>) {
  return run(async () => {
    await requireAccess(householdId);
    const data = settingsSchema.parse(input);
    check(
      await db().from("households").update({ name: data.name, currency: data.currency }).eq("id", householdId),
      "Could not save settings",
    );
    refresh(householdId);
    return null;
  });
}

export async function setHouseholdPassword(householdId: string, password: string | null) {
  return run(async () => {
    await requireAccess(householdId);
    const pw = password?.trim() || null;
    if (pw && pw.length < 4) throw new UserError("Use at least 4 characters.");
    const hash = pw ? await hashPassword(pw) : null;
    check(
      await db().from("households").update({ optional_password_hash: hash }).eq("id", householdId),
      "Could not update password",
    );
    // Keep this device unlocked after changing the password.
    if (hash) await grantAccessCookie(householdId, hash);
    refresh(householdId);
    return null;
  });
}

// ---------------------------------------------------------------------------
// Members
// ---------------------------------------------------------------------------

export async function addMember(householdId: string, displayName: string, opts: { isMe?: boolean } = {}) {
  return run(async () => {
    await requireAccess(householdId);
    const clean = name(40, "Name").parse(displayName);

    const { count, error } = await db()
      .from("members")
      .select("id", { count: "exact", head: true })
      .eq("household_id", householdId)
      .is("archived_at", null);
    if (error) throw new Error("Could not add person");
    if ((count ?? 0) >= 20) throw new UserError("Households are limited to 20 people for now.");

    const member = check(
      await db()
        .from("members")
        .insert({ household_id: householdId, display_name: clean })
        .select("id, household_id, display_name, archived_at, created_at")
        .single(),
      "Could not add person",
    ) as Member;

    const actor = opts.isMe ? member.id : await getMeId(householdId);
    await db()
      .from("activity")
      .insert({
        household_id: householdId,
        actor_id: actor,
        kind: "member_joined",
        payload: { member_id: member.id, name: member.display_name, self: !!opts.isMe },
      });

    if (opts.isMe) await setMeCookie(householdId, member.id);
    refresh(householdId);
    return member;
  });
}

export async function renameMember(householdId: string, memberId: string, displayName: string) {
  return run(async () => {
    await requireAccess(householdId);
    const clean = name(40, "Name").parse(displayName);
    check(
      await db()
        .from("members")
        .update({ display_name: clean })
        .eq("id", memberId)
        .eq("household_id", householdId),
      "Could not rename",
    );
    refresh(householdId);
    return null;
  });
}

/**
 * "Removing" archives the member: history and balances stay intact, they just
 * disappear from pickers. Anyone with an outstanding balance must settle first
 * so money never silently vanishes.
 */
export async function removeMember(householdId: string, memberId: string) {
  return run(async () => {
    await requireAccess(householdId);
    const totals = check(
      await db().rpc("household_totals", { p_household_id: householdId }),
      "Could not check balance",
    ) as { member_id: string; paid_cents: number; share_cents: number; settled_out: number; settled_in: number }[];
    const t = totals.find((x) => x.member_id === memberId);
    if (!t) throw new UserError("Person not found.");
    const net = Number(t.paid_cents) - Number(t.share_cents) + Number(t.settled_out) - Number(t.settled_in);
    if (net !== 0) throw new UserError("Settle up with this person first — they still have an open balance.");

    const member = check(
      await db()
        .from("members")
        .update({ archived_at: new Date().toISOString() })
        .eq("id", memberId)
        .eq("household_id", householdId)
        .select("display_name")
        .single(),
      "Could not remove person",
    ) as { display_name: string };

    // Unassign their open chores so nothing gets stuck.
    await db()
      .from("chores")
      .update({ assigned_to: null })
      .eq("household_id", householdId)
      .eq("assigned_to", memberId)
      .is("completed_at", null);

    await db()
      .from("activity")
      .insert({
        household_id: householdId,
        actor_id: await getMeId(householdId),
        kind: "member_removed",
        payload: { member_id: memberId, name: member.display_name },
      });

    if ((await getMeId(householdId)) === memberId) await setMeCookie(householdId, null);
    refresh(householdId);
    return null;
  });
}

/** "Who are you?" — remembered per device via cookie. */
export async function setMe(householdId: string, memberId: string | null) {
  return run(async () => {
    await requireAccess(householdId);
    if (memberId && !isUuid(memberId)) throw new UserError("Unknown person.");
    await setMeCookie(householdId, memberId);
    refresh(householdId);
    return null;
  });
}
