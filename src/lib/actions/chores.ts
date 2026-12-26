"use server";

import { z } from "zod";
import { getMeId, requireAccess } from "@/lib/access";
import { db } from "@/lib/supabase/server";
import { check, refresh, run, UserError } from "@/lib/actions/util";

const uuid = z.string().uuid("Invalid id");

const choreSchema = z.object({
  title: z.string().trim().min(1, "Give the chore a title").max(80, "Title is too long"),
  description: z.string().trim().max(500, "Notes are too long").optional().nullable(),
  assigned_to: uuid.optional().nullable(),
  due_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date")
    .optional()
    .nullable(),
  recurrence: z.enum(["none", "weekly", "monthly"]).default("none"),
  rotate: z.boolean().default(false),
});

export type ChoreInput = z.input<typeof choreSchema>;

export async function createChore(householdId: string, input: ChoreInput) {
  return run(async () => {
    await requireAccess(householdId);
    const data = choreSchema.parse(input);
    const actor = await getMeId(householdId);

    if (data.assigned_to) {
      const { data: m } = await db()
        .from("members")
        .select("id")
        .eq("id", data.assigned_to)
        .eq("household_id", householdId)
        .is("archived_at", null)
        .maybeSingle();
      if (!m) throw new UserError("That person is not in this household.");
    }

    const rotate = data.recurrence === "none" ? false : data.rotate;

    const chore = check(
      await db()
        .from("chores")
        .insert({
          household_id: householdId,
          title: data.title,
          description: data.description || null,
          assigned_to: data.assigned_to || null,
          due_date: data.due_date || null,
          recurrence: data.recurrence,
          rotate,
        })
        .select("id, title")
        .single(),
      "Could not add chore",
    ) as { id: string; title: string };

    await db()
      .from("activity")
      .insert({
        household_id: householdId,
        actor_id: actor,
        kind: "chore_added",
        payload: { chore_id: chore.id, title: chore.title, assigned_to: data.assigned_to ?? null },
      });

    refresh(householdId);
    return { id: chore.id };
  });
}

export async function updateChore(householdId: string, choreId: string, input: ChoreInput) {
  return run(async () => {
    await requireAccess(householdId);
    uuid.parse(choreId);
    const data = choreSchema.parse(input);

    if (data.assigned_to) {
      const { data: m } = await db()
        .from("members")
        .select("id")
        .eq("id", data.assigned_to)
        .eq("household_id", householdId)
        .is("archived_at", null)
        .maybeSingle();
      if (!m) throw new UserError("That person is not in this household.");
    }

    const rotate = data.recurrence === "none" ? false : data.rotate;

    check(
      await db()
        .from("chores")
        .update({
          title: data.title,
          description: data.description || null,
          assigned_to: data.assigned_to || null,
          due_date: data.due_date || null,
          recurrence: data.recurrence,
          rotate,
        })
        .eq("id", choreId)
        .eq("household_id", householdId),
      "Could not update chore",
    );

    refresh(householdId);
    return null;
  });
}

export async function completeChore(householdId: string, choreId: string) {
  return run(async () => {
    await requireAccess(householdId);
    uuid.parse(choreId);
    const nextId = check(
      await db().rpc("complete_chore", {
        p_household_id: householdId,
        p_chore_id: choreId,
        p_actor: await getMeId(householdId),
      }),
      "Could not mark chore done",
    ) as string | null;

    refresh(householdId);
    return { nextId };
  });
}

export async function reopenChore(householdId: string, choreId: string, nextId?: string | null) {
  return run(async () => {
    await requireAccess(householdId);
    uuid.parse(choreId);
    if (nextId) uuid.parse(nextId);
    check(
      await db().rpc("reopen_chore", {
        p_household_id: householdId,
        p_chore_id: choreId,
        p_next_id: nextId ?? null,
      }),
      "Could not undo chore completion",
    );
    refresh(householdId);
    return null;
  });
}

export async function deleteChore(householdId: string, choreId: string) {
  return run(async () => {
    await requireAccess(householdId);
    uuid.parse(choreId);
    check(
      await db().from("chores").delete().eq("id", choreId).eq("household_id", householdId),
      "Could not delete chore",
    );
    refresh(householdId);
    return null;
  });
}
