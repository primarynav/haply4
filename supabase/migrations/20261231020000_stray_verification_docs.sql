-- Court documents in storage that no submission refers to.
--
-- The 90-day purge works from divorce_verifications rows. An upload whose check
-- failed has no row, so it was never deleted, which breaks the promise made in
-- the Privacy Policy. The nightly purge now removes these after a day; the wait
-- is so an upload being checked right now is never touched.
create or replace function public.stray_verification_docs(p_limit integer default 500)
returns table (path text) language sql stable security definer set search_path = '' as $$
  select o.name from storage.objects o
  where o.bucket_id = 'verification-docs'
    and o.created_at < now() - interval '1 day'
    and not exists (select 1 from public.divorce_verifications v where v.document_path = o.name)
  order by o.created_at limit p_limit;
$$;
revoke all on function public.stray_verification_docs(integer) from public, anon, authenticated;
grant execute on function public.stray_verification_docs(integer) to service_role;
