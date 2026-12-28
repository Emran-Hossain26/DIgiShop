import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Clock,
  FileText,
  Paperclip,
  ShieldCheck,
  Store,
  Trash2,
  Truck,
  Wallet,
  XCircle,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import type { ActiveRoute, Language, UserDTO, VendorDTO } from '../shared/types.ts';

interface BecomeVendorViewProps {
  lang: Language;
  user: UserDTO | null;
  token: string | null;
  onNavigate: (route: ActiveRoute) => void;
  onOpenAuth: () => void;
  onRefreshUser?: () => Promise<void>;
}

type DocType = 'nid' | 'trade_license' | 'other';

interface UploadedDoc {
  docType: DocType;
  fileName: string;
  mimeType: string;
  fileSize: number;
  dataBase64: string;
}

interface ApplicationState {
  vendor: VendorDTO;
  documents: Array<{ id: number; docType: string; fileName: string; fileSize: number }>;
}

const MAX_DOC_BYTES = 2 * 1024 * 1024;

function fileToUpload(file: File, docType: DocType): Promise<UploadedDoc> {
  return new Promise((resolve, reject) => {
    if (file.size > MAX_DOC_BYTES) {
      reject(new Error(`"${file.name}" is too large. Please upload a file up to 2 MB.`));
      return;
    }
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
    if (!allowed.includes(file.type)) {
      reject(new Error('Only JPG, PNG, WEBP or PDF files are allowed.'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected file.'));
    reader.onload = () => {
      const result = String(reader.result || '');
      const base64 = result.includes(',') ? result.slice(result.indexOf(',') + 1) : result;
      resolve({
        docType,
        fileName: file.name.slice(0, 160),
        mimeType: file.type,
        fileSize: file.size,
        dataBase64: base64,
      });
    };
    reader.readAsDataURL(file);
  });
}

export function BecomeVendorView({
  lang,
  user,
  token,
  onNavigate,
  onOpenAuth,
  onRefreshUser,
}: BecomeVendorViewProps) {
  const [linkToken] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('token') || '';
  });
  const [form, setForm] = useState({
    shopName: '',
    ownerName: '',
    phone: '',
    email: '',
    address: '',
    district: 'Dhaka',
    telegramChatId: '',
    nidNumber: '',
    tradeLicenseNumber: '',
    bannerNote: '',
  });
  const [documents, setDocuments] = useState<Partial<Record<DocType, UploadedDoc>>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [loadingApp, setLoadingApp] = useState(false);
  const [myApp, setMyApp] = useState<ApplicationState | null>(null);
  const [submittedMessage, setSubmittedMessage] = useState('');
  const [emailSent, setEmailSent] = useState<boolean | null>(null);
  const [prefilling, setPrefilling] = useState(false);

  const loadMyApplication = useCallback(async () => {
    if (!user) {
      setMyApp(null);
      return;
    }
    setLoadingApp(true);
    try {
      const res = await apiFetch<ApplicationState>('/api/vendor-onboarding/my-application');
      if (res.vendor) {
        setMyApp({ vendor: res.vendor, documents: res.documents || [] });
        setForm((prev) => ({
          ...prev,
          shopName: prev.shopName || res.vendor.shopName || '',
          ownerName: res.vendor.ownerName || prev.ownerName || user.name,
          phone: res.vendor.phone || prev.phone || user.phone || '',
          email: user.email,
          address: res.vendor.address || prev.address,
          district: res.vendor.district || prev.district || 'Dhaka',
          telegramChatId: res.vendor.telegramChatId || prev.telegramChatId,
          nidNumber: res.vendor.nidNumber || prev.nidNumber,
          tradeLicenseNumber: res.vendor.tradeLicenseNumber || prev.tradeLicenseNumber,
          bannerNote: res.vendor.bannerNote || prev.bannerNote,
        }));
      } else {
        setMyApp(null);
      }
    } catch {
      setMyApp(null);
    } finally {
      setLoadingApp(false);
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      setForm((prev) => ({
        ...prev,
        ownerName: prev.ownerName || user.name || '',
        phone: prev.phone || user.phone || '',
        email: user.email,
      }));
      void loadMyApplication();
    } else {
      setMyApp(null);
    }
  }, [user, loadMyApplication]);

  useEffect(() => {
    if (user || !linkToken) return;
    let cancelled = false;
    const prefillFromLink = async () => {
      setPrefilling(true);
      try {
        const res = await apiFetch<{
          account: { name: string; email: string; phone: string };
        }>(`/api/vendor-onboarding/application-link?token=${encodeURIComponent(linkToken)}`);
        if (cancelled) return;
        setForm((prev) => ({
          ...prev,
          ownerName: prev.ownerName || res.account.name || '',
          email: res.account.email || prev.email,
          phone: prev.phone || res.account.phone || '',
        }));
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'This vendor application link is invalid or has expired.');
        }
      } finally {
        if (!cancelled) setPrefilling(false);
      }
    };
    void prefillFromLink();
    return () => {
      cancelled = true;
    };
  }, [user, linkToken]);

  const handleFileSelect = async (docType: DocType, file: File | null) => {
    setError('');
    if (!file) {
      setDocuments((prev) => {
        const next = { ...prev };
        delete next[docType];
        return next;
      });
      return;
    }
    try {
      const uploaded = await fileToUpload(file, docType);
      setDocuments((prev) => ({ ...prev, [docType]: uploaded }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not attach that file.');
    }
  };

  const removeDoc = (docType: DocType) => {
    setDocuments((prev) => {
      const next = { ...prev };
      delete next[docType];
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!form.email.trim() && !user) {
      setError('Please enter your email address.');
      return;
    }
    if (form.nidNumber.trim().length < 4 && form.tradeLicenseNumber.trim().length < 4) {
      setError('Please enter your NID Number or Trade License Number.');
      return;
    }
    setSubmitting(true);
    try {
      const docsPayload = Object.values(documents).filter(Boolean) as UploadedDoc[];
      const res = await apiFetch<{
        vendor: VendorDTO;
        message: string;
        emailSent?: boolean;
      }>('/api/vendors/register', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          email: user ? user.email : form.email,
          documents: docsPayload,
          ...(!user && linkToken ? { applicationToken: linkToken } : {}),
        }),
      });
      setSubmittedMessage(res.message);
      setEmailSent(typeof res.emailSent === 'boolean' ? res.emailSent : null);
      setMyApp({ vendor: res.vendor, documents: [] });
      setDocuments({});
      if (user) {
        await loadMyApplication();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit vendor application.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenVendorDesk = async () => {
    if (onRefreshUser) await onRefreshUser();
    onNavigate({ view: 'vendor', tab: 'overview' });
  };

  const status = myApp?.vendor.status;
  const justSubmitted = submittedMessage.length > 0;

  // Approved / pending / suspended status panels (hide the form while waiting or active).
  if (myApp && !justSubmitted && (status === 'pending' || status === 'approved' || status === 'suspended')) {
    const reference = `VND-${String(myApp.vendor.id).padStart(5, '0')}`;
    return (
      <div className="max-w-xl mx-auto px-4 py-16">
        <div className="bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630] rounded-2xl p-8 shadow-sm text-center space-y-4">
          {status === 'pending' && (
            <>
              <div className="w-14 h-14 mx-auto rounded-full bg-amber-100 dark:bg-amber-950/50 text-amber-600 flex items-center justify-center">
                <Clock className="w-8 h-8" />
              </div>
              <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                Waiting for Admin Approval
              </h1>
              <p className="text-sm text-slate-600 dark:text-emerald-100/80">
                Your application for <strong className="text-slate-900 dark:text-white">{myApp.vendor.shopName}</strong> has been received and is waiting for admin review.
              </p>
              <div className="inline-flex flex-wrap justify-center gap-2 text-xs">
                <span className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-[#072114] font-mono text-slate-600 dark:text-emerald-100/80">
                  Ref: {reference}
                </span>
                <span className="px-2.5 py-1 rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 font-semibold">
                  Pending approval
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-emerald-200/70 leading-relaxed">
                Our admin team reviews your NID / Trade License details shortly. Once approved, we will email{' '}
                <strong>{myApp.vendor.email}</strong> with the next step (your existing account will be linked, or you will get a one-time set-password invite link).
              </p>
              {myApp.documents.length > 0 && (
                <p className="text-xs text-slate-500 dark:text-emerald-200/70">
                  Uploaded documents: {myApp.documents.length}
                </p>
              )}
            </>
          )}
          {status === 'approved' && (
            <>
              <div className="w-14 h-14 mx-auto rounded-full bg-emerald-100 dark:bg-[#163E28] text-[#16A34A] flex items-center justify-center">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                Your Shop is Approved!
              </h1>
              <p className="text-sm text-slate-600 dark:text-emerald-100/80">
                <strong className="text-slate-900 dark:text-white">{myApp.vendor.shopName}</strong> is approved and live on DigiShop. Open your Vendor Desk to add products and manage orders.
              </p>
              <div className="flex flex-wrap justify-center gap-3 pt-2">
                {(user?.role === 'vendor' || user?.role === 'admin') ? (
                  <button
                    type="button"
                    onClick={handleOpenVendorDesk}
                    className="px-5 py-2.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-sm font-semibold"
                  >
                    Open Vendor Desk
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleOpenVendorDesk}
                    className="px-5 py-2.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-sm font-semibold"
                  >
                    Refresh Account & Open Vendor Desk
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'home' })}
                  className="px-5 py-2.5 rounded-lg border border-slate-300 dark:border-[#245339] text-slate-700 dark:text-emerald-100 text-sm font-semibold"
                >
                  Back to Home
                </button>
              </div>
            </>
          )}
          {status === 'suspended' && (
            <>
              <div className="w-14 h-14 mx-auto rounded-full bg-red-100 dark:bg-red-950/50 text-red-600 flex items-center justify-center">
                <AlertTriangle className="w-8 h-8" />
              </div>
              <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                Vendor Account Suspended
              </h1>
              <p className="text-sm text-slate-600 dark:text-emerald-100/80">
                <strong className="text-slate-900 dark:text-white">{myApp.vendor.shopName}</strong> is currently suspended. Please contact DigiShop support to resolve this.
              </p>
              {myApp.vendor.rejectionReason && (
                <p className="text-xs text-red-600 dark:text-red-300">Reason: {myApp.vendor.rejectionReason}</p>
              )}
            </>
          )}
          <div className="pt-2">
            <button
              type="button"
              onClick={() => onNavigate({ view: 'home' })}
              className="text-xs font-semibold text-slate-600 dark:text-emerald-200/80 hover:text-[#16A34A] dark:hover:text-[#22C55E]"
            >
              Back to Home
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (myApp && (status === 'pending' || status === 'approved') && justSubmitted) {
    const reference = `VND-${String(myApp.vendor.id).padStart(5, '0')}`;
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <div className="bg-white dark:bg-[#0D2B1B] border border-emerald-200 dark:border-[#1E4630] rounded-2xl p-8 shadow-sm space-y-4">
          <div className="w-14 h-14 mx-auto rounded-full bg-emerald-100 dark:bg-[#163E28] text-[#16A34A] flex items-center justify-center mb-2">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Application Received — Waiting for Admin Approval
          </h1>
          <p className="text-sm text-slate-600 dark:text-emerald-100/80">
            Thank you for applying with <strong className="text-slate-900 dark:text-white">{myApp.vendor.shopName}</strong>. Our admin team will review your NID / Trade License details and documents shortly.
          </p>
          <div className="inline-flex flex-wrap justify-center gap-2 text-xs">
            <span className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-[#072114] font-mono text-slate-600 dark:text-emerald-100/80">
              Ref: {reference}
            </span>
            <span className="px-2.5 py-1 rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 font-semibold">
              Pending approval
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-emerald-200/70 leading-relaxed">
            {submittedMessage}
            {emailSent === false
              ? ' Your application is saved, but the confirmation email could not be sent right now.'
              : ` A confirmation email was sent to ${myApp.vendor.email}.`}
          </p>
          <p className="text-xs text-slate-500 dark:text-emerald-200/70 leading-relaxed">
            {user
              ? 'Once approved, your account will be linked automatically and you can open your Vendor Desk.'
              : 'Once approved, we will email you a one-time secure link to create your account password and open your Vendor Desk.'}
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            {user ? (
              <button
                type="button"
                onClick={() => {
                  setSubmittedMessage('');
                  setEmailSent(null);
                }}
                className="px-5 py-2.5 rounded-lg border border-slate-300 dark:border-[#245339] text-slate-700 dark:text-emerald-100 text-sm font-semibold"
              >
                Back to My Application
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="px-5 py-2.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-sm font-semibold"
              >
                Sign In / Create Account
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate({ view: 'sellers' })}
              className="px-5 py-2.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-sm font-semibold"
            >
              View Verified Sellers
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ view: 'home' })}
              className="px-5 py-2.5 rounded-lg border border-slate-300 dark:border-[#245339] text-slate-700 dark:text-emerald-100 text-sm font-semibold"
            >
              Back to Home
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (loadingApp) {
    return (
      <div className="max-w-lg mx-auto px-4 py-20 text-center text-sm text-slate-500 dark:text-emerald-100/70">
        Loading your vendor application...
      </div>
    );
  }

  const rejectedReason = status === 'rejected' ? myApp?.vendor.rejectionReason || '' : '';

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      <div className="lg:col-span-5 space-y-5">
        <div className="bg-[#05190E] border border-[#1A3E2A] rounded-2xl p-6 text-white">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#22C55E] mb-2">
            <Store className="w-4 h-4" />
            {lang === 'bn' ? '????????-?????????? ???????????' : 'Seller Onboarding'}
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold leading-tight">
            {lang === 'bn' ? 'DigiShop-? ????? ???? ?????? ????' : 'Sell on DigiShop Without Your Own Website'}
          </h1>
          <p className="text-sm text-emerald-100/75 mt-3 leading-relaxed">
            Reach tech buyers across Bangladesh with zero upfront website cost. Manage inventory, sub-orders, free delivery rules, and payouts from one dedicated Vendor Desk.
          </p>
        </div>

        <div className="space-y-3">
          {[
            { icon: Bell, title: 'Instant Telegram Order Alerts', desc: 'Get every new sub-order straight to your Telegram chat with customer phone, items & net earning.' },
            { icon: Truck, title: 'Custom Free Delivery Rules', desc: 'Set your own minimum order threshold (e.g., ৳2,000) and Inside/Outside Dhaka charges.' },
            { icon: Wallet, title: 'Transparent Commission Wallet', desc: 'Track gross sales, DigiShop commission deducted, and bKash/Bank payout settlements in real time.' },
            { icon: ShieldCheck, title: 'Verified Seller Trust Badge', desc: 'Approved shops receive a verified badge across product cards, details, and the seller directory.' },
          ].map((perk) => (
            <div key={perk.title} className="flex gap-3 p-4 rounded-xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630]">
              <div className="w-9 h-9 rounded-lg bg-emerald-50 dark:bg-[#163E28] text-[#16A34A] flex items-center justify-center shrink-0">
                <perk.icon className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{perk.title}</h3>
                <p className="text-xs text-slate-500 dark:text-emerald-200/70 mt-0.5">{perk.desc}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="p-4 rounded-xl bg-emerald-50/70 dark:bg-[#0D2B1B] border border-emerald-200 dark:border-[#1E4630] text-xs leading-relaxed text-slate-600 dark:text-emerald-100/80 space-y-1">
          <p className="font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#16A34A]" /> How approval works
          </p>
          <p>1. Submit your application — it stays <strong>pending admin approval</strong>.</p>
          <p>2. Admin reviews your NID / Trade License and uploaded documents.</p>
          <p>3. After approval: existing accounts are linked automatically, or a one-time set-password invite link is emailed to you.</p>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="lg:col-span-7 bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630] rounded-2xl p-6 sm:p-8 shadow-sm space-y-4"
      >
        <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
          {lang === 'bn' ? '???????? ???????????? ????' : 'Vendor Application Form'}
        </h2>

        {rejectedReason && (
          <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-xs text-amber-800 dark:text-amber-200">
            Your previous application was not approved. Reason: <strong>{rejectedReason}</strong>. Update your details below and re-submit.
          </div>
        )}

        {user ? (
          <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-[#072114] border border-emerald-200 dark:border-[#1E4630] text-xs text-slate-700 dark:text-emerald-100/85 flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" />
            <span>
              Applying with your DigiShop account <strong className="text-slate-900 dark:text-white">{user.email}</strong>. This application will be linked to your account and you will be notified at this email.
            </span>
          </div>
        ) : linkToken ? (
          <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-[#072114] border border-emerald-200 dark:border-[#1E4630] text-xs text-slate-700 dark:text-emerald-100/85 flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" />
            <span>
              {prefilling
                ? 'Verifying your application link...'
                : 'You opened a secure vendor registration link. Your application will be linked to your account automatically.'}
            </span>
          </div>
        ) : (
          <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/70 text-xs text-amber-900 dark:text-amber-200 leading-relaxed flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              <strong>No account? That&apos;s okay.</strong> You can apply with just this form. Your application will wait for admin approval; once approved, we will email a one-time secure link to create your account password and open your Vendor Desk.
            </span>
          </div>
        )}

        {error && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block text-xs font-medium text-slate-700 dark:text-emerald-100/85">
            Shop Name *
            <input
              required
              value={form.shopName}
              onChange={(e) => setForm({ ...form, shopName: e.target.value })}
              placeholder="e.g. Dhaka Gadget House"
              className="mt-1 w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-[#245339] bg-white dark:bg-[#072114] text-sm text-slate-900 dark:text-white"
            />
          </label>
          <label className="block text-xs font-medium text-slate-700 dark:text-emerald-100/85">
            Owner Full Name *
            <input
              required
              value={form.ownerName}
              onChange={(e) => setForm({ ...form, ownerName: e.target.value })}
              placeholder="e.g. Rakibul Islam"
              className="mt-1 w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-[#245339] bg-white dark:bg-[#072114] text-sm text-slate-900 dark:text-white"
            />
          </label>
          <label className="block text-xs font-medium text-slate-700 dark:text-emerald-100/85">
            Phone Number *
            <input
              required
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="01XXXXXXXXX"
              className="mt-1 w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-[#245339] bg-white dark:bg-[#072114] text-sm text-slate-900 dark:text-white"
            />
          </label>
          <label className="block text-xs font-medium text-slate-700 dark:text-emerald-100/85">
            Email Address *
            <input
              required
              type="email"
              value={user ? user.email : form.email}
              disabled={Boolean(user) || Boolean(linkToken && form.email)}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder="seller@yourshop.com"
              className="mt-1 w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-[#245339] bg-white dark:bg-[#072114] text-sm text-slate-900 dark:text-white disabled:opacity-70 disabled:cursor-not-allowed"
            />
          </label>
          <label className="block text-xs font-medium text-slate-700 dark:text-emerald-100/85">
            District *
            <input
              required
              value={form.district}
              onChange={(e) => setForm({ ...form, district: e.target.value })}
              className="mt-1 w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-[#245339] bg-white dark:bg-[#072114] text-sm text-slate-900 dark:text-white"
            />
          </label>
          <label className="block text-xs font-medium text-slate-700 dark:text-emerald-100/85">
            Telegram Chat ID / Bot Handle
            <input
              value={form.telegramChatId}
              onChange={(e) => setForm({ ...form, telegramChatId: e.target.value })}
              placeholder="e.g. 5849201142"
              className="mt-1 w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-[#245339] bg-white dark:bg-[#072114] text-sm text-slate-900 dark:text-white font-mono"
            />
          </label>
        </div>

        <label className="block text-xs font-medium text-slate-700 dark:text-emerald-100/85">
          Shop / Warehouse Address *
          <input
            required
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
            placeholder="Shop #, Market / Floor, Road, Area"
            className="mt-1 w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-[#245339] bg-white dark:bg-[#072114] text-sm text-slate-900 dark:text-white"
          />
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block text-xs font-medium text-slate-700 dark:text-emerald-100/85">
            NID Number
            <input
              value={form.nidNumber}
              onChange={(e) => setForm({ ...form, nidNumber: e.target.value })}
              placeholder="e.g. 1990123456789"
              className="mt-1 w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-[#245339] bg-white dark:bg-[#072114] text-sm text-slate-900 dark:text-white font-mono"
            />
          </label>
          <label className="block text-xs font-medium text-slate-700 dark:text-emerald-100/85">
            Trade License Number <span className="text-slate-400 font-normal">(optional)</span>
            <input
              value={form.tradeLicenseNumber}
              onChange={(e) => setForm({ ...form, tradeLicenseNumber: e.target.value })}
              placeholder="e.g. TRAD/DNCC/12345/2026"
              className="mt-1 w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-[#245339] bg-white dark:bg-[#072114] text-sm text-slate-900 dark:text-white font-mono"
            />
          </label>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-medium text-slate-700 dark:text-emerald-100/85 inline-flex items-center gap-1.5">
            <Paperclip className="w-3.5 h-3.5" /> KYC Documents <span className="text-slate-400 font-normal">(optional, JPG/PNG/WEBP/PDF up to 2 MB each)</span>
          </p>
          {(['nid', 'trade_license', 'other'] as DocType[]).map((docType) => {
            const label = docType === 'nid' ? 'NID Copy' : docType === 'trade_license' ? 'Trade License Copy' : 'Other Document';
            const current = documents[docType];
            return (
              <div key={docType} className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg border border-slate-200 dark:border-[#1E4630] bg-slate-50/70 dark:bg-[#072114]">
                <div className="flex items-center gap-2 text-xs">
                  <FileText className="w-4 h-4 text-[#16A34A]" />
                  <span className="font-medium text-slate-700 dark:text-emerald-100/85">{label}</span>
                  {current && (
                    <span className="text-[11px] text-slate-500 dark:text-emerald-200/70 truncate max-w-[160px]">
                      {current.fileName} ({Math.round(current.fileSize / 1024)} KB)
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <label className="cursor-pointer px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-[#245339] text-[11px] font-semibold text-slate-700 dark:text-emerald-100 hover:border-[#16A34A]">
                    {current ? 'Replace' : 'Choose File'}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,application/pdf"
                      className="hidden"
                      onChange={(e) => {
                        void handleFileSelect(docType, e.target.files?.[0] ?? null);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  {current && (
                    <button
                      type="button"
                      onClick={() => removeDoc(docType)}
                      className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30"
                      aria-label={`Remove ${label}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <label className="block text-xs font-medium text-slate-700 dark:text-emerald-100/85">
          Short Shop Bio (Shown in Verified Sellers Directory)
          <textarea
            rows={2}
            value={form.bannerNote}
            onChange={(e) => setForm({ ...form, bannerNote: e.target.value })}
            placeholder="Authorized chargers, hubs, earbuds & same-day dispatch."
            className="mt-1 w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-[#245339] bg-white dark:bg-[#072114] text-sm text-slate-900 dark:text-white"
          />
        </label>

        <button
          type="submit"
          disabled={submitting}
          className="w-full py-3 rounded-lg bg-[#16A34A] hover:bg-[#15803D] disabled:opacity-60 text-white text-sm font-semibold transition-colors"
        >
          {submitting
            ? 'Submitting Application...'
            : rejectedReason
              ? 'Re-submit Vendor Application'
              : 'Submit Vendor Application'}
        </button>
        {!user && (
          <p className="text-center text-[11px] text-slate-500 dark:text-emerald-200/70">
            Already have an account?{' '}
            <button
              type="button"
              onClick={onOpenAuth}
              className="font-semibold text-[#16A34A] dark:text-[#22C55E] hover:underline"
            >
              Sign in
            </button>{' '}
            to apply with it.
          </p>
        )}
      </form>
    </div>
  );
}
