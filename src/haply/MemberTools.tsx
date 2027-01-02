import { useEffect, useRef, useState } from 'react';
import type { H } from './HaplyApp';
import { generatedAvatarDataUri } from './avatars';
import { getEmailAlerts, REPORT_REASONS, setEmailAlerts, unsubscribeAlerts, updatePassword, type ReportReason, type ReportTarget } from './backend';
import { Ic, serif } from './ui';

const input: React.CSSProperties = { width: '100%', boxSizing: 'border-box', background: 'var(--cream)', border: '1.5px solid var(--line)', borderRadius: 12, padding: '12px 14px', fontSize: 16, outline: 'none', fontFamily: 'inherit' };
const label: React.CSSProperties = { fontSize: 14, fontWeight: 600, display: 'block', marginBottom: 6 };
const primary = (off?: boolean): React.CSSProperties => ({ width: '100%', background: 'var(--brand)', color: '#fff', border: 'none', borderRadius: 999, padding: 13, fontSize: 16, fontWeight: 600, cursor: off ? 'default' : 'pointer', opacity: off ? 0.6 : 1 });
const quiet: React.CSSProperties = { width: '100%', background: 'transparent', color: 'var(--text)', border: 'none', padding: 10, fontSize: 14, fontWeight: 600, cursor: 'pointer' };
const errStyle: React.CSSProperties = { fontSize: 14, color: 'var(--danger)', margin: 0 };

