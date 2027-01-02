import { useEffect, useState, type CSSProperties, type KeyboardEvent } from 'react';

/** True when the viewer asked their OS to reduce motion. */
export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return reduced;
}

/** Material Symbols icon. `fill` renders the filled variant (.msf). */
export function Ic({ name, fill, size, color, style }: { name: string; fill?: boolean; size: number; color?: string; style?: CSSProperties }) {
  // Material Symbols renders via a ligature, so the glyph's name is real text in
  // the DOM. Without aria-hidden it lands in the accessible name of whatever
  // contains it — "Continue arrow_forward", "Send send" — which is what a screen
  // reader announces.
  return (
    <span className={fill ? 'msf' : 'mso'} aria-hidden="true" translate="no" style={{ fontSize: size, color, ...style }}>
      {name}
    </span>
  );
}

/** The Freshly mark: an f on green with a yellow dot. Its colours are fixed on purpose. */
export function Logo({ size }: { size: number; color: string }) {
  return (
    <svg width={size * 1.15} height={size * 1.15} viewBox="0 0 100 100" fill="none" style={{ flex: 'none' }}>
      <rect width="100" height="100" rx="22" fill="#398446" />
      <path d="M43 76 V42 C43 29 51 23 63 25.5" stroke="#FFFFFF" strokeWidth="9" strokeLinecap="round" />
      <path d="M29 48 H58" stroke="#FFFFFF" strokeWidth="9" strokeLinecap="round" />
      <circle cx="74" cy="48" r="6.5" fill="#FFD65C" />
    </svg>
  );
}

export const brand = "Figtree,system-ui,sans-serif";
export const serif = "'Source Serif 4',Georgia,serif";

/**
 * The one place a "Verified" badge is allowed to render for another member.
 *
 * A badge is an invitation to rely, so it must track a real approved
 * verification and nothing else: never a hardcoded literal, never a demo
 * profile, never "everyone in this list". Sample profiles get an unmistakable
 * "Example profile" chip instead so nobody mistakes seeded data for a
 * vetted member.
 *
 * `verified` should come from the profile's own divorceVerified field.
 */
export function TrustChip({ verified, demo, size = 13 }: { verified?: boolean; demo?: boolean; size?: number }) {
  if (demo) {
    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, background: '#F5F5F4', color: 'var(--text)', border: '1px solid #E7E5E4', borderRadius: 999, padding: '3px 10px', fontSize: Math.max(size, 14), fontWeight: 600, whiteSpace: 'nowrap' }}>
        <Ic name="info" size={size} />
        Example profile
      </span>
    );
  }
  if (!verified) return null;
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, background: 'var(--good-bg)', color: 'var(--good-text)', border: '1px solid var(--good-line)', borderRadius: 999, padding: '3px 10px', fontSize: Math.max(size, 14), fontWeight: 600, whiteSpace: 'nowrap' }}>
      <Ic name="verified" fill size={size} />
      Verified
    </span>
  );
}

/** Makes a whole card work like a button for keyboards and screen readers too. */
export const pressable = (go: () => void) => ({
  role: 'button',
  tabIndex: 0,
  onClick: go,
  onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
    if (e.target !== e.currentTarget || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    go();
  }
});
