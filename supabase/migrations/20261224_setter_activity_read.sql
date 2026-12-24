-- Setters can read the activity on their own leads (status moves, edits, files, messages),
-- so the setter portal's lead page shows the same "Notes & activity" as ops. Read only.
-- Invoice entries stay hidden: invoices are for owners and ops.
-- "Their own leads" comes from the leads read policy (can_edit_lead) inside the EXISTS.
create policy "setters read activity on their leads"
  on public.lead_activity
  for select
  to authenticated
  using (
    (select private.has_role(variadic array['setter'::app_role]))
    and kind <> 'invoice'
    and exists (select 1 from public.leads l where l.id = lead_activity.lead_id)
  );
