-- Colors picked at Deposit Collected (all optional, typed in): shingles, drip edge, vents.
alter table public.leads
  add column if not exists shingle_color text check (char_length(shingle_color) <= 100),
  add column if not exists drip_edge_color text check (char_length(drip_edge_color) <= 100),
  add column if not exists vent_color text check (char_length(vent_color) <= 100);

-- Same rule as the other details: whoever can edit the lead can set them.
grant update (shingle_color, drip_edge_color, vent_color) on public.leads to authenticated;

-- Color changes show in the Activity tab like other detail edits.
CREATE OR REPLACE FUNCTION private.log_lead_changes()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  who uuid := auth.uid();
  who_name text := coalesce(private.my_name(), nullif(current_setting('teal.actor', true), ''), 'System');
  o jsonb := to_jsonb(old);
  n jsonb := to_jsonb(new);
  changes jsonb := '[]'::jsonb;
  f record;
  x jsonb;
begin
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
      ('next_step', 'Next step'), ('photos_url', 'Photos link'),
      ('shingle_color', 'Shingle color'), ('drip_edge_color', 'Drip edge color'), ('vent_color', 'Vent color')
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
end $function$;
