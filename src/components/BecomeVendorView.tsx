import { useState } from 'react';
import { Bell, CheckCircle2, ShieldCheck, Store, Truck, Wallet } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import type { ActiveRoute, Language } from '../shared/types.ts';

interface BecomeVendorViewProps {
  lang: Language;
  token: string | null;
  onNavigate: (route: ActiveRoute) => void;
}

export function BecomeVendorView({ lang, token, onNavigate }: BecomeVendorViewProps) {
  const [form, setForm] = useState({
    shopName: '',
    ownerName: '',
    phone: '',
    email: '',
    address: '',
    district: 'Dhaka',
    telegramChatId: '',
    nidOrTradeLicense: '',
    bannerNote: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submittedShop, setSubmittedShop] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await apiFetch<{ vendor: { shopName: string }; message: string }>(
        '/api/vendors/register',
        {
          method: 'POST',
          body: JSON.stringify(form),
        },
      );
      setSubmittedShop(res.vendor.shopName);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit application.');
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedShop) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <div className="bg-white dark:bg-[#0D2B1B] border border-emerald-200 dark:border-[#1E4630] rounded-2xl p-8 shadow-sm">
          <div className="w-14 h-14 mx-auto rounded-full bg-emerald-100 dark:bg-[#163E28] text-[#16A34A] flex items-center justify-center mb-4">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white mb-2">
            Application Submitted!
          </h1>
          <p className="text-sm text-slate-600 dark:text-emerald-100/80 mb-6">
            Thank you for applying with <strong className="text-slate-900 dark:text-white">{submittedShop}</strong>. Our admin team reviews trade license/NID details within 24 hours. Once approved, your products go live across DigiShop.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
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

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      <div className="lg:col-span-5 space-y-5">
        <div className="bg-[#05190E] border border-[#1A3E2A] rounded-2xl p-6 text-white">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#22C55E] mb-2">
            <Store className="w-4 h-4" />
            {lang === 'bn' ? 'মাল্টি-ভেন্ডর পার্টনারশিপ' : 'Seller Onboarding'}
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold leading-tight">
            {lang === 'bn' ? 'DigiShop-এ আপনার পণ্য বিক্রি করুন' : 'Sell on DigiShop Without Your Own Website'}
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
      </div>

      <form
        onSubmit={handleSubmit}
        className="lg:col-span-7 bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630] rounded-2xl p-6 sm:p-8 shadow-sm space-y-4"
      >
        <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
          {lang === 'bn' ? 'ভেন্ডর রেজিস্ট্রেশন ফর্ম' : 'Vendor Application Form'}
        </h2>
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
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder="seller@yourshop.com"
              className="mt-1 w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-[#245339] bg-white dark:bg-[#072114] text-sm text-slate-900 dark:text-white"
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

        <label className="block text-xs font-medium text-slate-700 dark:text-emerald-100/85">
          NID / Trade License Number *
          <input
            required
            value={form.nidOrTradeLicense}
            onChange={(e) => setForm({ ...form, nidOrTradeLicense: e.target.value })}
            placeholder="TRAD/DNCC/... or NID number"
            className="mt-1 w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-[#245339] bg-white dark:bg-[#072114] text-sm text-slate-900 dark:text-white font-mono"
          />
        </label>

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
          {submitting ? 'Submitting Application...' : 'Submit Vendor Application'}
        </button>
      </form>
    </div>
  );
}
