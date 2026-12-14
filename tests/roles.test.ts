import { describe, expect, it } from "vitest";
import { canAccess, homeFor, isRole, safeNext } from "../src/domain/roles";

describe("homeFor", () => {
  it("sends each role to its portal", () => {
    expect(homeFor("owner")).toBe("/owner/overview");
    expect(homeFor("manager")).toBe("/ops/pipeline");
    expect(homeFor("closer")).toBe("/ops/pipeline");
    expect(homeFor("ops")).toBe("/ops/pipeline");
    expect(homeFor("setter")).toBe("/sales");
    expect(homeFor("admin")).toBe("/admin/settings");
  });
  it("sends people with no role to /no-access", () => {
    expect(homeFor(null)).toBe("/no-access");
  });
});

describe("canAccess", () => {
  it("keeps setters out of operations and owner pages", () => {
    expect(canAccess("/ops/pipeline", "setter")).toBe(false);
    expect(canAccess("/ops/jobs/TR-1047", "setter")).toBe(false);
    expect(canAccess("/owner/overview", "setter")).toBe(false);
    expect(canAccess("/sales", "setter")).toBe(true);
  });
  it("keeps closers, ops and managers out of the owner portal", () => {
    for (const r of ["closer", "ops", "manager"] as const) {
      expect(canAccess("/owner/overview", r)).toBe(false);
      expect(canAccess("/ops/pipeline", r)).toBe(true);
    }
  });
  it("lets owners open every portal", () => {
    for (const p of ["/owner/overview", "/ops/pipeline", "/sales", "/admin/settings"]) {
      expect(canAccess(p, "owner")).toBe(true);
    }
  });
  it("does not treat look-alike paths as a match", () => {
    expect(canAccess("/ownership", "closer")).toBe(true); // not under /owner
    expect(canAccess("/owner-x", "setter")).toBe(true);
  });
  it("blocks everything but public pages without a role", () => {
    expect(canAccess("/ops/pipeline", null)).toBe(false);
    expect(canAccess("/login", null)).toBe(true);
    expect(canAccess("/no-access", null)).toBe(true);
  });
});

describe("safeNext", () => {
  it("only allows same-site paths", () => {
    expect(safeNext("/ops/pipeline")).toBe("/ops/pipeline");
    expect(safeNext("https://evil.example")).toBeNull();
    expect(safeNext("//evil.example")).toBeNull();
    expect(safeNext("/\\evil.example")).toBeNull();
    expect(safeNext("")).toBeNull();
  });
});

describe("isRole", () => {
  it("rejects anything that is not a known role", () => {
    expect(isRole("owner")).toBe(true);
    expect(isRole("superadmin")).toBe(false);
    expect(isRole(undefined)).toBe(false);
  });
});
