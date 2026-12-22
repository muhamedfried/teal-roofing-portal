-- Job files can now hold links (e.g. a CompanyCam document) as well as uploaded files.
-- A link entry has "url" and kind "link" instead of a storage "path".

create or replace function public.add_lead_link(p_lead uuid, p_name text, p_url text, p_folder text default 'Insurance')
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare l public.leads; f jsonb; n text := trim(coalesce(p_name, '')); u text := trim(coalesce(p_url, ''));
begin
  select * into l from public.leads where id = p_lead;
  if not found or not private.can_edit_lead(l.setter) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if u !~ '^https://[^\s<>"]+$' or char_length(u) > 2000 then raise exception 'Use a full https:// link' using errcode = 'P0001'; end if;
  if n = '' then n := regexp_replace(u, '^https://([^/]+).*$', '\1'); end if;
  if char_length(n) > 200 then raise exception 'The name is too long' using errcode = 'P0001'; end if;
  if coalesce(p_folder, '') not in ('Contracts', 'Insurance', 'Estimates', 'Photos', 'Measurements', 'Invoices') then
    raise exception 'Unknown folder' using errcode = 'P0001';
  end if;
  f := jsonb_build_object('id', gen_random_uuid(), 'kind', 'link', 'name', n, 'url', u, 'folder', p_folder,
                          'author_id', auth.uid(), 'author_name', coalesce(private.my_name(), 'Someone'), 'at', now());
  update public.leads set files = f || files, updated_at = now() where id = p_lead;
  return f;
end $$;

revoke all on function public.add_lead_link(uuid, text, text, text) from public, anon;
grant execute on function public.add_lead_link(uuid, text, text, text) to authenticated;

-- Removing works for links too; it returns the storage path to delete, or null for a link.
create or replace function public.remove_lead_file(p_lead uuid, p_file uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare l public.leads; x jsonb;
begin
  select * into l from public.leads where id = p_lead;
  if not found or not private.can_edit_lead(l.setter) then raise exception 'Not allowed' using errcode = '42501'; end if;
  select e into x from jsonb_array_elements(l.files) e where e ->> 'id' = p_file::text;
  if x is null then raise exception 'That file is already gone' using errcode = 'P0002'; end if;
  update public.leads set files = (select coalesce(jsonb_agg(e), '[]'::jsonb) from jsonb_array_elements(l.files) e where e ->> 'id' <> p_file::text),
    updated_at = now() where id = p_lead;
  return x ->> 'path';
end $$;
