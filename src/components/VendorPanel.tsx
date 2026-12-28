import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BadgeCheck,
  Bell,
  Bot,
  CheckCircle2,
  ExternalLink,
  FileText,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Package,
  Plus,
  Printer,
  RefreshCw,
  Rocket,
  Search,
  Send,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Store,
  Sun,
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
  PromoSettings,
  SponsoredSlotDTO,
  SubOrderStatus,
  UserDTO,
  VendorDTO,
  VendorPayoutDTO,
  VendorSubOrderDTO,
} from '../shared/types.ts';
import { BrandLogo } from './BrandLogo.tsx';
import { ProductFormEditor } from './ProductFormEditor.tsx';
import { VendorOverviewView } from './vendor/VendorOverviewView.tsx';
import { AdminShippingLabelModal, type ShippingLabelOrder } from './admin/AdminShippingLabelModal.tsx';

type IncomingVendorTab =
  | 'overview'
  | 'orders'
  | 'products'
  | 'qa'
  | 'coupons'
  | 'qa_coupons'
  | 'boost'
  | 'wallet'
  | 'delivery_telegram'
  | 'settings';

type SellerDeskTab =
  | 'overview'
  | 'orders'
  | 'products'
  | 'wallet'
  | 'boost'
  | 'delivery_telegram'
  | 'qa_coupons'
  | 'settings';

