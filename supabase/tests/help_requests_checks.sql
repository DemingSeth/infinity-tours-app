-- Checks for the in-app Help and Requests rules (20261215_help_requests.sql).
--
-- Self-contained and leaves nothing behind: it creates five fake accounts,
-- runs every reading rule, route and write path as each of them, then rolls
-- everything back. Safe to run on staging or production after the migration.
--
-- Supabase SQL editor: paste and run. The last line prints
--   "All help request checks passed"
-- Any failure stops the script with "FAIL <check>: ..." and nothing is kept.
-- psql: run with  -v ON_ERROR_STOP=1  so a failure stops the script.

begin;

create schema help_test;
grant usage on schema help_test to anon, authenticated, service_role;

create table help_test.ids (name text primary key, id uuid not null);
grant all on help_test.ids to anon, authenticated, service_role;

create function help_test.uid(p_who text) returns uuid language sql immutable as $$
  select case p_who
    when 'staff1'  then 'a1000000-0000-4000-8000-000000000001'::uuid
    when 'staff2'  then 'a1000000-0000-4000-8000-000000000002'::uuid
    when 'gate'    then 'a1000000-0000-4000-8000-000000000003'::uuid
    when 'support' then 'a1000000-0000-4000-8000-000000000004'::uuid
    when 'off'     then 'a1000000-0000-4000-8000-000000000005'::uuid
  end;
$$;

-- Become someone: 'anon' (signed out), 'service' (the app server), or one of
-- the fake accounts above (signed in).
create function help_test.act(p_who text) returns void language plpgsql as $$
begin
  execute 'reset role';
  if p_who = 'anon' then
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    execute 'set local role anon';
  elsif p_who = 'service' then
    perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
    execute 'set local role service_role';
  else
    perform set_config('request.jwt.claims',
      json_build_object('sub', help_test.uid(p_who), 'role', 'authenticated')::text, true);
    perform set_config('request.jwt.claim.sub', help_test.uid(p_who)::text, true);
    execute 'set local role authenticated';
  end if;
end;
$$;

create function help_test.ok(p_label text, p_sql text) returns void language plpgsql as $$
begin
  execute p_sql;
exception when others then
  raise exception 'FAIL %: %', p_label, sqlerrm;
end;
$$;

create function help_test.fails(p_label text, p_sql text, p_like text default null) returns void language plpgsql as $$
declare
  v_failed boolean := false;
  v_msg text;
begin
  begin
    execute p_sql;
  exception when others then
    v_failed := true;
    v_msg := sqlerrm;
  end;
  if not v_failed then
    raise exception 'FAIL %: expected it to be refused, but it went through', p_label;
  end if;
  if p_like is not null and v_msg not ilike p_like then
    raise exception 'FAIL %: refused for the wrong reason: %', p_label, v_msg;
  end if;
end;
$$;

create function help_test.equals(p_label text, p_sql text, p_expected text) returns void language plpgsql as $$
declare
  v text;
begin
  execute p_sql into v;
  if v is distinct from p_expected then
    raise exception 'FAIL %: expected %, got %', p_label, coalesce(p_expected, 'null'), coalesce(v, 'null');
  end if;
end;
$$;

-- Send as the current account and remember the new request under p_name.
create function help_test.send(p_name text, p_kind text, p_body text, p_path text default '/dashboard',
                               p_query text default null, p_context jsonb default '{}'::jsonb)
returns void language plpgsql as $$
declare
  v_id uuid;
begin
  select r.id into v_id
    from public.help_request_send(p_kind, p_body, p_path, p_query, 'Test page', 'Test section', 'Quoted text', p_context) r;
  insert into help_test.ids (name, id) values (p_name, v_id);
end;
$$;

create function help_test.req(p_name text) returns uuid language sql stable as $$
  select id from help_test.ids where name = p_name;
$$;

-- Only the fake accounts' rows, so real rows on the project never affect a count.
create function help_test.visible() returns bigint language sql stable as $$
  select count(*) from public.help_requests where sender_id::text like 'a1000000-%';
