import { describe, expect, it } from "vitest";
import { fromGoogle, stateCode } from "@/lib/address-search";
import { formatUsPhone, isValidUsPhone, phoneDigits, toE164 } from "@/lib/us-phone";
import { validateLead } from "@/components/sales/new-lead-form";
import { dayFromKey, openDays, slotLabel } from "@/data/calendar";

describe("US phone formatting", () => {
  it("formats as the setter types", () => {
    expect(formatUsPhone("")).toBe("");
    expect(formatUsPhone("8")).toBe("(8");
    expect(formatUsPhone("816")).toBe("(816");
    expect(formatUsPhone("8165")).toBe("(816) 5");
    expect(formatUsPhone("816555")).toBe("(816) 555");
    expect(formatUsPhone("8165550")).toBe("(816) 555-0");
    expect(formatUsPhone("8165550142")).toBe("(816) 555-0142");
  });
  it("drops the country code, extra digits and anything that isn't a digit", () => {
    expect(formatUsPhone("+1 816-555-0142")).toBe("(816) 555-0142");
    expect(formatUsPhone("1 (816) 555.0142")).toBe("(816) 555-0142");
    expect(formatUsPhone("816555014299")).toBe("(816) 555-0142");
    expect(phoneDigits("(816) 555-0142")).toBe("8165550142");
  });
  it("re-formats cleanly when a digit is deleted", () => {
    expect(formatUsPhone("(816) 555-014")).toBe("(816) 555-014");
    expect(formatUsPhone("(816) 5")).toBe("(816) 5");
    expect(formatUsPhone("(816")).toBe("(816");
  });
  it("only accepts complete, real-looking numbers", () => {
    expect(isValidUsPhone("(816) 555-0142")).toBe(true);
    expect(isValidUsPhone("(816) 555-014")).toBe(false);
    expect(isValidUsPhone("(016) 555-0142")).toBe(false);
    expect(isValidUsPhone("(816) 155-0142")).toBe(false);
    expect(toE164("(816) 555-0142")).toBe("+18165550142");
    expect(toE164("555")).toBeNull();
  });
});

describe("address suggestions", () => {
  const c = (longText: string, shortText: string, ...types: string[]) => ({ longText, shortText, types });
  it("turns Google's address parts into street, city, state and ZIP", () => {
    expect(
      fromGoogle([
        c("10734", "10734", "street_number"),
        c("White Avenue", "White Ave", "route"),
        c("Kansas City", "Kansas City", "locality", "political"),
        c("Jackson County", "Jackson County", "administrative_area_level_2"),
        c("Missouri", "MO", "administrative_area_level_1"),
        c("United States", "US", "country"),
        c("64134", "64134", "postal_code"),
      ]),
    ).toEqual({ street: "10734 White Ave", city: "Kansas City", state: "MO", zip: "64134" });
  });
  it("keeps a unit number and falls back when there's no city", () => {
    expect(fromGoogle([c("6706", "6706", "street_number"), c("Northwest Lawson Lane", "NW Lawson Ln", "route"), c("13", "13", "subpremise"), c("Platte Township", "Platte Township", "administrative_area_level_3"), c("Missouri", "MO", "administrative_area_level_1"), c("64152-1234", "64152", "postal_code")])).toEqual({
      street: "6706 NW Lawson Ln #13",
      city: "Platte Township",
      state: "MO",
      zip: "64152",
    });
  });
  it("turns state names into codes", () => {
    expect(stateCode("Missouri")).toBe("MO");
    expect(stateCode("ks")).toBe("KS");
  });
});

describe("Add a lead form checks", () => {
  const ok = { firstName: "James", lastName: "Carter", phone: "(816) 555-0142", street: "1207 W 75th St", city: "Kansas City", state: "MO", zip: "64114", notes: "" };
  it("passes a complete lead, notes optional", () => {
    expect(validateLead(ok)).toEqual({});
  });
  it("names each missing or wrong field", () => {
    const e = validateLead({ ...ok, firstName: " ", phone: "(816) 555", state: "Missouri", zip: "641" });
    expect(Object.keys(e).sort()).toEqual(["firstName", "phone", "zip"]);
    expect(validateLead({ ...ok, state: "M" }).state).toBeDefined();
  });
});

describe("open times from the GHL calendar", () => {
  it("shows GHL's times as written (Kansas City time)", () => {
    expect(slotLabel("2026-12-28T09:30:00-06:00")).toBe("9:30 AM");
    expect(slotLabel("2026-12-28T13:00:00-06:00")).toBe("1:00 PM");
    expect(slotLabel("2026-12-28T00:15:00-06:00")).toBe("12:15 AM");
    expect(slotLabel("2026-12-28T12:00:00-06:00")).toBe("12:00 PM");
  });
  it("lists only days with open times, soonest first", () => {
    const days = openDays({ name: "Aiden Price", days: { "2026-12-30": ["2026-12-30T09:00:00-06:00"], "2026-12-28": ["2026-12-28T10:00:00-06:00"], "2026-12-29": [] } });
    expect(days.map((d) => d.key)).toEqual(["2026-12-28", "2026-12-30"]);
    expect(dayFromKey("2026-12-28")).toMatchObject({ weekday: "Mon", day: "28", month: "Dec", long: "Monday, December 28" });
  });
});

