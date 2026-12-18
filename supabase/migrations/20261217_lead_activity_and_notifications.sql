-- Lead activity feed (actions + messages), @mentions for closers, and bell notifications.

-- 1. Activity: one row per action or message on a lead.
create table public.lead_activity (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads (id) on delete cascade,
  kind text not null check (kind in ('message', 'status', 'edit', 'file')),
  author_id uuid references public.profiles (id) on delete set null,
  author_name text not null,
  body text check (body is null or char_length(body) between 1 and 4000),
  meta jsonb not null default '{}'::jsonb,
  parent_id uuid references public.lead_activity (id) on delete cascade,
  mentions uuid[] not null default '{}',
  created_at timestamptz not null default now()
);
create index lead_activity_lead_idx on public.lead_activity (lead_id, created_at desc);
create index lead_activity_parent_idx on public.lead_activity (parent_id) where parent_id is not null;
create index lead_activity_author_idx on public.lead_activity (author_id);

alter table public.lead_activity enable row level security;
revoke all on public.lead_activity from anon, authenticated;
grant select on public.lead_activity to authenticated;

-- Owners, managers, closers and ops read the feed of leads they can see. Setters don't.
create policy "ops read lead activity" on public.lead_activity for select to authenticated
  using ((select private.is_ops()) and exists (select 1 from public.leads l where l.id = lead_id));

-- 2. Notifications for the bell.
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  lead_id uuid not null references public.leads (id) on delete cascade,
  activity_id uuid not null references public.lead_activity (id) on delete cascade,
  kind text not null check (kind in ('mention', 'reply', 'message')),
  actor_name text not null,
  lead_number text not null,
  lead_name text not null,
  preview text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_lead_idx on public.notifications (lead_id);
create index notifications_activity_idx on public.notifications (activity_id);

alter table public.notifications enable row level security;
revoke all on public.notifications from anon, authenticated;
grant select on public.notifications to authenticated;

create policy "read own notifications" on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));

-- 3. Log status changes, detail edits and file changes automatically.
create or replace function private.log_lead_changes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  who uuid := auth.uid();
  who_name text := coalesce(private.my_name(), 'System');
  o jsonb := to_jsonb(old);
  n jsonb := to_jsonb(new);
  changes jsonb := '[]'::jsonb;
  f record;
  x jsonb;
begin
  -- Status changes, one row each.
  if new.closer_status is distinct from old.closer_status then
    insert into public.lead_activity (lead_id, kind, author_id, author_name, meta)
    values (new.id, 'status', who, who_name,
            jsonb_build_object('which', 'closer', 'from', old.closer_status, 'to', new.closer_status));
  end if;
  if new.setter_status is distinct from old.setter_status then
    insert into public.lead_activity (lead_id, kind, author_id, author_name, meta)
    values (new.id, 'status', who, who_name,
            jsonb_build_object('which', 'setter', 'from', old.setter_status, 'to', new.setter_status));
  end if;

  -- Detail edits, grouped into one row.
  for f in
    select * from (values
      ('name', 'Name'), ('phone', 'Phone'), ('email', 'Email'), ('street', 'Street'), ('city', 'City'),
      ('state', 'State'), ('zip', 'ZIP'), ('setter', 'Setter'), ('closer', 'Closer'), ('lead_source', 'Lead source'),
      ('carrier', 'Carrier'), ('claim_number', 'Claim #'), ('inspection_at', 'Inspection'),
      ('next_step', 'Next step'), ('photos_url', 'Photos link')
    ) as t (col, label)
  loop
    if (o -> f.col) is distinct from (n -> f.col) then
      changes := changes || jsonb_build_object('field', f.col, 'label', f.label, 'from', o ->> f.col, 'to', n ->> f.col);
    end if;
  end loop;
  if jsonb_array_length(changes) > 0 then
    insert into public.lead_activity (lead_id, kind, author_id, author_name, meta)
    values (new.id, 'edit', who, who_name, jsonb_build_object('changes', changes));
  end if;

  -- Files added or removed.
  if new.files is distinct from old.files then
    for x in select e from jsonb_array_elements(new.files) e
             where not exists (select 1 from jsonb_array_elements(old.files) p where p ->> 'id' = e ->> 'id')
    loop
      insert into public.lead_activity (lead_id, kind, author_id, author_name, meta)
      values (new.id, 'file', who, who_name, jsonb_build_object('action', 'added', 'name', x ->> 'name', 'folder', x ->> 'folder'));
    end loop;
    for x in select e from jsonb_array_elements(old.files) e
             where not exists (select 1 from jsonb_array_elements(new.files) p where p ->> 'id' = e ->> 'id')
    loop
      insert into public.lead_activity (lead_id, kind, author_id, author_name, meta)
      values (new.id, 'file', who, who_name, jsonb_build_object('action', 'removed', 'name', x ->> 'name', 'folder', x ->> 'folder'));
    end loop;
  end if;

  return null;
