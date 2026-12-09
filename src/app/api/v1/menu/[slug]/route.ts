import { apiError, apiOk } from "@/lib/utils";
import { fetchMenuItemBySlug } from "@/lib/menu/repository";

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const { connected, item, reviews, related } = await fetchMenuItemBySlug(slug);

  if (!connected) {
    return apiError(
      "DATABASE_NOT_CONFIGURED",
      "Supabase PostgreSQL is not connected yet. Configure .env.local, run migrations, and run `npm run seed:demo`.",
      503
    );
  }

  if (!item) {
    return apiError("ITEM_NOT_FOUND", `Menu item '${slug}' was not found.`, 404);
  }

  return apiOk({ item, reviews, related });
}