function Sheet({ title, onClose, children, z = 160 }: { title: string; onClose?: () => void; children: React.ReactNode; z?: number }) {
  useEffect(() => {
    if (!onClose) return;
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onClose]);
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label={title} style={{ position: 'fixed', inset: 0, background: 'rgba(28,25,23,0.6)', zIndex: z, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div style={{ background: '#fff', borderRadius: 20, width: '100%', maxWidth: 480, maxHeight: 'var(--sheet-h)', overflowY: 'auto', padding: 26, position: 'relative' }}>
        {onClose && (
          <button onClick={onClose} aria-label="Close" style={{ position: 'absolute', top: 14, right: 14, background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-quiet)', padding: 6, display: 'flex' }}>
            <Ic name="close" size={22} />
          </button>
        )}
        <h2 style={{ fontFamily: serif, fontSize: 24, fontWeight: 600, margin: '0 32px 14px 0' }}>{title}</h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>{children}</div>
      </div>
    </div>
  );
}

function Choice<T extends string>({ value, options, onPick }: { value?: T; options: [T, string][]; onPick: (v: T) => void }) {
  return (
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
      {options.map(([v, text]) => (
        <button key={v} type="button" aria-pressed={value === v} onClick={() => onPick(v)} style={{ flex: '1 1 90px', padding: 12, borderRadius: 12, fontSize: 15, cursor: 'pointer', background: value === v ? 'var(--brand-50)' : '#fff', color: value === v ? 'var(--brand-dark)' : 'var(--ink-soft)', border: `2px solid ${value === v ? 'var(--brand)' : 'var(--line)'}` }}>
          {text}
        </button>
      ))}
    </div>
  );
}

/** What Discover needs before it can match someone. */
export const missingForMatching = (h: H): string[] => {
  const p = h.userProfile;
  return [!p.gender && 'your gender', !p.seeking && 'who you want to meet', !p.age && 'your age', !p.city && 'your city'].filter(Boolean) as string[];
};

export function EditProfile({ h }: { h: H }) {
  const p = h.userProfile;
  const [name, setName] = useState(h.userName);
  const [gender, setGender] = useState(p.gender);
  const [seeking, setSeeking] = useState(p.seeking);
  const [age, setAge] = useState(p.age ? String(p.age) : '');
  const [city, setCity] = useState(p.city ?? '');
  const [postal, setPostal] = useState('');
  const [kids, setKids] = useState(p.kids ?? '');
  const [interests, setInterests] = useState(p.interests.join(', '));
  const [intro, setIntro] = useState(p.intro ?? '');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  const save = async () => {
    const n = Number(age);
    if (!name.trim()) return setErr('Please enter your name.');
    if (age && (!Number.isInteger(n) || n < 21 || n > 120)) return setErr('Freshly is for people 21 and over — please check your age.');
    if (postal && !/^\d{5}$/.test(postal.trim())) return setErr('Please enter a 5-digit ZIP code.');
    setErr('');
    setBusy(true);
    const ok = await h.saveDetails(
      name.trim(),
      {
        ...p,
        gender,
        seeking,
        age: age ? n : undefined,
        city: city.trim() || undefined,
        kids: kids.trim() || undefined,
        interests: interests.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 12),
        intro: intro.trim() || undefined,
        customIntro: intro.trim() ? true : p.customIntro
      },
      postal.trim()
    );
    setBusy(false);
    if (!ok) setErr("That didn't save. Please check your connection and try again.");
  };

  return (
    <Sheet title="Edit your profile" onClose={h.closeEditProfile}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        <img src={h.myPhoto?.url ?? generatedAvatarDataUri(h.user?.id || h.userName, h.userInitial)} alt="" style={{ width: 76, height: 76, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }} />
        <div>
          <input
            ref={file}
            type="file"
            accept="image/*"
            aria-label="Choose a profile photo"
            style={{ display: 'none' }}
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              setErr('');
              setPhotoBusy(true);
              const problem = await h.uploadPhoto(f);
              setPhotoBusy(false);
              if (problem) setErr(problem);
            }}
          />
          <button type="button" disabled={photoBusy} onClick={() => file.current?.click()} style={{ background: '#fff', border: '1px solid var(--line-strong)', borderRadius: 999, padding: '9px 16px', fontSize: 14, fontWeight: 600, cursor: 'pointer' }}>
            {photoBusy ? 'Uploading…' : h.myPhoto ? 'Change photo' : 'Add a photo'}
          </button>
          <p style={{ fontSize: 14, color: 'var(--text-quiet)', margin: '6px 0 0', lineHeight: 1.45 }}>
            {h.myPhoto?.moderation === 'pending'
              ? 'Waiting for review. Only you can see it until it is approved.'
              : h.myPhoto?.moderation === 'rejected'
                ? "This photo wasn't approved. Please choose a clear photo of yourself."
                : 'A person checks each photo first. Only verified members can see it.'}
          </p>
        </div>
      </div>
      <div>
        <label style={label} htmlFor="ep-name">Name</label>
        <input id="ep-name" maxLength={80} style={input} value={name} onChange={(e) => setName(e.target.value)} />
        <p style={{ fontSize: 14, color: 'var(--text-quiet)', margin: '6px 0 0' }}>Other members only see your first name.</p>
      </div>
      <div>
        <span style={label}>I am a</span>
        <Choice value={gender} options={[['woman', 'Woman'], ['man', 'Man']]} onPick={setGender} />
      </div>
      <div>
        <span style={label}>I'd like to meet</span>
        <Choice value={seeking} options={[['women', 'Women'], ['men', 'Men'], ['anyone', 'Anyone']]} onPick={setSeeking} />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <div>
          <label style={label} htmlFor="ep-age">Age</label>
          <input id="ep-age" inputMode="numeric" style={input} value={age} onChange={(e) => setAge(e.target.value)} />
        </div>
        <div>
          <label style={label} htmlFor="ep-zip">ZIP code</label>
          <input id="ep-zip" inputMode="numeric" style={input} value={postal} onChange={(e) => setPostal(e.target.value)} placeholder={h.journey.metro ? 'Saved' : ''} />
        </div>
      </div>
      <div>
        <label style={label} htmlFor="ep-city">City</label>
        <input id="ep-city" maxLength={100} style={input} value={city} onChange={(e) => setCity(e.target.value)} placeholder="Chicago, IL" />
      </div>
      <div>
        <label style={label} htmlFor="ep-kids">Children (optional)</label>
        <input id="ep-kids" maxLength={200} style={input} value={kids} onChange={(e) => setKids(e.target.value)} placeholder="Two teenagers, or No kids" />
      </div>
      <div>
        <label style={label} htmlFor="ep-int">Interests, separated by commas</label>
        <input id="ep-int" style={input} value={interests} onChange={(e) => setInterests(e.target.value)} placeholder="Hiking, Cooking, Live music" />
      </div>
      <div>
        <label style={label} htmlFor="ep-intro">About you</label>
        <textarea id="ep-intro" rows={4} maxLength={600} style={{ ...input, resize: 'vertical' }} value={intro} onChange={(e) => setIntro(e.target.value)} />
      </div>
      {err && <p role="alert" style={errStyle}>{err}</p>}
      <button disabled={busy} onClick={() => void save()} style={primary(busy)}>{busy ? 'Saving…' : 'Save profile'}</button>
    </Sheet>
  );
}

