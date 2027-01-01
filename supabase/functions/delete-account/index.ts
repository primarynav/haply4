import { createClient } from 'npm:@supabase/supabase-js';

/**
 * Deletes the calling member's account and everything attached to it.
 *
 * Files go first: storage objects have no foreign key to the account, so
 * deleting the user first would orphan a court document with nobody left to
 * claim it. If any file can't be removed the account is kept, and the member is
 * told, rather than reporting a deletion that only half happened.
 *
 * Only ever acts on the user the JWT belongs to; there is no id parameter.
 */
const ALLOWED_ORIGINS = (Deno.env.get('ALLOWED_ORIGINS') ?? 'https://happilyeverafteragain.com')
  .split(',')
  .map((s) => s.trim())
  // The iPhone and Android apps' own addresses.
  .concat('capacitor://localhost', 'https://localhost');
const BUCKETS = ['verification-docs', 'selfies', 'photos'];

Deno.serve(async (req: Request) => {
  const origin = req.headers.get('origin') ?? '';
  const headers = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    Vary: 'Origin'
  };
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers });
  if (req.method === 'OPTIONS') return new Response('ok', { headers });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) return json({ error: 'not_configured' }, 503);
  const admin = createClient(url, serviceKey);

  const jwt = (req.headers.get('authorization') ?? '').replace(/^Bearer /i, '');
  const { data, error } = await admin.auth.getUser(jwt);
  if (error || !data.user) return json({ error: 'unauthorized' }, 401);
  const uid = data.user.id;

  for (const bucket of BUCKETS) {
    for (;;) {
      const { data: files, error: listErr } = await admin.storage.from(bucket).list(uid, { limit: 100 });
      if (listErr) return json({ error: 'files' }, 500);
      if (!files?.length) break;
      const { error: rmErr } = await admin.storage.from(bucket).remove(files.map((f) => `${uid}/${f.name}`));
      if (rmErr) {
        console.error('delete-account storage:', bucket, rmErr.message);
        return json({ error: 'files' }, 500);
      }
    }
  }

  const { error: delErr } = await admin.auth.admin.deleteUser(uid);
  if (delErr) {
    console.error('delete-account user:', delErr.message);
    return json({ error: 'account' }, 500);
  }
  return json({ deleted: true });
});
