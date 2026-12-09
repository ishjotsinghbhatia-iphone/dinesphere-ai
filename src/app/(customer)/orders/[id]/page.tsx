import { LiveOrderTracker } from "@/components/customer/live-order-tracker";

export default async function OrderTrackingPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <LiveOrderTracker orderId={id} />;
}
