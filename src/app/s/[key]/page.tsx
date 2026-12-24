import type { Metadata } from "next";
import Image from "next/image";
import { createClient } from "@/lib/supabase/server";
import { setterLinkNames } from "@/data/sales";
import { NewLeadForm } from "@/components/sales/new-lead-form";

// The public setter link: tealroofingportal.com/s/<link key>. No sign-in.
// Anyone with the link can add a lead; they pick their name from the setter list.
// The key is checked in the database (only its fingerprint is stored there).
export const metadata: Metadata = {
  title: "Add a lead · Teal Roofing",
  robots: { index: false, follow: false },
  // Don't pass this page's address (which holds the link key) to other sites.
  referrer: "no-referrer",
};

export default async function Page({ params }: PageProps<"/s/[key]">) {
  const { key } = await params;
  const setters = /^[0-9a-f]{32}$/.test(key) ? await setterLinkNames(await createClient(), key) : null;

  return (
    <div className="min-h-dvh bg-canvas">
      <header className="flex items-center justify-center gap-2.5 border-b border-line bg-surface px-4 py-3">
        <Image src="/brand/logo.png" alt="" width={32} height={32} className="rounded-lg" />
        <span className="text-[15px] font-bold">Teal Roofing</span>
      </header>
      <main className="px-4 pb-16 pt-8 sm:px-8 sm:pt-10">
        {setters ? (
          <NewLeadForm link={{ key, setters }} />
        ) : (
          <div className="mx-auto mt-10 flex max-w-[440px] flex-col items-center gap-3 rounded-2xl border border-line bg-surface px-6 py-10 text-center">
            <h1 className="text-[20px] font-bold">This link doesn&apos;t work anymore</h1>
            <p className="text-[14px] text-muted">Ask the office for the new setter link.</p>
          </div>
        )}
      </main>
    </div>
  );
}
