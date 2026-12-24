import type { Metadata } from "next";
import { requireAccess } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Library · Teal Roofing" };

/** Sales training videos. Empty for now: the videos come later. */
export default async function Page() {
  await requireAccess("/sales/library");
  return (
    <main className="flex flex-col gap-6 px-4 pb-16 pt-6 sm:px-8 sm:pt-8">
      <div className="flex flex-col gap-1">
        <h1 className="text-[26px] font-bold tracking-tight">Library</h1>
        <p className="text-[14px] text-muted">Sales videos to learn the pitch, the inspection and the follow-up.</p>
      </div>

      <section aria-label="Sales videos" className="relative overflow-hidden rounded-2xl border border-line bg-surface">
        {/* Faded placeholder tiles behind the message, so the page shows where videos will go. */}
        <div aria-hidden="true" className="grid grid-cols-1 gap-4 p-5 opacity-50 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className={`flex flex-col gap-2.5 ${i > 1 ? "max-sm:hidden" : ""} ${i > 3 ? "max-xl:hidden" : ""}`}>
              <div className="flex aspect-video items-center justify-center rounded-xl bg-[#EBEFEF]">
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white/80">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="#A3AFB1">
                    <path d="M8 5v14l11-7z" />
                  </svg>
                </span>
              </div>
              <div className="h-3.5 w-3/4 rounded bg-[#EBEFEF]" />
              <div className="h-3 w-1/3 rounded bg-[#F1F4F4]" />
            </div>
          ))}
        </div>
        <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-b from-white/40 via-white/85 to-white/40 p-6">
          <div className="flex max-w-[360px] flex-col items-center gap-3 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#E3F1F1] text-brand">
              <svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="5" width="18" height="14" rx="2" />
                <path d="m10 9 5 3-5 3z" />
              </svg>
            </span>
            <h2 className="text-[17px] font-semibold">No videos yet</h2>
            <p className="text-[14px] leading-relaxed text-muted">Sales training videos will show up here once they&apos;re added.</p>
          </div>
        </div>
      </section>
    </main>
  );
}
