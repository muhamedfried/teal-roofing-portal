"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import type { FileFolder, JobDetails, JobFile } from "@/domain/types";
import { relative } from "@/lib/format";
import { useJobs } from "@/components/jobs/jobs-provider";
import { Card } from "./lead-cards";

const FOLDERS: FileFolder[] = ["Contracts", "Insurance", "Estimates", "Photos", "Measurements", "Invoices"];
const ACCEPT = ".pdf,.jpg,.jpeg,.png,.heic,.esx,.xml,application/pdf,image/*";
const MAX_BYTES = 50 * 1024 * 1024;
const FOLDER_KEY = "tr.files.folder";

function kindOf(name: string): JobFile["kind"] {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  if (ext === "pdf") return "pdf";
  if (ext === "jpg" || ext === "jpeg") return "jpg";
  if (ext === "png") return "png";
  if (ext === "heic") return "heic";
  if (ext === "esx") return "esx";
  return "other";
}

/** Best guess when uploading from "All". */
function guessFolder(name: string): FileFolder {
  const n = name.toLowerCase();
  const k = kindOf(name);
  if (k === "jpg" || k === "png" || k === "heic") return "Photos";
  if (k === "esx" || n.includes("xactimate") || n.includes("supplement")) return "Estimates";
  if (n.includes("eagleview") || n.includes("measure")) return "Measurements";
  if (n.includes("invoice")) return "Invoices";
  if (n.includes("contract") || n.includes("contingency") || n.includes("agreement")) return "Contracts";
  return "Insurance";
}

