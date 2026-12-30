"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { signOut } from "@/app/login/actions";
import { useLeads } from "@/components/leads/leads-provider";
import { isActive } from "@/config/statuses";
import { alertsFor } from "@/domain/rules/alerts";
import { BarMotto, SidebarMotto } from "@/components/layout/motto";
import { useCanTask, useOverdueTaskCount } from "@/components/tasks/use-tasks";

const ROLE_LABEL: Record<string, string> = {
  owner: "Owner",
  manager: "Manager",
  closer: "Closer",
  ops: "Operations",
  setter: "Setter",
  admin: "Admin",
};

function initialsOf(nameOrEmail: string) {
  return nameOrEmail
    .split(/[\s@.+]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase())
    .join("");
}

export function OpsShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  // The menu belongs to the page it was opened on, so navigating closes it.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const setOpen = (v: boolean) => setOpenOn(v ? pathname : null);

  return (
    <div className="flex min-h-dvh bg-canvas">
      <Sidebar className="sticky top-0 hidden h-dvh overflow-y-auto xl:flex" />
      {open && (
        <div className="fixed inset-0 z-40 xl:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button type="button" aria-label="Close menu" onClick={() => setOpen(false)} className="absolute inset-0 bg-ink/40" />
          <Sidebar className="animate-drawer-in relative flex h-full" onClose={() => setOpen(false)} />
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center gap-3 border-b border-line bg-ink px-4 py-2.5 text-white xl:hidden">
          <button
            type="button"
            onClick={() => setOpen(true)}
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
        <BarMotto hideAt="xl" />
        {children}
      </div>
    </div>
  );
}

function Sidebar({ className = "", onClose }: { className?: string; onClose?: () => void }) {
  const { viewer, leads, now, loading } = useLeads();
  const pathname = usePathname();
  const alertCount = loading ? null : alertsFor(leads, now).length;
  const openJobs = leads.filter((l) => isActive(l.closerStatus)).length;
  const isOwner = viewer.role === "owner";
  const canTask = useCanTask();
  const overdueTasks = useOverdueTaskCount(pathname);

  return (
    <aside className={`w-[240px] flex-none flex-col gap-6 bg-ink px-3.5 py-5 text-[#DCE4E4] ${className}`}>
      <div className="flex items-center gap-2.5 px-1.5">
        <span className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-[10px] bg-white">
          <Image src="/brand/logo.png" alt="Teal Roofing" width={42} height={42} />
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="text-[15px] font-bold text-white">Teal Roofing</span>
          <span className="text-xs text-[#8FA3A5]">Operations</span>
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
        <SectionLabel>Workflow</SectionLabel>
        <NavLink href="/ops/pipeline" active={pathname.startsWith("/ops/pipeline") || pathname.startsWith("/ops/leads")} icon={<IconBoard />} badge={loading ? null : String(openJobs)}>
          Pipeline
        </NavLink>
        {canTask && (
          <NavLink href="/ops/tasks" active={pathname.startsWith("/ops/tasks")} icon={<IconTasks />} badge={overdueTasks ? String(overdueTasks) : null} badgeTone="danger">
            Tasks
          </NavLink>
        )}
        <NavSoon icon={<IconCalendar />}>Calendar</NavSoon>
        <NavLink
          href="/ops/pipeline?view=overdue#needs-attention"
          active={false}
          icon={<IconAlert />}
          badge={alertCount ? String(alertCount) : null}
          badgeTone="danger"
        >
          Follow-ups
        </NavLink>

        <SectionLabel className="pt-5">{isOwner ? "Portals" : "Other portals"}</SectionLabel>
        {isOwner && (
          <NavLink href="/owner/overview" active={false} icon={<IconChart />}>
            Owner portal
          </NavLink>
        )}
        <NavSoon icon={<IconUsers />}>Sales (setters)</NavSoon>
        <NavSoon icon={<IconGear />}>Admin settings</NavSoon>
      </nav>

      <SidebarMotto />

      <div className="-mt-2 flex items-center gap-2.5 border-t border-[#23363A] px-2 pt-3">
        <span className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-brand text-[13px] font-semibold text-white">
          {initialsOf(viewer.name || viewer.email)}
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-[13px] font-semibold text-white" title={viewer.email}>
            {viewer.name || viewer.email}
          </span>
          <span className="text-xs text-[#8FA3A5]">{ROLE_LABEL[viewer.role]}</span>
        </div>
        <form action={signOut}>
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

function SectionLabel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <span className={`px-2.5 pb-1.5 pt-2 text-[11px] font-semibold uppercase tracking-[.06em] text-[#8FA3A5] ${className}`}>{children}</span>;
}

function NavLink({
  href,
  active,
  icon,
  badge,
  badgeTone = "brand",
  children,
}: {
  href: string;
  active: boolean;
  icon: ReactNode;
  badge?: string | null;
  badgeTone?: "brand" | "danger";
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`flex min-h-11 items-center gap-2.5 rounded-lg px-2.5 transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-brand-bright ${
        active ? "bg-[#1F3033] font-semibold text-white" : "text-[#DCE4E4] hover:bg-[#1C2A2D]"
      }`}
    >
      <span className={active ? "text-brand-bright" : ""}>{icon}</span>
      <span className="flex-1">{children}</span>
      {badge && (
        <span
          className={`rounded-full px-2 py-px text-xs tabular-nums ${badgeTone === "danger" ? "bg-[#7A2E1F] text-[#FFE3DC]" : "bg-brand text-white"}`}
        >
          {badge}
        </span>
      )}
    </Link>
  );
}

function NavSoon({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <span aria-disabled="true" className="flex min-h-11 cursor-default items-center gap-2.5 rounded-lg px-2.5 text-[#8FA3A5]">
      {icon}
      <span className="flex-1">{children}</span>
      <span className="text-[11px]">Soon</span>
    </span>
  );
}

const iconProps = { "aria-hidden": true, width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const };
function IconBoard() {
  return (
    <svg {...iconProps}>
      <rect x="3" y="4" width="5" height="16" rx="1.5" />
      <rect x="10" y="4" width="5" height="10" rx="1.5" />
      <rect x="17" y="4" width="4" height="13" rx="1.5" />
    </svg>
  );
}
function IconCalendar() {
  return (
    <svg {...iconProps}>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 10h18M8 3v4M16 3v4" />
    </svg>
  );
}
function IconAlert() {
  return (
    <svg {...iconProps}>
      <path d="M12 9v4M12 17h.01" />
      <path d="M10.3 3.9 2.4 17.5A2 2 0 0 0 4.1 20.5h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
    </svg>
  );
}
function IconChart() {
  return (
    <svg {...iconProps}>
      <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
    </svg>
  );
}
function IconUsers() {
  return (
    <svg {...iconProps}>
      <circle cx="9" cy="8" r="4" />
      <path d="M2 21c0-4 3-6 7-6s7 2 7 6M17 11h5M19.5 8.5v5" />
    </svg>
  );
}
function IconGear() {
  return (
    <svg {...iconProps}>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3 14.6a2 2 0 1 1 0-4 1.7 1.7 0 0 0 1.6-1.6l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 10 4.6V4a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1A1.7 1.7 0 0 0 21 10a2 2 0 1 1 0 4 1.7 1.7 0 0 0-1.6 1z" />
    </svg>
  );
}

function IconTasks() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="18" height="18" rx="3" />
      <path d="m8 12 3 3 5-6" />
    </svg>
  );
}
