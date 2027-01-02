import { isNative } from './native';

/**
 * Cloudflare Turnstile on sign-up, log in and password reset.
 *
 * Supabase does the checking: with the secret key saved there, it refuses any of
 * those three requests without a fresh token. This file only gets the token.
 * The site key is public. With none set, nothing loads and nothing changes.
 *
 * Release order matters. The site must send tokens before Supabase starts
 * asking for them, or nobody can log in with an email address.
 *
 * Not for the iPhone and Android apps yet: Turnstile needs a web address, and
 * they run from a local one. They need their own way before they ship.
 */
const SITE_KEY: string = import.meta.env.VITE_TURNSTILE_SITE_KEY || '';
const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
/** Where AuthModal leaves room for the box, on the rare visit that shows one. */
export const BOT_CHECK_ID = 'bot-check';

interface Turnstile {
  render(el: HTMLElement, o: Record<string, unknown>): string;
  execute(el: HTMLElement | string): void;
  remove(id: string): void;
}
const api = () => (window as unknown as { turnstile?: Turnstile }).turnstile;

export const botCheckOn = !!SITE_KEY && !isNative;

let loading: Promise<boolean> | null = null;
/** Fetched when the log in box opens, so it is ready by the time someone taps. */
export function loadBotCheck(): Promise<boolean> {
  if (!botCheckOn) return Promise.resolve(false);
  if (api()) return Promise.resolve(true);
  loading ??= new Promise((done) => {
    const s = document.createElement('script');
    s.src = SCRIPT;
    s.async = true;
    s.onload = () => done(!!api());
    s.onerror = () => {
      loading = null; // a dropped connection deserves another try
      s.remove();
      done(false);
    };
    document.head.appendChild(s);
  });
  return loading;
}

/** A token is good for one request. Undefined when there isn't one; the server has the final say. */
export async function botCheckToken(): Promise<string | undefined> {
  if (!(await loadBotCheck())) return undefined;
  const box = document.getElementById(BOT_CHECK_ID);
  const ts = api();
  if (!box || !ts) return undefined;
  box.replaceChildren();
  const el = box.appendChild(document.createElement('div'));
  return new Promise((done) => {
    let id = '';
    const finish = (token?: string) => {
      clearTimeout(timer);
      // Let Turnstile leave its own callback before its box goes.
      setTimeout(() => id && api()?.remove(id), 0);
      done(token);
    };
    // Long enough for someone to tick a box, short enough not to hang for ever.
    const timer = setTimeout(() => finish(), 60_000);
    id = ts.render(el, {
      sitekey: SITE_KEY,
      execution: 'execute',
      appearance: 'interaction-only',
      // The normal box needs 300px, more than a phone leaves it here.
      size: box.clientWidth < 300 ? 'compact' : 'flexible',
      callback: (t: string) => finish(t),
      'error-callback': () => {
        finish();
        return true;
      },
      'timeout-callback': () => finish(),
      'unsupported-callback': () => finish()
    });
    ts.execute(el);
  });
}

/** Supabase's wording for a failed check, in ours. */
export const plainAuthError = (message: string): string =>
  /captcha/i.test(message) ? "We couldn't check that you're a person. Please refresh the page and try again." : message;
