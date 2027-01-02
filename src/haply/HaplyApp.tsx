import { EditProfile, EmailOff, NewPassword, ReportDialog, TermsGate } from './MemberTools';
import { useEffect, useRef, useState } from 'react';
import './styles.css';
import { appReferral, isNative, shareLink } from './native';
import { Welcome } from './Welcome';
import { CHAT_REPLIES, DEMO_PROFILES_ENABLED, INVITE_LINK, LIKES_BACK, POSTS, PROFILES, loadDemoProfiles, violatesLanguagePolicy, type Post, type Profile } from './data';
import { absorbMessage, buildIntros, countMatches, describeFilters, emptyProfile, matchmakerReply, profileReady, type Intro, type UserProfile } from './matchmaker';
import {
  acceptTerms,
  blockMemberRow,
  deleteMyAccount,
  endMatch,
  fetchBlocked,
  fetchMyPhoto,
  fetchProviders,
  forgetSignup,
  recallSignup,
  rememberSignup,
  reportMember,
  saveCommunityOn,
  sendPasswordReset,
  touchActive,
  uploadMyPhoto,
  type MyPhoto,
  type ReportReason,
  type ReportTarget,
  type SignupAnswers,
  appealChat,
  requestHumanReview,
  createComment,
  createPost,
  fetchComments,
  fetchCanBypassVerification,
  fetchDiscoverPool,
  fetchIsAdmin,
  fetchLatestVerification,
  fetchMatches,
  fetchMessages,
  fetchMyLikeActions,
  markMatchRead,
  sendLikeAction,
  sendMessage,
  fetchPosts,
  joinWaitlist,
  loadProfile,
  onAuth,
  saveProfile,
  setPostLike,
  signInEmail,
  signInProvider,
  signOutBackend,
  signUpEmail,
  submitDivorceVerification,
  TERMS_VERSION,
  type AppealChatMessage,
  type Comment,
  type DbUser,
  type DivorceVerificationFields,
  type JourneyInfo,
  type MatchSummary,
  type VerificationInfo,
  type VerificationSubmission
} from './backend';
import { datingAvailableForStage, type CoParenting, type DivorceStage } from './journey';
import { METRO_OUTSIDE, metroForPostal, type LaunchMetro } from './launchMarkets';
import { captureReferral } from './referral';
import { aiTurn } from './aiMatchmaker';
import type { ProfileTarget } from './avatars';
import { Landing } from './Landing';
import { GetStarted } from './GetStarted';
import { SwitchPage } from './SwitchPage';
import { CommunityPublic } from './CommunityPublic';
import { CommunityProfilePage } from './CommunityProfile';
import { Dashboard } from './Dashboard';
import { AuthModal, ChatDialog, DetailModal, LegalModal, MatchPop, Toast } from './Overlays';
import { IS_STAGING_BACKEND } from './supabaseClient';

export type Page = 'home' | 'get-started' | 'community' | 'dashboard' | 'community-profile' | 'switch';
export type CommSort = 'top' | 'new';
export type DashTab = 'community' | 'discover' | 'ai-match' | 'matches' | 'messages' | 'profile' | 'review';
export type Intent = '' | 'community' | 'dating' | 'both';
export type AuthType = 'login' | 'signup';
/**
 * How the Discover pool got to its current contents, so the empty grid can say
 * which kind of empty it is: still loading, failed to load, or genuinely nobody
 * here yet. 'idle' means we haven't asked — the member isn't verified, so there
 * is nothing to ask for.
 */
export type PoolState = 'idle' | 'loading' | 'ready' | 'error';

export interface User {
  name: string;
  email: string;
  id?: string;
}
export interface ChatMsg {
  from: 'me' | 'them';
  text: string;
  time: string;
}
const nowLabel = () => new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

export interface AiMsg {
  from: 'me' | 'ai';
  text: string;
  /** Results as of this turn, so scrolling back shows how the search narrowed. */
  intros?: Intro[];
  /** Hard filters that produced `intros`, in plain words. */
  filters?: string[];
  /** How many members cleared those filters in total. */
  total?: number;
  at?: string;
}
export interface GsErr {
  intent?: boolean;
  gender?: boolean;
  looking?: boolean;
  postal?: boolean;
  confirm?: boolean;
  stage?: boolean;
}

/** Everything the screens need: state + actions, mirroring the prototype's state machine. */
export interface H {
  user: User | null;
  userName: string;
  userEmail: string;
  userInitial: string;
  datingOn: boolean;
  /** Separate from dating: either, both or neither can be on. */
  communityOn: boolean;

  goHome: () => void;
  goGetStarted: () => void;
  goCommunity: () => void;
  goBackFromCommunity: () => void;
  scrollAnchor: (id: string) => void;
  stubPage: () => void;
  invite: () => void;
  pickGroup: (city: string) => void;
  rsvp: (name: string) => void;
  groupToast: () => void;
  settingsToast: () => void;

  openLogin: () => void;
  logout: () => void;

  gsIntent: Intent;
  pickIntent: (v: Intent) => void;
  gsGender: string;
  pickGender: (v: string) => void;
  gsLooking: string;
  pickLooking: (v: string) => void;
  gsPostal: string;
  setGsPostal: (v: string) => void;
  gsConfirm: boolean;
  toggleGsConfirm: () => void;
  gsErr: GsErr;
  gsContinue: () => void;
  /** Where this member is in the divorce journey — decides whether dating is offered at all. */
  gsStage: DivorceStage | '';
  pickStage: (v: DivorceStage) => void;
  /** Set once a postal code resolves outside every launch metro. */
  gsOutOfArea: boolean;
  gsWaitlistEmail: string;
  setGsWaitlistEmail: (v: string) => void;
  gsWaitlistDone: boolean;
  gsWaitlistSubmit: () => void;
  /** Create the account anyway — community is national, only dating waits. */
  gsJoinAnyway: () => void;
  gsBackToPostal: () => void;

  /** Metro, stage and co-parenting for the signed-in member. */
  journey: JourneyInfo;
  saveCoParenting: (c: CoParenting) => void;
  setStage: (s: DivorceStage) => void;
  /** Whether the dating half of the product is open to this member. */
  datingAvailable: boolean;
  /**
   * Why dating is closed, when it is. Stage and location are different answers
   * and the member deserves the real one — telling someone in Boise that their
   * divorce stage is the problem would be false.
   */
  datingBlockedBy: 'stage' | 'location' | null;

  /**
   * Whether this account may review verifications. Answered by the database,
   * never assumed — it only decides whether the tab is offered; every review
   * call is gated server-side regardless.
   */
  isAdmin: boolean;

  /**
   * Whether this member sees other people's photos blurred — true until their
   * own divorce is verified. Cosmetic only: the gate that matters is that they
   * cannot like anyone until they verify.
   */
  photosBlurred: boolean;
  /**
   * Reflect a test-account bypass locally so the UI updates without a reload.
   * The database has already been written by then; this only catches the client
   * up. It cannot grant anything on its own — the badge other members see comes
   * from the profile row, not from here.
   */
  markVerifiedForTesting: (status: 'divorced' | 'legally_separated') => void;

