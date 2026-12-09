import fs from "fs";
import path from "path";

function loadEnvFile(filename: string) {
  const fullPath = path.resolve(process.cwd(), filename);
  if (!fs.existsSync(fullPath)) return false;

  // Strip optional UTF-8 BOM (common when created via Windows editors / PowerShell)
  const raw = fs.readFileSync(fullPath, "utf8").replace(/^\uFEFF/, "");
  const lines = raw.split(/\r?\n/);

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) continue;
    const eqIndex = trimmed.indexOf("=");
    const key = trimmed.slice(0, eqIndex).trim();
    let value = trimmed.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (key && !process.env[key]) {
      process.env[key] = value;
    }
  }
  return true;
}

async function main() {
  const loadedLocal = loadEnvFile(".env.local");
  const loadedEnv = loadEnvFile(".env");

  const missing: string[] = [];
  if (
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL.includes("your-project-ref")
  ) {
    missing.push("NEXT_PUBLIC_SUPABASE_URL");
  }
  if (
    !process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY.includes("your-supabase-service-role-key")
  ) {
    missing.push("SUPABASE_SERVICE_ROLE_KEY");
  }

  if (missing.length > 0) {
    throw new Error(
      `Missing or placeholder environment variable(s): ${missing.join(
        ", "
      )} (loaded .env.local=${loadedLocal}, .env=${loadedEnv}). Make sure .env.local is saved in the project root.`
    );
  }

  const [{ seedDemoData }, { DEMO_STAFF }] = await Promise.all([
    import("../../src/lib/demo/seed-service"),
    import("./demo-catalog"),
  ]);

  const resetFirst = process.argv.includes("--reset");
  console.log(
    `[DineSphere Seed] Starting Urban Zaika Café seed (resetFirst=${resetFirst})...`
  );

  const summary = await seedDemoData({ resetFirst });

  console.log("\n✅ Seed complete for:", summary.restaurantName);
  console.table(summary.counts);
  console.log("Demo staff login accounts (password from DEMO_ADMIN_PASSWORD):");
  for (const staff of DEMO_STAFF) {
    console.log(`  - [${staff.role.toUpperCase()}] ${staff.email}`);
  }
}

main().catch((err) => {
  console.error("\n❌ Seed failed:", err instanceof Error ? err.message : err);
  if (err && typeof err === "object" && "cause" in err && err.cause) {
    console.error("Underlying cause:", err.cause);
  }
  process.exit(1);
});
