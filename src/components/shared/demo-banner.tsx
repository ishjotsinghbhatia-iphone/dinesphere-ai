import { FlaskConical } from "lucide-react";

export function DemoBanner({
  enabled,
  restaurantName = "Urban Zaika Café",
  dbConnected = false,
}: {
  enabled: boolean;
  restaurantName?: string;
  dbConnected?: boolean;
}) {
  if (!enabled) return null;

  return (
    <div className="border-b border-amber-300/80 bg-amber-50 px-4 py-1.5 text-xs text-amber-950">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-medium">
          <FlaskConical className="h-3.5 w-3.5 text-amber-700 shrink-0" />
          <span>
            <strong>DEMO MODE</strong> — {restaurantName} (Synthetic showcase data;
            isolated from genuine live transactions)
          </span>
        </div>
        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-amber-800">
          <span
            className={`h-2 w-2 rounded-full ${
              dbConnected ? "bg-emerald-500" : "bg-amber-500"
            }`}
          />
          {dbConnected ? "Supabase Connected" : "Awaiting Supabase .env.local"}
        </span>
      </div>
    </div>
  );
}
