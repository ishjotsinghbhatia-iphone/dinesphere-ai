import QRCode from "qrcode";
import { publicEnv } from "@/lib/env";
import { generateOpaqueToken } from "@/lib/auth/session-tokens";

export function buildTableQrToken(tableNumber: string): string {
  const sanitized = tableNumber.toLowerCase().replace(/[^a-z0-9]/g, "");
  return `uzc_${sanitized}_${generateOpaqueToken(16)}`;
}

export function buildTableQrUrl(qrToken: string, baseUrl?: string): string {
  const origin = (baseUrl ?? publicEnv.appUrl).replace(/\/+$/, "");
  return `${origin}/t/${encodeURIComponent(qrToken)}`;
}

export async function generateTableQrSvg(url: string): Promise<string> {
  return QRCode.toString(url, {
    type: "svg",
    margin: 2,
    width: 320,
    color: {
      dark: "#1C1917",
      light: "#FFFFFF",
    },
    errorCorrectionLevel: "M",
  });
}

export async function generateTableQrPngDataUrl(url: string): Promise<string> {
  return QRCode.toDataURL(url, {
    margin: 2,
    width: 512,
    color: {
      dark: "#1C1917",
      light: "#FFFFFF",
    },
    errorCorrectionLevel: "M",
  });
}
