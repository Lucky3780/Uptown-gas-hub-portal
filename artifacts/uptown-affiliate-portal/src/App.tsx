import { useEffect, useRef, useState } from 'react';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { Link, Route, Switch, useLocation } from 'wouter';
import { Activity, ArrowUpRight, BarChart3, Check, ChevronDown, ChevronLeft, ChevronRight, CircleHelp, Clipboard, CreditCard, Download, Eye, EyeOff, Gauge, Home, LogIn, LogOut, Menu, Plus, QrCode as QrIcon, RefreshCw, Settings, Share2, ShieldCheck, Users, Wallet, X } from 'lucide-react';
import { FaWhatsapp } from 'react-icons/fa';
import { QRCodeSVG } from 'qrcode.react';
import {
  getGetAdminSettingsQueryKey, getGetCsrfTokenQueryKey, getGetCurrentUserQueryKey, getGetDashboardQueryKey,
  getGetLeaderboardQueryKey, getExportAdminReportQueryKey, getListAffiliatesQueryKey, getListAllPayoutsQueryKey, getListAllSalesQueryKey,
  getListCustomerOrderRequestsQueryKey,
  getListMyCommissionsQueryKey, getListMyNotificationsQueryKey, getListMyPayoutsQueryKey, getListMySalesQueryKey,
  getListTiersQueryKey, setBaseUrl, setSessionFetchConfig, useCreateRefill, useExportAdminReport, useGetAdminSettings, useGetCsrfToken, useGetCurrentUser, useHealthCheck,
  useGetDashboard, useGetLeaderboard, useListAffiliates, useListAllPayouts, useListAllSales, useListMyCommissions,
  useCreateCustomerOrderRequest, useListCustomerOrderRequests,
  useListMyNotifications, useListMyPayouts, useListMySales, useListTiers, useLoginUser, useLogoutUser, useRegisterAffiliate,
  useRequestPasswordReset, useRequestPayout, useResetPassword, useReviewAffiliate, useReviewPayout, useReviewRefill,
  useUpdateAdminSettings, useUpdateNotification, useUpdateTier,
} from '@workspace/api-client-react';
import type { Affiliate, Commission, CustomerOrderRequest, Notification, Payout, PortalUser, Refill, Tier } from '@workspace/api-client-react';

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } } });
const initialPath = window.location.pathname;
const initialNavigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
// Consume only the initial reload so later in-app login/signup navigation remains available.
let returnHomeOnAuthReload = initialNavigation?.type === 'reload' && ['/login', '/register'].includes(initialPath);
const apiBase = (import.meta.env.VITE_API_URL?.trim() || '').replace(/\/+$/, '');
setBaseUrl(apiBase || null);
const referralCodeStorageKey = 'uptown-signup-referral-code';
let referralCodeFromLink = new URLSearchParams(window.location.search).get('ref')?.trim() || '';
if (referralCodeFromLink) {
  try {
    window.sessionStorage.setItem(referralCodeStorageKey, referralCodeFromLink);
  } catch (error) {
    console.error('Could not preserve the referral code for registration', error);
  }
}
function getSignupReferralCode() {
  if (referralCodeFromLink) return referralCodeFromLink.toUpperCase();
  try {
    return window.sessionStorage.getItem(referralCodeStorageKey)?.trim().toUpperCase() || '';
  } catch (error) {
    console.error('Could not read the saved referral code for registration', error);
    return '';
  }
}
function clearSignupReferralCode() {
  referralCodeFromLink = '';
  try {
    window.sessionStorage.removeItem(referralCodeStorageKey);
  } catch (error) {
    console.error('Could not clear the saved referral code after registration', error);
  }
}
const refreshCsrfToken = async (): Promise<string | null> => {
  try {
    const response = await fetch(`${apiBase}/api/auth/csrf`, { credentials: 'include', headers: { Accept: 'application/json' } });
    if (!response.ok) return null;
    const data = await response.json() as { token?: string };
    const token = data.token ?? null;
    setSessionFetchConfig({ csrfToken: token, credentials: 'include', refreshCsrfToken });
    return token;
  } catch { return null; }
};
setSessionFetchConfig({ csrfToken: null, credentials: 'include', refreshCsrfToken });
const currency = (n?: number | null) => new Intl.NumberFormat('en-KE', { style: 'currency', currency: 'KES', maximumFractionDigits: 0 }).format(n || 0);
const date = (s?: string | null) => s ? new Intl.DateTimeFormat('en-KE', { dateStyle: 'medium' }).format(new Date(s)) : '—';
const errorText = (e: unknown) => {
  if (!(e instanceof Error)) return 'Something went wrong. Please try again.';
  const message = e.message.replace(/^HTTP \d+[^:]*:\s*/, '');
  if (/csrf|security token|session expired/i.test(message)) return 'Your session expired. Please refresh the page and try again.';
  return message;
};
const hasHttpStatus = (error: unknown, status: number) =>
  typeof error === 'object' && error !== null && 'status' in error && error.status === status;
const authPaths = ['/login', '/register', '/forgot-password', '/reset-password'];
const brandLogo = `${import.meta.env.BASE_URL}images/logo.png`;
const whatsappOrderUrl = (
  referralCode?: string | null,
  order?: { id: string; customerName: string; cylinderSize: string; quantity: number },
) => {
  const code = referralCode?.trim();
  const details = order
    ? `\nName: ${order.customerName}\nCylinder: ${order.cylinderSize} x ${order.quantity}\nOrder request: ${order.id}`
    : '';
  const message = `Hello Uptown Gas Hub, I want to order gas${details}${code ? `\nAffiliate referral code: ${code}` : ''}`;
  return `https://wa.me/254717189070?text=${encodeURIComponent(message)}`;
};

function FetchSetup() {
  const token = useGetCsrfToken({ query: { queryKey: getGetCsrfTokenQueryKey(), staleTime: 5 * 60_000 } });
  useEffect(() => {
    if (token.data?.token) {
      setSessionFetchConfig({ csrfToken: token.data.token, credentials: 'include', refreshCsrfToken });
    }
  }, [token.data]);
  return null;
}

