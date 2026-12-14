# Decisions

Assumptions and choices, newest first.

## 2026-12-14: Login and portal skeleton

- **Roles come from the account, never the form.** Each person's role lives in `public.profiles.role`. It is set only by the server (from the invite's `app_metadata`) or by an owner or admin. A role a person sets on their own account is ignored (tested in the database).
- **Unknown email and wrong password give the same message.** Supabase answers both the same way on purpose, so nobody can check which emails have accounts. The design showed two different errors; the app shows "Email or password is wrong."
- **No "Keep me signed in" box.** Sessions stay signed in by default and refresh automatically. A box that did nothing would mislead people, so it is left out until there's a real "sign out when the browser closes" option.
- **No demo accounts.** People are invited from the Supabase dashboard.
- **Owners can open every portal.** The Owner portal's "All jobs" reuses the ops screens, and owners may want to see the setter and admin areas.
- **Money is owner-only** (Dec 14 answer). The ops portal will show progress as percentages, not dollars.
- **Jobs move by drag and drop:** forward one stage once unlocked, back one stage at any time (Dec 14 answer). Not built yet.
- **`cacheComponents` is off** for now, because almost every page depends on who is signed in. Turn it back on later for static screens, with `<Suspense>` around session reads.
- **The Inter font is bundled with the app** (`src/app/fonts`), not loaded from Google, so sign-in never waits on another site.
- **`design-taste-frontend` skill:** used for its spacing, contrast and polish rules only. Its marketing-site checks don't apply to an internal tool.
- **The login brand art ("Laid Courses")** is drawn once on a canvas from a fixed seed. It has no animation loop, loads separately from the form, and falls back to the solid ink color if the canvas fails.
- **The forgot-password page is a placeholder** ("ask an owner") until password-reset emails are set up in Supabase.
