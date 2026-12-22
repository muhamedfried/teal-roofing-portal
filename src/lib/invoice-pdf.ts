import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from "pdf-lib";
import { money, sumItems, usDate, type InvoiceItem } from "@/data/invoices";

/**
 * The homeowner's invoice as a one-page (or more) Letter PDF, laid out like the
 * sample the office sent: company block and INVOICE header, job details,
 * bill-to, a price table with subtotal / grand total / balance due, then
 * remit-to and the company representative.
 */

export type InvoicePdfInput = {
  company: { name: string; street: string; cityLine: string; owners: readonly Person[]; website: string };
  logoPng?: Uint8Array | ArrayBuffer | null;
  invoice: { number: string; title: string; date: string; terms: string; items: InvoiceItem[] };
  job: { number: string; name: string; street: string | null; city: string | null; state: string | null; zip: string | null };
  /** Company Representative block; the owners by default. */
  reps?: readonly Person[];
};

export type Person = { name: string; phone: string; email: string };

const W = 612;
const H = 792;
const M = 48; // page margin
const INK = rgb(0.06, 0.1, 0.11);
const MUTED = rgb(0.38, 0.42, 0.43);
const LINE = rgb(0.86, 0.88, 0.89);
const BAND = rgb(0.95, 0.96, 0.96);
const TEAL = rgb(0.043, 0.498, 0.502);

/** Standard PDF fonts only know Western characters; drop anything else so the PDF never fails. */
function safe(font: PDFFont, text: string): string {
  const cleaned = text.replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/\s+/g, " ").trim();
  let out = "";
  for (const ch of cleaned) {
    try {
      font.encodeText(ch);
      out += ch;
    } catch {
      // Emoji and other symbols the font can't print are left out.
    }
  }
  return out.replace(/\s+/g, " ").trim();
}

