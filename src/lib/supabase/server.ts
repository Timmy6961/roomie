import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Server-only Supabase client.
 *
 * Roost's access model is "the link is the key": the browser never receives a
 * Supabase key at all. Every read/write runs here, on the server, after we've
 * checked the household link (+ optional password cookie). The database has
 * RLS enabled with no anon policies, so even a leaked anon key can't read
 * anything.
 *
 * Supports both the new key names (SUPABASE_SECRET_KEY = sb_secret_…) and the
 * legacy SUPABASE_SERVICE_ROLE_KEY JWT.
 */

let client: SupabaseClient | null = null;

export function getSupabaseUrl() {
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) throw new Error("Missing SUPABASE_URL environment variable");
  return url;
}

export function getServiceKey() {
  const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) {
    throw new Error("Missing SUPABASE_SECRET_KEY (or SUPABASE_SERVICE_ROLE_KEY) environment variable");
  }
  return key;
}

export function db(): SupabaseClient {
  if (!client) {
    client = createClient(getSupabaseUrl(), getServiceKey(), {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }) },
    });
  }
  return client;
}

export const RECEIPTS_BUCKET = "receipts";
