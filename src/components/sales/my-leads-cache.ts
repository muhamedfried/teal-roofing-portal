import type { SetterLead } from "@/data/sales";

const STORE_PREFIX = "teal:my-leads:";

/**
 * The last leads loaded, kept in this tab so switching back to My leads shows them at once
 * while a fresh copy loads. In memory for moves inside the app, and in sessionStorage
 * (this browser tab only, gone when it closes) for a page reload. Keyed by user.
 */
export const memory = new Map<string, SetterLead[]>();

export function readStored(userId: string): SetterLead[] | null {
  try {
    const raw = sessionStorage.getItem(STORE_PREFIX + userId);
    return raw ? (JSON.parse(raw) as SetterLead[]) : null;
  } catch {
    return null;
  }
}

export function remember(userId: string, leads: SetterLead[]) {
  memory.set(userId, leads);
  try {
    sessionStorage.setItem(STORE_PREFIX + userId, JSON.stringify(leads));
  } catch {
    // Storage full or blocked: the in-memory copy still works.
  }
}

/** Forget the saved leads (on sign-out). */
export function clearMyLeadsCache() {
  memory.clear();
  try {
    for (const key of Object.keys(sessionStorage)) if (key.startsWith(STORE_PREFIX)) sessionStorage.removeItem(key);
  } catch {
    // Nothing to clear.
  }
}
