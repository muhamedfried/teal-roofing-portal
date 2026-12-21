-- A third invoice: the walkthrough invoice, made at Final Walkthrough.
-- The job can't move past Final Walkthrough until it has one with its PDF attached.

alter table public.invoices drop constraint if exists invoices_kind_check;
alter table public.invoices add constraint invoices_kind_check check (kind in ('deposit', 'final', 'walkthrough'));

create or replace function private.invoice_gate(p_lead uuid, p_old public.closer_status, p_new public.closer_status)
returns void
language plpgsql
stable security definer
set search_path = ''
as $$
declare
  g record;
begin
  if p_new is null or p_new is not distinct from p_old then return; end if;
  if p_new in ('On Hold', 'Denied', 'Cancelled') or p_old in ('On Hold', 'Denied', 'Cancelled') then return; end if;
  for g in select * from (values ('Approved/Scope Review'::public.closer_status, 'deposit', 'deposit'),
                                 ('Installed'::public.closer_status, 'final', 'final'),
                                 ('Final Walkthrough'::public.closer_status, 'walkthrough', 'walkthrough')) as t (at, kind, word)
  loop
    if coalesce(p_old, 'Contingency Signed') <= g.at and p_new > g.at
       and not exists (select 1 from public.invoices i where i.lead_id = p_lead and i.kind = g.kind and i.file_path is not null)
    then
      raise exception 'Make the % invoice before moving this job past %.', g.word, g.at using errcode = 'P0001';
    end if;
  end loop;
end $$;

create or replace function public.create_invoice(p_lead uuid, p_kind text, p_title text, p_date date, p_terms text, p_items jsonb)
returns public.invoices
language plpgsql
security definer
set search_path = ''
as $$
declare
  l public.leads;
  inv public.invoices;
  clean jsonb := '[]'::jsonb;
  it jsonb;
  d text;
  a numeric;
  n int;
begin
  if not private.can_invoice() then
    raise exception 'Only an owner or ops can make invoices' using errcode = '42501';
  end if;
  select * into l from public.leads where id = p_lead;
  if not found then raise exception 'That job is gone' using errcode = 'P0002'; end if;
  if p_kind not in ('deposit', 'final', 'walkthrough') then raise exception 'Unknown invoice kind' using errcode = 'P0001'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Add at least one line' using errcode = 'P0001';
  end if;
  if jsonb_array_length(p_items) > 30 then raise exception 'Too many lines (30 max)' using errcode = 'P0001'; end if;

  for it in select * from jsonb_array_elements(p_items) loop
    d := trim(coalesce(it ->> 'description', ''));
    begin
      a := round((it ->> 'amount')::numeric, 2);
    exception when others then
      raise exception 'Every line needs an amount' using errcode = 'P0001';
    end;
    if d = '' then raise exception 'Every line needs a description' using errcode = 'P0001'; end if;
    if char_length(d) > 200 then raise exception 'A description is too long' using errcode = 'P0001'; end if;
    if a is null or abs(a) >= 10000000 then raise exception 'Check the amounts' using errcode = 'P0001'; end if;
    clean := clean || jsonb_build_object('description', d, 'amount', a);
  end loop;

  perform pg_advisory_xact_lock(hashtext('invoice:' || p_lead::text));
  select coalesce(max(substring(number from '-(\d+)$')::int), 0) + 1 into n
  from public.invoices where lead_id = p_lead;

  insert into public.invoices (lead_id, kind, number, title, invoice_date, terms, items, total, created_by, created_by_name)
  values (p_lead, p_kind, l.lead_number || '-' || n,
          coalesce(nullif(trim(p_title), ''), case p_kind when 'deposit' then 'Deposit' when 'final' then 'Final payment' else 'Final walkthrough' end),
          coalesce(p_date, (now() at time zone 'America/Chicago')::date),
          coalesce(nullif(trim(p_terms), ''), 'Upon Receipt'),
          clean, (select coalesce(sum((x ->> 'amount')::numeric), 0) from jsonb_array_elements(clean) x),
          auth.uid(), coalesce(private.my_name(), 'Someone'))
  returning * into inv;
  return inv;
end $$;
