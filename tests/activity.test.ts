import { describe, expect, it } from "vitest";
import { buildFeed, describeAction, handleOf, mentionedIds, mergeActivity, type Activity } from "@/data/activity";

const a = (over: Partial<Activity>): Activity => ({
  id: "x",
  leadId: "L",
  kind: "message",
  authorId: null,
  authorName: "Test Ops",
  body: "hi",
  meta: {},
  parentId: null,
  mentions: [],
  createdAt: "2026-12-17T10:00:00Z",
  ...over,
});

const closers = [
  { id: "aiden", name: "Aiden Price" },
  { id: "brandon", name: "Brandon Hunter" },
];

describe("mentions", () => {
  it("finds tagged closers by first name, any case", () => {
    expect(mentionedIds("@aiden can you call? cc @Brandon", closers)).toEqual(["aiden", "brandon"]);
  });
  it("ignores emails and unknown names", () => {
    expect(mentionedIds("send to office@aiden.com and @Moe", closers)).toEqual([]);
  });
  it("uses the first name as the handle", () => {
    expect(handleOf("Brandon Hunter")).toBe("Brandon");
  });
});

describe("feed", () => {
  it("puts newest first and replies under their message, oldest first", () => {
    const feed = buildFeed([
      a({ id: "m1", createdAt: "2026-12-17T10:00:00Z" }),
      a({ id: "r2", parentId: "m1", createdAt: "2026-12-17T12:00:00Z" }),
      a({ id: "r1", parentId: "m1", createdAt: "2026-12-17T11:00:00Z" }),
      a({ id: "s1", kind: "status", body: null, createdAt: "2026-12-17T13:00:00Z" }),
    ]);
    expect(feed.map((e) => e.item.id)).toEqual(["s1", "m1"]);
    expect(feed[1].replies.map((r) => r.id)).toEqual(["r1", "r2"]);
  });
  it("doesn't show a message twice when it arrives from the save and live", () => {
    expect(mergeActivity([a({ id: "m1" })], [a({ id: "m1" }), a({ id: "m2" })])).toHaveLength(2);
  });
});

describe("action lines", () => {
  const fmt = () => "Dec 17";
  it("status change", () => {
    expect(describeAction(a({ kind: "status", meta: { which: "closer", from: "Claim Filed", to: "On Hold" } }), fmt)).toEqual({
      text: "moved the job to On Hold",
      details: ["Was Claim Filed"],
    });
  });
  it("detail edits", () => {
    const r = describeAction(
      a({
        kind: "edit",
        meta: {
          changes: [
            { label: "Claim #", from: null, to: "CLM-1" },
            { label: "Carrier", from: "State Farm", to: "Allstate" },
            { label: "Inspection", from: null, to: "2026-12-20T15:00:00Z" },
          ],
        },
      }),
      fmt,
    );
    expect(r.text).toBe("changed Claim #, Carrier and Inspection");
    expect(r.details).toEqual(["Claim #: empty → CLM-1", "Carrier: State Farm → Allstate", "Inspection: empty → Dec 17"]);
  });
  it("files", () => {
    expect(describeAction(a({ kind: "file", meta: { action: "added", name: "scope.pdf", folder: "Estimates" } }), fmt).text).toBe(
      "added scope.pdf to Estimates",
    );
    expect(describeAction(a({ kind: "file", meta: { action: "removed", name: "old.jpg", folder: "Photos" } }), fmt).text).toBe("removed old.jpg from Photos");
  });
});

describe("GoHighLevel form lines", () => {
  const fmt = () => "";
  it("new lead", () => {
    expect(describeAction(a({ kind: "form", meta: { form: "setter", action: "created", filled: ["name", "phone", "zip"] } }), fmt)).toEqual({
      text: "created this lead from the setter form",
      details: ["Filled Name, Phone and ZIP"],
    });
  });
  it("update that filled fields, and one that filled nothing", () => {
    expect(describeAction(a({ kind: "form", meta: { form: "closer", action: "updated", filled: ["carrier", "claim_number"] } }), fmt).details).toEqual([
      "Filled Carrier and Claim #",
    ]);
    expect(describeAction(a({ kind: "form", meta: { form: "closer", action: "updated", filled: [] } }), fmt).details).toEqual([
      "Nothing new: every field already had a value",
    ]);
  });
});

describe("GoHighLevel bookings", () => {
  it("shows a booked inspection", () => {
    expect(
      describeAction(a({ kind: "form", meta: { form: "setter", action: "updated", appointment: true, filled: ["inspection_at"] } }), () => ""),
    ).toEqual({ text: "booked the inspection", details: ["Filled Inspection"] });
  });
  it("names form notes", () => {
    expect(describeAction(a({ kind: "form", meta: { form: "setter", action: "updated", filled: ["setter", "setter_notes"] } }), () => "").details).toEqual([
      "Filled Setter and Setter note",
    ]);
  });
});

describe("invoice lines in the feed", () => {
  it("names the invoice but never the amount", () => {
    const r = describeAction(a({ kind: "invoice", meta: { kind: "deposit", number: "TR-1023-1" } }), () => "");
    expect(r.text).toBe("made the deposit invoice TR-1023-1");
    expect(describeAction(a({ kind: "invoice", meta: { kind: "walkthrough", number: "TR-1023-3" } }), () => "").text).toBe("made the walkthrough invoice TR-1023-3");
    expect(JSON.stringify(r)).not.toMatch(/\$/);
  });
});
