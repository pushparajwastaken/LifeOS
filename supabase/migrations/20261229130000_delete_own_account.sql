-- Lets a signed-in person delete their own account, from the website and from the Android app.
--
-- Every LifeOS table belongs to auth.users with "on delete cascade", so removing that one row removes the sign-in and
-- every record with it. Signed-in users can't touch auth.users themselves, so the function runs with its owner's
-- rights. It takes no arguments and only ever removes the caller, so it can't be pointed at anyone else.
--
-- Adds one function. No table, row, policy, trigger or existing grant changes.

-- Preconditions (read-only): fail loudly instead of replacing something.
do $preconditions$
begin
  if to_regclass('public.profiles') is null then
    raise exception 'delete_own_account: the core migration is not applied';
  end if;
  if to_regprocedure('public.lifeos_delete_own_account()') is not null then
    raise exception 'delete_own_account: the function already exists';
  end if;
end
$preconditions$;

create function public.lifeos_delete_own_account()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
begin
  if caller is null then
    raise exception 'Not signed in.' using errcode = '28000';
  end if;
  delete from auth.users where id = caller;
  return found;
end;
$$;

comment on function public.lifeos_delete_own_account() is 'Deletes the calling user and, by cascade, every record they own. It cannot be undone.';

revoke all on function public.lifeos_delete_own_account() from public, anon, authenticated;
grant execute on function public.lifeos_delete_own_account() to authenticated;
