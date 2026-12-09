import { getActiveTenant } from "@/lib/tenant/resolver";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { DatabaseSetupNotice } from "@/components/shared/db-setup-notice";
import {
  OrderHistoryTable,
  type OrderHistoryRow,
} from "@/components/admin/order-history-table";

export default async function AdminOrderHistoryPage() {
  const tenant = await getActiveTenant();
  if (!tenant.connected) {
    return <DatabaseSetupNotice section="Order History" />;
  }

  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("orders")
    .select(
      "id, order_number, order_type, status, customer_name, grand_total, payment_status, placed_at, is_demo"
    )
    .eq("restaurant_id", tenant.restaurant.id)
    .in("status", ["completed", "cancelled"])
    .order("placed_at", { ascending: false })
    .limit(150);

  return (
    <OrderHistoryTable
      initialOrders={(data as OrderHistoryRow[] | null) ?? []}
    />
  );
}
