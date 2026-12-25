import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  Package,
  Plus,
  Rocket,
  Send,
  ShoppingBag,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Truck,
  Wallet,
} from 'lucide-react';
import { formatBDT } from '../../shared/i18n.ts';
import type {
  BoostZone,
  Language,
  SponsoredSlotDTO,
  SubOrderStatus,
  VendorDTO,
  VendorSubOrderDTO,
} from '../../shared/types.ts';

interface VendorOverviewViewProps {
  lang: Language;
  vendor: VendorDTO;
  wallet: {
    grossSales: number;
    totalCommission: number;
    totalEarning: number;
    pendingEscrow: number;
    totalRefunds: number;
    boostSpend: number;
    totalPaidOut: number;
    netPayable: number;
  };
  grossRevenueTrendPct: number | null;
  totalAlertsSent: number;
  subOrders: VendorSubOrderDTO[];
  boosts: SponsoredSlotDTO[];
  acceptingOrderId: number | null;
  onAcceptViaBot: (order: VendorSubOrderDTO) => void;
  onManageOrder: (order: VendorSubOrderDTO) => void;
  onOpenInvoice: (order: VendorSubOrderDTO) => void;
  onOpenAllOrders: () => void;
  onOpenBookBoost: () => void;
  onOpenDeliveryTelegram: () => void;
}

const STATUS_BADGE: Record<SubOrderStatus, string> = {
  pending: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  accepted: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300',
  packed: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-300',
  shipped: 'bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300',
  delivered: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
  cancelled: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300',
};

const ZONE_LABEL: Record<BoostZone, string> = {
  hero_banner: 'Hero Slider Banner',
  flash_sale: 'Flash Sale Countdown',
  featured_product: 'Featured Spotlight',
  category_spotlight: 'Category Spotlight',
};

export function maskCustomerPhone(phone: string): string {
  const digits = (phone || '').trim();
  if (!digits) return '***';
  if (digits.length <= 6) return `${digits.slice(0, 2)}***${digits.slice(-1)}`;
  return `${digits.slice(0, 3)}****${digits.slice(-3)}`;
}

function getDaysRemainingLabel(slot: SponsoredSlotDTO, lang: Language): string {
  if (slot.status === 'pending') {
    return lang === 'bn' ? `${slot.durationDays} দিন (অনুমোদনের অপেক্ষায়)` : `${slot.durationDays}d duration`;
  }
  if (!slot.endDate) return `${slot.durationDays}d`;
  const diffMs = new Date(slot.endDate).getTime() - Date.now();
  const daysLeft = Math.max(0, Math.ceil(diffMs / 86400000));
  if (daysLeft === 0) return lang === 'bn' ? 'আজ শেষ হচ্ছে' : 'Ends today';
  return lang === 'bn' ? `${daysLeft} দিন বাকি` : `${daysLeft}d left / ${slot.durationDays}d`;
}

