import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { CheckCircle2, RefreshCw } from 'lucide-react';
import { AdminPanel } from './components/AdminPanel.tsx';
import { BecomeVendorView } from './components/BecomeVendorView.tsx';
import { CartDrawer } from './components/CartDrawer.tsx';
import { CatalogView } from './components/CatalogView.tsx';
import { CheckoutView } from './components/CheckoutView.tsx';
import { CookieBanner } from './components/CookieBanner.tsx';
import { CustomerDashboard } from './components/CustomerDashboard.tsx';
import { Footer } from './components/Footer.tsx';
import { HomeView } from './components/HomeView.tsx';
import { InfoPageView } from './components/InfoPageView.tsx';
import { AuthModal, NotifyModal, TrackOrderModal } from './components/Modals.tsx';
import { ModeratorPanel } from './components/ModeratorPanel.tsx';
import { Navbar } from './components/Navbar.tsx';
import { ProductDetailView } from './components/ProductDetailView.tsx';
import { SellersDirectoryView } from './components/SellersDirectoryView.tsx';
import { SellerStoreView } from './components/SellerStoreView.tsx';
import { VendorPanel } from './components/VendorPanel.tsx';
import { apiFetch, getDemoToken, setDemoToken } from './lib/api.ts';
import { auth, logOutFirebase, signInWithGoogle } from './lib/firebase.ts';
import { dict } from './shared/i18n.ts';
import type {
  ActiveRoute,
  BannerDTO,
  BrandDTO,
  CartItem,
  CategoryDTO,
  Language,
  ProductDTO,
  ProductVariantDTO,
  PromoSettings,
  PublicVendorDTO,
  SponsoredSlotDTO,
  TrustBadgeItem,
  UserDTO,
  UserRole,
} from './shared/types.ts';

const CART_STORAGE_KEY = 'dsb_cart_v1';
const THEME_STORAGE_KEY = 'dsb_theme_v1';
const LANG_STORAGE_KEY = 'dsb_lang_v1';

const FALLBACK_PROMO: PromoSettings = {
  enabled: true,
  textEn: 'Use coupon WELCOME10 for 10% off your first order at DigiShop.',
  textBn: 'DigiShop-এ প্রথম অর্ডারে ১০% ছাড়ের জন্য WELCOME10 কুপন ব্যবহার করুন।',
  couponCode: 'WELCOME10',
  dhakaFee: 70,
  outsideDhakaFee: 130,
  freeDhakaThreshold: 5000,
  taglineEn: 'IT Gear, Gadgets & Accessories',
  taglineBn: 'আইটি গিয়ার, গ্যাজেটস ও অ্যাক্সেসরিজ',
  supportPhone: '+8801924437817',
  supportEmail: 'engremran.it@gmail.com',
  address: 'Kawran Bazar, Dhaka, Bangladesh',
  bkashNumber: '01924-437817',
  nagadNumber: '01924-437817',
  rocketNumber: '01924-437817-1',
};

function parseRouteFromPath(): ActiveRoute {
  const path = window.location.pathname;
  if (path.startsWith('/admin')) return { view: 'admin', tab: 'overview' };
  if (path.startsWith('/moderator')) return { view: 'moderator', tab: 'orders' };
  if (path.startsWith('/vendor')) return { view: 'vendor', tab: 'overview' };
  if (path.startsWith('/seller/')) return { view: 'seller', slug: path.replace('/seller/', '') };
  if (path.startsWith('/sellers')) return { view: 'sellers' };
  if (path.startsWith('/become-vendor')) return { view: 'become_vendor' };
  if (path.startsWith('/info/')) return { view: 'info', slug: path.replace('/info/', '') };
  if (path.startsWith('/dashboard')) return { view: 'dashboard', tab: 'orders' };
  if (path.startsWith('/checkout')) return { view: 'checkout' };
  if (path.startsWith('/product/')) return { view: 'product', slug: path.replace('/product/', '') };
  if (path.startsWith('/catalog')) return { view: 'catalog' };
  return { view: 'home' };
}