interface VendorPanelProps {
  lang: Language;
  darkMode: boolean;
  user: UserDTO;
  initialTab?: IncomingVendorTab;
  categories: CategoryDTO[];
  brands: BrandDTO[];
  promo?: PromoSettings;
  onToggleLang: () => void;
  onToggleDark: () => void;
  onLogout: () => Promise<void> | void;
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

function normalizeInitialTab(initialTab?: IncomingVendorTab): {
  tab: SellerDeskTab;
  qaSub: 'qa' | 'coupons';
} {
  if (initialTab === 'qa') return { tab: 'qa_coupons', qaSub: 'qa' };
  if (initialTab === 'coupons') return { tab: 'qa_coupons', qaSub: 'coupons' };
  if (
    initialTab === 'orders' ||
    initialTab === 'products' ||
    initialTab === 'wallet' ||
    initialTab === 'boost' ||
    initialTab === 'delivery_telegram' ||
    initialTab === 'qa_coupons' ||
    initialTab === 'settings'
  ) {
    return { tab: initialTab, qaSub: 'qa' };
  }
  return { tab: 'overview', qaSub: 'qa' };
}

export function VendorPanel({
  lang,
  darkMode,
  user,
  initialTab = 'overview',
  categories,
  brands,
  promo,
  onToggleLang,
  onToggleDark,
  onLogout,
  onStorefrontChanged,
  onNavigate,
  onToast,
}: VendorPanelProps) {
  const normalized = normalizeInitialTab(initialTab);
  const [tab, setTab] = useState<SellerDeskTab>(normalized.tab);
  const [qaCouponSub, setQaCouponSub] = useState<'qa' | 'coupons'>(normalized.qaSub);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [bellOpen, setBellOpen] = useState(false);
  const bellRef = useRef<HTMLDivElement>(null);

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
  const [grossRevenueTrendPct, setGrossRevenueTrendPct] = useState<number | null>(null);
  const [totalAlertsSent, setTotalAlertsSent] = useState(0);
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
  const [selectedSubIds, setSelectedSubIds] = useState<number[]>([]);
  const [bulkSubStatus, setBulkSubStatus] = useState<SubOrderStatus>('accepted');
  const [labelOrders, setLabelOrders] = useState<ShippingLabelOrder[] | null>(null);
  const [error, setError] = useState('');
  const [localCategories, setLocalCategories] = useState<CategoryDTO[]>(categories);
  const [localBrands, setLocalBrands] = useState<BrandDTO[]>(brands);
  const [productEditor, setProductEditor] = useState<Partial<ProductDTO> | null>(null);
  const [productSearch, setProductSearch] = useState('');
  const [productCategoryFilter, setProductCategoryFilter] = useState('all');
  const [productStatusFilter, setProductStatusFilter] = useState('all');
  const [productPage, setProductPage] = useState(1);
  const [productPageSize, setProductPageSize] = useState(10);

  // Order management, courier shipping & printable invoice state
  const [acceptingOrderId, setAcceptingOrderId] = useState<number | null>(null);
  const [manageOrder, setManageOrder] = useState<VendorSubOrderDTO | null>(null);
  const [manageCourierMode, setManageCourierMode] = useState(false);
  const [manageCourierName, setManageCourierName] = useState<string>('Steadfast');
  const [manageTrackingCode, setManageTrackingCode] = useState('');
  const [shipTarget, setShipTarget] = useState<VendorSubOrderDTO | null>(null);
  const [courierName, setCourierName] = useState<string>('Steadfast');
  const [trackingCode, setTrackingCode] = useState('');
  const [invoiceOrder, setInvoiceOrder] = useState<VendorSubOrderDTO | null>(null);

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

  // Settings form (shared payload between Delivery & Telegram and Shop Settings)
  const [settingsForm, setSettingsForm] = useState({
    shopName: '',
    address: '',
    telegramChatId: '',
    freeDeliveryMinOrder: 2000,
    insideDhakaFee: 60,
    outsideDhakaFee: 120,
    bannerNote: '',
    logoUrl: '',
  });
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    setLocalCategories(categories);
  }, [categories]);

  useEffect(() => {
    setLocalBrands(brands);
  }, [brands]);

  useEffect(() => {
    const next = normalizeInitialTab(initialTab);
    setTab(next.tab);
    if (initialTab === 'qa' || initialTab === 'coupons') {
      setQaCouponSub(next.qaSub);
    }
  }, [initialTab]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (bellRef.current && !bellRef.current.contains(e.target as Node)) {
        setBellOpen(false);
      }
    };
    if (bellOpen) document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [bellOpen]);

  const selectTab = (next: SellerDeskTab) => {
    setTab(next);
    setMobileNavOpen(false);
    setBellOpen(false);
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [meRes, ordRes, prodRes, qRes, bRes, cRes] = await Promise.all([
        apiFetch<{
          vendor: VendorDTO;
          wallet: typeof wallet;
          grossRevenueTrendPct?: number | null;
          totalAlertsSent?: number;
          payouts: VendorPayoutDTO[];
          notifications: NotificationLogDTO[];
        }>('/api/vendor/me'),
        apiFetch<{ orders: VendorSubOrderDTO[] }>('/api/vendor/orders'),
        apiFetch<{ products: ProductDTO[] }>('/api/vendor/products'),
        apiFetch<{ questions: ProductQuestionDTO[] }>('/api/vendor/questions').catch(() => ({
          questions: [],
        })),
        apiFetch<{ boosts: SponsoredSlotDTO[]; pricing: BoostPricingMatrix }>(
          '/api/vendor/boosts',
        ).catch(() => ({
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
      setGrossRevenueTrendPct(
        typeof meRes.grossRevenueTrendPct === 'number' ? meRes.grossRevenueTrendPct : null,
      );
      setTotalAlertsSent(
        typeof meRes.totalAlertsSent === 'number'
          ? meRes.totalAlertsSent
          : meRes.notifications.length,
      );
      setPayouts(meRes.payouts);
      setNotifications(meRes.notifications);
      setSubOrders(ordRes.orders);
      setProducts(prodRes.products);
      setQuestions(qRes.questions);
      setBoosts(bRes.boosts);
      if (bRes.pricing) setBoostPricing(bRes.pricing);
      setVendorCoupons(cRes.coupons);
      const firstEligible = prodRes.products.find(
        (p) => p.approvalStatus === 'published' && p.stockQty > 0,
      );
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
        logoUrl: meRes.vendor.logoUrl || '',
      });
      setManageOrder((prev) =>
        prev ? ordRes.orders.find((o) => o.id === prev.id) ?? null : null,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load vendor dashboard.');
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleStatusChange = async (
    subOrderId: number,
    status: SubOrderStatus,
    shippingInfo?: { courierName: string; trackingCode: string },
  ) => {
    try {
      const res = await apiFetch<{ order: VendorSubOrderDTO }>(
        `/api/vendor/orders/${subOrderId}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status, ...shippingInfo }),
        },
      );
      setSubOrders((prev) => prev.map((o) => (o.id === subOrderId ? res.order : o)));
      setManageOrder((prev) => (prev && prev.id === subOrderId ? res.order : prev));
      onToast(`Sub-order ${res.order.subOrderCode} updated to ${status}`);
      setShipTarget(null);
      setTrackingCode('');
      setManageCourierMode(false);
      setManageTrackingCode('');
      await loadAll();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Status update failed');
    }
  };

  const handleAcceptViaBot = async (order: VendorSubOrderDTO) => {
    setAcceptingOrderId(order.id);
    try {
      await handleStatusChange(order.id, 'accepted');
    } finally {
      setAcceptingOrderId(null);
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
      await loadAll();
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
      await loadAll();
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
      await loadAll();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not create coupon');
    }
  };

  const handleLogoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const allowedTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      onToast('Shop logo must be a PNG, JPG or WEBP image.');
      return;
    }
    if (file.size > 1024 * 1024) {
      onToast('Shop logo must be under 1 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setSettingsForm((prev) => ({ ...prev, logoUrl: reader.result as string }));
      }
    };
    reader.onerror = () => onToast('Could not read the selected logo file.');
    reader.readAsDataURL(file);
  };

  const handleSaveSettings = async (e: React.FormEvent, successMsg: string) => {
    e.preventDefault();
    setSavingSettings(true);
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
      onToast(successMsg);
      await loadAll();
      await onStorefrontChanged?.();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not save settings');
    } finally {
      setSavingSettings(false);
    }
  };

  const openManageOrder = (order: VendorSubOrderDTO) => {
    setManageOrder(order);
    setManageCourierMode(false);
    setManageCourierName(order.courierName || 'Steadfast');
    setManageTrackingCode(order.trackingCode || '');
  };

  // Search filters
  const q = searchQuery.trim().toLowerCase();
  const filteredSubOrders = useMemo(() => {
    if (!q) return subOrders;
    return subOrders.filter((o) => {
      const itemHit = (o.itemsJson ?? []).some((it) => it.nameEn.toLowerCase().includes(q));
      return (
        o.subOrderCode.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.district.toLowerCase().includes(q) ||
        (o.trackingCode || '').toLowerCase().includes(q) ||
        (o.courierName || '').toLowerCase().includes(q) ||
        o.status.toLowerCase().includes(q) ||
        itemHit
      );
    });
  }, [subOrders, q]);

  const productCategoryOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of products) {
      const key = String(p.categoryId);
      if (!map.has(key)) map.set(key, p.categoryNameEn || `Category #${p.categoryId}`);
    }
    return Array.from(map.entries())
      .map(([value, label]) => ({ value, label }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [products]);

  const productLocalQuery = productSearch.trim().toLowerCase();
  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      if (productCategoryFilter !== 'all' && String(p.categoryId) !== productCategoryFilter) {
        return false;
      }
      if (productStatusFilter !== 'all' && p.approvalStatus !== productStatusFilter) {
        return false;
      }
      if (q) {
        const globalHit =
          p.nameEn.toLowerCase().includes(q) ||
          (p.sku || '').toLowerCase().includes(q) ||
          (p.modelName || '').toLowerCase().includes(q) ||
          (p.categoryNameEn || '').toLowerCase().includes(q) ||
          (p.brandName || '').toLowerCase().includes(q);
        if (!globalHit) return false;
      }
      if (productLocalQuery) {
        const localHit =
          p.nameEn.toLowerCase().includes(productLocalQuery) ||
          (p.nameBn || '').toLowerCase().includes(productLocalQuery) ||
          (p.sku || '').toLowerCase().includes(productLocalQuery) ||
          (p.modelName || '').toLowerCase().includes(productLocalQuery) ||
          (p.categoryNameEn || '').toLowerCase().includes(productLocalQuery) ||
          (p.categoryNameBn || '').toLowerCase().includes(productLocalQuery) ||
          (p.brandName || '').toLowerCase().includes(productLocalQuery);
        if (!localHit) return false;
      }
      return true;
    });
  }, [products, q, productLocalQuery, productCategoryFilter, productStatusFilter]);

  const productTotalPages = Math.max(1, Math.ceil(filteredProducts.length / productPageSize));
  const currentProductPage = Math.min(productPage, productTotalPages);
  const pagedProducts = useMemo(() => {
    const start = (currentProductPage - 1) * productPageSize;
    return filteredProducts.slice(start, start + productPageSize);
  }, [filteredProducts, currentProductPage, productPageSize]);
  const productRangeStart =
    filteredProducts.length === 0 ? 0 : (currentProductPage - 1) * productPageSize + 1;
  const productRangeEnd = Math.min(currentProductPage * productPageSize, filteredProducts.length);

  useEffect(() => {
    setProductPage(1);
  }, [productSearch, productCategoryFilter, productStatusFilter, productPageSize, q]);

  useEffect(() => {
    if (productPage > productTotalPages) setProductPage(productTotalPages);
  }, [productPage, productTotalPages]);

  const filteredPayouts = useMemo(() => {
    if (!q) return payouts;
    return payouts.filter(
      (po) =>
        po.method.toLowerCase().includes(q) ||
        po.reference.toLowerCase().includes(q) ||
        (po.note || '').toLowerCase().includes(q),
    );
  }, [payouts, q]);

  const filteredBoosts = useMemo(() => {
    if (!q) return boosts;
    return boosts.filter(
      (b) =>
        (b.productNameEn || '').toLowerCase().includes(q) ||
        (b.bannerTitle || '').toLowerCase().includes(q) ||
        b.zone.toLowerCase().includes(q) ||
        b.status.toLowerCase().includes(q),
    );
  }, [boosts, q]);

  const openQaCount = questions.filter((item) => item.status === 'open').length;
  const botConnected = Boolean(vendor?.telegramChatId && vendor.telegramChatId.trim().length > 0);
  const shopInitial = (vendor?.shopName || user.name || 'S').charAt(0).toUpperCase();
  const isVerified = vendor?.status === 'approved';

  const navItems: Array<{
    id: SellerDeskTab;
    labelEn: string;
    labelBn: string;
    icon: typeof LayoutDashboard;
    badge?: string | number;
    badgeTone?: 'count' | 'hot' | 'alert';
  }> = [
    { id: 'overview', labelEn: 'Overview', labelBn: 'ওভারভিউ', icon: LayoutDashboard },
    {
      id: 'orders',
      labelEn: 'Sub-Orders',
      labelBn: 'সাব-অর্ডার',
      icon: ShoppingBag,
      badge: subOrders.length,
      badgeTone: 'count',
    },
    {
      id: 'products',
      labelEn: 'My Products',
      labelBn: 'আমার পণ্য',
      icon: Package,
      badge: products.length,
      badgeTone: 'count',
    },
    { id: 'wallet', labelEn: 'Earnings & Payouts', labelBn: 'আয় ও পেআউট', icon: Wallet },
    {
      id: 'boost',
      labelEn: 'Promote / Boost',
      labelBn: 'প্রোমোট / বুস্ট',
      icon: Rocket,
      badge: 'Hot',
      badgeTone: 'hot',
    },
    {
      id: 'delivery_telegram',
      labelEn: 'Delivery & Telegram',
      labelBn: 'ডেলিভারি ও টেলিগ্রাম',
      icon: Send,
    },
    {
      id: 'qa_coupons',
      labelEn: 'Q&A & Coupons',
      labelBn: 'প্রশ্নোত্তর ও কুপন',
      icon: MessageSquare,
      badge: openQaCount > 0 ? openQaCount : undefined,
      badgeTone: 'alert',
    },
    { id: 'settings', labelEn: 'Shop Settings', labelBn: 'শপ সেটিংস', icon: Settings },
  ];

  const breadcrumbLabels: Record<SellerDeskTab, { en: string; bn: string }> = {
    overview: { en: 'Dashboard Overview', bn: 'ড্যাশবোর্ড ওভারভিউ' },
    orders: { en: 'Sub-Orders', bn: 'সাব-অর্ডারসমূহ' },
    products: { en: 'My Products', bn: 'আমার পণ্যসমূহ' },
    wallet: { en: 'Earnings & Payouts', bn: 'আয় ও পেআউট' },
    boost: { en: 'Promote / Boost', bn: 'প্রোমোট ও বুস্ট' },
    delivery_telegram: { en: 'Delivery & Telegram', bn: 'ডেলিভারি ও টেলিগ্রাম' },
    qa_coupons: { en: 'Q&A & Coupons', bn: 'প্রশ্নোত্তর ও কুপন' },
    settings: { en: 'Shop Settings', bn: 'শপ সেটিংস' },
  };

  if (loading && !vendor) {
    return (
      <div className="min-h-screen flex bg-slate-50 dark:bg-[#072114]">
        <aside className="hidden lg:flex w-[256px] shrink-0 bg-[#05190E] border-r border-[#123321] p-5 flex-col gap-6">
          <BrandLogo invert showTagline taglineText="Seller Desk" />
          <div className="space-y-2.5 mt-2">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="h-9 rounded-lg bg-[#0D2B1B] animate-pulse" />
            ))}
          </div>
        </aside>
        <div className="flex-1 p-6 space-y-6">
          <div className="h-12 w-72 rounded-lg bg-slate-200 dark:bg-[#0D2B1B] animate-pulse" />
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-28 rounded-xl bg-slate-200 dark:bg-[#0D2B1B] animate-pulse" />
            ))}
          </div>
          <div className="h-80 rounded-xl bg-slate-200 dark:bg-[#0D2B1B] animate-pulse" />
        </div>
      </div>
    );
  }

  if (error && !vendor) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-[#072114] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] rounded-2xl p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-emerald-50 dark:bg-[#163E28] text-[#16A34A] dark:text-[#22C55E] flex items-center justify-center mx-auto">
            <Store className="w-6 h-6" />
          </div>
          <h1 className="font-display font-bold text-xl text-slate-900 dark:text-white">
            Seller Desk Unavailable
          </h1>
          <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
            <button
              type="button"
              onClick={() => onNavigate({ view: 'become_vendor' })}
              className="px-5 py-2.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-sm font-semibold"
            >
              Apply as a Vendor
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ view: 'home' })}
              className="px-5 py-2.5 rounded-lg border border-slate-300 dark:border-[#245339] text-slate-700 dark:text-emerald-100 text-sm font-semibold"
            >
              Back to Storefront
            </button>
          </div>
        </div>
      </div>
    );
  }

  const sidebarContent = (
    <div className="flex flex-col h-full">
      {/* Brand header */}
      <div className="px-5 h-16 flex items-center justify-between border-b border-[#123321] shrink-0">
        <BrandLogo
          invert
          showTagline
          taglineText={lang === 'bn' ? 'সেলার ডেস্ক' : 'Seller Desk'}
          onClick={() => selectTab('overview')}
        />
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-emerald-200/80 hover:bg-[#0D2B1B] hover:text-white"
          aria-label="Close sidebar"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* 8 Nav Items */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {navItems.map((item) => {
          const isActive = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => selectTab(item.id)}
              className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-lg text-[13px] font-semibold transition-colors ${
                isActive
                  ? 'bg-[#16A34A] text-white shadow-sm'
                  : 'text-emerald-100/80 hover:bg-[#0D2B1B] hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <item.icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{lang === 'bn' ? item.labelBn : item.labelEn}</span>
              </span>
              {item.badge !== undefined && (
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold leading-none tabular-nums shrink-0 ${
                    item.badgeTone === 'hot'
                      ? isActive
                        ? 'bg-white/25 text-white uppercase'
                        : 'bg-amber-400/20 text-amber-300 border border-amber-400/30 uppercase'
                      : item.badgeTone === 'alert'
                        ? isActive
                          ? 'bg-white text-[#15803D]'
                          : 'bg-red-500 text-white'
                        : isActive
                          ? 'bg-white/20 text-white font-mono'
                          : 'bg-[#0D2B1B] text-emerald-200 border border-[#1E4630] font-mono'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Bottom Seller Profile Card */}
      {vendor && (
        <div className="p-3.5 border-t border-[#123321] shrink-0">
          <div className="rounded-xl bg-[#0D2B1B] border border-[#1A3E2A] p-3 space-y-2.5">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-lg bg-[#16A34A] text-white font-display font-bold text-sm flex items-center justify-center shrink-0">
                {shopInitial}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-white truncate">{vendor.shopName}</p>
                <p className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#22C55E]">
                  <BadgeCheck className="w-3 h-3 shrink-0" />
                  {isVerified
                    ? lang === 'bn'
                      ? 'ভেরিফায়েড সেলার'
                      : 'Verified Seller'
                    : vendor.status}
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => onNavigate({ view: 'seller', slug: vendor.slug })}
                className="inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-[#05190E] hover:bg-[#163E28] border border-[#1E4630] text-[10px] font-semibold text-emerald-100 transition-colors"
              >
                <ExternalLink className="w-3 h-3 shrink-0" />
                <span className="truncate">{lang === 'bn' ? 'শপ দেখুন' : 'Shop'}</span>
              </button>
              <button
                type="button"
                onClick={() => void onLogout()}
                className="inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-[#05190E] hover:bg-red-950/60 border border-[#1E4630] hover:border-red-800 text-[10px] font-semibold text-emerald-100 hover:text-red-300 transition-colors"
              >
                <LogOut className="w-3 h-3 shrink-0" />
                <span className="truncate">{lang === 'bn' ? 'লগআউট' : 'Sign Out'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-[#072114] text-slate-900 dark:text-white print:block print:bg-white">
      {/* Desktop Sticky Sidebar */}
      <aside className="hidden lg:block w-[256px] shrink-0 bg-[#05190E] border-r border-[#123321] sticky top-0 h-screen print:hidden">
        {sidebarContent}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex print:hidden">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-[1px]"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative w-[270px] max-w-[82vw] h-full bg-[#05190E] border-r border-[#123321] shadow-2xl z-10">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Sticky Top Header Bar */}
        <header className="sticky top-0 z-30 h-16 bg-white/95 dark:bg-[#05190E]/95 backdrop-blur border-b border-slate-200 dark:border-[#123321] px-4 sm:px-6 flex items-center justify-between gap-3 print:hidden">
          {/* Left: Hamburger + Breadcrumb + Verified Shop Pill */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 dark:text-emerald-100 hover:bg-slate-100 dark:hover:bg-[#0D2B1B]"
              aria-label="Open Seller Desk menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2.5 min-w-0">
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-slate-400 dark:text-emerald-200/60 leading-none">
                  {lang === 'bn' ? 'ভেন্ডর' : 'Vendor'} /{' '}
                  <span className="text-slate-700 dark:text-emerald-100">
                    {lang === 'bn' ? breadcrumbLabels[tab].bn : breadcrumbLabels[tab].en}
                  </span>
                </p>
                <h1 className="font-display font-bold text-sm sm:text-base text-slate-900 dark:text-white truncate mt-0.5">
                  {lang === 'bn' ? breadcrumbLabels[tab].bn : breadcrumbLabels[tab].en}
                </h1>
              </div>

              {vendor && (
                <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#DCFCE7] dark:bg-[#163E28] text-[#15803D] dark:text-[#22C55E] border border-[#BBF7D0] dark:border-[#1E5C39] text-[11px] font-semibold whitespace-nowrap shrink-0">
                  <BadgeCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {vendor.shopName} • {isVerified ? 'Verified Seller' : vendor.status}
                  </span>
                </span>
              )}
            </div>
          </div>

          {/* Right: Search + EN/বাংলা + Dark Toggle + Bell + Avatar */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden md:flex items-center relative w-56 xl:w-72">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  lang === 'bn'
                    ? 'অর্ডার, পণ্য, পেআউট খুঁজুন...'
                    : 'Search orders, products, payouts...'
                }
                className="w-full h-9 pl-8 pr-3 rounded-lg text-xs bg-slate-100 dark:bg-[#0D2B1B] border border-transparent focus:border-[#16A34A] focus:bg-white dark:focus:bg-[#072114] text-slate-800 dark:text-white placeholder:text-slate-400 outline-none transition-colors"
              />
            </div>

            <button
              type="button"
              onClick={onToggleLang}
              className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-[#1E4630] bg-white dark:bg-[#0D2B1B] text-[11px] font-bold text-slate-700 dark:text-emerald-100 hover:border-[#16A34A] transition-colors whitespace-nowrap"
              title="Toggle EN / বাংলা"
            >
              {lang === 'en' ? 'বাংলা' : 'EN'}
            </button>

            <button
              type="button"
              onClick={onToggleDark}
              className="h-9 w-9 rounded-lg border border-slate-200 dark:border-[#1E4630] bg-white dark:bg-[#0D2B1B] flex items-center justify-center text-slate-600 dark:text-emerald-100 hover:border-[#16A34A] transition-colors"
              aria-label="Toggle theme"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => void loadAll()}
              className="hidden sm:flex h-9 w-9 rounded-lg border border-slate-200 dark:border-[#1E4630] bg-white dark:bg-[#0D2B1B] items-center justify-center text-slate-600 dark:text-emerald-100 hover:border-[#16A34A] transition-colors"
              aria-label="Refresh dashboard"
              title="Refresh data"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-[#16A34A]' : ''}`} />
            </button>

            {/* Notification Bell Popover */}
            <div ref={bellRef} className="relative">
              <button
                type="button"
                onClick={() => setBellOpen((o) => !o)}
                className="relative h-9 w-9 rounded-lg border border-slate-200 dark:border-[#1E4630] bg-white dark:bg-[#0D2B1B] flex items-center justify-center text-slate-600 dark:text-emerald-100 hover:border-[#16A34A] transition-colors"
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4" />
                {totalAlertsSent > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#16A34A] text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
                    {totalAlertsSent > 99 ? '99+' : totalAlertsSent}
                  </span>
                )}
              </button>

              {bellOpen && (
                <div className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded-xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] shadow-xl overflow-hidden z-40">
                  <div className="px-4 py-3 border-b border-slate-100 dark:border-[#1A3E2A] flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900 dark:text-white">
                      {lang === 'bn' ? 'সাম্প্রতিক টেলিগ্রাম অ্যালার্ট' : 'Recent Telegram Alerts'}
                    </span>
                    <button
                      type="button"
                      onClick={() => selectTab('delivery_telegram')}
                      className="text-[11px] font-semibold text-[#16A34A] dark:text-[#22C55E] hover:underline"
                    >
                      View all
                    </button>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-[#1A3E2A]">
                    {notifications.length === 0 ? (
                      <p className="p-4 text-xs text-slate-500 text-center">No alerts sent yet.</p>
                    ) : (
                      notifications.slice(0, 6).map((n) => (
                        <div key={n.id} className="p-3 text-xs space-y-1">
                          <div className="flex items-center justify-between font-mono text-[10px] text-slate-500 dark:text-emerald-200/70">
                            <span className="font-semibold text-[#16A34A] dark:text-[#22C55E]">
                              {n.subOrderCode}
                            </span>
                            <span className="uppercase">{n.deliveryMode}</span>
                          </div>
                          <p className="text-slate-700 dark:text-emerald-100 line-clamp-2 leading-snug">
                            {n.payloadText}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Profile Avatar */}
            <button
              type="button"
              onClick={() => selectTab('settings')}
              className="h-9 w-9 rounded-lg bg-[#05190E] dark:bg-[#16A34A] text-white font-display font-bold text-xs flex items-center justify-center shrink-0 hover:opacity-90 transition-opacity"
              title="Shop Settings"
              aria-label="Shop Settings"
            >
              {shopInitial}
            </button>
          </div>
        </header>

        {/* Workspace Content */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1600px] w-full mx-auto space-y-6 print:hidden">
          {/* Mobile Search Bar */}
          <div className="md:hidden relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                lang === 'bn'
                  ? 'অর্ডার, পণ্য, পেআউট খুঁজুন...'
                  : 'Search orders, products, payouts...'
              }
              className="w-full h-9 pl-8 pr-3 rounded-lg text-xs bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] outline-none focus:border-[#16A34A]"
            />
          </div>

          {/* OVERVIEW */}
          {tab === 'overview' && vendor && (
            <VendorOverviewView
              lang={lang}
              vendor={vendor}
              wallet={wallet}
              grossRevenueTrendPct={grossRevenueTrendPct}
              totalAlertsSent={totalAlertsSent}
              subOrders={filteredSubOrders}
              boosts={filteredBoosts}
              acceptingOrderId={acceptingOrderId}
              onAcceptViaBot={(order) => void handleAcceptViaBot(order)}
              onManageOrder={openManageOrder}
              onOpenInvoice={(order) => setInvoiceOrder(order)}
              onOpenAllOrders={() => selectTab('orders')}
              onOpenBookBoost={() => selectTab('boost')}
              onOpenDeliveryTelegram={() => selectTab('delivery_telegram')}
            />
          )}

          {/* SUB-ORDERS */}
          {tab === 'orders' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                    {lang === 'bn' ? 'সাব-অর্ডারসমূহ' : 'Sub-Orders'} ({filteredSubOrders.length})
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-emerald-100/65">
                    Accept, pack, attach courier tracking, and print customer invoices or shipping labels.
                  </p>
                </div>
                {filteredSubOrders.length > 0 && (
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-emerald-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedSubIds.length === filteredSubOrders.length && filteredSubOrders.length > 0}
                      onChange={(e) =>
                        setSelectedSubIds(e.target.checked ? filteredSubOrders.map((x) => x.id) : [])
                      }
                    />
                    Select All
                  </label>
                )}
              </div>

              {selectedSubIds.length > 0 && (
                <div className="p-3 rounded-xl bg-[#DCFCE7]/60 dark:bg-[#16A34A]/15 border border-[#16A34A]/40 flex flex-wrap items-center gap-3 text-xs">
                  <span className="font-semibold text-[#15803D] dark:text-[#22C55E]">
                    {selectedSubIds.length} selected
                  </span>
                  <select
                    value={bulkSubStatus}
                    onChange={(e) => setBulkSubStatus(e.target.value as SubOrderStatus)}
                    aria-label="Bulk sub-order status"
                    className="h-8 px-2 rounded-md bg-white dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] font-medium"
                  >
                    <option value="accepted">Accepted</option>
                    <option value="packed">Packed</option>
                    <option value="shipped">Shipped</option>
                    <option value="delivered">Delivered</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await apiFetch('/api/vendor/sub-orders/bulk-status', {
                          method: 'POST',
                          body: JSON.stringify({ subOrderIds: selectedSubIds, status: bulkSubStatus }),
                        });
                        onToast(`Updated ${selectedSubIds.length} sub-orders to ${bulkSubStatus}`);
                        setSelectedSubIds([]);
                        await loadAll();
                      } catch (err) {
                        onToast(err instanceof Error ? err.message : 'Bulk update failed');
                      }
                    }}
                    className="px-3 h-8 rounded-md bg-[#16A34A] text-white font-semibold"
                  >
                    Apply Status
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const picked = filteredSubOrders.filter((x) => selectedSubIds.includes(x.id));
                      setLabelOrders(
                        picked.map((x) => ({
                          code: x.subOrderCode,
                          shopName: vendor?.shopName || 'DigiShop Seller',
                          customerName: x.customerName || 'Customer',
                          customerPhone: x.customerPhone || '',
                          shippingAddress: x.shippingAddress || '',
                          district: x.district || 'Dhaka',
                          courierName: x.courierName || 'Steadfast',
                          trackingCode: x.trackingCode || x.subOrderCode,
                          codAmount: x.paymentMethod === 'cod' ? x.subtotal : 0,
                          isCod: x.paymentMethod === 'cod',
                          itemsSummary: (x.itemsJson ?? []).map((it) => `${it.nameEn} ×${it.quantity}`).join(', '),
                          createdAt: x.createdAt,
                        })),
                      );
                    }}
                    className="inline-flex items-center gap-1 px-3 h-8 rounded-md bg-[#05190E] text-white font-semibold"
                  >
                    <Printer className="w-3.5 h-3.5" /> Print Labels
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedSubIds([])}
                    className="text-slate-600 dark:text-emerald-200 underline"
                  >
                    Clear
                  </button>
                </div>
              )}

              {filteredSubOrders.length === 0 ? (
                <div className="p-12 text-center bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] rounded-xl text-sm text-slate-500 dark:text-emerald-100/65">
                  No matching sub-orders found.
                </div>
              ) : (
                filteredSubOrders.map((o) => {
                  const currentIdx = SUB_ORDER_STEPS.indexOf(o.status);
                  const nextStep =
                    currentIdx >= 0 && currentIdx < SUB_ORDER_STEPS.length - 1
                      ? SUB_ORDER_STEPS[currentIdx + 1]
                      : null;
                  return (
                    <div
                      key={o.id}
                      className="bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] rounded-xl p-5 space-y-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="checkbox"
                              checked={selectedSubIds.includes(o.id)}
                              onChange={(e) =>
                                setSelectedSubIds((prev) =>
                                  e.target.checked ? [...prev, o.id] : prev.filter((id) => id !== o.id),
                                )
                              }
                              aria-label={`Select ${o.subOrderCode}`}
                            />
                            <span className="font-mono font-bold text-slate-900 dark:text-white">
                              {o.subOrderCode}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded text-[11px] font-semibold uppercase ${STATUS_BADGE[o.status]}`}
                            >
                              {o.status}
                            </span>
                            {o.paymentMethod && (
                              <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-[#072114] text-slate-600 dark:text-emerald-200 font-mono text-[10px] font-semibold uppercase">
                                {o.paymentMethod}
                                {o.trxId ? ` · ${o.trxId}` : ''}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 dark:text-emerald-100/70 mt-1">
                            Customer:{' '}
                            <strong className="text-slate-800 dark:text-white">
                              {o.customerName}
                            </strong>{' '}
                            · {o.customerPhone} · {o.shippingAddress}, {o.district}
                          </p>
                          {(o.courierName || o.trackingCode) && (
                            <p className="text-xs font-mono text-[#16A34A] dark:text-[#22C55E] mt-1 flex items-center gap-1">
                              <Truck className="w-3.5 h-3.5" /> {o.courierName} · {o.trackingCode}
                            </p>
                          )}
                        </div>
                        <div className="text-right font-mono text-xs tabular-nums">
                          <p className="text-slate-600 dark:text-emerald-200/80">
                            Subtotal: {formatBDT(o.subtotal, lang)}
                          </p>
                          <p className="text-amber-600 dark:text-amber-400">
                            Commission ({o.commissionPercent}%): -{formatBDT(o.commissionAmount, lang)}
                          </p>
                          <p className="font-bold text-[#16A34A] dark:text-[#22C55E] text-sm">
                            Net Earning: {formatBDT(o.vendorEarning, lang)}{' '}
                            {o.walletCredited ? '(Cleared)' : '(Escrow)'}
                          </p>
                        </div>
                      </div>

                      <div className="divide-y divide-slate-100 dark:divide-[#1A3E2A] text-xs">
                        {(o.itemsJson ?? []).map((it, idx) => (
                          <div key={idx} className="py-2 flex justify-between gap-3">
                            <span className="text-slate-700 dark:text-emerald-100">
                              {it.quantity}× {it.nameEn} {it.variantLabel && `(${it.variantLabel})`}
                            </span>
                            <span className="font-mono tabular-nums text-slate-900 dark:text-white shrink-0">
                              {formatBDT(it.lineTotal, lang)}
                            </span>
                          </div>
                        ))}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-[#1A3E2A]">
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
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openManageOrder(o)}
                            className="px-3 py-1.5 rounded-lg bg-[#DCFCE7] dark:bg-[#163E28] text-[#15803D] dark:text-[#22C55E] text-xs font-semibold"
                          >
                            Manage
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setLabelOrders([
                                {
                                  code: o.subOrderCode,
                                  shopName: vendor?.shopName || 'DigiShop Seller',
                                  customerName: o.customerName || 'Customer',
                                  customerPhone: o.customerPhone || '',
                                  shippingAddress: o.shippingAddress || '',
                                  district: o.district || 'Dhaka',
                                  courierName: o.courierName || 'Steadfast',
                                  trackingCode: o.trackingCode || o.subOrderCode,
                                  codAmount: o.paymentMethod === 'cod' ? o.subtotal : 0,
                                  isCod: o.paymentMethod === 'cod',
                                  itemsSummary: (o.itemsJson ?? []).map((it) => `${it.nameEn} ×${it.quantity}`).join(', '),
                                  createdAt: o.createdAt,
                                },
                              ])
                            }
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#245339] text-slate-700 dark:text-emerald-100 text-xs font-semibold"
                          >
                            <Printer className="w-3.5 h-3.5" /> Label
                          </button>
                          <button
                            type="button"
                            onClick={() => setInvoiceOrder(o)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#245339] text-slate-700 dark:text-emerald-100 text-xs font-semibold"
                          >
                            <FileText className="w-3.5 h-3.5" /> Invoice
                          </button>
                          {nextStep && (
                            <button
                              type="button"
                              onClick={() => {
                                if (nextStep === 'shipped') {
                                  setShipTarget(o);
                                  setCourierName(o.courierName || 'Steadfast');
                                  setTrackingCode(o.trackingCode || '');
                                } else {
                                  void handleStatusChange(o.id, nextStep);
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
                              onClick={() => void handleStatusChange(o.id, 'cancelled')}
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
                        My Shop Products ({filteredProducts.length}
                        {filteredProducts.length !== products.length ? ` of ${products.length}` : ''})
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-emerald-100/65">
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

                  <div className="bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] rounded-2xl p-4 space-y-3">
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                      <div className="md:col-span-5 relative">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="search"
                          value={productSearch}
                          onChange={(e) => setProductSearch(e.target.value)}
                          placeholder="Search by product name, SKU, model or brand..."
                          className="w-full h-9 pl-8 pr-3 rounded-lg text-xs bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630] outline-none focus:border-[#16A34A] text-slate-800 dark:text-white placeholder:text-slate-400"
                        />
                      </div>
                      <select
                        value={productCategoryFilter}
                        onChange={(e) => setProductCategoryFilter(e.target.value)}
                        aria-label="Filter products by category"
                        className="md:col-span-3 h-9 px-3 rounded-lg text-xs bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630] text-slate-800 dark:text-white outline-none focus:border-[#16A34A]"
                      >
                        <option value="all">All Categories</option>
                        {productCategoryOptions.map((cat) => (
                          <option key={cat.value} value={cat.value}>
                            {cat.label}
                          </option>
                        ))}
                      </select>
                      <select
                        value={productStatusFilter}
                        onChange={(e) => setProductStatusFilter(e.target.value)}
                        aria-label="Filter products by status"
                        className="md:col-span-2 h-9 px-3 rounded-lg text-xs bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630] text-slate-800 dark:text-white outline-none focus:border-[#16A34A]"
                      >
                        <option value="all">All Status</option>
                        <option value="published">Published</option>
                        <option value="pending_approval">Pending Approval</option>
                        <option value="out_of_stock">Out of Stock</option>
                        <option value="draft">Draft</option>
                      </select>
                      <select
                        value={productPageSize}
                        onChange={(e) => setProductPageSize(Number(e.target.value))}
                        aria-label="Products per page"
                        className="md:col-span-2 h-9 px-3 rounded-lg text-xs bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630] text-slate-800 dark:text-white outline-none focus:border-[#16A34A]"
                      >
                        <option value={10}>10 / page</option>
                        <option value={20}>20 / page</option>
                        <option value={50}>50 / page</option>
                      </select>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-emerald-100/65">
                      <span>
                        Showing {productRangeStart}-{productRangeEnd} of {filteredProducts.length} products
                        {productTotalPages > 1 ? ` (page ${currentProductPage} of ${productTotalPages})` : ''}
                      </span>
                      {(productSearch ||
                        productCategoryFilter !== 'all' ||
                        productStatusFilter !== 'all') && (
                        <button
                          type="button"
                          onClick={() => {
                            setProductSearch('');
                            setProductCategoryFilter('all');
                            setProductStatusFilter('all');
                          }}
                          className="inline-flex items-center gap-1 text-[#16A34A] dark:text-[#22C55E] font-semibold hover:underline"
                        >
                          <X className="w-3 h-3" /> Clear filters
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] rounded-2xl overflow-x-auto">
                    <table className="w-full text-left text-xs min-w-[680px]">
                      <thead className="bg-slate-50 dark:bg-[#072114] text-slate-500 dark:text-emerald-200/70 uppercase border-b border-slate-200 dark:border-[#1A3E2A]">
                        <tr>
                          <th className="py-3 px-4">Product</th>
                          <th className="py-3 px-3">SKU / Model</th>
                          <th className="py-3 px-3">Price</th>
                          <th className="py-3 px-3">Profit / Margin</th>
                          <th className="py-3 px-3">Stock</th>
                          <th className="py-3 px-3">Status</th>
                          <th className="py-3 px-4 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-[#1A3E2A]">
                        {filteredProducts.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="py-10 text-center text-slate-500">
                              No matching products found. Click &ldquo;Add New Product&rdquo; to list an item.
                            </td>
                          </tr>
                        ) : (
                          pagedProducts.map((p) => {
                            const eff = p.salePrice ?? p.regularPrice;
                            const buy = p.purchasePrice ?? p.costPrice ?? null;
                            const profit = buy !== null && buy > 0 ? eff - buy : null;
                            const margin = profit !== null && eff > 0 ? (profit / eff) * 100 : null;
                            return (
                            <tr
                              key={p.id}
                              className="hover:bg-slate-50/70 dark:hover:bg-[#072114]/50"
                            >
                              <td className="py-3 px-4 max-w-[280px]">
                                <div className="flex items-center gap-3">
                                  {p.primaryImage ? (
                                    <img
                                      src={p.primaryImage}
                                      alt={p.nameEn}
                                      className="w-10 h-10 rounded-lg object-cover border border-slate-200 dark:border-[#1A3E2A] shrink-0"
                                    />
                                  ) : (
                                    <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-[#163E28] flex items-center justify-center text-[#16A34A] shrink-0">
                                      <Package className="w-4 h-4" />
                                    </div>
                                  )}
                                  <div className="min-w-0">
                                    <p className="font-semibold text-slate-900 dark:text-white truncate">
                                      {p.nameEn}
                                    </p>
                                    <p className="text-[11px] text-slate-500 dark:text-emerald-100/60 truncate">
                                      {p.categoryNameEn || 'Category'}{' '}
                                      {p.brandName ? `· ${p.brandName}` : ''}
                                    </p>
                                  </div>
                                </div>
                              </td>
                              <td className="py-3 px-3 font-mono text-slate-500 dark:text-emerald-200/70">
                                <div>{p.sku}</div>
                                {p.modelName && (
                                  <div className="text-[10px] text-slate-400">{p.modelName}</div>
                                )}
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
                                {profit !== null && margin !== null ? (
                                  <>
                                    <span className={`font-semibold ${profit >= 0 ? 'text-[#16A34A]' : 'text-red-500'}`}>
                                      {formatBDT(profit, lang)}
                                    </span>
                                    <span className="block text-[10px] text-slate-400">
                                      {margin.toFixed(1)}%
                                    </span>
                                  </>
                                ) : (
                                  <span className="text-slate-400">—</span>
                                )}
                              </td>
                              <td className="py-3 px-3 font-mono tabular-nums">
                                <span className={p.stockQty === 0 ? 'text-red-500 font-bold' : ''}>
                                  {p.stockQty}
                                </span>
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
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>

                  {filteredProducts.length > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] rounded-xl px-4 py-3 text-xs">
                      <span className="text-slate-500 dark:text-emerald-100/65">
                        Page {currentProductPage} of {productTotalPages} - {filteredProducts.length} matching product
                        {filteredProducts.length === 1 ? '' : 's'}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={currentProductPage <= 1}
                          onClick={() => setProductPage((p) => Math.max(1, Math.min(p, productTotalPages) - 1))}
                          className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-[#245339] font-semibold text-slate-700 dark:text-emerald-100 disabled:opacity-40 hover:border-[#16A34A]"
                        >
                          Previous
                        </button>
                        <select
                          value={currentProductPage}
                          onChange={(e) => setProductPage(Number(e.target.value))}
                          aria-label="Product page"
                          className="h-8 px-2 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-300 dark:border-[#245339] text-slate-800 dark:text-white"
                        >
                          {Array.from({ length: productTotalPages }, (_, i) => i + 1).map((pageNum) => (
                            <option key={pageNum} value={pageNum}>
                              {pageNum}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={currentProductPage >= productTotalPages}
                          onClick={() =>
                            setProductPage((p) => Math.min(productTotalPages, Math.min(p, productTotalPages) + 1))
                          }
                          className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-[#245339] font-semibold text-slate-700 dark:text-emerald-100 disabled:opacity-40 hover:border-[#16A34A]"
                        >
                          Next
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* EARNINGS & PAYOUTS */}
          {tab === 'wallet' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
                <div className="p-5 rounded-xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A]">
                  <p className="text-slate-500 dark:text-emerald-100/70">Cleared Net Payable</p>
                  <p className="font-mono font-bold text-2xl text-[#16A34A] dark:text-[#22C55E] tabular-nums mt-1">
                    {formatBDT(wallet.netPayable, lang)}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-1">Available for payout</p>
                </div>
                <div className="p-5 rounded-xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A]">
                  <p className="text-slate-500 dark:text-emerald-100/70">Pending Escrow</p>
                  <p className="font-mono font-bold text-2xl text-amber-600 dark:text-amber-400 tabular-nums mt-1">
                    {formatBDT(wallet.pendingEscrow, lang)}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-1">Released when Delivered</p>
                </div>
                <div className="p-5 rounded-xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A]">
                  <p className="text-slate-500 dark:text-emerald-100/70">Approved Refunds</p>
                  <p className="font-mono font-bold text-2xl text-red-500 tabular-nums mt-1">
                    -{formatBDT(wallet.totalRefunds, lang)}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-1">Deducted from ledger</p>
                </div>
                <div className="p-5 rounded-xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A]">
                  <p className="text-slate-500 dark:text-emerald-100/70">Boost Wallet Spend</p>
                  <p className="font-mono font-bold text-2xl text-slate-900 dark:text-white tabular-nums mt-1">
                    -{formatBDT(wallet.boostSpend, lang)}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Total paid out: {formatBDT(wallet.totalPaidOut, lang)}
                  </p>
                </div>
              </div>

              <div className="bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] rounded-xl overflow-hidden">
                <div className="p-5 border-b border-slate-100 dark:border-[#1A3E2A] flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display font-bold text-base text-slate-900 dark:text-white">
                      Payout &amp; Settlement History
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-emerald-100/65">
                      Platform commission rate: {vendor?.commissionPercent ?? 0}%
                    </p>
                  </div>
                  <span className="font-mono text-sm font-bold text-[#16A34A] dark:text-[#22C55E] tabular-nums">
                    Cleared Available: {formatBDT(wallet.netPayable, lang)}
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs min-w-[600px]">
                    <thead className="bg-slate-50 dark:bg-[#072114] text-slate-500 dark:text-emerald-200/70 uppercase border-b border-slate-200 dark:border-[#1A3E2A]">
                      <tr>
                        <th className="py-3 px-4">Date</th>
                        <th className="py-3 px-4">Method</th>
                        <th className="py-3 px-4">Reference</th>
                        <th className="py-3 px-4">Note</th>
                        <th className="py-3 px-4 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-[#1A3E2A]">
                      {filteredPayouts.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-8 text-center text-slate-500">
                            No payouts recorded yet.
                          </td>
                        </tr>
                      ) : (
                        filteredPayouts.map((po) => (
                          <tr key={po.id}>
                            <td className="py-3 px-4 text-slate-600 dark:text-emerald-200/80">
                              {new Date(po.createdAt).toLocaleDateString()}
                            </td>
                            <td className="py-3 px-4 uppercase font-semibold">{po.method}</td>
                            <td className="py-3 px-4 font-mono">{po.reference}</td>
                            <td className="py-3 px-4 text-slate-500">
                              {po.note || 'Marketplace payout'}
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-bold text-[#16A34A] dark:text-[#22C55E] tabular-nums">
                              {formatBDT(po.amount, lang)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* PROMOTE / BOOST */}
          {tab === 'boost' &&
            (() => {
              const eligibleProducts = products.filter(
                (p) => p.approvalStatus === 'published' && p.stockQty > 0,
              );
              const durKey = String(boostForm.durationDays) as '3' | '7' | '30';
              const estimatedFee = boostPricing[boostForm.zone]?.[durKey] ?? 0;
              return (
                <div className="space-y-6">
                  <form
                    onSubmit={handleSubmitBoost}
                    className="bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] rounded-2xl p-6 space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white flex items-center gap-2">
                          <Rocket className="w-5 h-5 text-[#16A34A]" /> Book Sponsored Placement /
                          Boost Slot
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-emerald-100/65">
                          Cleared Wallet Balance:{' '}
                          <strong className="font-mono text-[#16A34A] dark:text-[#22C55E]">
                            {formatBDT(wallet.netPayable, lang)}
                          </strong>
                        </p>
                      </div>
                      <span className="px-3 py-1.5 rounded-lg bg-[#DCFCE7] dark:bg-[#163E28] font-mono font-bold text-sm text-[#15803D] dark:text-[#22C55E] tabular-nums">
                        Flat Fee: {formatBDT(estimatedFee, lang)}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                      <label className="block font-medium text-slate-700 dark:text-emerald-100">
                        Product (Published &amp; In Stock only)
                        <select
                          required
                          value={boostForm.productId || ''}
                          onChange={(e) =>
                            setBoostForm({ ...boostForm, productId: Number(e.target.value) })
                          }
                          className="mt-1 w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] text-sm"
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
                          onChange={(e) =>
                            setBoostForm({
                              ...boostForm,
                              durationDays: Number(e.target.value) as 3 | 7 | 30,
                            })
                          }
                          className="mt-1 w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] text-sm"
                        >
                          <option value={3}>
                            3 Days ({formatBDT(boostPricing[boostForm.zone]['3'], lang)})
                          </option>
                          <option value={7}>
                            7 Days ({formatBDT(boostPricing[boostForm.zone]['7'], lang)})
                          </option>
                          <option value={30}>
                            30 Days ({formatBDT(boostPricing[boostForm.zone]['30'], lang)})
                          </option>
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
                              : 'border-slate-200 dark:border-[#1A3E2A] bg-slate-50 dark:bg-[#072114]'
                          }`}
                        >
                          <p className="text-xs font-bold text-slate-900 dark:text-white">
                            {z.label}
                          </p>
                          <p className="text-[10px] text-slate-500 dark:text-emerald-200/70 mt-0.5">
                            {z.desc}
                          </p>
                        </button>
                      ))}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                      <label className="block font-medium text-slate-700 dark:text-emerald-100">
                        Payment Method
                        <select
                          value={boostForm.paymentMethod}
                          onChange={(e) =>
                            setBoostForm({
                              ...boostForm,
                              paymentMethod: e.target.value as 'wallet' | 'bkash' | 'nagad',
                            })
                          }
                          className="mt-1 w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] text-sm"
                        >
                          <option value="wallet">
                            Wallet Balance ({formatBDT(wallet.netPayable, lang)})
                          </option>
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
                            onChange={(e) =>
                              setBoostForm({ ...boostForm, paymentRef: e.target.value })
                            }
                            placeholder="e.g. TXN8H9K2L"
                            className="mt-1 w-full h-10 px-3 rounded-lg font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] text-sm"
                          />
                        </label>
                      )}

                      <label className="block font-medium text-slate-700 dark:text-emerald-100">
                        Headline / Banner Title (optional)
                        <input
                          value={boostForm.bannerTitle}
                          onChange={(e) =>
                            setBoostForm({ ...boostForm, bannerTitle: e.target.value })
                          }
                          placeholder="Weekend Flash Deal"
                          className="mt-1 w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] text-sm"
                        />
                      </label>
                    </div>

                    <button
                      type="submit"
                      disabled={boostSaving}
                      className="px-5 py-2.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-sm font-semibold disabled:opacity-60"
                    >
                      {boostSaving
                        ? 'Submitting...'
                        : `Request Boost · ${formatBDT(estimatedFee, lang)}`}
                    </button>
                  </form>

                  <div className="bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] rounded-2xl overflow-x-auto">
                    <table className="w-full text-left text-xs min-w-[680px]">
                      <thead className="bg-slate-50 dark:bg-[#072114] text-slate-500 uppercase border-b border-slate-200 dark:border-[#1A3E2A]">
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
                      <tbody className="divide-y divide-slate-100 dark:divide-[#1A3E2A]">
                        {filteredBoosts.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="py-8 text-center text-slate-500">
                              No boost campaigns yet.
                            </td>
                          </tr>
                        ) : (
                          filteredBoosts.map((b) => (
                            <tr key={b.id}>
                              <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white">
                                {b.bannerTitle || b.productNameEn}
                                {b.bannerTitle && (
                                  <span className="block text-[11px] font-normal text-slate-500">
                                    {b.productNameEn}
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-3 font-mono text-[11px]">
                                {b.zone.replace('_', ' ')}
                              </td>
                              <td className="py-3 px-3 text-slate-500">
                                {b.startDate
                                  ? `${new Date(b.startDate).toLocaleDateString()} – ${b.endDate ? new Date(b.endDate).toLocaleDateString() : ''}`
                                  : `${b.durationDays} days (pending)`}
                              </td>
                              <td className="py-3 px-3">
                                <span
                                  className={`px-2 py-0.5 rounded uppercase text-[10px] font-bold ${
                                    b.status === 'active'
                                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                                      : b.status === 'pending'
                                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                                        : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                                  }`}
                                >
                                  {b.status}
                                </span>
                              </td>
                              <td className="py-3 px-3 text-right font-mono tabular-nums">
                                {formatBDT(b.feeAmount, lang)}
                              </td>
                              <td className="py-3 px-3 text-right font-mono tabular-nums">
                                {b.viewsCount}
                              </td>
                              <td className="py-3 px-4 text-right font-mono font-bold text-[#16A34A] dark:text-[#22C55E] tabular-nums">
                                {b.attributedOrders}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })()}

          {/* DELIVERY & TELEGRAM */}
          {tab === 'delivery_telegram' && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
              <form
                onSubmit={(e) =>
                  void handleSaveSettings(e, 'Delivery rules & Telegram Bot settings saved!')
                }
                className="xl:col-span-5 bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] rounded-2xl p-6 space-y-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white flex items-center gap-2">
                      <Send className="w-5 h-5 text-[#229ED9]" /> Delivery &amp; Telegram Bot
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-emerald-100/65 mt-0.5">
                      Configure shipping fees, free delivery minimum, and instant Telegram order
                      notifications.
                    </p>
                  </div>
                  <span
                    className={`px-2 py-1 rounded text-[10px] font-bold uppercase shrink-0 ${
                      botConnected
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                        : 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                    }`}
                  >
                    {botConnected ? 'Connected' : 'Not Linked'}
                  </span>
                </div>

                <label className="block text-xs font-medium text-slate-700 dark:text-emerald-100/85">
                  Telegram Chat ID
                  <input
                    value={settingsForm.telegramChatId}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, telegramChatId: e.target.value })
                    }
                    placeholder="e.g. 5849201142"
                    className="mt-1 w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-[#245339] bg-slate-50 dark:bg-[#072114] text-sm font-mono"
                  />
                  <span className="text-[11px] text-slate-400 mt-1 block">
                    Receive real-time alerts for new sub-orders and customer Q&amp;A.
                  </span>
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label className="block text-xs font-medium text-slate-700 dark:text-emerald-100/85">
                    Free Delivery Min (৳)
                    <input
                      type="number"
                      min={0}
                      value={settingsForm.freeDeliveryMinOrder}
                      onChange={(e) =>
                        setSettingsForm({
                          ...settingsForm,
                          freeDeliveryMinOrder: Number(e.target.value),
                        })
                      }
                      className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#245339] bg-slate-50 dark:bg-[#072114] text-sm font-mono"
                    />
                  </label>
                  <label className="block text-xs font-medium text-slate-700 dark:text-emerald-100/85">
                    Inside Dhaka Fee (৳)
                    <input
                      type="number"
                      min={0}
                      value={settingsForm.insideDhakaFee}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, insideDhakaFee: Number(e.target.value) })
                      }
                      className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#245339] bg-slate-50 dark:bg-[#072114] text-sm font-mono"
                    />
                  </label>
                  <label className="block text-xs font-medium text-slate-700 dark:text-emerald-100/85">
                    Outside Dhaka Fee (৳)
                    <input
                      type="number"
                      min={0}
                      value={settingsForm.outsideDhakaFee}
                      onChange={(e) =>
                        setSettingsForm({
                          ...settingsForm,
                          outsideDhakaFee: Number(e.target.value),
                        })
                      }
                      className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#245339] bg-slate-50 dark:bg-[#072114] text-sm font-mono"
                    />
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={savingSettings}
                  className="w-full py-2.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-sm font-semibold disabled:opacity-60"
                >
                  {savingSettings ? 'Saving...' : 'Save Delivery & Telegram Settings'}
                </button>
              </form>

              <div className="xl:col-span-7 bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] rounded-2xl p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                    <Bot className="w-4 h-4 text-[#229ED9]" /> Telegram Alert Logs ({totalAlertsSent})
                  </h2>
                </div>
                {notifications.length === 0 ? (
                  <p className="text-xs text-slate-500 py-6 text-center">
                    No Telegram notifications logged yet.
                  </p>
                ) : (
                  <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
                    {notifications.map((n) => (
                      <div
                        key={n.id}
                        className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] text-xs space-y-1.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-slate-500 dark:text-emerald-300/80">
                          <span>
                            {n.subOrderCode} · Chat ID: {n.recipientChatId}
                          </span>
                          <span className="uppercase font-semibold text-[#16A34A] dark:text-[#22C55E]">
                            {n.deliveryMode} ({n.status})
                          </span>
                        </div>
                        <pre className="whitespace-pre-wrap font-sans text-slate-700 dark:text-emerald-100/90 leading-snug">
                          {n.payloadText}
                        </pre>
                        <p className="text-[10px] text-slate-400">
                          {new Date(n.createdAt).toLocaleString()}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Q&A & COUPONS (Combined item with sub-tabs) */}
          {tab === 'qa_coupons' && (
            <div className="space-y-5">
              <div className="inline-flex p-1 rounded-xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A]">
                <button
                  type="button"
                  onClick={() => setQaCouponSub('qa')}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
                    qaCouponSub === 'qa'
                      ? 'bg-[#16A34A] text-white'
                      : 'text-slate-600 dark:text-emerald-100/80 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  Customer Q&amp;A
                  {openQaCount > 0 && (
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold leading-none ${
                        qaCouponSub === 'qa'
                          ? 'bg-white/25 text-white'
                          : 'bg-red-500 text-white'
                      }`}
                    >
                      {openQaCount}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setQaCouponSub('coupons')}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
                    qaCouponSub === 'coupons'
                      ? 'bg-[#16A34A] text-white'
                      : 'text-slate-600 dark:text-emerald-100/80 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Tag className="w-3.5 h-3.5" />
                  Shop Coupons ({vendorCoupons.length})
                </button>
              </div>

              {qaCouponSub === 'qa' ? (
                <div className="space-y-4">
                  <div className="rounded-xl bg-emerald-50/70 dark:bg-[#0D2B1B] border border-emerald-200 dark:border-[#1A3E2A] p-3.5 text-xs text-slate-700 dark:text-emerald-100/85 flex items-center gap-2">
                    <Lock className="w-4 h-4 text-[#16A34A] shrink-0" />
                    Privacy filter active: never share phone numbers, WhatsApp, or emails in Q&amp;A
                    replies.
                  </div>
                  {questions.length === 0 ? (
                    <div className="p-10 text-center bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] rounded-xl text-sm text-slate-500">
                      No customer questions yet.
                    </div>
                  ) : (
                    questions.map((item) => (
                      <div
                        key={item.id}
                        className="bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] rounded-xl p-5 space-y-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {item.customerName} on{' '}
                            <span className="text-[#16A34A] dark:text-[#22C55E]">
                              {item.productNameEn}
                            </span>
                          </span>
                          <span
                            className={`uppercase font-bold ${item.status === 'answered' ? 'text-[#16A34A]' : 'text-amber-600'}`}
                          >
                            {item.status}
                          </span>
                        </div>
                        <p className="text-sm text-slate-700 dark:text-slate-200">
                          {item.questionText}
                        </p>
                        {item.replyText && (
                          <p className="text-xs p-2.5 rounded-lg bg-[#DCFCE7]/50 dark:bg-[#16A34A]/15 text-slate-800 dark:text-emerald-100">
                            Your reply: {item.replyText}
                          </p>
                        )}
                        <div className="flex gap-2">
                          <input
                            value={replyDrafts[item.id] ?? ''}
                            onChange={(e) =>
                              setReplyDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                            }
                            placeholder="Write a helpful public answer (no contact info)..."
                            className="flex-1 h-9 px-3 rounded-lg text-xs bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                          />
                          <button
                            type="button"
                            onClick={() => void handleReplyQuestion(item.id)}
                            className="px-3.5 h-9 rounded-lg bg-[#16A34A] text-white text-xs font-semibold inline-flex items-center gap-1"
                          >
                            <Send className="w-3.5 h-3.5" /> Reply
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  <form
                    onSubmit={handleCreateCoupon}
                    className="lg:col-span-5 bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] rounded-2xl p-5 space-y-3 text-xs"
                  >
                    <h2 className="font-display font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                      <Tag className="w-4 h-4 text-[#16A34A]" /> Create Shop-Only Coupon
                    </h2>
                    <p className="text-slate-500 dark:text-emerald-100/65">
                      Valid strictly on items sold by {vendor?.shopName}.
                    </p>
                    <input
                      required
                      value={couponForm.code}
                      onChange={(e) =>
                        setCouponForm({ ...couponForm, code: e.target.value.toUpperCase() })
                      }
                      placeholder="Code (e.g. MYSHOP10)"
                      className="w-full h-10 px-3 rounded-lg font-mono uppercase bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] text-sm"
                    />
                    <div className="grid grid-cols-3 gap-2">
                      <label className="block">
                        Discount %
                        <input
                          type="number"
                          min={1}
                          max={50}
                          value={couponForm.discountPercent}
                          onChange={(e) =>
                            setCouponForm({
                              ...couponForm,
                              discountPercent: Number(e.target.value),
                            })
                          }
                          className="mt-1 w-full h-9 px-2 rounded-lg font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                        />
                      </label>
                      <label className="block">
                        Min Spend (৳)
                        <input
                          type="number"
                          min={0}
                          value={couponForm.minOrderAmount}
                          onChange={(e) =>
                            setCouponForm({
                              ...couponForm,
                              minOrderAmount: Number(e.target.value),
                            })
                          }
                          className="mt-1 w-full h-9 px-2 rounded-lg font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                        />
                      </label>
                      <label className="block">
                        Max Cap (৳)
                        <input
                          type="number"
                          min={0}
                          value={couponForm.maxDiscount}
                          onChange={(e) =>
                            setCouponForm({ ...couponForm, maxDiscount: Number(e.target.value) })
                          }
                          className="mt-1 w-full h-9 px-2 rounded-lg font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                        />
                      </label>
                    </div>
                    <button
                      type="submit"
                      className="w-full py-2.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white font-semibold text-sm"
                    >
                      Create Vendor Coupon
                    </button>
                  </form>

                  <div className="lg:col-span-7 bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] rounded-2xl divide-y divide-slate-100 dark:divide-[#1A3E2A]">
                    {vendorCoupons.length === 0 ? (
                      <p className="p-8 text-center text-sm text-slate-500">
                        No vendor coupons yet.
                      </p>
                    ) : (
                      vendorCoupons.map((c) => (
                        <div
                          key={c.id}
                          className="p-4 flex items-center justify-between gap-3 text-sm"
                        >
                          <div>
                            <p className="font-mono font-bold text-[#16A34A] dark:text-[#22C55E]">
                              {c.code}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-emerald-100/65">
                              {c.descriptionEn}
                            </p>
                          </div>
                          <div className="text-right text-xs font-mono tabular-nums">
                            <p className="font-bold text-slate-900 dark:text-white">
                              {c.discountPercent}% OFF
                            </p>
                            <p className="text-slate-500">Min ৳{c.minOrderAmount}</p>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SHOP SETTINGS */}
          {tab === 'settings' && vendor && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
              <form
                onSubmit={(e) => void handleSaveSettings(e, 'Shop profile settings saved!')}
                className="xl:col-span-7 bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] rounded-2xl p-6 space-y-4"
              >
                <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                  Shop Profile &amp; Storefront
                </h2>
                <label className="block text-xs font-medium text-slate-700 dark:text-emerald-100/85">
                  Shop Name
                  <input
                    value={settingsForm.shopName}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, shopName: e.target.value })
                    }
                    className="mt-1 w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-[#245339] bg-slate-50 dark:bg-[#072114] text-sm"
                  />
                </label>
                <div className="space-y-2">
                  <p className="text-xs font-medium text-slate-700 dark:text-emerald-100/85">
                    Shop Logo (shown on your public storefront)
                  </p>
                  <div className="flex items-center gap-4">
                    <div className="w-16 h-16 rounded-xl border border-slate-200 dark:border-[#245339] bg-slate-50 dark:bg-[#072114] overflow-hidden flex items-center justify-center shrink-0">
                      {settingsForm.logoUrl ? (
                        <img
                          src={settingsForm.logoUrl}
                          alt="Shop logo preview"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="font-display font-bold text-lg text-slate-400 dark:text-emerald-100/50">
                          {shopInitial}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="cursor-pointer px-3.5 py-2 rounded-lg border border-slate-300 dark:border-[#245339] text-xs font-semibold text-slate-700 dark:text-emerald-100 hover:border-[#16A34A]">
                        Upload Logo
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="hidden"
                          onChange={handleLogoFileChange}
                        />
                      </label>
                      {settingsForm.logoUrl && (
                        <button
                          type="button"
                          onClick={() => setSettingsForm((prev) => ({ ...prev, logoUrl: '' }))}
                          className="px-3.5 py-2 rounded-lg border border-red-300 dark:border-red-900 text-xs font-semibold text-red-600 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/30"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-emerald-100/60">
                    PNG, JPG or WEBP, up to 1 MB. Click Save Shop Settings to apply.
                  </p>
                </div>
                <label className="block text-xs font-medium text-slate-700 dark:text-emerald-100/85">
                  Pickup &amp; Warehouse Address (Private - hidden from customers)
                  <input
                    value={settingsForm.address}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, address: e.target.value })
                    }
                    className="mt-1 w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-[#245339] bg-slate-50 dark:bg-[#072114] text-sm"
                  />
                </label>
                <label className="block text-xs font-medium text-slate-700 dark:text-emerald-100/85">
                  Public Storefront Banner Note
                  <textarea
                    rows={3}
                    value={settingsForm.bannerNote}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, bannerNote: e.target.value })
                    }
                    placeholder="e.g. Official warranty on all gadgets with 24h Dhaka dispatch."
                    className="mt-1 w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-[#245339] bg-slate-50 dark:bg-[#072114] text-sm"
                  />
                </label>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="submit"
                    disabled={savingSettings}
                    className="px-6 py-2.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-sm font-semibold disabled:opacity-60"
                  >
                    {savingSettings ? 'Saving...' : 'Save Shop Settings'}
                  </button>
                  <button
                    type="button"
                    onClick={() => selectTab('delivery_telegram')}
                    className="px-4 py-2.5 rounded-lg border border-slate-300 dark:border-[#245339] text-xs font-semibold text-slate-700 dark:text-emerald-100 hover:border-[#16A34A]"
                  >
                    Configure Delivery &amp; Telegram →
                  </button>
                </div>
              </form>

              <div className="xl:col-span-5 space-y-4">
                <div className="bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] rounded-2xl p-6 space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-xl bg-[#05190E] dark:bg-[#16A34A] text-white font-display font-bold text-lg flex items-center justify-center shrink-0 overflow-hidden">
                      {settingsForm.logoUrl ? (
                        <img
                          src={settingsForm.logoUrl}
                          alt={vendor.shopName}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        shopInitial
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="font-display font-bold text-base text-slate-900 dark:text-white truncate">
                        {vendor.shopName}
                      </p>
                      <p className="text-xs text-[#16A34A] dark:text-[#22C55E] inline-flex items-center gap-1 font-semibold">
                        <BadgeCheck className="w-3.5 h-3.5" />
                        {isVerified ? 'Verified Seller' : vendor.status}
                      </p>
                    </div>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-emerald-100/80 leading-relaxed">
                    {settingsForm.bannerNote ||
                      'Add a short banner note to highlight warranty, authenticity, and fast delivery on your public store page.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate({ view: 'seller', slug: vendor.slug })}
                    className="w-full py-2.5 rounded-lg bg-[#DCFCE7] dark:bg-[#163E28] text-[#15803D] dark:text-[#22C55E] text-xs font-bold inline-flex items-center justify-center gap-1.5"
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> Preview Public Storefront
                  </button>
                </div>

                <div className="bg-emerald-50/70 dark:bg-[#0D2B1B] border border-emerald-200 dark:border-[#1A3E2A] rounded-2xl p-5 space-y-2 text-xs">
                  <p className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-[#16A34A]" /> Seller Privacy Protected
                  </p>
                  <p className="text-slate-600 dark:text-emerald-100/75 leading-relaxed">
                    Customers only see your shop name, Verified badge, rating, total sold, and
                    city/area. Your phone number, email, Telegram Chat ID, full warehouse address,
                    and trade license remain strictly private.
                  </p>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* MANAGE SUB-ORDER MODAL */}
      {manageOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 print:hidden">
          <div className="fixed inset-0 bg-black/60" onClick={() => setManageOrder(null)} />
          <div className="relative w-full max-w-xl max-h-[90vh] overflow-y-auto bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] rounded-2xl p-6 space-y-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white font-mono">
                    {manageOrder.subOrderCode}
                  </h3>
                  <span
                    className={`px-2 py-0.5 rounded text-[11px] font-semibold uppercase ${STATUS_BADGE[manageOrder.status]}`}
                  >
                    {manageOrder.status}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-emerald-100/65 mt-0.5">
                  Manage fulfillment, courier tracking, and invoice printing.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setManageOrder(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-[#072114]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-xl bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <p className="text-[10px] uppercase font-semibold text-slate-400">Customer</p>
                <p className="font-semibold text-slate-900 dark:text-white mt-0.5">
                  {manageOrder.customerName}
                </p>
                <p className="font-mono text-slate-600 dark:text-emerald-100/80">
                  {manageOrder.customerPhone}
                </p>
                <p className="text-slate-500 dark:text-emerald-100/65 mt-0.5">
                  {manageOrder.shippingAddress}, {manageOrder.district}
                </p>
              </div>
              <div className="sm:text-right font-mono tabular-nums">
                <p className="text-[10px] uppercase font-sans font-semibold text-slate-400">
                  Payment &amp; Earnings
                </p>
                <p className="font-bold uppercase text-slate-900 dark:text-white mt-0.5">
                  {manageOrder.paymentMethod || 'COD'}{' '}
                  {manageOrder.paymentStatus ? `· ${manageOrder.paymentStatus}` : ''}
                </p>
                {manageOrder.trxId && (
                  <p className="text-[#16A34A] dark:text-[#22C55E]">TrxID: {manageOrder.trxId}</p>
                )}
                <p className="text-slate-500 mt-1">
                  Net: <strong className="text-[#16A34A]">{formatBDT(manageOrder.vendorEarning, lang)}</strong>
                </p>
              </div>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-[#1A3E2A] border border-slate-200 dark:border-[#1A3E2A] rounded-xl px-4 text-xs">
              {(manageOrder.itemsJson ?? []).map((it, idx) => (
                <div key={idx} className="py-2.5 flex items-center justify-between gap-3">
                  <span className="text-slate-800 dark:text-emerald-50">
                    <strong>{it.quantity}×</strong> {it.nameEn}{' '}
                    {it.variantLabel && <span className="text-slate-400">({it.variantLabel})</span>}
                  </span>
                  <span className="font-mono tabular-nums shrink-0">
                    {formatBDT(it.lineTotal, lang)}
                  </span>
                </div>
              ))}
              <div className="py-2.5 flex justify-between font-mono tabular-nums text-slate-500">
                <span>Commission ({manageOrder.commissionPercent}%)</span>
                <span className="text-amber-600">
                  -{formatBDT(manageOrder.commissionAmount, lang)}
                </span>
              </div>
              <div className="py-2.5 flex justify-between font-mono font-bold tabular-nums text-[#16A34A] dark:text-[#22C55E]">
                <span>Net Seller Earning</span>
                <span>{formatBDT(manageOrder.vendorEarning, lang)}</span>
              </div>
            </div>

            {/* Inline Courier Handover when shipping */}
            {manageCourierMode && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!manageTrackingCode.trim()) return;
                  void handleStatusChange(manageOrder.id, 'shipped', {
                    courierName: manageCourierName,
                    trackingCode: manageTrackingCode.trim(),
                  });
                }}
                className="rounded-xl bg-emerald-50/60 dark:bg-[#072114] border border-[#16A34A]/40 p-4 space-y-3 text-xs"
              >
                <p className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Truck className="w-4 h-4 text-[#16A34A]" /> Enter Courier Tracking to Ship
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block font-medium">
                    Courier Name *
                    <select
                      value={manageCourierName}
                      onChange={(e) => setManageCourierName(e.target.value)}
                      className="mt-1 w-full h-9 px-2.5 rounded-lg bg-white dark:bg-[#0D2B1B] border border-slate-300 dark:border-[#245339]"
                    >
                      {COURIER_OPTIONS.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block font-medium">
                    Tracking Code *
                    <input
                      required
                      minLength={3}
                      value={manageTrackingCode}
                      onChange={(e) => setManageTrackingCode(e.target.value)}
                      placeholder="e.g. STD-DG-204109"
                      className="mt-1 w-full h-9 px-2.5 rounded-lg font-mono bg-white dark:bg-[#0D2B1B] border border-slate-300 dark:border-[#245339]"
                    />
                  </label>
                </div>
                <div className="flex gap-2 justify-end">
                  <button
                    type="button"
                    onClick={() => setManageCourierMode(false)}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-[#245339] font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 rounded-lg bg-[#16A34A] text-white font-semibold"
                  >
                    Confirm &amp; Mark Shipped
                  </button>
                </div>
              </form>
            )}

            {/* Status progression actions */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-[#1A3E2A]">
              <button
                type="button"
                onClick={() => setInvoiceOrder(manageOrder)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-[#245339] text-xs font-semibold hover:border-[#16A34A]"
              >
                <Printer className="w-3.5 h-3.5" /> Printable Invoice
              </button>
              <div className="flex flex-wrap gap-2">
                {manageOrder.status === 'pending' && (
                  <button
                    type="button"
                    onClick={() => void handleStatusChange(manageOrder.id, 'accepted')}
                    className="px-3.5 py-2 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-semibold"
                  >
                    Accept
                  </button>
                )}
                {(manageOrder.status === 'pending' || manageOrder.status === 'accepted') && (
                  <button
                    type="button"
                    onClick={() => void handleStatusChange(manageOrder.id, 'packed')}
                    className="px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
                  >
                    Mark Packed
                  </button>
                )}
                {manageOrder.status === 'packed' && (
                  <button
                    type="button"
                    onClick={() => setManageCourierMode(true)}
                    className="px-3.5 py-2 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <Truck className="w-3.5 h-3.5" /> Ship with Courier
                  </button>
                )}
                {manageOrder.status === 'shipped' && (
                  <button
                    type="button"
                    onClick={() => void handleStatusChange(manageOrder.id, 'delivered')}
                    className="px-3.5 py-2 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Mark Delivered
                  </button>
                )}
                {manageOrder.status !== 'delivered' && manageOrder.status !== 'cancelled' && (
                  <button
                    type="button"
                    onClick={() => void handleStatusChange(manageOrder.id, 'cancelled')}
                    className="px-3.5 py-2 rounded-lg border border-red-300 dark:border-red-800 text-red-600 dark:text-red-400 text-xs font-semibold"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* DIRECT SHIP WITH COURIER MODAL */}
      {shipTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 print:hidden">
          <div className="fixed inset-0 bg-black/55" onClick={() => setShipTarget(null)} />
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!trackingCode.trim()) return;
              void handleStatusChange(shipTarget.id, 'shipped', {
                courierName,
                trackingCode: trackingCode.trim(),
              });
            }}
            className="relative w-full max-w-md bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] rounded-2xl p-6 space-y-4 shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setShipTarget(null)}
              className="absolute top-4 right-4 text-slate-400"
            >
              <X className="w-5 h-5" />
            </button>
            <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white flex items-center gap-2">
              <Truck className="w-5 h-5 text-[#16A34A]" /> Ship Sub-Order
            </h3>
            <p className="text-xs text-slate-500">
              {shipTarget.subOrderCode} · Courier name &amp; tracking code are shown immediately in
              the customer Order Tracker.
            </p>
            <label className="block text-xs font-medium text-slate-700 dark:text-emerald-100">
              Courier Name *
              <select
                value={courierName}
                onChange={(e) => setCourierName(e.target.value)}
                className="mt-1 w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] text-sm"
              >
                {COURIER_OPTIONS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-medium text-slate-700 dark:text-emerald-100">
              Tracking Code *
              <input
                required
                minLength={3}
                value={trackingCode}
                onChange={(e) => setTrackingCode(e.target.value)}
                placeholder="e.g. STD-DG-204109"
                className="mt-1 w-full h-10 px-3 rounded-lg font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] text-sm"
              />
            </label>
            <button
              type="submit"
              className="w-full py-2.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-sm font-semibold"
            >
              Confirm Handover &amp; Mark Shipped
            </button>
          </form>
        </div>
      )}

      {/* PRINTABLE INVOICE MODAL */}
      {invoiceOrder && vendor && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 print:static print:p-0 print:block">
          <div
            className="fixed inset-0 bg-black/60 print:hidden"
            onClick={() => setInvoiceOrder(null)}
          />
          <div className="relative w-full max-w-2xl max-h-[92vh] overflow-y-auto bg-white text-slate-900 rounded-2xl shadow-2xl p-6 sm:p-8 space-y-6 print:max-w-none print:max-h-none print:shadow-none print:rounded-none print:p-8">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <p className="font-display font-bold text-xl text-[#05190E]">
                  Digi<span className="text-[#16A34A]">Shop</span> Seller Invoice
                </p>
                <p className="text-xs text-slate-500 mt-0.5">{vendor.shopName}</p>
                {(promo?.dbidNumber || promo?.tradeLicenseRef || promo?.tinRef) && (
                  <div className="flex flex-wrap gap-1 mt-1.5 text-[10px] font-mono">
                    {promo?.dbidNumber && (
                      <span className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-[#15803D]">
                        DBID: {promo.dbidNumber}
                      </span>
                    )}
                    {promo?.tradeLicenseRef && (
                      <span className="px-1.5 py-0.5 rounded bg-slate-50 border border-slate-200 text-slate-600">
                        Trade Lic: {promo.tradeLicenseRef}
                      </span>
                    )}
                    {promo?.tinRef && (
                      <span className="px-1.5 py-0.5 rounded bg-slate-50 border border-slate-200 text-slate-600">
                        e-TIN: {promo.tinRef}
                      </span>
                    )}
                  </div>
                )}
              </div>
              <div className="text-right font-mono text-xs">
                <p className="font-bold text-sm text-[#05190E]">{invoiceOrder.subOrderCode}</p>
                <p className="text-slate-500">
                  {new Date(invoiceOrder.createdAt).toLocaleDateString()}
                </p>
                <span className="inline-block mt-1 px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 uppercase text-[10px] font-bold">
                  {invoiceOrder.status}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-0.5">
                <p className="text-[10px] uppercase font-bold text-slate-400">Bill / Ship To</p>
                <p className="font-bold text-sm text-slate-900">{invoiceOrder.customerName}</p>
                <p className="font-mono text-slate-700">{invoiceOrder.customerPhone}</p>
                <p className="text-slate-600">
                  {invoiceOrder.shippingAddress}, {invoiceOrder.district}
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-0.5">
                <p className="text-[10px] uppercase font-bold text-slate-400">
                  Payment &amp; Dispatch
                </p>
                <p className="font-mono uppercase font-semibold text-slate-900">
                  {invoiceOrder.paymentMethod || 'COD'}{' '}
                  {invoiceOrder.paymentStatus ? `(${invoiceOrder.paymentStatus})` : ''}
                </p>
                {invoiceOrder.trxId && (
                  <p className="font-mono text-[#16A34A]">TrxID: {invoiceOrder.trxId}</p>
                )}
                <p className="text-slate-600 font-mono">
                  Courier:{' '}
                  {invoiceOrder.courierName
                    ? `${invoiceOrder.courierName} · ${invoiceOrder.trackingCode || ''}`
                    : 'Pending assignment'}
                </p>
              </div>
            </div>

            <table className="w-full text-left text-xs border-collapse">
              <thead className="border-y border-slate-200 bg-slate-50 text-slate-500 uppercase">
                <tr>
                  <th className="py-2.5 px-3">Item</th>
                  <th className="py-2.5 px-2 text-right">Qty</th>
                  <th className="py-2.5 px-3 text-right">Unit</th>
                  <th className="py-2.5 px-3 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(invoiceOrder.itemsJson ?? []).map((it, idx) => (
                  <tr key={idx}>
                    <td className="py-2.5 px-3 font-medium text-slate-900">
                      {it.nameEn}
                      {it.variantLabel && (
                        <span className="text-slate-400"> ({it.variantLabel})</span>
                      )}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums">{it.quantity}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {formatBDT(it.unitPrice, lang)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-semibold tabular-nums">
                      {formatBDT(it.lineTotal, lang)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="flex justify-end">
              <div className="w-full max-w-xs space-y-1.5 text-xs font-mono tabular-nums">
                <div className="flex justify-between text-slate-600">
                  <span>Items Subtotal</span>
                  <span>{formatBDT(invoiceOrder.subtotal, lang)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Delivery Fee</span>
                  <span>
                    {invoiceOrder.freeDeliveryApplied
                      ? 'FREE'
                      : formatBDT(invoiceOrder.deliveryFee, lang)}
                  </span>
                </div>
                <div className="flex justify-between text-amber-700">
                  <span>Commission ({invoiceOrder.commissionPercent}%)</span>
                  <span>-{formatBDT(invoiceOrder.commissionAmount, lang)}</span>
                </div>
                <div className="flex justify-between pt-2 border-t border-slate-200 font-bold text-sm text-[#16A34A]">
                  <span>Net Seller Earning</span>
                  <span>{formatBDT(invoiceOrder.vendorEarning, lang)}</span>
                </div>
              </div>
            </div>

            <div className="text-center text-[11px] text-slate-500 pt-3 border-t border-slate-100">
              After-Sales Warranty &amp; Support: {promo?.officialHotline || promo?.supportPhone || '+8801924437817'} · {promo?.supportHoursEn || 'Sat–Thu, 9:00 AM – 10:00 PM'}
            </div>

            <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-200 print:hidden">
              <button
                type="button"
                onClick={() => setInvoiceOrder(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-semibold"
              >
                <Printer className="w-3.5 h-3.5" /> Print Invoice
              </button>
            </div>
          </div>
        </div>
      )}

      {labelOrders && (
        <AdminShippingLabelModal
          labels={labelOrders}
          lang={lang}
          onClose={() => setLabelOrders(null)}
        />
      )}
    </div>
  );
}
