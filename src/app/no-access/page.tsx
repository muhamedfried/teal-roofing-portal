import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { PortalPlaceholder } from "@/components/portal-placeholder";
import { homeFor } from "@/domain/roles";

export const metadata: Metadata = { title: "No access yet · Teal Roofing" };

export default async function NoAccessPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role) redirect(homeFor(user.role));
  return (
    <PortalPlaceholder
      user={user}
      portal="No access yet"
      description="Your account works, but an owner hasn't given it a role yet. Ask an owner to set your role, then sign in again."
    />
  );
}
