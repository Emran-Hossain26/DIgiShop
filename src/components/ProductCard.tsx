import { BadgeCheck, Bell, Heart, ShoppingCart, Sparkles, Star } from 'lucide-react';
import { dict, formatBDT } from '../shared/i18n.ts';
import type { Language, ProductDTO } from '../shared/types.ts';
import { ProductVisual } from './ProductVisual.tsx';

interface ProductCardProps {
  product: ProductDTO;
  lang: Language;
  isWished: boolean;
  onOpenProduct: (slug: string) => void;
  onOpenSeller?: (slug: string) => void;
  onAddToCart: (product: ProductDTO) => void;
  onBuyNow: (product: ProductDTO) => void;
  onToggleWishlist: (productId: number) => void;
  onNotifyMe: (product: ProductDTO) => void;
}

export function ProductCard({
  product,
  lang,
  isWished,
  onOpenProduct,
  onOpenSeller,
  onAddToCart,
  onBuyNow,
  onToggleWishlist,
  onNotifyMe,
}: ProductCardProps) {
  const t = dict[lang];
  const name = lang === 'bn' ? product.nameBn || product.nameEn : product.nameEn;
  const effectivePrice = product.salePrice ?? product.regularPrice;
  const hasDiscount = product.salePrice !== null && product.salePrice < product.regularPrice;
  const discountPct = hasDiscount
    ? Math.round(((product.regularPrice - effectivePrice) / product.regularPrice) * 100)
    : 0;
  const isOutOfStock = product.stockQty <= 0;
  const isLowStock = !isOutOfStock && product.stockQty <= product.lowStockThreshold;

  const seoAlt = `${product.nameEn} - ${product.brandName || 'Genuine'} - DigiShop`;

  return (
    <article className="group flex flex-col h-full bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] rounded-xl overflow-hidden transition-transform duration-200 hover:-translate-y-0.5 min-w-0">
      {/* Uniform 4:3 Image Frame */}
      <div className="relative aspect-square sm:aspect-[4/3] w-full bg-slate-100 dark:bg-[#072114] overflow-hidden">
        <button
          type="button"
          onClick={() => onOpenProduct(product.slug)}
          className="block w-full h-full focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#16A34A]"
          aria-label={name}
        >
          <ProductVisual
            src={product.primaryImage}
            alt={seoAlt}
            svgKind={product.svgKind}
            className="w-full h-full"
            zoomable={!isOutOfStock}
            loading="lazy"
          />
        </button>

        <div className="absolute top-2 left-2 flex flex-wrap items-center gap-1 pointer-events-none">
          {hasDiscount && (
            <span className="px-1.5 sm:px-2 py-0.5 text-[10px] sm:text-[11px] font-mono font-semibold tabular-nums bg-[#05190E]/90 text-[#22C55E] rounded-md">
              -{discountPct}%
            </span>
          )}
          {product.isSponsored && (
            <span className="inline-flex items-center gap-0.5 px-1.5 sm:px-2 py-0.5 text-[9px] sm:text-[10px] font-semibold uppercase tracking-wide bg-amber-400/95 text-[#05190E] rounded-md">
              <Sparkles className="w-2.5 h-2.5" />
              {product.sponsoredZone === 'flash_sale' ? 'Hot' : 'Ad'}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => onToggleWishlist(product.id)}
          aria-label={isWished ? 'Remove from wishlist' : 'Add to wishlist'}
          className={`absolute top-2 right-2 w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center transition-colors border ${
            isWished
              ? 'bg-[#DCFCE7] border-[#16A34A]/30 text-[#16A34A]'
              : 'bg-white/90 dark:bg-[#05190E]/80 border-slate-200/80 dark:border-[#1A3E2A] text-slate-600 dark:text-slate-300 hover:text-[#16A34A]'
          }`}
        >
          <Heart className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${isWished ? 'fill-[#16A34A]' : ''}`} />
        </button>
      </div>

      {/* Content */}
      <div className="flex flex-col flex-1 p-2.5 sm:p-4 gap-1.5 sm:gap-2.5 min-w-0">
        {/* Quiet unboxed metadata line */}
        <div className="flex items-center gap-1 sm:gap-1.5 text-[10px] sm:text-[12px] text-slate-500 dark:text-slate-400 truncate">
          <span className="font-medium text-slate-600 dark:text-slate-300 truncate">
            {product.brandName || product.categoryNameEn}
          </span>
          <span aria-hidden="true">·</span>
          <span
            className={`font-medium shrink-0 ${
              isOutOfStock
                ? 'text-red-600 dark:text-red-400'
                : isLowStock
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-[#16A34A] dark:text-[#22C55E]'
            }`}
          >
            {isOutOfStock ? t.outOfStock : isLowStock ? t.lowStock : t.inStock}
          </span>
        </div>

        {/* Strict 2-line truncated title for uniform heights */}
        <button
          type="button"
          onClick={() => onOpenProduct(product.slug)}
          className="text-left focus-visible:outline-2 focus-visible:outline-[#16A34A] rounded min-w-0"
        >
          <h3 className="font-display font-semibold text-[13px] sm:text-[15px] leading-snug text-slate-900 dark:text-slate-100 line-clamp-2 min-h-[2.3rem] sm:min-h-[2.625rem] group-hover:text-[#16A34A] dark:group-hover:text-[#22C55E] transition-colors">
            {name}
          </h3>
        </button>

        {product.vendorShopName && (
          <div className="flex items-center justify-between gap-1.5 text-[10px] sm:text-[11px] text-slate-500 dark:text-emerald-200/75 min-w-0">
            <button
              type="button"
              onClick={() => onOpenSeller?.(product.vendorSlug || 'digishop-official')}
              className="flex items-center gap-1 truncate hover:text-[#16A34A] dark:hover:text-[#22C55E] transition-colors min-w-0"
            >
              {product.vendorVerified && <BadgeCheck className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#16A34A] shrink-0" />}
              <span className="truncate font-medium">{product.vendorShopName}</span>
            </button>
            {typeof product.vendorRating === 'number' && product.vendorRating > 0 && (
              <span className="inline-flex items-center gap-0.5 tabular-nums text-amber-600 dark:text-amber-400 shrink-0">
                <Star className="w-2.5 h-2.5 sm:w-3 sm:h-3 fill-amber-400 text-amber-400" />
                {(product.vendorRating / 10).toFixed(1)}
              </span>
            )}
          </div>
        )}

        {/* Price baseline aligned at bottom */}
        <div className="mt-auto pt-0.5 sm:pt-1 flex flex-wrap items-baseline gap-x-1.5 gap-y-0">
          <span className="font-mono font-bold text-[14px] sm:text-[16px] tabular-nums text-slate-900 dark:text-white">
            {formatBDT(effectivePrice, lang)}
          </span>
          {hasDiscount && (
            <span className="font-mono text-[11px] sm:text-[13px] tabular-nums text-slate-400 line-through">
              {formatBDT(product.regularPrice, lang)}
            </span>
          )}
        </div>

        {/* Consistent Action Row */}
        {isOutOfStock ? (
          <div className="grid grid-cols-2 gap-1.5 sm:gap-2 pt-1">
            <button
              type="button"
              disabled
              className="flex items-center justify-center py-2 px-1.5 text-[10px] sm:text-[12px] font-medium rounded-lg bg-slate-100 dark:bg-[#072114] text-slate-400 dark:text-slate-500 border border-slate-200 dark:border-[#1A3E2A] whitespace-nowrap truncate"
            >
              {lang === 'bn' ? 'স্টক নেই' : 'Sold Out'}
            </button>
            <button
              type="button"
              onClick={() => onNotifyMe(product)}
              className="flex items-center justify-center gap-1 py-2 px-1.5 text-[10px] sm:text-[12px] font-semibold rounded-lg border border-[#16A34A] text-[#16A34A] dark:text-[#22C55E] dark:border-[#22C55E]/70 hover:bg-[#DCFCE7] dark:hover:bg-[#16A34A]/15 transition-colors whitespace-nowrap"
            >
              <Bell className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
              <span className="truncate">{lang === 'bn' ? 'জানান' : 'Notify'}</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-1.5 sm:gap-2 pt-1">
            <button
              type="button"
              onClick={() => onAddToCart(product)}
              className="flex items-center justify-center gap-1 py-2 px-1.5 sm:px-2 text-[10px] sm:text-[12px] font-semibold rounded-lg border border-slate-200 dark:border-[#1A3E2A] bg-slate-50 dark:bg-[#072114] text-slate-800 dark:text-slate-100 hover:border-[#16A34A] hover:text-[#16A34A] dark:hover:text-[#22C55E] transition-colors whitespace-nowrap"
            >
              <ShoppingCart className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
              <span className="sm:hidden">{lang === 'bn' ? 'কার্ট' : 'Cart'}</span>
              <span className="hidden sm:inline">{t.addToCart}</span>
            </button>
            <button
              type="button"
              onClick={() => onBuyNow(product)}
              className="flex items-center justify-center py-2 px-1.5 sm:px-2 text-[10px] sm:text-[12px] font-semibold rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white dark:bg-[#22C55E] dark:hover:bg-[#16A34A] dark:text-[#05190E] transition-colors whitespace-nowrap"
            >
              <span className="sm:hidden">{lang === 'bn' ? 'কিনুন' : 'Buy'}</span>
              <span className="hidden sm:inline">{t.buyNow}</span>
            </button>
          </div>
        )}
      </div>
    </article>
  );
}
