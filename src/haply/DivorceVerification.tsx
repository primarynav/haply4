import { useEffect, useRef, useState } from 'react';
import type { H } from './HaplyApp';
import { bypassVerification, fetchCanBypassVerification, prepareDocument, type AppealChatMessage, type ClaimedStatus } from './backend';
import { SUPPORT_EMAIL, VERIFICATION_CONSENT } from './legalContent';
import { Ic, serif } from './ui';

type Step = 'idle' | 'consent' | 'form' | 'submitting' | 'appeal';

const inputStyle: React.CSSProperties = { width: '100%', boxSizing: 'border-box', background: 'var(--cream)', border: '1.5px solid transparent', borderRadius: 10, padding: '10px 12px', fontSize: 16, outline: 'none' };
const labelStyle: React.CSSProperties = { fontSize: 14, fontWeight: 600, display: 'block', marginBottom: 5 };
const cardStyle: React.CSSProperties = { background: '#fff', border: '1px solid var(--line)', borderRadius: 18, padding: 24 };

function StatusBadge({ status }: { status: 'more_info_needed' | 'rejected' | 'pending' }) {
  const map = {
    more_info_needed: { bg: 'var(--warn-tint)', fg: 'var(--warn-text)', label: 'Needs more info' },
    rejected: { bg: '#FEE2E2', fg: '#991b1b', label: 'Not verified' },
    pending: { bg: 'var(--sand)', fg: 'var(--ink-soft)', label: 'Reviewing' }
  } as const;
  const s = map[status];
  return <span style={{ background: s.bg, color: s.fg, fontSize: 14, fontWeight: 700, padding: '4px 12px', borderRadius: 999 }}>{s.label}</span>;
}

