import { ExternalLink, Facebook, Mail, MapPin, MessageCircle, Phone, Youtube } from 'lucide-react';
import type { ActiveRoute, Language, PromoSettings } from '../shared/types.ts';
import { BrandLogo } from './BrandLogo.tsx';

interface FooterProps {
  lang: Language;
  promo: PromoSettings;
  onNavigate: (route: ActiveRoute) => void;
  onOpenCart: () => void;
  onOpenTrackOrder: () => void;
}

const COMPANY_LINKS: Array<{ labelEn: string; labelBn: string; slug?: string; action?: 'track' }> = [
  { labelEn: 'About Us', labelBn: 'আমাদের সম্পর্কে', slug: 'about-us' },
  { labelEn: 'Contact Us', labelBn: 'যোগাযোগ করুন', slug: 'contact-us' },
  { labelEn: 'FAQ', labelBn: 'সাধারণ জিজ্ঞাসা', slug: 'faq' },
  { labelEn: 'Order Tracking', labelBn: 'অর্ডার ট্র্যাকিং', action: 'track' },
  { labelEn: 'Career - Join Our Team', labelBn: 'ক্যারিয়ার - দলে যোগ দিন', slug: 'career' },
  { labelEn: 'Sitemap', labelBn: 'সাইটম্যাপ', slug: 'sitemap' },
];

const HELP_CENTER_LINKS: Array<{ labelEn: string; labelBn: string; slug?: string; route?: ActiveRoute; highlight?: boolean }> = [
  { labelEn: 'Verify Product Authenticity', labelBn: 'পণ্যের আসলতা যাচাই', slug: 'verify-authenticity' },
  { labelEn: 'Activate Warranty', labelBn: 'ওয়ারেন্টি অ্যাক্টিভেট করুন', slug: 'activate-warranty' },
  { labelEn: 'Check Warranty Status', labelBn: 'ওয়ারেন্টি স্ট্যাটাস দেখুন', slug: 'check-warranty' },
  { labelEn: 'Claim Warranty', labelBn: 'ওয়ারেন্টি ক্লেইম', slug: 'claim-warranty' },
  { labelEn: 'Corporate Order', labelBn: 'কর্পোরেট অর্ডার', slug: 'corporate-order' },
  { labelEn: 'Become a Vendor / Seller', labelBn: 'ভেন্ডর / সেলার হোন', route: { view: 'become_vendor' }, highlight: true },
  { labelEn: 'Our Verified Sellers', labelBn: 'আমাদের ভেরিফায়েড সেলার', route: { view: 'sellers' } },
  { labelEn: 'Announcement', labelBn: 'ঘোষণাবলী', slug: 'announcement' },
];

const POLICY_LINKS: Array<{ labelEn: string; labelBn: string; slug: string }> = [
  { labelEn: 'Cancellation Policy', labelBn: 'বাতিলকরণ নীতি', slug: 'cancellation' },
  { labelEn: 'Terms & Conditions', labelBn: 'শর্তাবলী', slug: 'terms' },
  { labelEn: 'Refund Policy', labelBn: 'রিফান্ড নীতি', slug: 'refund' },
  { labelEn: 'Privacy Policy', labelBn: 'প্রাইভেসি পলিসি', slug: 'privacy' },
  { labelEn: 'Warranty Policy', labelBn: 'ওয়ারেন্টি নীতি', slug: 'warranty' },
  { labelEn: 'Exchange Policy', labelBn: 'এক্সচেঞ্জ নীতি', slug: 'exchange' },
  { labelEn: 'Delivery Policy', labelBn: 'ডেলিভারি নীতি', slug: 'delivery' },
  { labelEn: 'EMI Policy', labelBn: 'ইএমআই নীতি', slug: 'emi' },
  { labelEn: 'Pre-Order Policy', labelBn: 'প্রি-অর্ডার নীতি', slug: 'pre-order' },
];

