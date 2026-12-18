-- GoHighLevel form intake: the setter form creates or updates a lead, the closer form updates it.
-- Called only by the ghl-webhook Edge Function (service role). Every submission is kept as received.

alter table public.leads add column if not exists ghl_contact_id text;
create unique index if not exists leads_ghl_contact_id_key on public.leads (ghl_contact_id) where ghl_contact_id is not null;
create index if not exists leads_phone_digits_idx on public.leads (right(regexp_replace(coalesce(phone, ''), '\D', '', 'g'), 10));
create index if not exists leads_email_lower_idx on public.leads (lower(email));

-- The app never writes this column.
revoke update (ghl_contact_id) on public.leads from authenticated;

-- Raw submissions, for checking field names and replaying if a mapping changes.
create table if not exists private.ghl_submissions (
  id bigint generated always as identity primary key,
  received_at timestamptz not null default now(),
  form text not null,
  payload jsonb not null,
  lead_id uuid references public.leads (id) on delete set null,
  action text,
  filled text[],
  error text
);

-- Feed entries for form submissions.
alter table public.lead_activity drop constraint if exists lead_activity_kind_check;
alter table public.lead_activity add constraint lead_activity_kind_check check (kind in ('message', 'status', 'edit', 'file', 'form'));

-- Who to credit in the feed when no one is signed in (e.g. "GoHighLevel").
create or replace function private.log_lead_changes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  who uuid := auth.uid();
  who_name text := coalesce(private.my_name(), nullif(current_setting('teal.actor', true), ''), 'System');
  o jsonb := to_jsonb(old);
  n jsonb := to_jsonb(new);
  changes jsonb := '[]'::jsonb;
  f record;
  x jsonb;
begin
  -- Form intake writes its own single "form" entry instead.
  if current_setting('teal.quiet', true) = 'on' then
    return null;
  end if;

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

