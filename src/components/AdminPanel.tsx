import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  Bell,
  BookOpen,
  CheckCircle2,
  Clock,
  FileCheck2,
  FileText,
  FolderTree,
  HardDrive,
  History,
  LayoutDashboard,
  LayoutTemplate,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Package,
  Plus,
  Printer,
  Rocket,
  RotateCcw,
  Search,
  Send,
  Settings,
  Shield,
  ShieldCheck,
  ShoppingBag,
  Store,
  Sun,
  Trash2,
  TrendingUp,
  Truck,
  UserPlus,
  Wallet,
  Webhook,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { formatBDT, orderStatusLabel } from '../shared/i18n.ts';
import type {
  AdminAnalyticsRange,
  AdminOverviewDTO,
  AdminSubOrderRowDTO,
  AuditLogDTO,
  BannerDTO,
  BoostPricingMatrix,
  BoostStatus,
  BoostZone,
  BrandDTO,
  CategoryDTO,
  Language,
  NotificationLogDTO,
  OrderDTO,
  OrderStatus,
  ProductDTO,
  ProductQuestionDTO,
  PromoSettings,
  ReturnRequestDTO,
  ReturnStatus,
  SponsoredSlotDTO,
  TelegramSettingsDTO,
  TrustBadgeItem,
  UserDTO,
  UserPermissions,
  UserRole,
  VendorDTO,
  VendorPayoutDTO,
  VendorStatus,
} from '../shared/types.ts';
import { AdminOverviewView } from './admin/AdminOverviewView.tsx';
import { AdminHeroBannersEditor } from './AdminHeroBannersEditor.tsx';
import { AdminStoreComplianceView } from './admin/AdminStoreComplianceView.tsx';
import { AdminIntegrationsView } from './admin/AdminIntegrationsView.tsx';
import { AdminShippingLabelModal, type ShippingLabelOrder } from './admin/AdminShippingLabelModal.tsx';
import { AdminSecurityView } from './admin/AdminSecurityView.tsx';
import { AdminVendorProfileModal } from './admin/AdminVendorProfileModal.tsx';
import {
  AdminBackupsView,
  AdminDocsHubView,
  AdminMarketingView,
  AdminSystemHealthView,
} from './admin/AdminMarketingHealthView.tsx';
import {
  AdminCsvImportExportPanel,
  AdminOrderTimelineEditModal,
  AdminStockHistoryPanel,
  AdminTrashPanel,
} from './admin/AdminProductsExtras.tsx';
import { BrandLogo } from './BrandLogo.tsx';
import { ProductFormEditor } from './ProductFormEditor.tsx';

type AdminTab =
  | 'overview'
  | 'orders'
  | 'products'
  | 'taxonomy'
  | 'vendors'
  | 'boosts'
  | 'returns'
  | 'integrations'
  | 'marketing'
  | 'users'
  | 'security'
  | 'audit'
  | 'health'
  | 'backups'
  | 'docs'
  | 'settings';

type IncomingAdminTab = AdminTab | 'cms' | 'questions' | 'notifications';
type ProductsSubTab = 'catalog' | 'qa' | 'stock_history' | 'trash';
type SettingsSubTab = 'cms' | 'compliance' | 'telegram' | 'boost_pricing';

interface AdminPanelProps {
  user: UserDTO;
  lang: Language;
  darkMode: boolean;
  initialTab?: IncomingAdminTab;
  onToggleLang: () => void;
  onToggleDark: () => void;
  onLogout: () => Promise<void> | void;
  onStorefrontChanged: () => Promise<void>;
  onExit: () => void;
  onToast: (msg: string) => void;
}

const PERM_KEYS: Array<{ key: keyof UserPermissions; label: string }> = [
  { key: 'canManageProducts', label: 'Products' },
  { key: 'canManageCategories', label: 'Categories' },
  { key: 'canManageOrders', label: 'Orders' },
  { key: 'canViewReports', label: 'Reports' },
  { key: 'canDeleteRecords', label: 'Delete' },
];

function resolveInitialTab(raw?: IncomingAdminTab): {
  tab: AdminTab;
  productsSub: ProductsSubTab;
  settingsSub: SettingsSubTab;
} {
  if (raw === 'questions') return { tab: 'products', productsSub: 'qa', settingsSub: 'cms' };
  if (raw === 'notifications') return { tab: 'settings', productsSub: 'catalog', settingsSub: 'telegram' };
  if (raw === 'cms') return { tab: 'settings', productsSub: 'catalog', settingsSub: 'cms' };
  return { tab: raw ?? 'overview', productsSub: 'catalog', settingsSub: 'cms' };
}

