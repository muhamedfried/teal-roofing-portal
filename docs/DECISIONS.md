# Decisions

Assumptions and choices, newest first. Entries below this first one describe the earlier multi-table design and are kept for history.

## 2026-12-14: One `leads` table (replaces the multi-table design)

- **The database is now two tables:** `leads` (everything about a homeowner job) and `profiles` (login accounts). The 19 earlier tables (jobs, contacts, properties, claims, money, events, files, notes, checklist…) were removed at the owner's request: start simple, add tables only when needed.
- **Two status columns on the same row**, named exactly like the Monday groups:
  - `setter_status`: New Leads, No Answer, Inspection Set, Needs Reschedule, No Show, Inspection Ran, No Damage Found, Not Interested, Dead Lead, Contingency Signed.
  - `closer_status`: empty until the contingency is signed, then Contingency Signed → … → Paid / Completed / Closed / Denied / Cancelled (19 in all).
  - Setting the setter status to Contingency Signed starts the closer side automatically (database trigger).
- **No locks:** a lead can be dragged to any closer status. The checklist rules (claim # first, 50% of RCV) are gone for now.
- **No money yet.** RCV, deductible and payments stay in Monday until a small owner-only money table is added.
- **Setter and closer are names (text)**, not links to staff records. "My jobs" matches them to the signed-in person's name. Setters only see leads with their name on them.
- **Notes are running lists** (`setter_notes`, `closer_notes`) with who and when. They're added through `add_lead_note()` and can't be edited or overwritten.
- **Files are a list on the row** (`files`); the files themselves live in the `job-files` storage bucket under the lead's id.
- **Monday import:** 167 rows (31 signed jobs keep TR-1001 to TR-1031; the 136 setter-side leads are TR-1032 to TR-1167). Monday notes went to closer notes on signed jobs and setter notes on the rest.
- Links are now `/ops/leads/TR-1023`. Old `/ops/jobs/...` links redirect.

## 2026-12-14: Lead profile (Milestone 3)

- **Every lead link opens the lead profile at `/ops/jobs/[jobId]`.** That covers board cards, list rows, Needs attention and Today. The profile shares data with the board, so a move or checklist change shows on both straight away.
- **Each checklist item works in the way that fits it:**
  - "Claim # entered": type the claim number and save it.
  - "Shingle color": pick a color.
  - "50% of RCV": recording payments completes it automatically.
  - Everything else: a checkbox, with an Undo.
- **50% of RCV counts every payment**, deductible and ACV checks included (Dec 14 answer).
- **Closers and ops staff can record a payment**, but they see progress only as a %. Dollar totals, the Financials card and estimate dollar amounts are owners only. *Confirm: should non-owners record payments at all?*
- **The Status dropdown offers:** back one stage, the current stage, and the next stage (disabled while locked). It uses the same `checkMove` rule as drag and drop.
- **"Send supplement" only marks the supplement as sent for now.** Emailing the carrier comes with the messaging connection.
- **Shingle lines are samples** (GAF Timberline HDZ, Owens Corning Duration) in `src/config/shingles.ts` until the team confirms what Teal Roofing offers.
- **Files:**
  - Uploads (and drag-and-drop) stay in the browser for this session (mock storage, max 50 MB each), and get a preview.
  - Sample files show "Sample" instead of Open.
  - Deleting asks for confirmation.
  - The last folder you used is remembered.
- **The camera (roof photo / scan document) is Milestone 4** and isn't on the profile yet.
- **The insurance claim card is read-only for now.** Editing it in a side panel comes later.
- **An unknown job ID shows a "No job with ID…" page** with a link back to the Pipeline.

## 2026-12-14: Ops Pipeline (Milestone 2)

- **Sample jobs are around Kansas City** (Overland Park, Olathe, Lee's Summit…), matching teal-roofing.com, not the Texas towns in the original spec.
- **Moving rules live in one pure function, `checkMove`** (src/domain/rules/gating.ts). Drag and drop uses it now; the Status dropdown and Move button will use it too.
  - Forward: one stage, only when every requirement is done.
  - Back: one stage at any time.
  - Never skip a stage.
- **Moving a job back doesn't ask for a reason yet.** The toast says one will be asked for once the lead profile exists.
- **Every card can be dragged** (so jobs can go back), but only valid columns light up and accept the drop. A locked card dropped forward shakes, and a message lists what's missing.
- **Keyboard:** Tab to a card, Space to pick it up, Left/Right to jump columns, Space to drop, Escape to cancel.
- **Dropped cards "settle" in their new column** instead of gliding back with a drop animation. The glide broke the next drag after a card changed columns.
- **Money:** column totals, RCV on cards and the Pipeline RCV tile show for owners only. Everyone else sees counts.
- **"My jobs"** shows an empty state until staff records link a login to a closer or setter.
- **Board settings** (saved view, filters, sort, density, Board/List) are remembered in this browser.
- **The sidebar collapses below 1280px** into a menu button, so the 8-column board has room on tablets.
- **Data is mock and resets on reload.** It comes from `JobsRepository` (src/data/repositories/jobs.ts); the Supabase version will use the same shape.
- **The GoHighLevel "Synced" chip and the review count are stand-ins** until those connections are built.
- **Lead profile links go to a placeholder page** until Milestone 3.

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
