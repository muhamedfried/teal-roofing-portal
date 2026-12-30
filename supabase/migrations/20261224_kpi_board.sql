-- Setter KPI board (Dec 24, 2026): a weekly leaderboard of leads added per setter,
-- with prizes for 1st, 2nd and 3rd that the owner sets (they carry over week to week).
-- Points are worked out in the app (src/config/kpi.ts); the database counts leads.

create table if not exists public.kpi_prizes (
  place smallint primary key check (place between 1 and 3),
  prize text not null default '' check (char_length(prize) <= 80),
  updated_at timestamptz not null default now()
);
alter table public.kpi_prizes enable row level security; -- no direct access: read with kpi_board(), change with set_kpi_prizes()
insert into public.kpi_prizes (place) values (1), (2), (3) on conflict do nothing;

-- The board for one week (Monday to Sunday, Kansas City time); this week when p_week is null.
-- Open to any signed-in portal user, or anyone holding the public setter link. Names and counts only.
create or replace function public.kpi_board(p_week date default null, p_link text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_start date := date_trunc('week', coalesce(p_week::timestamp, now() at time zone 'America/Chicago'))::date;
  v_from timestamptz := v_start::timestamp at time zone 'America/Chicago';
  v_to timestamptz := (v_start + 7)::timestamp at time zone 'America/Chicago';
  v_signed_in boolean := exists (select 1 from public.profiles p where p.id = auth.uid() and p.active and p.role is not null);
begin
  if not v_signed_in and not private.setter_link_ok(p_link) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'week', v_start,
    'thisWeek', date_trunc('week', now() at time zone 'America/Chicago')::date,
    'endsAt', v_to,
    -- Most leads first; a tie goes to whoever reached that count first.
    'rows', coalesce((
      select jsonb_agg(jsonb_build_object('setter', t.setter, 'leads', t.n) order by t.n desc, t.last asc)
      from (
        select trim(l.setter) as setter, count(*) as n, max(l.created_at) as last
        from public.leads l
        where trim(coalesce(l.setter, '')) <> '' and l.created_at >= v_from and l.created_at < v_to
        group by trim(l.setter)
      ) t
    ), '[]'::jsonb),
    'prizes', coalesce((select jsonb_agg(jsonb_build_object('place', k.place, 'prize', k.prize) order by k.place) from public.kpi_prizes k), '[]'::jsonb),
    'canEdit', v_signed_in and private.has_role('owner')
  );
end $$;
revoke all on function public.kpi_board(date, text) from public;
grant execute on function public.kpi_board(date, text) to anon, authenticated;

-- Owners set the three prizes.
create or replace function public.set_kpi_prizes(p_first text, p_second text, p_third text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.has_role('owner') then raise exception 'Only owners can set prizes' using errcode = '42501'; end if;
  if char_length(coalesce(p_first, '')) > 80 or char_length(coalesce(p_second, '')) > 80 or char_length(coalesce(p_third, '')) > 80 then
    raise exception 'Keep each prize under 80 characters.' using errcode = 'P0001';
  end if;
  update public.kpi_prizes k set prize = trim(coalesce(v.prize, '')), updated_at = now()
  from (values (1, p_first), (2, p_second), (3, p_third)) as v(place, prize)
  where k.place = v.place;
end $$;
revoke all on function public.set_kpi_prizes(text, text, text) from public, anon;
grant execute on function public.set_kpi_prizes(text, text, text) to authenticated;
