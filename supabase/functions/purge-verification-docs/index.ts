import { createClient } from 'npm:@supabase/supabase-js';

/**
 * Deletes verification documents 90 days after their decision.
 *
 * The Privacy Policy and the pre-upload consent screen both tell members their
 * uploaded decree is deleted after 90 days. Until this ran, nothing deleted
 * anything — the documents accumulated indefinitely. An unkept retention promise
 * is a false statement about data handling, and it converts any future breach of
 * this bucket into a much worse problem: the records were not supposed to exist.
 *
 * Scheduled by supabase/migrations/*_schedule_verification_doc_purge.sql. Also
 * safe to invoke by hand. Not member-facing.
 *
 * Authorisation: the caller presents a shared secret in x-purge-secret, which is
 * checked against Vault through public.verify_purge_secret(). The secret is
 * deliberately NOT an env var on this function — keeping it solely in Vault
 * means it can be rotated with one SQL statement and no redeploy, and the value
 * never exists in the repo or in the function's configuration. verify_jwt is off
 * because the caller is pg_cron via pg_net, which holds no JWT; this check is
 * the function's authentication.
 *
 * document_path is nulled in the same pass so the row still records that a
 * document was reviewed, without retaining a pointer to a deleted object.
 */

const RETENTION_DAYS = 90;
const BATCH = 500;

Deno.serve(async (req: Request) => {
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceKey) return new Response(JSON.stringify({ error: 'not_configured' }), { status: 503 });

  const admin = createClient(supabaseUrl, serviceKey);

  const presented = req.headers.get('x-purge-secret');
  if (!presented) return new Response(JSON.stringify({ error: 'unauthorized' }), { status: 401 });

  const { data: authorised, error: authErr } = await admin.rpc('verify_purge_secret', { candidate: presented });
  if (authErr) {
    // Fail closed: a verifier that cannot be reached is not permission to run.
    console.error('purge-verification-docs auth check failed:', authErr.message);
    return new Response(JSON.stringify({ error: 'auth_unavailable' }), { status: 503 });
  }
  if (authorised !== true) return new Response(JSON.stringify({ error: 'unauthorized' }), { status: 401 });

  // Uploads no submission points at: a check that failed, or a tab closed
  // midway. Nothing else would ever delete these.
  const { data: strays, error: strayErr } = await admin.rpc('stray_verification_docs', { p_limit: BATCH });
  if (strayErr) console.error('purge-verification-docs stray lookup failed:', strayErr.message);
  const strayPaths = ((strays ?? []) as { path: string }[]).map((s) => s.path);
  let strayCount = 0;
  if (strayPaths.length) {
    const { error: strayRemoveErr } = await admin.storage.from('verification-docs').remove(strayPaths);
    if (strayRemoveErr) console.error('purge-verification-docs stray remove failed:', strayRemoveErr.message);
    else strayCount = strayPaths.length;
  }

  const cutoff = new Date(Date.now() - RETENTION_DAYS * 24 * 60 * 60 * 1000).toISOString();

  const { data: rows, error } = await admin
    .from('divorce_verifications')
    .select('id, document_path')
    .not('document_path', 'is', null)
    .lt('created_at', cutoff)
    .limit(BATCH);

  if (error) {
    console.error('purge-verification-docs query failed:', error.message);
    return new Response(JSON.stringify({ error: 'db_error', detail: error.message }), { status: 500 });
  }
  if (!rows?.length) return new Response(JSON.stringify({ purged: 0, strays: strayCount }), { status: 200 });

  const paths = rows.map((r) => r.document_path as string);
  const { error: removeErr } = await admin.storage.from('verification-docs').remove(paths);

  // Clearing document_path is what stops the next run from retrying forever, so
  // only do it once the objects are actually gone.
  if (removeErr) {
    console.error('purge-verification-docs storage remove failed:', removeErr.message);
    return new Response(JSON.stringify({ error: 'storage_error', detail: removeErr.message }), { status: 500 });
  }

  const { error: updateErr } = await admin
    .from('divorce_verifications')
    .update({ document_path: null, document_purged_at: new Date().toISOString() })
    .in(
      'id',
      rows.map((r) => r.id)
    );
  if (updateErr) {
    console.error('purge-verification-docs row update failed:', updateErr.message);
    return new Response(JSON.stringify({ error: 'db_error', detail: updateErr.message }), { status: 500 });
  }

  console.log(`purge-verification-docs removed ${paths.length} document(s) older than ${RETENTION_DAYS} days`);
  return new Response(JSON.stringify({ purged: paths.length, strays: strayCount }), { status: 200 });
});
