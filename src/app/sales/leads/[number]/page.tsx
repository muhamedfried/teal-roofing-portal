import type { Metadata } from "next";
import { requireAccess } from "@/lib/auth/session";
import { LeadsProvider, type Viewer } from "@/components/leads/leads-provider";
import { NotificationsProvider } from "@/components/notifications/notifications-provider";
import { SetterLeadProfile } from "@/components/sales/setter-lead-profile";

export const metadata: Metadata = { title: "Lead · Teal Roofing" };

/** One of the setter's leads. The database only returns the setter's own leads (row-level security). */
export default async function Page({ params }: PageProps<"/sales/leads/[number]">) {
  const { number } = await params;
  const user = await requireAccess("/sales/leads");
  const viewer: Viewer = { id: user.id, name: user.fullName ?? "", email: user.email, role: user.role! };
  return (
    <LeadsProvider viewer={viewer}>
      <NotificationsProvider>
        <SetterLeadProfile number={decodeURIComponent(number).toUpperCase()} />
      </NotificationsProvider>
    </LeadsProvider>
  );
}
