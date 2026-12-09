import { getActiveTenant } from "@/lib/tenant/resolver";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { DatabaseSetupNotice } from "@/components/shared/db-setup-notice";
import {
  ReviewsManager,
  type AdminReviewRow,
} from "@/components/admin/reviews-manager";

export default async function AdminReviewsPage() {
  const tenant = await getActiveTenant();
  if (!tenant.connected) {
    return <DatabaseSetupNotice section="Customer Reviews & Feedback" />;
  }

  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("reviews")
    .select("id, reviewer_name, rating, comment, staff_reply, is_published, created_at, menu_items ( name )")
    .eq("restaurant_id", tenant.restaurant.id)
    .order("created_at", { ascending: false })
    .limit(100);

  const rows: AdminReviewRow[] = (data ?? []).map((r) => {
    const mi = Array.isArray(r.menu_items) ? r.menu_items[0] : r.menu_items;
    return {
      id: String(r.id),
      reviewer_name: String(r.reviewer_name),
      rating: Number(r.rating),
      comment: (r.comment as string | null) ?? null,
      staff_reply: (r.staff_reply as string | null) ?? null,
      is_published: Boolean(r.is_published),
      created_at: String(r.created_at),
      dish_name: ((mi as Record<string, unknown> | null)?.name as string | null) ?? null,
    };
  });

  return <ReviewsManager initialReviews={rows} />;
}
