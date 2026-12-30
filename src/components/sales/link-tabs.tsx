"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Tabs on the public setter link. */
export function LinkTabs({ base }: { base: string }) {
  const path = usePathname();
  const tabs = [
    { href: base, label: "Add a lead", on: path === base },
    { href: `${base}/leaderboard`, label: "Leaderboard", on: path === `${base}/leaderboard` },
  ];
  return (
    <nav aria-label="Setter link" className="flex gap-1">
      {tabs.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          aria-current={t.on ? "page" : undefined}
          className={`-mb-px border-b-2 px-3 pb-2.5 pt-1 text-[14px] font-semibold focus-visible:rounded focus-visible:ring-2 focus-visible:ring-brand ${
            t.on ? "border-brand text-brand-ink" : "border-transparent text-muted hover:text-ink"
          }`}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
