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
    <div className="no-print fixed bottom-4 left-4 right-4 z-40 max-w-2xl mx-auto">
      <div className="bg-[#05190E]/95 backdrop-blur-md text-white border border-[#1A3E2A] rounded-2xl p-4 shadow-2xl flex flex-col sm:flex-row sm:items-center gap-4">
        <div className="flex items-start gap-3 flex-1 min-w-0">
          <Cookie className="w-5 h-5 text-[#22C55E] shrink-0 mt-0.5" />
          <p className="text-xs sm:text-[13px] text-emerald-100/85 leading-relaxed">
            {lang === 'bn'
              ? 'DigiShop আপনার কার্ট, ভাষা এবং থিম পছন্দ সংরক্ষণ ও শপিং অভিজ্ঞতা উন্নত করতে কুকি ব্যবহার করে।'
              : 'DigiShop uses cookies to keep your cart, language, and theme preferences saved and improve your shopping experience.'}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => choose('essential')}
            className="px-3.5 py-2 rounded-lg text-xs font-medium border border-[#23543A] text-emerald-100 hover:bg-[#0D2B1B] whitespace-nowrap transition-colors"
          >
            {lang === 'bn' ? 'শুধু প্রয়োজনীয়' : 'Essential only'}
          </button>
          <button
            type="button"
            onClick={() => choose('all')}
            className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#16A34A] hover:bg-[#15803D] text-white whitespace-nowrap transition-colors"
          >
            {lang === 'bn' ? 'সব গ্রহণ করুন' : 'Accept all'}
          </button>
        </div>
      </div>
    </div>
  );
}
