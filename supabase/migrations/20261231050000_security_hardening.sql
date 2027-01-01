-- Defence in depth after a full review. Row level security already held when
-- attacked; this removes access nothing uses, so one wrong policy later isn't
-- enough on its own, and puts limits on how fast an account can write.

-- 1. Signed out: read the public community, join the waitlist. Nothing else.
revoke all on all tables in schema public from anon;
grant select on public.posts, public.comments, public.post_likes to anon;
grant insert on public.waitlist to anon;

-- 2. Signed in: no structural rights, and read-only where the server writes.
revoke truncate, references, trigger on all tables in schema public from authenticated;
revoke insert, update, delete on public.divorce_verifications, public.subscriptions from authenticated;
revoke insert, delete on public.notifications from authenticated;
revoke all on public.admins, public.admin_actions, public.test_accounts from authenticated;
-- The verify-divorce function writes these. Members could file their own row,
-- already marked approved; it gave no badge, but it was a false record.
drop policy if exists "submit own divorce verification" on public.divorce_verifications;
-- Empty tables from an earlier version that the app no longer touches.
revoke all on public.forum_categories, public.forum_comments, public.forum_comments_feed, public.forum_posts,
  public.forum_posts_feed, public.forum_votes, public.verifications, public.prompt_answers, public.prompts,
  public.preferences, public.events from authenticated;

-- 3. No unbounded text.
alter table public.profiles
  add constraint profiles_text_lengths check (
    char_length(name) <= 80 and char_length(coalesce(intro, '')) <= 1000 and char_length(coalesce(city, '')) <= 100
    and char_length(coalesce(kids, '')) <= 200 and char_length(coalesce(postal, '')) <= 12
    and coalesce(cardinality(interests), 0) <= 20 and char_length(coalesce(array_to_string(interests, ','), '')) <= 800);

-- 4. Speed limits. Far above what a person does, well below what a script does.
create or replace function public.limit_rate()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_count integer;
begin
  if auth.uid() is null or auth.role() is not distinct from 'service_role' then return new; end if;
  execute format('select count(*) from public.%I where %I = $1 and created_at > now() - $2::interval', tg_table_name, tg_argv[0])
    into v_count using auth.uid(), tg_argv[2];
  if v_count >= tg_argv[1]::integer then raise exception 'rate_limited' using errcode = 'P0001'; end if;
  return new;
end $$;
revoke all on function public.limit_rate() from public, anon, authenticated;
drop trigger if exists trg_limit_rate on public.posts;
create trigger trg_limit_rate before insert on public.posts for each row execute function public.limit_rate('user_id', '10', '1 hour');
drop trigger if exists trg_limit_rate on public.comments;
create trigger trg_limit_rate before insert on public.comments for each row execute function public.limit_rate('user_id', '60', '1 hour');
drop trigger if exists trg_limit_rate on public.messages;
create trigger trg_limit_rate before insert on public.messages for each row execute function public.limit_rate('sender_id', '200', '1 hour');
drop trigger if exists trg_limit_rate on public.likes;
create trigger trg_limit_rate before insert on public.likes for each row execute function public.limit_rate('liker_id', '300', '1 hour');
drop trigger if exists trg_limit_rate on public.reports;
create trigger trg_limit_rate before insert on public.reports for each row execute function public.limit_rate('reporter_id', '30', '1 day');

-- 5. A daily allowance for AI chat, so one account can't run up the bill.
create table if not exists public.ai_usage (
  profile_id uuid not null references auth.users(id) on delete cascade,
  kind       text not null,
  day        date not null default current_date,
  turns      integer not null default 0,
  primary key (profile_id, kind, day)
);
alter table public.ai_usage enable row level security;
revoke all on public.ai_usage from anon, authenticated;
create or replace function public.take_ai_turn(p_profile uuid, p_kind text, p_limit integer)
returns boolean language plpgsql volatile security definer set search_path = public as $$
declare v_turns integer;
begin
  delete from public.ai_usage where profile_id = p_profile and day < current_date - 7;
  insert into public.ai_usage as a (profile_id, kind, turns) values (p_profile, p_kind, 1)
  on conflict (profile_id, kind, day) do update set turns = a.turns + 1
  returning turns into v_turns;
  return v_turns <= p_limit;
end $$;
revoke all on function public.take_ai_turn(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.take_ai_turn(uuid, text, integer) to service_role;
