import { botCheckToken, plainAuthError } from './botCheck';
import { isNative, SITE_URL } from './native';
import { SUPABASE_AUTH_SETTINGS_URL, supabase } from './supabaseClient';
import { initialsAvatar, profileFromMember, type MemberRow, type Post, type Profile } from './data';
import { metroBySlug } from './launchMarkets';
import type { CoParenting, CustodySchedule, DivorceStage, KidsAgeBand, WantsMoreKids } from './journey';
import { emptyProfile, type UserProfile } from './matchmaker';
import { clearReferral, storedReferral } from './referral';

/**
 * The signup wizard's answers.
 *
 * They have to outlive the page: confirming an email or signing in with Google
 * both come back to a fresh load, and holding them only in React state meant
 * every member arrived with no gender, preference, stage or location — which is
 * why nobody could be matched. Kept in localStorage for the Google round trip
 * and in the auth metadata for a confirmation link opened on another device.
 */
export interface SignupAnswers {
  intent?: string;
  gender?: 'man' | 'woman';
  seeking?: 'men' | 'women' | 'anyone';
  postal?: string;
  metro?: string | null;
  stage?: DivorceStage | null;
  termsVersion?: string;
}
const SIGNUP_KEY = 'haply.signup';
export function rememberSignup(a: SignupAnswers): void {
  try {
    localStorage.setItem(SIGNUP_KEY, JSON.stringify(a));
  } catch {
    /* private mode: the metadata copy still covers email signups */
  }
}
export function recallSignup(u: DbUser): SignupAnswers {
  try {
    const raw = localStorage.getItem(SIGNUP_KEY);
    if (raw) return JSON.parse(raw) as SignupAnswers;
  } catch {
    /* fall through */
  }
  return u.signup ?? {};
}
export function forgetSignup(): void {
  try {
    localStorage.removeItem(SIGNUP_KEY);
  } catch {
    /* nothing stored */
  }
}

export interface DbUser {
  id: string;
  name: string;
  email: string;
  signup?: SignupAnswers;
}

function toDbUser(u: { id: string; email?: string; user_metadata?: Record<string, unknown> } | null): DbUser | null {
  if (!u) return null;
  const email = u.email || '';
  const metaName = typeof u.user_metadata?.name === 'string' ? (u.user_metadata.name as string) : '';
  const name = metaName || email.split('@')[0] || 'Member';
  const signup = u.user_metadata?.signup;
  return { id: u.id, name: name.charAt(0).toUpperCase() + name.slice(1), email, signup: signup && typeof signup === 'object' ? (signup as SignupAnswers) : undefined };
}

export async function fetchSession(): Promise<DbUser | null> {
  try {
    const { data } = await supabase.auth.getSession();
    return toDbUser(data.session?.user ?? null);
  } catch {
    return null;
  }
}

export function onAuth(cb: (u: DbUser | null) => void, onRecovery?: () => void): () => void {
  const { data } = supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY') onRecovery?.();
    // Supabase holds a lock while this callback runs, so any query made inside
    // it can deadlock. Let it return first.
    setTimeout(() => cb(toDbUser(session?.user ?? null)), 0);
  });
  return () => data.subscription.unsubscribe();
}

export async function signUpEmail(name: string, email: string, password: string, signup: SignupAnswers): Promise<{ user?: DbUser; needsConfirm?: boolean; error?: string }> {
  const captchaToken = await botCheckToken();
  const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { name, signup }, emailRedirectTo: SITE_URL, captchaToken } });
  if (error) return { error: plainAuthError(error.message) };
  if (!data.session) return { needsConfirm: true };
  return { user: toDbUser(data.user)! };
}

export async function signInEmail(email: string, password: string): Promise<{ user?: DbUser; error?: string }> {
  const captchaToken = await botCheckToken();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password, options: { captchaToken } });
  if (error) return { error: error.message === 'Invalid login credentials' ? 'Email or password is incorrect.' : plainAuthError(error.message) };
  return { user: toDbUser(data.user)! };
}

export async function signInProvider(provider: 'google' | 'facebook' | 'apple'): Promise<{ error?: string }> {
  const { error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo: window.location.origin } });
  return error ? { error: error.message } : {};
}

export async function sendPasswordReset(email: string): Promise<string | null> {
  const captchaToken = await botCheckToken();
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: SITE_URL, captchaToken });
  return error ? plainAuthError(error.message) : null;
}
export async function updatePassword(password: string): Promise<string | null> {
  const { error } = await supabase.auth.updateUser({ password });
  return error ? error.message : null;
}

/**
 * Which social sign-ins are actually switched on. A button for one that isn't
 * sends the member to a raw error page, so only offer what the server reports.
 */
export async function fetchProviders(): Promise<{ google: boolean; facebook: boolean; apple: boolean }> {
  // Google refuses to sign people in from inside an app's web view.
  if (isNative) return { google: false, facebook: false, apple: false };
  try {
    const res = await fetch(SUPABASE_AUTH_SETTINGS_URL);
    const ext = ((await res.json()) as { external?: Record<string, boolean> }).external ?? {};
    return { google: !!ext.google, facebook: !!ext.facebook, apple: !!ext.apple };
  } catch {
    return { google: true, facebook: false, apple: false };
  }
}

export async function signOutBackend(): Promise<void> {
  try {
    await supabase.auth.signOut();
  } catch {
    /* already signed out */
  }
}

/** Current version of the site-wide Terms of Service / Privacy Policy a member agrees to at signup. */
export const TERMS_VERSION = '2026-07-v1';

