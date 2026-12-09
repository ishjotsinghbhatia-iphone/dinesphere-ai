"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ShieldCheck, ArrowLeft } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/env";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const configured = isSupabaseConfigured();

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!configured) {
      setError(
        "Supabase credentials are not configured yet. Configure .env.local and run database migrations + demo seed first."
      );
      return;
    }

    setLoading(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (signInError) throw signInError;

      const res = await fetch("/api/v1/auth/me");
      const json = await res.json();

      if (!res.ok || !json?.data?.isStaff) {
        await supabase.auth.signOut();
        setError(
          "This account does not have active staff permissions for Urban Zaika Café."
        );
        return;
      }

      router.push(json.data.defaultAdminRoute || "/admin");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Staff sign-in failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-stone-950 flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md space-y-5">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-400 hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Customer Storefront
        </Link>

        <Card className="border-stone-800 bg-stone-900 text-stone-100">
          <CardHeader>
            <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-xl bg-[#C2410C] text-white">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <CardTitle className="text-xl text-white">
              DineSphere Admin & Kitchen Portal
            </CardTitle>
            <CardDescription className="text-stone-400">
              Sign in with your Owner, Manager, Cashier, or Kitchen Staff
              credentials.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="staff-email" className="text-stone-300">
                  Staff Email
                </Label>
                <Input
                  id="staff-email"
                  type="email"
                  required
                  placeholder="owner@urbanzaikacafe.in"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="border-stone-700 bg-stone-950 text-white placeholder:text-stone-500"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="staff-password" className="text-stone-300">
                  Password
                </Label>
                <Input
                  id="staff-password"
                  type="password"
                  required
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="border-stone-700 bg-stone-950 text-white placeholder:text-stone-500"
                />
              </div>

              {error ? (
                <div className="rounded-xl border border-red-500/40 bg-red-950/60 px-3.5 py-2.5 text-xs text-red-200">
                  {error}
                </div>
              ) : null}

              <Button type="submit" className="w-full" loading={loading}>
                Sign In to Dashboard
              </Button>
            </form>

            <div className="rounded-xl border border-stone-800 bg-stone-950/70 p-3 text-xs text-stone-400 space-y-1">
              <p className="font-semibold text-stone-300">Demo Staff Accounts:</p>
              <div className="grid grid-cols-2 gap-1 font-mono text-[11px]">
                <button
                  type="button"
                  onClick={() => setEmail("owner@urbanzaikacafe.in")}
                  className="text-left hover:text-orange-400 cursor-pointer truncate"
                >
                  owner@urbanzaikacafe.in
                </button>
                <button
                  type="button"
                  onClick={() => setEmail("manager@urbanzaikacafe.in")}
                  className="text-left hover:text-orange-400 cursor-pointer truncate"
                >
                  manager@urbanzaikacafe.in
                </button>
                <button
                  type="button"
                  onClick={() => setEmail("cashier@urbanzaikacafe.in")}
                  className="text-left hover:text-orange-400 cursor-pointer truncate"
                >
                  cashier@urbanzaikacafe.in
                </button>
                <button
                  type="button"
                  onClick={() => setEmail("kitchen@urbanzaikacafe.in")}
                  className="text-left hover:text-orange-400 cursor-pointer truncate"
                >
                  kitchen@urbanzaikacafe.in
                </button>
              </div>
              <p className="text-[11px] text-stone-500">
                Use the password set in <code>DEMO_ADMIN_PASSWORD</code>.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
