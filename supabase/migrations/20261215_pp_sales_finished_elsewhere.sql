-- Partner portal: learners who finished the course before Praxel, so Praxel has
-- no record of them. Their progress bar shows 12 of 12.
--
-- NOT YET APPLIED. Apply BEFORE deploying the code that selects it.
-- Additive. Set by hand, only when PT Launch Lab has confirmed the learner finished.
alter table pp_sales
  add column if not exists finished_elsewhere boolean not null default false;

comment on column pp_sales.finished_elsewhere is
  'True = finished the course outside Praxel (confirmed by PT Launch Lab). The partner portal shows 100%.';
