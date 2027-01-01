-- Community gets its own on/off choice, separate from dating.
-- Off means other members can't open your community profile. Posts already made
-- stay up, because other people's replies hang off them.
alter table public.profiles add column if not exists community_on boolean not null default true;

create or replace function public.get_community_profile(member_id uuid)
returns table (name text, age integer, city text, kids text, intro text, interests text[], divorce_verified boolean, divorce_status text)
language sql stable security definer set search_path = public as $$
  select public.display_first_name(p.name), p.age, p.city, p.kids, p.intro, p.interests, p.divorce_verified, p.divorce_status
  from public.profiles p
  where p.id = member_id and auth.uid() is not null
    and (p.id = auth.uid() or (p.community_on and not p.is_banned and not p.is_paused and not public.viewer_blocked_with(p.id)));
$$;
