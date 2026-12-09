import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export interface InvoicePdfLineItem {
  item_name: string;
  variant_name?: string | null;
  quantity: number;
  unit_price: number;
  line_total: number;
}

export interface InvoicePdfInput {
  invoice_number: string;
  order_number?: string | null;
  issued_at: string;
  restaurant_snapshot: {
    name?: string;
    address?: string;
    gstin?: string | null;
    fssai?: string | null;
    phone?: string | null;
  };
  customer_snapshot: {
    name?: string;
    phone?: string | null;
    order_type?: string;
    table_number?: string | null;
  };
  line_items_snapshot: InvoicePdfLineItem[];
  subtotal: number;
  discount_amount: number;
  loyalty_discount_amount: number;
  taxable_amount: number;
  cgst_percent: number;
  cgst_amount: number;
  sgst_percent: number;
  sgst_amount: number;
  service_charge_amount: number;
  delivery_fee_amount: number;
  grand_total: number;
  payment_method_summary: string;
  payment_status: string;
  is_demo?: boolean;
}

function fmtRs(amount: number): string {
  return `Rs. ${Number(amount ?? 0).toFixed(2)}`;
}

/** Strips non-WinAnsi characters safely so StandardFonts never crash pdf-lib. */
function safePdfText(value: string | null | undefined): string {
  if (!value) return "";
  return value
    .replace(/₹/g, "Rs.")
    .replace(/[–—]/g, "-")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[^\x20-\x7E\u00A0-\u00FF]/g, "");
}

/**
 * Generates an official server-side GST Tax Invoice PDF using `pdf-lib`.
 * Pure JavaScript — zero native binaries or headless browser overhead on Vercel.
 */
