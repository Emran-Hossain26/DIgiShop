import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  Bell,
  Camera,
  Heart,
  Lock,
  MapPin,
  MessageSquare,
  Minus,
  Plus,
  Send,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Star,
  Store,
  Truck,
  ZoomIn,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { dict, formatBDT } from '../shared/i18n.ts';
import type {
  ActiveRoute,
  Language,
  ProductDTO,
  ProductQuestionDTO,
  ProductReviewDTO,
  ProductVariantDTO,
  PromoSettings,
  UserDTO,
} from '../shared/types.ts';
import { ProductCard } from './ProductCard.tsx';
import { ProductVisual } from './ProductVisual.tsx';

interface ProductDetailViewProps {
  product: ProductDTO;
  related: ProductDTO[];
  lang: Language;
  promo: PromoSettings;
  user?: UserDTO | null;
  isWished: boolean;
  wishlistIds: number[];
  onNavigate: (route: ActiveRoute) => void;
  onOpenAuth?: () => void;
  onAddToCart: (product: ProductDTO, variant: ProductVariantDTO | null, qty: number) => void;
  onBuyNow: (product: ProductDTO, variant: ProductVariantDTO | null, qty: number) => void;
  onToggleWishlist: (productId: number) => void;
  onNotifyMe: (product: ProductDTO) => void;
  onRatingLoaded?: (info: { avgRating: number; reviewCount: number }) => void;
}

