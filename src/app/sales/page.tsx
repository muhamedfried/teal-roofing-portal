import type { Metadata } from "next";
import { requireAccess } from "@/lib/auth/session";
import { KpiHome } from "@/components/sales/kpi-home";

export const metadata: Metadata = { title: "KPIs · Teal Roofing" };

/** The setter portal's home page: the setter's KPIs and the leaderboard. */
export default async function Page() {
  await requireAccess("/sales");
  return (
    <main className="px-4 pb-16 pt-6 sm:px-8 sm:pt-8">
      <KpiHome />
    </main>
  );
}
