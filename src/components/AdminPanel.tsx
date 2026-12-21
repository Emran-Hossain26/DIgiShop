import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  CheckCircle2,
  FileText,
  FolderTree,
  History,
  LayoutTemplate,
  MessageSquare,
  Package,
  Plus,
  Printer,
  Rocket,
  RotateCcw,
  Send,
  Shield,
  ShoppingBag,
  Store,
  Trash2,
  UserPlus,
  Wallet,
  X,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { apiFetch } from '../lib/api.ts';
import { formatBDT, orderStatusLabel } from '../shared/i18n.ts';
import type {
  AdminOverviewDTO,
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
import { BrandLogo } from './BrandLogo.tsx';
import { ProductFormEditor } from './ProductFormEditor.tsx';

type AdminTab = 'overview' | 'products' | 'taxonomy' | 'orders' | 'vendors' | 'boosts' | 'returns' | 'notifications' | 'questions' | 'cms' | 'users' | 'audit';

interface AdminPanelProps {
  user: UserDTO;
  lang: Language;
  initialTab?: AdminTab;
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

export function AdminPanel({
  user,
  lang,
  initialTab = 'overview',
  onStorefrontChanged,
  onExit,
  onToast,
}: AdminPanelProps) {
  const isAdmin = user.role === 'admin';
  const [tab, setTab] = useState<AdminTab>(initialTab);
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

  // Taxonomy creation
  const [newCatNameEn, setNewCatNameEn] = useState('');
  const [newCatNameBn, setNewCatNameBn] = useState('');
  const [newCatParentId, setNewCatParentId] = useState<string>('');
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

  const refreshAll = async () => {
    setLoading(true);
    try {
      const [ov, pr, tx, od, qRes, al, retRes] = await Promise.all([
        apiFetch<AdminOverviewDTO>('/api/admin/overview'),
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
  };

  useEffect(() => {
    refreshAll();
  }, [orderFilter]);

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
        }),
      });
      setNewCatNameEn('');
      setNewCatNameBn('');
      setNewCatParentId('');
      await refreshAll();
      await onStorefrontChanged();
      onToast(newCatParentId ? 'Sub-category added' : 'Category added');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to add category');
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

  const handleVendorPatch = async (vendorId: number, patch: { status?: VendorStatus; isVerified?: boolean; commissionPercent?: number; freeDeliveryMinOrder?: number }) => {
    try {
      await apiFetch(`/api/admin/vendors/${vendorId}`, { method: 'PATCH', body: JSON.stringify(patch) });
      onToast('Vendor updated');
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

  const navItems: Array<{ id: AdminTab; label: string; icon: typeof BarChart3; adminOnly?: boolean }> = [
    { id: 'overview', label: 'Overview', icon: BarChart3 },
    { id: 'orders', label: 'Orders & Invoices', icon: ShoppingBag },
    { id: 'vendors', label: 'Vendors & Payouts', icon: Store, adminOnly: true },
    { id: 'boosts', label: `Sponsored (${boostsList.filter((b) => b.status === 'pending').length})`, icon: Rocket, adminOnly: true },
    { id: 'returns', label: `Returns (${returnsList.filter((r) => r.status === 'pending').length})`, icon: RotateCcw },
    { id: 'notifications', label: 'Telegram & Logs', icon: Bell, adminOnly: true },
    { id: 'products', label: 'Products & Bulk', icon: Package },
    { id: 'questions', label: 'Product Q&A', icon: MessageSquare },
    { id: 'taxonomy', label: 'Categories & Brands', icon: FolderTree, adminOnly: true },
    { id: 'cms', label: 'Homepage CMS', icon: LayoutTemplate, adminOnly: true },
    { id: 'users', label: 'Users & RBAC', icon: Shield, adminOnly: true },
    { id: 'audit', label: 'Audit Logs', icon: History },
  ];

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
              <BrandLogo showTagline taglineText="IT Gear, Gadgets & Accessories" />
              <p className="text-xs text-slate-500 mt-3">
                Kawran Bazar, Dhaka, Bangladesh · +8801924437817 · engremran.it@gmail.com
              </p>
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

          <p className="text-center text-xs text-slate-400 pt-4 border-t border-slate-100">
            Thank you for shopping with DigiShop. Keep this invoice for warranty claims.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Sidebar */}
        <aside className="lg:col-span-3 rounded-2xl bg-[#05190E] text-white border border-[#1A3E2A] p-4 space-y-4">
          <div className="pb-3 border-b border-[#163E28] flex items-center justify-between">
            <div>
              <p className="font-display font-bold text-sm">DigiShop Admin</p>
              <p className="text-[11px] font-mono text-[#22C55E] uppercase mt-0.5">{user.role} Access</p>
            </div>
            <button
              type="button"
              onClick={onExit}
              className="text-xs text-emerald-200 hover:text-white underline underline-offset-2"
            >
              Store
            </button>
          </div>

          <nav className="space-y-1">
            {navItems
              .filter((item) => !item.adminOnly || isAdmin)
              .map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`w-full px-3 py-2.5 rounded-lg text-[13px] font-medium flex items-center gap-2.5 transition-colors ${
                    tab === item.id
                      ? 'bg-[#22C55E] text-[#05190E] font-semibold'
                      : 'text-emerald-100/80 hover:bg-[#0D2B1B] hover:text-white'
                  }`}
                >
                  <item.icon className="w-4 h-4 shrink-0" />
                  {item.label}
                </button>
              ))}
          </nav>
        </aside>

        {/* Main Workspace */}
        <section className="lg:col-span-9 space-y-6">
          {loading && !overview ? (
            <div className="h-64 rounded-2xl bg-slate-100 dark:bg-[#0D2B1B] animate-pulse" />
          ) : null}

          {/* 1. OVERVIEW */}
          {tab === 'overview' && overview && (
            <div className="space-y-6">
              <div>
                <h1 className="font-display font-bold text-2xl text-slate-900 dark:text-white">
                  Operations Overview
                </h1>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Live PostgreSQL metrics for DigiShop
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  {
                    label: 'Total Sales',
                    value: overview.totalSales !== null ? formatBDT(overview.totalSales, lang) : 'Restricted',
                    note: `${overview.orderCount} orders`,
                  },
                  { label: 'Pending Orders', value: String(overview.pendingOrders), note: 'Awaiting confirmation' },
                  { label: 'Low Stock Alerts', value: String(overview.lowStockCount), note: `${overview.outOfStockCount} out of stock` },
                  { label: 'Drafts & Q&A', value: `${overview.draftProducts} / ${overview.openQuestions}`, note: 'Draft products / Open Q&A' },
                ].map((kpi) => (
                  <div
                    key={kpi.label}
                    className="p-5 rounded-xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A]"
                  >
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{kpi.label}</p>
                    <p className="font-mono font-bold text-2xl tabular-nums text-slate-900 dark:text-white mt-2">
                      {kpi.value}
                    </p>
                    <p className="text-[11px] text-[#16A34A] dark:text-[#22C55E] mt-1">{kpi.note}</p>
                  </div>
                ))}
              </div>

              {overview.totalSales !== null && overview.revenueByDay.length > 0 && (
                <div className="p-5 rounded-2xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A]">
                  <h2 className="font-display font-bold text-base text-slate-900 dark:text-white mb-4">
                    Revenue Trend (BDT ৳)
                  </h2>
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={overview.revenueByDay}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} vertical={false} />
                        <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                        <YAxis
                          tickFormatter={(v) => `৳${Math.round(Number(v) / 1000)}k`}
                          tick={{ fontSize: 12, fill: '#64748b' }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          formatter={(val) => [formatBDT(Number(val), 'en'), 'Revenue']}
                          contentStyle={{
                            backgroundColor: '#05190E',
                            borderColor: '#1A3E2A',
                            borderRadius: '10px',
                            color: '#fff',
                          }}
                        />
                        <Bar dataKey="revenue" fill="#22C55E" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}

              {overview.lowStockProducts.length > 0 && (
                <div className="p-5 rounded-2xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] space-y-3">
                  <h2 className="font-display font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-500" />
                    Inventory Requiring Attention
                  </h2>
                  <div className="divide-y divide-slate-100 dark:divide-[#1A3E2A]">
                    {overview.lowStockProducts.map((p) => (
                      <div key={p.id} className="py-2.5 flex items-center justify-between gap-4 text-sm">
                        <div className="min-w-0">
                          <p className="font-medium text-slate-900 dark:text-white truncate">{p.nameEn}</p>
                          <p className="font-mono text-[11px] text-slate-500">{p.sku}</p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className={`text-xs font-mono font-semibold ${p.stockQty === 0 ? 'text-red-500' : 'text-amber-500'}`}>
                            {p.stockQty} left
                          </span>
                          <button
                            type="button"
                            onClick={() => handleQuickStock(p.id, p.stockQty + 10)}
                            className="px-2.5 py-1 rounded-md bg-[#DCFCE7] text-[#15803D] text-xs font-semibold"
                          >
                            +10 Stock
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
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

              <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-[#1A3E2A] bg-white dark:bg-[#0D2B1B]">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 dark:bg-[#05190E] text-xs text-slate-500 text-left border-b border-slate-200 dark:border-[#1A3E2A]">
                    <tr>
                      <th className="py-3 px-4">Order</th>
                      <th className="py-3 px-4">Customer</th>
                      <th className="py-3 px-4">Payment / TrxID</th>
                      <th className="py-3 px-4">Delivery Assignee</th>
                      <th className="py-3 px-4 text-right">Total</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Invoice</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-[#1A3E2A]">
                    {orders.map((ord) => (
                      <tr key={ord.id} className="hover:bg-slate-50/70 dark:hover:bg-[#072114]/50">
                        <td className="py-3 px-4">
                          <p className="font-mono font-semibold text-slate-900 dark:text-white">{ord.orderCode}</p>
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
                        <td className="py-3 px-4">
                          <input
                            defaultValue={ord.deliveryAssignee || ''}
                            placeholder="e.g. Pathao"
                            onBlur={(e) => {
                              const next = e.target.value.trim();
                              if (next !== (ord.deliveryAssignee || '')) {
                                handleOrderPatch(ord.id, { deliveryAssignee: next });
                              }
                            }}
                            className="w-28 h-8 px-2 rounded-md text-xs bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                          />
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
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => setInvoiceOrder(ord)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#16A34A] dark:text-[#22C55E] hover:underline"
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

          {/* 3. PRODUCTS CRUD & BULK EDIT */}
          {tab === 'products' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="font-display font-bold text-2xl text-slate-900 dark:text-white">
                  Catalog Products
                </h1>
                {isAdmin && (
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
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#16A34A] text-white text-sm font-semibold"
                  >
                    <Plus className="w-4 h-4" /> Add Product
                  </button>
                )}
              </div>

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
                      <th className="py-3 px-4 text-right">Stock</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-[#1A3E2A]">
                    {products.map((p) => (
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
                            {formatBDT(p.salePrice ?? p.regularPrice, lang)}
                          </span>
                          {p.salePrice && (
                            <span className="block text-[11px] text-slate-400 line-through">
                              {formatBDT(p.regularPrice, lang)}
                            </span>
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
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 4. PRODUCT Q&A MODERATION */}
          {tab === 'questions' && (
            <div className="space-y-4">
              <h1 className="font-display font-bold text-2xl text-slate-900 dark:text-white">
                Customer Questions & Reviews
              </h1>
              <div className="space-y-3">
                {questions.length === 0 ? (
                  <p className="text-sm text-slate-500">No questions yet.</p>
                ) : (
                  questions.map((q) => (
                    <div
                      key={q.id}
                      className="p-4 rounded-xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] space-y-2.5"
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
                          className="flex-1 h-9 px-3 rounded-lg text-xs bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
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
                        <div className="flex items-center justify-between text-sm">
                          <div>
                            <p className="font-semibold text-slate-900 dark:text-white">{cat.nameEn}</p>
                            <p className="text-xs text-slate-500">{cat.nameBn} · {subs.length} sub</p>
                          </div>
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

          {/* 6. HOMEPAGE CMS */}
          {tab === 'cms' && isAdmin && promo && (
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

              <div className="space-y-4">
                <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                  Hero Carousel Banners
                </h2>
                {banners.map((b, idx) => (
                  <div
                    key={b.id}
                    className="p-5 rounded-2xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-mono text-slate-500">Slide #{idx + 1}</span>
                      <button
                        type="button"
                        onClick={() => handleUpdateBanner(b)}
                        className="px-3 py-1.5 rounded-lg bg-[#16A34A] text-white text-xs font-semibold"
                      >
                        Save Slide
                      </button>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                      <input
                        value={b.titleEn}
                        onChange={(e) => {
                          const next = [...banners];
                          next[idx] = { ...b, titleEn: e.target.value };
                          setBanners(next);
                        }}
                        className="h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                        aria-label="Banner title English"
                      />
                      <input
                        value={b.titleBn}
                        onChange={(e) => {
                          const next = [...banners];
                          next[idx] = { ...b, titleBn: e.target.value };
                          setBanners(next);
                        }}
                        className="h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                        aria-label="Banner title Bangla"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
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
                          <p className="font-bold text-slate-900 dark:text-white">{v.shopName}</p>
                          <p className="text-[11px] text-slate-500">{v.ownerName} · {v.phone} · {v.nidOrTradeLicense}</p>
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

          {tab === 'notifications' && isAdmin && (
            <div className="space-y-6">
              <h1 className="font-display font-bold text-2xl text-slate-900 dark:text-white">
                Telegram Bot Settings & Notification Logs
              </h1>
              <form onSubmit={handleSaveTelegram} className="max-w-2xl rounded-2xl border border-slate-200 dark:border-[#1A3E2A] bg-white dark:bg-[#0D2B1B] p-5 space-y-4">
                <label className="block text-xs font-medium text-slate-700 dark:text-emerald-100">
                  Telegram Bot Token (Stored privately server-side, never exposed publicly)
                  <input
                    type="password"
                    value={tgSettings.botToken}
                    onChange={(e) => setTgSettings({ ...tgSettings, botToken: e.target.value })}
                    placeholder="123456:ABC-DEF1234ghIkl-zyx57W2v1u123ew11"
                    className="mt-1 w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] text-xs font-mono"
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
                      className="mt-1 w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] text-xs font-mono"
                    />
                  </label>
                </div>
                <button type="submit" className="px-5 py-2.5 rounded-lg bg-[#16A34A] text-white text-xs font-semibold">
                  Save Telegram Settings
                </button>
              </form>

              <div className="rounded-2xl border border-slate-200 dark:border-[#1A3E2A] bg-white dark:bg-[#0D2B1B] divide-y divide-slate-100 dark:divide-[#1A3E2A]">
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
    </div>
  );
}
