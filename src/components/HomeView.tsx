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
  const AUTOPLAY_MS = 5500;
  const [slideIdx, setSlideIdx] = useState(0);
  const [isHeroPaused, setIsHeroPaused] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const activeBanners = banners.filter((b) => b.isActive);
  const safeSlideIdx = activeBanners.length > 0 ? slideIdx % activeBanners.length : 0;
  const bannerImageKey = activeBanners.map((b) => b.imageUrl).join('|');

  // Preload all hero banner images so transitions never flash or shift layout
  useEffect(() => {
    for (const b of activeBanners) {
      if (!b.imageUrl) continue;
      const img = new Image();
      img.src = b.imageUrl;
    }
  }, [bannerImageKey]);

  const goToSlide = (nextIndex: number) => {
    if (activeBanners.length === 0) return;
    setSlideIdx((nextIndex + activeBanners.length) % activeBanners.length);
    setProgressPct(0);
  };

  // Synchronized 5.5s auto-play & progress bar that pauses smoothly on mouse hover
  useEffect(() => {
    if (activeBanners.length <= 1 || isHeroPaused) return;
    const stepMs = 50;
    const increment = (stepMs / AUTOPLAY_MS) * 100;
    const timer = setInterval(() => {
      setProgressPct((prev) => {
        if (prev + increment >= 100) {
          setSlideIdx((idx) => (idx + 1) % activeBanners.length);
          return 0;
        }
        return prev + increment;
      });
    }, stepMs);
    return () => clearInterval(timer);
  }, [activeBanners.length, isHeroPaused, safeSlideIdx]);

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
  const daysLeft = Math.floor(remainingSec / 86400);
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

  const getBadgeTone = (badgeType?: BannerDTO['badgeType']) => {
    switch (badgeType) {
      case 'sponsored':
        return 'bg-amber-500/15 text-amber-300 border-amber-400/30';
      case 'seasonal':
        return 'bg-[#22C55E]/15 text-[#4ADE80] border-[#22C55E]/35';
      case 'vendor':
        return 'bg-emerald-400/15 text-emerald-200 border-emerald-400/30';
      default:
        return 'bg-[#16A34A]/20 text-[#22C55E] border-[#16A34A]/40';
    }
  };

  return (
    <div className="space-y-12 pb-16">
      {/* Deep Forest Green Hero Carousel — zero-CLS locked height + GPU crossfade */}
      {activeBanners.length > 0 && (
        <section
          aria-label="Featured Campaigns"
          onMouseEnter={() => setIsHeroPaused(true)}
          onMouseLeave={() => setIsHeroPaused(false)}
          className="bg-[#05190E] text-white border-b border-[#163E28] overflow-hidden"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-5 pb-4 md:pt-8 md:pb-5 h-[535px] sm:h-[555px] md:h-[465px] lg:h-[505px] flex flex-col justify-between">
            {/* Fixed stage prevents ANY height jump/shake across all 5 slides */}
            <div className="relative flex-1 min-h-0 overflow-hidden">
              {activeBanners.map((banner, idx) => {
                const isActive = idx === safeSlideIdx;
                const TitleTag = isActive ? 'h1' : 'h2';
                const kickerText = lang === 'bn' ? banner.kickerBn || banner.kickerEn : banner.kickerEn;
                const noteText = lang === 'bn' ? banner.discountNoteBn || banner.discountNoteEn : banner.discountNoteEn;
                return (
                  <div
                    key={banner.id}
                    aria-hidden={!isActive}
                    className={`absolute inset-0 grid grid-cols-1 md:grid-cols-12 gap-4 md:gap-6 lg:gap-8 items-center transition-[opacity,transform] duration-500 ease-out will-change-[opacity,transform] ${
                      isActive
                        ? 'opacity-100 translate-y-0 scale-100 pointer-events-auto z-10'
                        : 'opacity-0 translate-y-1.5 scale-[0.99] pointer-events-none z-0'
                    }`}
                  >
                    {/* Left Copy Zone — clamped lines keep vertical rhythm mathematically fixed */}
                    <div className="md:col-span-6 flex flex-col justify-center gap-3 sm:gap-3.5 lg:gap-4 pr-0 lg:pr-4">
                      <div className="flex flex-wrap items-center gap-2 min-h-[26px]">
                        {kickerText && (
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold tracking-wide ${getBadgeTone(
                              banner.badgeType,
                            )}`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                banner.badgeType === 'sponsored' ? 'bg-amber-300' : 'bg-[#22C55E]'
                              }`}
                            />
                            {kickerText}
                          </span>
                        )}
                        {noteText && (
                          <span className="text-[12px] font-medium text-emerald-100/85">
                            {noteText}
                          </span>
                        )}
                      </div>

                      <TitleTag
                        className="font-display font-bold tracking-tight text-white leading-[1.12] max-w-xl line-clamp-2 sm:line-clamp-3"
                        style={{ fontSize: 'clamp(1.45rem, 3.1vw, 2.85rem)', textWrap: 'balance' }}
                      >
                        {lang === 'bn' ? banner.titleBn || banner.titleEn : banner.titleEn}
                      </TitleTag>

                      <p className="text-[13px] sm:text-[14px] lg:text-[15px] leading-relaxed text-emerald-100/80 max-w-lg line-clamp-2 sm:line-clamp-3">
                        {lang === 'bn' ? banner.subtitleBn || banner.subtitleEn : banner.subtitleEn}
                      </p>

                      <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 pt-1">
                        <button
                          type="button"
                          tabIndex={isActive ? 0 : -1}
                          onClick={() => handleBannerTarget(banner.ctaTarget)}
                          className="inline-flex items-center gap-2 px-4 sm:px-5 py-2.5 rounded-lg bg-[#22C55E] hover:bg-[#16A34A] text-[#05190E] font-semibold text-xs sm:text-sm transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22C55E]"
                        >
                          {lang === 'bn' ? banner.ctaLabelBn || banner.ctaLabelEn : banner.ctaLabelEn}
                          <ArrowRight className="w-4 h-4" />
                        </button>
                        {(banner.secondaryCtaLabelEn || banner.secondaryCtaLabelBn) && (
                          <button
                            type="button"
                            tabIndex={isActive ? 0 : -1}
                            onClick={() => handleBannerTarget(banner.secondaryCtaTarget)}
                            className="inline-flex items-center px-4 sm:px-5 py-2.5 rounded-lg border border-emerald-500/40 hover:border-[#22C55E] text-white font-medium text-xs sm:text-sm transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22C55E]"
                          >
                            {lang === 'bn'
                              ? banner.secondaryCtaLabelBn || banner.secondaryCtaLabelEn
                              : banner.secondaryCtaLabelEn}
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Right Showcase Visual — strict 16:9 fixed aspect ratio across all viewports */}
                    <div className="md:col-span-6 w-full flex items-center justify-center">
                      <div className="relative w-full aspect-[16/9] max-h-[205px] sm:max-h-[245px] md:max-h-none rounded-2xl overflow-hidden bg-[#0D2B1B] border border-[#1A3E2A] shadow-[0_20px_50px_-20px_rgba(0,0,0,0.65)]">
                        <img
                          src={banner.imageUrl}
                          alt={banner.titleEn}
                          loading="eager"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className="absolute inset-0 w-full h-full object-cover object-center will-change-transform"
                        />
                        <div className="absolute inset-0 bg-gradient-to-tr from-[#05190E]/35 via-transparent to-[#22C55E]/10 pointer-events-none" />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Pinned Fixed-Height Bottom Slider Control & Progress Row */}
            {activeBanners.length > 1 && (
              <div className="shrink-0 mt-3 pt-2.5 border-t border-[#163E28] relative h-12 flex items-center justify-between gap-4">
                {/* Synchronized live auto-play progress bar */}
                <div className="absolute left-0 right-0 -top-[2px] h-[2px] bg-[#163E28] overflow-hidden">
                  <div
                    className="h-full bg-[#22C55E] transition-[width] duration-75 ease-linear will-change-[width]"
                    style={{ width: `${Math.min(100, Math.max(0, progressPct))}%` }}
                  />
                </div>

                <div className="flex items-center gap-2 min-w-0" role="tablist" aria-label="Hero slides">
                  {activeBanners.map((b, i) => (
                    <button
                      key={b.id}
                      type="button"
                      role="tab"
                      aria-selected={safeSlideIdx === i}
                      aria-label={`Show slide ${i + 1}: ${b.titleEn}`}
                      onClick={() => goToSlide(i)}
                      className={`h-2 rounded-full transition-[width,background-color] duration-300 shrink-0 ${
                        safeSlideIdx === i
                          ? 'w-7 bg-[#22C55E]'
                          : 'w-2 bg-emerald-800 hover:bg-emerald-600'
                      }`}
                    />
                  ))}
                  <span className="ml-2 text-[11px] font-mono tabular-nums text-emerald-200/80 whitespace-nowrap">
                    {String(safeSlideIdx + 1).padStart(2, '0')} / {String(activeBanners.length).padStart(2, '0')}
                  </span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => goToSlide(safeSlideIdx - 1)}
                    aria-label="Previous slide"
                    className="w-9 h-9 rounded-lg border border-[#1A3E2A] bg-[#0D2B1B] hover:border-[#22C55E] text-white flex items-center justify-center transition-colors focus-visible:outline-2 focus-visible:outline-[#22C55E]"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => goToSlide(safeSlideIdx + 1)}
                    aria-label="Next slide"
                    className="w-9 h-9 rounded-lg border border-[#1A3E2A] bg-[#0D2B1B] hover:border-[#22C55E] text-white flex items-center justify-center transition-colors focus-visible:outline-2 focus-visible:outline-[#22C55E]"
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
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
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
                  <span>{daysLeft > 0 ? `${daysLeft}d ` : ''}{hoursLeft}:{minsLeft}:{secsLeft}</span>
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
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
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
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-5">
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

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-5">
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
