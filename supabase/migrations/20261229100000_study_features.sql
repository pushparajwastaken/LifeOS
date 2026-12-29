-- =============================================================================
-- LifeOS: study features
-- Adds learning_sessions.subject_id and four tables: focus_timers (the running
-- timer), focus_records (timed seconds per UTC day, used for rankings),
-- plan_blocks (planner time blocks) and exams (upcoming exams).
-- Changes to existing objects:
--   learning_sessions: new nullable subject_id column + FK + index;
--   lifeos_learning_session_guard(): also protects subject_id on deleted rows;
--   active_learning_sessions: subject_id appended as the last column.
--
-- focus_timers and focus_records can only be written by the lifeos_focus_*
-- functions. Those run with the owner's rights (security definer), because timed
-- seconds are compared between users and must not be editable by the person they
-- belong to. Every one of them works only on the caller's own rows.
-- =============================================================================

do $preconditions$
begin
  if to_regclass('public.learning_sessions') is null or to_regclass('public.subjects') is null
     or to_regclass('public.projects') is null or to_regclass('public.coding_sessions') is null
     or to_regclass('public.assessments') is null or to_regclass('public.tasks') is null then
    raise exception 'study_features precondition failed: a required table is missing';
  end if;
  if to_regclass('public.focus_timers') is not null or to_regclass('public.focus_records') is not null
     or to_regclass('public.plan_blocks') is not null or to_regclass('public.exams') is not null then
    raise exception 'study_features precondition failed: a study table already exists';
  end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'learning_sessions' and column_name = 'subject_id') then
    raise exception 'study_features precondition failed: learning_sessions.subject_id already exists';
  end if;
end;
$preconditions$;

-- -----------------------------------------------------------------------------
-- learning_sessions.subject_id: optional link; deleting a subject keeps the session
-- -----------------------------------------------------------------------------
alter table public.learning_sessions add column subject_id uuid;

alter table public.learning_sessions add constraint learning_sessions_subject_owner_fk
  foreign key (subject_id, user_id) references public.subjects (id, user_id) on delete set null (subject_id);

create index learning_sessions_subject_owner_idx on public.learning_sessions (subject_id, user_id);

-- Same rules as before, now also covering subject_id (deleted rows may only have it cleared by the foreign key).
create or replace function public.lifeos_learning_session_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.deleted_at := null;
    return new;
  end if;

  if old.deleted_at is null then
    if new.deleted_at is not null then
      new.deleted_at := now();
    end if;
    return new;
  end if;

  if new.deleted_at is null then
    if old.deleted_at <= now() - interval '30 days' then
      raise exception 'This learning session was deleted more than 30 days ago and can no longer be restored'
        using errcode = 'P0001';
    end if;
    if (new.user_id, new.quest_id, new.resource_id, new.subject_id, new.topic, new.pillar, new.session_type, new.started_at, new.duration_minutes, new.notes)
       is distinct from
       (old.user_id, old.quest_id, old.resource_id, old.subject_id, old.topic, old.pillar, old.session_type, old.started_at, old.duration_minutes, old.notes) then
      raise exception 'A deleted learning session can only be restored, not edited' using errcode = 'P0001';
    end if;
    return new;
  end if;

  if new.deleted_at is distinct from old.deleted_at then
    raise exception 'The deletion time of a learning session cannot be changed' using errcode = 'P0001';
  end if;
  if (new.user_id, new.pillar, new.session_type, new.started_at, new.duration_minutes, new.notes)
     is distinct from
     (old.user_id, old.pillar, old.session_type, old.started_at, old.duration_minutes, old.notes)
     or (new.quest_id is distinct from old.quest_id and new.quest_id is not null)
     or (new.resource_id is distinct from old.resource_id and new.resource_id is not null)
     or (new.subject_id is distinct from old.subject_id and new.subject_id is not null)
     or (new.topic is distinct from old.topic and btrim(coalesce(old.topic, '')) <> '') then
    raise exception 'A deleted learning session cannot be edited' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke all on function public.lifeos_learning_session_guard() from public, anon, authenticated;

create or replace view public.active_learning_sessions
  with (security_invoker = true)
  as select id, user_id, quest_id, topic, pillar, session_type, started_at, duration_minutes, notes, created_at, updated_at, resource_id, subject_id
       from public.learning_sessions
      where deleted_at is null;