function wrap(font: PDFFont, size: number, text: string, width: number): string[] {
  const words = safe(font, text).split(" ");
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (font.widthOfTextAtSize(next, size) <= width) line = next;
    else {
      if (line) lines.push(line);
      // A single word wider than the column is cut.
      let word = w;
      while (font.widthOfTextAtSize(word, size) > width && word.length > 1) {
        let cut = word.length - 1;
        while (cut > 1 && font.widthOfTextAtSize(word.slice(0, cut), size) > width) cut--;
        lines.push(word.slice(0, cut));
        word = word.slice(cut);
      }
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : [""];
}

export function addressLines(job: InvoicePdfInput["job"]): string[] {
  const cityLine = [job.city, [job.state, job.zip].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  return [job.street, cityLine].filter((x): x is string => Boolean(x && x.trim()));
}

export async function buildInvoicePdf(input: InvoicePdfInput): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Invoice ${input.invoice.number} · ${input.job.name}`);
  doc.setAuthor(input.company.name);
  doc.setCreator("Teal Roofing Portal");
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const logo = input.logoPng ? await doc.embedPng(input.logoPng).catch(() => null) : null;

  let page: PDFPage = doc.addPage([W, H]);
  const text = (p: PDFPage, s: string, x: number, y: number, size: number, font = regular, color = INK) =>
    p.drawText(safe(font, s), { x, y, size, font, color });
  const right = (p: PDFPage, s: string, xRight: number, y: number, size: number, font = regular, color = INK) => {
    const t = safe(font, s);
    p.drawText(t, { x: xRight - font.widthOfTextAtSize(t, size), y, size, font, color });
  };

  // Thin teal rule: the one brand touch the sample leaves room for.
  page.drawRectangle({ x: 0, y: H - 6, width: W, height: 6, color: TEAL });

  // Company block (top left).
  let y = H - M - 4;
  const logoSize = 62;
  if (logo) page.drawImage(logo, { x: M, y: y - logoSize + 8, width: logoSize, height: logoSize });
  const cx = M + (logo ? logoSize + 12 : 0);
  text(page, input.company.name, cx, y - 4, 11, bold);
  text(page, input.company.street, cx, y - 18, 10);
  text(page, input.company.cityLine, cx, y - 31, 10);
  // Each owner with his phone, under the address.
  input.company.owners.forEach((o, i) => text(page, [o.name, o.phone].filter(Boolean).join("  ·  "), cx, y - 44 - i * 12, 9, regular, MUTED));

  // INVOICE header with details (top right).
  const rx = 384;
  text(page, "INVOICE", rx, y - 14, 24, bold);
  const details: [string, string][] = [
    ["Job:", `${input.job.number}: ${input.job.name}`],
    ["Invoice Name:", input.invoice.title],
    ["Invoice Number:", input.invoice.number],
    ["Invoice Date:", usDate(input.invoice.date)],
    ["Terms:", input.invoice.terms],
  ];
  let dy = y - 36;
  for (const [k, v] of details) {
    text(page, k, rx, dy, 8.5, bold);
    const kw = bold.widthOfTextAtSize(k, 8.5) + 4;
    const lines = wrap(regular, 8.5, v, W - M - rx - kw);
    lines.forEach((ln, i) => text(page, ln, rx + kw, dy - i * 11, 8.5));
    dy -= 13 + (lines.length - 1) * 11;
  }

  // Location address (left, under the company block).
  y = H - M - 86;
  text(page, "Location Address", M, y, 8.5, bold);
  addressLines(input.job).forEach((ln, i) => text(page, ln, M, y - 11 * (i + 1), 8.5));

  // Bill to (indented, like a window envelope).
  y = Math.min(y - 52, dy - 18);
  const bill = [input.job.name, ...addressLines(input.job)];
  bill.forEach((ln, i) => text(page, ln, M + 48, y - i * 13, 10.5));
  y -= bill.length * 13 + 30;

  // Price table.
  const tableX = M;
  const tableW = W - 2 * M;
  const priceRight = tableX + tableW - 10;
  const descWidth = tableW - 150;

  const header = () => {
    page.drawRectangle({ x: tableX, y: y - 16, width: tableW, height: 18, color: BAND });
    right(page, "PRICE", priceRight, y - 11, 7, bold, MUTED);
    y -= 18;
    page.drawRectangle({ x: tableX, y: y - 26, width: tableW, height: 26, color: rgb(0.975, 0.98, 0.98) });
    text(page, "INVOICE", tableX + 10, y - 18, 12);
    y -= 26;
  };
  header();

  for (const item of input.invoice.items) {
    const lines = wrap(regular, 9.5, item.description, descWidth);
    const rowH = 10 + lines.length * 12.5;
    if (y - rowH < 190) {
      // Continue on a new page, header again.
      page = doc.addPage([W, H]);
      page.drawRectangle({ x: 0, y: H - 6, width: W, height: 6, color: TEAL });
      y = H - M;
      text(page, `Invoice ${input.invoice.number} (continued)`, M, y, 9, bold, MUTED);
      y -= 20;
      header();
    }
    lines.forEach((ln, i) => text(page, ln, tableX + 10, y - 15 - i * 12.5, 9.5));
    right(page, money(item.amount), priceRight, y - 15, 9.5);
    y -= rowH;
    page.drawLine({ start: { x: tableX, y }, end: { x: tableX + tableW, y }, thickness: 0.7, color: LINE });
  }

  const total = sumItems(input.invoice.items);
  // Totals need about 100pt; keep them clear of the remit-to block.
  if (y - 105 < 175) {
    page = doc.addPage([W, H]);
    page.drawRectangle({ x: 0, y: H - 6, width: W, height: 6, color: TEAL });
    y = H - M;
    text(page, `Invoice ${input.invoice.number} (continued)`, M, y, 9, bold, MUTED);
    y -= 20;
  }
  page.drawLine({ start: { x: tableX, y }, end: { x: tableX + tableW, y }, thickness: 1, color: rgb(0.7, 0.73, 0.74) });
  text(page, "Subtotal: Invoice", tableX + 10, y - 17, 9.5, bold);
  right(page, money(total), priceRight, y - 17, 9.5, bold);
  y -= 26;
  page.drawRectangle({ x: tableX, y: y - 6, width: tableW, height: 6, color: BAND });
  y -= 6;
  page.drawRectangle({ x: tableX, y: y - 30, width: tableW, height: 30, color: rgb(0.975, 0.98, 0.98) });
  text(page, "Grand Total", tableX + 10, y - 20, 12, bold);
  right(page, money(total), priceRight, y - 20, 12, bold);
  y -= 46;

  // Balance due box.
  const due = money(total);
  const boxW = Math.max(78, bold.widthOfTextAtSize(due, 10) + 18);
  const boxX = tableX + tableW - boxW;
  page.drawRectangle({ x: boxX, y: y - 8, width: boxW, height: 22, borderColor: rgb(0.75, 0.78, 0.79), borderWidth: 0.8, color: rgb(1, 1, 1) });
  right(page, due, boxX + boxW - 8, y - 1, 10, bold);
  right(page, "Invoice Balance Due:", boxX - 10, y - 1, 9.5, bold);

  // Remit to and company representative (bottom of the last page).
  const by = 150;
  text(page, "REMIT TO:", M, by, 9, bold);
  text(page, input.company.name, M, by - 12, 9);
  text(page, input.company.street, M, by - 24, 9);
  text(page, input.company.cityLine, M, by - 36, 9);

  const repX = 322;
  const reps = input.reps ?? input.company.owners;
  text(page, reps.length > 1 ? "Company Representatives:" : "Company Representative:", repX, by, 9, bold);
  reps
    .flatMap((r) => [[r.name, r.phone].filter(Boolean).join("  ·  "), r.email].filter(Boolean))
    .forEach((ln, i) => text(page, ln, repX, by - 12 * (i + 1), 9));

  // Footer on every page.
  const pages = doc.getPages();
  pages.forEach((p, i) => {
    p.drawLine({ start: { x: M, y: 58 }, end: { x: W - M, y: 58 }, thickness: 0.6, color: LINE });
    const emails = input.company.owners.map((o) => o.email).filter(Boolean);
    text(p, [`Thank you for choosing ${input.company.name}`, input.company.website, ...emails].join("  ·  "), M, 44, 7.5, regular, MUTED);
    if (pages.length > 1) right(p, `Page ${i + 1} of ${pages.length}`, W - M, 44, 7.5, regular, MUTED);
  });

  return doc.save();
}
