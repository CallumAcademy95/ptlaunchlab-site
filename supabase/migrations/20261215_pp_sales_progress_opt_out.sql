-- Partner portal: learners whose course progress is not shown to their gym.
--
-- NOT YET APPLIED. Apply by hand BEFORE deploying feat/partner-progress: the
-- admin page selects this column, and PostgREST errors on a missing one.
-- Additive, and changes no existing value.
alter table pp_sales
  add column if not exists progress_opt_out boolean not null default false;

comment on column pp_sales.progress_opt_out is
  'True = never show this learner''s course progress to the partner. Set when a learner objects, and by default for a gym''s own employee.';