$$;

grant execute on all functions in schema help_test to anon, authenticated, service_role;

-- Fake accounts -----------------------------------------------------------------

insert into auth.users (id, email)
select help_test.uid(w), 'help-test-' || w || '@example.invalid'
  from unnest(array['staff1', 'staff2', 'gate', 'support', 'off']) w;

insert into public.tour_hosts (id, name, email, role, is_active) values
  (help_test.uid('staff1'),  'Test Staff One',  'help-test-staff1@example.invalid',  'host',  true),
  (help_test.uid('staff2'),  'Test Staff Two',  'help-test-staff2@example.invalid',  'admin', true),
  (help_test.uid('gate'),    'Test Gatekeeper', 'help-test-gate@example.invalid',    'admin', true),
  (help_test.uid('support'), 'Test Support',    'help-test-support@example.invalid', 'host',  true),
  (help_test.uid('off'),     'Test Inactive',   'help-test-off@example.invalid',     'admin', false);

insert into public.help_portal_links (user_id, url, role) values
  (help_test.uid('staff1'), 'https://crm.aileverageautomation.com/portal/test-staff1', 'submitter'),
  (help_test.uid('gate'),   'https://crm.aileverageautomation.com/portal/test-gate',   'approver'),
  (help_test.uid('off'),    'https://crm.aileverageautomation.com/portal/test-off',    'approver');

insert into public.support_staff (user_id) values (help_test.uid('support'));

-- A request from the inactive account, inserted directly, to prove a
-- deactivated person cannot read even their own.
insert into public.help_requests (sender_id, sender_name, sender_email, sender_role, kind, body, page_path, route)
values (help_test.uid('off'), 'Test Inactive', 'help-test-off@example.invalid', 'staff', 'bug', 'Old request', '/dashboard', 'team');

-- 1. Who is who ---------------------------------------------------------------------

select help_test.act('staff1');
select help_test.equals('staff1 is staff (a submitter link is not enough)', 'select public.help_my_role()', 'staff');
select help_test.act('staff2');
select help_test.equals('staff2 is staff (the admin role is not enough)', 'select public.help_my_role()', 'staff');
select help_test.act('gate');
select help_test.equals('approver is a gatekeeper', 'select public.help_my_role()', 'gatekeeper');
select help_test.act('support');
select help_test.equals('support list member is support', 'select public.help_my_role()', 'support');
select help_test.act('off');
select help_test.equals('deactivated account has no role', 'select public.help_my_role()', null);

select help_test.act('staff1');
select help_test.equals('approver names include the active approver',
  $q$select ('Test Gatekeeper' = any(public.help_gatekeeper_names()))::text$q$, 'true');
select help_test.equals('approver names leave out a deactivated approver',
  $q$select ('Test Inactive' = any(public.help_gatekeeper_names()))::text$q$, 'false');

-- 2. Sending and routing ---------------------------------------------------------------

select help_test.act('staff1');
select help_test.ok('staff sends', $q$select help_test.send('team', 'bug', 'The save button does nothing', '/tour/abc', '?tab=agenda')$q$);
select help_test.equals('staff request goes to the team',
  $q$select route || '/' || internal || '/' || status || '/' || sender_role from public.help_requests where id = help_test.req('team')$q$,
  'team/false/new/staff');
select help_test.equals('sender details come from the account, not the page',
  $q$select sender_name || '|' || sender_email from public.help_requests where id = help_test.req('team')$q$,
  'Test Staff One|help-test-staff1@example.invalid');

select help_test.act('gate');
select help_test.ok('approver sends', $q$select help_test.send('gate', 'change', 'Please add a column for bus numbers')$q$);
select help_test.equals('approver request goes straight to support',
  $q$select route || '/' || internal || '/' || sender_role from public.help_requests where id = help_test.req('gate')$q$,
  'support/false/gatekeeper');

