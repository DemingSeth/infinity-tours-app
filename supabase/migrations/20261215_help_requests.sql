-- December 2026: in-app Help and Requests.
--
-- Replaces the header "Request help" link (which opened each person's CRM
-- portal page) with a Help button on every signed-in page. Requests live here,
-- in help_requests. Infinity's approvers (Mike, Greta, Amy: the people whose
-- help_portal_links row is role 'approver') answer their team's requests in the
-- app or send them on to support. Anything that reaches support is also filed
-- in the AI Leverage CRM by the app server, through the same portal endpoint the
-- portal page uses, so triage, hours and retainer billing keep working there.
--
-- Additive only. Safe to apply before the app deploy: nothing reads these
-- objects until the new code ships, and the old button keeps working until then.
--
-- Who is who (all decided here, never from the browser):
--   support     : listed in support_staff (Seth).
--   gatekeeper  : has an approver portal link (Mike, Greta, Amy).
--   staff       : everyone else with an active account.
--
-- Routing:
--   staff      -> route 'team'    (their approvers see it, can answer or forward)
--   gatekeeper -> route 'support' (filed in the CRM straight away)
--   support    -> route 'support', internal (a note only support and the author see)
--
-- Nobody writes to help_requests directly. Sending and answering go through
-- help_request_send() and help_request_answer(), which re-check everything.
-- The app server's service role updates only the CRM columns (and the status
-- and answer it reads back from the CRM).

-- 1. Support team ------------------------------------------------------------

create table if not exists public.support_staff (
  user_id  uuid primary key references public.tour_hosts(id) on delete cascade,
  added_at timestamptz not null default now()
);

alter table public.support_staff enable row level security;
revoke all on public.support_staff from anon, authenticated;
grant select on public.support_staff to service_role;

insert into public.support_staff (user_id)
select id from public.tour_hosts where lower(email) = 'seth@aileverageautomation.com'
on conflict do nothing;

-- The app server (service role) reads an approver's portal link to file a
-- request in the CRM. Until now nothing server-side read this table, so the
-- service role was never given SELECT. Signed-in users keep SELECT on their own
-- row only (existing policy); the TRUNCATE, REFERENCES and TRIGGER they picked
-- up from the project's default privileges are removed.
grant select on public.help_portal_links to service_role;
revoke truncate, references, trigger on public.help_portal_links from anon, authenticated;

-- 2. Who is asking ----------------------------------------------------------
-- No-argument helpers on purpose: they only ever answer for the signed-in
-- person, so nobody can probe another account's role. SECURITY DEFINER so they
-- can read tour_hosts, support_staff and help_portal_links, which the caller
-- cannot list.

create or replace function public.help_is_active_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from tour_hosts th
     where th.id = auth.uid() and th.is_active
  );
$$;

create or replace function public.help_is_support()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
      from support_staff s
      join tour_hosts th on th.id = s.user_id
     where s.user_id = auth.uid() and th.is_active
  );
$$;

create or replace function public.help_is_gatekeeper()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
      from help_portal_links l
      join tour_hosts th on th.id = l.user_id
     where l.user_id = auth.uid() and l.role = 'approver' and th.is_active
  );
$$;

-- 'support', 'gatekeeper', 'staff', or null when the caller has no active
-- account. Support wins over gatekeeper.
create or replace function public.help_my_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select case
    when not public.help_is_active_staff() then null
    when public.help_is_support() then 'support'
    when public.help_is_gatekeeper() then 'gatekeeper'
    else 'staff'
  end;
$$;

-- Names of the active approvers, for the "Where it goes" line in the Help
-- panel. Signed-in staff only.
create or replace function public.help_gatekeeper_names()
returns text[]
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(array_agg(th.name order by th.name), '{}')
    from help_portal_links l
    join tour_hosts th on th.id = l.user_id
   where l.role = 'approver' and th.is_active
     and public.help_is_active_staff();
$$;

-- A page path the inbox can safely turn back into a link: starts with one
-- slash (so never "//other-site"), no backslashes, spaces or control
-- characters, and a sane length.
create or replace function public.help_is_page_path(p text)
returns boolean
language sql
immutable
as $$
  select p is not null
     and char_length(p) between 1 and 2000
     and left(p, 1) = '/'
     and left(p, 2) <> '//'
     and p !~ '[\\[:space:][:cntrl:]]';
