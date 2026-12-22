import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { calculateSmartDelivery } from '../shared/delivery.ts';
import { dict, formatBDT } from '../shared/i18n.ts';
import type { CartItem, Language, PromoSettings } from '../shared/types.ts';
import { ProductVisual } from './ProductVisual.tsx';

interface CartDrawerProps {
  open: boolean;
  lang: Language;
  items: CartItem[];
  promo: PromoSettings;
  onClose: () => void;
  onUpdateQty: (productId: number, variantId: number | null, qty: number) => void;
  onRemove: (productId: number, variantId: number | null) => void;
  onCheckout: () => void;
}

export function CartDrawer({
  open,
  lang,
  items,
  promo,
  onClose,
  onUpdateQty,
  onRemove,
  onCheckout,
}: CartDrawerProps) {
  const t = dict[lang];
  if (!open) return null;

  const subtotal = items.reduce((s, it) => s + it.unitPrice * it.quantity, 0);
  const smartDelivery = calculateSmartDelivery(items, 'inside_dhaka', {
    dhakaFee: promo.dhakaFee,
    outsideDhakaFee: promo.outsideDhakaFee,
    freeDhakaThreshold: promo.freeDhakaThreshold,
  });
  const remaining = smartDelivery.remainingForPlatformFree;
  const progress =
    smartDelivery.totalDeliveryFee === 0
      ? 100
      : Math.min(100, Math.round((subtotal / Math.max(1, promo.freeDhakaThreshold)) * 100));

  return (
    <div className="no-print fixed inset-0 z-50 flex flex-col justify-end sm:flex-row sm:justify-end">
      <div
        className="fixed inset-0 bg-black/55 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside className="relative w-full sm:max-w-md bg-white dark:bg-[#072114] border-t sm:border-t-0 sm:border-l border-slate-200 dark:border-[#1A3E2A] rounded-t-2xl sm:rounded-none max-h-[88dvh] sm:max-h-none sm:h-full flex flex-col shadow-2xl">
        <div className="sm:hidden flex justify-center pt-2 pb-0.5 shrink-0">
          <span className="w-10 h-1 rounded-full bg-slate-300 dark:bg-[#245339]" aria-hidden="true" />
        </div>
        <div className="px-5 h-16 border-b border-slate-200 dark:border-[#1A3E2A] flex items-center justify-between">
          <div className="flex items-center gap-2 font-display font-bold text-[16px] text-slate-900 dark:text-white">
            <ShoppingBag className="w-4 h-4 text-[#16A34A] dark:text-[#22C55E]" />
            <span>{t.cart}</span>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              ({items.reduce((s, i) => s + i.quantity, 0)})
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close cart"
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-[#0D2B1B]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Smart Free Delivery meter */}
        {items.length > 0 && (
          <div className="px-5 py-3 bg-slate-50 dark:bg-[#05190E] border-b border-slate-200 dark:border-[#1A3E2A] space-y-1.5">
            <p className="text-[12px] text-slate-600 dark:text-slate-300 font-medium">
              {smartDelivery.totalDeliveryFee === 0
                ? t.freeDeliveryNote
                : `${formatBDT(remaining, lang)} more for free Inside Dhaka delivery`}
            </p>
            <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-[#1A3E2A] overflow-hidden">
              <div
                className="h-full bg-[#16A34A] dark:bg-[#22C55E] transition-all duration-300"
                style={{ width: `${progress}%` }}
              />
            </div>
            {smartDelivery.breakdown.length > 0 && (
              <div className="space-y-0.5 pt-1 text-[11px] text-slate-500 dark:text-emerald-200/70">
                {smartDelivery.breakdown.map((b) => (
                  <div key={b.vendorKey} className="flex justify-between">
                    <span className="truncate">{b.shopName}</span>
                    <span className={b.freeDeliveryApplied ? 'text-[#16A34A] font-semibold' : 'font-mono tabular-nums'}>
                      {b.freeDeliveryApplied ? 'FREE' : `${formatBDT(b.deliveryFee, lang)} (Free ≥ ${formatBDT(b.freeThreshold, lang)})`}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Item List */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12">
              <div className="w-14 h-14 rounded-full bg-slate-100 dark:bg-[#0D2B1B] flex items-center justify-center text-slate-400 mb-3">
                <ShoppingBag className="w-6 h-6" />
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-300">{t.emptyCart}</p>
              <button
                type="button"
                onClick={onClose}
                className="mt-4 px-4 py-2 rounded-lg bg-[#16A34A] text-white text-sm font-semibold"
              >
                {t.continueShopping}
              </button>
            </div>
          ) : (
            items.map((item) => (
              <div
                key={`${item.productId}-${item.variantId ?? 'base'}`}
                className="flex gap-3 pb-4 border-b border-slate-100 dark:border-[#1A3E2A]"
              >
                <div className="w-20 h-16 rounded-lg overflow-hidden bg-slate-100 dark:bg-[#0D2B1B] shrink-0">
                  <ProductVisual src={item.primaryImage} alt={item.nameEn} svgKind={item.svgKind} />
                </div>
                <div className="flex-1 min-w-0">
                  <h4 className="text-[13px] font-semibold text-slate-900 dark:text-white line-clamp-2 leading-snug">
                    {lang === 'bn' ? item.nameBn : item.nameEn}
                  </h4>
                  {item.variantLabel && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {item.variantLabel}
                    </p>
                  )}
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <div className="flex items-center border border-slate-200 dark:border-[#1A3E2A] rounded-md">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateQty(item.productId, item.variantId, Math.max(1, item.quantity - 1))
                        }
                        className="w-7 h-7 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#0D2B1B]"
                        aria-label="Decrease quantity"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="w-7 text-center text-[12px] font-mono tabular-nums text-slate-900 dark:text-white">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateQty(
                            item.productId,
                            item.variantId,
                            Math.min(item.maxStock, item.quantity + 1),
                          )
                        }
                        className="w-7 h-7 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#0D2B1B]"
                        aria-label="Increase quantity"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                    <span className="font-mono text-[13px] font-semibold tabular-nums text-slate-900 dark:text-white">
                      {formatBDT(item.unitPrice * item.quantity, lang)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onRemove(item.productId, item.variantId)}
                      className="text-slate-400 hover:text-red-500 p-1"
                      aria-label="Remove item"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer CTA */}
        {items.length > 0 && (
          <div className="p-4 sm:p-5 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-slate-200 dark:border-[#1A3E2A] bg-white dark:bg-[#05190E] space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-600 dark:text-slate-300">{t.subtotal}</span>
              <span className="font-mono font-bold text-base tabular-nums text-slate-900 dark:text-white">
                {formatBDT(subtotal, lang)}
              </span>
            </div>
            <button
              type="button"
              onClick={onCheckout}
              className="w-full py-3 rounded-lg bg-[#16A34A] hover:bg-[#15803D] dark:bg-[#22C55E] dark:hover:bg-[#16A34A] text-white dark:text-[#05190E] font-semibold text-sm transition-colors"
            >
              {t.proceedCheckout}
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
