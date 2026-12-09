"use client";

import { useState } from "react";
import {
  Save,
  RotateCcw,
  FlaskConical,
  CheckCircle2,
  ShieldCheck,
} from "lucide-react";
import type { RestaurantProfile, RestaurantSettings } from "@/types/domain";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";

export function SettingsManager({
  restaurant,
  settings,
  canManageDemo,
}: {
  restaurant: RestaurantProfile;
  settings: RestaurantSettings;
  canManageDemo: boolean;
}) {
  const [name, setName] = useState(restaurant.name);
  const [gstin, setGstin] = useState(restaurant.gstin ?? "");
  const [fssai, setFssai] = useState(restaurant.fssai_number ?? "");
  const [phone, setPhone] = useState(restaurant.phone ?? "");
  const [cgst, setCgst] = useState(String(settings.cgst_percent));
  const [sgst, setSgst] = useState(String(settings.sgst_percent));
  const [serviceChargeEnabled, setServiceChargeEnabled] = useState(
    settings.service_charge_enabled
  );
  const [serviceChargePercent, setServiceChargePercent] = useState(
    String(settings.service_charge_percent)
  );
  const [deliveryEnabled, setDeliveryEnabled] = useState(
    settings.delivery_enabled
  );
  const [deliveryFee, setDeliveryFee] = useState(String(settings.delivery_fee));
  const [aiEnabled, setAiEnabled] = useState(settings.ai_assistant_enabled);
  const [demoEnabled, setDemoEnabled] = useState(settings.demo_mode_enabled);

  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/v1/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          restaurant: {
            name,
            gstin: gstin || null,
            fssai_number: fssai || null,
            phone: phone || null,
          },
          settings: {
            cgst_percent: Number(cgst),
            sgst_percent: Number(sgst),
            service_charge_enabled: serviceChargeEnabled,
            service_charge_percent: Number(serviceChargePercent),
            delivery_enabled: deliveryEnabled,
            delivery_fee: Number(deliveryFee),
            ai_assistant_enabled: aiEnabled,
            demo_mode_enabled: demoEnabled,
          },
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? "Failed to save settings");
      setFeedback({ type: "ok", text: "Restaurant configuration saved." });
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Save failed.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleSafeDemoReset() {
    if (
      !confirm(
        "Reset and re-seed Urban Zaika Café synthetic demo data? Genuine live orders (is_demo = false) will NOT be deleted."
      )
    ) {
      return;
    }

    setResetting(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/v1/admin/demo/reset", { method: "POST" });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? "Demo reset failed");
      setFeedback({
        type: "ok",
        text: "Synthetic demo data safely reset & re-seeded. All genuine live transactions were preserved.",
      });
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Reset failed.",
      });
    } finally {
      setResetting(false);
    }
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="font-display text-2xl font-bold text-stone-900">
          Restaurant Configuration & Demo Controls
        </h1>
        <p className="text-sm text-stone-500">
          Configure GST rates, service charges, delivery rules, AI assistant toggle, and safe demo resets.
        </p>
      </div>

      {feedback ? (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-medium ${
            feedback.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback.text}</span>
        </div>
      ) : null}

      <form onSubmit={handleSave} className="space-y-5">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Brand & Statutory Profile</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="set-name">Restaurant Name</Label>
              <Input id="set-name" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="set-phone">Phone</Label>
              <Input id="set-phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="set-gstin">GSTIN (printed on PDF invoices)</Label>
              <Input id="set-gstin" value={gstin} onChange={(e) => setGstin(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="set-fssai">FSSAI License Number</Label>
              <Input id="set-fssai" value={fssai} onChange={(e) => setFssai(e.target.value)} />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Tax, Charges, Delivery & AI</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-4">
              <div className="space-y-1.5">
                <Label htmlFor="set-cgst">CGST (%)</Label>
                <Input id="set-cgst" type="number" step="0.5" value={cgst} onChange={(e) => setCgst(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="set-sgst">SGST (%)</Label>
                <Input id="set-sgst" type="number" step="0.5" value={sgst} onChange={(e) => setSgst(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="set-sc">Service Charge (%)</Label>
                <Input id="set-sc" type="number" step="0.5" value={serviceChargePercent} onChange={(e) => setServiceChargePercent(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="set-df">Delivery Fee (₹)</Label>
                <Input id="set-df" type="number" value={deliveryFee} onChange={(e) => setDeliveryFee(e.target.value)} />
              </div>
            </div>

            <div className="flex flex-wrap gap-6 pt-2 text-sm text-stone-700">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={serviceChargeEnabled}
                  onChange={(e) => setServiceChargeEnabled(e.target.checked)}
                  className="h-4 w-4 accent-[#C2410C]"
                />
                Enable Dine-in Service Charge
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={deliveryEnabled}
                  onChange={(e) => setDeliveryEnabled(e.target.checked)}
                  className="h-4 w-4 accent-[#C2410C]"
                />
                Enable Delivery Orders
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={aiEnabled}
                  onChange={(e) => setAiEnabled(e.target.checked)}
                  className="h-4 w-4 accent-[#C2410C]"
                />
                Enable Zaika AI Food Assistant
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={demoEnabled}
                  onChange={(e) => setDemoEnabled(e.target.checked)}
                  className="h-4 w-4 accent-[#C2410C]"
                />
                Show Demo Mode Indicator Banner
              </label>
            </div>

            <div className="pt-2">
              <Button type="submit" loading={saving}>
                <Save className="h-4 w-4" />
                Save Configuration
              </Button>
            </div>
          </CardContent>
        </Card>
      </form>

      {/* Safe Demo Data Reset Card */}
      {canManageDemo ? (
        <Card className="border-amber-300 bg-amber-50/50">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base text-amber-950">
              <FlaskConical className="h-5 w-5 text-amber-700" />
              Safe Demo Data Management
            </CardTitle>
            <CardDescription className="text-amber-900">
              Resetting synthetic data deletes strictly rows tagged{" "}
              <code>is_demo = true</code> and re-seeds Urban Zaika Café (8 categories,
              50 dishes, 100 customers, 300 orders, 20 tables, 10 coupons, 50 reviews).
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center justify-between gap-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
              <ShieldCheck className="h-4 w-4" />
              Genuine live orders & payments (is_demo = false) are never overwritten.
            </span>
            <Button
              type="button"
              variant="secondary"
              loading={resetting}
              onClick={() => void handleSafeDemoReset()}
            >
              <RotateCcw className="h-4 w-4" />
              Reset & Re-Seed Demo Data
            </Button>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
