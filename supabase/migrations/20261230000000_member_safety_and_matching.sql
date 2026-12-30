-- Member safety and working matches.
--
-- Closes the gaps a pre-launch review found between "the tables exist" and
-- "two real members can safely find, match and talk to each other".

-- ---------------------------------------------------------------------------
-- 0. Helpers
-- ---------------------------------------------------------------------------
create or replace function public.display_first_name(p_name text)
returns text language sql immutable set search_path = public as $$
  select coalesce(nullif(split_part(btrim(coalesce(p_name, '')), ' ', 1), ''), 'Member');
$$;

create or replace function public.viewer_is_banned()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select is_banned from public.profiles where id = auth.uid()), false);
$$;
revoke execute on function public.viewer_is_banned() from public, anon;
grant execute on function public.viewer_is_banned() to authenticated;

-- ---------------------------------------------------------------------------
-- 1. Trust columns were protected on UPDATE only, so a new account could INSERT
--    its own profile already marked divorce_verified.
-- ---------------------------------------------------------------------------
create or replace function public.protect_trust_columns()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.role() is not distinct from 'service_role' or public.viewer_is_admin() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.divorce_verified := false;
    new.divorce_verified_at := null;
    new.divorce_status := null;
    new.is_verified := false;
    new.is_banned := false;
    new.is_paused := false;
    return new;
  end if;
  if not public.viewer_can_bypass_verification() then
    new.divorce_verified := old.divorce_verified;
    new.divorce_verified_at := old.divorce_verified_at;
    new.divorce_status := old.divorce_status;
    new.is_verified := old.is_verified;
  end if;
  new.is_banned := old.is_banned;
  new.is_paused := old.is_paused;
  return new;
end;
$$;
drop trigger if exists trg_protect_trust_columns on public.profiles;
create trigger trg_protect_trust_columns before insert or update on public.profiles
  for each row execute function public.protect_trust_columns();

-- Verified members could read each other's whole row, including postal code and
-- full name. Every screen reads other members through an RPC that returns a
-- chosen column list, so the table itself only needs to show you yourself.
drop policy if exists "view active verified profiles" on public.profiles;
drop policy if exists "read own profile" on public.profiles;
create policy "read own profile" on public.profiles
  for select to authenticated using (id = auth.uid());

-- ---------------------------------------------------------------------------
-- 2. A recipient could rewrite the message they were sent. They may only mark
--    it read.
-- ---------------------------------------------------------------------------
revoke update on public.messages from anon, authenticated;
grant update (read_at) on public.messages to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Post and comment bylines came from the client, so anyone could post as
--    "Haply Team" and pin it. First names only: this is a divorce community
--    whose posts are readable by the public.
-- ---------------------------------------------------------------------------
create or replace function public.stamp_author()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    return new;
  end if;
  new.user_id := auth.uid();
  new.author_name := public.display_first_name((select name from public.profiles where id = auth.uid()));
  new.created_at := now();
  if tg_table_name = 'posts' and not public.viewer_is_admin() then
    new.pinned := false;
  end if;
  return new;
end;
$$;
drop trigger if exists trg_stamp_author on public.posts;
create trigger trg_stamp_author before insert on public.posts for each row execute function public.stamp_author();
drop trigger if exists trg_stamp_author on public.comments;
create trigger trg_stamp_author before insert on public.comments for each row execute function public.stamp_author();

update public.posts set author_name = public.display_first_name(author_name) where user_id is not null;
update public.comments set author_name = public.display_first_name(author_name) where user_id is not null;

