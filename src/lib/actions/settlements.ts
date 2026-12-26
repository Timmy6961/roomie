"use server";

import { z } from "zod";
import { getMeId, requireAccess } from "@/lib/access";
import { db } from "@/lib/supabase/server";
import { check, refresh, run } from "@/lib/actions/util";

const paymentSchema = z.object({
  from: z.string().uuid("Invalid member"),
  to: z.string().uuid("Invalid member"),
  amount_cents: z.number().int().positive("Amount must be positive").max(100_000_000),
});

const settleSchema = z.array(paymentSchema).min(1, "Nothing to settle").max(50);

export async function recordSettlements(
  householdId: string,
  payments: z.input<typeof settleSchema>,
) {
  return run(async () => {
    await requireAccess(householdId);
    const parsed = settleSchema.parse(payments);
    const count = check(
      await db().rpc("record_settlements", {
        p_household_id: householdId,
        p_payments: parsed,
        p_actor: await getMeId(householdId),
      }),
      "Could not record settlement",
    ) as number;
    refresh(householdId);
    return { count };
  });
}

export async function deleteSettlement(householdId: string, settlementId: string) {
  return run(async () => {
    await requireAccess(householdId);
    z.string().uuid().parse(settlementId);
    check(
      await db().from("settlements").delete().eq("id", settlementId).eq("household_id", householdId),
      "Could not undo settlement",
    );
    refresh(householdId);
    return null;
  });
}
