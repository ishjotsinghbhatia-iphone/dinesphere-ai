import { NextRequest } from "next/server";
import { apiError, apiOk } from "@/lib/utils";
import { menuQuerySchema } from "@/lib/validators/menu";
import { fetchMenuItemsFromDb } from "@/lib/menu/repository";

export async function GET(request: NextRequest) {
  const params = Object.fromEntries(request.nextUrl.searchParams.entries());
  const parsed = menuQuerySchema.safeParse(params);

  if (!parsed.success) {
    return apiError(
      "INVALID_QUERY",
      "Invalid menu filter parameters.",
      400,
      parsed.error.flatten()
    );
  }

  const { connected, items } = await fetchMenuItemsFromDb(parsed.data);
  if (!connected) {
    return apiError(
      "DATABASE_NOT_CONFIGURED",
      "Supabase PostgreSQL is not connected yet. Configure .env.local, run migrations, and run `npm run seed:demo`.",
      503
    );
  }

  return apiOk(items, {
    total: items.length,
    filters: parsed.data,
  });
}
