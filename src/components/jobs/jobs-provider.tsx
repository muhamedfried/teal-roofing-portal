"use client";

import { lowerFirst } from "@/lib/format";
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createSupabaseJobsRepository } from "@/data/supabase/jobs-repository";
import type { JobsRepository } from "@/data/repositories/jobs";
import { checkMove } from "@/domain/rules/gating";
import { stageOf } from "@/config/workflow";
import type { Appointment, Job, Person, StageKey } from "@/domain/types";
import type { Role } from "@/domain/roles";

export type Viewer = { id: string; name: string; email: string; role: Role; canSeeMoney: boolean; personId: string | null };

type Toast = { id: number; title: string; body?: string; tone: "default" | "locked" | "error"; undo?: () => void };

type JobsContextValue = {
  viewer: Viewer;
  repo: JobsRepository;
  /** Puts a changed job (from the lead profile) onto the board too. */
  replaceJob: (job: Job) => void;
  /** Display name for a person id or the signed-in user. */
  nameOf: (id: string | null | undefined) => string;
  jobs: Job[];
  people: Map<string, Person>;
  appointments: Appointment[];
  loading: boolean;
  loadError: boolean;
  now: Date;
  /** Returns false (and explains why in a toast) when the move isn't allowed. */
  moveJob: (jobId: string, to: StageKey) => boolean;
  notify: (t: Omit<Toast, "id">) => void;
  retry: () => void;
};

const JobsContext = createContext<JobsContextValue | null>(null);

export function useJobs(): JobsContextValue {
  const v = use(JobsContext);
  if (!v) throw new Error("useJobs must be used inside <JobsProvider>");
  return v;
}

const TOAST_MS = 6000;