function ToastHost() {
  const [message, setMessage] = useState('');
  useEffect(() => { const listener = (event: Event) => { const text = (event as CustomEvent<string>).detail; setMessage(text); window.setTimeout(() => setMessage(''), 2800); }; window.addEventListener('uptown-toast', listener); return () => window.removeEventListener('uptown-toast', listener); }, []);
  return message ? <div className="toastline" role="status">{message}</div> : null;
}
function notify(text: string) { window.dispatchEvent(new CustomEvent('uptown-toast', { detail: text })); }
function Loading() { return <div className="stack"><div className="skeleton" style={{ width: '40%', height: 30 }} /><div className="grid-stats">{[1, 2, 3, 4].map(i => <div className="card" key={i}><div className="skeleton" /><div className="skeleton" style={{ marginTop: 20, width: '65%', height: 28 }} /></div>)}</div><div className="card"><div className="skeleton" style={{ height: 180 }} /></div></div>; }
function Failure({ message, retry }: { message: string; retry: () => void }) { return <div className="card empty"><Activity size={26} /><strong>Could not load this view</strong><span>{message}</span><div style={{ marginTop: 16 }}><button className="btn secondary" onClick={retry}><RefreshCw size={15} /> Try again</button></div></div>; }
function Empty({ title, text }: { title: string; text: string }) { return <div className="empty"><Clipboard size={25} /><strong>{title}</strong><span>{text}</span></div>; }
function Status({ value }: { value: string }) { return <span className={`pill ${value}`}>{value.replace('_', ' ')}</span>; }
function Button({ children, className = '', ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) { return <button className={`btn ${className}`} {...props}>{children}</button>; }
function Field({ label, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { label: string }) { return <label>{label}<input className="input" {...props} /></label>; }
function PageTitle({ label, title, trailing }: { label: string; title: string; trailing?: React.ReactNode }) { return <div className="topbar"><div><div className="eyebrow">{label}</div><h1 className="page-title">{title}</h1></div>{trailing}</div>; }
const affiliateLinks = [
  { href: '/dashboard', label: 'Overview', icon: Home }, { href: '/sales', label: 'Refill activity', icon: Activity },
  { href: '/commissions', label: 'Commissions', icon: BarChart3 }, { href: '/leaderboard', label: 'Leaderboard', icon: Gauge }, { href: '/payouts', label: 'Payouts', icon: Wallet },
];
const adminLinks = [{ href: '/dashboard', label: 'Overview', icon: Home }, { href: '/sales', label: 'Refill queue', icon: Activity }, { href: '/admin/affiliates', label: 'Affiliates', icon: Users }, { href: '/payouts', label: 'Payouts', icon: Wallet }, { href: '/leaderboard', label: 'Leaderboard', icon: BarChart3 }, { href: '/admin/tiers', label: 'Tier programme', icon: Gauge }, { href: '/admin/settings', label: 'Settings', icon: Settings }];

function Shell({ user, children }: { user: PortalUser; children: React.ReactNode }) {
  const [path, setPath] = useLocation(); const logout = useLogoutUser(); const query = useQueryClient();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarHidden, setSidebarHidden] = useState(false);
  const mobileMenuToggleRef = useRef<HTMLButtonElement>(null);
  const mobileMenuCloseRef = useRef<HTMLButtonElement>(null);
  const mobileMenuDialogRef = useRef<HTMLElement>(null);
  const links = user.role === 'admin'
    ? adminLinks
    : user.status === 'approved'
      ? affiliateLinks
      : affiliateLinks.slice(0, 1);
  const doLogout = () => logout.mutate(undefined, { onSuccess: () => { query.clear(); setPath('/'); }, onError: e => notify(errorText(e)) });
  const closeMobileMenu = () => {
    setMobileMenuOpen(false);
    mobileMenuToggleRef.current?.focus();
  };
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const previousOverflow = document.body.style.overflow;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeMobileMenu();
        return;
      }
      if (event.key !== 'Tab') return;
      const focusable = mobileMenuDialogRef.current?.querySelectorAll<HTMLElement>('a[href], button:not(:disabled)');
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    const closeOnDesktop = () => {
      if (window.matchMedia('(min-width: 1001px)').matches) closeMobileMenu();
    };
    document.body.style.overflow = 'hidden';
    mobileMenuCloseRef.current?.focus();
    window.addEventListener('keydown', closeOnEscape);
    window.addEventListener('resize', closeOnDesktop);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', closeOnEscape);
      window.removeEventListener('resize', closeOnDesktop);
    };
  }, [mobileMenuOpen]);
  return <div className={`shell ${sidebarHidden ? 'sidebar-hidden' : ''}`}>
    <aside id="portal-sidebar" className="side"><div className="brand"><img className="brand-logo" src={brandLogo} alt="" width="52" height="52" /><span>uptown<br /><span style={{ fontSize: 10, letterSpacing: '.12em', opacity: .72 }}>GAS HUB</span></span></div>
      <div><div className="nav-label">Workspace</div><nav className="nav-group">{links.map(({ href, label, icon: Icon }) => <Link href={href} key={href} className={`nav-item ${path === href ? 'active' : ''}`}><Icon size={17} />{label}</Link>)}</nav></div>
      <div style={{ marginTop: 'auto' }}><div className="nav-label">Signed in as</div><div style={{ padding: '7px 12px 16px', fontWeight: 600, fontSize: 13 }}>{user.name}<div style={{ color: '#aab9d2', fontSize: 11, marginTop: 3 }}>{user.role === 'admin' ? 'Operations admin' : `${user.status} partner`}</div></div><button className="nav-item" onClick={doLogout}><LogOut size={16} /> Sign out</button></div>
    </aside>
    <button className="desktop-sidebar-toggle" type="button" aria-label={sidebarHidden ? 'Show navigation' : 'Hide navigation'} aria-expanded={!sidebarHidden} aria-controls="portal-sidebar" title={sidebarHidden ? 'Show navigation' : 'Hide navigation'} onClick={() => setSidebarHidden(hidden => !hidden)}>
      {sidebarHidden ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
    </button>
    {mobileMenuOpen && <>
      <button className="mobile-drawer-backdrop" type="button" aria-label="Close navigation menu" onClick={closeMobileMenu} />
      <aside ref={mobileMenuDialogRef} id="portal-mobile-drawer" className="mobile-drawer" role="dialog" aria-modal="true" aria-label="Portal navigation">
        <div className="mobile-drawer-header">
          <div className="brand"><img className="brand-logo" src={brandLogo} alt="" width="44" height="44" /> Uptown Gas Hub</div>
          <button ref={mobileMenuCloseRef} className="mobile-drawer-close" type="button" aria-label="Close navigation menu" onClick={closeMobileMenu}><X size={20} /></button>
        </div>
        <nav className="mobile-drawer-nav" aria-label="Workspace">
          {links.map(({ href, label, icon: Icon }) => <Link href={href} key={href} className={`nav-item ${path === href ? 'active' : ''}`} onClick={closeMobileMenu}><Icon size={17} />{label}</Link>)}
        </nav>
        <div className="mobile-drawer-account">
          <div className="nav-label">Signed in as</div>
          <div className="mobile-drawer-user">{user.name}<span>{user.role === 'admin' ? 'Operations admin' : `${user.status} partner`}</span></div>
          <button className="nav-item" onClick={doLogout}><LogOut size={16} /> Sign out</button>
        </div>
      </aside>
    </>}
    <main className="main">
      <div className="mobile-workspace-banner no-print"><span className="mobile-workspace-mark">UG</span><span className="mobile-workspace-name"><strong>{user.role === 'admin' ? 'OPERATIONS WORKSPACE' : 'PARTNER WORKSPACE'}</strong><small>Uptown Gas Hub · Gas at your doorstep</small></span><i aria-hidden="true" /><button ref={mobileMenuToggleRef} className="mobile-menu-toggle" type="button" aria-label="Open navigation menu" aria-expanded={mobileMenuOpen} aria-controls="portal-mobile-drawer" onClick={() => setMobileMenuOpen(true)}><Menu size={18} /><span>Workspace menu</span><ChevronDown size={16} /></button></div>
      {children}<footer className="portal-footer">Uptown Gas Hub · Gas at your doorstep 🚀 · 0717189070</footer>
    </main>
    <div className="portal-floating-actions no-print"><HowItWorksButton /><WhatsAppContact referralCode={user.referralCode} compact /></div>
  </div>;
}

