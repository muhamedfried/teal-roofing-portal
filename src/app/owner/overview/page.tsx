import type { Metadata } from "next";
import { requireAccess } from "@/lib/auth/session";
import { PortalPlaceholder } from "@/components/portal-placeholder";

export const metadata: Metadata = { title: "Owner portal · Teal Roofing" };

export default async function Page() {
  const user = await requireAccess("/owner/overview");
  return (
    <PortalPlaceholder
      user={user}
      portal="Owner portal"
      description="Company-wide jobs, money and team performance will live here."
    />
  );
}