-- ---------------------------------------------------------------------------
-- 4. A ban has to stop someone acting, not just hide them.
-- ---------------------------------------------------------------------------
drop policy if exists "banned members cannot post" on public.posts;
create policy "banned members cannot post" on public.posts as restrictive for insert to authenticated with check (not public.viewer_is_banned());
drop policy if exists "banned members cannot comment" on public.comments;
create policy "banned members cannot comment" on public.comments as restrictive for insert to authenticated with check (not public.viewer_is_banned());
drop policy if exists "banned members cannot like" on public.likes;
create policy "banned members cannot like" on public.likes as restrictive for insert to authenticated with check (not public.viewer_is_banned());
drop policy if exists "banned members cannot message" on public.messages;
create policy "banned members cannot message" on public.messages as restrictive for insert to authenticated with check (not public.viewer_is_banned());

-- ---------------------------------------------------------------------------
-- 5. Likes: changing a pass into a like had no UPDATE policy, so it failed and
--    the mutual-like trigger never ran for it.
-- ---------------------------------------------------------------------------
drop policy if exists "send likes verified only" on public.likes;
create policy "send likes verified only" on public.likes for insert to authenticated
  with check (liker_id = auth.uid() and public.viewer_is_divorce_verified() and not public.viewer_blocked_with(liked_id));
drop policy if exists "change own like" on public.likes;
create policy "change own like" on public.likes for update to authenticated
  using (liker_id = auth.uid())
  with check (liker_id = auth.uid() and public.viewer_is_divorce_verified() and not public.viewer_is_banned() and not public.viewer_blocked_with(liked_id));

create or replace function public.handle_mutual_like()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.action = 'like'
     and exists (select 1 from public.likes
                 where liker_id = new.liked_id and liked_id = new.liker_id and action = 'like')
     -- Both sides must still be verified and in good standing at this moment.
     and (select count(*) from public.profiles p
          where p.id in (new.liker_id, new.liked_id) and p.divorce_verified and not p.is_banned) = 2 then
    insert into public.matches (user_a, user_b)
    values (least(new.liker_id, new.liked_id), greatest(new.liker_id, new.liked_id))
    on conflict do nothing;
  end if;
  return new;
end $$;
drop trigger if exists on_like_check_match on public.likes;
create trigger on_like_check_match after insert or update of action on public.likes
  for each row execute function public.handle_mutual_like();

-- ---------------------------------------------------------------------------
-- 6. Unmatch and block. Direct updates let the other person quietly reopen a
--    match that had been ended.
-- ---------------------------------------------------------------------------
drop policy if exists "unmatch" on public.matches;
revoke insert, update, delete on public.matches from anon, authenticated;

create or replace function public.end_match(p_match_id uuid)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  update public.matches set ended_at = now(), ended_by = auth.uid()
  where id = p_match_id and ended_at is null and auth.uid() in (user_a, user_b);
  return found;
end $$;
revoke execute on function public.end_match(uuid) from public, anon;
grant execute on function public.end_match(uuid) to authenticated;

create or replace function public.end_match_on_block()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.matches set ended_at = now(), ended_by = new.blocker_id
  where user_a = least(new.blocker_id, new.blocked_id)
    and user_b = greatest(new.blocker_id, new.blocked_id)
    and ended_at is null;
  return new;
end $$;
drop trigger if exists on_block_end_match on public.blocks;
create trigger on_block_end_match after insert on public.blocks for each row execute function public.end_match_on_block();

-- ---------------------------------------------------------------------------
-- 7. Reports, and somewhere for them to go.
-- ---------------------------------------------------------------------------
alter table public.reports
  add column if not exists post_id bigint references public.posts(id) on delete set null,
  add column if not exists comment_id bigint references public.comments(id) on delete set null,
  add column if not exists match_id uuid references public.matches(id) on delete set null;

