import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Copy,
  Heart,
  LayoutDashboard,
  Menu,
  Mic,
  Moon,
  Search,
  ShoppingBag,
  Store,
  Sun,
  User,
  X,
} from 'lucide-react';
import { dict, formatBDT } from '../shared/i18n.ts';
import type {
  ActiveRoute,
  CategoryDTO,
  Language,
  ProductDTO,
  PromoSettings,
  UserDTO,
} from '../shared/types.ts';
import { BrandLogo } from './BrandLogo.tsx';
import { ProductVisual } from './ProductVisual.tsx';

interface NavbarProps {
  lang: Language;
  darkMode: boolean;
  promo: PromoSettings;
  categories: CategoryDTO[];
  allProducts: ProductDTO[];
  cartCount: number;
  wishlistCount: number;
  user: UserDTO | null;
  activeRoute: ActiveRoute;
  onToggleLang: () => void;
  onToggleDark: () => void;
  onNavigate: (route: ActiveRoute) => void;
  onOpenCart: () => void;
  onOpenAuth: () => void;
  onToast: (msg: string) => void;
}

export function Navbar({
  lang,
  darkMode,
  promo,
  categories,
  allProducts,
  cartCount,
  wishlistCount,
  user,
  activeRoute,
  onToggleLang,
  onToggleDark,
  onNavigate,
  onOpenCart,
  onOpenAuth,
  onToast,
}: NavbarProps) {
  const t = dict[lang];
  const [promoDismissed, setPromoDismissed] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [megaOpen, setMegaOpen] = useState(false);
  const [hoveredCatId, setHoveredCatId] = useState<number | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [expandedMobileCatId, setExpandedMobileCatId] = useState<number | null>(null);
  const [listening, setListening] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);
  const megaRef = useRef<HTMLDivElement>(null);

  const rootCategories = categories.filter((c) => c.parentId === null && c.isActive);
  const childrenByParent = new Map<number, CategoryDTO[]>();
  for (const c of categories) {
    if (c.parentId !== null && c.isActive) {
      const list = childrenByParent.get(c.parentId) ?? [];
      list.push(c);
      childrenByParent.set(c.parentId, list);
    }
  }

  const trimmedQuery = searchQuery.trim().toLowerCase();
  const predictiveMatches = trimmedQuery
    ? allProducts
        .filter(
          (p) =>
            p.nameEn.toLowerCase().includes(trimmedQuery) ||
            p.nameBn.toLowerCase().includes(trimmedQuery) ||
            p.sku.toLowerCase().includes(trimmedQuery) ||
            (p.brandName ?? '').toLowerCase().includes(trimmedQuery) ||
            (p.categoryNameEn ?? '').toLowerCase().includes(trimmedQuery),
        )
        .slice(0, 6)
    : [];

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
      if (megaRef.current && !megaRef.current.contains(e.target as Node)) {
        setMegaOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSearchOpen(false);
        setMegaOpen(false);
        setMobileSearchOpen(false);
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const handleVoiceSearch = () => {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;

    if (!SpeechRec) {
      onToast(t.voiceUnsupported);
      return;
    }

    try {
      const rec = new SpeechRec() as {
        lang: string;
        interimResults: boolean;
        onstart: () => void;
        onend: () => void;
        onerror: () => void;
        onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        start: () => void;
      };
      rec.lang = lang === 'bn' ? 'bn-BD' : 'en-US';
      rec.interimResults = false;
      rec.onstart = () => setListening(true);
      rec.onend = () => setListening(false);
      rec.onerror = () => setListening(false);
      rec.onresult = (ev) => {
        const transcript = ev.results?.[0]?.[0]?.transcript ?? '';
        if (transcript) {
          setSearchQuery(transcript);
          setSearchOpen(true);
        }
      };
      rec.start();
    } catch {
      setListening(false);
      onToast(t.voiceUnsupported);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSearchOpen(false);
    onNavigate({ view: 'catalog', searchQuery: searchQuery.trim() || undefined });
  };

  const copyCoupon = () => {
    navigator.clipboard?.writeText(promo.couponCode).catch(() => {});
    onToast(`Coupon ${promo.couponCode} copied`);
  };

  return (
    <div className="no-print sticky top-0 z-40">
      {/* Slim Announcement Bar in Deep Forest Green */}
      {promo.enabled && !promoDismissed && (
        <div className="bg-[#05190E] text-emerald-50 text-[12px] border-b border-[#163E28]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 h-9 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0 truncate">
              <span className="truncate">
                {lang === 'bn' ? promo.textBn : promo.textEn}
              </span>
              {promo.couponCode && (
                <button
                  type="button"
                  onClick={copyCoupon}
                  className="hidden sm:inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-[#22C55E] hover:text-emerald-300 whitespace-nowrap shrink-0 underline underline-offset-2"
                >
                  <Copy className="w-3 h-3" />
                  {promo.couponCode}
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setPromoDismissed(true)}
              aria-label="Dismiss announcement"
              className="text-emerald-200/70 hover:text-white p-1 shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Sticky Navbar */}
      <header className="bg-white/95 dark:bg-[#05190E]/95 backdrop-blur-md border-b border-slate-200 dark:border-[#1A3E2A]">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 md:gap-6">
          {/* Left: Brand Logo + Mobile Menu Trigger */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="lg:hidden p-2 -ml-1.5 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#0D2B1B] shrink-0"
              aria-label="Open menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            <BrandLogo onClick={() => onNavigate({ view: 'home' })} compact />
          </div>

          {/* Center: Live Predictive Search (Desktop) */}
          <div ref={searchRef} className="relative hidden md:block flex-1 max-w-xl">
            <form onSubmit={handleSearchSubmit} className="relative flex items-center">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchOpen(true);
                }}
                placeholder={listening ? t.voiceListening : t.searchPlaceholder}
                className="w-full h-10 pl-10 pr-12 rounded-lg text-[13px] bg-slate-50 dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#16A34A] dark:focus:border-[#22C55E]"
              />
              <button
                type="button"
                onClick={handleVoiceSearch}
                title="Voice search"
                aria-label="Voice search"
                className={`absolute right-2 p-1.5 rounded-md transition-colors ${
                  listening
                    ? 'text-red-500 bg-red-50 dark:bg-red-900/30'
                    : 'text-slate-400 hover:text-[#16A34A] dark:hover:text-[#22C55E]'
                }`}
              >
                <Mic className="w-4 h-4" />
              </button>
            </form>

            {searchOpen && trimmedQuery.length > 0 && (
              <div className="absolute left-0 right-0 mt-1.5 bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] rounded-xl shadow-xl overflow-hidden z-50">
                {predictiveMatches.length === 0 ? (
                  <div className="px-4 py-5 text-sm text-slate-500 dark:text-slate-400 text-center">
                    {t.noProductsFound}
                  </div>
                ) : (
                  <ul className="divide-y divide-slate-100 dark:divide-[#1A3E2A]">
                    {predictiveMatches.map((item) => (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setSearchOpen(false);
                            onNavigate({ view: 'product', slug: item.slug });
                          }}
                          className="w-full px-3.5 py-2.5 flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-[#072114] text-left transition-colors"
                        >
                          <div className="w-11 h-9 rounded-md overflow-hidden shrink-0 bg-slate-100 dark:bg-[#072114]">
                            <ProductVisual src={item.primaryImage} alt={item.nameEn} svgKind={item.svgKind} />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-[13px] font-medium text-slate-900 dark:text-white truncate">
                              {lang === 'bn' ? item.nameBn : item.nameEn}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {item.brandName} · <span className="font-mono">{item.sku}</span>
                            </p>
                          </div>
                          <span className="font-mono text-[13px] font-semibold tabular-nums text-[#16A34A] dark:text-[#22C55E] shrink-0">
                            {formatBDT(item.salePrice ?? item.regularPrice, lang)}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          {/* Right: Controls */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setMobileSearchOpen((v) => !v);
                setMobileMenuOpen(false);
              }}
              className={`md:hidden w-9 h-9 rounded-lg flex items-center justify-center border transition-colors shrink-0 ${
                mobileSearchOpen
                  ? 'border-[#16A34A] text-[#16A34A] bg-[#DCFCE7]/60 dark:bg-[#16A34A]/20 dark:text-[#22C55E]'
                  : 'border-slate-200 dark:border-[#1A3E2A] text-slate-700 dark:text-emerald-100'
              }`}
              aria-label="Search products"
            >
              {mobileSearchOpen ? <X className="w-4 h-4" /> : <Search className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={onToggleLang}
              className="h-9 px-2 sm:px-2.5 rounded-lg text-[11px] sm:text-[12px] font-semibold border border-slate-200 dark:border-[#1A3E2A] text-slate-700 dark:text-emerald-100 hover:border-[#16A34A] hover:text-[#16A34A] dark:hover:text-[#22C55E] transition-colors whitespace-nowrap shrink-0"
              aria-label="Toggle language"
            >
              {lang === 'en' ? 'বাংলা' : 'EN'}
            </button>

            <button
              type="button"
              onClick={onToggleDark}
              className="w-9 h-9 rounded-lg flex items-center justify-center border border-slate-200 dark:border-[#1A3E2A] text-slate-700 dark:text-emerald-100 hover:border-[#16A34A] hover:text-[#16A34A] dark:hover:text-[#22C55E] transition-colors shrink-0"
              aria-label="Toggle theme"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => {
                if (!user) {
                  onOpenAuth();
                  return;
                }
                onNavigate({ view: 'dashboard', tab: 'wishlist' });
              }}
              className="relative w-9 h-9 rounded-lg hidden sm:flex items-center justify-center border border-slate-200 dark:border-[#1A3E2A] text-slate-700 dark:text-emerald-100 hover:border-[#16A34A] hover:text-[#16A34A] transition-colors shrink-0"
              aria-label={t.wishlist}
            >
              <Heart className="w-4 h-4" />
              {wishlistCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#16A34A] text-white text-[10px] font-mono font-semibold flex items-center justify-center tabular-nums">
                  {wishlistCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onOpenCart}
              className="relative hidden md:flex h-9 px-2.5 sm:px-3 rounded-lg items-center gap-1.5 bg-[#16A34A] hover:bg-[#15803D] text-white dark:bg-[#22C55E] dark:hover:bg-[#16A34A] dark:text-[#05190E] text-[12px] font-semibold transition-colors whitespace-nowrap shrink-0"
              aria-label={t.cart}
            >
              <ShoppingBag className="w-4 h-4 shrink-0" />
              <span className="font-mono tabular-nums">{cartCount}</span>
            </button>

            {user ? (
              <div className="flex items-center gap-1.5 shrink-0">
                {(user.role === 'moderator' || user.role === 'staff' || user.role === 'admin') && (
                  <button
                    type="button"
                    onClick={() => onNavigate({ view: 'moderator', tab: 'orders' })}
                    className={`hidden sm:inline-flex items-center gap-1.5 h-9 px-2.5 rounded-lg text-[12px] font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                      activeRoute.view === 'moderator'
                        ? 'bg-amber-100 text-amber-800 border-amber-400/60 dark:bg-amber-900/30 dark:text-amber-300'
                        : 'border-slate-200 dark:border-[#1A3E2A] text-slate-700 dark:text-slate-100 hover:border-amber-500'
                    }`}
                  >
                    <LayoutDashboard className="w-3.5 h-3.5" />
                    Moderator
                  </button>
                )}
                {(user.role === 'vendor' || user.role === 'admin') && (
                  <button
                    type="button"
                    onClick={() => onNavigate({ view: 'vendor', tab: 'overview' })}
                    className={`hidden sm:inline-flex items-center gap-1.5 h-9 px-2.5 rounded-lg text-[12px] font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                      activeRoute.view === 'vendor'
                        ? 'bg-[#DCFCE7] text-[#15803D] border-[#16A34A]/40 dark:bg-[#16A34A]/20 dark:text-[#22C55E]'
                        : 'border-slate-200 dark:border-[#1A3E2A] text-slate-700 dark:text-slate-100 hover:border-[#16A34A]'
                    }`}
                  >
                    <Store className="w-3.5 h-3.5" />
                    Vendor
                  </button>
                )}
                {user.role === 'admin' && (
                  <button
                    type="button"
                    onClick={() => onNavigate({ view: 'admin', tab: 'overview' })}
                    className={`hidden sm:inline-flex items-center gap-1.5 h-9 px-2.5 rounded-lg text-[12px] font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                      activeRoute.view === 'admin'
                        ? 'bg-[#DCFCE7] text-[#15803D] border-[#16A34A]/40 dark:bg-[#16A34A]/20 dark:text-[#22C55E]'
                        : 'border-slate-200 dark:border-[#1A3E2A] text-slate-700 dark:text-slate-100 hover:border-[#16A34A]'
                    }`}
                  >
                    <LayoutDashboard className="w-3.5 h-3.5" />
                    Admin
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'dashboard', tab: 'orders' })}
                  className="h-9 px-2.5 rounded-lg inline-flex items-center gap-1.5 border border-slate-200 dark:border-[#1A3E2A] text-[12px] font-medium text-slate-800 dark:text-slate-100 hover:border-[#16A34A] whitespace-nowrap shrink-0 max-w-[130px]"
                >
                  <User className="w-3.5 h-3.5 shrink-0 text-[#16A34A] dark:text-[#22C55E]" />
                  <span className="truncate hidden sm:inline">{user.name.split(' ')[0]}</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="h-9 px-3 rounded-lg inline-flex items-center gap-1.5 border border-slate-200 dark:border-[#1A3E2A] text-[12px] font-semibold text-slate-800 dark:text-slate-100 hover:border-[#16A34A] hover:text-[#16A34A] dark:hover:text-[#22C55E] transition-colors whitespace-nowrap shrink-0"
              >
                <User className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">{t.signIn}</span>
              </button>
            )}
          </div>
        </div>

        {/* Desktop Category Bar + Mega Menu */}
        <div className="hidden lg:block border-t border-slate-100 dark:border-[#1A3E2A]/80 bg-white dark:bg-[#05190E]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 h-11 flex items-center justify-between gap-4">
            <div className="flex items-center gap-4 xl:gap-6 min-w-0">
              <div ref={megaRef} className="relative">
                <button
                  type="button"
                  onClick={() => setMegaOpen((v) => !v)}
                  className={`flex items-center gap-1.5 h-8 px-3 rounded-md text-[13px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    megaOpen
                      ? 'bg-[#DCFCE7] text-[#15803D] dark:bg-[#16A34A]/20 dark:text-[#22C55E]'
                      : 'text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-[#0D2B1B]'
                  }`}
                >
                  <Menu className="w-4 h-4" />
                  {t.allCategories}
                  <ChevronDown className={`w-3.5 h-3.5 transition-transform ${megaOpen ? 'rotate-180' : ''}`} />
                </button>

                {megaOpen && (
                  <div
                    onMouseLeave={() => setMegaOpen(false)}
                    className="absolute left-0 top-full mt-1.5 w-[860px] max-w-[calc(100vw-2rem)] bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] rounded-2xl shadow-2xl overflow-hidden grid grid-cols-12 z-50"
                  >
                    {/* Left Pane: Parent Categories */}
                    <div className="col-span-4 bg-slate-50 dark:bg-[#072114] border-r border-slate-200 dark:border-[#1A3E2A] max-h-[460px] overflow-y-auto p-2">
                      {rootCategories.map((cat) => {
                        const isActive = (hoveredCatId ?? rootCategories[0]?.id) === cat.id;
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            onMouseEnter={() => setHoveredCatId(cat.id)}
                            onClick={() => {
                              setMegaOpen(false);
                              onNavigate({ view: 'catalog', categorySlug: cat.slug });
                            }}
                            className={`w-full px-3 py-2.5 rounded-lg flex items-center justify-between gap-2 text-left text-[13px] font-medium transition-colors ${
                              isActive
                                ? 'bg-[#DCFCE7] text-[#15803D] dark:bg-[#16A34A]/20 dark:text-[#22C55E]'
                                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#0D2B1B]'
                            }`}
                          >
                            <span className="truncate">{lang === 'bn' ? cat.nameBn : cat.nameEn}</span>
                            <ChevronDown className="w-3.5 h-3.5 -rotate-90 shrink-0 opacity-60" />
                          </button>
                        );
                      })}
                    </div>

                    {/* Right Pane: Sub-Categories, Popular Brands & Trending Products */}
                    <div className="col-span-8 p-5 max-h-[460px] overflow-y-auto space-y-5">
                      {(() => {
                        const activeCat =
                          rootCategories.find((c) => c.id === (hoveredCatId ?? rootCategories[0]?.id)) ??
                          rootCategories[0];
                        if (!activeCat) return null;
                        const subs = childrenByParent.get(activeCat.id) ?? [];
                        const catProducts = allProducts.filter(
                          (p) =>
                            p.isActive &&
                            (p.categoryId === activeCat.id ||
                              p.parentCategorySlug === activeCat.slug ||
                              p.categorySlug === activeCat.slug),
                        );
                        const brandNames = Array.from(
                          new Set(catProducts.map((p) => p.brandName).filter(Boolean) as string[]),
                        ).slice(0, 6);
                        const trending = catProducts.slice(0, 4);

                        return (
                          <>
                            <div className="flex items-start justify-between gap-4 border-b border-slate-100 dark:border-[#1A3E2A] pb-3">
                              <div>
                                <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">
                                  {lang === 'bn' ? activeCat.nameBn : activeCat.nameEn}
                                </h3>
                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                  {lang === 'bn' ? activeCat.descriptionBn : activeCat.descriptionEn}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setMegaOpen(false);
                                  onNavigate({ view: 'catalog', categorySlug: activeCat.slug });
                                }}
                                className="text-xs font-semibold text-[#16A34A] dark:text-[#22C55E] hover:underline whitespace-nowrap shrink-0"
                              >
                                View all
                              </button>
                            </div>

                            {subs.length > 0 && (
                              <div>
                                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                                  Sub-categories
                                </p>
                                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                                  {subs.map((sub) => (
                                    <button
                                      key={sub.id}
                                      type="button"
                                      onClick={() => {
                                        setMegaOpen(false);
                                        onNavigate({ view: 'catalog', categorySlug: sub.slug });
                                      }}
                                      className="text-left px-2.5 py-1.5 rounded-md text-[12px] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#072114] hover:text-[#16A34A] dark:hover:text-[#22C55E] transition-colors truncate"
                                    >
                                      {lang === 'bn' ? sub.nameBn : sub.nameEn}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            )}

                            {brandNames.length > 0 && (
                              <div>
                                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                                  Popular Brands
                                </p>
                                <div className="flex flex-wrap gap-1.5">
                                  {brandNames.map((bName) => (
                                    <button
                                      key={bName}
                                      type="button"
                                        onClick={() => {
                                          setMegaOpen(false);
                                          const slug = bName
                                            .toLowerCase()
                                            .trim()
                                            .replace(/[^a-z0-9]+/g, '-')
                                            .replace(/^-+|-+$/g, '');
                                          onNavigate({ view: 'catalog', brandSlug: slug });
                                        }}
                                      className="px-2.5 py-1 rounded-md text-[11px] font-semibold border border-slate-200 dark:border-[#1A3E2A] bg-slate-50 dark:bg-[#072114] text-slate-700 dark:text-slate-200 hover:border-[#16A34A]"
                                    >
                                      {bName}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            )}

                            {trending.length > 0 && (
                              <div>
                                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                                  Trending Products
                                </p>
                                <div className="grid grid-cols-2 gap-2.5">
                                  {trending.map((prod) => (
                                    <button
                                      key={prod.id}
                                      type="button"
                                      onClick={() => {
                                        setMegaOpen(false);
                                        onNavigate({ view: 'product', slug: prod.slug });
                                      }}
                                      className="p-2 rounded-lg border border-slate-200 dark:border-[#1A3E2A] hover:border-[#16A34A] flex items-center gap-2.5 text-left transition-colors"
                                    >
                                      <div className="w-12 h-10 rounded-md overflow-hidden shrink-0 bg-slate-100 dark:bg-[#072114]">
                                        <ProductVisual
                                          src={prod.primaryImage}
                                          alt={prod.nameEn}
                                          svgKind={prod.svgKind}
                                        />
                                      </div>
                                      <div className="min-w-0 flex-1">
                                        <p className="text-[12px] font-medium text-slate-900 dark:text-white line-clamp-1">
                                          {lang === 'bn' ? prod.nameBn : prod.nameEn}
                                        </p>
                                        <p className="font-mono text-[11px] font-semibold tabular-nums text-[#16A34A] dark:text-[#22C55E]">
                                          {formatBDT(prod.salePrice ?? prod.regularPrice, lang)}
                                        </p>
                                      </div>
                                    </button>
                                  ))}
                                </div>
                              </div>
                            )}
                          </>
                        );
                      })()}
                    </div>
                  </div>
                )}
              </div>

              <nav className="flex items-center gap-4 xl:gap-6 min-w-0 overflow-x-auto no-scrollbar">
                {rootCategories.slice(0, 5).map((cat) => {
                  const isActive =
                    activeRoute.view === 'catalog' && activeRoute.categorySlug === cat.slug;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => onNavigate({ view: 'catalog', categorySlug: cat.slug })}
                      className={`text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors hover:text-[#16A34A] dark:hover:text-[#22C55E] ${
                        isActive
                          ? 'text-[#16A34A] dark:text-[#22C55E] underline underline-offset-4'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {lang === 'bn' ? cat.nameBn : cat.nameEn}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'catalog', categorySlug: 'deals' })}
                  className="text-[13px] font-semibold text-[#16A34A] dark:text-[#22C55E] hover:underline underline-offset-4 whitespace-nowrap shrink-0"
                >
                  {lang === 'bn' ? 'অফার সমূহ' : 'Deals'}
                </button>
              </nav>
            </div>

            <button
              type="button"
              onClick={onOpenAuth}
              className="text-[12px] font-medium text-slate-500 dark:text-slate-400 hover:text-[#16A34A] dark:hover:text-[#22C55E] whitespace-nowrap shrink-0"
            >
              {user ? `${user.role.toUpperCase()} · ${user.email}` : 'Demo Roles / Sign In'}
            </button>
          </div>
        </div>

        {/* Expandable Full-Width Mobile Predictive Search Bar */}
        {mobileSearchOpen && (
          <div className="md:hidden border-t border-slate-200 dark:border-[#1A3E2A] bg-white dark:bg-[#05190E] px-3 py-2.5 space-y-2">
            <form
              onSubmit={(e) => {
                handleSearchSubmit(e);
                setMobileSearchOpen(false);
              }}
              className="relative flex items-center"
            >
              <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
              <input
                type="search"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={listening ? t.voiceListening : t.searchPlaceholder}
                className="w-full h-10 pl-9 pr-11 rounded-lg text-sm bg-slate-50 dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] text-slate-900 dark:text-white focus:outline-none focus:border-[#16A34A]"
              />
              <button
                type="button"
                onClick={handleVoiceSearch}
                aria-label="Voice search"
                className={`absolute right-2 p-1.5 rounded-md ${
                  listening ? 'text-red-500' : 'text-slate-400 hover:text-[#16A34A]'
                }`}
              >
                <Mic className="w-4 h-4" />
              </button>
            </form>
            {trimmedQuery.length > 0 && (
              <div className="max-h-72 overflow-y-auto rounded-xl border border-slate-200 dark:border-[#1A3E2A] bg-white dark:bg-[#0D2B1B] divide-y divide-slate-100 dark:divide-[#1A3E2A]">
                {predictiveMatches.length === 0 ? (
                  <div className="px-4 py-4 text-xs text-slate-500 text-center">{t.noProductsFound}</div>
                ) : (
                  predictiveMatches.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setMobileSearchOpen(false);
                        onNavigate({ view: 'product', slug: item.slug });
                      }}
                      className="w-full px-3 py-2 flex items-center gap-2.5 text-left hover:bg-slate-50 dark:hover:bg-[#072114]"
                    >
                      <div className="w-10 h-10 rounded-md overflow-hidden shrink-0 bg-slate-100 dark:bg-[#072114]">
                        <ProductVisual src={item.primaryImage} alt={item.nameEn} svgKind={item.svgKind} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[12px] font-medium text-slate-900 dark:text-white truncate">
                          {lang === 'bn' ? item.nameBn : item.nameEn}
                        </p>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                          {item.brandName} · <span className="font-mono">{item.sku}</span>
                        </p>
                      </div>
                      <span className="font-mono text-[12px] font-semibold tabular-nums text-[#16A34A] dark:text-[#22C55E] shrink-0">
                        {formatBDT(item.salePrice ?? item.regularPrice, lang)}
                      </span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        )}

        {/* Mobile Slide-Over All Categories Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden fixed inset-0 z-50 flex">
            <div
              className="fixed inset-0 bg-black/55 backdrop-blur-[1px]"
              onClick={() => setMobileMenuOpen(false)}
              aria-hidden="true"
            />
            <aside className="relative w-[84vw] max-w-xs h-[100dvh] bg-white dark:bg-[#05190E] border-r border-slate-200 dark:border-[#1A3E2A] shadow-2xl flex flex-col">
              <div className="px-4 h-14 border-b border-slate-200 dark:border-[#1A3E2A] flex items-center justify-between shrink-0">
                <BrandLogo
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onNavigate({ view: 'home' });
                  }}
                  compact
                />
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close menu"
                  className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-[#0D2B1B]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
                <div>
                  <p className="px-2 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    {t.allCategories}
                  </p>
                  <div className="space-y-1">
                    {rootCategories.map((cat) => {
                      const subs = childrenByParent.get(cat.id) ?? [];
                      const isExpanded = expandedMobileCatId === cat.id;
                      return (
                        <div key={cat.id} className="rounded-lg overflow-hidden">
                          <div className="flex items-center">
                            <button
                              type="button"
                              onClick={() => {
                                setMobileMenuOpen(false);
                                onNavigate({ view: 'catalog', categorySlug: cat.slug });
                              }}
                              className="flex-1 px-2.5 py-2.5 text-left text-[13px] font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-[#0D2B1B]"
                            >
                              {lang === 'bn' ? cat.nameBn : cat.nameEn}
                            </button>
                            {subs.length > 0 && (
                              <button
                                type="button"
                                onClick={() => setExpandedMobileCatId(isExpanded ? null : cat.id)}
                                aria-label={`Toggle ${cat.nameEn} sub-categories`}
                                className="p-2.5 text-slate-400 hover:text-[#16A34A]"
                              >
                                <ChevronDown
                                  className={`w-4 h-4 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                                />
                              </button>
                            )}
                          </div>
                          {isExpanded && subs.length > 0 && (
                            <div className="pl-4 pb-2 space-y-0.5 bg-slate-50/70 dark:bg-[#0D2B1B]/60">
                              {subs.map((sub) => (
                                <button
                                  key={sub.id}
                                  type="button"
                                  onClick={() => {
                                    setMobileMenuOpen(false);
                                    onNavigate({ view: 'catalog', categorySlug: sub.slug });
                                  }}
                                  className="w-full px-2.5 py-2 text-left text-[12px] text-slate-600 dark:text-emerald-100/80 hover:text-[#16A34A]"
                                >
                                  {lang === 'bn' ? sub.nameBn : sub.nameEn}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        onNavigate({ view: 'catalog', categorySlug: 'deals' });
                      }}
                      className="w-full px-2.5 py-2.5 text-left text-[13px] font-bold text-[#16A34A] dark:text-[#22C55E] rounded-lg hover:bg-emerald-50 dark:hover:bg-[#0D2B1B]"
                    >
                      {lang === 'bn' ? 'অফার ও ডিলস' : 'Daily Deals & Offers'}
                    </button>
                  </div>
                </div>

                <div className="border-t border-slate-200 dark:border-[#1A3E2A] pt-3 space-y-2">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onNavigate({ view: 'sellers' });
                    }}
                    className="w-full py-2.5 px-3 rounded-lg text-left text-sm font-medium bg-slate-50 dark:bg-[#0D2B1B] text-slate-800 dark:text-slate-100"
                  >
                    {lang === 'bn' ? 'ভেরিফায়েড সেলারসমূহ' : 'Verified Sellers'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onNavigate({ view: 'become_vendor' });
                    }}
                    className="w-full py-2.5 px-3 rounded-lg text-left text-sm font-medium bg-slate-50 dark:bg-[#0D2B1B] text-slate-800 dark:text-slate-100"
                  >
                    {lang === 'bn' ? 'বিক্রেতা হন' : 'Become a Vendor'}
                  </button>
                </div>

                <div className="space-y-2 pt-1">
                  {(user?.role === 'moderator' || user?.role === 'staff' || user?.role === 'admin') && (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        onNavigate({ view: 'moderator', tab: 'orders' });
                      }}
                      className="w-full py-2.5 rounded-lg bg-amber-100 dark:bg-amber-900/30 text-amber-800 dark:text-amber-300 font-semibold text-sm"
                    >
                      Moderator Panel
                    </button>
                  )}
                  {(user?.role === 'vendor' || user?.role === 'admin') && (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        onNavigate({ view: 'vendor', tab: 'overview' });
                      }}
                      className="w-full py-2.5 rounded-lg bg-emerald-100 dark:bg-[#163E28] text-[#15803D] dark:text-[#22C55E] font-semibold text-sm"
                    >
                      Vendor Desk
                    </button>
                  )}
                  {user?.role === 'admin' && (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        onNavigate({ view: 'admin', tab: 'overview' });
                      }}
                      className="w-full py-2.5 rounded-lg bg-[#DCFCE7] text-[#15803D] font-semibold text-sm"
                    >
                      {t.adminPanel}
                    </button>
                  )}
                </div>
              </div>
            </aside>
          </div>
        )}
      </header>
    </div>
  );
}
