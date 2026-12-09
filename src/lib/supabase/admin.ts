import { createClient } from "@supabase/supabase-js";
import { getServerEnv, publicEnv } from "@/lib/env";
import { supabaseServerFetch } from "@/lib/supabase/server-fetch";

/**
 * Server-only Supabase admin client using SUPABASE_SERVICE_ROLE_KEY.
 * Use ONLY inside trusted server Route Handlers for atomic billing,
 * guest session verification, demo reset, and webhook processing.
 */
export function createSupabaseAdminClient() {
  if (typeof window !== "undefined") {
    throw new Error("Admin Supabase client cannot be used in the browser.");
  }

  const { supabaseServiceRoleKey } = getServerEnv();
  if (!publicEnv.supabaseUrl || !supabaseServiceRoleKey) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY or NEXT_PUBLIC_SUPABASE_URL is not configured."
    );
  }

  return createClient(publicEnv.supabaseUrl, supabaseServiceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
    global: {
      fetch: supabaseServerFetch,
    },
  });
}
