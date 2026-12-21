import { useEffect, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Lock,
  MessageSquare,
  Package,
  Plus,
  RefreshCw,
  Rocket,
  Send,
  Settings,
  ShoppingBag,
  Store,
  Tag,
  Truck,
  Wallet,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { formatBDT } from '../shared/i18n.ts';
import type {
  ActiveRoute,
  BoostPricingMatrix,
  BoostZone,
  BrandDTO,
  CategoryDTO,
  CouponDTO,
  Language,
  NotificationLogDTO,
  ProductDTO,
  ProductQuestionDTO,
  SponsoredSlotDTO,
  SubOrderStatus,
  VendorDTO,
  VendorPayoutDTO,
  VendorSubOrderDTO,
} from '../shared/types.ts';

import { ProductFormEditor } from './ProductFormEditor.tsx';

type VendorTab = 'overview' | 'orders' | 'products' | 'qa' | 'boost' | 'coupons' | 'wallet' | 'settings';

interface VendorPanelProps {
  lang: Language;
  initialTab?: VendorTab;
  categories: CategoryDTO[];
  brands: BrandDTO[];
  onStorefrontChanged?: () => Promise<void>;
  onNavigate: (route: ActiveRoute) => void;
  onToast: (msg: string) => void;
}

const SUB_ORDER_STEPS: SubOrderStatus[] = ['pending', 'accepted', 'packed', 'shipped', 'delivered'];
const COURIER_OPTIONS = ['Steadfast', 'Pathao', 'RedX', 'Self-Delivery'] as const;
const BOOST_ZONES: Array<{ id: BoostZone; label: string; desc: string }> = [
  { id: 'hero_banner', label: 'Hero Banner', desc: 'Slides #2–#4 behind DigiShop Official' },
  { id: 'flash_sale', label: 'Flash Sale / Hot Deals', desc: 'Requires ≥15% discount & In Stock' },
  { id: 'featured_product', label: 'Featured / Sponsored', desc: 'Mixed into homepage featured row' },
  { id: 'category_spotlight', label: 'Category Spotlight', desc: 'Pinned banner at top of spotlight' },
];

const STATUS_BADGE: Record<SubOrderStatus, string> = {
  pending: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  accepted: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300',
  packed: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-300',
  shipped: 'bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300',
  delivered: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
  cancelled: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300',
};

export function VendorPanel({
  lang,
  initialTab = 'overview',
  categories,
  brands,
  onStorefrontChanged,
  onNavigate,
  onToast,
}: VendorPanelProps) {
  const [tab, setTab] = useState<VendorTab>(initialTab);
  const [vendor, setVendor] = useState<VendorDTO | null>(null);
  const [wallet, setWallet] = useState({
    grossSales: 0,
    totalCommission: 0,
    totalEarning: 0,
    pendingEscrow: 0,
    totalRefunds: 0,
    boostSpend: 0,
    totalPaidOut: 0,
    netPayable: 0,
  });
  const [subOrders, setSubOrders] = useState<VendorSubOrderDTO[]>([]);
  const [products, setProducts] = useState<ProductDTO[]>([]);
  const [payouts, setPayouts] = useState<VendorPayoutDTO[]>([]);
  const [notifications, setNotifications] = useState<NotificationLogDTO[]>([]);
  const [questions, setQuestions] = useState<ProductQuestionDTO[]>([]);
  const [replyDrafts, setReplyDrafts] = useState<Record<number, string>>({});
  const [boosts, setBoosts] = useState<SponsoredSlotDTO[]>([]);
  const [boostPricing, setBoostPricing] = useState<BoostPricingMatrix>({
    hero_banner: { '3': 1500, '7': 3000, '30': 9000 },
    flash_sale: { '3': 800, '7': 1600, '30': 4800 },
    featured_product: { '3': 500, '7': 1000, '30': 3000 },
    category_spotlight: { '3': 900, '7': 1800, '30': 5400 },
  });
  const [vendorCoupons, setVendorCoupons] = useState<CouponDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [localCategories, setLocalCategories] = useState<CategoryDTO[]>(categories);
  const [localBrands, setLocalBrands] = useState<BrandDTO[]>(brands);
  const [productEditor, setProductEditor] = useState<Partial<ProductDTO> | null>(null);

  // Courier tracking modal when shipping a sub-order
  const [shipTarget, setShipTarget] = useState<VendorSubOrderDTO | null>(null);
  const [courierName, setCourierName] = useState<string>('Steadfast');
  const [trackingCode, setTrackingCode] = useState('');

  // Boost request form
  const [boostForm, setBoostForm] = useState({
    productId: 0,
    zone: 'featured_product' as BoostZone,
    durationDays: 7 as 3 | 7 | 30,
    paymentMethod: 'wallet' as 'wallet' | 'bkash' | 'nagad',
    paymentRef: '',
    bannerTitle: '',
    bannerSubtitle: '',
  });
  const [boostSaving, setBoostSaving] = useState(false);

  // Vendor coupon form
  const [couponForm, setCouponForm] = useState({
    code: '',
    discountPercent: 5,
    minOrderAmount: 1000,
    maxDiscount: 500,
  });

  useEffect(() => {
    setLocalCategories(categories);
  }, [categories]);

  useEffect(() => {
    setLocalBrands(brands);
  }, [brands]);

  // Settings Form
  const [settingsForm, setSettingsForm] = useState({
    shopName: '',
    address: '',
    telegramChatId: '',
    freeDeliveryMinOrder: 2000,
    insideDhakaFee: 60,
    outsideDhakaFee: 120,
    bannerNote: '',
  });

  const loadAll = async () => {
    setLoading(true);
    setError('');
    try {
      const [meRes, ordRes, prodRes, qRes, bRes, cRes] = await Promise.all([
        apiFetch<{
          vendor: VendorDTO;
          wallet: typeof wallet;
          payouts: VendorPayoutDTO[];
          notifications: NotificationLogDTO[];
        }>('/api/vendor/me'),
        apiFetch<{ orders: VendorSubOrderDTO[] }>('/api/vendor/orders'),
        apiFetch<{ products: ProductDTO[] }>('/api/vendor/products'),
        apiFetch<{ questions: ProductQuestionDTO[] }>('/api/vendor/questions').catch(() => ({ questions: [] })),
        apiFetch<{ boosts: SponsoredSlotDTO[]; pricing: BoostPricingMatrix }>('/api/vendor/boosts').catch(() => ({
          boosts: [],
          pricing: boostPricing,
        })),
        apiFetch<{ coupons: CouponDTO[] }>('/api/vendor/coupons').catch(() => ({ coupons: [] })),
      ]);
      setVendor(meRes.vendor);
      setWallet({
        grossSales: meRes.wallet.grossSales ?? 0,
        totalCommission: meRes.wallet.totalCommission ?? 0,
        totalEarning: meRes.wallet.totalEarning ?? 0,
        pendingEscrow: meRes.wallet.pendingEscrow ?? 0,
        totalRefunds: meRes.wallet.totalRefunds ?? 0,
        boostSpend: meRes.wallet.boostSpend ?? 0,
        totalPaidOut: meRes.wallet.totalPaidOut ?? 0,
        netPayable: meRes.wallet.netPayable ?? 0,
      });
      setPayouts(meRes.payouts);
      setNotifications(meRes.notifications);
      setSubOrders(ordRes.orders);
      setProducts(prodRes.products);
      setQuestions(qRes.questions);
      setBoosts(bRes.boosts);
      if (bRes.pricing) setBoostPricing(bRes.pricing);
      setVendorCoupons(cRes.coupons);
      const firstEligible = prodRes.products.find((p) => p.approvalStatus === 'published' && p.stockQty > 0);
      if (firstEligible) {
        setBoostForm((prev) => (prev.productId ? prev : { ...prev, productId: firstEligible.id }));
      }
      setSettingsForm({
        shopName: meRes.vendor.shopName,
        address: meRes.vendor.address,
        telegramChatId: meRes.vendor.telegramChatId || '',
        freeDeliveryMinOrder: meRes.vendor.freeDeliveryMinOrder,
        insideDhakaFee: meRes.vendor.insideDhakaFee,
        outsideDhakaFee: meRes.vendor.outsideDhakaFee,
        bannerNote: meRes.vendor.bannerNote || '',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load vendor dashboard.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleStatusChange = async (
    subOrderId: number,
    status: SubOrderStatus,
    shippingInfo?: { courierName: string; trackingCode: string },
  ) => {
    try {
      const res = await apiFetch<{ order: VendorSubOrderDTO }>(`/api/vendor/orders/${subOrderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status, ...shippingInfo }),
      });
      setSubOrders((prev) => prev.map((o) => (o.id === subOrderId ? res.order : o)));
      onToast(`Sub-order ${res.order.subOrderCode} updated to ${status}`);
      setShipTarget(null);
      setTrackingCode('');
      loadAll();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Status update failed');
    }
  };

  const handleReplyQuestion = async (id: number) => {
    const replyText = (replyDrafts[id] || '').trim();
    if (!replyText) return;
    try {
      await apiFetch(`/api/vendor/questions/${id}/reply`, {
        method: 'PATCH',
        body: JSON.stringify({ replyText }),
      });
      setReplyDrafts((prev) => ({ ...prev, [id]: '' }));
      onToast('Public reply posted!');
      loadAll();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Reply blocked or failed');
    }
  };

  const handleSubmitBoost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!boostForm.productId) {
      onToast('Select a published, in-stock product first.');
      return;
    }
    setBoostSaving(true);
    try {
      await apiFetch('/api/vendor/boosts', {
        method: 'POST',
        body: JSON.stringify(boostForm),
      });
      onToast('Sponsored placement request submitted for Admin approval!');
      setBoostForm((prev) => ({ ...prev, paymentRef: '', bannerTitle: '', bannerSubtitle: '' }));
      loadAll();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Boost submission failed');
    } finally {
      setBoostSaving(false);
    }
  };

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!couponForm.code.trim()) return;
    try {
      await apiFetch('/api/vendor/coupons', {
        method: 'POST',
        body: JSON.stringify(couponForm),
      });
      onToast(`Vendor coupon ${couponForm.code.toUpperCase()} created!`);
      setCouponForm({ code: '', discountPercent: 5, minOrderAmount: 1000, maxDiscount: 500 });
      loadAll();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not create coupon');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/vendor/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          ...settingsForm,
          freeDeliveryMinOrder: Number(settingsForm.freeDeliveryMinOrder),
          insideDhakaFee: Number(settingsForm.insideDhakaFee),
          outsideDhakaFee: Number(settingsForm.outsideDhakaFee),
        }),
      });
      onToast('Shop & delivery settings saved!');
      loadAll();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not save settings');
    }
  };

  if (loading && !vendor) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-16 text-center text-slate-500 dark:text-emerald-200/70">
        Loading Vendor Desk...
      </div>
    );
  }

  if (error && !vendor) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <p className="text-red-600 dark:text-red-400 font-medium">{error}</p>
        <button
          type="button"
          onClick={() => onNavigate({ view: 'become_vendor' })}
          className="px-5 py-2.5 rounded-lg bg-[#16A34A] text-white text-sm font-semibold"
        >
          Apply as a Vendor
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Header */}
      <div className="bg-[#05190E] border border-[#1A3E2A] rounded-2xl p-6 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-xl bg-[#163E28] text-[#22C55E] flex items-center justify-center shrink-0">
            <Store className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-display text-xl sm:text-2xl font-bold">{vendor?.shopName}</h1>
              <span className="px-2 py-0.5 rounded text-[11px] font-semibold uppercase bg-[#16A34A]/25 text-[#22C55E] border border-[#22C55E]/30">
                {vendor?.status}
              </span>
            </div>
            <p className="text-xs text-emerald-100/75 mt-0.5">
              Commission: {vendor?.commissionPercent}% · Free Delivery ≥ ৳{vendor?.freeDeliveryMinOrder.toLocaleString()} · Telegram: {vendor?.telegramChatId || 'Not linked'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadAll}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0D2B1B] border border-[#245339] text-xs font-semibold hover:border-[#22C55E]"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
          <button
            type="button"
            onClick={() => vendor && onNavigate({ view: 'seller', slug: vendor.slug })}
            className="px-3.5 py-2 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-xs font-semibold"
          >
            View Public Shop
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-[#1E4630] pb-3">
        {[
          { id: 'overview', label: 'Overview', icon: Store },
          { id: 'orders', label: `Sub-Orders (${subOrders.length})`, icon: ShoppingBag },
          { id: 'products', label: `Products (${products.length})`, icon: Package },
          { id: 'qa', label: `Q&A (${questions.filter((q) => q.status === 'open').length})`, icon: MessageSquare },
          { id: 'boost', label: 'Promote / Boost', icon: Rocket },
          { id: 'coupons', label: `Coupons (${vendorCoupons.length})`, icon: Tag },
          { id: 'wallet', label: 'Escrow Wallet', icon: Wallet },
          { id: 'settings', label: 'Settings', icon: Settings },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as VendorTab)}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors ${
              tab === t.id
                ? 'bg-[#16A34A] text-white'
                : 'bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630] text-slate-700 dark:text-emerald-100 hover:border-[#16A34A]'
            }`}
          >
            <t.icon className="w-4 h-4" />
            {t.label}
          </button>
        ))}
      </div>

      {/* OVERVIEW */}
      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Cleared Net Payable (Delivered)', value: formatBDT(wallet.netPayable, lang), note: `After ${vendor?.commissionPercent ?? 0}% comm, refunds & boosts`, icon: Wallet },
              { label: 'Pending Escrow (In Transit)', value: formatBDT(wallet.pendingEscrow, lang), note: 'Credited once marked DELIVERED', icon: Lock },
              { label: 'Gross Sales (All Active)', value: formatBDT(wallet.grossSales, lang), note: `Commission: ${formatBDT(wallet.totalCommission, lang)}`, icon: ShoppingBag },
              { label: 'Total Paid Out', value: formatBDT(wallet.totalPaidOut, lang), note: `Refunds: ${formatBDT(wallet.totalRefunds, lang)}`, icon: CheckCircle2 },
            ].map((kpi) => (
              <div key={kpi.label} className="bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630] rounded-xl p-5">
                <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-emerald-200/70">
                  <span>{kpi.label}</span>
                  <kpi.icon className="w-4 h-4 text-[#16A34A]" />
                </div>
                <p className="font-mono font-bold text-2xl text-slate-900 dark:text-white mt-2 tabular-nums">
                  {kpi.value}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-emerald-200/60 mt-1">{kpi.note}</p>
              </div>
            ))}
          </div>

          <div className="bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630] rounded-xl p-5">
            <h2 className="font-display font-bold text-base text-slate-900 dark:text-white flex items-center gap-2 mb-3">
              <Bell className="w-4 h-4 text-[#16A34A]" /> Recent Telegram Order Alerts
            </h2>
            {notifications.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-emerald-200/70">No Telegram notifications yet.</p>
            ) : (
              <div className="space-y-2.5">
                {notifications.slice(0, 5).map((n) => (
                  <div key={n.id} className="p-3 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630] text-xs">
                    <div className="flex items-center justify-between font-mono text-[11px] text-slate-500 dark:text-emerald-300/80 mb-1">
                      <span>{n.subOrderCode} · Chat ID: {n.recipientChatId}</span>
                      <span className="uppercase font-semibold text-[#16A34A]">{n.deliveryMode} ({n.status})</span>
                    </div>
                    <pre className="whitespace-pre-wrap font-sans text-slate-700 dark:text-emerald-100/90 leading-snug">
                      {n.payloadText}
                    </pre>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB-ORDERS */}
      {tab === 'orders' && (
        <div className="space-y-4">
          {subOrders.length === 0 ? (
            <div className="p-12 text-center bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630] rounded-xl text-sm text-slate-500">
              No sub-orders yet.
            </div>
          ) : (
            subOrders.map((o) => {
              const currentIdx = SUB_ORDER_STEPS.indexOf(o.status);
              const nextStep = currentIdx >= 0 && currentIdx < SUB_ORDER_STEPS.length - 1 ? SUB_ORDER_STEPS[currentIdx + 1] : null;
              return (
                <div key={o.id} className="bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630] rounded-xl p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-slate-900 dark:text-white">{o.subOrderCode}</span>
                        <span className={`px-2 py-0.5 rounded text-[11px] font-semibold uppercase ${STATUS_BADGE[o.status]}`}>
                          {o.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-emerald-200/70 mt-1">
                        Customer: <strong className="text-slate-800 dark:text-white">{o.customerName}</strong> · {o.customerPhone} · {o.shippingAddress}, {o.district}
                      </p>
                      {(o.courierName || o.trackingCode) && (
                        <p className="text-xs font-mono text-[#16A34A] dark:text-[#22C55E] mt-1 flex items-center gap-1">
                          <Truck className="w-3.5 h-3.5" /> {o.courierName} · {o.trackingCode}
                        </p>
                      )}
                    </div>
                    <div className="text-right font-mono text-xs tabular-nums">
                      <p className="text-slate-600 dark:text-emerald-200/80">Subtotal: {formatBDT(o.subtotal, lang)}</p>
                      <p className="text-amber-600 dark:text-amber-400">Commission ({o.commissionPercent}%): -{formatBDT(o.commissionAmount, lang)}</p>
                      <p className="font-bold text-[#16A34A] text-sm">
                        Net Earning: {formatBDT(o.vendorEarning, lang)} {o.walletCredited ? '(Cleared)' : '(Escrow)'}
                      </p>
                    </div>
                  </div>

                  <div className="divide-y divide-slate-100 dark:divide-[#1E4630] text-xs">
                    {(o.itemsJson ?? []).map((it, idx) => (
                      <div key={idx} className="py-2 flex justify-between">
                        <span className="text-slate-700 dark:text-emerald-100">
                          {it.quantity}× {it.nameEn} {it.variantLabel && `(${it.variantLabel})`}
                        </span>
                        <span className="font-mono tabular-nums text-slate-900 dark:text-white">
                          {formatBDT(it.lineTotal, lang)}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-[#1E4630]">
                    <div className="flex flex-wrap gap-1.5">
                      {SUB_ORDER_STEPS.map((st, idx) => (
                        <span
                          key={st}
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                            idx <= currentIdx && o.status !== 'cancelled'
                              ? 'bg-[#16A34A] text-white'
                              : 'bg-slate-100 dark:bg-[#072114] text-slate-400'
                          }`}
                        >
                          {st}
                        </span>
                      ))}
                    </div>
                    <div className="flex items-center gap-2">
                      {nextStep && (
                        <button
                          type="button"
                          onClick={() => {
                            if (nextStep === 'shipped') {
                              setShipTarget(o);
                              setCourierName(o.courierName || 'Steadfast');
                              setTrackingCode(o.trackingCode || '');
                            } else {
                              handleStatusChange(o.id, nextStep);
                            }
                          }}
                          className="px-3.5 py-1.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-semibold capitalize"
                        >
                          {nextStep === 'shipped' ? 'Ship with Courier' : `Mark ${nextStep}`}
                        </button>
                      )}
                      {o.status !== 'delivered' && o.status !== 'cancelled' && (
                        <button
                          type="button"
                          onClick={() => handleStatusChange(o.id, 'cancelled')}
                          className="px-3 py-1.5 rounded-lg border border-red-300 dark:border-red-800 text-red-600 dark:text-red-400 text-xs font-semibold"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* MY PRODUCTS */}
      {tab === 'products' && (
        <div className="space-y-5">
          {productEditor ? (
            <ProductFormEditor
              mode="vendor"
              layout="inline"
              initialProduct={productEditor}
              categories={localCategories}
              brands={localBrands}
              onCategoryCreated={(cat) => {
                setLocalCategories((prev) => [...prev, cat]);
                void onStorefrontChanged?.();
              }}
              onBrandCreated={(brand) => {
                setLocalBrands((prev) => [...prev, brand]);
                void onStorefrontChanged?.();
              }}
              onSaved={async (_product, isNew) => {
                onToast(isNew ? 'Product submitted!' : 'Product updated!');
                setProductEditor(null);
                await loadAll();
                await onStorefrontChanged?.();
              }}
              onCancel={() => setProductEditor(null)}
              onToast={onToast}
            />
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                    My Shop Products ({products.length})
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-emerald-200/70">
                    Manage pricing, media galleries, specifications, variants, and approval status.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setProductEditor({ approvalStatus: 'pending_approval' })}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-bold shadow-sm"
                >
                  <Plus className="w-4 h-4" /> Add New Product
                </button>
              </div>

              <div className="bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630] rounded-2xl overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-[#072114] text-slate-500 dark:text-emerald-200/70 uppercase">
                    <tr>
                      <th className="py-3 px-4">Product</th>
                      <th className="py-3 px-3">SKU / Model</th>
                      <th className="py-3 px-3">Price</th>
                      <th className="py-3 px-3">Stock</th>
                      <th className="py-3 px-3">Status</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-[#1E4630]">
                    {products.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-slate-500">
                          No products listed yet. Click &ldquo;Add New Product&rdquo; to publish your first gadget.
                        </td>
                      </tr>
                    ) : (
                      products.map((p) => (
                        <tr key={p.id} className="hover:bg-slate-50/70 dark:hover:bg-[#072114]/50">
                          <td className="py-3 px-4 max-w-[280px]">
                            <div className="flex items-center gap-3">
                              {p.primaryImage ? (
                                <img
                                  src={p.primaryImage}
                                  alt={p.nameEn}
                                  className="w-10 h-10 rounded-lg object-cover border border-slate-200 dark:border-[#1E4630] shrink-0"
                                />
                              ) : (
                                <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-[#163E28] flex items-center justify-center text-[#16A34A] shrink-0">
                                  <Package className="w-4 h-4" />
                                </div>
                              )}
                              <div className="min-w-0">
                                <p className="font-semibold text-slate-900 dark:text-white truncate">{p.nameEn}</p>
                                <p className="text-[11px] text-slate-500 truncate">
                                  {p.categoryNameEn || 'Category'} {p.brandName ? `· ${p.brandName}` : ''}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3 font-mono text-slate-500">
                            <div>{p.sku}</div>
                            {p.modelName && <div className="text-[10px] text-slate-400">{p.modelName}</div>}
                          </td>
                          <td className="py-3 px-3 font-mono tabular-nums">
                            <span className="font-semibold text-slate-900 dark:text-white">
                              {formatBDT(p.salePrice ?? p.regularPrice, lang)}
                            </span>
                            {p.salePrice && (
                              <span className="block text-[10px] text-slate-400 line-through">
                                {formatBDT(p.regularPrice, lang)}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 font-mono tabular-nums">
                            <span className={p.stockQty === 0 ? 'text-red-500 font-bold' : ''}>{p.stockQty}</span>
                          </td>
                          <td className="py-3 px-3">
                            <span
                              className={`px-2 py-0.5 rounded uppercase text-[10px] font-bold ${
                                p.approvalStatus === 'published'
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                                  : p.approvalStatus === 'pending_approval'
                                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                                    : p.approvalStatus === 'out_of_stock'
                                      ? 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                                      : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                              }`}
                            >
                              {p.approvalStatus.replace('_', ' ')}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => setProductEditor(p)}
                              className="px-3 py-1 rounded-md bg-[#DCFCE7] dark:bg-[#163E28] text-[#15803D] dark:text-[#22C55E] font-semibold hover:opacity-90"
                            >
                              Edit
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* Q&A INBOX */}
      {tab === 'qa' && (
        <div className="space-y-4">
          <div className="rounded-xl bg-emerald-50/70 dark:bg-[#072114] border border-emerald-200 dark:border-[#1E4630] p-3.5 text-xs text-slate-700 dark:text-emerald-100/85 flex items-center gap-2">
            <Lock className="w-4 h-4 text-[#16A34A] shrink-0" />
            Privacy filter active: never share phone numbers, WhatsApp, or emails in Q&A replies.
          </div>
          {questions.length === 0 ? (
            <div className="p-10 text-center bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630] rounded-xl text-sm text-slate-500">
              No customer questions yet.
            </div>
          ) : (
            questions.map((q) => (
              <div key={q.id} className="bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630] rounded-xl p-5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {q.customerName} on <span className="text-[#16A34A]">{q.productNameEn}</span>
                  </span>
                  <span className={`uppercase font-bold ${q.status === 'answered' ? 'text-[#16A34A]' : 'text-amber-600'}`}>
                    {q.status}
                  </span>
                </div>
                <p className="text-sm text-slate-700 dark:text-slate-200">{q.questionText}</p>
                {q.replyText && (
                  <p className="text-xs p-2.5 rounded-lg bg-[#DCFCE7]/50 dark:bg-[#16A34A]/15 text-slate-800 dark:text-emerald-100">
                    Your reply: {q.replyText}
                  </p>
                )}
                <div className="flex gap-2">
                  <input
                    value={replyDrafts[q.id] ?? ''}
                    onChange={(e) => setReplyDrafts((prev) => ({ ...prev, [q.id]: e.target.value }))}
                    placeholder="Write a helpful public answer (no contact info)..."
                    className="flex-1 h-9 px-3 rounded-lg text-xs bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630]"
                  />
                  <button
                    type="button"
                    onClick={() => handleReplyQuestion(q.id)}
                    className="px-3.5 h-9 rounded-lg bg-[#16A34A] text-white text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <Send className="w-3.5 h-3.5" /> Reply
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* PROMOTE / BOOST SLOTS */}
      {tab === 'boost' && (() => {
        const eligibleProducts = products.filter((p) => p.approvalStatus === 'published' && p.stockQty > 0);
        const durKey = String(boostForm.durationDays) as '3' | '7' | '30';
        const estimatedFee = boostPricing[boostForm.zone]?.[durKey] ?? 0;
        return (
          <div className="space-y-6">
            <form onSubmit={handleSubmitBoost} className="bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630] rounded-2xl p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white flex items-center gap-2">
                    <Rocket className="w-5 h-5 text-[#16A34A]" /> Book Sponsored Placement / Boost Slot
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-emerald-200/70">
                    Cleared Wallet Balance: <strong className="font-mono text-[#16A34A]">{formatBDT(wallet.netPayable, lang)}</strong>
                  </p>
                </div>
                <span className="px-3 py-1.5 rounded-lg bg-[#DCFCE7] dark:bg-[#163E28] font-mono font-bold text-sm text-[#15803D] dark:text-[#22C55E] tabular-nums">
                  Flat Fee: {formatBDT(estimatedFee, lang)}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <label className="block font-medium text-slate-700 dark:text-emerald-100">
                  Product (Published & In Stock only)
                  <select
                    required
                    value={boostForm.productId || ''}
                    onChange={(e) => setBoostForm({ ...boostForm, productId: Number(e.target.value) })}
                    className="mt-1 w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630] text-sm"
                  >
                    <option value="">Select product...</option>
                    {eligibleProducts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nameEn} (৳{p.salePrice ?? p.regularPrice} · Stock {p.stockQty})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block font-medium text-slate-700 dark:text-emerald-100">
                  Duration
                  <select
                    value={boostForm.durationDays}
                    onChange={(e) => setBoostForm({ ...boostForm, durationDays: Number(e.target.value) as 3 | 7 | 30 })}
                    className="mt-1 w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630] text-sm"
                  >
                    <option value={3}>3 Days ({formatBDT(boostPricing[boostForm.zone]['3'], lang)})</option>
                    <option value={7}>7 Days ({formatBDT(boostPricing[boostForm.zone]['7'], lang)})</option>
                    <option value={30}>30 Days ({formatBDT(boostPricing[boostForm.zone]['30'], lang)})</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {BOOST_ZONES.map((z) => (
                  <button
                    key={z.id}
                    type="button"
                    onClick={() => setBoostForm({ ...boostForm, zone: z.id })}
                    className={`p-3 rounded-xl border text-left transition-colors ${
                      boostForm.zone === z.id
                        ? 'border-[#16A34A] bg-[#DCFCE7]/50 dark:bg-[#163E28]'
                        : 'border-slate-200 dark:border-[#1E4630] bg-slate-50 dark:bg-[#072114]'
                    }`}
                  >
                    <p className="text-xs font-bold text-slate-900 dark:text-white">{z.label}</p>
                    <p className="text-[10px] text-slate-500 dark:text-emerald-200/70 mt-0.5">{z.desc}</p>
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <label className="block font-medium text-slate-700 dark:text-emerald-100">
                  Payment Method
                  <select
                    value={boostForm.paymentMethod}
                    onChange={(e) => setBoostForm({ ...boostForm, paymentMethod: e.target.value as 'wallet' | 'bkash' | 'nagad' })}
                    className="mt-1 w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630] text-sm"
                  >
                    <option value="wallet">Wallet Balance ({formatBDT(wallet.netPayable, lang)})</option>
                    <option value="bkash">bKash TrxID</option>
                    <option value="nagad">Nagad TrxID</option>
                  </select>
                </label>

                {boostForm.paymentMethod !== 'wallet' && (
                  <label className="block font-medium text-slate-700 dark:text-emerald-100">
                    {boostForm.paymentMethod.toUpperCase()} TrxID
                    <input
                      required
                      value={boostForm.paymentRef}
                      onChange={(e) => setBoostForm({ ...boostForm, paymentRef: e.target.value })}
                      placeholder="e.g. TXN8H9K2L"
                      className="mt-1 w-full h-10 px-3 rounded-lg font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630] text-sm"
                    />
                  </label>
                )}

                <label className="block font-medium text-slate-700 dark:text-emerald-100">
                  Headline / Banner Title (optional)
                  <input
                    value={boostForm.bannerTitle}
                    onChange={(e) => setBoostForm({ ...boostForm, bannerTitle: e.target.value })}
                    placeholder="Weekend Flash Deal"
                    className="mt-1 w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630] text-sm"
                  />
                </label>
              </div>

              <button
                type="submit"
                disabled={boostSaving}
                className="px-5 py-2.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-sm font-semibold disabled:opacity-60"
              >
                {boostSaving ? 'Submitting...' : `Request Boost · ${formatBDT(estimatedFee, lang)}`}
              </button>
            </form>

            <div className="bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630] rounded-2xl overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-[#072114] text-slate-500 uppercase">
                  <tr>
                    <th className="py-3 px-4">Product</th>
                    <th className="py-3 px-3">Zone</th>
                    <th className="py-3 px-3">Dates</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-3 text-right">Fee</th>
                    <th className="py-3 px-3 text-right">Views</th>
                    <th className="py-3 px-4 text-right">Orders</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#1E4630]">
                  {boosts.length === 0 ? (
                    <tr><td colSpan={7} className="py-8 text-center text-slate-500">No boost campaigns yet.</td></tr>
                  ) : (
                    boosts.map((b) => (
                      <tr key={b.id}>
                        <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white">{b.productNameEn}</td>
                        <td className="py-3 px-3 font-mono text-[11px]">{b.zone.replace('_', ' ')}</td>
                        <td className="py-3 px-3 text-slate-500">
                          {b.startDate ? `${new Date(b.startDate).toLocaleDateString()} – ${b.endDate ? new Date(b.endDate).toLocaleDateString() : ''}` : `${b.durationDays} days (pending)`}
                        </td>
                        <td className="py-3 px-3">
                          <span className={`px-2 py-0.5 rounded uppercase text-[10px] font-bold ${
                            b.status === 'active' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300' :
                            b.status === 'pending' ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300' :
                            'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                          }`}>{b.status}</span>
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums">{formatBDT(b.feeAmount, lang)}</td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums">{b.viewsCount}</td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-[#16A34A] tabular-nums">{b.attributedOrders}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        );
      })()}

      {/* VENDOR COUPONS */}
      {tab === 'coupons' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form onSubmit={handleCreateCoupon} className="lg:col-span-5 bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630] rounded-2xl p-5 space-y-3 text-xs">
            <h2 className="font-display font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
              <Tag className="w-4 h-4 text-[#16A34A]" /> Create Shop-Only Coupon
            </h2>
            <p className="text-slate-500">Valid strictly on items sold by {vendor?.shopName}.</p>
            <input
              required
              value={couponForm.code}
              onChange={(e) => setCouponForm({ ...couponForm, code: e.target.value.toUpperCase() })}
              placeholder="Code (e.g. MYSHOP10)"
              className="w-full h-10 px-3 rounded-lg font-mono uppercase bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630] text-sm"
            />
            <div className="grid grid-cols-3 gap-2">
              <label className="block">
                Discount %
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={couponForm.discountPercent}
                  onChange={(e) => setCouponForm({ ...couponForm, discountPercent: Number(e.target.value) })}
                  className="mt-1 w-full h-9 px-2 rounded-lg font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630]"
                />
              </label>
              <label className="block">
                Min Spend (৳)
                <input
                  type="number"
                  min={0}
                  value={couponForm.minOrderAmount}
                  onChange={(e) => setCouponForm({ ...couponForm, minOrderAmount: Number(e.target.value) })}
                  className="mt-1 w-full h-9 px-2 rounded-lg font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630]"
                />
              </label>
              <label className="block">
                Max Cap (৳)
                <input
                  type="number"
                  min={0}
                  value={couponForm.maxDiscount}
                  onChange={(e) => setCouponForm({ ...couponForm, maxDiscount: Number(e.target.value) })}
                  className="mt-1 w-full h-9 px-2 rounded-lg font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630]"
                />
              </label>
            </div>
            <button type="submit" className="w-full py-2.5 rounded-lg bg-[#16A34A] text-white font-semibold text-sm">
              Create Vendor Coupon
            </button>
          </form>

          <div className="lg:col-span-7 bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630] rounded-2xl divide-y divide-slate-100 dark:divide-[#1E4630]">
            {vendorCoupons.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">No vendor coupons yet.</p>
            ) : (
              vendorCoupons.map((c) => (
                <div key={c.id} className="p-4 flex items-center justify-between gap-3 text-sm">
                  <div>
                    <p className="font-mono font-bold text-[#16A34A]">{c.code}</p>
                    <p className="text-xs text-slate-500">{c.descriptionEn}</p>
                  </div>
                  <div className="text-right text-xs font-mono tabular-nums">
                    <p className="font-bold text-slate-900 dark:text-white">{c.discountPercent}% OFF</p>
                    <p className="text-slate-500">Min ৳{c.minOrderAmount}</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* WALLET */}
      {tab === 'wallet' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="p-4 rounded-xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630]">
              <p className="text-slate-500">Cleared Balance</p>
              <p className="font-mono font-bold text-lg text-[#16A34A] tabular-nums mt-1">{formatBDT(wallet.netPayable, lang)}</p>
            </div>
            <div className="p-4 rounded-xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630]">
              <p className="text-slate-500">Pending Escrow</p>
              <p className="font-mono font-bold text-lg text-amber-600 tabular-nums mt-1">{formatBDT(wallet.pendingEscrow, lang)}</p>
            </div>
            <div className="p-4 rounded-xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630]">
              <p className="text-slate-500">Approved Refunds</p>
              <p className="font-mono font-bold text-lg text-red-500 tabular-nums mt-1">-{formatBDT(wallet.totalRefunds, lang)}</p>
            </div>
            <div className="p-4 rounded-xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630]">
              <p className="text-slate-500">Boost Wallet Spend</p>
              <p className="font-mono font-bold text-lg text-slate-800 dark:text-white tabular-nums mt-1">-{formatBDT(wallet.boostSpend, lang)}</p>
            </div>
          </div>

          <div className="bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630] rounded-xl overflow-hidden">
            <div className="p-5 border-b border-slate-100 dark:border-[#1E4630] flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display font-bold text-base text-slate-900 dark:text-white">
                Payout & Settlement History
              </h2>
              <span className="font-mono text-sm font-bold text-[#16A34A] tabular-nums">
                Cleared Available: {formatBDT(wallet.netPayable, lang)}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-[#072114] text-slate-500 uppercase">
                  <tr>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Method</th>
                    <th className="py-3 px-4">Reference</th>
                    <th className="py-3 px-4">Note</th>
                    <th className="py-3 px-4 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#1E4630]">
                  {payouts.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-500">No payouts recorded yet.</td>
                    </tr>
                  ) : (
                    payouts.map((po) => (
                      <tr key={po.id}>
                        <td className="py-3 px-4 text-slate-600 dark:text-emerald-200/80">{new Date(po.createdAt).toLocaleDateString()}</td>
                        <td className="py-3 px-4 uppercase font-semibold">{po.method}</td>
                        <td className="py-3 px-4 font-mono">{po.reference}</td>
                        <td className="py-3 px-4 text-slate-500">{po.note || 'Marketplace payout'}</td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-[#16A34A] tabular-nums">{formatBDT(po.amount, lang)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SETTINGS */}
      {tab === 'settings' && (
        <form onSubmit={handleSaveSettings} className="max-w-2xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630] rounded-xl p-6 space-y-4">
          <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white">
            Free Delivery Rule & Telegram Notifications
          </h2>
          <label className="block text-xs font-medium text-slate-700 dark:text-emerald-100/85">
            Shop Name
            <input
              value={settingsForm.shopName}
              onChange={(e) => setSettingsForm({ ...settingsForm, shopName: e.target.value })}
              className="mt-1 w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-[#245339] bg-white dark:bg-[#072114] text-sm"
            />
          </label>
          <label className="block text-xs font-medium text-slate-700 dark:text-emerald-100/85">
            Telegram Chat ID (for instant order alerts)
            <input
              value={settingsForm.telegramChatId}
              onChange={(e) => setSettingsForm({ ...settingsForm, telegramChatId: e.target.value })}
              placeholder="e.g. 5849201142"
              className="mt-1 w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-[#245339] bg-white dark:bg-[#072114] text-sm font-mono"
            />
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="block text-xs font-medium text-slate-700 dark:text-emerald-100/85">
              Free Delivery Min (৳)
              <input
                type="number"
                value={settingsForm.freeDeliveryMinOrder}
                onChange={(e) => setSettingsForm({ ...settingsForm, freeDeliveryMinOrder: Number(e.target.value) })}
                className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#245339] bg-white dark:bg-[#072114] text-sm font-mono"
              />
            </label>
            <label className="block text-xs font-medium text-slate-700 dark:text-emerald-100/85">
              Inside Dhaka Fee (৳)
              <input
                type="number"
                value={settingsForm.insideDhakaFee}
                onChange={(e) => setSettingsForm({ ...settingsForm, insideDhakaFee: Number(e.target.value) })}
                className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#245339] bg-white dark:bg-[#072114] text-sm font-mono"
              />
            </label>
            <label className="block text-xs font-medium text-slate-700 dark:text-emerald-100/85">
              Outside Dhaka Fee (৳)
              <input
                type="number"
                value={settingsForm.outsideDhakaFee}
                onChange={(e) => setSettingsForm({ ...settingsForm, outsideDhakaFee: Number(e.target.value) })}
                className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#245339] bg-white dark:bg-[#072114] text-sm font-mono"
              />
            </label>
          </div>
          <label className="block text-xs font-medium text-slate-700 dark:text-emerald-100/85">
            Shop Address
            <input
              value={settingsForm.address}
              onChange={(e) => setSettingsForm({ ...settingsForm, address: e.target.value })}
              className="mt-1 w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-[#245339] bg-white dark:bg-[#072114] text-sm"
            />
          </label>
          <label className="block text-xs font-medium text-slate-700 dark:text-emerald-100/85">
            Shop Banner Note
            <textarea
              rows={2}
              value={settingsForm.bannerNote}
              onChange={(e) => setSettingsForm({ ...settingsForm, bannerNote: e.target.value })}
              className="mt-1 w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-[#245339] bg-white dark:bg-[#072114] text-sm"
            />
          </label>
          <button
            type="submit"
            className="px-6 py-2.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-sm font-semibold"
          >
            Save Vendor Settings
          </button>
        </form>
      )}

      {shipTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/55" onClick={() => setShipTarget(null)} />
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!trackingCode.trim()) return;
              handleStatusChange(shipTarget.id, 'shipped', {
                courierName,
                trackingCode: trackingCode.trim(),
              });
            }}
            className="relative w-full max-w-md bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630] rounded-2xl p-6 space-y-4 shadow-2xl"
          >
            <button type="button" onClick={() => setShipTarget(null)} className="absolute top-4 right-4 text-slate-400">
              <X className="w-5 h-5" />
            </button>
            <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white flex items-center gap-2">
              <Truck className="w-5 h-5 text-[#16A34A]" /> Ship Sub-Order
            </h3>
            <p className="text-xs text-slate-500">
              {shipTarget.subOrderCode} · Courier name & tracking code are shown immediately in the customer Order Tracker.
            </p>
            <label className="block text-xs font-medium text-slate-700 dark:text-emerald-100">
              Courier Name *
              <select
                value={courierName}
                onChange={(e) => setCourierName(e.target.value)}
                className="mt-1 w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630] text-sm"
              >
                {COURIER_OPTIONS.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-medium text-slate-700 dark:text-emerald-100">
              Tracking Code *
              <input
                required
                value={trackingCode}
                onChange={(e) => setTrackingCode(e.target.value)}
                placeholder="e.g. STD-DG-204109"
                className="mt-1 w-full h-10 px-3 rounded-lg font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630] text-sm"
              />
            </label>
            <button type="submit" className="w-full py-2.5 rounded-lg bg-[#16A34A] text-white text-sm font-semibold">
              Confirm Handover & Mark Shipped
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
