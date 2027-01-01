-- Someone who has already messaged their match knows about it, so clear their
-- match alert before it turns into an email.
create or replace function public.clear_match_alert_on_send()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.notifications n set read_at = now()
  where n.match_id = new.match_id and n.profile_id = new.sender_id and n.kind = 'match' and n.read_at is null;
  return new;
end $$;
revoke all on function public.clear_match_alert_on_send() from public, anon, authenticated;
drop trigger if exists on_message_clear_match_alert on public.messages;
create trigger on_message_clear_match_alert after insert on public.messages
  for each row execute function public.clear_match_alert_on_send();
