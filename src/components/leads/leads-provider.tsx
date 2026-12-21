"use client";

import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { CloserStatus } from "@/config/statuses";
import { leadsApi, type LeadsApi } from "@/data/leads";
import type { Lead } from "@/domain/types";
import type { Role } from "@/domain/roles";
import { createClient } from "@/lib/supabase/client";

export type Viewer = { id: string; name: string; email: string; role: Role };

type Toast = { id: number; title: string; body?: string; tone: "default" | "error"; undo?: () => void };

type LeadsContextValue = {
  viewer: Viewer;
  api: LeadsApi;
  leads: Lead[];
  loading: boolean;
  loadError: boolean;
  now: Date;
  /** Puts a changed lead (from the lead profile) into the list too. */
  replaceLead: (lead: Lead) => void;
  /** Moves a lead to any closer status. Updates the screen at once; Undo puts it back. */
  moveLead: (id: string, to: CloserStatus) => void;
  notify: (t: Omit<Toast, "id">) => void;
  retry: () => void;
};

const LeadsContext = createContext<LeadsContextValue | null>(null);

export function useLeads(): LeadsContextValue {
  const v = use(LeadsContext);
  if (!v) throw new Error("useLeads must be used inside <LeadsProvider>");
  return v;
}

const TOAST_MS = 6000;

export function LeadsProvider({ viewer, children }: { viewer: Viewer; children: ReactNode }) {
  const [api] = useState<LeadsApi>(() => leadsApi(createClient()));
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const [now, setNow] = useState(() => new Date());
  const leadsRef = useRef(leads);
  useEffect(() => {
    leadsRef.current = leads;
  }, [leads]);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fetchAll = useCallback(
    () =>
      api.list().then(
        (list) => {
          leadsRef.current = list;
          setLeads(list);
          setLoadError(false);
          setLoading(false);
        },
        () => {
          setLoadError(true);
          setLoading(false);
        },
      ),
    [api],
  );

  const retry = useCallback(() => {
    setLoading(true);
    setLoadError(false);
    void fetchAll();
  }, [fetchAll]);

  useEffect(() => {
    const first = setTimeout(() => void fetchAll(), 0);
    const tick = setInterval(() => setNow(new Date()), 60_000); // keeps "days in status" honest
    return () => {
      clearTimeout(first);
      clearInterval(tick);
    };
  }, [fetchAll]);

  const notify = useCallback((t: Omit<Toast, "id">) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast({ ...t, id: Date.now() });
    toastTimer.current = setTimeout(() => setToast(null), TOAST_MS);
  }, []);

  const replaceLead = useCallback((lead: Lead) => {
    setLeads((list) => (list.some((l) => l.id === lead.id) ? list.map((l) => (l.id === lead.id ? lead : l)) : [lead, ...list]));
  }, []);

  const moveLead = useCallback(
    (id: string, to: CloserStatus) => {
      const before = leadsRef.current.find((l) => l.id === id);
      if (!before || before.closerStatus === to) return;
      const at = new Date().toISOString();
      setLeads((list) => list.map((l) => (l.id === id ? { ...l, closerStatus: to, closerStatusChangedAt: at, updatedAt: at } : l)));

      const save = (status: CloserStatus | null) => api.update(id, { closerStatus: status });
      const undo = () => {
        setLeads((list) => list.map((l) => (l.id === id ? before : l)));
        notify({ tone: "default", title: "Move undone", body: `${before.name} is back in ${before.closerStatus ?? "the setter list"}.` });
        save(before.closerStatus).then(replaceLead, () => notify({ tone: "error", title: "Couldn't undo", body: "Refresh the page to see the latest." }));
      };
      notify({ tone: "default", title: `${before.name} moved to ${to}`, undo });

      save(to).then(replaceLead, (e: unknown) => {
        setLeads((list) => list.map((l) => (l.id === id ? before : l)));
        const reason = e && typeof e === "object" && "message" in e ? String((e as { message: unknown }).message) : "";
        // The database explains rules it enforces (like the invoice lock); show that instead of "try again".
        const rule = /invoice/i.test(reason) ? reason : null;
        notify({
          tone: "error",
          title: rule ? "Not yet" : "That move didn't save",
          body: rule ? `${rule} ${before.name} stays in ${before.closerStatus}.` : `${before.name} is back in ${before.closerStatus ?? "the setter list"}. Try again.`,
        });
      });
    },
    [api, notify, replaceLead],
  );

  const value = useMemo<LeadsContextValue>(
    () => ({ viewer, api, leads, loading, loadError, now, replaceLead, moveLead, notify, retry }),
    [viewer, api, leads, loading, loadError, now, replaceLead, moveLead, notify, retry],
  );

  return (
    <LeadsContext value={value}>
      {children}
      <ToastView toast={toast} onClose={() => setToast(null)} />
    </LeadsContext>
  );
}

function ToastView({ toast, onClose }: { toast: Toast | null; onClose: () => void }) {
  return (
    <div aria-live="polite" role="status" className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex justify-end sm:inset-x-auto sm:right-6 sm:bottom-6">
      {toast && (
        <div key={toast.id} className="animate-toast-in pointer-events-auto flex w-full max-w-[400px] items-start gap-3.5 rounded-xl bg-ink px-4 py-3.5 text-white shadow-[0_10px_30px_rgba(15,26,28,.25)]">
          {toast.tone === "error" && (
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#FF9C8A" strokeWidth="2" strokeLinecap="round" className="mt-0.5 flex-none">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 8v5M12 16h.01" />
            </svg>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">{toast.title}</p>
            {toast.body && <p className="mt-0.5 text-xs leading-relaxed text-[#B8C8CA]">{toast.body}</p>}
          </div>
          {toast.undo && (
            <button type="button" onClick={() => toast.undo?.()} className="h-8 rounded-md px-2 text-[13px] font-bold text-brand-bright hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-brand-bright">
              Undo
            </button>
          )}
          <button type="button" onClick={onClose} aria-label="Dismiss" className="-mr-1 flex h-8 w-8 items-center justify-center rounded-md text-[#8FA3A5] hover:bg-white/10 hover:text-white">
            <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>
      )}
    </div>
  );
}
