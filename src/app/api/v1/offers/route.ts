import { apiError, apiOk } from "@/lib/utils";
import { fetchPublicOffersFromDb } from "@/lib/menu/repository";

export async function GET() {
  const { connected, offers } = await fetchPublicOffersFromDb();
  if (!connected) {
    return apiError(
      "DATABASE_NOT_CONFIGURED",
      "Supabase PostgreSQL is not connected yet. Configure .env.local, run migrations, and run `npm run seed:demo`.",
      503
    );
  }

  return apiOk(offers, { total: offers.length });
}