export async function generateInvoicePdfBytes(
  invoice: InvoicePdfInput
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(`Invoice ${invoice.invoice_number}`);
  pdfDoc.setAuthor(safePdfText(invoice.restaurant_snapshot.name ?? "Urban Zaika Cafe"));
  pdfDoc.setCreator("DineSphere AI Billing Engine");

  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const pageWidth = 595.28; // A4 portrait width (pt)
  const pageHeight = 841.89; // A4 portrait height (pt)
  const margin = 44;
  const contentWidth = pageWidth - margin * 2;

  const page = pdfDoc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - margin;

  const inkDark = rgb(0.11, 0.1, 0.09);
  const inkMuted = rgb(0.42, 0.4, 0.38);
  const brandColor = rgb(0.76, 0.25, 0.05);
  const lineColor = rgb(0.87, 0.85, 0.83);
  const bgLight = rgb(0.98, 0.97, 0.95);

  const drawText = (
    text: string,
    x: number,
    yPos: number,
    opts?: {
      size?: number;
      bold?: boolean;
      color?: ReturnType<typeof rgb>;
      alignRightAt?: number;
    }
  ) => {
    const clean = safePdfText(text);
    const size = opts?.size ?? 10;
    const font = opts?.bold ? fontBold : fontRegular;
    const color = opts?.color ?? inkDark;
    const width = font.widthOfTextAtSize(clean, size);
    const finalX = opts?.alignRightAt !== undefined ? opts.alignRightAt - width : x;
    page.drawText(clean, { x: finalX, y: yPos, size, font, color });
  };

  // Top Accent Bar
  page.drawRectangle({
    x: 0,
    y: pageHeight - 10,
    width: pageWidth,
    height: 10,
    color: brandColor,
  });

  // Restaurant Header
  const restName = invoice.restaurant_snapshot.name ?? "Urban Zaika Cafe";
  drawText(restName, margin, y, { size: 20, bold: true, color: brandColor });
  drawText("TAX INVOICE", margin, y + 4, {
    size: 13,
    bold: true,
    color: inkDark,
    alignRightAt: pageWidth - margin,
  });

  y -= 18;
  if (invoice.restaurant_snapshot.address) {
    drawText(invoice.restaurant_snapshot.address, margin, y, {
      size: 9,
      color: inkMuted,
    });
  }
  drawText(`Invoice #: ${invoice.invoice_number}`, margin, y, {
    size: 9,
    bold: true,
    alignRightAt: pageWidth - margin,
  });

  y -= 14;
  const regLine = [
    invoice.restaurant_snapshot.gstin
      ? `GSTIN: ${invoice.restaurant_snapshot.gstin}`
      : null,
    invoice.restaurant_snapshot.fssai
      ? `FSSAI: ${invoice.restaurant_snapshot.fssai}`
      : null,
    invoice.restaurant_snapshot.phone
      ? `Tel: ${invoice.restaurant_snapshot.phone}`
      : null,
  ]
    .filter(Boolean)
    .join("  |  ");

  if (regLine) {
    drawText(regLine, margin, y, { size: 8.5, color: inkMuted });
  }
  const issuedDate = new Date(invoice.issued_at).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
  drawText(`Date: ${issuedDate}`, margin, y, {
    size: 8.5,
    color: inkMuted,
    alignRightAt: pageWidth - margin,
  });

  y -= 18;
  page.drawLine({
    start: { x: margin, y },
    end: { x: pageWidth - margin, y },
    thickness: 1,
    color: lineColor,
  });

  // Customer & Order Metadata Box
  y -= 16;
  page.drawRectangle({
    x: margin,
    y: y - 42,
    width: contentWidth,
    height: 52,
    color: bgLight,
    borderColor: lineColor,
    borderWidth: 0.75,
  });

  drawText("BILLED TO", margin + 12, y - 4, {
    size: 8,
    bold: true,
    color: inkMuted,
  });
  drawText(invoice.customer_snapshot.name ?? "Walk-in Guest", margin + 12, y - 18, {
    size: 10.5,
    bold: true,
  });
  if (invoice.customer_snapshot.phone) {
    drawText(invoice.customer_snapshot.phone, margin + 12, y - 32, {
      size: 9,
      color: inkMuted,
    });
  }

  const orderTypeLabel = (invoice.customer_snapshot.order_type ?? "dine_in")
    .replace("_", " ")
    .toUpperCase();
  drawText("ORDER DETAILS", pageWidth - margin - 12, y - 4, {
    size: 8,
    bold: true,
    color: inkMuted,
    alignRightAt: pageWidth - margin - 12,
  });
  drawText(
    `${orderTypeLabel}${
      invoice.customer_snapshot.table_number
        ? ` - Table ${invoice.customer_snapshot.table_number}`
        : ""
    }`,
    margin,
    y - 18,
    { size: 10, bold: true, alignRightAt: pageWidth - margin - 12 }
  );
  if (invoice.order_number) {
    drawText(`Order Ref: ${invoice.order_number}`, margin, y - 32, {
      size: 8.5,
      color: inkMuted,
      alignRightAt: pageWidth - margin - 12,
    });
  }

  // Line Items Header
  y -= 66;
  page.drawRectangle({
    x: margin,
    y: y - 6,
    width: contentWidth,
    height: 22,
    color: inkDark,
  });
  drawText("ITEM DESCRIPTION", margin + 10, y + 1, {
    size: 8.5,
    bold: true,
    color: rgb(1, 1, 1),
  });
  drawText("QTY", margin + 300, y + 1, {
    size: 8.5,
    bold: true,
    color: rgb(1, 1, 1),
  });
  drawText("RATE", margin, y + 1, {
    size: 8.5,
    bold: true,
    color: rgb(1, 1, 1),
    alignRightAt: margin + 415,
  });
  drawText("AMOUNT", margin, y + 1, {
    size: 8.5,
    bold: true,
    color: rgb(1, 1, 1),
    alignRightAt: pageWidth - margin - 10,
  });

  y -= 24;

  // Line Items Rows
  for (const item of invoice.line_items_snapshot.slice(0, 26)) {
    const label = item.variant_name
      ? `${item.item_name} (${item.variant_name})`
      : item.item_name;

    drawText(label.slice(0, 48), margin + 10, y, { size: 9.5, bold: true });
    drawText(String(item.quantity), margin + 306, y, { size: 9.5 });
    drawText(fmtRs(item.unit_price), margin, y, {
      size: 9.5,
      alignRightAt: margin + 415,
    });
    drawText(fmtRs(item.line_total), margin, y, {
      size: 9.5,
      bold: true,
      alignRightAt: pageWidth - margin - 10,
    });

    y -= 10;
    page.drawLine({
      start: { x: margin, y },
      end: { x: pageWidth - margin, y },
      thickness: 0.5,
      color: lineColor,
    });
    y -= 14;
  }

  // Totals Summary Block (right aligned)
  y -= 6;
  const labelX = margin + 275;
  const valRightX = pageWidth - margin - 10;

  const drawTotalRow = (
    label: string,
    val: string,
    opts?: { bold?: boolean; size?: number; color?: ReturnType<typeof rgb> }
  ) => {
    drawText(label, labelX, y, {
      size: opts?.size ?? 9.5,
      bold: opts?.bold,
      color: opts?.color ?? inkMuted,
    });
    drawText(val, labelX, y, {
      size: opts?.size ?? 9.5,
      bold: opts?.bold,
      color: opts?.color ?? inkDark,
      alignRightAt: valRightX,
    });
    y -= 16;
  };

  drawTotalRow("Item Subtotal", fmtRs(invoice.subtotal));
  if (invoice.discount_amount > 0) {
    drawTotalRow("Coupon Discount", `-${fmtRs(invoice.discount_amount)}`);
  }
  if (invoice.loyalty_discount_amount > 0) {
    drawTotalRow("Loyalty Discount", `-${fmtRs(invoice.loyalty_discount_amount)}`);
  }
  drawTotalRow("Taxable Amount", fmtRs(invoice.taxable_amount));
  if (invoice.cgst_amount > 0) {
    drawTotalRow(`CGST (${invoice.cgst_percent}%)`, fmtRs(invoice.cgst_amount));
  }
  if (invoice.sgst_amount > 0) {
    drawTotalRow(`SGST (${invoice.sgst_percent}%)`, fmtRs(invoice.sgst_amount));
  }
  if (invoice.service_charge_amount > 0) {
    drawTotalRow("Service Charge", fmtRs(invoice.service_charge_amount));
  }
  if (invoice.delivery_fee_amount > 0) {
    drawTotalRow("Delivery Fee", fmtRs(invoice.delivery_fee_amount));
  }

  page.drawLine({
    start: { x: labelX, y: y + 8 },
    end: { x: pageWidth - margin, y: y + 8 },
    thickness: 1,
    color: inkDark,
  });
  y -= 4;
  drawTotalRow("GRAND TOTAL", fmtRs(invoice.grand_total), {
    bold: true,
    size: 12,
    color: brandColor,
  });

  // Payment Status Box
  y -= 10;
  page.drawRectangle({
    x: margin,
    y: y - 26,
    width: contentWidth,
    height: 36,
    color: bgLight,
    borderColor: lineColor,
    borderWidth: 0.75,
  });
  drawText(
    `Payment Status: ${invoice.payment_status.toUpperCase()}   |   Method: ${
      invoice.payment_method_summary || "Unpaid"
    }`,
    margin + 12,
    y - 12,
    { size: 9.5, bold: true, color: inkDark }
  );

  // Footer
  const footerY = margin;
  drawText(
    "Thank you for dining with Urban Zaika Cafe! Computer-generated GST tax invoice via DineSphere AI.",
    margin,
    footerY + 14,
    { size: 8, color: inkMuted }
  );
  if (invoice.is_demo) {
    drawText(
      "DEMO MODE RECEIPT - Synthetic demonstration record (not a statutory fiscal filing).",
      margin,
      footerY,
      { size: 8, bold: true, color: brandColor }
    );
  }

  return pdfDoc.save();
}