-- -----------------------------------------------------------------------------
-- focus_timers: at most one per user. Elapsed time is elapsed_seconds plus the
-- time since running_since (null while paused). For a Pomodoro timer the focus and
-- break phases follow from the elapsed time, so nothing has to be written when a
-- phase ends and a closed browser loses nothing.
-- -----------------------------------------------------------------------------
create table public.focus_timers (
  user_id          uuid        primary key references auth.users (id) on delete cascade,
  id               uuid        not null default gen_random_uuid(),
  kind             text        not null,
  subject_id       uuid,
  quest_id         uuid,
  project_id       uuid,
  topic            text,
  session_type     text        not null default 'study',
  mode             text        not null default 'stopwatch',
  focus_minutes    integer     not null default 25,
  break_minutes    integer     not null default 5,
  earlier_minutes  integer     not null default 0,
  started_at       timestamptz not null default now(),
  running_since    timestamptz default now(),
  elapsed_seconds  integer     not null default 0,

  constraint focus_timers_id_key             unique (id),
  constraint focus_timers_subject_owner_fk   foreign key (subject_id, user_id)
    references public.subjects (id, user_id) on delete set null (subject_id),
  constraint focus_timers_quest_owner_fk     foreign key (quest_id, user_id)
    references public.side_quests (id, user_id) on delete set null (quest_id),
  constraint focus_timers_project_owner_fk   foreign key (project_id, user_id)
    references public.projects (id, user_id) on delete set null (project_id),
  constraint focus_timers_kind_check         check (kind in ('study', 'work')),
  constraint focus_timers_links_check        check ((kind = 'study' and project_id is null) or (kind = 'work' and subject_id is null and quest_id is null)),
  constraint focus_timers_topic_check        check (topic is null or (btrim(topic) <> '' and char_length(topic) <= 160)),
  constraint focus_timers_session_type_check check (session_type in ('study', 'practice', 'build', 'watch', 'read', 'other')),
  constraint focus_timers_mode_check         check (mode in ('stopwatch', 'pomodoro')),
  constraint focus_timers_focus_check        check (focus_minutes between 5 and 180),
  constraint focus_timers_break_check        check (break_minutes between 1 and 60),
  constraint focus_timers_earlier_check      check (earlier_minutes between 0 and 720),
  constraint focus_timers_elapsed_check      check (elapsed_seconds >= 0)
);

create index focus_timers_subject_owner_idx on public.focus_timers (subject_id, user_id);
create index focus_timers_quest_owner_idx   on public.focus_timers (quest_id, user_id);
create index focus_timers_project_owner_idx on public.focus_timers (project_id, user_id);

comment on table public.focus_timers is
  'The running or paused timer, at most one per user. Written only by the lifeos_focus_* functions.';

-- -----------------------------------------------------------------------------
-- focus_records: focused seconds of a finished timer, one row per UTC day it covered.
-- -----------------------------------------------------------------------------
create table public.focus_records (
  id                   uuid        primary key default gen_random_uuid(),
  user_id              uuid        not null references auth.users (id) on delete cascade,
  kind                 text        not null,
  learning_session_id  uuid,
  coding_session_id    uuid,
  record_date          date        not null,
  focused_seconds      integer     not null,
  session_seconds      integer     not null,
  created_at           timestamptz not null default now(),

  constraint focus_records_id_user_key       unique (id, user_id),
  constraint focus_records_learning_day_key  unique (learning_session_id, record_date),
  constraint focus_records_coding_day_key    unique (coding_session_id, record_date),
  constraint focus_records_learning_owner_fk foreign key (learning_session_id, user_id)
    references public.learning_sessions (id, user_id) on delete cascade,
  constraint focus_records_coding_owner_fk   foreign key (coding_session_id, user_id)
    references public.coding_sessions (id, user_id) on delete cascade,
  constraint focus_records_kind_check        check (
    (kind = 'study' and learning_session_id is not null and coding_session_id is null)
    or (kind = 'work' and coding_session_id is not null and learning_session_id is null)),
  constraint focus_records_seconds_check     check (focused_seconds between 1 and 86400 and session_seconds >= focused_seconds)
);

