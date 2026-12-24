"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { canAccess, homeFor, isRole, LOGIN_PATH, safeNext } from "@/domain/roles";

export type SignInState = {
  error?: string;
  field?: "email" | "password";
  email?: string;
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function signIn(_prev: SignInState, formData: FormData): Promise<SignInState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const next = safeNext(String(formData.get("next") ?? ""));

  if (!email && !password) return { error: "Enter your email and password.", field: "email", email };
  if (!email) return { error: "Enter your email.", field: "email", email };
  if (!EMAIL_RE.test(email)) return { error: "That doesn't look like an email address.", field: "email", email };
  if (!password) return { error: "Enter your password.", field: "password", email };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    // Supabase deliberately gives the same answer for an unknown email and a
    // wrong password, so nobody can probe which emails have accounts.
    if (error.code === "invalid_credentials") {
      return { error: "Email or password is wrong. Check both and try again.", field: "password", email };
    }
    if (error.code === "email_not_confirmed") {
      return { error: "Finish setting up your account from the invite email first.", field: "email", email };
    }
    if (error.status === 429) {
      return { error: "Too many tries. Wait a minute, then sign in again.", email };
    }
    return { error: "We couldn't sign you in right now. Try again in a moment.", email };
  }

  // The role decides where to go. It comes from the database, never from the form.
  const { data } = await supabase.rpc("my_portal").maybeSingle<{ role: string | null; home: string }>();
  const role = isRole(data?.role) ? data.role : null;

  const destination = next && canAccess(next, role) ? next : homeFor(role);
  revalidatePath("/", "layout");
  redirect(destination);
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect(LOGIN_PATH);
}
