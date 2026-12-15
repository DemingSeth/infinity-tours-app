-- December 15, 2026: data that goes with 20261215_auto_close_and_personal_tours.sql.
-- Run AFTER that file. Run once.
--
-- 14 Signed / On Tour tours have only the typed Dates text and no real
-- start/end dates, so the nightly Tour Complete job cannot see when they end.
-- These are the dates the app already reads from that text (the same reading
-- the calendar uses, lib/helpers.ts parseTourDateText). New tours have been
-- getting real dates from the text since September; Trip Details now does the
-- same when a tour is saved without them.
--
-- Only rows that still have no start_date are touched, so a date someone typed
-- in since this was written is kept.

update public.tours t
   set start_date = v.s, end_date = v.e
  from (values
    ('56e8743e-a975-469c-b58b-8aded43e84a8'::uuid, date '2027-03-12', date '2027-03-16'), -- March 12-16, 2027
    ('491272de-7150-4cb5-972e-476961215b4d'::uuid, date '2027-03-16', date '2027-03-21'), -- Mar 16-21, 2027
    ('44aae052-b283-4c30-983b-ef5dabb4468a'::uuid, date '2027-04-01', date '2027-04-06'), -- April 1-6, 2027
    ('4e9d01fe-4ba5-43a7-82d7-f1c22705cca9'::uuid, date '2026-04-14', date '2026-04-18'), -- Apr 14-18, 2026
    ('52ca2b43-4ee3-44bf-a7f0-58ac9e544512'::uuid, date '2026-05-15', date '2026-05-15'), -- May 15th, 2026
    ('27f5487e-a038-44e0-b8d3-eaaefa7e77f0'::uuid, date '2027-03-16', date '2027-03-21'), -- Mar 16-21, 2027
    ('5438b4b0-bd3f-4009-9770-31d0137a57b2'::uuid, date '2027-01-14', date '2027-01-18'), -- Jan 14-18, 2027
    ('ee95bfc7-e5bb-4b54-8167-31b68660f21d'::uuid, date '2027-04-29', date '2027-05-02'), -- April 29-May 2, 2027
    ('55f9b5d0-20ab-461a-a8ce-f2eb04567915'::uuid, date '2027-02-06', date '2027-02-09'), -- February 6-9, 2027
    ('f8872f78-0145-4491-b9e5-399ac6d95265'::uuid, date '2026-12-18', date '2026-12-22'), -- Dec 18-22,2026
    ('46620477-9a12-437d-aa00-a9fdb7b0d241'::uuid, date '2027-02-26', date '2027-03-01'), -- Feb 26th-Mar 1st, 2027
    ('a6109b03-d94d-45a5-90a1-5f2808380f9e'::uuid, date '2027-01-06', date '2027-01-10'), -- Jan 6-10, 2027
    ('42aee5de-76f0-4684-9e67-7e6c2ba0cd50'::uuid, date '2027-03-27', date '2027-04-01'), -- March 27-April1, 2027
    ('e7ad0674-ed63-4ebd-874f-f793b9922665'::uuid, date '2027-05-05', date '2027-05-17')  -- May 5 - 17, 2027
  ) as v(id, s, e)
 where t.id = v.id
   and t.start_date is null;

-- Catch up now instead of waiting for tonight. As of December 15 this moves
-- 6 tours to Tour Complete (4 Signed with dates in April, November and early
-- December, plus the April and May tours filled in above). Returns the count.
select public.close_finished_tours() as tours_closed;
