import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';
import { SplashScreen } from '@capacitor/splash-screen';

/** True in the iPhone and Android apps, false on the website. */
export const isNative = Capacitor.isNativePlatform();

/**
 * Where links in emails should land. Inside the apps the page's own address is
 * localhost, which opens nothing from an inbox, so those go to the website.
 */
export const SITE_URL = isNative ? 'https://happilyeverafteragain.com' : window.location.origin;

/** Counts app signups separately from partner and social links. */
export const appReferral = (): string | undefined => (isNative ? `?ref=app-${Capacitor.getPlatform()}` : undefined);

export function startNative(): void {
  if (!isNative) return;
  void SplashScreen.hide();
  // Android's back button: step back through the app, and leave from the first screen.
  void CapApp.addListener('backButton', ({ canGoBack }) => {
    if (canGoBack) window.history.back();
    else void CapApp.exitApp();
  });
}

/** Opens the phone's share sheet. False when there isn't one, so callers can copy instead. */
export async function shareLink(text: string, url: string): Promise<boolean> {
  if (!isNative) return false;
  try {
    await Share.share({ text, url });
  } catch {
    /* closing the sheet counts as done */
  }
  return true;
}

/**
 * Keeps two CSS variables in step with the device.
 *
 * --app-h / --app-top: the part of the screen that is really visible. Phone
 * browsers slide their bars in and out, and iPhone draws the keyboard over the
 * page without telling it, which hid the message box behind the keys.
 *
 * Text size: iPhone ignores the owner's larger-text setting on web pages unless
 * the page asks for it. Android and computers scale the page themselves.
 */
export function startDeviceFit(): void {
  const root = document.documentElement;
  const vv = window.visualViewport;
  const measure = () => {
    // Zoomed in by pinching: the page should stay put, not shrink to the zoom.
    if (!vv || vv.scale > 1.01) return;
    root.style.setProperty('--app-h', `${Math.round(vv.height)}px`);
    root.style.setProperty('--app-top', `${Math.round(vv.offsetTop)}px`);
  };
  vv?.addEventListener('resize', measure);
  vv?.addEventListener('scroll', measure);
  measure();

  const textSize = () => {
    if (!window.CSS?.supports?.('font', '-apple-system-body') || !CSS.supports('-webkit-touch-callout', 'none')) return;
    const probe = document.createElement('span');
    probe.style.font = '-apple-system-body';
    probe.style.position = 'absolute';
    probe.textContent = 'A';
    document.body.appendChild(probe);
    const ratio = parseFloat(getComputedStyle(probe).fontSize) / 17;
    probe.remove();
    const pct = Math.round(Math.min(1.5, Math.max(1, ratio || 1)) * 100);
    root.style.setProperty('-webkit-text-size-adjust', `${pct}%`);
  };
  textSize();
  // The setting can change while the app waits in the background.
  document.addEventListener('visibilitychange', () => !document.hidden && textSize());
}

/**
 * Keyboard and screen reader care for every dialog, in one place: focus moves
 * into the newest one, Tab stays inside it, and focus returns to where the
 * person was when it closes.
 */
export function startDialogFocus(): void {
  const open: { el: HTMLElement; from: HTMLElement | null }[] = [];
  const sync = () => {
    while (open.length && !open[open.length - 1].el.isConnected) {
      const { from } = open.pop()!;
      if (from?.isConnected) from.focus({ preventScroll: true });
    }
    for (const el of document.querySelectorAll<HTMLElement>('.overlay, [data-modal]')) {
      if (open.some((o) => o.el === el)) continue;
      open.push({ el, from: document.activeElement as HTMLElement | null });
      // The dialog itself, not its first field, so a phone's keyboard stays down.
      el.tabIndex = -1;
      if (!el.contains(document.activeElement)) el.focus({ preventScroll: true });
    }
  };
  new MutationObserver(sync).observe(document.body, { childList: true, subtree: true });
  document.addEventListener('keydown', (e) => {
    const top = open[open.length - 1]?.el;
    if (e.key !== 'Tab' || !top) return;
    const stops = [...top.querySelectorAll<HTMLElement>('button, a[href], input, select, textarea, [tabindex="0"]')].filter((x) => !x.hasAttribute('disabled') && x.offsetParent !== null);
    if (!stops.length) return;
    const first = stops[0];
    const last = stops[stops.length - 1];
    const at = document.activeElement as HTMLElement;
    if (!top.contains(at) || at === top || (e.shiftKey ? at === first : at === last)) {
      e.preventDefault();
      (e.shiftKey ? last : first).focus();
    }
  });
}
