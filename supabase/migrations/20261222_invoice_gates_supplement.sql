-- Invoice locks moved (Dec 22, 2026): the deposit invoice is now made at Supplement
-- (a job can't reach Deposit Collected without it), and the final invoice at Installed.
-- The walkthrough lock at Final Walkthrough is removed; old walkthrough invoices stay as they are.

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
  for g in select * from (values ('Supplement'::public.closer_status, 'deposit', 'deposit'),
                                 ('Installed'::public.closer_status, 'final', 'final')) as t (at, kind, word)
  loop
    if coalesce(p_old, 'Contingency Signed') <= g.at and p_new > g.at
       and not exists (select 1 from public.invoices i where i.lead_id = p_lead and i.kind = g.kind and i.file_path is not null)
    then
      raise exception 'Make the % invoice before moving this job past %.', g.word, g.at using errcode = 'P0001';
    end if;
  end loop;
end $$;
