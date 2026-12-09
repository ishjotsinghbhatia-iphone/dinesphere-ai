import { describe, it, expect, afterEach } from "vitest";
import { formatINR, formatINRCompact } from "@/lib/utils";
import { getServerEnv } from "@/lib/env";

describe("INR Formatting & Server Secret Guards", () => {
  afterEach(() => {
    delete (globalThis as { window?: unknown }).window;
  });

  it("formats Indian Rupee amounts with Indian grouping", () => {
    expect(formatINR(249.5)).toContain("249.50");
    expect(formatINR(125000)).toContain("1,25,000.00");
    expect(formatINRCompact(219)).toContain("219");
    expect(formatINRCompact(219)).not.toContain(".00");
  });

  it("blocks getServerEnv() if executed in a browser environment", () => {
    (globalThis as { window?: unknown }).window = {};
    expect(() => getServerEnv()).toThrow(/must never be called in client-side/i);
  });
});
