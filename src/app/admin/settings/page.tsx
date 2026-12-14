import type { Metadata } from "next";
import { requireAccess } from "@/lib/auth/session";
import { PortalPlaceholder } from "@/components/portal-placeholder";

export const metadata: Metadata = { title: "Admin settings · Teal Roofing" };

export default async function Page() {
  const user = await requireAccess("/admin/settings");
  return (
    <PortalPlaceholder
      user={user}
      portal="Admin settings"
      description="Coming in a later phase: users, roles, alert timings and stage requirements."
    />
  );
}