export function ProductDetailView({
  product,
  related,
  lang,
  promo,
  user = null,
  isWished,
  wishlistIds,
  onNavigate,
  onOpenAuth,
  onAddToCart,
  onBuyNow,
  onToggleWishlist,
  onNotifyMe,
  onRatingLoaded,
}: ProductDetailViewProps) {
  const t = dict[lang];
  const [selectedVariant, setSelectedVariant] = useState<ProductVariantDTO | null>(
    product.variants[0] ?? null,
  );
  const [qty, setQty] = useState(1);
  const [activeImage, setActiveImage] = useState<string | null>(
    product.primaryImage ?? product.galleryImages[0] ?? null,
  );
  const [zoomed, setZoomed] = useState(false);
  const [questions, setQuestions] = useState<ProductQuestionDTO[]>([]);
  const [reviews, setReviews] = useState<ProductReviewDTO[]>([]);
  const [avgRating, setAvgRating] = useState(0);
  const [qText, setQText] = useState('');
  const [qSending, setQSending] = useState(false);
  const [qMsg, setQMsg] = useState<string | null>(null);
  const [qErr, setQErr] = useState<string | null>(null);

  const [revRating, setRevRating] = useState(5);
  const [revComment, setRevComment] = useState('');
  const [revPhotoUrl, setRevPhotoUrl] = useState('');
  const [revSending, setRevSending] = useState(false);
  const [revMsg, setRevMsg] = useState<string | null>(null);
  const [revErr, setRevErr] = useState<string | null>(null);

  const onRatingLoadedRef = useRef(onRatingLoaded);
  onRatingLoadedRef.current = onRatingLoaded;

  useEffect(() => {
    setSelectedVariant(product.variants[0] ?? null);
    setActiveImage(product.primaryImage ?? product.galleryImages[0] ?? null);
    setQty(1);
    setZoomed(false);
    setQMsg(null);
    setQErr(null);
    setRevMsg(null);
    setRevErr(null);
  }, [product.id]);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/products/${encodeURIComponent(product.slug)}/questions`)
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled) setQuestions(Array.isArray(d.questions) ? d.questions : []);
      })
      .catch(() => {
        if (!cancelled) setQuestions([]);
      });
    fetch(`/api/products/${encodeURIComponent(product.slug)}/reviews`)
      .then((r) => r.json())
      .then((d) => {
        if (cancelled) return;
        const list = Array.isArray(d.reviews) ? d.reviews : [];
        const avg = Number(d.avgRating || 0);
        setReviews(list);
        setAvgRating(avg);
        onRatingLoadedRef.current?.({ avgRating: avg, reviewCount: list.length });
      })
      .catch(() => {
        if (!cancelled) setReviews([]);
      });
    return () => {
      cancelled = true;
    };
  }, [product.slug]);

  const handleSubmitQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onOpenAuth?.();
      return;
    }
    if (!qText.trim()) return;
    setQSending(true);
    setQMsg(null);
    setQErr(null);
    try {
      const res = await apiFetch<{ question: ProductQuestionDTO }>(
        `/api/products/${product.id}/questions`,
        {
          method: 'POST',
          body: JSON.stringify({
            customerName: user.name,
            questionText: qText.trim(),
          }),
        },
      );
      setQuestions((prev) => [res.question, ...prev]);
      setQText('');
      setQMsg('Question sent to the seller! Replies appear publicly below.');
    } catch (err) {
      setQErr(err instanceof Error ? err.message : 'Unable to submit question.');
    } finally {
      setQSending(false);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onOpenAuth?.();
      return;
    }
    if (!revComment.trim()) return;
    setRevSending(true);
    setRevMsg(null);
    setRevErr(null);
    try {
      const res = await apiFetch<{ review: ProductReviewDTO }>(
        `/api/products/${encodeURIComponent(product.slug)}/reviews`,
        {
          method: 'POST',
          body: JSON.stringify({
            rating: revRating,
            comment: revComment.trim(),
            photoUrl: revPhotoUrl.trim(),
          }),
        },
      );
      const nextReviews = [res.review, ...reviews];
      setReviews(nextReviews);
      setAvgRating(
        Math.round((nextReviews.reduce((s, r) => s + r.rating, 0) / nextReviews.length) * 10) / 10,
      );
      setRevComment('');
      setRevPhotoUrl('');
      setRevMsg('Verified buyer review published!');
    } catch (err) {
      setRevErr(err instanceof Error ? err.message : 'Could not submit review.');
    } finally {
      setRevSending(false);
    }
  };

  const images = Array.from(
    new Set([product.primaryImage, ...product.galleryImages].filter(Boolean) as string[]),
  );

  const basePrice = product.salePrice ?? product.regularPrice;
  const activePrice = basePrice + (selectedVariant?.priceDelta ?? 0);
  const activeRegular = product.regularPrice + (selectedVariant?.priceDelta ?? 0);
  const activeStock = selectedVariant ? Math.min(product.stockQty, selectedVariant.stockQty) : product.stockQty;
  const isOutOfStock = activeStock <= 0;
  const isLowStock = !isOutOfStock && activeStock <= product.lowStockThreshold;
  const hasDiscount = activeRegular > activePrice;

  const title = lang === 'bn' ? product.nameBn || product.nameEn : product.nameEn;
  const description = lang === 'bn' ? product.descriptionBn || product.descriptionEn : product.descriptionEn;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-12">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
        <button
          type="button"
          onClick={() => onNavigate({ view: 'home' })}
          className="inline-flex items-center gap-1 hover:text-[#16A34A] dark:hover:text-[#22C55E]"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Home
        </button>
        <span>/</span>
        <button
          type="button"
          onClick={() => onNavigate({ view: 'catalog', categorySlug: product.categorySlug })}
          className="hover:text-[#16A34A] dark:hover:text-[#22C55E]"
        >
          {lang === 'bn' ? product.categoryNameBn : product.categoryNameEn}
        </button>
        <span>/</span>
        <span className="truncate text-slate-800 dark:text-slate-200">{title}</span>
      </div>

      {/* Main Split: Gallery Left + Contiguous Purchase Module Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
        {/* Left: Gallery with Zoom */}
        <div className="lg:col-span-6 space-y-3 lg:sticky lg:top-32">
          <div className="relative aspect-[4/3] rounded-2xl overflow-hidden bg-slate-100 dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A]">
            <div
              onClick={() => activeImage && setZoomed((z) => !z)}
              className={`w-full h-full transition-transform duration-300 ${
                activeImage ? 'cursor-zoom-in' : ''
              } ${zoomed ? 'scale-150 cursor-zoom-out' : 'scale-100'}`}
            >
              <ProductVisual
                src={activeImage}
                alt={`${product.nameEn} - ${product.brandName || 'Genuine'} - DigiShop`}
                svgKind={product.svgKind}
                loading="eager"
              />
            </div>
            {activeImage && (
              <button
                type="button"
                onClick={() => setZoomed((z) => !z)}
                aria-label="Toggle image zoom"
                className="absolute bottom-3 right-3 px-2.5 py-1.5 rounded-lg bg-[#05190E]/80 text-white text-xs font-medium inline-flex items-center gap-1"
              >
                <ZoomIn className="w-3.5 h-3.5" />
                {zoomed ? 'Reset' : 'Zoom'}
              </button>
            )}
          </div>

          {images.length > 1 && (
            <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar">
              {images.map((url) => (
                <button
                  key={url}
                  type="button"
                  onClick={() => {
                    setActiveImage(url);
                    setZoomed(false);
                  }}
                  className={`w-20 h-16 rounded-lg overflow-hidden border shrink-0 transition-colors ${
                    activeImage === url
                      ? 'border-[#16A34A] dark:border-[#22C55E]'
                      : 'border-slate-200 dark:border-[#1A3E2A] opacity-75 hover:opacity-100'
                  }`}
                >
                  <img
                    src={url}
                    alt={`${product.nameEn} preview`}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right: Contiguous Purchase Module */}
        <div className="lg:col-span-6 space-y-6">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                {product.brandName || product.categoryNameEn}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">SKU: {selectedVariant?.sku ?? product.sku}</span>
              <span aria-hidden="true">·</span>
              <span
                className={`font-semibold ${
                  isOutOfStock
                    ? 'text-red-600 dark:text-red-400'
                    : isLowStock
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-[#16A34A] dark:text-[#22C55E]'
                }`}
              >
                {isOutOfStock
                  ? t.outOfStock
                  : `${isLowStock ? t.lowStock : t.inStock} (${activeStock})`}
              </span>
            </div>

            <h1 className="font-display font-bold text-2xl sm:text-3xl leading-snug text-slate-900 dark:text-white">
              {title}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {lang === 'bn' ? product.shortDescBn : product.shortDescEn}
            </p>
          </div>

          {/* Pricing */}
          <div className="flex items-baseline gap-3 pb-5 border-b border-slate-200 dark:border-[#1A3E2A]">
            <span className="font-mono font-bold text-3xl tabular-nums text-slate-900 dark:text-white">
              {formatBDT(activePrice, lang)}
            </span>
            {hasDiscount && (
              <>
                <span className="font-mono text-lg tabular-nums text-slate-400 line-through">
                  {formatBDT(activeRegular, lang)}
                </span>
                <span className="text-xs font-semibold text-[#16A34A] dark:text-[#22C55E]">
                  Save {formatBDT(activeRegular - activePrice, lang)}
                </span>
              </>
            )}
          </div>

          {/* Variant Selector */}
          {product.variants.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                {product.variants[0].attributeType}:{' '}
                <span className="text-[#16A34A] dark:text-[#22C55E]">{selectedVariant?.label}</span>
              </p>
              <div className="flex flex-wrap gap-2">
                {product.variants.map((variant) => {
                  const selected = selectedVariant?.id === variant.id;
                  const vOut = variant.stockQty <= 0;
                  return (
                    <button
                      key={variant.id}
                      type="button"
                      onClick={() => {
                        setSelectedVariant(variant);
                        setQty(1);
                      }}
                      className={`px-3.5 py-2 rounded-lg text-[13px] font-medium border transition-colors ${
                        selected
                          ? 'bg-[#DCFCE7] border-[#16A34A] text-[#15803D] dark:bg-[#16A34A]/20 dark:border-[#22C55E] dark:text-[#22C55E]'
                          : 'bg-white dark:bg-[#0D2B1B] border-slate-200 dark:border-[#1A3E2A] text-slate-700 dark:text-slate-200 hover:border-[#16A34A]'
                      } ${vOut ? 'opacity-60' : ''}`}
                    >
                      {variant.label}
                      {variant.priceDelta > 0 && ` (+${formatBDT(variant.priceDelta, lang)})`}
                      {variant.priceDelta < 0 && ` (${formatBDT(variant.priceDelta, lang)})`}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Qty & Action Row */}
          {isOutOfStock ? (
            <div className="flex flex-col sm:flex-row gap-3 pt-1">
              <button
                type="button"
                disabled
                className="flex-1 py-3 px-4 rounded-lg bg-slate-100 dark:bg-[#0D2B1B] text-slate-400 border border-slate-200 dark:border-[#1A3E2A] font-semibold text-sm"
              >
                {t.outOfStock}
              </button>
              <button
                type="button"
                onClick={() => onNotifyMe(product)}
                className="flex-1 py-3 px-4 rounded-lg border-2 border-[#16A34A] text-[#16A34A] dark:text-[#22C55E] dark:border-[#22C55E] hover:bg-[#DCFCE7] dark:hover:bg-[#16A34A]/15 font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Bell className="w-4 h-4" />
                {t.notifyMe}
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <div className="flex items-center border border-slate-300 dark:border-[#1A3E2A] rounded-lg h-11 bg-white dark:bg-[#0D2B1B]">
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  className="w-10 h-full flex items-center justify-center text-slate-600 dark:text-slate-300"
                  aria-label="Decrease quantity"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="w-9 text-center font-mono font-semibold tabular-nums text-sm text-slate-900 dark:text-white">
                  {qty}
                </span>
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.min(activeStock, q + 1))}
                  className="w-10 h-full flex items-center justify-center text-slate-600 dark:text-slate-300"
                  aria-label="Increase quantity"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => onAddToCart(product, selectedVariant, qty)}
                className="flex-1 min-w-[140px] h-11 px-4 rounded-lg border border-slate-300 dark:border-[#1A3E2A] bg-slate-50 dark:bg-[#0D2B1B] hover:border-[#16A34A] text-slate-900 dark:text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors"
              >
                <ShoppingCart className="w-4 h-4" />
                {t.addToCart}
              </button>

              <button
                type="button"
                onClick={() => onBuyNow(product, selectedVariant, qty)}
                className="flex-1 min-w-[140px] h-11 px-4 rounded-lg bg-[#16A34A] hover:bg-[#15803D] dark:bg-[#22C55E] dark:hover:bg-[#16A34A] text-white dark:text-[#05190E] font-semibold text-sm transition-colors"
              >
                {t.buyNow}
              </button>

              <button
                type="button"
                onClick={() => onToggleWishlist(product.id)}
                aria-label="Toggle wishlist"
                className={`w-11 h-11 rounded-lg border flex items-center justify-center transition-colors ${
                  isWished
                    ? 'bg-[#DCFCE7] border-[#16A34A] text-[#16A34A]'
                    : 'border-slate-300 dark:border-[#1A3E2A] text-slate-600 dark:text-slate-300 hover:border-[#16A34A]'
                }`}
              >
                <Heart className={`w-4 h-4 ${isWished ? 'fill-[#16A34A]' : ''}`} />
              </button>
            </div>
          )}

          {/* Delivery & Warranty Info */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] flex gap-3">
              <Truck className="w-5 h-5 text-[#16A34A] dark:text-[#22C55E] shrink-0 mt-0.5" />
              <div className="text-[12px] space-y-1">
                <p className="font-semibold text-slate-900 dark:text-white">{t.deliveryInfo}</p>
                <p className="text-slate-600 dark:text-slate-300 tabular-nums">
                  {t.insideDhaka}: {formatBDT(product.vendorInsideDhakaFee ?? promo.dhakaFee, lang)} (Free ≥ {formatBDT(product.vendorFreeDeliveryMin ?? promo.freeDhakaThreshold, lang)})
                </p>
                <p className="text-slate-600 dark:text-slate-300 tabular-nums">
                  {t.outsideDhaka}: {formatBDT(product.vendorOutsideDhakaFee ?? promo.outsideDhakaFee, lang)} (2–3 days)
                </p>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] flex gap-3">
              <ShieldCheck className="w-5 h-5 text-[#16A34A] dark:text-[#22C55E] shrink-0 mt-0.5" />
              <div className="text-[12px] space-y-1">
                <p className="font-semibold text-slate-900 dark:text-white">{t.warranty}</p>
                <p className="text-slate-600 dark:text-slate-300">
                  {lang === 'bn' ? product.warrantyTextBn : product.warrantyTextEn}
                </p>
                <p className="text-slate-500 dark:text-slate-400">Cash on Delivery available</p>
              </div>
            </div>
          </div>

          {/* Verified Public Seller Card — Strictly masked */}
          <div className="p-4 rounded-xl bg-emerald-50/60 dark:bg-[#072114] border border-emerald-200 dark:border-[#1E4630] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-lg bg-white dark:bg-[#0D2B1B] border border-emerald-200 dark:border-[#245339] text-[#16A34A] flex items-center justify-center shrink-0">
                <Store className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-emerald-200/70 font-semibold">Sold By</p>
                <p className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1 truncate">
                  <span className="truncate">{product.vendorShopName || 'DigiShop Official'}</span>
                  {product.vendorVerified !== false && <BadgeCheck className="w-4 h-4 text-[#16A34A] shrink-0" />}
                </p>
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-emerald-200/75 mt-0.5 tabular-nums">
                  {typeof product.vendorRating === 'number' && product.vendorRating > 0 && (
                    <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-semibold">
                      <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                      {(product.vendorRating / 10).toFixed(1)}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1">
                    <ShoppingBag className="w-3 h-3 text-[#16A34A]" />
                    {(product.vendorTotalSold ?? 0).toLocaleString()} Sold
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-[#16A34A]" />
                    {product.vendorCityArea || 'Dhaka'}
                  </span>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                onNavigate({ view: 'seller', slug: product.vendorSlug || 'digishop-official' })
              }
              className="px-3.5 py-2 rounded-lg bg-white dark:bg-[#0D2B1B] border border-emerald-300 dark:border-[#245339] text-xs font-semibold text-[#16A34A] hover:bg-[#16A34A] hover:text-white transition-colors shrink-0"
            >
              Visit Shop
            </button>
          </div>

          {/* Description */}
          <div className="pt-2 space-y-2">
            <h2 className="font-display font-bold text-base text-slate-900 dark:text-white">Overview</h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{description}</p>
          </div>
        </div>
      </div>

      {/* Specs Table */}
      {product.specs.length > 0 && (
        <section className="max-w-4xl">
          <h2 className="font-display font-bold text-xl text-slate-900 dark:text-white mb-4">
            {t.specs}
          </h2>
          <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-[#1A3E2A]">
            <table className="w-full text-sm">
              <tbody className="divide-y divide-slate-200 dark:divide-[#1A3E2A]">
                {product.specs.map((spec, idx) => (
                  <tr
                    key={idx}
                    className={
                      idx % 2 === 0
                        ? 'bg-slate-50/70 dark:bg-[#0D2B1B]'
                        : 'bg-white dark:bg-[#072114]'
                    }
                  >
                    <td className="py-3 px-4 font-medium text-slate-600 dark:text-slate-300 w-2/5">
                      {lang === 'bn' ? spec.labelBn || spec.labelEn : spec.labelEn}
                    </td>
                    <td className="py-3 px-4 text-slate-900 dark:text-white font-mono text-[13px]">
                      {spec.value}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Verified Buyer Reviews */}
      <section className="max-w-4xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Star className="w-5 h-5 fill-amber-400 text-amber-400" />
            <h2 className="font-display font-bold text-xl text-slate-900 dark:text-white">
              {lang === 'bn' ? 'ভেরিফায়েড ক্রেতার রিভিউ' : 'Verified Buyer Reviews'} ({reviews.length})
            </h2>
          </div>
          {reviews.length > 0 && (
            <span className="font-mono text-sm font-bold text-amber-600 dark:text-amber-400 tabular-nums">
              {avgRating.toFixed(1)} / 5.0
            </span>
          )}
        </div>

        <form
          onSubmit={handleSubmitReview}
          className="p-5 rounded-xl bg-slate-50 dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-slate-700 dark:text-emerald-100">
              Only buyers whose order is marked <span className="text-[#16A34A]">DELIVERED</span> can post a verified review.
            </p>
            <div className="flex items-center gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setRevRating(n)}
                  aria-label={`Rate ${n} stars`}
                  className="p-0.5"
                >
                  <Star
                    className={`w-4 h-4 ${
                      n <= revRating ? 'fill-amber-400 text-amber-400' : 'text-slate-300 dark:text-slate-600'
                    }`}
                  />
                </button>
              ))}
            </div>
          </div>
          <textarea
            rows={2}
            value={revComment}
            onChange={(e) => setRevComment(e.target.value)}
            placeholder={user ? 'Share your experience with this product...' : 'Sign in to leave a verified buyer review...'}
            className="w-full p-3 rounded-lg text-sm bg-white dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] text-slate-900 dark:text-white"
          />
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-1">
              <Camera className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                value={revPhotoUrl}
                onChange={(e) => setRevPhotoUrl(e.target.value)}
                placeholder="Optional photo URL (https://...)"
                className="flex-1 h-9 px-3 rounded-lg text-xs bg-white dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] text-slate-900 dark:text-white"
              />
            </div>
            <button
              type="submit"
              disabled={revSending}
              className="px-4 py-2 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-semibold shrink-0 disabled:opacity-60"
            >
              {user ? (revSending ? 'Submitting...' : 'Post Verified Review') : 'Sign In to Review'}
            </button>
          </div>
          {revErr && <p className="text-xs text-red-600 dark:text-red-400">{revErr}</p>}
          {revMsg && <p className="text-xs text-[#16A34A] dark:text-[#22C55E]">{revMsg}</p>}
        </form>

        <div className="space-y-3">
          {reviews.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No verified reviews yet.
            </p>
          ) : (
            reviews.map((r) => (
              <div
                key={r.id}
                className="p-4 rounded-xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900 dark:text-white">{r.customerName}</span>
                    {r.isVerifiedPurchase && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 dark:bg-[#163E28] text-[#15803D] dark:text-[#22C55E] text-[10px] font-semibold">
                        <BadgeCheck className="w-3 h-3" /> Verified Purchase
                      </span>
                    )}
                    <span className="flex items-center">
                      {Array.from({ length: r.rating }).map((_, i) => (
                        <Star key={i} className="w-3 h-3 fill-amber-400 text-amber-400" />
                      ))}
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-400">{new Date(r.createdAt).toLocaleDateString()}</span>
                </div>
                <p className="text-sm text-slate-700 dark:text-slate-200">{r.comment}</p>
                {r.photoUrl && (
                  <img
                    src={r.photoUrl}
                    alt="Buyer review"
                    referrerPolicy="no-referrer"
                    className="w-24 h-24 rounded-lg object-cover border border-slate-200 dark:border-[#1A3E2A]"
                  />
                )}
              </div>
            ))
          )}
        </div>
      </section>

      {/* Ask Seller a Question (Q&A) */}
      <section className="max-w-4xl space-y-5">
        <div className="flex items-center gap-2">
          <MessageSquare className="w-5 h-5 text-[#16A34A] dark:text-[#22C55E]" />
          <h2 className="font-display font-bold text-xl text-slate-900 dark:text-white">
            {lang === 'bn' ? 'সেলারকে প্রশ্ন করুন (Q&A)' : 'Ask Seller a Question (Q&A)'} ({questions.length})
          </h2>
        </div>

        <form
          onSubmit={handleSubmitQuestion}
          className="p-5 rounded-xl bg-slate-50 dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] space-y-3"
        >
          <p className="text-[11px] text-slate-500 dark:text-emerald-200/75 flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-[#16A34A] shrink-0" />
            Privacy filter active: phone numbers, WhatsApp, and email addresses are automatically blocked.
          </p>
          <textarea
            rows={2}
            value={qText}
            onChange={(e) => setQText(e.target.value)}
            placeholder={
              user
                ? 'Ask about compatibility, warranty, or stock availability...'
                : 'Sign in to ask the seller a question...'
            }
            className="w-full p-3 rounded-lg text-sm bg-white dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] text-slate-900 dark:text-white"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs">
              {qErr && <span className="text-red-600 dark:text-red-400">{qErr}</span>}
              {qMsg && <span className="text-[#16A34A] dark:text-[#22C55E]">{qMsg}</span>}
            </div>
            <button
              type="submit"
              disabled={qSending}
              className="px-4 py-2 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
            >
              <Send className="w-3.5 h-3.5" />
              {user ? (qSending ? 'Sending...' : 'Ask Seller') : 'Sign In to Ask'}
            </button>
          </div>
        </form>

        <div className="space-y-3">
          {questions.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No questions yet. Be the first to ask the seller about this product.
            </p>
          ) : (
            questions.map((q) => (
              <div
                key={q.id}
                className="p-4 rounded-xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900 dark:text-white">
                    {q.customerName}
                  </span>
                  <span className="text-[11px] text-slate-400">
                    {new Date(q.createdAt).toLocaleDateString()}
                  </span>
                </div>
                <p className="text-sm text-slate-700 dark:text-slate-200">{q.questionText}</p>
                {q.replyText && (
                  <div className="mt-2 p-3 rounded-lg bg-[#DCFCE7]/50 dark:bg-[#16A34A]/15 border border-[#16A34A]/25 text-xs text-slate-800 dark:text-emerald-100">
                    <span className="font-semibold text-[#15803D] dark:text-[#22C55E]">
                      Seller Reply ({q.repliedBy || q.vendorShopName || 'DigiShop'}):
                    </span>{' '}
                    {q.replyText}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </section>

      {/* Related Products */}
      {related.length > 0 && (
        <section>
          <h2 className="font-display font-bold text-xl text-slate-900 dark:text-white mb-5">
            {t.relatedProducts}
          </h2>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-5">
            {related.map((item) => (
              <ProductCard
                key={item.id}
                product={item}
                lang={lang}
                isWished={wishlistIds.includes(item.id)}
                onOpenProduct={(slug) => onNavigate({ view: 'product', slug })}
                onOpenSeller={(slug) => onNavigate({ view: 'seller', slug })}
                onAddToCart={(p) => onAddToCart(p, p.variants[0] ?? null, 1)}
                onBuyNow={(p) => onBuyNow(p, p.variants[0] ?? null, 1)}
                onToggleWishlist={onToggleWishlist}
                onNotifyMe={onNotifyMe}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
