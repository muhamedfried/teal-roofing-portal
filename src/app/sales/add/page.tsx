import type { Metadata } from "next";
import { requireAccess } from "@/lib/auth/session";
import { NewLeadForm } from "@/components/sales/new-lead-form";

export const metadata: Metadata = { title: "Add a lead · Teal Roofing" };

export default async function Page() {
  const user = await requireAccess("/sales/add");
  return (
    <main className="px-4 pb-16 pt-8 sm:px-8 sm:pt-12">
      <NewLeadForm setterName={user.fullName || user.email} />
    </main>
  );
}
