-- Completes a repeating task and creates its next occurrence in one transaction, so neither can happen alone.
-- The app works out the next due time (it needs the user's timezone and the repeat rules in
-- features/tasks/task-recurrence.ts) and passes it in.
--
-- Runs with the caller's rights: RLS on public.tasks and the table's grants still apply. Adds one function;
-- no table, column, policy or existing function changes. Until this is applied the app falls back to two
-- separate writes and tells the user if the second one fails.

-- Preconditions (read-only): fail loudly instead of replacing something.
do $preconditions$
begin
  if to_regclass('public.tasks') is null then
    raise exception 'complete_repeating_task: public.tasks is missing';
  end if;
  if exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'lifeos_complete_repeating_task'
  ) then
    raise exception 'complete_repeating_task: the function already exists';
  end if;
end
$preconditions$;

create function public.lifeos_complete_repeating_task(p_task_id uuid, p_expected_due_at timestamptz, p_next_due_at timestamptz)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  completed public.tasks;
begin
  if p_next_due_at is null then
    raise exception 'The next due time is required' using errcode = '22004';
  end if;

  -- Only the call that closes the task goes on to create the next one, so a double click makes one task.
  -- The due date must be the one the next due time was worked out from.
  update public.tasks
  set status = 'done', completed_at = now(), updated_at = now()
  where id = p_task_id
    and user_id = (select auth.uid())
    and status in ('todo', 'in_progress')
    and recurrence is not null
    and due_at is not distinct from p_expected_due_at
  returning * into completed;
  if not found then
    return false;
  end if;

  insert into public.tasks (user_id, title, description, priority, pillar, estimated_minutes, recurrence, status, due_at)
  values (completed.user_id, completed.title, completed.description, completed.priority, completed.pillar,
          completed.estimated_minutes, completed.recurrence, 'todo', p_next_due_at);
  return true;
end
$function$;

comment on function public.lifeos_complete_repeating_task(uuid, timestamptz, timestamptz) is
  'Marks the caller''s open repeating task as done and creates its next occurrence, both or neither. False when the task is not open, not repeating, not theirs, or its due date changed.';

revoke all on function public.lifeos_complete_repeating_task(uuid, timestamptz, timestamptz) from public, anon;
grant execute on function public.lifeos_complete_repeating_task(uuid, timestamptz, timestamptz) to authenticated;
