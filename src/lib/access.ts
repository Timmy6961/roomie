import "server-only";
import { createHmac, randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cache } from "react";
import { cookies } from "next/headers";
import { db, getServiceKey } from "@/lib/supabase/server";
import type { Household } from "@/lib/types";

/**
 * Household access control.
 *
 *  - The household UUID in the link is a 122-bit random capability. Knowing it
 *    = access. That's the whole permission model for the MVP.
 *  - If the household sets a password, we additionally require a signed cookie
 *    that proves the password was entered on this device. The cookie value is
 *    an HMAC of (household id + current password hash), so changing or
 *    removing the password instantly invalidates every old cookie.
 */

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (s: string) => UUID_RE.test(s);

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const hash = await scrypt(password, salt, 32);
  return `scrypt$${salt.toString("base64")}$${hash.toString("base64")}`;
}

export async function verifyPassword(password: string, stored: string) {
  const [algo, saltB64, hashB64] = stored.split("$");
  if (algo !== "scrypt" || !saltB64 || !hashB64) return false;
  const expected = Buffer.from(hashB64, "base64");
  const actual = await scrypt(password, Buffer.from(saltB64, "base64"), expected.length);
  return timingSafeEqual(expected, actual);
}

function secret() {
  return process.env.ROOMIE_SECRET || process.env.ROOST_SECRET || getServiceKey();
}

function accessToken(householdId: string, passwordHash: string) {
  return createHmac("sha256", secret()).update(`${householdId}:${passwordHash}`).digest("base64url");
}

const accessCookieName = (householdId: string) => `roomie_access_${householdId}`;
export const meCookieName = (householdId: string) => `roomie_me_${householdId}`;

type HouseholdRow = {
  id: string;
  name: string;
  currency: string;
  invite_code: string;
  optional_password_hash: string | null;
  created_at: string;
};

/** Fetch the raw household row once per request (deduped with React cache). */
export const getHouseholdRow = cache(async (id: string): Promise<HouseholdRow | null> => {
  if (!isUuid(id)) return null;
  const { data, error } = await db()
    .from("households")
    .select("id, name, currency, invite_code, optional_password_hash, created_at")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`Could not load household: ${error.message}`);
  return data;
});

export function toPublicHousehold(row: HouseholdRow): Household {
  return {
    id: row.id,
    name: row.name,
    currency: row.currency,
    invite_code: row.invite_code,
    has_password: !!row.optional_password_hash,
    created_at: row.created_at,
  };
}

export type AccessState =
  | { status: "not_found" }
  | { status: "locked"; household: Household }
  | { status: "ok"; household: Household };

export const getAccess = cache(async (id: string): Promise<AccessState> => {
  const row = await getHouseholdRow(id);
  if (!row) return { status: "not_found" };
  const household = toPublicHousehold(row);
  if (!row.optional_password_hash) return { status: "ok", household };

  const jar = await cookies();
  const presented = jar.get(accessCookieName(id))?.value;
  const expected = accessToken(id, row.optional_password_hash);
  const ok =
    !!presented &&
    presented.length === expected.length &&
    timingSafeEqual(Buffer.from(presented), Buffer.from(expected));
  return ok ? { status: "ok", household } : { status: "locked", household };
});

export class AccessError extends Error {}

/** Use at the top of every server action / route handler. */
export async function requireAccess(id: string): Promise<Household> {
  const state = await getAccess(id);
  if (state.status === "not_found") throw new AccessError("This household doesn't exist (or the link is wrong).");
  if (state.status === "locked") throw new AccessError("This household is password protected. Please unlock it first.");
  return state.household;
}

const isSecureCookie = () =>
  process.env.NODE_ENV === "production" &&
  !process.env.NEXT_PUBLIC_SITE_URL?.startsWith("http://localhost") &&
  !process.env.NEXT_PUBLIC_SITE_URL?.startsWith("http://127.0.0.1");

export async function grantAccessCookie(householdId: string, passwordHash: string) {
  const jar = await cookies();
  jar.set(accessCookieName(householdId), accessToken(householdId, passwordHash), {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecureCookie(),
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
}

/** The member this device identifies as ("Who are you?"). Not a security boundary. */
export async function getMeId(householdId: string): Promise<string | null> {
  const jar = await cookies();
  const v = jar.get(meCookieName(householdId))?.value;
  return v && isUuid(v) ? v : null;
}

export async function setMeCookie(householdId: string, memberId: string | null) {
  const jar = await cookies();
  if (!memberId) {
    jar.delete(meCookieName(householdId));
    return;
  }
  jar.set(meCookieName(householdId), memberId, {
    httpOnly: false,
    sameSite: "lax",
    secure: isSecureCookie(),
    path: "/",
    maxAge: 60 * 60 * 24 * 365 * 2,
  });
}
