/**
 * Environment configuration helpers.
 * Strictly separates client-safe NEXT_PUBLIC_* variables from server-only secrets.
 * Uses getters so CLI scripts (e.g. seed:demo) that load .env.local at runtime read fresh values
 * while keeping literal process.env.NEXT_PUBLIC_* references for Next.js client inlining.
 */

export const publicEnv = {
  get appUrl(): string {
    return process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  },
  get defaultRestaurantSlug(): string {
    return process.env.NEXT_PUBLIC_DEFAULT_RESTAURANT_SLUG ?? "urban-zaika-cafe";
  },
  get demoModeDefault(): boolean {
    return process.env.NEXT_PUBLIC_DEMO_MODE !== "false";
  },
  get supabaseUrl(): string {
    return process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  },
  get supabaseAnonKey(): string {
    return process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
  },
};

export function isSupabaseConfigured(): boolean {
  return (
    Boolean(publicEnv.supabaseUrl) &&
    Boolean(publicEnv.supabaseAnonKey) &&
    !publicEnv.supabaseUrl.includes("your-project-ref")
  );
}

export function getServerEnv() {
  if (typeof window !== "undefined") {
    throw new Error("getServerEnv() must never be called in client-side code.");
  }

  return {
    supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? "",
    sessionSigningSecret:
      process.env.SESSION_SIGNING_SECRET ??
      "dinesphere-local-dev-signing-secret-change-in-production",
    geminiApiKey: process.env.GEMINI_API_KEY ?? "",
    geminiModel: process.env.GEMINI_MODEL ?? "gemini-2.5-flash",
    razorpayKeyId: process.env.RAZORPAY_KEY_ID ?? "",
    razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET ?? "",
    razorpayWebhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET ?? "",
  };
}

export function isServiceRoleConfigured(): boolean {
  if (typeof window !== "undefined") return false;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  return Boolean(key) && !key.includes("your-supabase-service-role-key");
}
