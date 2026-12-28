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
import { MobileBottomNav } from './components/MobileBottomNav.tsx';
import { Navbar } from './components/Navbar.tsx';
import { ProductDetailView } from './components/ProductDetailView.tsx';
import { OfflineIndicator, PWAInstallBanner } from './components/PWAInstallBanner.tsx';
import { SellersDirectoryView } from './components/SellersDirectoryView.tsx';
import { SellerStoreView } from './components/SellerStoreView.tsx';
import { VendorInviteView } from './components/VendorInviteView.tsx';
import { VendorPanel } from './components/VendorPanel.tsx';
import { apiFetch, getAuthToken, setAuthToken } from './lib/api.ts';
import {
  injectAnalyticsScripts,
  sendCartHeartbeat,
  trackAddToCart,
  trackBeginCheckout,
  trackPurchase,
  trackViewItem,
} from './lib/analytics.ts';
import {
  auth,
  formatAuthError,
  logOutFirebase,
  signInWithGoogle,
} from './lib/firebase.ts';
import {
  applyPageSeo,
  buildBrandSeo,
  buildCategorySeo,
  buildFaqSeo,
  buildHomeSeo,
  buildProductSeo,
  buildSellerSeo,
} from './lib/seo.ts';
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
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(window.location.search);
  const q = params.get('q') || undefined;
  if (path.startsWith('/admin')) return { view: 'admin', tab: 'overview' };
  if (path.startsWith('/moderator')) return { view: 'moderator', tab: 'orders' };
  if (path === '/vendor-invite' || path === '/vendor/set-password') {
    return { view: 'vendor_invite', token: params.get('token') || '' };
  }
  if (path.startsWith('/vendor')) return { view: 'vendor', tab: 'overview' };
  if (path.startsWith('/seller/')) return { view: 'seller', slug: decodeURIComponent(path.replace('/seller/', '')) };
  if (path === '/sellers') return { view: 'sellers' };
  if (path === '/become-vendor') return { view: 'become_vendor' };
  if (path === '/faq') return { view: 'info', slug: 'faq' };
  if (path === '/about' || path === '/about-us') return { view: 'info', slug: 'about-us' };
  if (path === '/contact' || path === '/contact-us') return { view: 'info', slug: 'contact-us' };
  if (path === '/warranty') return { view: 'info', slug: 'check-warranty' };
  if (path.startsWith('/policies/')) return { view: 'info', slug: decodeURIComponent(path.replace('/policies/', '')) };
  if (path.startsWith('/info/')) return { view: 'info', slug: decodeURIComponent(path.replace('/info/', '')) };
  if (path.startsWith('/dashboard')) return { view: 'dashboard', tab: 'orders' };
  if (path.startsWith('/checkout')) return { view: 'checkout' };
  if (path.startsWith('/product/')) return { view: 'product', slug: decodeURIComponent(path.replace('/product/', '')) };
  if (path.startsWith('/category/')) {
    const parts = path.replace('/category/', '').split('/').filter(Boolean).map(decodeURIComponent);
    return { view: 'catalog', categorySlug: parts[parts.length - 1], searchQuery: q };
  }
  if (path.startsWith('/brand/')) {
    return { view: 'catalog', brandSlug: decodeURIComponent(path.replace('/brand/', '')), searchQuery: q };
  }
  if (path.startsWith('/catalog')) return { view: 'catalog', searchQuery: q };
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
  const [resetToken, setResetToken] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const path = window.location.pathname.replace(/\/+$/, '');
    if (path === '/reset-password') {
      return new URLSearchParams(window.location.search).get('token');
    }
    return null;
  });
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const path = window.location.pathname.replace(/\/+$/, '');
    return path === '/reset-password' && Boolean(new URLSearchParams(window.location.search).get('token'));
  });
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [notifyProduct, setNotifyProduct] = useState<ProductDTO | null>(null);
  const [trackOpen, setTrackOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [activeRating, setActiveRating] = useState<{ slug: string; avgRating: number; reviewCount: number } | null>(null);

  const handleRatingLoaded = useCallback(
    (slug: string, info: { avgRating: number; reviewCount: number }) => {
      setActiveRating({ slug, ...info });
    },
    [],
  );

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
    else if (next.view === 'vendor_invite') nextPath = `/vendor-invite?token=${encodeURIComponent(next.token)}`;
    else if (next.view === 'seller') nextPath = `/seller/${encodeURIComponent(next.slug)}`;
    else if (next.view === 'sellers') nextPath = '/sellers';
    else if (next.view === 'become_vendor') nextPath = '/become-vendor';
    else if (next.view === 'info') {
      if (next.slug === 'faq') nextPath = '/faq';
      else if (next.slug === 'about-us' || next.slug === 'about') nextPath = '/about';
      else if (next.slug === 'contact-us' || next.slug === 'contact') nextPath = '/contact';
      else if (next.slug === 'check-warranty' || next.slug === 'verify-authenticity') nextPath = '/warranty';
      else if (
        next.slug.endsWith('-policy') ||
        next.slug === 'terms-conditions' ||
        ['terms', 'privacy', 'refund', 'delivery', 'warranty', 'cancellation', 'exchange', 'emi', 'pre-order'].includes(next.slug)
      ) {
        nextPath = `/policies/${next.slug}`;
      } else nextPath = `/info/${next.slug}`;
    } else if (next.view === 'dashboard') nextPath = '/dashboard';
    else if (next.view === 'checkout') nextPath = '/checkout';
    else if (next.view === 'product') nextPath = `/product/${encodeURIComponent(next.slug)}`;
    else if (next.view === 'catalog') {
      if (next.categorySlug && next.categorySlug !== 'all' && next.categorySlug !== 'deals') {
        const cat = categories.find((c) => c.slug === next.categorySlug);
        const parent = cat?.parentId ? categories.find((c) => c.id === cat.parentId) : null;
        nextPath = parent
          ? `/category/${encodeURIComponent(parent.slug)}/${encodeURIComponent(cat!.slug)}`
          : `/category/${encodeURIComponent(next.categorySlug)}`;
      } else if (next.brandSlug) {
        nextPath = `/brand/${encodeURIComponent(next.brandSlug)}`;
      } else {
        nextPath = '/catalog';
      }
      if (next.searchQuery) {
        nextPath += `?q=${encodeURIComponent(next.searchQuery)}`;
      }
    }
    const currentFull = `${window.location.pathname}${window.location.search}`;
    if (currentFull !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
  }, [categories]);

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
      injectAnalyticsScripts(data.promo);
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

  const [authRequires2FA, setAuthRequires2FA] = useState(false);

  const syncSession = useCallback(async () => {
    const authToken = getAuthToken();
    if (authToken || auth.currentUser) {
      try {
        const res = await apiFetch<{ user: UserDTO }>('/api/auth/me');
        setUser(res.user);
        await loadUserWishlist();
        return;
      } catch {
        if (authToken) setAuthToken(null);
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

  useEffect(() => {
    if (cart.length === 0) return;
    sendCartHeartbeat({
      items: cart.map((c) => ({ productId: c.productId, name: c.nameEn, qty: c.quantity, price: c.unitPrice })),
      cartTotal: cart.reduce((s, c) => s + c.unitPrice * c.quantity, 0),
      customerName: user?.name,
      customerPhone: user?.phone,
      customerEmail: user?.email,
    });
  }, [cart, user]);

  useEffect(() => {
    if (route.view === 'product') {
      const p = products.find((it) => it.slug === route.slug);
      if (p) {
        trackViewItem({
          id: p.id,
          name: p.nameEn,
          price: p.salePrice ?? p.regularPrice,
          category: p.categoryNameEn,
        });
      }
    } else if (route.view === 'checkout' && cart.length > 0) {
      trackBeginCheckout(
        cart.map((c) => ({ id: c.productId, name: c.nameEn, price: c.unitPrice, qty: c.quantity })),
        cart.reduce((s, c) => s + c.unitPrice * c.quantity, 0),
      );
    }
  }, [route.view, route.view === 'product' ? route.slug : '', products.length]);

  const redirectAfterSignIn = (role: UserRole) => {
    if (role === 'admin') {
      navigate({ view: 'admin', tab: 'overview' });
    } else if (role === 'vendor') {
      navigate({ view: 'vendor', tab: 'overview' });
    } else if (role === 'moderator' || role === 'staff') {
      navigate({ view: 'moderator', tab: 'orders' });
    }
  };

  const handleGoogleLogin = async () => {
    setAuthLoading(true);
    setAuthError(null);
    setAuthRequires2FA(false);
    try {
      setAuthToken(null);
      const cred = await signInWithGoogle();
      const res = await apiFetch<{ user: UserDTO }>('/api/auth/sync', {
        method: 'POST',
        body: JSON.stringify({
          name: cred.user.displayName ?? '',
        }),
      });
      setUser(res.user);
      await loadUserWishlist();
      setAuthModalOpen(false);
      showToast('Signed in with Google');
      redirectAfterSignIn(res.user.role);
    } catch (err) {
      setAuthError(formatAuthError(err));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleEmailSignIn = async (payload: { email: string; password: string; totpCode?: string }) => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await logOutFirebase().catch(() => {});
      const res = await apiFetch<{ token: string; user: UserDTO }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setAuthToken(res.token);
      setAuthRequires2FA(false);
      setUser(res.user);
      await loadUserWishlist();
      setAuthModalOpen(false);
      showToast(`Welcome back, ${res.user.name}`);
      redirectAfterSignIn(res.user.role);
    } catch (err) {
      if (err && typeof err === 'object' && 'requires2FA' in err && (err as { requires2FA?: boolean }).requires2FA) {
        setAuthRequires2FA(true);
      }
      setAuthError(formatAuthError(err));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleEmailSignUp = async (payload: {
    name: string;
    email: string;
    phone?: string;
    password: string;
    becomeVendor?: boolean;
  }) => {
    setAuthLoading(true);
    setAuthError(null);
    setAuthRequires2FA(false);
    try {
      await logOutFirebase().catch(() => {});
      const res = await apiFetch<{
        token: string;
        user: UserDTO;
        becomeVendor?: boolean;
        linkedVendorStatus?: string | null;
        vendorLinkSent?: boolean;
      }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setAuthToken(res.token);
      setUser(res.user);
      await loadUserWishlist();
      setAuthModalOpen(false);
      if (payload.becomeVendor && res.user.role !== 'vendor' && res.user.role !== 'admin') {
        showToast(
          res.vendorLinkSent
            ? 'Account created! Complete your vendor application — we also emailed you a secure link.'
            : 'Account created! Complete your vendor application below.',
        );
        navigate({ view: 'become_vendor' });
      } else {
        showToast(`Account created - welcome, ${res.user.name}!`);
        redirectAfterSignIn(res.user.role);
      }
    } catch (err) {
      setAuthError(formatAuthError(err));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleRefreshCurrentUser = useCallback(async () => {
    try {
      const res = await apiFetch<{ user: UserDTO }>('/api/auth/me');
      setUser(res.user);
      await loadUserWishlist();
    } catch {
      // keep current session state
    }
  }, [loadUserWishlist]);

  const handleVendorInviteActivated = async (sessionToken: string, activatedUser: UserDTO) => {
    setAuthToken(sessionToken);
    setUser(activatedUser);
    await loadUserWishlist();
    showToast(`Welcome to your Vendor Desk, ${activatedUser.name}!`);
    navigate({ view: 'vendor', tab: 'overview' });
  };

  const handleForgotPassword = async (email: string): Promise<string> => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const apiRes = await apiFetch<{ message?: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      return apiRes.message || 'If an account exists with this email, a password reset link has been sent.';
    } catch (err) {
      throw new Error(formatAuthError(err));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleResetPassword = async (token: string, newPassword: string): Promise<string> => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const apiRes = await apiFetch<{ message?: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token, newPassword }),
      });
      setResetToken(null);
      if (window.location.pathname.replace(/\/+$/, '') === '/reset-password') {
        window.history.replaceState({}, '', '/');
      }
      showToast('Password updated! You can now sign in.');
      return apiRes.message || 'Your password has been updated. Please sign in with your new password.';
    } catch (err) {
      throw new Error(formatAuthError(err));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setAuthToken(null);
    setAuthRequires2FA(false);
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

    trackAddToCart({
      id: product.id,
      name: product.nameEn,
      price: unitPrice,
      qty: Math.min(maxStock, qty),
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

  const isFullscreenAdmin = Boolean(
    !loadingStore &&
      !storeError &&
      user &&
      ((route.view === 'admin' && (user.role === 'admin' || user.role === 'staff')) ||
        (route.view === 'vendor' && (user.role === 'vendor' || user.role === 'admin'))),
  );

  useEffect(() => {
    const origin = window.location.origin;
    if (route.view === 'home') {
      applyPageSeo(buildHomeSeo(origin));
    } else if (route.view === 'product' && activeProduct) {
      const ratingInfo =
        activeRating && activeRating.slug === activeProduct.slug
          ? { avgRating: activeRating.avgRating, reviewCount: activeRating.reviewCount }
          : undefined;
      applyPageSeo(buildProductSeo(activeProduct, origin, ratingInfo));
    } else if (route.view === 'catalog') {
      if (route.brandSlug) {
        const brand = brands.find((b) => b.slug === route.brandSlug);
        applyPageSeo(buildBrandSeo(brand?.name || route.brandSlug, route.brandSlug, origin));
      } else if (route.categorySlug && route.categorySlug !== 'deals') {
        const cat = categories.find((c) => c.slug === route.categorySlug) ?? null;
        const parent = cat?.parentId ? categories.find((c) => c.id === cat.parentId) ?? null : null;
        applyPageSeo(buildCategorySeo(cat, parent, origin));
      } else if (route.categorySlug === 'deals') {
        applyPageSeo(buildCategorySeo(null, null, origin, 'Daily Deals & Hot Offers'));
      } else {
        applyPageSeo(buildCategorySeo(null, null, origin, 'All IT Gear & Gadgets'));
      }
    } else if (route.view === 'seller') {
      const seller = vendors.find((v) => v.slug === route.slug);
      if (seller) {
        applyPageSeo(buildSellerSeo(seller, origin));
      }
    } else if (route.view === 'sellers') {
      applyPageSeo({
        title: 'Verified Sellers & Gadget Stores in Bangladesh | DigiShop',
        description: 'Browse verified IT gear and gadget shops across Bangladesh on DigiShop. Safe escrow payments and authentic warranty.',
        canonicalPath: '/sellers',
      });
    } else if (route.view === 'become_vendor') {
      applyPageSeo({
        title: 'Become a Vendor / Seller | DigiShop Marketplace',
        description: 'Start selling IT gear, chargers, dash cams, and gadgets across Bangladesh on DigiShop with low commission and instant payouts.',
        canonicalPath: '/become-vendor',
      });
    } else if (route.view === 'info') {
      if (route.slug === 'faq') {
        applyPageSeo(buildFaqSeo(origin));
      } else {
        const label = route.slug
          .split('-')
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
          .join(' ');
        applyPageSeo({
          title: `${label} | DigiShop Bangladesh`,
          description: `${label} for DigiShop — genuine IT gear, gadgets, and accessories marketplace in Bangladesh.`,
          canonicalPath: window.location.pathname,
        });
      }
    } else if (
      route.view === 'admin' ||
      route.view === 'vendor' ||
      route.view === 'moderator' ||
      route.view === 'dashboard' ||
      route.view === 'checkout'
    ) {
      applyPageSeo({
        title: `${route.view.charAt(0).toUpperCase() + route.view.slice(1)} | DigiShop`,
        description: 'Private DigiShop workspace.',
        robots: 'noindex, nofollow',
      });
    }
  }, [route, activeProduct, activeRating, categories, brands, vendors]);

  return (
    <div className={`min-h-screen flex flex-col bg-white dark:bg-[#072114] text-slate-900 dark:text-slate-100 overflow-x-clip ${lang === 'bn' ? 'lang-bn' : ''}`}>
      <OfflineIndicator lang={lang} />
      {!isFullscreenAdmin && (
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
      )}

      <main className={`flex-1 ${!isFullscreenAdmin ? 'pb-20 md:pb-0' : ''}`}>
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
          <BecomeVendorView
            lang={lang}
            user={user}
            token={getAuthToken()}
            onNavigate={navigate}
            onOpenAuth={() => setAuthModalOpen(true)}
            onRefreshUser={handleRefreshCurrentUser}
          />
        ) : route.view === 'vendor_invite' ? (
          <VendorInviteView
            lang={lang}
            token={route.token}
            onNavigate={navigate}
            onAuthenticated={handleVendorInviteActivated}
          />
        ) : route.view === 'info' ? (
          <InfoPageView slug={route.slug} lang={lang} promo={promo} onNavigate={navigate} />
        ) : route.view === 'vendor' ? (
          user && (user.role === 'vendor' || user.role === 'admin') ? (
            <VendorPanel
              lang={lang}
              darkMode={darkMode}
              user={user}
              initialTab={route.tab}
              categories={categories}
              brands={brands}
              promo={promo}
              onToggleLang={() => setLang((l) => (l === 'en' ? 'bn' : 'en'))}
              onToggleDark={() => setDarkMode((d) => !d)}
              onLogout={handleLogout}
              onStorefrontChanged={loadStorefront}
              onNavigate={navigate}
              onToast={showToast}
            />
          ) : (
            <div className="max-w-md mx-auto px-4 py-20 text-center space-y-4">
              <h1 className="font-display font-bold text-2xl">Protected Vendor Desk</h1>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Sign in with an authorized Vendor or Admin account to manage shop products, sub-orders, free delivery rules, and payouts.
              </p>
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="px-5 py-2.5 rounded-lg bg-[#16A34A] text-white font-semibold text-sm"
              >
                Sign In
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
            onRatingLoaded={(info) => handleRatingLoaded(activeProduct.slug, info)}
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
            onOrderSuccess={(ord) => {
              trackPurchase(
                ord.orderCode,
                ord.totalAmount,
                ord.items.map((i) => ({ id: i.productId ?? i.id, name: i.productNameEn, price: i.unitPrice, qty: i.quantity })),
              );
              setCart([]);
              loadStorefront();
              showToast('Order placed successfully');
            }}
            onNavigate={navigate}
            onOpenAuth={() => setAuthModalOpen(true)}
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
                Sign In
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
                Sign in with an authorized Moderator or Admin account to moderate orders, verify TrxIDs, and reply to Q&A.
              </p>
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="px-5 py-2.5 rounded-lg bg-[#16A34A] text-white font-semibold text-sm"
              >
                Sign In
              </button>
            </div>
          )
        ) : route.view === 'admin' ? (
          user && (user.role === 'admin' || user.role === 'staff') ? (
            <AdminPanel
              user={user}
              lang={lang}
              darkMode={darkMode}
              initialTab={route.tab}
              onToggleLang={() => setLang((l) => (l === 'en' ? 'bn' : 'en'))}
              onToggleDark={() => setDarkMode((d) => !d)}
              onLogout={handleLogout}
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
                Sign In
              </button>
            </div>
          )
        ) : null}
      </main>

      {!isFullscreenAdmin && (
        <Footer
          lang={lang}
          promo={promo}
          onNavigate={navigate}
          onOpenCart={() => setCartOpen(true)}
          onOpenTrackOrder={() => setTrackOpen(true)}
        />
      )}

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
        onClose={() => {
          setAuthModalOpen(false);
          setAuthError(null);
          setAuthRequires2FA(false);
          if (resetToken) {
            setResetToken(null);
            if (window.location.pathname.replace(/\/+$/, '') === '/reset-password') {
              window.history.replaceState({}, '', '/');
            }
          }
        }}
        onGoogleLogin={handleGoogleLogin}
        onEmailSignIn={handleEmailSignIn}
        onEmailSignUp={handleEmailSignUp}
        onForgotPassword={handleForgotPassword}
        onResetPassword={handleResetPassword}
        initialResetToken={resetToken}
        loading={authLoading}
        error={authError}
        requires2FA={authRequires2FA}
        onClearError={() => {
          setAuthError(null);
          setAuthRequires2FA(false);
        }}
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

      <PWAInstallBanner lang={lang} hidden={isFullscreenAdmin} />
      <CookieBanner lang={lang} />

      {!isFullscreenAdmin && (
        <MobileBottomNav
          lang={lang}
          activeRoute={route}
          cartCount={cart.reduce((s, i) => s + i.quantity, 0)}
          user={user}
          onNavigate={navigate}
          onOpenCart={() => setCartOpen(true)}
          onOpenTrackOrder={() => setTrackOpen(true)}
          onOpenAuth={() => setAuthModalOpen(true)}
        />
      )}

      {toastMsg && (
        <div
          role="status"
          className="no-print fixed bottom-[76px] md:bottom-5 right-4 md:right-5 z-50 px-4 py-2.5 rounded-xl bg-[#05190E] text-white border border-[#16A34A]/50 shadow-xl text-sm font-medium flex items-center gap-2 max-w-[calc(100vw-2rem)]"
        >
          <CheckCircle2 className="w-4 h-4 text-[#22C55E] shrink-0" />
          <span className="truncate">{toastMsg}</span>
        </div>
      )}
    </div>
  );
}
