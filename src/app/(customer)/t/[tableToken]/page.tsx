import { TableQrResolver } from "@/components/customer/table-qr-resolver";

export default async function TableQrLandingPage({
  params,
}: {
  params: Promise<{ tableToken: string }>;
}) {
  const { tableToken } = await params;
  return <TableQrResolver tableToken={tableToken} />;
}
