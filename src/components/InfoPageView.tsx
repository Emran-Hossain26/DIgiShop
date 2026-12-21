import { useState } from 'react';
import { ArrowLeft, CheckCircle2, FileText, Mail, MapPin, Phone, ShieldCheck, Store } from 'lucide-react';
import type { ActiveRoute, Language, PromoSettings } from '../shared/types.ts';

interface InfoPageContent {
  titleEn: string;
  titleBn: string;
  category: string;
  paragraphs: string[];
  bullets?: string[];
  warrantyTool?: boolean;
}

const INFO_PAGES: Record<string, InfoPageContent> = {
  'about-us': {
    titleEn: 'About DigiShop',
    titleBn: 'DigiShop সম্পর্কে',
    category: 'Company',
    paragraphs: [
      'DigiShop is a Bangladesh-based multi-vendor e-commerce marketplace focused exclusively on genuine IT gear, GaN chargers, car dash cameras, power banks, TWS audio, smart watches, and everyday tech accessories.',
      'We connect buyers with DigiShop Official inventory and verified independent sellers across Dhaka, Chattogram, Sylhet, and beyond—backed by transparent warranty terms and fast Cash on Delivery.',
    ],
    bullets: [
      'Direct partnerships with verified local gadget importers and authorized dealers.',
      'Smart order splitting so every seller dispatches directly to your doorstep.',
      'Need business software or digital licenses? Visit our sister platform www.digishebabd.com.',
    ],
  },
  'contact-us': {
    titleEn: 'Contact Us',
    titleBn: 'যোগাযোগ করুন',
    category: 'Company',
    paragraphs: [
      'Our customer support and seller onboarding desk operates Saturday through Thursday from 10:00 AM to 8:00 PM (BST).',
    ],
    bullets: [
      'Support Hotline & WhatsApp: +8801924437817',
      'Email: engremran.it@gmail.com',
      'Office Address: Kawran Bazar, Dhaka, Bangladesh',
    ],
  },
  faq: {
    titleEn: 'Frequently Asked Questions',
    titleBn: 'সাধারণ জিজ্ঞাসা',
    category: 'Company',
    paragraphs: ['Quick answers to the most common questions about ordering, delivery, and selling on DigiShop.'],
    bullets: [
      'How long does delivery take? Inside Dhaka: same-day or 24 hours. Outside Dhaka: 2–4 business days.',
      'Can I pay Cash on Delivery? Yes, pay cash after checking the parcel anywhere in Bangladesh.',
      'How does Free Delivery work? Orders meeting either a seller threshold (e.g., ৳2,000) or the platform threshold unlock free delivery automatically.',
      'Are products from partner sellers authentic? Every vendor passes NID/Trade License review before their products go live.',
    ],
  },
  career: {
    titleEn: 'Career — Join Our Team',
    titleBn: 'ক্যারিয়ার — আমাদের দলে যোগ দিন',
    category: 'Company',
    paragraphs: [
      'We are building fast, transparent tech retail in Bangladesh. Send your CV to engremran.it@gmail.com with the position name in the subject line.',
    ],
    bullets: [
      'Operations & Vendor Onboarding Executive (Dhaka)',
      'Customer Support & Warranty Specialist (Hybrid)',
      'Digital Merchandising & Content Creator (Kawran Bazar)',
    ],
  },
  sitemap: {
    titleEn: 'Sitemap',
    titleBn: 'সাইটম্যাপ',
    category: 'Company',
    paragraphs: ['Navigate quickly to key areas of DigiShop.'],
    bullets: [
      'Storefront Home · All Categories Catalog · Daily Deals',
      'Our Verified Sellers Directory · Become a Vendor / Seller',
      'Customer Dashboard · Vendor Desk · Warranty & Authenticity Help Center',
      'All Policies: Cancellation, Terms, Refund, Privacy, Warranty, Exchange, Delivery, EMI & Pre-Order',
    ],
  },
  'verify-authenticity': {
    titleEn: 'Verify Product Authenticity',
    titleBn: 'পণ্যের আসলতা যাচাই করুন',
    category: 'Help Center',
    paragraphs: [
      'Enter your DigiShop Order Code or Product Serial/SKU below to check official warranty and authenticity records.',
    ],
    warrantyTool: true,
  },
  'activate-warranty': {
    titleEn: 'Activate Warranty',
    titleBn: 'ওয়ারেন্টি অ্যাক্টিভেট করুন',
    category: 'Help Center',
    paragraphs: [
      'Register your purchased gadget using your order code or invoice number to lock in your replacement warranty window.',
    ],
    warrantyTool: true,
  },
  'check-warranty': {
    titleEn: 'Check Warranty Status',
    titleBn: 'ওয়ারেন্টি স্ট্যাটাস দেখুন',
    category: 'Help Center',
    paragraphs: [
      'Look up active warranty coverage for any item purchased from DigiShop Official or our verified sellers.',
    ],
    warrantyTool: true,
  },
  'claim-warranty': {
    titleEn: 'Claim Warranty',
    titleBn: 'ওয়ারেন্টি ক্লেইম',
    category: 'Help Center',
    paragraphs: [
      'To claim a warranty replacement, keep the original box, DigiShop invoice/order code, and warranty sticker intact.',
    ],
    bullets: [
      'Step 1: Contact +8801924437817 (WhatsApp) or email engremran.it@gmail.com with a short video of the issue.',
      'Step 2: Drop off at our Kawran Bazar service point or ship via Steadfast/Pathao courier.',
      'Step 3: Standard technical inspection takes 3–7 business days.',
    ],
  },
  'corporate-order': {
    titleEn: 'Corporate & Bulk Orders',
    titleBn: 'কর্পোরেট ও বাল্ক অর্ডার',
    category: 'Help Center',
    paragraphs: [
      'Equip your office with GaN chargers, keyboards, mice, Wi-Fi 6 routers, USB-C hubs, and dash cams with VAT invoices and volume pricing.',
    ],
    bullets: [
      'Dedicated account manager and priority Kawran Bazar dispatch.',
      'Custom corporate quotes within 4 business hours.',
      'Contact engremran.it@gmail.com or call +8801924437817.',
    ],
  },
  announcement: {
    titleEn: 'Marketplace Announcements',
    titleBn: 'মার্কেটপ্লেস ঘোষণাবলী',
    category: 'Help Center',
    paragraphs: [
      'DigiShop has officially launched its Multi-Vendor Marketplace! Verified electronics sellers across Bangladesh can now apply to list products and receive instant Telegram order alerts.',
    ],
    bullets: [
      'Use coupon WELCOME10 for 10% off your first order (up to ৳2,000).',
      'New seller applications are reviewed within 24 business hours.',
    ],
  },
  'cancellation-policy': {
    titleEn: 'Cancellation Policy',
    titleBn: 'বাতিলকরণ নীতি',
    category: 'Policy',
    paragraphs: [
      'Orders may be cancelled before the seller marks the sub-order as Packed or Shipped. Once dispatched, please refer to the Exchange or Refund Policy.',
    ],
  },
  'terms-conditions': {
    titleEn: 'Terms & Conditions',
    titleBn: 'শর্তাবলী',
    category: 'Policy',
    paragraphs: [
      'By placing an order or registering as a seller on DigiShop, you agree to provide accurate delivery and contact information. All prices are displayed in Bangladeshi Taka (৳).',
      'DigiShop acts as a marketplace platform connecting buyers with verified sellers. Each seller is responsible for product authenticity, packaging, and timely dispatch of their sub-order.',
    ],
  },
  'refund-policy': {
    titleEn: 'Refund Policy',
    titleBn: 'রিফান্ড নীতি',
    category: 'Policy',
    paragraphs: [
      'Approved refunds for defective, damaged, or unavailable items are processed within 3–7 business days via bKash, Nagad, Rocket, or bank transfer matching your original payment method.',
    ],
  },
  'privacy-policy': {
    titleEn: 'Privacy Policy',
    titleBn: 'প্রাইভেসি পলিসি',
    category: 'Policy',
    paragraphs: [
      'We collect only the contact and shipping information required to fulfill your order and deliver warranty support. Sellers only receive the delivery details relevant to their own sub-order.',
      'We never sell customer data to third parties.',
    ],
  },
  'warranty-policy': {
    titleEn: 'Warranty Policy',
    titleBn: 'ওয়ারেন্টি নীতি',
    category: 'Policy',
    paragraphs: [
      'Official brand and seller warranty durations are stated on every product detail page. Physical damage, water ingress, burn marks, or tampered warranty seals void coverage.',
    ],
  },
  'exchange-policy': {
    titleEn: 'Exchange Policy',
    titleBn: 'এক্সচেঞ্জ নীতি',
    category: 'Policy',
    paragraphs: [
      'Unused items in original sealed packaging may be exchanged within 7 days of delivery. Contact support with your order code and unboxing video to initiate an exchange.',
    ],
  },
  'delivery-policy': {
    titleEn: 'Delivery Policy',
    titleBn: 'ডেলিভারি নীতি',
    category: 'Policy',
    paragraphs: [
      'Inside Dhaka deliveries arrive same-day or within 24 hours. Outside Dhaka deliveries arrive within 2–4 business days via partner couriers.',
      'Smart Delivery Charge automatically applies seller-level free delivery when your cart meets a seller minimum order threshold, or platform-level free delivery inside Dhaka.',
    ],
  },
  'emi-policy': {
    titleEn: 'EMI Policy',
    titleBn: 'ইএমআই নীতি',
    category: 'Policy',
    paragraphs: [
      'Credit card EMI facilities (3 to 12 months) are available on eligible orders above ৳5,000 across major Bangladeshi banks during SSLCommerz card checkout.',
    ],
  },
  'pre-order-policy': {
    titleEn: 'Pre-Order Policy',
    titleBn: 'প্রি-অর্ডার নীতি',
    category: 'Policy',
    paragraphs: [
      'Pre-order items require a partial booking confirmation and typically ship within 10–18 business days after customs clearance.',
    ],
  },
};

