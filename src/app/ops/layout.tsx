import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { getCurrentUser } from "@/lib/auth/session";
import { canAccess, homeFor, LOGIN_PATH } from "@/domain/roles";
import { LeadsProvider, type Viewer } from "@/components/leads/leads-provider";
import { OpsShell } from "@/components/layout/ops-shell";
import { NotificationsProvider } from "@/components/notifications/notifications-provider";

/** Everything under /ops: owners, managers, closers and ops staff only. */
export default async function OpsLayout({ children }: { children: ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect(`${LOGIN_PATH}?next=/ops/pipeline`);
  if (!user.role || !canAccess("/ops", user.role)) redirect(homeFor(user.role));

  const viewer: Viewer = { id: user.id, name: user.fullName ?? "", email: user.email, role: user.role };

  return (
    <LeadsProvider viewer={viewer}>
      <NotificationsProvider>
        <OpsShell>{children}</OpsShell>
      </NotificationsProvider>
    </LeadsProvider>
  );
}