/** Update, not upsert: the row must exist, and a silent insert hid failures. */
export async function acceptTerms(uid: string, version: string = TERMS_VERSION): Promise<boolean> {
  try {
    const { data, error } = await supabase.from('profiles').update({ terms_accepted_at: new Date().toISOString(), terms_version: version }).eq('id', uid).select('id');
    return !error && !!data?.length;
  } catch {
    return false;
  }
}

export async function touchActive(uid: string): Promise<void> {
  try {
    await supabase.from('profiles').update({ last_active: new Date().toISOString() }).eq('id', uid);
  } catch {
    /* only affects ordering */
  }
}

interface ProfileRow {
  id: string;
  name: string;
  terms_accepted_at: string | null;
  gender: string | null;
  seeking: string | null;
  age: number | null;
  city: string | null;
  kids: string | null;
  interests: string[] | null;
  pref_local: boolean | null;
  pref_same_age: boolean | null;
  pref_kids_ok: boolean | null;
  intro: string | null;
  custom_intro: boolean | null;
  dating_on: boolean | null;
  community_on: boolean | null;
  divorce_verified: boolean | null;
  divorce_status: string | null;
  divorce_verified_at: string | null;
  metro: string | null;
  divorce_stage: string | null;
  kids_at_home: boolean | null;
  kids_age_bands: string[] | null;
  custody_schedule: string | null;
  wants_more_kids: string | null;
}

export type ClaimedStatus = 'divorced' | 'legally_separated';

export interface VerificationInfo {
  divorceVerified: boolean;
  divorceStatus: ClaimedStatus | null;
  divorceVerifiedAt: string | null;
}

export interface JourneyInfo {
  metro: string | null;
  stage: DivorceStage | null;
  coParenting: CoParenting;
}

export interface LoadedProfile {
  name: string;
  termsAccepted: boolean;
  profile: UserProfile;
  datingOn: boolean;
  communityOn: boolean;
  verification: VerificationInfo;
  journey: JourneyInfo;
}

/**
 * 'missing' and 'error' must stay distinct: treating a failed read as a new
 * account would overwrite an existing member's profile with blanks.
 */
export async function loadProfile(uid: string): Promise<LoadedProfile | 'missing' | 'error'> {
  try {
    const { data, error } = await supabase.from('profiles').select('*').eq('id', uid).maybeSingle<ProfileRow>();
    if (error) return 'error';
    if (!data) return 'missing';
    return {
      name: data.name,
      termsAccepted: !!data.terms_accepted_at,
      profile: {
        ...emptyProfile(),
        age: data.age ?? undefined,
        gender: (data.gender as UserProfile['gender']) ?? undefined,
        seeking: (data.seeking as UserProfile['seeking']) ?? undefined,
        city: data.city ?? undefined,
        kids: data.kids ?? undefined,
        interests: data.interests ?? [],
        prefLocal: data.pref_local ?? undefined,
        prefSameAge: data.pref_same_age ?? undefined,
        prefKidsOk: data.pref_kids_ok ?? undefined,
        intro: data.intro ?? undefined,
        customIntro: data.custom_intro ?? undefined
      },
      datingOn: data.dating_on ?? false,
      communityOn: data.community_on ?? true,
      verification: {
        divorceVerified: data.divorce_verified ?? false,
        divorceStatus: (data.divorce_status as ClaimedStatus) ?? null,
        divorceVerifiedAt: data.divorce_verified_at ?? null
      },
      journey: {
        metro: data.metro ?? null,
        stage: (data.divorce_stage as DivorceStage) ?? null,
        coParenting: {
          kidsAtHome: data.kids_at_home ?? undefined,
          kidsAgeBands: (data.kids_age_bands as KidsAgeBand[]) ?? undefined,
          custodySchedule: (data.custody_schedule as CustodySchedule) ?? undefined,
          wantsMoreKids: (data.wants_more_kids as WantsMoreKids) ?? undefined
        }
      }
    };
  } catch {
    return 'error';
  }
}

export async function saveCommunityOn(uid: string, on: boolean): Promise<boolean> {
  const { error } = await supabase.from('profiles').update({ community_on: on }).eq('id', uid);
  return !error;
}

export interface SaveProfileExtras {
  intent?: string;
  postal?: string;
  metro?: string | null;
  stage?: DivorceStage | null;
  coParenting?: CoParenting;
}

export async function saveProfile(uid: string, name: string, p: UserProfile, datingOn: boolean, extras: SaveProfileExtras = {}): Promise<boolean> {
  const { intent, postal, metro, stage, coParenting } = extras;
  // First write after signup carries the partner code that brought them here.
  const { code: referralCode, source: referralSource } = storedReferral();
  try {
    const { error } = await supabase.from('profiles').upsert({
      id: uid,
      name,
      gender: p.gender ?? null,
      seeking: p.seeking ?? null,
      age: p.age ?? null,
      city: p.city ?? null,
      kids: p.kids ?? null,
      interests: p.interests,
      pref_local: p.prefLocal ?? false,
      pref_same_age: p.prefSameAge ?? false,
      pref_kids_ok: p.prefKidsOk ?? false,
      intro: p.intro ?? null,
      custom_intro: p.customIntro ?? false,
      dating_on: datingOn,
      ...(intent ? { intent } : {}),
      ...(postal ? { postal } : {}),
      ...(metro !== undefined ? { metro } : {}),
      ...(stage !== undefined ? { divorce_stage: stage } : {}),
      ...(coParenting
        ? {
            kids_at_home: coParenting.kidsAtHome ?? null,
            kids_age_bands: coParenting.kidsAgeBands ?? null,
            custody_schedule: coParenting.custodySchedule ?? null,
            wants_more_kids: coParenting.wantsMoreKids ?? null
          }
        : {}),
      // Source is recorded even with no partner code — the switch landing page
      // has a source but no code, and it still needs to be measurable.
      ...(referralCode || referralSource ? { referral_code: referralCode, referral_source: referralSource } : {}),
      updated_at: new Date().toISOString()
    });
    // Only drop the stored attribution once it is safely on the row, so a
    // failed write doesn't silently lose a partner's credit.
    if (error) return false;
    if (referralCode || referralSource) clearReferral();
    return true;
  } catch {
    return false;
  }
}

