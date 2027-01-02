import { useEffect, useState } from 'react';
import { EVENTS, GROUPS, HERO_SLIDES } from './data';
import type { H } from './HaplyApp';
import { metroListSentence } from './launchMarkets';
import { SUPPORT_EMAIL } from './legalContent';
import { Ic, Logo, serif, usePrefersReducedMotion, pressable, brand } from './ui';

const container: React.CSSProperties = { maxWidth: 1200, margin: '0 auto', padding: '0 clamp(16px,4vw,32px)' };
const eyebrow: React.CSSProperties = { fontSize: 14, fontWeight: 700, color: 'var(--brand-dark)', textTransform: 'uppercase', letterSpacing: '.08em', marginBottom: 12 };
const h2: React.CSSProperties = { fontFamily: serif, fontSize: 'clamp(30px,4.5vw,42px)', fontWeight: 600, margin: '0 0 14px', lineHeight: 1.15 };

export function Landing({ h }: { h: H }) {
  return (
    <div>
      {/* utility strip */}
      <div role="region" aria-label="About Freshly" style={{ background: 'var(--ink)', color: '#E7E0DA', padding: '9px 32px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 24, fontSize: 14 }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <Ic name="verified" fill size={15} color="#4ade80" />
          Divorced or separated
        </span>
        <span style={{ opacity: 0.4 }}>•</span>
        <span>21+ only</span>
        <span data-xs-hide="2" style={{ opacity: 0.4 }}>•</span>
        <span data-xs-hide="2">Free to join</span>
      </div>

      {/* sticky nav */}
      <header style={{ background: 'var(--cream)', borderBottom: '1px solid var(--line)', position: 'sticky', top: 0, zIndex: 50 }}>
        <div style={{ ...container, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0 12px', minHeight: 68 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Logo size={30} color="var(--brand)" />
            <div>
              <p style={{ fontFamily: brand, letterSpacing: '-0.02em', fontSize: 22, fontWeight: 600, margin: 0, lineHeight: 1.1 }}>freshly</p>
              <p data-xs-hide="2" style={{ fontSize: 14, color: 'var(--text-quiet)', margin: 0, letterSpacing: '.02em' }}>Divorced. Not done.</p>
            </div>
          </div>
          <nav style={{ display: 'flex', alignItems: 'center', gap: 28 }} data-rs-hide="1">
            {(
              [
                ['Community', 'community-anchor'],
                ['City groups', 'groups-anchor'],
                ['Trust & privacy', 'trust-anchor'],
                ['Dating', 'dating-anchor']
              ] as const
            ).map(([label, anchor]) => (
              <button key={anchor} onClick={() => h.scrollAnchor(anchor)} className="hvc-rose" style={{ background: 'none', border: 'none', fontSize: 15, color: 'var(--ink-soft)', cursor: 'pointer', padding: '4px 0' }}>
                {label}
              </button>
            ))}
          </nav>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <button onClick={h.openLogin} className="hvb-sand" style={{ background: 'none', border: 'none', borderRadius: 8, padding: '8px clamp(6px,2vw,16px)', whiteSpace: 'nowrap', fontSize: 15, fontWeight: 500, color: 'var(--ink)', cursor: 'pointer' }}>
              Log in
            </button>
            <button onClick={h.goGetStarted} className="hvb-rosedeep" style={{ background: 'var(--brand)', color: '#fff', border: 'none', borderRadius: 999, padding: '10px clamp(16px,4vw,22px)', whiteSpace: 'nowrap', fontSize: 15, fontWeight: 600, cursor: 'pointer' }}>
              Join free
            </button>
          </div>
        </div>
      </header>

      <main>
      {/* hero */}
      <section style={{ padding: '72px 0 64px', background: 'var(--cream)' }}>
        <div style={{ ...container, display: 'grid', gridTemplateColumns: '1.05fr 1fr', gap: 56, alignItems: 'center' }} data-rs="1">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: 'var(--good-bg)', border: '1px solid var(--good-line)', color: 'var(--good-text)', padding: '7px 14px', borderRadius: 999, alignSelf: 'flex-start', fontSize: 14, fontWeight: 600 }}>
              <Ic name="verified" fill size={15} />
              Community first. Dating when you're ready.
            </div>
            <h1 style={{ fontFamily: serif, fontSize: 'clamp(38px,7vw,62px)', fontWeight: 600, lineHeight: 1.05, margin: 0, letterSpacing: '-0.01em' }}>
              Divorced.
              <br />
              Not done.
            </h1>
            {/* The community leads, because it is the part that works today.
                A community is useful at ten members; dating needs hundreds in
                one city, and promising it first to someone whose city is empty
                is how a first visit becomes a last one. Verification comes
                second — still the one concrete, checkable claim in a category
                where nobody believes anything, and still worded inside the
                limits set in the Terms: a reviewed document, nothing more. */}
            <p style={{ fontSize: 18, color: 'var(--text)', lineHeight: 1.65, margin: 0, maxWidth: 520 }}>
              Talk with people who know the quiet Saturdays, the two-house holidays and the paperwork. Come for the company. Date when you're ready, or don't.
              You're welcome <strong style={{ color: 'var(--ink)' }}>either way</strong>.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
              <button onClick={h.goGetStarted} className="hvb-rosedeep" style={{ background: 'var(--brand)', color: '#fff', border: 'none', borderRadius: 999, padding: '15px 32px', fontSize: 17, fontWeight: 600, cursor: 'pointer', boxShadow: '0 8px 24px rgba(57,132,70,0.25)' }}>
                Join free
              </button>
              <button onClick={() => h.scrollAnchor('dating-anchor')} className="hvb-sand" style={{ background: 'transparent', color: 'var(--ink)', border: '1.5px solid var(--line-strong)', borderRadius: 999, padding: '14px 28px', fontSize: 17, fontWeight: 500, cursor: 'pointer' }}>
                Dating in {metroListSentence()}
              </button>
            </div>
            <p style={{ fontSize: 14, color: 'var(--text-quiet)', margin: 0, lineHeight: 1.6 }}>
              No credit card needed. To date, you'll confirm your divorce or separation with a court document. Other members never see it. A person opens it only if you ask us to review a decision, and we delete it 90 days after that decision.
            </p>
          </div>
          <HeroShowcase />
        </div>
      </section>

      {/* value band */}
      <section style={{ background: 'var(--ink)', color: 'var(--cream)', padding: '36px 0' }}>
        <div style={{ ...container, display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 24, textAlign: 'center' }} data-rs-2="1">
          {(
            [
              // Each of these has to be something the product actually does.
              // "Human review" used to sit here and there is no human review.
              ['Verified', 'a court document is checked before you can date'],
              ['Free', 'to join, with no credit card'],
              ['No swiping', 'look around at your own pace'],
              ['Private', 'other members never see your document']
            ] as const
          ).map(([num, label]) => (
            <div key={label}>
              <div style={{ fontFamily: serif, fontSize: 32, fontWeight: 600 }}>{num}</div>
              <div style={{ fontSize: 14, color: 'var(--on-dark)' }}>{label}</div>
            </div>
          ))}
        </div>
      </section>

      {/* community preview */}
      <section id="community-anchor" style={{ padding: '88px 0', background: 'var(--cream)' }}>
        <div style={container}>
          <div style={{ maxWidth: 640, marginBottom: 40 }}>
            <div style={eyebrow}>The community</div>
            <h2 style={h2}>You won't have to explain</h2>
            <p style={{ fontSize: 18, color: 'var(--text)', lineHeight: 1.6, margin: 0 }}>
              Ask about custody schedules, first dates or how to cook for one. The people answering have been through a divorce or separation too.
            </p>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(270px,1fr))', gap: 20 }}>
            {(
              [
                ['diversity_1', 'var(--brand-50)', 'var(--brand)', 'Divorce Support', 'For the hard days', 'From the paperwork to your first holiday alone. Say as much or as little as you like.'],
                ['child_care', 'var(--good-bg)', 'var(--good)', 'Co-Parenting', 'One family, two homes', 'Handoffs, holidays and when to introduce someone new, from parents who are doing it too.'],
                ['favorite', 'var(--warn-tint)', 'var(--warn)', 'Dating Again', 'Dating after a long time', 'It may have been 10 years, or 40. Ask what has changed, and what hasn’t.']
              ] as const
            ).map(([icon, iconBg, iconColor, cat, title, body]) => (
              <div key={cat} {...pressable(h.goCommunity)} className="hv-lift" style={{ background: '#fff', border: '1px solid var(--line)', borderRadius: 16, padding: 24, cursor: 'pointer', transition: 'all .2s', display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{ width: 38, height: 38, borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', background: iconBg }}>
                    <Ic name={icon} fill size={20} color={iconColor} />
                  </div>
                  <span style={{ background: 'var(--brand-50)', color: 'var(--brand-dark)', fontSize: 14, fontWeight: 700, padding: '3px 10px', borderRadius: 999, marginLeft: 'auto' }}>{cat}</span>
                </div>
                <h3 style={{ fontSize: 17, fontWeight: 600, margin: 0, lineHeight: 1.35 }}>{title}</h3>
                <p style={{ fontSize: 14, color: 'var(--text)', margin: 0, lineHeight: 1.6 }}>{body}</p>
                <div style={{ display: 'flex', gap: 6, fontSize: 14, color: 'var(--brand-dark)', fontWeight: 600, marginTop: 'auto', alignItems: 'center' }}>
                  Read and reply
                  <Ic name="arrow_forward" size={15} />
                </div>
              </div>
            ))}
          </div>
          <div style={{ textAlign: 'center', marginTop: 36 }}>
            <button onClick={h.goCommunity} className="hvb-rose50" style={{ background: 'transparent', color: 'var(--brand-dark)', border: '1.5px solid var(--brand-200)', borderRadius: 999, padding: '12px 28px', fontSize: 15, fontWeight: 600, cursor: 'pointer' }}>
              See what people are talking about →
            </button>
          </div>
        </div>
      </section>

      {/* how it works */}
      <section style={{ padding: '0 0 88px', background: 'var(--cream)' }}>
        <div style={container}>
          <div style={{ background: '#fff', border: '1px solid var(--line)', borderRadius: 24, padding: 'clamp(24px,5vw,56px)', display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(240px,1fr))', gap: 40 }}>
            {(
              [
                ['var(--good-bg)', 'var(--good)', 'verified', 'STEP 1', 'Join free', "Use your email or Google. Tell us you're 21 or over, and divorced or legally separated."],
                ['var(--brand-50)', 'var(--brand)', 'diversity_1', 'STEP 2', "Say hello", "Read for a while, or write a post. There's no pressure to date."],
                ['var(--warn-tint)', 'var(--warn)', 'favorite', 'STEP 3', "Date when you're ready", 'Turn dating on, and confirm your divorce or separation. Change your mind? Turn it off again.']
              ] as const
            ).map(([bg, color, icon, step, title, body]) => (
              <div key={step} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ width: 52, height: 52, borderRadius: 14, background: bg, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Ic name={icon} fill size={26} color={color} />
                </div>
                <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-quiet)' }}>{step}</div>
                <h3 style={{ fontFamily: serif, fontSize: 22, fontWeight: 600, margin: 0 }}>{title}</h3>
                <p style={{ fontSize: 15, color: 'var(--text)', lineHeight: 1.6, margin: 0 }}>{body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* trust & privacy */}
      <section id="trust-anchor" style={{ background: '#1C2B22', color: '#F2F7F3', padding: '88px 0' }}>
        <div style={{ ...container, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 64, alignItems: 'center' }} data-rs="1">
          <div>
            <div style={{ fontSize: 14, fontWeight: 700, color: '#4ade80', textTransform: 'uppercase', letterSpacing: '.08em', marginBottom: 12 }}>Trust & privacy</div>
            <h2 style={{ fontFamily: serif, fontSize: 'clamp(30px,4.5vw,42px)', fontWeight: 600, margin: '0 0 18px', lineHeight: 1.15 }}>You decide who sees you</h2>
            <p style={{ fontSize: 17, color: '#B7C8BC', lineHeight: 1.7, margin: '0 0 28px' }}>
              You've shared enough with lawyers and courts. Here, you choose what people know and whether they can find you.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              {(
                [
                  ['task_alt', 'Report and block', 'Use the menu beside any post, member or conversation. Block someone and they can’t message you.'],
                  // Says only what the product does today: an automated language
                  // check runs on every post. Reports reach a reviewer, but there is
                  // no round-the-clock team, so none is claimed here.
                  ['shield_person', 'Posts are checked first', 'Software checks every post for unsafe or disrespectful language before it goes up.'],
                  ['lock', 'Your details stay yours', 'We never sell your data. Community posts are public, but show only your first name. Only signed-in members can see your dating profile, and only while dating is on.']
                ] as const
              ).map(([icon, title, body]) => (
                <div key={icon} style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
                  <Ic name={icon} fill size={22} color="#4ade80" style={{ marginTop: 1 }} />
                  <div>
                    <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 2 }}>{title}</div>
                    <div style={{ fontSize: 14, color: '#B7C8BC', lineHeight: 1.55 }}>{body}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'center' }}>
            <div style={{ background: '#233829', border: '1px solid #2F4A37', borderRadius: 20, padding: 36, maxWidth: 380, width: '100%' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 24 }}>
                <div style={{ width: 64, height: 64, borderRadius: '50%', background: '#1C2B22', border: '3px solid #4ade80', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Logo size={32} color="#4ade80" />
                </div>
                <div>
                  <div style={{ fontSize: 18, fontWeight: 700 }}>Every member</div>
                  <div style={{ fontSize: 14, color: '#B7C8BC' }}>starts the same way</div>
                </div>
              </div>
              {(
                [
                  ['verified', 'Signs in', 'With email or Google'],
                  ['badge', 'Confirms two things', '21 or over, and divorced or separated'],
                  ['lock', 'Stays off the open web', 'Only members can see your dating profile']
                ] as const
              ).map(([icon, title, sub], i) => (
                <div key={icon} style={{ display: 'flex', alignItems: 'center', gap: 10, background: '#1C2B22', border: '1px solid #2F4A37', borderRadius: 12, padding: '14px 16px', marginBottom: i < 2 ? 12 : 0 }}>
                  <Ic name={icon} fill size={22} color="#4ade80" />
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 700 }}>{title}</div>
                    <div style={{ fontSize: 14, color: '#B7C8BC' }}>{sub}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* city groups */}
      <section id="groups-anchor" style={{ padding: '88px 0', background: 'var(--cream)' }}>
        <div style={container}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', marginBottom: 40, gap: 24 }}>
            <div style={{ maxWidth: 560 }}>
              <div style={eyebrow}>City groups</div>
              <h2 style={h2}>Meet people near you</h2>
              <p style={{ fontSize: 18, color: 'var(--text)', lineHeight: 1.6, margin: 0 }}>We're planning local groups for dinners, hikes and book clubs. Each city opens when enough members join. Tell us where you live and we'll count you in.</p>
            </div>
            <button onClick={h.goGetStarted} className="hvb-ink2" style={{ background: 'var(--ink)', color: '#fff', border: 'none', borderRadius: 999, padding: '13px 26px', fontSize: 15, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }}>
              Add your city
            </button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(270px,1fr))', gap: 20, marginBottom: 24 }}>
            {GROUPS.map((g) => (
              <div key={g.city} {...pressable(() => h.pickGroup(g.city))} className="hv-groupcard" style={{ background: '#fff', border: '1px solid var(--line)', borderRadius: 16, padding: '22px 24px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 16, transition: 'all .2s' }}>
                <div style={{ width: 46, height: 46, borderRadius: 12, background: 'var(--brand-50)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Ic name="location_on" fill size={22} color="var(--brand)" />
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 17, fontWeight: 700 }}>{g.city}</div>
                  <div style={{ fontSize: 14, color: 'var(--text-quiet)' }}>{g.vibe}</div>
                </div>
                <Ic name="arrow_forward" size={20} color="var(--faint)" />
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            {EVENTS.map((ev) => (
              <div key={ev.name} style={{ display: 'flex', alignItems: 'center', gap: 10, background: 'var(--sand)', borderRadius: 999, padding: '9px 18px 9px 12px' }}>
                <Ic name={ev.icon} fill size={18} color="var(--warn)" />
                <span style={{ fontSize: 14, fontWeight: 600 }}>{ev.name}</span>
                <span style={{ fontSize: 14, color: 'var(--text-quiet)' }}>{ev.sub}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* dating */}
      <section id="dating-anchor" style={{ padding: '0 0 88px', background: 'var(--cream)' }}>
        <div style={{ ...container, display: 'grid', gridTemplateColumns: '1fr 1.05fr', gap: 64, alignItems: 'center' }} data-rs="1">
          <div style={{ position: 'relative' }}>
            <div style={{ borderRadius: 20, overflow: 'hidden', aspectRatio: '4/4.6', boxShadow: '0 30px 60px -20px rgba(33,29,26,0.3)' }}>
              <img src="/images/hero-1.jpg" alt="Couple on a date" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            </div>
            <div style={{ position: 'absolute', bottom: 24, left: 24, right: 24, background: 'rgba(255,255,255,0.94)', backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)', borderRadius: 14, padding: '16px 18px', display: 'flex', alignItems: 'center', gap: 12 }}>
              <div style={{ width: 48, height: 48, borderRadius: '50%', background: 'var(--brand-50)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Ic name="favorite" fill size={24} color="var(--brand)" />
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 15, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
                  Dating is up to you <Ic name="verified" fill size={15} color="var(--good)" />
                </div>
                <div style={{ fontSize: 14, color: 'var(--text)' }}>Off until you turn it on</div>
              </div>
            </div>
          </div>
          <div>
            <div style={eyebrow}>When you're ready</div>
            <h2 style={{ ...h2, margin: '0 0 18px' }}>There's no deadline</h2>
            <p style={{ fontSize: 17, color: 'var(--text)', lineHeight: 1.7, margin: '0 0 28px' }}>
              Some people are ready in a year. Some take ten. Some just want good company. Use Freshly for the community as long as you like, and turn on dating if the day comes.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18, marginBottom: 32 }}>
              {(
                [
                  ['toggle_on', 'On or off, anytime', 'While dating is off, members can’t find you in Discover.'],
                  ['forum', 'A matchmaker that listens', 'Tell our AI matchmaker what matters: kids, distance, how fast you want to go. It suggests members who fit.'],
                  ['verified', 'Really divorced or separated', 'Before anyone can date here, we check a court document, not just a ticked box. It isn’t a background check, so still take your time getting to know someone.']
                ] as const
              ).map(([icon, title, body]) => (
                <div key={icon} style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
                  <Ic name={icon} fill size={22} color="var(--brand)" style={{ marginTop: 1 }} />
                  <div>
                    <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 2 }}>{title}</div>
                    <div style={{ fontSize: 14, color: 'var(--text)', lineHeight: 1.55 }}>{body}</div>
                  </div>
                </div>
              ))}
            </div>
            <button onClick={h.goGetStarted} className="hvb-rosedeep" style={{ background: 'var(--brand)', color: '#fff', border: 'none', borderRadius: 999, padding: '14px 30px', fontSize: 16, fontWeight: 600, cursor: 'pointer' }}>
              Join free
            </button>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq-anchor" style={{ padding: '0 0 88px', background: 'var(--cream)' }}>
        <div style={container}>
          <div style={{ maxWidth: 640, marginBottom: 36 }}>
            <div style={eyebrow}>Questions</div>
            <h2 style={{ ...h2, margin: 0 }}>Good questions to ask</h2>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))', gap: 20 }}>
            {(
              [
                ['Who can join Freshly?', 'Anyone 21 or over who is divorced or legally separated. It doesn’t matter if you were married for two years or forty.'],
                ['Is Freshly free?', 'Yes. Right now it costs nothing to join, post or meet people. We may add paid features later. If we do, we’ll tell you before anything costs money.'],
                ['How do you keep members safe?', 'You can report or block anyone. Software checks posts before they go up, and we check a court document before someone can date. We don’t run criminal background checks. We’re a small team and don’t have people watching around the clock, so please meet in public and tell a friend where you’ll be.'],
                ['Who can see me?', 'Community posts are public and show your first name only. Your dating profile is for signed-in members, and only while dating is on. We never sell your data.']
              ] as const
            ).map(([q, a]) => (
              <div key={q} style={{ background: '#fff', border: '1px solid var(--line)', borderRadius: 16, padding: 24 }}>
                <h3 style={{ fontSize: 17, fontWeight: 700, margin: '0 0 8px' }}>{q}</h3>
                <p style={{ fontSize: 15, color: 'var(--text)', lineHeight: 1.65, margin: 0 }}>{a}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* invite growth strip */}
      <section style={{ padding: '0 0 88px', background: 'var(--cream)' }}>
        <div style={container}>
          <div style={{ background: 'linear-gradient(135deg,var(--brand),var(--brand-dark))', borderRadius: 24, padding: 'clamp(28px,5vw,56px)', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 32, color: '#fff' }}>
            <div style={{ maxWidth: 600 }}>
              <h2 style={{ fontFamily: serif, fontSize: 32, fontWeight: 600, margin: '0 0 10px', lineHeight: 1.2 }}>Know someone who could use this?</h2>
              <p style={{ fontSize: 16, lineHeight: 1.6, margin: 0, opacity: 0.9 }}>You probably thought of a friend while reading. Send them the link. It's free to join.</p>
            </div>
            <button onClick={h.invite} className="hvb-rose50" style={{ background: '#fff', color: 'var(--brand-dark)', border: 'none', borderRadius: 999, padding: '15px 30px', fontSize: 16, fontWeight: 700, cursor: 'pointer', maxWidth: '100%', display: 'flex', alignItems: 'center', gap: 10 }}>
              <Ic name="content_copy" size={20} />
              Copy invite link
            </button>
          </div>
        </div>
      </section>

      </main>

      {/* footer */}
      <footer style={{ background: 'var(--ink)', color: 'var(--cream)', padding: '56px 0 40px' }}>
        <div style={container}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: 32, marginBottom: 40 }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                <Logo size={26} color="var(--brand-300)" />
                <span style={{ fontFamily: brand, letterSpacing: '-0.02em', fontSize: 20, fontWeight: 600 }}>freshly</span>
              </div>
              <p style={{ color: 'var(--on-dark)', margin: 0, fontSize: 14, lineHeight: 1.6, maxWidth: 300 }}>
                Community and dating for people who are divorced or legally separated. Open to anyone 21 or over in the US. Dating is open in {metroListSentence()} so far.
              </p>
            </div>
            <FooterCol
              title="Community"
              links={[
                ['Conversations', h.goCommunity],
                ['City groups', () => h.scrollAnchor('groups-anchor')],
                ['Meetups & events', h.stubPage],
                ['Community rules', h.stubPage]
              ]}
            />
            <FooterCol
              title="Guides"
              links={[
                ['Is he really divorced?', '/guides/is-he-really-divorced'],
                ['Separated but not divorced', '/guides/separated-but-not-divorced'],
                ['Dating after divorce at 50', '/guides/dating-after-divorce-at-50'],
                ['All guides', '/guides/']
              ]}
            />
            <FooterCol
              title="Dating"
              links={[
                ['Trust & privacy', () => h.scrollAnchor('trust-anchor')],
                ['How dating works', () => h.scrollAnchor('dating-anchor')],
                ['Coming from SilverSingles?', '/switch']
              ]}
            />
            <FooterCol
              title="Support"
              links={[
                ['Contact', `mailto:${SUPPORT_EMAIL}`],
                ['Privacy Policy', '/privacy'],
                ['Terms of Service', '/terms']
              ]}
            />
          </div>
          <div style={{ borderTop: '1px solid #3A342F', paddingTop: 24, display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between', alignItems: 'center', color: 'var(--on-dark)', fontSize: 14 }}>
            <span>© {new Date().getFullYear()} Freshly, formerly Haply</span>
            <span>21 and over · Free to join</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

/** Hero photo rotation: crossfades between HERO_SLIDES, pausing on hover and for reduced motion. */
function HeroShowcase() {
  const [idx, setIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    if (reduced || paused || HERO_SLIDES.length < 2) return;
    const t = setInterval(() => setIdx((i) => (i + 1) % HERO_SLIDES.length), 6000);
    return () => clearInterval(t);
  }, [reduced, paused]);

  const slide = HERO_SLIDES[idx];

  return (
    <div
      style={{ position: 'relative' }}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
    >
      <div style={{ position: 'relative', borderRadius: 20, overflow: 'hidden', aspectRatio: '4/4.4', boxShadow: '0 30px 60px -20px rgba(33,29,26,0.35)', background: 'var(--sand)' }}>
        {HERO_SLIDES.map((s, i) => (
          <img
            key={s.src}
            src={s.src}
            alt={i === idx ? s.alt : ''}
            aria-hidden={i !== idx}
            loading={i === 0 ? 'eager' : 'lazy'}
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              opacity: i === idx ? 1 : 0,
              transition: reduced ? 'none' : 'opacity .8s ease'
            }}
          />
        ))}
        <div role="tablist" aria-label="Choose a photo" style={{ position: 'absolute', bottom: 9, right: 11, display: 'flex', alignItems: 'center', zIndex: 3 }}>
          {HERO_SLIDES.map((s, i) => (
            <button
              key={s.src}
              role="tab"
              aria-selected={i === idx}
              aria-label={s.label}
              title={s.label}
              className="dot"
              onClick={() => setIdx(i)}
              style={{
                // 24px to hit, 10px to look at: the colour fills only the middle.
                boxSizing: 'border-box',
                width: i === idx ? 38 : 24,
                height: 24,
                padding: 7,
                backgroundClip: 'content-box',
                borderRadius: 999,
                border: 'none',
                cursor: 'pointer',
                backgroundColor: i === idx ? 'var(--brand)' : 'rgba(255,255,255,0.9)',
                transition: reduced ? 'none' : 'width .3s ease, background-color .3s ease'
              }}
            />
          ))}
        </div>
      </div>
      <div data-rs-cardr="1" style={{ position: 'absolute', top: 24, right: -20, background: '#fff', borderRadius: 14, boxShadow: '0 12px 32px rgba(33,29,26,0.16)', padding: '14px 18px', display: 'flex', alignItems: 'center', gap: 10, border: '1px solid var(--sand)' }}>
        <Ic name="location_on" fill size={20} color="var(--good)" />
        <div>
          <div style={{ fontSize: 14, fontWeight: 700 }}>City groups</div>
          <div style={{ fontSize: 14, color: 'var(--text-quiet)' }}>Opening as people join</div>
        </div>
      </div>
      <div data-rs-cardl="1" style={{ position: 'absolute', bottom: -28, left: -28, background: '#fff', borderRadius: 14, boxShadow: '0 12px 32px rgba(33,29,26,0.16)', padding: '16px 18px', maxWidth: 290, border: '1px solid var(--sand)' }}>
        <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4, minHeight: 40 }}>{slide.caption}</div>
        <div style={{ fontSize: 14, color: 'var(--text-quiet)', marginBottom: 8 }}>{slide.sub}</div>
        <div style={{ display: 'flex', gap: 14, fontSize: 14, color: 'var(--text-quiet)' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <Ic name="favorite" fill size={14} color="var(--brand)" />
            No rush
          </span>
        </div>
      </div>
    </div>
  );
}

/**
 * A footer link is either an in-app action or a real URL.
 *
 * The URL form matters more than it looks: the guides and the legal pages are
 * static HTML, and a crawler only finds them if something links to them with an
 * `href`. A span with an onClick is invisible to every crawler and to anyone
 * middle-clicking to open a tab, so anything that has a real address gets a
 * real anchor.
 */
type FooterLink = [label: string, target: (() => void) | string];

function FooterCol({ title, links }: { title: string; links: FooterLink[] }) {
  const style: React.CSSProperties = { cursor: 'pointer', color: 'inherit', textDecoration: 'none' };
  return (
    <div>
      <h2 style={{ fontWeight: 600, margin: '0 0 14px', fontSize: 15 }}>{title}</h2>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, color: 'var(--on-dark)', fontSize: 14 }}>
        {links.map(([label, target]) =>
          typeof target === 'string' ? (
            <a key={label} href={target} className="hvc-rose300" style={style}>
              {label}
            </a>
          ) : (
            <button key={label} onClick={target} className="hvc-rose300" style={{ ...style, background: 'none', border: 'none', padding: 0, fontSize: 'inherit', textAlign: 'left' }}>
              {label}
            </button>
          )
        )}
      </div>
    </div>
  );
}
