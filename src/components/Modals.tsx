import { useEffect, useState } from 'react';
import { Bell, CheckCircle2, Eye, EyeOff, Lock, Mail, PackageCheck, Phone, Search, User, X } from 'lucide-react';
import { dict, formatBDT } from '../shared/i18n.ts';
import type { Language, OrderDTO, ProductDTO } from '../shared/types.ts';

type AuthMode = 'signin' | 'signup' | 'forgot' | 'reset';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onGoogleLogin: () => Promise<void>;
  onEmailSignIn: (payload: { email: string; password: string; totpCode?: string }) => Promise<void>;
  onEmailSignUp: (payload: { name: string; email: string; phone?: string; password: string; becomeVendor?: boolean }) => Promise<void>;
  onForgotPassword: (email: string) => Promise<string>;
  onResetPassword: (token: string, newPassword: string) => Promise<string>;
  initialResetToken?: string | null;
  loading: boolean;
  error: string | null;
  requires2FA?: boolean;
  onClearError?: () => void;
}

export function AuthModal({
  open,
  onClose,
  onGoogleLogin,
  onEmailSignIn,
  onEmailSignUp,
  onForgotPassword,
  onResetPassword,
  initialResetToken = null,
  loading,
  error,
  requires2FA = false,
  onClearError,
}: AuthModalProps) {
  const [mode, setMode] = useState<AuthMode>(initialResetToken ? 'reset' : 'signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [becomeVendor, setBecomeVendor] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (open && initialResetToken) {
      setMode('reset');
      setPassword('');
      setConfirmPassword('');
      setLocalError(null);
      setSuccessMsg(null);
    }
  }, [open, initialResetToken]);

  useEffect(() => {
    if (!open) return;
    setLocalError(null);
    if (mode !== 'signin') setSuccessMsg(null);
  }, [open, mode]);

  if (!open) return null;

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setLocalError(null);
    setSuccessMsg(null);
    onClearError?.();
  };

  const activeError = localError || error;

  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setSuccessMsg(null);
    if (!email.trim() || !email.includes('@')) {
      setLocalError('Please enter a valid email address.');
      return;
    }
    if (!password) {
      setLocalError('Please enter your password.');
      return;
    }
    await onEmailSignIn({
      email: email.trim().toLowerCase(),
      password,
      ...(requires2FA && totpCode.trim() ? { totpCode: totpCode.trim() } : {}),
    });
  };

  const handleSignUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setSuccessMsg(null);
    if (name.trim().length < 2) {
      setLocalError('Please enter your full name.');
      return;
    }
    if (!email.trim() || !email.includes('@')) {
      setLocalError('Please enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      setLocalError('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setLocalError('Passwords do not match.');
      return;
    }
    await onEmailSignUp({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      phone: phone.trim(),
      password,
      becomeVendor,
    });
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setSuccessMsg(null);
    if (!email.trim() || !email.includes('@')) {
      setLocalError('Please enter a valid email address.');
      return;
    }
    try {
      const message = await onForgotPassword(email.trim().toLowerCase());
      setSuccessMsg(message);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Unable to send reset link. Please try again.');
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setSuccessMsg(null);
    if (!initialResetToken) {
      setLocalError('This password reset link is missing or expired.');
      return;
    }
    if (password.length < 8) {
      setLocalError('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setLocalError('Passwords do not match.');
      return;
    }
    try {
      const message = await onResetPassword(initialResetToken, password);
      setPassword('');
      setConfirmPassword('');
      setMode('signin');
      setSuccessMsg(message);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Could not reset password. Please request a new link.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/55 backdrop-blur-[1px]" onClick={onClose} />
      <div className="relative w-full max-w-md max-h-[92vh] overflow-y-auto bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] rounded-2xl p-6 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-[#072114]"
          aria-label="Close sign in"
        >
          <X className="w-5 h-5" />
        </button>

        <h2 className="font-display font-bold text-xl text-slate-900 dark:text-white pr-8">
          {mode === 'signup'
            ? 'Create your DigiShop account'
            : mode === 'forgot'
              ? 'Reset your password'
              : mode === 'reset'
                ? 'Choose a new password'
                : 'Sign in to DigiShop'}
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          {mode === 'forgot'
            ? 'Enter your email address and we will send you a password reset link.'
            : mode === 'reset'
              ? 'Enter and confirm your new password (at least 8 characters).'
              : 'Track orders, save delivery addresses, and manage your wishlist.'}
        </p>

        {mode !== 'forgot' && mode !== 'reset' && (
          <div className="mt-4 grid grid-cols-2 p-1 rounded-xl bg-slate-100 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]">
            <button
              type="button"
              onClick={() => switchMode('signin')}
              className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
                mode === 'signin'
                  ? 'bg-white dark:bg-[#16A34A] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => switchMode('signup')}
              className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
                mode === 'signup'
                  ? 'bg-white dark:bg-[#16A34A] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Create Account
            </button>
          </div>
        )}

        {activeError && (
          <div className="mt-4 px-3 py-2.5 rounded-lg bg-red-50 dark:bg-red-900/25 border border-red-200 dark:border-red-800/40 text-xs text-red-700 dark:text-red-300 leading-relaxed">
            {activeError}
          </div>
        )}

        {successMsg && (
          <div className="mt-4 px-3 py-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-900/25 border border-emerald-200 dark:border-emerald-700/40 text-xs text-emerald-800 dark:text-emerald-200 flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#16A34A] dark:text-[#22C55E]" />
            <span>{successMsg}</span>
          </div>
        )}

        {mode === 'signin' && (
          <form onSubmit={handleSignInSubmit} className="mt-4 space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full h-10 pl-9 pr-3 rounded-lg text-sm bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] text-slate-900 dark:text-white focus:outline-none focus:border-[#16A34A]"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => switchMode('forgot')}
                  className="text-[11px] font-medium text-[#16A34A] dark:text-[#22C55E] hover:underline"
                >
                  Forgot Password?
                </button>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full h-10 pl-9 pr-10 rounded-lg text-sm bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] text-slate-900 dark:text-white focus:outline-none focus:border-[#16A34A]"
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
            </div>

            {requires2FA && (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  2FA Authenticator Code
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value)}
                  placeholder="6-digit code"
                  className="w-full h-10 px-3 rounded-lg text-sm font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] text-slate-900 dark:text-white focus:outline-none focus:border-[#16A34A]"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white font-semibold text-sm transition-colors disabled:opacity-60"
            >
              {loading ? 'Signing in...' : 'Sign In'}
            </button>
          </form>
        )}

        {mode === 'signup' && (
          <form onSubmit={handleSignUpSubmit} className="mt-4 space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Full Name
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  autoComplete="name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your full name"
                  className="w-full h-10 pl-9 pr-3 rounded-lg text-sm bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] text-slate-900 dark:text-white focus:outline-none focus:border-[#16A34A]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full h-10 pl-9 pr-3 rounded-lg text-sm bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] text-slate-900 dark:text-white focus:outline-none focus:border-[#16A34A]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Phone Number <span className="text-slate-400 font-normal">(optional)</span>
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="tel"
                  autoComplete="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="01XXXXXXXXX"
                  className="w-full h-10 pl-9 pr-3 rounded-lg text-sm bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] text-slate-900 dark:text-white focus:outline-none focus:border-[#16A34A]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="w-full h-10 pl-9 pr-10 rounded-lg text-sm bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] text-slate-900 dark:text-white focus:outline-none focus:border-[#16A34A]"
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
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Confirm Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type={showConfirm ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your password"
                  className="w-full h-10 pl-9 pr-10 rounded-lg text-sm bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] text-slate-900 dark:text-white focus:outline-none focus:border-[#16A34A]"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm((v) => !v)}
                  aria-label={showConfirm ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <label className="flex items-start gap-2.5 p-3 rounded-lg border border-emerald-200 dark:border-[#1E4630] bg-emerald-50/60 dark:bg-[#072114] cursor-pointer">
              <input
                type="checkbox"
                checked={becomeVendor}
                onChange={(e) => setBecomeVendor(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-[#16A34A] shrink-0"
              />
              <span className="text-xs leading-relaxed text-slate-700 dark:text-emerald-100/85">
                <span className="font-semibold text-slate-900 dark:text-white">Become a Vendor</span>
                <br />
                Open the vendor application after signup and receive a secure registration link by email.
              </span>
            </label>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white font-semibold text-sm transition-colors disabled:opacity-60"
            >
              {loading ? 'Creating account...' : becomeVendor ? 'Create Account & Continue to Vendor Form' : 'Create Account'}
            </button>
          </form>
        )}

        {mode === 'forgot' && (
          <form onSubmit={handleForgotSubmit} className="mt-4 space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full h-10 pl-9 pr-3 rounded-lg text-sm bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] text-slate-900 dark:text-white focus:outline-none focus:border-[#16A34A]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white font-semibold text-sm transition-colors disabled:opacity-60"
            >
              {loading ? 'Sending...' : 'Send Reset Link'}
            </button>

            <button
              type="button"
              onClick={() => switchMode('signin')}
              className="w-full py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-[#16A34A] dark:hover:text-[#22C55E]"
            >
              ← Back to Sign In
            </button>
          </form>
        )}

        {mode === 'reset' && (
          <form onSubmit={handleResetSubmit} className="mt-4 space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                New Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="w-full h-10 pl-9 pr-10 rounded-lg text-sm bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] text-slate-900 dark:text-white focus:outline-none focus:border-[#16A34A]"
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
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Confirm New Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type={showConfirm ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your new password"
                  className="w-full h-10 pl-9 pr-10 rounded-lg text-sm bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] text-slate-900 dark:text-white focus:outline-none focus:border-[#16A34A]"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm((v) => !v)}
                  aria-label={showConfirm ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white font-semibold text-sm transition-colors disabled:opacity-60"
            >
              {loading ? 'Updating...' : 'Save New Password'}
            </button>

            <button
              type="button"
              onClick={() => switchMode('signin')}
              className="w-full py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-[#16A34A] dark:hover:text-[#22C55E]"
            >
              ← Back to Sign In
            </button>
          </form>
        )}

        {mode !== 'forgot' && mode !== 'reset' && (
          <>
            <div className="my-4 flex items-center gap-3 text-xs text-slate-400">
              <div className="flex-1 h-px bg-slate-200 dark:bg-[#1A3E2A]" />
              <span>or</span>
              <div className="flex-1 h-px bg-slate-200 dark:bg-[#1A3E2A]" />
            </div>

            <button
              type="button"
              disabled={loading}
              onClick={onGoogleLogin}
              className="w-full py-2.5 px-4 rounded-full border border-[#DADCE0] bg-white hover:bg-[#F8F9FA] text-[#3C4043] font-medium text-sm flex items-center justify-center gap-2.5 transition-colors disabled:opacity-60"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
                <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
              </svg>
              Continue with Google
            </button>
          </>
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
