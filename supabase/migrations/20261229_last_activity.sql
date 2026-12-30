-- Posting in a lead's activity resets its overdue clock (Dec 29, 2026, owner's request).
-- leads.last_activity_at = when someone last posted a message or reply in the lead's activity.
-- The app counts "days without an update" from whichever is newer: the last status change or this.
-- Only this trigger sets it; nobody can write it directly (no column grant).

alter table public.leads add column last_activity_at timestamptz;

update public.leads l
set last_activity_at = a.at
from (select lead_id, max(created_at) as at from public.lead_activity where kind = 'message' group by lead_id) a
where a.lead_id = l.id;

create or replace function private.lead_activity_touch()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.leads set last_activity_at = new.created_at
  where id = new.lead_id and (last_activity_at is null or last_activity_at < new.created_at);
  return null;
end $$;
revoke all on function private.lead_activity_touch() from public, anon, authenticated;

create trigger lead_activity_touch
  after insert on public.lead_activity
  for each row when (new.kind = 'message')
  execute function private.lead_activity_touch();