$$;

-- 3. The table ---------------------------------------------------------------

create table if not exists public.help_requests (
  id                uuid primary key default gen_random_uuid(),

  -- Who sent it. Copied from tour_hosts by help_request_send(), never from
  -- the page.
  sender_id         uuid not null references public.tour_hosts(id) on delete cascade,
  sender_name       text not null,
  sender_email      text not null,
  sender_role       text not null check (sender_role in ('staff', 'gatekeeper', 'support')),
  organization      text not null default 'Infinity Tours',

  kind              text not null check (kind in ('bug', 'wrong', 'change', 'question', 'idea')),
  body              text not null check (char_length(btrim(body)) between 3 and 10000),

  -- Where it was sent from.
  page_path         text not null check (public.help_is_page_path(page_path)),
  page_query        text check (page_query is null or (char_length(page_query) <= 2000
                                                       and left(page_query, 1) = '?'
                                                       and page_query !~ '[[:space:][:cntrl:]]')),
  page_title        text check (char_length(page_title) <= 300),
  section           text check (char_length(section) <= 300),
  quote             text check (char_length(quote) <= 1000),
  context           jsonb not null default '{}'::jsonb
                      check (jsonb_typeof(context) = 'object' and octet_length(context::text) < 4096),

  route             text not null check (route in ('team', 'support')),
  internal          boolean not null default false,

  status            text not null default 'new'
                      check (status in ('new', 'looking', 'planned', 'building', 'done', 'not_doing', 'duplicate')),
  response          text check (char_length(response) <= 10000),
  answered_by       uuid references public.tour_hosts(id) on delete set null,
  answered_by_name  text,
  answered_at       timestamptz,
  forwarded_by      uuid references public.tour_hosts(id) on delete set null,
  forwarded_by_name text,
  forwarded_at      timestamptz,

  -- CRM link, written by the app server (service role) only.
  crm_request_id     uuid,
  crm_portal_user_id uuid references public.tour_hosts(id) on delete set null,
  crm_synced_at      timestamptz,
  crm_error          text check (char_length(crm_error) <= 500),

  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),

  constraint help_requests_internal_is_support check (not internal or route = 'support')
);

create index if not exists help_requests_sender_idx on public.help_requests (sender_id, created_at desc);
create index if not exists help_requests_route_status_idx on public.help_requests (route, status, created_at desc);
create unique index if not exists help_requests_crm_idx on public.help_requests (crm_request_id) where crm_request_id is not null;

comment on table public.help_requests is
  'In-app Help requests. Read through RLS; written only by help_request_send(), help_request_answer() and the app server''s CRM sync.';

alter table public.help_requests enable row level security;

revoke all on public.help_requests from anon, authenticated;
grant select on public.help_requests to authenticated;
grant select, update on public.help_requests to service_role;

-- 4. Reading rules ------------------------------------------------------------
-- Permissive policies, so they OR together. Every one requires an active
-- account: a deactivated person sees nothing, even their own requests.

drop policy if exists help_requests_sender on public.help_requests;
create policy help_requests_sender on public.help_requests
  for select to authenticated
  using (sender_id = auth.uid() and public.help_is_active_staff());

-- Approvers see every Infinity request except support's internal notes,
-- including ones already forwarded (read only once forwarded).
drop policy if exists help_requests_gatekeeper on public.help_requests;
create policy help_requests_gatekeeper on public.help_requests
  for select to authenticated
  using (not internal and public.help_is_gatekeeper());

-- Support sees everything routed to support, internal notes included.
drop policy if exists help_requests_support on public.help_requests;
create policy help_requests_support on public.help_requests
  for select to authenticated
  using (route = 'support' and public.help_is_support());

-- 5. Sending -------------------------------------------------------------------

