import { useEffect, useMemo, useState } from 'react';
import { BadgeCheck, RotateCcw, SlidersHorizontal, Store, X } from 'lucide-react';
import { dict } from '../shared/i18n.ts';
import type { ActiveRoute, BrandDTO, CategoryDTO, Language, ProductDTO, PublicVendorDTO } from '../shared/types.ts';
import { ProductCard } from './ProductCard.tsx';

interface CatalogViewProps {
  lang: Language;
  categories: CategoryDTO[];
  brands: BrandDTO[];
  vendors?: PublicVendorDTO[];
  products: ProductDTO[];
  wishlistIds: number[];
  initialCategorySlug?: string;
  initialBrandSlug?: string;
  initialVendorSlug?: string;
  initialSearchQuery?: string;
  onNavigate: (route: ActiveRoute) => void;
  onAddToCart: (product: ProductDTO) => void;
  onBuyNow: (product: ProductDTO) => void;
  onToggleWishlist: (productId: number) => void;
  onNotifyMe: (product: ProductDTO) => void;
}

export function CatalogView({
  lang,
  categories,
  brands,
  vendors = [],
  products,
  wishlistIds,
  initialCategorySlug,
  initialBrandSlug,
  initialVendorSlug,
  initialSearchQuery,
  onNavigate,
  onAddToCart,
  onBuyNow,
  onToggleWishlist,
  onNotifyMe,
}: CatalogViewProps) {
  const t = dict[lang];
  const normalizedInitialCat =
    !initialCategorySlug ||
    initialCategorySlug === 'digital-products-software' ||
    initialCategorySlug === 'digital-software'
      ? 'all'
      : initialCategorySlug;
  const [selectedCategory, setSelectedCategory] = useState<string>(normalizedInitialCat);
  const [selectedBrand, setSelectedBrand] = useState<string>(initialBrandSlug ?? 'all');
  const [selectedVendor, setSelectedVendor] = useState<string>(initialVendorSlug ?? 'all');
  const [sortBy, setSortBy] = useState<'featured' | 'price_asc' | 'price_desc'>('featured');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);

  useEffect(() => {
    setSelectedCategory(normalizedInitialCat);
  }, [normalizedInitialCat]);

  useEffect(() => {
    setSelectedBrand(initialBrandSlug ?? 'all');
  }, [initialBrandSlug]);

  useEffect(() => {
    setSelectedVendor(initialVendorSlug ?? 'all');
  }, [initialVendorSlug]);

  const rootCategories = categories.filter((c) => c.parentId === null && c.isActive);

  const filtered = useMemo(() => {
    const q = (initialSearchQuery ?? '').trim().toLowerCase();
    let list = products.filter((p) => p.isActive);

    if (selectedCategory === 'deals') {
      list = list.filter((p) => p.salePrice !== null && p.salePrice < p.regularPrice);
    } else if (selectedCategory !== 'all') {
      const cat = categories.find((c) => c.slug === selectedCategory);
      if (cat) {
        const subIds = categories.filter((c) => c.parentId === cat.id).map((c) => c.id);
        const ids = new Set([cat.id, ...subIds]);
        list = list.filter((p) => ids.has(p.categoryId));
      }
    }

    if (selectedBrand !== 'all') {
      const br = brands.find((b) => b.slug === selectedBrand);
      if (br) {
        list = list.filter((p) => p.brandId === br.id);
      }
    }

    if (selectedVendor !== 'all') {
      list = list.filter((p) => p.vendorSlug === selectedVendor);
    }

    if (inStockOnly) {
      list = list.filter((p) => p.stockQty > 0);
    }

    if (q) {
      list = list.filter(
        (p) =>
          p.nameEn.toLowerCase().includes(q) ||
          p.nameBn.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          (p.brandName ?? '').toLowerCase().includes(q) ||
          (p.vendorShopName ?? '').toLowerCase().includes(q),
      );
    }

    const sorted = [...list];
    if (sortBy === 'price_asc') {
      sorted.sort((a, b) => (a.salePrice ?? a.regularPrice) - (b.salePrice ?? b.regularPrice));
    } else if (sortBy === 'price_desc') {
      sorted.sort((a, b) => (b.salePrice ?? b.regularPrice) - (a.salePrice ?? a.regularPrice));
    }
    return sorted;
  }, [products, categories, brands, selectedCategory, selectedBrand, selectedVendor, inStockOnly, sortBy, initialSearchQuery]);

  const activeCategoryObj = categories.find((c) => c.slug === selectedCategory);
  const activeBrandObj = brands.find((b) => b.slug === selectedBrand);
  const activeVendorObj = vendors.find((v) => v.slug === selectedVendor);

  const resetFilters = () => {
    setSelectedCategory('all');
    setSelectedBrand('all');
    setSelectedVendor('all');
    setSortBy('featured');
    setInStockOnly(false);
    onNavigate({ view: 'catalog' });
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {activeVendorObj && (
        <div className="bg-[#05190E] border border-[#1A3E2A] rounded-2xl p-5 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-[#163E28] text-[#22C55E] flex items-center justify-center shrink-0">
              <Store className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display font-bold text-lg flex items-center gap-1.5">
                {activeVendorObj.shopName}
                {activeVendorObj.isVerified && <BadgeCheck className="w-4 h-4 text-[#22C55E]" />}
              </h2>
              <p className="text-xs text-emerald-100/75">
                {activeVendorObj.bannerNote || `${activeVendorObj.cityArea || 'Dhaka'} · Free Delivery ≥ ৳${activeVendorObj.freeDeliveryMinOrder.toLocaleString()}`}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate({ view: 'seller', slug: activeVendorObj.slug })}
              className="px-3.5 py-1.5 rounded-lg bg-[#16A34A] text-white text-xs font-semibold"
            >
              Visit Shop Page
            </button>
            <button
              type="button"
              onClick={() => setSelectedVendor('all')}
              className="px-3.5 py-1.5 rounded-lg border border-[#245339] text-xs font-semibold hover:border-[#22C55E]"
            >
              All Sellers
            </button>
          </div>
        </div>
      )}

      {/* Header & Count */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-[#1A3E2A] pb-4">
        <div>
          <h1 className="font-display font-bold text-2xl sm:text-3xl text-slate-900 dark:text-white">
            {selectedCategory === 'deals'
              ? lang === 'bn'
                ? 'ডেইলি ডিলস ও অফার'
                : 'Daily Deals & Savings'
                : activeCategoryObj
                  ? lang === 'bn'
                    ? activeCategoryObj.nameBn
                    : activeCategoryObj.nameEn
                  : activeBrandObj
                    ? activeBrandObj.name
                    : initialSearchQuery
                      ? `Search: "${initialSearchQuery}"`
                      : t.allCategories}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {filtered.length} {lang === 'bn' ? 'টি পণ্য পাওয়া গেছে' : 'products available'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setFiltersOpen(true)}
            className="md:hidden flex-1 h-10 px-3 rounded-lg text-[13px] font-semibold bg-slate-50 dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] text-slate-800 dark:text-slate-100 inline-flex items-center justify-center gap-2"
          >
            <SlidersHorizontal className="w-4 h-4 text-[#16A34A]" />
            {lang === 'bn' ? 'ফিল্টার' : 'Filters'}
          </button>

          <div className="hidden md:flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <SlidersHorizontal className="w-4 h-4" />
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={inStockOnly}
                onChange={(e) => setInStockOnly(e.target.checked)}
                className="accent-[#16A34A]"
              />
              {t.inStock}
            </label>
          </div>

          <select
            value={selectedBrand}
            onChange={(e) => setSelectedBrand(e.target.value)}
            aria-label="Filter by brand"
            className="hidden md:block h-9 px-3 rounded-lg text-[13px] bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] text-slate-800 dark:text-slate-100"
          >
            <option value="all">{t.allBrands}</option>
            {brands.map((b) => (
              <option key={b.id} value={b.slug}>
                {b.name}
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'featured' | 'price_asc' | 'price_desc')}
            aria-label={t.sortBy}
            className="flex-1 md:flex-none h-10 md:h-9 px-3 rounded-lg text-[13px] bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] text-slate-800 dark:text-slate-100"
          >
            <option value="featured">{t.featured}</option>
            <option value="price_asc">{t.priceLowHigh}</option>
            <option value="price_desc">{t.priceHighLow}</option>
          </select>
        </div>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        <button
          type="button"
          onClick={() => setSelectedCategory('all')}
          className={`px-3.5 py-1.5 rounded-lg text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors ${
            selectedCategory === 'all'
              ? 'bg-[#DCFCE7] text-[#15803D] dark:bg-[#22C55E] dark:text-[#05190E] font-semibold'
              : 'bg-slate-100 dark:bg-[#0D2B1B] text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-[#163E28]'
          }`}
        >
          {t.allCategories}
        </button>
        <button
          type="button"
          onClick={() => setSelectedCategory('deals')}
          className={`px-3.5 py-1.5 rounded-lg text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors ${
            selectedCategory === 'deals'
              ? 'bg-[#DCFCE7] text-[#15803D] dark:bg-[#22C55E] dark:text-[#05190E] font-semibold'
              : 'bg-slate-100 dark:bg-[#0D2B1B] text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-[#163E28]'
          }`}
        >
          {lang === 'bn' ? 'অফার সমূহ' : 'Deals'}
        </button>
        {rootCategories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setSelectedCategory(cat.slug)}
            className={`px-3.5 py-1.5 rounded-lg text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors ${
              selectedCategory === cat.slug
                ? 'bg-[#DCFCE7] text-[#15803D] dark:bg-[#22C55E] dark:text-[#05190E] font-semibold'
                : 'bg-slate-100 dark:bg-[#0D2B1B] text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-[#163E28]'
            }`}
          >
            {lang === 'bn' ? cat.nameBn : cat.nameEn}
          </button>
        ))}
      </div>

      {/* Results Grid */}
      {filtered.length === 0 ? (
        <div className="py-16 text-center rounded-2xl border border-slate-200 dark:border-[#1A3E2A] bg-slate-50 dark:bg-[#0D2B1B]">
          <p className="text-base font-medium text-slate-700 dark:text-slate-200">
            {t.noProductsFound}
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#16A34A] text-white text-sm font-semibold"
          >
            <RotateCcw className="w-4 h-4" />
            {t.resetFilters}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-5">
          {filtered.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              lang={lang}
              isWished={wishlistIds.includes(product.id)}
              onOpenProduct={(slug) => onNavigate({ view: 'product', slug })}
              onOpenSeller={(slug) => onNavigate({ view: 'seller', slug })}
              onAddToCart={onAddToCart}
              onBuyNow={onBuyNow}
              onToggleWishlist={onToggleWishlist}
              onNotifyMe={onNotifyMe}
            />
          ))}
        </div>
      )}

      {/* Mobile Bottom-Sheet Filters Drawer */}
      {filtersOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex flex-col justify-end">
          <div
            className="fixed inset-0 bg-black/55 backdrop-blur-[1px]"
            onClick={() => setFiltersOpen(false)}
            aria-hidden="true"
          />
          <div className="relative bg-white dark:bg-[#072114] border-t border-slate-200 dark:border-[#1A3E2A] rounded-t-2xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-5 shadow-2xl max-h-[82dvh] overflow-y-auto">
            <div className="flex justify-center -mt-2 mb-1">
              <span className="w-10 h-1 rounded-full bg-slate-300 dark:bg-[#245339]" aria-hidden="true" />
            </div>
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-base text-slate-900 dark:text-white">
                {lang === 'bn' ? 'পণ্য ফিল্টার করুন' : 'Filter Products'}
              </h2>
              <button
                type="button"
                onClick={() => setFiltersOpen(false)}
                aria-label="Close filters"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-[#0D2B1B]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                {t.allBrands}
              </label>
              <select
                value={selectedBrand}
                onChange={(e) => setSelectedBrand(e.target.value)}
                className="w-full h-11 px-3 rounded-lg text-sm bg-slate-50 dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] text-slate-900 dark:text-white"
              >
                <option value="all">{t.allBrands}</option>
                {brands.map((b) => (
                  <option key={b.id} value={b.slug}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            {vendors.length > 0 && (
              <div className="space-y-2">
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  {lang === 'bn' ? 'ভেরিফায়েড সেলার' : 'Verified Seller'}
                </label>
                <select
                  value={selectedVendor}
                  onChange={(e) => setSelectedVendor(e.target.value)}
                  className="w-full h-11 px-3 rounded-lg text-sm bg-slate-50 dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] text-slate-900 dark:text-white"
                >
                  <option value="all">{lang === 'bn' ? 'সকল সেলার' : 'All Sellers'}</option>
                  {vendors.map((v) => (
                    <option key={v.id} value={v.slug}>
                      {v.shopName}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] cursor-pointer">
              <span className="text-sm font-medium text-slate-800 dark:text-slate-100">
                {lang === 'bn' ? 'শুধু স্টকে থাকা পণ্য' : 'In Stock Only'}
              </span>
              <input
                type="checkbox"
                checked={inStockOnly}
                onChange={(e) => setInStockOnly(e.target.checked)}
                className="w-5 h-5 accent-[#16A34A]"
              />
            </label>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  resetFilters();
                  setFiltersOpen(false);
                }}
                className="h-11 rounded-xl border border-slate-200 dark:border-[#1A3E2A] text-sm font-semibold text-slate-700 dark:text-slate-200"
              >
                {t.resetFilters}
              </button>
              <button
                type="button"
                onClick={() => setFiltersOpen(false)}
                className="h-11 rounded-xl bg-[#16A34A] text-white text-sm font-semibold"
              >
                {lang === 'bn' ? `ফলাফল (${filtered.length})` : `Show ${filtered.length}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
