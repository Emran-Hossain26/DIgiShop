import { ArrowRight, BadgeCheck, MapPin, Package, ShoppingBag, Star, Store, Truck } from 'lucide-react';
import type { ActiveRoute, Language, PublicVendorDTO } from '../shared/types.ts';

interface SellersDirectoryViewProps {
  lang: Language;
  vendors: PublicVendorDTO[];
  onNavigate: (route: ActiveRoute) => void;
}

export function SellersDirectoryView({ lang, vendors, onNavigate }: SellersDirectoryViewProps) {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
      <div className="bg-[#05190E] border border-[#1A3E2A] rounded-2xl p-6 sm:p-8 mb-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#22C55E] mb-2">
            {lang === 'bn' ? 'ডিজিশপ মাল্টি-ভেন্ডর মার্কেটপ্লেস' : 'DigiShop Multi-Vendor Marketplace'}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
            {lang === 'bn' ? 'আমাদের ভেরিফায়েড সেলারগণ' : 'Our Verified Sellers'}
          </h1>
          <p className="text-sm text-emerald-100/75 mt-2 max-w-2xl">
            {lang === 'bn'
              ? 'প্রতিটি সেলার যাচাইকৃত। সরাসরি সেলারের শপ ভিজিট করুন এবং ফ্রি ডেলিভারি অফার উপভোগ করুন। ক্রেতা সুরক্ষার জন্য যোগাযোগ প্ল্যাটফর্মের মাধ্যমে পরিচালিত হয়।'
              : 'Every partner shop is manually reviewed and protected by DigiShop escrow delivery. Browse individual storefronts and unlock seller-specific free delivery.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate({ view: 'become_vendor' })}
          className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-sm font-semibold transition-colors shrink-0"
        >
          <Store className="w-4 h-4" />
          {lang === 'bn' ? 'বিক্রেতা হিসেবে যোগ দিন' : 'Become a Vendor'}
        </button>
      </div>

      {vendors.length === 0 ? (
        <div className="text-center py-16 bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630] rounded-xl text-slate-500 dark:text-emerald-200/70">
          No verified sellers available yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {vendors.map((v) => (
            <div
              key={v.id}
              className="bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630] rounded-xl p-5 flex flex-col justify-between hover:border-[#16A34A] transition-colors shadow-sm"
            >
              <div>
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-xl bg-emerald-100 dark:bg-[#163E28] text-[#16A34A] flex items-center justify-center shrink-0 overflow-hidden">
                      {v.logoUrl ? (
                        <img src={v.logoUrl} alt={v.shopName} className="w-full h-full object-cover" />
                      ) : (
                        <Store className="w-5 h-5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <h2 className="font-display font-bold text-slate-900 dark:text-white text-base flex items-center gap-1.5 truncate">
                        <span className="truncate">{v.shopName}</span>
                        {v.isVerified && <BadgeCheck className="w-4 h-4 text-[#16A34A] shrink-0" />}
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-emerald-200/70 flex items-center gap-1 mt-0.5 truncate">
                        <MapPin className="w-3 h-3 shrink-0" />
                        {v.cityArea || 'Dhaka'}
                      </p>
                    </div>
                  </div>
                  <div className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600 dark:text-amber-400 tabular-nums shrink-0">
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                    {(v.rating / 10).toFixed(1)}
                  </div>
                </div>

                {v.bannerNote && (
                  <p className="text-xs sm:text-[13px] text-slate-600 dark:text-emerald-100/75 leading-relaxed mb-4">
                    {v.bannerNote}
                  </p>
                )}

                <div className="grid grid-cols-3 gap-2 text-xs pt-3 border-t border-slate-100 dark:border-[#1E4630]">
                  <div className="flex items-center gap-1 text-slate-600 dark:text-emerald-100/80 tabular-nums">
                    <Package className="w-3.5 h-3.5 text-[#16A34A] shrink-0" />
                    <span>{v.productCount} Items</span>
                  </div>
                  <div className="flex items-center gap-1 text-slate-600 dark:text-emerald-100/80 tabular-nums">
                    <ShoppingBag className="w-3.5 h-3.5 text-[#16A34A] shrink-0" />
                    <span>{(v.totalSold ?? 0).toLocaleString()} Sold</span>
                  </div>
                  <div className="flex items-center gap-1 text-emerald-700 dark:text-emerald-300 tabular-nums">
                    <Truck className="w-3.5 h-3.5 text-[#16A34A] shrink-0" />
                    <span>৳{v.freeDeliveryMinOrder.toLocaleString()}+</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onNavigate({ view: 'seller', slug: v.slug })}
                className="mt-5 w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-emerald-50 dark:bg-[#123622] hover:bg-[#16A34A] text-[#16A34A] dark:text-[#22C55E] hover:text-white text-sm font-semibold transition-colors"
              >
                {lang === 'bn' ? 'শপ ভিজিট করুন' : 'Visit Shop'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
