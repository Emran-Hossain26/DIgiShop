import { useEffect, useState } from 'react';
import {
  ArrowRight,
  BadgePercent,
  Banknote,
  BatteryCharging,
  Cable,
  Camera,
  Car,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  Headphones,
  KeyRound,
  Laptop,
  Monitor,
  Package,
  Plug,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Watch,
  Zap,
} from 'lucide-react';
import { dict } from '../shared/i18n.ts';
import type {
  ActiveRoute,
  BannerDTO,
  BrandDTO,
  CategoryDTO,
  Language,
  ProductDTO,
  SponsoredSlotDTO,
  TrustBadgeItem,
} from '../shared/types.ts';
import { ProductCard } from './ProductCard.tsx';

function CategoryIcon({ name, className }: { name: string; className?: string }) {
  switch (name) {
    case 'Camera':
      return <Camera className={className} />;
    case 'Car':
      return <Car className={className} />;
    case 'Zap':
      return <Zap className={className} />;
    case 'BatteryCharging':
      return <BatteryCharging className={className} />;
    case 'Headphones':
      return <Headphones className={className} />;
    case 'Cable':
      return <Cable className={className} />;
    case 'Plug':
      return <Plug className={className} />;
    case 'Smartphone':
      return <Smartphone className={className} />;
    case 'Watch':
      return <Watch className={className} />;
    case 'Monitor':
      return <Monitor className={className} />;
    case 'Laptop':
      return <Laptop className={className} />;
    case 'KeyRound':
      return <KeyRound className={className} />;
    case 'Sparkles':
      return <Sparkles className={className} />;
    case 'ShieldCheck':
      return <ShieldCheck className={className} />;
    case 'Banknote':
      return <Banknote className={className} />;
    case 'BadgePercent':
      return <BadgePercent className={className} />;
    default:
      return <Package className={className} />;
  }
}

interface HomeViewProps {
  lang: Language;
  banners: BannerDTO[];
  trustBadges: TrustBadgeItem[];
  categories: CategoryDTO[];
  brands: BrandDTO[];
  products: ProductDTO[];
  sponsoredSlots?: SponsoredSlotDTO[];
  wishlistIds: number[];
  onNavigate: (route: ActiveRoute) => void;
  onAddToCart: (product: ProductDTO) => void;
  onBuyNow: (product: ProductDTO) => void;
  onToggleWishlist: (productId: number) => void;
  onNotifyMe: (product: ProductDTO) => void;
}

