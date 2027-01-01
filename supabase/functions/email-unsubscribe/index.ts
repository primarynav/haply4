import { createClient } from 'npm:@supabase/supabase-js';

/**
 * The one-click unsubscribe button mail apps show beside the sender (RFC 8058).
 * They POST here with no login; the random token is the authorisation, and all
 * it can do is turn alerts off. A GET changes nothing, because mail scanners
 * open links: it goes to the page where a person confirms.
 */
const SITE = 'https://happilyeverafteragain.com';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req: Request) => {
  const token = new URL(req.url).searchParams.get('token') ?? '';
  if (!UUID.test(token)) return new Response('Invalid link', { status: 400 });
  if (req.method === 'GET') return Response.redirect(`${SITE}/?email_off=${token}`, 302);
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) return new Response('Unavailable', { status: 503 });
  const { error } = await createClient(url, key).rpc('unsubscribe_alerts', { p_token: token });
  if (error) {
    console.error('email-unsubscribe:', error.message);
    return new Response('Please try again', { status: 500 });
  }
  return new Response('Unsubscribed');
});
