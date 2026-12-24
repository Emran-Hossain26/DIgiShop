import { useState } from 'react';
import { Bell, CheckCircle2, Eye, EyeOff, PackageCheck, Search, X } from 'lucide-react';
import { dict, formatBDT } from '../shared/i18n.ts';
import type { Language, OrderDTO, ProductDTO } from '../shared/types.ts';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onGoogleLogin: () => Promise<void>;
  onEmailSignIn: (email: string, password: string) => Promise<void>;
  onSignUp: (fullName: string, email: string, phone: string, password: string) => Promise<void>;
  onForgotPassword: (email: string) => Promise<void>;
  loading: boolean;
  error: string | null;
}

export function AuthModal({
  open,
  onClose,
  onGoogleLogin,
  onEmailSignIn,
  onSignUp,
  onForgotPassword,
  loading,
  error,
}: AuthModalProps) {
  const [tab, setTab] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  if (!open) return null;

  const switchTab = (next: 'signin' | 'signup') => {
    setTab(next);
    setFormError(null);
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!email.trim() || !password) {
      setFormError('Please enter your email and password.');
      return;
    }
    await onEmailSignIn(email.trim(), password);
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (fullName.trim().length < 2) {
      setFormError('Please enter your full name.');
      return;
    }
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setFormError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setFormError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setFormError('Passwords do not match.');
      return;
    }
    await onSignUp(fullName.trim(), email.trim(), phone.trim(), password);
  };

  const handleForgotPassword = async () => {
    setFormError(null);
    if (!email.trim()) {
      setFormError('Enter your email address first.');
      return;
    }
    await onForgotPassword(email.trim());
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/55 backdrop-blur-[1px]" onClick={onClose} />
      <div className="relative w-full max-w-md bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] rounded-2xl p-6 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-[#072114]"
          aria-label="Close sign in"
        >
          <X className="w-5 h-5" />
        </button>

        <h2 className="font-display font-bold text-xl text-slate-900 dark:text-white">
          Sign in to DigiShop
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Track orders, save delivery addresses, manage your wishlist.
        </p>

        {(error || formError) && (
          <div className="mt-4 px-3 py-2 rounded-lg bg-red-50 dark:bg-red-900/25 border border-red-200 dark:border-red-800/40 text-xs text-red-700 dark:text-red-300">
            {error ?? formError}
          </div>
        )}

        <button
          type="button"
          disabled={loading}
          onClick={onGoogleLogin}
          className="mt-5 w-full py-2.5 px-4 rounded-full border border-[#DADCE0] bg-white hover:bg-[#F8F9FA] text-[#3C4043] font-medium text-sm flex items-center justify-center gap-2.5 transition-colors disabled:opacity-60"
        >
          <svg className="w-4 h-4 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
            <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
            <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
            <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
            <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
          </svg>
          Continue with Google
        </button>

        <div className="mt-4 flex gap-2 p-1 rounded-xl bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]">
          <button
            type="button"
            onClick={() => switchTab('signin')}
            className={`flex-1 py-2 rounded-lg text-sm font-semibold ${
              tab === 'signin'
                ? 'bg-white dark:bg-[#0D2B1B] text-slate-900 dark:text-white shadow'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => switchTab('signup')}
            className={`flex-1 py-2 rounded-lg text-sm font-semibold ${
              tab === 'signup'
                ? 'bg-white dark:bg-[#0D2B1B] text-slate-900 dark:text-white shadow'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            Create Account
          </button>
        </div>

        {tab === 'signin' ? (
          <form onSubmit={handleSignIn} className="mt-4 space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full h-10 px-3 rounded-lg text-sm bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Password</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Your password"
                  className="w-full h-10 px-3 pr-10 rounded-lg text-sm bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleForgotPassword}
                className="text-xs font-medium text-[#16A34A] dark:text-[#22C55E] hover:underline"
              >
                Forgot Password?
              </button>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white font-semibold text-sm disabled:opacity-60"
            >
              {loading ? 'Signing in...' : 'Sign In'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleSignUp} className="mt-4 space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Full Name</label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Your full name"
                className="w-full h-10 px-3 rounded-lg text-sm bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full h-10 px-3 rounded-lg text-sm bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Phone (optional)</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="01XXXXXXXXX"
                className="w-full h-10 px-3 rounded-lg text-sm bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                className="w-full h-10 px-3 rounded-lg text-sm bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Confirm Password</label>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repeat your password"
                className="w-full h-10 px-3 rounded-lg text-sm bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] text-slate-900 dark:text-white"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white font-semibold text-sm disabled:opacity-60"
            >
              {loading ? 'Creating account...' : 'Create Account'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

interface NotifyModalProps {
  product: ProductDTO | null;
  lang: Language;
  defaultEmail?: string;
  defaultPhone?: string;
  onClose: () => void;
  onSubmit: (payload: { productId: number; contactEmail: string; contactPhone: string }) => Promise<void>;
}

export function NotifyModal({
  product,
  lang,
  defaultEmail = '',
  defaultPhone = '',
  onClose,
  onSubmit,
}: NotifyModalProps) {
  const t = dict[lang];
  const [email, setEmail] = useState(defaultEmail);
  const [phone, setPhone] = useState(defaultPhone);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  if (!product) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() && !phone.trim()) {
      setErr('Please enter an email or phone number.');
      return;
    }
    setSaving(true);
    setErr(null);
    try {
      await onSubmit({ productId: product.id, contactEmail: email.trim(), contactPhone: phone.trim() });
      onClose();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Failed to save alert.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/55 backdrop-blur-[1px]" onClick={onClose} />
      <form
        onSubmit={handleSubmit}
        className="relative w-full max-w-md bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] rounded-2xl p-6 shadow-2xl space-y-4"
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-[#072114]"
          aria-label="Close modal"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2.5 text-[#16A34A] dark:text-[#22C55E]">
          <Bell className="w-5 h-5" />
          <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">{t.notifyTitle}</h3>
        </div>
        <p className="text-xs font-medium text-slate-700 dark:text-emerald-200 line-clamp-2">
          {lang === 'bn' ? product.nameBn : product.nameEn}
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400">{t.notifyDesc}</p>

        {err && <p className="text-xs text-red-600 dark:text-red-400">{err}</p>}

        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Email</label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="w-full h-10 px-3 rounded-lg text-sm bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] text-slate-900 dark:text-white"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Phone (BD)</label>
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="01XXXXXXXXX"
            className="w-full h-10 px-3 rounded-lg text-sm bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] text-slate-900 dark:text-white"
          />
        </div>
        <button
          type="submit"
          disabled={saving}
          className="w-full py-2.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white font-semibold text-sm disabled:opacity-60"
        >
          {saving ? 'Saving...' : t.notifySubmit}
        </button>
      </form>
    </div>
  );
}

interface TrackOrderModalProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
}

const ORDER_STEPS = ['pending', 'confirmed', 'shipped', 'delivered'] as const;

export function TrackOrderModal({ open, onClose, lang }: TrackOrderModalProps) {
  const [code, setCode] = useState('DG-2026-2041');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Partial<OrderDTO> | null>(null);

  if (!open) return null;

  const handleTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = code.trim();
    if (!cleaned) return;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch(`/api/track/${encodeURIComponent(cleaned)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Order not found.');
      setResult(data.order ?? data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to track order.');
    } finally {
      setLoading(false);
    }
  };

  const currentIdx = result?.status ? ORDER_STEPS.indexOf(result.status as (typeof ORDER_STEPS)[number]) : -1;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/55 backdrop-blur-[1px]" onClick={onClose} />
      <div className="relative w-full max-w-lg bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] rounded-2xl p-6 shadow-2xl space-y-4">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-[#072114]"
          aria-label="Close tracker"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2.5 text-[#16A34A] dark:text-[#22C55E]">
          <PackageCheck className="w-5 h-5" />
          <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
            {lang === 'bn' ? 'অর্ডার ট্র্যাক করুন' : 'Track Your Order'}
          </h3>
        </div>

        <form onSubmit={handleTrack} className="flex gap-2">
          <input
            type="text"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="e.g. DG-2026-2041"
            className="flex-1 h-10 px-3 rounded-lg text-sm font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] text-slate-900 dark:text-white"
          />
          <button
            type="submit"
            disabled={loading}
            className="px-4 h-10 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
          >
            <Search className="w-4 h-4" />
            {loading ? '...' : 'Track'}
          </button>
        </form>

        {error && (
          <p className="text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/40 rounded-lg px-3 py-2">
            {error}
          </p>
        )}

        {result && (
          <div className="rounded-xl border border-slate-200 dark:border-[#1A3E2A] bg-slate-50 dark:bg-[#072114] p-4 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="font-mono font-bold text-sm text-slate-900 dark:text-white">{result.orderCode}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {result.district} · {result.paymentMethod?.toUpperCase()}
                </p>
              </div>
              <span className="font-display font-bold text-base tabular-nums text-[#16A34A] dark:text-[#22C55E]">
                {formatBDT(result.totalAmount || 0)}
              </span>
            </div>

            {result.status === 'cancelled' ? (
              <p className="text-xs font-semibold text-red-600 dark:text-red-400">This order was cancelled.</p>
            ) : (
              <div className="grid grid-cols-4 gap-2">
                {ORDER_STEPS.map((step, i) => {
                  const done = i <= currentIdx;
                  return (
                    <div key={step} className="text-center">
                      <div
                        className={`w-7 h-7 mx-auto rounded-full flex items-center justify-center border text-xs font-bold ${
                          done
                            ? 'bg-[#16A34A] border-[#16A34A] text-white'
                            : 'bg-white dark:bg-[#0D2B1B] border-slate-300 dark:border-[#1A3E2A] text-slate-400'
                        }`}
                      >
                        {done ? <CheckCircle2 className="w-4 h-4" /> : i + 1}
                      </div>
                      <p className="text-[11px] font-medium capitalize mt-1 text-slate-700 dark:text-slate-300">
                        {step}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}

            {result.deliveryAssignee && (
              <p className="text-xs text-slate-600 dark:text-emerald-200/80">
                Delivery Partner: <span className="font-semibold">{result.deliveryAssignee}</span>
              </p>
            )}

            {Array.isArray(result.subOrders) && result.subOrders.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-[#1A3E2A]">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Shipment & Courier Tracking
                </p>
                {result.subOrders.map((sub) => (
                  <div
                    key={sub.subOrderCode}
                    className="p-2.5 rounded-lg bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] text-xs flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <span className="font-mono font-semibold text-slate-900 dark:text-white">
                        {sub.subOrderCode}
                      </span>
                      <span className="ml-2 uppercase text-[10px] font-bold text-[#16A34A]">
                        {sub.status}
                      </span>
                    </div>
                    {sub.courierName || sub.trackingCode ? (
                      <span className="font-mono text-[11px] text-slate-700 dark:text-emerald-200">
                        {sub.courierName} · {sub.trackingCode}
                      </span>
                    ) : (
                      <span className="text-[11px] text-slate-400">Awaiting courier handover</span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
