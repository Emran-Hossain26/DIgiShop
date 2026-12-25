import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Check,
  Clock,
  Download,
  ExternalLink,
  Eye,
  Package,
  Rocket,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  ShoppingBag,
  Star,
  Store,
  TrendingUp,
  Truck,
  Wallet,
  X,
} from 'lucide-react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatBDT } from '../../shared/i18n.ts';
import type {
  AdminAnalyticsRange,
  AdminOverviewDTO,
  AdminSubOrderRowDTO,
  AuditLogDTO,
  BoostStatus,
  Language,
  NotificationLogDTO,
  OrderDTO,
  ReturnStatus,
  SponsoredSlotDTO,
  VendorDTO,
  VendorStatus,
} from '../../shared/types.ts';

type QueueTab = 'vendors' | 'boosts' | 'refunds';

interface AdminOverviewViewProps {
  overview: AdminOverviewDTO;
  lang: Language;
  darkMode: boolean;
  isAdmin: boolean;
  analyticsRange: AdminAnalyticsRange;
  rangeLoading: boolean;
  globalSearch: string;
  vendorsList: VendorDTO[];
  boostsList: SponsoredSlotDTO[];
  returnsList: Array<{
    id: number;
    orderId: number;
    orderCode?: string;
    customerName: string;
    vendorShopName?: string;
    reason: string;
    refundAmount: number;
    status: ReturnStatus;
    createdAt: string;
  }>;
  notifLogs: NotificationLogDTO[];
  auditLogs: AuditLogDTO[];
  orders: OrderDTO[];
  onRangeChange: (next: AdminAnalyticsRange) => void;
  onJumpTab: (tab: string) => void;
  onVendorAction: (vendorId: number, status: VendorStatus) => Promise<void>;
  onBoostAction: (id: number, status: BoostStatus) => Promise<void>;
  onReturnAction: (id: number, status: ReturnStatus) => Promise<void>;
  onManageSubOrder: (row: AdminSubOrderRowDTO) => void;
  onEditLowStock: (productId: number) => void;
}

function csvCell(val: unknown): string {
  const s = String(val ?? '');
  const neutralized = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${neutralized.replaceAll('"', '""')}"`;
}

function formatCountdown(endIso: string | null): string {
  if (!endIso) return '—';
  const diff = new Date(endIso).getTime() - Date.now();
  if (diff <= 0) return 'Expired';
  const days = Math.floor(diff / 86400_000);
  const hours = Math.floor((diff % 86400_000) / 3600_000);
  if (days > 0) return `${days}d ${hours}h left`;
  return `${hours}h left`;
}

function subStatusClasses(status: string): string {
  switch (status) {
    case 'delivered':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60';
    case 'shipped':
      return 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800/60';
    case 'accepted':
      return 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800/60';
    case 'cancelled':
      return 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-800/60';
    default:
      return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60';
  }
}