end $$;

create trigger leads_log_changes
  after update on public.leads
  for each row execute function private.log_lead_changes();

-- 4. Who can be @mentioned: active closers.
create or replace function public.mention_targets()
returns table (id uuid, name text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, coalesce(nullif(trim(p.full_name), ''), p.email)
  from public.profiles p
  where private.is_ops() and p.role = 'closer' and p.active
  order by 2
$$;

-- 5. Post a message or a reply. Mentions closers; notifies them, and notifies ops when a closer writes.
create or replace function public.post_lead_message(p_lead uuid, p_body text, p_parent uuid default null, p_mentions uuid[] default '{}')
returns public.lead_activity
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  me_name text := private.my_name();
  me_closer boolean := private.has_role('closer');
  l public.leads;
  root public.lead_activity;
  msg public.lead_activity;
  body text := trim(coalesce(p_body, ''));
  tagged uuid[];
  preview text;
begin
  if me is null or not private.is_ops() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  select * into l from public.leads where id = p_lead;
  if not found or not private.can_edit_lead(l.setter) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if body = '' then raise exception 'Write a message first' using errcode = 'P0001'; end if;
  if char_length(body) > 4000 then raise exception 'Message is too long' using errcode = 'P0001'; end if;

  -- Replies hang off the first message of the conversation (one level deep).
  if p_parent is not null then
    select * into root from public.lead_activity where id = p_parent and lead_id = p_lead and kind = 'message';
    if not found then raise exception 'That conversation is gone' using errcode = 'P0002'; end if;
    if root.parent_id is not null then
      select * into root from public.lead_activity where id = root.parent_id;
    end if;
  end if;

  -- Only active closers can be tagged, and not yourself.
  select coalesce(array_agg(p.id), '{}') into tagged
  from public.profiles p
  where p.id = any (coalesce(p_mentions, '{}')) and p.role = 'closer' and p.active and p.id <> me;

  insert into public.lead_activity (lead_id, kind, author_id, author_name, body, parent_id, mentions)
  values (p_lead, 'message', me, coalesce(me_name, 'Someone'), body, root.id, tagged)
  returning * into msg;

  preview := left(regexp_replace(body, '\s+', ' ', 'g'), 140);

  -- Tagged closers.
  insert into public.notifications (user_id, lead_id, activity_id, kind, actor_name, lead_number, lead_name, preview)
  select t, p_lead, msg.id, 'mention', msg.author_name, l.lead_number, l.name, preview
  from unnest(tagged) t;

  -- A reply reaches the closers already in that conversation.
  if root.id is not null then
    insert into public.notifications (user_id, lead_id, activity_id, kind, actor_name, lead_number, lead_name, preview)
    select distinct p.id, p_lead, msg.id, 'reply', msg.author_name, l.lead_number, l.name, preview
    from public.profiles p
    where p.role = 'closer' and p.active and p.id <> me and not (p.id = any (tagged))
      and (p.id = any (root.mentions) or p.id = root.author_id
           or exists (select 1 from public.lead_activity a
                      where a.parent_id = root.id and (a.author_id = p.id or p.id = any (a.mentions))));
  end if;

  -- When a closer writes, every owner, manager and ops login hears about it.
  if me_closer then
    insert into public.notifications (user_id, lead_id, activity_id, kind, actor_name, lead_number, lead_name, preview)
    select p.id, p_lead, msg.id, case when root.id is null then 'message' else 'reply' end,
           msg.author_name, l.lead_number, l.name, preview
    from public.profiles p
    where p.role in ('owner', 'manager', 'ops') and p.active and p.id <> me;
  end if;

  return msg;
end $$;

-- 6. Mark my notifications read (all, or the ones given).
create or replace function public.mark_notifications_read(p_ids uuid[] default null)
returns integer
language sql
security definer
set search_path = ''
as $$
  with done as (
    update public.notifications set read_at = now()
    where user_id = auth.uid() and read_at is null and (p_ids is null or id = any (p_ids))
    returning 1
  )
  select count(*)::int from done
$$;

revoke all on function public.mention_targets() from public, anon;
revoke all on function public.post_lead_message(uuid, text, uuid, uuid[]) from public, anon;
revoke all on function public.mark_notifications_read(uuid[]) from public, anon;
revoke all on function private.log_lead_changes() from public, anon, authenticated;
grant execute on function public.mention_targets() to authenticated;
grant execute on function public.post_lead_message(uuid, text, uuid, uuid[]) to authenticated;
grant execute on function public.mark_notifications_read(uuid[]) to authenticated;

-- 7. Live updates.
do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
end $$;
alter publication supabase_realtime add table public.lead_activity, public.notifications;
