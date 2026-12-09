import { apiError, apiOk } from "@/lib/utils";
import { fetchCategoriesFromDb } from "@/lib/menu/repository";

export async function GET() {
  const { connected, categories } = await fetchCategoriesFromDb();
  if (!connected) {
    return apiError(
      "DATABASE_NOT_CONFIGURED",
      "Supabase PostgreSQL is not connected yet. Configure .env.local, run migrations, and run `npm run seed:demo`.",
      503
    );
  }

  return apiOk(categories, { total: categories.length });
}
