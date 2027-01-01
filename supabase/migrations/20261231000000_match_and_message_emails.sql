-- Email members when they match or have a message waiting.
--
-- notifications (20260801000400) recorded these events, but nothing sent them,
-- and nothing ever marked one read. The second part was a live bug: the
-- once-per-conversation rule looks for an unread row, so each conversation could
-- only ever produce one alert. Reading the messages now clears it.

-- Members could set any column on their own rows; only read_at is theirs.
revoke update on public.notifications from anon, authenticated;
grant update (read_at) on public.notifications to authenticated;

alter table public.notifications add column if not exists email_attempts smallint not null default 0;

create table if not exists public.email_preferences (
  profile_id        uuid primary key references public.profiles(id) on delete cascade,
  alerts_on         boolean not null default true,
  -- Goes in every email. Random, and good for one thing: turning alerts off.
  unsubscribe_token uuid not null unique default gen_random_uuid(),
  updated_at        timestamptz not null default now()
);
-- No policies on purpose: reached only through the functions below.
alter table public.email_preferences enable row level security;
revoke all on public.email_preferences from anon, authenticated;

-- ---------------------------------------------------------------------------
-- The person whose like completed the match is looking at it, so theirs starts
-- read and they are not emailed about something on their screen.
create or replace function public.notify_on_match()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.notifications (profile_id, kind, match_id, actor_id, read_at)
  values (new.user_a, 'match', new.id, new.user_b, case when new.user_a = auth.uid() then now() end),
         (new.user_b, 'match', new.id, new.user_a, case when new.user_b = auth.uid() then now() end);
  return new;
end $$;

create or replace function public.clear_notifications_on_read()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.notifications n set read_at = now()
  where n.match_id = new.match_id and n.profile_id <> new.sender_id and n.read_at is null;
  return new;
end $$;
revoke all on function public.clear_notifications_on_read() from public, anon, authenticated;

drop trigger if exists on_message_read on public.messages;
create trigger on_message_read after update of read_at on public.messages
  for each row when (old.read_at is null and new.read_at is not null)
  execute function public.clear_notifications_on_read();

-- ---------------------------------------------------------------------------
-- What should be emailed now. A message waits 10 minutes, so two people
-- chatting get no email, and message emails are at least 3 hours apart. After
-- 3 days an alert is stale and is dropped.
create or replace function public.due_alerts()
returns table (notification_id uuid) language sql stable security definer set search_path = public as $$
  select n.id
  from public.notifications n
  join public.profiles p on p.id = n.profile_id and not coalesce(p.is_banned, false)
  join public.profiles a on a.id = n.actor_id and not coalesce(a.is_banned, false)
  join public.matches m on m.id = n.match_id and m.ended_at is null
  join auth.users u on u.id = n.profile_id and u.email_confirmed_at is not null and u.email <> ''
  left join public.email_preferences e on e.profile_id = n.profile_id
  where n.read_at is null and n.emailed_at is null and n.email_attempts < 5
    and coalesce(e.alerts_on, true)
    and n.created_at > now() - interval '3 days'
    and (n.kind = 'match'
         or (n.created_at < now() - interval '10 minutes'
             and not exists (select 1 from public.notifications r
                             where r.profile_id = n.profile_id and r.kind = 'message'
                               and r.emailed_at > now() - interval '3 hours')));
$$;
revoke all on function public.due_alerts() from public, anon, authenticated;
grant execute on function public.due_alerts() to service_role;