describe("saving the lead", () => {
  it("turns the chosen day and time into Kansas City wall-clock time", async () => {
    const { inspectionLocal } = await import("@/data/sales");
    expect(inspectionLocal("2026-12-29", "9:30 AM")).toBe("2026-12-29T09:30");
    expect(inspectionLocal("2026-12-29", "12:30 PM")).toBe("2026-12-29T12:30");
    expect(inspectionLocal("2026-12-29", "5:00 PM")).toBe("2026-12-29T17:00");
    expect(inspectionLocal("2026-12-29", "12:00 AM")).toBe("2026-12-29T00:00");
    expect(() => inspectionLocal("12/29", "9:30 AM")).toThrow();
  });
});

describe("My leads cards", () => {
  it("keep only what a setter needs, with the newest note", async () => {
    const { toSetterLead } = await import("@/data/sales");
    const l = toSetterLead({
      id: "1", lead_number: "TR-1171", name: "James Carter", phone: "(816) 555-0199", street: "1207 W 75th St", city: "Kansas City", state: "MO", zip: "64114",
      setter_status: "Inspection Scheduled", inspection_at: null, created_at: "2026-12-24T16:00:00Z",
      setter_notes: [{ text: "first", at: "2026-12-20T10:00:00Z" }, { text: " newest ", at: "2026-12-22T10:00:00Z" }, { text: "  ", at: "2026-12-23T10:00:00Z" }],
    });
    expect(l).toMatchObject({ number: "TR-1171", address: "1207 W 75th St, Kansas City, MO 64114", place: "1207 W 75th St, Kansas City", status: "Inspection Scheduled", note: "newest" });
    expect(toSetterLead({ id: "2", lead_number: "TR-1", name: "A", phone: null, street: null, city: null, state: null, zip: null, setter_status: "No Show", setter_notes: null, inspection_at: null, created_at: "" }).note).toBeNull();
  });
});

describe("My leads columns", () => {
  it("put every setter status in exactly one column", async () => {
    const { MY_LEADS_COLUMNS, SETTER_STATUSES, myLeadsColumnOf } = await import("@/config/statuses");
    const all = MY_LEADS_COLUMNS.flatMap((c) => [...c.statuses]);
    expect([...all].sort()).toEqual([...SETTER_STATUSES].sort());
    expect(myLeadsColumnOf("No Show")).toBe("Needs Reschedule");
    expect(myLeadsColumnOf("Inspection Set")).toBe("Inspection Scheduled");
    expect(myLeadsColumnOf("Inspection Ran")).toBe("Inspection Scheduled");
    expect(myLeadsColumnOf("No Damage Found")).toBe("No Damage");
  });
  it("moves a signed job that was cancelled or denied to the Cancelled column", async () => {
    const { myLeadsColumnOf } = await import("@/config/statuses");
    expect(myLeadsColumnOf("Contingency Signed", "Cancelled")).toBe("Cancelled");
    expect(myLeadsColumnOf("Contingency Signed", "Denied")).toBe("Cancelled");
    expect(myLeadsColumnOf("Contingency Signed", "Installed")).toBe("Contingency Signed");
    expect(myLeadsColumnOf("Contingency Signed", null)).toBe("Contingency Signed");
  });
});

describe("public setter link", () => {
  it("opens /s/<key> for anyone, without making other pages public", async () => {
    const { isOpenPath, isPublicPath } = await import("@/domain/roles");
    expect(isOpenPath("/s/4d56b00a17f0f12a6df2e573f2166713")).toBe(true);
    expect(isOpenPath("/s")).toBe(false);
    expect(isOpenPath("/sales")).toBe(false);
    expect(isOpenPath("/sales/leads")).toBe(false);
    expect(isPublicPath("/s/abc")).toBe(false);
  });
});

describe("status on My leads cards", () => {
  it("shows where the job is once signed, otherwise the exact setter status", async () => {
    const { cardStatus } = await import("@/components/sales/my-leads-board");
    expect(cardStatus({ status: "Contingency Signed", closerStatus: "Adjuster Met Waiting" })).toEqual({ label: "Adjuster Met Waiting", color: "#2563EB" });
    expect(cardStatus({ status: "No Show", closerStatus: null })).toEqual({ label: "No Show", color: "#C2410C" });
    expect(cardStatus({ status: "No Damage Found", closerStatus: null }).label).toBe("No Damage Found");
  });
});