/**
 * Someone outside a launch metro. We take an email and where they are, so the
 * next market is chosen from demand rather than intuition.
 */
export async function joinWaitlist(email: string, postal: string, metroRequested?: string): Promise<{ ok?: boolean; error?: string }> {
  const { code } = storedReferral();
  try {
    const { error } = await supabase.from('waitlist').insert({
      email: email.trim().toLowerCase(),
      postal: postal.trim() || null,
      metro_requested: metroRequested ?? null,
      referral_code: code
    });
    // Already on the list is a success from the member's point of view.
    if (error && !/duplicate|unique/i.test(error.message)) return { error: error.message };
    return { ok: true };
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'unknown' };
  }
}

function timeAgo(iso: string): string {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 90) return 'Just now';
  if (s < 3600) return `${Math.round(s / 60)} minutes ago`;
  if (s < 86400) return `${Math.round(s / 3600)} hours ago`;
  return `${Math.round(s / 86400)} days ago`;
}

interface PostRow {
  id: number;
  user_id: string | null;
  author_name: string;
  cat: string;
  title: string;
  body: string;
  pinned: boolean;
  created_at: string;
  post_likes: { count: number }[];
  comments: { count: number }[];
}

export async function fetchPosts(uid?: string): Promise<{ posts: Post[]; myLikes: Record<number, boolean> } | null> {
  try {
    const { data, error } = await supabase
      .from('posts')
      .select('id, user_id, author_name, cat, title, body, pinned, created_at, post_likes(count), comments(count)')
      .order('pinned', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(50);
    if (error || !data) return null;
    const myLikes: Record<number, boolean> = {};
    if (uid) {
      const { data: likes } = await supabase.from('post_likes').select('post_id').eq('user_id', uid);
      for (const l of likes ?? []) myLikes[l.post_id as number] = true;
    }
    const posts: Post[] = (data as unknown as PostRow[]).map((r) => ({
      id: r.id,
      name: r.author_name,
      userId: r.user_id ?? undefined,
      cat: r.cat,
      time: r.pinned ? 'Pinned' : timeAgo(r.created_at),
      title: r.title,
      body: r.body,
      // the UI adds +1 for the viewer's own like, so keep base counts exclusive of it
      likes: Math.max(0, (r.post_likes?.[0]?.count ?? 0) - (myLikes[r.id] ? 1 : 0)),
      comments: r.comments?.[0]?.count ?? 0
    }));
    return { posts, myLikes };
  } catch {
    return null;
  }
}

export async function createPost(uid: string, authorName: string, cat: string, title: string, body: string): Promise<Post | null> {
  try {
    const { data, error } = await supabase
      .from('posts')
      .insert({ user_id: uid, author_name: authorName, cat, title, body })
      .select('id, author_name, cat, title, body, created_at')
      .single();
    if (error || !data) return null;
    return { id: data.id, name: data.author_name, userId: uid, cat: data.cat, time: 'Just now', title: data.title, body: data.body, likes: 0, comments: 0 };
  } catch {
    return null;
  }
}

export async function setPostLike(postId: number, uid: string, liked: boolean): Promise<void> {
  try {
    if (liked) await supabase.from('post_likes').upsert({ post_id: postId, user_id: uid });
    else await supabase.from('post_likes').delete().eq('post_id', postId).eq('user_id', uid);
  } catch {
    /* optimistic UI already applied */
  }
}

export interface Comment {
  id: number;
  postId: number;
  name: string;
  userId: string;
  body: string;
  time: string;
}

interface CommentRow {
  id: number;
  post_id: number;
  author_name: string;
  user_id: string;
  body: string;
  created_at: string;
}

export async function fetchComments(postId: number): Promise<Comment[] | null> {
  try {
    const { data, error } = await supabase
      .from('comments')
      .select('id, post_id, author_name, user_id, body, created_at')
      .eq('post_id', postId)
      .order('created_at', { ascending: true });
    if (error || !data) return null;
    return (data as CommentRow[]).map((r) => ({ id: r.id, postId: r.post_id, name: r.author_name, userId: r.user_id, body: r.body, time: timeAgo(r.created_at) }));
  } catch {
    return null;
  }
}

export async function createComment(postId: number, uid: string, authorName: string, body: string): Promise<Comment | null> {
  try {
    const { data, error } = await supabase
      .from('comments')
      .insert({ post_id: postId, user_id: uid, author_name: authorName, body })
      .select('id, post_id, author_name, user_id, body, created_at')
      .single();
    if (error || !data) return null;
    return { id: data.id, postId: data.post_id, name: data.author_name, userId: data.user_id, body: data.body, time: 'Just now' };
  } catch {
    return null;
  }
}

export interface PublicProfile {
  name: string;
  age?: number;
  city?: string;
  kids?: string;
  intro?: string;
  interests: string[];
  divorceVerified: boolean;
  divorceStatus: ClaimedStatus | null;
}

/**
 * Read-only card shown when tapping another real member's name in the community.
 * Goes through the `get_community_profile` RPC rather than querying `profiles`
 * directly — profiles are only readable row-by-row for yourself or a mutual
 * verified dating match, so a plain select here would silently return nothing
 * for most members. The RPC is a SECURITY DEFINER function scoped to return
 * only these safe columns, never full rows (see migration
 * tighten_profile_read_policy) — including the verification badge, since
 * showing that badge to other members is the entire point of the feature.
 */
export async function fetchPublicProfile(uid: string): Promise<PublicProfile | null> {
  try {
    const { data, error } = await supabase.rpc('get_community_profile', { member_id: uid });
    const row = data?.[0];
    if (error || !row) return null;
    return {
      name: row.name,
      age: row.age ?? undefined,
      city: row.city ?? undefined,
      kids: row.kids ?? undefined,
      intro: row.intro ?? undefined,
      interests: row.interests ?? [],
      divorceVerified: row.divorce_verified ?? false,
      divorceStatus: (row.divorce_status as ClaimedStatus) ?? null
    };
  } catch {
    return null;
  }
}

/**
 * Every member the signed-in member is allowed to see in Discover.
 *
 * Goes through `get_discover_feed`, which is the only read path that returns
 * other people's profiles: the row policy on `profiles` limits a plain select to
 * your own row, so the RPC carries the gating instead — both sides verified,
 * target not banned, paused or dating-off, neither having blocked the other —
 * and returns an explicit column list rather than whole rows.
 *
 * The whole visible pool is fetched once and filtered in the browser. That keeps
 * the filter bar instant while adjusting a slider, and it is the only way the
 * radius, smoking, drinking and education filters can work at all, since those
 * are client-side notions with no column behind them. The RPC also takes the
 * coarse filters as arguments; start passing them, and paging with `total_count`,
 * when a metro outgrows one page.
 *
 * Returns null on failure so the caller can tell "couldn't load" from "nobody
 * matches yet" — an empty launch metro is a normal state here, not an error.
 */
export async function fetchDiscoverPool(): Promise<Profile[] | null> {
  try {
    const { data, error } = await supabase.rpc('get_discover_feed', { p_limit: 200 });
    if (error || !data) return null;
    const rows = data as MemberRow[];
    const urls = await signPhotos(rows.map((r) => r.photo_path));
    return rows.map((row) => {
      const m = metroBySlug(row.metro);
      const p = profileFromMember(row, m ? { lat: m.lat, lng: m.lng } : undefined);
      const url = row.photo_path ? urls[row.photo_path] : undefined;
      return url ? { ...p, image: url } : p;
    });
  } catch {
    return null;
  }
}

/**
 * Whether this account may skip verification.
 *
 * True only for rows deliberately inserted into test_accounts by SQL — the
 * table has RLS on and no policies, so it cannot be read or written through the
 * API, and no member can add themselves. The button this reveals is invisible
 * to everyone else, and the RPC behind it re-checks independently.
 */
export async function fetchCanBypassVerification(): Promise<boolean> {
  try {
    const { data, error } = await supabase.rpc('viewer_can_bypass_verification');
    return !error && data === true;
  } catch {
    return false;
  }
}

/** Mark this test account verified without a document. Test accounts only. */
export async function bypassVerification(status: ClaimedStatus = 'divorced'): Promise<{ ok?: boolean; error?: string }> {
  try {
    const { error } = await supabase.rpc('bypass_verification', { p_status: status });
    return error ? { error: error.message } : { ok: true };
  } catch {
    return { error: 'Could not skip verification.' };
  }
}

/* ------------------------------------------------------------------ */
/* Subscriptions                                                       */
/* ------------------------------------------------------------------ */

export interface Admirer {
  id: string;
  name: string;
  age?: number;
  city?: string;
  intro?: string;
  interests: string[];
  likedAt: string;
}

/**
 * How many people like you, and whether you may see who.
 *
 * The count is available to everyone — it names nobody, and it is the only
 * honest way to say what a subscription would actually get you. The identities
 * come from a separate call the database refuses unless you are subscribed.
 */
export async function fetchLikesInbox(): Promise<{ count: number; isSubscriber: boolean }> {
  try {
    const [countRes, subRes] = await Promise.all([
      supabase.rpc('count_who_liked_me'),
      supabase.rpc('viewer_is_subscriber')
    ]);
    return {
      count: typeof countRes.data === 'number' ? countRes.data : 0,
      isSubscriber: subRes.data === true
    };
  } catch {
    return { count: 0, isSubscriber: false };
  }
}

/** The admirers themselves. Returns an empty list for a non-subscriber. */
export async function fetchWhoLikedMe(): Promise<Admirer[] | null> {
  try {
    const { data, error } = await supabase.rpc('get_who_liked_me');
    if (error || !data) return null;
    return (data as AdmirerRow[]).map((r) => ({
      id: r.liker_id,
      name: r.name || 'Member',
      age: r.age ?? undefined,
      city: r.city ?? undefined,
      intro: r.intro ?? undefined,
      interests: r.interests ?? [],
      likedAt: r.liked_at
    }));
  } catch {
    return null;
  }
}

interface AdmirerRow {
  liker_id: string;
  name: string | null;
  age: number | null;
  city: string | null;
  intro: string | null;
  interests: string[] | null;
  liked_at: string;
}

/* ------------------------------------------------------------------ */
/* Verification review (admins only)                                   */
/* ------------------------------------------------------------------ */

export interface ReviewItem {
  verificationId: string;
  profileId: string;
  memberName: string;
  statusClaimed: ClaimedStatus;
  status: string;
  memberMessage?: string;
  submittedAt: string;
  escalatedAt?: string;
  documentPurged: boolean;
  reason: string;
}

/**
 * Whether the signed-in member may review verifications.
 *
 * Answered by the database, not by anything the client holds — the same
 * function guards every review RPC, so a forged "true" here reveals an empty
 * queue and nothing else.
 */
export async function fetchIsAdmin(): Promise<boolean> {
  try {
    const { data, error } = await supabase.rpc('viewer_is_admin');
    return !error && data === true;
  } catch {
    return false;
  }
}

/** Submissions a person is allowed to look at: escalated, or flagged for more info. */
export async function fetchReviewQueue(): Promise<ReviewItem[] | null> {
  try {
    const { data, error } = await supabase.rpc('get_review_queue');
    if (error || !data) return null;
    return (data as ReviewRow[]).map((r) => ({
      verificationId: r.verification_id,
      profileId: r.profile_id,
      memberName: r.member_name || 'Member',
      statusClaimed: r.status_claimed as ClaimedStatus,
      status: r.status,
      memberMessage: r.member_message ?? undefined,
      submittedAt: r.submitted_at,
      escalatedAt: r.escalated_at ?? undefined,
      documentPurged: r.document_purged,
      reason: r.reason
    }));
  } catch {
    return null;
  }
}

interface ReviewRow {
  verification_id: string;
  profile_id: string;
  member_name: string | null;
  status_claimed: string;
  status: string;
  member_message: string | null;
  submitted_at: string;
  escalated_at: string | null;
  document_purged: boolean;
  reason: string;
}

/**
 * A short-lived link to the decree.
 *
 * The RPC decides whether this submission is one a person may open and records
 * that it happened; only then does the storage layer — which enforces the same
 * rule again — sign a URL. The link lasts minutes, and is never stored.
 */
export async function openVerificationDocument(verificationId: string): Promise<{ url?: string; error?: string }> {
  try {
    const { data: path, error } = await supabase.rpc('open_verification_document', { p_verification_id: verificationId });
    if (error || !path) return { error: error?.message || 'This document is no longer available.' };
    const { data: signed, error: signErr } = await supabase.storage.from('verification-docs').createSignedUrl(path as string, 300);
    if (signErr || !signed?.signedUrl) return { error: signErr?.message || 'Could not open the document.' };
    return { url: signed.signedUrl };
  } catch {
    return { error: 'Could not open the document.' };
  }
}

export async function decideVerification(
  verificationId: string,
  decision: 'approved' | 'rejected' | 'more_info_needed',
  note: string
): Promise<{ ok?: boolean; error?: string }> {
  try {
    const { error } = await supabase.rpc('decide_verification', {
      p_verification_id: verificationId,
      p_decision: decision,
      p_note: note || null
    });
    return error ? { error: error.message } : { ok: true };
  } catch {
    return { error: 'Could not save that decision.' };
  }
}

/* ------------------------------------------------------------------ */
/* Likes, matches and messages                                         */
/* ------------------------------------------------------------------ */

/** A live match: who it's with, and enough of the last message to list it. */
export interface MatchSummary {
  matchId: string;
  profile: Profile;
  matchedAt: string;
  lastBody?: string;
  lastAt?: string;
  lastSenderId?: string;
  unread: number;
}

export interface DbMessage {
  id: string;
  senderId: string;
  body: string;
  createdAt: string;
}

/**
 * Record a like or a pass.
 *
 * Both are stored: a pass is how Discover knows not to show someone again, and
 * the unique constraint on the pair means answering twice is a no-op rather
 * than an error. Whether this created a match is not something the client can
 * work out for itself — a member can only read their own likes, so the other
 * person's is invisible by design — so the answer comes from re-reading the
 * match list, which the caller needs refreshed anyway.
 */
export async function sendLikeAction(targetId: string, action: 'like' | 'pass'): Promise<{ matches: MatchSummary[]; newMatch: boolean } | null> {
  try {
    const { error } = await supabase.from('likes').upsert(
      { liker_id: (await supabase.auth.getUser()).data.user?.id, liked_id: targetId, action },
      { onConflict: 'liker_id,liked_id' }
    );
    if (error) return null;
    const matches = (await fetchMatches()) ?? [];
    return { matches, newMatch: action === 'like' && matches.some((m) => m.profile.id === targetId) };
  } catch {
    return null;
  }
}

/**
 * Everyone this member has already answered, so Discover and the grid agree
 * about who has been dealt with. The feed excludes them server-side too; this
 * is what keeps the like and pass buttons in the right state for anyone still
 * on screen.
 */
export async function fetchMyLikeActions(): Promise<{ liked: string[]; passed: string[] } | null> {
  try {
    const { data, error } = await supabase.from('likes').select('liked_id, action');
    if (error || !data) return null;
    return {
      liked: data.filter((r) => r.action === 'like').map((r) => r.liked_id as string),
      passed: data.filter((r) => r.action === 'pass').map((r) => r.liked_id as string)
    };
  } catch {
    return null;
  }
}

/**
 * Live matches with the other member's card.
 *
 * Goes through get_my_matches rather than the profiles table: holding a match
 * row does not let you read the other person's profile, since that policy is
 * own-row-only. Matched members are also deliberately absent from the discover
 * feed, so this is the only place their details come from.
 */
export async function fetchMatches(): Promise<MatchSummary[] | null> {
  try {
    const { data, error } = await supabase.rpc('get_my_matches');
    if (error || !data) return null;
    const rows = data as MatchRow[];
    const urls = await signPhotos(rows.map((r) => r.photo_path));
    return rows.map((row) => ({
      matchId: row.match_id,
      matchedAt: row.matched_at,
      lastBody: row.last_body ?? undefined,
      lastAt: row.last_at ?? undefined,
      lastSenderId: row.last_sender_id ?? undefined,
      unread: Number(row.unread_count ?? 0),
      profile: {
        id: row.other_id,
        name: row.name || 'Member',
        // Gender isn't returned: you already know who you matched with, and the
        // card doesn't show it. Defaulted rather than guessed at.
        gender: 'woman',
        age: row.age ?? 0,
        location: row.city || '',
        image: (row.photo_path && urls[row.photo_path]) || initialsAvatar(row.name || 'Member', row.other_id),
        bio: row.intro || '',
        divorceYear: 0,
        interests: row.interests ?? [],
        divorceVerified: true
      }
    }));
  } catch {
    return null;
  }
}

interface MatchRow {
  match_id: string;
  other_id: string;
  name: string | null;
  age: number | null;
  city: string | null;
  intro: string | null;
  interests: string[] | null;
  matched_at: string;
  last_body: string | null;
  last_at: string | null;
  last_sender_id: string | null;
  unread_count: number;
  photo_path: string | null;
}

export async function fetchMessages(matchId: string): Promise<DbMessage[] | null> {
  try {
    const { data, error } = await supabase
      .from('messages')
      .select('id, sender_id, body, created_at')
      .eq('match_id', matchId)
      // Newest 200, then flipped: ascending with a limit froze long
      // conversations at their first 200 messages.
      .order('created_at', { ascending: false })
      .limit(200);
    if (error || !data) return null;
    return data.reverse().map((m) => ({ id: m.id as string, senderId: m.sender_id as string, body: m.body as string, createdAt: m.created_at as string }));
  } catch {
    return null;
  }
}

export async function sendMessage(matchId: string, body: string): Promise<boolean> {
  try {
    const uid = (await supabase.auth.getUser()).data.user?.id;
    if (!uid) return false;
    const { error } = await supabase.from('messages').insert({ match_id: matchId, sender_id: uid, body });
    return !error;
  } catch {
    return false;
  }
}

/** Clear the unread count on everything the other person sent in this match. */
export async function markMatchRead(matchId: string): Promise<void> {
  try {
    const uid = (await supabase.auth.getUser()).data.user?.id;
    if (!uid) return;
    await supabase.from('messages').update({ read_at: new Date().toISOString() }).eq('match_id', matchId).neq('sender_id', uid).is('read_at', null);
  } catch {
    /* a stale unread badge is not worth surfacing */
  }
}

/** Match and message emails. Null means it couldn't be read, so the switch isn't shown in a state that may be wrong. */
export async function getEmailAlerts(): Promise<boolean | null> {
  const { data, error } = await supabase.rpc('get_email_alerts');
  return error || typeof data !== 'boolean' ? null : data;
}
export async function setEmailAlerts(on: boolean): Promise<boolean> {
  const { error } = await supabase.rpc('set_email_alerts', { p_on: on });
  return !error;
}
/** From the link in an email, so it works without logging in. */
export async function unsubscribeAlerts(token: string): Promise<'off' | 'unknown' | 'error'> {
  const { data, error } = await supabase.rpc('unsubscribe_alerts', { p_token: token });
  return error ? 'error' : data === true ? 'off' : 'unknown';
}

/** Current version of the divorce-verification-specific consent (AI processing + public badge display) shown before upload. */
export const VERIFICATION_CONSENT_VERSION = '2027-01-v3';

export interface VerificationSubmission {
  id: string;
  status: 'pending' | 'approved' | 'rejected' | 'more_info_needed';
  statusClaimed: ClaimedStatus;
  /** Internal rationale. Kept for the support chat's context — not shown to the member. */
  reviewerNote: string | null;
  /** The explanation written for the member. This is what the UI displays. */
  memberMessage: string | null;
  escalatedAt: string | null;
  createdAt: string;
}

/** The member's most recent verification attempt, if any — drives what the onboarding card shows. */
export async function fetchLatestVerification(uid: string): Promise<VerificationSubmission | null> {
  try {
    const { data, error } = await supabase
      .from('divorce_verifications')
      .select('id, status, status_claimed, reviewer_note, member_message, escalated_at, created_at')
      .eq('profile_id', uid)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error || !data) return null;
    return {
      id: data.id,
      status: data.status,
      statusClaimed: data.status_claimed,
      reviewerNote: data.reviewer_note,
      memberMessage: data.member_message,
      escalatedAt: data.escalated_at,
      createdAt: data.created_at
    };
  } catch {
    return null;
  }
}

