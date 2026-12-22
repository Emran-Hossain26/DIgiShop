import { useEffect, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  FileText,
  Lock,
  MessageSquare,
  Package,
  Plus,
  Printer,
  RotateCcw,
  Send,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { formatBDT, orderStatusLabel } from '../shared/i18n.ts';
import type {
  AdminOverviewDTO,
  CategoryDTO,
  Language,
  OrderDTO,
  OrderStatus,
  ProductDTO,
  ProductQuestionDTO,
  RestockAlertDTO,
  ReturnRequestDTO,
  ReturnStatus,
  UserDTO,
} from '../shared/types.ts';
import { BrandLogo } from './BrandLogo.tsx';

type ModTab = 'orders' | 'products' | 'questions' | 'returns' | 'restock';

interface ModeratorPanelProps {
  user: UserDTO;
  lang: Language;
  initialTab?: ModTab;
  onStorefrontChanged: () => Promise<void>;
  onExit: () => void;
  onToast: (msg: string) => void;
}

export function ModeratorPanel({
  user,
  lang,
  initialTab = 'orders',
  onStorefrontChanged,
  onExit,
  onToast,
}: ModeratorPanelProps) {
  const [tab, setTab] = useState<ModTab>(initialTab);
  const [overview, setOverview] = useState<AdminOverviewDTO | null>(null);
  const [orders, setOrders] = useState<OrderDTO[]>([]);
  const [products, setProducts] = useState<ProductDTO[]>([]);
  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [questions, setQuestions] = useState<ProductQuestionDTO[]>([]);
  const [returnsList, setReturnsList] = useState<ReturnRequestDTO[]>([]);
  const [returnNotes, setReturnNotes] = useState<Record<number, string>>({});
  const [alerts, setAlerts] = useState<RestockAlertDTO[]>([]);
  const [replyDrafts, setReplyDrafts] = useState<Record<number, string>>({});
  const [invoiceOrder, setInvoiceOrder] = useState<OrderDTO | null>(null);
  const [draftOpen, setDraftOpen] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [draftSku, setDraftSku] = useState('');
  const [draftPrice, setDraftPrice] = useState('1500');
  const [draftStock, setDraftStock] = useState('10');
  const [draftCatId, setDraftCatId] = useState<number>(1);
  const [loading, setLoading] = useState(true);

  const canDelete = Boolean(user.permissions?.canDeleteRecords || user.role === 'admin');
  const canViewReports = Boolean(user.permissions?.canViewReports || user.role === 'admin');

  const refreshAll = async () => {
    setLoading(true);
    try {
      const [ov, od, pr, tx, qRes, alRes, retRes] = await Promise.all([
        apiFetch<AdminOverviewDTO>('/api/admin/overview'),
        apiFetch<{ orders: OrderDTO[] }>('/api/admin/orders'),
        apiFetch<{ products: ProductDTO[] }>('/api/admin/products'),
        apiFetch<{ categories: CategoryDTO[] }>('/api/admin/taxonomy'),
        apiFetch<{ questions: ProductQuestionDTO[] }>('/api/admin/questions').catch(() => ({ questions: [] })),
        apiFetch<{ alerts: RestockAlertDTO[] }>('/api/admin/restock-alerts').catch(() => ({ alerts: [] })),
        apiFetch<{ returns: ReturnRequestDTO[] }>('/api/admin/returns').catch(() => ({ returns: [] })),
      ]);
      setOverview(ov);
      setOrders(od.orders);
      setProducts(pr.products);
      setCategories(tx.categories);
      if (tx.categories[0]) setDraftCatId((prev) => prev || tx.categories[0].id);
      setQuestions(qRes.questions);
      setAlerts(alRes.alerts);
      setReturnsList(retRes.returns);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to load moderator workspace');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshAll();
  }, []);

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

  const handleStockUpdate = async (productId: number, stockQty: number) => {
    try {
      await apiFetch(`/api/admin/products/${productId}/stock`, {
        method: 'PATCH',
        body: JSON.stringify({ stockQty }),
      });
      onToast('Stock updated');
      await refreshAll();
      await onStorefrontChanged();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Stock update failed');
    }
  };

  const handleCreateDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftName.trim() || !draftSku.trim()) return;
    try {
      await apiFetch('/api/admin/products', {
        method: 'POST',
        body: JSON.stringify({
          nameEn: draftName.trim(),
          nameBn: draftName.trim(),
          sku: draftSku.trim(),
          categoryId: Number(draftCatId),
          regularPrice: Number(draftPrice || 1000),
          stockQty: Number(draftStock || 0),
          svgKind: 'charger',
        }),
      });
      setDraftName('');
      setDraftSku('');
      setDraftOpen(false);
      onToast('Draft product submitted for Admin approval');
      await refreshAll();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to create draft');
    }
  };

  const handleReplyQuestion = async (id: number) => {
    const replyText = (replyDrafts[id] || '').trim();
    if (!replyText) return;
    try {
      await apiFetch(`/api/admin/questions/${id}/reply`, {
        method: 'PATCH',
        body: JSON.stringify({ replyText }),
      });
      setReplyDrafts((prev) => ({ ...prev, [id]: '' }));
      onToast('Reply sent');
      await refreshAll();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Reply failed');
    }
  };

  const handleNotifyAlert = async (id: number) => {
    try {
      await apiFetch(`/api/admin/restock-alerts/${id}/notify`, { method: 'PATCH' });
      onToast('Customer marked notified');
      await refreshAll();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Action failed');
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
      onToast(err instanceof Error ? err.message : 'Return resolution failed');
    }
  };

  if (invoiceOrder) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-8">
        <div className="no-print flex items-center justify-between mb-4">
          <button
            type="button"
            onClick={() => setInvoiceOrder(null)}
            className="text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-[#16A34A]"
          >
            ← Back to Moderation Queue
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#16A34A] text-white text-sm font-semibold"
          >
            <Printer className="w-4 h-4" /> Print Invoice
          </button>
        </div>
        <div className="print-invoice-root bg-white text-slate-900 border border-slate-200 rounded-2xl p-8 space-y-5">
          <div className="flex justify-between items-start border-b border-slate-200 pb-4">
            <div>
              <BrandLogo showTagline taglineText="IT Gear, Gadgets & Accessories" />
              <p className="text-xs text-slate-500 mt-2">
                Kawran Bazar, Dhaka, Bangladesh · +8801924437817 · engremran.it@gmail.com
              </p>
            </div>
            <div className="text-right">
              <p className="font-mono font-bold text-lg">{invoiceOrder.orderCode}</p>
              <p className="text-xs text-slate-500">{orderStatusLabel(invoiceOrder.status, 'en')}</p>
            </div>
          </div>
          <div className="text-sm">
            <p className="font-bold">{invoiceOrder.customerName}</p>
            <p className="font-mono text-xs">{invoiceOrder.customerPhone}</p>
            <p className="text-xs text-slate-600">{invoiceOrder.shippingAddress}</p>
          </div>
          <div className="flex justify-between font-bold border-t border-slate-200 pt-3">
            <span>Total ({invoiceOrder.paymentMethod.toUpperCase()})</span>
            <span className="font-mono">{formatBDT(invoiceOrder.totalAmount, 'en')}</span>
          </div>
        </div>
      </div>
    );
  }

  const tabs: Array<{ id: ModTab; label: string; icon: typeof ShoppingBag }> = [
    { id: 'orders', label: 'Order Moderation', icon: ShoppingBag },
    { id: 'products', label: 'Stock & Draft Queue', icon: Package },
    { id: 'questions', label: 'Customer Q&A', icon: MessageSquare },
    { id: 'returns', label: `Returns (${returnsList.filter((r) => r.status === 'pending').length})`, icon: RotateCcw },
    { id: 'restock', label: 'Restock Alerts', icon: Bell },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <aside className="lg:col-span-3 rounded-2xl bg-[#05190E] text-white border border-[#1A3E2A] p-4 space-y-4">
          <div className="pb-3 border-b border-[#163E28] flex items-center justify-between">
            <div>
              <p className="font-display font-bold text-sm">Moderator Desk</p>
              <p className="text-[11px] font-mono text-amber-400 uppercase mt-0.5">{user.role} Workspace</p>
            </div>
            <button
              type="button"
              onClick={onExit}
              className="text-xs text-emerald-200 hover:text-white underline underline-offset-2"
            >
              Store
            </button>
          </div>

          <nav className="flex lg:flex-col gap-1 overflow-x-auto no-scrollbar pb-1 lg:pb-0">
            {tabs.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`lg:w-full px-3 py-2.5 rounded-lg text-[12px] sm:text-[13px] font-medium flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
                  tab === item.id
                    ? 'bg-amber-400 text-[#05190E] font-semibold'
                    : 'text-emerald-100/80 hover:bg-[#0D2B1B] hover:text-white'
                }`}
              >
                <item.icon className="w-4 h-4 shrink-0" />
                {item.label}
              </button>
            ))}
          </nav>

          <div className="p-3 rounded-xl bg-[#0D2B1B] border border-[#1A3E2A] text-[11px] space-y-1.5 text-emerald-100/75">
            <p className="font-semibold text-white flex items-center gap-1.5">
              <Lock className="w-3 h-3 text-amber-400" /> Access Policy
            </p>
            <p>Revenue reports: {canViewReports ? 'Allowed' : 'Restricted'}</p>
            <p>Delete records: {canDelete ? 'Allowed' : 'Restricted'}</p>
            <p>CMS / RBAC settings: Admin only</p>
          </div>
        </aside>

        <section className="lg:col-span-9 space-y-5">
          {overview && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-4 rounded-xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A]">
                <p className="text-[11px] text-slate-500">Pending Orders</p>
                <p className="font-mono font-bold text-xl tabular-nums mt-1">{overview.pendingOrders}</p>
              </div>
              <div className="p-4 rounded-xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A]">
                <p className="text-[11px] text-slate-500">Open Q&A</p>
                <p className="font-mono font-bold text-xl tabular-nums mt-1">{overview.openQuestions}</p>
              </div>
              <div className="p-4 rounded-xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A]">
                <p className="text-[11px] text-slate-500">Draft Products</p>
                <p className="font-mono font-bold text-xl tabular-nums mt-1">{overview.draftProducts}</p>
              </div>
              <div className="p-4 rounded-xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A]">
                <p className="text-[11px] text-slate-500">Total Revenue</p>
                <p className="font-mono font-bold text-lg tabular-nums mt-1">
                  {overview.totalSales !== null ? formatBDT(overview.totalSales, lang) : 'Restricted'}
                </p>
              </div>
            </div>
          )}

          {loading && orders.length === 0 ? (
            <div className="h-48 rounded-2xl bg-slate-100 dark:bg-[#0D2B1B] animate-pulse" />
          ) : null}

          {tab === 'orders' && (
            <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-[#1A3E2A] bg-white dark:bg-[#0D2B1B]">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 dark:bg-[#05190E] text-xs text-slate-500 text-left border-b border-slate-200 dark:border-[#1A3E2A]">
                  <tr>
                    <th className="py-3 px-4">Order</th>
                    <th className="py-3 px-4">Payment / TrxID</th>
                    <th className="py-3 px-4">Delivery</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Invoice</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#1A3E2A]">
                  {orders.map((ord) => (
                    <tr key={ord.id}>
                      <td className="py-3 px-4">
                        <p className="font-mono font-semibold text-slate-900 dark:text-white">{ord.orderCode}</p>
                        <p className="text-xs text-slate-500">{ord.customerName} · {ord.customerPhone}</p>
                      </td>
                      <td className="py-3 px-4 text-xs space-y-1">
                        <span className="uppercase font-semibold">{ord.paymentMethod}</span>
                        {ord.paymentRef && <p className="font-mono text-[11px] text-slate-500">{ord.paymentRef}</p>}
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
                          placeholder="Assign rider"
                          onBlur={(e) => {
                            const val = e.target.value.trim();
                            if (val !== (ord.deliveryAssignee || '')) {
                              handleOrderPatch(ord.id, { deliveryAssignee: val });
                            }
                          }}
                          className="w-28 h-8 px-2 rounded-md text-xs bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                        />
                      </td>
                      <td className="py-3 px-4">
                        <select
                          value={ord.status}
                          onChange={(e) => handleOrderPatch(ord.id, { status: e.target.value as OrderStatus })}
                          className="h-8 px-2 rounded-md text-xs bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                        >
                          {(['pending', 'confirmed', 'shipped', 'delivered', 'cancelled'] as OrderStatus[]).map((s) => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => setInvoiceOrder(ord)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#16A34A]"
                        >
                          <FileText className="w-3.5 h-3.5" /> Print
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'products' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-bold text-xl text-slate-900 dark:text-white">
                  Stock & Draft Product Queue
                </h2>
                <button
                  type="button"
                  onClick={() => setDraftOpen(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#16A34A] text-white text-xs font-semibold"
                >
                  <Plus className="w-4 h-4" /> Submit Draft Product
                </button>
              </div>
              <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-[#1A3E2A] bg-white dark:bg-[#0D2B1B]">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 dark:bg-[#05190E] text-xs text-slate-500 text-left border-b border-slate-200 dark:border-[#1A3E2A]">
                    <tr>
                      <th className="py-3 px-4">Product</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Stock</th>
                      <th className="py-3 px-4 text-right">Delete</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-[#1A3E2A]">
                    {products.map((p) => (
                      <tr key={p.id}>
                        <td className="py-3 px-4 max-w-[260px]">
                          <p className="font-medium text-slate-900 dark:text-white truncate">{p.nameEn}</p>
                          <p className="font-mono text-[11px] text-slate-500">{p.sku}</p>
                        </td>
                        <td className="py-3 px-4 text-xs">
                          <span
                            className={`px-2 py-0.5 rounded font-semibold uppercase text-[10px] ${
                              p.approvalStatus === 'draft'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-[#DCFCE7] text-[#15803D]'
                            }`}
                          >
                            {p.approvalStatus}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-mono">
                          <input
                            type="number"
                            min={0}
                            defaultValue={p.stockQty}
                            onBlur={(e) => {
                              const next = Number(e.target.value);
                              if (next !== p.stockQty && next >= 0) handleStockUpdate(p.id, next);
                            }}
                            className="w-16 h-8 px-2 text-right rounded-md bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                          />
                        </td>
                        <td className="py-3 px-4 text-right">
                          {canDelete ? (
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await apiFetch(`/api/admin/products/${p.id}`, { method: 'DELETE' });
                                  await refreshAll();
                                } catch (err) {
                                  onToast(err instanceof Error ? err.message : 'Delete blocked');
                                }
                              }}
                              className="text-slate-400 hover:text-red-500"
                              aria-label="Delete product"
                            >
                              <Trash2 className="w-4 h-4 inline" />
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-400">Admin only</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'questions' && (
            <div className="space-y-3">
              {questions.map((q) => (
                <div
                  key={q.id}
                  className="p-4 rounded-xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] space-y-2"
                >
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {q.customerName} · {q.productNameEn}
                    </span>
                    <span className="uppercase font-semibold text-amber-600">{q.status}</span>
                  </div>
                  <p className="text-sm text-slate-700 dark:text-slate-200">{q.questionText}</p>
                  {q.replyText && (
                    <p className="text-xs p-2 rounded bg-[#DCFCE7]/50 dark:bg-[#16A34A]/15">{q.replyText}</p>
                  )}
                  <div className="flex gap-2">
                    <input
                      value={replyDrafts[q.id] ?? ''}
                      onChange={(e) => setReplyDrafts((prev) => ({ ...prev, [q.id]: e.target.value }))}
                      placeholder="Reply to customer..."
                      className="flex-1 h-9 px-3 rounded-lg text-xs bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                    />
                    <button
                      type="button"
                      onClick={() => handleReplyQuestion(q.id)}
                      className="px-3 h-9 rounded-lg bg-[#16A34A] text-white text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Send className="w-3 h-3" /> Send
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {tab === 'returns' && (
            <div className="space-y-3">
              {returnsList.length === 0 ? (
                <div className="p-10 text-center rounded-xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] text-sm text-slate-500">
                  No return/refund requests yet.
                </div>
              ) : (
                returnsList.map((r) => (
                  <div key={r.id} className="p-4 rounded-xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] space-y-2.5 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {r.orderCode || `Order #${r.orderId}`} · {r.customerName} ({r.vendorShopName || 'DigiShop'})
                      </span>
                      <span className={`px-2 py-0.5 rounded font-bold uppercase text-[10px] ${
                        r.status === 'approved' ? 'bg-emerald-100 text-emerald-800' :
                        r.status === 'rejected' ? 'bg-red-100 text-red-700' :
                        'bg-amber-100 text-amber-800'
                      }`}>{r.status}</span>
                    </div>
                    <p className="font-medium text-slate-800 dark:text-slate-100">{r.reason} — <span className="font-mono text-[#16A34A]">{formatBDT(r.refundAmount, lang)}</span></p>
                    {r.details && <p className="text-xs text-slate-600 dark:text-slate-300">{r.details}</p>}
                    {r.photoUrl && (
                      <img src={r.photoUrl} alt="Return evidence" referrerPolicy="no-referrer" className="w-20 h-20 rounded-lg object-cover border border-slate-200 dark:border-[#1A3E2A]" />
                    )}
                    {r.status === 'pending' && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        <input
                          value={returnNotes[r.id] ?? ''}
                          onChange={(e) => setReturnNotes((prev) => ({ ...prev, [r.id]: e.target.value }))}
                          placeholder="Moderator decision note..."
                          className="flex-1 min-w-[180px] h-8 px-3 rounded-lg text-xs bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                        />
                        <button
                          type="button"
                          onClick={() => handleResolveReturn(r.id, 'approved')}
                          className="px-3 h-8 rounded-lg bg-[#16A34A] text-white text-xs font-semibold"
                        >
                          Approve Refund
                        </button>
                        <button
                          type="button"
                          onClick={() => handleResolveReturn(r.id, 'rejected')}
                          className="px-3 h-8 rounded-lg border border-red-300 text-red-600 text-xs font-semibold"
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

          {tab === 'restock' && (
            <div className="space-y-3">
              {alerts.map((al) => (
                <div
                  key={al.id}
                  className="p-4 rounded-xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] flex items-center justify-between gap-4 text-sm"
                >
                  <div>
                    <p className="font-medium text-slate-900 dark:text-white">{al.productNameEn || `Product #${al.productId}`}</p>
                    <p className="text-xs font-mono text-slate-500">{al.contactEmail} {al.contactPhone && `· ${al.contactPhone}`}</p>
                  </div>
                  <button
                    type="button"
                    disabled={al.notified}
                    onClick={() => handleNotifyAlert(al.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                      al.notified
                        ? 'bg-slate-100 dark:bg-[#072114] text-slate-400'
                        : 'bg-[#16A34A] text-white'
                    }`}
                  >
                    {al.notified ? 'Notified' : 'Mark Notified'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {draftOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/55" onClick={() => setDraftOpen(false)} />
          <form
            onSubmit={handleCreateDraft}
            className="relative w-full max-w-md bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] rounded-2xl p-6 space-y-3 shadow-2xl"
          >
            <button type="button" onClick={() => setDraftOpen(false)} className="absolute top-4 right-4 text-slate-400">
              <X className="w-5 h-5" />
            </button>
            <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
              Submit Draft Product
            </h3>
            <p className="text-xs text-slate-500">Drafts remain hidden until approved by an Admin.</p>
            <input
              required
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              placeholder="Product Name"
              className="w-full h-10 px-3 rounded-lg text-sm bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
            />
            <input
              required
              value={draftSku}
              onChange={(e) => setDraftSku(e.target.value)}
              placeholder="SKU (e.g. DG-MOD-01)"
              className="w-full h-10 px-3 rounded-lg font-mono text-sm bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
            />
            <select
              value={draftCatId}
              onChange={(e) => setDraftCatId(Number(e.target.value))}
              className="w-full h-10 px-3 rounded-lg text-sm bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.parentId ? `↳ ${c.nameEn}` : c.nameEn}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-3">
              <input
                required
                type="number"
                value={draftPrice}
                onChange={(e) => setDraftPrice(e.target.value)}
                placeholder="Price (৳)"
                className="h-10 px-3 rounded-lg font-mono text-sm bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
              />
              <input
                required
                type="number"
                value={draftStock}
                onChange={(e) => setDraftStock(e.target.value)}
                placeholder="Stock"
                className="h-10 px-3 rounded-lg font-mono text-sm bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
              />
            </div>
            <button type="submit" className="w-full py-2.5 rounded-lg bg-[#16A34A] text-white text-sm font-semibold">
              Submit Draft
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
