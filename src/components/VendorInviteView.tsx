import { useEffect, useState } from 'react';
import { CheckCircle2, Eye, EyeOff, KeyRound, Lock, ShieldCheck, Store } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import type { ActiveRoute, Language, UserDTO } from '../shared/types.ts';

interface VendorInviteViewProps {
  lang: Language;
  token: string;
  onNavigate: (route: ActiveRoute) => void;
  onAuthenticated: (token: string, user: UserDTO) => Promise<void> | void;
}

interface InviteInfo {
  account: {
    name: string;
    email: string;
    hasPassword: boolean;
  };
  vendor: { id: number; shopName: string; status: string } | null;
  expiresAt: string;
}

export function VendorInviteView({ lang, token, onNavigate, onAuthenticated }: VendorInviteViewProps) {
  const [info, setInfo] = useState<InviteInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      if (!token) {
        setLoadError('This invitation link is missing a token.');
        setLoading(false);
        return;
      }
      try {
        const res = await apiFetch<InviteInfo>(`/api/vendor-onboarding/invite/${encodeURIComponent(token)}`);
        if (!cancelled) setInfo(res);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'This invitation link is invalid or has expired.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');
    if (password.length < 8) {
      setSubmitError('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setSubmitError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch<{ token: string; user: UserDTO; message: string }>('/api/vendor-onboarding/invite/accept', {
        method: 'POST',
        body: JSON.stringify({ token, password }),
      });
      await onAuthenticated(res.token, res.user);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Could not activate your vendor account.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-lg mx-auto px-4 py-20 text-center text-sm text-slate-500 dark:text-emerald-100/70">
        Verifying your vendor invitation...
      </div>
    );
  }

  if (loadError || !info) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16">
        <div className="bg-white dark:bg-[#0D2B1B] border border-red-200 dark:border-red-900/60 rounded-2xl p-8 text-center space-y-4 shadow-sm">
          <div className="w-12 h-12 mx-auto rounded-full bg-red-50 dark:bg-red-950/40 text-red-600 flex items-center justify-center">
            <KeyRound className="w-6 h-6" />
          </div>
          <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Invitation link unavailable
          </h1>
          <p className="text-sm text-slate-600 dark:text-emerald-100/75">
            {loadError || 'This invitation link is invalid or has expired.'}
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onNavigate({ view: 'home' })}
              className="px-5 py-2.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-sm font-semibold"
            >
              Back to Home
            </button>
          </div>
          <p className="text-xs text-slate-500 dark:text-emerald-200/70">
            Need help? Contact DigiShop support or use Forgot Password on the sign-in screen.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-lg mx-auto px-4 py-14">
      <div className="bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630] rounded-2xl overflow-hidden shadow-sm">
        <div className="bg-[#05190E] p-6 text-white">
          <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[#22C55E] mb-2">
            <ShieldCheck className="w-4 h-4" /> Vendor Invitation
          </div>
          <h1 className="font-display text-2xl font-bold">
            {lang === 'bn' ? '???????? ??????? ????? ????' : 'Activate your vendor account'}
          </h1>
          <p className="text-sm text-emerald-100/75 mt-2">
            Your application{info.vendor?.shopName ? ` for ${info.vendor.shopName}` : ''} was approved. Set a password to open your Vendor Desk.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="p-6 sm:p-8 space-y-4">
          <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-[#072114] border border-emerald-200 dark:border-[#1E4630] flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-[#16A34A] shrink-0 mt-0.5" />
            <div className="text-xs text-slate-700 dark:text-emerald-100/85 leading-relaxed">
              <p className="font-semibold text-slate-900 dark:text-white">{info.vendor?.shopName || 'Your shop'}</p>
              <p className="mt-0.5">
                Account: <span className="font-medium">{info.account.email}</span>
              </p>
              <p className="mt-1 text-slate-500 dark:text-emerald-200/70">
                This is a one-time link. After setting your password you will be signed in automatically.
              </p>
            </div>
          </div>

          {submitError && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
              {submitError}
            </div>
          )}

          <label className="block text-xs font-medium text-slate-700 dark:text-emerald-100/85">
            New Password
            <div className="relative mt-1">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={8}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="w-full h-11 pl-9 pr-10 rounded-lg border border-slate-300 dark:border-[#245339] bg-white dark:bg-[#072114] text-sm text-slate-900 dark:text-white"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </label>

          <label className="block text-xs font-medium text-slate-700 dark:text-emerald-100/85">
            Confirm Password
            <div className="relative mt-1">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter your password"
                className="w-full h-11 pl-9 pr-10 rounded-lg border border-slate-300 dark:border-[#245339] bg-white dark:bg-[#072114] text-sm text-slate-900 dark:text-white"
              />
            </div>
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-lg bg-[#16A34A] hover:bg-[#15803D] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
          >
            <Store className="w-4 h-4" />
            {submitting ? 'Activating account...' : 'Set Password & Open Vendor Desk'}
          </button>

          <p className="text-center text-[11px] text-slate-500 dark:text-emerald-200/70">
            Link expires {new Date(info.expiresAt).toLocaleString()}. You can also sign in with Google using this same email.
          </p>
        </form>
      </div>
    </div>
  );
}
