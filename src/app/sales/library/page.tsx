import type { Metadata } from "next";
import { requireAccess } from "@/lib/auth/session";
import { LIBRARY_VIDEOS } from "@/config/library";

export const metadata: Metadata = { title: "Library · Teal Roofing" };

/** Sales training videos. Two placeholders for now (src/config/library.ts). */
export default async function Page() {
  await requireAccess("/sales/library");
  return (
    <main className="flex flex-col gap-6 px-4 pb-16 pt-6 sm:px-8 sm:pt-8">
      <div className="flex flex-col gap-1">
        <h1 className="text-[26px] font-bold tracking-tight">Library</h1>
        <p className="text-[14px] text-muted">Sales videos to learn the pitch, the inspection and the follow-up.</p>
      </div>

      <ul aria-label="Sales videos" className="grid max-w-[1100px] grid-cols-1 gap-5 md:grid-cols-2">
        {LIBRARY_VIDEOS.map((v, i) => (
          <li
            key={v.title}
            style={{ animationDelay: `${i * 70}ms` }}
            className="motion-safe:animate-step-in flex flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-[0_1px_2px_rgba(15,26,28,.04)]"
          >
            {v.url ? (
              <a href={v.url} target="_blank" rel="noreferrer" className="group relative block aspect-video bg-[#0F1A1C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">
                <Thumb playable />
              </a>
            ) : (
              <div className="relative aspect-video" aria-hidden="true">
                <Thumb />
              </div>
            )}
            <div className="flex items-start gap-3 px-5 py-4">
              <span className="mt-0.5 flex h-8 w-8 flex-none items-center justify-center rounded-lg bg-[#EEF6F6] text-[13px] font-bold text-brand-ink">{i + 1}</span>
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <h2 className="text-[16px] font-semibold">{v.title}</h2>
                <p className="text-[13px] text-muted">{v.description}</p>
              </div>
              {!v.url && <span className="flex-none rounded-full bg-[#FFF6E8] px-2.5 py-1 text-[11px] font-semibold text-[#8A5200]">Coming soon</span>}
            </div>
          </li>
        ))}
      </ul>
    </main>
  );
}

/** The 16:9 video area: a dark teal panel with a play button (dimmed until the video exists). */
function Thumb({ playable = false }: { playable?: boolean }) {
  return (
    <span className="absolute inset-0 flex items-center justify-center overflow-hidden bg-[radial-gradient(120%_90%_at_30%_20%,#1D4D4F_0%,#12292B_55%,#0F1A1C_100%)]">
      <span aria-hidden="true" className="absolute inset-0 opacity-[.07] [background-image:radial-gradient(#fff_1px,transparent_1px)] [background-size:14px_14px]" />
      <span
        className={`relative flex h-16 w-16 items-center justify-center rounded-full ${
          playable ? "bg-brand text-white shadow-[0_8px_24px_rgba(11,127,128,.45)] transition-transform duration-150 group-hover:scale-105" : "bg-white/12 text-white/70 ring-1 ring-white/20"
        }`}
      >
        <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="currentColor" className="ml-1">
          <path d="M8 5v14l11-7z" />
        </svg>
      </span>
      {!playable && <span className="absolute bottom-3 left-4 text-[12px] font-semibold text-white/60">Video coming soon</span>}
    </span>
  );
}