/** iPads report themselves as Macs, so touch support tells them apart. */
const isIos = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/** Onboarding card: verify your divorce/separation status with an uploaded decree, reviewed by Claude. Shows a real badge state (verified / needs more info / not verified / never submitted) rather than a modal. */
export function DivorceVerification({ h }: { h: H }) {
  const [step, setStep] = useState<Step>('idle');
  // Only ever true for accounts deliberately listed in test_accounts. The RPC
  // behind the button re-checks, so revealing it wrongly grants nothing.
  const [canBypass, setCanBypass] = useState(false);
  const [bypassing, setBypassing] = useState(false);
  useEffect(() => {
    void fetchCanBypassVerification().then(setCanBypass);
  }, []);
  const [consentAi, setConsentAi] = useState(false);
  const [consentBadge, setConsentBadge] = useState(false);
  const [consentRedact, setConsentRedact] = useState(false);

  const [statusClaimed, setStatusClaimed] = useState<ClaimedStatus>('divorced');
  const [legalNameAtDivorce, setLegalNameAtDivorce] = useState('');
  const [currentLegalName, setCurrentLegalName] = useState('');
  const [dob, setDob] = useState('');
  const [stateField, setStateField] = useState('');
  const [county, setCounty] = useState('');
  const [finalizationDateApprox, setFinalizationDateApprox] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [fileName, setFileName] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);
  const [formError, setFormError] = useState('');

  const [appealMessages, setAppealMessages] = useState<AppealChatMessage[]>([]);
  const [appealDraft, setAppealDraft] = useState('');
  const [appealSending, setAppealSending] = useState(false);
  const [escalated, setEscalated] = useState(false);

  const [humanReviewRequested, setHumanReviewRequested] = useState(!!h.latestVerification?.escalatedAt);
  const [requestingHuman, setRequestingHuman] = useState(false);

  const v = h.verification;
  const latest = h.latestVerification;

  const askForHuman = async () => {
    if (!latest || requestingHuman) return;
    setRequestingHuman(true);
    const res = await h.requestHumanReview(latest.id);
    setRequestingHuman(false);
    if (!res.error) setHumanReviewRequested(true);
  };

  if (v.divorceVerified) {
    return (
      <div style={cardStyle}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Ic name="verified" fill size={22} color="var(--good)" />
          <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>
            Verified {v.divorceStatus === 'legally_separated' ? 'legally separated' : 'divorced'}
          </h3>
        </div>
        <p style={{ color: 'var(--text)', fontSize: 14, margin: '8px 0 0' }}>You're all set. Other members can see your badge.</p>
      </div>
    );
  }

  const bypassCard = canBypass ? (
    <div style={{ ...cardStyle, border: '1.5px dashed var(--line-strong)', background: 'var(--warn-bg)', marginBottom: 14 }}>
      <h3 style={{ fontSize: 15, fontWeight: 700, margin: '0 0 4px' }}>Test account</h3>
      <p style={{ color: 'var(--text)', fontSize: 14, margin: '0 0 12px', lineHeight: 1.55 }}>
        This account is on the test list, so it can take the badge without a document. Nothing is reviewed and no submission is recorded — it exists to
        exercise the rest of the app, and it is logged.
      </p>
      <button
        disabled={bypassing}
        onClick={async () => {
          setBypassing(true);
          const res = await bypassVerification(statusClaimed);
          setBypassing(false);
          if (res.ok) h.markVerifiedForTesting(statusClaimed);
        }}
        style={{ background: 'var(--ink)', color: '#fff', border: 'none', borderRadius: 999, padding: '10px 20px', fontSize: 14, fontWeight: 600, cursor: bypassing ? 'default' : 'pointer', opacity: bypassing ? 0.6 : 1 }}
      >
        {bypassing ? 'Verifying…' : 'Skip verification (test only)'}
      </button>
    </div>
  ) : null;

  if (step === 'appeal' && latest) {
    const send = async () => {
      const text = appealDraft.trim();
      if (!text || appealSending) return;
      const nextMessages: AppealChatMessage[] = [...appealMessages, { from: 'me', text }];
      setAppealMessages(nextMessages);
      setAppealDraft('');
      setAppealSending(true);
      const res = await h.appealChat(latest.id, nextMessages);
      setAppealSending(false);
      if (res.error) {
        setAppealMessages((m) => [...m, { from: 'agent', text: "Sorry, support chat isn't available right now — please try again in a bit." }]);
        return;
      }
      if (res.reply) setAppealMessages((m) => [...m, { from: 'agent', text: res.reply! }]);
      if (res.escalated) setEscalated(true);
    };
    return (
      <div style={cardStyle}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
          <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>Verification support</h3>
          <button onClick={() => setStep('idle')} className="hvc-ink" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-quiet)', display: 'flex' }}>
            <Ic name="close" size={20} />
          </button>
        </div>
        {escalated && (
          <p style={{ background: 'var(--good-bg)', border: '1px solid var(--good-line)', color: 'var(--good-text)', fontSize: 14, borderRadius: 10, padding: '8px 12px', margin: '0 0 12px', lineHeight: 1.5 }}>
            Your request for human review has been recorded. We can't promise a turnaround time — to follow up, email{' '}
            <a href={`mailto:${SUPPORT_EMAIL}`} style={{ color: 'var(--good-text)', fontWeight: 600 }}>
              {SUPPORT_EMAIL}
            </a>
            .
          </p>
        )}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 280, overflowY: 'auto', marginBottom: 12 }}>
          {appealMessages.length === 0 && <p style={{ color: 'var(--text-quiet)', fontSize: 14, margin: 0 }}>Ask about your verification result — I can help you fix it or resubmit.</p>}
          {appealMessages.map((m, i) => (
            <div key={i} style={{ display: 'flex', justifyContent: m.from === 'me' ? 'flex-end' : 'flex-start' }}>
              <div style={{ maxWidth: '85%', padding: '8px 12px', fontSize: 14, lineHeight: 1.5, borderRadius: m.from === 'me' ? '14px 14px 4px 14px' : '14px 14px 14px 4px', background: m.from === 'me' ? 'var(--brand)' : 'var(--cream)', color: m.from === 'me' ? '#fff' : 'var(--ink)' }}>
                {m.text}
              </div>
            </div>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <input
            type="text"
            placeholder="Type a message..."
            value={appealDraft}
            onChange={(e) => setAppealDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void send();
            }}
            style={{ ...inputStyle, flex: 1 }}
          />
          <button onClick={() => void send()} disabled={appealSending} className="hvb-rosedeep" style={{ background: 'var(--brand)', color: '#fff', border: 'none', borderRadius: 10, padding: '0 16px', fontSize: 14, fontWeight: 600, cursor: appealSending ? 'default' : 'pointer', opacity: appealSending ? 0.6 : 1 }}>
            {appealSending ? '…' : 'Send'}
          </button>
        </div>
      </div>
    );
  }

  if (step === 'consent') {
    const canContinue = consentAi && consentBadge && consentRedact;
    return (
      <div style={cardStyle}>
        <h3 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 4px' }}>Before you upload</h3>
        <p style={{ color: 'var(--text-quiet)', fontSize: 14, margin: '0 0 16px' }}>This is the important part, so please read it. Next, we'll ask for your details and document.</p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginBottom: 18 }}>
          {VERIFICATION_CONSENT.map((s) => (
            <div key={s.heading}>
              <h4 style={{ fontSize: 14, fontWeight: 700, margin: '0 0 3px' }}>{s.heading}</h4>
              <p style={{ fontSize: 14, color: 'var(--text)', margin: 0, lineHeight: 1.5 }}>{s.body}</p>
            </div>
          ))}
        </div>
        <button role="checkbox" aria-checked={consentAi} onClick={() => setConsentAi(!consentAi)} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left', padding: 0, marginBottom: 10, width: '100%' }}>
          <Ic name={consentAi ? 'check_circle' : 'radio_button_unchecked'} fill={consentAi} size={19} color={consentAi ? 'var(--good)' : 'var(--faint)'} style={{ marginTop: 1, flexShrink: 0 }} />
          <span style={{ fontSize: 14, color: 'var(--ink-soft)', lineHeight: 1.5 }}>I consent to Freshly using AI to review the details and document I submit, and I understand no person reviews it first.</span>
        </button>
        <button role="checkbox" aria-checked={consentBadge} onClick={() => setConsentBadge(!consentBadge)} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left', padding: 0, marginBottom: 10, width: '100%' }}>
          <Ic name={consentBadge ? 'check_circle' : 'radio_button_unchecked'} fill={consentBadge} size={19} color={consentBadge ? 'var(--good)' : 'var(--faint)'} style={{ marginTop: 1, flexShrink: 0 }} />
          <span style={{ fontSize: 14, color: 'var(--ink-soft)', lineHeight: 1.5 }}>I understand my badge will be shown to other members, and that it does not verify my identity.</span>
        </button>
        <button role="checkbox" aria-checked={consentRedact} onClick={() => setConsentRedact(!consentRedact)} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left', padding: 0, marginBottom: 18, width: '100%' }}>
          <Ic name={consentRedact ? 'check_circle' : 'radio_button_unchecked'} fill={consentRedact} size={19} color={consentRedact ? 'var(--good)' : 'var(--faint)'} style={{ marginTop: 1, flexShrink: 0 }} />
          <span style={{ fontSize: 14, color: 'var(--ink-soft)', lineHeight: 1.5 }}>I've blacked out Social Security and account numbers, and any children's details.</span>
        </button>
        <div style={{ display: 'flex', gap: 10 }}>
          <button onClick={() => setStep('idle')} className="hvb-cream" style={{ background: '#fff', border: '1px solid var(--line-strong)', borderRadius: 999, padding: '10px 18px', fontSize: 14, fontWeight: 600, color: 'var(--ink-soft)', cursor: 'pointer' }}>
            Back
          </button>
          <button
            onClick={() => canContinue && setStep('form')}
            className="hvb-rosedeep"
            style={{ flex: 1, background: canContinue ? 'var(--brand)' : 'var(--brand-200)', color: '#fff', border: 'none', borderRadius: 999, padding: '10px 18px', fontSize: 14, fontWeight: 600, cursor: canContinue ? 'pointer' : 'default' }}
          >
            Continue
          </button>
        </div>
      </div>
    );
  }

  if (step === 'form' || step === 'submitting') {
    const submitting = step === 'submitting';
    const submit = async () => {
      if (!legalNameAtDivorce.trim() || !dob.trim() || !stateField.trim() || !county.trim() || !finalizationDateApprox.trim() || !file) {
        setFormError('Something’s missing. Please fill in every box and choose a file.');
        return;
      }
      setFormError('');
      setStep('submitting');
      const res = await h.submitVerification(
        { statusClaimed, legalNameAtDivorce: legalNameAtDivorce.trim(), currentLegalName: currentLegalName.trim() || undefined, dob, state: stateField.trim(), county: county.trim(), finalizationDateApprox },
        file
      );
      if (res.error) {
        const message =
          res.error === 'not_configured' || res.error === 'upstream' || res.error === 'db_error'
            ? "Our document check isn't working right now. Nothing is wrong with your document, and no decision was made. Please try again later."
            : res.error === 'consent_outdated'
              ? 'Our verification terms have been updated — please reload the page and read them before submitting.'
              : res.error === 'rate_limited'
                ? "You've made several attempts today — please try again tomorrow, or ask for a human review."
                : 'Something went wrong submitting your verification — please try again.';
        setFormError(message);
        setStep('form');
        return;
      }
      setStep('idle');
    };
    return (
      <div style={cardStyle}>
        <h3 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 16px' }}>Confirm your divorce or separation</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <span id="dv-iam" style={labelStyle}>I am</span>
            <div role="group" aria-labelledby="dv-iam" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              {(['divorced', 'legally_separated'] as const).map((s) => (
                <button
                  key={s}
                  aria-pressed={statusClaimed === s}
                  onClick={() => setStatusClaimed(s)}
                  style={{ padding: '9px 10px', borderRadius: 10, fontSize: 14, fontWeight: 600, cursor: 'pointer', border: statusClaimed === s ? '2px solid var(--brand)' : '1.5px solid var(--line)', background: statusClaimed === s ? 'var(--brand-50)' : '#fff', color: statusClaimed === s ? 'var(--brand-dark)' : 'var(--ink-soft)' }}
                >
                  {s === 'divorced' ? 'Divorced' : 'Legally separated'}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label htmlFor="dv-1" style={labelStyle}>Legal name at time of {statusClaimed === 'divorced' ? 'divorce' : 'separation'}</label>
            <input id="dv-1" type="text" value={legalNameAtDivorce} onChange={(e) => setLegalNameAtDivorce(e.target.value)} className="fcb-rose" style={inputStyle} placeholder="As it appears on the document" />
          </div>
          <div>
            <label htmlFor="dv-2" style={labelStyle}>Current legal name, if different</label>
            <input id="dv-2" type="text" value={currentLegalName} onChange={(e) => setCurrentLegalName(e.target.value)} className="fcb-rose" style={inputStyle} placeholder="Leave blank if unchanged" />
          </div>
          <div>
            <label htmlFor="dv-3" style={labelStyle}>Date of birth</label>
            <input id="dv-3" type="date" value={dob} onChange={(e) => setDob(e.target.value)} className="fcb-rose" style={inputStyle} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div>
              <label htmlFor="dv-4" style={labelStyle}>State</label>
              <input id="dv-4" type="text" value={stateField} onChange={(e) => setStateField(e.target.value)} className="fcb-rose" style={inputStyle} placeholder="e.g. Washington" />
            </div>
            <div>
              <label htmlFor="dv-5" style={labelStyle}>County</label>
              <input id="dv-5" type="text" value={county} onChange={(e) => setCounty(e.target.value)} className="fcb-rose" style={inputStyle} placeholder="e.g. King" />
            </div>
          </div>
          <div>
            <label htmlFor="dv-6" style={labelStyle}>Approximate finalization date</label>
            <input id="dv-6" type="date" value={finalizationDateApprox} onChange={(e) => setFinalizationDateApprox(e.target.value)} className="fcb-rose" style={inputStyle} />
          </div>
          <div>
            <span style={labelStyle}>Upload your decree or certificate of dissolution</span>
            <input
              ref={fileInput}
              type="file"
              accept="image/*,application/pdf,.pdf"
              aria-label="Choose your decree or certificate"
              style={{ display: 'none' }}
              onChange={async (e) => {
                const picked = e.target.files?.[0];
                e.target.value = '';
                if (!picked) return;
                setFormError('');
                setPreparing(true);
                const ready = await prepareDocument(picked);
                setPreparing(false);
                setFile(ready.file ?? null);
                setFileName(ready.file ? picked.name : '');
                if (ready.error) setFormError(ready.error);
              }}
            />
            <button
              type="button"
              disabled={submitting || preparing}
              onClick={() => fileInput.current?.click()}
              className="hvb-cream"
              style={{ width: '100%', boxSizing: 'border-box', background: '#fff', border: '1.5px dashed var(--line-strong)', borderRadius: 12, padding: '14px 12px', fontSize: 15, fontWeight: 600, color: 'var(--ink)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
            >
              <Ic name={file ? 'check_circle' : 'upload_file'} size={20} color={file ? 'var(--good)' : 'var(--text)'} style={{ flexShrink: 0 }} />
              <span style={{ overflowWrap: 'anywhere' }}>{preparing ? 'Opening…' : file ? fileName : 'Choose a file or take a photo'}</span>
            </button>
            <p style={{ fontSize: 14, color: 'var(--text)', margin: '8px 0 0', lineHeight: 1.5 }}>
              {file ? 'Tap to choose a different file.' : 'A PDF or a clear photo.'}
              {!file && isIos && ' In Google Drive? Tap Choose File, then Browse, then Google Drive.'}
              {!file && !isIos && ' Files in Google Drive work too, if Drive is set up on this device.'}
            </p>
            {!file && isIos && (
              <details style={{ fontSize: 14, color: 'var(--text)', marginTop: 6, lineHeight: 1.55 }}>
                <summary style={{ cursor: 'pointer', fontWeight: 600, color: 'var(--brand-dark)' }}>Don't see Google Drive?</summary>
                <ol style={{ margin: '6px 0 0', paddingLeft: 20 }}>
                  <li>Install the Google Drive app and sign in.</li>
                  <li>Open the Files app and tap Browse.</li>
                  <li>Tap the More button (•••), then Edit.</li>
                  <li>Turn on Google Drive and tap Done.</li>
                </ol>
              </details>
            )}
          </div>
          {formError && <p style={{ color: 'var(--danger)', fontSize: 14, margin: 0 }}>{formError}</p>}
          <div style={{ display: 'flex', gap: 10 }}>
            <button onClick={() => setStep('idle')} disabled={submitting} className="hvb-cream" style={{ background: '#fff', border: '1px solid var(--line-strong)', borderRadius: 999, padding: '10px 18px', fontSize: 14, fontWeight: 600, color: 'var(--ink-soft)', cursor: submitting ? 'default' : 'pointer' }}>
              Cancel
            </button>
            <button
              onClick={() => void submit()}
              disabled={submitting || preparing}
              className="hvb-rosedeep"
              style={{ flex: 1, background: 'var(--brand)', color: '#fff', border: 'none', borderRadius: 999, padding: '10px 18px', fontSize: 14, fontWeight: 600, cursor: submitting ? 'default' : 'pointer', opacity: submitting ? 0.7 : 1 }}
            >
              {submitting ? 'Reviewing…' : 'Submit for review'}
            </button>
          </div>
          <p style={{ fontSize: 14, color: 'var(--text-quiet)', margin: 0, lineHeight: 1.5 }}>
            An AI reviews this, usually in under a minute. If you disagree with the result you can ask for a person to review it.
          </p>
        </div>
      </div>
    );
  }

  // step === 'idle': derive the view from the latest submission, if any.
  if (latest && latest.status !== 'approved') {
    const status = latest.status === 'pending' ? 'pending' : latest.status;
    return (
      <>
      {bypassCard}
      <div style={cardStyle}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
          <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>Confirm your divorce or separation</h3>
          <StatusBadge status={status} />
        </div>
        {/* The member-facing explanation, not the internal rationale. */}
        {latest.memberMessage && <p style={{ color: 'var(--text)', fontSize: 14, margin: '0 0 16px', lineHeight: 1.55 }}>{latest.memberMessage}</p>}
        <div style={{ display: 'flex', gap: 10 }}>
          <button onClick={() => setStep('consent')} className="hvb-rosedeep" style={{ background: 'var(--brand)', color: '#fff', border: 'none', borderRadius: 999, padding: '9px 18px', fontSize: 14, fontWeight: 600, cursor: 'pointer' }}>
            Try again
          </button>
          <button
            onClick={() => {
              setAppealMessages([]);
              setEscalated(false);
              setStep('appeal');
            }}
            className="hvb-cream"
            style={{ background: '#fff', border: '1px solid var(--line-strong)', borderRadius: 999, padding: '9px 18px', fontSize: 14, fontWeight: 600, color: 'var(--ink-soft)', cursor: 'pointer' }}
          >
            Chat with support
          </button>
        </div>
        {/* An AI made this decision, so the route to a person must be visible
            here and not buried behind a conversation with another AI. */}
        <div style={{ borderTop: '1px solid var(--sand)', marginTop: 16, paddingTop: 12 }}>
          {humanReviewRequested ? (
            <p style={{ fontSize: 14, color: 'var(--good-text)', margin: 0, lineHeight: 1.5 }}>
              Human review requested. We can't promise a turnaround time — to follow up, email{' '}
              <a href={`mailto:${SUPPORT_EMAIL}`} style={{ color: 'var(--good-text)', fontWeight: 600 }}>
                {SUPPORT_EMAIL}
              </a>
              .
            </p>
          ) : (
            <p style={{ fontSize: 14, color: 'var(--text-quiet)', margin: 0, lineHeight: 1.5 }}>
              This decision was made by an AI.{' '}
              <button
                onClick={() => void askForHuman()}
                disabled={requestingHuman}
                style={{ background: 'none', border: 'none', padding: 0, font: 'inherit', color: 'var(--brand-dark)', fontWeight: 600, textDecoration: 'underline', cursor: requestingHuman ? 'default' : 'pointer' }}
              >
                {requestingHuman ? 'Requesting…' : 'Request human review'}
              </button>{' '}
              You don't need to give a reason.
            </p>
          )}
        </div>
      </div>
      </>
    );
  }

  return (
    <>
    {bypassCard}
    <div style={cardStyle}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <Ic name="verified" size={22} color="var(--faint)" />
        <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, fontFamily: serif }}>Not verified yet</h3>
      </div>
      <p style={{ color: 'var(--text)', fontSize: 14, margin: '8px 0 16px', lineHeight: 1.55 }}>
        You'll need your divorce decree, certificate of dissolution or separation order. An AI system checks it, usually in under a minute. Then you get a badge, and you can date here.
      </p>
      <button onClick={() => setStep('consent')} className="hvb-rosedeep" style={{ background: 'var(--brand)', color: '#fff', border: 'none', borderRadius: 999, padding: '10px 20px', fontSize: 14, fontWeight: 600, cursor: 'pointer' }}>
        Get verified
      </button>
    </div>
    </>
  );
}