-- Finds a value in a GHL payload by any of several key names, at the top level, under "contact",
-- "customData" or "triggerData". Key names are compared without case, spaces or punctuation.
create or replace function private.ghl_pick(p jsonb, keys text[])
returns text
language sql
immutable
set search_path = ''
as $$
  with wanted as (select lower(regexp_replace(k, '[^a-zA-Z0-9]', '', 'g')) as k, ord from unnest(keys) with ordinality as u (k, ord)),
  scopes as (
    select 1 as depth, p as obj
    union all select 2, p -> 'contact' where jsonb_typeof(p -> 'contact') = 'object'
    union all select 3, p -> 'customData' where jsonb_typeof(p -> 'customData') = 'object'
    union all select 4, p -> 'triggerData' where jsonb_typeof(p -> 'triggerData') = 'object'
  ),
  found as (
    select w.ord, s.depth, nullif(trim(e.value #>> '{}'), '') as v
    from scopes s
    cross join lateral jsonb_each(s.obj) e
    join wanted w on w.k = lower(regexp_replace(e.key, '[^a-zA-Z0-9]', '', 'g'))
    where jsonb_typeof(e.value) in ('string', 'number')
  )
  select v from found where v is not null order by ord, depth limit 1
$$;

create or replace function private.ghl_time(v text)
returns timestamptz
language plpgsql
stable
set search_path = ''
set timezone = 'America/Chicago' -- a time with no zone is Kansas City time
as $$
begin
  if v is null then return null; end if;
  -- "Dec 20th 2026, 10:00 am" style: drop the ordinal suffix.
  return regexp_replace(v, '(\d)(st|nd|rd|th)\y', '\1', 'gi')::timestamptz;
exception when others then
  return null;
end $$;

-- Create or update a lead from one GHL form submission.
create or replace function public.ghl_ingest(p_form text, p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_form text := case when lower(coalesce(p_form, '')) = 'closer' then 'closer' else 'setter' end;
  sub_id bigint;
  cid text := coalesce(private.ghl_pick(p_payload, array['contact_id', 'contactId']), nullif(p_payload #>> '{contact,id}', ''));
  v_first text := private.ghl_pick(p_payload, array['first_name', 'firstName']);
  v_last text := private.ghl_pick(p_payload, array['last_name', 'lastName']);
  v jsonb;
  digits text;
  l public.leads;
  v_filled text[] := '{}';
  v_action text;
  col text;
begin
  insert into private.ghl_submissions (form, payload) values (v_form, p_payload) returning id into sub_id;

  begin

  v := jsonb_strip_nulls(jsonb_build_object(
    'name', coalesce(private.ghl_pick(p_payload, array['full_name', 'fullName', 'name', 'contact_name']), nullif(trim(concat_ws(' ', v_first, v_last)), '')),
    'phone', private.ghl_pick(p_payload, array['phone', 'phone_number', 'phoneNumber', 'mobile']),
    'email', lower(private.ghl_pick(p_payload, array['email', 'email_address'])),
    'street', private.ghl_pick(p_payload, array['address1', 'address', 'street', 'street_address', 'full_address']),
    'city', private.ghl_pick(p_payload, array['city']),
    'state', private.ghl_pick(p_payload, array['state']),
    'zip', private.ghl_pick(p_payload, array['postal_code', 'postalCode', 'zip', 'zip_code', 'zipcode']),
    'lead_source', private.ghl_pick(p_payload, array['lead_source', 'contact_source', 'source']),
    'setter', private.ghl_pick(p_payload, array['setter', 'setter_name']),
    'closer', private.ghl_pick(p_payload, array['closer', 'closer_name', 'assigned_closer']),
    'carrier', private.ghl_pick(p_payload, array['carrier', 'insurance_carrier', 'insurance_company', 'insurance']),
    'claim_number', private.ghl_pick(p_payload, array['claim_number', 'claim_no', 'claim', 'claim_#']),
    'inspection_at', private.ghl_time(private.ghl_pick(p_payload, array['inspection_date', 'inspection_date_time', 'inspection_time', 'appointment_date', 'appointment_time'])),
    'next_step', private.ghl_pick(p_payload, array['next_step']),
    'photos_url', private.ghl_pick(p_payload, array['companycam', 'company_cam', 'photos_url', 'photos'])
  ));
  digits := right(regexp_replace(coalesce(v ->> 'phone', ''), '\D', '', 'g'), 10);

  -- 1. GHL contact ID, 2. phone (last 10 digits), 3. email.
  if cid is not null then
    select * into l from public.leads where ghl_contact_id = cid;
  end if;
  if l.id is null and length(digits) = 10 then
    select * into l from public.leads where right(regexp_replace(coalesce(phone, ''), '\D', '', 'g'), 10) = digits order by created_at limit 1;
  end if;
  if l.id is null and v ? 'email' then
    select * into l from public.leads where lower(email) = v ->> 'email' order by created_at limit 1;
  end if;

  perform set_config('teal.quiet', 'on', true);

  if l.id is null then
    insert into public.leads (name, phone, email, street, city, state, zip, lead_source, setter, closer, carrier,
                              claim_number, inspection_at, next_step, photos_url, ghl_contact_id)
    values (coalesce(v ->> 'name', v ->> 'phone', v ->> 'email', 'New lead'), v ->> 'phone', v ->> 'email', v ->> 'street', v ->> 'city',
            v ->> 'state', v ->> 'zip', v ->> 'lead_source', v ->> 'setter', v ->> 'closer', v ->> 'carrier',
            v ->> 'claim_number', (v ->> 'inspection_at')::timestamptz, v ->> 'next_step', v ->> 'photos_url', cid)
    returning * into l;
    v_action := 'created';
    select coalesce(array_agg(k order by k), '{}') into v_filled from jsonb_object_keys(v) k;
  else
    -- Fill only what's empty; never overwrite what the team typed.
    for col in select jsonb_object_keys(v) loop
      if nullif(trim(coalesce(to_jsonb(l) ->> col, '')), '') is null then
        v_filled := v_filled || col;
      end if;
    end loop;
    update public.leads set
      name = case when 'name' = any (v_filled) then v ->> 'name' else name end,
      phone = case when 'phone' = any (v_filled) then v ->> 'phone' else phone end,
      email = case when 'email' = any (v_filled) then v ->> 'email' else email end,
      street = case when 'street' = any (v_filled) then v ->> 'street' else street end,
      city = case when 'city' = any (v_filled) then v ->> 'city' else city end,
      state = case when 'state' = any (v_filled) then v ->> 'state' else state end,
      zip = case when 'zip' = any (v_filled) then v ->> 'zip' else zip end,
      lead_source = case when 'lead_source' = any (v_filled) then v ->> 'lead_source' else lead_source end,
      setter = case when 'setter' = any (v_filled) then v ->> 'setter' else setter end,
      closer = case when 'closer' = any (v_filled) then v ->> 'closer' else closer end,
      carrier = case when 'carrier' = any (v_filled) then v ->> 'carrier' else carrier end,
      claim_number = case when 'claim_number' = any (v_filled) then v ->> 'claim_number' else claim_number end,
      inspection_at = case when 'inspection_at' = any (v_filled) then (v ->> 'inspection_at')::timestamptz else inspection_at end,
      next_step = case when 'next_step' = any (v_filled) then v ->> 'next_step' else next_step end,
      photos_url = case when 'photos_url' = any (v_filled) then v ->> 'photos_url' else photos_url end,
      ghl_contact_id = coalesce(ghl_contact_id, cid)
    where id = l.id
    returning * into l;
    v_action := 'updated';
  end if;

  perform set_config('teal.quiet', 'off', true);

  insert into public.lead_activity (lead_id, kind, author_name, meta)
  values (l.id, 'form', 'GoHighLevel', jsonb_build_object('form', v_form, 'action', v_action, 'filled', to_jsonb(v_filled)));

  update private.ghl_submissions s set lead_id = l.id, action = v_action, filled = v_filled where s.id = sub_id;

  return jsonb_build_object('ok', true, 'action', v_action, 'lead', l.lead_number, 'filled', to_jsonb(v_filled));

  exception when others then
    -- Keep the submission so nothing is lost; the error shows what to fix.
    update private.ghl_submissions s set error = sqlerrm where s.id = sub_id;
    return jsonb_build_object('ok', false, 'error', sqlerrm);
  end;
end $$;

revoke all on function public.ghl_ingest(text, jsonb) from public, anon, authenticated;
grant execute on function public.ghl_ingest(text, jsonb) to service_role;
revoke all on function private.ghl_pick(jsonb, text[]) from public, anon, authenticated;
revoke all on function private.ghl_time(text) from public, anon, authenticated;
