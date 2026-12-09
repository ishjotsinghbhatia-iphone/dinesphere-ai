"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Loader2, AlertTriangle } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { InvoiceReceipt } from "@/components/shared/invoice-receipt";
import type { LoadedInvoiceRecord } from "@/lib/billing/invoice-loader";

export default function CustomerInvoicePage() {
  const params = useParams<{ id: string }>();
  const [invoice, setInvoice] = useState<LoadedInvoiceRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!params?.id) return;
    fetch(`/api/v1/invoices/${params.id}`)
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok || !json.data) {
          setError(json?.error?.message ?? "Unable to load invoice.");
        } else {
          setInvoice(json.data);
        }
      })
      .catch(() => setError("Network error while loading digital receipt."))
      .finally(() => setLoading(false));
  }, [params?.id]);

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 space-y-5">
      <Link
        href="/orders"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-600 hover:text-stone-900 print:hidden"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Your Orders
      </Link>

      {loading ? (
        <div className="flex items-center justify-center py-20 gap-2 text-sm text-stone-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading digital tax invoice...
        </div>
      ) : error || !invoice ? (
        <Card className="border-red-200 bg-red-50">
          <CardContent className="p-6 text-center space-y-2">
            <AlertTriangle className="h-7 w-7 text-red-600 mx-auto" />
            <p className="text-sm font-semibold text-red-800">
              {error ?? "Invoice unavailable"}
            </p>
          </CardContent>
        </Card>
      ) : (
        <InvoiceReceipt invoice={invoice} />
      )}
    </div>
  );
}
