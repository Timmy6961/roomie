"use server";

import { randomUUID } from "node:crypto";
import { z } from "zod";
import { getMeId, requireAccess } from "@/lib/access";
import { db, RECEIPTS_BUCKET } from "@/lib/supabase/server";
import { getExpenses } from "@/lib/data";
import { check, refresh, run, UserError } from "@/lib/actions/util";

const MAX_RECEIPT_BYTES = 5 * 1024 * 1024;
const RECEIPT_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "image/heif": "heif",
};

const uuid = z.string().uuid("Invalid id");

const expenseSchema = z.object({
  description: z.string().trim().min(1, "Add a short description").max(120, "Description is too long"),
  amount_cents: z
    .number()
    .int()
    .positive("Amount must be more than zero")
    .max(100_000_000, "That amount is too large"),
  paid_by: uuid,
  split_mode: z.enum(["equal", "custom"]),
  splits: z
    .array(z.object({ member_id: uuid, share_cents: z.number().int().min(0) }))
    .min(1, "Pick at least one person to split with"),
  spent_on: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date")
    .optional(),
  repeat: z.enum(["none", "weekly", "monthly"]).default("none"),
  keep_receipt: z.boolean().optional(),
});

export type ExpenseInput = z.input<typeof expenseSchema>;

function parsePayload(formData: FormData) {
  const raw = formData.get("payload");
  if (typeof raw !== "string") throw new UserError("Missing expense data.");
  return expenseSchema.parse(JSON.parse(raw));
}

async function uploadReceipt(householdId: string, formData: FormData): Promise<string | null> {
  const file = formData.get("receipt");
  if (!file || typeof file === "string" || file.size === 0) return null;
  const ext = RECEIPT_TYPES[file.type];
  if (!ext) throw new UserError("Receipts must be a photo (JPG, PNG, WebP or HEIC).");
  if (file.size > MAX_RECEIPT_BYTES) throw new UserError("That photo is too big (max 5 MB).");

  const path = `${householdId}/${randomUUID()}.${ext}`;
  const { error } = await db()
    .storage.from(RECEIPTS_BUCKET)
    .upload(path, file, { contentType: file.type, upsert: false });
  if (error) {
    console.error("[roost] receipt upload failed", error);
    throw new UserError("Couldn't upload the receipt photo. Try again or skip it.");
  }
  return path;
}

async function removeReceipt(path: string | null | undefined) {
  if (!path) return;
  const { error } = await db().storage.from(RECEIPTS_BUCKET).remove([path]);
  if (error) console.error("[roost] receipt cleanup failed", error);
}

export async function createExpense(householdId: string, formData: FormData) {
  return run(async () => {
    await requireAccess(householdId);
    const input = parsePayload(formData);
    const actor = await getMeId(householdId);
    const receiptPath = await uploadReceipt(householdId, formData);

    try {
      if (input.repeat !== "none") {
        check(
          await db().rpc("create_recurring_expense", {
            p_household_id: householdId,
            p_description: input.description,
            p_amount_cents: input.amount_cents,
            p_paid_by: input.paid_by,
            p_split_mode: input.split_mode,
            p_splits: input.splits,
            p_interval: input.repeat,
            p_start_date: input.spent_on ?? null,
            p_log_first: true,
            p_receipt_path: receiptPath,
            p_created_by: actor,
          }),
          "Could not save expense",
        );
      } else {
        check(
          await db().rpc("create_expense", {
            p_household_id: householdId,
            p_description: input.description,
            p_amount_cents: input.amount_cents,
            p_paid_by: input.paid_by,
            p_split_mode: input.split_mode,
            p_splits: input.splits,
            p_spent_on: input.spent_on ?? null,
            p_receipt_path: receiptPath,
            p_created_by: actor,
          }),
          "Could not save expense",
        );
      }
    } catch (err) {
      await removeReceipt(receiptPath);
      throw err;
    }

    refresh(householdId);
    return null;
  });
}

