-- =============================================================================
-- LifeOS: public names that look the same
-- Two public names that differ only in invisible characters, in the kind of
-- space or in the width of their letters now count as the same name. A public or
-- group name made only of such characters is refused.
--
-- The characters themselves stay allowed inside a name: Indic scripts and emoji
-- need joiners and variation selectors. Letters of different alphabets that look
-- alike still count as different.
-- Depends on 20261229110000_sharing_and_rankings.sql. Changes no saved name.
-- =============================================================================

-- What a name looks like: one letter form and case, no invisible characters, one plain space between words.
create function public.lifeos_name_key(p_name text)
returns text
language sql
immutable
strict
parallel safe
set search_path = ''
as $$
  select btrim(regexp_replace(
    regexp_replace(
      lower(normalize(p_name, NFKC)),
      '[\u00AD\u034F\u061C\u17B4\u17B5\u180B-\u180F\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFE00-\uFE0F\uFEFF\uFFF0-\uFFFB\U0001BCA0-\U0001BCA3\U0001D173-\U0001D17A\U000E0000-\U000E0FFF]',
      '', 'g'),
    '[\s\u115F\u1160\u2800]+', ' ', 'g'));
$$;

-- The index and the checks below run it with the rights of the user who saves the name.
revoke all on function public.lifeos_name_key(text) from public, anon;
grant execute on function public.lifeos_name_key(text) to authenticated;

-- The same index name: the app recognises a taken name by it.
drop index public.public_profiles_name_key;
create unique index public_profiles_name_key on public.public_profiles (public.lifeos_name_key(public_name));

alter table public.public_profiles
  add constraint public_profiles_name_seen_check check (public.lifeos_name_key(public_name) <> '');
alter table public.study_groups
  add constraint study_groups_name_seen_check check (public.lifeos_name_key(name) <> '');