create index focus_records_day_owner_idx      on public.focus_records (record_date, user_id);
create index focus_records_user_idx           on public.focus_records (user_id);
create index focus_records_learning_owner_idx on public.focus_records (learning_session_id, user_id);
create index focus_records_coding_owner_idx   on public.focus_records (coding_session_id, user_id);

comment on table public.focus_records is
  'Timed focus per UTC day; session_seconds is the total of the session it belongs to. Written only by lifeos_focus_finish, removed with its session.';

-- -----------------------------------------------------------------------------
-- plan_blocks: planned time on the day timeline, once or on chosen weekdays
-- (1 = Monday to 7 = Sunday). Dates and times are local to the profile timezone.
-- -----------------------------------------------------------------------------
create table public.plan_blocks (
  id                uuid        primary key default gen_random_uuid(),
  user_id           uuid        not null references auth.users (id) on delete cascade,
  title             text        not null,
  block_date        date        not null,
  start_time        time        not null,
  duration_minutes  integer     not null,
  subject_id        uuid,
  task_id           uuid,
  repeat_days       smallint[],
  repeat_until      date,
  skipped_dates     date[]      not null default '{}',
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),

  constraint plan_blocks_id_user_key      unique (id, user_id),
  constraint plan_blocks_subject_owner_fk foreign key (subject_id, user_id)
    references public.subjects (id, user_id) on delete set null (subject_id),
  constraint plan_blocks_task_owner_fk    foreign key (task_id, user_id)
    references public.tasks (id, user_id) on delete set null (task_id),
  constraint plan_blocks_title_check      check (btrim(title) <> '' and char_length(title) <= 160),
  constraint plan_blocks_duration_check   check (duration_minutes between 5 and 1440),
  constraint plan_blocks_repeat_check     check (repeat_days is null or (cardinality(repeat_days) between 1 and 7 and repeat_days <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[])),
  constraint plan_blocks_until_check      check (repeat_until is null or (repeat_days is not null and repeat_until >= block_date)),
  constraint plan_blocks_skipped_check    check (cardinality(skipped_dates) <= 400)
);

create index plan_blocks_owner_date_idx    on public.plan_blocks (user_id, block_date);
create index plan_blocks_subject_owner_idx on public.plan_blocks (subject_id, user_id);
create index plan_blocks_task_owner_idx    on public.plan_blocks (task_id, user_id);

comment on table public.plan_blocks is
  'Planned time blocks. A repeating block starts on block_date and skips the days in skipped_dates.';

create trigger lifeos_updated_at before update on public.plan_blocks
  for each row execute function public.lifeos_set_updated_at();

-- -----------------------------------------------------------------------------
-- exams: upcoming exams. A result is an assessment; result_skipped means none is wanted.
-- -----------------------------------------------------------------------------
create table public.exams (
  id              uuid        primary key default gen_random_uuid(),
  user_id         uuid        not null references auth.users (id) on delete cascade,
  title           text        not null,
  exam_date       date        not null,
  exam_time       time,
  subject_id      uuid,
  assessment_id   uuid,
  result_skipped  boolean     not null default false,
  notes           text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),

  constraint exams_id_user_key          unique (id, user_id),
  constraint exams_subject_owner_fk     foreign key (subject_id, user_id)
    references public.subjects (id, user_id) on delete set null (subject_id),
  constraint exams_assessment_owner_fk  foreign key (assessment_id, user_id)
    references public.assessments (id, user_id) on delete set null (assessment_id),
  constraint exams_title_check          check (btrim(title) <> '' and char_length(title) <= 180),
  constraint exams_notes_check          check (notes is null or char_length(notes) <= 2000)
);

create index exams_owner_date_idx       on public.exams (user_id, exam_date);
create index exams_subject_owner_idx    on public.exams (subject_id, user_id);
create index exams_assessment_owner_idx on public.exams (assessment_id, user_id);

comment on table public.exams is 'Upcoming and past exams, counted down in the profile timezone.';

create trigger lifeos_updated_at before update on public.exams
  for each row execute function public.lifeos_set_updated_at();

-- -----------------------------------------------------------------------------
-- TRUNCATE protection, RLS and grants
-- -----------------------------------------------------------------------------
create trigger lifeos_no_truncate before truncate on public.focus_timers
  for each statement execute function public.lifeos_reject_truncate();
create trigger lifeos_no_truncate before truncate on public.focus_records
  for each statement execute function public.lifeos_reject_truncate();
