import { useState } from 'react';
import { Bell, CheckCircle2, PackageCheck, Search, ShieldCheck, Store, User, UserCog, X } from 'lucide-react';
import { dict, formatBDT } from '../shared/i18n.ts';
import type { Language, OrderDTO, ProductDTO, UserRole } from '../shared/types.ts';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onGoogleLogin: () => Promise<void>;
  onDemoLogin: (role: UserRole) => Promise<void>;
  loading: boolean;
  error: string | null;
}

export function AuthModal({
  open,
  onClose,
  onGoogleLogin,
  onDemoLogin,
  loading,
  error,
}: AuthModalProps) {
  if (!open) return null;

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
          Track orders, save delivery addresses, manage your wishlist, or explore role-based dashboards.
        </p>

        {error && (
          <div className="mt-4 px-3 py-2 rounded-lg bg-red-50 dark:bg-red-900/25 border border-red-200 dark:border-red-800/40 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <button
          type="button"
          disabled={loading}
          onClick={onGoogleLogin}
          className="mt-5 w-full py-2.5 px-4 rounded-lg border border-slate-300 dark:border-[#1A3E2A] bg-white dark:bg-[#072114] hover:bg-slate-50 dark:hover:bg-[#05190E] text-slate-900 dark:text-white font-semibold text-sm flex items-center justify-center gap-2.5 transition-colors disabled:opacity-60"
        >
          <span className="w-4 h-4 rounded-full bg-[#16A34A] text-white text-[10px] font-bold flex items-center justify-center">
            G
          </span>
          Continue with Google
        </button>

        <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
          <div className="flex-1 h-px bg-slate-200 dark:bg-[#1A3E2A]" />
          <span>or explore with seeded demo roles</span>
          <div className="flex-1 h-px bg-slate-200 dark:bg-[#1A3E2A]" />
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            disabled={loading}
            onClick={() => onDemoLogin('customer')}
            className="w-full p-3 rounded-xl border border-slate-200 dark:border-[#1A3E2A] hover:border-[#16A34A] dark:hover:border-[#22C55E] bg-slate-50 dark:bg-[#072114] flex items-center gap-3 text-left transition-colors"
          >
            <User className="w-5 h-5 text-[#16A34A] dark:text-[#22C55E] shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">Customer Demo</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Orders, live tracker, addresses & wishlist
              </p>
            </div>
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={() => onDemoLogin('vendor')}
            className="w-full p-3 rounded-xl border border-emerald-400/60 dark:border-emerald-600/50 hover:border-[#16A34A] bg-emerald-50/70 dark:bg-[#123622] flex items-center gap-3 text-left transition-colors"
          >
            <Store className="w-5 h-5 text-[#16A34A] dark:text-[#22C55E] shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">Vendor Demo</p>
              <p className="text-[11px] text-slate-600 dark:text-emerald-200/80 truncate">
                Seller Desk, sub-order fulfillment, wallet & Telegram alerts
              </p>
            </div>
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={() => onDemoLogin('moderator')}
            className="w-full p-3 rounded-xl border border-amber-300/70 dark:border-amber-700/50 hover:border-amber-500 bg-amber-50/70 dark:bg-amber-950/30 flex items-center gap-3 text-left transition-colors"
          >
            <UserCog className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">Moderator Demo</p>
              <p className="text-[11px] text-slate-600 dark:text-amber-200/75 truncate">
                TrxID verify, order dispatch, draft stock & Q&A replies
              </p>
            </div>
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={() => onDemoLogin('admin')}
            className="w-full p-3 rounded-xl border border-[#16A34A]/40 hover:border-[#16A34A] bg-[#DCFCE7]/50 dark:bg-[#16A34A]/15 flex items-center gap-3 text-left transition-colors"
          >
            <ShieldCheck className="w-5 h-5 text-[#16A34A] dark:text-[#22C55E] shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">Admin Panel Demo</p>
              <p className="text-[11px] text-slate-600 dark:text-emerald-200/80 truncate">
                Full CRUD, bulk edits, CMS, RBAC permissions & audit logs
              </p>
            </div>
          </button>
        </div>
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