export interface DivorceVerificationFields {
  statusClaimed: ClaimedStatus;
  legalNameAtDivorce: string;
  currentLegalName?: string;
  dob: string;
  state: string;
  county: string;
  finalizationDateApprox: string;
}

/**
 * Uploads the decree to the private verification-docs bucket (member can write
 * their own folder, not read it back — only the edge function's service role
 * can), then invokes verify-divorce, which downloads it, runs the Claude
 * vision check, and writes the decision itself. See supabase/functions/
 * verify-divorce and src/DIVORCE_VERIFICATION_AGENT_PROMPT.md.
 */
export async function submitDivorceVerification(uid: string, fields: DivorceVerificationFields, file: File): Promise<{ status?: 'approved' | 'more_info_needed' | 'rejected'; message?: string; error?: string }> {
  try {
    const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
    const path = `${uid}/${Date.now()}.${ext}`;
    const { error: uploadError } = await supabase.storage.from('verification-docs').upload(path, file, { upsert: false });
    if (uploadError) return { error: uploadError.message };

    const { data, error } = await supabase.functions.invoke('verify-divorce', {
      body: { ...fields, documentPath: path, consentVersion: VERIFICATION_CONSENT_VERSION }
    });
    if (error) {
      // supabase-js reports every non-2xx with the same sentence; the reason is
      // in the response body.
      const body = await (error as { context?: Response }).context?.json?.().catch(() => null);
      return { error: typeof body?.error === 'string' ? body.error : error.message };
    }
    if (data?.error) return { error: data.error };
    if (!data?.result) return { error: 'no_result' };
    return { status: data.result.status, message: data.result.memberMessage || data.result.reasoning || '' };
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'unknown' };
  }
}