export function Footer({
  lang,
  promo,
  onNavigate,
  onOpenCart,
  onOpenTrackOrder,
}: FooterProps) {
  const phone = promo.supportPhone || '+8801924437817';
  const email = promo.supportEmail || 'engremran.it@gmail.com';
  const address = promo.address || 'Kawran Bazar, Dhaka, Bangladesh';
  const waDigits = phone.replace(/[^\d]/g, '') || '8801924437817';

  return (
    <footer className="no-print bg-[#05190E] text-emerald-100/80 border-t border-[#163E28]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-8">
        {/* Column 1: Brand & Sister Link */}
        <div className="space-y-4">
          <BrandLogo
            invert
            showTagline
            taglineText={lang === 'bn' ? promo.taglineBn : promo.taglineEn}
            onClick={() => onNavigate({ view: 'home' })}
          />
          <p className="text-xs sm:text-[13px] text-emerald-100/70 leading-relaxed">
            {lang === 'bn'
              ? 'বাংলাদেশের বিশ্বস্ত মাল্টি-ভেন্ডর আইটি গিয়ার, গ্যাজেট ও অ্যাক্সেসরিজ মার্কেটপ্লেস।'
              : "Bangladesh's trusted multi-vendor marketplace for genuine IT gear, gadgets, and accessories."}
          </p>
          <a
            href="https://www.digishebabd.com"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#22C55E] hover:text-emerald-300 transition-colors"
          >
            {lang === 'bn' ? 'সফটওয়্যার ও ডিজিটাল লাইসেন্স' : 'Business Software & Digital Licenses'}
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <div className="flex items-center gap-2.5 pt-1">
            <a
              href="https://www.facebook.com/shop.digisheba/"
              target="_blank"
              rel="noreferrer"
              aria-label="Facebook"
              className="w-9 h-9 rounded-lg bg-[#0D2B1B] border border-[#1A3E2A] hover:border-[#22C55E] flex items-center justify-center text-emerald-100 hover:text-[#22C55E] transition-colors"
            >
              <Facebook className="w-4 h-4" />
            </a>
            <a
              href="https://www.youtube.com/@digishebabd"
              target="_blank"
              rel="noreferrer"
              aria-label="YouTube"
              className="w-9 h-9 rounded-lg bg-[#0D2B1B] border border-[#1A3E2A] hover:border-[#22C55E] flex items-center justify-center text-emerald-100 hover:text-[#22C55E] transition-colors"
            >
              <Youtube className="w-4 h-4" />
            </a>
            <a
              href={`tel:${phone.replace(/\s+/g, '')}`}
              aria-label="Call DigiShop"
              className="w-9 h-9 rounded-lg bg-[#0D2B1B] border border-[#1A3E2A] hover:border-[#22C55E] flex items-center justify-center text-emerald-100 hover:text-[#22C55E] transition-colors"
            >
              <Phone className="w-4 h-4" />
            </a>
          </div>
        </div>

        {/* Column 2: Company */}
        <div>
          <h3 className="font-display font-semibold text-white text-sm mb-3">
            {lang === 'bn' ? 'কোম্পানি' : 'Company'}
          </h3>
          <ul className="space-y-1.5 text-xs sm:text-[13px] text-emerald-100/70">
            {COMPANY_LINKS.map((item) => (
              <li key={item.labelEn}>
                <button
                  type="button"
                  onClick={() =>
                    item.action === 'track'
                      ? onOpenTrackOrder()
                      : onNavigate({ view: 'info', slug: item.slug! })
                  }
                  className="text-left hover:text-[#22C55E] transition-colors"
                >
                  {lang === 'bn' ? item.labelBn : item.labelEn}
                </button>
              </li>
            ))}
            <li>
              <button
                type="button"
                onClick={onOpenCart}
                className="text-left hover:text-[#22C55E] transition-colors"
              >
                {lang === 'bn' ? 'শপিং কার্ট' : 'Shopping Cart'}
              </button>
            </li>
          </ul>
        </div>

        {/* Column 3: Help Center */}
        <div>
          <h3 className="font-display font-semibold text-white text-sm mb-3">
            {lang === 'bn' ? 'হেল্প সেন্টার' : 'Help Center'}
          </h3>
          <ul className="space-y-1.5 text-xs sm:text-[13px] text-emerald-100/70">
            {HELP_CENTER_LINKS.map((item) => (
              <li key={item.labelEn}>
                <button
                  type="button"
                  onClick={() =>
                    item.route
                      ? onNavigate(item.route)
                      : onNavigate({ view: 'info', slug: item.slug! })
                  }
                  className={`text-left transition-colors ${
                    item.highlight
                      ? 'text-[#22C55E] font-semibold hover:text-emerald-300'
                      : 'hover:text-[#22C55E]'
                  }`}
                >
                  {lang === 'bn' ? item.labelBn : item.labelEn}
                </button>
              </li>
            ))}
          </ul>
        </div>

        {/* Column 4: Policies (Terms & Conditions) */}
        <div>
          <h3 className="font-display font-semibold text-white text-sm mb-3">
            {lang === 'bn' ? 'নীতিমালা (শর্তাবলী)' : 'Policies'}
          </h3>
          <ul className="space-y-1.5 text-xs sm:text-[13px] text-emerald-100/70">
            {POLICY_LINKS.map((item) => (
              <li key={item.slug}>
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'info', slug: item.slug })}
                  className="text-left hover:text-[#22C55E] transition-colors"
                >
                  {lang === 'bn' ? item.labelBn : item.labelEn}
                </button>
              </li>
            ))}
          </ul>
        </div>

        {/* Column 5: Contact & Payments */}
        <div className="space-y-4">
          <div>
            <h3 className="font-display font-semibold text-white text-sm mb-3">
              {lang === 'bn' ? 'যোগাযোগ' : 'Get In Touch'}
            </h3>
            <ul className="space-y-2 text-xs text-emerald-100/80">
              <li className="flex items-center gap-2">
                <Phone className="w-3.5 h-3.5 text-[#22C55E] shrink-0" />
                <a href={`tel:${phone.replace(/\s+/g, '')}`} className="font-mono hover:text-[#22C55E]">
                  {phone}
                </a>
              </li>
              <li className="flex items-center gap-2">
                <Mail className="w-3.5 h-3.5 text-[#22C55E] shrink-0" />
                <a href={`mailto:${email}`} className="hover:text-[#22C55E] break-all">
                  {email}
                </a>
              </li>
              <li className="flex items-start gap-2">
                <MapPin className="w-3.5 h-3.5 text-[#22C55E] shrink-0 mt-0.5" />
                <span>{address}</span>
              </li>
            </ul>
          </div>

          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-200/60 mb-2">
              WE ACCEPT
            </p>
            <div className="flex flex-wrap gap-1.5">
              <span className="px-2 py-1 rounded text-[11px] font-bold bg-[#E2136E] text-white">
                bKash
              </span>
              <span className="px-2 py-1 rounded text-[11px] font-bold bg-[#F6921E] text-[#05190E]">
                Nagad
              </span>
              <span className="px-2 py-1 rounded text-[11px] font-bold bg-[#8C3494] text-white">
                Rocket
              </span>
              <span className="px-2 py-1 rounded text-[11px] font-bold bg-[#0D2B1B] border border-[#23543A] text-white">
                CARD
              </span>
            </div>
          </div>

          <a
            href={`https://wa.me/${waDigits}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-semibold transition-colors"
          >
            <MessageCircle className="w-4 h-4" />
            WhatsApp Chat
          </a>
        </div>
      </div>

      <div className="border-t border-[#163E28] py-4 px-4 sm:px-6 space-y-2">
        {(promo.dbidNumber || promo.tradeLicenseRef || promo.tinRef || promo.officialHotline || promo.supportHoursEn) && (
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-center sm:justify-between gap-2 text-[11px] text-emerald-200/75 pb-2 border-b border-[#163E28]/60">
            <div className="flex flex-wrap items-center gap-2">
              {promo.dbidNumber && (
                <span className="px-2 py-0.5 rounded bg-[#0D2B1B] border border-[#23543A] font-mono text-[#22C55E]">
                  DBID: {promo.dbidNumber}
                </span>
              )}
              {promo.tradeLicenseRef && (
                <span className="px-2 py-0.5 rounded bg-[#0D2B1B] border border-[#1A3E2A] font-mono">
                  Trade Lic: {promo.tradeLicenseRef}
                </span>
              )}
              {promo.tinRef && (
                <span className="px-2 py-0.5 rounded bg-[#0D2B1B] border border-[#1A3E2A] font-mono">
                  e-TIN: {promo.tinRef}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {promo.officialHotline && (
                <span>
                  {lang === 'bn' ? 'হটলাইন:' : 'Hotline:'}{' '}
                  <strong className="font-mono text-white">{promo.officialHotline}</strong>
                </span>
              )}
              {(promo.supportHoursEn || promo.supportHoursBn) && (
                <span>{lang === 'bn' ? (promo.supportHoursBn || promo.supportHoursEn) : (promo.supportHoursEn || promo.supportHoursBn)}</span>
              )}
            </div>
          </div>
        )}
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-emerald-200/55">
          <span>© {new Date().getFullYear()} DigiShop. All rights reserved.</span>
          <span>IT Gear, Gadgets & Accessories · Kawran Bazar, Dhaka</span>
        </div>
      </div>
    </footer>
  );
}
