-- The Career Plan email's send result, so the CRM can show it (it never reaches
-- lead_messages). Written by app/api/career-planner/route.ts after each send.
-- Safe before the code: three nullable columns, no default, no backfill.
alter table public.leads add column if not exists plan_email_status text;
alter table public.leads add column if not exists plan_email_id text;
alter table public.leads add column if not exists plan_email_at timestamptz;
