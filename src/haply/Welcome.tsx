import type { H } from './HaplyApp';
import { Ic, Logo, serif, brand } from './ui';

const points: [string, string, string][] = [
  ['verified_user', 'Really divorced or separated', 'We check a court document before anyone can date.'],
  ['forum', 'People who’ve been there', 'Talk about kids, money, holidays or nothing much.'],
  ['favorite', 'Dating when you’re ready', 'It stays off until you turn it on.']
];

/** The apps' first screen. The website's long landing page sells to strangers; someone here already installed it. */
export function Welcome({ h }: { h: H }) {
  const wide: React.CSSProperties = { width: '100%', borderRadius: 999, padding: 15, fontSize: 17, fontWeight: 700, cursor: 'pointer' };
  return (
    <main style={{ minHeight: '100dvh', boxSizing: 'border-box', background: 'var(--cream)', color: 'var(--ink)', display: 'flex', flexDirection: 'column', maxWidth: 480, margin: '0 auto', padding: '28px 24px 20px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
        <Logo size={30} color="var(--brand)" />
        <span style={{ fontFamily: brand, letterSpacing: '-0.02em', fontSize: 24, fontWeight: 600 }}>freshly</span>
      </div>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '28px 0' }}>
        <h1 style={{ fontFamily: serif, fontSize: 40, lineHeight: 1.1, fontWeight: 600, margin: '0 0 12px' }}>Divorced. Not done.</h1>
        <p style={{ fontSize: 17, lineHeight: 1.5, color: 'var(--text)', margin: '0 0 28px' }}>Community and dating for people who are divorced or legally separated.</p>
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 18 }}>
          {points.map(([icon, title, text]) => (
            <li key={title} style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
              <Ic name={icon} fill size={26} color="var(--brand-dark)" />
              <div>
                <div style={{ fontSize: 16, fontWeight: 700 }}>{title}</div>
                <div style={{ fontSize: 15, lineHeight: 1.45, color: 'var(--text)' }}>{text}</div>
              </div>
            </li>
          ))}
        </ul>
      </div>
      <div style={{ display: 'grid', gap: 10 }}>
        <button onClick={h.goGetStarted} style={{ ...wide, background: 'var(--brand-dark)', color: '#fff', border: 'none' }}>Join free</button>
        <button onClick={h.openLogin} style={{ ...wide, background: '#fff', color: 'var(--ink)', border: '1px solid var(--line-strong)' }}>Log in</button>
        <button onClick={h.goCommunity} style={{ background: 'none', border: 'none', padding: 12, fontSize: 16, fontWeight: 600, color: 'var(--brand-dark)', cursor: 'pointer' }}>Look around the community</button>
        <p style={{ margin: 0, textAlign: 'center', fontSize: 14, color: 'var(--text-quiet)' }}>
          21 and over.{' '}
          <button onClick={() => h.openLegal('terms')} style={link}>Terms</button> and{' '}
          <button onClick={() => h.openLegal('privacy')} style={link}>Privacy</button>
        </p>
      </div>
    </main>
  );
}

const link: React.CSSProperties = { background: 'none', border: 'none', padding: '8px 2px', font: 'inherit', color: 'inherit', textDecoration: 'underline', cursor: 'pointer' };
