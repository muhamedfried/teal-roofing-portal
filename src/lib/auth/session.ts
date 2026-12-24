import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { canAccess, isRole, LOGIN_PATH, homeFor, type Role } from "@/domain/roles";

export type CurrentUser = {
  id: string;
  email: string;
  fullName: string | null;
  role: Role | null;
};

/**
 * The one place the app reads "who is signed in". Verifies the session with
 * Supabase, then reads the role from the database (never from anything the
 * browser can set). Cached per request, so a layout and its page share one lookup.
 */
export const getCurrentUser = cache(async function getCurrentUser(): Promise<CurrentUser | null> {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const claims = claimsData?.claims;
  if (!claims?.sub) return null;

  const { data } = await supabase.rpc("my_portal").maybeSingle<{
    role: string | null;
    home: string;
    full_name: string | null;
  }>();

  return {
    id: claims.sub,
    email: typeof claims.email === "string" ? claims.email : "",
    fullName: data?.full_name ?? null,
    role: isRole(data?.role) ? data.role : null,
  };
});

/** Use at the top of a protected page. The proxy already guards it; this double-checks. */
export async function requireAccess(pathname: string): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect(`${LOGIN_PATH}?next=${encodeURIComponent(pathname)}`);
  if (!canAccess(pathname, user.role)) redirect(homeFor(user.role));
  return user;
}
