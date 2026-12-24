import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { getCurrentUser } from "@/lib/auth/session";
import { canAccess, homeFor, LOGIN_PATH } from "@/domain/roles";
import { SalesShell } from "@/components/layout/sales-shell";

/** Everything under /sales: setters (and owners). */
export default async function SalesLayout({ children }: { children: ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect(`${LOGIN_PATH}?next=/sales`);
  if (!user.role || !canAccess("/sales", user.role)) redirect(homeFor(user.role));
  return <SalesShell viewer={{ name: user.fullName ?? "", email: user.email, role: user.role }}>{children}</SalesShell>;
}