export interface AppealChatMessage {
  from: 'me' | 'agent';
  text: string;
}

/**
 * Records a member's request for a person to review an automated verification
 * decision. Deliberately not routed through the chat model — the right to human
 * review has to be exercisable directly, not granted at an AI's discretion.
 *
 * This marks escalated_at for someone to action. It is a logged request, not a
 * live handoff, so no copy anywhere may promise a response time.
 */
export async function requestHumanReview(verificationId: string): Promise<{ escalated?: boolean; error?: string }> {
  try {
    const { data, error } = await supabase.functions.invoke('verification-appeal-chat', {
      body: { verificationId, action: 'request_human_review' }
    });
    if (error) return { error: error.message };
    if (data?.error) return { error: data.error };
    return { escalated: !!data?.escalated };
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'unknown' };
  }
}

/**
 * Support chat for a member whose verification was rejected or needs more info —
 * helps them fix and resubmit. It may also record a human-review request; there
 * is no staffed review queue, so that is a logged intent, not a live handoff,
 * and neither this chat nor the UI may state a turnaround time.
 */
export async function appealChat(verificationId: string, messages: AppealChatMessage[]): Promise<{ reply?: string; escalated?: boolean; error?: string }> {
  try {
    const { data, error } = await supabase.functions.invoke('verification-appeal-chat', {
      body: { verificationId, messages: messages.map((m) => ({ role: m.from, text: m.text })) }
    });
    if (error) return { error: error.message };
    if (data?.error) return { error: data.error };
    return { reply: data?.reply, escalated: data?.escalated };
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'unknown' };
  }
}

