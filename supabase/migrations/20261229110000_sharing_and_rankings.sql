-- =============================================================================
-- LifeOS: sharing and rankings
-- Adds public_profiles (what a user chose to show), study_groups, group_members
-- and group_invites, and the functions that let users see each other's totals.
--
-- Nobody gets direct read access to another user's rows: every policy here is
-- owner-only. What crosses between users comes only from the functions below,
-- which run with the owner's rights (security definer), check the caller
-- themselves and return nothing except a public name, focus totals, a place and,
-- inside a shared group, the timer state. Emails, notes, topics, projects and
-- account ids are never returned; people are identified by profile_id.
--
-- App-wide sharing is off until the user turns on_leaderboard on. Joining a group
-- shares with that group only, and ends when the user leaves.
-- Depends on 20261229100000_study_features.sql. Changes no existing object.
-- =============================================================================

do $preconditions$
begin
  if to_regclass('public.focus_records') is null or to_regclass('public.focus_timers') is null then
    raise exception 'sharing precondition failed: the study features are missing';
  end if;
  if to_regclass('public.public_profiles') is not null or to_regclass('public.study_groups') is not null
     or to_regclass('public.group_members') is not null or to_regclass('public.group_invites') is not null then
    raise exception 'sharing precondition failed: a sharing table already exists';
  end if;
end;
$preconditions$;

-- -----------------------------------------------------------------------------
-- Tables
-- -----------------------------------------------------------------------------
create table public.public_profiles (
  user_id         uuid        primary key references auth.users (id) on delete cascade,
  profile_id      uuid        not null default gen_random_uuid(),
  public_name     text        not null,
  on_leaderboard  boolean     not null default false,
  show_subject    boolean     not null default false,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),

  constraint public_profiles_profile_key unique (profile_id),
  constraint public_profiles_name_check  check (public_name = btrim(public_name) and char_length(public_name) between 2 and 40),
  -- No control, invisible or text-reversing characters, and at least one character that can be seen: other people read
  -- this name. Joiners (200C, 200D) stay allowed inside a name, because Indic scripts and emoji need them.
  constraint public_profiles_name_visible_check check (
    public_name !~ '[[:cntrl:]\u200B\u200E\u200F\u2028-\u202E\u2060-\u206F\uFEFF]'
    and public_name ~ '[^\s\u00A0\u115F\u1160\u200C\u200D\u2800\u3164\uFFA0]')
);

create unique index public_profiles_name_key on public.public_profiles (lower(public_name));

comment on table public.public_profiles is
  'The name and sharing choices of a user who set up sharing. on_leaderboard also makes the profile page visible.';

create trigger lifeos_updated_at before update on public.public_profiles
  for each row execute function public.lifeos_set_updated_at();

create table public.study_groups (
  id          uuid        primary key default gen_random_uuid(),
  user_id     uuid        not null references auth.users (id) on delete cascade,
  name        text        not null,
  created_at  timestamptz not null default now(),

  constraint study_groups_name_check check (name = btrim(name) and char_length(name) between 1 and 80),
  constraint study_groups_name_visible_check check (
    name !~ '[[:cntrl:]\u200B\u200E\u200F\u2028-\u202E\u2060-\u206F\uFEFF]'
    and name ~ '[^\s\u00A0\u115F\u1160\u200C\u200D\u2800\u3164\uFFA0]')
);

create index study_groups_user_idx on public.study_groups (user_id);

comment on table public.study_groups is 'user_id is the member who manages the group.';

create table public.group_members (
  group_id   uuid        not null references public.study_groups (id) on delete cascade,
  user_id    uuid        not null references public.public_profiles (user_id) on delete cascade,
  joined_at  timestamptz not null default now(),

  constraint group_members_pkey primary key (group_id, user_id)
);

create index group_members_user_idx on public.group_members (user_id);

create table public.group_invites (
  group_id    uuid        primary key references public.study_groups (id) on delete cascade,
  user_id     uuid        not null references auth.users (id) on delete cascade,
  token       uuid        not null default gen_random_uuid(),
  expires_at  timestamptz,
  created_at  timestamptz not null default now(),

  constraint group_invites_token_key unique (token)
);

