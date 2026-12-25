import { useEffect, useState } from 'react';
import { Cookie } from 'lucide-react';
import type { Language } from '../shared/types.ts';

const COOKIE_KEY = 'dsb_cookie_consent_v1';

interface CookieBannerProps {
  lang: Language;
}

export function CookieBanner({ lang }: CookieBannerProps) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(COOKIE_KEY);
      if (!saved) {
        setVisible(true);
      }
    } catch {
      setVisible(false);
    }
  }, []);

  const choose = (value: 'all' | 'essential') => {
    try {
      window.localStorage.setItem(COOKIE_KEY, value);
    } catch {
      // ignore storage restrictions
    }
    setVisible(false);
  };

  if (!visible) return null;

  return (
    <div className="no-print fixed bottom-[72px] md:bottom-4 left-3 right-3 z-40 max-w-2xl mx-auto">
      <div className="bg-[#05190E]/95 backdrop-blur-md text-white border border-[#1A3E2A] rounded-2xl px-3.5 py-2.5 sm:p-4 shadow-2xl flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-4">
        <div className="flex items-center gap-2.5 flex-1 min-w-0">
          <Cookie className="w-4 h-4 sm:w-5 sm:h-5 text-[#22C55E] shrink-0" />
          <p className="text-[11px] sm:text-[13px] text-emerald-100/85 leading-snug line-clamp-2 sm:line-clamp-none">
            {lang === 'bn'
              ? 'কার্ট, ভাষা ও থিম সংরক্ষণে DigiShop কুকি ব্যবহার করে।'
              : 'DigiShop uses cookies to save your cart, language, and theme preferences.'}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0 justify-end">
          <button
            type="button"
            onClick={() => choose('essential')}
            className="px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-lg text-[11px] sm:text-xs font-medium border border-[#23543A] text-emerald-100 hover:bg-[#0D2B1B] whitespace-nowrap transition-colors"
          >
            {lang === 'bn' ? 'প্রয়োজনীয়' : 'Essential'}
          </button>
          <button
            type="button"
            onClick={() => choose('all')}
            className="px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-lg text-[11px] sm:text-xs font-semibold bg-[#16A34A] hover:bg-[#15803D] text-white whitespace-nowrap transition-colors"
          >
            {lang === 'bn' ? 'সব গ্রহণ' : 'Accept all'}
          </button>
        </div>
      </div>
    </div>
  );
}