/** Shown once to any signed-in account with no recorded acceptance. */
export function TermsGate({ h }: { h: H }) {
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  return (
    <Sheet title="Before you continue" z={140}>
      <label style={{ display: 'flex', gap: 12, alignItems: 'flex-start', fontSize: 15, lineHeight: 1.55, cursor: 'pointer' }}>
        <input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} style={{ width: 20, height: 20, marginTop: 2, flexShrink: 0 }} />
        <span>I am 21 or older, I am divorced or legally separated, and I agree to the Terms of Service and Privacy Policy.</span>
      </label>
      <div style={{ display: 'flex', gap: 16 }}>
        <button onClick={() => h.openLegal('terms')} style={{ background: 'none', border: 'none', padding: 0, color: 'var(--brand-dark)', fontSize: 14, fontWeight: 600, textDecoration: 'underline', cursor: 'pointer' }}>Read the Terms</button>
        <button onClick={() => h.openLegal('privacy')} style={{ background: 'none', border: 'none', padding: 0, color: 'var(--brand-dark)', fontSize: 14, fontWeight: 600, textDecoration: 'underline', cursor: 'pointer' }}>Read the Privacy Policy</button>
      </div>
      {err && <p role="alert" style={errStyle}>{err}</p>}
      <button
        disabled={!ok || busy}
        onClick={async () => {
          setBusy(true);
          const saved = await h.agreeToTerms();
          setBusy(false);
          if (!saved) setErr("That didn't save. Please try again.");
        }}
        style={primary(!ok || busy)}
      >
        Agree and continue
      </button>
      <button onClick={h.logout} style={quiet}>Log out</button>
    </Sheet>
  );
}

export function NewPassword({ onDone }: { onDone: () => void }) {
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <Sheet title="Choose a new password" z={170}>
      <div>
        <label style={label} htmlFor="np">New password</label>
        <input id="np" type="password" autoComplete="new-password" style={input} value={pw} onChange={(e) => setPw(e.target.value)} />
      </div>
      {err && <p role="alert" style={errStyle}>{err}</p>}
      <button
        disabled={busy}
        onClick={async () => {
          if (pw.length < 8) return setErr('Use at least 8 characters.');
          setBusy(true);
          const problem = await updatePassword(pw);
          setBusy(false);
          if (problem) setErr(problem);
          else onDone();
        }}
        style={primary(busy)}
      >
        Save password
      </button>
    </Sheet>
  );
}

