"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { signOut } from "@/app/login/actions";
import { clearMyLeadsCache } from "@/components/sales/my-leads-cache";
import { BarMotto, SidebarMotto } from "@/components/layout/motto";

export type SalesViewer = { name: string; email: string; role: string };

function initialsOf(nameOrEmail: string) {
  return nameOrEmail
    .split(/[\s@.+]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase())
    .join("");
}

/** The setter portal's frame: the same dark sidebar as the ops portal, with the setter's own menu. */
export function SalesShell({ viewer, children }: { viewer: SalesViewer; children: ReactNode }) {
  const pathname = usePathname();
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;

  return (
    <div className="flex min-h-dvh bg-canvas">
      <Sidebar viewer={viewer} className="sticky top-0 hidden h-dvh overflow-y-auto lg:flex" />
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button type="button" aria-label="Close menu" onClick={() => setOpenOn(null)} className="absolute inset-0 bg-ink/40" />
          <Sidebar viewer={viewer} className="animate-drawer-in relative flex h-full" onClose={() => setOpenOn(null)} />
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center gap-3 border-b border-line bg-ink px-4 py-2.5 text-white lg:hidden">
          <button
            type="button"
            onClick={() => setOpenOn(pathname)}
            aria-label="Open menu"
            className="flex h-11 w-11 items-center justify-center rounded-lg hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-brand-bright"
          >
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
          <span className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-lg bg-white">
            <Image src="/brand/logo.png" alt="" width={34} height={34} />
          </span>
          <span className="font-bold">Teal Roofing</span>
        </div>
        <BarMotto hideAt="lg" />
        {children}
      </div>
    </div>
  );
}

function Sidebar({ viewer, className = "", onClose }: { viewer: SalesViewer; className?: string; onClose?: () => void }) {
  const pathname = usePathname();
  return (
    <aside className={`w-[240px] flex-none flex-col gap-6 bg-ink px-3.5 py-5 text-[#DCE4E4] ${className}`}>
      <div className="flex items-center gap-2.5 px-1.5">
        <span className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-[10px] bg-white">
          <Image src="/brand/logo.png" alt="Teal Roofing" width={42} height={42} />
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="text-[15px] font-bold text-white">Teal Roofing</span>
          <span className="text-xs text-[#8FA3A5]">Setter</span>
        </div>
        {onClose && (
          <button type="button" onClick={onClose} aria-label="Close menu" className="flex h-11 w-11 items-center justify-center rounded-lg text-[#8FA3A5] hover:bg-white/10">
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        )}
      </div>

      <nav aria-label="Main" className="flex flex-col gap-0.5">
        <span className="px-2.5 pb-1.5 pt-2 text-[11px] font-semibold uppercase tracking-[.06em] text-[#8FA3A5]">Leads</span>
        <Link
          href="/sales"
          aria-current={pathname === "/sales" ? "page" : undefined}
          className={`flex min-h-11 items-center gap-2.5 rounded-lg px-2.5 focus-visible:ring-2 focus-visible:ring-brand-bright ${
            pathname === "/sales" ? "bg-[#1F3033] font-semibold text-white" : "text-[#DCE4E4] hover:bg-[#1C2A2D]"
          }`}
        >
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={pathname === "/sales" ? "text-brand-bright" : ""}>
            <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
          </svg>
          <span className="flex-1">KPIs</span>
        </Link>
        <Link
          href="/sales/add"
          aria-current={pathname === "/sales/add" ? "page" : undefined}
          className={`flex min-h-11 items-center gap-2.5 rounded-lg px-2.5 focus-visible:ring-2 focus-visible:ring-brand-bright ${
            pathname === "/sales/add" ? "bg-[#1F3033] font-semibold text-white" : "text-[#DCE4E4] hover:bg-[#1C2A2D]"
          }`}
        >
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className={pathname === "/sales/add" ? "text-brand-bright" : ""}>
            <path d="M12 5v14M5 12h14" />
          </svg>
          <span className="flex-1">Add a lead</span>
        </Link>
        <Link
          href="/sales/leads"
          aria-current={pathname.startsWith("/sales/leads") ? "page" : undefined}
          className={`flex min-h-11 items-center gap-2.5 rounded-lg px-2.5 focus-visible:ring-2 focus-visible:ring-brand-bright ${
            pathname.startsWith("/sales/leads") ? "bg-[#1F3033] font-semibold text-white" : "text-[#DCE4E4] hover:bg-[#1C2A2D]"
          }`}
        >
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className={pathname.startsWith("/sales/leads") ? "text-brand-bright" : ""}>
            <rect x="3" y="4" width="5" height="16" rx="1.5" />
            <rect x="10" y="4" width="5" height="10" rx="1.5" />
            <rect x="17" y="4" width="4" height="13" rx="1.5" />
          </svg>
          <span className="flex-1">My leads</span>
        </Link>
        <span className="px-2.5 pb-1.5 pt-5 text-[11px] font-semibold uppercase tracking-[.06em] text-[#8FA3A5]">Training</span>
        <Link
          href="/sales/library"
          aria-current={pathname === "/sales/library" ? "page" : undefined}
          className={`flex min-h-11 items-center gap-2.5 rounded-lg px-2.5 focus-visible:ring-2 focus-visible:ring-brand-bright ${
            pathname === "/sales/library" ? "bg-[#1F3033] font-semibold text-white" : "text-[#DCE4E4] hover:bg-[#1C2A2D]"
          }`}
        >
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={pathname === "/sales/library" ? "text-brand-bright" : ""}>
            <rect x="3" y="5" width="18" height="14" rx="2" />
            <path d="m10 9 5 3-5 3z" />
          </svg>
          <span className="flex-1">Library</span>
        </Link>
      </nav>

      <SidebarMotto />

      <div className="-mt-2 flex items-center gap-2.5 border-t border-[#23363A] px-2 pt-3">
        <span className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-brand text-[13px] font-semibold text-white">{initialsOf(viewer.name || viewer.email)}</span>
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-[13px] font-semibold text-white" title={viewer.email}>
            {viewer.name || viewer.email}
          </span>
          <span className="text-xs capitalize text-[#8FA3A5]">{viewer.role}</span>
        </div>
        <form action={signOut} onSubmit={clearMyLeadsCache}>
          <button
            type="submit"
            aria-label="Sign out"
            title="Sign out"
            className="flex h-11 w-11 items-center justify-center rounded-lg text-[#8FA3A5] hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-brand-bright"
          >
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
            </svg>
          </button>
        </form>
      </div>
    </aside>
  );
}
