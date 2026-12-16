import type { Metadata } from "next";
import { LeadProfile } from "@/components/lead/lead-profile";

export const metadata: Metadata = { title: "Lead · Teal Roofing" };

// Access is checked in app/ops/layout.tsx (and in src/proxy.ts before that).
export default async function LeadPage({ params }: PageProps<"/ops/leads/[number]">) {
  const { number } = await params;
  return <LeadProfile number={decodeURIComponent(number).toUpperCase()} />;
}
