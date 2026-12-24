-- Reads the signed-in user's id once per query instead of once per row in every owner policy
-- (Supabase performance lint 0003): auth.uid() becomes (select auth.uid()).
--
-- The rules mean exactly what they did: same policies, tables, roles and commands, same comparisons. Only the
-- expressions change. This includes the four legacy tables (rabbit_holes, rabbit_hole_resources,
-- rabbit_hole_experiments, study_sessions); their data, columns and grants are not touched.
-- tests/rls-initplan-migration.test.mjs compares every rule below with the migration that created it.
-- Re-running is harmless.

-- Preconditions (read-only): fail loudly if a policy is missing or is not the one the migrations created.
do $preconditions$
declare
  expected text[] := array[
    'lifeos_profiles_owner_access',
    'lifeos_habits_owner_access', 'lifeos_habit_logs_owner_access', 'lifeos_tasks_owner_access',
    'lifeos_daily_reviews_owner_access', 'lifeos_weekly_reviews_owner_access',
    'lifeos_goals_owner_access', 'lifeos_goal_milestones_owner_access', 'lifeos_goal_progress_entries_owner_access',
    'lifeos_workouts_owner_access', 'lifeos_exercises_owner_access', 'lifeos_exercise_sets_owner_access',
    'lifeos_running_sessions_owner_access', 'lifeos_body_metrics_owner_access', 'lifeos_sleep_logs_owner_access',
    'lifeos_books_owner_access', 'lifeos_reading_sessions_owner_access',
    'lifeos_knowledge_notes_owner_access', 'lifeos_knowledge_tags_owner_access', 'lifeos_knowledge_note_tags_owner_access',
    'lifeos_knowledge_links_owner_access', 'lifeos_knowledge_book_links_owner_access',
    'lifeos_subjects_owner_access', 'lifeos_subject_topics_owner_access', 'lifeos_study_sessions_owner_access',
    'lifeos_revision_items_owner_access', 'lifeos_assessments_owner_access', 'lifeos_error_log_items_owner_access',
    'lifeos_projects_owner_access', 'lifeos_project_milestones_owner_access', 'lifeos_project_tasks_owner_access',
    'lifeos_coding_sessions_owner_access', 'lifeos_shipping_logs_owner_access',
    'lifeos_rabbit_holes_owner_access', 'lifeos_rabbit_hole_resources_owner_access', 'lifeos_rabbit_hole_experiments_owner_access',
    'lifeos_dsa_logs_owner_access', 'lifeos_speaking_sessions_owner_access', 'lifeos_videos_owner_access',
    'habit_calendar_connections_owner_access', 'habit_calendar_events_owner_access',
    'lifeos_side_quests_owner_access', 'lifeos_quest_objectives_owner_access', 'lifeos_quest_milestones_owner_access', 'lifeos_quest_notes_owner_access',
    'lifeos_learning_sessions_owner_access',
    'lifeos_learning_resources_owner_access', 'lifeos_resource_source_records_owner_access', 'lifeos_quest_resources_owner_access',
    'lifeos_import_runs_owner_access', 'lifeos_import_candidates_owner_access'
  ];
  unexpected text;
begin
  select string_agg(name, ', ') into unexpected
  from unnest(expected) as name
  where not exists (
    select 1 from pg_policies p
    where p.schemaname = 'public' and p.policyname = name
      and p.cmd = 'ALL' and p.permissive = 'PERMISSIVE' and p.roles = array['authenticated']::name[]
  );
  if unexpected is not null then
    raise exception 'rls_initplan: missing or changed policies: %', unexpected;
  end if;
end
$preconditions$;

-- Core
alter policy lifeos_profiles_owner_access on public.profiles
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
alter policy lifeos_habits_owner_access on public.habits
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy lifeos_habit_logs_owner_access on public.habit_logs
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy lifeos_tasks_owner_access on public.tasks
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy lifeos_daily_reviews_owner_access on public.daily_reviews
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy lifeos_weekly_reviews_owner_access on public.weekly_reviews
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy lifeos_goals_owner_access on public.goals
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy lifeos_goal_milestones_owner_access on public.goal_milestones
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy lifeos_goal_progress_entries_owner_access on public.goal_progress_entries
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy lifeos_workouts_owner_access on public.workouts
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy lifeos_exercises_owner_access on public.exercises
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy lifeos_exercise_sets_owner_access on public.exercise_sets
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy lifeos_running_sessions_owner_access on public.running_sessions
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy lifeos_body_metrics_owner_access on public.body_metrics
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy lifeos_sleep_logs_owner_access on public.sleep_logs
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy lifeos_books_owner_access on public.books
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy lifeos_reading_sessions_owner_access on public.reading_sessions
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy lifeos_knowledge_notes_owner_access on public.knowledge_notes
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy lifeos_knowledge_tags_owner_access on public.knowledge_tags
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy lifeos_knowledge_note_tags_owner_access on public.knowledge_note_tags
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy lifeos_knowledge_links_owner_access on public.knowledge_links
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy lifeos_knowledge_book_links_owner_access on public.knowledge_book_links
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy lifeos_subjects_owner_access on public.subjects
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy lifeos_subject_topics_owner_access on public.subject_topics
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy lifeos_study_sessions_owner_access on public.study_sessions
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy lifeos_revision_items_owner_access on public.revision_items
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy lifeos_assessments_owner_access on public.assessments
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy lifeos_error_log_items_owner_access on public.error_log_items
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy lifeos_projects_owner_access on public.projects
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy lifeos_project_milestones_owner_access on public.project_milestones
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy lifeos_project_tasks_owner_access on public.project_tasks
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy lifeos_coding_sessions_owner_access on public.coding_sessions
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy lifeos_shipping_logs_owner_access on public.shipping_logs
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy lifeos_rabbit_holes_owner_access on public.rabbit_holes
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy lifeos_rabbit_hole_resources_owner_access on public.rabbit_hole_resources
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy lifeos_rabbit_hole_experiments_owner_access on public.rabbit_hole_experiments
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy lifeos_dsa_logs_owner_access on public.dsa_logs
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy lifeos_speaking_sessions_owner_access on public.speaking_sessions
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy lifeos_videos_owner_access on public.videos
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Google Calendar
alter policy habit_calendar_connections_owner_access on public.habit_calendar_connections
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy habit_calendar_events_owner_access on public.habit_calendar_events
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.habits h
      where h.id = habit_calendar_events.habit_id
        and h.user_id = (select auth.uid())
    )
  )
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.habits h
      where h.id = habit_calendar_events.habit_id
        and h.user_id = (select auth.uid())
    )
  );

-- Side Quests, learning sessions, Resource Library, imports
alter policy lifeos_side_quests_owner_access on public.side_quests
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy lifeos_quest_objectives_owner_access on public.quest_objectives
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy lifeos_quest_milestones_owner_access on public.quest_milestones
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy lifeos_quest_notes_owner_access on public.quest_notes
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy lifeos_learning_sessions_owner_access on public.learning_sessions
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy lifeos_learning_resources_owner_access on public.learning_resources
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy lifeos_resource_source_records_owner_access on public.resource_source_records
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy lifeos_quest_resources_owner_access on public.quest_resources
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy lifeos_import_runs_owner_access on public.import_runs
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy lifeos_import_candidates_owner_access on public.import_candidates
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
