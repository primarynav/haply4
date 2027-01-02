import { useCallback, useEffect, useState } from 'react';
import { decidePhoto, fetchPhotoQueue, fetchReports, resolveReport, REPORT_REASONS, type PhotoItem, type ReportItem, decideVerification, fetchReviewQueue, openVerificationDocument, type ReviewItem } from './backend';
import { Ic, serif } from './ui';

/**
 * The human review queue.
 *
 * Only two kinds of submission reach it: ones the member escalated themselves,
 * and ones the automated check could not settle. A clean automated approval is
 * never opened by a person, which is what lets the product keep telling members
 * their document is not read by staff as a matter of course.
 *
 * The component fetches its own data rather than going through the app-wide
 * state object — nothing else in the app needs a review queue, and keeping it
 * self-contained means an ordinary member's session never holds any of it.
 */
export function AdminReview() {
  const [items, setItems] = useState<ReviewItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(() => {
    setFailed(false);
    void fetchReviewQueue().then((rows) => {
      if (rows) setItems(rows);
      else {
        setItems([]);
        setFailed(true);
      }
    });
  }, []);

  useEffect(load, [load]);

  const viewDocument = async (id: string) => {
    setMsg(null);
    const { url, error } = await openVerificationDocument(id);
    if (error || !url) {
      setMsg(error || 'Could not open the document.');
      return;
    }
    // Opened in a new tab rather than embedded: the link is short-lived and
    // nothing about the decree should end up cached in this page.
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const decide = async (id: string, decision: 'approved' | 'rejected' | 'more_info_needed') => {
    if (decision !== 'approved' && !note.trim()) {
      setMsg('Add a note saying why — the member is told the outcome, so the reason should exist somewhere.');
      return;
    }
    setBusy(true);
    const { error } = await decideVerification(id, decision, note.trim());
    setBusy(false);
    if (error) {
      setMsg(error);
      return;
    }
    setMsg(decision === 'approved' ? 'Approved — their badge is live.' : 'Recorded.');
    setOpenId(null);
    setNote('');
    load();
  };

  const card: React.CSSProperties = { background: '#fff', border: '1px solid var(--line)', borderRadius: 14, padding: 18, marginBottom: 14 };
  const btn = (bg: string, fg: string): React.CSSProperties => ({
    background: bg, color: fg, border: 'none', borderRadius: 999, padding: '9px 18px', fontSize: 14, fontWeight: 600, cursor: busy ? 'default' : 'pointer', opacity: busy ? 0.6 : 1
  });

  return (
    <div style={{ maxWidth: 780, margin: '0 auto' }}>
      <ReportsAndPhotos />
      <h2 style={{ fontFamily: serif, fontSize: 22, fontWeight: 600, margin: '0 0 4px' }}>Verification review</h2>
      <p style={{ color: 'var(--text-quiet)', fontSize: 14, lineHeight: 1.6, margin: '0 0 18px' }}>
        Submissions a member escalated, or that the automated check couldn't settle. Opening a document is recorded against your account.
      </p>

      {msg && (
        <div style={{ background: 'var(--warn-bg)', border: '1px solid var(--warn-line)', color: 'var(--warn-text)', borderRadius: 12, padding: '10px 14px', fontSize: 14, marginBottom: 14 }}>{msg}</div>
      )}

      {items === null ? (
        <p style={{ color: 'var(--text-quiet)', fontSize: 14 }}>Loading…</p>
      ) : failed ? (
        <div style={{ ...card, textAlign: 'center' }}>
          <p style={{ margin: '0 0 12px', color: 'var(--ink-soft)', fontSize: 15 }}>Couldn't load the queue.</p>
          <button onClick={load} style={btn('#fff', 'var(--ink-soft)')}>Try again</button>
        </div>
      ) : items.length === 0 ? (
        <div style={{ ...card, textAlign: 'center', color: 'var(--text-quiet)', fontSize: 15 }}>
          Nothing waiting. Escalations and unresolved checks show up here.
        </div>
      ) : (
        items.map((it) => (
          <div key={it.verificationId} style={card}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
              <div>
                <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>{it.memberName}</h3>
                <p style={{ fontSize: 14, color: 'var(--text-quiet)', margin: '3px 0 0' }}>
                  Claims: {it.statusClaimed === 'divorced' ? 'divorced' : 'legally separated'} · automated result: {it.status.replace(/_/g, ' ')}
                </p>
                <p style={{ fontSize: 14, color: 'var(--text-quiet)', margin: '3px 0 0' }}>
                  {it.reason} · submitted {new Date(it.submittedAt).toLocaleDateString()}
                </p>
              </div>
              <button onClick={() => setOpenId(openId === it.verificationId ? null : it.verificationId)} style={btn('var(--sand)', 'var(--ink-soft)')}>
                {openId === it.verificationId ? 'Close' : 'Review'}
              </button>
            </div>

            {it.memberMessage && (
              <p style={{ background: 'var(--cream)', borderRadius: 10, padding: '10px 12px', fontSize: 14, color: 'var(--ink-soft)', margin: '12px 0 0', lineHeight: 1.55 }}>
                “{it.memberMessage}”
              </p>
            )}

            {openId === it.verificationId && (
              <div style={{ marginTop: 14, borderTop: '1px solid #F5F1ED', paddingTop: 14 }}>
                {it.documentPurged ? (
                  <p style={{ fontSize: 14, color: 'var(--warn-text)', margin: '0 0 12px' }}>
                    The document has been deleted under the 90-day retention rule. Decide on what the member has told you, or ask them to resubmit.
                  </p>
                ) : (
                  <button onClick={() => viewDocument(it.verificationId)} style={{ ...btn('#fff', 'var(--ink-soft)'), border: '1px solid var(--line-strong)', display: 'inline-flex', alignItems: 'center', gap: 7, marginBottom: 12 }}>
                    <Ic name="description" size={16} />
                    Open document
                  </button>
                )}

                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Note — why this decision. Required unless approving."
                  rows={3}
                  style={{ width: '100%', boxSizing: 'border-box', background: 'var(--cream)', border: '1.5px solid transparent', borderRadius: 12, padding: '10px 12px', fontSize: 14, outline: 'none', resize: 'vertical', fontFamily: 'inherit' }}
                />

                <div style={{ display: 'flex', gap: 10, marginTop: 12, flexWrap: 'wrap' }}>
                  <button disabled={busy} onClick={() => decide(it.verificationId, 'approved')} style={btn('var(--good-text)', '#fff')}>Approve</button>
                  <button disabled={busy} onClick={() => decide(it.verificationId, 'more_info_needed')} style={btn('var(--sand)', 'var(--ink-soft)')}>Needs more info</button>
                  <button disabled={busy} onClick={() => decide(it.verificationId, 'rejected')} style={btn('#fff', 'var(--brand-dark)')}>Reject</button>
                </div>
              </div>
            )}
          </div>
        ))
      )}
    </div>
  );
}

/** Member reports and photos waiting for approval. */
function ReportsAndPhotos() {
  const [reports, setReports] = useState<ReportItem[] | null>(null);
  const [photos, setPhotos] = useState<PhotoItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [msg, setMsg] = useState('');
  const load = useCallback(() => {
    void Promise.all([fetchReports(), fetchPhotoQueue()]).then(([r, p]) => {
      setReports(r ?? []);
      setPhotos(p ?? []);
      setFailed(!r || !p);
    });
  }, []);
  useEffect(load, [load]);
  const done = (error: string | null, ok: string) => {
    setMsg(error ?? ok);
    load();
  };
  const card: React.CSSProperties = { background: '#fff', border: '1px solid var(--line)', borderRadius: 14, padding: 18, marginBottom: 14 };
  const btn = (bg: string, fg: string): React.CSSProperties => ({ background: bg, color: fg, border: '1px solid var(--line-strong)', borderRadius: 999, padding: '9px 16px', fontSize: 14, fontWeight: 600, cursor: 'pointer' });
  const h2: React.CSSProperties = { fontFamily: serif, fontSize: 22, fontWeight: 600, margin: '0 0 12px' };
  return (
    <>
      {msg && <p role="status" style={{ background: 'var(--warn-bg)', border: '1px solid var(--warn-line)', color: 'var(--warn-text)', borderRadius: 12, padding: '10px 14px', fontSize: 14 }}>{msg}</p>}
      {failed && <p style={{ color: 'var(--danger)', fontSize: 14 }}>Couldn't load everything. <button onClick={load} style={btn('#fff', 'var(--ink-soft)')}>Try again</button></p>}
      <h2 style={h2}>Reports{reports ? ` (${reports.length})` : ''}</h2>
      {reports?.length === 0 && !failed && <div style={{ ...card, color: 'var(--text-quiet)', fontSize: 15 }}>No open reports.</div>}
      {reports?.map((r) => (
        <div key={r.report_id} style={card}>
          <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>{r.reported_name}: {REPORT_REASONS.find(([v]) => v === r.reason)?.[1] ?? r.reason}</h3>
          <p style={{ fontSize: 14, color: 'var(--text-quiet)', margin: '4px 0 10px' }}>Reported by {r.reporter_name} · {r.kind} · {new Date(r.created_at).toLocaleString()}</p>
          {r.details && <p style={{ fontSize: 15, margin: '0 0 10px', lineHeight: 1.55 }}>{r.details}</p>}
          {r.context && <p style={{ background: 'var(--cream)', borderRadius: 10, padding: '10px 12px', fontSize: 14, margin: '0 0 12px', whiteSpace: 'pre-wrap', lineHeight: 1.55 }}>{r.context}</p>}
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button style={btn('#fff', 'var(--ink-soft)')} onClick={async () => done(await resolveReport(r.report_id, 'dismiss'), 'Dismissed.')}>Dismiss</button>
            {(r.kind === 'post' || r.kind === 'comment') && <button style={btn('var(--sand)', 'var(--ink-soft)')} onClick={async () => done(await resolveReport(r.report_id, 'remove_content'), 'Removed.')}>Remove {r.kind}</button>}
            <button style={btn('var(--brand-dark)', '#fff')} onClick={async () => window.confirm(`Ban ${r.reported_name}?`) && done(await resolveReport(r.report_id, 'ban'), 'Banned.')}>Ban member</button>
          </div>
        </div>
      ))}
      <h2 style={{ ...h2, marginTop: 28 }}>Photos to approve{photos ? ` (${photos.length})` : ''}</h2>
      {photos?.length === 0 && !failed && <div style={{ ...card, color: 'var(--text-quiet)', fontSize: 15 }}>No photos waiting.</div>}
      {photos?.map((p) => (
        <div key={p.photo_id} style={{ ...card, display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
          {p.url && <img src={p.url} alt={`Submitted by ${p.member_name}`} style={{ width: 150, height: 150, objectFit: 'cover', borderRadius: 12 }} />}
          <div>
            <h3 style={{ fontSize: 16, margin: '0 0 12px' }}>{p.member_name}</h3>
            <div style={{ display: 'flex', gap: 10 }}>
              <button style={btn('var(--good-text)', '#fff')} onClick={async () => done(await decidePhoto(p.photo_id, 'approved'), 'Photo approved.')}>Approve</button>
              <button style={btn('#fff', 'var(--brand-dark)')} onClick={async () => done(await decidePhoto(p.photo_id, 'rejected'), 'Photo rejected.')}>Reject</button>
            </div>
          </div>
        </div>
      ))}
      <div style={{ height: 14 }} />
    </>
  );
}