export function ReportDialog({ h, target }: { h: H; target: ReportTarget }) {
  const [reason, setReason] = useState<ReportReason | ''>('');
  const [details, setDetails] = useState('');
  const [block, setBlock] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  return (
    <Sheet title={`Report ${target.name}`} onClose={h.closeReport} z={170}>
      <div>
        <label style={label} htmlFor="rr">What happened?</label>
        <select id="rr" style={input} value={reason} onChange={(e) => setReason(e.target.value as ReportReason)}>
          <option value="">Choose a reason</option>
          {REPORT_REASONS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
        </select>
      </div>
      <div>
        <label style={label} htmlFor="rd">Anything else we should know? (optional)</label>
        <textarea id="rd" rows={3} maxLength={2000} style={{ ...input, resize: 'vertical' }} value={details} onChange={(e) => setDetails(e.target.value)} />
      </div>
      <label style={{ display: 'flex', gap: 10, fontSize: 15, alignItems: 'center' }}>
        <input type="checkbox" checked={block} onChange={(e) => setBlock(e.target.checked)} style={{ width: 20, height: 20 }} />
        Also block {target.name}
      </label>
      <p style={{ fontSize: 14, color: 'var(--text-quiet)', margin: 0, lineHeight: 1.5 }}>
        {target.name} won't be told who reported them.{target.matchId ? ' The reviewer will see the most recent messages in this conversation.' : ''} If you are in danger, call 911.
      </p>
      {err && <p role="alert" style={errStyle}>{err}</p>}
      <button
        disabled={!reason || busy}
        onClick={async () => {
          if (!reason) return;
          setBusy(true);
          const ok = await h.submitReport(target, reason, details.trim(), block);
          setBusy(false);
          if (!ok) setErr("That didn't send. Please try again.");
        }}
        style={primary(!reason || busy)}
      >
        Send report
      </button>
    </Sheet>
  );
}

/** Report, block and (in a chat) unmatch. */
export function SafetyMenu({ h, target }: { h: H; target: ReportTarget }) {
  const [open, setOpen] = useState(false);
  const item: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 9, width: '100%', background: 'none', border: 'none', padding: '11px 14px', fontSize: 15, cursor: 'pointer', textAlign: 'left', color: 'var(--ink-soft)' };
  const run = (f: () => void) => () => {
    setOpen(false);
    f();
  };
  return (
    <span style={{ position: 'relative', display: 'inline-flex' }} onClick={(e) => e.stopPropagation()}>
      <button onClick={() => setOpen((o) => !o)} aria-label={`Safety options for ${target.name}`} aria-expanded={open} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-quiet)', padding: 6, display: 'flex' }}>
        <Ic name="more_vert" size={21} />
      </button>
      {open && (
        <span style={{ position: 'absolute', top: '100%', right: 0, zIndex: 40, background: '#fff', border: '1px solid var(--line)', borderRadius: 12, boxShadow: '0 10px 28px rgba(33,29,26,0.18)', width: 190, overflow: 'hidden', display: 'block' }}>
          <button style={item} onClick={run(() => h.openReport(target))}><Ic name="flag" size={18} />Report</button>
          <button style={item} onClick={run(() => window.confirm(`Block ${target.name}? You won't see each other again.`) && void h.blockMember(target))}><Ic name="block" size={18} />Block</button>
          {target.matchId && (
            <button style={item} onClick={run(() => window.confirm(`Unmatch ${target.name}? This ends the conversation for both of you.`) && void h.unmatch(target))}><Ic name="heart_broken" size={18} />Unmatch</button>
          )}
        </span>
      )}
    </span>
  );
}

/** The profile's switch for match and message emails. */
export function EmailAlerts() {
  const [on, setOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => {
    let live = true;
    void getEmailAlerts().then((v) => live && setOn(v));
    return () => {
      live = false;
    };
  }, []);
  if (on === null) return null;
  return (
    <div style={{ borderTop: '1px solid var(--line)', paddingTop: 18 }}>
      <label style={{ display: 'flex', gap: 12, alignItems: 'flex-start', cursor: 'pointer' }}>
        <input
          type="checkbox"
          checked={on}
          disabled={busy}
          onChange={async (e) => {
            const next = e.target.checked;
            setErr('');
            setBusy(true);
            setOn(next);
            const ok = await setEmailAlerts(next);
            setBusy(false);
            if (!ok) {
              setOn(!next);
              setErr("That didn't save. Please try again.");
            }
          }}
          style={{ width: 20, height: 20, marginTop: 1, flexShrink: 0 }}
        />
        <span>
          <span style={{ display: 'block', fontSize: 15, fontWeight: 600 }}>Email me about matches and messages</span>
          <span style={{ display: 'block', fontSize: 14, color: 'var(--text)', marginTop: 3, lineHeight: 1.5 }}>The emails never include names or what anyone wrote.</span>
        </span>
      </label>
      {err && <p role="alert" style={{ ...errStyle, marginTop: 8 }}>{err}</p>}
    </div>
  );
}