interface InfoPageViewProps {
  slug: string;
  lang: Language;
  promo: PromoSettings;
  onNavigate: (route: ActiveRoute) => void;
}

export function InfoPageView({ slug, lang, promo, onNavigate }: InfoPageViewProps) {
  const page = INFO_PAGES[slug] ?? INFO_PAGES['about-us'];
  const [lookupCode, setLookupCode] = useState('');
  const [checkedCode, setCheckedCode] = useState<string | null>(null);

  const handleCheck = (e: React.FormEvent) => {
    e.preventDefault();
    if (!lookupCode.trim()) return;
    setCheckedCode(lookupCode.trim().toUpperCase());
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10">
      <button
        type="button"
        onClick={() => onNavigate({ view: 'home' })}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-emerald-200/80 hover:text-[#16A34A] mb-6"
      >
        <ArrowLeft className="w-4 h-4" />
        {lang === 'bn' ? 'হোমে ফিরে যান' : 'Back to Storefront'}
      </button>

      <div className="bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630] rounded-xl p-6 sm:p-8 shadow-sm">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#16A34A] mb-2">
          <FileText className="w-3.5 h-3.5" />
          {page.category}
        </div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white mb-5">
          {lang === 'bn' ? page.titleBn : page.titleEn}
        </h1>

        <div className="space-y-4 text-sm sm:text-[15px] text-slate-600 dark:text-emerald-100/80 leading-relaxed">
          {page.paragraphs.map((p, idx) => (
            <p key={idx}>{p}</p>
          ))}
        </div>

        {page.bullets && (
          <ul className="mt-6 space-y-2.5 border-t border-slate-100 dark:border-[#1E4630] pt-5">
            {page.bullets.map((b, idx) => (
              <li key={idx} className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-emerald-100/85">
                <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" />
                <span>{b}</span>
              </li>
            ))}
          </ul>
        )}

        {page.warrantyTool && (
          <div className="mt-7 p-5 rounded-xl bg-emerald-50/70 dark:bg-[#072114] border border-emerald-200 dark:border-[#1E4630]">
            <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white text-sm mb-3">
              <ShieldCheck className="w-4 h-4 text-[#16A34A]" />
              {lang === 'bn' ? 'অর্ডার কোড বা সিরিয়াল নম্বর যাচাই' : 'Order Code / Serial Lookup'}
            </div>
            <form onSubmit={handleCheck} className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={lookupCode}
                onChange={(e) => setLookupCode(e.target.value)}
                placeholder="e.g. DG-2026-2041 or DG-CH-A100G"
                className="flex-1 px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-[#245339] bg-white dark:bg-[#0D2B1B] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#16A34A]"
              />
              <button
                type="submit"
                className="px-5 py-2.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-sm font-semibold transition-colors"
              >
                {lang === 'bn' ? 'চেক করুন' : 'Verify Now'}
              </button>
            </form>
            {checkedCode && (
              <div className="mt-4 p-3.5 rounded-lg bg-white dark:bg-[#0D2B1B] border border-emerald-200 dark:border-[#245339] text-sm text-slate-700 dark:text-emerald-100">
                <p className="font-semibold text-[#16A34A]">
                  Reference logged: <span className="font-mono">{checkedCode}</span>
                </p>
                <p className="text-xs mt-1 text-slate-500 dark:text-emerald-200/70">
                  For instant official activation or serial verification, share this code on WhatsApp at{' '}
                  <span className="font-mono">{promo.supportPhone || '+8801924437817'}</span>.
                </p>
              </div>
            )}
          </div>
        )}

        <div className="mt-8 pt-6 border-t border-slate-100 dark:border-[#1E4630] flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500 dark:text-emerald-200/70">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <Phone className="w-3.5 h-3.5 text-[#16A34A]" /> {promo.supportPhone || '+8801924437817'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5 text-[#16A34A]" /> {promo.supportEmail || 'engremran.it@gmail.com'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#16A34A]" /> {promo.address || 'Kawran Bazar, Dhaka'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate({ view: 'become_vendor' })}
            className="inline-flex items-center gap-1.5 font-semibold text-[#16A34A] hover:underline"
          >
            <Store className="w-3.5 h-3.5" />
            Become a Seller
          </button>
        </div>
      </div>
    </div>
  );
}
