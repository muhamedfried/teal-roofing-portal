import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Forgot password · Teal Roofing" };

// Placeholder until password reset emails are set up in Supabase.
export default function ForgotPasswordPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-canvas p-6">
      <div className="flex max-w-sm flex-col gap-3 rounded-xl border border-line bg-surface p-8">
        <h1 className="text-xl font-bold">Forgot your password?</h1>
        <p className="text-muted">Ask an owner to send you a new invite. Self-service reset is coming soon.</p>
        <Link href="/login" className="font-semibold text-brand-ink hover:underline">Back to sign in</Link>
      </div>
    </main>
  );
}