export function AdminPanel({
  user,
  lang,
  darkMode,
  initialTab = 'overview',
  onToggleLang,
  onToggleDark,
  onLogout,
  onStorefrontChanged,
  onExit,
  onToast,
}: AdminPanelProps) {
  const isAdmin = user.role === 'admin';
  const initResolved = resolveInitialTab(initialTab);
  const [tab, setTab] = useState<AdminTab>(initResolved.tab);
  const [productsSubTab, setProductsSubTab] = useState<ProductsSubTab>(initResolved.productsSub);
  const [settingsSubTab, setSettingsSubTab] = useState<SettingsSubTab>(initResolved.settingsSub);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const [analyticsRange, setAnalyticsRange] = useState<AdminAnalyticsRange>('7d');
  const [rangeLoading, setRangeLoading] = useState(false);
  const [selectedSubOrder, setSelectedSubOrder] = useState<AdminSubOrderRowDTO | null>(null);

  const [overview, setOverview] = useState<AdminOverviewDTO | null>(null);
  const [products, setProducts] = useState<ProductDTO[]>([]);
  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [brands, setBrands] = useState<BrandDTO[]>([]);
  const [orders, setOrders] = useState<OrderDTO[]>([]);
  const [questions, setQuestions] = useState<ProductQuestionDTO[]>([]);
  const [banners, setBanners] = useState<BannerDTO[]>([]);
  const [promo, setPromo] = useState<PromoSettings | null>(null);
  const [trustBadges, setTrustBadges] = useState<TrustBadgeItem[]>([]);
  const [usersList, setUsersList] = useState<Array<UserDTO & { createdAt?: string }>>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogDTO[]>([]);
  const [orderFilter, setOrderFilter] = useState<string>('all');
  const [invoiceOrder, setInvoiceOrder] = useState<OrderDTO | null>(null);
  const [editingProduct, setEditingProduct] = useState<Partial<ProductDTO> | null>(null);
  const [loading, setLoading] = useState(true);

  // Bulk product selection
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [bulkStock, setBulkStock] = useState<string>('');
  const [bulkPriceDelta, setBulkPriceDelta] = useState<string>('');

  // Bulk order management, labels & timeline modal
  const [selectedOrderIds, setSelectedOrderIds] = useState<number[]>([]);
  const [bulkOrderStatus, setBulkOrderStatus] = useState<OrderStatus>('confirmed');
  const [labelOrders, setLabelOrders] = useState<ShippingLabelOrder[] | null>(null);
  const [timelineOrder, setTimelineOrder] = useState<OrderDTO | null>(null);

  // Taxonomy creation
  const [newCatNameEn, setNewCatNameEn] = useState('');
  const [newCatNameBn, setNewCatNameBn] = useState('');
  const [newCatParentId, setNewCatParentId] = useState<string>('');
  const [newCatMetaTitle, setNewCatMetaTitle] = useState('');
  const [newCatMetaDesc, setNewCatMetaDesc] = useState('');
  const [newCatMetaKeywords, setNewCatMetaKeywords] = useState('');
  const [editingCatSeoId, setEditingCatSeoId] = useState<number | null>(null);
  const [editCatSeo, setEditCatSeo] = useState({ metaTitle: '', metaDescription: '', metaKeywords: '' });
  const [newBrandName, setNewBrandName] = useState('');
  const [newBrandCountry, setNewBrandCountry] = useState('');

  // Q&A replies
  const [replyDrafts, setReplyDrafts] = useState<Record<number, string>>({});

  // Create user form
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserRole, setNewUserRole] = useState<UserRole>('moderator');

  // Multi-vendor, Escrow, Sponsored & Returns state
  const [vendorsList, setVendorsList] = useState<Array<VendorDTO & { grossSales?: number; totalCommission?: number; pendingEscrow?: number; totalRefunds?: number; boostSpend?: number; totalPaidOut?: number; netPayable?: number }>>([]);
  const [payoutsList, setPayoutsList] = useState<VendorPayoutDTO[]>([]);
  const [selectedVendorId, setSelectedVendorId] = useState<number | null>(null);
  const [notifLogs, setNotifLogs] = useState<NotificationLogDTO[]>([]);
  const [tgSettings, setTgSettings] = useState<TelegramSettingsDTO>({ botToken: '', webhookEnabled: false, defaultCommissionPercent: 10 });
  const [payoutForm, setPayoutForm] = useState({ vendorId: 0, amount: '', method: 'bkash' as 'bkash' | 'nagad' | 'bank', reference: '', note: '' });
  const [boostsList, setBoostsList] = useState<SponsoredSlotDTO[]>([]);
  const [boostPricing, setBoostPricing] = useState<BoostPricingMatrix>({
    hero_banner: { '3': 1500, '7': 3000, '30': 9000 },
    flash_sale: { '3': 800, '7': 1600, '30': 4800 },
    featured_product: { '3': 500, '7': 1000, '30': 3000 },
    category_spotlight: { '3': 900, '7': 1800, '30': 5400 },
  });
  const [returnsList, setReturnsList] = useState<ReturnRequestDTO[]>([]);
  const [returnNotes, setReturnNotes] = useState<Record<number, string>>({});

  const refreshAll = useCallback(async (rangeOverride?: AdminAnalyticsRange) => {
    const activeRange = rangeOverride ?? analyticsRange;
    setLoading(true);
    try {
      const [ov, pr, tx, od, qRes, al, retRes] = await Promise.all([
        apiFetch<AdminOverviewDTO>(`/api/admin/overview?range=${activeRange}`),
        apiFetch<{ products: ProductDTO[] }>('/api/admin/products'),
        apiFetch<{ categories: CategoryDTO[]; brands: BrandDTO[] }>('/api/admin/taxonomy'),
        apiFetch<{ orders: OrderDTO[] }>(`/api/admin/orders?status=${orderFilter}`),
        apiFetch<{ questions: ProductQuestionDTO[] }>('/api/admin/questions').catch(() => ({ questions: [] })),
        apiFetch<{ logs: AuditLogDTO[] }>('/api/admin/audit-logs').catch(() => ({ logs: [] })),
        apiFetch<{ returns: ReturnRequestDTO[] }>('/api/admin/returns').catch(() => ({ returns: [] })),
      ]);
      setOverview(ov);
      setProducts(pr.products);
      setCategories(tx.categories);
      setBrands(tx.brands);
      setOrders(od.orders);
      setQuestions(qRes.questions);
      setAuditLogs(al.logs);
      setReturnsList(retRes.returns);

      if (isAdmin) {
        const [cm, usr, vRes, nRes, tRes, bRes] = await Promise.all([
          apiFetch<{ banners: BannerDTO[]; promo: PromoSettings; trustBadges: TrustBadgeItem[]; categories: CategoryDTO[] }>('/api/admin/cms'),
          apiFetch<{ users: Array<UserDTO & { createdAt?: string }> }>('/api/admin/users'),
          apiFetch<{ vendors: typeof vendorsList; payouts: VendorPayoutDTO[] }>('/api/admin/vendors').catch(() => ({ vendors: [], payouts: [] })),
          apiFetch<{ logs: NotificationLogDTO[] }>('/api/admin/notifications').catch(() => ({ logs: [] })),
          apiFetch<{ settings: TelegramSettingsDTO }>('/api/admin/settings/telegram').catch(() => ({ settings: { botToken: '', webhookEnabled: false, defaultCommissionPercent: 10 } })),
          apiFetch<{ boosts: SponsoredSlotDTO[]; pricing: BoostPricingMatrix }>('/api/admin/boosts').catch(() => ({ boosts: [], pricing: boostPricing })),
        ]);
        setBanners(cm.banners);
        setPromo(cm.promo);
        setTrustBadges(cm.trustBadges);
        setUsersList(usr.users);
        setVendorsList(vRes.vendors);
        setPayoutsList(vRes.payouts);
        setNotifLogs(nRes.logs);
        setTgSettings(tRes.settings);
        setBoostsList(bRes.boosts);
        if (bRes.pricing) setBoostPricing(bRes.pricing);
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to load admin data');
    } finally {
      setLoading(false);
    }
  }, [analyticsRange, orderFilter, isAdmin]);

  useEffect(() => {
    void refreshAll();
  }, [orderFilter]);

  const handleRangeChange = async (next: AdminAnalyticsRange) => {
    setAnalyticsRange(next);
    setRangeLoading(true);
    try {
      const ov = await apiFetch<AdminOverviewDTO>(`/api/admin/overview?range=${next}`);
      setOverview(ov);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update chart range');
    } finally {
      setRangeLoading(false);
    }
  };

  const handleJumpTab = (target: string) => {
    if (target === 'settings-telegram') {
      setTab('settings');
      setSettingsSubTab('telegram');
    } else if (target === 'settings-cms') {
      setTab('settings');
      setSettingsSubTab('cms');
    } else if (target === 'products-qa') {
      setTab('products');
      setProductsSubTab('qa');
    } else {
      setTab(target as AdminTab);
    }
    setMobileNavOpen(false);
  };

  const handleOrderPatch = async (
    orderId: number,
    patch: { status?: OrderStatus; trxVerified?: boolean; deliveryAssignee?: string; paymentStatus?: string },
  ) => {
    try {
      await apiFetch(`/api/admin/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      onToast('Order updated');
      await refreshAll();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Update failed');
    }
  };

  const handleQuickStock = async (productId: number, stockQty: number) => {
    try {
      await apiFetch(`/api/admin/products/${productId}/stock`, {
        method: 'PATCH',
        body: JSON.stringify({ stockQty }),
      });
      onToast('Stock quantity updated');
      await refreshAll();
      await onStorefrontChanged();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Stock update failed');
    }
  };

  const handleApproveProduct = async (productId: number) => {
    try {
      await apiFetch(`/api/admin/products/${productId}/approve`, { method: 'PATCH' });
      onToast('Draft product approved & published');
      await refreshAll();
      await onStorefrontChanged();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Approval failed');
    }
  };

  const handleBulkUpdate = async () => {
    if (selectedIds.length === 0) return;
    const payload: Record<string, unknown> = { productIds: selectedIds };
    if (bulkStock.trim() !== '') payload.stockDelta = Number(bulkStock);
    if (bulkPriceDelta.trim() !== '') payload.pricePercentDelta = Number(bulkPriceDelta);
    if (payload.stockDelta === undefined && payload.pricePercentDelta === undefined) {
      onToast('Enter a stock delta or price % change first');
      return;
    }
    try {
      await apiFetch('/api/admin/products/bulk', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      onToast(`Updated ${selectedIds.length} products`);
      setSelectedIds([]);
      setBulkStock('');
      setBulkPriceDelta('');
      await refreshAll();
      await onStorefrontChanged();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Bulk update failed');
    }
  };

  const handleDeleteProduct = async (id: number) => {
    try {
      await apiFetch(`/api/admin/products/${id}`, { method: 'DELETE' });
      onToast('Product deleted');
      await refreshAll();
      await onStorefrontChanged();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const handleToggleCatHome = async (cat: CategoryDTO) => {
    try {
      await apiFetch(`/api/admin/categories/${cat.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ showOnHome: !cat.showOnHome }),
      });
      await refreshAll();
      await onStorefrontChanged();
      onToast(`${cat.nameEn} homepage visibility updated`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update category');
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatNameEn.trim()) return;
    try {
      await apiFetch('/api/admin/categories', {
        method: 'POST',
        body: JSON.stringify({
          nameEn: newCatNameEn.trim(),
          nameBn: newCatNameBn.trim() || newCatNameEn.trim(),
          parentId: newCatParentId ? Number(newCatParentId) : null,
          showOnHome: !newCatParentId,
          metaTitle: newCatMetaTitle.trim() || undefined,
          metaDescription: newCatMetaDesc.trim() || undefined,
          metaKeywords: newCatMetaKeywords.trim() || undefined,
        }),
      });
      setNewCatNameEn('');
      setNewCatNameBn('');
      setNewCatParentId('');
      setNewCatMetaTitle('');
      setNewCatMetaDesc('');
      setNewCatMetaKeywords('');
      await refreshAll();
      await onStorefrontChanged();
      onToast(newCatParentId ? 'Sub-category added' : 'Category added');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to add category');
    }
  };

  const handleSaveCategorySeo = async (catId: number) => {
    try {
      await apiFetch(`/api/admin/categories/${catId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          metaTitle: editCatSeo.metaTitle.trim(),
          metaDescription: editCatSeo.metaDescription.trim(),
          metaKeywords: editCatSeo.metaKeywords.trim(),
        }),
      });
      setEditingCatSeoId(null);
      await refreshAll();
      await onStorefrontChanged();
      onToast('Category SEO metadata updated');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update category SEO');
    }
  };

  const handleCreateBrand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBrandName.trim()) return;
    try {
      await apiFetch('/api/admin/brands', {
        method: 'POST',
        body: JSON.stringify({ name: newBrandName.trim(), country: newBrandCountry.trim() }),
      });
      setNewBrandName('');
      setNewBrandCountry('');
      await refreshAll();
      await onStorefrontChanged();
      onToast('Brand added');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to add brand');
    }
  };

  const handleReplyQuestion = async (qId: number) => {
    const replyText = (replyDrafts[qId] || '').trim();
    if (!replyText) return;
    try {
      await apiFetch(`/api/admin/questions/${qId}/reply`, {
        method: 'PATCH',
        body: JSON.stringify({ replyText }),
      });
      setReplyDrafts((prev) => ({ ...prev, [qId]: '' }));
      onToast('Reply published');
      await refreshAll();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Reply failed');
    }
  };

  const handleSaveCmsSettings = async () => {
    if (!promo) return;
    try {
      await apiFetch('/api/admin/cms/settings', {
        method: 'PUT',
        body: JSON.stringify({ promo, trustBadges }),
      });
      await onStorefrontChanged();
      await refreshAll();
      onToast('Storefront CMS settings saved');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'CMS save failed');
    }
  };

  const handleUpdateBanner = async (banner: BannerDTO) => {
    try {
      await apiFetch(`/api/admin/cms/banners/${banner.id}`, {
        method: 'PATCH',
        body: JSON.stringify(banner),
      });
      await onStorefrontChanged();
      await refreshAll();
      onToast('Hero banner updated');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Banner update failed');
    }
  };

  const handleCreateBanner = async () => {
    try {
      await apiFetch('/api/admin/cms/banners', {
        method: 'POST',
        body: JSON.stringify({
          badgeType: 'official',
          kickerEn: 'New Campaign',
          kickerBn: 'নতুন ক্যাম্পেইন',
          titleEn: 'Featured Tech Showcase.',
          titleBn: 'ফিচার্ড টেক কালেকশন।',
          subtitleEn: 'Highlight seasonal bundles, official offers, or verified vendor promotions.',
          subtitleBn: 'সিজনাল বান্ডেল, অফিসিয়াল অফার অথবা ভেরিফাইড ভেন্ডর প্রমোশন তুলে ধরুন।',
          ctaLabelEn: 'Shop Now',
          ctaLabelBn: 'এখনই কিনুন',
          ctaTarget: 'all',
          secondaryCtaLabelEn: 'Browse Deals',
          secondaryCtaLabelBn: 'অফার দেখুন',
          secondaryCtaTarget: 'deals',
          imageUrl: '/src/assets/images/hero_flagship_it_1797953973161.jpg',
          discountNoteEn: 'Limited Time',
          discountNoteBn: 'সীমিত সময়ের জন্য',
          sortOrder: banners.length + 1,
          isActive: false,
        }),
      });
      await onStorefrontChanged();
      await refreshAll();
      onToast('New campaign slide created (hidden until you activate it)');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to create slide');
    }
  };

  const handleDeleteBanner = async (id: number) => {
    try {
      await apiFetch(`/api/admin/cms/banners/${id}`, { method: 'DELETE' });
      await onStorefrontChanged();
      await refreshAll();
      onToast('Hero banner deleted');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to delete banner');
    }
  };

  const handleRoleChange = async (userId: number, role: UserRole) => {
    try {
      await apiFetch(`/api/admin/users/${userId}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      });
      await refreshAll();
      onToast('User role updated');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Role change failed');
    }
  };

  const handleTogglePermission = async (u: UserDTO, key: keyof UserPermissions) => {
    try {
      const next = { ...u.permissions, [key]: !u.permissions[key] };
      await apiFetch(`/api/admin/users/${u.id}/permissions`, {
        method: 'PATCH',
        body: JSON.stringify({ permissions: next }),
      });
      await refreshAll();
      onToast(`Updated ${u.name}'s ${key}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Permission update failed');
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUserName.trim() || !newUserEmail.trim()) return;
    try {
      await apiFetch('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify({
          name: newUserName.trim(),
          email: newUserEmail.trim(),
          role: newUserRole,
        }),
      });
      setNewUserName('');
      setNewUserEmail('');
      setNewUserRole('moderator');
      await refreshAll();
      onToast('Team user created');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'User creation failed');
    }
  };

  const handleVendorPatch = async (
    vendorId: number,
    patch: {
      status?: VendorStatus;
      isVerified?: boolean;
      commissionPercent?: number;
      freeDeliveryMinOrder?: number;
      reason?: string;
      rejectionReason?: string;
      adminNotes?: string;
    },
  ) => {
    try {
      const res = await apiFetch<{ message?: string; emailSent?: boolean; emailReason?: string | null }>(
        `/api/admin/vendors/${vendorId}`,
        { method: 'PATCH', body: JSON.stringify(patch) },
      );
      onToast(res.message || 'Vendor updated');
      await refreshAll();
      await onStorefrontChanged();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Vendor update failed');
    }
  };

  const handleRecordPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payoutForm.vendorId || !payoutForm.amount) return;
    try {
      await apiFetch(`/api/admin/vendors/${payoutForm.vendorId}/payouts`, {
        method: 'POST',
        body: JSON.stringify({
          amount: Number(payoutForm.amount),
          method: payoutForm.method,
          reference: payoutForm.reference.trim(),
          note: payoutForm.note.trim(),
        }),
      });
      setPayoutForm({ vendorId: 0, amount: '', method: 'bkash', reference: '', note: '' });
      onToast('Vendor payout recorded');
      await refreshAll();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Payout failed');
    }
  };

  const handleCategoryCommission = async (catId: number, value: string) => {
    try {
      await apiFetch(`/api/admin/categories/${catId}/commission`, {
        method: 'PATCH',
        body: JSON.stringify({ commissionPercent: value === '' ? null : Number(value) }),
      });
      onToast('Category commission updated');
      await refreshAll();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update commission');
    }
  };

  const handleSaveTelegram = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/settings/telegram', {
        method: 'PUT',
        body: JSON.stringify(tgSettings),
      });
      onToast('Telegram & commission settings saved');
      await refreshAll();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save Telegram settings');
    }
  };

  const handleSaveBoostPricing = async () => {
    try {
      await apiFetch('/api/admin/settings/boost-pricing', {
        method: 'PUT',
        body: JSON.stringify({ pricing: boostPricing }),
      });
      onToast('Sponsored placement pricing updated!');
      await refreshAll();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save boost pricing');
    }
  };

  const handleBoostAction = async (id: number, status: BoostStatus) => {
    try {
      await apiFetch(`/api/admin/boosts/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      onToast(`Boost slot #${id} marked ${status}`);
      await refreshAll();
      await onStorefrontChanged();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Boost action failed');
    }
  };

  const handleResolveReturn = async (id: number, status: ReturnStatus) => {
    try {
      await apiFetch(`/api/admin/returns/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, adminNote: (returnNotes[id] || '').trim() }),
      });
      onToast(`Return request #${id} marked ${status}`);
      await refreshAll();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Return action failed');
    }
  };

  const pendingReturnsCount = returnsList.filter((r) => r.status === 'pending').length;

  const toShippingLabel = (ord: OrderDTO): ShippingLabelOrder => ({
    code: ord.orderCode,
    shopName: 'DigiShop',
    customerName: ord.customerName,
    customerPhone: ord.customerPhone,
    shippingAddress: ord.shippingAddress,
    district: ord.district,
    courierName: ord.courierName || ord.deliveryAssignee || 'Steadfast',
    trackingCode: ord.trackingCode || ord.orderCode,
    codAmount: ord.paymentMethod === 'cod' ? ord.totalAmount : 0,
    isCod: ord.paymentMethod === 'cod',
    itemsSummary: (ord.items || []).map((i) => `${i.productNameEn} ×${i.quantity}`).join(', '),
    createdAt: ord.createdAt,
  });

  const handleBulkOrderStatus = async () => {
    if (selectedOrderIds.length === 0) return;
    try {
      await apiFetch('/api/admin/orders/bulk-status', {
        method: 'POST',
        body: JSON.stringify({ orderIds: selectedOrderIds, status: bulkOrderStatus }),
      });
      onToast(`Updated ${selectedOrderIds.length} orders to ${bulkOrderStatus}`);
      setSelectedOrderIds([]);
      await refreshAll();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Bulk order update failed');
    }
  };

  const handleBookCourier = async (orderId: number, courier: 'Steadfast' | 'Pathao' | 'RedX') => {
    try {
      const res = await apiFetch<{ trackingCode: string; courierCharge: number }>(
        `/api/admin/orders/${orderId}/courier/consignment`,
        { method: 'POST', body: JSON.stringify({ courierName: courier }) },
      );
      onToast(`${courier} booked: ${res.trackingCode} (৳${res.courierCharge})`);
      await refreshAll();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Courier booking failed');
    }
  };

  const navItems: Array<{
    id: AdminTab;
    label: string;
    labelBn: string;
    icon: typeof LayoutDashboard;
    adminOnly?: boolean;
    badge?: string;
    badgeTone?: 'emerald' | 'red';
  }> = [
    { id: 'overview', label: 'Overview', labelBn: 'ওভারভিউ', icon: LayoutDashboard },
    { id: 'orders', label: 'Orders & Sub-Orders', labelBn: 'অর্ডার ও সাব-অর্ডার', icon: ShoppingBag },
    { id: 'products', label: 'Products Catalog', labelBn: 'পণ্য ক্যাটালগ', icon: Package },
    { id: 'taxonomy', label: 'Categories & Brands', labelBn: 'ক্যাটাগরি ও ব্র্যান্ড', icon: FolderTree, adminOnly: true },
    { id: 'vendors', label: 'Vendors & Commissions', labelBn: 'বিক্রেতা ও কমিশন', icon: Store, adminOnly: true },
    {
      id: 'boosts',
      label: 'Sponsored Placements',
      labelBn: 'স্পন্সরড প্লেসমেন্ট',
      icon: Rocket,
      adminOnly: true,
      badge: 'New',
      badgeTone: 'emerald',
    },
    {
      id: 'returns',
      label: 'Return & Refunds',
      labelBn: 'রিটার্ন ও রিফান্ড',
      icon: RotateCcw,
      badge: pendingReturnsCount > 0 ? String(pendingReturnsCount) : undefined,
      badgeTone: 'red',
    },
    { id: 'integrations', label: 'Integrations', labelBn: 'ইন্টিগ্রেশন', icon: Webhook, adminOnly: true },
    { id: 'marketing', label: 'Marketing & Carts', labelBn: 'মার্কেটিং ও কার্ট', icon: TrendingUp, adminOnly: true },
    { id: 'users', label: 'Users & Roles', labelBn: 'ব্যবহারকারী ও রোল', icon: Shield, adminOnly: true },
    { id: 'security', label: 'Security & 2FA', labelBn: 'নিরাপত্তা ও ২এফএ', icon: ShieldCheck, adminOnly: true },
    { id: 'audit', label: 'Audit Logs', labelBn: 'অডিট লগ', icon: History },
    { id: 'health', label: 'System Health', labelBn: 'সিস্টেম হেলথ', icon: Activity, adminOnly: true },
    { id: 'backups', label: 'Backups', labelBn: 'ব্যাকআপ', icon: HardDrive, adminOnly: true },
    { id: 'docs', label: 'Docs & Help', labelBn: 'ডক্স ও হেল্প', icon: BookOpen },
    { id: 'settings', label: 'Store Settings', labelBn: 'স্টোর সেটিংস', icon: Settings, adminOnly: true },
  ];

  const activeNavMeta = navItems.find((n) => n.id === tab) ?? navItems[0];
  const userInitials = (user.name || 'AD')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  // Printable Invoice View
  if (invoiceOrder) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-8">
        <div className="no-print flex items-center justify-between mb-4">
          <button
            type="button"
            onClick={() => setInvoiceOrder(null)}
            className="text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-[#16A34A]"
          >
            ← Back to Orders
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#16A34A] text-white text-sm font-semibold"
          >
            <Printer className="w-4 h-4" /> Print / Save PDF
          </button>
        </div>

        <div className="print-invoice-root bg-white text-slate-900 border border-slate-200 rounded-2xl p-8 space-y-6">
          <div className="flex items-start justify-between border-b border-slate-200 pb-6">
            <div>
              <BrandLogo showTagline taglineText={promo?.taglineEn || 'IT Gear, Gadgets & Accessories'} />
              <p className="text-xs text-slate-500 mt-3">
                {promo?.address || 'Kawran Bazar, Dhaka, Bangladesh'} · {promo?.officialHotline || promo?.supportPhone || '+8801924437817'} · {promo?.supportEmail || 'engremran.it@gmail.com'}
              </p>
              {(promo?.dbidNumber || promo?.tradeLicenseRef || promo?.tinRef) && (
                <div className="flex flex-wrap gap-1.5 mt-2 text-[10px] font-mono">
                  {promo?.dbidNumber && (
                    <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-[#15803D]">
                      DBID: {promo.dbidNumber}
                    </span>
                  )}
                  {promo?.tradeLicenseRef && (
                    <span className="px-2 py-0.5 rounded bg-slate-50 border border-slate-200 text-slate-600">
                      Trade Lic: {promo.tradeLicenseRef}
                    </span>
                  )}
                  {promo?.tinRef && (
                    <span className="px-2 py-0.5 rounded bg-slate-50 border border-slate-200 text-slate-600">
                      e-TIN: {promo.tinRef}
                    </span>
                  )}
                </div>
              )}
            </div>
            <div className="text-right">
              <p className="text-xs uppercase tracking-wider text-slate-400">Invoice</p>
              <p className="font-mono font-bold text-lg text-slate-900">{invoiceOrder.orderCode}</p>
              <p className="text-xs text-slate-500 mt-0.5">
                {new Date(invoiceOrder.createdAt).toLocaleDateString()}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-6 text-sm">
            <div>
              <p className="text-xs font-semibold uppercase text-slate-400 mb-1">Bill To</p>
              <p className="font-bold">{invoiceOrder.customerName}</p>
              <p className="font-mono text-xs">{invoiceOrder.customerPhone}</p>
              <p className="text-xs text-slate-600 mt-1">{invoiceOrder.shippingAddress}</p>
            </div>
            <div className="text-right">
              <p className="text-xs font-semibold uppercase text-slate-400 mb-1">Payment & Status</p>
              <p className="font-semibold uppercase">{invoiceOrder.paymentMethod}</p>
              <p className="text-xs text-slate-600">
                Payment: {invoiceOrder.paymentStatus} {invoiceOrder.trxVerified ? '(Verified)' : ''}
              </p>
              {invoiceOrder.paymentRef && <p className="font-mono text-xs">Ref: {invoiceOrder.paymentRef}</p>}
              <p className="text-xs font-semibold text-[#16A34A] mt-1">
                {orderStatusLabel(invoiceOrder.status, 'en')}
              </p>
            </div>
          </div>

          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-y border-slate-200 text-xs text-slate-500 text-left">
                <th className="py-2.5">Item</th>
                <th className="py-2.5">SKU</th>
                <th className="py-2.5 text-right">Qty</th>
                <th className="py-2.5 text-right">Unit</th>
                <th className="py-2.5 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {invoiceOrder.items.map((it) => (
                <tr key={it.id}>
                  <td className="py-3 font-medium">
                    {it.productNameEn}
                    {it.variantLabel && <span className="block text-xs text-slate-500">{it.variantLabel}</span>}
                  </td>
                  <td className="py-3 font-mono text-xs text-slate-500">{it.sku}</td>
                  <td className="py-3 text-right font-mono tabular-nums">{it.quantity}</td>
                  <td className="py-3 text-right font-mono tabular-nums">{formatBDT(it.unitPrice, 'en')}</td>
                  <td className="py-3 text-right font-mono font-semibold tabular-nums">
                    {formatBDT(it.lineTotal, 'en')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="flex justify-end">
            <div className="w-64 space-y-1.5 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">{formatBDT(invoiceOrder.subtotal, 'en')}</span>
              </div>
              {invoiceOrder.discountAmount > 0 && (
                <div className="flex justify-between text-[#16A34A]">
                  <span>Discount ({invoiceOrder.couponCode})</span>
                  <span className="font-mono tabular-nums">-{formatBDT(invoiceOrder.discountAmount, 'en')}</span>
                </div>
              )}
              <div className="flex justify-between text-slate-600">
                <span>Delivery</span>
                <span className="font-mono tabular-nums">{formatBDT(invoiceOrder.deliveryFee, 'en')}</span>
              </div>
              <div className="flex justify-between font-bold text-base border-t border-slate-300 pt-2">
                <span>Grand Total</span>
                <span className="font-mono tabular-nums">{formatBDT(invoiceOrder.totalAmount, 'en')}</span>
              </div>
            </div>
          </div>

          <div className="text-center text-xs text-slate-500 pt-4 border-t border-slate-200 space-y-1">
            <p className="font-medium text-slate-700">
              Thank you for shopping with DigiShop. Keep this invoice for after-sales warranty &amp; replacement claims.
            </p>
            <p className="text-[11px] text-slate-400">
              Support Hours: {promo?.supportHoursEn || 'Sat–Thu, 9:00 AM – 10:00 PM'} · Hotline: {promo?.officialHotline || promo?.supportPhone || '+8801924437817'}
            </p>
          </div>
        </div>
      </div>
    );
  }

  const sidebarContent = (
    <div className="h-full flex flex-col bg-[#05190E] text-white">
      <div className="h-16 px-5 border-b border-[#163E28] flex items-center justify-between shrink-0">
        <BrandLogo invert showTagline={false} onClick={() => handleJumpTab('overview')} />
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-emerald-200 hover:bg-[#0D2B1B]"
          aria-label="Close sidebar"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {navItems
          .filter((item) => !item.adminOnly || isAdmin)
          .map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setMobileNavOpen(false);
                }}
                className={`w-full px-3 py-2.5 rounded-lg text-[13px] font-medium flex items-center justify-between gap-2 transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#16A34A] text-white font-semibold'
                    : 'text-emerald-100/80 hover:bg-[#0D2B1B] hover:text-white'
                }`}
              >
                <span className="inline-flex items-center gap-2.5 min-w-0">
                  <item.icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{lang === 'bn' ? item.labelBn : item.label}</span>
                </span>
                {item.badge && (
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold leading-none shrink-0 ${
                      item.badgeTone === 'red'
                        ? 'bg-red-500 text-white font-mono tabular-nums'
                        : active
                          ? 'bg-white/20 text-white'
                          : 'bg-[#16A34A]/25 text-[#4ADE80]'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
      </nav>

      {/* Bottom Admin Profile Card */}
      <div className="p-3 border-t border-[#163E28] shrink-0">
        <div className="p-3 rounded-xl bg-[#0D2B1B] border border-[#163E28] space-y-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#16A34A] text-white font-display font-bold text-xs flex items-center justify-center shrink-0">
              {userInitials}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-white truncate">{user.name}</p>
              <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-[#16A34A]/25 text-[#4ADE80] text-[10px] font-mono font-semibold">
                {user.role === 'admin' ? 'Super Admin' : user.role.toUpperCase()}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void onLogout()}
            className="w-full h-8 rounded-lg bg-[#05190E] hover:bg-red-950/60 border border-[#163E28] hover:border-red-800/60 text-xs font-medium text-emerald-100 hover:text-red-200 inline-flex items-center justify-center gap-1.5 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" /> {lang === 'bn' ? 'সাইন আউট' : 'Sign Out'}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] dark:bg-[#071A11] text-slate-900 dark:text-slate-100">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block w-[256px] shrink-0 sticky top-0 h-screen border-r border-[#163E28]">
        {sidebarContent}
      </aside>

      {/* Mobile Slide-Over Sidebar */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/55 backdrop-blur-[1px]"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative w-[264px] max-w-[82vw] h-full z-10 shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Workspace Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Crisp Workspace Top Bar */}
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 bg-white/95 dark:bg-[#072114]/95 backdrop-blur border-b border-slate-200 dark:border-[#163E28] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-[#163E28] text-slate-700 dark:text-emerald-100 min-h-[40px] min-w-[40px] flex items-center justify-center"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <p className="text-[11px] text-slate-400 dark:text-emerald-200/60 hidden sm:block whitespace-nowrap">
                DigiShop Admin / {lang === 'bn' ? activeNavMeta.labelBn : activeNavMeta.label}
              </p>
              <h1 className="font-display font-bold text-base sm:text-lg text-slate-900 dark:text-white truncate">
                {lang === 'bn' ? activeNavMeta.labelBn : activeNavMeta.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="relative hidden md:block">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder={lang === 'bn' ? 'অর্ডার, ভেন্ডর বা ট্র্যাকিং খুঁজুন...' : 'Search orders, vendors, tracking...'}
                className="h-9 pl-8 pr-3 w-56 xl:w-72 rounded-lg bg-slate-50 dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#163E28] text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#16A34A]"
              />
            </div>

            <button
              type="button"
              onClick={onToggleLang}
              className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-[#163E28] bg-white dark:bg-[#0D2B1B] hover:border-[#16A34A] text-xs font-semibold text-slate-700 dark:text-emerald-100 whitespace-nowrap shrink-0"
              title="Switch language"
            >
              {lang === 'en' ? 'বাংলা' : 'EN'}
            </button>

            <button
              type="button"
              onClick={onToggleDark}
              className="h-9 w-9 rounded-lg border border-slate-200 dark:border-[#163E28] bg-white dark:bg-[#0D2B1B] hover:border-[#16A34A] flex items-center justify-center text-slate-700 dark:text-emerald-100 shrink-0"
              aria-label="Toggle color theme"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={onExit}
              className="h-9 px-3 rounded-lg bg-[#05190E] dark:bg-[#16A34A] hover:bg-[#0D2B1B] dark:hover:bg-[#15803D] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{lang === 'bn' ? 'স্টোরফ্রন্ট' : 'Storefront'}</span>
            </button>
          </div>
        </header>

        {/* Main Scrollable Content */}
        <section className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto space-y-6 overflow-x-hidden">
          {loading && !overview ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                {[1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="h-28 rounded-xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#163E28] animate-pulse" />
                ))}
              </div>
              <div className="h-80 rounded-xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#163E28] animate-pulse" />
            </div>
          ) : null}

          {/* 1. OVERVIEW */}
          {tab === 'overview' && overview && (
            <AdminOverviewView
              overview={overview}
              lang={lang}
              darkMode={darkMode}
              isAdmin={isAdmin}
              analyticsRange={analyticsRange}
              rangeLoading={rangeLoading}
              globalSearch={globalSearch}
              vendorsList={vendorsList}
              boostsList={boostsList}
              returnsList={returnsList}
              notifLogs={notifLogs}
              auditLogs={auditLogs}
              orders={orders}
              onRangeChange={handleRangeChange}
              onJumpTab={handleJumpTab}
              onVendorAction={(vendorId, status) => handleVendorPatch(vendorId, { status })}
              onBoostAction={handleBoostAction}
              onReturnAction={handleResolveReturn}
              onManageSubOrder={(row) => setSelectedSubOrder(row)}
              onEditLowStock={(productId) => {
                const found = products.find((p) => p.id === productId);
                if (found && isAdmin) {
                  setEditingProduct(found);
                } else {
                  setTab('products');
                  setProductsSubTab('catalog');
                }
              }}
            />
          )}

          {/* 2. ORDERS */}
          {tab === 'orders' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="font-display font-bold text-2xl text-slate-900 dark:text-white">
                  Order Management
                </h1>
                <div className="flex flex-wrap gap-1.5">
                  {(['all', 'pending', 'confirmed', 'shipped', 'delivered', 'cancelled'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setOrderFilter(st)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize ${
                        orderFilter === st
                          ? 'bg-[#DCFCE7] text-[#15803D] dark:bg-[#22C55E] dark:text-[#05190E]'
                          : 'bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              {selectedOrderIds.length > 0 && (
                <div className="p-3 rounded-xl bg-[#DCFCE7]/60 dark:bg-[#16A34A]/15 border border-[#16A34A]/40 flex flex-wrap items-center gap-3 text-xs">
                  <span className="font-semibold text-[#15803D] dark:text-[#22C55E]">
                    {selectedOrderIds.length} orders selected
                  </span>
                  <select
                    value={bulkOrderStatus}
                    onChange={(e) => setBulkOrderStatus(e.target.value as OrderStatus)}
                    aria-label="Bulk order status"
                    className="h-8 px-2 rounded-md bg-white dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] font-medium"
                  >
                    {(['pending', 'confirmed', 'shipped', 'delivered', 'cancelled'] as OrderStatus[]).map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => void handleBulkOrderStatus()}
                    className="px-3 h-8 rounded-md bg-[#16A34A] text-white font-semibold"
                  >
                    Update Selected
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setLabelOrders(
                        orders.filter((o) => selectedOrderIds.includes(o.id)).map(toShippingLabel),
                      )
                    }
                    className="inline-flex items-center gap-1 px-3 h-8 rounded-md bg-[#05190E] text-white font-semibold"
                  >
                    <Printer className="w-3.5 h-3.5" /> Print Labels
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedOrderIds([])}
                    className="text-slate-600 dark:text-slate-300 underline"
                  >
                    Clear
                  </button>
                </div>
              )}

              <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-[#1A3E2A] bg-white dark:bg-[#0D2B1B]">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 dark:bg-[#05190E] text-xs text-slate-500 text-left border-b border-slate-200 dark:border-[#1A3E2A]">
                    <tr>
                      <th className="py-3 px-3 w-8">
                        <input
                          type="checkbox"
                          checked={orders.length > 0 && selectedOrderIds.length === orders.length}
                          onChange={(e) =>
                            setSelectedOrderIds(e.target.checked ? orders.map((o) => o.id) : [])
                          }
                          aria-label="Select all orders"
                        />
                      </th>
                      <th className="py-3 px-4">Order</th>
                      <th className="py-3 px-4">Customer</th>
                      <th className="py-3 px-4">Payment / TrxID</th>
                      <th className="py-3 px-4">Courier & Tracking</th>
                      <th className="py-3 px-4 text-right">Total</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-[#1A3E2A]">
                    {orders.map((ord) => (
                      <tr key={ord.id} className="hover:bg-slate-50/70 dark:hover:bg-[#072114]/50">
                        <td className="py-3 px-3">
                          <input
                            type="checkbox"
                            checked={selectedOrderIds.includes(ord.id)}
                            onChange={(e) =>
                              setSelectedOrderIds((prev) =>
                                e.target.checked ? [...prev, ord.id] : prev.filter((id) => id !== ord.id),
                              )
                            }
                            aria-label={`Select ${ord.orderCode}`}
                          />
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-1.5">
                            <p className="font-mono font-semibold text-slate-900 dark:text-white">{ord.orderCode}</p>
                            {ord.isGuest && (
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#072114] text-slate-500 text-[9px] font-bold uppercase">
                                Guest
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-400">
                            {new Date(ord.createdAt).toLocaleDateString()}
                          </p>
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-medium text-slate-900 dark:text-white">{ord.customerName}</p>
                          <p className="font-mono text-[11px] text-slate-500">{ord.customerPhone}</p>
                        </td>
                        <td className="py-3 px-4 text-xs space-y-1">
                          <div>
                            <span className="uppercase font-semibold">{ord.paymentMethod}</span> · {ord.paymentStatus}
                          </div>
                          {ord.paymentRef && (
                            <p className="font-mono text-[11px] text-slate-500">{ord.paymentRef}</p>
                          )}
                          {(ord.paymentMethod === 'bkash' || ord.paymentMethod === 'nagad' || ord.paymentMethod === 'rocket') && (
                            <button
                              type="button"
                              onClick={() =>
                                handleOrderPatch(ord.id, {
                                  trxVerified: !ord.trxVerified,
                                  paymentStatus: !ord.trxVerified ? 'paid' : 'pending',
                                })
                              }
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold ${
                                ord.trxVerified
                                  ? 'bg-[#DCFCE7] text-[#15803D]'
                                  : 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300'
                              }`}
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              {ord.trxVerified ? 'Verified' : 'Verify TrxID'}
                            </button>
                          )}
                        </td>
                        <td className="py-3 px-4 space-y-1">
                          {ord.trackingCode ? (
                            <div className="text-[11px]">
                              <p className="font-semibold text-slate-900 dark:text-white">{ord.courierName || ord.deliveryAssignee}</p>
                              <p className="font-mono text-[#16A34A]">{ord.trackingCode}</p>
                            </div>
                          ) : (
                            <select
                              defaultValue=""
                              aria-label={`Book courier for ${ord.orderCode}`}
                              onChange={(e) => {
                                const val = e.target.value as 'Steadfast' | 'Pathao' | 'RedX' | '';
                                if (val) void handleBookCourier(ord.id, val);
                                e.target.value = '';
                              }}
                              className="h-7 px-2 rounded-md text-[11px] font-medium bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                            >
                              <option value="">+ Book Courier</option>
                              <option value="Steadfast">Steadfast</option>
                              <option value="Pathao">Pathao</option>
                              <option value="RedX">RedX</option>
                            </select>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                          {formatBDT(ord.totalAmount, lang)}
                        </td>
                        <td className="py-3 px-4">
                          <select
                            value={ord.status}
                            onChange={(e) => handleOrderPatch(ord.id, { status: e.target.value as OrderStatus })}
                            aria-label={`Status for ${ord.orderCode}`}
                            className="h-8 px-2 rounded-md text-xs font-medium bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                          >
                            {(['pending', 'confirmed', 'shipped', 'delivered', 'cancelled'] as OrderStatus[]).map((s) => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                          <button
                            type="button"
                            onClick={() => setTimelineOrder(ord)}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-emerald-200 hover:text-[#16A34A]"
                            title="Timeline & Edit"
                          >
                            <Clock className="w-3.5 h-3.5" /> Log
                          </button>
                          <button
                            type="button"
                            onClick={() => setLabelOrders([toShippingLabel(ord)])}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-emerald-200 hover:text-[#16A34A]"
                            title="Shipping Label"
                          >
                            <Printer className="w-3.5 h-3.5" /> Label
                          </button>
                          <button
                            type="button"
                            onClick={() => setInvoiceOrder(ord)}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#16A34A] dark:text-[#22C55E] hover:underline"
                          >
                            <FileText className="w-3.5 h-3.5" /> PDF
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 3. PRODUCTS CATALOG (with integrated Q&A Moderation sub-tab) */}
          {tab === 'products' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#163E28]">
                  <button
                    type="button"
                    onClick={() => setProductsSubTab('catalog')}
                    className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors inline-flex items-center gap-1.5 ${
                      productsSubTab === 'catalog'
                        ? 'bg-white dark:bg-[#16A34A] text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-emerald-200/75'
                    }`}
                  >
                    <Package className="w-3.5 h-3.5" /> All Products ({products.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setProductsSubTab('qa')}
                    className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors inline-flex items-center gap-1.5 ${
                      productsSubTab === 'qa'
                        ? 'bg-white dark:bg-[#16A34A] text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-emerald-200/75'
                    }`}
                  >
                    <MessageSquare className="w-3.5 h-3.5" /> Q&A ({questions.filter((q) => q.status === 'open').length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setProductsSubTab('stock_history')}
                    className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors inline-flex items-center gap-1.5 ${
                      productsSubTab === 'stock_history'
                        ? 'bg-white dark:bg-[#16A34A] text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-emerald-200/75'
                    }`}
                  >
                    <History className="w-3.5 h-3.5" /> Stock Ledger
                  </button>
                  <button
                    type="button"
                    onClick={() => setProductsSubTab('trash')}
                    className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors inline-flex items-center gap-1.5 ${
                      productsSubTab === 'trash'
                        ? 'bg-white dark:bg-[#16A34A] text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-emerald-200/75'
                    }`}
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Trash
                  </button>
                </div>

                {isAdmin && productsSubTab === 'catalog' && (
                  <button
                    type="button"
                    onClick={() =>
                      setEditingProduct({
                        sku: '',
                        nameEn: '',
                        nameBn: '',
                        categoryId: categories.find((c) => c.parentId === null)?.id,
                        regularPrice: 3500,
                        salePrice: 2990,
                        stockQty: 10,
                        svgKind: 'charger',
                        isActive: true,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-semibold"
                  >
                    <Plus className="w-4 h-4" /> Add Product
                  </button>
                )}
              </div>

              {productsSubTab === 'catalog' ? (
                <>
                  {isAdmin && (
                    <AdminCsvImportExportPanel
                      onImported={async () => {
                        await refreshAll();
                        await onStorefrontChanged();
                      }}
                      onToast={onToast}
                    />
                  )}

              {isAdmin && selectedIds.length > 0 && (
                <div className="p-3 rounded-xl bg-[#DCFCE7]/60 dark:bg-[#16A34A]/15 border border-[#16A34A]/40 flex flex-wrap items-center gap-3 text-xs">
                  <span className="font-semibold text-[#15803D] dark:text-[#22C55E]">
                    {selectedIds.length} selected
                  </span>
                  <input
                    type="number"
                    placeholder="Set stock qty"
                    value={bulkStock}
                    onChange={(e) => setBulkStock(e.target.value)}
                    className="w-28 h-8 px-2 rounded-md bg-white dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                  />
                  <input
                    type="number"
                    placeholder="Price % (+/-)"
                    value={bulkPriceDelta}
                    onChange={(e) => setBulkPriceDelta(e.target.value)}
                    className="w-28 h-8 px-2 rounded-md bg-white dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                  />
                  <button
                    type="button"
                    onClick={handleBulkUpdate}
                    className="px-3 h-8 rounded-md bg-[#16A34A] text-white font-semibold"
                  >
                    Apply Bulk Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedIds([])}
                    className="text-slate-600 dark:text-slate-300 underline"
                  >
                    Clear
                  </button>
                </div>
              )}

              <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-[#1A3E2A] bg-white dark:bg-[#0D2B1B]">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 dark:bg-[#05190E] text-xs text-slate-500 text-left border-b border-slate-200 dark:border-[#1A3E2A]">
                    <tr>
                      <th className="py-3 px-3 w-8">
                        <input
                          type="checkbox"
                          checked={products.length > 0 && selectedIds.length === products.length}
                          onChange={(e) =>
                            setSelectedIds(e.target.checked ? products.map((p) => p.id) : [])
                          }
                          aria-label="Select all products"
                        />
                      </th>
                      <th className="py-3 px-4">Product</th>
                      <th className="py-3 px-4">SKU</th>
                      <th className="py-3 px-4 text-right">Price</th>
                      <th className="py-3 px-4 text-right">Profit / Margin</th>
                      <th className="py-3 px-4 text-right">Stock</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-[#1A3E2A]">
                    {products.map((p) => {
                      const effectivePrice = p.salePrice ?? p.regularPrice;
                      const buyCost = p.purchasePrice ?? p.costPrice ?? null;
                      const profit = buyCost !== null && buyCost > 0 ? effectivePrice - buyCost : null;
                      const margin = profit !== null && effectivePrice > 0 ? (profit / effectivePrice) * 100 : null;
                      return (
                      <tr key={p.id}>
                        <td className="py-3 px-3">
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(p.id)}
                            onChange={(e) =>
                              setSelectedIds((prev) =>
                                e.target.checked ? [...prev, p.id] : prev.filter((id) => id !== p.id),
                              )
                            }
                            aria-label={`Select ${p.sku}`}
                          />
                        </td>
                        <td className="py-3 px-4 max-w-[260px]">
                          <div className="flex items-center gap-2">
                            <p className="font-medium text-slate-900 dark:text-white truncate">{p.nameEn}</p>
                            {p.approvalStatus === 'draft' && (
                              <span className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[10px] font-bold uppercase shrink-0">
                                Draft
                              </span>
                            )}
                            {p.approvalStatus === 'pending_approval' && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 text-[10px] font-bold uppercase shrink-0">
                                Pending
                              </span>
                            )}
                            {p.approvalStatus === 'out_of_stock' && (
                              <span className="px-1.5 py-0.5 rounded bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300 text-[10px] font-bold uppercase shrink-0">
                                Out of Stock
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500">{p.categoryNameEn} · {p.brandName}</p>
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-slate-500">{p.sku}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {formatBDT(effectivePrice, lang)}
                          </span>
                          {p.salePrice && (
                            <span className="block text-[11px] text-slate-400 line-through">
                              {formatBDT(p.regularPrice, lang)}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">
                          {profit !== null && margin !== null ? (
                            <>
                              <span className={`font-semibold ${profit >= 0 ? 'text-[#16A34A]' : 'text-red-500'}`}>
                                {formatBDT(profit, lang)}
                              </span>
                              <span className="block text-[10px] text-slate-400">
                                {margin.toFixed(1)}% · Buy {formatBDT(buyCost!, lang)}
                              </span>
                            </>
                          ) : (
                            <span className="text-[11px] text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">
                          <input
                            type="number"
                            min={0}
                            defaultValue={p.stockQty}
                            onBlur={(e) => {
                              const next = Number(e.target.value);
                              if (next !== p.stockQty && next >= 0) handleQuickStock(p.id, next);
                            }}
                            aria-label={`Stock for ${p.sku}`}
                            className="w-16 h-8 px-2 text-right rounded-md bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                          />
                        </td>
                        <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                          {isAdmin && (p.approvalStatus === 'draft' || p.approvalStatus === 'pending_approval') && (
                            <button
                              type="button"
                              onClick={() => handleApproveProduct(p.id)}
                              className="text-xs font-semibold px-2 py-1 rounded bg-[#DCFCE7] text-[#15803D]"
                            >
                              Approve
                            </button>
                          )}
                          {isAdmin && (
                            <>
                              <button
                                type="button"
                                onClick={() => setEditingProduct(p)}
                                className="text-xs font-semibold text-[#16A34A] dark:text-[#22C55E] hover:underline"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteProduct(p.id)}
                                className="text-slate-400 hover:text-red-500 align-middle"
                                aria-label="Delete product"
                              >
                                <Trash2 className="w-4 h-4 inline" />
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
                </>
              ) : productsSubTab === 'stock_history' ? (
                <AdminStockHistoryPanel onToast={onToast} />
              ) : productsSubTab === 'trash' ? (
                <AdminTrashPanel
                  onRestored={async () => {
                    await refreshAll();
                    await onStorefrontChanged();
                  }}
                  onToast={onToast}
                />
              ) : (
                <div className="space-y-3">
                  {questions.length === 0 ? (
                    <p className="text-sm text-slate-500 p-8 text-center rounded-xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#163E28]">
                      No questions yet.
                    </p>
                  ) : (
                    questions.map((q) => (
                      <div
                        key={q.id}
                        className="p-4 rounded-xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#163E28] space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {q.customerName} on <span className="text-[#16A34A]">{q.productNameEn || `Product #${q.productId}`}</span>
                          </span>
                          <span className={`font-semibold uppercase ${q.status === 'answered' ? 'text-[#16A34A]' : 'text-amber-600'}`}>
                            {q.status}
                          </span>
                        </div>
                        <p className="text-sm text-slate-700 dark:text-slate-200">{q.questionText}</p>
                        {q.replyText && (
                          <p className="text-xs p-2.5 rounded-lg bg-[#DCFCE7]/50 dark:bg-[#16A34A]/15 text-slate-800 dark:text-emerald-100">
                            Replied ({q.repliedBy}): {q.replyText}
                          </p>
                        )}
                        <div className="flex gap-2">
                          <input
                            value={replyDrafts[q.id] ?? ''}
                            onChange={(e) => setReplyDrafts((prev) => ({ ...prev, [q.id]: e.target.value }))}
                            placeholder={q.replyText ? 'Update reply...' : 'Write official DigiShop reply...'}
                            className="flex-1 h-9 px-3 rounded-lg text-xs bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#163E28]"
                          />
                          <button
                            type="button"
                            onClick={() => handleReplyQuestion(q.id)}
                            className="px-3 h-9 rounded-lg bg-[#16A34A] text-white text-xs font-semibold inline-flex items-center gap-1"
                          >
                            <Send className="w-3 h-3" /> Reply
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          )}

          {/* 5. TAXONOMY */}
          {tab === 'taxonomy' && isAdmin && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="p-5 rounded-2xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] space-y-4">
                <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                  Categories & Sub-Categories
                </h2>
                <div className="max-h-96 overflow-y-auto divide-y divide-slate-100 dark:divide-[#1A3E2A] pr-1">
                  {categories.filter((c) => c.parentId === null).map((cat) => {
                    const subs = categories.filter((s) => s.parentId === cat.id);
                    return (
                      <div key={cat.id} className="py-2.5 space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-sm">
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 dark:text-white truncate">{cat.nameEn}</p>
                            <p className="text-xs text-slate-500 truncate">
                              {cat.nameBn} · {subs.length} sub
                              {cat.metaTitle ? ' · SEO Set' : ''}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                if (editingCatSeoId === cat.id) {
                                  setEditingCatSeoId(null);
                                } else {
                                  setEditingCatSeoId(cat.id);
                                  setEditCatSeo({
                                    metaTitle: cat.metaTitle || '',
                                    metaDescription: cat.metaDescription || '',
                                    metaKeywords: cat.metaKeywords || '',
                                  });
                                }
                              }}
                              className="px-2 py-1 rounded-md text-[11px] font-semibold border border-slate-200 dark:border-[#1A3E2A] text-slate-600 dark:text-emerald-200 hover:border-[#16A34A]"
                            >
                              SEO
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleCatHome(cat)}
                              className={`px-2.5 py-1 rounded-md text-xs font-semibold ${
                                cat.showOnHome
                                  ? 'bg-[#DCFCE7] text-[#15803D]'
                                  : 'bg-slate-100 dark:bg-[#072114] text-slate-500'
                              }`}
                            >
                              {cat.showOnHome ? 'Shown on Home' : 'Hidden'}
                            </button>
                          </div>
                        </div>
                        {editingCatSeoId === cat.id && (
                          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] space-y-1.5">
                            <input
                              value={editCatSeo.metaTitle}
                              onChange={(e) => setEditCatSeo((p) => ({ ...p, metaTitle: e.target.value }))}
                              placeholder="Meta Title (e.g. GaN Chargers Price in Bangladesh | DigiShop)"
                              className="w-full h-8 px-2.5 rounded text-xs bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A]"
                            />
                            <textarea
                              rows={2}
                              value={editCatSeo.metaDescription}
                              onChange={(e) => setEditCatSeo((p) => ({ ...p, metaDescription: e.target.value }))}
                              placeholder="Meta Description"
                              className="w-full p-2 rounded text-xs bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A]"
                            />
                            <input
                              value={editCatSeo.metaKeywords}
                              onChange={(e) => setEditCatSeo((p) => ({ ...p, metaKeywords: e.target.value }))}
                              placeholder="Meta Keywords (comma separated)"
                              className="w-full h-8 px-2.5 rounded text-xs bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A]"
                            />
                            <div className="flex items-center gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => handleSaveCategorySeo(cat.id)}
                                className="px-3 py-1 rounded bg-[#16A34A] text-white text-[11px] font-semibold"
                              >
                                Save SEO
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingCatSeoId(null)}
                                className="px-2.5 py-1 rounded text-[11px] text-slate-500 hover:text-slate-800 dark:hover:text-white"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        )}
                        {subs.length > 0 && (
                          <div className="pl-3 flex flex-wrap gap-1">
                            {subs.map((s) => (
                              <span key={s.id} className="text-[11px] px-2 py-0.5 rounded bg-slate-100 dark:bg-[#072114] text-slate-600 dark:text-slate-300">
                                {s.nameEn}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
                <form onSubmit={handleCreateCategory} className="space-y-2 pt-2 border-t border-slate-100 dark:border-[#1A3E2A]">
                  <select
                    value={newCatParentId}
                    onChange={(e) => setNewCatParentId(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg text-sm bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                  >
                    <option value="">Parent Category (Top Level)</option>
                    {categories.filter((c) => c.parentId === null).map((c) => (
                      <option key={c.id} value={c.id}>
                        Sub-category of: {c.nameEn}
                      </option>
                    ))}
                  </select>
                  <input
                    required
                    value={newCatNameEn}
                    onChange={(e) => setNewCatNameEn(e.target.value)}
                    placeholder="New Category / Sub-Category (EN)"
                    className="w-full h-9 px-3 rounded-lg text-sm bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                  />
                  <input
                    value={newCatNameBn}
                    onChange={(e) => setNewCatNameBn(e.target.value)}
                    placeholder="বাংলা নাম (optional)"
                    className="w-full h-9 px-3 rounded-lg text-sm bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                  />
                  <div className="pt-1 space-y-1.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      SEO Metadata (Optional)
                    </p>
                    <input
                      value={newCatMetaTitle}
                      onChange={(e) => setNewCatMetaTitle(e.target.value)}
                      placeholder="Meta Title"
                      className="w-full h-8 px-2.5 rounded-lg text-xs bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                    />
                    <input
                      value={newCatMetaDesc}
                      onChange={(e) => setNewCatMetaDesc(e.target.value)}
                      placeholder="Meta Description"
                      className="w-full h-8 px-2.5 rounded-lg text-xs bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                    />
                    <input
                      value={newCatMetaKeywords}
                      onChange={(e) => setNewCatMetaKeywords(e.target.value)}
                      placeholder="Meta Keywords (comma separated)"
                      className="w-full h-8 px-2.5 rounded-lg text-xs bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                    />
                  </div>
                  <button type="submit" className="px-4 py-2 rounded-lg bg-[#16A34A] text-white text-xs font-semibold">
                    Add Category
                  </button>
                </form>
              </div>

              <div className="p-5 rounded-2xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] space-y-4">
                <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white">Brands</h2>
                <div className="max-h-96 overflow-y-auto divide-y divide-slate-100 dark:divide-[#1A3E2A]">
                  {brands.map((br) => (
                    <div key={br.id} className="py-2.5 flex items-center justify-between text-sm">
                      <span className="font-medium text-slate-900 dark:text-white">{br.name}</span>
                      <span className="text-xs text-slate-500">{br.country}</span>
                    </div>
                  ))}
                </div>
                <form onSubmit={handleCreateBrand} className="space-y-2 pt-2 border-t border-slate-100 dark:border-[#1A3E2A]">
                  <input
                    required
                    value={newBrandName}
                    onChange={(e) => setNewBrandName(e.target.value)}
                    placeholder="Brand Name"
                    className="w-full h-9 px-3 rounded-lg text-sm bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                  />
                  <input
                    value={newBrandCountry}
                    onChange={(e) => setNewBrandCountry(e.target.value)}
                    placeholder="Country"
                    className="w-full h-9 px-3 rounded-lg text-sm bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                  />
                  <button type="submit" className="px-4 py-2 rounded-lg bg-[#16A34A] text-white text-xs font-semibold">
                    Add Brand
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* 6. CONSOLIDATED STORE SETTINGS (CMS + Telegram/Logs + Boost Pricing) */}
          {tab === 'settings' && isAdmin && (
            <div className="space-y-5">
              <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#163E28]">
                <button
                  type="button"
                  onClick={() => setSettingsSubTab('cms')}
                  className={`px-3.5 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                    settingsSubTab === 'cms'
                      ? 'bg-white dark:bg-[#16A34A] text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-emerald-200/75'
                  }`}
                >
                  <LayoutTemplate className="w-3.5 h-3.5" /> CMS & Banners
                </button>
                <button
                  type="button"
                  onClick={() => setSettingsSubTab('compliance')}
                  className={`px-3.5 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                    settingsSubTab === 'compliance'
                      ? 'bg-white dark:bg-[#16A34A] text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-emerald-200/75'
                  }`}
                >
                  <FileCheck2 className="w-3.5 h-3.5" /> BD Compliance & Policies
                </button>
                <button
                  type="button"
                  onClick={() => setSettingsSubTab('telegram')}
                  className={`px-3.5 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                    settingsSubTab === 'telegram'
                      ? 'bg-white dark:bg-[#16A34A] text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-emerald-200/75'
                  }`}
                >
                  <Bell className="w-3.5 h-3.5" /> Telegram & Alert Logs
                </button>
                <button
                  type="button"
                  onClick={() => setSettingsSubTab('boost_pricing')}
                  className={`px-3.5 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                    settingsSubTab === 'boost_pricing'
                      ? 'bg-white dark:bg-[#16A34A] text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-emerald-200/75'
                  }`}
                >
                  <Rocket className="w-3.5 h-3.5" /> Boost Pricing
                </button>
              </div>

              {settingsSubTab === 'compliance' && (
                <AdminStoreComplianceView
                  lang={lang}
                  onSaved={onStorefrontChanged}
                  onToast={onToast}
                />
              )}

              {settingsSubTab === 'cms' && promo && (
            <div className="space-y-6">
              <div className="p-5 rounded-2xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                    Promo Bar, Delivery & Footer Contact
                  </h2>
                  <button
                    type="button"
                    onClick={handleSaveCmsSettings}
                    className="px-4 py-2 rounded-lg bg-[#16A34A] text-white text-xs font-semibold"
                  >
                    Save Changes
                  </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                  <div>
                    <label className="text-xs text-slate-500">Announcement Text (EN)</label>
                    <input
                      value={promo.textEn}
                      onChange={(e) => setPromo({ ...promo, textEn: e.target.value })}
                      className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-slate-500">Announcement Text (বাংলা)</label>
                    <input
                      value={promo.textBn}
                      onChange={(e) => setPromo({ ...promo, textBn: e.target.value })}
                      className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-slate-500">Support Phone</label>
                    <input
                      value={promo.supportPhone}
                      onChange={(e) => setPromo({ ...promo, supportPhone: e.target.value })}
                      className="w-full h-10 px-3 rounded-lg font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-slate-500">Support Email</label>
                    <input
                      value={promo.supportEmail}
                      onChange={(e) => setPromo({ ...promo, supportEmail: e.target.value })}
                      className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="text-xs text-slate-500">Footer Address</label>
                    <input
                      value={promo.address || ''}
                      onChange={(e) => setPromo({ ...promo, address: e.target.value })}
                      className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-slate-500">bKash Merchant</label>
                    <input
                      value={promo.bkashNumber}
                      onChange={(e) => setPromo({ ...promo, bkashNumber: e.target.value })}
                      className="w-full h-10 px-3 rounded-lg font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-slate-500">Nagad / Rocket</label>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        value={promo.nagadNumber || ''}
                        onChange={(e) => setPromo({ ...promo, nagadNumber: e.target.value })}
                        placeholder="Nagad"
                        className="w-full h-10 px-3 rounded-lg font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                      />
                      <input
                        value={promo.rocketNumber || ''}
                        onChange={(e) => setPromo({ ...promo, rocketNumber: e.target.value })}
                        placeholder="Rocket"
                        className="w-full h-10 px-3 rounded-lg font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="text-xs text-slate-500">Inside Dhaka Fee (৳)</label>
                    <input
                      type="number"
                      value={promo.dhakaFee}
                      onChange={(e) => setPromo({ ...promo, dhakaFee: Number(e.target.value) })}
                      className="w-full h-10 px-3 rounded-lg font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-slate-500">Outside Dhaka Fee (৳)</label>
                    <input
                      type="number"
                      value={promo.outsideDhakaFee}
                      onChange={(e) => setPromo({ ...promo, outsideDhakaFee: Number(e.target.value) })}
                      className="w-full h-10 px-3 rounded-lg font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2 pt-2">
                  {trustBadges.map((b, i) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => {
                        const copy = [...trustBadges];
                        copy[i] = { ...copy[i], enabled: !copy[i].enabled };
                        setTrustBadges(copy);
                      }}
                      className={`p-2.5 rounded-lg border text-xs font-medium text-left ${
                        b.enabled
                          ? 'bg-[#DCFCE7]/50 border-[#16A34A] text-[#05190E] dark:text-white dark:bg-[#16A34A]/20'
                          : 'border-slate-200 dark:border-[#1A3E2A] text-slate-400'
                      }`}
                    >
                      {b.titleEn} · {b.enabled ? 'On' : 'Off'}
                    </button>
                  ))}
                </div>
              </div>

              <AdminHeroBannersEditor
                banners={banners}
                onChange={setBanners}
                onSaveBanner={handleUpdateBanner}
                onCreateBanner={handleCreateBanner}
                onDeleteBanner={handleDeleteBanner}
              />
            </div>
              )}

              {settingsSubTab === 'telegram' && (
                <div className="space-y-6">
                  <form onSubmit={handleSaveTelegram} className="max-w-2xl rounded-xl border border-slate-200 dark:border-[#163E28] bg-white dark:bg-[#0D2B1B] p-5 space-y-4">
                    <label className="block text-xs font-medium text-slate-700 dark:text-emerald-100">
                      Telegram Bot Token (Stored privately server-side, never exposed publicly)
                      <input
                        type="password"
                        value={tgSettings.botToken}
                        onChange={(e) => setTgSettings({ ...tgSettings, botToken: e.target.value })}
                        placeholder="123456:ABC-DEF1234ghIkl-zyx57W2v1u123ew11"
                        className="mt-1 w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#163E28] text-xs font-mono"
                      />
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-800 dark:text-white">
                        <input
                          type="checkbox"
                          checked={tgSettings.webhookEnabled}
                          onChange={(e) => setTgSettings({ ...tgSettings, webhookEnabled: e.target.checked })}
                          className="accent-[#16A34A] w-4 h-4"
                        />
                        Enable Live Telegram Bot API Webhook
                      </label>
                      <label className="block text-xs font-medium text-slate-700 dark:text-emerald-100">
                        Platform Default Commission (%)
                        <input
                          type="number"
                          min={0}
                          max={60}
                          value={tgSettings.defaultCommissionPercent}
                          onChange={(e) => setTgSettings({ ...tgSettings, defaultCommissionPercent: Number(e.target.value) })}
                          className="mt-1 w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#163E28] text-xs font-mono"
                        />
                      </label>
                    </div>
                    <button type="submit" className="px-5 py-2.5 rounded-lg bg-[#16A34A] text-white text-xs font-semibold">
                      Save Telegram Settings
                    </button>
                  </form>

                  <div className="rounded-xl border border-slate-200 dark:border-[#163E28] bg-white dark:bg-[#0D2B1B] divide-y divide-slate-100 dark:divide-[#163E28]">
                    {notifLogs.length === 0 ? (
                      <p className="p-8 text-center text-sm text-slate-500">No Telegram notifications logged yet.</p>
                    ) : (
                      notifLogs.map((n) => (
                        <div key={n.id} className="p-4 space-y-1.5 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-slate-500">
                            <span>{n.vendorShopName} · {n.subOrderCode} · Chat: {n.recipientChatId}</span>
                            <span className="uppercase font-bold text-[#16A34A]">{n.deliveryMode} · {n.status} · {new Date(n.createdAt).toLocaleString()}</span>
                          </div>
                          <pre className="whitespace-pre-wrap font-sans text-slate-700 dark:text-emerald-100/90 leading-snug">
                            {n.payloadText}
                          </pre>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {settingsSubTab === 'boost_pricing' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-xs text-slate-500 dark:text-emerald-200/70">
                      Set flat-rate sponsorship fees per landing zone and duration.
                    </p>
                    <button
                      type="button"
                      onClick={handleSaveBoostPricing}
                      className="px-4 py-2 rounded-lg bg-[#16A34A] text-white text-xs font-semibold"
                    >
                      Save Pricing Matrix
                    </button>
                  </div>
                  <div className="rounded-xl border border-slate-200 dark:border-[#163E28] bg-white dark:bg-[#0D2B1B] overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 dark:bg-[#072114] text-slate-500 uppercase">
                        <tr>
                          <th className="py-3 px-4">Placement Zone</th>
                          <th className="py-3 px-3">3 Days (৳)</th>
                          <th className="py-3 px-3">7 Days (৳)</th>
                          <th className="py-3 px-3">30 Days (৳)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-[#163E28]">
                        {(['hero_banner', 'flash_sale', 'featured_product', 'category_spotlight'] as BoostZone[]).map((z) => (
                          <tr key={z}>
                            <td className="py-3 px-4 font-semibold capitalize text-slate-900 dark:text-white">
                              {z.replaceAll('_', ' ')}
                            </td>
                            {(['3', '7', '30'] as const).map((d) => (
                              <td key={d} className="py-2.5 px-3">
                                <input
                                  type="number"
                                  min={0}
                                  value={boostPricing[z][d]}
                                  onChange={(e) =>
                                    setBoostPricing((prev) => ({
                                      ...prev,
                                      [z]: { ...prev[z], [d]: Number(e.target.value) },
                                    }))
                                  }
                                  className="w-24 h-8 px-2 rounded-md border border-slate-300 dark:border-[#163E28] bg-slate-50 dark:bg-[#072114] font-mono text-xs"
                                />
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'integrations' && isAdmin && (
            <AdminIntegrationsView
              lang={lang}
              orders={orders}
              onOrdersChanged={refreshAll}
              onToast={onToast}
            />
          )}

          {tab === 'marketing' && isAdmin && (
            <AdminMarketingView
              lang={lang}
              onSaved={onStorefrontChanged}
              onToast={onToast}
            />
          )}

          {tab === 'security' && isAdmin && (
            <AdminSecurityView onToast={onToast} />
          )}

          {tab === 'health' && isAdmin && (
            <AdminSystemHealthView onToast={onToast} />
          )}

          {tab === 'backups' && isAdmin && (
            <AdminBackupsView onToast={onToast} />
          )}

          {tab === 'docs' && (
            <AdminDocsHubView lang={lang} />
          )}

          {/* 7. USERS & GRANULAR RBAC */}
          {tab === 'users' && isAdmin && (
            <div className="space-y-5">
              <h1 className="font-display font-bold text-2xl text-slate-900 dark:text-white">
                Users, Roles & Granular Permissions
              </h1>

              <form
                onSubmit={handleCreateUser}
                className="p-4 rounded-2xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] grid grid-cols-1 sm:grid-cols-4 gap-3"
              >
                <input
                  required
                  value={newUserName}
                  onChange={(e) => setNewUserName(e.target.value)}
                  placeholder="Full Name"
                  className="h-9 px-3 rounded-lg text-sm bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                />
                <input
                  required
                  type="email"
                  value={newUserEmail}
                  onChange={(e) => setNewUserEmail(e.target.value)}
                  placeholder="email@digishop.com.bd"
                  className="h-9 px-3 rounded-lg text-sm bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                />
                <select
                  value={newUserRole}
                  onChange={(e) => setNewUserRole(e.target.value as UserRole)}
                  className="h-9 px-3 rounded-lg text-sm bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                >
                  <option value="moderator">Moderator</option>
                  <option value="staff">Staff</option>
                  <option value="admin">Admin</option>
                  <option value="customer">Customer</option>
                </select>
                <button
                  type="submit"
                  className="h-9 px-4 rounded-lg bg-[#16A34A] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <UserPlus className="w-3.5 h-3.5" /> Add User
                </button>
              </form>

              <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-[#1A3E2A] bg-white dark:bg-[#0D2B1B]">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 dark:bg-[#05190E] text-xs text-slate-500 text-left border-b border-slate-200 dark:border-[#1A3E2A]">
                    <tr>
                      <th className="py-3 px-4">User</th>
                      <th className="py-3 px-4">Role</th>
                      <th className="py-3 px-4">Granular Permissions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-[#1A3E2A]">
                    {usersList.map((u) => (
                      <tr key={u.id}>
                        <td className="py-3 px-4">
                          <p className="font-medium text-slate-900 dark:text-white">{u.name}</p>
                          <p className="font-mono text-xs text-slate-500">{u.email}</p>
                        </td>
                        <td className="py-3 px-4">
                          <select
                            value={u.role}
                            onChange={(e) => handleRoleChange(u.id, e.target.value as UserRole)}
                            className="h-8 px-2 rounded-md text-xs font-semibold bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                          >
                            <option value="customer">customer</option>
                            <option value="staff">staff</option>
                            <option value="moderator">moderator</option>
                            <option value="admin">admin</option>
                          </select>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex flex-wrap gap-1.5">
                            {PERM_KEYS.map(({ key, label }) => {
                              const active = Boolean(u.permissions?.[key]);
                              return (
                                <button
                                  key={key}
                                  type="button"
                                  disabled={u.role === 'admin'}
                                  onClick={() => handleTogglePermission(u, key)}
                                  className={`px-2 py-1 rounded text-[11px] font-semibold border transition-colors ${
                                    active || u.role === 'admin'
                                      ? 'bg-[#DCFCE7] border-[#16A34A]/50 text-[#15803D] dark:bg-[#16A34A]/20 dark:text-[#22C55E]'
                                      : 'bg-slate-50 dark:bg-[#072114] border-slate-200 dark:border-[#1A3E2A] text-slate-400'
                                  } ${u.role === 'admin' ? 'opacity-70 cursor-not-allowed' : ''}`}
                                >
                                  {label}
                                </button>
                              );
                            })}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 8. VENDORS & PAYOUTS */}
          {tab === 'vendors' && isAdmin && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="font-display font-bold text-2xl text-slate-900 dark:text-white">
                  Vendors, Commissions & Payouts
                </h1>
                <span className="text-xs font-mono text-slate-500">
                  {vendorsList.length} Sellers · {vendorsList.filter((v) => v.status === 'pending').length} Pending Approval
                </span>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-[#1A3E2A] bg-white dark:bg-[#0D2B1B] overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-[#072114] text-slate-500 uppercase">
                    <tr>
                      <th className="py-3 px-4">Shop & Owner</th>
                      <th className="py-3 px-3">Status</th>
                      <th className="py-3 px-3">Commission %</th>
                      <th className="py-3 px-3">Sales / Comm</th>
                      <th className="py-3 px-3">Escrow / Refunds</th>
                      <th className="py-3 px-3">Cleared Due</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-[#1A3E2A]">
                    {vendorsList.map((v) => (
                      <tr key={v.id}>
                        <td className="py-3 px-4">
                          <button
                            type="button"
                            onClick={() => setSelectedVendorId(v.id)}
                            className="text-left font-bold text-slate-900 dark:text-white hover:text-[#16A34A] dark:hover:text-[#22C55E] hover:underline"
                            title="Open full vendor profile"
                          >
                            {v.shopName}
                          </button>
                          <p className="text-[11px] text-slate-500">
                            {v.ownerName} · {v.phone}
                          </p>
                          <p className="text-[10px] text-slate-500 font-mono">
                            NID: {v.nidNumber || '—'} · TL: {v.tradeLicenseNumber || '—'}
                          </p>
                          {v.email && <p className="text-[10px] text-slate-400">{v.email}</p>}
                        </td>
                        <td className="py-3 px-3">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            v.status === 'approved' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300' :
                            v.status === 'pending' ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300' :
                            'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300'
                          }`}>
                            {v.status}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          <input
                            type="number"
                            min={0}
                            max={60}
                            defaultValue={v.commissionPercent}
                            onBlur={(e) => handleVendorPatch(v.id, { commissionPercent: Number(e.target.value) })}
                            className="w-16 px-2 py-1 rounded border border-slate-300 dark:border-[#1A3E2A] bg-slate-50 dark:bg-[#072114] font-mono text-xs"
                          />
                        </td>
                        <td className="py-3 px-3 font-mono tabular-nums">
                          <div>{formatBDT(v.grossSales ?? 0, lang)}</div>
                          <div className="text-[10px] text-amber-600">-{formatBDT(v.totalCommission ?? 0, lang)}</div>
                        </td>
                        <td className="py-3 px-3 font-mono tabular-nums">
                          <div className="text-amber-600">{formatBDT(v.pendingEscrow ?? 0, lang)}</div>
                          <div className="text-[10px] text-red-500">Ref: -{formatBDT(v.totalRefunds ?? 0, lang)}</div>
                        </td>
                        <td className="py-3 px-3 font-mono font-bold text-[#16A34A] tabular-nums">
                          {formatBDT(v.netPayable ?? 0, lang)}
                        </td>
                        <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setSelectedVendorId(v.id)}
                            className="px-2.5 py-1 rounded border border-slate-300 dark:border-[#245339] text-slate-700 dark:text-emerald-100 text-[11px] font-semibold"
                          >
                            Profile
                          </button>
                          {v.status !== 'approved' && (
                            <button
                              type="button"
                              onClick={() => handleVendorPatch(v.id, { status: 'approved', isVerified: true })}
                              className="px-2.5 py-1 rounded bg-[#16A34A] text-white text-[11px] font-semibold"
                            >
                              Approve
                            </button>
                          )}
                          {v.status === 'approved' && (
                            <button
                              type="button"
                              onClick={() => handleVendorPatch(v.id, { status: 'suspended' })}
                              className="px-2.5 py-1 rounded border border-red-300 text-red-600 text-[11px] font-semibold"
                            >
                              Suspend
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <form onSubmit={handleRecordPayout} className="rounded-2xl border border-slate-200 dark:border-[#1A3E2A] bg-white dark:bg-[#0D2B1B] p-5 space-y-3">
                  <h2 className="font-display font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                    <Wallet className="w-4 h-4 text-[#16A34A]" /> Record Vendor Settlement
                  </h2>
                  <select
                    required
                    value={payoutForm.vendorId || ''}
                    onChange={(e) => setPayoutForm({ ...payoutForm, vendorId: Number(e.target.value) })}
                    className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] text-xs"
                  >
                    <option value="">Select Seller...</option>
                    {vendorsList.map((v) => (
                      <option key={v.id} value={v.id}>{v.shopName} (Due: ৳{v.netPayable ?? 0})</option>
                    ))}
                  </select>
                  <div className="grid grid-cols-2 gap-2.5">
                    <input
                      required
                      type="number"
                      placeholder="Amount (৳)"
                      value={payoutForm.amount}
                      onChange={(e) => setPayoutForm({ ...payoutForm, amount: e.target.value })}
                      className="h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] text-xs font-mono"
                    />
                    <select
                      value={payoutForm.method}
                      onChange={(e) => setPayoutForm({ ...payoutForm, method: e.target.value as 'bkash' | 'nagad' | 'bank' })}
                      className="h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] text-xs"
                    >
                      <option value="bkash">bKash</option>
                      <option value="nagad">Nagad</option>
                      <option value="bank">Bank EFT</option>
                    </select>
                  </div>
                  <input
                    placeholder="TrxID / Bank Ref"
                    value={payoutForm.reference}
                    onChange={(e) => setPayoutForm({ ...payoutForm, reference: e.target.value })}
                    className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] text-xs font-mono"
                  />
                  <button type="submit" className="w-full py-2.5 rounded-lg bg-[#16A34A] text-white text-xs font-semibold">
                    Mark Settlement Paid
                  </button>
                  {payoutsList.length > 0 && (
                    <div className="pt-3 border-t border-slate-100 dark:border-[#1A3E2A] space-y-1.5 text-xs">
                      {payoutsList.slice(0, 5).map((po) => (
                        <div key={po.id} className="flex justify-between">
                          <span className="truncate">{po.vendorShopName} ({po.method.toUpperCase()})</span>
                          <span className="font-mono text-[#16A34A] font-semibold">{formatBDT(po.amount, lang)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </form>

                <div className="rounded-2xl border border-slate-200 dark:border-[#1A3E2A] bg-white dark:bg-[#0D2B1B] p-5 space-y-3">
                  <h2 className="font-display font-bold text-base text-slate-900 dark:text-white">
                    Category Commission Overrides (%)
                  </h2>
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-[#1A3E2A] text-xs">
                    {categories.filter((c) => c.parentId === null).map((c) => (
                      <div key={c.id} className="py-2.5 flex items-center justify-between gap-2">
                        <span className="font-medium text-slate-800 dark:text-emerald-100">{c.nameEn}</span>
                        <input
                          type="number"
                          min={0}
                          max={60}
                          placeholder={`${tgSettings.defaultCommissionPercent}%`}
                          defaultValue={c.commissionPercent ?? ''}
                          onBlur={(e) => handleCategoryCommission(c.id, e.target.value)}
                          className="w-20 px-2 py-1 rounded border border-slate-300 dark:border-[#1A3E2A] bg-slate-50 dark:bg-[#072114] font-mono text-xs text-right"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'boosts' && isAdmin && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="font-display font-bold text-2xl text-slate-900 dark:text-white">
                    Sponsored Placements & Boost Pricing
                  </h1>
                  <p className="text-xs text-slate-500">
                    Expired campaigns are automatically removed once end date passes.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleSaveBoostPricing}
                  className="px-4 py-2 rounded-lg bg-[#16A34A] text-white text-xs font-semibold"
                >
                  Save Pricing Matrix
                </button>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-[#1A3E2A] bg-white dark:bg-[#0D2B1B] overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-[#072114] text-slate-500 uppercase">
                    <tr>
                      <th className="py-3 px-4">Placement Zone</th>
                      <th className="py-3 px-3">3 Days (৳)</th>
                      <th className="py-3 px-3">7 Days (৳)</th>
                      <th className="py-3 px-3">30 Days (৳)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-[#1A3E2A]">
                    {(['hero_banner', 'flash_sale', 'featured_product', 'category_spotlight'] as BoostZone[]).map((z) => (
                      <tr key={z}>
                        <td className="py-3 px-4 font-semibold capitalize text-slate-900 dark:text-white">
                          {z.replace('_', ' ')}
                        </td>
                        {(['3', '7', '30'] as const).map((d) => (
                          <td key={d} className="py-2.5 px-3">
                            <input
                              type="number"
                              min={0}
                              value={boostPricing[z][d]}
                              onChange={(e) =>
                                setBoostPricing((prev) => ({
                                  ...prev,
                                  [z]: { ...prev[z], [d]: Number(e.target.value) },
                                }))
                              }
                              className="w-24 h-8 px-2 rounded-md border border-slate-300 dark:border-[#1A3E2A] bg-slate-50 dark:bg-[#072114] font-mono text-xs"
                            />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-[#1A3E2A] bg-white dark:bg-[#0D2B1B] overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-[#072114] text-slate-500 uppercase">
                    <tr>
                      <th className="py-3 px-4">Shop & Product</th>
                      <th className="py-3 px-3">Zone / Days</th>
                      <th className="py-3 px-3">Payment</th>
                      <th className="py-3 px-3">Status</th>
                      <th className="py-3 px-3 text-right">Views / Orders</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-[#1A3E2A]">
                    {boostsList.length === 0 ? (
                      <tr><td colSpan={6} className="py-8 text-center text-slate-500">No boost requests yet.</td></tr>
                    ) : (
                      boostsList.map((b) => (
                        <tr key={b.id}>
                          <td className="py-3 px-4">
                            <p className="font-bold text-slate-900 dark:text-white">{b.productNameEn}</p>
                            <p className="text-[11px] text-slate-500">{b.vendorShopName}</p>
                          </td>
                          <td className="py-3 px-3 font-mono text-[11px]">
                            <div>{b.zone.replace('_', ' ')}</div>
                            <div className="text-slate-400">{b.durationDays}d · {formatBDT(b.feeAmount, lang)}</div>
                          </td>
                          <td className="py-3 px-3 font-mono text-[11px]">
                            <span className="uppercase font-semibold">{b.paymentMethod}</span>
                            {b.paymentRef && <div className="text-slate-400">{b.paymentRef}</div>}
                          </td>
                          <td className="py-3 px-3">
                            <span className={`px-2 py-0.5 rounded uppercase text-[10px] font-bold ${
                              b.status === 'active' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300' :
                              b.status === 'pending' ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300' :
                              'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                            }`}>{b.status}</span>
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums">
                            {b.viewsCount} / <span className="font-bold text-[#16A34A]">{b.attributedOrders}</span>
                          </td>
                          <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                            {b.status === 'pending' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleBoostAction(b.id, 'active')}
                                  className="px-2.5 py-1 rounded bg-[#16A34A] text-white text-[11px] font-semibold"
                                >
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleBoostAction(b.id, 'rejected')}
                                  className="px-2.5 py-1 rounded border border-red-300 text-red-600 text-[11px] font-semibold"
                                >
                                  Reject
                                </button>
                              </>
                            )}
                            {b.status === 'active' && (
                              <button
                                type="button"
                                onClick={() => handleBoostAction(b.id, 'expired')}
                                className="px-2.5 py-1 rounded border border-slate-300 text-slate-600 dark:text-slate-300 text-[11px] font-semibold"
                              >
                                Expire Now
                              </button>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-[#1A3E2A]">
                <AdminHeroBannersEditor
                  banners={banners}
                  onChange={setBanners}
                  onSaveBanner={handleUpdateBanner}
                  onCreateBanner={handleCreateBanner}
                  onDeleteBanner={handleDeleteBanner}
                />
              </div>
            </div>
          )}

          {tab === 'returns' && (
            <div className="space-y-4">
              <h1 className="font-display font-bold text-2xl text-slate-900 dark:text-white">
                Return & Refund Requests
              </h1>
              {returnsList.length === 0 ? (
                <div className="p-10 text-center rounded-2xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] text-sm text-slate-500">
                  No return requests submitted yet.
                </div>
              ) : (
                returnsList.map((r) => (
                  <div key={r.id} className="p-5 rounded-2xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] space-y-2.5 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {r.orderCode || `Order #${r.orderId}`} · {r.customerName} ({r.vendorShopName || 'DigiShop'})
                      </span>
                      <span className={`px-2 py-0.5 rounded uppercase text-[10px] font-bold ${
                        r.status === 'approved' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300' :
                        r.status === 'rejected' ? 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300' :
                        'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                      }`}>{r.status}</span>
                    </div>
                    <p className="font-semibold text-slate-800 dark:text-slate-100">
                      {r.reason} — <span className="font-mono text-[#16A34A]">{formatBDT(r.refundAmount, lang)}</span>
                    </p>
                    {r.details && <p className="text-xs text-slate-600 dark:text-slate-300">{r.details}</p>}
                    {r.photoUrl && (
                      <img src={r.photoUrl} alt="Return evidence" referrerPolicy="no-referrer" className="w-24 h-24 rounded-lg object-cover border border-slate-200 dark:border-[#1A3E2A]" />
                    )}
                    {r.status === 'pending' && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        <input
                          value={returnNotes[r.id] ?? ''}
                          onChange={(e) => setReturnNotes((prev) => ({ ...prev, [r.id]: e.target.value }))}
                          placeholder="Admin decision note..."
                          className="flex-1 min-w-[180px] h-9 px-3 rounded-lg text-xs bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                        />
                        <button
                          type="button"
                          onClick={() => handleResolveReturn(r.id, 'approved')}
                          className="px-3.5 h-9 rounded-lg bg-[#16A34A] text-white text-xs font-semibold"
                        >
                          Approve Refund
                        </button>
                        <button
                          type="button"
                          onClick={() => handleResolveReturn(r.id, 'rejected')}
                          className="px-3.5 h-9 rounded-lg border border-red-300 text-red-600 text-xs font-semibold"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'audit' && (
            <div className="space-y-5">
              <h1 className="font-display font-bold text-2xl text-slate-900 dark:text-white">
                Audit Logs
              </h1>
              <div className="rounded-2xl border border-slate-200 dark:border-[#1A3E2A] bg-white dark:bg-[#0D2B1B] divide-y divide-slate-100 dark:divide-[#1A3E2A]">
                {auditLogs.map((log) => (
                  <div key={log.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
                    <div>
                      <p className="font-medium text-slate-900 dark:text-white">{log.summary}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {log.actorName} ({log.actorRole}) · <span className="font-mono">{log.action}</span> · {log.entityType}:{log.entityId}
                      </p>
                    </div>
                    <span className="text-[11px] font-mono text-slate-400 shrink-0">
                      {new Date(log.createdAt).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Sub-Order View / Manage Modal */}
      {selectedSubOrder && (() => {
        const parent = orders.find((o) => o.id === selectedSubOrder.orderId) ?? null;
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-[1px]">
            <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#163E28] shadow-2xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-[#163E28] flex items-center justify-between">
                <div>
                  <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">
                    {selectedSubOrder.subOrderCode}
                  </h3>
                  <p className="text-[11px] font-mono text-slate-500 dark:text-emerald-200/70">
                    Parent Order: {selectedSubOrder.orderCode} · {selectedSubOrder.vendorShopName}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedSubOrder(null)}
                  className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#072114] text-slate-500"
                  aria-label="Close modal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4 text-xs">
                <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#163E28]">
                  <div>
                    <p className="text-slate-400">Customer & Area</p>
                    <p className="font-semibold text-slate-900 dark:text-white mt-0.5">{selectedSubOrder.customerName}</p>
                    <p className="font-mono text-[11px] text-slate-500">{selectedSubOrder.customerPhone}</p>
                    <p className="text-slate-500">{selectedSubOrder.district}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-slate-400">Financials</p>
                    <p className="font-mono font-bold text-sm text-slate-900 dark:text-white tabular-nums mt-0.5">
                      {formatBDT(selectedSubOrder.totalAmount, lang)}
                    </p>
                    <p className="font-mono text-[#16A34A] dark:text-[#22C55E] tabular-nums">
                      Commission: {formatBDT(selectedSubOrder.commissionAmount, lang)} ({selectedSubOrder.commissionPercent}%)
                    </p>
                    <p className="font-mono text-slate-500 tabular-nums">
                      Vendor Net: {formatBDT(selectedSubOrder.vendorEarning, lang)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#163E28]">
                  <div className="inline-flex items-center gap-2 font-mono">
                    <Truck className="w-4 h-4 text-[#16A34A]" />
                    <span>
                      {selectedSubOrder.trackingCode
                        ? `${selectedSubOrder.courierName} · ${selectedSubOrder.trackingCode}`
                        : 'Courier not dispatched yet'}
                    </span>
                  </div>
                  <span className="uppercase font-semibold text-slate-600 dark:text-emerald-200">
                    {selectedSubOrder.status}
                  </span>
                </div>

                {parent && (
                  <div className="space-y-2.5 pt-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-slate-600 dark:text-emerald-200/80 font-medium">
                        Parent Order Status
                      </span>
                      <select
                        value={parent.status}
                        onChange={async (e) => {
                          await handleOrderPatch(parent.id, { status: e.target.value as OrderStatus });
                          setSelectedSubOrder(null);
                        }}
                        className="h-8 px-2.5 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#163E28] text-xs font-semibold"
                      >
                        {(['pending', 'confirmed', 'shipped', 'delivered', 'cancelled'] as OrderStatus[]).map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </div>

                    {(parent.paymentMethod === 'bkash' || parent.paymentMethod === 'nagad' || parent.paymentMethod === 'rocket') && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-600 dark:text-emerald-200/80">
                          Payment: <strong className="uppercase">{parent.paymentMethod}</strong>{' '}
                          {parent.paymentRef && <span className="font-mono">({parent.paymentRef})</span>}
                        </span>
                        <button
                          type="button"
                          onClick={async () => {
                            await handleOrderPatch(parent.id, {
                              trxVerified: !parent.trxVerified,
                              paymentStatus: !parent.trxVerified ? 'paid' : 'pending',
                            });
                            setSelectedSubOrder(null);
                          }}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 ${
                            parent.trxVerified
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {parent.trxVerified ? 'TrxID Verified' : 'Verify TrxID'}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="px-5 py-3.5 border-t border-slate-200 dark:border-[#163E28] flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-[#072114]/60">
                <button
                  type="button"
                  onClick={() => {
                    if (parent) setInvoiceOrder(parent);
                    setSelectedSubOrder(null);
                  }}
                  disabled={!parent}
                  className="px-3.5 h-9 rounded-lg border border-slate-200 dark:border-[#163E28] text-xs font-semibold text-slate-700 dark:text-emerald-100 inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <FileText className="w-3.5 h-3.5" /> Open Invoice
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSubOrder(null);
                    setTab('orders');
                  }}
                  className="px-4 h-9 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-semibold"
                >
                  Manage in Orders
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Product Edit/Create Modal (2-Column Studio) */}
      {editingProduct && (
        <ProductFormEditor
          mode="admin"
          layout="modal"
          initialProduct={editingProduct}
          categories={categories}
          brands={brands}
          onCategoryCreated={(cat) => {
            setCategories((prev) => [...prev, cat]);
            void onStorefrontChanged();
          }}
          onBrandCreated={(brand) => {
            setBrands((prev) => [...prev, brand]);
            void onStorefrontChanged();
          }}
          onSaved={async (_product, isNew) => {
            onToast(isNew ? 'Product created!' : 'Product updated!');
            setEditingProduct(null);
            await refreshAll();
            await onStorefrontChanged();
          }}
          onCancel={() => setEditingProduct(null)}
          onToast={onToast}
        />
      )}

      {selectedVendorId !== null && (
        <AdminVendorProfileModal
          vendorId={selectedVendorId}
          lang={lang}
          onClose={() => setSelectedVendorId(null)}
          onChanged={async () => {
            await refreshAll();
            await onStorefrontChanged();
          }}
          onToast={onToast}
        />
      )}

      {labelOrders && (
        <AdminShippingLabelModal
          labels={labelOrders}
          lang={lang}
          onClose={() => setLabelOrders(null)}
        />
      )}

      {timelineOrder && (
        <AdminOrderTimelineEditModal
          order={timelineOrder}
          onClose={() => setTimelineOrder(null)}
          onSaved={refreshAll}
          onToast={onToast}
        />
      )}
    </div>
  );
}
