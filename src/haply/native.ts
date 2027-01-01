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
