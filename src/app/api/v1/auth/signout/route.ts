import { apiOk, apiError } from "@/lib/utils";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";

export async function POST() {
  if (!isSupabaseConfigured()) {
    return apiOk({ signedOut: true });
  }

  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.signOut();
    if (error) {
      return apiError("SIGNOUT_FAILED", error.message, 500);
    }
    return apiOk({ signedOut: true });
  } catch (err) {
    return apiError(
      "SIGNOUT_ERROR",
      err instanceof Error ? err.message : "Failed to sign out",
      500
    );
  }
}
