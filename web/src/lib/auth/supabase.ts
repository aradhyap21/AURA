import type { SupabaseClient } from "@supabase/supabase-js";

export const supabaseEnabled = (): boolean =>
  Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

let client: Promise<SupabaseClient> | null = null;

/** Lazily creates the Supabase client; only call when supabaseEnabled(). */
export function getSupabase(): Promise<SupabaseClient> {
  client ??= import("@supabase/supabase-js").then(({ createClient }) =>
    createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!),
  );
  return client;
}