create trigger lifeos_no_truncate before truncate on public.plan_blocks
  for each statement execute function public.lifeos_reject_truncate();
create trigger lifeos_no_truncate before truncate on public.exams
  for each statement execute function public.lifeos_reject_truncate();

alter table public.focus_timers  enable row level security;
alter table public.focus_records enable row level security;
alter table public.plan_blocks   enable row level security;
alter table public.exams         enable row level security;

create policy lifeos_focus_timers_owner_access on public.focus_timers
  for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy lifeos_focus_records_owner_access on public.focus_records
  for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy lifeos_plan_blocks_owner_access on public.plan_blocks
  for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy lifeos_exams_owner_access on public.exams
  for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

revoke all on table public.focus_timers, public.focus_records, public.plan_blocks, public.exams from anon, authenticated;
grant select on table public.focus_timers  to authenticated;
grant select on table public.focus_records to authenticated;
grant select, insert, update, delete on table public.plan_blocks to authenticated;
grant select, insert, update, delete on table public.exams       to authenticated;
revoke all on table public.active_learning_sessions from anon;
grant select on table public.active_learning_sessions to authenticated;

-- -----------------------------------------------------------------------------
-- Timer functions
-- -----------------------------------------------------------------------------

-- Seconds of focus in a timer's elapsed time: all of it for a stopwatch, the focus phases for a Pomodoro.
create function public.lifeos_focus_seconds(p_mode text, p_focus_minutes integer, p_break_minutes integer, p_elapsed integer)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case when p_mode = 'pomodoro'
    then (p_elapsed / ((p_focus_minutes + p_break_minutes) * 60)) * p_focus_minutes * 60
         + least(p_elapsed % ((p_focus_minutes + p_break_minutes) * 60), p_focus_minutes * 60)
    else p_elapsed end
$$;

-- Starts the caller's timer. Null when one already exists, so two devices cannot start two.
create function public.lifeos_focus_start(
  p_kind text, p_subject_id uuid, p_quest_id uuid, p_project_id uuid, p_topic text, p_session_type text,
  p_mode text, p_focus_minutes integer, p_break_minutes integer, p_earlier_minutes integer)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  timer_id uuid;
begin
  if caller is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  insert into public.focus_timers (user_id, kind, subject_id, quest_id, project_id, topic, session_type, mode, focus_minutes, break_minutes, earlier_minutes)
  values (caller, p_kind, p_subject_id, p_quest_id, p_project_id, nullif(btrim(p_topic), ''), coalesce(p_session_type, 'study'),
          coalesce(p_mode, 'stopwatch'), coalesce(p_focus_minutes, 25), coalesce(p_break_minutes, 5), coalesce(p_earlier_minutes, 0))
  on conflict (user_id) do nothing
  returning id into timer_id;
  return timer_id;
end;
$$;

