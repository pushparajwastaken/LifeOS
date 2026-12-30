-- Lets a to-do and a note belong to a subject, so a subject's page can show them.
--
-- Adds an optional subject_id with a foreign key and an index to public.tasks and public.knowledge_notes.
-- The key includes user_id, so a row can only point to its owner's subject. Deleting a subject keeps the row
-- and clears the link. Existing rows get no subject.
--
-- Replaces lifeos_complete_repeating_task so that the next occurrence keeps the subject. Nothing else in it
-- changes, and replacing it keeps its grants. The tables' existing grants and owner policies cover the new
-- column. App code from before this change keeps working.

-- Preconditions (read-only): fail loudly instead of replacing something unexpected.
do $preconditions$
begin
  if to_regclass('public.tasks') is null or to_regclass('public.knowledge_notes') is null or to_regclass('public.subjects') is null then
    raise exception 'subject_links precondition failed: a required table is missing';
  end if;
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name in ('tasks', 'knowledge_notes') and column_name = 'subject_id'
  ) then
    raise exception 'subject_links precondition failed: a subject_id column already exists';
  end if;
  -- Creating the function here instead of replacing it would leave it callable by everyone.
  if to_regprocedure('public.lifeos_complete_repeating_task(uuid, timestamptz, timestamptz)') is null then
    raise exception 'subject_links precondition failed: apply 20261222100000_complete_repeating_task first';
  end if;
end
$preconditions$;

alter table public.tasks add column subject_id uuid;
alter table public.tasks add constraint tasks_subject_owner_fk
  foreign key (subject_id, user_id) references public.subjects (id, user_id) on delete set null (subject_id);
create index tasks_subject_owner_idx on public.tasks (subject_id, user_id);

alter table public.knowledge_notes add column subject_id uuid;
alter table public.knowledge_notes add constraint knowledge_notes_subject_owner_fk
  foreign key (subject_id, user_id) references public.subjects (id, user_id) on delete set null (subject_id);
create index knowledge_notes_subject_owner_idx on public.knowledge_notes (subject_id, user_id);

create or replace function public.lifeos_complete_repeating_task(p_task_id uuid, p_expected_due_at timestamptz, p_next_due_at timestamptz)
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

  insert into public.tasks (user_id, title, description, priority, pillar, estimated_minutes, recurrence, subject_id, status, due_at)
  values (completed.user_id, completed.title, completed.description, completed.priority, completed.pillar,
          completed.estimated_minutes, completed.recurrence, completed.subject_id, 'todo', p_next_due_at);
  return true;
end
$function$;
