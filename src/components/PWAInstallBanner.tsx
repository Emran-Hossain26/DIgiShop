import { useState } from 'react';
import { Download, PlusSquare, Share, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall.ts';
import type { Language } from '../shared/types.ts';

interface PWAInstallBannerProps {
  lang: Language;
  hidden?: boolean;
}

export function PWAInstallBanner({ lang, hidden = false }: PWAInstallBannerProps) {
  const { canShowInstallBanner, canInstallNatively, isIOS, promptInstall, dismiss } = usePWAInstall();
  const [iosGuideOpen, setIosGuideOpen] = useState(false);

  if (hidden || !canShowInstallBanner) return null;

  const handleInstall = async () => {
    if (canInstallNatively) {
      await promptInstall();
      return;
    }
    if (isIOS) {
      setIosGuideOpen(true);
    }
  };

  return (
    <>
      <div className="no-print fixed left-3 right-3 bottom-[76px] md:bottom-4 md:left-auto md:right-4 md:max-w-sm z-30">
        <div className="flex items-center gap-3 p-2.5 pr-2 rounded-2xl bg-[#05190E]/95 backdrop-blur-md text-white border border-[#1E4630] shadow-2xl">
          <div className="w-10 h-10 rounded-xl overflow-hidden bg-[#05190E] border border-[#22C55E]/30 flex items-center justify-center shrink-0">
            <img
              src="/assets/aistudio/digishop_favicon_5206958b.png"
              alt="DigiShop App"
              className="w-full h-full object-cover scale-[1.52] translate-x-[3.8%]"
            />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-display font-bold leading-tight truncate">
              {lang === 'bn' ? 'DigiShop অ্যাপ ইনস্টল করুন' : 'Install DigiShop App'}
            </p>
            <p className="text-[11px] text-emerald-100/75 leading-tight truncate mt-0.5">
              {lang === 'bn'
                ? 'দ্রুত ব্রাউজিং ও অফলাইন অ্যাক্সেস'
                : 'Faster shopping & offline browsing'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleInstall}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#22C55E] hover:bg-[#16A34A] text-[#05190E] hover:text-white text-[12px] font-bold whitespace-nowrap shrink-0 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            {lang === 'bn' ? 'ইনস্টল' : 'Install'}
          </button>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Dismiss install banner"
            className="w-7 h-7 rounded-lg flex items-center justify-center text-emerald-200/70 hover:text-white hover:bg-[#0D2B1B] shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {iosGuideOpen && (
        <div className="no-print fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-[1px]"
            onClick={() => setIosGuideOpen(false)}
            aria-hidden="true"
          />
          <div className="relative w-full max-w-sm rounded-2xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] p-5 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display font-bold text-base text-slate-900 dark:text-white">
                  {lang === 'bn' ? 'iPhone / iPad-এ ইনস্টল করুন' : 'Install on iPhone / iPad'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-emerald-100/70 mt-0.5">
                  {lang === 'bn'
                    ? 'Safari ব্রাউজারে নিচের ২টি ধাপ অনুসরণ করুন:'
                    : 'Follow these 2 quick steps in Safari:'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIosGuideOpen(false)}
                aria-label="Close guide"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-[#072114]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ol className="space-y-3 text-sm text-slate-700 dark:text-emerald-50">
              <li className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]">
                <span className="w-8 h-8 rounded-lg bg-[#DCFCE7] dark:bg-[#16A34A]/20 text-[#16A34A] dark:text-[#22C55E] flex items-center justify-center shrink-0">
                  <Share className="w-4 h-4" />
                </span>
                <span>
                  {lang === 'bn'
                    ? 'নিচের Share বাটনে ট্যাপ করুন'
                    : 'Tap the Share button in Safari'}
                </span>
              </li>
              <li className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]">
                <span className="w-8 h-8 rounded-lg bg-[#DCFCE7] dark:bg-[#16A34A]/20 text-[#16A34A] dark:text-[#22C55E] flex items-center justify-center shrink-0">
                  <PlusSquare className="w-4 h-4" />
                </span>
                <span>
                  {lang === 'bn'
                    ? 'Add to Home Screen সিলেক্ট করুন'
                    : 'Select "Add to Home Screen"'}
                </span>
              </li>
            </ol>
            <button
              type="button"
              onClick={() => {
                setIosGuideOpen(false);
                dismiss();
              }}
              className="w-full py-2.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-sm font-semibold"
            >
              {lang === 'bn' ? 'বুঝেছি' : 'Got it'}
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export function OfflineIndicator({ lang }: { lang: Language }) {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="no-print fixed top-2 left-1/2 -translate-x-1/2 z-50 px-3.5 py-1.5 rounded-full bg-amber-500 text-[#05190E] shadow-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
    >
      <WifiOff className="w-3.5 h-3.5" />
      <span>{lang === 'bn' ? 'অফলাইন মোড — সংরক্ষিত পেজ দেখছেন' : 'Offline — viewing cached content'}</span>
    </div>
  );
}
