"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { FILE_FOLDERS, type FileFolder, type Lead, type LeadFile } from "@/domain/types";
import { money, INVOICE_KIND_NAME } from "@/data/invoices";
import { relative } from "@/lib/format";
import { useLeads } from "@/components/leads/leads-provider";
import { Card } from "./card";
import type { InvoicesState } from "./use-invoices";

const FOLDERS = FILE_FOLDERS;
const ACCEPT = ".pdf,.jpg,.jpeg,.png,.heic,.esx,.xml,application/pdf,image/*";
const MAX_BYTES = 50 * 1024 * 1024;
const FOLDER_KEY = "tr.files.folder";

type Kind = "pdf" | "jpg" | "png" | "heic" | "esx" | "other";

function kindOf(name: string): Kind {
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

/** Folder for a new link added from "All". */
function guessLinkFolder(url: string): FileFolder {
  return /companycam\.com/i.test(url) ? "Photos" : "Insurance";
}

function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^(www|app)\./, "");
  } catch {
    return "link";
  }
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

/** Job files & photos, as in the design: folder tabs, drop zone, tiles. Files are stored with the lead. */
export function FilesCard({ lead, onChange, invoices }: { lead: Lead; onChange: (l: Lead) => void; invoices: InvoicesState }) {
  const { api, notify, now } = useLeads();
  const folder = useSyncExternalStore(folderStore.subscribe, folderStore.get, () => "All" as const);
  const [dragOver, setDragOver] = useState(false);
  const [uploading, setUploading] = useState(0);
  const [toDelete, setToDelete] = useState<LeadFile | null>(null);
  const [linkName, setLinkName] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [linkError, setLinkError] = useState<string | null>(null);
  const [savingLink, setSavingLink] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLDialogElement>(null);
  const linkRef = useRef<HTMLDialogElement>(null);

  const setFolder = folderStore.set;

  const shown = lead.files.filter((f) => folder === "All" || f.folder === folder);
  // Invoices made in the portal live in their own private storage (owner and ops only).
  const invoiceFiles = folder === "All" || folder === "Invoices" ? invoices.list : [];

  async function upload(list: FileList | File[]) {
    const files = [...list];
    const tooBig = files.filter((f) => f.size > MAX_BYTES);
    const ok = files.filter((f) => f.size <= MAX_BYTES);
    if (tooBig.length) notify({ tone: "error", title: `${tooBig.length === 1 ? tooBig[0].name : `${tooBig.length} files`} too large`, body: "Files must be 50 MB or smaller." });
    let done = 0;
    for (const f of ok) {
      setUploading((n) => n + 1);
      try {
        onChange(await api.addFile(lead.id, f, folder === "All" ? guessFolder(f.name) : folder));
        done++;
      } catch {
        notify({ tone: "error", title: `Couldn't upload ${f.name}`, body: "Try again." });
      } finally {
        setUploading((n) => n - 1);
      }
    }
    if (done) notify({ tone: "default", title: done === 1 ? `Uploaded ${ok[0].name}` : `Uploaded ${done} files` });
  }

  async function saveLink(e: React.FormEvent) {
    e.preventDefault();
    const url = linkUrl.trim();
    if (!/^https:\/\/\S+$/i.test(url)) {
      setLinkError("Paste the full link, starting with https://");
      return;
    }
    const target = folder === "All" ? guessLinkFolder(url) : folder;
    setSavingLink(true);
    try {
      onChange(await api.addLink(lead.id, linkName.trim(), url, target));
      linkRef.current?.close();
      notify({ tone: "default", title: "Link added", body: `It's in ${target}.` });
    } catch (err) {
      setLinkError(err instanceof Error ? err.message : "Couldn't add that link. Try again.");
    } finally {
      setSavingLink(false);
    }
  }

  async function confirmDelete() {
    if (!toDelete) return;
    const f = toDelete;
    confirmRef.current?.close();
    setToDelete(null);
    try {
      onChange(await api.removeFile(lead.id, f.id));
      notify({ tone: "default", title: `Deleted ${f.name}` });
    } catch {
      notify({ tone: "error", title: `Couldn't delete that ${f.link ? "link" : "file"}`, body: "Try again." });
    }
  }

  return (
    <Card
      title="Job files & photos"
      aside={
        <div className="flex items-center gap-2">
          <input ref={inputRef} type="file" multiple accept={ACCEPT} className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => e.target.files && void upload(e.target.files).then(() => (e.target.value = ""))} />
          <button
            type="button"
            onClick={() => {
              setLinkName("");
              setLinkUrl("");
              setLinkError(null);
              linkRef.current?.showModal();
            }}
            className="h-10 rounded-lg border border-line-strong bg-surface px-3.5 text-[13px] font-semibold hover:bg-canvas focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
          >
            Add link
          </button>
          <button type="button" onClick={() => inputRef.current?.click()} className="h-10 rounded-lg bg-brand px-4 text-[13px] font-semibold text-white hover:bg-brand-hover focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2">
            Upload
          </button>
        </div>
      }
    >
      <div role="tablist" aria-label="Folders" className="flex flex-wrap gap-1.5">
        {(["All", ...FOLDERS] as const).map((f) => {
          const on = folder === f;
          const count =
            (f === "All" ? lead.files.length : lead.files.filter((x) => x.folder === f).length) + (f === "All" || f === "Invoices" ? invoices.list.length : 0);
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

      {shown.length === 0 && invoiceFiles.length === 0 ? (
        <p className="py-4 text-center text-[13px] text-muted">
          No files in {folder === "All" ? "this job" : folder} yet.
          {lead.photosUrl && (folder === "All" || folder === "Photos") ? " Photos are in CompanyCam (link above)." : ""}
          {folder === "Invoices" && !invoices.canInvoice && invoices.kinds.length > 0
            ? ` ${invoices.kinds.map((k) => k.number).join(", ")} ${invoices.kinds.length === 1 ? "was" : "were"} made; only owners and ops can open invoices.`
            : ""}
        </p>
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-3">
          {invoiceFiles.map((inv) => (
            <li key={inv.id} className="flex flex-col overflow-hidden rounded-xl border border-[#BFE0E0] bg-surface">
              <div className="relative flex h-24 flex-col items-center justify-center gap-0.5 bg-[#EAF5F5] text-brand-ink">
                <span className="text-xs font-bold uppercase">Invoice</span>
                <span className="text-[15px] font-bold tabular-nums text-ink">{money(inv.total)}</span>
                <span className="absolute left-2 top-2 rounded-full bg-surface px-1.5 py-0.5 text-[10px] font-semibold text-[#3E4C4F]">{INVOICE_KIND_NAME[inv.kind]}</span>
              </div>
              <div className="flex flex-1 flex-col gap-0.5 px-2.5 py-2">
                <p className="truncate text-[13px] font-semibold" title={`${inv.number} · ${inv.title}`}>
                  {inv.number} · {inv.title}
                </p>
                <p className="truncate text-[11px] text-muted">
                  {relative(inv.createdAt, now)} · {inv.createdByName}
                </p>
                <div className="mt-1.5 flex gap-1">
                  {inv.url ? (
                    <>
                      <a href={inv.url} target="_blank" rel="noreferrer" className="flex h-8 items-center rounded-md px-2 text-xs font-semibold text-brand-ink hover:bg-[#F0F8F8]">
                        Open
                      </a>
                      <a href={`${inv.url}&download=${encodeURIComponent(`Invoice ${inv.number} ${lead.name}.pdf`)}`} className="flex h-8 items-center rounded-md px-2 text-xs font-semibold text-brand-ink hover:bg-[#F0F8F8]">
                        Download
                      </a>
                    </>
                  ) : (
                    <span className="flex h-8 items-center px-2 text-xs text-danger-ink" title="The invoice was saved but its PDF didn't upload">
                      PDF missing
                    </span>
                  )}
                </div>
              </div>
            </li>
          ))}
          {shown.map((f) => {
            if (f.link) {
              return (
                <li key={f.id} className="group flex flex-col overflow-hidden rounded-xl border border-line bg-surface">
                  <div className="relative flex h-24 flex-col items-center justify-center gap-1 bg-[#EEF4FB] text-[#1D4E89]">
                    <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" />
                      <path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" />
                    </svg>
                    <span className="max-w-[90%] truncate text-[11px] font-semibold">{hostOf(f.link)}</span>
                    <span className="absolute left-2 top-2 rounded-full bg-surface px-1.5 py-0.5 text-[10px] font-semibold text-[#3E4C4F]">Link</span>
                  </div>
                  <div className="flex flex-1 flex-col gap-0.5 px-2.5 py-2">
                    <p className="truncate text-[13px] font-semibold" title={f.name}>
                      {f.name}
                    </p>
                    <p className="truncate text-[11px] text-muted">
                      {relative(f.at, now)} · {f.authorName}
                    </p>
                    <div className="mt-1.5 flex gap-1">
                      <a href={f.link} target="_blank" rel="noreferrer" className="flex h-8 items-center rounded-md px-2 text-xs font-semibold text-brand-ink hover:bg-[#F0F8F8]">
                        Open
                      </a>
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
            }
            const kind = kindOf(f.name);
            const isImage = (kind === "jpg" || kind === "png") && f.url;
            return (
              <li key={f.id} className="group flex flex-col overflow-hidden rounded-xl border border-line bg-surface">
                <div
                  className={`relative flex h-24 items-center justify-center ${
                    isImage ? "bg-[#EEF2F2]" : kind === "jpg" || kind === "png" || kind === "heic" ? "bg-[repeating-linear-gradient(135deg,#DDE6E6_0_10px,#E8EEEE_10px_20px)] text-[#3E4C4F]" : kind === "esx" ? "bg-[#EEF0FB] text-[#3B3F9A]" : "bg-[#F3F5F5] text-[#8E1F12]"
                  }`}
                >
                  {isImage ? (
                    // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL from storage
                    <img src={f.url} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <span className="text-xs font-bold uppercase">{kind === "jpg" || kind === "png" || kind === "heic" ? "Photo" : kind === "other" ? (f.name.split(".").pop() ?? "file").slice(0, 4) : kind}</span>
                  )}
                </div>
                <div className="flex flex-1 flex-col gap-0.5 px-2.5 py-2">
                  <p className="truncate text-[13px] font-semibold" title={f.name}>
                    {f.name}
                  </p>
                  <p className="truncate text-[11px] text-muted">
                    {relative(f.at, now)} · {f.authorName} · {size(f.size)}
                  </p>
                  <div className="mt-1.5 flex gap-1">
                    {f.url ? (
                      <a href={f.url} target="_blank" rel="noreferrer" download={kind === "esx" ? f.name : undefined} className="flex h-8 items-center rounded-md px-2 text-xs font-semibold text-brand-ink hover:bg-[#F0F8F8]">
                        Open
                      </a>
                    ) : (
                      <span className="flex h-8 items-center px-2 text-xs text-muted" title="The link expired">
                        Refresh to open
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
          <h3 id="del-title" className="text-lg font-bold">Delete this {toDelete?.link ? "link" : "file"}?</h3>
          <p className="text-[13px] text-muted">
            <b className="text-ink">{toDelete?.name}</b> will be removed from this lead. This can&apos;t be undone.
          </p>
          <div className="mt-2 flex justify-end gap-2">
            <button type="button" onClick={() => confirmRef.current?.close()} className="h-11 rounded-lg px-4 text-[13px] font-semibold hover:bg-canvas" autoFocus>
              Keep it
            </button>
            <button type="button" onClick={confirmDelete} className="h-11 rounded-lg bg-danger px-5 text-[13px] font-semibold text-white hover:opacity-90">
              Delete {toDelete?.link ? "link" : "file"}
            </button>
          </div>
        </div>
      </dialog>

      <dialog ref={linkRef} aria-labelledby="link-title" className="m-auto w-[min(440px,calc(100vw-32px))] rounded-xl border border-line p-0 shadow-[0_20px_50px_rgba(15,26,28,.25)] backdrop:bg-ink/40">
        <form onSubmit={saveLink} className="flex flex-col gap-3 p-6">
          <h3 id="link-title" className="text-lg font-bold">Add a link</h3>
          <p className="text-[13px] text-muted">
            For a CompanyCam document, a shared Drive file or anything else online. It goes in {folder === "All" ? "Photos for CompanyCam links, Insurance for others" : folder}.
          </p>
          <label className="flex flex-col gap-1 text-[13px] font-semibold">
            Link
            <input
              type="url"
              required
              value={linkUrl}
              onChange={(e) => {
                setLinkUrl(e.target.value);
                setLinkError(null);
              }}
              placeholder="https://"
              className="h-11 rounded-lg border border-line-strong px-3 text-[14px] font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            />
          </label>
          <label className="flex flex-col gap-1 text-[13px] font-semibold">
            Name <span className="font-normal text-muted">(optional)</span>
            <input
              value={linkName}
              maxLength={200}
              onChange={(e) => setLinkName(e.target.value)}
              placeholder="e.g. Inspection report"
              className="h-11 rounded-lg border border-line-strong px-3 text-[14px] font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            />
          </label>
          {linkError && (
            <p role="alert" className="text-[13px] text-danger-ink">
              {linkError}
            </p>
          )}
          <div className="mt-2 flex justify-end gap-2">
            <button type="button" onClick={() => linkRef.current?.close()} className="h-11 rounded-lg px-4 text-[13px] font-semibold hover:bg-canvas">
              Cancel
            </button>
            <button type="submit" disabled={savingLink} className="h-11 rounded-lg bg-brand px-5 text-[13px] font-semibold text-white hover:bg-brand-hover disabled:opacity-60">
              {savingLink ? "Adding…" : "Add link"}
            </button>
          </div>
        </form>
      </dialog>
    </Card>
  );
}