select help_test.act('support');
select help_test.ok('support sends', $q$select help_test.send('note', 'idea', 'Note to self: check the print view')$q$);
select help_test.equals('support request is an internal note',
  $q$select route || '/' || internal || '/' || sender_role from public.help_requests where id = help_test.req('note')$q$,
  'support/true/support');

select help_test.act('off');
select help_test.fails('deactivated account cannot send',
  $q$select help_test.send('x', 'bug', 'Should not work')$q$, '%cannot send%');

select help_test.act('anon');
select help_test.fails('signed out cannot send',
  $q$select public.help_request_send('bug', 'Should not work', '/x', null, null, null, null, '{}'::jsonb)$q$);

-- 3. Reading rules -------------------------------------------------------------------------

select help_test.act('staff1');
select help_test.equals('sender sees only their own', 'select help_test.visible()::text', '1');
select help_test.act('staff2');
select help_test.equals('another staff member sees none of them', 'select help_test.visible()::text', '0');
select help_test.act('gate');
select help_test.equals('approver sees the team request and their own, not the internal note',
  $q$select string_agg(n.name, ',' order by n.name) from public.help_requests hr join help_test.ids n on n.id = hr.id$q$, 'gate,team');
select help_test.act('support');
select help_test.equals('support sees what was routed to support, not the team request',
  $q$select string_agg(n.name, ',' order by n.name) from public.help_requests hr join help_test.ids n on n.id = hr.id$q$, 'gate,note');
select help_test.act('off');
select help_test.equals('deactivated account sees nothing, not even their own', 'select help_test.visible()::text', '0');
select help_test.act('anon');
select help_test.fails('signed out cannot read at all', 'select count(*) from public.help_requests');

-- 4. Nobody writes directly ---------------------------------------------------------------------

select help_test.act('gate');
select help_test.fails('no direct insert',
  $q$insert into public.help_requests (sender_id, sender_name, sender_email, sender_role, kind, body, page_path, route)
     values (auth.uid(), 'x', 'x', 'staff', 'bug', 'direct', '/x', 'team')$q$);
select help_test.fails('no direct update', $q$update public.help_requests set status = 'done'$q$);
select help_test.fails('no direct delete', $q$delete from public.help_requests$q$);
select help_test.act('support');
select help_test.fails('no direct update for support either', $q$update public.help_requests set response = 'x'$q$);
select help_test.fails('support list is not readable over the API', 'select count(*) from public.support_staff');
select help_test.act('staff1');
select help_test.equals('portal links: own row only', 'select count(*)::text from public.help_portal_links', '1');

-- 5. Answering ------------------------------------------------------------------------------------

select help_test.act('staff1');
select help_test.fails('sender cannot answer their own request',
  $q$select public.help_request_answer(help_test.req('team'), 'done', 'Fixed it myself')$q$, '%approvers%');
select help_test.act('staff2');
select help_test.fails('other staff cannot answer',
  $q$select public.help_request_answer(help_test.req('team'), 'done', 'x')$q$, '%approvers%');
select help_test.act('support');
select help_test.fails('support cannot answer a request still with the team',
  $q$select public.help_request_answer(help_test.req('team'), 'done', 'x')$q$, '%approvers%');
select help_test.act('gate');
select help_test.fails('approver must pick a real status',
  $q$select public.help_request_answer(help_test.req('team'), 'whatever', 'x')$q$, '%status%');
select help_test.ok('approver answers the team request',
  $q$select public.help_request_answer(help_test.req('team'), 'looking', 'Checking with Seth')$q$);
select help_test.act('staff1');
select help_test.equals('sender sees the answer and who gave it',
  $q$select status || '|' || response || '|' || answered_by_name || '|' || (answered_at is not null) from public.help_requests where id = help_test.req('team')$q$,
  'looking|Checking with Seth|Test Gatekeeper|true');

select help_test.act('gate');
select help_test.fails('approver cannot answer a request that is with support',
  $q$select public.help_request_answer(help_test.req('gate'), 'done', 'x')$q$, '%with support%');
select help_test.fails('approver cannot answer an internal note',
  $q$select public.help_request_answer(help_test.req('note'), 'done', 'x')$q$, '%only support%');
