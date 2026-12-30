-- Setter KPI page, update (Dec 29, 2026): also returns the show rate for this week and this month
-- (stats.showRates), whichever period is open, so the page can show both side by side.
-- Everything else is the same as 20261228_kpi_page.sql.
-- Setter KPI page (Dec 28, 2026): the setter portal's home page.
-- For Today, This week (Mon-Sun) or This month, in Kansas City time:
--   * the leaderboard: leads set per setter (most first; a tie goes to whoever got there first),
--   * one setter's numbers: leads set, leads per day, days worked (days with at least one lead),
--     and inspections whose time has passed: ran, no-show, needs reschedule, waiting on a result.
-- Setters only ever get their own numbers. Owners and admins get the whole team, or one setter.
create or replace function public.kpi_page(p_period text default 'week', p_setter text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_today date := (now() at time zone 'America/Chicago')::date;
  v_period text := case when p_period in ('today', 'week', 'month') then p_period else 'week' end;
  v_start date;
  v_end date; -- exclusive
  v_from timestamptz;
  v_to timestamptz;
  v_is_setter boolean;
  v_is_owner boolean;
  v_who text; -- null = whole team
  v_week_from timestamptz := date_trunc('week', v_today::timestamp) at time zone 'America/Chicago';
  v_month_from timestamptz := date_trunc('month', v_today::timestamp) at time zone 'America/Chicago';
begin
  if not exists (select 1 from public.profiles p where p.id = auth.uid() and p.active and p.role is not null) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  v_is_setter := private.has_role('setter');
  v_is_owner := private.has_role('owner', 'admin');
  if not (v_is_setter or v_is_owner) then raise exception 'Not allowed' using errcode = '42501'; end if;
  v_who := case when v_is_setter then private.my_name() else nullif(trim(coalesce(p_setter, '')), '') end;

  v_start := case v_period when 'today' then v_today when 'week' then date_trunc('week', v_today::timestamp)::date else date_trunc('month', v_today::timestamp)::date end;
  v_end := case v_period when 'today' then v_start + 1 when 'week' then v_start + 7 else (v_start + interval '1 month')::date end;
  v_from := v_start::timestamp at time zone 'America/Chicago';
  v_to := v_end::timestamp at time zone 'America/Chicago';

  return jsonb_build_object(
    'period', v_period,
    'start', v_start,
    'end', v_end,
    'today', v_today,
    'endsAt', v_to,
    'me', case when v_is_setter then v_who else null end,
    'setter', v_who,
    'canEdit', v_is_owner and private.has_role('owner'),
    'prizes', coalesce((select jsonb_agg(k.prize order by k.place) from public.kpi_prizes k), '[]'::jsonb),
    'leaderboard', coalesce((
      select jsonb_agg(jsonb_build_object('setter', t.setter, 'leads', t.n) order by t.n desc, t.last asc)
      from (
        select trim(l.setter) as setter, count(*) as n, max(l.created_at) as last
        from public.leads l
        where trim(coalesce(l.setter, '')) <> '' and l.created_at >= v_from and l.created_at < v_to
        group by trim(l.setter)
      ) t
    ), '[]'::jsonb),
    'setters', coalesce((
      select jsonb_agg(n order by n) from (
        select distinct trim(l.setter) as n from public.leads l where trim(coalesce(l.setter, '')) <> ''
      ) s
    ), '[]'::jsonb),
    'stats', (
      with mine as (
        select l.* from public.leads l
        where v_who is null or lower(trim(coalesce(l.setter, ''))) = lower(v_who)
      ),
      set_in as (
        select (m.created_at at time zone 'America/Chicago')::date as d from mine m
        where m.created_at >= v_from and m.created_at < v_to
      ),
      days as (
        select g::date as d from generate_series(v_start, least(v_end - 1, v_today), interval '1 day') g
      ),
      -- Inspections whose time has passed, sorted into ran / no-show / reschedule / waiting.
      passed as (
        select
          m.inspection_at as at,
          case
            when m.closer_status is not null or m.setter_status in ('Inspection Ran', 'No Damage Found', 'Not Interested', 'Contingency Signed') then 'ran'
            when m.setter_status = 'No Show' then 'noShow'
            when m.setter_status = 'Needs Reschedule' then 'reschedule'
            when m.setter_status in ('New Leads', 'Inspection Set', 'Inspection Scheduled') then 'waiting'
            else 'other'
          end as k
        from mine m
        where m.inspection_at < now() and m.inspection_at >= least(v_from, v_week_from, v_month_from)
      ),
      insp as (
        select p.k from passed p where p.at >= v_from and p.at < v_to
      )
      select jsonb_build_object(
        'leads', (select count(*) from set_in),
        'daysWorked', (select count(distinct d) from set_in),
        'daysSoFar', (select count(*) from days),
        'perDay', coalesce((select jsonb_agg(jsonb_build_object('day', days.d, 'leads', (select count(*) from set_in s where s.d = days.d)) order by days.d) from days), '[]'::jsonb),
        'inspections', jsonb_build_object(
          'ran', (select count(*) from insp where k = 'ran'),
          'noShow', (select count(*) from insp where k = 'noShow'),
          'reschedule', (select count(*) from insp where k = 'reschedule'),
          'waiting', (select count(*) from insp where k = 'waiting')
        ),
        'showRates', jsonb_build_object(
          'week', jsonb_build_object(
            'ran', (select count(*) from passed where at >= v_week_from and k = 'ran'),
            'noShow', (select count(*) from passed where at >= v_week_from and k = 'noShow')
          ),
          'month', jsonb_build_object(
            'ran', (select count(*) from passed where at >= v_month_from and k = 'ran'),
            'noShow', (select count(*) from passed where at >= v_month_from and k = 'noShow')
          )
        )
      )
    )
  );
end $$;
revoke all on function public.kpi_page(text, text) from public, anon;
grant execute on function public.kpi_page(text, text) to authenticated;
