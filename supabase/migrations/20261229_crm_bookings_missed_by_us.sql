-- missed_by_us: Callum didn't make a booked call (spec 2026-12-29-planner-ring-ask-design.md).
-- Safe before the code: widens the status check and adds two nullable columns.
-- Default name of the inline check in 20261015 is crm_bookings_status_check; confirm before applying.
alter table public.crm_bookings drop constraint if exists crm_bookings_status_check;
alter table public.crm_bookings add constraint crm_bookings_status_check
  check (status in ('booked', 'done', 'no_show', 'cancelled', 'missed_by_us'));
alter table public.crm_bookings add column if not exists missed_msg_sent_at timestamptz;
alter table public.crm_bookings add column if not exists missed_alert_at timestamptz;
