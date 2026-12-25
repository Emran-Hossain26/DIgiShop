import { useEffect, useState } from 'react';
import { Bell, Heart, LogOut, MapPin, Package, Plus, RotateCcw, Star, Trash2, Truck, User, X } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { dict, formatBDT, orderStatusLabel } from '../shared/i18n.ts';
import type {
  ActiveRoute,
  AddressDTO,
  DeliveryArea,
  Language,
  OrderDTO,
  OrderStatus,
  ProductDTO,
  RestockAlertDTO,
  ReturnRequestDTO,
  UserDTO,
} from '../shared/types.ts';
import { ProductCard } from './ProductCard.tsx';

type Tab = 'orders' | 'returns' | 'addresses' | 'wishlist' | 'alerts' | 'profile';

const STATUS_STEPS: OrderStatus[] = ['pending', 'confirmed', 'shipped', 'delivered'];

function OrderStatusTracker({ status, lang }: { status: OrderStatus; lang: Language }) {
  if (status === 'cancelled') {
    return (
      <div className="mt-3 px-3 py-2 rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/40 text-xs font-semibold text-red-700 dark:text-red-300">
        {orderStatusLabel('cancelled', lang)}
      </div>
    );
  }
  const activeIdx = STATUS_STEPS.indexOf(status);

  return (
    <div className="mt-4">
      <div className="grid grid-cols-4 gap-2">
        {STATUS_STEPS.map((step, i) => {
          const completed = i <= activeIdx;
          return (
            <div key={step} className="space-y-1.5">
              <div
                className={`h-1.5 rounded-full transition-colors ${
                  completed ? 'bg-[#16A34A] dark:bg-[#22C55E]' : 'bg-slate-200 dark:bg-[#1A3E2A]'
                }`}
              />
              <p
                className={`text-[11px] font-medium ${
                  completed ? 'text-[#16A34A] dark:text-[#22C55E] font-semibold' : 'text-slate-400'
                }`}
              >
                {orderStatusLabel(step, lang)}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

interface CustomerDashboardProps {
  user: UserDTO;
  lang: Language;
  initialTab?: Tab;
  products: ProductDTO[];
  wishlistIds: number[];
  onUserUpdated: (user: UserDTO) => void;
  onLogout: () => void;
  onNavigate: (route: ActiveRoute) => void;
  onAddToCart: (product: ProductDTO) => void;
  onBuyNow: (product: ProductDTO) => void;
  onToggleWishlist: (productId: number) => void;
  onNotifyMe: (product: ProductDTO) => void;
  onToast: (msg: string) => void;
}

export function CustomerDashboard({
  user,
  lang,
  initialTab = 'orders',
  products,
  wishlistIds,
  onUserUpdated,
  onLogout,
  onNavigate,
  onAddToCart,
  onBuyNow,
  onToggleWishlist,
  onNotifyMe,
  onToast,
}: CustomerDashboardProps) {
  const t = dict[lang];
  const [tab, setTab] = useState<Tab>(initialTab);
  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);
  const [orders, setOrders] = useState<OrderDTO[]>([]);
  const [returnsList, setReturnsList] = useState<ReturnRequestDTO[]>([]);
  const [addresses, setAddresses] = useState<AddressDTO[]>([]);
  const [alerts, setAlerts] = useState<RestockAlertDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [returnOrder, setReturnOrder] = useState<OrderDTO | null>(null);
  const [retReason, setRetReason] = useState('Defective / Damaged Item');
  const [retDetails, setRetDetails] = useState('');
  const [retPhoto, setRetPhoto] = useState('');
  const [retSaving, setRetSaving] = useState(false);

  const [newLabel, setNewLabel] = useState('Home');
  const [newRecipient, setNewRecipient] = useState(user.name);
  const [newPhone, setNewPhone] = useState(user.phone);
  const [newArea, setNewArea] = useState<DeliveryArea>('inside_dhaka');
  const [newDistrict, setNewDistrict] = useState('Dhaka');
  const [newLine, setNewLine] = useState('');

  const [profileName, setProfileName] = useState(user.name);
  const [profilePhone, setProfilePhone] = useState(user.phone);

  const loadData = async () => {
    setLoading(true);
    try {
      const [ordRes, addrRes, alertRes, retRes] = await Promise.all([
        apiFetch<{ orders: OrderDTO[] }>('/api/customer/orders'),
        apiFetch<{ addresses: AddressDTO[] }>('/api/customer/addresses'),
        apiFetch<{ alerts: RestockAlertDTO[] }>('/api/customer/alerts'),
        apiFetch<{ returns: ReturnRequestDTO[] }>('/api/customer/returns').catch(() => ({ returns: [] })),
      ]);
      setOrders(ordRes.orders);
      setAddresses(addrRes.addresses);
      setAlerts(alertRes.alerts);
      setReturnsList(retRes.returns);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [user.id]);

  const handleSubmitReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!returnOrder) return;
    setRetSaving(true);
    try {
      const deliveredSub = returnOrder.subOrders?.find((s) => s.status === 'delivered') ?? returnOrder.subOrders?.[0];
      await apiFetch('/api/customer/returns', {
        method: 'POST',
        body: JSON.stringify({
          orderId: returnOrder.id,
          subOrderId: deliveredSub?.id ?? null,
          reason: retReason,
          details: retDetails.trim(),
          photoUrl: retPhoto.trim(),
        }),
      });
      onToast('Return/refund request submitted for review.');
      setReturnOrder(null);
      setRetDetails('');
      setRetPhoto('');
      await loadData();
      setTab('returns');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Return request failed.');
    } finally {
      setRetSaving(false);
    }
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ address: AddressDTO }>('/api/customer/addresses', {
        method: 'POST',
        body: JSON.stringify({
          label: newLabel,
          recipientName: newRecipient,
          phone: newPhone,
          area: newArea,
          district: newDistrict,
          addressLine: newLine,
          isDefault: addresses.length === 0,
        }),
      });
      setAddresses((prev) => [res.address, ...prev]);
      setNewLine('');
      onToast('Address saved.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save address.');
    }
  };

  const handleDeleteAddress = async (id: number) => {
    try {
      await apiFetch(`/api/customer/addresses/${id}`, { method: 'DELETE' });
      setAddresses((prev) => prev.filter((a) => a.id !== id));
      onToast('Address removed.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not delete address.');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ user: UserDTO }>('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({ name: profileName, phone: profilePhone }),
      });
      onUserUpdated(res.user);
      onToast('Profile updated.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update profile.');
    }
  };

  const wishedProducts = products.filter((p) => wishlistIds.includes(p.id));

  const tabs: Array<{ id: Tab; label: string; icon: typeof Package }> = [
    { id: 'orders', label: t.orderHistory, icon: Package },
    { id: 'returns', label: `${lang === 'bn' ? 'রিটার্ন ও রিফান্ড' : 'Returns & Refunds'} (${returnsList.length})`, icon: RotateCcw },
    { id: 'addresses', label: t.savedAddresses, icon: MapPin },
    { id: 'wishlist', label: t.wishlist, icon: Heart },
    { id: 'alerts', label: t.restockAlerts, icon: Bell },
    { id: 'profile', label: t.profileSettings, icon: User },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Sidebar */}
        <aside className="lg:col-span-3 rounded-2xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] p-4 space-y-4">
          <div className="pb-3 border-b border-slate-200 dark:border-[#1A3E2A]">
            <p className="font-display font-bold text-base text-slate-900 dark:text-white truncate">
              {user.name}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{user.email}</p>
            <p className="text-[11px] font-mono uppercase text-[#16A34A] dark:text-[#22C55E] mt-1">
              Role: {user.role}
            </p>
          </div>

          <nav className="space-y-1">
            {tabs.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`w-full px-3 py-2 rounded-lg text-[13px] font-medium flex items-center gap-2.5 transition-colors ${
                  tab === item.id
                    ? 'bg-[#DCFCE7] text-[#15803D] dark:bg-[#16A34A]/20 dark:text-[#22C55E] font-semibold'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#072114]'
                }`}
              >
                <item.icon className="w-4 h-4 shrink-0" />
                {item.label}
              </button>
            ))}
          </nav>

          <button
            type="button"
            onClick={onLogout}
            className="w-full px-3 py-2 rounded-lg text-[13px] font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 flex items-center gap-2.5 transition-colors border-t border-slate-200 dark:border-[#1A3E2A] pt-3"
          >
            <LogOut className="w-4 h-4" />
            {t.signOut}
          </button>
        </aside>

        {/* Main Panel */}
        <section className="lg:col-span-9 space-y-6">
          {tab === 'orders' && (
            <div className="space-y-4">
              <h1 className="font-display font-bold text-2xl text-slate-900 dark:text-white">
                {t.orderHistory}
              </h1>
              {loading ? (
                <div className="h-32 rounded-xl bg-slate-100 dark:bg-[#0D2B1B] animate-pulse" />
              ) : orders.length === 0 ? (
                <div className="p-10 text-center rounded-2xl bg-slate-50 dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A]">
                  <p className="text-sm text-slate-500 dark:text-slate-400">No orders yet.</p>
                  <button
                    type="button"
                    onClick={() => onNavigate({ view: 'home' })}
                    className="mt-4 px-4 py-2 rounded-lg bg-[#16A34A] text-white text-sm font-semibold"
                  >
                    {t.continueShopping}
                  </button>
                </div>
              ) : (
                orders.map((order) => (
                  <div
                    key={order.id}
                    className="p-5 rounded-2xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-[#1A3E2A]">
                      <div className="text-sm">
                        <span className="font-mono font-bold text-slate-900 dark:text-white">
                          {order.orderCode}
                        </span>
                        <span className="mx-2 text-slate-300">·</span>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          {new Date(order.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                      <span className="font-mono font-bold text-base tabular-nums text-slate-900 dark:text-white">
                        {formatBDT(order.totalAmount, lang)}
                      </span>
                    </div>

                    <div className="mt-3 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                      {order.items.map((it) => (
                        <div key={it.id} className="flex justify-between">
                          <span>
                            {lang === 'bn' ? it.productNameBn : it.productNameEn} × {it.quantity}
                          </span>
                          <span className="font-mono tabular-nums">{formatBDT(it.lineTotal, lang)}</span>
                        </div>
                      ))}
                    </div>

                    <OrderStatusTracker status={order.status} lang={lang} />

                    {Array.isArray(order.subOrders) && order.subOrders.length > 0 && (
                      <div className="mt-4 pt-3 border-t border-slate-100 dark:border-[#1A3E2A] space-y-2">
                        {order.subOrders.map((sub) => (
                          <div
                            key={sub.id}
                            className="flex flex-wrap items-center justify-between gap-2 text-xs bg-slate-50 dark:bg-[#072114] rounded-lg px-3 py-2 border border-slate-200/70 dark:border-[#1E4630]"
                          >
                            <div className="flex items-center gap-2">
                              <Truck className="w-3.5 h-3.5 text-[#16A34A]" />
                              <span className="font-mono font-semibold text-slate-800 dark:text-white">{sub.subOrderCode}</span>
                              <span className="text-slate-500">· {sub.vendorShopName}</span>
                              <span className="uppercase text-[10px] font-bold text-[#16A34A]">{sub.status}</span>
                            </div>
                            {(sub.courierName || sub.trackingCode) && (
                              <span className="font-mono text-[11px] text-emerald-700 dark:text-emerald-300 font-semibold">
                                {sub.courierName}: {sub.trackingCode}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {(order.status === 'delivered' || order.subOrders?.some((s) => s.status === 'delivered')) && (
                      <div className="mt-4 pt-3 border-t border-slate-100 dark:border-[#1A3E2A] flex flex-wrap gap-2">
                        {order.items[0]?.productId && (() => {
                          const prod = products.find((p) => p.id === order.items[0].productId);
                          return prod ? (
                            <button
                              type="button"
                              onClick={() => onNavigate({ view: 'product', slug: prod.slug })}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#DCFCE7] dark:bg-[#163E28] text-[#15803D] dark:text-[#22C55E] text-xs font-semibold"
                            >
                              <Star className="w-3.5 h-3.5" /> Write Verified Review
                            </button>
                          ) : null;
                        })()}
                        <button
                          type="button"
                          onClick={() => setReturnOrder(order)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-300 text-xs font-semibold"
                        >
                          <RotateCcw className="w-3.5 h-3.5" /> Request Return / Refund
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'returns' && (
            <div className="space-y-4">
              <h1 className="font-display font-bold text-2xl text-slate-900 dark:text-white">
                {lang === 'bn' ? 'রিটার্ন ও রিফান্ড অনুরোধসমূহ' : 'Returns & Refund Requests'}
              </h1>
              {returnsList.length === 0 ? (
                <div className="p-10 text-center rounded-2xl bg-slate-50 dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] text-sm text-slate-500">
                  No return or refund requests submitted yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {returnsList.map((r) => (
                    <div key={r.id} className="p-5 rounded-xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-sm">
                          <span className="font-mono font-bold text-slate-900 dark:text-white">{r.orderCode || `Order #${r.orderId}`}</span>
                          <span className="mx-2 text-slate-300">·</span>
                          <span className="text-xs text-slate-500">{r.vendorShopName || 'DigiShop'}</span>
                        </div>
                        <span className={`px-2 py-0.5 rounded text-[11px] font-bold uppercase ${
                          r.status === 'approved' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300' :
                          r.status === 'rejected' ? 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300' :
                          'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                        }`}>
                          {r.status}
                        </span>
                      </div>
                      <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{r.reason}</p>
                      {r.details && <p className="text-xs text-slate-600 dark:text-slate-300">{r.details}</p>}
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 pt-1">
                        <span className="font-mono font-semibold text-slate-800 dark:text-white">
                          Refund: {formatBDT(r.refundAmount, lang)}
                        </span>
                        {r.adminNote && <span className="text-[#16A34A]">Note: {r.adminNote}</span>}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'addresses' && (
            <div className="space-y-6">
              <h1 className="font-display font-bold text-2xl text-slate-900 dark:text-white">
                {t.savedAddresses}
              </h1>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {addresses.map((addr) => (
                  <div
                    key={addr.id}
                    className="p-4 rounded-xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] space-y-1.5 relative"
                  >
                    <button
                      type="button"
                      onClick={() => handleDeleteAddress(addr.id)}
                      className="absolute top-3 right-3 text-slate-400 hover:text-red-500"
                      aria-label="Delete address"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                    <p className="font-semibold text-sm text-slate-900 dark:text-white pr-6">
                      {addr.label} {addr.isDefault && <span className="text-[11px] text-[#16A34A] dark:text-[#22C55E]">· Default</span>}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300">{addr.recipientName} · {addr.phone}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{addr.addressLine}</p>
                    <p className="text-[11px] text-slate-400">
                      {addr.district} · {addr.area === 'inside_dhaka' ? t.insideDhaka : t.outsideDhaka}
                    </p>
                  </div>
                ))}
              </div>

              <form
                onSubmit={handleAddAddress}
                className="p-5 rounded-2xl bg-slate-50 dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] space-y-3"
              >
                <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white flex items-center gap-2">
                  <Plus className="w-4 h-4 text-[#16A34A]" /> Add New Address
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    required
                    value={newLabel}
                    onChange={(e) => setNewLabel(e.target.value)}
                    placeholder="Label (Home / Office)"
                    className="h-10 px-3 rounded-lg text-sm bg-white dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                  />
                  <input
                    required
                    value={newRecipient}
                    onChange={(e) => setNewRecipient(e.target.value)}
                    placeholder="Recipient Name"
                    className="h-10 px-3 rounded-lg text-sm bg-white dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                  />
                  <input
                    required
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                    placeholder="Phone"
                    className="h-10 px-3 rounded-lg text-sm font-mono bg-white dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <select
                    value={newArea}
                    onChange={(e) => setNewArea(e.target.value as DeliveryArea)}
                    className="h-10 px-3 rounded-lg text-sm bg-white dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                  >
                    <option value="inside_dhaka">{t.insideDhaka}</option>
                    <option value="outside_dhaka">{t.outsideDhaka}</option>
                  </select>
                  <input
                    required
                    value={newDistrict}
                    onChange={(e) => setNewDistrict(e.target.value)}
                    placeholder="District"
                    className="h-10 px-3 rounded-lg text-sm bg-white dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                  />
                </div>
                <input
                  required
                  value={newLine}
                  onChange={(e) => setNewLine(e.target.value)}
                  placeholder="House, Road, Block, Area"
                  className="w-full h-10 px-3 rounded-lg text-sm bg-white dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#16A34A] text-white text-sm font-semibold"
                >
                  Save Address
                </button>
              </form>
            </div>
          )}

          {tab === 'wishlist' && (
            <div className="space-y-4">
              <h1 className="font-display font-bold text-2xl text-slate-900 dark:text-white">
                {t.wishlist}
              </h1>
              {wishedProducts.length === 0 ? (
                <div className="p-10 text-center rounded-2xl bg-slate-50 dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] text-sm text-slate-500">
                  No saved items in your wishlist yet.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {wishedProducts.map((p) => (
                    <ProductCard
                      key={p.id}
                      product={p}
                      lang={lang}
                      isWished
                      onOpenProduct={(slug) => onNavigate({ view: 'product', slug })}
                      onAddToCart={onAddToCart}
                      onBuyNow={onBuyNow}
                      onToggleWishlist={onToggleWishlist}
                      onNotifyMe={onNotifyMe}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'alerts' && (
            <div className="space-y-4">
              <h1 className="font-display font-bold text-2xl text-slate-900 dark:text-white">
                {t.restockAlerts}
              </h1>
              {alerts.length === 0 ? (
                <div className="p-10 text-center rounded-2xl bg-slate-50 dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] text-sm text-slate-500">
                  No active restock notifications.
                </div>
              ) : (
                <div className="rounded-xl border border-slate-200 dark:border-[#1A3E2A] divide-y divide-slate-200 dark:divide-[#1A3E2A] bg-white dark:bg-[#0D2B1B]">
                  {alerts.map((al) => (
                    <div key={al.id} className="p-4 flex flex-wrap justify-between gap-2 text-sm">
                      <div>
                        <p className="font-semibold text-slate-900 dark:text-white">
                          {lang === 'bn' ? al.productNameBn : al.productNameEn}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {al.contactEmail} {al.contactPhone && `· ${al.contactPhone}`}
                        </p>
                      </div>
                      <span className="text-xs font-medium text-[#16A34A] dark:text-[#22C55E]">
                        {al.notified ? 'Notified' : 'Watching Stock'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'profile' && (
            <form
              onSubmit={handleSaveProfile}
              className="max-w-lg p-6 rounded-2xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] space-y-4"
            >
              <h1 className="font-display font-bold text-2xl text-slate-900 dark:text-white">
                {t.profileSettings}
              </h1>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Full Name</label>
                <input
                  required
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg text-sm bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Phone</label>
                <input
                  value={profilePhone}
                  onChange={(e) => setProfilePhone(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg text-sm font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Email (read-only)</label>
                <input
                  disabled
                  value={user.email}
                  className="w-full h-10 px-3 rounded-lg text-sm bg-slate-100 dark:bg-[#05190E] border border-slate-200 dark:border-[#1A3E2A] opacity-75"
                />
              </div>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-lg bg-[#16A34A] text-white font-semibold text-sm"
              >
                Save Changes
              </button>
            </form>
          )}
        </section>
      </div>

      {returnOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/55" onClick={() => setReturnOrder(null)} />
          <form
            onSubmit={handleSubmitReturn}
            className="relative w-full max-w-md bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] rounded-2xl p-6 space-y-4 shadow-2xl"
          >
            <button type="button" onClick={() => setReturnOrder(null)} className="absolute top-4 right-4 text-slate-400">
              <X className="w-5 h-5" />
            </button>
            <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
              Request Return / Refund
            </h3>
            <p className="text-xs text-slate-500">Order: <span className="font-mono font-semibold">{returnOrder.orderCode}</span></p>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Reason
              <select
                value={retReason}
                onChange={(e) => setRetReason(e.target.value)}
                className="mt-1 w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] text-sm"
              >
                <option>Defective / Damaged Item</option>
                <option>Wrong Item Delivered</option>
                <option>Missing Parts / Accessories</option>
                <option>Not as Described</option>
              </select>
            </label>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Details
              <textarea
                rows={3}
                value={retDetails}
                onChange={(e) => setRetDetails(e.target.value)}
                placeholder="Describe the issue clearly..."
                className="mt-1 w-full p-3 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] text-sm"
              />
            </label>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Photo Evidence URL (optional)
              <input
                value={retPhoto}
                onChange={(e) => setRetPhoto(e.target.value)}
                placeholder="https://..."
                className="mt-1 w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] text-xs"
              />
            </label>
            <button
              type="submit"
              disabled={retSaving}
              className="w-full py-2.5 rounded-lg bg-[#16A34A] text-white text-sm font-semibold disabled:opacity-60"
            >
              {retSaving ? 'Submitting...' : 'Submit Return Request'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
