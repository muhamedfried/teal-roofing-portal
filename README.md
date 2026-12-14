# Teal Roofing Portal

Next.js 16 (App Router, TypeScript strict) + Tailwind CSS 4 + Supabase Auth.

**Phase 1, step 1:** the login page plus one blank page per portal. Each page checks who is signed in and what their role is.

## Run it

```bash
npm install
npm run dev
```

Open http://localhost:3000. You'll be sent to `/login`.

`.env.local` already points at the Supabase project **Teal Roofing Portal** (`gifbroqbvdnvjbznezig`). It holds only the public (publishable) key. Never add the service-role key to this app.

## How sign-in works

1. A person types their email and password. Nobody picks a role.
2. `signIn` (`src/app/login/actions.ts`) checks them with Supabase.
3. The app calls the database function `my_portal()`, which returns the person's role, then redirects:

| Role | Lands on |
|---|---|
| owner | `/owner/overview` |
| manager, closer, ops | `/ops/pipeline` |
| setter | `/sales` |
| admin | `/admin/settings` |
| no role set yet | `/no-access` |

4. `src/proxy.ts` runs before every page:
   - It refreshes the session.
   - It sends signed-out visitors to `/login?next=…`.
   - It sends anyone who opens a portal they can't use back to their own (for example, a setter who types `/ops/pipeline`).
5. Each page checks again with `requireAccess()`. In the database, Row Level Security protects the data itself.

All routing rules live in `src/domain/roles.ts` and are unit-tested (`npm test`).

## Add a person

1. Supabase dashboard → Authentication → Users → **Invite user**.
2. Set their role in the **Table Editor** → `profiles` → `role`. Only an owner or admin can change roles, and nobody can change their own.
3. They open the invite email, set a password, and sign in.

## Supabase settings still to change (dashboard)

- Authentication → Sign In / Providers: **turn off "Allow new users to sign up"**. This makes it invite-only.
- Authentication → Hooks → Custom Access Token: choose `public.custom_access_token_hook`. This puts the role in the login token, so pages skip one database call. The app works without it.
- Authentication → URL Configuration: add your local and live site URLs so invite links point at this app.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start locally |
| `npm run build` | Production build |
| `npm test` | Role and routing tests (Vitest) |
| `npm run typecheck` | TypeScript check |
| `npm run lint` | ESLint |

## Layout

```
src/
  proxy.ts                  route guard + session refresh (Next 16's renamed middleware)
  domain/roles.ts           roles, portal for each role, who can open what
  lib/supabase/server.ts    Supabase client for server code
  lib/auth/session.ts       getCurrentUser(), requireAccess()
  app/login/                page, form, server actions, brand art
  app/owner|ops|sales|admin blank portal pages
  components/               shared UI
tests/                      unit tests
docs/DECISIONS.md           assumptions and choices
```