  authOpen: boolean;
  authType: AuthType;
  setAuthType: (t: AuthType) => void;
  authName: string;
  setAuthName: (v: string) => void;
  authEmail: string;
  setAuthEmail: (v: string) => void;
  authPassword: string;
  setAuthPassword: (v: string) => void;
  authTermsChecked: boolean;
  setAuthTermsChecked: (v: boolean) => void;
  authError: string;
  authSubmit: () => void;
  /** True while a log in, sign-up or reset is on its way. */
  authBusy: boolean;
  socialAuth: (provider: 'Google' | 'Facebook' | 'Apple') => void;
  closeAuth: () => void;
  providers: { google: boolean; facebook: boolean; apple: boolean };
  forgotPassword: () => void;

  editingProfile: boolean;
  openEditProfile: () => void;
  closeEditProfile: () => void;
  saveDetails: (name: string, p: UserProfile, postal: string) => Promise<boolean>;
  myPhoto: MyPhoto | null;
  /** Resolves to a message on failure, null on success. */
  uploadPhoto: (f: File) => Promise<string | null>;
  agreeToTerms: () => Promise<boolean>;
  deleteAccount: () => Promise<boolean>;

  reportTarget: ReportTarget | null;
  openReport: (t: ReportTarget) => void;
  closeReport: () => void;
  submitReport: (t: ReportTarget, reason: ReportReason, details: string, block: boolean) => Promise<boolean>;
  blockMember: (t: ReportTarget) => Promise<boolean>;
  unmatch: (t: ReportTarget) => Promise<void>;
  blocked: string[];
  matchIdFor: (profileId: string) => string | undefined;
  /** Newest line and unread count per match, straight from the database. */
  matchMeta: Record<string, { last?: string; mine?: boolean; at?: string; unread: number }>;
  unreadTotal: number;

  legalSection: 'terms' | 'privacy' | null;
  openLegal: (section: 'terms' | 'privacy') => void;
  closeLegal: () => void;

  dashTab: DashTab;
  setDashTab: (t: DashTab) => void;
  tabDiscover: () => void;
  tabAI: () => void;
  turnDatingOn: () => void;
  toggleDating: () => void;
  toggleCommunity: () => void;

  /**
   * Every member this account may see in Discover, loaded from the database.
   * Empty until a verified member signs in — the app ships with no people in it.
   */
  pool: Profile[];
  poolState: PoolState;
  reloadPool: () => void;

  liked: string[];
  hidden: string[];
  matched: string[];
  /**
   * The people this member has actually matched with.
   *
   * Not derivable from `pool` any more: the discover feed deliberately excludes
   * anyone you have already liked, so a match is never in it. This is the only
   * source of a matched member's name and card.
   */
  matchedProfiles: Profile[];
  doLike: (id: string) => void;
  passProfile: (id: string) => void;
  openChat: (id: string) => void;
  startOver: () => void;

  detailId: string | null;
  openDetail: (id: string) => void;
  closeDetail: () => void;

  chatId: string | null;
  chatDraft: string;
  setChatDraft: (v: string) => void;
  chatTyping: boolean;
  convos: Record<string, ChatMsg[]>;
  sendChat: () => void;
  closeChat: () => void;

  aiMsgs: AiMsg[];
  aiDraft: string;
  setAiDraft: (v: string) => void;
  aiTyping: boolean;
  aiShowMatches: boolean;
  sendAi: () => void;
  userProfile: UserProfile;
  seeking?: string;

  matchPopId: string | null;
  closeMatchPop: () => void;

  commCat: string;
  setCommCat: (c: string) => void;
  commSort: CommSort;
  setCommSort: (s: CommSort) => void;
  posts: Post[];
  postLikes: Record<number, boolean>;
  togglePostLike: (id: number) => void;
  postDraft: string;
  setPostDraft: (v: string) => void;
  submitPost: () => void;

  commentsOpen: Record<number, boolean>;
  comments: Record<number, Comment[]>;
  commentDrafts: Record<number, string>;
  toggleComments: (postId: number) => void;
  setCommentDraft: (postId: number, v: string) => void;
  submitComment: (postId: number) => void;

  viewingProfile: ProfileTarget | null;
  goToProfile: (target: ProfileTarget) => void;
  backFromProfile: () => void;

  verification: VerificationInfo;
  latestVerification: VerificationSubmission | null;
  submitVerification: (fields: DivorceVerificationFields, file: File) => Promise<{ status?: 'approved' | 'more_info_needed' | 'rejected'; message?: string; error?: string }>;
  appealChat: (verificationId: string, messages: AppealChatMessage[]) => Promise<{ reply?: string; escalated?: boolean; error?: string }>;
  requestHumanReview: (verificationId: string) => Promise<{ escalated?: boolean; error?: string }>;

  prof: (id: string) => Profile | undefined;
}

function scrollBottom(elId: string) {
  setTimeout(() => {
    const el = document.getElementById(elId);
    if (el) el.scrollTop = el.scrollHeight;
  }, 60);
}