export function HomeView({
  lang,
  banners,
  trustBadges,
  categories,
  brands,
  products,
  sponsoredSlots = [],
  wishlistIds,
  onNavigate,
  onAddToCart,
  onBuyNow,
  onToggleWishlist,
  onNotifyMe,
}: HomeViewProps) {
  const t = dict[lang];
  const [slideIdx, setSlideIdx] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const activeBanners = banners.filter((b) => b.isActive);
  const currentBanner = activeBanners[slideIdx % Math.max(1, activeBanners.length)];

  useEffect(() => {
    if (activeBanners.length <= 1) return;
    const timer = setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % activeBanners.length);
    }, 6500);
    return () => clearInterval(timer);
  }, [activeBanners.length]);

  useEffect(() => {
    const tick = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);

  const recordBoostView = (slotId?: number | null) => {
    if (!slotId) return;
    fetch(`/api/boosts/${slotId}/view`, { method: 'POST' }).catch(() => {});
  };

  const rootCategories = categories.filter((c) => c.parentId === null && c.isActive);
  const homeShowcaseCategories = rootCategories.filter((c) => c.showOnHome);
  const visibleBadges = trustBadges.filter((b) => b.enabled).slice(0, 4);

  // Flash Sale / Hot Deals: active flash_sale sponsored products + >=15% OFF In Stock organic items
  const flashBoostSlots = sponsoredSlots.filter((s) => s.zone === 'flash_sale' && s.status === 'active');
  const flashBoostIds = new Set(flashBoostSlots.map((s) => s.productId));
  const flashDeals = [
    ...products.filter((p) => flashBoostIds.has(p.id) && p.isActive && p.stockQty > 0),
    ...products.filter((p) => {
      if (flashBoostIds.has(p.id) || !p.isActive || p.stockQty <= 0) return false;
      if (p.salePrice === null || p.salePrice >= p.regularPrice) return false;
      return ((p.regularPrice - p.salePrice) / p.regularPrice) * 100 >= 15;
    }),
  ].slice(0, 4);

  // Countdown to end of current day or nearest flash sale endDate
  const endOfDay = new Date(nowMs);
  endOfDay.setHours(23, 59, 59, 999);
  const nearestEnd = flashBoostSlots[0]?.endDate ? new Date(flashBoostSlots[0].endDate).getTime() : endOfDay.getTime();
  const remainingSec = Math.max(0, Math.floor((Math.max(nearestEnd, nowMs) - nowMs) / 1000));
  const hoursLeft = String(Math.floor((remainingSec % 86400) / 3600)).padStart(2, '0');
  const minsLeft = String(Math.floor((remainingSec % 3600) / 60)).padStart(2, '0');
  const secsLeft = String(remainingSec % 60).padStart(2, '0');

  // Featured / Sponsored Row (1–2 boosted mixed alongside organic)
  const featuredBoosts = sponsoredSlots.filter((s) => s.zone === 'featured_product' && s.status === 'active').slice(0, 2);
  const featuredBoostIds = new Set(featuredBoosts.map((s) => s.productId));
  const featuredMix = [
    ...products.filter((p) => featuredBoostIds.has(p.id) && p.isActive),
    ...products.filter((p) => !featuredBoostIds.has(p.id) && p.isActive && p.isFeatured),
  ].slice(0, 4);

  const spotlightSlot = sponsoredSlots.find((s) => s.zone === 'category_spotlight' && s.status === 'active') ?? null;

  const handleBannerTarget = (target: string) => {
    if (!target || target === 'all') {
      onNavigate({ view: 'catalog' });
    } else if (target === 'deals') {
      onNavigate({ view: 'catalog', categorySlug: 'deals' });
    } else if (target.startsWith('product:')) {
      onNavigate({ view: 'product', slug: target.replace('product:', '') });
    } else if (target.startsWith('seller:')) {
      onNavigate({ view: 'seller', slug: target.replace('seller:', '') });
    } else {
      onNavigate({ view: 'catalog', categorySlug: target });
    }
  };

  return (
    <div className="space-y-12 pb-16">
      {/* Deep Forest Green Hero Carousel — controls safely anchored outside text/badges */}
      {currentBanner && (
        <section className="bg-[#05190E] text-white border-b border-[#163E28]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-8 pb-6 md:py-12">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch min-h-[340px] md:min-h-[390px]">
              {/* Left Copy Zone — completely free of overlapping arrows */}
              <div className="lg:col-span-6 flex flex-col justify-center gap-5 pr-0 lg:pr-6">
                {(currentBanner.kickerEn || currentBanner.discountNoteEn) && (
                  <div className="flex flex-wrap items-center gap-2 text-[12px] font-medium text-[#22C55E]">
                    <span>{lang === 'bn' ? currentBanner.kickerBn : currentBanner.kickerEn}</span>
                    {currentBanner.discountNoteEn && (
                      <>
                        <span aria-hidden="true" className="text-emerald-700">·</span>
                        <span className="text-emerald-100/90">
                          {lang === 'bn' ? currentBanner.discountNoteBn : currentBanner.discountNoteEn}
                        </span>
                      </>
                    )}
                  </div>
                )}

                <h1
                  className="font-display font-bold tracking-tight text-white leading-[1.12] max-w-xl"
                  style={{ fontSize: 'clamp(1.9rem, 3.6vw, 3.1rem)', textWrap: 'balance' }}
                >
                  {lang === 'bn' ? currentBanner.titleBn : currentBanner.titleEn}
                </h1>

                <p className="text-[15px] leading-relaxed text-emerald-100/80 max-w-lg">
                  {lang === 'bn' ? currentBanner.subtitleBn : currentBanner.subtitleEn}
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => handleBannerTarget(currentBanner.ctaTarget)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#22C55E] hover:bg-[#16A34A] text-[#05190E] font-semibold text-sm transition-colors whitespace-nowrap shrink-0"
                  >
                    {lang === 'bn' ? currentBanner.ctaLabelBn : currentBanner.ctaLabelEn}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleBannerTarget(currentBanner.secondaryCtaTarget)}
                    className="inline-flex items-center px-5 py-2.5 rounded-lg border border-emerald-500/40 hover:border-[#22C55E] text-white font-medium text-sm transition-colors whitespace-nowrap shrink-0"
                  >
                    {lang === 'bn' ? currentBanner.secondaryCtaLabelBn : currentBanner.secondaryCtaLabelEn}
                  </button>
                </div>
              </div>

              {/* Right Visual Frame */}
              <div className="lg:col-span-6 relative rounded-2xl overflow-hidden bg-[#0D2B1B] border border-[#1A3E2A] min-h-[220px] sm:min-h-[290px]">
                <img
                  src={currentBanner.imageUrl}
                  alt={currentBanner.titleEn}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-right"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-[#05190E]/45 via-transparent to-transparent pointer-events-none" />
              </div>
            </div>

            {/* Dedicated Hero Slider Navigation Strip (ZERO overlap with headline or CTA) */}
            {activeBanners.length > 1 && (
              <div className="mt-6 flex items-center justify-between border-t border-[#163E28] pt-4">
                <div className="flex items-center gap-2" role="tablist" aria-label="Hero slides">
                  {activeBanners.map((b, i) => (
                    <button
                      key={b.id}
                      type="button"
                      role="tab"
                      aria-selected={slideIdx === i}
                      aria-label={`Show slide ${i + 1}`}
                      onClick={() => setSlideIdx(i)}
                      className={`h-2 rounded-full transition-all ${
                        slideIdx === i
                          ? 'w-7 bg-[#22C55E]'
                          : 'w-2 bg-emerald-800 hover:bg-emerald-600'
                      }`}
                    />
                  ))}
                  <span className="ml-2 text-[11px] font-mono tabular-nums text-emerald-200/70">
                    0{slideIdx + 1} / 0{activeBanners.length}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setSlideIdx((prev) => (prev - 1 + activeBanners.length) % activeBanners.length)
                    }
                    aria-label="Previous slide"
                    className="w-9 h-9 rounded-lg border border-[#1A3E2A] bg-[#0D2B1B] hover:border-[#22C55E] text-white flex items-center justify-center transition-colors"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSlideIdx((prev) => (prev + 1) % activeBanners.length)}
                    aria-label="Next slide"
                    className="w-9 h-9 rounded-lg border border-[#1A3E2A] bg-[#0D2B1B] hover:border-[#22C55E] text-white flex items-center justify-center transition-colors"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* 4 Trust Badges Strip */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 -mt-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {visibleBadges.map((badge) => (
            <div
              key={badge.id}
              className="flex items-start gap-3.5 p-4 rounded-xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A]"
            >
              <div className="w-10 h-10 rounded-lg bg-[#DCFCE7] dark:bg-[#16A34A]/20 text-[#16A34A] dark:text-[#22C55E] flex items-center justify-center shrink-0">
                <CategoryIcon name={badge.icon} className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="font-display font-semibold text-[14px] text-slate-900 dark:text-white leading-tight">
                  {lang === 'bn' ? badge.titleBn : badge.titleEn}
                </h2>
                <p className="text-[12px] text-slate-500 dark:text-slate-400 mt-1 leading-snug">
                  {lang === 'bn' ? badge.subtitleBn : badge.subtitleEn}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Scrollable Popular Categories Row */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="flex items-center justify-between mb-5">
          <h2 className="font-display font-bold text-xl text-slate-900 dark:text-white">
            {t.popularCategories}
          </h2>
          <button
            type="button"
            onClick={() => onNavigate({ view: 'catalog' })}
            className="text-sm font-semibold text-[#16A34A] dark:text-[#22C55E] hover:underline underline-offset-4 inline-flex items-center gap-1"
          >
            {t.seeAll}
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex gap-3 overflow-x-auto no-scrollbar pb-2">
          {rootCategories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => onNavigate({ view: 'catalog', categorySlug: cat.slug })}
              className="group min-w-[138px] max-w-[160px] flex-1 flex flex-col items-center text-center gap-2.5 p-4 rounded-xl bg-slate-50 dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] hover:border-[#16A34A] dark:hover:border-[#22C55E] transition-colors shrink-0"
            >
              <span className="w-11 h-11 rounded-full bg-white dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] text-[#16A34A] dark:text-[#22C55E] flex items-center justify-center group-hover:bg-[#DCFCE7] dark:group-hover:bg-[#16A34A]/20 transition-colors">
                <CategoryIcon name={cat.iconName} className="w-5 h-5" />
              </span>
              <span className="text-[13px] font-semibold text-slate-800 dark:text-slate-100 leading-snug text-wrap">
                {lang === 'bn' ? cat.nameBn : cat.nameEn}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Flash Sale / Hot Deals Countdown Row */}
      {flashDeals.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="rounded-2xl bg-[#05190E] border border-[#1A3E2A] p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-xl bg-amber-400/20 text-amber-400 flex items-center justify-center shrink-0">
                  <Flame className="w-5 h-5" />
                </span>
                <div>
                  <h2 className="font-display font-bold text-xl text-white">
                    {lang === 'bn' ? 'ফ্ল্যাশ সেল ও হট ডিলস' : 'Flash Sale & Hot Deals'}
                  </h2>
                  <p className="text-xs text-emerald-100/75">
                    {lang === 'bn' ? 'ন্যূনতম ১৫% ছাড় ও স্টকে থাকা পণ্য' : 'In-stock picks with 15%+ instant savings'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0D2B1B] border border-[#245339] text-xs font-mono font-bold tabular-nums text-[#22C55E]">
                  <Clock className="w-3.5 h-3.5" />
                  <span>{hoursLeft}:{minsLeft}:{secsLeft}</span>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'catalog', categorySlug: 'deals' })}
                  className="text-xs font-semibold text-[#22C55E] hover:underline underline-offset-4 inline-flex items-center gap-1"
                >
                  {t.seeAll} <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {flashDeals.map((product) => (
                <ProductCard
                  key={`flash-${product.id}`}
                  product={product}
                  lang={lang}
                  isWished={wishlistIds.includes(product.id)}
                  onOpenProduct={(slug) => {
                    recordBoostView(product.sponsoredSlotId);
                    onNavigate({ view: 'product', slug });
                  }}
                  onOpenSeller={(slug) => onNavigate({ view: 'seller', slug })}
                  onAddToCart={onAddToCart}
                  onBuyNow={onBuyNow}
                  onToggleWishlist={onToggleWishlist}
                  onNotifyMe={onNotifyMe}
                />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Featured & Sponsored Marketplace Picks */}
      {featuredMix.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="flex items-end justify-between gap-4 border-b border-slate-200 dark:border-[#1A3E2A] pb-3 mb-6">
            <div>
              <h2 className="font-display font-bold text-xl sm:text-2xl text-slate-900 dark:text-white flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-[#16A34A] dark:text-[#22C55E]" />
                {lang === 'bn' ? 'ফিচার্ড ও স্পন্সরড পছন্দ' : 'Featured & Sponsored Picks'}
              </h2>
              <p className="text-[13px] text-slate-500 dark:text-slate-400 mt-0.5">
                {lang === 'bn' ? 'শীর্ষ বিক্রেতাদের নির্বাচিত গ্যাজেটসমূহ' : 'Curated best-sellers paired with verified partner boosts'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate({ view: 'catalog' })}
              className="inline-flex items-center gap-1 text-sm font-semibold text-[#16A34A] dark:text-[#22C55E] hover:underline whitespace-nowrap shrink-0"
            >
              {t.seeAll} <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {featuredMix.map((product) => (
              <ProductCard
                key={`feat-${product.id}`}
                product={product}
                lang={lang}
                isWished={wishlistIds.includes(product.id)}
                onOpenProduct={(slug) => {
                  recordBoostView(product.sponsoredSlotId);
                  onNavigate({ view: 'product', slug });
                }}
                onOpenSeller={(slug) => onNavigate({ view: 'seller', slug })}
                onAddToCart={onAddToCart}
                onBuyNow={onBuyNow}
                onToggleWishlist={onToggleWishlist}
                onNotifyMe={onNotifyMe}
              />
            ))}
          </div>
        </section>
      )}

      {/* Pinned Category / Brand Spotlight Banner */}
      {spotlightSlot && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="rounded-2xl bg-gradient-to-r from-[#05190E] to-[#0D2B1B] border border-[#1E4630] p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6 text-white">
            <div className="space-y-2 max-w-2xl">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-400">
                <Sparkles className="w-3.5 h-3.5" />
                Category Spotlight · {spotlightSlot.categoryNameEn || 'Trending'}
              </span>
              <h2 className="font-display font-bold text-2xl text-white">
                {spotlightSlot.bannerTitle || spotlightSlot.productNameEn}
              </h2>
              <p className="text-sm text-emerald-100/80">
                {spotlightSlot.bannerSubtitle || `From verified seller ${spotlightSlot.vendorShopName}`}
              </p>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              {spotlightSlot.productSlug && (
                <button
                  type="button"
                  onClick={() => {
                    recordBoostView(spotlightSlot.id);
                    onNavigate({ view: 'product', slug: spotlightSlot.productSlug! });
                  }}
                  className="px-5 py-2.5 rounded-lg bg-[#22C55E] text-[#05190E] font-semibold text-sm hover:bg-[#16A34A] hover:text-white transition-colors"
                >
                  View Product
                </button>
              )}
              {spotlightSlot.vendorSlug && (
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'seller', slug: spotlightSlot.vendorSlug! })}
                  className="px-5 py-2.5 rounded-lg border border-emerald-500/40 text-white font-medium text-sm hover:border-[#22C55E]"
                >
                  Visit {spotlightSlot.vendorShopName}
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Dynamic CMS-Controlled Category Showcase Sections */}
      {homeShowcaseCategories.map((cat) => {
        const catProducts = products
          .filter(
            (p) =>
              p.isActive &&
              (p.categoryId === cat.id ||
                p.parentCategorySlug === cat.slug ||
                p.categorySlug === cat.slug),
          )
          .slice(0, 4);
        if (catProducts.length === 0) return null;

        return (
          <section key={cat.id} className="max-w-7xl mx-auto px-4 sm:px-6">
            <div className="flex items-end justify-between gap-4 border-b border-slate-200 dark:border-[#1A3E2A] pb-3 mb-6">
              <div>
                <h2 className="font-display font-bold text-xl sm:text-2xl text-slate-900 dark:text-white">
                  {lang === 'bn' ? cat.nameBn : cat.nameEn}
                </h2>
                <p className="text-[13px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {lang === 'bn' ? cat.descriptionBn : cat.descriptionEn}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate({ view: 'catalog', categorySlug: cat.slug })}
                className="inline-flex items-center gap-1 text-sm font-semibold text-[#16A34A] dark:text-[#22C55E] hover:underline underline-offset-4 whitespace-nowrap shrink-0"
              >
                {t.seeAll}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {catProducts.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  lang={lang}
                  isWished={wishlistIds.includes(product.id)}
                  onOpenProduct={(slug) => {
                    recordBoostView(product.sponsoredSlotId);
                    onNavigate({ view: 'product', slug });
                  }}
                  onOpenSeller={(slug) => onNavigate({ view: 'seller', slug })}
                  onAddToCart={onAddToCart}
                  onBuyNow={onBuyNow}
                  onToggleWishlist={onToggleWishlist}
                  onNotifyMe={onNotifyMe}
                />
              ))}
            </div>
          </section>
        );
      })}

      {/* Featured Brand Strip */}
      {brands.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="rounded-2xl bg-slate-50 dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] p-6 sm:p-8">
            <div className="flex items-center justify-between mb-5">
              <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                {lang === 'bn' ? 'অফিসিয়াল ব্র্যান্ডসমূহ' : 'Authorized Brands'}
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'bn' ? '১০০% আসল পণ্য' : '100% genuine imports'}
              </span>
            </div>
            <div className="flex flex-wrap gap-2.5">
              {brands.map((brand) => (
                <button
                  key={brand.id}
                  type="button"
                  onClick={() => onNavigate({ view: 'catalog', brandSlug: brand.slug })}
                  className="px-4 py-2 rounded-lg bg-white dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] hover:border-[#16A34A] dark:hover:border-[#22C55E] text-[13px] font-display font-semibold text-slate-800 dark:text-slate-100 transition-colors"
                >
                  {brand.name}
                </button>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