function AuthFrame({ children, showHelp = true }: { children: React.ReactNode; showHelp?: boolean }) {
  return <div className="auth-page">
    <div className="auth-scene" aria-hidden="true">
      <div className="auth-float-orbit auth-float-orbit-one" />
      <div className="auth-float-orbit auth-float-orbit-two" />
      <div className="auth-float-orb auth-float-orb-one" />
      <div className="auth-float-orb auth-float-orb-two" />
      <div className="auth-float-cube" />
    </div>
    <header className="auth-header"><Link href="/" className="auth-home-link" aria-label="Uptown Gas Hub home"><img className="brand-logo" src={brandLogo} alt="" width="44" height="44" /><span>UPTOWN GAS HUB</span></Link></header>
    {showHelp && <div className="auth-help"><HowItWorksButton /></div>}
    <main className="auth-form-panel"><div className="auth-form-inner">{children}</div></main>
  </div>;
}
function HomePage() {
  return <div className="home-page">
    <header className="home-header" aria-label="Uptown Gas Hub">
      <div className="home-header-animation" role="img" aria-label="3D animated Uptown Gas Hub logo">
        <div className="home-header-ring home-header-ring-one" />
        <div className="home-header-ring home-header-ring-two" />
        <div className="home-header-core"><img src={brandLogo} alt="" width="48" height="48" /></div>
      </div>
    </header>
    <main>
      <section className="home-hero">
        <div className="home-copy">
          <div className="home-kicker"><span /> PARTNER PORTAL</div>
          <h1>Grow your network.<br /><span>Track every refill.</span></h1>
          <p>Your referrals and commissions, all in one place.</p>
          <div className="home-actions">
            <Link href="/register" className="btn home-join-button"><Users size={17} /> Become a partner <ChevronRight size={16} /></Link>
            <Link href="/login" className="btn home-signin-button"><LogIn size={16} /> Partner sign in</Link>
          </div>
          <div className="home-proof-row"><span><Check size={15} /> Personal referral code</span><span><Check size={15} /> Clear earnings</span></div>
        </div>
        <div className="home-visual" aria-hidden="true">
          <div className="home-visual-grid" />
          <div className="home-visual-halo" />
          <div className="home-orbit home-orbit-one" />
          <div className="home-orbit home-orbit-two" />
          <div className="home-cylinder">
            <div className="home-cylinder-handle" />
            <div className="home-cylinder-valve" />
            <div className="home-cylinder-neck" />
            <div className="home-cylinder-body">
              <div className="home-cylinder-gloss" />
              <div className="home-cylinder-mark"><img src={brandLogo} alt="" /><span>UPTOWN<br /><strong>GAS HUB</strong></span></div>
              <div className="home-cylinder-band">CLEAN ENERGY · LOCAL CARE</div>
            </div>
            <div className="home-cylinder-base" />
          </div>
          <div className="home-float-card home-float-delivery"><span className="home-float-icon"><Activity size={17} /></span><span><strong>Partner network</strong><small>Track referrals</small></span><i /></div>
          <div className="home-float-card home-float-safety"><span className="home-float-icon"><ShieldCheck size={17} /></span><span><strong>Your referral code</strong><small>Share your link</small></span></div>
          <div className="home-float-card home-float-referrals"><Check size={18} /><span>REFILLS · COMMISSIONS</span><ChevronRight size={16} /></div>
        </div>
      </section>
    </main>
    <footer className="home-footer"><span>Uptown Gas Hub</span></footer>
  </div>;
}
function Login() {
  const [location, setLocation] = useLocation(); const login = useLoginUser(); const [error, setError] = useState(''); const formRef = useRef<HTMLFormElement>(null);
  const clearPasswordAfterUnauthorized = (err: unknown) => {
    setError(errorText(err));
    if (!hasHttpStatus(err, 401)) return;
    const passwordInput = formRef.current?.querySelector<HTMLInputElement>('input[name="password"]');
    if (passwordInput) {
      passwordInput.value = '';
      passwordInput.focus();
    }
  };
  return <AuthFrame showHelp={false}><div className="eyebrow">PARTNER PORTAL</div><h1 className="page-title" style={{ marginBottom: 8 }}>Welcome back</h1><p className="muted" style={{ marginBottom: 26 }}>Sign in to manage your neighborhood referrals.</p>
    {error && <div className="pill rejected" role="alert" style={{ marginBottom: 15, fontSize: 12 }}>{error}</div>}
    <form ref={formRef} className="stack" onSubmit={e => { e.preventDefault(); const f = new FormData(e.currentTarget); setError(''); login.mutate({ data: { email: String(f.get('email')), password: String(f.get('password')) } }, { onSuccess: () => setLocation('/dashboard'), onError: clearPasswordAfterUnauthorized }); }}>
      <Field name="email" type="email" label="Email address" required autoComplete="email" data-testid="input-email" /><PasswordField name="password" label="Password" required maxLength={128} autoComplete="current-password" data-testid="input-password" />
      <Link href="/forgot-password" className="subtle" style={{ justifySelf: 'end', color: 'hsl(var(--primary))', textDecoration: 'none' }}>Forgot password?</Link><Button type="submit" disabled={login.isPending}>{login.isPending ? 'Signing in…' : 'Sign in'} <ChevronRight size={16} /></Button>
    </form><div className="divider" /><p className="muted" style={{ textAlign: 'center' }}>New to the partner network? <Link href="/register" style={{ color: 'hsl(var(--primary))', fontWeight: 700 }}>Apply to join</Link></p>
  </AuthFrame>;
}
function HowItWorksButton() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [open]);
  return <>
    <Button className="secondary" onClick={() => setOpen(true)}><CircleHelp size={15} />How it works</Button>
    {open && <div className="help-backdrop" onClick={() => setOpen(false)}><section className="card help-dialog" role="dialog" aria-modal="true" aria-labelledby="how-it-works-title" onClick={event => event.stopPropagation()}>
      <div className="section-head"><h2 id="how-it-works-title">How the partner portal works</h2><button className="btn ghost" aria-label="Close" onClick={() => setOpen(false)}><X size={16} /></button></div>
      <ol className="help-steps">
        <li><strong>Apply to join</strong><span>Register with your name and contact details. Uptown reviews your application.</span></li>
        <li><strong>Get your personal code</strong><span>Your short first-name code is ready to share once your account is approved.</span></li>
        <li><strong>Refer a customer</strong><span>Share your referral link or code when a neighbour orders a gas refill.</span></li>
        <li><strong>Track progress</strong><span>Approved refills count toward your tier and commission. Pending refills are not counted yet.</span></li>
        <li><strong>Request your payout</strong><span>Follow your earnings and submit a payout request when you meet the minimum.</span></li>
      </ol>
      <p className="muted help-status"><strong>Status guide:</strong> Pending means awaiting review; approved refills qualify for earnings; voided refills do not.</p>
      <Button onClick={() => setOpen(false)}>Got it</Button>
    </section></div>}
  </>;
}
function PasswordField({ label, ...props }: Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> & { label: string }) {
  const [visible, setVisible] = useState(false);
  return <label className="password-field">{label}<div className="password-input"><input className="input" {...props} type={visible ? 'text' : 'password'} /><button className="password-toggle" type="button" onClick={() => setVisible(value => !value)} aria-label={visible ? 'Hide password' : 'Show password'} aria-pressed={visible}>{visible ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></label>;
}
function Register() {
  const [loc, setLoc] = useLocation(); const register = useRegisterAffiliate(); const [notice, setNotice] = useState(''); const formRef = useRef<HTMLFormElement>(null); const [referralCode, setReferralCode] = useState(getSignupReferralCode);
  return <AuthFrame showHelp={false}><div className="eyebrow">BECOME A PARTNER</div><h1 className="page-title">Your neighbourhood, your network.</h1><p className="muted" style={{ marginBottom: 22 }}>Apply in a few minutes. Our team reviews every new account.</p>
    {notice && <div className="card" style={{ marginBottom: 14, color: 'hsl(var(--primary))' }}>{notice}</div>}
    <form ref={formRef} className="stack" onSubmit={e => { e.preventDefault(); const f = new FormData(e.currentTarget); const password = String(f.get('password')); if (password !== f.get('confirmPassword')) { setNotice('Your passwords do not match. Please check and try again.'); return; } setNotice(''); const enteredReferralCode = String(f.get('referralCode') || '').trim(); register.mutate({ data: { name: String(f.get('name')), email: String(f.get('email')), phone: String(f.get('phone')), password, referralCode: enteredReferralCode || undefined } }, { onSuccess: () => { formRef.current?.reset(); setReferralCode(''); clearSignupReferralCode(); setNotice('Application received. You can sign in once an administrator approves your account.'); }, onError: err => setNotice(errorText(err)) }); }}>
      <Field name="name" label="Full name" autoComplete="name" required minLength={2} /><Field name="phone" label="Mobile number" type="tel" autoComplete="tel" placeholder="+254 7…" required minLength={9} /><Field name="email" label="Email address" type="email" autoComplete="email" required /><Field name="referralCode" label="Referral code (optional)" placeholder="Enter a code or open a referral link" autoCapitalize="characters" maxLength={32} value={referralCode} onChange={event => setReferralCode(event.target.value)} /><PasswordField name="password" label="Create password" autoComplete="new-password" minLength={10} maxLength={128} required /><PasswordField name="confirmPassword" label="Confirm password" autoComplete="new-password" minLength={10} maxLength={128} required /><Button disabled={register.isPending}>{register.isPending ? 'Sending application…' : 'Submit application'} <ChevronRight size={16} /></Button>
    </form><p className="muted" style={{ marginTop: 20, textAlign: 'center' }}>Already a partner? <Link href="/login" style={{ color: 'hsl(var(--primary))' }}>Sign in</Link></p></AuthFrame>;
}
function ForgotPassword() {
  const reset = useRequestPasswordReset(); const [done, setDone] = useState(false);
  return <AuthFrame><div className="eyebrow">ACCOUNT RECOVERY</div><h1 className="page-title">Reset your password</h1><p className="muted" style={{ marginBottom: 22 }}>Enter the email on your account and we’ll send a reset link if it exists.</p>{done ? <div className="card">If that email is registered, a reset link is on its way.</div> : <form className="stack" onSubmit={e => { e.preventDefault(); const f = new FormData(e.currentTarget); reset.mutate({ data: { email: String(f.get('email')) } }, { onSuccess: () => setDone(true), onError: err => notify(errorText(err)) }); }}><Field name="email" label="Email address" type="email" autoComplete="email" required /><Button disabled={reset.isPending}>{reset.isPending ? 'Sending…' : 'Send reset link'}</Button></form>}<p className="muted" style={{ marginTop: 20 }}><Link href="/login">Return to sign in</Link></p></AuthFrame>;
}
function ResetPassword() {
  const reset = useResetPassword(); const [loc, setLoc] = useLocation(); const [message, setMessage] = useState('');
  const tokenFromUrl = new URLSearchParams(window.location.search).get('token') || '';
  return <AuthFrame><div className="eyebrow">ACCOUNT RECOVERY</div><h1 className="page-title">Choose a new password</h1><p className="muted">Use the secure reset token from your email.</p><form className="stack" style={{ marginTop: 20 }} onSubmit={e => { e.preventDefault(); const f = new FormData(e.currentTarget); const password = String(f.get('password')); if (password !== f.get('confirm')) { setMessage('Passwords do not match.'); return; } reset.mutate({ data: { token: String(f.get('token')), password } }, { onSuccess: () => { setMessage('Password updated. Please sign in.'); setTimeout(() => setLoc('/login'), 1200); }, onError: err => setMessage(errorText(err)) }); }}><Field name="token" label="Reset token" autoComplete="one-time-code" required minLength={32} defaultValue={tokenFromUrl} /><Field name="password" label="New password" type="password" autoComplete="new-password" required minLength={10} maxLength={128} /><Field name="confirm" label="Confirm new password" type="password" autoComplete="new-password" required minLength={10} maxLength={128} />{message && <div className="muted" role="status">{message}</div>}<Button disabled={reset.isPending}>{reset.isPending ? 'Updating…' : 'Save new password'}</Button></form></AuthFrame>;
}

function ReferralCard({ code, baseUrl }: { code: string | null; baseUrl?: string }) {
  const [copied, setCopied] = useState(false); const url = code ? `${(baseUrl || window.location.origin).replace(/\/$/, '')}/?order=${encodeURIComponent(code)}` : '';
  const copy = async () => { if (!url) return; try { await navigator.clipboard.writeText(url); setCopied(true); notify('Referral link copied'); setTimeout(() => setCopied(false), 1500); } catch { notify('Copy is not available on this device'); } };
  return <div className="hero-panel"><div className="row" style={{ position: 'relative', zIndex: 1, alignItems: 'center' }}><div style={{ flex: 1 }}><div className="eyebrow" style={{ color: '#c0cfea' }}>YOUR PERSONAL REFERRAL</div><h2 className="display" style={{ margin: '10px 0 7px' }}>Every refill starts with a neighbour.</h2><p>Share your link. Approved refills earn your commission.</p><div className="row" style={{ justifyContent: 'flex-start', gap: 20, marginTop: 22, flexWrap: 'wrap' }}><div><div className="subtle" style={{ color: '#c4d1e7' }}>Your partner code</div><div className="referral-code">{code || 'Pending approval'}</div></div><div className="row no-print" style={{ gap: 8 }}><Button className="secondary" disabled={!code} onClick={copy}>{copied ? <Check size={15} /> : <Clipboard size={15} />}{copied ? 'Copied' : 'Copy link'}</Button><Button className="ghost" style={{ color: 'white', borderColor: '#6f83a5' }} onClick={() => window.print()}><QrCode size={15} /> Print share card</Button></div></div>{url && <div className="subtle" style={{ marginTop: 12, color: '#cbd8ed', wordBreak: 'break-all' }}>{url}</div>}</div>{code && <div className="qr-print" style={{ background: '#fff', padding: 7, borderRadius: 11, flexShrink: 0 }}><QrCode value={url} /><div style={{ color: '#152441', fontSize: 9, fontWeight: 700, textAlign: 'center', marginTop: 3 }}>{code}</div></div>}</div></div>;
}
function Metric({ label, value, foot, icon: Icon }: { label: string; value: string; foot?: string; icon: typeof Activity }) { return <div className="card stat-card"><div className="row"><span className="eyebrow">{label}</span><Icon size={14} color="hsl(var(--primary))" /></div><div className="stat-value">{value}</div><div className="subtle">{foot}</div></div>; }
function ProgressPanel({ title, count, target, note }: { title: string; count: number; target: number; note?: string }) {
  const percent = target > 0 ? Math.max(0, Math.min(100, Math.round((count / target) * 100))) : 0;
  return <div className="card"><div className="section-head"><h2>{title}</h2><span className="pill approved">{percent}%</span></div><div className="progress"><i style={{ width: `${percent}%` }} /></div><p className="muted" style={{ marginTop: 10 }}>{count} of {target} approved refills this month · {Math.max(0, target - count)} remaining</p>{note && <p className="subtle" style={{ marginTop: 6 }}>{note}</p>}</div>;
}
function TargetBanner({ target }: { target: number }) {
  return <div className="target-banner"><div className="target-main"><small>BUSINESS DAILY TARGET</small><strong>10 refills</strong><span>{target} refills/month target</span></div><div className="target-caption">Business daily target — 10 refills — {target} refills/month target</div><div className="target-badge">10 / day</div></div>;
}
function QrCode({ value, size: iconSize }: { value?: string; size?: number }) {
  if (!value) return <QrIcon size={iconSize || 15} />;
  return <QRCodeSVG value={value} size={iconSize || 112} level="M" includeMargin title="QR code for your referral link" fgColor="#152441" bgColor="#ffffff" />;
}
function RefillTable({ rows, admin, review }: { rows: Refill[]; admin?: boolean; review?: (id: string, status: 'approved' | 'voided') => void }) {
  return <div className="table-wrap"><table><thead><tr><th>Customer / partner</th><th>Refill</th><th>Sale value</th><th>Commission</th><th>Status</th><th>Date</th>{admin && <th>Review</th>}</tr></thead><tbody>{rows.map(r => <tr key={r.id}><td><strong>{r.customerName}</strong><div className="subtle">{admin ? r.affiliateName : r.referralCode}</div></td><td>{r.litres} L</td><td>{currency(r.amountKES)}</td><td>{currency(r.commissionKES)}{r.tierName && <span className="subtle"> ({currency(r.commissionPerRefillKES)} per refill)</span>}</td><td><Status value={r.status} /></td><td>{date(r.refillDate)}</td>{admin && <td>{r.status === 'pending' && <div className="row"><button aria-label="Approve refill" className="btn" onClick={() => review?.(r.id, 'approved')}><Check size={14} /></button><button aria-label="Void refill" className="btn danger" onClick={() => review?.(r.id, 'voided')}><X size={14} /></button></div>}</td>}</tr>)}</tbody></table></div>;
}
function DashboardPage({ user }: { user: PortalUser }) {
  const dash = useGetDashboard({ query: { queryKey: getGetDashboardQueryKey() } }); const settings = useGetAdminSettings({ query: { queryKey: getGetAdminSettingsQueryKey(), enabled: user.role === 'admin' } });
  const [refillOpen, setRefillOpen] = useState(false); const [period, setPeriod] = useState<'week' | 'month' | 'all_time'>('week');
  const leaderboard = useGetLeaderboard({ period, metric: 'refills' }, { query: { queryKey: getGetLeaderboardQueryKey({ period, metric: 'refills' }) } });
  if (dash.isLoading) return <Loading />; if (dash.isError || !dash.data) return <Failure message={errorText(dash.error)} retry={() => dash.refetch()} />;
  const d = dash.data; const admin = user.role === 'admin'; const stats = d.stats; const base = settings.data?.referralBaseUrl;
  const leaders = [...(leaderboard.data || d.leaderboard)].slice(0, 5);
  const monthCount = stats.monthRefillCount || 0; const monthTarget = stats.monthlyTargetRefills || 300;
  return <div className="stack animate-in"><PageTitle label={admin ? 'OPERATIONS DESK' : `GOOD TO SEE YOU, ${d.account.name.split(' ')[0].toUpperCase()}`} title={admin ? 'Today at Uptown' : 'Your partner hub'} trailing={admin && <Button className="secondary" onClick={() => { /* export is available from the sales workspace */ window.location.assign('/sales'); }}><Download size={13} /> Sales workspace</Button>} />
    <TargetBanner target={monthTarget} />
    {admin ? <><div className="grid-stats"><Metric label="New applications" value={String(d.admin?.pendingAffiliates || 0)} foot="Awaiting your review" icon={Users} /><Metric label="Refills to review" value={String(d.admin?.pendingRefills || 0)} foot="Pending approval" icon={Activity} /><Metric label="Payouts to review" value={String(d.admin?.pendingPayouts || 0)} foot="Partner requests" icon={Wallet} /><Metric label="Revenue this month" value={currency(d.admin?.monthRevenueKES)} foot={`${currency(d.admin?.monthCommissionKES)} in commissions`} icon={BarChart3} /></div><ProgressPanel title="Monthly target progress" count={monthCount} target={monthTarget} note="Approved refills recorded across the network this calendar month." /></>
      : <><ReferralCard code={d.account.referralCode} baseUrl={base} /><div className="grid-stats"><Metric label="People referred" value={String(stats.referralCount)} foot="Applications linked to your referral code" icon={Users} /><Metric label="Approved refills" value={String(stats.refillCount)} foot="All-time partner total" icon={Activity} /><Metric label="Neighbourhood sales" value={currency(stats.revenueKES)} foot="From approved refills" icon={BarChart3} /><Metric label="Commission earned" value={currency(stats.commissionKES)} foot="Approved refill earnings" icon={ArrowUpRight} /><Metric label="Available to withdraw" value={currency(stats.availableKES)} foot={`Minimum payout ${currency(stats.minimumPayoutKES)}`} icon={Wallet} /></div><ProgressPanel title="Invite progress" count={monthCount} target={monthTarget} note="Every approved refill using your code moves this progress line forward." /><div className="card"><div className="section-head"><h2>Your next milestone</h2><span className="pill approved">{stats.currentTier || 'Starter'} tier</span></div><p className="muted">{stats.nextTier ? `Keep the momentum going toward ${stats.nextTier}.` : 'You are at the highest available tier.'}</p><div className="progress"><i style={{ width: `${Math.max(0, Math.min(100, stats.tierProgress || 0))}%` }} /></div><div className="row subtle" style={{ marginTop: 9 }}><span>{stats.nextTier ? `Approved refills toward ${stats.nextTier}` : 'Top tier progress'}</span><strong>{Math.round(stats.tierProgress || 0)}%</strong></div><p className="subtle" style={{ margin: '8px 0 0' }}>Approved refills and their sales value determine your tier; pending refills wait for review.</p></div></>}
    <div className="grid-stats" style={{ gridTemplateColumns: 'minmax(0,1.4fr) minmax(260px,.8fr)' }}>
      <section className="card"><div className="section-head"><h2>{admin ? 'Latest refill activity' : 'Recent refills'}</h2><Link href="/sales" className="subtle" style={{ color: 'hsl(var(--primary))' }}>View all →</Link></div>{d.recentRefills.length ? <RefillTable rows={d.recentRefills.slice(0, 5)} /> : <Empty title="Your story starts here" text="Once a refill is submitted and approved, it will appear here." />}</section>
      <section className="card"><div className="section-head"><h2>Partner leaderboard</h2><select value={period} onChange={e => setPeriod(e.target.value as typeof period)} style={{ width: 'auto', fontSize: 11 }}><option value="week">This week</option><option value="month">This month</option><option value="all_time">All time</option></select></div>{leaderboard.isLoading ? <div className="skeleton" /> : <div className="stack" style={{ gap: 8 }}>{leaders.map((l, i) => <div key={l.affiliateId} className="row" style={{ padding: '8px 0', borderBottom: '1px solid hsl(var(--border))' }}><div className="row" style={{ justifyContent: 'flex-start' }}><strong className="display" style={{ color: i === 0 ? 'hsl(var(--primary))' : 'hsl(var(--muted-foreground))', width: 24 }}>0{l.rank}</strong><span><strong style={{ fontSize: 13 }}>{l.name}</strong><div className="subtle">{l.tierName}</div></span></div><strong>{l.refillCount} refills</strong></div>)}</div>}<Link href="/leaderboard" className="btn ghost" style={{ width: '100%', textDecoration: 'none', marginTop: 14 }}>See full rankings</Link></section>
    </div>
    {!admin && user.status !== 'approved' && <div className="card"><div className="row"><ShieldCheck size={20} color="hsl(var(--accent))" /><div><strong>Application under review</strong><div className="muted">Your account needs administrator approval before referrals are activated.</div></div></div></div>}
    {refillOpen && <Modal title="Record a refill" close={() => setRefillOpen(false)}><RefillForm code={user.referralCode || ''} onDone={() => { setRefillOpen(false); dash.refetch(); }} /></Modal>}
  </div>;
}
function Modal({ title, close, children }: { title: string; close: () => void; children: React.ReactNode }) { return <div onClick={close} style={{ position: 'fixed', inset: 0, zIndex: 50, background: '#111a2db3', display: 'grid', placeItems: 'center', padding: 16 }}><div className="card animate-in" onClick={e => e.stopPropagation()} style={{ width: 'min(100%,560px)', maxHeight: '90dvh', overflow: 'auto' }}><div className="section-head"><h2>{title}</h2><button className="btn ghost" onClick={close}><X size={16} /></button></div>{children}</div></div>; }
function RefillForm({ code = '', orderRequest, onDone }: { code?: string; orderRequest?: CustomerOrderRequest; onDone: () => void }) {
  const create = useCreateRefill(); const query = useQueryClient();
  return <form className="form-grid" onSubmit={e => { e.preventDefault(); const f = new FormData(e.currentTarget); create.mutate({ data: { orderRequestId: orderRequest?.id, referralCode: String(f.get('referralCode')), customerName: String(f.get('customerName')), customerPhone: String(f.get('customerPhone') || ''), litres: Number(f.get('litres')), amountKES: Number(f.get('amountKES')), refillDate: String(f.get('refillDate')), notes: String(f.get('notes') || '') } }, { onSuccess: () => { [getListAllSalesQueryKey(), getListMySalesQueryKey(), getListCustomerOrderRequestsQueryKey(), getGetDashboardQueryKey()].forEach(queryKey => query.invalidateQueries({ queryKey })); notify('Refill recorded for review'); onDone(); }, onError: err => notify(errorText(err)) }); }}>
    <Field className="wide" name="referralCode" label="Partner referral code" defaultValue={orderRequest?.referralCode || code} required minLength={3} /><Field name="customerName" label="Customer name" defaultValue={orderRequest?.customerName || ''} required minLength={2} /><Field name="customerPhone" label="Customer phone (optional)" defaultValue={orderRequest?.customerPhone || ''} /><Field name="litres" label="Cylinder size (litres)" type="number" min="1" step="1" required /><Field name="amountKES" label="Refill amount (KES)" type="number" min="1" required /><Field name="refillDate" label="Refill date" type="date" required defaultValue={new Date().toISOString().slice(0, 10)} /><label className="wide">Notes<textarea name="notes" rows={3} maxLength={1000} defaultValue={orderRequest ? `${orderRequest.cylinderSize} x ${orderRequest.quantity}${orderRequest.notes ? `; ${orderRequest.notes}` : ''}` : ''} /></label><div className="wide row"><span className="subtle">Commission is earned only after the refill is approved.</span><Button disabled={create.isPending}>{create.isPending ? 'Saving…' : 'Record refill'}</Button></div>
  </form>;
}

function AffiliateSales() {
  const sales = useListMySales({ query: { queryKey: getListMySalesQueryKey() } });
  if (sales.isLoading) return <Loading />; if (sales.isError || !sales.data) return <Failure message={errorText(sales.error)} retry={() => sales.refetch()} />;
  return <div className="stack animate-in"><PageTitle label="PARTNER ACTIVITY" title="Refill history" /> <div className="card">{sales.data.length ? <RefillTable rows={sales.data} /> : <Empty title="No refills yet" text="Share your personal referral link to bring your first customer in." />}</div></div>;
}
function AdminSales() {
  const [filter, setFilter] = useState('all'); const sales = useListAllSales({ status: filter as 'all' | 'pending' | 'approved' | 'voided' }, { query: { queryKey: getListAllSalesQueryKey({ status: filter as 'all' | 'pending' | 'approved' | 'voided' }) } });
  const orderRequests = useListCustomerOrderRequests({ query: { queryKey: getListCustomerOrderRequestsQueryKey() } });
  const [open, setOpen] = useState(false); const [selectedOrderRequest, setSelectedOrderRequest] = useState<CustomerOrderRequest | null>(null); const review = useReviewRefill(); const query = useQueryClient();
  const report = useExportAdminReport({ query: { queryKey: getExportAdminReportQueryKey(), enabled: false } });
  const exportCsv = async () => { try { const result = await report.refetch(); if (result.data) { const blob = new Blob([result.data], { type: 'text/csv;charset=utf-8' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'uptown-approved-refills.csv'; a.click(); URL.revokeObjectURL(a.href); notify('CSV report downloaded'); } } catch { notify('Report could not be downloaded'); } };
  const onReview = (id: string, status: 'approved' | 'voided') => { const reason = status === 'voided' ? window.prompt('Reason for voiding this refill?') || undefined : undefined; if (status === 'voided' && !reason) return; review.mutate({ id, data: { status, reason } }, { onSuccess: () => { [getListAllSalesQueryKey(), getGetDashboardQueryKey()].forEach(queryKey => query.invalidateQueries({ queryKey })); notify(status === 'approved' ? 'Refill approved' : 'Refill voided'); }, onError: e => notify(errorText(e)) }); };
  return <div className="stack animate-in"><PageTitle label="OPERATIONS / REFILLS" title="Refill queue" trailing={<div className="row"><Button className="secondary" onClick={exportCsv} disabled={report.isFetching}><Download size={15} />{report.isFetching ? 'Preparing…' : 'Export CSV'}</Button><Button onClick={() => setOpen(true)}><Plus size={16} /> Capture refill</Button></div>} />
    <div className="card"><div className="section-head"><h2>Referral order requests</h2><span className="subtle">Confirm the completed refill before recording a sale</span></div>{orderRequests.isLoading ? <div className="skeleton" /> : orderRequests.isError ? <Failure message={errorText(orderRequests.error)} retry={() => orderRequests.refetch()} /> : orderRequests.data?.length ? <div className="table-wrap"><table><thead><tr><th>Customer</th><th>Affiliate</th><th>Order</th><th>Notes</th><th>Received</th><th>Action</th></tr></thead><tbody>{orderRequests.data.map(order => <tr key={order.id}><td><strong>{order.customerName}</strong><div className="subtle">{order.customerPhone}</div></td><td>{order.referralCode}</td><td>{order.cylinderSize} x {order.quantity}</td><td>{order.notes || '—'}</td><td>{date(order.createdAt)}</td><td><Button onClick={() => setSelectedOrderRequest(order)}>Record confirmed refill</Button></td></tr>)}</tbody></table></div> : <Empty title="No referral order requests" text="Orders submitted through an affiliate link will appear here." />}</div>
    <div className="card"><div className="section-head"><h2>All refill records</h2><select aria-label="Filter refill status" value={filter} onChange={e => setFilter(e.target.value)} style={{ width: 'auto' }}><option value="all">All statuses</option><option value="pending">Pending review</option><option value="approved">Approved</option><option value="voided">Voided</option></select></div>{sales.isLoading ? <div className="skeleton" /> : sales.isError ? <Failure message={errorText(sales.error)} retry={() => sales.refetch()} /> : sales.data?.length ? <RefillTable rows={sales.data} admin review={onReview} /> : <Empty title="Queue is clear" text="No refills match this filter." />}</div>
    {open && <Modal title="Capture partner refill" close={() => setOpen(false)}><RefillForm onDone={() => setOpen(false)} /></Modal>}
    {selectedOrderRequest && <Modal title="Record confirmed referral refill" close={() => setSelectedOrderRequest(null)}><RefillForm code={selectedOrderRequest.referralCode} orderRequest={selectedOrderRequest} onDone={() => setSelectedOrderRequest(null)} /></Modal>}</div>;
}
function CommissionsPage() {
  const query = useListMyCommissions({ query: { queryKey: getListMyCommissionsQueryKey() } });
  if (query.isLoading) return <Loading />; if (query.isError || !query.data) return <Failure message={errorText(query.error)} retry={() => query.refetch()} />;
  const available = query.data.filter(c => c.status === 'available').reduce((a, c) => a + c.amountKES, 0);
  return <div className="stack animate-in"><PageTitle label="EARNINGS" title="Commission ledger" /><div className="grid-stats"><Metric label="Ledger total" value={currency(query.data.reduce((a, c) => a + c.amountKES, 0))} foot="Across all recorded commissions" icon={BarChart3} /><Metric label="Available" value={currency(available)} foot="Ready to request a payout" icon={Wallet} /><Metric label="Transactions" value={String(query.data.length)} foot="Commission records" icon={Activity} /><Metric label="On hold / paid" value={String(query.data.filter(c => c.status !== 'available').length)} foot="Reserved, paid or voided" icon={CreditCard} /></div><div className="card">{query.data.length ? <CommissionTable rows={query.data} /> : <Empty title="No commissions to show" text="Approved refills create commission entries in your ledger." />}</div></div>;
}
function CommissionTable({ rows }: { rows: Commission[] }) { return <div className="table-wrap"><table><thead><tr><th>Customer</th><th>Commission</th><th>Per refill</th><th>Tier</th><th>Status</th><th>Earned</th></tr></thead><tbody>{rows.map(c => <tr key={c.id}><td><strong>{c.customerName}</strong><div className="subtle">Refill #{c.refillId.slice(0, 8)}</div></td><td><strong>{currency(c.amountKES)}</strong></td><td>{currency(c.commissionPerRefillKES)}</td><td>{c.tierName}</td><td><Status value={c.status} /></td><td>{date(c.createdAt)}</td></tr>)}</tbody></table></div>; }
function LeaderboardPage() {
  const [period, setPeriod] = useState<'week' | 'month' | 'all_time'>('week'); const [metric, setMetric] = useState<'refills' | 'revenue' | 'earnings'>('refills');
  const data = useGetLeaderboard({ period, metric }, { query: { queryKey: getGetLeaderboardQueryKey({ period, metric }) } });
  if (data.isLoading) return <Loading />; if (data.isError || !data.data) return <Failure message={errorText(data.error)} retry={() => data.refetch()} />;
  const amountKey = metric === 'revenue' ? 'revenueKES' : metric === 'earnings' ? 'earningsKES' : null;
  return <div className="stack animate-in"><PageTitle label="NEIGHBOURHOOD MOMENTUM" title="Partner leaderboard" /><div className="card"><div className="row" style={{ justifyContent: 'flex-start', flexWrap: 'wrap', gap: 9, marginBottom: 20 }}><select aria-label="Ranking period" value={period} onChange={e => setPeriod(e.target.value as typeof period)} style={{ width: 'auto' }}><option value="week">This week</option><option value="month">This month</option><option value="all_time">All time</option></select><select aria-label="Ranking metric" value={metric} onChange={e => setMetric(e.target.value as typeof metric)} style={{ width: 'auto' }}><option value="refills">Approved refills</option><option value="revenue">Revenue</option><option value="earnings">Partner earnings</option></select></div>{data.data.length ? <div className="table-wrap"><table><thead><tr><th>Rank</th><th>Partner</th><th>Tier</th><th>Refills</th><th>Revenue</th><th>Earnings</th></tr></thead><tbody>{[...data.data].sort((a, b) => metric === 'refills' ? b.refillCount - a.refillCount : (amountKey ? b[amountKey] - a[amountKey] : 0)).map((r, i) => <tr key={r.affiliateId}><td><strong className="display" style={{ fontSize: 19 }}>#{i + 1}</strong></td><td><strong>{r.name}</strong></td><td><span className="pill approved">{r.tierName}</span></td><td>{r.refillCount}</td><td>{currency(r.revenueKES)}</td><td>{currency(r.earningsKES)}</td></tr>)}</tbody></table></div> : <Empty title="No rankings yet" text="Approved partner performance will appear here." />}</div></div>;
}
function PayoutsPage({ admin }: { admin: boolean }) {
  return admin ? <AdminPayouts /> : <AffiliatePayouts />;
}
function AffiliatePayouts() {
  const rows = useListMyPayouts({ query: { queryKey: getListMyPayoutsQueryKey() } }); const dash = useGetDashboard({ query: { queryKey: getGetDashboardQueryKey() } });
  const request = useRequestPayout(); const query = useQueryClient();
  if (rows.isLoading) return <Loading />; if (rows.isError || !rows.data) return <Failure message={errorText(rows.error)} retry={() => rows.refetch()} />;
  const balance = dash.data?.stats.availableKES || 0; const minimum = dash.data?.stats.minimumPayoutKES || 0;
  return <div className="stack animate-in"><PageTitle label="YOUR EARNINGS" title="Payouts" /><div className="grid-stats"><Metric label="Available balance" value={currency(balance)} foot="From approved refills" icon={Wallet} /><Metric label="Minimum request" value={currency(minimum)} foot="Set by Uptown Gas Hub" icon={CreditCard} /></div><div className="card"><div className="section-head"><h2>Request a payout</h2><span className="pill approved">Manual M-Pesa processing</span></div><p className="muted">Submit a request when your available balance meets the minimum. An administrator will review and process it.</p><form className="row" style={{ justifyContent: 'flex-start', flexWrap: 'wrap' }} onSubmit={e => { e.preventDefault(); const amount = Number(new FormData(e.currentTarget).get('amount')); if (amount > balance || amount < minimum) { notify(`Enter an amount between ${currency(minimum)} and ${currency(balance)}`); return; } request.mutate({ data: { amountKES: amount } }, { onSuccess: () => { query.invalidateQueries({ queryKey: getListMyPayoutsQueryKey() }); query.invalidateQueries({ queryKey: getGetDashboardQueryKey() }); notify('Payout request sent for review'); }, onError: err => notify(errorText(err)) }); }}><label style={{ width: 210 }}>Amount (KES)<input className="input" name="amount" type="number" min={minimum} max={balance} step="1" required /></label><Button type="submit" disabled={request.isPending || balance < minimum}>{request.isPending ? 'Submitting…' : 'Request payout'}</Button>{balance < minimum && <span className="subtle">Earn {currency(minimum - balance)} more to reach the minimum.</span>}</form></div><div className="card"><div className="section-head"><h2>Request history</h2></div>{rows.data.length ? <PayoutTable rows={rows.data} /> : <Empty title="No payout requests" text="Your payout activity will be tracked here." />}</div></div>;
}
function AdminPayouts() {
  const [filter, setFilter] = useState('all'); const rows = useListAllPayouts({ status: filter as 'all' | 'pending' | 'approved' | 'rejected' | 'paid' }, { query: { queryKey: getListAllPayoutsQueryKey({ status: filter as 'all' | 'pending' | 'approved' | 'rejected' | 'paid' }) } });
  const review = useReviewPayout(); const query = useQueryClient();
  const action = (p: Payout, status: 'approved' | 'rejected' | 'paid') => {
    let data: { status: 'approved' | 'rejected' | 'paid'; transactionReference?: string; rejectionReason?: string } = { status };
    if (status === 'paid') { const reference = window.prompt('Enter the M-Pesa transaction reference after confirming payment manually:'); if (!reference) return; data.transactionReference = reference; }
    if (status === 'rejected') { const reason = window.prompt('Reason for rejecting this request:'); if (!reason) return; data.rejectionReason = reason; }
    review.mutate({ id: p.id, data }, { onSuccess: () => { [getListAllPayoutsQueryKey(), getGetDashboardQueryKey()].forEach(queryKey => query.invalidateQueries({ queryKey })); notify(`Payout marked ${status}`); }, onError: e => notify(errorText(e)) });
  };
  return <div className="stack animate-in"><PageTitle label="OPERATIONS / PARTNER PAYMENTS" title="Payout review" /><div className="card"><div className="section-head"><h2>Partner payout requests</h2><select value={filter} onChange={e => setFilter(e.target.value)} style={{ width: 'auto' }}><option value="all">All statuses</option><option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option><option value="paid">Paid</option></select></div>{rows.isLoading ? <div className="skeleton" /> : rows.isError ? <Failure message={errorText(rows.error)} retry={() => rows.refetch()} /> : rows.data?.length ? <PayoutTable rows={rows.data} admin action={action} /> : <Empty title="No payout requests" text="New partner requests will appear here." />}</div><div className="card"><div className="row"><ShieldCheck size={20} color="hsl(var(--primary))" /><div><strong>Manual payment control</strong><div className="muted">This workspace does not initiate M-Pesa payments. Confirm payment outside the portal, then record the transaction reference.</div></div></div></div></div>;
}
function PayoutTable({ rows, admin, action }: { rows: Payout[]; admin?: boolean; action?: (p: Payout, status: 'approved' | 'rejected' | 'paid') => void }) { return <div className="table-wrap"><table><thead><tr>{admin && <th>Partner</th>}<th>Requested</th><th>Amount</th><th>Phone</th><th>Status</th><th>Reference / note</th><th>{admin ? 'Actions' : 'Date'}</th></tr></thead><tbody>{rows.map(p => <tr key={p.id}>{admin && <td><strong>{p.affiliateName}</strong></td>}<td>{date(p.createdAt)}</td><td><strong>{currency(p.amountKES)}</strong></td><td>{p.phone}</td><td><Status value={p.status} /></td><td>{p.transactionReference || p.rejectionReason || '—'}</td><td>{admin && p.status === 'pending' ? <div className="row"><button className="btn secondary" onClick={() => action?.(p, 'approved')}>Approve</button><button className="btn danger" onClick={() => action?.(p, 'rejected')}>Reject</button></div> : admin && p.status === 'approved' ? <button className="btn" onClick={() => action?.(p, 'paid')}>Mark paid</button> : date(p.paidAt || p.createdAt)}</td></tr>)}</tbody></table></div>; }

function AffiliatesPage() {
  const [filter, setFilter] = useState('pending'); const [search, setSearch] = useState('');
  const affiliates = useListAffiliates({ status: filter as 'pending' | 'approved' | 'rejected' | 'suspended' | 'all' }, { query: { queryKey: getListAffiliatesQueryKey({ status: filter as 'pending' | 'approved' | 'rejected' | 'suspended' | 'all' }) } });
  const review = useReviewAffiliate(); const query = useQueryClient();
  const act = (a: Affiliate, status: 'approved' | 'rejected' | 'suspended') => {
    const prompt = status === 'rejected'
      ? `Reason for rejecting ${a.name} (${a.referralCode})?`
      : status === 'suspended'
        ? `Remove portal access for ${a.name} (${a.referralCode})? Their referral code and history will be kept. Enter a reason:`
        : undefined;
    const reason = prompt ? window.prompt(prompt) : undefined;
    if (status !== 'approved' && !reason?.trim()) return;
    review.mutate({ id: a.id, data: { status, reason: reason?.trim() } }, { onSuccess: () => {
      query.invalidateQueries({ queryKey: getListAffiliatesQueryKey() });
      query.invalidateQueries({ queryKey: getGetDashboardQueryKey() });
      notify(status === 'suspended' ? `Access removed for ${a.referralCode}; referral history retained` : `Partner ${status}`);
    }, onError: e => notify(errorText(e)) });
  };
  const copyReferralLink = async (affiliate: Affiliate) => {
    const url = `${window.location.origin}/?order=${encodeURIComponent(affiliate.referralCode)}`;
    try {
      await navigator.clipboard.writeText(url);
      notify(`Referral link copied for ${affiliate.referralCode}`);
    } catch {
      notify('Copy is not available on this device');
    }
  };
  const visibleAffiliates = affiliates.data?.filter(affiliate => {
    const queryText = search.trim().toLowerCase();
    return !queryText || `${affiliate.name} ${affiliate.email} ${affiliate.referralCode}`.toLowerCase().includes(queryText);
  }) ?? [];
  return <div className="stack animate-in"><PageTitle label="OPERATIONS / PARTNER NETWORK" title="Affiliate applications" /><div className="card">
    <div className="section-head"><h2>Partner accounts</h2></div>
    <div className="affiliate-filters"><input className="input" type="search" aria-label="Search partners by name, email or referral code" placeholder="Search name, email or referral code" value={search} onChange={event => setSearch(event.target.value)} /><select aria-label="Filter partner status" value={filter} onChange={e => setFilter(e.target.value)}><option value="pending">Pending applications</option><option value="approved">Approved</option><option value="suspended">Suspended</option><option value="rejected">Rejected</option><option value="all">All accounts</option></select></div>
    {affiliates.isLoading ? <div className="skeleton" /> : affiliates.isError ? <Failure message={errorText(affiliates.error)} retry={() => affiliates.refetch()} /> : visibleAffiliates.length ? <div className="table-wrap"><table><thead><tr><th>Partner</th><th>Referral code</th><th>Referred by</th><th>People referred</th><th>Status</th><th>Refills</th><th>Sales value</th><th>Commission</th><th>Joined</th><th>Actions</th></tr></thead><tbody>{visibleAffiliates.map(a => <tr key={a.id}><td><strong>{a.name}</strong><div className="subtle">{a.email} · {a.phone || 'No phone'}</div></td><td><div className="affiliate-code-cell"><span className="referral-code">{a.referralCode}</span><button type="button" className="btn ghost affiliate-copy-link" aria-label={`Copy referral link for ${a.referralCode}`} onClick={() => copyReferralLink(a)}><Clipboard size={13} /> Copy link</button></div></td><td>{a.referredByReferralCode || '—'}</td><td>{a.referralCount}</td><td><Status value={a.status} /></td><td>{a.refillCount}</td><td>{currency(a.revenueKES)}</td><td>{currency(a.commissionKES)}</td><td>{date(a.createdAt)}</td><td><div className="row affiliate-actions">{a.status === 'pending' && <><Button disabled={review.isPending} onClick={() => act(a, 'approved')}><Check size={14} /> Approve</Button><Button disabled={review.isPending} className="danger" onClick={() => act(a, 'rejected')}>Reject</Button></>}{a.status !== 'suspended' && <Button disabled={review.isPending} className="danger" onClick={() => act(a, 'suspended')}>Remove access</Button>}{a.status === 'suspended' && <Button disabled={review.isPending} onClick={() => act(a, 'approved')}>Reinstate</Button>}</div></td></tr>)}</tbody></table></div> : <Empty title={search ? 'No matching partners' : filter === 'pending' ? 'No applications waiting' : 'Nothing in this view'} text="Search by referral code, name or email, or choose another account status." />}
  </div></div>;
}
function TierEditor({ tier, onSave, pending }: { tier: Tier; onSave: (tier: Tier, values: { thresholdMetric: 'refills' | 'revenue'; thresholdValue: number; commissionPerRefillKES: number; period: 'monthly' | 'lifetime'; active: boolean }) => void; pending: boolean }) {
  const [metric, setMetric] = useState<'refills' | 'revenue'>(tier.thresholdMetric); const [threshold, setThreshold] = useState(String(tier.thresholdValue)); const [commission, setCommission] = useState(String(tier.commissionPerRefillKES)); const [period, setPeriod] = useState<'monthly' | 'lifetime'>(tier.period); const [active, setActive] = useState(tier.active);
  return <form onSubmit={e => { e.preventDefault(); onSave(tier, { thresholdMetric: metric, thresholdValue: Number(threshold), commissionPerRefillKES: Number(commission), period, active }); }} className="row" style={{ alignItems: 'end', flexWrap: 'wrap', gap: 12, padding: '15px 0', borderBottom: '1px solid hsl(var(--border))' }}>
    <div style={{ minWidth: 118, flex: 1 }}><strong className="display" style={{ fontSize: 19 }}>{tier.name}</strong><div className="subtle">Position {tier.sortOrder}</div></div>
    <label style={{ width: 120 }}>Measure<select value={metric} onChange={e => setMetric(e.target.value as typeof metric)}><option value="refills">Refills</option><option value="revenue">Revenue KES</option></select></label>
    <label style={{ width: 120 }}>Threshold<input className="input" type="number" min="0" value={threshold} onChange={e => setThreshold(e.target.value)} /></label>
    <label style={{ width: 150 }}>Commission per refill (KES)<input className="input" type="number" min="0" step="1" value={commission} onChange={e => setCommission(e.target.value)} /></label>
    <label style={{ width: 125 }}>Evaluation<select value={period} onChange={e => setPeriod(e.target.value as typeof period)}><option value="monthly">Monthly</option><option value="lifetime">Lifetime</option></select></label>
    <label style={{ display: 'flex', alignItems: 'center', gap: 7, paddingBottom: 12 }}><input type="checkbox" checked={active} onChange={e => setActive(e.target.checked)} />Active</label><Button disabled={pending}>Save</Button>
  </form>;
}
function TiersPage() {
  const tiers = useListTiers({ query: { queryKey: getListTiersQueryKey() } }); const update = useUpdateTier(); const query = useQueryClient();
  const save = (tier: Tier, values: { thresholdMetric: 'refills' | 'revenue'; thresholdValue: number; commissionPerRefillKES: number; period: 'monthly' | 'lifetime'; active: boolean }) => update.mutate({ id: tier.id, data: values }, { onSuccess: () => { query.invalidateQueries({ queryKey: getListTiersQueryKey() }); notify(`${tier.name} tier saved`); }, onError: e => notify(errorText(e)) });
  if (tiers.isLoading) return <Loading />; if (tiers.isError || !tiers.data) return <Failure message={errorText(tiers.error)} retry={() => tiers.refetch()} />;
  return <div className="stack animate-in"><PageTitle label="PROGRAMME DESIGN" title="Partner tiers" /><div className="card"><div className="section-head"><h2>Progression & commission per refill</h2><span className="pill approved">{tiers.data.filter(t => t.active).length} active</span></div><p className="muted">Commissions are fixed amounts per approved refill. Tier thresholds use approved refill counts.</p>{[...tiers.data].sort((a, b) => a.sortOrder - b.sortOrder).map(t => <TierEditor key={t.id} tier={t} onSave={save} pending={update.isPending} />)}</div></div>;
}
function NotificationCenter({ whatsappEnabled, provider }: { whatsappEnabled: boolean; provider: 'wa_me' | 'meta_cloud' }) {
  const list = useListMyNotifications({ query: { queryKey: getListMyNotificationsQueryKey() } }); const update = useUpdateNotification(); const query = useQueryClient();
  const markSent = (n: Notification) => { update.mutate({ id: n.id, data: { action: 'mark_sent' } }, { onSuccess: () => { query.invalidateQueries({ queryKey: getListMyNotificationsQueryKey() }); notify('Notification marked as sent'); }, onError: e => notify(errorText(e)) }); };
  return <div className="card"><div className="section-head"><h2>WhatsApp follow-ups</h2><span className="subtle">Manual click-to-send</span></div>{!whatsappEnabled && <p className="muted">WhatsApp links are currently disabled in portal settings.</p>}{provider === 'meta_cloud' && <p className="muted">Meta Cloud API is selected, but this portal does not send messages automatically. Configure delivery before marking a message sent.</p>}{list.isLoading ? <div className="skeleton" /> : list.isError ? <Failure message={errorText(list.error)} retry={() => list.refetch()} /> : list.data?.length ? <div className="stack">{list.data.map(n => <div key={n.id} className="row" style={{ padding: '12px 0', borderBottom: '1px solid hsl(var(--border))' }}><div style={{ flex: 1 }}><div className="row" style={{ justifyContent: 'flex-start' }}><strong>{n.title}</strong><Status value={n.deliveryStatus} /></div><div className="subtle" style={{ marginTop: 4 }}>To {n.recipientName} · {date(n.createdAt)} · {n.attempts} attempts</div><div className="muted" style={{ marginTop: 5 }}>{n.message}</div></div><div className="row">{whatsappEnabled && provider === 'wa_me' && n.whatsappUrl && n.deliveryStatus !== 'sent' && <a className="btn secondary" href={n.whatsappUrl} target="_blank" rel="noreferrer"><Share2 size={14} /> Open WhatsApp</a>}{n.deliveryStatus !== 'sent' && <Button className="ghost" onClick={() => markSent(n)}>Mark sent</Button>}</div></div>)}</div> : <Empty title="No follow-ups queued" text="WhatsApp notifications awaiting action appear here." />}</div>;
}
function SettingsPage() {
  const settings = useGetAdminSettings({ query: { queryKey: getGetAdminSettingsQueryKey() } }); const update = useUpdateAdminSettings(); const query = useQueryClient();
  const [minimum, setMinimum] = useState(''); const [base, setBase] = useState(''); const [enabled, setEnabled] = useState(false); const [ready, setReady] = useState(false);
  useEffect(() => { if (settings.data && !ready) { setMinimum(String(settings.data.minimumPayoutKES)); setBase(settings.data.referralBaseUrl || window.location.origin); setEnabled(settings.data.whatsappEnabled); setReady(true); } }, [settings.data, ready]);
  if (settings.isLoading) return <Loading />; if (settings.isError || !settings.data) return <Failure message={errorText(settings.error)} retry={() => settings.refetch()} />;
  return <div className="stack animate-in"><PageTitle label="PORTAL CONFIGURATION" title="Operating settings" /><div className="card"><div className="section-head"><h2>Payouts & referrals</h2><span className="pill approved">Saved settings</span></div><form className="stack" onSubmit={e => { e.preventDefault(); update.mutate({ data: { minimumPayoutKES: Number(minimum), referralBaseUrl: base, whatsappProvider: 'wa_me', whatsappEnabled: enabled, mpesaMode: 'manual' } }, { onSuccess: () => { query.invalidateQueries({ queryKey: getGetAdminSettingsQueryKey() }); notify('Settings saved'); }, onError: err => notify(errorText(err)) }); }}><div className="form-grid"><Field label="Minimum payout (KES)" type="number" min="1" value={minimum} onChange={e => setMinimum(e.target.value)} required /><Field label="Referral base URL" type="url" value={base} onChange={e => setBase(e.target.value)} required /><div><div className="eyebrow">WHATSAPP FOLLOW-UPS</div><div style={{ fontWeight: 700, marginTop: 7 }}>Click-to-chat links</div><div className="subtle" style={{ marginTop: 5 }}>Messages are sent manually from WhatsApp.</div></div><div><div className="eyebrow">PAYOUT PROCESSING</div><div style={{ fontWeight: 700, marginTop: 7 }}>Manual M-Pesa recording</div><div className="subtle" style={{ marginTop: 5 }}>Automated payment integration is deferred.</div></div><label className="wide" style={{ display: 'flex', alignItems: 'center', gap: 10 }}><input type="checkbox" checked={enabled} onChange={e => setEnabled(e.target.checked)} /> Enable WhatsApp follow-up links</label></div><div className="row" style={{ justifyContent: 'flex-start' }}><Button disabled={update.isPending}>{update.isPending ? 'Saving…' : 'Save operating settings'}</Button><span className="subtle">Payments are recorded after an administrator confirms the transfer outside the portal.</span></div></form></div><NotificationCenter whatsappEnabled={enabled} provider="wa_me" /><div className="card"><div className="row"><CircleHelp size={19} color="hsl(var(--primary))" /><div><strong>Connection security</strong><div className="muted">Session cookies and CSRF protection are enabled for portal requests.</div></div></div></div></div>;
}

function Portal() {
  const [path, setPath] = useLocation();
  const isHomePath = path === '/';
  const orderReferralCode = new URLSearchParams(window.location.search).get('order')?.trim().toUpperCase() || '';
  const isAuthPath = authPaths.includes(path);
  const userQuery = useGetCurrentUser({ query: { queryKey: getGetCurrentUserQueryKey(), retry: false, enabled: !isAuthPath && !isHomePath } });
  const health = useHealthCheck({ query: { staleTime: 60_000, enabled: !isAuthPath && !isHomePath } });
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [path]);
  useEffect(() => {
    if (!returnHomeOnAuthReload) return;
    returnHomeOnAuthReload = false;
    setPath('/');
  }, [setPath]);
  useEffect(() => {
    if (userQuery.isLoading || isAuthPath || isHomePath) return;
    const user = userQuery.data;
    if (userQuery.isError || !user) {
      if (path !== '/') setPath('/login');
      return;
    }
    if (
      (user.status === 'pending' && user.role !== 'admin' && path !== '/dashboard') ||
      (path.startsWith('/admin/') && user.role !== 'admin')
    ) {
      setPath('/dashboard');
    }
  }, [isAuthPath, path, setPath, userQuery.data, userQuery.isError, userQuery.isLoading]);
  if (isHomePath && orderReferralCode) return <ReferralOrderForm code={orderReferralCode} />;
  if (isHomePath || returnHomeOnAuthReload) return <HomePage />;
  if (isAuthPath) {
    if (path === '/login') return <Login />; if (path === '/register') return <Register />; if (path === '/forgot-password') return <ForgotPassword />; return <ResetPassword />;
  }
  if (userQuery.isLoading) return <div className="main" style={{ maxWidth: 840, margin: 'auto', paddingTop: 100 }}><Loading /></div>;
  if (userQuery.isError || !userQuery.data) return <Login />;
  const user = userQuery.data;
  if (user.status === 'pending' && user.role !== 'admin' && path !== '/dashboard') return <div className="main" style={{ maxWidth: 840, margin: 'auto', paddingTop: 100 }}><Loading /></div>;
  if (path.startsWith('/admin/') && user.role !== 'admin') return <Shell user={user}><div className="card empty"><ShieldCheck size={26} /><strong>Administrator access required</strong><span>This workspace is reserved for operations administrators.</span></div></Shell>;
  let view: React.ReactNode = <NotFoundInline goHome={() => setPath('/dashboard')} />;
  if (path === '/' || path === '/dashboard') view = <DashboardPage user={user} />;
  else if (path === '/sales') view = user.role === 'admin' ? <AdminSales /> : <AffiliateSales />;
  else if (path === '/commissions') view = user.role === 'admin' ? <AdminSales /> : <CommissionsPage />;
  else if (path === '/leaderboard') view = <LeaderboardPage />;
  else if (path === '/payouts') view = <PayoutsPage admin={user.role === 'admin'} />;
  else if (path === '/admin/affiliates' && user.role === 'admin') view = <AffiliatesPage />;
  else if (path === '/admin/tiers' && user.role === 'admin') view = <TiersPage />;
  else if (path === '/admin/settings' && user.role === 'admin') view = <SettingsPage />;
  return <Shell user={user}><div data-health={health.data?.status || 'checking'}>{view}</div></Shell>;
}
function NotFoundInline({ goHome }: { goHome: () => void }) { return <div className="card empty"><h1 className="display">Page not found</h1><p>That page is not part of the partner workspace.</p><Button onClick={goHome}>Back to dashboard</Button></div>; }
function Router() { return <Switch><Route path="/"><Portal /></Route><Route path="/:rest*"><Portal /></Route><Route><Portal /></Route></Switch>; }
function ReferralOrderForm({ code }: { code: string }) {
  const create = useCreateCustomerOrderRequest();
  const [error, setError] = useState('');
  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const customerName = String(values.get('customerName') || '').trim();
    const gasType = String(values.get('gasType') || '').trim();
    const cylinderSize = `${gasType} - ${String(values.get('cylinderSize') || '').trim()}`;
    const quantity = Number(values.get('quantity'));
    create.mutate(
      {
        data: {
          referralCode: code,
          customerName,
          customerPhone: String(values.get('customerPhone') || '').trim(),
          cylinderSize,
          quantity,
          notes: String(values.get('notes') || '').trim() || undefined,
        },
      },
      {
        onSuccess: (request) => {
          window.location.assign(
            whatsappOrderUrl(code, {
              id: request.id,
              customerName,
              cylinderSize,
              quantity,
            }),
          );
        },
        onError: (reason) => setError(errorText(reason)),
      },
    );
  };
  return <main className="home-page" style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', padding: 24 }}><section className="card" style={{ width: 'min(100%, 520px)' }}><div className="eyebrow">GAS ORDER · REFERRAL {code}</div><h1 className="page-title" style={{ marginTop: 10 }}>Tell us what you need</h1><p className="muted">No account or login needed. We’ll save your request, then open WhatsApp so you can confirm the order with our team.</p><form className="form-grid" onSubmit={submit}><Field className="wide" name="customerName" label="Your name" autoComplete="name" required minLength={2} maxLength={120} /><Field className="wide" name="customerPhone" label="Your mobile number" type="tel" autoComplete="tel" placeholder="0712 345 678" required minLength={9} maxLength={20} /><label className="wide">Gas type<input className="input" name="gasType" list="gas-type-options" placeholder="Choose or type a gas brand" required maxLength={35} /><datalist id="gas-type-options"><option value="Progas" /><option value="K gas" /><option value="Afrigas" /><option value="Hashi gas" /><option value="Total gas" /><option value="Ola gas" /><option value="Local gas" /></datalist></label><Field className="wide" name="cylinderSize" label="Cylinder size (for example, 6 kg or 13 kg)" placeholder="13 kg" required maxLength={20} /><Field className="wide" name="quantity" label="Quantity" type="number" min="1" max="20" step="1" defaultValue="1" required /><label className="wide">Additional details (optional)<textarea name="notes" rows={3} maxLength={500} placeholder="Delivery area or other details" /></label><p className="wide subtle">By submitting, you agree we may use these details to respond to your gas order request.</p>{error && <div className="wide muted" role="alert">{error}</div>}<div className="wide"><Button type="submit" disabled={create.isPending}>{create.isPending ? 'Saving your request…' : 'Continue to WhatsApp'}</Button></div></form></section></main>;
}
function WhatsAppContact({ referralCode, className = '', compact = false }: { referralCode?: string | null; className?: string; compact?: boolean }) {
  return <a className={`whatsapp-contact ${className}`} href={whatsappOrderUrl(referralCode)} target="_blank" rel="noopener noreferrer" aria-label="Chat with Uptown Gas Hub on WhatsApp">
    <FaWhatsapp aria-hidden="true" size={25} /><span>{compact ? 'Order gas' : 'Chat with us'}</span>
  </a>;
}
function App() { return <QueryClientProvider client={queryClient}><FetchSetup /><ToastHost /><Router /></QueryClientProvider>; }
export default App;

