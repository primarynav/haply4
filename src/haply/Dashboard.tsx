import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EVENTS, kidsLabel, type Profile } from './data';
import { AdminReview } from './AdminReview';
import { LikesInbox } from './LikesInbox';

/**
 * Photos are blurred for members who have not verified their own divorce.
 *
 * Deliberately heavy: it should read as "there is a photo here you can't see
 * yet", not as a rendering fault. Applied to the image only, so the name, city
 * and intro underneath stay legible — those are what let someone judge whether
 * verifying is worth their time.
 */
const blurStyle = (on: boolean): React.CSSProperties =>
  on ? { filter: 'blur(14px)', transform: 'scale(1.06)' } : {};
import type { DashTab, H } from './HaplyApp';
import { CatPills, Composer, PostCard, SortToggle, filteredPosts } from './CommunityPublic';
import { DeleteAccount, EmailAlerts, missingForMatching } from './MemberTools';
import { DivorceVerification } from './DivorceVerification';
import { generatedAvatarDataUri } from './avatars';
import { CUSTODY_OPTIONS, KIDS_AGE_BANDS, STAGES, WANTS_MORE_OPTIONS, stageMeta, type CoParenting } from './journey';
import { metroBySlug, metroListSentence } from './launchMarkets';
import { Ic, Logo, TrustChip, serif, pressable, brand } from './ui';
import type { Intro, UserProfile } from './matchmaker';
import { detectByIp, detectPrecise, detectQuietly, type DetectedLocation } from './geolocate';
import { AGE_FLOOR, AGE_CEIL, RADIUS_STEPS, activeFilterCount, applyFilters, emptyFilters, filtersFromProfile, interestOptions, suggestRelax, type DiscoverFilters } from './discoverFilters';


export function Dashboard({ h }: { h: H }) {
  const tabs: { tab: DashTab; icon: string; label: string; badge?: number; onClick: () => void }[] = [
    ...(h.communityOn ? ([{ tab: 'community', icon: 'diversity_1', label: 'Community', onClick: () => h.setDashTab('community') }] as const) : []),
    ...(h.datingAvailable
      ? ([
          { tab: 'discover', icon: 'explore', label: 'Discover', onClick: h.tabDiscover },
          { tab: 'ai-match', icon: 'forum', label: 'Matchmaker', onClick: h.tabAI },
          { tab: 'matches', icon: 'favorite', label: 'Matches', onClick: () => h.setDashTab('matches') },
          { tab: 'messages', icon: 'chat_bubble', label: 'Messages', badge: h.unreadTotal, onClick: () => h.setDashTab('messages') }
        ] as const)
      : []),
    // Only for accounts the database recognises as reviewers.
    ...(h.isAdmin ? ([{ tab: 'review', icon: 'gavel', label: 'Review', onClick: () => h.setDashTab('review') }] as const) : [])
  ];
  // A view that is switched off or not available yet can still be the current
  // one: signing in lands on Community, for instance. Show somewhere they can be.
  const home: DashTab = h.communityOn ? 'community' : h.datingAvailable && h.datingOn ? 'discover' : 'profile';
  const tab: DashTab = h.dashTab === 'profile' || tabs.some((t) => t.tab === h.dashTab) ? h.dashTab : home;
  return (
    <div style={{ minHeight: 'var(--app-h)', background: 'var(--cream)' }}>
      <header style={{ background: 'var(--cream)', borderBottom: '1px solid var(--line)', position: 'sticky', top: 0, zIndex: 50 }}>
        <div style={{ maxWidth: 1240, margin: '0 auto', padding: '0 clamp(16px,4vw,32px)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0 12px', minHeight: 64 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Logo size={28} color="var(--brand)" />
            <h1 style={{ fontFamily: brand, letterSpacing: '-0.02em', fontSize: 20, fontWeight: 600, margin: 0 }}>freshly</h1>
          </div>
          <div className="dash-actions" style={{ display: 'flex', alignItems: 'center', gap: 'clamp(12px, 4vw, 18px)' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--ink-soft)', fontSize: 15 }} data-rs-hide="1">
              Hi, {h.userName}{' '}
              {/* Only when this account actually passed verification — the header
                  previously hardcoded "Verified" for every signed-in member. */}
              {h.verification.divorceVerified && (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, background: 'var(--good-bg)', border: '1px solid var(--good-line)', color: 'var(--good-text)', fontSize: 14, fontWeight: 700, padding: '3px 10px', borderRadius: 999 }}>
                  <Ic name="verified" fill size={13} />
                  Verified
                </span>
              )}
            </span>
            <button onClick={h.invite} aria-label="Invite" className="hvc-rose" style={{ background: 'none', border: 'none', color: 'var(--ink-soft)', fontSize: 14, cursor: 'pointer', padding: 0, display: 'flex', alignItems: 'center', gap: 5 }}>
              <Ic name="person_add" size={17} />
              <span data-xs-hide="1">Invite</span>
            </button>
            <button onClick={() => h.setDashTab('profile')} className="hvc-rose" style={{ background: 'none', border: 'none', color: 'var(--ink-soft)', fontSize: 14, cursor: 'pointer', padding: 0 }}>
              Profile
            </button>
            <button onClick={h.logout} className="hvb-sand" style={{ background: '#fff', border: '1px solid var(--line-strong)', borderRadius: 999, padding: '7px 16px', fontSize: 14, fontWeight: 500, color: 'var(--ink)', cursor: 'pointer' }}>
              Log out
            </button>
          </div>
        </div>
      </header>
      <main style={{ maxWidth: 1240, margin: '0 auto', padding: '28px clamp(16px,4vw,32px)' }}>
        {/* Even grid rather than flex, so every tab is exactly the same width
            regardless of label length ("Matchmaker" vs "Matches"). The dating
            tabs are absent — not disabled — for members who haven't said
            they're ready; a greyed-out row of things you can't have is its own
            kind of pressure. */}
        <nav
          className="dash-nav"
          role="tablist"
          onKeyDown={moveBetweenTabs}
          aria-label="Main"
          style={{ background: 'var(--sand)', borderRadius: 999, padding: 5, gap: 4, marginBottom: 24, width: '100%', gridTemplateColumns: `repeat(${tabs.length}, minmax(${tabs.length > 5 ? 68 : 0}px, 1fr))` }}
        >
          {tabs.map((t) => (
            <TabBtn key={t.tab} on={tab === t.tab} icon={t.icon} label={t.label} badge={t.badge} onClick={t.onClick} />
          ))}
        </nav>

        {/* Dating views stay unreachable unless the stage allows them, so
            changing stage while sitting on Discover can't leave it rendered. */}
        {tab === 'community' && <CommunityTab h={h} />}
        {tab === 'discover' && <DiscoverTab h={h} />}
        {tab === 'ai-match' && <MatchmakerTab h={h} />}
        {tab === 'matches' && <MatchesTab h={h} />}
        {tab === 'messages' && <MessagesTab h={h} />}
        {tab === 'review' && <AdminReview />}
        {tab === 'profile' && <ProfileTab h={h} />}
      </main>
    </div>
  );
}

/** Left and right arrows move along the tabs, as screen reader users expect. */
function moveBetweenTabs(e: React.KeyboardEvent<HTMLElement>) {
  const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
  if (!step) return;
  const all = [...e.currentTarget.querySelectorAll<HTMLElement>('[role=tab]')];
  const next = all[(all.indexOf(document.activeElement as HTMLElement) + step + all.length) % all.length];
  e.preventDefault();
  next?.focus();
}

function TabBtn({ on, icon, label, badge, onClick }: { on: boolean; icon: string; label: string; badge?: number; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="dash-tab"
      role="tab"
      aria-selected={on}
      aria-label={badge ? `${label} (${badge})` : label}
      // Drives the hover and focus rules in styles.css, which must not fight
      // the selected pill.
      data-on={on ? '1' : undefined}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 7,
        minWidth: 0,
        border: 'none',
        borderRadius: 999,
        padding: '10px 8px',
        fontSize: 14,
        fontWeight: 600,
        cursor: 'pointer',
        transition: 'background .18s ease, color .18s ease',
        background: on ? 'var(--brand)' : 'transparent',
        color: on ? '#fff' : 'var(--text-quiet)',
        boxShadow: on ? '0 1px 4px rgba(57,132,70,0.32)' : 'none'
      }}
    >
      <span style={{ position: 'relative', display: 'flex' }}>
        <Ic name={icon} fill={on} size={17} />
        {!!badge && (
          <span style={{ position: 'absolute', top: -7, left: 9, minWidth: 18, height: 18, boxSizing: 'border-box', padding: '0 4px', borderRadius: 999, background: on ? '#fff' : 'var(--brand-dark)', color: on ? 'var(--brand-dark)' : '#fff', fontSize: 12, lineHeight: '18px', fontWeight: 700, textAlign: 'center' }}>
            {badge > 9 ? '9+' : badge}
          </span>
        )}
      </span>
      <span className="dash-tab-label" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {label}
      </span>
    </button>
  );
}

