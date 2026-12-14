import type { Metadata } from "next";
import { requireAccess } from "@/lib/auth/session";
import { PortalPlaceholder } from "@/components/portal-placeholder";

export const metadata: Metadata = { title: "Sales portal · Teal Roofing" };

export default async function Page() {
  const user = await requireAccess("/sales");
  return (
    <PortalPlaceholder
      user={user}
      portal="Sales portal"
      description="Coming in a later phase: leads, inspections and hand-offs to operations."
    />
  );
}
