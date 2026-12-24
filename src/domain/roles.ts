/**
 * Roles and portal routing. Pure functions, no framework code, so the proxy,
 * server code and tests all share one source of truth.
 * Mirrors public.portal_for_role() in the Supabase database.
 */

export const ROLES = ["owner", "manager", "closer", "ops", "setter", "admin"] as const;
export type Role = (typeof ROLES)[number];

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

export const PORTALS = {
  owner: { home: "/owner/overview", name: "Owner portal" },
  ops: { home: "/ops/pipeline", name: "Ops portal" },
  sales: { home: "/sales", name: "Sales portal" },
  admin: { home: "/admin/settings", name: "Admin settings" },
} as const;

export type PortalKey = keyof typeof PORTALS;

const PORTAL_FOR_ROLE: Record<Role, PortalKey> = {
  owner: "owner",
  manager: "ops",
  closer: "ops",
  ops: "ops",
  setter: "sales",
  admin: "admin",
};

export const NO_ACCESS_PATH = "/no-access";
export const LOGIN_PATH = "/login";

/** Where a person lands after sign-in. */
export function homeFor(role: Role | null | undefined): string {
  return role ? PORTALS[PORTAL_FOR_ROLE[role]].home : NO_ACCESS_PATH;
}

export function portalFor(role: Role): (typeof PORTALS)[PortalKey] {
  return PORTALS[PORTAL_FOR_ROLE[role]];
}

/**
 * Which roles may open which part of the app. Anything not listed here is
 * public (only /login and /no-access today) or falls back to "signed in".
 * Owners can also open the ops portal (All jobs reuses its screens).
 */
const ACCESS: { prefix: string; roles: readonly Role[] }[] = [
  { prefix: "/owner", roles: ["owner"] },
  { prefix: "/ops", roles: ["owner", "manager", "closer", "ops"] },
  { prefix: "/sales", roles: ["owner", "setter"] },
  { prefix: "/admin", roles: ["owner", "admin"] },
];

const PUBLIC_PATHS = [LOGIN_PATH, "/forgot-password"];

/**
 * Pages anyone can open, signed in or not, and that never redirect: the public setter link
 * (/s/<link key>). The page itself checks the link key against the database.
 */
const OPEN_PATHS = ["/s"];

export function isOpenPath(pathname: string): boolean {
  return OPEN_PATHS.some((p) => pathname.startsWith(p + "/"));
}

export function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(p + "/"));
}

function matches(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(prefix + "/");
}

/** True when this role may open this path. Unknown paths need only a role. */
export function canAccess(pathname: string, role: Role | null | undefined): boolean {
  if (isPublicPath(pathname)) return true;
  if (pathname === NO_ACCESS_PATH) return true;
  if (!role) return false;
  const rule = ACCESS.find((r) => matches(pathname, r.prefix));
  return rule ? rule.roles.includes(role) : true;
}

/** Only allow same-site relative paths in ?next= to avoid open redirects. */
export function safeNext(next: string | null | undefined): string | null {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return null;
  return next;
}
