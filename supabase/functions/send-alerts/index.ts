import { createClient } from 'npm:@supabase/supabase-js';

/**
 * Emails members about new matches and waiting messages.
 *
 * Called every two minutes by pg_cron, and only when something is due (see
 * *_match_and_message_emails.sql, which also decides who is due). verify_jwt is
 * off because pg_cron holds no login; x-alerts-secret is the authentication.
 *
 * The emails never say who matched or what was written. Inboxes and lock
 * screens get seen by children and former spouses.
 */
const SITE = 'https://happilyeverafteragain.com';
const FROM = 'Freshly <hello@happilyeverafteragain.com>';
const REPLY_TO = 'support@happilyeverafteragain.com';

interface Alert {
  email: string;
  match_count: number;
  message_count: number;
  unsubscribe_token: string;
  notification_ids: string[];
}

function wording(a: Alert): { subject: string; line: string } {
  const { match_count: m, message_count: c } = a;
  if (m && c) return { subject: 'You have a new match and a message on Freshly', line: 'You and another member both said yes, and there is a message waiting too. Have a look when it suits you.' };
  if (m) return m === 1 ? { subject: 'You have a new match on Freshly', line: 'You and another member both said yes. Say hello when it suits you.' } : { subject: `You have ${m} new matches on Freshly`, line: `${m} members said yes to you, and you said yes to them. Say hello when it suits you.` };
  return c === 1 ? { subject: 'You have a new message on Freshly', line: 'One of your matches wrote to you. Reply when it suits you.' } : { subject: 'You have new messages on Freshly', line: `You have new messages in ${c} conversations. Reply when it suits you.` };
}

function render(a: Alert): { subject: string; html: string; text: string } {
  const { subject, line } = wording(a);
  const off = `${SITE}/?email_off=${a.unsubscribe_token}`;
  const html = `<!doctype html><html lang="en"><body style="margin:0;background:#FAF7F4;padding:32px 16px;font-family:-apple-system,'Segoe UI',Helvetica,Arial,sans-serif;color:#211D1A">
<table role="presentation" align="center" width="100%" style="max-width:480px;margin:0 auto;background:#fff;border-radius:16px"><tr><td style="padding:32px">
<p style="margin:0 0 20px;font-family:Figtree,-apple-system,'Segoe UI',Helvetica,Arial,sans-serif;font-size:24px;font-weight:600;color:#398446">freshly</p>
<h1 style="margin:0 0 12px;font-family:Georgia,serif;font-size:24px;line-height:1.3">${subject.replace(' on Freshly', '')}</h1>
<p style="margin:0 0 24px;font-size:16px;line-height:1.6">${line}</p>
<a href="${SITE}/" style="display:inline-block;background:#398446;color:#fff;text-decoration:none;border-radius:999px;padding:13px 26px;font-size:16px;font-weight:bold">Open Freshly</a>
</td></tr></table>
<p style="max-width:480px;margin:20px auto 0;text-align:center;font-size:13px;line-height:1.6;color:#57534E">You're getting this because you have a Freshly account.<br><a href="${off}" style="color:#57534E">Turn off these emails</a></p>
</body></html>`;
  const text = `${line}\n\nOpen Freshly: ${SITE}/\n\nYou're getting this because you have a Freshly account.\nTurn off these emails: ${off}\n`;
  return { subject, html, text };
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req: Request) => {
  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) return json({ error: 'not_configured' }, 503);
  const admin = createClient(url, serviceKey);

  const { data: authorised, error: authErr } = await admin.rpc('verify_alerts_secret', { candidate: req.headers.get('x-alerts-secret') ?? '' });
  if (authErr) return json({ error: 'auth_unavailable' }, 503);
  if (authorised !== true) return json({ error: 'unauthorized' }, 401);

  // Before claiming, so alerts wait for the key instead of being used up.
  const resendKey = Deno.env.get('RESEND_API_KEY');
  if (!resendKey) {
    console.error('send-alerts: RESEND_API_KEY is not set');
    return json({ error: 'no_email_key' }, 503);
  }

  const { data, error } = await admin.rpc('claim_due_alerts', { p_limit: 50 });
  if (error) {
    console.error('send-alerts claim failed:', error.message);
    return json({ error: 'db_error' }, 500);
  }
  const alerts = (data ?? []) as Alert[];
  let sent = 0;
  let released = 0;
  const release = async (ids: string[], refund = false) => {
    const { error: relErr } = await admin.rpc('release_alerts', { p_ids: ids, p_refund: refund });
    if (relErr) console.error('send-alerts release failed:', relErr.message);
    released++;
  };

  for (let i = 0; i < alerts.length; i++) {
    const a = alerts[i];
    const mail = render(a);
    let status = 0;
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        signal: AbortSignal.timeout(10_000),
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
          // Same alerts, same key: a retry after a timeout can't send twice.
          'Idempotency-Key': `alert-${a.notification_ids[0]}-${a.notification_ids.length}-${a.match_count}`
        },
        body: JSON.stringify({
          from: FROM,
          to: [a.email],
          reply_to: REPLY_TO,
          ...mail,
          headers: {
            'List-Unsubscribe': `<${url}/functions/v1/email-unsubscribe?token=${a.unsubscribe_token}>`,
            'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click'
          }
        })
      });
      status = res.status;
      if (!res.ok) console.error('send-alerts Resend', status, (await res.text()).slice(0, 200));
    } catch (e) {
      console.error('send-alerts network:', (e as Error).name);
    }
    if (status >= 200 && status < 300) sent++;
    else if (status === 401 || status === 403 || status === 429) {
      // Key or quota: the rest would fail too, so hand them all back.
      for (const rest of alerts.slice(i)) await release(rest.notification_ids, true);
      break;
    } else if (status === 0 || status >= 500) await release(a.notification_ids);
    // Any other 4xx means this message is unsendable; don't retry it.
    await new Promise((r) => setTimeout(r, 250));
  }
  return json({ sent, released });
});
