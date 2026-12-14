# Teal Roofing Portal — Front-End Build Prompt (Phase 1)

> **How to use this:** Paste everything below the line into Claude Code at the start of a new, empty project folder. Attach with it: (1) your logo file, (2) your exact brand colors, (3) screenshots or an export of the design screens (Login, Closer Pipeline, Lead Profile), and (4) the Dec 13 meeting notes. Fill in every `[BRACKET]` first. You can also save this file in the repo as `docs/PRODUCT_SPEC.md` so every later session (including the backend) reads the same plan.

---

## 1. Your role and the goal

You are a senior full-stack engineer and product designer. You are building the **front end (UI/UX) of a multi-role SaaS platform** for **Teal Roofing**, an insurance-claim roofing company.

This phase is **front end only**: real screens, real interactions, realistic mock data. **No backend yet.** But the backend will come next, and you (or another session) will build it. So build the front end **as if a real backend is about to be plugged in**: clean domain types, a data-access layer behind interfaces, role-based access designed in from day one, and no business rules buried inside components.

Before you write code:
1. Install and **read the skills in Section 1A** in full.
2. Read this whole document and the attached files.
3. Reply with a short plan: folder structure, the domain types, the order you'll build in, which ideas from the skills you'll use (and which you'll skip and why), and **any questions** where this document is unclear. Do not guess on business rules; ask.
4. After I approve, build milestone by milestone (Section 13). Stop at the end of each milestone so I can review it.

---

## 1A. Skills to install and read first

Install these before planning, then read each skill's `SKILL.md` (and the reference files it points to) end to end:

```bash
# 1) Design taste: layout, type, color and polish rules
npx skills add https://github.com/Leonxlnx/taste-skill --skill "design-taste-frontend"

# 2) Algorithmic art: original generative visuals (p5.js)
npx skills add https://github.com/anthropics/skills --skill "algorithmic-art"
```

If `npx skills` doesn't work in Claude Code, install the taste skill with `/plugin marketplace add Leonxlnx/taste-skill` and then `/plugin install taste-skill@taste-skill`. For algorithmic-art, copy the `skills/algorithmic-art` folder from github.com/anthropics/skills into `.claude/skills/`. Tell me if either install fails; don't skip the skill silently.

**How to apply them here. This is the important part:**
- **This is a work tool, not a landing page.** People will use it all day, every day, to move jobs and find information fast. Clarity, speed and calm beat "wow". When a skill's advice is aimed at marketing pages (hero sections, scroll effects, big photography, shaders, dramatic motion), **don't use it inside the app**.
- **Take from `design-taste-frontend`:** its rules on spacing, alignment, type hierarchy, restrained color, component polish, avoiding generic AI-looking UI, and its multi-width visual check. Use its review/check step at the end of every milestone. Our palette, font (Inter) and layout are already decided (Section 9); the skill sharpens how we execute them, it doesn't replace them.
- **Use `algorithmic-art` in exactly one place:** the **brand panel of the Login page**. Create an **original, subtle generative background** in brand teal and ink. Good fits: slow-drifting overlapping shingle-like rows, soft topographic contour lines, or faint rain/hail streaks. Rules:
  - It sits behind the logo and headline at low contrast; text must stay fully readable (AA contrast).
  - Either static (rendered once on load, seeded so it looks the same each visit) or very slow motion (≤ 1 small change per second). It pauses when the tab is hidden and **is static when `prefers-reduced-motion` is on**.
  - Light on CPU/battery: one `<canvas>`, rendered at device pixel ratio, no frame loop when static. It must not slow down sign-in.
  - Falls back to the solid brand color if canvas fails. Load it with a dynamic import so it never ships inside the app pages.
  - Nowhere else in the app gets generative art. Empty states may use simple line icons instead.

---

## 2. The bigger picture (read this so you understand what we're building)

Teal Roofing does roof replacements paid for by homeowners' insurance claims. A job goes from a door knock → inspection → signed contingency → insurance claim → estimate → supplement → install → final payment. Today this is tracked in **Monday.com** and **GoHighLevel (GHL)**. This portal will replace Monday and become the company's main operating system.

**The full product (long term) has separate portals per role:**

| Portal | Who | What they do | Phase 1 status |
|---|---|---|---|
| **Login** | Everyone | One login page. Email + password decides which portal opens. | **Build fully** |
| **Ops / Closer portal** | Closers, managers, operations staff | Run every job from Contingency Signed to Invoice. Pipeline board, lead profile, gated stage checklist, files, notes. | **Build fully (main focus)** |
| **Owner portal** | Company owners | Company-wide view of every job, money and team performance. | **Build fully** |
| **Sales / Setter portal** | Setters (sales reps) | Leads, inspections, no-shows, getting contingencies signed, handing off to operations. | **Placeholder only** (route + "coming soon" page + nav entry) |
| **Admin settings** | Owner / admin | Users, roles, alert timings, stage requirements. | **Placeholder only** |

**Key business decisions already made (from the Dec 13 meeting). These are rules, not suggestions:**
- **Sales and operations are separate.** Setters must never see operations details after a job is handed off. The setter's goal is to hand the account to operations.
- **The operations workflow has exactly 8 stages**, in this order: Contingency Signed → Claim Filed → Estimate Received → Supplementing → Schedule Job → Pending Install → Installed → Invoice.
- **Jobs are gated.** A job cannot move to the next stage until that stage's requirements are complete. In particular, **a job cannot be scheduled until the shingle color is selected AND 50% of the RCV is collected.**
- **Ordering materials and scheduling the job are separate steps.**
- **A job can't be handed to operations until a claim is officially filed.**
- **Claim number follow-up:** while a contingency is signed but there is no claim number, the **closer** (not the overseas team) must follow up **every other day** until there is one.
- **No-reply escalation:** if the customer doesn't respond for **2 days**, an automatic alert fires and operations contacts the sales rep.
- **All alert timings must be adjustable later**, because they'll change as the company grows.
- **Estimates (Xactimate)** are written to exceed the carrier's scope by adding items the carrier missed: extra waste, ice & water barrier, drip edge, step flashing, headwall flashing, skylight replacement.
- **Google review cards** are handed out after every inspection. The company goal is **500 five-star Google reviews**.
- **Migration:** setters stay on Monday for now. Monday is turned off only after the GHL → portal connection is built and verified.
- **Branding:** teal and black. A duck logo is used today (it may change).

---

## 3. Scope of Phase 1

**Build:**
- Login page with role-based routing (mock auth).
- App shell: sidebar, top bar, global search, notifications bell, user menu, "Synced with GoHighLevel" indicator (mocked).
- Ops / Closer portal: Pipeline board, Pipeline list view, Lead Profile, Calendar (simple), Collections (simple list).
- Owner portal: Overview dashboard, All Jobs, Team, Collections, Reports (simple).
- Placeholder routes for the Setter portal and Admin settings.
- A mock data layer with realistic sample data.

**Do not build yet:** real authentication, a database, the GHL/Monday integrations, real SMS/email, real file storage, payments, e-signature. Design the code so each of these can be plugged in later (see Section 5).

---

## 4. Tech stack

Use this unless you see a strong reason not to (tell me first):
- **Next.js (App Router) + TypeScript (strict)**
- **Tailwind CSS** + **shadcn/ui** components, **lucide-react** icons
- **dnd-kit** for drag-and-drop on the pipeline board
- **TanStack Table** for list/table views
- **react-hook-form + zod** for forms and validation
- **date-fns** for dates
- **Zustand** (or React context) for the in-memory mock store, so actions like moving a job or adding a note update every screen during a session
- **Vitest** for unit tests on business rules; **Playwright** for a few critical flows
- **ESLint + Prettier**

The planned backend (for context only; don't build it now): **Supabase** (Postgres, Auth, Storage, Row Level Security), plus webhooks/jobs for GHL sync and alerts.

---

## 5. Architecture rules (so the backend drops in cleanly)

1. **Domain types live in one place** (`src/domain/`), shared by the UI and, later, by the backend.
2. **All data access goes through repository interfaces** (e.g. `JobsRepository`, `FilesRepository`, `NotesRepository`, `UsersRepository`). Phase 1 ships **mock implementations** that read and write the in-memory store. Later we add Supabase implementations with the same interfaces. **Components never import mock data directly.**
3. **Business rules are pure functions** in `src/domain/rules/`, not inside components. For example: `canAdvance(job)`, `missingRequirements(job)`, `isOverdueForClaimFollowUp(job, now)`, `needsNoReplyEscalation(job, now)`. Unit-test all of them.
4. **Stage requirements are configuration, not code.** Define stages and their requirements in one config file (`src/config/workflow.ts`) so Admin can edit them later without code changes.
5. **Alert timings are configuration** (`src/config/alerts.ts`): claim follow-up every 2 days, no-reply escalation after 2 days, and so on.
6. **Role-based access (RBAC) from day one.** Define roles and permissions in `src/domain/permissions.ts`. Use them to guard routes (middleware), nav items and actions (e.g. who may move a job, who sees money). A setter must never reach operations data, even by typing a URL.
7. **Every meaningful action creates an activity event** (stage moved, requirement checked, file uploaded, note added, photo taken). It shows in the job's activity feed and later becomes the audit log.
8. **Files go through a storage interface** (`upload`, `list`, `delete`, `getUrl`). The mock keeps them in memory (object URLs).
9. **Integration points are stubbed and named:** `ghlSync` (contacts/leads in), `notifications` (SMS/email out), `esign`. Each is a typed interface with a mock that logs to the console.
10. **Money is stored in integer cents.** Dates are ISO strings in UTC, shown in the user's time zone (default America/Chicago).

---

## 6. Domain model (Phase 1 types)

Create TypeScript types for at least these. Add fields if you need them, and tell me what you added.

- **User**: id, name, email, role, avatar initials, active.
- **Role**: `owner` | `manager` | `closer` | `ops` | `setter` | `admin`.
- **Homeowner / Contact**: name, phone, email, preferred contact method, last response date.
- **Property**: address, city, state, zip, roof type, squares, pitch.
- **Job** (the central record): id (e.g. `TR-1047`), homeowner, property, lead source (door knock, referral, GHL…), storm/peril type (hail, wind), setter, closer, current stage, stage history (stage + entered date + who moved it), requirement completions per stage, shingle selection, insurance claim, financials, tags, created date.
- **Stage**: key, name, order, color, requirements list.
- **StageRequirement**: key, label, help text, type (`checkbox` | `shingleColor` | `payment` | `document` | `date`), plus required document folder or amount rule where relevant.
- **InsuranceClaim**: carrier, claim number, date of loss, peril, adjuster name and phone, adjuster meeting date, deductible, mortgage company.
- **Financials**: RCV, ACV, recoverable depreciation, deductible, supplement total, payments received, amount collected, 50%-of-RCV threshold (calculated).
- **Payment**: amount, date, type (ACV check, deductible, supplement, depreciation, final), recorded by.
- **Estimate line item**: description, carrier quantity, our quantity, unit, difference ($), status.
- **ShingleSelection**: manufacturer, product line, color, selected by, date.
- **JobFile**: id, name, folder, type (pdf, jpg, esx…), size, uploaded by, date, status, source (`upload` | `camera` | `scan`).
- **Note / ActivityEvent**: type, text, author, date, related stage.
- **Alert / Task**: type (claim follow-up, no-reply, overdue in stage…), job, assignee, due date, status.
- **Appointment**: type (inspection, adjuster meeting, color pick, delivery, install), job, date/time, assignee.

---

## 7. Workflow and gating rules (the core of the product)

### 7.1 The 8 stages and what each needs before it can move on

| # | Stage | Owner side | Requirements to move to the next stage |
|---|---|---|---|
| 1 | Contingency Signed | Closer | Claim filed with carrier and claim # entered |
| 2 | Claim Filed | Closer | Adjuster meeting completed · Carrier scope uploaded |
| 3 | Estimate Received | Operations | Xactimate written over the carrier scope (uploaded) |
| 4 | Supplementing | Operations | Supplement sent to carrier · **Shingle color selected** · **50% of RCV collected** |
| 5 | Schedule Job | Operations | **Materials ordered** (its own step) · Crew and install date scheduled |
| 6 | Pending Install | Operations | Roof installed · Completion photos uploaded |
| 7 | Installed | Operations | Final invoice sent |
| 8 | Invoice | Operations | Depreciation collected → job closed / paid |

`[CONFIRM]` Show me this table with your questions before you build, in case the team wants changes.

### 7.2 Movement rules
- A job only moves **forward one stage at a time**. No skipping.
- A job can't move until **every requirement for its current stage is complete**. Locked jobs must look locked (lock icon, muted card, "2/3 done · missing: shingle color").
- Moving is possible in three ways, all enforcing the same rule: dragging the card on the board, the **Status dropdown** on the lead profile (locked stages are disabled), and the **"Move to [next stage]"** button in the Current Step card.
- When a job moves, the new stage's checklist starts empty, the move is logged in activity with who and when, and "days in stage" resets.
- `[DECIDE]` Moving backward (e.g. claim denied) and a manager override: not decided yet. Leave a clearly marked TODO and ask me.

### 7.3 Alerts and follow-ups (calculate from mock data; no real sending)
- **Claim # follow-up:** stage = Contingency Signed and no claim # → alert to the **closer** every 2 days. Show as overdue when missed.
- **No-reply escalation:** customer hasn't responded in 2 days → alert, then operations notifies the setter.
- **Stuck in stage:** too many days in a stage (threshold per stage in config) → shows in Needs Attention.
- All thresholds come from `src/config/alerts.ts`.

---

## 8. Screens

The attached design screens are the visual reference. Match their layout and feel, but use real components and make everything work with the mock data.

### 8.1 Login
- Split layout: a brand panel (logo, short headline, tagline "Roof looking rough? Call the duck!") and a sign-in form (email, password, show/hide password, "Keep me signed in", "Forgot password?").
- Stunning but simple: calm, lots of white space, brand teal plus black only.
- The brand panel's background is the generative art from Section 1A.
- Mock auth: seed one user per role (e.g. `owner@teal-roofing.com`, `closer@…`, `ops@…`, `setter@…`, all with password `demo1234`). After sign-in, route by role: owner → Owner portal, closer/manager/ops → Ops portal, setter → Setter placeholder, admin → Admin placeholder.
- Error states: wrong password, unknown email, empty fields.

### 8.2 App shell (all portals)
- Dark sidebar (near-black) with the logo, nav grouped under "Workflow" and "Operations", count badges, and a user card with role and sign-out.
- Top bar: page title and subtitle, global search (homeowner, address, claim #, job ID), notifications bell with alert count, "Synced with GoHighLevel · x min ago" chip (mocked), primary action button.
- Responsive: the sidebar collapses on tablet; the layout works on a phone for field use (especially the lead profile, files and camera).

### 8.3 Ops / Closer portal — Pipeline (main screen)
- **KPI tiles:** Active jobs, Supplements pending ($), Jobs scheduled (next 14 days), Collected this month, 5★ Google reviews vs the 500 goal.
- **Filters:** All jobs / Ready to move / My jobs, plus filters for stage, setter, closer, carrier, storm/peril; a sort; a **Board / List** toggle.
- **Board view:** 8 columns (one per stage), horizontally scrollable. Above the columns, a band labels the **Closer** stages (1–2) and the **Operations** stages (3–8).
  - Column header: stage color dot, name, job count, total RCV.
  - **Job card:** homeowner name (opens the lead profile), hail/wind tag, address, carrier, RCV, setter avatar and name, days in stage (red with "overdue" when flagged), and a gate bar: green "Ready → [next stage]", or amber lock with the first missing requirement and an "x/y" count. Clicking the gate bar lists all missing items.
  - **Drag and drop:** only ready cards can be dragged, and only into the next column. Valid drop targets highlight; invalid ones don't accept the drop. Show a toast after a move with the new checklist.
- **List view:** the same jobs in a sortable table: homeowner, address, stage badge, next requirement, setter, closer, RCV, last update.
- **Needs Attention** panel: alerts from Section 7.3, each with an action button (Log follow-up, Notify rep, Open).
- **Today** panel: today's appointments (inspections, adjuster meetings, color picks, deliveries).

### 8.4 Ops / Closer portal — Lead Profile (job detail)
Breadcrumb back to the pipeline. Then:
1. **Header:** homeowner name, stage badge, "Insurance · Hail" badge, address; a grid of phone, email, setter, closer, lead source (incl. "via GoHighLevel"), roof details. Actions: **Status dropdown** (only the current and next stage are selectable, and only when unlocked), **Call** (tel:), **Text** (sms:), **Send Supplement**.
2. **Claim status chain:** all 8 stages as connected steps: done (check + date), current (highlighted ring, "In progress"), upcoming (gray). Shows "Day N on this job".
3. **Current Step card (most important):** stage name, "Next: [stage]", "x/y done", and the requirement checklist:
   - Plain items are checkboxes.
   - **Shingle color:** a swatch picker (manufacturer/product line + colors from config); picking one completes the item.
   - **50% of RCV:** a progress bar (collected vs. needed), the remaining amount, and a "Record payment" action (amount, type, date).
   - The **"Move to [next stage]"** button stays disabled with a lock and "still needed: …" text until everything is done.
4. **Insurance claim card:** carrier, claim #, date of loss, peril, adjuster and phone, adjuster meeting, mortgage company. Editable in a side sheet.
5. **Financials card:** RCV, recoverable depreciation, deductible, 50% threshold, collected, with a progress bar.
6. **Carrier scope vs. our Xactimate table:** line items with carrier qty, our qty, difference, and the total supplement.
7. **Alerts & follow-ups card:** last customer reply, no-reply rule, claim # follow-up status, why scheduling is locked; an "Adjust timing" link (goes to the Admin placeholder).
8. **Notes & activity feed:** add a note (with @mention UI), newest first, mixed with automatic events.
9. **Job files & photos:**
   - Folders: All, Contracts, Insurance, Estimates, Photos, Measurements (e.g. EagleView), Invoices, each with a count.
   - **Upload** button + drag-and-drop zone (PDF, JPG, PNG, HEIC, Xactimate, EagleView).
   - File cards: thumbnail (image preview for photos, file-type badge otherwise), name, date + who, status. Click to preview; download; delete (with confirm).
   - **Camera:** opens the device webcam or phone camera with `getUserMedia` (rear camera on phones). Two modes: **Roof photo** (saves to Photos) and **Scan document** (saves to the current folder). Captures are stamped with the date and user, appear instantly, and create an activity event. Handle "camera blocked / not available" gracefully.

### 8.5 Ops portal — Calendar and Collections (simple)
- **Calendar:** week/day list of appointments by type and assignee; click opens the job.
- **Collections:** jobs with money outstanding (ACV, deductible, supplement, depreciation), sortable, with totals.

### 8.6 Owner portal
- **Overview:** pipeline count and RCV per stage (bar chart), collected this month vs last, jobs installed, average days per stage (to spot bottlenecks), supplements pending ($), review count vs the 500 goal, and the Needs Attention list company-wide.
- **All Jobs:** the same board and list as the Ops portal across all closers, with the full lead profile.
- **Team:** each setter and closer with jobs, contingencies signed, jobs in each stage, overdue follow-ups.
- **Collections** and **Reports:** simple, read-only versions with date-range filters and CSV export.

### 8.7 Placeholders
- Setter portal and Admin settings: route, nav item, a "Coming in a later phase" page describing what will go there (from Section 2). Setter routes must still be locked away from operations data.

### 8.8 States every screen needs
Loading skeletons, empty states (e.g. "No jobs in this stage"), error states, success toasts, and confirm dialogs for destructive actions.

---

## 9. Design system

- **Colors:** primary brand teal `[YOUR TEAL HEX]` (stand-in used in the mockups: `#0B8A8A`), black/ink `[YOUR BLACK HEX]` (stand-in: `#0F1A1C`), white, and a neutral gray scale. **Keep it calm: one brand color plus black and grays.** The only other colors are the muted per-stage colors (slate, blue, violet, amber, teal, orange, green, ink) and status colors (success, warning, danger), used only for small badges, dots and bars.
- Put all colors in Tailwind theme tokens / CSS variables so the brand can be swapped in one place.
- **Logo:** `/public/brand/logo.svg` (I'll provide it). It's used on the login page and in the sidebar.
- **Type:** Inter. Clear hierarchy: page title 24px bold, card titles 15px semibold, body 14px, meta 12px.
- **Shape:** 8–12px radius, 1px light borders, very soft shadows. No gradients and no emoji in the UI.
- **Accessibility:** WCAG AA contrast, visible keyboard focus, real buttons and labels, drag-and-drop with a keyboard alternative (the Status dropdown and Move button count), touch targets of at least 44px on mobile.

### 9A. Polish for an everyday tool (do these, keep them quiet)
These make the portal feel fast and premium without being flashy:
- **Command palette (⌘K / Ctrl+K):** jump to any job by name, address, claim # or job ID; quick actions ("Record payment", "Add note", "Go to Pipeline").
- **Keyboard shortcuts** for common actions (`/` focus search, `N` new note on a job, `G P` go to pipeline), listed in a `?` help dialog.
- **Undo instead of "Are you sure?"** for reversible actions: after moving a stage, checking an item or deleting a note, show a toast with **Undo** for ~6 seconds. Keep confirm dialogs only for truly destructive actions (deleting files).
- **Optimistic updates:** the UI changes instantly when you act; the mock repository confirms after a short fake delay (and shows an error toast + rollback if it "fails").
- **Drag feel:** the card lifts slightly with a soft shadow; valid columns highlight; invalid columns stay neutral; the drop settles with a short ease. Locked cards give a tiny "nope" shake and the toast lists what's missing.
- **Checklist feel:** checking an item animates the checkmark (≤150 ms); when the last item is done, the Move button turns on with one gentle highlight, with no confetti.
- **Claim chain:** completed segments fill in brand teal; hovering a step shows the date and who completed it.
- **Saved views on the pipeline:** "My jobs", "Overdue", "Ready to move", plus user-saved filter sets, remembered between visits.
- **Density toggle** (comfortable / compact) for the board and tables. Power users will want compact.
- **Hover preview:** hovering a job card for ~400 ms shows a small popover with phone, last note and missing items, without opening the page.
- **Numbers:** tabular figures for money and counts; relative times ("2h ago") with the exact time in a tooltip.
- **Skeletons** that match the real layout (not spinners); sticky table headers; the last-used tab/folder on a job is remembered.
- **Motion rules:** 120–200 ms, ease-out, only for feedback (hover, press, drag, toast, panel open). No parallax, scroll-jacking, glassmorphism, gradient washes, glow effects or animated backgrounds inside the app. Respect `prefers-reduced-motion` everywhere.
- **Dark mode:** design tokens must support it, but ship light mode only in Phase 1 unless I ask.

---

## 10. Mock data

Seed realistic, clearly fake data:
- 2 owners, 1 manager, 2 closers, 2 ops staff, 3 setters, 1 admin.
- **~40 jobs spread across all 8 stages**, in fictional addresses around Plano, Frisco, Allen, McKinney and Prosper, TX; carriers such as State Farm, USAA, Allstate, Farmers, Travelers, Liberty Mutual, Nationwide.
- A mix of ready and locked jobs in every stage, some overdue claim follow-ups, some no-reply alerts.
- One fully detailed showcase job (e.g. "Maria Gonzalez, TR-1047, Supplementing": supplement sent, color not picked, $6,000 of $9,200 collected), with files, photos, estimate lines, notes and history.
- Today's appointments.
- Mock data lives behind the repositories (Section 5), and a "Reset demo data" item in the user menu restores it.

---

## 11. Folder structure (suggested)

```
src/
  app/
    (auth)/login/
    (ops)/pipeline/ · jobs/[jobId]/ · calendar/ · collections/
    (owner)/overview/ · jobs/ · team/ · collections/ · reports/
    (sales)/...           placeholder
    (admin)/settings/      placeholder
  components/   ui/ (shadcn) · layout/ · pipeline/ · job/ · files/ · charts/
  domain/       types.ts · permissions.ts · rules/
  config/       workflow.ts · alerts.ts · shingles.ts
  data/         repositories/ (interfaces) · mock/ (implementations + seed)
  services/     auth · storage · ghlSync · notifications (all mocked)
  lib/          money · dates · utils
docs/           PRODUCT_SPEC.md (this file) · DECISIONS.md
tests/
```

---

## 12. Quality bar (definition of done)

- TypeScript strict, no `any`, lint passes, no console errors.
- Unit tests for every rule in `src/domain/rules/` (gating, 50% RCV, follow-up timing, escalation).
- Playwright tests: sign in as each role and land on the right portal; setter can't open an ops URL; a locked job can't be moved; completing the checklist unlocks it and moving updates the board and profile.
- Works at 1440px, 1024px and 390px widths.
- A `README.md` with how to run it, the demo logins, and where to plug in the backend.
- A `docs/DECISIONS.md` that logs every assumption you made.

---

## 13. Build order (stop for review after each)

1. **Foundation:** install and read the skills (Section 1A), project setup, design tokens, app shell, domain types, workflow config, repositories + mock seed, RBAC + mock login and role routing.
2. **Pipeline:** board with gated drag and drop, list view, filters, KPI tiles, Needs Attention, Today.
3. **Lead Profile:** header, status dropdown, claim chain, Current Step checklist (color picker, payments), claim, financials, estimate table, alerts, notes.
4. **Files & camera:** folders, upload, preview, camera photo and scan.
5. **Owner portal:** overview, all jobs, team, collections, reports.
6. **Polish:** the Section 9A details, responsive pass, empty/loading/error states, accessibility, tests, README.

At the end of **every** milestone, run the `design-taste-frontend` visual check at 1440px, 1024px and 390px and fix serious issues before you hand it to me.

---

## 14. Phase 2 preview (backend; don't build now, but don't block it)

- **Supabase:** Postgres tables matching `src/domain/types.ts`; Row Level Security per role (setters only see their own leads up to hand-off); Supabase Auth replacing mock auth; Storage for job files and photos.
- **GoHighLevel:** webhooks/API to pull leads and contacts in and keep them in sync; hand-off from sales to operations.
- **Monday.com migration:** import existing boards, run both in parallel, then turn Monday off once verified.
- **Automations:** scheduled jobs for claim # follow-ups, 2-day no-reply escalation and stuck-in-stage alerts, sent by SMS/email/in-app.
- **Audit log** from activity events; possibly e-signature for contingency agreements.

---

## 15. Open questions (ask me before deciding)

- Can a job move backward (claim denied, re-inspection)? Who can do it, and is a reason required?
- Should a manager or owner be able to override a locked requirement?
- Which shingle manufacturers, product lines and colors do we offer?
- Does the 50% of RCV include the deductible and ACV checks, or only certain payment types?
- Exactly which roles see money (RCV, collections)?
- Do closers and ops staff share the same portal and permissions, or do they need different views?
- Any additional statuses for setters (e.g. New lead, Inspection set, No-show, Inspected)?