create or replace function public.help_request_send(
  p_kind       text,
  p_body       text,
  p_page_path  text,
  p_page_query text,
  p_page_title text,
  p_section    text,
  p_quote      text,
  p_context    jsonb
)
returns table (id uuid, route text, internal boolean, status text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid      uuid := auth.uid();
  v_host     public.tour_hosts%rowtype;
  v_role     text;
  v_route    text;
  v_internal boolean := false;
  v_body     text := btrim(coalesce(p_body, ''));
  v_query    text := nullif(btrim(coalesce(p_page_query, '')), '');
  v_ctx      jsonb := coalesce(p_context, '{}'::jsonb);
  v_key      text;
  v_val      jsonb;
  v_recent   integer;
  v_row      public.help_requests%rowtype;
begin
  if v_uid is null then
    raise exception 'Please sign in to send a request.';
  end if;

  select * into v_host from public.tour_hosts th where th.id = v_uid;
  if not found or not v_host.is_active then
    raise exception 'This account cannot send requests.';
  end if;

  if p_kind is null or p_kind not in ('bug', 'wrong', 'change', 'question', 'idea') then
    raise exception 'Pick what kind of request this is.';
  end if;

  if char_length(v_body) < 3 then
    raise exception 'Please tell us a little more about it.';
  end if;
  if char_length(v_body) > 10000 then
    raise exception 'That is a lot of text. Please keep it under 10,000 characters.';
  end if;

  if not public.help_is_page_path(p_page_path) then
    raise exception 'The page address was not recognized.';
  end if;

  if v_query is not null
     and (char_length(v_query) > 2000 or left(v_query, 1) <> '?' or v_query ~ '[[:space:][:cntrl:]]') then
    raise exception 'The page address was not recognized.';
  end if;

  -- Context: a small flat object with known keys only.
  if jsonb_typeof(v_ctx) <> 'object' then
    raise exception 'The page details were not recognized.';
  end if;
  if octet_length(v_ctx::text) >= 4096 then
    raise exception 'The page details are too large.';
  end if;
  for v_key, v_val in select * from jsonb_each(v_ctx) loop
    if v_key not in ('screen', 'viewport', 'quote_source', 'quote_heading',
                     'app_version', 'code_version', 'environment', 'browser') then
      raise exception 'The page details were not recognized.';
    end if;
    if jsonb_typeof(v_val) not in ('string', 'number', 'boolean', 'null') then
      raise exception 'The page details were not recognized.';
    end if;
  end loop;

  -- 30 an hour per person. The lock makes the count and the insert one step,
  -- so a burst of parallel sends cannot slip past it.
  perform pg_advisory_xact_lock(hashtextextended('help_request_send:' || v_uid::text, 0));
  select count(*) into v_recent
    from public.help_requests hr
   where hr.sender_id = v_uid and hr.created_at > now() - interval '1 hour';
  if v_recent >= 30 then
    raise exception 'You have sent 30 requests in the last hour. Please wait a little and try again.';
  end if;

  v_role := public.help_my_role();
  if v_role = 'support' then
    v_route := 'support';
    v_internal := true;
  elsif v_role = 'gatekeeper' then
    v_route := 'support';
  else
    v_role := 'staff';
    v_route := 'team';
  end if;

  insert into public.help_requests (
    sender_id, sender_name, sender_email, sender_role,
    kind, body, page_path, page_query, page_title, section, quote, context,
    route, internal
  ) values (
    v_uid, v_host.name, v_host.email, v_role,
    p_kind, v_body, p_page_path, v_query,
    nullif(left(btrim(coalesce(p_page_title, '')), 300), ''),
    nullif(left(btrim(coalesce(p_section, '')), 300), ''),
    nullif(left(btrim(coalesce(p_quote, '')), 1000), ''),
    v_ctx,
    v_route, v_internal
  )
  returning * into v_row;

  return query select v_row.id, v_row.route, v_row.internal, v_row.status;
end;
$$;

-- 6. Answering and forwarding -------------------------------------------------
-- p_forward = true: an approver sends a team request to support (one click).
-- Otherwise: set the status and answer.
--   team requests   : approvers only, until forwarded.
--   internal notes  : support only.
--   sent to support : answered in the CRM; the app reads the answer back.

create or replace function public.help_request_answer(
  p_id       uuid,
  p_status   text,
  p_response text,
  p_forward  boolean default false
)
returns table (id uuid, route text, status text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid      uuid := auth.uid();
  v_host     public.tour_hosts%rowtype;
  v_row      public.help_requests%rowtype;
  v_response text := nullif(btrim(coalesce(p_response, '')), '');
begin
  if v_uid is null then
    raise exception 'Please sign in first.';
  end if;

  select * into v_host from public.tour_hosts th where th.id = v_uid;
  if not found or not v_host.is_active then
    raise exception 'This account cannot answer requests.';
  end if;

  select * into v_row from public.help_requests hr where hr.id = p_id for update;
  if not found then
    raise exception 'That request could not be found.';
  end if;

  if coalesce(p_forward, false) then
    if not public.help_is_gatekeeper() then
      raise exception 'Only your team''s approvers can send a request to support.';
    end if;
    if v_row.internal or v_row.route <> 'team' then
      raise exception 'This request is already with support.';
    end if;

    update public.help_requests hr
       set route = 'support',
           status = 'new',
           forwarded_by = v_uid,
           forwarded_by_name = v_host.name,
           forwarded_at = now(),
           updated_at = now()
     where hr.id = p_id
    returning * into v_row;

    return query select v_row.id, v_row.route, v_row.status;
    return;
  end if;

  if v_row.internal then
    if not public.help_is_support() then
      raise exception 'Only support can answer this note.';
    end if;
  elsif v_row.route = 'team' then
    if not public.help_is_gatekeeper() then
      raise exception 'Only your team''s approvers can answer this request.';
    end if;
  else
    raise exception 'This request is with support. Its answer comes from the AI Leverage CRM.';
  end if;

  if p_status is null
     or p_status not in ('new', 'looking', 'planned', 'building', 'done', 'not_doing', 'duplicate') then
    raise exception 'Pick a status.';
  end if;
  if char_length(coalesce(v_response, '')) > 10000 then
    raise exception 'That answer is too long. Please keep it under 10,000 characters.';
  end if;

  if p_status is distinct from v_row.status or v_response is distinct from v_row.response then
    update public.help_requests hr
       set status = p_status,
           response = v_response,
           answered_by = v_uid,
           answered_by_name = v_host.name,
           answered_at = now(),
           updated_at = now()
     where hr.id = p_id
    returning * into v_row;
  end if;

  return query select v_row.id, v_row.route, v_row.status;
end;
$$;

-- 7. Header count ----------------------------------------------------------------
-- New requests waiting for the signed-in person.

create or replace function public.help_requests_waiting()
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select case public.help_my_role()
    when 'support' then (
      select count(*)::int from help_requests hr
       where hr.route = 'support' and hr.status = 'new')
    when 'gatekeeper' then (
      select count(*)::int from help_requests hr
       where hr.route = 'team' and not hr.internal and hr.status = 'new')
    else 0
  end;
$$;

-- Everything the header needs in one round trip: the caller's role (null
-- means no Help button), their waiting count, and the approvers' names.
create or replace function public.help_header()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'role', public.help_my_role(),
    'waiting', public.help_requests_waiting(),
    'gatekeepers', to_jsonb(public.help_gatekeeper_names())
  );