create index group_invites_user_idx on public.group_invites (user_id);

comment on table public.group_invites is 'The one working invitation of a group. Removing a member deletes it, so an old link stops working.';

-- -----------------------------------------------------------------------------
-- TRUNCATE protection, RLS and grants. Groups are written only by functions.
-- -----------------------------------------------------------------------------
create trigger lifeos_no_truncate before truncate on public.public_profiles
  for each statement execute function public.lifeos_reject_truncate();
create trigger lifeos_no_truncate before truncate on public.study_groups
  for each statement execute function public.lifeos_reject_truncate();
create trigger lifeos_no_truncate before truncate on public.group_members
  for each statement execute function public.lifeos_reject_truncate();
create trigger lifeos_no_truncate before truncate on public.group_invites
  for each statement execute function public.lifeos_reject_truncate();

alter table public.public_profiles enable row level security;
alter table public.study_groups    enable row level security;
alter table public.group_members   enable row level security;
alter table public.group_invites   enable row level security;

create policy lifeos_public_profiles_owner_access on public.public_profiles
  for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy lifeos_study_groups_owner_access on public.study_groups
  for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy lifeos_group_members_owner_access on public.group_members
  for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy lifeos_group_invites_owner_access on public.group_invites
  for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

revoke all on table public.public_profiles, public.study_groups, public.group_members, public.group_invites from anon, authenticated;
grant select on table public.public_profiles to authenticated;
grant insert (user_id, public_name, on_leaderboard, show_subject) on table public.public_profiles to authenticated;
grant update (public_name, on_leaderboard, show_subject) on table public.public_profiles to authenticated;
grant select on table public.study_groups  to authenticated;
grant select on table public.group_members to authenticated;
grant select on table public.group_invites to authenticated;

-- -----------------------------------------------------------------------------
-- Rankings
-- -----------------------------------------------------------------------------

-- First UTC day of a period; weeks start on Monday.
create function public.lifeos_period_start(p_period text)
returns date
language plpgsql
stable
set search_path = ''
as $$
begin
  if p_period is null or p_period not in ('day', 'week', 'month', 'year') then
    raise exception 'Unknown period' using errcode = '22023';
  end if;
  return date_trunc(p_period, now() at time zone 'UTC')::date;
end;
$$;

-- Timed focus per user since a day. Internal: returns account ids, so no client may call it.
-- Sessions in Recently deleted do not count, shortening a session lowers its time, and a day counts 16 hours at most.
create function public.lifeos_focus_totals(p_since date, p_kind text)
returns table (user_id uuid, seconds bigint)
language sql
stable
set search_path = ''
as $$
  select per_day.user_id, sum(least(per_day.seconds, 57600))::bigint
    from (
      select r.user_id, r.record_date,
             sum(floor(r.focused_seconds * least(1.0, coalesce(l.duration_minutes, c.duration_minutes) * 60.0 / r.session_seconds))) as seconds
        from public.focus_records r
        left join public.learning_sessions l on l.id = r.learning_session_id
        left join public.coding_sessions c on c.id = r.coding_session_id
       where r.record_date >= p_since
         and (p_kind = 'all' or r.kind = p_kind)
         and l.deleted_at is null
       group by r.user_id, r.record_date
    ) as per_day
   group by per_day.user_id
  having sum(per_day.seconds) >= 60
$$;

