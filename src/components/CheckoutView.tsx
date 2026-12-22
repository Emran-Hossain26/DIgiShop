import { useEffect, useState } from 'react';
import { Banknote, Bell, CheckCircle2, Copy, CreditCard, ShieldCheck, Smartphone, Tag } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { calculateSmartDelivery } from '../shared/delivery.ts';
import { dict, formatBDT, orderStatusLabel } from '../shared/i18n.ts';
import type {
  ActiveRoute,
  AddressDTO,
  CartItem,
  DeliveryArea,
  Language,
  NotificationLogDTO,
  OrderDTO,
  PaymentMethod,
  PromoSettings,
  UserDTO,
} from '../shared/types.ts';
import { ProductVisual } from './ProductVisual.tsx';

interface CheckoutViewProps {
  lang: Language;
  items: CartItem[];
  promo: PromoSettings;
  user: UserDTO | null;
  onOrderSuccess: (order: OrderDTO) => void;
  onNavigate: (route: ActiveRoute) => void;
  onOpenAuth?: () => void;
  onToast: (msg: string) => void;
}

export function CheckoutView({
  lang,
  items,
  promo,
  user,
  onOrderSuccess,
  onNavigate,
  onOpenAuth,
  onToast,
}: CheckoutViewProps) {
  const t = dict[lang];
  const [name, setName] = useState(user?.name ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [district, setDistrict] = useState('Dhaka');
  const [area, setArea] = useState<DeliveryArea>('inside_dhaka');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cod');
  const [bkashTrx, setBkashTrx] = useState('');
  const [cardLast4, setCardLast4] = useState('4242');
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    discountAmount: number;
    scope?: 'platform' | 'vendor';
    vendorShopName?: string | null;
  } | null>(null);
  const [savedAddresses, setSavedAddresses] = useState<AddressDTO[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<OrderDTO | null>(null);
  const [tgPreviews, setTgPreviews] = useState<NotificationLogDTO[]>([]);

  useEffect(() => {
    if (!user) return;
    apiFetch<{ addresses: AddressDTO[] }>('/api/customer/addresses')
      .then((res) => {
        setSavedAddresses(res.addresses);
        const def = res.addresses.find((a) => a.isDefault) ?? res.addresses[0];
        if (def && !address) {
          setName(def.recipientName);
          setPhone(def.phone);
          setArea(def.area);
          setDistrict(def.district);
          setAddress(def.addressLine);
        }
      })
      .catch(() => {});
  }, [user]);

  const subtotal = items.reduce((s, it) => s + it.unitPrice * it.quantity, 0);
  const discountAmount = appliedCoupon?.discountAmount ?? 0;
  const netSubtotal = Math.max(0, subtotal - discountAmount);
  const smartDelivery = calculateSmartDelivery(
    items,
    area,
    {
      dhakaFee: promo.dhakaFee,
      outsideDhakaFee: promo.outsideDhakaFee,
      freeDhakaThreshold: promo.freeDhakaThreshold,
    },
    discountAmount,
  );
  const deliveryFee = smartDelivery.totalDeliveryFee;
  const total = netSubtotal + deliveryFee;

  const handleApplyCoupon = async () => {
    if (!couponInput.trim()) return;
    setError(null);
    try {
      const res = await apiFetch<{
        code: string;
        discountAmount: number;
        scope?: 'platform' | 'vendor';
        vendorShopName?: string | null;
      }>('/api/coupons/validate', {
        method: 'POST',
        body: JSON.stringify({
          code: couponInput.trim(),
          subtotal,
          items: items.map((it) => ({
            vendorId: it.vendorId ?? null,
            lineTotal: it.unitPrice * it.quantity,
          })),
        }),
      });
      setAppliedCoupon({
        code: res.code,
        discountAmount: res.discountAmount,
        scope: res.scope,
        vendorShopName: res.vendorShopName,
      });
      onToast(`Coupon ${res.code} applied (-${formatBDT(res.discountAmount, lang)})`);
    } catch (err) {
      setAppliedCoupon(null);
      setError(err instanceof Error ? err.message : 'Invalid coupon');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (items.length === 0) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<{ order: OrderDTO; telegramNotifications?: NotificationLogDTO[] }>('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          customerName: name.trim(),
          customerPhone: phone.trim(),
          customerEmail: email.trim(),
          shippingAddress: address.trim(),
          district: district.trim(),
          area,
          couponCode: appliedCoupon?.code,
          paymentMethod,
          paymentRef:
            paymentMethod === 'bkash' || paymentMethod === 'nagad' || paymentMethod === 'rocket'
              ? bkashTrx.trim()
              : paymentMethod === 'sslcommerz' || paymentMethod === 'shurjopay' || paymentMethod === 'aamarpay'
                ? `CARD-${cardLast4.slice(-4) || '4242'}`
                : '',
          notes: notes.trim(),
          items: items.map((it) => ({
            productId: it.productId,
            variantId: it.variantId,
            quantity: it.quantity,
          })),
        }),
      });
      setReceipt(res.order);
      setTgPreviews(res.telegramNotifications ?? []);
      onOrderSuccess(res.order);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Order failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (receipt) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-12">
        <div className="rounded-2xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] p-6 sm:p-8 space-y-6">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-8 h-8 text-[#16A34A] dark:text-[#22C55E] shrink-0" />
            <div>
              <h1 className="font-display font-bold text-2xl text-slate-900 dark:text-white">
                {t.orderConfirmed}
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                Order <span className="font-mono font-semibold text-slate-900 dark:text-white">{receipt.orderCode}</span> ·{' '}
                {orderStatusLabel(receipt.status, lang)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 p-4 rounded-xl bg-slate-50 dark:bg-[#072114] text-sm">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Customer</p>
              <p className="font-semibold text-slate-900 dark:text-white">{receipt.customerName}</p>
              <p className="font-mono text-xs text-slate-600 dark:text-slate-300">{receipt.customerPhone}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Payment</p>
              <p className="font-semibold uppercase text-slate-900 dark:text-white">{receipt.paymentMethod}</p>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Status: {receipt.paymentStatus} {receipt.paymentRef && `· ${receipt.paymentRef}`}
              </p>
            </div>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-[#1A3E2A] text-sm">
            {receipt.items.map((it) => (
              <div key={it.id} className="py-2.5 flex justify-between gap-4">
                <div>
                  <p className="font-medium text-slate-900 dark:text-white">
                    {lang === 'bn' ? it.productNameBn : it.productNameEn}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {it.variantLabel && `${it.variantLabel} · `}Qty {it.quantity}
                  </p>
                </div>
                <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white shrink-0">
                  {formatBDT(it.lineTotal, lang)}
                </span>
              </div>
            ))}
          </div>

          <div className="border-t border-slate-200 dark:border-[#1A3E2A] pt-4 space-y-1.5 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">{t.subtotal}</span>
              <span className="font-mono tabular-nums">{formatBDT(receipt.subtotal, lang)}</span>
            </div>
            {receipt.discountAmount > 0 && (
              <div className="flex justify-between text-[#16A34A] dark:text-[#22C55E]">
                <span>{t.discount} ({receipt.couponCode})</span>
                <span className="font-mono tabular-nums">-{formatBDT(receipt.discountAmount, lang)}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">{t.deliveryFee}</span>
              <span className="font-mono tabular-nums">{formatBDT(receipt.deliveryFee, lang)}</span>
            </div>
            <div className="flex justify-between font-bold text-base pt-2 border-t border-slate-200 dark:border-[#1A3E2A] text-slate-900 dark:text-white">
              <span>{t.total}</span>
              <span className="font-mono tabular-nums">{formatBDT(receipt.totalAmount, lang)}</span>
            </div>
          </div>

          {tgPreviews.length > 0 && (
            <div className="p-4 rounded-xl bg-emerald-50/70 dark:bg-[#072114] border border-emerald-200 dark:border-[#1E4630] space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold text-[#15803D] dark:text-[#22C55E]">
                <Bell className="w-4 h-4" />
                Instant Seller Telegram Alert{tgPreviews.length > 1 ? 's' : ''} Dispatched ({tgPreviews.length})
              </div>
              {tgPreviews.map((n) => (
                <div key={n.id} className="p-3 rounded-lg bg-white dark:bg-[#0D2B1B] border border-emerald-200 dark:border-[#245339] text-xs">
                  <div className="flex justify-between font-mono text-[10px] text-slate-500 mb-1">
                    <span>{n.vendorShopName} · {n.subOrderCode}</span>
                    <span className="uppercase text-[#16A34A] font-semibold">{n.deliveryMode}</span>
                  </div>
                  <pre className="whitespace-pre-wrap font-sans text-[11px] text-slate-700 dark:text-emerald-100/90 leading-snug">
                    {n.payloadText}
                  </pre>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => onNavigate({ view: 'home' })}
              className="flex-1 py-2.5 px-4 rounded-lg border border-slate-300 dark:border-[#1A3E2A] text-slate-800 dark:text-white font-semibold text-sm"
            >
              {t.continueShopping}
            </button>
            {user && (
              <button
                type="button"
                onClick={() => onNavigate({ view: 'dashboard', tab: 'orders' })}
                className="flex-1 py-2.5 px-4 rounded-lg bg-[#16A34A] text-white font-semibold text-sm"
              >
                {t.orderHistory}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <p className="text-slate-600 dark:text-slate-300">{t.emptyCart}</p>
        <button
          type="button"
          onClick={() => onNavigate({ view: 'home' })}
          className="px-5 py-2.5 rounded-lg bg-[#16A34A] text-white font-semibold text-sm"
        >
          {t.continueShopping}
        </button>
      </div>
    );
  }

  const guestCheckoutBlocked = promo.allowGuestCheckout === false && !user;

  if (guestCheckoutBlocked) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <div className="p-8 rounded-2xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630] space-y-4">
          <ShieldCheck className="w-10 h-10 text-[#16A34A] mx-auto" />
          <h1 className="font-display font-bold text-xl text-slate-900 dark:text-white">
            {lang === 'bn' ? 'অর্ডার করতে সাইন ইন করুন' : 'Please Sign In to Checkout'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-emerald-100/80">
            {lang === 'bn'
              ? 'গেস্ট চেকআউট সাময়িকভাবে বন্ধ আছে। অর্ডার ট্র্যাকিং ও নিরাপত্তার জন্য আপনার অ্যাকাউন্টে লগইন করুন।'
              : 'Guest checkout is currently turned off by the store administrator. Please sign in to place and track your order.'}
          </p>
          <div className="flex items-center justify-center gap-3 pt-2">
            {onOpenAuth && (
              <button
                type="button"
                onClick={onOpenAuth}
                className="px-5 py-2.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white font-semibold text-sm"
              >
                {lang === 'bn' ? 'সাইন ইন' : 'Sign In'}
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate({ view: 'home' })}
              className="px-5 py-2.5 rounded-lg border border-slate-300 dark:border-[#245339] text-slate-700 dark:text-emerald-100 font-semibold text-sm"
            >
              {t.continueShopping}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <h1 className="font-display font-bold text-2xl sm:text-3xl text-slate-900 dark:text-white">
          {t.checkoutTitle}
        </h1>
        {promo.dbidNumber && (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#DCFCE7] dark:bg-[#16A34A]/20 text-[#15803D] dark:text-[#22C55E] text-xs font-semibold font-mono">
            <ShieldCheck className="w-3.5 h-3.5" /> DBID: {promo.dbidNumber}
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Shipping + Payment */}
        <div className="lg:col-span-7 space-y-6">
          {error && (
            <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-900/25 border border-red-200 dark:border-red-800/40 text-sm text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          {/* Saved Addresses quick picker */}
          {savedAddresses.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {savedAddresses.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => {
                    setName(a.recipientName);
                    setPhone(a.phone);
                    setArea(a.area);
                    setDistrict(a.district);
                    setAddress(a.addressLine);
                  }}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-[#1A3E2A] bg-slate-50 dark:bg-[#0D2B1B] hover:border-[#16A34A] text-slate-700 dark:text-slate-200"
                >
                  Use: {a.label}
                </button>
              ))}
            </div>
          )}

          <div className="p-6 rounded-2xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] space-y-4">
            <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white">
              Shipping Details
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Full Name *</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Rafiq Ahmed"
                  className="w-full h-10 px-3 rounded-lg text-sm bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Phone Number *</label>
                <input
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="01XXXXXXXXX"
                  className="w-full h-10 px-3 rounded-lg text-sm font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Email (optional)</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full h-10 px-3 rounded-lg text-sm bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">District *</label>
                <input
                  required
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  placeholder="Dhaka"
                  className="w-full h-10 px-3 rounded-lg text-sm bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Full Address *</label>
              <textarea
                required
                rows={2}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="House, Road, Block, Area"
                className="w-full p-3 rounded-lg text-sm bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] text-slate-900 dark:text-white"
              />
            </div>

            {/* Area Selector */}
            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  setArea('inside_dhaka');
                  if (!district || district !== 'Dhaka') setDistrict('Dhaka');
                }}
                className={`p-3 rounded-xl border text-left transition-colors ${
                  area === 'inside_dhaka'
                    ? 'bg-[#DCFCE7]/60 border-[#16A34A] text-[#05190E] dark:bg-[#16A34A]/20 dark:border-[#22C55E] dark:text-white'
                    : 'bg-slate-50 dark:bg-[#072114] border-slate-200 dark:border-[#1A3E2A] text-slate-700 dark:text-slate-300'
                }`}
              >
                <p className="text-sm font-semibold">{t.insideDhaka}</p>
                <p className="text-xs font-mono tabular-nums mt-0.5">
                  {netSubtotal >= promo.freeDhakaThreshold ? 'FREE' : formatBDT(promo.dhakaFee, lang)}
                </p>
              </button>
              <button
                type="button"
                onClick={() => setArea('outside_dhaka')}
                className={`p-3 rounded-xl border text-left transition-colors ${
                  area === 'outside_dhaka'
                    ? 'bg-[#DCFCE7]/60 border-[#16A34A] text-[#05190E] dark:bg-[#16A34A]/20 dark:border-[#22C55E] dark:text-white'
                    : 'bg-slate-50 dark:bg-[#072114] border-slate-200 dark:border-[#1A3E2A] text-slate-700 dark:text-slate-300'
                }`}
              >
                <p className="text-sm font-semibold">{t.outsideDhaka}</p>
                <p className="text-xs font-mono tabular-nums mt-0.5">
                  {formatBDT(promo.outsideDhakaFee, lang)}
                </p>
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Delivery Note (optional)</label>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Call before arriving..."
                className="w-full h-10 px-3 rounded-lg text-sm bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] text-slate-900 dark:text-white"
              />
            </div>
          </div>

          {/* Payment Options */}
          <div className="p-6 rounded-2xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] space-y-4">
            <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white">
              {t.paymentMethod}
            </h2>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {[
                { id: 'cod' as PaymentMethod, label: t.cod, icon: Banknote },
                { id: 'bkash' as PaymentMethod, label: 'bKash', icon: Smartphone },
                { id: 'nagad' as PaymentMethod, label: 'Nagad', icon: Smartphone },
                { id: 'rocket' as PaymentMethod, label: 'Rocket', icon: Smartphone },
                { id: 'sslcommerz' as PaymentMethod, label: 'SSLCommerz', icon: CreditCard },
                { id: 'shurjopay' as PaymentMethod, label: 'ShurjoPay', icon: CreditCard },
                { id: 'aamarpay' as PaymentMethod, label: 'aamarPay', icon: CreditCard },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPaymentMethod(opt.id)}
                  className={`p-3 rounded-xl border flex flex-col items-start gap-1.5 text-left transition-colors ${
                    paymentMethod === opt.id
                      ? 'bg-[#DCFCE7]/60 border-[#16A34A] text-[#05190E] dark:bg-[#16A34A]/20 dark:border-[#22C55E] dark:text-white'
                      : 'bg-slate-50 dark:bg-[#072114] border-slate-200 dark:border-[#1A3E2A] text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <opt.icon className="w-4 h-4 shrink-0 text-[#16A34A] dark:text-[#22C55E]" />
                  <span className="text-[12px] font-semibold leading-tight">{opt.label}</span>
                </button>
              ))}
            </div>

            {(paymentMethod === 'bkash' || paymentMethod === 'nagad' || paymentMethod === 'rocket') && (() => {
              const walletLabel =
                paymentMethod === 'bkash' ? 'bKash' : paymentMethod === 'nagad' ? 'Nagad' : 'Rocket';
              const merchantNo =
                paymentMethod === 'bkash'
                  ? promo.bkashNumber
                  : paymentMethod === 'nagad'
                    ? promo.nagadNumber || promo.bkashNumber
                    : promo.rocketNumber || promo.bkashNumber;
              return (
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] space-y-2.5">
                  <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                    <span>
                      Send Money / Payment to {walletLabel}:{' '}
                      <strong className="font-mono text-slate-900 dark:text-white">{merchantNo}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(merchantNo).catch(() => {});
                        onToast(`${walletLabel} number copied`);
                      }}
                      className="inline-flex items-center gap-1 text-[#16A34A] dark:text-[#22C55E] font-semibold"
                    >
                      <Copy className="w-3 h-3" /> Copy
                    </button>
                  </div>
                  <input
                    required
                    value={bkashTrx}
                    onChange={(e) => setBkashTrx(e.target.value)}
                    placeholder={`Enter ${walletLabel} TrxID (e.g. TXN8H9K2L)`}
                    className="w-full h-10 px-3 rounded-lg text-sm font-mono bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] text-slate-900 dark:text-white"
                  />
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{t.demoNote}</p>
                </div>
              );
            })()}

            {(paymentMethod === 'sslcommerz' || paymentMethod === 'shurjopay' || paymentMethod === 'aamarpay') && (
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] space-y-2.5">
                <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                  <ShieldCheck className="w-4 h-4 text-[#16A34A]" />
                  <span>
                    Sandbox {paymentMethod === 'sslcommerz' ? 'SSLCommerz' : paymentMethod === 'shurjopay' ? 'ShurjoPay' : 'aamarPay'} Gateway Authorization
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <input
                    value={`•••• •••• •••• ${cardLast4}`}
                    onChange={(e) => setCardLast4(e.target.value.replace(/\D/g, '').slice(-4))}
                    aria-label="Simulated card number"
                    className="h-10 px-3 rounded-lg text-sm font-mono bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] text-slate-900 dark:text-white"
                  />
                  <input
                    defaultValue="08/29"
                    aria-label="Expiry"
                    className="h-10 px-3 rounded-lg text-sm font-mono bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] text-slate-900 dark:text-white"
                  />
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">{t.demoNote}</p>
              </div>
            )}
          </div>
        </div>

        {/* Right: Summary & Coupon */}
        <div className="lg:col-span-5 lg:sticky lg:top-32 p-6 rounded-2xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] space-y-5">
          <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white">
            Order Summary ({items.reduce((s, i) => s + i.quantity, 0)})
          </h2>

          <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-[#1A3E2A] pr-1">
            {items.map((item) => (
              <div
                key={`${item.productId}-${item.variantId ?? 'base'}`}
                className="py-3 flex items-center gap-3"
              >
                <div className="w-14 h-12 rounded-md overflow-hidden bg-slate-100 dark:bg-[#072114] shrink-0">
                  <ProductVisual src={item.primaryImage} alt={item.nameEn} svgKind={item.svgKind} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-medium text-slate-900 dark:text-white line-clamp-1">
                    {lang === 'bn' ? item.nameBn : item.nameEn}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {item.variantLabel && `${item.variantLabel} · `}× {item.quantity}
                  </p>
                </div>
                <span className="font-mono text-[13px] font-semibold tabular-nums text-slate-900 dark:text-white shrink-0">
                  {formatBDT(item.unitPrice * item.quantity, lang)}
                </span>
              </div>
            ))}
          </div>

          {/* Coupon Input */}
          <div className="space-y-2">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Tag className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value)}
                  placeholder={t.couponPlaceholder}
                  className="w-full h-10 pl-9 pr-3 rounded-lg text-sm font-mono uppercase bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] text-slate-900 dark:text-white"
                />
              </div>
              <button
                type="button"
                onClick={handleApplyCoupon}
                className="px-4 h-10 rounded-lg border border-[#16A34A] text-[#16A34A] dark:text-[#22C55E] font-semibold text-sm hover:bg-[#DCFCE7] dark:hover:bg-[#16A34A]/15"
              >
                {t.applyCoupon}
              </button>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-emerald-200/70">
              Try <span className="font-mono font-semibold text-[#16A34A]">WELCOME10</span> (Platform) or <span className="font-mono font-semibold text-[#16A34A]">TECHGEAR5</span> (TechGear Hub BD only)
            </p>
          </div>

          <div className="space-y-2 text-sm border-t border-slate-200 dark:border-[#1A3E2A] pt-4">
            <div className="flex justify-between text-slate-600 dark:text-slate-300">
              <span>{t.subtotal}</span>
              <span className="font-mono tabular-nums">{formatBDT(subtotal, lang)}</span>
            </div>
            {appliedCoupon && (
              <div className="flex justify-between text-[#16A34A] dark:text-[#22C55E] font-medium">
                <span>
                  {t.discount} ({appliedCoupon.code}
                  {appliedCoupon.scope === 'vendor' && appliedCoupon.vendorShopName ? ` · ${appliedCoupon.vendorShopName}` : ''})
                </span>
                <span className="font-mono tabular-nums">-{formatBDT(discountAmount, lang)}</span>
              </div>
            )}
            <div className="flex justify-between text-slate-600 dark:text-slate-300">
              <span>{t.deliveryFee} ({area === 'inside_dhaka' ? t.insideDhaka : t.outsideDhaka})</span>
              <span className="font-mono tabular-nums">
                {deliveryFee === 0 ? 'FREE' : formatBDT(deliveryFee, lang)}
              </span>
            </div>
            {smartDelivery.breakdown.length > 0 && (
              <div className="pl-2 border-l-2 border-emerald-200 dark:border-[#1E4630] space-y-1 text-[11px] text-slate-500 dark:text-emerald-200/75">
                {smartDelivery.breakdown.map((b) => (
                  <div key={b.vendorKey} className="flex justify-between gap-2">
                    <span className="truncate">{b.shopName}</span>
                    <span className={b.freeDeliveryApplied ? 'text-[#16A34A] font-semibold' : 'font-mono tabular-nums'}>
                      {b.freeDeliveryApplied
                        ? b.reason === 'vendor_threshold'
                          ? 'FREE (Seller Rule)'
                          : 'FREE (Platform)'
                        : `${formatBDT(b.deliveryFee, lang)}`}
                    </span>
                  </div>
                ))}
              </div>
            )}
            <div className="flex justify-between font-bold text-lg pt-3 border-t border-slate-200 dark:border-[#1A3E2A] text-slate-900 dark:text-white">
              <span>{t.total}</span>
              <span className="font-mono tabular-nums">{formatBDT(total, lang)}</span>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-lg bg-[#16A34A] hover:bg-[#15803D] dark:bg-[#22C55E] dark:hover:bg-[#16A34A] text-white dark:text-[#05190E] font-semibold text-sm transition-colors disabled:opacity-60"
          >
            {submitting ? 'Placing order...' : `${t.placeOrder} · ${formatBDT(total, lang)}`}
          </button>
        </div>
      </div>
    </form>
  );
}