export default function App() {
  const [lang, setLang] = useState<Language>(() => {
    try {
      return localStorage.getItem(LANG_STORAGE_KEY) === 'bn' ? 'bn' : 'en';
    } catch {
      return 'en';
    }
  });

  // Confirmed preference: Light storefront default with Deep Forest Green hero
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(THEME_STORAGE_KEY) === 'dark';
    } catch {
      return false;
    }
  });

  const [route, setRoute] = useState<ActiveRoute>(() => parseRouteFromPath());
  const [loadingStore, setLoadingStore] = useState(true);
  const [storeError, setStoreError] = useState<string | null>(null);

  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [brands, setBrands] = useState<BrandDTO[]>([]);
  const [vendors, setVendors] = useState<PublicVendorDTO[]>([]);
  const [banners, setBanners] = useState<BannerDTO[]>([]);
  const [promo, setPromo] = useState<PromoSettings>(FALLBACK_PROMO);
  const [trustBadges, setTrustBadges] = useState<TrustBadgeItem[]>([]);
  const [products, setProducts] = useState<ProductDTO[]>([]);
  const [sponsoredSlots, setSponsoredSlots] = useState<SponsoredSlotDTO[]>([]);

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as CartItem[]) : [];
    } catch {
      return [];
    }
  });
  const [cartOpen, setCartOpen] = useState(false);

  const [user, setUser] = useState<UserDTO | null>(null);
  const [wishlistIds, setWishlistIds] = useState<number[]>([]);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [notifyProduct, setNotifyProduct] = useState<ProductDTO | null>(null);
  const [trackOpen, setTrackOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToastMsg(null), 3200);
    return () => clearTimeout(t);
  }, [toastMsg]);

  useEffect(() => {
    const html = document.documentElement;
    if (darkMode) {
      html.classList.add('dark');
    } else {
      html.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, darkMode ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [darkMode]);

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // ignore
    }
  }, [lang]);

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore
    }
  }, [cart]);

  useEffect(() => {
    const onPop = () => setRoute(parseRouteFromPath());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = useCallback((next: ActiveRoute) => {
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    let nextPath = '/';
    if (next.view === 'admin') nextPath = '/admin';
    else if (next.view === 'moderator') nextPath = '/moderator';
    else if (next.view === 'vendor') nextPath = '/vendor';
    else if (next.view === 'seller') nextPath = `/seller/${next.slug}`;
    else if (next.view === 'sellers') nextPath = '/sellers';
    else if (next.view === 'become_vendor') nextPath = '/become-vendor';
    else if (next.view === 'info') nextPath = `/info/${next.slug}`;
    else if (next.view === 'dashboard') nextPath = '/dashboard';
    else if (next.view === 'checkout') nextPath = '/checkout';
    else if (next.view === 'product') nextPath = `/product/${next.slug}`;
    else if (next.view === 'catalog') nextPath = '/catalog';
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
  }, []);

  const loadStorefront = useCallback(async () => {
    setStoreError(null);
    try {
      const data = await apiFetch<{
        categories: CategoryDTO[];
        brands: BrandDTO[];
        vendors?: PublicVendorDTO[];
        banners: BannerDTO[];
        promo: PromoSettings;
        trustBadges: TrustBadgeItem[];
        products: ProductDTO[];
        sponsoredSlots?: SponsoredSlotDTO[];
      }>('/api/storefront');
      setCategories(data.categories);
      setBrands(data.brands);
      setVendors(data.vendors ?? []);
      setBanners(data.banners);
      setPromo(data.promo);
      setTrustBadges(data.trustBadges);
      setProducts(data.products);
      setSponsoredSlots(data.sponsoredSlots ?? []);
    } catch (err) {
      setStoreError(err instanceof Error ? err.message : 'Unable to load storefront.');
    } finally {
      setLoadingStore(false);
    }
  }, []);

  const loadUserWishlist = useCallback(async () => {
    try {
      const res = await apiFetch<{ productIds: number[] }>('/api/customer/wishlist');
      setWishlistIds(res.productIds);
    } catch {
      setWishlistIds([]);
    }
  }, []);

  const syncSession = useCallback(async () => {
    const demoToken = getDemoToken();
    if (demoToken || auth.currentUser) {
      try {
        const res = await apiFetch<{ user: UserDTO }>('/api/auth/me');
        setUser(res.user);
        await loadUserWishlist();
        return;
      } catch {
        if (demoToken) setDemoToken(null);
      }
    }
    setUser(null);
    setWishlistIds([]);
  }, [loadUserWishlist]);

  useEffect(() => {
    loadStorefront();
    const unsub = onAuthStateChanged(auth, () => {
      syncSession();
    });
    return () => unsub();
  }, [loadStorefront, syncSession]);

  const handleGoogleLogin = async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      setDemoToken(null);
      await signInWithGoogle();
      await syncSession();
      setAuthModalOpen(false);
      showToast('Signed in with Google');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleDemoLogin = async (role: UserRole) => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await logOutFirebase().catch(() => {});
      const res = await apiFetch<{ token: string; user: UserDTO }>('/api/auth/demo-login', {
        method: 'POST',
        body: JSON.stringify({ role }),
      });
      setDemoToken(res.token);
      setUser(res.user);
      await loadUserWishlist();
      setAuthModalOpen(false);
      showToast(`Signed in as ${res.user.name}`);
      if (role === 'admin') {
        navigate({ view: 'admin', tab: 'overview' });
      } else if (role === 'vendor') {
        navigate({ view: 'vendor', tab: 'overview' });
      } else if (role === 'moderator' || role === 'staff') {
        navigate({ view: 'moderator', tab: 'orders' });
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Demo sign-in failed.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setDemoToken(null);
    await logOutFirebase().catch(() => {});
    setUser(null);
    setWishlistIds([]);
    if (route.view === 'admin' || route.view === 'moderator' || route.view === 'vendor' || route.view === 'dashboard') {
      navigate({ view: 'home' });
    }
    showToast('Signed out');
  };

  const addToCartInternal = (
    product: ProductDTO,
    variant: ProductVariantDTO | null = null,
    qty = 1,
    openDrawer = true,
  ) => {
    const activeVariant = variant ?? product.variants[0] ?? null;
    const maxStock = activeVariant
      ? Math.min(product.stockQty, activeVariant.stockQty)
      : product.stockQty;
    if (maxStock <= 0) {
      setNotifyProduct(product);
      return;
    }
    const basePrice = product.salePrice ?? product.regularPrice;
    const unitPrice = basePrice + (activeVariant?.priceDelta ?? 0);
    const vId = activeVariant?.id ?? null;

    setCart((prev) => {
      const idx = prev.findIndex((i) => i.productId === product.id && i.variantId === vId);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], quantity: Math.min(maxStock, copy[idx].quantity + qty) };
        return copy;
      }
      return [
        ...prev,
        {
          productId: product.id,
          variantId: vId,
          slug: product.slug,
          nameEn: product.nameEn,
          nameBn: product.nameBn,
          sku: activeVariant?.sku ?? product.sku,
          variantLabel: activeVariant?.label ?? '',
          unitPrice,
          regularPrice: product.regularPrice + (activeVariant?.priceDelta ?? 0),
          quantity: Math.min(maxStock, qty),
          maxStock,
          primaryImage: product.primaryImage,
          svgKind: product.svgKind,
          vendorId: product.vendorId ?? null,
          vendorShopName: product.vendorShopName ?? 'DigiShop Official',
          vendorFreeDeliveryMin: product.vendorFreeDeliveryMin ?? promo.freeDhakaThreshold,
          vendorInsideDhakaFee: product.vendorInsideDhakaFee ?? promo.dhakaFee,
          vendorOutsideDhakaFee: product.vendorOutsideDhakaFee ?? promo.outsideDhakaFee,
        },
      ];
    });

    if (openDrawer) {
      setCartOpen(true);
      showToast(`${lang === 'bn' ? 'কার্টে যোগ হয়েছে' : 'Added to cart'}`);
    }
  };

  const handleBuyNow = (product: ProductDTO, variant: ProductVariantDTO | null = null, qty = 1) => {
    addToCartInternal(product, variant, qty, false);
    navigate({ view: 'checkout' });
  };

  const handleToggleWishlist = async (productId: number) => {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    try {
      const res = await apiFetch<{ wished: boolean }>('/api/customer/wishlist/toggle', {
        method: 'POST',
        body: JSON.stringify({ productId }),
      });
      setWishlistIds((prev) =>
        res.wished ? [...new Set([...prev, productId])] : prev.filter((id) => id !== productId),
      );
      showToast(res.wished ? 'Saved to wishlist' : 'Removed from wishlist');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Wishlist update failed');
    }
  };

  const handleRestockSubmit = async (payload: {
    productId: number;
    contactEmail: string;
    contactPhone: string;
  }) => {
    await apiFetch('/api/restock-alerts', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    showToast(dict[lang].notifySuccess);
  };

  const activeProduct =
    route.view === 'product'
      ? products.find((p) => p.slug === route.slug) ?? null
      : null;

  const relatedProducts = activeProduct
    ? products
        .filter((p) => p.categoryId === activeProduct.categoryId && p.id !== activeProduct.id && p.isActive)
        .slice(0, 4)
    : [];

  return (
    <div className={`min-h-screen flex flex-col bg-white dark:bg-[#072114] text-slate-900 dark:text-slate-100 ${lang === 'bn' ? 'lang-bn' : ''}`}>
      <Navbar
        lang={lang}
        darkMode={darkMode}
        promo={promo}
        categories={categories}
        allProducts={products}
        cartCount={cart.reduce((s, i) => s + i.quantity, 0)}
        wishlistCount={wishlistIds.length}
        user={user}
        activeRoute={route}
        onToggleLang={() => setLang((l) => (l === 'en' ? 'bn' : 'en'))}
        onToggleDark={() => setDarkMode((d) => !d)}
        onNavigate={navigate}
        onOpenCart={() => setCartOpen(true)}
        onOpenAuth={() => setAuthModalOpen(true)}
        onToast={showToast}
      />

      <main className="flex-1">
        {loadingStore ? (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 space-y-6">
            <div className="h-80 rounded-2xl bg-slate-100 dark:bg-[#0D2B1B] animate-pulse" />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-72 rounded-xl bg-slate-100 dark:bg-[#0D2B1B] animate-pulse" />
              ))}
            </div>
          </div>
        ) : storeError ? (
          <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-4">
            <p className="text-base font-semibold text-red-600 dark:text-red-400">{storeError}</p>
            <button
              type="button"
              onClick={loadStorefront}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#16A34A] text-white text-sm font-semibold"
            >
              <RefreshCw className="w-4 h-4" /> Retry
            </button>
          </div>
        ) : route.view === 'home' ? (
          <HomeView
            lang={lang}
            banners={banners}
            trustBadges={trustBadges}
            categories={categories}
            brands={brands}
            products={products}
            sponsoredSlots={sponsoredSlots}
            wishlistIds={wishlistIds}
            onNavigate={navigate}
            onAddToCart={(p) => addToCartInternal(p)}
            onBuyNow={(p) => handleBuyNow(p)}
            onToggleWishlist={handleToggleWishlist}
            onNotifyMe={setNotifyProduct}
          />
        ) : route.view === 'catalog' ? (
          <CatalogView
            key={`${route.categorySlug ?? ''}-${route.brandSlug ?? ''}-${route.vendorSlug ?? ''}-${route.searchQuery ?? ''}`}
            lang={lang}
            categories={categories}
            brands={brands}
            vendors={vendors}
            products={products}
            wishlistIds={wishlistIds}
            initialCategorySlug={route.categorySlug}
            initialBrandSlug={route.brandSlug}
            initialVendorSlug={route.vendorSlug}
            initialSearchQuery={route.searchQuery}
            onNavigate={navigate}
            onAddToCart={(p) => addToCartInternal(p)}
            onBuyNow={(p) => handleBuyNow(p)}
            onToggleWishlist={handleToggleWishlist}
            onNotifyMe={setNotifyProduct}
          />
        ) : route.view === 'sellers' ? (
          <SellersDirectoryView lang={lang} vendors={vendors} onNavigate={navigate} />
        ) : route.view === 'seller' ? (
          <SellerStoreView
            key={route.slug}
            slug={route.slug}
            lang={lang}
            wishlistIds={wishlistIds}
            onNavigate={navigate}
            onAddToCart={(p) => addToCartInternal(p)}
            onBuyNow={(p) => handleBuyNow(p)}
            onToggleWishlist={handleToggleWishlist}
            onNotifyMe={setNotifyProduct}
          />
        ) : route.view === 'become_vendor' ? (
          <BecomeVendorView lang={lang} token={getDemoToken()} onNavigate={navigate} />
        ) : route.view === 'info' ? (
          <InfoPageView slug={route.slug} lang={lang} promo={promo} onNavigate={navigate} />
        ) : route.view === 'vendor' ? (
          user && (user.role === 'vendor' || user.role === 'admin') ? (
            <VendorPanel
              lang={lang}
              initialTab={route.tab}
              categories={categories}
              brands={brands}
              onStorefrontChanged={loadStorefront}
              onNavigate={navigate}
              onToast={showToast}
            />
          ) : (
            <div className="max-w-md mx-auto px-4 py-20 text-center space-y-4">
              <h1 className="font-display font-bold text-2xl">Protected Vendor Desk</h1>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Sign in with the Vendor Demo or Admin account to manage shop products, sub-orders, free delivery rules, and payouts.
              </p>
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="px-5 py-2.5 rounded-lg bg-[#16A34A] text-white font-semibold text-sm"
              >
                Sign In / Switch to Vendor Demo
              </button>
            </div>
          )
        ) : route.view === 'product' && activeProduct ? (
          <ProductDetailView
            key={activeProduct.id}
            product={activeProduct}
            related={relatedProducts}
            lang={lang}
            promo={promo}
            user={user}
            isWished={wishlistIds.includes(activeProduct.id)}
            wishlistIds={wishlistIds}
            onNavigate={navigate}
            onOpenAuth={() => setAuthModalOpen(true)}
            onAddToCart={(p, v, q) => addToCartInternal(p, v, q, true)}
            onBuyNow={handleBuyNow}
            onToggleWishlist={handleToggleWishlist}
            onNotifyMe={setNotifyProduct}
          />
        ) : route.view === 'product' ? (
          <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-4">
            <p className="text-slate-600 dark:text-slate-300">Product not found.</p>
            <button
              type="button"
              onClick={() => navigate({ view: 'home' })}
              className="px-5 py-2.5 rounded-lg bg-[#16A34A] text-white text-sm font-semibold"
            >
              Back to Storefront
            </button>
          </div>
        ) : route.view === 'checkout' ? (
          <CheckoutView
            lang={lang}
            items={cart}
            promo={promo}
            user={user}
            onOrderSuccess={() => {
              setCart([]);
              loadStorefront();
              showToast('Order placed successfully');
            }}
            onNavigate={navigate}
            onToast={showToast}
          />
        ) : route.view === 'dashboard' ? (
          user ? (
            <CustomerDashboard
              user={user}
              lang={lang}
              initialTab={route.tab}
              products={products}
              wishlistIds={wishlistIds}
              onUserUpdated={setUser}
              onLogout={handleLogout}
              onNavigate={navigate}
              onAddToCart={(p) => addToCartInternal(p)}
              onBuyNow={(p) => handleBuyNow(p)}
              onToggleWishlist={handleToggleWishlist}
              onNotifyMe={setNotifyProduct}
              onToast={showToast}
            />
          ) : (
            <div className="max-w-md mx-auto px-4 py-20 text-center space-y-4">
              <h1 className="font-display font-bold text-2xl">Sign in to view your dashboard</h1>
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="px-5 py-2.5 rounded-lg bg-[#16A34A] text-white font-semibold text-sm"
              >
                Sign In / Demo Roles
              </button>
            </div>
          )
        ) : route.view === 'moderator' ? (
          user && (user.role === 'moderator' || user.role === 'staff' || user.role === 'admin') ? (
            <ModeratorPanel
              user={user}
              lang={lang}
              initialTab={route.tab}
              onStorefrontChanged={loadStorefront}
              onExit={() => navigate({ view: 'home' })}
              onToast={showToast}
            />
          ) : (
            <div className="max-w-md mx-auto px-4 py-20 text-center space-y-4">
              <h1 className="font-display font-bold text-2xl">Protected Moderator Desk</h1>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Sign in with the Moderator Demo or Admin account to moderate orders, verify TrxIDs, and reply to Q&A.
              </p>
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="px-5 py-2.5 rounded-lg bg-[#16A34A] text-white font-semibold text-sm"
              >
                Sign In / Switch to Moderator Demo
              </button>
            </div>
          )
        ) : route.view === 'admin' ? (
          user && (user.role === 'admin' || user.role === 'staff') ? (
            <AdminPanel
              user={user}
              lang={lang}
              initialTab={route.tab}
              onStorefrontChanged={loadStorefront}
              onExit={() => navigate({ view: 'home' })}
              onToast={showToast}
            />
          ) : (
            <div className="max-w-md mx-auto px-4 py-20 text-center space-y-4">
              <h1 className="font-display font-bold text-2xl">Protected Admin Route</h1>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Sign in with an Admin account to access full catalog CRUD, CMS controls, RBAC permissions, and audit logs.
              </p>
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="px-5 py-2.5 rounded-lg bg-[#16A34A] text-white font-semibold text-sm"
              >
                Sign In / Switch to Admin Demo
              </button>
            </div>
          )
        ) : null}
      </main>

      <Footer
        lang={lang}
        promo={promo}
        onNavigate={navigate}
        onOpenCart={() => setCartOpen(true)}
        onOpenTrackOrder={() => setTrackOpen(true)}
      />

      <CartDrawer
        open={cartOpen}
        lang={lang}
        items={cart}
        promo={promo}
        onClose={() => setCartOpen(false)}
        onUpdateQty={(productId, variantId, qty) => {
          setCart((prev) =>
            prev.map((it) =>
              it.productId === productId && it.variantId === variantId ? { ...it, quantity: qty } : it,
            ),
          );
        }}
        onRemove={(productId, variantId) => {
          setCart((prev) => prev.filter((it) => !(it.productId === productId && it.variantId === variantId)));
        }}
        onCheckout={() => {
          setCartOpen(false);
          navigate({ view: 'checkout' });
        }}
      />

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onGoogleLogin={handleGoogleLogin}
        onDemoLogin={handleDemoLogin}
        loading={authLoading}
        error={authError}
      />

      <NotifyModal
        product={notifyProduct}
        lang={lang}
        defaultEmail={user?.email ?? ''}
        defaultPhone={user?.phone ?? ''}
        onClose={() => setNotifyProduct(null)}
        onSubmit={handleRestockSubmit}
      />

      <TrackOrderModal open={trackOpen} onClose={() => setTrackOpen(false)} lang={lang} />

      <CookieBanner lang={lang} />

      {toastMsg && (
        <div
          role="status"
          className="no-print fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl bg-[#05190E] text-white border border-[#16A34A]/50 shadow-xl text-sm font-medium flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 text-[#22C55E] shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}
    </div>
  );
}