/**
 * Opened by the "Turn off these emails" link. It asks first because mail
 * scanners open links, and opening one shouldn't change anything.
 */
export function EmailOff() {
  const [token, setToken] = useState(() => new URLSearchParams(window.location.search).get('email_off'));
  const [state, setState] = useState<'ask' | 'busy' | 'off' | 'unknown' | 'error'>('ask');
  useEffect(() => {
    if (!token) return;
    const u = new URL(window.location.href);
    u.searchParams.delete('email_off');
    window.history.replaceState(window.history.state, '', u);
  }, [token]);
  if (!token) return null;
  const close = () => setToken(null);
  const text: React.CSSProperties = { margin: 0, fontSize: 15, lineHeight: 1.6 };
  if (state === 'off')
    return (
      <Sheet title="Emails are off" onClose={close} z={180}>
        <p style={text}>You won't get match or message emails any more. You can turn them back on in your profile.</p>
        <button onClick={close} style={primary()}>Done</button>
      </Sheet>
    );
  return (
    <Sheet title="Turn off match and message emails?" onClose={close} z={180}>
      <p style={text}>You'll still get emails you ask for, such as a password reset.</p>
      {state === 'unknown' && <p role="alert" style={errStyle}>This link no longer works. Log in and use the switch in your profile.</p>}
      {state === 'error' && <p role="alert" style={errStyle}>That didn't save. Please try again.</p>}
      <button
        disabled={state === 'busy'}
        onClick={async () => {
          setState('busy');
          setState(/^[0-9a-f-]{36}$/i.test(token) ? await unsubscribeAlerts(token) : 'unknown');
        }}
        style={primary(state === 'busy')}
      >
        Turn off emails
      </button>
      <button onClick={close} style={quiet}>Keep them on</button>
    </Sheet>
  );
}

export function DeleteAccount({ h }: { h: H }) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  return (
    <div style={{ borderTop: '1px solid var(--line)', paddingTop: 18 }}>
      <button onClick={() => setOpen(true)} style={{ background: 'none', border: 'none', padding: 0, color: '#b91c1c', fontSize: 14, fontWeight: 600, cursor: 'pointer' }}>Delete my account</button>
      {open && (
        <Sheet title="Delete your account" onClose={() => setOpen(false)}>
          <p style={{ margin: 0, fontSize: 15, lineHeight: 1.6 }}>This permanently deletes your profile, photo, matches, messages, posts and any verification document. It can't be undone.</p>
          <div>
            <label style={label} htmlFor="del">Type DELETE to confirm</label>
            <input id="del" style={input} value={typed} onChange={(e) => setTyped(e.target.value)} autoCapitalize="characters" />
          </div>
          {err && <p role="alert" style={errStyle}>{err}</p>}
          <button
            disabled={typed.trim().toUpperCase() !== 'DELETE' || busy}
            onClick={async () => {
              setBusy(true);
              const ok = await h.deleteAccount();
              setBusy(false);
              if (!ok) setErr('Your account was not deleted. Please try again, or email support@happilyeverafteragain.com.');
            }}
            style={{ ...primary(typed.trim().toUpperCase() !== 'DELETE' || busy), background: '#b91c1c' }}
          >
            {busy ? 'Deleting…' : 'Delete permanently'}
          </button>
        </Sheet>
      )}
    </div>
  );
}
