import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import {
  canAccess,
  homeFor,
  isOpenPath,
  isPublicPath,
  isRole,
  LOGIN_PATH,
  NO_ACCESS_PATH,
  type Role,
} from "@/domain/roles";

/**
 * Runs before every page. Three jobs:
 * 1. Keep the Supabase session fresh (refreshes the cookie when needed).
 * 2. Send signed-out people to /login.
 * 3. Send signed-in people to their own portal if they open one they can't use,
 *    e.g. a setter typing /ops/pipeline.
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
          Object.entries(headers ?? {}).forEach(([key, value]) => response.headers.set(key, value));
        },
      },
    },
  );

  // Verifies the token. Do not put code between createServerClient and this call.
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  const { pathname, search } = request.nextUrl;

  const redirectTo = (path: string) => {
    const url = request.nextUrl.clone();
    url.pathname = path;
    url.search = "";
    const res = NextResponse.redirect(url);
    // Keep any refreshed session cookies on the redirect.
    response.cookies.getAll().forEach((c) => res.cookies.set(c));
    return res;
  };

  if (isOpenPath(pathname)) return response;

  if (!claims?.sub) {
    if (isPublicPath(pathname)) return response;
    const url = request.nextUrl.clone();
    url.pathname = LOGIN_PATH;
    url.search = pathname === "/" ? "" : `?next=${encodeURIComponent(pathname + search)}`;
    return NextResponse.redirect(url);
  }

  // Role: from the token when the Custom Access Token hook is on, otherwise ask the database.
  let role: Role | null = isRole(claims.app_role) ? claims.app_role : null;
  if (!role) {
    const { data: portal } = await supabase.rpc("my_portal").maybeSingle<{ role: string | null }>();
    role = isRole(portal?.role) ? portal.role : null;
  }

  if (pathname === "/" || isPublicPath(pathname)) return redirectTo(homeFor(role));
  if (!role && pathname !== NO_ACCESS_PATH) return redirectTo(NO_ACCESS_PATH);
  if (!canAccess(pathname, role)) return redirectTo(homeFor(role));

  return response;
}

export const config = {
  // Everything except Next.js internals and static files.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|brand/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
