-- Public setter link (Dec 24, 2026): tealroofingportal.com/s/<link key>
-- Anyone with the link can add a lead without signing in; they pick their name from the setter list.
-- The link key itself is never stored: only its SHA-256, in private.app_secrets (name 'setter_link').
-- To change the link, store a new hash there; the old link stops working at once.

-- Is this the current link key?
create or replace function private.setter_link_ok(p_link text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from private.app_secrets s
    where s.name = 'setter_link'
      and s.sha256 = encode(extensions.digest(coalesce(p_link, ''), 'sha256'), 'hex')
  );
$$;

-- For the Edge Functions (calendar, address search), which run as service_role.
create or replace function public.setter_link_valid(p_link text)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.setter_link_ok(p_link);
$$;
revoke all on function public.setter_link_valid(text) from public, anon, authenticated;
grant execute on function public.setter_link_valid(text) to service_role;

-- The names on the link's setter list: every setter on a lead, plus active setter logins.
create or replace function public.setter_link_names(p_link text)
returns text[] language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.setter_link_ok(p_link) then
    raise exception 'This link doesn''t work anymore. Ask the office for the new one.' using errcode = '42501';
  end if;
  return array(
    select distinct trim(n) from (
      select l.setter as n from public.leads l where l.setter is not null
      union
      select p.full_name from public.profiles p where p.role = 'setter' and p.active
    ) x
    where trim(coalesce(n, '')) <> ''
    order by 1
  );
end $$;
revoke all on function public.setter_link_names(text) from public;
grant execute on function public.setter_link_names(text) to anon, authenticated;

-- Save a lead from the link. Same checks as create_setter_lead (the signed-in form);
-- the setter is the name picked on the link, the source is "Setter link".
create or replace function public.create_link_lead(
  p_link text, p_setter text,
  p_first text, p_last text, p_phone text, p_street text, p_city text, p_state text, p_zip text,
  p_notes text, p_inspection text, p_closer text
)
returns table (id uuid, lead_number text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_setter text := regexp_replace(trim(coalesce(p_setter, '')), '\s+', ' ', 'g');
  v_known text;
  v_first text := trim(coalesce(p_first, ''));
  v_last text := trim(coalesce(p_last, ''));
  v_digits text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_state text := upper(trim(coalesce(p_state, '')));
  v_zip text := trim(coalesce(p_zip, ''));
  v_notes text := nullif(trim(coalesce(p_notes, '')), '');
  v_closer text;
  v_at timestamptz;
  v_dup text;
  new_lead public.leads;
begin
  if not private.setter_link_ok(p_link) then
    raise exception 'This link doesn''t work anymore. Ask the office for the new one.' using errcode = '42501';
  end if;

  if char_length(v_setter) < 2 or char_length(v_setter) > 60 or v_setter !~ '^[[:alpha:]][[:alpha:] .''-]*$' then
    raise exception 'Pick your name.' using errcode = 'P0001';
  end if;
  -- Use the name as already written on the list when it matches (same person, same spelling).
  select n into v_known from unnest(public.setter_link_names(p_link)) n where lower(n) = lower(v_setter) limit 1;
  v_setter := coalesce(v_known, v_setter);

  if v_first = '' or v_last = '' then raise exception 'Add the first and last name.' using errcode = 'P0001'; end if;
  if char_length(v_first) > 60 or char_length(v_last) > 60 then raise exception 'The name is too long.' using errcode = 'P0001'; end if;
  if v_digits like '1%' then v_digits := substr(v_digits, 2); end if;
  if v_digits !~ '^[2-9][0-9]{2}[2-9][0-9]{6}$' then raise exception 'Use a full US phone number.' using errcode = 'P0001'; end if;
  if trim(coalesce(p_street, '')) = '' or trim(coalesce(p_city, '')) = '' then raise exception 'Add the street and city.' using errcode = 'P0001'; end if;
  if char_length(p_street) > 150 or char_length(p_city) > 80 then raise exception 'The address is too long.' using errcode = 'P0001'; end if;
  if v_state !~ '^[A-Z]{2}$' then raise exception 'Use the 2-letter state.' using errcode = 'P0001'; end if;
  if v_zip !~ '^[0-9]{5}$' then raise exception 'Use the 5-digit ZIP.' using errcode = 'P0001'; end if;
  if char_length(coalesce(v_notes, '')) > 2000 then raise exception 'The notes are too long.' using errcode = 'P0001'; end if;

  select p.full_name into v_closer from public.profiles p
  where p.role = 'closer' and p.active and lower(trim(p.full_name)) = lower(trim(coalesce(p_closer, ''))) limit 1;
  if v_closer is null then raise exception 'Pick a closer.' using errcode = 'P0001'; end if;

  begin
    v_at := (p_inspection::timestamp) at time zone 'America/Chicago';
  exception when others then
    raise exception 'Pick the inspection day and time.' using errcode = 'P0001';
  end;
  if v_at < now() - interval '1 hour' then raise exception 'That inspection time has passed. Pick another.' using errcode = 'P0001'; end if;

  perform pg_advisory_xact_lock(hashtext('lead-phone:' || v_digits));
  select l.lead_number into v_dup from public.leads l
  where right(regexp_replace(coalesce(l.phone, ''), '\D', '', 'g'), 10) = v_digits limit 1;
  if v_dup is not null then
    raise exception 'This phone number is already on lead %.', v_dup using errcode = 'P0001', hint = 'duplicate';
  end if;

  insert into public.leads (name, phone, street, city, state, zip, setter, closer, setter_status, inspection_at, lead_source, setter_notes)
  values (
    v_first || ' ' || v_last,
    '(' || substr(v_digits, 1, 3) || ') ' || substr(v_digits, 4, 3) || '-' || substr(v_digits, 7, 4),
    trim(p_street), trim(p_city), v_state, v_zip,
    v_setter, v_closer, 'Inspection Scheduled', v_at, 'Setter link',
    case when v_notes is null then '[]'::jsonb
         else jsonb_build_array(jsonb_build_object('id', gen_random_uuid(), 'text', v_notes, 'author_id', null, 'author_name', v_setter, 'at', now())) end
  )
  returning * into new_lead;

  insert into public.lead_activity (lead_id, kind, author_id, author_name, meta)
  values (new_lead.id, 'form', null, v_setter, jsonb_build_object('form', 'link', 'action', 'created'));

  id := new_lead.id;
  lead_number := new_lead.lead_number;
  return next;
end $$;
revoke all on function public.create_link_lead(text, text, text, text, text, text, text, text, text, text, text, text) from public;
grant execute on function public.create_link_lead(text, text, text, text, text, text, text, text, text, text, text, text) to anon, authenticated;