$$;

-- 8. Grants ----------------------------------------------------------------------

revoke all on function public.help_is_active_staff() from public, anon;
revoke all on function public.help_is_support() from public, anon;
revoke all on function public.help_is_gatekeeper() from public, anon;
revoke all on function public.help_my_role() from public, anon;
revoke all on function public.help_gatekeeper_names() from public, anon;
revoke all on function public.help_request_send(text, text, text, text, text, text, text, jsonb) from public, anon;
revoke all on function public.help_request_answer(uuid, text, text, boolean) from public, anon;
revoke all on function public.help_requests_waiting() from public, anon;
revoke all on function public.help_header() from public, anon;

grant execute on function public.help_header() to authenticated;
grant execute on function public.help_is_active_staff() to authenticated;
grant execute on function public.help_is_support() to authenticated;
grant execute on function public.help_is_gatekeeper() to authenticated;
grant execute on function public.help_my_role() to authenticated;
grant execute on function public.help_gatekeeper_names() to authenticated;
grant execute on function public.help_request_send(text, text, text, text, text, text, text, jsonb) to authenticated;
grant execute on function public.help_request_answer(uuid, text, text, boolean) to authenticated;
grant execute on function public.help_requests_waiting() to authenticated;
-- help_is_page_path is a pure check used in table constraints; anyone may run it.
grant execute on function public.help_is_page_path(text) to authenticated, service_role;