export async function updateExpense(householdId: string, expenseId: string, formData: FormData) {
  return run(async () => {
    await requireAccess(householdId);
    uuid.parse(expenseId);
    const input = parsePayload(formData);
    const actor = await getMeId(householdId);

    const existing = check(
      await db()
        .from("expenses")
        .select("receipt_path")
        .eq("id", expenseId)
        .eq("household_id", householdId)
        .maybeSingle(),
      "Could not load expense",
    ) as { receipt_path: string | null } | null;
    if (!existing) throw new UserError("That expense no longer exists.");

    const newReceipt = await uploadReceipt(householdId, formData);
    const finalReceipt = newReceipt ?? (input.keep_receipt ? existing.receipt_path : null);

    try {
      check(
        await db().rpc("update_expense", {
          p_household_id: householdId,
          p_expense_id: expenseId,
          p_description: input.description,
          p_amount_cents: input.amount_cents,
          p_paid_by: input.paid_by,
          p_split_mode: input.split_mode,
          p_splits: input.splits,
          p_spent_on: input.spent_on ?? null,
          p_receipt_path: finalReceipt,
          p_actor: actor,
        }),
        "Could not update expense",
      );
    } catch (err) {
      await removeReceipt(newReceipt);
      throw err;
    }

    if (existing.receipt_path && existing.receipt_path !== finalReceipt) {
      await removeReceipt(existing.receipt_path);
    }

    refresh(householdId);
    return null;
  });
}

export async function deleteExpense(householdId: string, expenseId: string) {
  return run(async () => {
    await requireAccess(householdId);
    uuid.parse(expenseId);
    const receipt = check(
      await db().rpc("delete_expense", {
        p_household_id: householdId,
        p_expense_id: expenseId,
        p_actor: await getMeId(householdId),
      }),
      "Could not delete expense",
    ) as string | null;
    await removeReceipt(receipt);
    refresh(householdId);
    return null;
  });
}

export async function loadMoreExpenses(householdId: string, cursor: { created_at: string; id: string }) {
  return run(async () => {
    await requireAccess(householdId);
    uuid.parse(cursor.id);
    if (Number.isNaN(Date.parse(cursor.created_at))) throw new UserError("Invalid cursor");
    return getExpenses(householdId, cursor);
  });
}

// ---------------------------------------------------------------------------
// Recurring expenses
// ---------------------------------------------------------------------------

export async function logRecurring(householdId: string, recurringId: string) {
  return run(async () => {
    await requireAccess(householdId);
    uuid.parse(recurringId);
    check(
      await db().rpc("advance_recurring_expense", {
        p_household_id: householdId,
        p_recurring_id: recurringId,
        p_log: true,
        p_actor: await getMeId(householdId),
      }),
      "Could not log expense",
    );
    refresh(householdId);
    return null;
  });
}

export async function skipRecurring(householdId: string, recurringId: string) {
  return run(async () => {
    await requireAccess(householdId);
    uuid.parse(recurringId);
    const rec = check(
      await db()
        .from("recurring_expenses")
        .select("description")
        .eq("id", recurringId)
        .eq("household_id", householdId)
        .maybeSingle(),
      "Could not skip",
    ) as { description: string } | null;
    if (!rec) throw new UserError("Recurring expense not found.");

    check(
      await db().rpc("advance_recurring_expense", {
        p_household_id: householdId,
        p_recurring_id: recurringId,
        p_log: false,
        p_actor: null,
      }),
      "Could not skip",
    );
    await db()
      .from("activity")
      .insert({
        household_id: householdId,
        actor_id: await getMeId(householdId),
        kind: "recurring_skipped",
        payload: { description: rec.description },
      });
    refresh(householdId);
    return null;
  });
}

export async function stopRecurring(householdId: string, recurringId: string) {
  return run(async () => {
    await requireAccess(householdId);
    uuid.parse(recurringId);
    check(
      await db()
        .from("recurring_expenses")
        .update({ active: false })
        .eq("id", recurringId)
        .eq("household_id", householdId),
      "Could not stop repeating",
    );
    refresh(householdId);
    return null;
  });
}
