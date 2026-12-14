import Image from "next/image";
import { signOut } from "@/app/login/actions";
import type { CurrentUser } from "@/lib/auth/session";

const ROLE_LABEL: Record<string, string> = {
  owner: "Owner",
  manager: "Manager",
  closer: "Closer",
  ops: "Operations",
  setter: "Setter",
  admin: "Admin",
};

/** Blank page used by every portal until its real screens are built. */
export function PortalPlaceholder({
  user,
  portal,
  description,
}: {
  user: CurrentUser;
  portal: string;
  description: string;
}) {
  const name = user.fullName || user.email;
  const initials = (user.fullName || user.email)
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase())
    .join("");

  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <header className="flex items-center gap-4 border-b border-line bg-surface px-6 py-3">
        <Image src="/brand/logo.png" alt="Teal Roofing" width={40} height={40} />
        <span className="text-[15px] font-bold">Teal Roofing</span>
        <span className="text-muted">·</span>
        <span className="font-medium text-muted">{portal}</span>
        <div className="ml-auto flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand text-[13px] font-semibold text-white">
            {initials}
          </span>
          <div className="hidden flex-col sm:flex">
            <span className="text-[13px] font-semibold">{name}</span>
            <span className="text-xs text-muted">{user.role ? ROLE_LABEL[user.role] : "No role yet"}</span>
          </div>
          <form action={signOut}>
            <button
              type="submit"
              className="h-11 rounded-lg border border-line-strong bg-surface px-4 text-[13px] font-semibold hover:bg-canvas focus-visible:ring-2 focus-visible:ring-brand"
            >
              Sign out
            </button>
          </form>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center p-6">
        <div className="flex max-w-md flex-col items-center gap-3 rounded-xl border border-line bg-surface px-8 py-10 text-center">
          <span className="rounded-full bg-success-soft px-3 py-1 text-xs font-semibold text-success">Signed in</span>
          <h1 className="text-2xl font-bold">{portal}</h1>
          <p className="text-muted">{description}</p>
          <dl className="mt-2 grid w-full grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-left text-[13px]">
            <dt className="text-muted">Email</dt>
            <dd className="font-medium">{user.email}</dd>
            <dt className="text-muted">Role</dt>
            <dd className="font-medium">{user.role ? ROLE_LABEL[user.role] : "Not set"}</dd>
          </dl>
        </div>
      </main>
    </div>
  );
}