export function JobsProvider({ viewer, children, repo: given }: { viewer: Viewer; children: ReactNode; repo?: JobsRepository }) {
  // One repository per signed-in tab. Tests can pass their own (e.g. the mock).
  const [repo] = useState<JobsRepository>(() => given ?? createSupabaseJobsRepository());
  const [jobs, setJobs] = useState<Job[]>([]);
  const [people, setPeople] = useState<Map<string, Person>>(new Map());
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const [now, setNow] = useState(() => new Date());
  const jobsRef = useRef(jobs);
  useEffect(() => {
    jobsRef.current = jobs;
  }, [jobs]);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Fetch, then hand the results to state from the promise callbacks.
  const fetchAll = useCallback(
    () =>
      Promise.all([repo.list(), repo.people(), repo.appointmentsOn(new Date())]).then(
        ([j, p, a]) => {
          jobsRef.current = j;
          setJobs(j);
          setPeople(new Map(p.map((x) => [x.id, x])));
          setAppointments(a);
          setLoadError(false);
          setLoading(false);
        },
        () => {
          setLoadError(true);
          setLoading(false);
        },
      ),
    [repo],
  );

  const load = useCallback(() => {
    setLoading(true);
    setLoadError(false);
    void fetchAll();
  }, [fetchAll]);

  useEffect(() => {
    const first = setTimeout(() => void fetchAll(), 0);
    const tick = setInterval(() => setNow(new Date()), 60_000); // keeps "days in stage" honest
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

  const moveJob = useCallback(
    (jobId: string, to: StageKey) => {
      const before = jobsRef.current.find((j) => j.id === jobId);
      if (!before) return false;
      const check = checkMove(before, to);
      if (!check.ok) {
        if (check.reason === "locked") {
          notify({
            tone: "locked",
            title: `${before.homeowner.name} is locked`,
            body: `Still needed before ${stageOf(to).name}: ${check.missing?.map((m) => lowerFirst(m.label)).join(", ")}.`,
          });
        } else if (check.reason === "skip") {
          notify({ tone: "locked", title: "Jobs move one stage at a time", body: "Drop it in the next column, or one column back." });
        }
        return false;
      }

      // Optimistic: the board changes at once; the repository confirms after.
      const at = new Date().toISOString();
      const optimistic: Job = { ...before, stage: to, completed: [], stageEnteredAt: at, updatedAt: at };
      setJobs((list) => list.map((j) => (j.id === jobId ? optimistic : j)));

      const undo = () => {
        setJobs((list) => list.map((j) => (j.id === jobId ? before : j)));
        notify({ tone: "default", title: "Move undone", body: `${before.homeowner.name} is back in ${stageOf(before.stage).name}.` });
        repo.restore(before, viewer.id).catch(() => notify({ tone: "error", title: "Couldn't undo", body: "Refresh the page to see the latest." }));
      };

      const reqs = stageOf(to).requirements.map((r) => lowerFirst(r.label)).join(", ");
      notify(
        check.direction === "back"
          ? { tone: "default", title: `${before.homeowner.name} moved back to ${stageOf(to).name}`, body: `Checklist reopened: ${reqs}.`, undo }
          : { tone: "default", title: `${before.homeowner.name} moved to ${stageOf(to).name}`, body: `New checklist: ${reqs}.`, undo },
      );

      repo
        .moveStage(jobId, to, viewer.id)
        .then((saved) => setJobs((list) => list.map((j) => (j.id === jobId ? saved : j))))
        .catch((e: unknown) => {
          setJobs((list) => list.map((j) => (j.id === jobId ? before : j)));
          const why = e instanceof Error && /Locked|one stage|Not allowed/.test(e.message) ? ` ${e.message}.` : " Try again.";
          notify({ tone: "error", title: "That move didn't save", body: `${before.homeowner.name} is back in ${stageOf(before.stage).name}.${why}` });
        });
      return true;
    },
    [notify, repo, viewer.id],
  );

  const replaceJob = useCallback((job: Job) => {
    setJobs((list) => list.map((j) => (j.id === job.id ? job : j)));
  }, []);

  const nameOf = useCallback(
    (id: string | null | undefined) => (!id ? "Someone" : id === viewer.id ? viewer.name || "You" : (people.get(id)?.name ?? "Someone")),
    [people, viewer.id, viewer.name],
  );

  const value = useMemo<JobsContextValue>(
    () => ({ viewer, repo, replaceJob, nameOf, jobs, people, appointments, loading, loadError, now, moveJob, notify, retry: load }),
    [viewer, repo, replaceJob, nameOf, jobs, people, appointments, loading, loadError, now, moveJob, notify, load],
  );

  return (
    <JobsContext value={value}>
      {children}
      <ToastView toast={toast} onClose={() => setToast(null)} />
    </JobsContext>
  );
}

function ToastView({ toast, onClose }: { toast: Toast | null; onClose: () => void }) {
  return (
    <div aria-live="polite" role="status" className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex justify-end sm:inset-x-auto sm:right-6 sm:bottom-6">
      {toast && (
        <div
          key={toast.id}
          className="animate-toast-in pointer-events-auto flex w-full max-w-[400px] items-start gap-3.5 rounded-xl bg-ink px-4 py-3.5 text-white shadow-[0_10px_30px_rgba(15,26,28,.25)]"
        >
          {toast.tone !== "default" && (
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={toast.tone === "error" ? "#FF9C8A" : "#FFC46B"} strokeWidth="2" strokeLinecap="round" className="mt-0.5 flex-none">
              {toast.tone === "locked" ? (
                <>
                  <rect x="5" y="11" width="14" height="10" rx="2" />
                  <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                </>
              ) : (
                <>
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 8v5M12 16h.01" />
                </>
              )}
            </svg>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">{toast.title}</p>
            {toast.body && <p className="mt-0.5 text-xs leading-relaxed text-[#B8C8CA]">{toast.body}</p>}
          </div>
          {toast.undo && (
            <button
              type="button"
              onClick={() => {
                toast.undo?.();
              }}
              className="h-8 rounded-md px-2 text-[13px] font-bold text-brand-bright hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-brand-bright"
            >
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
