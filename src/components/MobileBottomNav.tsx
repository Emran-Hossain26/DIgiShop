import { Grid2X2, Home, PackageSearch, ShoppingBag, User } from 'lucide-react';
import type { ActiveRoute, Language, UserDTO } from '../shared/types.ts';

interface MobileBottomNavProps {
  lang: Language;
  activeRoute: ActiveRoute;
  cartCount: number;
  user: UserDTO | null;
  onNavigate: (route: ActiveRoute) => void;
  onOpenCart: () => void;
  onOpenTrackOrder: () => void;
  onOpenAuth: () => void;
}

export function MobileBottomNav({
  lang,
  activeRoute,
  cartCount,
  user,
  onNavigate,
  onOpenCart,
  onOpenTrackOrder,
  onOpenAuth,
}: MobileBottomNavProps) {
  const isHome = activeRoute.view === 'home';
  const isCategories = activeRoute.view === 'catalog';
  const isOrders = activeRoute.view === 'dashboard' && activeRoute.tab === 'orders';
  const isAccount =
    activeRoute.view === 'dashboard' ||
    activeRoute.view === 'vendor' ||
    activeRoute.view === 'moderator' ||
    activeRoute.view === 'admin';

  const tabClass = (active: boolean) =>
    `relative flex flex-col items-center justify-center gap-0.5 min-h-[52px] flex-1 px-1 text-[10px] font-semibold transition-colors ${
      active
        ? 'text-[#16A34A] dark:text-[#22C55E]'
        : 'text-slate-500 dark:text-emerald-100/65 hover:text-slate-900 dark:hover:text-white'
    }`;

  return (
    <nav
      aria-label="Mobile navigation"
      className="no-print md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-[#05190E]/95 backdrop-blur-md border-t border-slate-200 dark:border-[#1A3E2A] pb-[env(safe-area-inset-bottom)]"
    >
      <div className="flex items-stretch h-[60px] max-w-lg mx-auto">
        <button
          type="button"
          onClick={() => onNavigate({ view: 'home' })}
          className={tabClass(isHome)}
          aria-current={isHome ? 'page' : undefined}
        >
          {isHome && <span className="absolute top-0 w-7 h-0.5 rounded-full bg-[#16A34A] dark:bg-[#22C55E]" />}
          <Home className="w-5 h-5" />
          <span className="truncate">{lang === 'bn' ? 'হোম' : 'Home'}</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate({ view: 'catalog' })}
          className={tabClass(isCategories)}
          aria-current={isCategories ? 'page' : undefined}
        >
          {isCategories && <span className="absolute top-0 w-7 h-0.5 rounded-full bg-[#16A34A] dark:bg-[#22C55E]" />}
          <Grid2X2 className="w-5 h-5" />
          <span className="truncate">{lang === 'bn' ? 'ক্যাটাগরি' : 'Categories'}</span>
        </button>

        <button
          type="button"
          onClick={onOpenCart}
          className={tabClass(false)}
          aria-label={lang === 'bn' ? 'কার্ট' : 'Cart'}
        >
          <span className="relative flex items-center justify-center">
            <ShoppingBag className="w-5 h-5" />
            {cartCount > 0 && (
              <span className="absolute -top-1.5 -right-2.5 min-w-[17px] h-[17px] px-1 rounded-full bg-[#16A34A] dark:bg-[#22C55E] text-white dark:text-[#05190E] text-[9px] font-mono font-bold flex items-center justify-center tabular-nums">
                {cartCount > 99 ? '99+' : cartCount}
              </span>
            )}
          </span>
          <span className="truncate">{lang === 'bn' ? 'কার্ট' : 'Cart'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (user) {
              onNavigate({ view: 'dashboard', tab: 'orders' });
            } else {
              onOpenTrackOrder();
            }
          }}
          className={tabClass(isOrders)}
          aria-current={isOrders ? 'page' : undefined}
        >
          {isOrders && <span className="absolute top-0 w-7 h-0.5 rounded-full bg-[#16A34A] dark:bg-[#22C55E]" />}
          <PackageSearch className="w-5 h-5" />
          <span className="truncate">{lang === 'bn' ? 'অর্ডার' : 'Orders'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (!user) {
              onOpenAuth();
            } else if (user.role === 'admin' || user.role === 'staff') {
              onNavigate({ view: 'admin', tab: 'overview' });
            } else if (user.role === 'vendor') {
              onNavigate({ view: 'vendor', tab: 'overview' });
            } else if (user.role === 'moderator') {
              onNavigate({ view: 'moderator', tab: 'orders' });
            } else {
              onNavigate({ view: 'dashboard', tab: 'orders' });
            }
          }}
          className={tabClass(isAccount && !isOrders)}
        >
          {isAccount && !isOrders && <span className="absolute top-0 w-7 h-0.5 rounded-full bg-[#16A34A] dark:bg-[#22C55E]" />}
          <User className="w-5 h-5" />
          <span className="truncate">{lang === 'bn' ? 'অ্যাকাউন্ট' : 'Account'}</span>
        </button>
      </div>
    </nav>
  );
}