create or replace function public.get_report_queue()
returns table (report_id uuid, reported_id uuid, reported_name text, reporter_name text, reason text,
               details text, context text, kind text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select r.id, r.reported_id, p.name, rp.name, r.reason, r.details,
    case
      when r.post_id is not null then (select po.title || E'\n' || po.body from public.posts po where po.id = r.post_id)
      when r.comment_id is not null then (select c.body from public.comments c where c.id = r.comment_id)
      when r.match_id is not null then (
        select string_agg(case when m.sender_id = r.reported_id then 'Reported: ' else 'Reporter: ' end || m.body, E'\n' order by m.created_at)
        from (select * from public.messages mm where mm.match_id = r.match_id order by mm.created_at desc limit 20) m)
    end,
    case when r.post_id is not null then 'post' when r.comment_id is not null then 'comment'
         when r.match_id is not null then 'conversation' else 'profile' end,
    r.created_at
  from public.reports r
  join public.profiles p on p.id = r.reported_id
  join public.profiles rp on rp.id = r.reporter_id
  where public.viewer_is_admin() and r.status = 'open'
  order by r.created_at;
$$;

create or replace function public.resolve_report(p_report_id uuid, p_action text)
returns text language plpgsql security definer set search_path = public as $$
declare r public.reports;
begin
  if not public.viewer_is_admin() then raise exception 'not authorised'; end if;
  if p_action not in ('dismiss', 'remove_content', 'ban') then raise exception 'invalid action'; end if;
  select * into r from public.reports where id = p_report_id;
  if r.id is null then raise exception 'no such report'; end if;

  if p_action in ('remove_content', 'ban') then
    delete from public.posts where id = r.post_id;
    delete from public.comments where id = r.comment_id;
  end if;
  if p_action = 'ban' then
    update public.profiles set is_banned = true where id = r.reported_id;
    update public.matches set ended_at = now(), ended_by = auth.uid()
      where ended_at is null and r.reported_id in (user_a, user_b);
  end if;
  update public.reports
    set status = case when p_action = 'dismiss' then 'dismissed' else 'actioned' end,
        reviewed_by = auth.uid(), resolved_at = now()
    where id = p_report_id;
  insert into public.admin_actions (admin_id, action, subject_id, detail)
  values (auth.uid(), 'report_' || p_action, r.reported_id, jsonb_build_object('report_id', p_report_id, 'reason', r.reason));
  return p_action;
end $$;
revoke execute on function public.get_report_queue(), public.resolve_report(uuid, text) from public, anon;
grant execute on function public.get_report_queue(), public.resolve_report(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 8. Profile photos: owner uploads, a person approves, verified members see.
-- ---------------------------------------------------------------------------
update storage.buckets set file_size_limit = 5242880, allowed_mime_types = array['image/jpeg','image/png','image/webp'] where id = 'photos';

create or replace function public.guard_photo()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.role() is not distinct from 'service_role'
     or (public.viewer_is_admin() and current_setting('haply.photo_decision', true) = 'on') then
    return new;
  end if;
  if split_part(new.storage_path, '/', 1) <> new.profile_id::text then
    raise exception 'photo must be in your own folder';
  end if;
  new.moderation := 'pending';
  return new;
end $$;
drop trigger if exists trg_guard_photo on public.photos;
create trigger trg_guard_photo before insert or update on public.photos for each row execute function public.guard_photo();

create or replace function public.can_view_photo(p_path text)
returns boolean language sql stable security definer set search_path = public as $$
  select split_part(p_path, '/', 1) = auth.uid()::text
      or public.viewer_is_admin()
      or (public.viewer_is_divorce_verified() and exists (
            select 1 from public.photos ph join public.profiles p on p.id = ph.profile_id
            where ph.storage_path = p_path and ph.moderation = 'approved'
              and not p.is_banned and not public.viewer_blocked_with(p.id)));
$$;
revoke execute on function public.can_view_photo(text) from public, anon;
grant execute on function public.can_view_photo(text) to authenticated;

drop policy if exists "photos readable to members" on storage.objects;
drop policy if exists "photos readable when allowed" on storage.objects;
create policy "photos readable when allowed" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and public.can_view_photo(name));

drop policy if exists "view approved photos" on public.photos;

create or replace function public.get_photo_queue()
returns table (photo_id uuid, profile_id uuid, member_name text, storage_path text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select ph.id, ph.profile_id, p.name, ph.storage_path, ph.created_at
  from public.photos ph join public.profiles p on p.id = ph.profile_id
  where public.viewer_is_admin() and ph.moderation = 'pending' order by ph.created_at;
$$;
create or replace function public.decide_photo(p_photo_id uuid, p_decision text)
returns text language plpgsql security definer set search_path = public as $$
declare v_profile uuid;
begin
  if not public.viewer_is_admin() then raise exception 'not authorised'; end if;
  if p_decision not in ('approved', 'rejected') then raise exception 'invalid decision'; end if;
  select profile_id into v_profile from public.photos where id = p_photo_id;
  if v_profile is null then raise exception 'no such photo'; end if;
  -- An admin's own photo needs the guard skipped as well.
  perform set_config('haply.photo_decision', 'on', true);
  update public.photos set moderation = p_decision where id = p_photo_id;
  perform set_config('haply.photo_decision', '', true);
  insert into public.admin_actions (admin_id, action, subject_id, detail)
  values (auth.uid(), 'photo_' || p_decision, v_profile, jsonb_build_object('photo_id', p_photo_id));
  return p_decision;
end $$;
revoke execute on function public.get_photo_queue(), public.decide_photo(uuid, text) from public, anon;
grant execute on function public.get_photo_queue(), public.decide_photo(uuid, text) to authenticated;

-- The approved photo path, or null when this viewer may not see it.
create or replace function public.visible_photo_path(p_profile uuid)
returns text language sql stable security definer set search_path = public as $$
  select ph.storage_path from public.photos ph
  where ph.profile_id = p_profile and ph.moderation = 'approved' and public.viewer_is_divorce_verified()
  order by ph.position limit 1;
$$;
revoke execute on function public.visible_photo_path(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 9. Discover: mutual preference, complete profiles, first names, photos.
-- ---------------------------------------------------------------------------
drop function if exists public.get_discover_feed(text, integer, integer, text[], text, text, text, text, integer, integer);
create function public.get_discover_feed(
  p_gender text default null, p_min_age integer default null, p_max_age integer default null,
  p_interests text[] default null, p_kids text default null, p_custody text default null,
  p_wants_more_kids text default null, p_metro text default null, p_limit integer default 60, p_offset integer default 0)
returns table (id uuid, name text, age integer, gender text, city text, metro text, intro text, kids text,
  interests text[], divorce_status text, divorce_year integer, divorce_stage text, kids_at_home boolean,
  kids_age_bands text[], custody_schedule text, wants_more_kids text, last_active timestamptz,
  total_count bigint, photo_path text)
language sql stable security definer set search_path = public as $$
  with me as (select p.id, p.is_banned, p.gender, p.seeking from public.profiles p where p.id = auth.uid()),
  candidate as (
    select p.*,
      case when p.kids_at_home is not null then p.kids_at_home
           when p.kids is null or btrim(p.kids) = '' then null
           when p.kids ~* '^(no|none)' then false else true end as has_kids
    from public.profiles p, me
    where not me.is_banned
      and p.id <> me.id
      and p.divorce_verified and p.dating_on and not p.is_banned and not p.is_paused
      -- A card with no gender or age can't be matched on, and used to be shown
      -- as a woman by default.
      and p.gender is not null and p.age is not null
      -- Preference has to work in both directions. Blank means no preference.
      and (me.seeking is null or me.seeking = 'anyone'
           or (me.seeking = 'women' and p.gender = 'woman') or (me.seeking = 'men' and p.gender = 'man'))
      and (p.seeking is null or p.seeking = 'anyone' or me.gender is null
           or (p.seeking = 'women' and me.gender = 'woman') or (p.seeking = 'men' and me.gender = 'man'))
      and not public.viewer_blocked_with(p.id)
      and not exists (select 1 from public.likes l where l.liker_id = me.id and l.liked_id = p.id)
  ),
  filtered as (
    select c.* from candidate c
    where (p_gender is null or c.gender = p_gender)
      and (p_min_age is null or c.age >= p_min_age)
      and (p_max_age is null or c.age <= p_max_age)
      and (p_interests is null or cardinality(p_interests) = 0 or c.interests && p_interests)
      and (p_kids is null or (p_kids = 'has' and c.has_kids is true) or (p_kids = 'none' and coalesce(c.has_kids, false) = false))
      and (p_custody is null or c.custody_schedule is null or c.custody_schedule = p_custody)
      and (p_wants_more_kids is null or c.wants_more_kids is null or c.wants_more_kids = p_wants_more_kids)
      and (p_metro is null or c.metro = p_metro)
  )
  select f.id, public.display_first_name(f.name), f.age, f.gender, f.city, f.metro, f.intro, f.kids, f.interests,
    f.divorce_status, f.divorce_year, f.divorce_stage, f.kids_at_home, f.kids_age_bands, f.custody_schedule,
    f.wants_more_kids, f.last_active, count(*) over (), public.visible_photo_path(f.id)
  from filtered f
  order by f.last_active desc nulls last, f.id
  limit greatest(0, least(coalesce(p_limit, 60), 200)) offset greatest(0, coalesce(p_offset, 0));
$$;
revoke execute on function public.get_discover_feed(text, integer, integer, text[], text, text, text, text, integer, integer) from public, anon;
grant execute on function public.get_discover_feed(text, integer, integer, text[], text, text, text, text, integer, integer) to authenticated;

drop function if exists public.get_my_matches();
create function public.get_my_matches()
returns table (match_id uuid, other_id uuid, name text, age integer, city text, intro text, interests text[],
  matched_at timestamptz, last_body text, last_at timestamptz, last_sender_id uuid, unread_count bigint, photo_path text)
language sql stable security definer set search_path = public as $$
  select m.id, other.id, public.display_first_name(other.name), other.age, other.city, other.intro, other.interests,
    m.created_at, last.body, last.created_at, last.sender_id, coalesce(unread.n, 0), public.visible_photo_path(other.id)
  from public.matches m
  join public.profiles other on other.id = case when m.user_a = auth.uid() then m.user_b else m.user_a end
  left join lateral (select msg.body, msg.created_at, msg.sender_id from public.messages msg
    where msg.match_id = m.id order by msg.created_at desc limit 1) last on true
  left join lateral (select count(*) as n from public.messages msg
    where msg.match_id = m.id and msg.sender_id <> auth.uid() and msg.read_at is null) unread on true
  where auth.uid() in (m.user_a, m.user_b) and m.ended_at is null
    and not other.is_banned and not public.viewer_blocked_with(other.id)
  order by coalesce(last.created_at, m.created_at) desc, m.id;
$$;
revoke execute on function public.get_my_matches() from public, anon;
grant execute on function public.get_my_matches() to authenticated;

create or replace function public.get_community_profile(member_id uuid)
returns table (name text, age integer, city text, kids text, intro text, interests text[], divorce_verified boolean, divorce_status text)
language sql stable security definer set search_path = public as $$
  select public.display_first_name(p.name), p.age, p.city, p.kids, p.intro, p.interests, p.divorce_verified, p.divorce_status
  from public.profiles p
  where p.id = member_id and auth.uid() is not null
    and (p.id = auth.uid() or (not p.is_banned and not p.is_paused and not public.viewer_blocked_with(p.id)));
$$;

-- ---------------------------------------------------------------------------
-- 10. Trigger functions are not an API.
-- ---------------------------------------------------------------------------
revoke execute on function public.notify_on_match(), public.notify_on_message(), public.stamp_author(),
  public.guard_photo(), public.end_match_on_block(), public.handle_mutual_like(), public.protect_trust_columns()
  from public, anon, authenticated;
