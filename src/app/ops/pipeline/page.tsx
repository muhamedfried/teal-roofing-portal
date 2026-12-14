import type { Metadata } from "next";
import { requireAccess } from "@/lib/auth/session";
import { PortalPlaceholder } from "@/components/portal-placeholder";

export const metadata: Metadata = { title: "Ops portal · Teal Roofing" };

export default async function Page() {
  const user = await requireAccess("/ops/pipeline");
  return (
    <PortalPlaceholder
      user={user}
      portal="Ops portal"
      description="The pipeline board, lead profiles, files and follow-ups will live here."
    />
  );
}