export function AdminOverviewView({
  overview,
  lang,
  darkMode,
  isAdmin,
  analyticsRange,
  rangeLoading,
  globalSearch,
  vendorsList,
  boostsList,
  returnsList,
  notifLogs,
  auditLogs,
  orders,
  onRangeChange,
  onJumpTab,
  onVendorAction,
  onBoostAction,
  onReturnAction,
  onManageSubOrder,
  onEditLowStock,
}: AdminOverviewViewProps) {
  const [queueTab, setQueueTab] = useState<QueueTab>('vendors');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [tableSearch, setTableSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const isBn = lang === 'bn';

  const pendingVendors = useMemo(
    () => vendorsList.filter((v) => v.status === 'pending'),
    [vendorsList],
  );
  const pendingBoosts = useMemo(
    () => boostsList.filter((b) => b.status === 'pending'),
    [boostsList],
  );
  const pendingReturns = useMemo(
    () => returnsList.filter((r) => r.status === 'pending'),
    [returnsList],
  );
  const activeBoosts = useMemo(
    () => boostsList.filter((b) => b.status === 'active'),
    [boostsList],
  );

  // Merge Telegram logs + recent TrxID/system events into one crisp feed
  const liveFeed = useMemo(() => {
    const tgItems = notifLogs.slice(0, 4).map((n) => ({
      id: `tg-${n.id}`,
      kind: 'telegram' as const,
      title: `${n.vendorShopName || 'Vendor'} · ${n.subOrderCode}`,
      detail: n.payloadText.split('\n').slice(0, 2).join(' — '),
      meta: n.deliveryMode === 'webhook' ? 'Sent' : 'Logged',
      time: n.createdAt,
    }));
    const sysItems = auditLogs
      .filter((a) => /TRX|ORDER|VENDOR|BOOST|RETURN/.test(a.action))
      .slice(0, 4)
      .map((a) => ({
        id: `au-${a.id}`,
        kind: 'system' as const,
        title: `${a.action.replaceAll('_', ' ')}`,
        detail: a.summary,
        meta: a.actorName,
        time: a.createdAt,
      }));
    return [...tgItems, ...sysItems]
      .sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime())
      .slice(0, 5);
  }, [notifLogs, auditLogs]);

  // Filter recent sub-orders table (combines top-bar global search + inline table search)
  const filteredSubOrders = useMemo(() => {
    const q = (tableSearch || globalSearch).trim().toLowerCase();
    return (overview.recentSubOrders ?? []).filter((row) => {
      if (statusFilter !== 'all' && row.status !== statusFilter) return false;
      if (!q) return true;
      return (
        row.orderCode.toLowerCase().includes(q) ||
        row.subOrderCode.toLowerCase().includes(q) ||
        row.customerName.toLowerCase().includes(q) ||
        row.district.toLowerCase().includes(q) ||
        row.vendorShopName.toLowerCase().includes(q) ||
        row.trackingCode.toLowerCase().includes(q) ||
        row.courierName.toLowerCase().includes(q)
      );
    });
  }, [overview.recentSubOrders, tableSearch, globalSearch, statusFilter]);

  const handleQueueAct = async (key: string, fn: () => Promise<void>) => {
    setBusyKey(key);
    try {
      await fn();
    } finally {
      setBusyKey(null);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'Order ID',
      'Sub-Order Code',
      'Customer',
      'Phone',
      'District',
      'Area',
      'Vendor',
      'Courier',
      'Tracking Code',
      'Total (BDT)',
      'Commission (BDT)',
      'Status',
      'Payment Ref',
      'Created At',
    ];
    const lines = [
      headers.map(csvCell).join(','),
      ...filteredSubOrders.map((r) =>
        [
          r.orderCode,
          r.subOrderCode,
          r.customerName,
          r.customerPhone,
          r.district,
          r.area,
          r.vendorShopName,
          r.courierName,
          r.trackingCode,
          r.totalAmount,
          r.commissionAmount,
          r.status,
          r.paymentRef,
          new Date(r.createdAt).toISOString(),
        ]
          .map(csvCell)
          .join(','),
      ),
    ];
    const blob = new Blob([`\uFEFF${lines.join('\n')}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `digishop-sub-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const verifiedTrxCount = orders.filter((o) => o.trxVerified).length;

  return (
    <div className="space-y-6">
      {/* Row 1: 5 Informative KPI Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {/* KPI 1: Gross Revenue */}
        <div className="rounded-xl border border-slate-200 dark:border-[#163E28] bg-white dark:bg-[#0D2B1B] p-4 flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-emerald-200/75">
              {isBn ? 'মোট রাজস্ব (৳)' : 'Gross Revenue (৳)'}
            </span>
            <span className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-[#16A34A] dark:text-[#22C55E] flex items-center justify-center shrink-0">
              <TrendingUp className="w-4 h-4" />
            </span>
          </div>
          <div>
            <p className="font-mono font-bold text-2xl text-slate-900 dark:text-white tabular-nums tracking-tight">
              {overview.totalSales !== null ? formatBDT(overview.totalSales, lang) : 'Restricted'}
            </p>
            <div className="flex items-center gap-1.5 mt-1 text-[11px]">
              {overview.grossRevenueTrendPct !== null ? (
                <>
                  <span
                    className={`inline-flex items-center font-mono font-semibold tabular-nums ${
                      overview.grossRevenueTrendPct >= 0
                        ? 'text-[#16A34A] dark:text-[#22C55E]'
                        : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {overview.grossRevenueTrendPct >= 0 ? (
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    ) : (
                      <ArrowDownRight className="w-3.5 h-3.5" />
                    )}
                    {Math.abs(overview.grossRevenueTrendPct)}%
                  </span>
                  <span className="text-slate-500 dark:text-emerald-200/60">
                    {isBn ? 'গত মাসের তুলনায়' : 'vs last month'}
                  </span>
                </>
              ) : (
                <span className="text-slate-500 dark:text-emerald-200/60 font-mono tabular-nums">
                  {overview.orderCount} {isBn ? 'মোট অর্ডার' : 'total orders'}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* KPI 2: Platform Commission Earned */}
        <div className="rounded-xl border border-slate-200 dark:border-[#163E28] bg-white dark:bg-[#0D2B1B] p-4 flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-emerald-200/75">
              {isBn ? 'প্ল্যাটফর্ম কমিশন (৳)' : 'Platform Commission'}
            </span>
            <span className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-[#16A34A] dark:text-[#22C55E] flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4" />
            </span>
          </div>
          <div>
            <p className="font-mono font-bold text-2xl text-[#16A34A] dark:text-[#22C55E] tabular-nums tracking-tight">
              {overview.platformCommissionEarned !== null
                ? formatBDT(overview.platformCommissionEarned, lang)
                : 'Restricted'}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-emerald-200/65 mt-1 font-mono tabular-nums truncate">
              {overview.salesCommissionEarned !== null && overview.boostRevenueEarned !== null
                ? `Sales ${formatBDT(overview.salesCommissionEarned, lang)} · Boost ${formatBDT(overview.boostRevenueEarned, lang)}`
                : 'Sales + boost fees'}
            </p>
          </div>
        </div>

        {/* KPI 3: Pending Orders & Sub-Orders */}
        <button
          type="button"
          onClick={() => onJumpTab('orders')}
          className="text-left rounded-xl border border-slate-200 dark:border-[#163E28] bg-white dark:bg-[#0D2B1B] hover:border-[#16A34A]/60 transition-colors p-4 flex flex-col justify-between gap-3"
        >
          <div className="flex items-start justify-between gap-2 w-full">
            <span className="text-xs font-medium text-slate-500 dark:text-emerald-200/75">
              {isBn ? 'অপেক্ষমাণ অর্ডার' : 'Pending Orders & Subs'}
            </span>
            <span className="w-8 h-8 rounded-lg bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <ShoppingBag className="w-4 h-4" />
            </span>
          </div>
          <div>
            <p className="font-mono font-bold text-2xl text-slate-900 dark:text-white tabular-nums tracking-tight">
              {overview.pendingOrdersCombined}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-emerald-200/65 mt-1 font-mono tabular-nums">
              {overview.pendingOrders} orders · {overview.pendingSubOrdersCount} sub-orders
            </p>
          </div>
        </button>

        {/* KPI 4: Active Vendors / Pending Approvals */}
        <button
          type="button"
          onClick={() => onJumpTab('vendors')}
          className="text-left rounded-xl border border-slate-200 dark:border-[#163E28] bg-white dark:bg-[#0D2B1B] hover:border-[#16A34A]/60 transition-colors p-4 flex flex-col justify-between gap-3"
        >
          <div className="flex items-start justify-between gap-2 w-full">
            <span className="text-xs font-medium text-slate-500 dark:text-emerald-200/75">
              {isBn ? 'সক্রিয় বিক্রেতা / অনুমোদন' : 'Active / Pending Vendors'}
            </span>
            <span className="w-8 h-8 rounded-lg bg-sky-50 dark:bg-sky-950/50 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
              <Store className="w-4 h-4" />
            </span>
          </div>
          <div>
            <p className="font-mono font-bold text-2xl text-slate-900 dark:text-white tabular-nums tracking-tight">
              {overview.activeVendorsCount}
              <span className="text-base font-medium text-slate-400 dark:text-emerald-200/50 mx-1.5">/</span>
              <span className={overview.pendingVendorApprovalsCount > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-slate-400'}>
                {overview.pendingVendorApprovalsCount}
              </span>
            </p>
            <p className="text-[11px] text-slate-500 dark:text-emerald-200/65 mt-1">
              {overview.pendingVendorApprovalsCount > 0
                ? `${overview.pendingVendorApprovalsCount} awaiting approval`
                : 'All shops reviewed'}
            </p>
          </div>
        </button>

        {/* KPI 5: Low Stock & Refund Alerts */}
        <div className="rounded-xl border border-slate-200 dark:border-[#163E28] bg-white dark:bg-[#0D2B1B] p-4 flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-emerald-200/75">
              {isBn ? 'স্টক ও রিফান্ড অ্যালার্ট' : 'Low Stock & Refunds'}
            </span>
            <span className="w-8 h-8 rounded-lg bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4 h-4" />
            </span>
          </div>
          <div>
            <p className="font-mono font-bold text-2xl text-red-600 dark:text-red-400 tabular-nums tracking-tight">
              {overview.lowStockCount + overview.pendingRefundsCount}
            </p>
            <div className="flex items-center gap-2 mt-1 text-[11px]">
              <button
                type="button"
                onClick={() => onJumpTab('products')}
                className="font-medium text-amber-700 dark:text-amber-300 hover:underline whitespace-nowrap"
              >
                {overview.lowStockCount} low stock
              </button>
              <span className="text-slate-300 dark:text-emerald-800">·</span>
              <button
                type="button"
                onClick={() => onJumpTab('returns')}
                className="font-medium text-red-600 dark:text-red-400 hover:underline whitespace-nowrap"
              >
                {overview.pendingRefundsCount} refunds
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Row 2: 65% Analytics Chart + 35% Tabbed Action Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left (65%): Dual Bar + Line Chart */}
        <div className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-[#163E28] bg-white dark:bg-[#0D2B1B] p-5 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white">
                {isBn ? 'রাজস্ব ও কমিশন বিশ্লেষণ' : 'Revenue & Commission Analytics'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-emerald-200/65 mt-0.5">
                {isBn
                  ? 'মোট বিক্রি (বার) বনাম প্ল্যাটফর্ম কমিশন ও বুস্ট ফি (লাইন)'
                  : 'Gross sales (bars) vs platform commission & boost fees (line)'}
              </p>
            </div>
            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#072114] border border-slate-200 dark:border-[#163E28]">
              {(
                [
                  { id: '7d', label: isBn ? '৭ দিন' : 'Last 7 Days' },
                  { id: '30d', label: isBn ? '৩০ দিন' : 'Last 30 Days' },
                  { id: '1y', label: isBn ? 'এই বছর' : 'This Year' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onRangeChange(opt.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                    analyticsRange === opt.id
                      ? 'bg-white dark:bg-[#16A34A] text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-emerald-200/75 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-4 text-[11px] text-slate-500 dark:text-emerald-200/70 mb-3">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#16A34A]" />
              {isBn ? 'মোট বিক্রি (৳)' : 'Gross Sales (৳)'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-[#0F766E] dark:bg-[#34D399]" />
              {isBn ? 'প্ল্যাটফর্ম কমিশন (৳)' : 'Platform Commission (৳)'}
            </span>
          </div>

          <div className={`relative h-[270px] w-full transition-opacity ${rangeLoading ? 'opacity-50' : 'opacity-100'}`}>
            {overview.revenueByDay.length === 0 ? (
              <div className="h-full flex items-center justify-center text-sm text-slate-500 dark:text-emerald-200/60">
                Revenue reporting is restricted for your role.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={overview.revenueByDay} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke={darkMode ? '#163E28' : '#E2E8F0'}
                    vertical={false}
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: darkMode ? '#94A3B8' : '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                    interval={analyticsRange === '30d' ? 4 : 0}
                  />
                  <YAxis
                    yAxisId="left"
                    tick={{ fontSize: 11, fill: darkMode ? '#94A3B8' : '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                    width={54}
                    tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : `${v}`)}
                  />
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    tick={{ fontSize: 11, fill: darkMode ? '#6EE7B7' : '#0F766E' }}
                    axisLine={false}
                    tickLine={false}
                    width={46}
                    tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : `${v}`)}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: darkMode ? '#05190E' : '#FFFFFF',
                      borderColor: darkMode ? '#163E28' : '#E2E8F0',
                      borderRadius: '10px',
                      fontSize: '12px',
                      color: darkMode ? '#F8FAFC' : '#0F172A',
                    }}
                    formatter={(val, name) => [
                      formatBDT(Number(val ?? 0), lang),
                      name === 'revenue' ? 'Gross Sales' : 'Commission + Boosts',
                    ]}
                  />
                  <Bar
                    yAxisId="left"
                    dataKey="revenue"
                    name="revenue"
                    fill="#16A34A"
                    radius={[5, 5, 0, 0]}
                    maxBarSize={36}
                  />
                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey="commission"
                    name="commission"
                    stroke={darkMode ? '#34D399' : '#0F766E'}
                    strokeWidth={2.5}
                    dot={{ r: 3, fill: darkMode ? '#34D399' : '#0F766E' }}
                    activeDot={{ r: 5 }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Right (35%): Tabbed Action Queue */}
        <div className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-[#163E28] bg-white dark:bg-[#0D2B1B] p-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white">
              {isBn ? 'অ্যাকশন কিউ' : 'Action Queue'}
            </h2>
            <span className="text-xs font-mono text-slate-500 dark:text-emerald-200/70 tabular-nums">
              {pendingVendors.length + pendingBoosts.length + pendingReturns.length} open
            </span>
          </div>

          <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#072114] border border-slate-200 dark:border-[#163E28] mb-3">
            {(
              [
                { id: 'vendors', label: 'Vendors', count: pendingVendors.length },
                { id: 'boosts', label: 'Boosts', count: pendingBoosts.length },
                { id: 'refunds', label: 'Refunds', count: pendingReturns.length },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setQueueTab(t.id)}
                className={`px-2 py-1.5 rounded-md text-[11px] font-semibold whitespace-nowrap transition-colors flex items-center justify-center gap-1 ${
                  queueTab === t.id
                    ? 'bg-white dark:bg-[#16A34A] text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-emerald-200/75 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <span>{t.label}</span>
                <span className="font-mono tabular-nums opacity-80">({t.count})</span>
              </button>
            ))}
          </div>

          <div className="flex-1 space-y-2.5 overflow-y-auto max-h-[250px] pr-0.5">
            {queueTab === 'vendors' &&
              (!isAdmin ? (
                <p className="text-xs text-slate-500 py-8 text-center">Admin access required for vendor approvals.</p>
              ) : pendingVendors.length === 0 ? (
                <div className="py-10 text-center space-y-1">
                  <ShieldCheck className="w-6 h-6 text-[#16A34A] mx-auto" />
                  <p className="text-xs font-medium text-slate-700 dark:text-emerald-100">All vendor applications reviewed</p>
                  <button
                    type="button"
                    onClick={() => onJumpTab('vendors')}
                    className="text-[11px] text-[#16A34A] dark:text-[#22C55E] hover:underline"
                  >
                    View all shops →
                  </button>
                </div>
              ) : (
                pendingVendors.map((v) => (
                  <div
                    key={v.id}
                    className="p-3 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#163E28] space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{v.shopName}</p>
                        <p className="text-[11px] text-slate-500 dark:text-emerald-200/65 truncate">
                          {v.ownerName} · {v.cityArea || v.district}
                        </p>
                      </div>
                      <span className="text-[10px] font-mono text-amber-600 dark:text-amber-400 shrink-0">Pending</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busyKey === `v-${v.id}`}
                        onClick={() => handleQueueAct(`v-${v.id}`, () => onVendorAction(v.id, 'approved'))}
                        className="flex-1 h-7 rounded-md bg-[#16A34A] hover:bg-[#15803D] text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1 disabled:opacity-50"
                      >
                        <Check className="w-3.5 h-3.5" /> Approve
                      </button>
                      <button
                        type="button"
                        disabled={busyKey === `v-${v.id}`}
                        onClick={() => handleQueueAct(`v-${v.id}`, () => onVendorAction(v.id, 'suspended'))}
                        className="px-2.5 h-7 rounded-md border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 text-[11px] font-semibold hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-50"
                      >
                        Reject
                      </button>
                      <button
                        type="button"
                        onClick={() => onJumpTab('vendors')}
                        className="px-2 h-7 rounded-md border border-slate-200 dark:border-[#163E28] text-slate-600 dark:text-emerald-200 text-[11px] hover:bg-slate-100 dark:hover:bg-[#0D2B1B]"
                        title="Review details"
                      >
                        Review
                      </button>
                    </div>
                  </div>
                ))
              ))}

            {queueTab === 'boosts' &&
              (!isAdmin ? (
                <p className="text-xs text-slate-500 py-8 text-center">Admin access required for boost approvals.</p>
              ) : pendingBoosts.length === 0 ? (
                <div className="py-10 text-center space-y-1">
                  <Rocket className="w-6 h-6 text-[#16A34A] mx-auto" />
                  <p className="text-xs font-medium text-slate-700 dark:text-emerald-100">No pending boost requests</p>
                  <button
                    type="button"
                    onClick={() => onJumpTab('boosts')}
                    className="text-[11px] text-[#16A34A] dark:text-[#22C55E] hover:underline"
                  >
                    Manage sponsored slots →
                  </button>
                </div>
              ) : (
                pendingBoosts.map((b) => (
                  <div
                    key={b.id}
                    className="p-3 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#163E28] space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{b.productNameEn}</p>
                        <p className="text-[11px] text-slate-500 dark:text-emerald-200/65 truncate">
                          {b.vendorShopName} · {b.zone.replaceAll('_', ' ')} · {b.durationDays}d
                        </p>
                      </div>
                      <span className="font-mono text-[11px] font-bold text-[#16A34A] dark:text-[#22C55E] shrink-0 tabular-nums">
                        {formatBDT(b.feeAmount, lang)}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busyKey === `b-${b.id}`}
                        onClick={() => handleQueueAct(`b-${b.id}`, () => onBoostAction(b.id, 'active'))}
                        className="flex-1 h-7 rounded-md bg-[#16A34A] hover:bg-[#15803D] text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1 disabled:opacity-50"
                      >
                        <Check className="w-3.5 h-3.5" /> Approve
                      </button>
                      <button
                        type="button"
                        disabled={busyKey === `b-${b.id}`}
                        onClick={() => handleQueueAct(`b-${b.id}`, () => onBoostAction(b.id, 'rejected'))}
                        className="px-2.5 h-7 rounded-md border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 text-[11px] font-semibold hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-50"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onJumpTab('boosts')}
                        className="px-2 h-7 rounded-md border border-slate-200 dark:border-[#163E28] text-slate-600 dark:text-emerald-200 text-[11px]"
                      >
                        Review
                      </button>
                    </div>
                  </div>
                ))
              ))}

            {queueTab === 'refunds' &&
              (pendingReturns.length === 0 ? (
                <div className="py-10 text-center space-y-1">
                  <RotateCcw className="w-6 h-6 text-[#16A34A] mx-auto" />
                  <p className="text-xs font-medium text-slate-700 dark:text-emerald-100">No pending refund disputes</p>
                  <button
                    type="button"
                    onClick={() => onJumpTab('returns')}
                    className="text-[11px] text-[#16A34A] dark:text-[#22C55E] hover:underline"
                  >
                    View refund history →
                  </button>
                </div>
              ) : (
                pendingReturns.map((r) => (
                  <div
                    key={r.id}
                    className="p-3 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#163E28] space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {r.orderCode || `Order #${r.orderId}`} · {r.customerName}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-emerald-200/65 truncate">{r.reason}</p>
                      </div>
                      <span className="font-mono text-[11px] font-bold text-red-600 dark:text-red-400 shrink-0 tabular-nums">
                        {formatBDT(r.refundAmount, lang)}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busyKey === `r-${r.id}`}
                        onClick={() => handleQueueAct(`r-${r.id}`, () => onReturnAction(r.id, 'approved'))}
                        className="flex-1 h-7 rounded-md bg-[#16A34A] hover:bg-[#15803D] text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1 disabled:opacity-50"
                      >
                        <Check className="w-3.5 h-3.5" /> Approve
                      </button>
                      <button
                        type="button"
                        disabled={busyKey === `r-${r.id}`}
                        onClick={() => handleQueueAct(`r-${r.id}`, () => onReturnAction(r.id, 'rejected'))}
                        className="px-2.5 h-7 rounded-md border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 text-[11px] font-semibold disabled:opacity-50"
                      >
                        Reject
                      </button>
                      <button
                        type="button"
                        onClick={() => onJumpTab('returns')}
                        className="px-2 h-7 rounded-md border border-slate-200 dark:border-[#163E28] text-slate-600 dark:text-emerald-200 text-[11px]"
                      >
                        Review
                      </button>
                    </div>
                  </div>
                ))
              ))}
          </div>
        </div>
      </div>

      {/* Row 3: 3-Column Compact Insights & Live Monitoring */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Card 1: Top Performing Vendors & Low-Stock SKUs */}
        <div className="rounded-xl border border-slate-200 dark:border-[#163E28] bg-white dark:bg-[#0D2B1B] p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-white">
              {isBn ? 'শীর্ষ বিক্রেতা ও কম স্টক' : 'Top Vendors & Low Stock'}
            </h3>
            <button
              type="button"
              onClick={() => onJumpTab('vendors')}
              className="text-[11px] font-medium text-[#16A34A] dark:text-[#22C55E] inline-flex items-center gap-0.5 hover:underline whitespace-nowrap"
            >
              All <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          <div className="space-y-2">
            {(overview.topVendors ?? []).length === 0 ? (
              <p className="text-xs text-slate-500">No active vendor sales yet.</p>
            ) : (
              overview.topVendors.map((v, idx) => (
                <div
                  key={v.id}
                  className="flex items-center justify-between gap-3 py-1.5 border-b border-slate-100 dark:border-[#163E28] last:border-b-0"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-6 h-6 rounded-md bg-slate-100 dark:bg-[#072114] text-[11px] font-mono font-bold text-slate-700 dark:text-emerald-200 flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{v.shopName}</p>
                      <p className="text-[11px] text-slate-500 dark:text-emerald-200/65 inline-flex items-center gap-1">
                        <Star className="w-3 h-3 text-amber-500 fill-amber-500" />
                        <span className="font-mono tabular-nums">{v.rating.toFixed(1)}</span>
                        <span>· {v.totalSold} sold</span>
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-xs font-semibold text-slate-900 dark:text-white tabular-nums shrink-0">
                    {formatBDT(v.grossSales, lang)}
                  </span>
                </div>
              ))
            )}
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-[#163E28] space-y-2">
            <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-emerald-200/70">
              <span>{isBn ? 'কম স্টক পণ্য' : 'Low-Stock SKUs'}</span>
              <button
                type="button"
                onClick={() => onJumpTab('products')}
                className="text-amber-700 dark:text-amber-400 hover:underline"
              >
                Restock →
              </button>
            </div>
            {(overview.lowStockProducts ?? []).slice(0, 3).map((p) => (
              <div key={p.id} className="flex items-center justify-between gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => onEditLowStock(p.id)}
                  className="text-left text-slate-700 dark:text-emerald-100 hover:text-[#16A34A] truncate inline-flex items-center gap-1.5 min-w-0"
                >
                  <Package className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span className="truncate">{isBn ? p.nameBn : p.nameEn}</span>
                </button>
                <span className={`font-mono text-[11px] font-semibold tabular-nums shrink-0 ${p.stockQty === 0 ? 'text-red-600 dark:text-red-400' : 'text-amber-600 dark:text-amber-400'}`}>
                  {p.stockQty === 0 ? '0 out' : `${p.stockQty} left`}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Card 2: Sponsored & Boost Slot Summary */}
        <div className="rounded-xl border border-slate-200 dark:border-[#163E28] bg-white dark:bg-[#0D2B1B] p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-white">
              {isBn ? 'স্পন্সরড ও বুস্ট সারাংশ' : 'Sponsored & Boost Summary'}
            </h3>
            <button
              type="button"
              onClick={() => onJumpTab('boosts')}
              className="text-[11px] font-medium text-[#16A34A] dark:text-[#22C55E] inline-flex items-center gap-0.5 hover:underline whitespace-nowrap"
            >
              Manage <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-100 dark:border-[#163E28]">
              <p className="text-[10px] text-slate-500 dark:text-emerald-200/65">Views</p>
              <p className="font-mono font-bold text-sm text-slate-900 dark:text-white tabular-nums mt-0.5">
                {overview.boostTotalViews.toLocaleString()}
              </p>
            </div>
            <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-100 dark:border-[#163E28]">
              <p className="text-[10px] text-slate-500 dark:text-emerald-200/65">Orders</p>
              <p className="font-mono font-bold text-sm text-[#16A34A] dark:text-[#22C55E] tabular-nums mt-0.5">
                {overview.boostTotalOrders}
              </p>
            </div>
            <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-100 dark:border-[#163E28]">
              <p className="text-[10px] text-slate-500 dark:text-emerald-200/65">Revenue</p>
              <p className="font-mono font-bold text-sm text-slate-900 dark:text-white tabular-nums mt-0.5 truncate">
                {overview.boostRevenueEarned !== null ? formatBDT(overview.boostRevenueEarned, lang) : '—'}
              </p>
            </div>
          </div>

          <div className="space-y-2 flex-1">
            {activeBoosts.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">No active sponsored slots right now.</p>
            ) : (
              activeBoosts.slice(0, 3).map((b) => (
                <div
                  key={b.id}
                  className="flex items-center justify-between gap-2 py-1.5 border-b border-slate-100 dark:border-[#163E28] last:border-b-0 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 dark:text-white truncate">{b.productNameEn}</p>
                    <p className="text-[11px] text-slate-500 dark:text-emerald-200/65 capitalize truncate">
                      {b.zone.replaceAll('_', ' ')} · {b.viewsCount} <Eye className="w-3 h-3 inline -mt-0.5" />
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 font-mono text-[10px] text-amber-700 dark:text-amber-300 shrink-0 tabular-nums">
                    <Clock className="w-3 h-3" /> {formatCountdown(b.endDate)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Card 3: Live Telegram & Order Alert Log */}
        <div className="rounded-xl border border-slate-200 dark:border-[#163E28] bg-white dark:bg-[#0D2B1B] p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-white">
              {isBn ? 'টেলিগ্রাম ও সিস্টেম লগ' : 'Live Telegram & Alert Log'}
            </h3>
            <button
              type="button"
              onClick={() => onJumpTab('settings-telegram')}
              className="text-[11px] font-medium text-[#16A34A] dark:text-[#22C55E] inline-flex items-center gap-0.5 hover:underline whitespace-nowrap"
            >
              Logs <ExternalLink className="w-3 h-3" />
            </button>
          </div>

          <p className="text-[11px] text-slate-500 dark:text-emerald-200/65 font-mono tabular-nums">
            {notifLogs.length} Telegram dispatches · {verifiedTrxCount} TrxIDs verified
          </p>

          <div className="space-y-2 flex-1 overflow-y-auto max-h-[195px]">
            {liveFeed.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">No recent notifications or system events.</p>
            ) : (
              liveFeed.map((item) => (
                <div
                  key={item.id}
                  className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-100 dark:border-[#163E28] space-y-0.5"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-semibold text-slate-800 dark:text-emerald-100 truncate inline-flex items-center gap-1">
                      {item.kind === 'telegram' ? (
                        <Send className="w-3 h-3 text-[#16A34A] shrink-0" />
                      ) : (
                        <ShieldCheck className="w-3 h-3 text-sky-500 shrink-0" />
                      )}
                      <span className="truncate">{item.title}</span>
                    </span>
                    <span className="font-mono text-[10px] text-slate-400 shrink-0">
                      {new Date(item.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-emerald-200/70 line-clamp-1">{item.detail}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Row 4: Enhanced Recent Orders & Sub-Orders Table (1 Row Per Vendor Sub-Order) */}
      <div className="rounded-xl border border-slate-200 dark:border-[#163E28] bg-white dark:bg-[#0D2B1B] overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-[#163E28] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white">
              {isBn ? 'সাম্প্রতিক অর্ডার ও সাব-অর্ডার' : 'Recent Orders & Sub-Orders'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-emerald-200/65 mt-0.5">
              {filteredSubOrders.length} {isBn ? 'টি সাব-অর্ডার প্রদর্শিত' : 'vendor sub-order rows'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={tableSearch}
                onChange={(e) => setTableSearch(e.target.value)}
                placeholder={isBn ? 'অর্ডার, ভেন্ডর বা ট্র্যাকিং...' : 'Search ID, vendor, tracking...'}
                className="h-9 pl-8 pr-3 w-52 sm:w-60 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#163E28] text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#16A34A]"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-9 px-3 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#163E28] text-xs text-slate-800 dark:text-white focus:outline-none focus:border-[#16A34A]"
            >
              <option value="all">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="accepted">Accepted</option>
              <option value="shipped">Shipped</option>
              <option value="delivered">Delivered</option>
              <option value="cancelled">Cancelled</option>
            </select>

            <button
              type="button"
              onClick={handleExportCsv}
              className="h-9 px-3.5 rounded-lg border border-slate-200 dark:border-[#163E28] bg-white dark:bg-[#072114] hover:bg-slate-50 dark:hover:bg-[#163E28]/50 text-xs font-semibold text-slate-700 dark:text-emerald-100 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" /> Export CSV
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-[#072114] text-slate-500 dark:text-emerald-200/70 border-b border-slate-200 dark:border-[#163E28]">
              <tr>
                <th className="py-3 px-4 font-semibold whitespace-nowrap">Order ID</th>
                <th className="py-3 px-3 font-semibold whitespace-nowrap">Customer & Area</th>
                <th className="py-3 px-3 font-semibold whitespace-nowrap">Vendor</th>
                <th className="py-3 px-3 font-semibold whitespace-nowrap">Courier Tracking</th>
                <th className="py-3 px-3 font-semibold text-right whitespace-nowrap">Total (৳)</th>
                <th className="py-3 px-3 font-semibold text-right whitespace-nowrap">Commission (৳)</th>
                <th className="py-3 px-3 font-semibold whitespace-nowrap">Status</th>
                <th className="py-3 px-4 font-semibold text-right whitespace-nowrap">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#163E28]">
              {filteredSubOrders.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-500 dark:text-emerald-200/60">
                    No sub-orders match your current search or status filter.
                  </td>
                </tr>
              ) : (
                filteredSubOrders.map((row) => (
                  <tr
                    key={row.id}
                    className="hover:bg-slate-50/80 dark:hover:bg-[#072114]/60 transition-colors"
                  >
                    <td className="py-3 px-4 whitespace-nowrap">
                      <p className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">{row.subOrderCode}</p>
                      <p className="font-mono text-[10px] text-slate-400 tabular-nums">{row.orderCode}</p>
                    </td>
                    <td className="py-3 px-3">
                      <p className="font-medium text-slate-900 dark:text-white truncate max-w-[160px]">{row.customerName}</p>
                      <p className="text-[11px] text-slate-500 dark:text-emerald-200/65 truncate max-w-[160px]">
                        {row.district}
                      </p>
                    </td>
                    <td className="py-3 px-3">
                      <span className="text-slate-700 dark:text-emerald-100 font-medium truncate block max-w-[150px]">
                        {row.vendorShopName}
                      </span>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      {row.trackingCode ? (
                        <div className="inline-flex items-center gap-1.5 font-mono text-[11px] text-slate-700 dark:text-emerald-100">
                          <Truck className="w-3.5 h-3.5 text-[#16A34A] shrink-0" />
                          <span>{row.courierName}</span>
                          <span className="text-slate-400">·</span>
                          <span>{row.trackingCode}</span>
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400">Not dispatched</span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-semibold text-slate-900 dark:text-white tabular-nums whitespace-nowrap">
                      {formatBDT(row.totalAmount, lang)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-[#16A34A] dark:text-[#22C55E] font-medium tabular-nums whitespace-nowrap">
                      {formatBDT(row.commissionAmount, lang)}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded border text-[11px] font-semibold capitalize ${subStatusClasses(
                          row.status,
                        )}`}
                      >
                        {row.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onManageSubOrder(row)}
                        className="px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-[#163E28] hover:border-[#16A34A] text-[11px] font-semibold text-slate-700 dark:text-emerald-100 hover:text-[#16A34A] dark:hover:text-[#22C55E] transition-colors whitespace-nowrap"
                      >
                        View / Manage
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
