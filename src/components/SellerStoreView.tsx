import { useEffect, useState } from 'react';
import { ArrowLeft, BadgeCheck, MapPin, Package, ShieldCheck, ShoppingBag, Star, Store, Truck } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import type { ActiveRoute, Language, ProductDTO, PublicVendorDTO } from '../shared/types.ts';
import { ProductCard } from './ProductCard.tsx';

interface SellerStoreViewProps {
  slug: string;
  lang: Language;
  wishlistIds: number[];
  onNavigate: (route: ActiveRoute) => void;
  onAddToCart: (product: ProductDTO) => void;
  onBuyNow: (product: ProductDTO) => void;
  onToggleWishlist: (productId: number) => void;
  onNotifyMe: (product: ProductDTO) => void;
}

export function SellerStoreView({
  slug,
  lang,
  wishlistIds,
  onNavigate,
  onAddToCart,
  onBuyNow,
  onToggleWishlist,
  onNotifyMe,
}: SellerStoreViewProps) {
  const [vendor, setVendor] = useState<PublicVendorDTO | null>(null);
  const [products, setProducts] = useState<ProductDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<'featured' | 'price_asc' | 'price_desc'>('featured');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    apiFetch<{ vendor: PublicVendorDTO; products: ProductDTO[] }>(`/api/vendors/${encodeURIComponent(slug)}`)
      .then((res) => {
        if (!active) return;
        setVendor(res.vendor);
        setProducts(res.products);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Seller storefront not found.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  const sortedProducts = [...products].sort((a, b) => {
    if (sortBy === 'price_asc') return (a.salePrice ?? a.regularPrice) - (b.salePrice ?? b.regularPrice);
    if (sortBy === 'price_desc') return (b.salePrice ?? b.regularPrice) - (a.salePrice ?? a.regularPrice);
    return Number(Boolean(b.isSponsored)) - Number(Boolean(a.isSponsored));
  });

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-6">
        <div className="h-44 rounded-2xl bg-slate-100 dark:bg-[#0D2B1B] animate-pulse" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-5">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-64 sm:h-72 rounded-xl bg-slate-100 dark:bg-[#0D2B1B] animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !vendor) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-4">
        <p className="text-base font-semibold text-red-600 dark:text-red-400">
          {error || 'Seller shop not found.'}
        </p>
        <button
          type="button"
          onClick={() => onNavigate({ view: 'sellers' })}
          className="px-5 py-2.5 rounded-lg bg-[#16A34A] text-white text-sm font-semibold"
        >
          Browse Verified Sellers
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
        <button
          type="button"
          onClick={() => onNavigate({ view: 'sellers' })}
          className="inline-flex items-center gap-1 hover:text-[#16A34A] dark:hover:text-[#22C55E]"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          {lang === 'bn' ? 'সকল ভেরিফায়েড সেলার' : 'All Verified Sellers'}
        </button>
        <span>/</span>
        <span className="text-slate-800 dark:text-slate-200 font-medium">{vendor.shopName}</span>
      </div>

      {/* Public Storefront Header — Strictly Masked: NO phone, email, address, NID, or Telegram */}
      <section className="rounded-2xl bg-[#05190E] border border-[#1A3E2A] p-6 sm:p-8 text-white">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex items-start gap-4 min-w-0">
            <div className="w-16 h-16 rounded-2xl bg-[#163E28] border border-[#245339] text-[#22C55E] flex items-center justify-center shrink-0 overflow-hidden">
              {vendor.logoUrl ? (
                <img src={vendor.logoUrl} alt={vendor.shopName} className="w-full h-full object-cover" />
              ) : (
                <Store className="w-8 h-8" />
              )}
            </div>
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display font-bold text-2xl sm:text-3xl text-white">
                  {vendor.shopName}
                </h1>
                {vendor.isVerified && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#16A34A]/25 border border-[#22C55E]/40 text-[#22C55E] text-xs font-semibold">
                    <BadgeCheck className="w-3.5 h-3.5" />
                    {lang === 'bn' ? 'ভেরিফায়েড সেলার' : 'Verified Seller'}
                  </span>
                )}
              </div>

              {vendor.bannerNote && (
                <p className="text-sm text-emerald-100/80 max-w-2xl leading-relaxed">
                  {vendor.bannerNote}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-xs text-emerald-100/85">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#22C55E]" />
                  {vendor.cityArea || 'Dhaka'}
                </span>
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                  {(vendor.rating / 10).toFixed(1)} {lang === 'bn' ? 'রেটিং' : 'Rating'}
                </span>
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <ShoppingBag className="w-3.5 h-3.5 text-[#22C55E]" />
                  {(vendor.totalSold ?? 0).toLocaleString()} {lang === 'bn' ? 'বিক্রিত' : 'Sold'}
                </span>
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <Package className="w-3.5 h-3.5 text-[#22C55E]" />
                  {vendor.productCount} {lang === 'bn' ? 'টি পণ্য' : 'Products'}
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 shrink-0 lg:max-w-sm w-full">
            <div className="rounded-xl bg-[#0D2B1B] border border-[#1E4630] p-3.5 text-xs space-y-1">
              <div className="flex items-center gap-1.5 font-semibold text-[#22C55E]">
                <Truck className="w-4 h-4" />
                <span>{lang === 'bn' ? 'ডেলিভারি অফার' : 'Free Delivery Rule'}</span>
              </div>
              <p className="text-emerald-100/80 tabular-nums">
                Free ≥ ৳{vendor.freeDeliveryMinOrder.toLocaleString()}
              </p>
              <p className="text-[11px] text-emerald-200/60 tabular-nums">
                Dhaka ৳{vendor.insideDhakaFee} · Outside ৳{vendor.outsideDhakaFee}
              </p>
            </div>
            <div className="rounded-xl bg-[#0D2B1B] border border-[#1E4630] p-3.5 text-xs space-y-1">
              <div className="flex items-center gap-1.5 font-semibold text-[#22C55E]">
                <ShieldCheck className="w-4 h-4" />
                <span>{lang === 'bn' ? 'ক্রেতা সুরক্ষা' : 'Buyer Protection'}</span>
              </div>
              <p className="text-emerald-100/80">
                {lang === 'bn' ? 'অর্ডার ডেলিভারির পর পেমেন্ট রিলিজ' : 'Escrow payout after delivery'}
              </p>
              <p className="text-[11px] text-emerald-200/60">
                {lang === 'bn' ? 'সব যোগাযোগ প্ল্যাটফর্মের মাধ্যমে' : 'Protected Q&A on platform'}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Catalog Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-[#1A3E2A] pb-3">
        <h2 className="font-display font-bold text-xl text-slate-900 dark:text-white">
          {lang === 'bn' ? 'শপের সকল পণ্য' : 'Shop Products'} ({sortedProducts.length})
        </h2>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
          aria-label="Sort shop products"
          className="h-9 px-3 rounded-lg text-[13px] bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] text-slate-800 dark:text-slate-100"
        >
          <option value="featured">Featured First</option>
          <option value="price_asc">Price: Low to High</option>
          <option value="price_desc">Price: High to Low</option>
        </select>
      </div>

      {sortedProducts.length === 0 ? (
        <div className="py-16 text-center rounded-2xl bg-slate-50 dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] text-sm text-slate-500">
          This seller has no published products right now.
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-5">
          {sortedProducts.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              lang={lang}
              isWished={wishlistIds.includes(product.id)}
              onOpenProduct={(pSlug) => onNavigate({ view: 'product', slug: pSlug })}
              onOpenSeller={(sSlug) => onNavigate({ view: 'seller', slug: sSlug })}
              onAddToCart={onAddToCart}
              onBuyNow={onBuyNow}
              onToggleWishlist={onToggleWishlist}
              onNotifyMe={onNotifyMe}
            />
          ))}
        </div>
      )}
    </div>
  );
}
