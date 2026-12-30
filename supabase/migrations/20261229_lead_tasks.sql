-- Lead tasks (Dec 29, 2026), like GoHighLevel's tasks.
-- A task belongs to one lead: a title, an optional description and a due date and time.
-- It stays open until someone checks it off. No assignee (owner's choice).
-- Owner and ops only, like invoices: closers, managers and setters can't see or change tasks.

create table public.lead_tasks (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  description text check (description is null or char_length(description) <= 2000),
  due_at timestamptz not null,
  done_at timestamptz,
  done_by uuid references public.profiles (id) on delete set null,
  done_by_name text,
  created_by uuid references public.profiles (id) on delete set null,
  created_by_name text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index lead_tasks_lead_idx on public.lead_tasks (lead_id, due_at);
create index lead_tasks_open_idx on public.lead_tasks (due_at) where done_at is null;
create index lead_tasks_created_by_idx on public.lead_tasks (created_by);
create index lead_tasks_done_by_idx on public.lead_tasks (done_by);

create or replace function private.can_task()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$ select private.has_role('owner', 'ops') $$;
revoke all on function private.can_task() from public, anon;
grant execute on function private.can_task() to authenticated;

-- Who made it and who checked it off come from the session, never from the browser.
-- The lead and the creator can't be changed after the task is made.
create or replace function private.lead_tasks_stamp()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  who text;
begin
  select coalesce(nullif(btrim(p.full_name), ''), p.email, '') into who from public.profiles p where p.id = auth.uid();
  new.title := btrim(new.title);
  new.description := nullif(btrim(coalesce(new.description, '')), '');
  if tg_op = 'INSERT' then
    new.created_by := auth.uid();
    new.created_by_name := coalesce(who, '');
    new.created_at := now();
    new.done_at := null;
    new.done_by := null;
    new.done_by_name := null;
  else
    new.id := old.id;
    new.lead_id := old.lead_id;
    new.created_by := old.created_by;
    new.created_by_name := old.created_by_name;
    new.created_at := old.created_at;
    if new.done_at is not null and old.done_at is null then
      new.done_at := now();
      new.done_by := auth.uid();
      new.done_by_name := coalesce(who, '');
    elsif new.done_at is null then
      new.done_by := null;
      new.done_by_name := null;
    else
      new.done_at := old.done_at;
      new.done_by := old.done_by;
      new.done_by_name := old.done_by_name;
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
revoke all on function private.lead_tasks_stamp() from public, anon, authenticated;

create trigger lead_tasks_stamp before insert or update on public.lead_tasks
  for each row execute function private.lead_tasks_stamp();

alter table public.lead_tasks enable row level security;
revoke all on public.lead_tasks from anon, authenticated;
grant select, insert, update, delete on public.lead_tasks to authenticated;

create policy "owner and ops read tasks" on public.lead_tasks for select to authenticated
  using ((select private.can_task()));
create policy "owner and ops add tasks" on public.lead_tasks for insert to authenticated
  with check ((select private.can_task()));
create policy "owner and ops change tasks" on public.lead_tasks for update to authenticated
  using ((select private.can_task())) with check ((select private.can_task()));
create policy "owner and ops delete tasks" on public.lead_tasks for delete to authenticated
  using ((select private.can_task()));

-- Open lead pages and the Tasks page update by themselves.
alter publication supabase_realtime add table public.lead_tasks;
