import { Database, Terminal } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function DatabaseSetupNotice({ section }: { section: string }) {
  return (
    <Card className="border-amber-200 bg-amber-50/70">
      <CardHeader>
        <div className="flex items-center gap-2 text-amber-800">
          <Database className="h-5 w-5" />
          <CardTitle className="text-amber-950">
            Connect Supabase PostgreSQL to Load {section}
          </CardTitle>
        </div>
        <CardDescription className="text-amber-900">
          DineSphere AI never hardcodes demo transactions in frontend components.
          Connect your Supabase project and run the demo seed script to populate
          Urban Zaika Café&apos;s 8 categories, 50 dishes, 20 tables, 10 coupons,
          and 300 historical orders.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2 text-xs text-amber-950">
        <div className="rounded-xl bg-stone-950 p-3.5 font-mono text-stone-100 space-y-1">
          <div className="flex items-center gap-2 text-amber-400 mb-1">
            <Terminal className="h-3.5 w-3.5" />
            <span>Quick Setup</span>
          </div>
          <p>1. Copy .env.example to .env.local and add your Supabase keys</p>
          <p>2. Apply supabase/migrations/0001 through 0006</p>
          <p>3. Run: npm run seed:demo</p>
        </div>
      </CardContent>
    </Card>
  );
}