function size(bytes: number) {
  return bytes >= 1_048_576 ? `${(bytes / 1_048_576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** Last-used folder, remembered in this browser (server render shows "All"). */
const folderStore = (() => {
  const listeners = new Set<() => void>();
  return {
    subscribe(fn: () => void) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    get(): FileFolder | "All" {
      try {
        const v = localStorage.getItem(FOLDER_KEY);
        return v && (FOLDERS as string[]).includes(v) ? (v as FileFolder) : "All";
      } catch {
        return "All";
      }
    },
    set(f: FileFolder | "All") {
      try {
        localStorage.setItem(FOLDER_KEY, f);
      } catch {
        /* ignore */
      }
      listeners.forEach((fn) => fn());
    },
  };
})();

export function FilesPanel({ details, onChange }: { details: JobDetails; onChange: (d: JobDetails) => void }) {
  const { repo, viewer, notify, nameOf, now } = useJobs();
  const folder = useSyncExternalStore(folderStore.subscribe, folderStore.get, () => "All" as const);
  const [dragOver, setDragOver] = useState(false);
  const [uploading, setUploading] = useState(0);
  const [toDelete, setToDelete] = useState<JobFile | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLDialogElement>(null);

  const setFolder = folderStore.set;

  const shown = details.files.filter((f) => folder === "All" || f.folder === folder);

  async function upload(list: FileList | File[]) {
    const files = [...list];
    const tooBig = files.filter((f) => f.size > MAX_BYTES);
    const ok = files.filter((f) => f.size <= MAX_BYTES);
    if (tooBig.length) notify({ tone: "error", title: `${tooBig.length === 1 ? tooBig[0].name : `${tooBig.length} files`} too large`, body: "Files must be 50 MB or smaller." });
    let latest = details;
    for (const f of ok) {
      setUploading((n) => n + 1);
      try {
        const k = kindOf(f.name);
        latest = await repo.addFile(
          details.jobId,
          { name: f.name, folder: folder === "All" ? guessFolder(f.name) : folder, kind: k, sizeBytes: f.size, source: "upload", status: null },
          viewer.id,
          f,
        );
        onChange(latest);
      } catch {
        notify({ tone: "error", title: `Couldn't upload ${f.name}`, body: "Try again." });
      } finally {
        setUploading((n) => n - 1);
      }
    }
    if (ok.length) notify({ tone: "default", title: ok.length === 1 ? `Uploaded ${ok[0].name}` : `Uploaded ${ok.length} files` });
  }

  async function confirmDelete() {
    if (!toDelete) return;
    const f = toDelete;
    confirmRef.current?.close();
    setToDelete(null);
    try {
      onChange(await repo.deleteFile(details.jobId, f.id, viewer.id));
      notify({ tone: "default", title: `Deleted ${f.name}` });
    } catch {
      notify({ tone: "error", title: "Couldn't delete that file", body: "Try again." });
    }
  }

  return (
    <Card
      title="Job files & photos"
      aside={
        <div className="flex items-center gap-2">
          <input ref={inputRef} type="file" multiple accept={ACCEPT} className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => e.target.files && void upload(e.target.files).then(() => (e.target.value = ""))} />
          <button type="button" onClick={() => inputRef.current?.click()} className="h-10 rounded-lg bg-brand px-4 text-[13px] font-semibold text-white hover:bg-brand-hover focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2">
            Upload
          </button>
        </div>
      }
    >
      <div role="tablist" aria-label="Folders" className="flex flex-wrap gap-1.5">
        {(["All", ...FOLDERS] as const).map((f) => {
          const on = folder === f;
          const count = f === "All" ? details.files.length : details.files.filter((x) => x.folder === f).length;
          return (
            <button
              key={f}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setFolder(f)}
              className={`h-9 rounded-full px-3 text-[13px] transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-brand ${on ? "border border-ink bg-ink font-semibold text-white" : "border border-line-strong bg-surface text-[#3E4C4F] hover:border-[#9FB3B5]"}`}
            >
              {f} <span className="tabular-nums opacity-70">{count}</span>
            </button>
          );
        })}
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          if (e.dataTransfer.files.length) void upload(e.dataTransfer.files);
        }}
        className={`rounded-xl border-[1.5px] border-dashed px-4 py-5 text-center text-[13px] transition-colors duration-150 ${dragOver ? "border-brand bg-[#EAF5F5] text-brand-ink" : "border-[#B8C4C5] bg-[#FAFBFB] text-muted"}`}
      >
        {uploading > 0 ? "Uploading…" : <>Drop files here{folder !== "All" ? ` to add them to ${folder}` : ""} · PDF, JPG, PNG, HEIC, Xactimate (.esx), EagleView</>}
      </div>

      {shown.length === 0 ? (
        <p className="py-4 text-center text-[13px] text-muted">No files in {folder === "All" ? "this job" : folder} yet.</p>
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-3">
          {shown.map((f) => {
            const isImage = (f.kind === "jpg" || f.kind === "png") && f.url;
            return (
              <li key={f.id} className="group flex flex-col overflow-hidden rounded-xl border border-line bg-surface">
                <div
                  className={`relative flex h-24 items-center justify-center ${
                    isImage ? "bg-[#EEF2F2]" : f.kind === "jpg" || f.kind === "png" || f.kind === "heic" ? "bg-[repeating-linear-gradient(135deg,#DDE6E6_0_10px,#E8EEEE_10px_20px)] text-[#3E4C4F]" : f.kind === "esx" ? "bg-[#EEF0FB] text-[#3B3F9A]" : "bg-[#F3F5F5] text-[#8E1F12]"
                  }`}
                >
                  {isImage ? (
                    // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL from storage
                    <img src={f.url} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <span className="text-xs font-bold uppercase">{f.kind === "jpg" || f.kind === "png" || f.kind === "heic" ? "Photo" : f.kind}</span>
                  )}
                  {f.status && <span className="absolute left-2 top-2 rounded bg-surface/95 px-1.5 py-0.5 text-[10px] font-semibold text-success">{f.status}</span>}
                </div>
                <div className="flex flex-1 flex-col gap-0.5 px-2.5 py-2">
                  <p className="truncate text-[13px] font-semibold" title={f.name}>
                    {f.name}
                  </p>
                  <p className="truncate text-[11px] text-muted">
                    {relative(f.uploadedAt, now)} · {nameOf(f.uploadedBy)} · {size(f.sizeBytes)}
                  </p>
                  <div className="mt-1.5 flex gap-1">
                    {f.url ? (
                      <a href={f.url} target="_blank" rel="noreferrer" download={f.kind === "esx" ? f.name : undefined} className="flex h-8 items-center rounded-md px-2 text-xs font-semibold text-brand-ink hover:bg-[#F0F8F8]">
                        Open
                      </a>
                    ) : (
                      <span className="flex h-8 items-center px-2 text-xs text-muted" title="Refresh the page to get a new link">
                        Unavailable
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setToDelete(f);
                        confirmRef.current?.showModal();
                      }}
                      className="ml-auto flex h-8 items-center rounded-md px-2 text-xs font-semibold text-danger-ink hover:bg-danger-soft"
                      aria-label={`Delete ${f.name}`}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <dialog ref={confirmRef} aria-labelledby="del-title" onClose={() => setToDelete(null)} className="m-auto w-[min(400px,calc(100vw-32px))] rounded-xl border border-line p-0 shadow-[0_20px_50px_rgba(15,26,28,.25)] backdrop:bg-ink/40">
        <div className="flex flex-col gap-3 p-6">
          <h3 id="del-title" className="text-lg font-bold">Delete this file?</h3>
          <p className="text-[13px] text-muted">
            <b className="text-ink">{toDelete?.name}</b> will be removed from this job. This can&apos;t be undone.
          </p>
          <div className="mt-2 flex justify-end gap-2">
            <button type="button" onClick={() => confirmRef.current?.close()} className="h-11 rounded-lg px-4 text-[13px] font-semibold hover:bg-canvas" autoFocus>
              Keep it
            </button>
            <button type="button" onClick={confirmDelete} className="h-11 rounded-lg bg-danger px-5 text-[13px] font-semibold text-white hover:opacity-90">
              Delete file
            </button>
          </div>
        </div>
      </dialog>
    </Card>
  );
}
