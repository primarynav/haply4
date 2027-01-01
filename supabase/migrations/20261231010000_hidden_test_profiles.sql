-- A test profile the owner can match with, that no member can ever be shown.
-- Hidden ones appear in Discover only to admins.
alter table public.test_accounts add column if not exists hidden boolean not null default false;

do $do$
declare def text := pg_get_functiondef('public.get_discover_feed'::regproc);
        anchor constant text := 'and not public.viewer_blocked_with(p.id)';
begin
  if position('t.hidden' in def) > 0 then return; end if;
  if position(anchor in def) = 0 then raise exception 'get_discover_feed has changed; update this migration'; end if;
  execute replace(def, anchor, anchor || '
      and (not exists (select 1 from public.test_accounts t where t.profile_id = p.id and t.hidden) or public.viewer_is_admin())');
end $do$;