-- The app-wide board (p_group_id null) or a group's board: the first 100 places plus the caller's own row.
-- Equal times share a place. A group's board is empty for anyone who is not a member.
create function public.lifeos_leaderboard(p_period text, p_kind text, p_group_id uuid)
returns table (place bigint, profile_id uuid, public_name text, seconds bigint, participants bigint, is_me boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
begin
  if caller is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if p_kind is null or p_kind not in ('all', 'study', 'work') then
    raise exception 'Unknown kind' using errcode = '22023';
  end if;
  return query
    with board as (
      select rank() over (order by t.seconds desc) as board_place, p.profile_id as board_profile, p.public_name as board_name,
             t.seconds as board_seconds, count(*) over () as board_size, p.user_id = caller as mine
        from public.lifeos_focus_totals(public.lifeos_period_start(p_period), p_kind) t
        join public.public_profiles p on p.user_id = t.user_id
       where case
         when p_group_id is null then p.on_leaderboard
         else exists (select 1 from public.group_members g where g.group_id = p_group_id and g.user_id = p.user_id)
              and exists (select 1 from public.group_members g where g.group_id = p_group_id and g.user_id = caller)
         end
    )
    select b.board_place, b.board_profile, b.board_name, b.board_seconds, b.board_size, b.mine
      from board b
     where b.board_place <= 100 or b.mine
     order by b.board_place, lower(b.board_name)
     limit 201;
end;
$$;

-- A visible profile: one row per period, with place null when there is no ranked time. No rows when the
-- profile does not exist or its owner is not on the leaderboard (owners always see their own).
create function public.lifeos_public_profile(p_profile_id uuid)
returns table (public_name text, is_me boolean, on_leaderboard boolean, period text, seconds bigint, place bigint, participants bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  person public.public_profiles;
begin
  if caller is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  select * into person from public.public_profiles p where p.profile_id = p_profile_id;
  if not found or not (person.on_leaderboard or person.user_id = caller) then
    return;
  end if;
  return query
    select person.public_name, person.user_id = caller, person.on_leaderboard, periods.name,
           coalesce(mine.board_seconds, 0::bigint), mine.board_place, coalesce(mine.board_size, 0::bigint)
      from unnest(array['day', 'week', 'month', 'year']) with ordinality as periods (name, position)
      left join lateral (
        select board.* from (
          select t.user_id as board_user, t.seconds as board_seconds, rank() over (order by t.seconds desc) as board_place, count(*) over () as board_size
            from public.lifeos_focus_totals(public.lifeos_period_start(periods.name), 'all') t
            join public.public_profiles p on p.user_id = t.user_id and p.on_leaderboard
        ) as board
        where board.board_user = person.user_id
      ) as mine on true
     order by periods.position;
end;
$$;

-- -----------------------------------------------------------------------------
-- Groups. Functions that change something return a status the app turns into a message.
-- -----------------------------------------------------------------------------

-- Creates a group with the caller as its manager and first member. Statuses: created, needs_name, limit.
create function public.lifeos_group_create(p_name text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  new_group uuid;
begin
  if caller is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  -- The lock makes simultaneous calls by one user wait, so the limit cannot be passed.
  perform 1 from public.public_profiles where user_id = caller for update;
  if not found then
    return jsonb_build_object('status', 'needs_name');
  end if;
  if (select count(*) from public.group_members where user_id = caller) >= 20 then
    return jsonb_build_object('status', 'limit');
  end if;
  insert into public.study_groups (user_id, name) values (caller, btrim(p_name)) returning id into new_group;
  insert into public.group_members (group_id, user_id) values (new_group, caller);
  return jsonb_build_object('status', 'created', 'group_id', new_group);
end;
$$;

create function public.lifeos_group_rename(p_group_id uuid, p_name text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.study_groups set name = btrim(p_name) where id = p_group_id and user_id = (select auth.uid());
  return found;
end;
$$;

create function public.lifeos_group_delete(p_group_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.study_groups where id = p_group_id and user_id = (select auth.uid());
  return found;
end;
$$;

-- Makes a new invitation and ends the previous one. p_days null means it does not expire. Null when not the manager.
create function public.lifeos_group_invite_reset(p_group_id uuid, p_days integer)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  new_token uuid := gen_random_uuid();
begin
  if p_days is not null and p_days not between 1 and 365 then
    raise exception 'An invitation lasts from 1 to 365 days' using errcode = '22023';
  end if;
  perform 1 from public.study_groups where id = p_group_id and user_id = caller for update;
  if not found then
    return null;
  end if;
  insert into public.group_invites (group_id, user_id, token, expires_at)
  values (p_group_id, caller, new_token, now() + make_interval(days => p_days))
  on conflict (group_id) do update
    set user_id = excluded.user_id, token = excluded.token, expires_at = excluded.expires_at, created_at = now();
  return new_token;
end;
$$;

-- What an invitation leads to, shown before joining. No rows when it does not work any more.
create function public.lifeos_group_invite_info(p_token uuid)
returns table (group_id uuid, name text, members bigint, already_member boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
begin
  if caller is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  return query
    select g.id, g.name, (select count(*) from public.group_members m where m.group_id = g.id),
           exists (select 1 from public.group_members m where m.group_id = g.id and m.user_id = caller)
      from public.group_invites i
      join public.study_groups g on g.id = i.group_id
     where i.token = p_token and (i.expires_at is null or i.expires_at > now());
end;
$$;

-- Statuses: joined, already_member, invalid, needs_name, full, limit.
create function public.lifeos_group_join(p_token uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  target uuid;
begin
  if caller is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  select i.group_id into target from public.group_invites i
   where i.token = p_token and (i.expires_at is null or i.expires_at > now());
  if target is null then
    return jsonb_build_object('status', 'invalid');
  end if;
  -- Locks the group, so members joining together cannot pass its limit, then reads the invitation again:
  -- the manager may have reset it while this call waited.
  perform 1 from public.study_groups where id = target for update;
  perform 1 from public.group_invites i where i.group_id = target and i.token = p_token;
  if not found then
    return jsonb_build_object('status', 'invalid');
  end if;
  if exists (select 1 from public.group_members where group_id = target and user_id = caller) then
    return jsonb_build_object('status', 'already_member', 'group_id', target);
  end if;
  perform 1 from public.public_profiles where user_id = caller for update;
  if not found then
    return jsonb_build_object('status', 'needs_name');
  end if;
  if (select count(*) from public.group_members where user_id = caller) >= 20 then
    return jsonb_build_object('status', 'limit');
  end if;
  if (select count(*) from public.group_members where group_id = target) >= 50 then
    return jsonb_build_object('status', 'full');
  end if;
  insert into public.group_members (group_id, user_id) values (target, caller);
  return jsonb_build_object('status', 'joined', 'group_id', target);
end;
$$;

-- Leaves a group. If the manager leaves, the longest-standing member takes over; the last one out deletes the group.
create function public.lifeos_group_leave(p_group_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  manager uuid;
  successor uuid;
begin
  select user_id into manager from public.study_groups where id = p_group_id for update;
  delete from public.group_members where group_id = p_group_id and user_id = caller;
  if not found then
    return false;
  end if;
  if manager = caller then
    select user_id into successor from public.group_members where group_id = p_group_id order by joined_at, user_id limit 1;
    if successor is null then
      delete from public.study_groups where id = p_group_id;
    else
      update public.study_groups set user_id = successor where id = p_group_id;
      delete from public.group_invites where group_id = p_group_id;
    end if;
  end if;
  return true;
end;
$$;

-- The manager removes someone else. The invitation ends too, so the old link cannot be used to come back.
create function public.lifeos_group_remove(p_group_id uuid, p_profile_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
begin
  perform 1 from public.study_groups where id = p_group_id and user_id = caller for update;
  if not found then
    return false;
  end if;
  delete from public.group_members m
   using public.public_profiles p
   where m.group_id = p_group_id and p.user_id = m.user_id and p.profile_id = p_profile_id and m.user_id <> caller;
  if not found then
    return false;
  end if;
  delete from public.group_invites where group_id = p_group_id;
  return true;
end;
$$;

create function public.lifeos_my_groups()
returns table (group_id uuid, name text, members bigint, is_manager boolean, active_now bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select g.id, g.name, (select count(*) from public.group_members m where m.group_id = g.id), g.user_id = (select auth.uid()),
         (select count(*) from public.group_members m join public.focus_timers t on t.user_id = m.user_id
           where m.group_id = g.id and t.running_since is not null)
    from public.study_groups g
    join public.group_members mine on mine.group_id = g.id and mine.user_id = (select auth.uid())
   order by lower(g.name), g.id
$$;

-- Everyone in a group the caller belongs to; no rows otherwise. state is focus, break, paused or null (no timer).
-- subject is only for study timers of members who allow it. today_seconds includes the running timer.
create function public.lifeos_group_status(p_group_id uuid)
returns table (profile_id uuid, public_name text, is_me boolean, is_manager boolean, kind text, state text, subject text, focused_seconds integer, today_seconds bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  today date := public.lifeos_period_start('day');
begin
  if caller is null or not exists (select 1 from public.group_members g where g.group_id = p_group_id and g.user_id = caller) then
    return;
  end if;
  return query
    select p.profile_id, p.public_name, p.user_id = caller, p.user_id = g.user_id, t.kind,
           case
             when t.id is null then null
             when t.running_since is null then 'paused'
             when t.mode = 'pomodoro' and live.elapsed % ((t.focus_minutes + t.break_minutes) * 60) >= t.focus_minutes * 60 then 'break'
             else 'focus'
           end,
           case when p.show_subject and t.kind = 'study' then s.name end,
           live.focused,
           least(57600, coalesce(done.seconds, 0) + coalesce(least(live.focused, extract(epoch from now() - (today::timestamp at time zone 'UTC'))::integer), 0))::bigint
      from public.group_members m
      join public.study_groups g on g.id = m.group_id
      join public.public_profiles p on p.user_id = m.user_id
      left join public.focus_timers t on t.user_id = m.user_id
      left join public.subjects s on s.id = t.subject_id and s.user_id = t.user_id
      left join lateral (
        select e.elapsed, public.lifeos_focus_seconds(t.mode, t.focus_minutes, t.break_minutes, e.elapsed) as focused
          from (select t.elapsed_seconds + coalesce(greatest(0, floor(extract(epoch from now() - t.running_since)))::integer, 0) as elapsed) as e
      ) as live on t.id is not null
      left join public.lifeos_focus_totals(today, 'all') done on done.user_id = m.user_id
     where m.group_id = p_group_id
     order by lower(p.public_name);
end;
$$;

revoke all on function public.lifeos_period_start(text) from public, anon, authenticated;
revoke all on function public.lifeos_focus_totals(date, text) from public, anon, authenticated;
revoke all on function public.lifeos_leaderboard(text, text, uuid) from public, anon;
revoke all on function public.lifeos_public_profile(uuid) from public, anon;
revoke all on function public.lifeos_group_create(text) from public, anon;
revoke all on function public.lifeos_group_rename(uuid, text) from public, anon;
revoke all on function public.lifeos_group_delete(uuid) from public, anon;
revoke all on function public.lifeos_group_invite_reset(uuid, integer) from public, anon;
revoke all on function public.lifeos_group_invite_info(uuid) from public, anon;
revoke all on function public.lifeos_group_join(uuid) from public, anon;
revoke all on function public.lifeos_group_leave(uuid) from public, anon;
revoke all on function public.lifeos_group_remove(uuid, uuid) from public, anon;
revoke all on function public.lifeos_my_groups() from public, anon;
revoke all on function public.lifeos_group_status(uuid) from public, anon;
grant execute on function public.lifeos_leaderboard(text, text, uuid) to authenticated;
grant execute on function public.lifeos_public_profile(uuid) to authenticated;
grant execute on function public.lifeos_group_create(text) to authenticated;
grant execute on function public.lifeos_group_rename(uuid, text) to authenticated;
grant execute on function public.lifeos_group_delete(uuid) to authenticated;
grant execute on function public.lifeos_group_invite_reset(uuid, integer) to authenticated;
grant execute on function public.lifeos_group_invite_info(uuid) to authenticated;
grant execute on function public.lifeos_group_join(uuid) to authenticated;
grant execute on function public.lifeos_group_leave(uuid) to authenticated;
grant execute on function public.lifeos_group_remove(uuid, uuid) to authenticated;
grant execute on function public.lifeos_my_groups() to authenticated;
grant execute on function public.lifeos_group_status(uuid) to authenticated;