export function VendorOverviewView({
  lang,
  vendor,
  wallet,
  grossRevenueTrendPct,
  totalAlertsSent,
  subOrders,
  boosts,
  acceptingOrderId,
  onAcceptViaBot,
  onManageOrder,
  onOpenInvoice,
  onOpenAllOrders,
  onOpenBookBoost,
  onOpenDeliveryTelegram,
}: VendorOverviewViewProps) {
  const pendingPackingCount = subOrders.filter(
    (o) => o.status === 'pending' || o.status === 'accepted' || o.status === 'packed',
  ).length;
  const botConnected = Boolean(vendor.telegramChatId && vendor.telegramChatId.trim().length > 0);

  // Prioritize newest pending sub-order, fallback to newest sub-order overall
  const alertOrder =
    subOrders.find((o) => o.status === 'pending') ?? subOrders[0] ?? null;

  const recentRows = subOrders.slice(0, 6);
  const topBoosts = boosts
    .filter((b) => b.status === 'active' || b.status === 'pending')
    .slice(0, 3);

  return (
    <div className="space-y-6">
      {/* Row 1: 4 KPI Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* KPI 1: Gross Sales */}
        <div className="rounded-xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-emerald-100/70">
              {lang === 'bn' ? 'মোট বিক্রি (৳)' : 'Gross Sales (৳)'}
            </span>
            <span className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-[#163E28] text-[#16A34A] dark:text-[#22C55E] flex items-center justify-center shrink-0">
              <ShoppingBag className="w-4 h-4" />
            </span>
          </div>
          <div>
            <p className="font-mono font-bold text-2xl tabular-nums text-slate-900 dark:text-white">
              {formatBDT(wallet.grossSales, lang)}
            </p>
            <div className="mt-1.5 flex items-center gap-1.5 text-xs">
              {grossRevenueTrendPct !== null ? (
                <span
                  className={`inline-flex items-center gap-1 font-semibold tabular-nums ${
                    grossRevenueTrendPct >= 0
                      ? 'text-[#16A34A] dark:text-[#22C55E]'
                      : 'text-red-600 dark:text-red-400'
                  }`}
                >
                  {grossRevenueTrendPct >= 0 ? (
                    <TrendingUp className="w-3.5 h-3.5" />
                  ) : (
                    <TrendingDown className="w-3.5 h-3.5" />
                  )}
                  {grossRevenueTrendPct >= 0 ? '+' : ''}
                  {grossRevenueTrendPct}% {lang === 'bn' ? 'গত মাসের তুলনায়' : 'vs last month'}
                </span>
              ) : (
                <span className="text-slate-500 dark:text-emerald-100/60 tabular-nums">
                  {lang === 'bn'
                    ? `কমিশন: ${formatBDT(wallet.totalCommission, lang)}`
                    : `Commission: ${formatBDT(wallet.totalCommission, lang)}`}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* KPI 2: Net Payable Wallet */}
        <div className="rounded-xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-emerald-100/70">
              {lang === 'bn' ? 'নিট পেআউট ওয়ালেট (৳)' : 'Net Payable Wallet (৳)'}
            </span>
            <span className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-[#163E28] text-[#16A34A] dark:text-[#22C55E] flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4" />
            </span>
          </div>
          <div>
            <p className="font-mono font-bold text-2xl tabular-nums text-slate-900 dark:text-white">
              {formatBDT(wallet.netPayable, lang)}
            </p>
            <div className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#16A34A] dark:text-[#22C55E]">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>{lang === 'bn' ? 'উত্তোলনের জন্য প্রস্তুত' : 'Available for Payout'}</span>
            </div>
          </div>
        </div>

        {/* KPI 3: Pending Sub-Orders */}
        <div className="rounded-xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-emerald-100/70">
              {lang === 'bn' ? 'পেন্ডিং সাব-অর্ডার' : 'Pending Sub-Orders'}
            </span>
            <span className="w-8 h-8 rounded-lg bg-amber-50 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" />
            </span>
          </div>
          <div>
            <p className="font-mono font-bold text-2xl tabular-nums text-slate-900 dark:text-white">
              {pendingPackingCount}
            </p>
            <div className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-amber-600 dark:text-amber-400">
              <Package className="w-3.5 h-3.5 shrink-0" />
              <span>{lang === 'bn' ? 'প্যাকিংয়ের অপেক্ষায়' : 'Awaiting Packing'}</span>
            </div>
          </div>
        </div>

        {/* KPI 4: Telegram Alerts Sent */}
        <button
          type="button"
          onClick={onOpenDeliveryTelegram}
          className="text-left rounded-xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] hover:border-[#16A34A] p-5 flex flex-col justify-between gap-3 transition-colors"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-emerald-100/70">
              {lang === 'bn' ? 'টেলিগ্রাম অ্যালার্ট প্রেরিত' : 'Telegram Alerts Sent'}
            </span>
            <span className="w-8 h-8 rounded-lg bg-sky-50 dark:bg-sky-900/30 text-[#229ED9] flex items-center justify-center shrink-0">
              <Send className="w-4 h-4" />
            </span>
          </div>
          <div>
            <p className="font-mono font-bold text-2xl tabular-nums text-slate-900 dark:text-white">
              {totalAlertsSent}
            </p>
            <div
              className={`mt-1.5 flex items-center gap-1.5 text-xs font-semibold ${
                botConnected
                  ? 'text-[#16A34A] dark:text-[#22C55E]'
                  : 'text-amber-600 dark:text-amber-400'
              }`}
            >
              <Bot className="w-3.5 h-3.5 shrink-0" />
              <span>
                {botConnected
                  ? lang === 'bn'
                    ? 'বট সংযুক্ত'
                    : 'Bot Connected'
                  : lang === 'bn'
                    ? 'বট লিংক করা নেই'
                    : 'Bot Not Linked'}
              </span>
            </div>
          </div>
        </button>
      </div>

      {/* Row 2: 65 / 35 Split Main Content */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* Left (65% -> 8 cols on xl): Recent Sub-Orders Table */}
        <section className="xl:col-span-8 rounded-xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] flex flex-col min-w-0 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 dark:border-[#1A3E2A] flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-bold text-base text-slate-900 dark:text-white">
                {lang === 'bn' ? 'সাম্প্রতিক সাব-অর্ডারসমূহ' : 'Recent Sub-Orders'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-emerald-100/65">
                {lang === 'bn'
                  ? 'কুরিয়ার ট্র্যাকিং ও সরাসরি ম্যানেজমেন্ট'
                  : 'Track couriers, accept orders, or print invoices'}
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenAllOrders}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#16A34A] dark:text-[#22C55E] hover:underline whitespace-nowrap shrink-0"
            >
              {lang === 'bn' ? 'সব দেখুন' : 'View All'}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left text-xs border-collapse min-w-[720px]">
              <thead className="bg-slate-50 dark:bg-[#072114] text-slate-500 dark:text-emerald-200/70 font-semibold border-b border-slate-200 dark:border-[#1A3E2A]">
                <tr>
                  <th className="py-3 px-4">Sub-Order ID</th>
                  <th className="py-3 px-3">Customer &amp; Location</th>
                  <th className="py-3 px-3">Item</th>
                  <th className="py-3 px-2 text-right">Qty</th>
                  <th className="py-3 px-3">Courier Tracking</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1A3E2A]">
                {recentRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 px-4 text-center text-slate-500 dark:text-emerald-100/65">
                      {lang === 'bn'
                        ? 'এখনো কোনো সাব-অর্ডার পাওয়া যায়নি।'
                        : 'No sub-orders yet. Incoming orders will appear here in real time.'}
                    </td>
                  </tr>
                ) : (
                  recentRows.map((o) => {
                    const items = o.itemsJson ?? [];
                    const firstItem = items[0];
                    const totalQty = items.reduce((s, it) => s + it.quantity, 0);
                    return (
                      <tr
                        key={o.id}
                        className="hover:bg-slate-50/80 dark:hover:bg-[#072114]/50 transition-colors"
                      >
                        <td className="py-3 px-4 font-mono font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                          {o.subOrderCode}
                        </td>
                        <td className="py-3 px-3 max-w-[170px]">
                          <p className="font-medium text-slate-900 dark:text-white truncate">
                            {o.customerName}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-emerald-100/60 truncate">
                            {o.district}
                          </p>
                        </td>
                        <td className="py-3 px-3 max-w-[180px]">
                          <p className="text-slate-800 dark:text-emerald-50 truncate">
                            {firstItem ? firstItem.nameEn : 'Marketplace Item'}
                          </p>
                          {items.length > 1 && (
                            <p className="text-[11px] text-slate-400">
                              +{items.length - 1} more
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-2 text-right font-mono tabular-nums text-slate-800 dark:text-white">
                          {totalQty}
                        </td>
                        <td className="py-3 px-3 font-mono text-[11px] whitespace-nowrap">
                          {o.courierName && o.trackingCode ? (
                            <span className="inline-flex items-center gap-1 text-[#15803D] dark:text-[#22C55E]">
                              <Truck className="w-3 h-3 shrink-0" />
                              {o.courierName} #{o.trackingCode}
                            </span>
                          ) : (
                            <span className="text-slate-400">Not assigned</span>
                          )}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span
                            className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold capitalize ${STATUS_BADGE[o.status]}`}
                          >
                            {o.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onManageOrder(o)}
                              className="px-2.5 py-1 rounded-md bg-[#DCFCE7] hover:bg-[#BBF7D0] dark:bg-[#163E28] dark:hover:bg-[#1E4F34] text-[#15803D] dark:text-[#22C55E] font-semibold text-[11px] transition-colors"
                            >
                              {lang === 'bn' ? 'ম্যানেজ' : 'Manage'}
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenInvoice(o)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-[#245339] text-slate-700 dark:text-emerald-100 hover:border-[#16A34A] text-[11px] font-semibold transition-colors"
                              aria-label={`Invoice for ${o.subOrderCode}`}
                            >
                              <FileText className="w-3 h-3" />
                              {lang === 'bn' ? 'ইনভয়েস' : 'Invoice'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Right (35% -> 4 cols on xl): Telegram Order Alert Preview Card */}
        <section className="xl:col-span-4 rounded-xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] overflow-hidden flex flex-col min-w-0">
          <div className="px-4 py-3.5 bg-[#229ED9] text-white flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center shrink-0">
                <Send className="w-4 h-4 text-white" />
              </span>
              <div className="min-w-0">
                <p className="font-display font-bold text-xs sm:text-[13px] truncate">
                  DigiShop Seller Bot - Live Alert
                </p>
                <p className="text-[10px] text-sky-100 truncate">
                  {botConnected ? `Chat ID: ${vendor.telegramChatId}` : 'Link Chat ID in Delivery & Telegram'}
                </p>
              </div>
            </div>
            <span className="text-[10px] font-mono bg-white/20 px-2 py-0.5 rounded uppercase shrink-0">
              {alertOrder?.status === 'pending' ? 'NEW' : 'LIVE'}
            </span>
          </div>

          <div className="p-4 flex-1 flex flex-col gap-3 bg-slate-50/70 dark:bg-[#072114]/60">
            {alertOrder ? (
              <>
                <div className="rounded-xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] p-3.5 text-[11.5px] leading-relaxed font-mono space-y-2 text-slate-800 dark:text-emerald-50 flex-1">
                  <div className="border-b border-slate-100 dark:border-[#1A3E2A] pb-1.5">
                    <p className="font-bold text-[#229ED9]">
                      NEW ORDER #{alertOrder.subOrderCode}
                    </p>
                    <p className="text-slate-500 dark:text-emerald-200/75 text-[11px]">
                      Shop: {vendor.shopName}
                    </p>
                  </div>

                  <div className="space-y-0.5">
                    <p className="text-[10px] text-slate-400 font-sans font-semibold">Items</p>
                    {(alertOrder.itemsJson ?? []).map((it, idx) => (
                      <div key={idx} className="flex justify-between gap-2 text-[11px]">
                        <span className="truncate">
                          {it.quantity}x {it.nameEn}
                        </span>
                        <span className="tabular-nums shrink-0">{formatBDT(it.lineTotal, lang)}</span>
                      </div>
                    ))}
                  </div>

                  <div className="border-t border-slate-100 dark:border-[#1A3E2A] pt-1.5 space-y-0.5 text-[11px] tabular-nums">
                    <div className="flex justify-between">
                      <span className="text-slate-500 dark:text-emerald-200/70">Total Order:</span>
                      <span className="font-semibold">{formatBDT(alertOrder.subtotal, lang)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500 dark:text-emerald-200/70">
                        DigiShop Comm ({alertOrder.commissionPercent}%):
                      </span>
                      <span className="text-amber-600 dark:text-amber-400">
                        -{formatBDT(alertOrder.commissionAmount, lang)}
                      </span>
                    </div>
                    <div className="flex justify-between font-bold text-[#16A34A] dark:text-[#22C55E]">
                      <span>Net Seller Earning:</span>
                      <span>{formatBDT(alertOrder.vendorEarning, lang)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500 dark:text-emerald-200/70">Delivery Fee:</span>
                      <span>
                        {alertOrder.freeDeliveryApplied
                          ? 'FREE'
                          : formatBDT(alertOrder.deliveryFee, lang)}
                      </span>
                    </div>
                  </div>

                  <div className="border-t border-slate-100 dark:border-[#1A3E2A] pt-1.5 space-y-0.5 text-[11px] font-sans">
                    <p>
                      <span className="text-slate-500 dark:text-emerald-200/70">Customer:</span>{' '}
                      <strong className="text-slate-900 dark:text-white">{alertOrder.customerName}</strong>
                    </p>
                    <p>
                      <span className="text-slate-500 dark:text-emerald-200/70">Phone:</span>{' '}
                      <span className="font-mono">{maskCustomerPhone(alertOrder.customerPhone)}</span>
                    </p>
                    <p className="line-clamp-2">
                      <span className="text-slate-500 dark:text-emerald-200/70">Address:</span>{' '}
                      {alertOrder.shippingAddress}, {alertOrder.district}
                    </p>
                    <p>
                      <span className="text-slate-500 dark:text-emerald-200/70">Payment:</span>{' '}
                      <span className="uppercase font-mono font-semibold">
                        {alertOrder.paymentMethod || 'COD'}
                      </span>
                      {alertOrder.trxId ? (
                        <span className="font-mono text-[#16A34A] dark:text-[#22C55E]">
                          {' '}
                          · TrxID: {alertOrder.trxId}
                        </span>
                      ) : null}
                    </p>
                    <p>
                      <span className="text-slate-500 dark:text-emerald-200/70">Status:</span>{' '}
                      <span className="uppercase font-semibold">{alertOrder.status}</span>
                    </p>
                  </div>
                </div>

                {alertOrder.status === 'pending' ? (
                  <button
                    type="button"
                    disabled={acceptingOrderId === alertOrder.id}
                    onClick={() => onAcceptViaBot(alertOrder)}
                    className="w-full py-2.5 px-4 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {acceptingOrderId === alertOrder.id
                      ? 'Accepting...'
                      : '✓ Accept Order via Bot'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onManageOrder(alertOrder)}
                    className="w-full py-2.5 px-4 rounded-xl border border-[#16A34A]/40 bg-emerald-50 dark:bg-[#163E28] text-[#15803D] dark:text-[#22C55E] text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Order {alertOrder.status.charAt(0).toUpperCase() + alertOrder.status.slice(1)} · Manage
                  </button>
                )}
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-8 text-xs text-slate-500 dark:text-emerald-100/65 gap-2">
                <Bot className="w-8 h-8 text-[#229ED9]/60" />
                <p>No sub-orders to preview yet.</p>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Row 3: Sponsored & Boost Placements */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#16A34A] dark:text-[#22C55E]" />
              {lang === 'bn' ? 'স্পন্সরড ও বুস্ট প্লেসমেন্ট' : 'Sponsored & Boost Placements'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-emerald-100/65">
              {lang === 'bn'
                ? 'হোমপেজ হিরো, ফ্ল্যাশ সেল ও স্পটলাইট স্লটের পারফরম্যান্স'
                : 'Live views, attributed orders, and remaining days across active campaigns'}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenBookBoost}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
          >
            <Plus className="w-4 h-4" />
            {lang === 'bn' ? 'নতুন স্লট বুক করুন' : '+ Book New Slot'}
          </button>
        </div>

        {topBoosts.length === 0 ? (
          <div className="rounded-xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="font-display font-bold text-sm text-slate-900 dark:text-white">
                {lang === 'bn'
                  ? 'এখনো কোনো অ্যাক্টিভ বুস্ট ক্যাম্পেইন নেই'
                  : 'No active boost placements right now'}
              </p>
              <p className="text-xs text-slate-500 dark:text-emerald-100/65">
                Promote your top-selling gadgets on the DigiShop Hero Slider, Flash Sale Countdown, or Category Spotlight.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenBookBoost}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#DCFCE7] dark:bg-[#163E28] text-[#15803D] dark:text-[#22C55E] text-xs font-semibold shrink-0"
            >
              <Rocket className="w-4 h-4" /> Promote a Product
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {topBoosts.map((slot) => (
              <div
                key={slot.id}
                className="rounded-xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] p-5 flex flex-col gap-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-emerald-200/75 truncate">
                    {ZONE_LABEL[slot.zone] || slot.zone}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase shrink-0 ${
                      slot.status === 'active'
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                        : 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                    }`}
                  >
                    {slot.status === 'pending' ? 'Pending Approval' : 'Active'}
                  </span>
                </div>

                <div>
                  <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white line-clamp-1">
                    {slot.bannerTitle || slot.productNameEn}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-emerald-100/60 line-clamp-1 mt-0.5">
                    {slot.productNameEn}
                  </p>
                </div>

                <div className="mt-auto pt-3 border-t border-slate-100 dark:border-[#1A3E2A] grid grid-cols-3 gap-2 text-xs tabular-nums">
                  <div>
                    <p className="text-[10px] text-slate-400 flex items-center gap-1">
                      <Eye className="w-3 h-3" /> Views
                    </p>
                    <p className="font-mono font-bold text-slate-900 dark:text-white mt-0.5">
                      {slot.viewsCount.toLocaleString()}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-400 flex items-center gap-1">
                      <ShoppingBag className="w-3 h-3" /> Orders
                    </p>
                    <p className="font-mono font-bold text-[#16A34A] dark:text-[#22C55E] mt-0.5">
                      {slot.attributedOrders}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-400 flex items-center gap-1">
                      <Clock className="w-3 h-3" /> Time
                    </p>
                    <p className="font-mono font-semibold text-slate-700 dark:text-emerald-100 mt-0.5 text-[11px]">
                      {getDaysRemainingLabel(slot, lang)}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