select help_test.act('support');
select help_test.fails('support answers support requests in the CRM, not here',
  $q$select public.help_request_answer(help_test.req('gate'), 'done', 'x')$q$, '%CRM%');
select help_test.ok('support answers an internal note',
  $q$select public.help_request_answer(help_test.req('note'), 'done', 'Checked, all fine')$q$);

-- 6. Forwarding ---------------------------------------------------------------------------------------

select help_test.act('staff1');
select help_test.fails('staff cannot forward', $q$select public.help_request_answer(help_test.req('team'), null, null, true)$q$, '%approvers%');
select help_test.act('support');
select help_test.fails('support cannot forward', $q$select public.help_request_answer(help_test.req('team'), null, null, true)$q$, '%approvers%');
select help_test.act('gate');
select help_test.fails('internal notes cannot be forwarded',
  $q$select public.help_request_answer(help_test.req('note'), null, null, true)$q$, '%already with support%');
select help_test.ok('approver forwards with one click', $q$select public.help_request_answer(help_test.req('team'), null, null, true)$q$);
select help_test.equals('forwarded request is with support, marked new, with who forwarded it',
  $q$select route || '|' || status || '|' || forwarded_by_name || '|' || (forwarded_at is not null) from public.help_requests where id = help_test.req('team')$q$,
  'support|new|Test Gatekeeper|true');
select help_test.equals('approver can still see it after forwarding',
  $q$select count(*)::text from public.help_requests where id = help_test.req('team')$q$, '1');
select help_test.fails('after forwarding only support can change it',
  $q$select public.help_request_answer(help_test.req('team'), 'done', 'x')$q$, '%with support%');
select help_test.fails('cannot forward twice',
  $q$select public.help_request_answer(help_test.req('team'), null, null, true)$q$, '%already with support%');
select help_test.act('support');
select help_test.equals('support now sees the forwarded request',
  $q$select string_agg(n.name, ',' order by n.name) from public.help_requests hr join help_test.ids n on n.id = hr.id$q$, 'gate,note,team');
select help_test.act('staff1');
select help_test.equals('sender still sees it', 'select help_test.visible()::text', '1');

-- 7. The app server's CRM sync ---------------------------------------------------------------------------

select help_test.act('service');
select help_test.ok('service role records the CRM link',
  $q$update public.help_requests set crm_request_id = gen_random_uuid(), crm_synced_at = now() where id = help_test.req('team')$q$);
select help_test.equals('service role can read approver links',
  $q$select count(*)::text from public.help_portal_links where user_id = help_test.uid('gate')$q$, '1');

-- 8. What a request may contain ---------------------------------------------------------------------------

select help_test.act('staff2');
select help_test.fails('page path must start with /', $q$select help_test.send('x', 'bug', 'Bad path', 'tour/abc')$q$, '%address%');
select help_test.fails('page path cannot point at another site', $q$select help_test.send('x', 'bug', 'Bad path', '//evil.example')$q$, '%address%');
select help_test.fails('page path cannot use a backslash', $q$select help_test.send('x', 'bug', 'Bad path', E'/\\evil.example')$q$, '%address%');
select help_test.fails('page path cannot contain spaces', $q$select help_test.send('x', 'bug', 'Bad path', '/a b')$q$, '%address%');
select help_test.fails('query string must start with ?', $q$select help_test.send('x', 'bug', 'Bad query', '/x', 'tab=1')$q$, '%address%');
select help_test.fails('kind must be one of the five', $q$select help_test.send('x', 'complaint', 'Bad kind')$q$, '%kind%');
select help_test.fails('request needs at least 3 characters', $q$select help_test.send('x', 'bug', 'hi')$q$, '%more%');
select help_test.fails('request over 10,000 characters is refused', $q$select help_test.send('x', 'bug', repeat('a', 10001))$q$, '%10,000%');
select help_test.fails('context with an unknown key is refused',
  $q$select help_test.send('x', 'bug', 'Bad context', '/x', null, '{"sender_id":"someone else"}'::jsonb)$q$, '%not recognized%');
