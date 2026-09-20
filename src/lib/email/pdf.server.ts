/**
 * Zero-dependency PDF invoice builder (server-only, Worker-safe).
 *
 * Produces a small single-page A4 invoice using the built-in Helvetica fonts,
 * returned as base64 so it can be attached directly to a Resend email.
 */

export interface InvoiceLine {
  label: string;
  value: string;
}

export interface InvoiceData {
  siteName: string;
  orderNo: string;
  date: string;
  customerName: string;
  customerEmail: string;
  lines: InvoiceLine[];
  total: string;
  /** Optional delivered credentials / content block. */
  delivery?: string | undefined;
  footer?: string | undefined;
}

/** Keep only characters the standard PDF encoding can render. */
function latin(text: string): string {
  return String(text ?? "")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[^\x20-\x7E]/g, "?");
}

function esc(text: string): string {
  return latin(text).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function wrap(text: string, max: number): string[] {
  const out: string[] = [];
  for (const raw of String(text ?? "").split(/\r?\n/)) {
    let line = "";
    for (const word of raw.split(/\s+/)) {
      if (!word) continue;
      if ((line + " " + word).trim().length > max) {
        if (line) out.push(line);
        line = word.length > max ? word.slice(0, max) : word;
      } else {
        line = (line ? line + " " : "") + word;
      }
    }
    out.push(line);
  }
  return out;
}

/** Build the invoice and return it as a base64 PDF string. */
export function buildInvoicePdfBase64(d: InvoiceData): string {
  const ops: string[] = [];
  let y = 800;

  const write = (text: string, size: number, font: "F1" | "F2", x = 56) => {
    ops.push(`BT /${font} ${size} Tf ${x} ${y} Td (${esc(text)}) Tj ET`);
  };
  const line = () => {
    ops.push(`0.85 0.85 0.85 RG 0.7 w 56 ${y} m 539 ${y} l S`);
  };

  write(d.siteName, 20, "F2");
  y -= 24;
  write("Invoice / Order receipt", 12, "F1");
  y -= 10;
  line();
  y -= 26;

  write(`Order number: ${d.orderNo}`, 11, "F2");
  y -= 16;
  write(`Date: ${d.date}`, 11, "F1");
  y -= 16;
  write(`Billed to: ${d.customerName || "-"}`, 11, "F1");
  y -= 16;
  write(`Email: ${d.customerEmail || "-"}`, 11, "F1");
  y -= 12;
  line();
  y -= 24;

  write("Order details", 13, "F2");
  y -= 20;
  for (const item of d.lines) {
    write(item.label, 11, "F1", 56);
    ops.push(`BT /F2 11 Tf 300 ${y} Td (${esc(item.value)}) Tj ET`);
    y -= 17;
    if (y < 120) break;
  }
  y -= 4;
  line();
  y -= 22;
  write("Total", 13, "F2", 56);
  ops.push(`BT /F2 13 Tf 300 ${y} Td (${esc(d.total)}) Tj ET`);
  y -= 30;

  if (d.delivery && y > 180) {
    write("Delivered details", 13, "F2");
    y -= 18;
    for (const row of wrap(d.delivery, 78)) {
      if (y < 90) break;
      write(row, 10, "F1");
      y -= 14;
    }
    y -= 10;
  }

  if (y > 70) {
    write(d.footer ?? `Thank you for shopping with ${d.siteName}.`, 10, "F1");
  }

  const content = ops.join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> /Contents 4 0 R >>",
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>",
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) pdf += `${String(off).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;

  let binary = "";
  for (let i = 0; i < pdf.length; i += 1) binary += String.fromCharCode(pdf.charCodeAt(i) & 0xff);
  return btoa(binary);
}