function CommunityTab({ h }: { h: H }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 320px', gap: 24, alignItems: 'start' }} data-rs="1">
      <div>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <CatPills h={h} small />
          </div>
          <SortToggle h={h} />
        </div>
        <Composer h={h} dash />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {filteredPosts(h).map((po) => (
            <PostCard key={po.id} post={po} h={h} />
          ))}
        </div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ background: '#fff', border: '1px solid var(--line)', borderRadius: 16, padding: 20 }}>
          <h3 style={{ fontSize: 15, fontWeight: 700, margin: '0 0 14px' }}>Meetups we're planning</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {EVENTS.map((de) => (
              <button type="button" key={de.name} onClick={() => h.rsvp(de.name)} className="hvb-cream" style={{ background: 'none', border: 'none', textAlign: 'left', fontFamily: 'inherit', color: 'inherit', display: 'flex', gap: 12, alignItems: 'center', cursor: 'pointer', borderRadius: 10, padding: 4, margin: -4 }}>
                <div style={{ width: 40, height: 40, borderRadius: 10, background: 'var(--warn-tint)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <Ic name={de.icon} fill size={19} color="var(--warn)" />
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.3 }}>{de.name}</div>
                  <div style={{ fontSize: 14, color: 'var(--text-quiet)' }}>{de.sub}</div>
                </div>
                <Ic name="arrow_forward" size={18} color="var(--faint)" />
              </button>
            ))}
          </div>
        </div>
        <div style={{ background: 'linear-gradient(135deg,var(--brand),var(--brand-dark))', borderRadius: 16, padding: 20, color: '#fff' }}>
          <h3 style={{ fontSize: 15, fontWeight: 700, margin: '0 0 6px' }}>Know someone who could use this?</h3>
          <p style={{ fontSize: 14, margin: '0 0 14px', opacity: 0.9, lineHeight: 1.5 }}>Send a friend the link. It's free to join.</p>
          <button onClick={h.invite} className="hvb-rose50" style={{ width: '100%', background: '#fff', color: 'var(--brand-dark)', border: 'none', borderRadius: 999, padding: 9, fontSize: 14, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7 }}>
            <Ic name="content_copy" size={16} />
            Copy invite link
          </button>
        </div>
        {!h.datingOn && (
          <div style={{ background: '#fff', border: '1px solid var(--line)', borderRadius: 16, padding: 20 }}>
            <h3 style={{ fontSize: 15, fontWeight: 700, margin: '0 0 6px' }}>Ready to date?</h3>
            <p style={{ fontSize: 14, color: 'var(--text)', margin: '0 0 14px', lineHeight: 1.5 }}>Dating is off. Turn it on when it feels right.</p>
            <button onClick={h.turnDatingOn} className="hvb-rose100" style={{ width: '100%', background: 'var(--brand-50)', color: 'var(--brand-dark)', border: '1px solid var(--brand-200)', borderRadius: 999, padding: 9, fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>
              Turn on dating
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

const CHIP = (on: boolean): React.CSSProperties => ({
  border: on ? '1px solid var(--brand)' : '1px solid var(--line-strong)',
  background: on ? 'var(--brand)' : '#fff',
  color: on ? '#fff' : 'var(--ink-soft)',
  borderRadius: 999,
  padding: '6px 13px',
  fontSize: 14,
  fontWeight: 600,
  cursor: 'pointer',
  maxWidth: '100%'
});

const FIELD_LABEL: React.CSSProperties = { fontSize: 14, fontWeight: 700, color: 'var(--text-quiet)', textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 7 };

const BAR_BTN: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  background: '#fff',
  border: '1px solid var(--line-strong)',
  borderRadius: 999,
  padding: '8px 14px',
  fontSize: 14,
  fontWeight: 600,
  color: 'var(--ink)',
  cursor: 'pointer',
  whiteSpace: 'nowrap'
};

/** A filter-bar control that drops a small panel below itself. */
function BarMenu({ label, active, children }: { label: string; active?: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div style={{ position: 'relative' }}>
      <button onClick={() => setOpen((v) => !v)} aria-expanded={open} style={{ ...BAR_BTN, borderColor: active ? 'var(--brand)' : 'var(--line-strong)', color: active ? 'var(--brand-dark)' : 'var(--ink)' }}>
        {label}
        <Ic name={open ? 'expand_less' : 'expand_more'} size={17} />
      </button>
      {open && (
        <>
          <div onClick={() => setOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 40 }} />
          <div className="bar-panel" style={{ position: 'absolute', top: 'calc(100% + 8px)', left: 0, zIndex: 41, background: '#fff', border: '1px solid var(--line)', borderRadius: 14, boxShadow: '0 16px 40px -16px rgba(33,29,26,0.3)', padding: 16, minWidth: 262 }}>
            {children}
          </div>
        </>
      )}
    </div>
  );
}

/** Key filters inline, staged until Search is pressed. */
function FilterBar({
  draft,
  setDraft,
  onSearch,
  dirty,
  onOpenAi,
  aiOpen,
  detected,
  locating,
  locError,
  onUseCurrentLocation,
  pool
}: {
  draft: DiscoverFilters;
  setDraft: (v: DiscoverFilters) => void;
  onSearch: () => void;
  dirty: boolean;
  onOpenAi: () => void;
  aiOpen: boolean;
  detected: DetectedLocation | null;
  locating: boolean;
  locError: string | null;
  onUseCurrentLocation: () => void;
  /** Drives the interest chips and city list, so both only offer what is there. */
  pool: Profile[];
}) {
  const set = (patch: Partial<DiscoverFilters>) => setDraft({ ...draft, ...patch });
  const opts = useMemo(() => interestOptions(pool, 14), [pool]);
  const cities = useMemo(() => {
    const seen = new Map<string, { lat: number; lng: number }>();
    for (const x of pool) if (x.lat !== undefined && x.lng !== undefined && !seen.has(x.location)) seen.set(x.location, { lat: x.lat, lng: x.lng });
    return [...seen.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [pool]);
  const d = emptyFilters();

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 9, flexWrap: 'wrap', marginBottom: 14 }}>
      <button
        onClick={onOpenAi}
        style={{
          ...BAR_BTN,
          background: aiOpen ? 'var(--ink)' : 'var(--sand)',
          color: aiOpen ? '#fff' : 'var(--ink)',
          border: 'none',
          fontWeight: 700
        }}
      >
        <Ic name="auto_awesome" size={17} />
        AI Search
      </button>

      <BarMenu label={draft.gender === 'anyone' ? 'Show: anyone' : `Show: ${draft.gender}`} active={draft.gender !== d.gender}>
        <div style={FIELD_LABEL}>Show me</div>
        <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
          {(['women', 'men', 'anyone'] as const).map((g) => (
            <button key={g} onClick={() => set({ gender: g })} style={CHIP(draft.gender === g)}>
              {g}
            </button>
          ))}
        </div>
      </BarMenu>

      <BarMenu label={`Age ${draft.minAge}–${draft.maxAge}`} active={draft.minAge !== d.minAge || draft.maxAge !== d.maxAge}>
        <div style={FIELD_LABEL}>
          Age range · {draft.minAge}–{draft.maxAge}
        </div>
        <label style={{ fontSize: 14, color: 'var(--text-quiet)' }}>Minimum</label>
        <input type="range" aria-label="Youngest age" min={AGE_FLOOR} max={AGE_CEIL} value={draft.minAge} onChange={(e) => set({ minAge: Math.min(Number(e.target.value), draft.maxAge) })} style={{ width: '100%', accentColor: 'var(--brand)' }} />
        <label style={{ fontSize: 14, color: 'var(--text-quiet)' }}>Maximum</label>
        <input type="range" aria-label="Oldest age" min={AGE_FLOOR} max={AGE_CEIL} value={draft.maxAge} onChange={(e) => set({ maxAge: Math.max(Number(e.target.value), draft.minAge) })} style={{ width: '100%', accentColor: 'var(--brand)' }} />
      </BarMenu>

      <BarMenu label={draft.originLabel ? `${draft.originLabel.split(',')[0]}${draft.radius ? ` · ${draft.radius} mi` : ''}` : 'Anywhere'} active={!!draft.originLabel}>
        <div style={FIELD_LABEL}>Near</div>

        {/* Precise location is requested only by this click — never on load. */}
        <button
          onClick={onUseCurrentLocation}
          disabled={locating}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 9,
            width: '100%',
            background: 'none',
            border: 'none',
            borderRadius: 9,
            padding: '9px 8px',
            marginBottom: 6,
            fontSize: 14,
            fontWeight: 600,
            color: locating ? 'var(--faint)' : '#0369a1',
            cursor: locating ? 'default' : 'pointer',
            textAlign: 'left'
          }}
        >
          <Ic name="near_me" size={18} />
          {locating ? 'Locating…' : 'Current location'}
        </button>
        {locError && !locating && (
          <div style={{ fontSize: 14, color: 'var(--warn-text)', background: 'var(--warn-bg)', border: '1px solid var(--warn-line)', borderRadius: 9, padding: '8px 10px', margin: '0 0 10px', lineHeight: 1.45 }}>{locError}</div>
        )}
        {detected && !locating && !locError && (
          <div style={{ fontSize: 14, color: 'var(--text-quiet)', margin: '-2px 0 10px 8px', lineHeight: 1.45 }}>
            {detected.source === 'gps' ? 'From your device' : 'Estimated from your connection'} · nearest members are in {detected.label}
            {detected.offBy >= 1 ? `, ${Math.round(detected.offBy)} mi away` : ''}
          </div>
        )}

        <div style={{ ...FIELD_LABEL, marginTop: 2 }}>Or pick a city</div>
        <select
          aria-label="City"
          value={draft.originLabel ?? ''}
          onChange={(e) => {
            const city = cities.find(([name]) => name === e.target.value);
            set(city ? { originLabel: city[0], originLat: city[1].lat, originLng: city[1].lng, radius: draft.radius || 100 } : { originLabel: undefined, originLat: undefined, originLng: undefined, radius: 0 });
          }}
          style={{ width: '100%', border: '1px solid var(--line-strong)', borderRadius: 10, padding: '8px 10px', fontSize: 14, background: '#fff' }}
        >
          <option value="">Anywhere in the US</option>
          {cities.map(([name]) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
        {draft.originLabel && (
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
            {RADIUS_STEPS.map((r) => (
              <button key={r} onClick={() => set({ radius: r })} style={{ ...CHIP(draft.radius === r), padding: '5px 11px', fontSize: 14 }}>
                {r === 0 ? 'Any' : `${r} mi`}
              </button>
            ))}
          </div>
        )}
      </BarMenu>

      <BarMenu label="Lifestyle" active={draft.kids !== d.kids || draft.smoking !== d.smoking || draft.drinking !== d.drinking || draft.education !== d.education}>
        <div style={FIELD_LABEL}>Children</div>
        <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', marginBottom: 14 }}>
          {([['any', 'Either'], ['has', 'Has kids'], ['none', 'No kids']] as const).map(([v, label]) => (
            <button key={v} onClick={() => set({ kids: v })} style={CHIP(draft.kids === v)}>
              {label}
            </button>
          ))}
        </div>
        <div style={FIELD_LABEL}>Smoking</div>
        <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', marginBottom: 14 }}>
          {([['any', 'Either'], ['no', 'Non-smokers']] as const).map(([v, label]) => (
            <button key={v} onClick={() => set({ smoking: v })} style={CHIP(draft.smoking === v)}>
              {label}
            </button>
          ))}
        </div>
        <div style={FIELD_LABEL}>Drinking</div>
        <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', marginBottom: 14 }}>
          {([['any', 'Either'], ['not-regularly', 'Not regularly'], ['never', 'Never']] as const).map(([v, label]) => (
            <button key={v} onClick={() => set({ drinking: v })} style={CHIP(draft.drinking === v)}>
              {label}
            </button>
          ))}
        </div>
        <div style={FIELD_LABEL}>Education</div>
        <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
          {([['any', 'Any'], ['college', 'College+'], ['grad', 'Grad school']] as const).map(([v, label]) => (
            <button key={v} onClick={() => set({ education: v })} style={CHIP(draft.education === v)}>
              {label}
            </button>
          ))}
        </div>
      </BarMenu>

      {/* Its own menu, not folded into Lifestyle. For this audience these two
          questions decide more first dates than every other filter combined,
          and they're the ones no mainstream app asks. */}
      <BarMenu label="Co-parenting" active={draft.custody !== d.custody || draft.wantsMoreKids !== d.wantsMoreKids}>
        <div style={FIELD_LABEL}>Their kids are with them</div>
        <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', marginBottom: 14, maxWidth: 320 }}>
          <button onClick={() => set({ custody: 'any' })} style={CHIP(draft.custody === 'any')}>
            Any
          </button>
          {CUSTODY_OPTIONS.map((o) => (
            <button key={o.value} onClick={() => set({ custody: o.value })} style={CHIP(draft.custody === o.value)}>
              {o.label}
            </button>
          ))}
        </div>
        <div style={FIELD_LABEL}>More children</div>
        <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', maxWidth: 320 }}>
          <button onClick={() => set({ wantsMoreKids: 'any' })} style={CHIP(draft.wantsMoreKids === 'any')}>
            Any
          </button>
          {WANTS_MORE_OPTIONS.map((o) => (
            <button key={o.value} onClick={() => set({ wantsMoreKids: o.value })} style={CHIP(draft.wantsMoreKids === o.value)}>
              {o.label}
            </button>
          ))}
        </div>
        <p style={{ fontSize: 14, color: 'var(--text-quiet)', margin: '12px 0 0', lineHeight: 1.45, maxWidth: 320 }}>
          People who haven't answered these yet still show up — we won't hide someone just for leaving a field blank.
        </p>
      </BarMenu>

      <BarMenu label={draft.interests.length ? `Interests · ${draft.interests.length}` : 'Interests'} active={draft.interests.length > 0}>
        <div style={FIELD_LABEL}>Shares at least one</div>
        <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', maxWidth: 300 }}>
          {opts.map((i) => (
            <button
              key={i}
              onClick={() => set({ interests: draft.interests.includes(i) ? draft.interests.filter((x) => x !== i) : [...draft.interests, i] })}
              style={{ ...CHIP(draft.interests.includes(i)), fontSize: 14, padding: '5px 11px' }}
            >
              {i}
            </button>
          ))}
        </div>
      </BarMenu>

      <button
        onClick={onSearch}
        className="hvb-rosedeep"
        style={{ background: dirty ? 'var(--brand)' : 'var(--sand)', color: dirty ? '#fff' : 'var(--text-quiet)', border: 'none', borderRadius: 999, padding: '9px 22px', fontSize: 14, fontWeight: 700, cursor: dirty ? 'pointer' : 'default' }}
      >
        Search
      </button>

      {activeFilterCount(draft) > 0 && (
        <button onClick={() => setDraft(emptyFilters())} style={{ background: 'none', border: 'none', color: 'var(--brand-dark)', fontSize: 14, fontWeight: 600, cursor: 'pointer' }}>
          Clear all
        </button>
      )}
    </div>
  );
}

/** Grid card: photo on top, then the facts the filters act on. */
function GridCard({ h, p, miles }: { h: H; p: Profile; miles?: number }) {
  const liked = h.liked.includes(p.id);
  const matched = h.matched.includes(p.id);
  const kids = kidsLabel(p);
  return (
    <div style={{ background: '#fff', border: '1px solid var(--line)', borderRadius: 14, overflow: 'hidden', display: 'flex', flexDirection: 'column', position: 'relative' }}>
      <div style={{ position: 'relative' }}>
        <img src={p.image} alt={h.photosBlurred ? `${p.name} — photo hidden until you verify` : p.name} loading="lazy" style={{ width: '100%', aspectRatio: '4 / 3', objectFit: 'cover', display: 'block', background: 'var(--sand)', ...blurStyle(h.photosBlurred) }} />
        {matched && (
          <span style={{ position: 'absolute', top: 8, left: 8, background: 'var(--brand)', color: '#fff', fontSize: 14, fontWeight: 700, padding: '4px 9px', borderRadius: 6, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <Ic name="favorite" fill size={11} />
            You both said yes
          </span>
        )}
        {!matched && miles !== undefined && (
          <span style={{ position: 'absolute', top: 8, left: 8, background: 'rgba(33,29,26,0.8)', color: '#fff', fontSize: 14, fontWeight: 700, padding: '4px 9px', borderRadius: 6 }}>
            {miles < 1 ? 'Same city' : `${Math.round(miles)} mi`}
          </span>
        )}
        <div style={{ position: 'absolute', top: 8, right: 8, display: 'flex', gap: 6, zIndex: 2 }}>
          <button
            onClick={(e) => {
              e.stopPropagation();
              h.doLike(p.id);
            }}
            aria-label={`Like ${p.name}`}
            title="Like"
            style={{ width: 40, height: 40, borderRadius: '50%', border: 'none', cursor: 'pointer', background: 'rgba(255,255,255,0.94)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >
            <Ic name="favorite" fill={liked} size={16} color={liked ? 'var(--brand)' : 'var(--text)'} />
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              h.passProfile(p.id);
            }}
            aria-label={`Pass on ${p.name}`}
            title="Pass"
            style={{ width: 40, height: 40, borderRadius: '50%', border: 'none', cursor: 'pointer', background: 'rgba(255,255,255,0.94)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >
            <Ic name="close" size={16} color="var(--text)" />
          </button>
        </div>
      </div>
      <div style={{ padding: '11px 13px 13px', display: 'flex', flexDirection: 'column', flex: 1 }}>
        <div style={{ fontSize: 18, fontWeight: 700, lineHeight: 1.15, display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
          {/* The real button; its ::after covers the photo, so a tap there counts. */}
          <button className="card-open" onClick={() => h.openDetail(p.id)}>
            {p.name}{p.age ? `, ${p.age}` : ''}
          </button>
          {/* Sample profiles must never be mistaken for vetted members, and
              a real member here is verified by definition — the chip says which. */}
          <TrustChip verified={p.divorceVerified} demo={p.demo} size={11} />
        </div>
        <div style={{ fontSize: 14, color: 'var(--text)', marginTop: 5, display: 'flex', flexWrap: 'wrap', gap: 7 }}>
          {kids && <span>{kids}</span>}
          {/* Nothing collects smoking or drinking for real members, so show
              these only when there is an actual answer rather than a row of
              em dashes on every card. */}
          {p.smoking && (
            <>
              <span aria-hidden>·</span>
              <span>Smokes: {p.smoking}</span>
            </>
          )}
          {p.drinking && (
            <>
              <span aria-hidden>·</span>
              <span>Drinks: {p.drinking}</span>
            </>
          )}
        </div>
        <div style={{ fontSize: 14, color: 'var(--text-quiet)', marginTop: 3 }}>{p.location}</div>
        {p.education && <div style={{ fontSize: 14, color: 'var(--text-quiet)', marginTop: 3 }}>{p.education}</div>}
        <div style={{ fontSize: 14, color: 'var(--text)', marginTop: 8, borderTop: '1px solid #F5F1ED', paddingTop: 8 }}>{p.interests.slice(0, 3).join(' · ')}</div>
      </div>
    </div>
  );
}

/** Right-hand sheet running the same matchmaker conversation, wired to the grid. */
function AiSearchSheet({ h, onClose, onFilters }: { h: H; onClose: () => void; onFilters: (p: UserProfile) => void }) {
  const lastSeen = useRef(h.aiMsgs.length);
  useEffect(() => {
    if (h.aiMsgs.length !== lastSeen.current) {
      lastSeen.current = h.aiMsgs.length;
      onFilters(h.userProfile);
    }
  }, [h.aiMsgs.length, h.userProfile, onFilters]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onClose]);

  return (
    <>
      <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(20,16,14,0.35)', zIndex: 60 }} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="AI Search"
        data-modal=""
        style={{
          position: 'fixed',
          top: 'var(--app-top)',
          right: 0,
          height: 'var(--app-h)',
          width: 'min(430px, 100vw)',
          background: 'var(--cream)',
          borderLeft: '1px solid var(--line)',
          zIndex: 61,
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '-14px 0 40px -20px rgba(33,29,26,0.4)'
        }}
      >
        <div style={{ background: 'var(--ink)', color: '#fff', padding: '14px 16px', display: 'flex', alignItems: 'center', gap: 10 }}>
          <Ic name="auto_awesome" size={19} />
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 15, fontWeight: 700 }}>AI Search</div>
            <div style={{ fontSize: 14, color: 'var(--line-strong)' }}>Say who you'd like to meet, in your own words</div>
          </div>
          <button onClick={onClose} aria-label="Close AI Search" style={{ background: 'rgba(255,255,255,0.14)', border: 'none', borderRadius: '50%', width: 30, height: 30, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Ic name="close" size={17} color="#fff" />
          </button>
        </div>
        <MatchmakerConversation h={h} scrollId="aiSheetScroll" />
      </div>
    </>
  );
}

const PAGE = 24;

function DiscoverTab({ h }: { h: H }) {
  const [draft, setDraft] = useState<DiscoverFilters>(emptyFilters);
  const [applied, setApplied] = useState<DiscoverFilters>(emptyFilters);
  const [shown, setShown] = useState(PAGE);
  const [aiOpen, setAiOpen] = useState(false);
  const [detected, setDetected] = useState<DetectedLocation | null>(null);
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);

  // applyFromAi is a stable callback handed to the AI sheet, so it reads the
  // pool through a ref rather than closing over a stale copy of it.
  const poolRef = useRef(h.pool);
  poolRef.current = h.pool;

  const results = useMemo(() => applyFilters(h.pool, applied, h.hidden), [h.pool, applied, h.hidden]);
  const relax = useMemo(() => (results.length === 0 && activeFilterCount(applied) > 0 ? suggestRelax(h.pool, applied, h.hidden) : null), [results.length, h.pool, applied, h.hidden]);
  const dirty = JSON.stringify(draft) !== JSON.stringify(applied);

  // Coarse IP-based prefill on first load. It fills the draft only — nothing is
  // applied until Search, and no permission prompt is raised.
  const prefilled = useRef(false);
  useEffect(() => {
    if (prefilled.current) return;
    prefilled.current = true;
    let live = true;
    void detectQuietly().then((loc) => {
      if (!live || !loc) return;
      setDetected(loc);
      setDraft((d) => (d.originLabel ? d : { ...d, originLabel: loc.label, originLat: loc.lat, originLng: loc.lng, radius: d.radius || 100 }));
    });
    return () => {
      live = false;
    };
  }, []);

  const useCurrentLocation = useCallback(async () => {
    setLocating(true);
    setLocError(null);
    // Ask the device first; fall back to the coarse estimate if declined.
    const loc = (await detectPrecise()) ?? (await detectByIp());
    setLocating(false);
    if (!loc) {
      setLocError('Could not determine your location — pick a city below.');
      return;
    }
    setDetected(loc);
    const next = { originLabel: loc.label, originLat: loc.lat, originLng: loc.lng, radius: 100 };
    setDraft((d) => ({ ...d, ...next }));
    setApplied((a) => ({ ...a, ...next }));
    setShown(PAGE);
  }, []);

  const applyFromAi = useCallback((p: UserProfile) => {
    setApplied((prev) => {
      const next = filtersFromProfile(p, prev, poolRef.current);
      setDraft(next);
      return next;
    });
    setShown(PAGE);
  }, []);

  const visible = results.slice(0, shown);

  const missing = missingForMatching(h);
  return (
    <div>
      {(missing.length > 0 || !h.verification.divorceVerified) && (
        <div style={{ background: 'var(--warn-bg)', border: '1px solid var(--warn-line)', borderRadius: 14, padding: '16px 18px', marginBottom: 16 }}>
          <h3 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 6px', color: '#7C2D12' }}>Other members can't see you yet</h3>
          <p style={{ margin: '0 0 12px', fontSize: 14, color: '#7C2D12', lineHeight: 1.55 }}>
            {missing.length > 0 && `Add ${missing.join(', ')}. `}
            {!h.verification.divorceVerified && 'Confirm your divorce or separation.'}
          </p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {missing.length > 0 && <button onClick={h.openEditProfile} style={{ background: 'var(--warn-text)', color: '#fff', border: 'none', borderRadius: 999, padding: '9px 18px', fontSize: 14, fontWeight: 600, cursor: 'pointer' }}>Complete my profile</button>}
            {!h.verification.divorceVerified && <button onClick={() => h.setDashTab('profile')} style={{ background: '#fff', color: 'var(--warn-text)', border: '1px solid var(--warn-line)', borderRadius: 999, padding: '9px 18px', fontSize: 14, fontWeight: 600, cursor: 'pointer' }}>Get verified</button>}
          </div>
        </div>
      )}
      <FilterBar
        draft={draft}
        setDraft={setDraft}
        dirty={dirty}
        onSearch={() => {
          setApplied(draft);
          setShown(PAGE);
        }}
        onOpenAi={() => setAiOpen((v) => !v)}
        aiOpen={aiOpen}
        detected={detected}
        locating={locating}
        pool={h.pool}
        locError={locError}
        onUseCurrentLocation={useCurrentLocation}
      />

      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, marginBottom: 12, flexWrap: 'wrap' }}>
        <h2 style={{ fontSize: 20, fontWeight: 700, margin: 0 }}>
          {results.length.toLocaleString()} {results.length === 1 ? 'member' : 'members'}
          {applied.originLabel && applied.radius > 0 && results.every((x) => x.miles !== undefined) ? ` within ${applied.radius} mi of ${applied.originLabel.split(',')[0]}` : ''}
        </h2>
        {dirty && <span style={{ fontSize: 14, color: 'var(--brand-dark)', fontWeight: 600 }}>You changed a filter. Press Search to update.</span>}
      </div>

      {h.photosBlurred && h.pool.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', background: 'var(--good-bg)', border: '1px solid var(--good-line)', borderRadius: 14, padding: '12px 16px', marginBottom: 14 }}>
          <Ic name="visibility_off" size={20} color="var(--good-text)" />
          <p style={{ margin: 0, fontSize: 14, color: 'var(--good-text)', lineHeight: 1.5, flex: 1, minWidth: 220 }}>
            Everyone in Discover has confirmed a divorce or separation. Confirm yours to see photos clearly and like people.
          </p>
          <button onClick={() => h.setDashTab('profile')} style={{ background: 'var(--good-text)', color: '#fff', border: 'none', borderRadius: 999, padding: '9px 18px', fontSize: 14, fontWeight: 600, cursor: 'pointer' }}>
            Verify
          </button>
        </div>
      )}

      {h.poolState === 'idle' && h.pool.length === 0 ? (
        // Not verified yet, so there is nothing to load: the feed only returns
        // members to a verified account. Say what unlocks it instead of showing
        // an empty grid that looks like a dead product.
        <div style={{ background: '#fff', border: '1.5px dashed var(--line-strong)', borderRadius: 16, padding: '48px 24px', textAlign: 'center' }}>
          <Ic name="person" size={40} color="var(--line-strong)" />
          <p style={{ color: 'var(--ink-soft)', fontSize: 16, fontWeight: 600, margin: '12px 0 6px' }}>Sign in to browse</p>
          <p style={{ color: 'var(--text-quiet)', fontSize: 14, margin: '0 auto', lineHeight: 1.6, maxWidth: 420 }}>
            Discover shows verified members once you're signed in.
          </p>
        </div>
      ) : h.poolState === 'loading' && h.pool.length === 0 ? (
        <div style={{ background: '#fff', border: '1.5px dashed var(--line-strong)', borderRadius: 16, padding: '48px 24px', textAlign: 'center', color: 'var(--text-quiet)', fontSize: 14 }}>
          Finding members…
        </div>
      ) : h.poolState === 'error' ? (
        // A failed read is not an empty city, and saying "nobody here yet" when
        // the request simply failed would be a lie the member can't check.
        <div style={{ background: '#fff', border: '1.5px dashed var(--line-strong)', borderRadius: 16, padding: '48px 24px', textAlign: 'center' }}>
          <Ic name="cloud_off" size={40} color="var(--line-strong)" />
          <p style={{ color: 'var(--ink-soft)', fontSize: 16, fontWeight: 600, margin: '12px 0 6px' }}>We couldn't load members</p>
          <p style={{ color: 'var(--text-quiet)', fontSize: 14, margin: 0, lineHeight: 1.6 }}>This one's on us. Please try again in a moment.</p>
          <button onClick={h.reloadPool} className="hvb-cream" style={{ background: '#fff', border: '1px solid var(--line-strong)', borderRadius: 999, padding: '10px 20px', fontSize: 14, fontWeight: 600, color: 'var(--ink-soft)', cursor: 'pointer', marginTop: 18 }}>
            Try again
          </button>
        </div>
      ) : h.pool.length === 0 ? (
        // Pre-launch in this metro. Say so plainly rather than dressing an
        // empty city up as a filtering problem — and point at the thing that
        // actually helps, which is more people arriving.
        <div style={{ background: '#fff', border: '1.5px dashed var(--line-strong)', borderRadius: 16, padding: '48px 24px', textAlign: 'center' }}>
          <Ic name="groups" size={40} color="var(--line-strong)" />
          <p style={{ color: 'var(--ink-soft)', fontSize: 16, fontWeight: 600, margin: '12px 0 6px' }}>
            {metroBySlug(h.journey.metro)?.short ?? 'Your city'} is just getting started
          </p>
          <p style={{ color: 'var(--text-quiet)', fontSize: 14, margin: '0 auto', lineHeight: 1.6, maxWidth: 420 }}>
            There's nobody to show you yet, and we'd rather say so. The community is open now, and people will appear
            here as they join.
          </p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 18, flexWrap: 'wrap' }}>
            {h.communityOn && (
              <button onClick={() => h.setDashTab('community')} className="hvb-rosedeep" style={{ background: 'var(--brand)', color: '#fff', border: 'none', borderRadius: 999, padding: '10px 20px', fontSize: 14, fontWeight: 600, cursor: 'pointer' }}>
                Go to the community
              </button>
            )}
            <button onClick={h.invite} className="hvb-cream" style={{ background: '#fff', border: '1px solid var(--line-strong)', borderRadius: 999, padding: '10px 20px', fontSize: 14, fontWeight: 600, color: 'var(--ink-soft)', cursor: 'pointer' }}>
              Invite someone
            </button>
          </div>
        </div>
      ) : results.length === 0 ? (
        <div style={{ background: '#fff', border: '1.5px dashed var(--line-strong)', borderRadius: 16, padding: '48px 24px', textAlign: 'center' }}>
          <Ic name="search_off" size={40} color="var(--line-strong)" />
          <p style={{ color: 'var(--ink-soft)', fontSize: 16, fontWeight: 600, margin: '12px 0 4px' }}>Nobody fits all of those filters</p>
          <p style={{ color: 'var(--text-quiet)', fontSize: 14, margin: 0, lineHeight: 1.5 }}>
            {relax ? `Widening ${relax.label} would show ${relax.count.toLocaleString()} ${relax.count === 1 ? 'person' : 'people'}.` : 'Try removing one or two.'}
          </p>
        </div>
      ) : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(232px,1fr))', gap: 16 }}>
            {visible.map(({ profile, miles }) => (
              <GridCard key={profile.id} h={h} p={profile} miles={miles} />
            ))}
          </div>
          {shown < results.length && (
            <div style={{ textAlign: 'center', padding: '22px 0 4px' }}>
              <button onClick={() => setShown((n) => n + PAGE)} className="hvb-cream" style={{ background: '#fff', border: '1px solid var(--line-strong)', borderRadius: 999, padding: '11px 26px', fontSize: 14, fontWeight: 700, cursor: 'pointer', color: 'var(--ink)' }}>
                Show more · {visible.length} of {results.length.toLocaleString()}
              </button>
            </div>
          )}
        </>
      )}

      {aiOpen && <AiSearchSheet h={h} onClose={() => setAiOpen(false)} onFilters={applyFromAi} />}
    </div>
  );
}

