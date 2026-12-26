import "server-only";
import { revalidatePath } from "next/cache";
import { AccessError } from "@/lib/access";
import type { ActionResult } from "@/lib/types";
import { ZodError } from "zod";

/** Errors whose message is safe and useful to show to the user. */
export class UserError extends Error {}

type PgError = { message: string; code?: string };

/** Throw a friendly error for a Supabase/PostgREST failure. */
export function check<T>(res: { data: T; error: PgError | null }, fallback: string): T {
  if (res.error) {
    // P0001 = `raise exception` from our RPCs: messages are written for humans.
    if (res.error.code === "P0001") throw new UserError(res.error.message);
    if (res.error.code === "23505") throw new UserError("That name is already taken in this household.");
    console.error(`[roost] ${fallback}:`, res.error);
    throw new Error(fallback);
  }
  return res.data;
}

/**
 * Wrap a server action body so it always returns a serializable
 * `ActionResult` instead of throwing across the network boundary.
 */
export async function run<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (err) {
    if (err instanceof UserError || err instanceof AccessError) {
      return { ok: false, error: err.message };
    }
    if (err instanceof ZodError) {
      return { ok: false, error: err.issues[0]?.message ?? "Please check the form." };
    }
    console.error("[roost] action failed:", err);
    return { ok: false, error: "Something went wrong. Please try again." };
  }
}

export function refresh(householdId: string) {
  revalidatePath(`/h/${householdId}`, "layout");
}
