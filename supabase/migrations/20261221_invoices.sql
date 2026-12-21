-- Invoices (Dec 21, 2026).
-- A deposit invoice at Approved/Scope Review and a final invoice at Installed.
-- Owner and ops only: amounts and PDFs are hidden from closers and setters.
-- A job can't move past those statuses until that invoice's PDF exists.

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads (id) on delete cascade,
  kind text not null check (kind in ('deposit', 'final')),
  number text not null unique,
  title text not null check (char_length(title) between 1 and 120),
  invoice_date date not null default (now() at time zone 'America/Chicago')::date,
  terms text not null default 'Upon Receipt' check (char_length(terms) <= 120),
  items jsonb not null check (jsonb_typeof(items) = 'array'),
  total numeric(12, 2) not null,
  file_path text,
  file_size bigint,
  created_by uuid references public.profiles (id) on delete set null,
  created_by_name text not null,
  created_at timestamptz not null default now()
);
create index invoices_lead_idx on public.invoices (lead_id, created_at desc);
create index invoices_created_by_idx on public.invoices (created_by);

alter table public.invoices enable row level security;
revoke all on public.invoices from anon, authenticated;
grant select on public.invoices to authenticated;

create or replace function private.can_invoice()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$ select private.has_role('owner', 'ops') $$;
revoke all on function private.can_invoice() from public, anon;
grant execute on function private.can_invoice() to authenticated;

create policy "owner and ops read invoices" on public.invoices for select to authenticated
  using ((select private.can_invoice()));

-- PDFs live in their own private bucket, not in the job files that closers can open.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('invoices', 'invoices', false, 10485760, array['application/pdf'])
on conflict (id) do nothing;

create policy "owner and ops read invoice pdfs" on storage.objects for select to authenticated
  using (bucket_id = 'invoices' and (select private.can_invoice()));
create policy "owner and ops upload invoice pdfs" on storage.objects for insert to authenticated
  with check (bucket_id = 'invoices' and (select private.can_invoice()));

-- Activity feed entries for invoices (no amounts: closers can read the feed).
alter table public.lead_activity drop constraint if exists lead_activity_kind_check;
alter table public.lead_activity add constraint lead_activity_kind_check
  check (kind in ('message', 'status', 'edit', 'file', 'form', 'invoice'));

-- 1. Create the invoice: checks the lines, adds them up, gives it the next number (TR-1006-1, TR-1006-2 …).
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
  if p_kind not in ('deposit', 'final') then raise exception 'Unknown invoice kind' using errcode = 'P0001'; end if;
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

  -- Numbers never repeat for a job, even if an invoice is later removed.
  perform pg_advisory_xact_lock(hashtext('invoice:' || p_lead::text));
  select coalesce(max(substring(number from '-(\d+)$')::int), 0) + 1 into n
  from public.invoices where lead_id = p_lead;

  insert into public.invoices (lead_id, kind, number, title, invoice_date, terms, items, total, created_by, created_by_name)
  values (p_lead, p_kind, l.lead_number || '-' || n,
          coalesce(nullif(trim(p_title), ''), case p_kind when 'deposit' then 'Deposit' else 'Final payment' end),
          coalesce(p_date, (now() at time zone 'America/Chicago')::date),
          coalesce(nullif(trim(p_terms), ''), 'Upon Receipt'),
          clean, (select coalesce(sum((x ->> 'amount')::numeric), 0) from jsonb_array_elements(clean) x),
          auth.uid(), coalesce(private.my_name(), 'Someone'))
  returning * into inv;
  return inv;
end $$;

-- 2. Attach the PDF once it's uploaded. Only then does it count for moving the job on.
create or replace function public.attach_invoice_pdf(p_invoice uuid, p_path text, p_size bigint)
returns public.invoices
language plpgsql
security definer
set search_path = ''
as $$
declare inv public.invoices;
begin
  if not private.can_invoice() then
    raise exception 'Only an owner or ops can make invoices' using errcode = '42501';
  end if;
  select * into inv from public.invoices where id = p_invoice;
  if not found then raise exception 'That invoice is gone' using errcode = 'P0002'; end if;
  if p_path is distinct from inv.lead_id::text || '/' || inv.number || '.pdf' then
    raise exception 'The PDF must be stored under this invoice' using errcode = 'P0001';
  end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'invoices' and o.name = p_path) then
    raise exception 'The PDF did not upload' using errcode = 'P0001';
  end if;
  update public.invoices set file_path = p_path, file_size = p_size where id = p_invoice returning * into inv;

  insert into public.lead_activity (lead_id, kind, author_id, author_name, meta)
  values (inv.lead_id, 'invoice', auth.uid(), coalesce(private.my_name(), 'Someone'),
          jsonb_build_object('kind', inv.kind, 'number', inv.number));
  return inv;
end $$;

-- Which invoices a job has (kind + number only, no amounts). Anyone who can see the job can ask,
-- so closers see why a job is locked.
create or replace function public.lead_invoice_kinds(p_lead uuid)
returns table (kind text, number text)
language sql
stable
security definer
set search_path = ''
as $$
  select i.kind, i.number
  from public.invoices i
  join public.leads l on l.id = i.lead_id
  where i.lead_id = p_lead and i.file_path is not null and private.can_edit_lead(l.setter)
  order by i.created_at
$$;

revoke all on function public.create_invoice(uuid, text, text, date, text, jsonb) from public, anon;
revoke all on function public.attach_invoice_pdf(uuid, text, bigint) from public, anon;
revoke all on function public.lead_invoice_kinds(uuid) from public, anon;
grant execute on function public.create_invoice(uuid, text, text, date, text, jsonb) to authenticated;
grant execute on function public.attach_invoice_pdf(uuid, text, bigint) to authenticated;
grant execute on function public.lead_invoice_kinds(uuid) to authenticated;

-- 3. The lock: a job can't go past Approved/Scope Review without a deposit invoice,
-- or past Installed without a final invoice. Going back, on hold, denied or cancelled is always allowed.
create or replace function private.invoice_gate(p_lead uuid, p_old public.closer_status, p_new public.closer_status)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  g record;
begin
  if p_new is null or p_new is not distinct from p_old then return; end if;
  if p_new in ('On Hold', 'Denied', 'Cancelled') or p_old in ('On Hold', 'Denied', 'Cancelled') then return; end if;
  for g in select * from (values ('Approved/Scope Review'::public.closer_status, 'deposit', 'deposit'),
                                 ('Installed'::public.closer_status, 'final', 'final')) as t (at, kind, word)
  loop
    if coalesce(p_old, 'Contingency Signed') <= g.at and p_new > g.at
       and not exists (select 1 from public.invoices i where i.lead_id = p_lead and i.kind = g.kind and i.file_path is not null)
    then
      raise exception 'Make the % invoice before moving this job past %.', g.word, g.at using errcode = 'P0001';
    end if;
  end loop;
end $$;
revoke all on function private.invoice_gate(uuid, public.closer_status, public.closer_status) from public, anon, authenticated;

create or replace function private.leads_invoice_lock()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.invoice_gate(new.id, old.closer_status, new.closer_status);
  return new;
end $$;

create trigger leads_invoice_lock
  before update of closer_status on public.leads
  for each row execute function private.leads_invoice_lock();

-- Live updates so the lock lifts on screen as soon as the invoice is made.
alter publication supabase_realtime add table public.invoices;
