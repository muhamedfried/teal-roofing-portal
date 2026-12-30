/**
 * The team motto, shown on every page of the ops and setter portals: at the bottom of the sidebar,
 * and as a thin line under the top bar on screens where the sidebar is hidden. Change the words here.
 */
export const MOTTO = "Stay in your lane. You have one job, so do it well.";

/** Above the signed-in person at the bottom of the sidebar. */
export function SidebarMotto() {
  return (
    <figure className="mt-auto rounded-xl border border-[#23363A] bg-[#13262A] px-3.5 py-3">
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="#14A3A3">
        <path d="M7.2 17.5c-1.9 0-3.2-1.5-3.2-3.6 0-3.3 2.3-6.4 5.6-7.9l.8 1.3c-1.9 1-3.1 2.4-3.4 4 .3-.1.6-.1.9-.1 1.7 0 3 1.3 3 3.1 0 1.9-1.6 3.2-3.7 3.2zm9.4 0c-1.9 0-3.2-1.5-3.2-3.6 0-3.3 2.3-6.4 5.6-7.9l.8 1.3c-1.9 1-3.1 2.4-3.4 4 .3-.1.6-.1.9-.1 1.7 0 3 1.3 3 3.1 0 1.9-1.6 3.2-3.7 3.2z" />
      </svg>
      <blockquote className="mt-1.5 text-[13px] font-semibold leading-snug text-white">{MOTTO}</blockquote>
    </figure>
  );
}

/** Under the phone/tablet top bar, where the sidebar is hidden. `hideAt` matches the shell's breakpoint. */
export function BarMotto({ hideAt }: { hideAt: "lg" | "xl" }) {
  return (
    <p className={`border-b border-[#23363A] bg-[#13262A] px-4 py-1.5 text-center text-[12px] font-semibold text-[#DCE4E4] ${hideAt === "lg" ? "lg:hidden" : "xl:hidden"}`}>
      {MOTTO}
    </p>
  );
}