/* ------------------------------------------------------------------ */
/* Photos                                                              */
/* ------------------------------------------------------------------ */

const signed: Record<string, { url: string; until: number }> = {};

/** Short-lived links for private photos, reused so polling doesn't reload images. */
async function signPhotos(paths: (string | null | undefined)[]): Promise<Record<string, string>> {
  const all = [...new Set(paths.filter((p): p is string => !!p))];
  const need = all.filter((p) => !signed[p] || signed[p].until < Date.now());
  if (need.length) {
    const { data } = await supabase.storage.from('photos').createSignedUrls(need, 3600);
    for (const d of data ?? []) if (d.path && d.signedUrl) signed[d.path] = { url: d.signedUrl, until: Date.now() + 50 * 60 * 1000 };
  }
  return Object.fromEntries(all.filter((p) => signed[p]).map((p) => [p, signed[p].url]));
}

export interface MyPhoto {
  url: string;
  moderation: 'pending' | 'approved' | 'rejected';
}

export async function fetchMyPhoto(uid: string): Promise<MyPhoto | null> {
  try {
    const { data } = await supabase.from('photos').select('storage_path, moderation').eq('profile_id', uid).eq('position', 0).maybeSingle();
    if (!data) return null;
    const url = (await signPhotos([data.storage_path as string]))[data.storage_path as string];
    return url ? { url, moderation: data.moderation as MyPhoto['moderation'] } : null;
  } catch {
    return null;
  }
}

