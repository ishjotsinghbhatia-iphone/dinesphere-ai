import fs from "fs";
import path from "path";
import { describe, it, expect } from "vitest";
import nextConfig from "../../next.config";

const ROOT = process.cwd();

function collectFiles(dir: string, exts: string[]): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFiles(full, exts));
    } else if (exts.some((ext) => entry.name.endsWith(ext))) {
      results.push(full);
    }
  }
  return results;
}

describe("Database Schema, Multi-Tenancy & RLS Security Audit", () => {
  const migrationFiles = collectFiles(
    path.join(ROOT, "supabase", "migrations"),
    [".sql"]
  ).sort();
  const combinedSql = migrationFiles
    .map((f) => fs.readFileSync(f, "utf8"))
    .join("\n");

  const tableMatches = Array.from(
    combinedSql.matchAll(/CREATE TABLE IF NOT EXISTS public\.([a-z0-9_]+)\s*\(/gi)
  ).map((m) => m[1]);

  it("defines all 28 core multi-tenant tables across chronological migrations", () => {
    expect(migrationFiles).toHaveLength(6);
    expect(tableMatches.length).toBeGreaterThanOrEqual(28);
  });

  it("enables Row Level Security (RLS) on EVERY public table", () => {
    const rlsEnabled = new Set(
      Array.from(
        combinedSql.matchAll(
          /ALTER TABLE public\.([a-z0-9_]+)\s+ENABLE ROW LEVEL SECURITY/gi
        )
      ).map((m) => m[1])
    );

    const missingRls = tableMatches.filter((t) => !rlsEnabled.has(t));
    expect(missingRls).toEqual([]);
  });

  it("enforces restaurant_id multi-tenant isolation on every non-root table", () => {
    const tableBlocks = combinedSql.split(/CREATE TABLE IF NOT EXISTS public\./i).slice(1);
    const missingTenantKey: string[] = [];

    for (const block of tableBlocks) {
      const nameMatch = block.match(/^([a-z0-9_]+)/i);
      const tableName = nameMatch?.[1] ?? "";
      if (!tableName || tableName === "restaurants") continue;
      const body = block.slice(0, block.indexOf(");") + 2);
      if (!/\brestaurant_id\s+UUID\b/i.test(body)) {
        missingTenantKey.push(tableName);
      }
    }

    expect(missingTenantKey).toEqual([]);
  });

  it("includes is_demo separation flag on all transactional & demo-seeded tables", () => {
    const requiredDemoTables = [
      "orders",
      "order_items",
      "invoices",
      "payments",
      "customers",
      "menu_items",
      "menu_categories",
      "dining_tables",
      "coupons",
      "reviews",
      "loyalty_accounts",
      "loyalty_transactions",
      "inventory_items",
      "ai_conversations",
      "ai_messages",
    ];

    const tableBlocks = combinedSql.split(/CREATE TABLE IF NOT EXISTS public\./i).slice(1);
    const blockByName = new Map<string, string>();
    for (const block of tableBlocks) {
      const name = block.match(/^([a-z0-9_]+)/i)?.[1];
      if (name) blockByName.set(name, block.slice(0, block.indexOf(");") + 2));
    }

    for (const table of requiredDemoTables) {
      const body = blockByName.get(table) ?? "";
      expect(body, `Expected is_demo column in table ${table}`).toMatch(
        /\bis_demo\s+BOOLEAN\b/i
      );
    }
  });
});

describe("Client Secret Hygiene & HTTP Security Headers Audit", () => {
  const FORBIDDEN_CLIENT_PATTERNS = [
    "SUPABASE_SERVICE_ROLE_KEY",
    "GEMINI_API_KEY",
    "SESSION_SIGNING_SECRET",
    "RAZORPAY_KEY_SECRET",
    "RAZORPAY_WEBHOOK_SECRET",
    "@/lib/supabase/admin",
    "createSupabaseAdminClient",
  ];

  it("ensures zero server secrets or admin clients are referenced in 'use client' modules", () => {
    const sourceFiles = collectFiles(path.join(ROOT, "src"), [".ts", ".tsx"]);
    const violations: string[] = [];

    for (const file of sourceFiles) {
      const content = fs.readFileSync(file, "utf8");
      const isClientFile =
        content.trimStart().startsWith('"use client"') ||
        content.trimStart().startsWith("'use client'");
      if (!isClientFile) continue;

      for (const pattern of FORBIDDEN_CLIENT_PATTERNS) {
        if (content.includes(pattern)) {
          violations.push(`${path.relative(ROOT, file)} -> ${pattern}`);
        }
      }
    }

    expect(violations).toEqual([]);
  });

  it("ensures compiled .next/static client chunks contain zero leaked server secret names", () => {
    const chunksDir = path.join(ROOT, ".next", "static", "chunks");
    if (!fs.existsSync(chunksDir)) {
      return; // Skip only if build has not run yet
    }

    const chunkFiles = collectFiles(chunksDir, [".js"]);
    const leaks: string[] = [];
    const secretNames = [
      "SUPABASE_SERVICE_ROLE_KEY",
      "GEMINI_API_KEY",
      "SESSION_SIGNING_SECRET",
      "RAZORPAY_WEBHOOK_SECRET",
    ];

    for (const file of chunkFiles) {
      const content = fs.readFileSync(file, "utf8");
      for (const secret of secretNames) {
        if (content.includes(secret)) {
          leaks.push(`${path.basename(file)} -> ${secret}`);
        }
      }
    }

    expect(leaks).toEqual([]);
  });

  it("configures strict security headers and disables X-Powered-By in next.config.ts", async () => {
    expect(nextConfig.poweredByHeader).toBe(false);
    expect(typeof nextConfig.headers).toBe("function");

    const rules = await nextConfig.headers!();
    const headerKeys = new Set(
      rules.flatMap((r) => r.headers.map((h) => h.key))
    );

    expect(headerKeys.has("Content-Security-Policy")).toBe(true);
    expect(headerKeys.has("X-Frame-Options")).toBe(true);
    expect(headerKeys.has("X-Content-Type-Options")).toBe(true);
    expect(headerKeys.has("Referrer-Policy")).toBe(true);
    expect(headerKeys.has("Strict-Transport-Security")).toBe(true);
  });
});