export default function HaplyApp() {
  const [page, setPage] = useState<Page>('home');
  const [dashTab, setDashTab] = useState<DashTab>('community');
  const [user, setUser] = useState<User | null>(null);
  const [datingOn, setDatingOn] = useState(false);
  const [communityOn, setCommunityOn] = useState(true);

  const [authOpen, setAuthOpen] = useState(false);
  const [authType, setAuthType] = useState<AuthType>('login');
  const [authName, setAuthName] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authTermsChecked, setAuthTermsChecked] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [legalSection, setLegalSection] = useState<'terms' | 'privacy' | null>(null);

  const [gsIntent, setGsIntent] = useState<Intent>('');
  const [gsGender, setGsGender] = useState('');
  const [gsLooking, setGsLooking] = useState('');
  const [gsPostal, setGsPostal] = useState('');
  const [gsConfirm, setGsConfirm] = useState(false);
  const [gsErr, setGsErr] = useState<GsErr>({});
  const [gsStage, setGsStage] = useState<DivorceStage | ''>('');
  const [gsOutOfArea, setGsOutOfArea] = useState(false);
  const [gsWaitlistEmail, setGsWaitlistEmail] = useState('');
  const [gsWaitlistDone, setGsWaitlistDone] = useState(false);
  const [gsMetro, setGsMetro] = useState<LaunchMetro | null>(null);
  const [journey, setJourney] = useState<JourneyInfo>({ metro: null, stage: null, coParenting: {} });

  // Likes, matches and conversations are still local demo state driven by
  // CHAT_REPLIES, so they only make sense against the demo profiles they key
  // off. A real account starts empty rather than opening on two matches and two
  // conversations it never had.
  const [liked, setLiked] = useState<string[]>(DEMO_PROFILES_ENABLED ? ['1', '3'] : []);
  const [hidden, setHidden] = useState<string[]>([]);
  const [matched, setMatched] = useState<string[]>(DEMO_PROFILES_ENABLED ? ['1', '3'] : []);
  const [convos, setConvos] = useState<Record<string, ChatMsg[]>>(DEMO_PROFILES_ENABLED ? {
    1: [
      { from: 'them', text: "Hey! Thanks for the match. How's your day going?", time: '2h ago' },
      { from: 'me', text: "Hi! It's going great, thanks! Love your profile, you seem really interesting.", time: '1h ago' }
    ],
    3: [
      { from: 'me', text: 'Hi there! Your art sounds amazing. Would love to hear more about it!', time: '4h ago' },
      { from: 'them', text: "Thank you! I'd love to share. Do you have any creative hobbies?", time: '3h ago' }
    ]
  } : {});
  const [chatId, setChatId] = useState<string | null>(null);
  const [chatDraft, setChatDraft] = useState('');
  const [chatTyping, setChatTyping] = useState(false);
  const replyIdx = useRef<Record<string, number>>({});
  const chatIdRef = useRef<string | null>(null);
  chatIdRef.current = chatId;

  const [aiMsgs, setAiMsgs] = useState<AiMsg[]>([
    { from: 'ai', text: "Hello. I’m your matchmaker. Tell me a little about yourself: your age, your city, whether you have kids and how you like to spend a free day. Then tell me who you’d like to meet. I’ll write a short intro for your profile and suggest members who fit. If I get something wrong, just say so." }
  ]);
  const [aiDraft, setAiDraft] = useState('');
  const [aiTyping, setAiTyping] = useState(false);
  const [aiShowMatches, setAiShowMatches] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile>(() => {
    try {
      const saved = localStorage.getItem('haply.profile');
      if (saved) return { ...emptyProfile(), ...JSON.parse(saved) };
    } catch {
      /* private-mode or blocked storage: start fresh */
    }
    return emptyProfile();
  });
  useEffect(() => {
    try {
      localStorage.setItem('haply.profile', JSON.stringify(userProfile));
    } catch {
      /* non-persistent environment */
    }
  }, [userProfile]);
  // Read a partner's ?ref= code before anything can navigate it away — it has to
  // survive the whole journey to signup, including the OAuth round trip.
  useEffect(() => {
    captureReferral(appReferral());
    // /switch has to be a real, linkable URL — it's the target of outreach and
    // search listings, so it can't live behind an in-app click only.
    if (/^\/switch\/?$/i.test(window.location.pathname)) setPage('switch');
    // The legal documents need real, linkable URLs, not just an in-app modal.
    // Anyone reviewing this product — Facebook and Apple both require a
    // publicly reachable privacy policy before an OAuth app can go live — has
    // to be able to open one without knowing where the button is.
    //
    // In production these two rarely fire: the build emits static privacy.html
    // and terms.html (scripts/staticPages.ts), and the host serves those first,
    // which is deliberate — a reviewer's fetcher does not run React, so the
    // policy must exist without it. This stays as the belt-and-braces path for
    // dev, for `vite preview`, and for any host that resolves differently.
    if (/^\/privacy\/?$/i.test(window.location.pathname)) setLegalSection('privacy');
    if (/^\/terms\/?$/i.test(window.location.pathname)) setLegalSection('terms');
  }, []);
  // Set when state was just filled from the database, so loading isn't a write.
  const skipSave = useRef(false);
  // Signed-in members also get their matchmaker profile saved to their account.
  useEffect(() => {
    const u = userRef.current;
    if (skipSave.current) {
      skipSave.current = false;
      return;
    }
    if (u?.id) void saveProfile(u.id, u.name, userProfile, datingOn, {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userProfile, datingOn]);

  /**
   * Dating needs two things: a stage where dating makes sense, and a location
   * dating has reached. Community has neither requirement — it works anywhere,
   * so signup is national.
   *
   * Both are closed only by an answer we actually have. A blank stage or a
   * metro we never determined leaves dating open; only a stage that says "not
   * yet", or a postal code already checked and found outside, closes it.
   */
  const datingOpen = (stage: DivorceStage | null, metro: string | null) =>
    datingAvailableForStage(stage) && metro !== METRO_OUTSIDE;

  const [providers, setProviders] = useState({ google: !isNative, facebook: false, apple: false });
  useEffect(() => {
    void fetchProviders().then(setProviders);
  }, []);
  const [editingProfile, setEditingProfile] = useState(false);
  const [needsTerms, setNeedsTerms] = useState(false);
  const [recovering, setRecovering] = useState(false);
  const [myPhoto, setMyPhoto] = useState<MyPhoto | null>(null);
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null);
  const [blocked, setBlocked] = useState<string[]>([]);

  const [detailId, setDetailId] = useState<string | null>(null);
  const [matchPopId, setMatchPopId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastT = useRef<ReturnType<typeof setTimeout>>();

  const [commCat, setCommCat] = useState('All Topics');
  const [commSort, setCommSort] = useState<CommSort>('top');
  const [postDraft, setPostDraft] = useState('');
  const [posts, setPosts] = useState<Post[]>(POSTS);
  const [postLikes, setPostLikes] = useState<Record<number, boolean>>({});
  const [commentsOpen, setCommentsOpen] = useState<Record<number, boolean>>({});
  const [comments, setComments] = useState<Record<number, Comment[]>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<number, string>>({});
  const [viewingProfile, setViewingProfile] = useState<ProfileTarget | null>(null);
  const [verification, setVerification] = useState<VerificationInfo>({ divorceVerified: false, divorceStatus: null, divorceVerifiedAt: null });
  const [latestVerification, setLatestVerification] = useState<VerificationSubmission | null>(null);
  const [profileReturnPage, setProfileReturnPage] = useState<Page>('community');

  /**
   * The member pool behind Discover and the matchmaker.
   *
   * Starts as PROFILES, which is empty unless VITE_DEMO_PROFILES=1, and fills
   * from the database once a verified member signs in. Demo profiles stay
   * appended behind the real ones when that flag is on, so a development build
   * still has a populated grid without ever putting invented people in front of
   * a real member in production.
   */
  const [isAdmin, setIsAdmin] = useState(false);
  /**
   * Whether to mix the 2,000 sample profiles into this session's pool.
   *
   * The build flag turns them on for everyone, which is right for local work
   * and wrong for the public site — the reason they stopped shipping is that
   * invented people in front of real ones costs more credibility than an empty
   * Discover does. A test account gets them at runtime instead, so one person
   * can exercise the grid, the matchmaker and matching against a populated pool
   * while every real visitor still sees only real members.
   */
  const [isTestAccount, setIsTestAccount] = useState(false);
  const showDemoProfiles = DEMO_PROFILES_ENABLED || isTestAccount;
  useEffect(() => {
    if (!user?.id) {
      setIsAdmin(false);
      setIsTestAccount(false);
      return;
    }
    let live = true;
    void fetchIsAdmin().then((ok) => {
      if (live) setIsAdmin(ok);
    });
    void fetchCanBypassVerification().then((ok) => {
      if (live) setIsTestAccount(ok);
    });
    return () => {
      live = false;
    };
  }, [user?.id]);

  const [pool, setPool] = useState<Profile[]>(PROFILES);
  const [poolState, setPoolState] = useState<PoolState>('idle');
  /** Live matches from the database. Empty for a demo-only build. */
  const [matchRows, setMatchRows] = useState<MatchSummary[]>([]);
  const [poolNonce, setPoolNonce] = useState(0);
  const reloadPool = () => setPoolNonce((n) => n + 1);

  const canBrowse = !!user?.id;
  /**
   * Photos are blurred until a member verifies their own divorce.
   *
   * Everyone *shown* is verified either way — that half of the promise is
   * unchanged. What an unverified member gives up is seeing faces clearly, and
   * being able to like anyone, which is the reason to verify.
   */
  const photosBlurred = !verification.divorceVerified;
  useEffect(() => {
    // Signed out there is nobody to ask as, so don't.
    let live = true;
    const samples = showDemoProfiles ? loadDemoProfiles().catch(() => PROFILES) : Promise.resolve([]);
    if (!canBrowse) {
      setPool(PROFILES);
      setPoolState('idle');
      void samples.then((s) => live && s.length && setPool(s));
      return () => {
        live = false;
      };
    }
    setPoolState('loading');
    void Promise.all([fetchDiscoverPool(), samples]).then(([members, examples]) => {
      if (!live) return;
      if (!members) {
        setPoolState('error');
        return;
      }
      setPool([...members, ...examples]);
      setPoolState('ready');
    });
    // Who this member has already answered, and who they matched with. The feed
    // excludes both server-side; these keep the buttons and tabs in step.
    void fetchMyLikeActions().then((mine) => {
      if (!live || !mine) return;
      setLiked((l) => [...new Set([...l, ...mine.liked])]);
      setHidden((h2) => [...new Set([...h2, ...mine.passed])]);
    });
    void fetchMatches().then((rows) => {
      if (!live || !rows) return;
      matchCount.current = new Set(rows.map((m) => m.matchId));
      setMatchRows(rows);
    });
    return () => {
      live = false;
    };
  }, [canBrowse, poolNonce, showDemoProfiles]);

  useEffect(() => () => clearTimeout(toastT.current), []);

  const userRef = useRef<User | null>(null);
  userRef.current = user;
  const emailFlowActive = useRef(false);

  const showToast = (msg: string) => {
    clearTimeout(toastT.current);
    setToast(msg);
    toastT.current = setTimeout(() => setToast(null), 2800);
  };

  const nav = (p: Page, extraTab?: DashTab) => {
    window.scrollTo(0, 0);
    setPage(p);
    if (extraTab) setDashTab(extraTab);
  };

  /** Closes whatever is on top. False when nothing was open. */
  const closeTop = (): boolean => {
    if (reportTarget) setReportTarget(null);
    else if (editingProfile) setEditingProfile(false);
    else if (legalSection) setLegalSection(null);
    else if (matchPopId !== null) setMatchPopId(null);
    else if (chatId !== null) {
      setChatId(null);
      setChatTyping(false);
    } else if (detailId !== null) setDetailId(null);
    else if (authOpen) setAuthOpen(false);
    else return false;
    return true;
  };
  const closeTopRef = useRef(closeTop);
  closeTopRef.current = closeTop;

  /**
   * The phone's back gesture. Everything here lives at one URL, so without this
   * a swipe back from Messages left the site. Back closes an open window first,
   * then returns to the previous screen.
   */
  const shown = useRef<{ page: Page; dashTab: DashTab } | null>(null);
  const fromBack = useRef(false);
  useEffect(() => {
    const now = { page, dashTab };
    const was = shown.current;
    shown.current = now;
    if (fromBack.current) {
      fromBack.current = false;
      return;
    }
    // Signing in replaces the public page rather than stacking on top of it.
    const signedIn = page === 'dashboard' && was && ['home', 'get-started', 'switch'].includes(was.page);
    const samePlace = was && was.page === page && (page !== 'dashboard' || was.dashTab === dashTab);
    if (!was || signedIn || samePlace) window.history.replaceState({ haply: now }, '');
    else window.history.pushState({ haply: now }, '');
  }, [page, dashTab]);
  useEffect(() => {
    const back = (e: PopStateEvent) => {
      const to = (e.state as { haply?: { page: Page; dashTab: DashTab } } | null)?.haply;
      if (!to) return;
      if (closeTopRef.current()) {
        window.history.pushState({ haply: shown.current }, '');
        return;
      }
      const me = !!userRef.current;
      const target = me && ['home', 'get-started', 'switch'].includes(to.page) ? 'dashboard' : !me && to.page === 'dashboard' ? 'home' : to.page;
      const cur = shown.current;
      if (cur && cur.page === target && cur.dashTab === to.dashTab) return;
      fromBack.current = true;
      setPage(target);
      setDashTab(to.dashTab);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeTopRef.current();
    };
    window.addEventListener('popstate', back);
    window.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener('popstate', back);
      window.removeEventListener('keydown', esc);
    };
  }, []);

  const matchedProfiles = matchRows.map((m) => m.profile);
  // Demo matches live in local state; real ones come back from the database.
  const matchedIds = [...new Set([...matched, ...matchRows.map((m) => m.profile.id)])];
  /** A match is never in the discover feed, so look there too. */
  const prof = (id: string) => pool.find((p) => p.id === id) ?? matchedProfiles.find((p) => p.id === id);
  /**
   * Demo profiles keep the old local-only behaviour. They have no row in the
   * database, so writing a like for one would fail a foreign key; everything
   * about them stays in React state, exactly as before.
   */
  const isDemo = (id: string) => pool.find((p) => p.id === id)?.demo === true;
  const matchIdFor = (profileId: string) => matchRows.find((m) => m.profile.id === profileId)?.matchId;

  const loadConversation = (profileId: string) => {
    const matchId = matchIdFor(profileId);
    if (!matchId) return;
    void fetchMessages(matchId).then((msgs) => {
      if (!msgs) return;
      const myId = userRef.current?.id;
      setConvos((c) => ({
        ...c,
        [profileId]: msgs.map((m) => ({
          from: m.senderId === myId ? 'me' : 'them',
          text: m.body,
          time: new Date(m.createdAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
        }))
      }));
    });
    void markMatchRead(matchId).then(() => {
      setMatchRows((rows) => rows.map((r) => (r.matchId === matchId ? { ...r, unread: 0 } : r)));
    });
  };

  // Keep matches and the open conversation current. Without this the other
  // person's reply, or a match they completed, only appeared after a reload.
  const matchCount = useRef<Set<string> | null>(null);
  const poll = useRef<() => void>(() => {});
  poll.current = () => {
    if (document.hidden || !userRef.current?.id) return;
    void fetchMatches().then((rows) => {
      if (!rows || !userRef.current) return;
      const known = matchCount.current;
      const fresh = known && rows.find((m) => !known.has(m.matchId));
      matchCount.current = new Set(rows.map((m) => m.matchId));
      const open = chatIdRef.current;
      setMatchRows(rows.map((m) => (m.profile.id === open ? { ...m, unread: 0 } : m)));
      if (fresh && !chatIdRef.current) setMatchPopId(fresh.profile.id);
      const cur = rows.find((m) => m.profile.id === open);
      if (open && cur && cur.unread > 0) {
        loadConversation(open);
        scrollBottom('chatScroll');
      }
    });
  };
  useEffect(() => {
    if (!user?.id) {
      matchCount.current = null;
      return;
    }
    const t = setInterval(() => poll.current(), chatId ? 4000 : 20000);
    const wake = () => poll.current();
    document.addEventListener('visibilitychange', wake);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', wake);
    };
  }, [user?.id, chatId]);

  const scrollAnchor = (id: string) => {
    const el = document.getElementById(id);
    if (el) window.scrollTo({ top: el.offsetTop - 80, behavior: 'smooth' });
  };

  const doLike = (id: string) => {
    if (liked.includes(id)) return;
    // The likes insert policy refuses an unverified member, so without this the
    // click would come back as a generic save failure and tell them nothing.
    if (!isDemo(id) && !verification.divorceVerified) {
      showToast('Confirm your divorce or separation first, then you can like people');
      setDashTab('profile');
      return;
    }
    if (!isDemo(id) && (!userProfile.gender || !userProfile.age)) {
      showToast('Add your gender and age first, so they can see you too');
      setEditingProfile(true);
      return;
    }
    setLiked((l) => [...l, id]);

    if (isDemo(id)) {
      if (LIKES_BACK.includes(id) && !matchedIds.includes(id)) {
        setMatched((m) => [...m, id]);
        setConvos((c) => ({ ...c, [id]: c[id] || [] }));
        setMatchPopId(id);
      }
      return;
    }

    // A real like is written before we know whether it matched — only the
    // server can tell us, since the other person's like is not ours to read.
    void sendLikeAction(id, 'like').then((res) => {
      if (!res) {
        setLiked((l) => l.filter((x) => x !== id));
        showToast("That didn't save. Please try again.");
        return;
      }
      matchCount.current = new Set(res.matches.map((m) => m.matchId));
      setMatchRows(res.matches);
      if (res.newMatch) setMatchPopId(id);
    });
  };

  const openChat = (id: string) => {
    if (!matchedIds.includes(id)) {
      showToast("You can only message people you've matched with");
      return;
    }
    setChatId(id);
    setDetailId(null);
    setMatchPopId(null);
    if (!isDemo(id)) loadConversation(id);
  };

  const sendChat = () => {
    const id = chatId;
    const text = chatDraft.trim();
    if (!id || !text) return;
    if (violatesLanguagePolicy(text)) {
      showToast('Our safety check stopped that one. Could you put it another way?');
      return;
    }
    setConvos((c) => ({ ...c, [id]: [...(c[id] || []), { from: 'me', text, time: 'Just now' }] }));
    setChatDraft('');
    scrollBottom('chatScroll');

    if (!isDemo(id)) {
      // A real conversation with a real person. Nothing replies on a timer, and
      // nothing should pretend to: the message is sent, and the other member
      // answers when they answer.
      const matchId = matchIdFor(id);
      if (!matchId) return;
      void sendMessage(matchId, text).then((ok) => {
        if (!ok) {
          // Take it back out of the thread: leaving it there looks delivered.
          setConvos((c) => ({ ...c, [id]: (c[id] || []).filter((m) => !(m.from === 'me' && m.text === text && m.time === 'Just now')) }));
          setChatDraft(text);
          showToast("That didn't send. Please try again.");
          return;
        }
        void fetchMatches().then((rows) => rows && setMatchRows(rows));
      });
      return;
    }

    // Demo profiles only: canned replies so the UI can be shown without an
    // account. Never reachable for a real member.
    setChatTyping(true);
    setTimeout(() => {
      if (chatIdRef.current !== id) {
        setChatTyping(false);
        return;
      }
      const replies = CHAT_REPLIES[id] || ["That's so great to hear!", 'Tell me more about yourself 😊'];
      const idx = replyIdx.current[id] || 0;
      replyIdx.current[id] = idx + 1;
      setChatTyping(false);
      setConvos((c) => ({ ...c, [id]: [...(c[id] || []), { from: 'them', text: replies[idx % replies.length], time: 'Just now' }] }));
      scrollBottom('chatScroll');
    }, 1500);
  };

  /**
   * Claude reads the message when the matchmaker function is available; the
   * local rules engine answers otherwise. Either way the profile it produces is
   * what the app filters on, so preferences are always enforced in code.
   */
  const sendAi = () => {
    const text = aiDraft.trim();
    if (!text || aiTyping) return;
    if (violatesLanguagePolicy(text)) {
      showToast('Our safety check stopped that one. Could you put it another way?');
      return;
    }
    const history: AiMsg[] = [...aiMsgs, { from: 'me', text, at: nowLabel() }];
    setAiMsgs(history);
    setAiDraft('');
    setAiTyping(true);
    scrollBottom('aiScroll');

    const started = Date.now();
    const finish = (profile: UserProfile, replyText: string) => {
      const ready = profileReady(profile);
      setUserProfile(profile);
      // Snapshot results against the profile THIS turn produced. Deriving them at
      // render time instead would rewrite the whole history on every new message.
      const intros = ready ? buildIntros(pool, profile, gsLooking, 8) : undefined;
      const filters = ready ? describeFilters(profile, gsLooking) : undefined;
      const total = ready ? countMatches(pool, profile, gsLooking) : undefined;
      // Keep a beat of "typing" so a fast reply doesn't snap in unnaturally.
      setTimeout(
        () => {
          setAiMsgs((m) => [...m, { from: 'ai', text: replyText, intros, filters, total, at: nowLabel() }]);
          setAiTyping(false);
          if (ready) setAiShowMatches(true);
          scrollBottom('aiScroll');
        },
        Math.max(0, 700 - (Date.now() - started))
      );
    };

    void aiTurn(history, userProfile).then((ai) => {
      if (ai) {
        finish(ai.profile, ai.reply);
        return;
      }
      const absorbed = absorbMessage(text, userProfile);
      const reply = matchmakerReply(absorbed, profileReady(absorbed.profile) && !aiShowMatches);
      finish({ ...absorbed.profile, lastAsked: reply.lastAsked }, reply.text);
    });
  };

  const refreshPosts = async (uid?: string) => {
    const res = await fetchPosts(uid);
    if (res) {
      setPosts(res.posts);
      setPostLikes(res.myLikes);
    }
  };
  useEffect(() => {
    void refreshPosts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Bring a signed-in member into the app: load their saved profile, land on the dashboard. */
  const enterAsUser = async (u: DbUser, opts: { toast?: string }) => {
    const loaded = await loadProfile(u.id);
    if (loaded === 'error') {
      // Going on without a profile would save blanks over a real one.
      setAuthError("We couldn't load your account. Please check your connection and try again.");
      showToast("We couldn't load your account. Please try again.");
      return;
    }
    const answers = recallSignup(u);
    const existing = loaded === 'missing' ? null : loaded;
    // An account from before the answers were kept still has blanks they can fill.
    const profile: UserProfile = existing
      ? { ...existing.profile, gender: existing.profile.gender ?? answers.gender, seeking: existing.profile.seeking ?? answers.seeking }
      : { ...emptyProfile(), gender: answers.gender, seeking: answers.seeking };
    const name = existing?.name || u.name;
    const stage = existing?.journey.stage ?? answers.stage ?? null;
    const metro = existing?.journey.metro ?? answers.metro ?? null;
    // Off until someone asks for it. A row that exists but never got a stage is a
    // signup still being finished, so the answers just given decide.
    const fresh = !existing || (!existing.journey.stage && !!answers.intent);
    const wantsDating = fresh ? (answers.intent === 'dating' || answers.intent === 'both') && datingOpen(stage, metro) : existing.datingOn;

    const saved =
      existing && !Object.keys(answers).length
        ? true
        : await saveProfile(u.id, name, profile, wantsDating, { intent: answers.intent, postal: answers.postal, metro, stage });
    if (!saved) {
      showToast("We couldn't finish setting up your account. Please try again.");
      return;
    }
    if (!existing && answers.intent && answers.intent !== 'community' && metro === METRO_OUTSIDE && answers.postal) void joinWaitlist(u.email, answers.postal, 'dating');
    let terms = existing?.termsAccepted ?? false;
    if (!terms && answers.termsVersion) terms = await acceptTerms(u.id, answers.termsVersion);
    forgetSignup();

    skipSave.current = true;
    setUser({ name, email: u.email, id: u.id });
    setAuthOpen(false);
    setAuthError('');
    setAuthPassword('');
    setUserProfile(profile);
    setDatingOn(wantsDating);
    setCommunityOn(existing?.communityOn ?? true);
    setVerification(existing?.verification ?? { divorceVerified: false, divorceStatus: null, divorceVerifiedAt: null });
    setJourney({ metro, stage, coParenting: existing?.journey.coParenting ?? {} });
    setDashTab(!existing && wantsDating && answers.intent === 'dating' ? 'discover' : 'community');
    setNeedsTerms(!terms);
    void touchActive(u.id);
    void fetchMyPhoto(u.id).then(setMyPhoto);
    void fetchBlocked().then(setBlocked);
    void fetchLatestVerification(u.id).then(setLatestVerification);
    nav('dashboard');
    if (opts.toast) showToast(opts.toast);
    void refreshPosts(u.id);
  };

  /** Everything tied to one person, so the next sign-in on this device starts clean. */
  const clearSession = () => {
    setUser(null);
    setUserProfile(emptyProfile());
    setLiked(DEMO_PROFILES_ENABLED ? ['1', '3'] : []);
    setHidden([]);
    setCommunityOn(true);
    setMatchRows([]);
    setConvos({});
    setChatId(null);
    setDetailId(null);
    setMatchPopId(null);
    setMyPhoto(null);
    setBlocked([]);
    setNeedsTerms(false);
    setEditingProfile(false);
    setLatestVerification(null);
    setVerification({ divorceVerified: false, divorceStatus: null, divorceVerifiedAt: null });
    setJourney({ metro: null, stage: null, coParenting: {} });
    setAiShowMatches(false);
    setAiMsgs((m) => m.slice(0, 1));
    setPostLikes({});
  };

  // Surface OAuth failures that come back on the redirect (provider disabled,
  // redirect URL not allowed, consent declined) instead of failing silently.
  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const query = new URLSearchParams(window.location.search);
    const detail = hash.get('error_description') || query.get('error_description');
    const code = hash.get('error') || query.get('error');
    if (detail || code) {
      showToast(`Sign-in didn't finish: ${detail || code}`);
      window.history.replaceState({}, '', window.location.pathname);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Session restore on load + OAuth redirect handling.
  useEffect(() => {
    const off = onAuth((u) => {
      if (u && !userRef.current && !emailFlowActive.current) {
        void enterAsUser(u, {});
      }
      if (!u && userRef.current?.id) clearSession();
    }, () => setRecovering(true));
    return off;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const signupAnswers = (): SignupAnswers => ({
    intent: gsIntent || undefined,
    gender: gsGender === 'woman' || gsGender === 'man' ? gsGender : undefined,
    seeking: gsLooking === 'woman' ? 'women' : gsLooking === 'man' ? 'men' : gsLooking === 'any' ? 'anyone' : undefined,
    postal: gsPostal.trim() || undefined,
    // Checked and outside, versus never asked: only the first closes dating.
    metro: gsMetro?.slug ?? (gsPostal ? METRO_OUTSIDE : null),
    stage: gsStage || null,
    termsVersion: authTermsChecked ? TERMS_VERSION : undefined
  });

  const authSubmit = async () => {
    if (authBusy) return;
    if (!authEmail.trim() || !authPassword.trim() || (authType === 'signup' && !authName.trim())) {
      setAuthError('Please fill in all fields to continue.');
      return;
    }
    if (authType === 'signup' && !authTermsChecked) {
      setAuthError('Please agree to the Terms of Service and Privacy Policy to continue.');
      return;
    }
    if (authType === 'signup' && authPassword.length < 8) {
      setAuthError('Use at least 8 characters for your password.');
      return;
    }
    emailFlowActive.current = true;
    setAuthError('');
    setAuthBusy(true);
    try {
      if (authType === 'signup') {
        const answers = signupAnswers();
        rememberSignup(answers);
        const r = await signUpEmail(authName.trim(), authEmail.trim(), authPassword, answers);
        if (r.error) setAuthError(r.error);
        else if (r.needsConfirm) {
          setAuthError('');
          setAuthType('login');
          showToast('Almost there. Check your email to confirm your account, then log in');
        } else if (r.user) {
          await enterAsUser(r.user, { toast: `Welcome to Freshly, ${r.user.name}! Your account is ready` });
        }
      } else {
        const r = await signInEmail(authEmail.trim(), authPassword);
        if (r.error) setAuthError(r.error);
        else if (r.user) await enterAsUser(r.user, { toast: `Good to see you, ${r.user.name}` });
      }
    } finally {
      emailFlowActive.current = false;
      setAuthBusy(false);
    }
  };

  const invite = async () => {
    if (await shareLink('A community for people who are divorced or separated.', INVITE_LINK)) return;
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(INVITE_LINK).catch(() => {});
    showToast('Link copied. Send it to a friend');
  };

  const blockLocal = async (id: string): Promise<boolean> => {
    if (!user?.id || !(await blockMemberRow(user.id, id))) return false;
    setBlocked((b) => [...new Set([...b, id])]);
    setHidden((x) => [...new Set([...x, id])]);
    setMatchRows((rows) => rows.filter((m) => m.profile.id !== id));
    setChatId((c) => (c === id ? null : c));
    setDetailId((d) => (d === id ? null : d));
    return true;
  };

  const h: H = {
    user,
    userName: user ? user.name : 'Guest',
    userEmail: user ? user.email : '',
    userInitial: user ? user.name.charAt(0).toUpperCase() : 'G',
    datingOn,
    communityOn,

    goHome: () => nav('home'),
    goGetStarted: () => nav('get-started'),
    goCommunity: () => {
      if (user) nav('dashboard', 'community');
      else nav('community');
    },
    goBackFromCommunity: () => nav(user ? 'dashboard' : 'home'),
    scrollAnchor,
    stubPage: () => showToast("This page isn't part of the prototype yet — coming soon!"),
    invite,
    pickGroup: (city) => {
      if (user) nav('dashboard', 'community');
      else showToast(`Join free to enter the ${city} group`);
    },
    rsvp: (name) => showToast(`${name} aren't scheduled yet. We'll announce them in the community`),
    groupToast: () => showToast('Group chat opens in the full app — coming soon!'),
    settingsToast: () => showToast('Profile settings are not part of this prototype yet.'),

    openLogin: () => {
      setAuthOpen(true);
      setAuthType('login');
      setAuthError('');
    },
    logout: () => {
      void signOutBackend();
      clearSession();
      nav('home');
      showToast('You’re logged out');
    },

    gsIntent,
    pickIntent: (v) => {
      setGsIntent(v);
      setGsErr((e) => ({ ...e, intent: false }));
    },
    gsGender,
    pickGender: (v) => {
      setGsGender(v);
      setGsErr((e) => ({ ...e, gender: false }));
    },
    gsLooking,
    pickLooking: (v) => {
      setGsLooking(v);
      setGsErr((e) => ({ ...e, looking: false }));
    },
    gsPostal,
    setGsPostal: (v) => {
      setGsPostal(v);
      setGsErr((e) => ({ ...e, postal: false }));
    },
    gsConfirm,
    toggleGsConfirm: () => {
      setGsConfirm((c) => !c);
      setGsErr((e) => ({ ...e, confirm: false }));
    },
    gsErr,
    gsContinue: () => {
      const wantsDating = gsIntent === 'dating' || gsIntent === 'both';
      // The wizard only asks who you are and who you'd like to meet once the
      // stage says dating is on the table. Requiring answers it never asked for
      // left "Dating" plus "Just separated" stuck on Continue with nothing on
      // screen to fix — the condition has to match what GetStarted renders.
      const asksDatingQuestions = wantsDating && gsStage === 'ready';
      const metro = metroForPostal(gsPostal);
      const err: GsErr = {
        intent: !gsIntent,
        stage: !gsStage,
        gender: asksDatingQuestions && !gsGender,
        looking: asksDatingQuestions && !gsLooking,
        postal: !metroForPostal(gsPostal) && !/^\d{5}(\d{4})?$/.test(gsPostal.replace(/\s|-/g, '')),
        confirm: !gsConfirm
      };
      if (err.intent || err.stage || err.gender || err.looking || err.postal || err.confirm) {
        setGsErr(err);
        return;
      }
      setGsMetro(metro);
      // Community works anywhere, so a postal code outside the launch metros is
      // no longer a reason to refuse an account. Only dating is metro-gated, so
      // only someone who came for dating needs to hear about it first.
      // Keyed off intent, not off the questions above: someone who came to date
      // deserves to hear that dating isn't open near them whatever stage
      // they're at.
      if (!metro && wantsDating) {
        setGsOutOfArea(true);
        return;
      }
      setAuthOpen(true);
      setAuthType('signup');
      setAuthError('');
    },
    gsStage,
    pickStage: (v) => {
      setGsStage(v);
      setGsErr((e) => ({ ...e, stage: false }));
    },
    gsOutOfArea,
    gsWaitlistEmail,
    setGsWaitlistEmail,
    gsWaitlistDone,
    gsWaitlistSubmit: () => {
      const email = gsWaitlistEmail.trim();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return;
      void joinWaitlist(email, gsPostal).then((r) => {
        if (r.ok) setGsWaitlistDone(true);
        else showToast("That didn't save. Please try again.");
      });
    },
    gsJoinAnyway: () => {
      setGsOutOfArea(false);
      setAuthOpen(true);
      setAuthType('signup');
      setAuthError('');
    },
    gsBackToPostal: () => {
      setGsOutOfArea(false);
      setGsWaitlistDone(false);
    },

    journey,
    datingAvailable: datingOpen(journey.stage, journey.metro),
    datingBlockedBy: datingOpen(journey.stage, journey.metro) ? null : (!datingAvailableForStage(journey.stage) ? 'stage' : 'location'),
    isAdmin,
    photosBlurred,
    markVerifiedForTesting: (status) => {
      setVerification({ divorceVerified: true, divorceStatus: status, divorceVerifiedAt: new Date().toISOString() });
      showToast('Verified for testing — photos are clear and you can like people now');
    },
    setStage: (s) => {
      setJourney((j) => ({ ...j, stage: s }));
      if (!datingOpen(s, journey.metro)) setDatingOn(false);
      if (user?.id) void saveProfile(user.id, user.name, userProfile, datingOpen(s, journey.metro) && datingOn, { stage: s });
    },
    saveCoParenting: (c) => {
      setJourney((j) => ({ ...j, coParenting: c }));
      if (user?.id) void saveProfile(user.id, user.name, userProfile, datingOn, { coParenting: c });
    },

    authOpen,
    authType,
    setAuthType: (t) => {
      setAuthType(t);
      setAuthError('');
    },
    authName,
    setAuthName,
    authEmail,
    setAuthEmail,
    authPassword,
    setAuthPassword,
    authTermsChecked,
    setAuthTermsChecked,
    authError,
    authSubmit,
    authBusy,
    socialAuth: (provider) => {
      if (authType === 'signup' && !authTermsChecked) {
        setAuthError('Please agree to the Terms of Service and Privacy Policy to continue.');
        return;
      }
      if (authType === 'signup') rememberSignup(signupAnswers());
      else forgetSignup();
      void signInProvider(provider.toLowerCase() as 'google' | 'facebook' | 'apple').then(({ error }) => {
        if (error) showToast(`${provider} sign-in isn't enabled yet — email works right now.`);
      });
    },
    closeAuth: () => setAuthOpen(false),
    providers,
    forgotPassword: () => {
      if (authBusy) return;
      const email = authEmail.trim();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
        setAuthError('Enter your email above first, then tap "Forgot password?" again.');
        return;
      }
      setAuthError('');
      setAuthBusy(true);
      void sendPasswordReset(email).then((problem) => {
        setAuthBusy(false);
        if (problem) setAuthError(problem);
        else showToast('If that email has an account, a reset link is on its way');
      });
    },

    editingProfile,
    openEditProfile: () => setEditingProfile(true),
    closeEditProfile: () => setEditingProfile(false),
    saveDetails: async (name, p, postal) => {
      if (!user?.id) return false;
      const metro = postal ? metroForPostal(postal)?.slug ?? METRO_OUTSIDE : journey.metro;
      const ok = await saveProfile(user.id, name, p, datingOn && datingOpen(journey.stage, metro), { metro, postal: postal || undefined });
      if (!ok) return false;
      skipSave.current = true;
      setUser({ ...user, name });
      setUserProfile(p);
      setJourney((j) => ({ ...j, metro }));
      setEditingProfile(false);
      reloadPool();
      showToast('Profile saved');
      return true;
    },
    myPhoto,
    uploadPhoto: async (f) => {
      if (!user?.id) return 'Please log in again.';
      const problem = await uploadMyPhoto(user.id, f);
      if (!problem) setMyPhoto(await fetchMyPhoto(user.id));
      return problem;
    },
    agreeToTerms: async () => {
      if (!user?.id) return false;
      const ok = await acceptTerms(user.id, TERMS_VERSION);
      if (ok) setNeedsTerms(false);
      return ok;
    },
    deleteAccount: async () => {
      if (!(await deleteMyAccount())) return false;
      await signOutBackend();
      clearSession();
      nav('home');
      showToast('Your account has been deleted');
      return true;
    },

    reportTarget,
    openReport: (t) => {
      if (user?.id) setReportTarget(t);
      else showToast('Log in to report this');
    },
    closeReport: () => setReportTarget(null),
    submitReport: async (t, reason, details, block) => {
      if (!user?.id || !(await reportMember(user.id, t, reason, details))) return false;
      setReportTarget(null);
      const didBlock = block && (await blockLocal(t.id));
      showToast(block && !didBlock ? 'Report sent, but the block failed — please try blocking again' : 'Report sent. Thank you for telling us');
      return true;
    },
    blockMember: async (t) => {
      const ok = await blockLocal(t.id);
      showToast(ok ? `${t.name} is blocked` : "That didn't work — please try again");
      return ok;
    },
    unmatch: async (t) => {
      const ok = !!t.matchId && (await endMatch(t.matchId));
      if (ok) {
        setMatchRows((rows) => rows.filter((m) => m.matchId !== t.matchId));
        setChatId(null);
      }
      showToast(ok ? `You've unmatched ${t.name}` : "That didn't work — please try again");
    },
    blocked,
    matchIdFor,
    matchMeta: Object.fromEntries(matchRows.map((m) => [m.profile.id, { last: m.lastBody, mine: m.lastSenderId === user?.id, at: m.lastAt, unread: m.unread }])),
    unreadTotal: matchRows.reduce((n, m) => n + m.unread, 0),

    legalSection,
    openLegal: (section) => setLegalSection(section),
    closeLegal: () => setLegalSection(null),

    dashTab,
    setDashTab,
    tabDiscover: () => {
      if (datingOn) setDashTab('discover');
      else showToast("Dating is off. You can turn it on in your profile");
    },
    tabAI: () => {
      if (datingOn) setDashTab('ai-match');
      else showToast("Dating is off. You can turn it on in your profile");
    },
    turnDatingOn: () => {
      setDatingOn(true);
      setDashTab('discover');
      showToast('Dating is on. Take your time');
    },
    toggleDating: () => {
      const next = !datingOn;
      setDatingOn(next);
      if (next && !verification.divorceVerified) {
        showToast('Dating is on. Verify your divorce so other members can see you');
        return;
      }
      showToast(next ? "Dating is on. Members can find you in Discover" : "Dating is off. You're hidden from Discover");
    },
    toggleCommunity: () => {
      if (!user?.id) return;
      const next = !communityOn;
      setCommunityOn(next);
      void saveCommunityOn(user.id, next).then((ok) => {
        if (!ok) setCommunityOn(!next);
        showToast(!ok ? "That didn't save. Please try again." : next ? 'Community is on' : 'Community is off');
      });
    },

    liked,
    hidden,
    matchedProfiles,
    matched: matchedIds,
    doLike,
    passProfile: (id) => {
      setHidden((hd) => [...hd, id]);
      setDetailId(null);
      const p = prof(id);
      if (p) showToast(`${p.name} hidden from your feed`);
      // Recorded so they stay hidden after a reload, not just this session —
      // but only an account that may write likes can record a pass, so for an
      // unverified member this stays a local hide for the session.
      if (!isDemo(id) && verification.divorceVerified) void sendLikeAction(id, 'pass');
    },
    openChat,
    startOver: () => {
      setHidden([]);
      const el = document.getElementById('feed');
      if (el) el.scrollTo({ top: 0, behavior: 'smooth' });
    },

    detailId,
    openDetail: (id) => setDetailId(id),
    closeDetail: () => setDetailId(null),

    chatId,
    chatDraft,
    setChatDraft,
    chatTyping,
    convos,
    sendChat,
    closeChat: () => {
      setChatId(null);
      setChatTyping(false);
    },

    aiMsgs,
    aiDraft,
    setAiDraft,
    aiTyping,
    aiShowMatches,
    sendAi,
    userProfile,
    seeking: userProfile.seeking,

    matchPopId,
    closeMatchPop: () => setMatchPopId(null),

    commCat,
    setCommCat,
    commSort,
    setCommSort,
    posts,
    postLikes,
    togglePostLike: (id) => {
      if (!user?.id) {
        showToast('Join free to upvote');
        return;
      }
      const nowLiked = !postLikes[id];
      setPostLikes((pl) => ({ ...pl, [id]: nowLiked }));
      void setPostLike(id, user.id, nowLiked);
    },
    postDraft,
    setPostDraft,
    submitPost: () => {
      const text = postDraft.trim();
      if (!text) {
        showToast('Write something first');
        return;
      }
      if (violatesLanguagePolicy(text)) {
        showToast('Our safety check stopped that one. Could you put it another way?');
        return;
      }
      const cat = commCat === 'All Topics' ? 'Divorce Support' : commCat;
      const title = text.length > 60 ? text.slice(0, 57) + '…' : text;
      const body = text.length > 60 ? text : '';
      setPostDraft('');
      if (user?.id) {
        void createPost(user.id, user.name, cat, title, body).then((row) => {
          if (row) {
            setPosts((ps) => [row, ...ps.filter((p) => !p.time.startsWith('Sending'))]);
            showToast('Posted');
          } else {
            setPostDraft(text);
            showToast("That didn't post. Please try again.");
          }
        });
      } else {
        setPosts((ps) => [{ id: Date.now(), name: 'You', cat, time: 'Just now', title, body, likes: 0, comments: 0 }, ...ps]);
        showToast('Posted');
      }
    },

    commentsOpen,
    comments,
    commentDrafts,
    toggleComments: (postId) => {
      setCommentsOpen((co) => ({ ...co, [postId]: !co[postId] }));
      if (!comments[postId]) {
        void fetchComments(postId).then((cs) => {
          if (cs) setComments((c) => ({ ...c, [postId]: cs }));
        });
      }
    },
    setCommentDraft: (postId, v) => setCommentDrafts((d) => ({ ...d, [postId]: v })),
    submitComment: (postId) => {
      const text = (commentDrafts[postId] || '').trim();
      if (!text || !user?.id) return;
      if (violatesLanguagePolicy(text)) {
        showToast('Our safety check stopped that one. Could you put it another way?');
        return;
      }
      setCommentDrafts((d) => ({ ...d, [postId]: '' }));
      void createComment(postId, user.id, user.name, text).then((c) => {
        if (c) {
          setComments((cs) => ({ ...cs, [postId]: [...(cs[postId] || []), c] }));
          setPosts((ps) => ps.map((p) => (p.id === postId ? { ...p, comments: p.comments + 1 } : p)));
        } else {
          setCommentDrafts((d) => ({ ...d, [postId]: d[postId] || text }));
          showToast("Your reply didn't post. Please try again.");
        }
      });
    },

    viewingProfile,
    goToProfile: (target) => {
      setProfileReturnPage(page);
      setViewingProfile(target);
      nav('community-profile');
    },
    backFromProfile: () => nav(profileReturnPage),

    verification,
    latestVerification,
    submitVerification: async (fields, file) => {
      if (!user?.id) return { error: 'not_signed_in' };
      const result = await submitDivorceVerification(user.id, fields, file);
      if (result.status) {
        void fetchLatestVerification(user.id).then(setLatestVerification);
        if (result.status === 'approved') {
          setVerification({ divorceVerified: true, divorceStatus: fields.statusClaimed, divorceVerifiedAt: new Date().toISOString() });
          showToast("You're verified. Other members can see your badge");
        } else {
          setVerification((v) => ({ ...v, divorceVerified: false }));
        }
      }
      return result;
    },
    appealChat: (verificationId, messages) => appealChat(verificationId, messages),
    requestHumanReview: (verificationId) => requestHumanReview(verificationId),

    prof,
    pool,
    poolState,
    reloadPool
  };

  return (
    <>
      {page === 'home' && (isNative ? <Welcome h={h} /> : <Landing h={h} />)}
      {page === 'switch' && <SwitchPage h={h} />}
      {page === 'get-started' && <GetStarted h={h} />}
      {page === 'community' && <CommunityPublic h={h} />}
      {page === 'dashboard' && <Dashboard h={h} />}
      {page === 'community-profile' && <CommunityProfilePage h={h} />}
      {authOpen && <AuthModal h={h} />}
      {user && needsTerms && <TermsGate h={h} />}
      {user && editingProfile && <EditProfile h={h} />}
      {reportTarget && <ReportDialog h={h} target={reportTarget} />}
      <EmailOff />
      {recovering && (
        <NewPassword
          onDone={() => {
            setRecovering(false);
            showToast('Your password has been changed');
          }}
        />
      )}
      {legalSection && <LegalModal h={h} />}
      {chatId !== null && <ChatDialog h={h} />}
      {detailId !== null && <DetailModal h={h} />}
      {matchPopId !== null && <MatchPop h={h} />}
      {/* A staging build looks exactly like production, so say which one this
          is. Only ever rendered when the backend is not the production one. */}
      {IS_STAGING_BACKEND && (
        <div
          style={{ pointerEvents: 'none', position: 'fixed', bottom: 0, left: 0, right: 0, zIndex: 9999, background: 'var(--ink)', color: 'var(--warn-line)', fontSize: 14, fontWeight: 600, textAlign: 'center', padding: '6px 12px', letterSpacing: '0.02em' }}
        >
          Staging — separate test database. Nothing here is real.
        </div>
      )}
      {toast && <Toast text={toast} />}
    </>
  );
}
