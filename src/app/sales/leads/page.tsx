import type { Metadata } from "next";
import { requireAccess } from "@/lib/auth/session";
import { MyLeadsBoard } from "@/components/sales/my-leads-board";

export const metadata: Metadata = { title: "My leads · Teal Roofing" };

export default async function Page() {
  const user = await requireAccess("/sales/leads");
  return (
    <main className="px-4 pt-6 sm:px-8 sm:pt-8">
      <MyLeadsBoard userId={user.id} />
    </main>
  );
}