-- Stamped before sending: if the sender dies midway a member misses one email,
-- rather than getting the same one every two minutes.
create or replace function public.claim_due_alerts(p_limit integer default 50)
returns table (profile_id uuid, email text, match_count integer, message_count integer, unsubscribe_token uuid, notification_ids uuid[])
language plpgsql volatile security definer set search_path = public as $$
#variable_conflict use_column
begin
  insert into public.email_preferences (profile_id)
  select distinct n.profile_id from public.notifications n join public.due_alerts() d on d.notification_id = n.id
  on conflict do nothing;

  return query
  with picked as (
    select n.id from public.notifications n
    join public.due_alerts() d on d.notification_id = n.id
    where n.profile_id in (
      select n2.profile_id from public.notifications n2 join public.due_alerts() d2 on d2.notification_id = n2.id
      group by n2.profile_id order by min(n2.created_at) limit p_limit)
    for update of n skip locked
  ), claimed as (
    update public.notifications n set emailed_at = now(), email_attempts = n.email_attempts + 1
    from picked where n.id = picked.id and n.emailed_at is null
    returning n.id, n.profile_id, n.kind
  )
  select c.profile_id, u.email::text,
         count(*) filter (where c.kind = 'match')::integer,
         count(*) filter (where c.kind = 'message')::integer,
         e.unsubscribe_token, array_agg(c.id order by c.id)
  from claimed c
  join auth.users u on u.id = c.profile_id
  join public.email_preferences e on e.profile_id = c.profile_id
  group by c.profile_id, u.email, e.unsubscribe_token;
end $$;
revoke all on function public.claim_due_alerts(integer) from public, anon, authenticated;
grant execute on function public.claim_due_alerts(integer) to service_role;

-- p_refund: the failure was ours (key or daily quota), so it doesn't use up one
-- of the alert's five tries.
create or replace function public.release_alerts(p_ids uuid[], p_refund boolean default false)
returns void language sql volatile security definer set search_path = public as $$
  update public.notifications
  set emailed_at = null, email_attempts = email_attempts - case when p_refund and email_attempts > 0 then 1 else 0 end
  where id = any(p_ids);
$$;
revoke all on function public.release_alerts(uuid[], boolean) from public, anon, authenticated;
grant execute on function public.release_alerts(uuid[], boolean) to service_role;

-- ---------------------------------------------------------------------------
-- The off switch, signed in or from an email.
create or replace function public.get_email_alerts()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select alerts_on from public.email_preferences where profile_id = auth.uid()), true);
$$;
create or replace function public.set_email_alerts(p_on boolean)
returns boolean language plpgsql volatile security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  insert into public.email_preferences (profile_id, alerts_on) values (auth.uid(), p_on)
  on conflict (profile_id) do update set alerts_on = excluded.alerts_on, updated_at = now();
  return p_on;
end $$;
revoke all on function public.get_email_alerts() from public, anon;
revoke all on function public.set_email_alerts(boolean) from public, anon;
grant execute on function public.get_email_alerts() to authenticated;
grant execute on function public.set_email_alerts(boolean) to authenticated;

create or replace function public.unsubscribe_alerts(p_token uuid)
returns boolean language plpgsql volatile security definer set search_path = public as $$
begin
  update public.email_preferences set alerts_on = false, updated_at = now() where unsubscribe_token = p_token;
  return found;
end $$;
revoke all on function public.unsubscribe_alerts(uuid) from public;
grant execute on function public.unsubscribe_alerts(uuid) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Schedule. The secret is generated here and only ever lives in Vault, checked
-- the same way as the document purge.
create or replace function public.verify_alerts_secret(candidate text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare expected text;
begin
  select decrypted_secret into expected from vault.decrypted_secrets where name = 'alerts_secret';
  if expected is null or candidate is null then return false; end if;
  return extensions.digest(expected, 'sha256') = extensions.digest(candidate, 'sha256');
end $$;
revoke all on function public.verify_alerts_secret(text) from public, anon, authenticated;
grant execute on function public.verify_alerts_secret(text) to service_role;

do $$ begin
  if not exists (select 1 from vault.secrets where name = 'alerts_secret') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'alerts_secret', 'Authorises the match and message email job');
  end if;
end $$;

select cron.unschedule('send-alerts') where exists (select 1 from cron.job where jobname = 'send-alerts');
select cron.schedule('send-alerts', '*/2 * * * *', $$
  select net.http_post(
    url     := 'https://ignlircqmifvmxnmwjks.supabase.co/functions/v1/send-alerts',
    headers := jsonb_build_object('Content-Type', 'application/json',
                 'x-alerts-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'alerts_secret')),
    body    := '{}'::jsonb)
  where exists (select 1 from public.due_alerts());
$$);
