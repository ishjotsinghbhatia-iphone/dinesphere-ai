"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, QrCode, AlertTriangle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

interface ResolvedTable {
  id: string;
  table_number: string;
  label: string | null;
  zone: string;
}

export function TableQrResolver({ tableToken }: { tableToken: string }) {
  const router = useRouter();
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [table, setTable] = useState<ResolvedTable | null>(null);
  const [restaurantName, setRestaurantName] = useState("Urban Zaika Café");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function resolveQr() {
      try {
        const res = await fetch("/api/v1/tables/resolve", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ qr_token: tableToken }),
        });
        const json = await res.json();
        if (!active) return;

        if (!res.ok || !json.data) {
          setErrorMessage(
            json?.error?.message ?? "Unable to verify this table QR code."
          );
          setState("error");
          return;
        }

        setTable(json.data.table);
        setRestaurantName(json.data.restaurant_name ?? "Urban Zaika Café");
        setState("ready");

        setTimeout(() => {
          router.push("/menu");
        }, 1600);
      } catch {
        if (!active) return;
        setErrorMessage("Network error while verifying table QR code.");
        setState("error");
      }
    }
    resolveQr();
    return () => {
      active = false;
    };
  }, [tableToken, router]);

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <Card>
        <CardHeader className="text-center items-center">
          <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-50 text-[#C2410C]">
            {state === "loading" ? (
              <Loader2 className="h-6 w-6 animate-spin" />
            ) : state === "ready" ? (
              <CheckCircle2 className="h-6 w-6 text-emerald-600" />
            ) : (
              <AlertTriangle className="h-6 w-6 text-red-600" />
            )}
          </div>
          <CardTitle className="text-xl">
            {state === "loading"
              ? "Connecting to Your Table..."
              : state === "ready"
              ? `Welcome to Table ${table?.table_number}`
              : "QR Code Verification Issue"}
          </CardTitle>
        </CardHeader>

        <CardContent className="text-center space-y-4">
          {state === "loading" ? (
            <p className="text-sm text-stone-600">
              Verifying your secure dining session at {restaurantName}.
            </p>
          ) : state === "ready" ? (
            <>
              <p className="text-sm text-stone-600">
                Seated at <strong>{table?.label ?? table?.table_number}</strong>{" "}
                ({table?.zone} Zone). Opening the digital menu now...
              </p>
              <Link href="/menu" className="block">
                <Button className="w-full">Open Digital Menu</Button>
              </Link>
            </>
          ) : (
            <>
              <p className="text-sm text-red-700">{errorMessage}</p>
              <div className="flex flex-col gap-2">
                <Link href="/menu">
                  <Button variant="outline" className="w-full">
                    <QrCode className="h-4 w-4" />
                    Browse Menu Without Table Binding
                  </Button>
                </Link>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
