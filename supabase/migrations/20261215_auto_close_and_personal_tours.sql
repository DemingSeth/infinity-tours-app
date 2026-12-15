-- December 15, 2026: two changes, run together in the SQL editor.
--
-- 1. Tours move to Tour Complete on their own (Jenn's request, approved by Amy).
--    Every night just after midnight Utah time, a Signed or On Tour tour whose
--    last day is over is set to Tour Complete ('closed'). The last day is
--    end_date, else start_date for a one-day tour. Quotes are left alone. A tour
--    with no dates at all is left alone (the companion data file fills the
--    dates for the tours that only have the typed Dates text).
--
-- 2. Personal tours (Linda's request). A staff member can mark a tour as
--    personal (a family reunion, a trip that is not an Infinity tour). Only the
--    person who owns it can see it or edit it: it does not show to admins, to
--    anyone listed on it, or in anyone else's All Tours. Its share links and
--    access codes keep working, so family members can still open the itinerary.
--
-- Safe to run more than once.

-- ── 2a. The flag ────────────────────────────────────────────────────────────
alter table public.tours add column if not exists is_personal boolean not null default false;

-- ── 2b. Who can see a tour ──────────────────────────────────────────────────
-- True when the tour is not personal, or the user owns it.
create or replace function public.can_view_tour(p_tour uuid, p_user uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select exists (
    select 1 from tours t
     where t.id = p_tour
       and (not t.is_personal or (p_user is not null and t.tour_host_id = p_user))
  );
$$;
revoke all on function public.can_view_tour(uuid, uuid) from public, anon;
grant execute on function public.can_view_tour(uuid, uuid) to authenticated;

-- Editing: a personal tour is editable by its owner only (no admin or listed
-- staff access). Everything else is unchanged from 20260928_can_edit_tour_loose_match.
create or replace function public.can_edit_tour(p_tour uuid, p_user uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select p_user is not null and exists (
    select 1
      from tours t
      left join tour_hosts me on me.id = p_user
     where t.id = p_tour
       and (
         t.tour_host_id = p_user
         or (
           not t.is_personal
           and (
             public.is_admin(p_user)
             or exists (
               select 1
                 from jsonb_array_elements(coalesce(t.consultants, '[]'::jsonb) || coalesce(t.tour_hosts_list, '[]'::jsonb)) p
                where (p->>'id') = p_user::text
                   or (nullif(trim(me.email), '') is not null and lower(trim(coalesce(p->>'contact', ''))) = lower(trim(me.email)))
                   or (nullif(trim(me.name), '') is not null and lower(trim(coalesce(p->>'name', ''))) = lower(trim(me.name)))
             )
           )
         )
       )
  );
$$;

-- Read policies. Every one of these was "true" for signed-in users.
drop policy if exists "Authenticated users read all tours" on public.tours;
create policy "Authenticated users read all tours" on public.tours
  for select to authenticated
  using (not is_personal or tour_host_id = auth.uid());

drop policy if exists "Read agenda days for accessible tours" on public.agenda_days;
create policy "Read agenda days for accessible tours" on public.agenda_days
  for select to authenticated using (public.can_view_tour(tour_id));

drop policy if exists "Read agenda items for accessible tours" on public.agenda_items;
create policy "Read agenda items for accessible tours" on public.agenda_items
  for select to authenticated using (public.can_view_tour(tour_id));

drop policy if exists "Read feedback" on public.agenda_feedback;
create policy "Read feedback" on public.agenda_feedback
  for select to authenticated using (public.can_view_tour(tour_id));

drop policy if exists "Read participant groups" on public.participant_groups;
create policy "Read participant groups" on public.participant_groups
  for select to authenticated using (public.can_view_tour(tour_id));

drop policy if exists "Read participant group members" on public.participant_group_members;
create policy "Read participant group members" on public.participant_group_members
  for select to authenticated using (
    exists (select 1 from public.participant_groups g
             where g.id = participant_group_members.group_id
               and public.can_view_tour(g.tour_id))
  );

drop policy if exists "Read post trip" on public.post_trip;
create policy "Read post trip" on public.post_trip
  for select to authenticated using (public.can_view_tour(tour_id));

drop policy if exists "Read post trip reviews" on public.post_trip_reviews;
create policy "Read post trip reviews" on public.post_trip_reviews
  for select to authenticated using (public.can_view_tour(tour_id));

drop policy if exists "Read tour members" on public.tour_members;
create policy "Read tour members" on public.tour_members
  for select to authenticated using (public.can_view_tour(tour_id));

drop policy if exists "Read tour notes" on public.tour_notes;
create policy "Read tour notes" on public.tour_notes
  for select to authenticated using (public.can_view_tour(tour_id));
-- tour_confirmations already reads through can_edit_tour, which now covers it.

-- ── 2c. Only the owner can switch a tour between personal and Infinity ──────
-- Without this, someone listed on an Infinity tour could mark it personal and
-- hide it from everyone else. The owner-change guard is unchanged.
create or replace function public.guard_tour_owner_change()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if new.tour_host_id is distinct from old.tour_host_id
     and auth.uid() is not null
     and not public.is_admin() then
    raise exception 'Only an admin can change who owns a tour.';
  end if;
  if new.is_personal is distinct from old.is_personal
     and auth.uid() is not null
     and auth.uid() is distinct from old.tour_host_id then
    raise exception 'Only the person who owns a tour can make it personal or share it with the team.';
  end if;
  return new;
end;
$$;

-- Tour transfer (admin only) skips personal tours: an admin cannot see them,
-- and handing someone a private tour would expose it.
create or replace function public.admin_transfer_tour(p_tour uuid, p_new_owner uuid)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_old uuid;
  v_personal boolean;
begin
  if not public.is_admin() then
    raise exception 'Only an admin can transfer a tour.';
  end if;

  select tour_host_id, is_personal into v_old, v_personal from public.tours where id = p_tour for update;
  if not found then
    raise exception 'That tour could not be found.';
  end if;
  if v_personal then
    raise exception 'A personal tour cannot be transferred.';
  end if;

  if not exists (select 1 from public.tour_hosts where id = p_new_owner and is_active) then
    raise exception 'Pick an active staff member to take over this tour.';
  end if;

  if v_old = p_new_owner then
    return;
  end if;

  update public.tours set tour_host_id = p_new_owner, updated_at = now() where id = p_tour;
end;
$$;

-- ── 1. Nightly Tour Complete ────────────────────────────────────────────────
create or replace function public.close_finished_tours()
returns integer
language sql
security definer
set search_path to 'public'
as $$
  with done as (
    update tours
       set status = 'closed', updated_at = now()
     where status in ('committed', 'in-progress')
       and coalesce(end_date, start_date) < (now() at time zone 'America/Denver')::date
    returning 1
  )
  select count(*)::int from done;
$$;
-- Only the scheduler (postgres) runs it.
revoke all on function public.close_finished_tours() from public, anon, authenticated;

create extension if not exists pg_cron;

-- 07:05 UTC is 12:05 AM in Utah in winter and 1:05 AM in summer, so a tour
-- that ends on the 22nd shows Tour Complete when people wake up on the 23rd.
-- Scheduling the same job name again replaces it.
select cron.schedule('close-finished-tours', '5 7 * * *', $$select public.close_finished_tours()$$);
