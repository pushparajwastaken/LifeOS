-- Records when each field of a record was last edited, so the newer of two edits wins even when it arrives first.
-- updated_at can't answer that: it is the time a save reached the database, and the phone app saves offline.
--
-- field_times maps a column name to a time, for example {"title": "2026-12-29T10:00:00+00:00"}. Only edited columns
-- are listed. A save that doesn't mention field_times (the website) is stamped with the current time. The phone app
-- sends the time of its own edit, which can never be later than now.
--
-- Adds one column and one trigger to each table the app edits, and one function. No existing row, policy, grant or
-- function changes. The new column's default is constant, so existing rows are not rewritten.

-- Preconditions (read-only): fail loudly instead of replacing something.
do $preconditions$
begin
  if to_regprocedure('public.lifeos_set_updated_at()') is null then
    raise exception 'field_edit_times: the core migration is not applied';
  end if;
  if to_regclass('public.learning_resources') is null then
    raise exception 'field_edit_times: the resource library migration is not applied';
  end if;
  if exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'lifeos_set_field_times'
  ) then
    raise exception 'field_edit_times: the function already exists';
  end if;
end
$preconditions$;

create function public.lifeos_set_field_times()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  before_edit jsonb := to_jsonb(old);
  sent jsonb := new.field_times;
  times jsonb := old.field_times;
  field text;
  field_value jsonb;
  edited_at timestamptz;
begin
  for field, field_value in select key, value from jsonb_each(to_jsonb(new)) loop
    continue when field in ('field_times', 'updated_at') or field_value is not distinct from before_edit -> field;
    edited_at := now();
    -- A time that is only the old one again was not sent with this edit.
    if sent ->> field is distinct from times ->> field then
      edited_at := least(edited_at, (sent ->> field)::timestamptz);
    end if;
    times := times || jsonb_build_object(field, edited_at);
  end loop;
  -- Times of fields that did not change stay as they were, whatever was sent.
  new.field_times := times;
  return new;
end;
$function$;

revoke all on function public.lifeos_set_field_times() from public, anon, authenticated;

do $field_times$
declare
  table_name text;
begin
  foreach table_name in array array[
    'profiles','habits','habit_logs','tasks','daily_reviews','weekly_reviews','goals','goal_milestones','goal_progress_entries',
    'workouts','exercises','exercise_sets','running_sessions','body_metrics','sleep_logs','books','reading_sessions',
    'knowledge_notes','knowledge_tags','subjects','subject_topics','revision_items','assessments','error_log_items',
    'projects','project_milestones','project_tasks','coding_sessions','shipping_logs','dsa_logs','speaking_sessions','videos',
    'side_quests','quest_objectives','quest_milestones','learning_sessions','learning_resources'
  ] loop
    execute format(
      'alter table public.%I add column field_times jsonb not null default ''{}''::jsonb, add constraint %I check (jsonb_typeof(field_times) = ''object'')',
      table_name, table_name || '_field_times_check'
    );
    execute format(
      'create trigger lifeos_field_times before update on public.%I for each row execute function public.lifeos_set_field_times()',
      table_name
    );
  end loop;
end
$field_times$;