-- Pauses or continues the caller's timer. False when that timer is gone or already in that state.
create function public.lifeos_focus_set_running(p_timer_id uuid, p_running boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_running then
    update public.focus_timers set running_since = now()
     where id = p_timer_id and user_id = (select auth.uid()) and running_since is null;
  else
    update public.focus_timers
       set elapsed_seconds = elapsed_seconds + greatest(0, floor(extract(epoch from now() - running_since)))::integer,
           running_since = null
     where id = p_timer_id and user_id = (select auth.uid()) and running_since is not null;
  end if;
  return found;
end;
$$;

-- Removes the caller's timer without saving anything.
create function public.lifeos_focus_discard(p_timer_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.focus_timers where id = p_timer_id and user_id = (select auth.uid());
  return found;
end;
$$;

-- Ends the caller's timer and saves it as a learning session (study) or a coding session (work), in one step.
-- Returns {status, minutes, session_id}. status is:
--   'saved'          done, the timer is gone;
--   'missing'        no such timer (another device already ended it), nothing saved;
--   'too_short'      under a minute, nothing changed: the app offers to discard it;
--   'confirm_length' over four hours, nothing changed: call again with p_minutes.
-- p_minutes can only shorten the session. Minutes added at the start are saved but never recorded as timed focus.
create function public.lifeos_focus_finish(p_timer_id uuid, p_minutes integer, p_notes text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  timer public.focus_timers;
  ended timestamptz := now();
  elapsed integer;
  focused integer;
  total_minutes integer;
  subject_name text;
  notes_text text := nullif(btrim(p_notes), '');
  new_session uuid;
begin
  select * into timer from public.focus_timers where id = p_timer_id and user_id = caller for update;
  if not found then
    return jsonb_build_object('status', 'missing');
  end if;
  if p_minutes is not null and p_minutes < 1 then
    raise exception 'The length must be at least one minute' using errcode = '22023';
  end if;
  if char_length(notes_text) > 4000 then
    raise exception 'The notes are too long' using errcode = '22023';
  end if;

  elapsed := timer.elapsed_seconds + coalesce(greatest(0, floor(extract(epoch from ended - timer.running_since)))::integer, 0);
  focused := public.lifeos_focus_seconds(timer.mode, timer.focus_minutes, timer.break_minutes, elapsed);
  if focused < 60 and timer.earlier_minutes = 0 then
    return jsonb_build_object('status', 'too_short', 'minutes', 0);
  end if;

  total_minutes := least(1440, greatest(1, round(focused / 60.0)::integer + timer.earlier_minutes));
  if p_minutes is null and focused > 4 * 3600 then
    return jsonb_build_object('status', 'confirm_length', 'minutes', total_minutes);
  end if;
  if p_minutes is not null and p_minutes < total_minutes then
    total_minutes := p_minutes;
    focused := least(focused, p_minutes * 60);
  end if;
  focused := least(focused, 86400);

  if timer.kind = 'study' then
    select name into subject_name from public.subjects where id = timer.subject_id and user_id = caller;
    insert into public.learning_sessions (user_id, quest_id, subject_id, topic, pillar, session_type, started_at, duration_minutes, notes)
    values (caller, timer.quest_id, timer.subject_id,
            coalesce(timer.topic, subject_name, case when timer.quest_id is null then 'Focus session' end),
            case when timer.quest_id is null and timer.subject_id is not null then 'academic' end,
            timer.session_type, timer.started_at - make_interval(mins => timer.earlier_minutes), total_minutes, notes_text)
    returning id into new_session;
  else
    insert into public.coding_sessions (user_id, project_id, started_at, duration_minutes, notes)
    values (caller, timer.project_id, timer.started_at - make_interval(mins => timer.earlier_minutes), total_minutes,
            nullif(concat_ws(e'\n', timer.topic, notes_text), ''))
    returning id into new_session;
  end if;

  -- Shares the focused time over the UTC days the timer covered, by how much of each day it covered.
  insert into public.focus_records (user_id, kind, learning_session_id, coding_session_id, record_date, focused_seconds, session_seconds)
  select caller, timer.kind,
         case when timer.kind = 'study' then new_session end,
         case when timer.kind = 'work' then new_session end,
         part.day, part.seconds, focused
    from (
      select day::date as day,
             round(focused * extract(epoch from least(ended, (day + interval '1 day') at time zone 'UTC') - greatest(timer.started_at, day at time zone 'UTC'))
                   / greatest(1, extract(epoch from ended - timer.started_at)))::integer as seconds
        from generate_series(date_trunc('day', timer.started_at at time zone 'UTC'), date_trunc('day', ended at time zone 'UTC'), interval '1 day') as day
    ) as part
   where part.seconds between 1 and focused;

  delete from public.focus_timers where id = timer.id and user_id = caller;
  return jsonb_build_object('status', 'saved', 'minutes', total_minutes, 'session_id', new_session);
end;
$$;

revoke all on function public.lifeos_focus_seconds(text, integer, integer, integer) from public, anon, authenticated;
revoke all on function public.lifeos_focus_start(text, uuid, uuid, uuid, text, text, text, integer, integer, integer) from public, anon;
revoke all on function public.lifeos_focus_set_running(uuid, boolean) from public, anon;
revoke all on function public.lifeos_focus_discard(uuid) from public, anon;
revoke all on function public.lifeos_focus_finish(uuid, integer, text) from public, anon;
grant execute on function public.lifeos_focus_start(text, uuid, uuid, uuid, text, text, text, integer, integer, integer) to authenticated;
grant execute on function public.lifeos_focus_set_running(uuid, boolean) to authenticated;
grant execute on function public.lifeos_focus_discard(uuid) to authenticated;
grant execute on function public.lifeos_focus_finish(uuid, integer, text) to authenticated;