function IntroCard({ h, intro }: { h: H; intro: Intro }) {
  const p = intro.profile;
  const liked = h.liked.includes(p.id);
  const matched = h.matched.includes(p.id);
  return (
    <div
      style={{
        flex: '0 0 232px',
        scrollSnapAlign: 'start',
        background: '#fff',
        borderRadius: 14,
        border: '1px solid var(--line)',
        overflow: 'hidden',
        boxShadow: '0 4px 14px -8px rgba(33,29,26,0.18)'
      }}
    >
      <div style={{ position: 'relative' }}>
        <img src={p.image} alt={h.photosBlurred ? `${p.name} — photo hidden until you verify` : p.name} style={{ width: '100%', height: 150, objectFit: 'cover', display: 'block', ...blurStyle(h.photosBlurred) }} />
        <button
          onClick={() => h.doLike(p.id)}
          aria-label={liked ? `Unlike ${p.name}` : `Like ${p.name}`}
          style={{
            position: 'absolute',
            top: 8,
            right: 8,
            width: 32,
            height: 32,
            borderRadius: '50%',
            border: 'none',
            cursor: 'pointer',
            background: 'rgba(255,255,255,0.92)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}
        >
          <Ic name="favorite" fill={liked} size={17} color={liked ? 'var(--brand)' : 'var(--text)'} />
        </button>
        <span
          style={{
            position: 'absolute',
            bottom: 8,
            left: 8,
            background: 'rgba(33,29,26,0.82)',
            color: '#fff',
            fontSize: 14,
            fontWeight: 700,
            padding: '3px 8px',
            borderRadius: 999
          }}
        >
          {intro.pct}
        </span>
      </div>
      <div style={{ padding: '10px 12px 12px' }}>
        {/* Name + age is the headline, the way price leads a listing card. */}
        <div style={{ fontSize: 17, fontWeight: 700, lineHeight: 1.2 }}>
          {p.name}{p.age ? `, ${p.age}` : ''}
          {/* Sample profiles must never be mistaken for vetted members, and
              a real member here is verified by definition — the chip says which. */}
          <TrustChip verified={p.divorceVerified} demo={p.demo} size={11} />
        </div>
        <div style={{ fontSize: 14, color: 'var(--text)', margin: '4px 0 0', display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          <span>{[kidsLabel(p), p.interests.slice(0, 2).join(', ')].filter(Boolean).join(' · ')}</span>
        </div>
        <div style={{ fontSize: 14, color: 'var(--text-quiet)', marginTop: 3 }}>{p.location}</div>
        <div style={{ fontSize: 14, color: 'var(--text-quiet)', marginTop: 6, lineHeight: 1.4, minHeight: 30 }}>{intro.reason}</div>
        <button
          onClick={() => h.openDetail(p.id)}
          className="hvb-cream"
          style={{
            marginTop: 8,
            width: '100%',
            background: matched ? 'var(--brand-100)' : '#fff',
            border: '1px solid var(--line-strong)',
            borderRadius: 999,
            padding: '7px 0',
            fontSize: 14,
            fontWeight: 600,
            color: matched ? 'var(--brand-dark)' : 'var(--ink-soft)',
            cursor: 'pointer'
          }}
        >
          {matched ? 'Matched — view' : 'View profile'}
        </button>
      </div>
    </div>
  );
}

/** Horizontally scrolling result row, with a chevron once it overflows. */
function IntroRow({ h, intros }: { h: H; intros: Intro[] }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const scroll = () => ref.current?.scrollBy({ left: 250, behavior: 'smooth' });
  return (
    <div style={{ position: 'relative', margin: '10px 0 2px' }}>
      <div
        ref={ref}
        style={{ display: 'flex', gap: 12, overflowX: 'auto', scrollSnapType: 'x mandatory', paddingBottom: 6, scrollbarWidth: 'thin' }}
      >
        {intros.map((intro) => (
          <IntroCard key={intro.profile.id} h={h} intro={intro} />
        ))}
      </div>
      {intros.length > 2 && (
        <button
          onClick={scroll}
          aria-label="More introductions"
          style={{
            position: 'absolute',
            top: 75,
            right: -6,
            width: 30,
            height: 30,
            borderRadius: '50%',
            border: '1px solid var(--line)',
            background: '#fff',
            cursor: 'pointer',
            boxShadow: '0 2px 8px rgba(33,29,26,0.16)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}
        >
          <Ic name="chevron_right" size={19} color="var(--ink-soft)" />
        </button>
      )}
    </div>
  );
}

/** The matchmaker conversation: message list, inline results, composer. Shared by
 *  the Matchmaker tab and the Discover AI Search sheet so they behave identically. */
function MatchmakerConversation({ h, scrollId = 'aiScroll' }: { h: H; scrollId?: string }) {
  return (
    <>
      <div id={scrollId} style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 18, padding: '12px 12px 8px' }}>
        {h.aiMsgs.map((m, i) => {
          const me = m.from === 'me';
          return (
            <div key={i}>
              <div style={{ display: 'flex', gap: 10, flexDirection: me ? 'row-reverse' : 'row', alignItems: 'flex-start' }}>
                {!me && (
                  <div style={{ width: 30, height: 30, borderRadius: '50%', background: 'var(--ink)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginTop: 2 }}>
                    <Ic name="forum" size={16} color="#fff" />
                  </div>
                )}
                <div style={{ maxWidth: me ? '82%' : '100%', flex: me ? '0 1 auto' : 1, minWidth: 0 }}>
                  {!me && <div style={{ fontSize: 14, color: 'var(--text-quiet)', fontWeight: 600, marginBottom: 4 }}>Your matchmaker</div>}
                  <div
                    style={{
                      display: 'inline-block',
                      padding: '11px 15px',
                      fontSize: 15,
                      lineHeight: 1.55,
                      background: me ? 'var(--brand)' : 'var(--sand)',
                      color: me ? '#fff' : 'var(--ink)',
                      borderRadius: me ? '16px 16px 4px 16px' : '4px 16px 16px 16px'
                    }}
                  >
                    {m.text}
                  </div>

                  {!me && m.filters && m.filters.length > 0 && (
                    <div style={{ fontSize: 14, color: 'var(--text)', margin: '9px 0 0', lineHeight: 1.5 }}>
                      {typeof m.total === 'number' && (
                        <strong style={{ fontWeight: 700 }}>
                          {m.total} {m.total === 1 ? 'member' : 'members'}
                        </strong>
                      )}{' '}
                      matched on{' '}
                      {m.filters.map((f, k) => (
                        <span key={k} style={{ display: 'inline-block', background: '#F5F5F4', border: '1px solid var(--line)', borderRadius: 999, padding: '2px 9px', margin: '3px 4px 0 0', fontSize: 14 }}>
                          {f}
                        </span>
                      ))}
                    </div>
                  )}

                  {!me && m.intros && m.intros.length > 0 && <IntroRow h={h} intros={m.intros} />}
                  {!me && m.intros && m.intros.length === 0 && (
                    <div style={{ margin: '10px 0 0', background: 'var(--warn-bg)', border: '1px solid var(--warn-line)', borderRadius: 12, padding: '11px 14px', fontSize: 14, color: 'var(--warn-text)', lineHeight: 1.5 }}>
                      Nobody fits all of that right now. We could try a wider age range or a longer drive. Want me to?
                    </div>
                  )}

                  {m.at && <div style={{ fontSize: 14, color: 'var(--text-quiet)', marginTop: 6, textAlign: me ? 'right' : 'left' }}>{m.at}</div>}
                </div>
              </div>
            </div>
          );
        })}

        {h.aiTyping && (
          <div style={{ display: 'flex', gap: 10 }}>
            <div style={{ width: 30, height: 30, background: 'var(--ink)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <Ic name="forum" size={16} color="#fff" />
            </div>
            <div style={{ background: 'var(--sand)', padding: 13, borderRadius: 14, borderTopLeftRadius: 4, display: 'flex', gap: 5, alignItems: 'center' }}>
              <span style={{ width: 7, height: 7, borderRadius: '50%', background: 'var(--faint)', animation: 'blink 1.2s infinite' }} />
              <span style={{ width: 7, height: 7, borderRadius: '50%', background: 'var(--faint)', animation: 'blink 1.2s .2s infinite' }} />
              <span style={{ width: 7, height: 7, borderRadius: '50%', background: 'var(--faint)', animation: 'blink 1.2s .4s infinite' }} />
            </div>
          </div>
        )}
      </div>

      <div style={{ padding: 12, borderTop: '1px solid var(--line)', display: 'flex', gap: 8, background: 'var(--cream)' }}>
        <input
          type="text"
          placeholder="What are you hoping for?"
          value={h.aiDraft}
          onChange={(e) => h.setAiDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') h.sendAi();
          }}
          className="fc-rose"
          style={{ flex: 1, minWidth: 0, background: '#fff', border: '1px solid var(--line-strong)', borderRadius: 999, padding: '11px 18px', fontSize: 15, outline: 'none' }}
        />
        <button onClick={h.sendAi} className="hvb-rosedeep" aria-label="Send" style={{ background: 'var(--brand)', color: '#fff', border: 'none', width: 44, height: 44, borderRadius: '50%', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <Ic name="send" size={20} />
        </button>
      </div>
    </>
  );
}

function MatchmakerTab({ h }: { h: H }) {
  return (
    <div style={{ maxWidth: 720, margin: '0 auto', display: 'flex', flexDirection: 'column', height: 'calc(var(--app-h) - 190px)', minHeight: 520 }}>
      <p style={{ fontSize: 14, color: 'var(--text-quiet)', lineHeight: 1.5, margin: '0 0 8px', textAlign: 'center' }}>
        Your matchmaker is AI, not a person. When you give an age range, a city or who you'd like to meet, we stick to it.
      </p>
      <MatchmakerConversation h={h} />
    </div>
  );
}

function MatchesTab({ h }: { h: H }) {
  // Real matches come from h.matchedProfiles; demo ones are still in the pool.
  // A matched member is never in the discover feed, so the pool alone is blind.
  const matchList = [...h.matchedProfiles, ...h.pool.filter((p) => p.demo && h.matched.includes(p.id))];
  return (
    <>
    {/* People who liked you sit above your matches: it is the same screen's
        question — who is interested — and the one that converts. */}
    <LikesInbox h={h} />
    <div style={{ background: '#fff', border: '1px solid var(--line)', borderRadius: 18 }}>
      <div style={{ padding: '24px 24px 0' }}>
        <h2 style={{ fontFamily: serif, fontSize: 22, fontWeight: 600, margin: 0 }}>Your matches ({matchList.length})</h2>
      </div>
      <div style={{ padding: 24 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(270px,100%),1fr))', gap: 20 }}>
          {matchList.length === 0 && <p style={{ margin: 0, color: 'var(--text-quiet)', fontSize: 15, lineHeight: 1.6 }}>No matches yet. When you and another member like each other, they'll show up here.</p>}
          {matchList.map((mt) => (
            <div key={mt.id} {...pressable(() => h.openChat(mt.id))} className="hv-matchcard" style={{ border: '1px solid var(--line)', borderRadius: 14, padding: 16, cursor: 'pointer', transition: 'all .2s' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <img src={mt.image} alt={mt.name} style={{ width: 60, height: 60, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
                    {mt.name}{mt.age ? `, ${mt.age}` : ''} <TrustChip verified={mt.divorceVerified} demo={mt.demo} size={11} />
                  </h3>
                  <p style={{ fontSize: 14, color: 'var(--text-quiet)', margin: '2px 0 8px' }}>{mt.location}</p>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, background: 'var(--brand-50)', color: 'var(--brand-dark)', fontSize: 14, fontWeight: 600, padding: '3px 10px', borderRadius: 999 }}>
                    <Ic name="favorite" fill size={12} />
                    You both said yes
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
    </>
  );
}

function MessagesTab({ h }: { h: H }) {
  const msgList = [...h.matchedProfiles, ...h.pool.filter((p) => p.demo && h.matched.includes(p.id))].map((p) => {
    const msgs = h.convos[p.id] || [];
    const lastM = msgs[msgs.length - 1];
    // Real conversations come from the server; convos only holds opened ones.
    const meta = h.matchMeta[p.id];
    if (meta) {
      return { ...p, last: meta.last ? `${meta.mine ? 'You: ' : ''}${meta.last}` : 'Say hello', time: meta.at ? new Date(meta.at).toLocaleDateString([], { month: 'short', day: 'numeric' }) : '', unread: meta.unread };
    }
    return { ...p, last: lastM ? lastM.text : 'Say hello', time: lastM ? lastM.time : '', unread: 0 };
  });
  return (
    <div style={{ background: '#fff', border: '1px solid var(--line)', borderRadius: 18 }}>
      <div style={{ padding: '24px 24px 0' }}>
        <h2 style={{ fontFamily: serif, fontSize: 22, fontWeight: 600, margin: 0 }}>Messages</h2>
      </div>
      <div style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 12 }}>
        {msgList.length === 0 && <p style={{ margin: 0, color: 'var(--text-quiet)', fontSize: 15, lineHeight: 1.6 }}>No messages yet. Once you match with someone, you can write to them here.</p>}
        {msgList.map((mg) => (
          <div key={mg.id} {...pressable(() => h.openChat(mg.id))} className="hvb-cream" style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '14px 16px', border: '1px solid var(--line)', borderRadius: 14, cursor: 'pointer', transition: 'background .15s' }}>
            <img src={mg.image} alt={mg.name} style={{ width: 48, height: 48, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '2px 6px' }}>
                {mg.name} <TrustChip verified={mg.divorceVerified} demo={mg.demo} size={11} />
              </h3>
              <p style={{ fontSize: 14, color: 'var(--text)', margin: '2px 0 0', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontWeight: mg.unread ? 700 : 400 }}>{mg.last}</p>
            </div>
            <div style={{ fontSize: 14, color: 'var(--text-quiet)', whiteSpace: 'nowrap', textAlign: 'right' }}>{mg.time}{mg.unread > 0 && <span style={{ display: 'block', marginTop: 4, color: 'var(--brand-dark)', fontWeight: 700 }}>{mg.unread} new</span>}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

const SUBCARD: React.CSSProperties = { background: '#fff', border: '1px solid var(--line)', borderRadius: 18, padding: 24 };

/**
 * Stage is changeable at any time and in both directions. Someone who opened up
 * to dating and found it was too soon needs to be able to step back without
 * deleting their account — that is the whole point of treating divorce as a
 * passage rather than a checkbox.
 */
function StageCard({ h }: { h: H }) {
  const [open, setOpen] = useState(false);
  const current = stageMeta(h.journey.stage);
  return (
    <div style={SUBCARD}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Ic name={current?.icon ?? 'schedule'} fill size={22} color="var(--brand)" />
          <div>
            <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>{current?.label ?? 'Where you are'}</h3>
            <p style={{ color: 'var(--text-quiet)', fontSize: 14, margin: '2px 0 0' }}>{current?.blurb ?? 'Tell us where you are and we’ll shape the app around it.'}</p>
          </div>
        </div>
        <button onClick={() => setOpen((o) => !o)} className="hvb-cream" style={{ background: '#fff', border: '1px solid var(--line-strong)', borderRadius: 999, padding: '8px 16px', fontSize: 14, fontWeight: 600, color: 'var(--ink-soft)', cursor: 'pointer' }}>
          {open ? 'Cancel' : 'Change'}
        </button>
      </div>
      {open && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 16 }}>
          {STAGES.map((s) => {
            const on = h.journey.stage === s.value;
            return (
              <button
                key={s.value}
                onClick={() => {
                  h.setStage(s.value);
                  setOpen(false);
                }}
                style={{ display: 'flex', alignItems: 'flex-start', gap: 12, textAlign: 'left', padding: '13px 15px', borderRadius: 12, cursor: 'pointer', fontSize: 14, background: on ? 'var(--brand-50)' : '#fff', border: on ? '2px solid var(--brand)' : '2px solid var(--line)', color: on ? 'var(--brand-dark)' : 'var(--ink-soft)' }}
              >
                <Ic name={s.icon} fill size={19} style={{ marginTop: 1, flexShrink: 0 }} />
                <span>
                  <strong>{s.label}</strong>
                  <span style={{ display: 'block', fontSize: 14, color: 'var(--text-quiet)', fontWeight: 400, marginTop: 2, lineHeight: 1.45 }}>{s.blurb}</span>
                </span>
              </button>
            );
          })}
          <p style={{ fontSize: 14, color: 'var(--text-quiet)', margin: '4px 0 0', lineHeight: 1.5 }}>
            Going back a step turns dating off and hides you from Discover. Nothing is deleted.
          </p>
        </div>
      )}
    </div>
  );
}

/** The co-parenting facts other members can filter on. Every field is optional. */
function CoParentingCard({ h }: { h: H }) {
  const c = h.journey.coParenting;
  const update = (patch: Partial<CoParenting>) => h.saveCoParenting({ ...c, ...patch });
  const hasKids = c.custodySchedule !== undefined && c.custodySchedule !== 'none';
  return (
    <div style={SUBCARD}>
      <h3 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 4px' }}>Co-parenting</h3>
      <p style={{ color: 'var(--text-quiet)', fontSize: 14, margin: '0 0 16px', lineHeight: 1.5 }}>
        Kids and schedules shape a lot of plans. Share what you're comfortable with, so people whose lives fit yours can find you.
      </p>
      <div style={FIELD_LABEL}>My children are with me</div>
      <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', marginBottom: 16 }}>
        {CUSTODY_OPTIONS.map((o) => (
          <button key={o.value} onClick={() => update({ custodySchedule: o.value, kidsAtHome: o.value !== 'none' })} style={CHIP(c.custodySchedule === o.value)}>
            {o.label}
          </button>
        ))}
      </div>
      {hasKids && (
        <>
          <div style={FIELD_LABEL}>Their ages</div>
          <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', marginBottom: 16 }}>
            {KIDS_AGE_BANDS.map((b) => {
              const on = (c.kidsAgeBands ?? []).includes(b.value);
              return (
                <button
                  key={b.value}
                  onClick={() => update({ kidsAgeBands: on ? (c.kidsAgeBands ?? []).filter((x) => x !== b.value) : [...(c.kidsAgeBands ?? []), b.value] })}
                  style={CHIP(on)}
                >
                  {b.label}
                </button>
              );
            })}
          </div>
        </>
      )}
      <div style={FIELD_LABEL}>More children</div>
      <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
        {WANTS_MORE_OPTIONS.map((o) => (
          <button key={o.value} onClick={() => update({ wantsMoreKids: o.value })} style={CHIP(c.wantsMoreKids === o.value)}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function Switch({ label, note, on, onClick, divided }: { label: string; note: string; on: boolean; onClick: () => void; divided?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={onClick}
      style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, background: 'none', border: 'none', borderTop: divided ? '1px solid var(--line)' : 'none', padding: '14px 0', cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit', color: 'var(--ink)' }}
    >
      <span>
        <span style={{ display: 'block', fontSize: 16, fontWeight: 600 }}>{label}</span>
        <span style={{ display: 'block', fontSize: 14, color: 'var(--text)', marginTop: 2, lineHeight: 1.45 }}>{note}</span>
      </span>
      <span aria-hidden="true" style={{ flexShrink: 0, width: 50, height: 30, borderRadius: 999, background: on ? 'var(--good)' : 'var(--faint)', position: 'relative', transition: 'background .18s ease' }}>
        <span style={{ position: 'absolute', top: 3, left: on ? 23 : 3, width: 24, height: 24, borderRadius: '50%', background: '#fff', boxShadow: '0 1px 3px rgba(0,0,0,.25)', transition: 'left .18s ease' }} />
      </span>
    </button>
  );
}

function VisibilitySwitches({ h }: { h: H }) {
  return (
    <div style={{ border: '1px solid var(--line)', borderRadius: 16, padding: '4px 20px' }}>
      {/* Only offered once the stage says dating is on the table. */}
      {h.datingAvailable && <Switch label="Dating" on={h.datingOn} onClick={h.toggleDating} note={h.datingOn ? 'Members can find you in Discover.' : "You're hidden from Discover."} />}
      <Switch
        label="Community"
        divided={h.datingAvailable}
        on={h.communityOn}
        onClick={h.toggleCommunity}
        note={h.communityOn ? 'Members can open your profile from your posts.' : "Community is hidden, and members can’t open your community profile. Posts you’ve already made stay up."}
      />
    </div>
  );
}

function ProfileTab({ h }: { h: H }) {
  return (
    <div style={{ background: '#fff', border: '1px solid var(--line)', borderRadius: 18 }}>
      <div style={{ padding: '24px 24px 0' }}>
        <h2 style={{ fontFamily: serif, fontSize: 22, fontWeight: 600, margin: 0 }}>Your profile</h2>
      </div>
      <div style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 24 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'clamp(14px, 4vw, 24px)' }}>
          <img src={h.myPhoto?.url ?? generatedAvatarDataUri(h.user?.id || h.userName, h.userInitial)} alt="" style={{ width: 92, height: 92, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }} />
          <div style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
            <h3 style={{ fontSize: 24, fontWeight: 700, margin: 0, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
              {h.userName}{' '}
              {h.verification.divorceVerified ? (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, background: 'var(--good-bg)', border: '1px solid var(--good-line)', color: 'var(--good-text)', fontSize: 14, fontWeight: 700, padding: '3px 10px', borderRadius: 999 }}>
                  <Ic name="verified" fill size={13} />
                  {h.verification.divorceStatus === 'legally_separated' ? 'Verified separated' : 'Verified divorced'}
                </span>
              ) : (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, background: '#F5F5F4', border: '1px solid #E7E5E4', color: 'var(--text-quiet)', fontSize: 14, fontWeight: 700, padding: '3px 10px', borderRadius: 999 }}>
                  Not verified
                </span>
              )}
            </h3>
            <p style={{ color: 'var(--text-quiet)', margin: '4px 0 10px', fontSize: 14 }}>
              {h.userEmail}
              {metroBySlug(h.journey.metro) ? ` · ${metroBySlug(h.journey.metro)!.short} group` : ''}
            </p>
            <div style={{ display: 'flex', gap: 10 }}>
              <button onClick={h.openEditProfile} className="hvb-cream" style={{ whiteSpace: 'nowrap', background: '#fff', border: '1px solid var(--line-strong)', borderRadius: 999, padding: '8px 16px', fontSize: 14, fontWeight: 600, color: 'var(--ink)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 7 }}>
                <Ic name="settings" size={15} />
                Edit profile
              </button>
            </div>
          </div>
        </div>
        <VisibilitySwitches h={h} />
        <StageCard h={h} />
        {/* Dating vanishing with no explanation reads as a bug. Stage already
            has its own card explaining itself; location does not, so say it. */}
        {h.datingBlockedBy === 'location' && (
          <div style={{ background: '#fff', border: '1px solid var(--line)', borderRadius: 16, padding: '18px 20px' }}>
            <h4 style={{ fontSize: 15, fontWeight: 700, margin: '0 0 6px' }}>Dating isn't open in your area yet</h4>
            <p style={{ color: 'var(--text)', fontSize: 14, lineHeight: 1.6, margin: 0 }}>
              We open dating city by city, once there are enough people nearby to meet. It's open in {metroListSentence()} so far, and you're on the list
              for yours. The community is open everywhere.
            </p>
          </div>
        )}
        <DivorceVerification h={h} />
        {h.datingAvailable && <CoParentingCard h={h} />}
        <div>
          <h4 style={{ fontSize: 15, fontWeight: 700, margin: '0 0 8px' }}>My intro</h4>
          <p style={{ color: 'var(--ink-soft)', margin: 0, fontSize: 15, lineHeight: 1.65, maxWidth: 640 }}>
            {h.userProfile.intro || 'Nothing here yet. Tap Edit profile to write a few lines, or ask the matchmaker to help.'}
          </p>
          <p style={{ color: 'var(--text-quiet)', margin: '8px 0 0', fontSize: 14 }}>You can edit this, or ask the matchmaker to.</p>
        </div>
        {(h.userProfile.age || h.userProfile.city || h.userProfile.kids) && (
          <div>
            <h4 style={{ fontSize: 15, fontWeight: 700, margin: '0 0 8px' }}>My details</h4>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {h.userProfile.age && <span style={{ background: 'var(--sand)', color: 'var(--ink-soft)', fontSize: 14, fontWeight: 600, padding: '6px 14px', borderRadius: 999 }}>Age {h.userProfile.age}</span>}
              {h.userProfile.city && <span style={{ background: 'var(--sand)', color: 'var(--ink-soft)', fontSize: 14, fontWeight: 600, padding: '6px 14px', borderRadius: 999 }}>{h.userProfile.city}</span>}
              {h.userProfile.kids && <span style={{ background: 'var(--sand)', color: 'var(--ink-soft)', fontSize: 14, fontWeight: 600, padding: '6px 14px', borderRadius: 999 }}>{h.userProfile.kids === 'No kids' ? 'No kids' : `Kids: ${h.userProfile.kids}`}</span>}
            </div>
          </div>
        )}
        <div>
          <h4 style={{ fontSize: 15, fontWeight: 700, margin: '0 0 8px' }}>My interests</h4>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {(h.userProfile.interests.length ? h.userProfile.interests : ['Tell the matchmaker what you enjoy']).map((i) => (
              <span key={i} style={{ background: 'var(--sand)', color: 'var(--ink-soft)', fontSize: 14, fontWeight: 600, padding: '6px 14px', borderRadius: 999 }}>
                {i}
              </span>
            ))}
          </div>
        </div>
        {(h.userProfile.seeking || h.userProfile.prefLocal || h.userProfile.prefSameAge || h.userProfile.prefKidsOk) && (
          <div>
            <h4 style={{ fontSize: 15, fontWeight: 700, margin: '0 0 8px' }}>Looking for</h4>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {h.userProfile.seeking && (
                <span style={{ background: 'var(--brand-dark)', color: '#fff', fontSize: 14, fontWeight: 600, padding: '6px 14px', borderRadius: 999 }}>
                  {h.userProfile.seeking === 'anyone' ? 'Anyone' : h.userProfile.seeking === 'women' ? 'Women' : 'Men'}
                </span>
              )}
              {h.userProfile.prefLocal && <span style={{ background: 'var(--brand-50)', color: 'var(--brand-dark)', fontSize: 14, fontWeight: 600, padding: '6px 14px', borderRadius: 999 }}>Someone local</span>}
              {h.userProfile.prefSameAge && <span style={{ background: 'var(--brand-50)', color: 'var(--brand-dark)', fontSize: 14, fontWeight: 600, padding: '6px 14px', borderRadius: 999 }}>Around the same age</span>}
              {h.userProfile.prefKidsOk && <span style={{ background: 'var(--brand-50)', color: 'var(--brand-dark)', fontSize: 14, fontWeight: 600, padding: '6px 14px', borderRadius: 999 }}>With or without kids</span>}
            </div>
          </div>
        )}
        <EmailAlerts />
        <DeleteAccount h={h} />
      </div>
    </div>
  );
}