/**
 * Re-encodes to a JPEG, by default no larger than 1200px. Besides size, this strips the
 * photo's metadata, which on a phone includes where it was taken.
 */
async function shrink(file: File, max = 1200, quality = 0.85): Promise<Blob | null> {
  const src = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = src;
    });
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k);
    c.height = Math.round(img.naturalHeight * k);
    c.getContext('2d')?.drawImage(img, 0, 0, c.width, c.height);
    return await new Promise((res) => c.toBlob(res, 'image/jpeg', quality));
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(src);
  }
}

const DOC_MAX_BYTES = 20_000_000;
/**
 * Gets a chosen decree into a form the document check can read. PDFs go as they
 * are. iPhone photos are often HEIC, or too large for the check, and used to
 * fail there with no useful message, so those become a JPEG still big enough to
 * read small print from.
 */
export async function prepareDocument(file: File): Promise<{ file?: File; error?: string }> {
  if (!file.size) return { error: "That file is empty. If it's in Google Drive or iCloud, open it there once so it downloads, then choose it again." };
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (file.type === 'application/pdf' || ext === 'pdf') {
    if (file.size > DOC_MAX_BYTES) return { error: 'That PDF is over 20 MB. Please choose a smaller one, or photos of the pages with the names, court and date.' };
    return { file: ext === 'pdf' ? file : new File([file], 'document.pdf', { type: 'application/pdf' }) };
  }
  const fits = { 'image/jpeg': ['jpg', 'jpeg'], 'image/png': ['png'], 'image/webp': ['webp'] }[file.type]?.includes(ext) && file.size < 3_000_000;
  if (fits) return { file };
  const blob = await shrink(file, 2400, 0.9);
  if (!blob) return { error: 'We can only read a PDF or a photo. If this is a Google Doc or Word file, save it as a PDF first.' };
  return { file: new File([blob], 'document.jpg', { type: 'image/jpeg' }) };
}