select help_test.fails('context with a nested value is refused',
  $q$select help_test.send('x', 'bug', 'Bad context', '/x', null, '{"screen":{"w":1}}'::jsonb)$q$, '%not recognized%');
select help_test.fails('context that is not an object is refused',
  $q$select help_test.send('x', 'bug', 'Bad context', '/x', null, '["screen"]'::jsonb)$q$, '%not recognized%');
select help_test.fails('oversized context is refused',
  $q$select help_test.send('x', 'bug', 'Big context', '/x', null, jsonb_build_object('browser', repeat('a', 5000)))$q$, '%too large%');
select help_test.ok('allowed context is kept',
  $q$select help_test.send('ctx', 'question', 'Where is the print button?', '/tour/abc', '?tab=agenda',
       '{"screen":"1440x900","viewport":"1280x720","quote_source":"pointed","quote_heading":"Day 2","app_version":"0.1.0","code_version":"abc1234","environment":"staging","browser":"Chrome 131 on macOS"}'::jsonb)$q$);
select help_test.ok('long page title, section and quote are accepted',
  $q$insert into help_test.ids
     select 'long', r.id
       from public.help_request_send('bug', 'Long fields', '/x', null, repeat('t', 400), repeat('s', 400), repeat('q', 1500), '{}'::jsonb) r$q$);
select help_test.equals('long page title, section and quote are trimmed to 300, 300 and 1000',
  $q$select char_length(page_title) || '/' || char_length(section) || '/' || char_length(quote) from public.help_requests where id = help_test.req('long')$q$,
  '300/300/1000');

-- 9. Rate limit: 30 an hour ---------------------------------------------------------------------------------

select help_test.act('staff2');
-- staff2 has sent 2 so far (ctx and the long-fields one); add 27 more directly, for 29.
reset role;
insert into public.help_requests (sender_id, sender_name, sender_email, sender_role, kind, body, page_path, route)
select help_test.uid('staff2'), 'Test Staff Two', 'help-test-staff2@example.invalid', 'staff', 'idea', 'Filler ' || g, '/x', 'team'
  from generate_series(1, 27) g;
select help_test.act('staff2');
select help_test.ok('the 30th request in an hour goes through', $q$select help_test.send('thirtieth', 'idea', 'Number thirty')$q$);
select help_test.fails('the 31st request in an hour is refused', $q$select help_test.send('x', 'idea', 'Number thirty one')$q$, '%30 requests%');
select help_test.act('staff1');
select help_test.ok('the limit is per person', $q$select help_test.send('team2', 'question', 'A new question for the team')$q$);

-- 10. Header count ---------------------------------------------------------------------------------------------

select help_test.act('staff1');
select help_test.equals('staff have nothing waiting', 'select public.help_requests_waiting()::text', '0');
select help_test.act('gate');
select help_test.equals('approver count matches the new team requests they can see',
  $q$select (public.help_requests_waiting() = (select count(*) from public.help_requests where route = 'team' and not internal and status = 'new'))::text$q$,
  'true');
select help_test.act('support');
select help_test.equals('support count matches the new support requests they can see',
  $q$select (public.help_requests_waiting() = (select count(*) from public.help_requests where route = 'support' and status = 'new'))::text$q$,
  'true');
select help_test.act('off');
select help_test.equals('deactivated account has nothing waiting', 'select public.help_requests_waiting()::text', '0');
select help_test.equals('deactivated account gets no Help button', $q$select public.help_header() ->> 'role'$q$, null);
select help_test.act('staff1');
select help_test.equals('header info for staff',
  $q$select (public.help_header() ->> 'role') || '/' || (public.help_header() ->> 'waiting')
            || '/' || (public.help_header() -> 'gatekeepers' ? 'Test Gatekeeper')::text$q$,
  'staff/0/true');
select help_test.act('anon');
select help_test.fails('signed out gets no header info', 'select public.help_header()');

reset role;
rollback;

select 'All help request checks passed' as result;
