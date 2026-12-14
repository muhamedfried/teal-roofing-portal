"use client";

import { useActionState, useState } from "react";
import { signIn, type SignInState } from "./actions";

const inputBase =
  "h-12 w-full rounded-lg border bg-white px-3.5 text-[15px] text-ink outline-none transition-colors duration-150 placeholder:text-muted focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-1";

export function LoginForm({ next }: { next: string | null }) {
  const [state, action, pending] = useActionState<SignInState, FormData>(signIn, {});
  const [showPw, setShowPw] = useState(false);
  const bad = (f: "email" | "password") => (state.field === f ? "border-danger" : "border-line-strong");

  return (
    <form action={action} noValidate className="flex w-full max-w-[380px] flex-col gap-[18px]">
      <div className="flex flex-col gap-1.5">
        <h1 className="text-[26px] font-bold leading-tight">Sign in</h1>
        <p className="text-muted">Use the email and password from your invite.</p>
      </div>

      {state.error && (
        <div role="alert" className="flex items-start gap-2.5 rounded-lg bg-danger-soft px-3 py-2.5 text-[13px] text-danger-ink">
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="mt-px flex-none">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 8v5M12 16h.01" />
          </svg>
          <span>{state.error}</span>
        </div>
      )}

      {next && <input type="hidden" name="next" value={next} />}

      <div className="flex flex-col gap-1.5">
        <label htmlFor="email" className="text-[13px] font-semibold">Email</label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          inputMode="email"
          defaultValue={state.email ?? ""}
          key={state.email ?? "empty"}
          placeholder="you@teal-roofing.com"
          aria-invalid={state.field === "email" || undefined}
          className={`${inputBase} ${bad("email")}`}
          autoFocus
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-baseline justify-between">
          <label htmlFor="password" className="text-[13px] font-semibold">Password</label>
          <a href="/forgot-password" className="text-[13px] font-medium text-brand-ink hover:underline">Forgot password?</a>
        </div>
        <div className="relative">
          <input
            id="password"
            name="password"
            type={showPw ? "text" : "password"}
            autoComplete="current-password"
            aria-invalid={state.field === "password" || undefined}
            className={`${inputBase} pr-12 ${bad("password")}`}
          />
          <button
            type="button"
            onClick={() => setShowPw((v) => !v)}
            aria-label={showPw ? "Hide password" : "Show password"}
            aria-pressed={showPw}
            className="absolute right-0.5 top-0.5 flex h-11 w-11 items-center justify-center rounded-md text-muted hover:text-ink focus-visible:ring-2 focus-visible:ring-brand"
          >
            {showPw ? (
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <path d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.1A9.7 9.7 0 0 1 12 5c6.5 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.1M6.6 6.6C3.8 8.4 2 12 2 12s3.5 7 10 7a9.6 9.6 0 0 0 5.4-1.6" />
              </svg>
            ) : (
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
                <circle cx="12" cy="12" r="3" />
              </svg>
            )}
          </button>
        </div>
      </div>

      <button
        type="submit"
        disabled={pending}
        className="mt-1 h-12 rounded-lg bg-brand text-[15px] font-semibold text-white transition-[background-color,transform] duration-150 ease-out hover:bg-brand-hover active:scale-[0.99] disabled:cursor-wait disabled:opacity-80 focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
      >
        {pending ? "Signing in…" : "Sign in"}
      </button>

      <p className="text-center text-xs text-muted">No account? Ask an owner to invite you.</p>
    </form>
  );
}