/** Returns a message to show on failure, or null when it worked. */
export async function uploadMyPhoto(uid: string, file: File): Promise<string | null> {
  const blob = await shrink(file);
  if (!blob) return "We couldn't read that image. Please try a JPEG or PNG.";
  try {
    const { data: old } = await supabase.from('photos').select('storage_path').eq('profile_id', uid).eq('position', 0).maybeSingle();
    const path = `${uid}/${Date.now()}.jpg`;
    const up = await supabase.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg' });
    if (up.error) return "Your photo didn't upload. Please try again.";
    const { error } = await supabase.from('photos').upsert({ profile_id: uid, position: 0, storage_path: path }, { onConflict: 'profile_id,position' });
    if (error) {
      await supabase.storage.from('photos').remove([path]);
      return "Your photo didn't save. Please try again.";
    }
    if (old?.storage_path) await supabase.storage.from('photos').remove([old.storage_path as string]);
    return null;
  } catch {
    return "Your photo didn't upload. Please try again.";
  }
}

/* ------------------------------------------------------------------ */
/* Safety                                                              */
/* ------------------------------------------------------------------ */

export type ReportReason = 'fake_profile' | 'harassment' | 'inappropriate_content' | 'underage' | 'scam' | 'offline_behavior' | 'not_divorced' | 'other';
export const REPORT_REASONS: [ReportReason, string][] = [
  ['scam', 'Asking for money or a scam'],
  ['harassment', 'Harassment or threats'],
  ['fake_profile', 'Fake profile or impersonation'],
  ['not_divorced', 'Not divorced or separated'],
  ['inappropriate_content', 'Inappropriate content'],
  ['underage', 'Seems underage'],
  ['offline_behavior', 'Something that happened in person'],
  ['other', 'Something else']
];
export interface ReportTarget {
  id: string;
  name: string;
  postId?: number;
  commentId?: number;
  matchId?: string;
}

export async function reportMember(uid: string, t: ReportTarget, reason: ReportReason, details: string): Promise<boolean> {
  try {
    const { error } = await supabase.from('reports').insert({
      reporter_id: uid, reported_id: t.id, reason, details: details || null,
      post_id: t.postId ?? null, comment_id: t.commentId ?? null, match_id: t.matchId ?? null
    });
    return !error;
  } catch {
    return false;
  }
}

export async function blockMemberRow(uid: string, id: string): Promise<boolean> {
  try {
    const { error } = await supabase.from('blocks').upsert({ blocker_id: uid, blocked_id: id }, { ignoreDuplicates: true });
    return !error;
  } catch {
    return false;
  }
}

export async function fetchBlocked(): Promise<string[]> {
  try {
    const { data } = await supabase.from('blocks').select('blocked_id');
    return (data ?? []).map((r) => r.blocked_id as string);
  } catch {
    return [];
  }
}

export async function endMatch(matchId: string): Promise<boolean> {
  try {
    const { data, error } = await supabase.rpc('end_match', { p_match_id: matchId });
    return !error && data === true;
  } catch {
    return false;
  }
}

export async function deleteMyAccount(): Promise<boolean> {
  try {
    const { data, error } = await supabase.functions.invoke('delete-account', { body: {} });
    return !error && data?.deleted === true;
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ */
/* Moderation (admins only; every call is checked in the database)     */
/* ------------------------------------------------------------------ */

export interface ReportItem {
  report_id: string;
  reported_name: string;
  reporter_name: string;
  reason: string;
  details: string | null;
  context: string | null;
  kind: string;
  created_at: string;
}
export async function fetchReports(): Promise<ReportItem[] | null> {
  const { data, error } = await supabase.rpc('get_report_queue');
  return error ? null : (data as ReportItem[]);
}
export async function resolveReport(id: string, action: 'dismiss' | 'remove_content' | 'ban'): Promise<string | null> {
  const { error } = await supabase.rpc('resolve_report', { p_report_id: id, p_action: action });
  return error ? error.message : null;
}
export interface PhotoItem {
  photo_id: string;
  member_name: string;
  storage_path: string;
  url?: string;
}
export async function fetchPhotoQueue(): Promise<PhotoItem[] | null> {
  const { data, error } = await supabase.rpc('get_photo_queue');
  if (error) return null;
  const rows = data as PhotoItem[];
  const urls = await signPhotos(rows.map((r) => r.storage_path));
  return rows.map((r) => ({ ...r, url: urls[r.storage_path] }));
}
export async function decidePhoto(id: string, decision: 'approved' | 'rejected'): Promise<string | null> {
  const { error } = await supabase.rpc('decide_photo', { p_photo_id: id, p_decision: decision });
  return error ? error.message : null;
}
