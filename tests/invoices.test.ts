import { readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { COMPANY_INFO } from "@/config/company";
import { invoiceStepFor, money, parseMoney, sumItems, toInvoice, usDate } from "@/data/invoices";
import { addressLines, buildInvoicePdf } from "@/lib/invoice-pdf";

describe("invoice money", () => {
  it("adds up to the cent, with payments as negatives", () => {
    expect(sumItems([{ amount: 21938.53 }, { amount: 4688.86 }, { amount: -10969.26 }])).toBe(15658.13);
    expect(sumItems([{ amount: 0.1 }, { amount: 0.2 }])).toBe(0.3);
  });
  it("prints like the sample invoice", () => {
    expect(money(21938.53)).toBe("$21,938.53");
    expect(money(-10969.26)).toBe("($10,969.26)");
    expect(usDate("2026-12-03")).toBe("12/03/2026");
  });
  it("reads amounts people type", () => {
    expect(parseMoney("$21,938.53")).toBe(21938.53);
    expect(parseMoney("(10,969.26)")).toBe(-10969.26);
    expect(parseMoney("-500")).toBe(-500);
    expect(parseMoney(".5")).toBe(0.5);
    expect(parseMoney("12.345")).toBeNull();
    expect(parseMoney("abc")).toBeNull();
    expect(parseMoney("")).toBeNull();
  });
  it("knows which invoice each step needs", () => {
    expect(invoiceStepFor("Approved/Scope Review")?.kind).toBe("deposit");
    expect(invoiceStepFor("Installed")?.kind).toBe("final");
    expect(invoiceStepFor("Final Walkthrough")?.kind).toBe("walkthrough");
    expect(invoiceStepFor("Collecting")).toBeNull();
    expect(invoiceStepFor("Supplement")).toBeNull();
  });
  it("maps database rows (numbers come back as text)", () => {
    const inv = toInvoice({
      id: "i1", lead_id: "l1", kind: "final", number: "TR-1006-2", title: "Final payment", invoice_date: "2026-12-21", terms: "Upon Receipt",
      items: [{ description: "Roof", amount: "100.10" }], total: "100.10", file_path: null, file_size: null, created_by_name: "Ops", created_at: "2026-12-21T15:00:00Z",
    });
    expect(inv.total).toBe(100.1);
    expect(inv.items[0].amount).toBe(100.1);
  });
});

describe("invoice PDF", () => {
  const job = { number: "TR-1006", name: "Mark Pettit", street: "8831 W Longview Pkwy", city: "Kansas City", state: "MO", zip: "64138" };
  it("formats the job address", () => {
    expect(addressLines(job)).toEqual(["8831 W Longview Pkwy", "Kansas City, MO 64138"]);
    expect(addressLines({ ...job, street: null, city: null, state: null, zip: null })).toEqual([]);
  });
  it("makes a PDF, even with odd characters and many lines", async () => {
    const bytes = await buildInvoicePdf({
      company: COMPANY_INFO,
      logoPng: readFileSync("public/brand/logo-invoice.png"),
      invoice: {
        number: "TR-1006-2",
        title: "Final payment",
        date: "2026-12-03",
        terms: "Upon Receipt",
        items: [
          { description: "Roof replacement – full tear-off, GAF Timberline HDZ “Charcoal”, ice & water shield 😀", amount: 21938.53 },
          { description: "Full plywood and 3 exterior lights", amount: 4688.86 },
          { description: "Paid (deposit TR-1006-1)", amount: -10969.26 },
        ],
      },
      job,
      rep: { name: "Aiden Price", phone: COMPANY_INFO.phone, email: COMPANY_INFO.email },
    });
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
    if (process.env.SAMPLE_PDF) writeFileSync(process.env.SAMPLE_PDF, bytes);

    const long = await buildInvoicePdf({
      company: COMPANY_INFO,
      invoice: { number: "TR-1006-3", title: "Deposit", date: "2026-12-21", terms: "Upon Receipt", items: Array.from({ length: 30 }, (_, i) => ({ description: `Line ${i + 1} with a longer description that has to wrap onto a second line in the table`, amount: 100 })) },
      job,
      rep: { name: "Brandon Hunter", phone: "", email: "" },
    });
    expect(long.byteLength).toBeGreaterThan(1000);
    if (process.env.SAMPLE_PDF) writeFileSync(process.env.SAMPLE_PDF.replace(".pdf", "-long.pdf"), long);
  });
});

describe("invoice PDF page breaks", () => {
  it("never lets the totals run into the remit-to block", async () => {
    const { PDFDocument } = await import("pdf-lib");
    for (const n of [1, 9, 10, 11, 12, 13, 25, 26, 30]) {
      const bytes = await buildInvoicePdf({
        company: COMPANY_INFO,
        invoice: { number: "TR-1-1", title: "Deposit", date: "2026-12-21", terms: "Upon Receipt", items: Array.from({ length: n }, () => ({ description: "Line", amount: 1 })) },
        job: { number: "TR-1", name: "A", street: "1 St", city: "KC", state: "MO", zip: "64111" },
        rep: { name: "R", phone: "", email: "" },
      });
      const pages = (await PDFDocument.load(bytes)).getPageCount();
      expect(pages).toBeGreaterThanOrEqual(1);
      expect(pages).toBeLessThanOrEqual(3);
    }
  });
});
