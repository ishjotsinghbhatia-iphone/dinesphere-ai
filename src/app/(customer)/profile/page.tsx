"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Award, Save, UserCircle2, Loader2, CheckCircle2 } from "lucide-react";
import type { SupportedLanguage } from "@/types/domain";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";

export default function CustomerProfilePage() {
  const [loading, setLoading] = useState(true);
  const [unauthenticated, setUnauthenticated] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [preferredLanguage, setPreferredLanguage] = useState<SupportedLanguage>("en");
  const [spicePref, setSpicePref] = useState("medium");
  const [allergensText, setAllergensText] = useState("");
  const [loyalty, setLoyalty] = useState<{
    points_balance: number;
    lifetime_earned: number;
    tier: string;
  } | null>(null);

  useEffect(() => {
    fetch("/api/v1/profile")
      .then(async (res) => {
        if (res.status === 401) {
          setUnauthenticated(true);
          return;
        }
        const json = await res.json();
        if (!res.ok || !json.data) {
          setError(json?.error?.message ?? "Unable to load profile.");
          return;
        }
        const p = json.data;
        setFullName(p.full_name ?? "");
        setPhone(p.phone ?? "");
        setPreferredLanguage(p.preferred_language ?? "en");
        setSpicePref(p.spice_preference ?? "medium");
        setAllergensText(Array.isArray(p.allergens) ? p.allergens.join(", ") : "");
        const acc = Array.isArray(p.loyalty_accounts)
          ? p.loyalty_accounts[0]
          : p.loyalty_accounts;
        if (acc) setLoyalty(acc);
      })
      .catch(() => setError("Network error while loading profile."))
      .finally(() => setLoading(false));
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    const res = await fetch("/api/v1/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        full_name: fullName,
        phone: phone || null,
        preferred_language: preferredLanguage,
        spice_preference: spicePref,
        allergens: allergensText
          .split(",")
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean),
      }),
    });
    setSaving(false);
    if (res.ok) {
      setSavedMsg("Profile & dietary preferences saved! Zaika AI will use these automatically.");
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-stone-900">
          Customer Profile & Loyalty
        </h1>
        <p className="text-sm text-stone-600">
          Personalise your language, spice preference, allergen alerts, and view reward points.
        </p>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-14 gap-2 text-sm text-stone-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading profile...
        </div>
      ) : unauthenticated ? (
        <Card>
          <CardContent className="py-12 text-center space-y-3">
            <UserCircle2 className="h-10 w-10 text-stone-300 mx-auto" />
            <p className="font-display text-base font-bold text-stone-900">
              Sign in to access loyalty points & saved preferences
            </p>
            <p className="text-xs text-stone-500 max-w-sm mx-auto">
              Guests can browse and order anytime without an account, or sign in
              to earn 10 reward points per ₹100 spent.
            </p>
            <Link href="/login">
              <Button size="sm">Sign In / Create Account</Button>
            </Link>
          </CardContent>
        </Card>
      ) : error ? (
        <Card className="border-amber-200 bg-amber-50">
          <CardContent className="p-5 text-sm text-amber-900">{error}</CardContent>
        </Card>
      ) : (
        <>
          {loyalty ? (
            <Card className="border-orange-200 bg-gradient-to-r from-orange-50 to-amber-50">
              <CardContent className="p-5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#C2410C] text-white">
                    <Award className="h-6 w-6" />
                  </span>
                  <div>
                    <p className="text-xs font-semibold uppercase text-[#C2410C]">
                      Urban Zaika Rewards
                    </p>
                    <p className="font-display text-2xl font-extrabold text-stone-900 tabular-price">
                      {loyalty.points_balance} Points
                    </p>
                  </div>
                </div>
                <Badge variant="brand" className="uppercase px-3 py-1">
                  {loyalty.tier} Tier
                </Badge>
              </CardContent>
            </Card>
          ) : null}

          {savedMsg ? (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
              <CheckCircle2 className="h-4 w-4" />
              <span>{savedMsg}</span>
            </div>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Personal & AI Concierge Preferences</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSave} className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="pr-name">Full Name</Label>
                    <Input id="pr-name" required value={fullName} onChange={(e) => setFullName(e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="pr-phone">Phone</Label>
                    <Input id="pr-phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="pr-lang">Preferred AI Language</Label>
                    <select
                      id="pr-lang"
                      value={preferredLanguage}
                      onChange={(e) =>
                        setPreferredLanguage(e.target.value as SupportedLanguage)
                      }
                      className="h-10 w-full rounded-xl border border-stone-300 bg-white px-3 text-sm"
                    >
                      <option value="en">English</option>
                      <option value="hi">Hindi (हिंदी)</option>
                      <option value="hinglish">Hinglish</option>
                      <option value="pa">Punjabi (ਪੰਜਾਬੀ)</option>
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="pr-spice">Preferred Spice Level</Label>
                    <select
                      id="pr-spice"
                      value={spicePref}
                      onChange={(e) => setSpicePref(e.target.value)}
                      className="h-10 w-full rounded-xl border border-stone-300 bg-white px-3 text-sm"
                    >
                      <option value="mild">Mild</option>
                      <option value="medium">Medium</option>
                      <option value="spicy">Spicy</option>
                      <option value="extra_spicy">Extra Spicy</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="pr-alg">Allergens to Exclude (comma-separated)</Label>
                  <Input
                    id="pr-alg"
                    placeholder="e.g., nuts, dairy, gluten"
                    value={allergensText}
                    onChange={(e) => setAllergensText(e.target.value)}
                  />
                </div>

                <Button type="submit" loading={saving}>
                  <Save className="h-4 w-4" />
                  Save Preferences
                </Button>
              </form>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
