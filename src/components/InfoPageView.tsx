import { useState } from 'react';
import { ArrowLeft, CheckCircle2, Clock, FileText, Mail, MapPin, Phone, ShieldCheck, Store } from 'lucide-react';
import type { ActiveRoute, Language, PromoSettings } from '../shared/types.ts';

interface InfoPageContent {
  titleEn: string;
  titleBn: string;
  categoryEn: string;
  categoryBn: string;
  paragraphsEn: string[];
  paragraphsBn: string[];
  bulletsEn?: string[];
  bulletsBn?: string[];
  warrantyTool?: boolean;
}

const SLUG_ALIASES: Record<string, string> = {
  about: 'about-us',
  contact: 'contact-us',
  privacy: 'privacy-policy',
  terms: 'terms-conditions',
  refund: 'refund-policy',
  delivery: 'delivery-policy',
  warranty: 'warranty-policy',
  cancellation: 'cancellation-policy',
  exchange: 'exchange-policy',
  emi: 'emi-policy',
  'pre-order': 'pre-order-policy',
};

const INFO_PAGES: Record<string, InfoPageContent> = {
  'about-us': {
    titleEn: 'About DigiShop',
    titleBn: 'DigiShop সম্পর্কে',
    categoryEn: 'Company',
    categoryBn: 'প্রতিষ্ঠান',
    paragraphsEn: [
      'DigiShop is a Bangladesh-based multi-vendor e-commerce marketplace focused exclusively on genuine IT gear, GaN chargers, car dash cameras, power banks, TWS audio, smart watches, and everyday tech accessories.',
      'We connect buyers with DigiShop Official inventory and verified independent sellers across Dhaka, Chattogram, Sylhet, and beyond—backed by transparent warranty terms, escrow protection, and fast Cash on Delivery.',
    ],
    paragraphsBn: [
      'DigiShop বাংলাদেশের একটি বিশ্বস্ত মাল্টি-ভেন্ডর ই-কমার্স মার্কেটপ্লেস, যেখানে আসল আইটি গিয়ার, GaN চার্জার, কার ড্যাশ ক্যাম, পাওয়ার ব্যাংক, TWS ইয়ারবাডস, স্মার্ট ওয়াচ ও প্রয়োজনীয় টেক অ্যাক্সেসরিজ পাওয়া যায়।',
      'আমরা ক্রেতাদের DigiShop Official এবং ভেরিফায়েড বিক্রেতাদের সঙ্গে যুক্ত করি—স্বচ্ছ ওয়ারেন্টি শর্তাবলী, এসক্রো পেমেন্ট সুরক্ষা ও দ্রুত ক্যাশ অন ডেলিভারির নিশ্চয়তাসহ।',
    ],
    bulletsEn: [
      'Direct partnerships with verified local gadget importers and authorized dealers.',
      'Smart order splitting so every seller dispatches directly to your doorstep.',
      'Need business software or digital licenses? Visit our sister platform www.digishebabd.com.',
    ],
    bulletsBn: [
      'ভেরিফায়েড স্থানীয় গ্যাজেট আমদানিকারক ও অনুমোদিত ডিলারদের সঙ্গে সরাসরি অংশীদারিত্ব।',
      'স্মার্ট অর্ডার স্প্লিটিংয়ের মাধ্যমে প্রতিটি বিক্রেতা সরাসরি আপনার ঠিকানায় পার্সেল পাঠান।',
      'বিজনেস সফটওয়্যার বা ডিজিটাল লাইসেন্সের জন্য আমাদের সহায়ক প্ল্যাটফর্ম www.digishebabd.com ভিজিট করুন।',
    ],
  },
  'contact-us': {
    titleEn: 'Contact Us',
    titleBn: 'যোগাযোগ করুন',
    categoryEn: 'Company',
    categoryBn: 'প্রতিষ্ঠান',
    paragraphsEn: [
      'Our customer support, order verification, and after-sales warranty desk is ready to assist you across Bangladesh.',
    ],
    paragraphsBn: [
      'আমাদের কাস্টমার সাপোর্ট, অর্ডার ভেরিফিকেশন এবং আফটার-সেলস ওয়ারেন্টি ডেস্ক সারা বাংলাদেশ থেকে আপনাকে সহায়তা করতে প্রস্তুত।',
    ],
  },
  faq: {
    titleEn: 'Frequently Asked Questions',
    titleBn: 'সাধারণ জিজ্ঞাসা',
    categoryEn: 'Company',
    categoryBn: 'প্রতিষ্ঠান',
    paragraphsEn: [
      'Quick answers to the most common questions about ordering, payments, delivery, warranties, and selling on DigiShop.',
    ],
    paragraphsBn: [
      'DigiShop-এ অর্ডার, পেমেন্ট, ডেলিভারি, ওয়ারেন্টি ও বিক্রেতা হওয়ার বিষয়ে সবচেয়ে সাধারণ প্রশ্নগুলোর দ্রুত উত্তর।',
    ],
    bulletsEn: [
      'How long does delivery take? Inside Dhaka: 24–48 hours. Outside Dhaka: 2–4 business days via Steadfast, Pathao, or RedX.',
      'Can I pay Cash on Delivery? Yes, pay cash after receiving your parcel anywhere in Bangladesh.',
      'Which digital payments are accepted? bKash, Nagad, Rocket, and Card gateways (SSLCommerz / ShurjoPay / aamarPay).',
      'How does Free Delivery work? Orders meeting either a seller threshold or the platform threshold unlock free delivery automatically.',
      'Are products from partner sellers authentic? Every vendor passes NID/Trade License review before listing products.',
    ],
    bulletsBn: [
      'ডেলিভারিতে কত সময় লাগে? ঢাকার ভেতরে ২৪–৪৮ ঘণ্টা এবং ঢাকার বাইরে Steadfast, Pathao বা RedX-এ ২–৪ কার্যদিবস।',
      'ক্যাশ অন ডেলিভারিতে কি অর্ডার করা যায়? হ্যাঁ, বাংলাদেশের যেকোনো প্রান্তে পার্সেল হাতে পেয়ে মূল্য পরিশোধ করতে পারবেন।',
      'কোন ডিজিটাল পেমেন্ট মাধ্যম গ্রহণযোগ্য? bKash, Nagad, Rocket ও কার্ড গেটওয়ে (SSLCommerz / ShurjoPay / aamarPay)।',
      'ফ্রি ডেলিভারি কীভাবে কাজ করে? সেলার বা প্ল্যাটফর্মের নির্ধারিত ন্যূনতম অর্ডার পূরণ করলে স্বয়ংক্রিয়ভাবে ফ্রি ডেলিভারি যুক্ত হয়।',
      'পার্টনার সেলারদের পণ্য কি আসল? প্রতিটি বিক্রেতার NID ও ট্রেড লাইসেন্স যাচাই করে তবেই পণ্য অনুমোদন করা হয়।',
    ],
  },
  career: {
    titleEn: 'Career — Join Our Team',
    titleBn: 'ক্যারিয়ার — আমাদের দলে যোগ দিন',
    categoryEn: 'Company',
    categoryBn: 'প্রতিষ্ঠান',
    paragraphsEn: [
      'We are building fast, transparent tech retail in Bangladesh. Send your CV with the position title in the subject line to our official support email.',
    ],
    paragraphsBn: [
      'আমরা বাংলাদেশে দ্রুত ও স্বচ্ছ টেক রিটেইল প্ল্যাটফর্ম তৈরি করছি। পদের নাম উল্লেখ করে আপনার সিভি আমাদের অফিসিয়াল ইমেইলে পাঠান।',
    ],
    bulletsEn: [
      'Operations & Vendor Onboarding Executive (Dhaka)',
      'Customer Support & Warranty Specialist (Hybrid)',
      'Digital Merchandising & Content Creator (Kawran Bazar)',
    ],
    bulletsBn: [
      'অপারেশনস ও ভেন্ডর অনবোর্ডিং এক্সিকিউটিভ (ঢাকা)',
      'কাস্টমার সাপোর্ট ও ওয়ারেন্টি স্পেশালিস্ট (হাইব্রিড)',
      'ডিজিটাল মার্চেন্ডাইজিং ও কনটেন্ট ক্রিয়েটর (কারওয়ান বাজার)',
    ],
  },
  sitemap: {
    titleEn: 'Sitemap',
    titleBn: 'সাইটম্যাপ',
    categoryEn: 'Company',
    categoryBn: 'প্রতিষ্ঠান',
    paragraphsEn: ['Navigate quickly to key areas of DigiShop.'],
    paragraphsBn: ['DigiShop-এর গুরুত্বপূর্ণ পেজগুলোতে দ্রুত প্রবেশ করুন।'],
    bulletsEn: [
      'Storefront Home · All Categories Catalog · Daily Deals',
      'Our Verified Sellers Directory · Become a Vendor / Seller',
      'Customer Dashboard · Vendor Desk · Warranty & Authenticity Help Center',
      'Policies: Terms, Privacy, Refund, Delivery, Warranty, Cancellation, Exchange, EMI & Pre-Order',
    ],
    bulletsBn: [
      'স্টোরফ্রন্ট হোম · সকল ক্যাটাগরি ক্যাটালগ · ডেইলি ডিলস',
      'ভেরিফায়েড সেলার ডিরেক্টরি · বিক্রেতা হিসেবে যোগ দিন',
      'কাস্টমার ড্যাশবোর্ড · সেলার ডেস্ক · ওয়ারেন্টি ও আসলতা যাচাই',
      'নীতিমালা: শর্তাবলী, প্রাইভেসি, রিফান্ড, ডেলিভারি, ওয়ারেন্টি, বাতিলকরণ, এক্সচেঞ্জ, ইএমআই ও প্রি-অর্ডার',
    ],
  },
  'verify-authenticity': {
    titleEn: 'Verify Product Authenticity',
    titleBn: 'পণ্যের আসলতা যাচাই করুন',
    categoryEn: 'Help Center',
    categoryBn: 'হেল্প সেন্টার',
    paragraphsEn: [
      'Enter your DigiShop Order Code or Product Serial/SKU below to check official warranty and authenticity records.',
    ],
    paragraphsBn: [
      'অফিসিয়াল ওয়ারেন্টি ও আসলতা যাচাই করতে নিচে আপনার DigiShop অর্ডার কোড বা প্রোডাক্ট সিরিয়াল/SKU লিখুন।',
    ],
    warrantyTool: true,
  },
  'activate-warranty': {
    titleEn: 'Activate Warranty',
    titleBn: 'ওয়ারেন্টি অ্যাক্টিভেট করুন',
    categoryEn: 'Help Center',
    categoryBn: 'হেল্প সেন্টার',
    paragraphsEn: [
      'Register your purchased gadget using your order code or invoice number to lock in your replacement warranty window.',
    ],
    paragraphsBn: [
      'আপনার রিপ্লেসমেন্ট ওয়ারেন্টি নিশ্চিত করতে অর্ডার কোড বা ইনভয়েস নম্বর দিয়ে পণ্যটি রেজিস্টার করুন।',
    ],
    warrantyTool: true,
  },
  'check-warranty': {
    titleEn: 'Check Warranty Status',
    titleBn: 'ওয়ারেন্টি স্ট্যাটাস দেখুন',
    categoryEn: 'Help Center',
    categoryBn: 'হেল্প সেন্টার',
    paragraphsEn: [
      'Look up active warranty coverage for any item purchased from DigiShop Official or our verified sellers.',
    ],
    paragraphsBn: [
      'DigiShop Official অথবা ভেরিফায়েড সেলারদের কাছ থেকে কেনা যেকোনো পণ্যের ওয়ারেন্টি স্ট্যাটাস দেখুন।',
    ],
    warrantyTool: true,
  },
  'claim-warranty': {
    titleEn: 'Claim Warranty',
    titleBn: 'ওয়ারেন্টি ক্লেইম',
    categoryEn: 'Help Center',
    categoryBn: 'হেল্প সেন্টার',
    paragraphsEn: [
      'To claim a warranty replacement, keep the original box, DigiShop invoice/order code, and warranty sticker intact.',
    ],
    paragraphsBn: [
      'ওয়ারেন্টি ক্লেইম করার জন্য মূল বক্স, DigiShop ইনভয়েস/অর্ডার কোড ও ওয়ারেন্টি স্টিকার অক্ষত রাখুন।',
    ],
    bulletsEn: [
      'Step 1: Contact our official hotline/WhatsApp or email with a short video showing the issue.',
      'Step 2: Drop off at our Dhaka service point or send via Steadfast/Pathao/RedX courier.',
      'Step 3: Standard technical inspection and resolution takes 3–7 business days.',
    ],
    bulletsBn: [
      'ধাপ ১: সমস্যার একটি সংক্ষিপ্ত ভিডিওসহ আমাদের অফিসিয়াল হটলাইন/হোয়াটসঅ্যাপ বা ইমেইলে যোগাযোগ করুন।',
      'ধাপ ২: আমাদের ঢাকা সার্ভিস পয়েন্টে জমা দিন অথবা Steadfast/Pathao/RedX কুরিয়ারে পাঠান।',
      'ধাপ ৩: কারিগরি যাচাই ও সমাধানে সাধারণত ৩–৭ কার্যদিবস সময় লাগে।',
    ],
  },
  'corporate-order': {
    titleEn: 'Corporate & Bulk Orders',
    titleBn: 'কর্পোরেট ও বাল্ক অর্ডার',
    categoryEn: 'Help Center',
    categoryBn: 'হেল্প সেন্টার',
    paragraphsEn: [
      'Equip your office with GaN chargers, keyboards, mice, Wi-Fi 6 routers, USB-C hubs, and dash cams with VAT invoices and volume pricing.',
    ],
    paragraphsBn: [
      'ভ্যাট ইনভয়েস ও বিশেষ পাইকারি মূল্যে অফিসের জন্য GaN চার্জার, কিবোর্ড, মাউস, রাউটার ও এক্সেসরিজ অর্ডার করুন।',
    ],
    bulletsEn: [
      'Dedicated account manager and priority Dhaka dispatch.',
      'Custom corporate quotes within 4 business hours.',
      'Reach us through our official hotline or support email below.',
    ],
    bulletsBn: [
      'ডেডিকেটেড অ্যাকাউন্ট ম্যানেজার ও অগ্রাধিকারভিত্তিক ডিসপ্যাচ।',
      '৪ কার্যঘণ্টার মধ্যে কাস্টম কর্পোরেট কোটেশন।',
      'নিচের অফিসিয়াল হটলাইন বা ইমেইলে যোগাযোগ করুন।',
    ],
  },
  announcement: {
    titleEn: 'Marketplace Announcements',
    titleBn: 'মার্কেটপ্লেস ঘোষণাবলী',
    categoryEn: 'Help Center',
    categoryBn: 'হেল্প সেন্টার',
    paragraphsEn: [
      'DigiShop has officially launched its Multi-Vendor Marketplace! Verified electronics sellers across Bangladesh can apply to list products and receive instant Telegram order alerts.',
    ],
    paragraphsBn: [
      'DigiShop আনুষ্ঠানিকভাবে মাল্টি-ভেন্ডর মার্কেটপ্লেস চালু করেছে! বাংলাদেশের ভেরিফায়েড ইলেকট্রনিক্স বিক্রেতারা আবেদন করে পণ্য যুক্ত করতে ও তাৎক্ষণিক টেলিগ্রাম অর্ডার অ্যালার্ট পেতে পারেন।',
    ],
    bulletsEn: [
      'Use coupon WELCOME10 for 10% off your first order (up to ৳2,000).',
      'New seller applications are reviewed within 24 business hours.',
    ],
    bulletsBn: [
      'প্রথম অর্ডারে ১০% ছাড়ের জন্য WELCOME10 কুপন ব্যবহার করুন (সর্বোচ্চ ৳২,০০০)।',
      'নতুন বিক্রেতার আবেদন ২৪ কার্যঘণ্টার মধ্যে পর্যালোচনা করা হয়।',
    ],
  },
  'cancellation-policy': {
    titleEn: 'Cancellation Policy',
    titleBn: 'বাতিলকরণ নীতি',
    categoryEn: 'Policy',
    categoryBn: 'নীতিমালা',
    paragraphsEn: [
      'Orders may be cancelled before the seller marks the sub-order as Packed or Shipped. Once dispatched, please refer to the Exchange or Refund Policy.',
    ],
    paragraphsBn: [
      'বিক্রেতা সাব-অর্ডারটি Packed বা Shipped করার আগে অর্ডার বাতিল করা যাবে। পণ্য পাঠানোর পর এক্সচেঞ্জ বা রিফান্ড নীতি প্রযোজ্য হবে।',
    ],
  },
  'terms-conditions': {
    titleEn: 'Terms & Conditions',
    titleBn: 'শর্তাবলী',
    categoryEn: 'Policy',
    categoryBn: 'নীতিমালা',
    paragraphsEn: [
      'By placing an order or registering as a seller on DigiShop, you agree to provide accurate delivery and contact information. All prices are displayed in Bangladeshi Taka (৳).',
      'DigiShop acts as a marketplace platform connecting buyers with verified sellers. Each seller is responsible for product authenticity, packaging, and timely dispatch of their sub-order.',
    ],
    paragraphsBn: [
      'DigiShop-এ অর্ডার করে বা বিক্রেতা হিসেবে নিবন্ধিত হয়ে আপনি সঠিক ডেলিভারি ও যোগাযোগের তথ্য প্রদানে সম্মত হচ্ছেন। সকল মূল্য বাংলাদেশি টাকায় (৳) প্রদর্শিত হয়।',
      'DigiShop ক্রেতা ও ভেরিফায়েড বিক্রেতাদের সংযোগকারী মার্কেটপ্লেস হিসেবে কাজ করে। প্রতিটি বিক্রেতা পণ্যের আসলতা, প্যাকেজিং এবং সময়মতো ডিসপ্যাচের জন্য দায়ী।',
    ],
  },
  'refund-policy': {
    titleEn: 'Return & Refund Policy',
    titleBn: 'রিটার্ন ও রিফান্ড নীতি',
    categoryEn: 'Policy',
    categoryBn: 'নীতিমালা',
    paragraphsEn: [
      'Approved returns and refunds for defective, damaged, wrong, or unavailable items are processed within 3–7 business days via bKash, Nagad, Rocket, or bank transfer matching your original payment method.',
      'Please submit your return request from Account → Orders within 7 days of delivery along with clear photo/video evidence.',
    ],
    paragraphsBn: [
      'ত্রুটিপূর্ণ, ক্ষতিগ্রস্ত, ভুল বা অনুপলব্ধ পণ্যের অনুমোদিত রিফান্ড ৩–৭ কার্যদিবসের মধ্যে আপনার মূল পেমেন্ট মাধ্যম (bKash, Nagad, Rocket বা ব্যাংক ট্রান্সফার) অনুযায়ী প্রক্রিয়াকরণ করা হয়।',
      'পণ্য ডেলিভারির ৭ দিনের মধ্যে অ্যাকাউন্ট → অর্ডার পেজ থেকে ছবি/ভিডিও প্রমাণসহ রিটার্ন অনুরোধ জমা দিন।',
    ],
  },
  'privacy-policy': {
    titleEn: 'Privacy Policy',
    titleBn: 'প্রাইভেসি পলিসি',
    categoryEn: 'Policy',
    categoryBn: 'নীতিমালা',
    paragraphsEn: [
      'We collect only the contact and shipping information required to fulfill your order, issue invoices, and provide warranty support. Sellers only receive the delivery details needed for their specific sub-order.',
      'Vendor private phone numbers, emails, NID, and trade license details are strictly masked from public storefronts. We never sell customer data to third parties.',
    ],
    paragraphsBn: [
      'আমরা কেবল আপনার অর্ডার ডেলিভারি, ইনভয়েস ও ওয়ারেন্টি সহায়তার জন্য প্রয়োজনীয় তথ্য সংগ্রহ করি। বিক্রেতারা শুধু তাদের নিজস্ব সাব-অর্ডারের ডেলিভারি তথ্য দেখতে পান।',
      'বিক্রেতার ব্যক্তিগত ফোন নম্বর, ইমেইল, NID ও ট্রেড লাইসেন্স সাধারণ ক্রেতাদের থেকে সম্পূর্ণ গোপন রাখা হয়। আমরা কখনোই গ্রাহকের তথ্য তৃতীয় পক্ষের কাছে বিক্রি করি না।',
    ],
  },
  'warranty-policy': {
    titleEn: 'Warranty & After-Sales Policy',
    titleBn: 'ওয়ারেন্টি ও আফটার-সেলস নীতি',
    categoryEn: 'Policy',
    categoryBn: 'নীতিমালা',
    paragraphsEn: [
      'Official brand and seller warranty durations are clearly listed on every product detail page. Physical damage, water ingress, burn marks, or tampered warranty seals void coverage.',
    ],
    paragraphsBn: [
      'প্রতিটি পণ্যের বিস্তারিত পেজে অফিসিয়াল ব্র্যান্ড ও সেলার ওয়ারেন্টির মেয়াদ স্পষ্টভাবে উল্লেখ থাকে। ফিজিক্যাল ড্যামেজ, পানি লাগা, পুড়ে যাওয়া বা সিল নষ্ট হলে ওয়ারেন্টি প্রযোজ্য হবে না।',
    ],
  },
  'exchange-policy': {
    titleEn: 'Exchange Policy',
    titleBn: 'এক্সচেঞ্জ নীতি',
    categoryEn: 'Policy',
    categoryBn: 'নীতিমালা',
    paragraphsEn: [
      'Unused items in original sealed packaging may be exchanged within 7 days of delivery. Contact support with your order code and unboxing video to initiate an exchange.',
    ],
    paragraphsBn: [
      'অব্যবহৃত ও মূল সিলকৃত প্যাকেজিংয়ে থাকা পণ্য ডেলিভারির ৭ দিনের মধ্যে এক্সচেঞ্জ করা যাবে। এক্সচেঞ্জ শুরু করতে অর্ডার কোড ও আনবক্সিং ভিডিওসহ সাপোর্টে যোগাযোগ করুন।',
    ],
  },
  'delivery-policy': {
    titleEn: 'Delivery Policy',
    titleBn: 'ডেলিভারি নীতি',
    categoryEn: 'Policy',
    categoryBn: 'নীতিমালা',
    paragraphsEn: [
      'Inside Dhaka deliveries arrive within 24–48 hours. Outside Dhaka deliveries arrive within 2–4 business days via partner couriers (Steadfast, Pathao, or RedX).',
      'Smart Delivery Charge automatically applies seller-level free delivery when your cart meets a seller minimum threshold, or platform-level free delivery inside Dhaka.',
    ],
    paragraphsBn: [
      'ঢাকার ভেতরে ২৪–৪৮ ঘণ্টার মধ্যে এবং ঢাকার বাইরে পার্টনার কুরিয়ার (Steadfast, Pathao বা RedX)-এর মাধ্যমে ২–৪ কার্যদিবসের মধ্যে ডেলিভারি সম্পন্ন হয়।',
      'কার্টে সেলার বা প্ল্যাটফর্মের নির্ধারিত ন্যূনতম অর্ডার পূর্ণ হলে স্মার্ট ডেলিভারি চার্জ স্বয়ংক্রিয়ভাবে ফ্রি ডেলিভারি প্রয়োগ করে।',
    ],
  },
  'emi-policy': {
    titleEn: 'EMI Policy',
    titleBn: 'ইএমআই নীতি',
    categoryEn: 'Policy',
    categoryBn: 'নীতিমালা',
    paragraphsEn: [
      'Credit card EMI facilities (3 to 12 months) are available on eligible orders above ৳5,000 across major Bangladeshi banks when paying via card gateway.',
    ],
    paragraphsBn: [
      '৳৫,০০০-এর বেশি যোগ্য অর্ডারে কার্ড গেটওয়ে দিয়ে পেমেন্ট করলে বাংলাদেশের প্রধান ব্যাংকগুলোর ক্রেডিট কার্ডে ৩ থেকে ১২ মাসের ইএমআই সুবিধা পাওয়া যায়।',
    ],
  },
  'pre-order-policy': {
    titleEn: 'Pre-Order Policy',
    titleBn: 'প্রি-অর্ডার নীতি',
    categoryEn: 'Policy',
    categoryBn: 'নীতিমালা',
    paragraphsEn: [
      'Pre-order items require a partial booking confirmation and typically ship within 10–18 business days after customs clearance.',
    ],
    paragraphsBn: [
      'প্রি-অর্ডার পণ্যের জন্য আংশিক বুকিং নিশ্চিতকরণ প্রয়োজন হয় এবং সাধারণত কাস্টমস ক্লিয়ারেন্সের পর ১০–১৮ কার্যদিবসের মধ্যে শিপ করা হয়।',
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
  const canonicalSlug = SLUG_ALIASES[slug] ?? slug;
  const page = INFO_PAGES[canonicalSlug] ?? INFO_PAGES['about-us'];
  const [lookupCode, setLookupCode] = useState('');
  const [checkedCode, setCheckedCode] = useState<string | null>(null);

  const hotline = promo.officialHotline || promo.supportPhone || '+8801924437817';
  const email = promo.supportEmail || 'engremran.it@gmail.com';
  const address = promo.address || 'Kawran Bazar, Dhaka, Bangladesh';
  const supportHours = lang === 'bn'
    ? (promo.supportHoursBn || 'শনি–বৃহস্পতি, সকাল ৯:০০ – রাত ১০:০০')
    : (promo.supportHoursEn || 'Sat–Thu, 9:00 AM – 10:00 PM');

  const customPolicyText = (() => {
    const p = promo.policies;
    if (!p) return '';
    if (canonicalSlug === 'terms-conditions') return lang === 'bn' ? p.termsBn : p.termsEn;
    if (canonicalSlug === 'delivery-policy') return lang === 'bn' ? p.deliveryBn : p.deliveryEn;
    if (canonicalSlug === 'refund-policy' || canonicalSlug === 'exchange-policy') return lang === 'bn' ? p.returnRefundBn : p.returnRefundEn;
    if (canonicalSlug === 'warranty-policy' || canonicalSlug === 'claim-warranty') return lang === 'bn' ? p.afterSalesBn : p.afterSalesEn;
    return '';
  })();

  const paragraphs = lang === 'bn' ? page.paragraphsBn : page.paragraphsEn;
  const bullets =
    canonicalSlug === 'contact-us'
      ? lang === 'bn'
        ? [
            `সাপোর্ট হটলাইন ও হোয়াটসঅ্যাপ: ${hotline}`,
            `ইমেইল: ${email}`,
            `সাপোর্ট সময়: ${supportHours}`,
            `অফিসের ঠিকানা: ${address}`,
          ]
        : [
            `Support Hotline & WhatsApp: ${hotline}`,
            `Email: ${email}`,
            `Support Hours: ${supportHours}`,
            `Office Address: ${address}`,
          ]
      : lang === 'bn'
        ? page.bulletsBn
        : page.bulletsEn;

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
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-emerald-200/80 hover:text-[#16A34A] mb-6 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#16A34A] rounded-md px-1"
      >
        <ArrowLeft className="w-4 h-4" />
        {lang === 'bn' ? 'হোমে ফিরে যান' : 'Back to Storefront'}
      </button>

      <article className="bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630] rounded-xl p-6 sm:p-8 shadow-sm">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#16A34A] mb-2">
          <FileText className="w-3.5 h-3.5" />
          {lang === 'bn' ? page.categoryBn : page.categoryEn}
        </div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white mb-5">
          {lang === 'bn' ? page.titleBn : page.titleEn}
        </h1>

        {(canonicalSlug === 'about-us' || canonicalSlug === 'contact-us') &&
          (promo.dbidNumber || promo.tradeLicenseRef || promo.tinRef) && (
            <div className="mb-6 p-4 rounded-xl bg-emerald-50/70 dark:bg-[#072114] border border-emerald-200 dark:border-[#1E4630] flex flex-wrap gap-2.5 items-center text-xs">
              <span className="inline-flex items-center gap-1.5 font-bold text-[#15803D] dark:text-[#22C55E]">
                <ShieldCheck className="w-4 h-4" />
                {lang === 'bn' ? 'নিবন্ধিত ই-কমার্স তথ্য' : 'Official Business Compliance'}
              </span>
              {promo.dbidNumber && (
                <span className="px-2.5 py-1 rounded bg-white dark:bg-[#0D2B1B] border border-emerald-200 dark:border-[#245339] font-mono">
                  DBID: {promo.dbidNumber}
                </span>
              )}
              {promo.tradeLicenseRef && (
                <span className="px-2.5 py-1 rounded bg-white dark:bg-[#0D2B1B] border border-emerald-200 dark:border-[#245339] font-mono">
                  Trade Lic: {promo.tradeLicenseRef}
                </span>
              )}
              {promo.tinRef && (
                <span className="px-2.5 py-1 rounded bg-white dark:bg-[#0D2B1B] border border-emerald-200 dark:border-[#245339] font-mono">
                  e-TIN: {promo.tinRef}
                </span>
              )}
            </div>
          )}

        <div className="space-y-4 text-sm sm:text-[15px] text-slate-600 dark:text-emerald-100/80 leading-relaxed whitespace-pre-line">
          {customPolicyText ? (
            <p>{customPolicyText}</p>
          ) : (
            paragraphs.map((p, idx) => <p key={idx}>{p}</p>)
          )}
        </div>

        {bullets && bullets.length > 0 && (
          <ul className="mt-6 space-y-2.5 border-t border-slate-100 dark:border-[#1E4630] pt-5">
            {bullets.map((b, idx) => (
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
                aria-label={lang === 'bn' ? 'অর্ডার কোড বা সিরিয়াল নম্বর' : 'Order code or serial number'}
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
                  {lang === 'bn' ? 'রেফারেন্স নথিভুক্ত হয়েছে:' : 'Reference logged:'}{' '}
                  <span className="font-mono">{checkedCode}</span>
                </p>
                <p className="text-xs mt-1 text-slate-500 dark:text-emerald-200/70">
                  {lang === 'bn'
                    ? `তাৎক্ষণিক ভেরিফিকেশন বা অ্যাক্টিভেশনের জন্য এই কোডটি WhatsApp-এ পাঠান: ${hotline}`
                    : `For instant official activation or serial verification, share this code on WhatsApp at ${hotline}.`}
                </p>
              </div>
            )}
          </div>
        )}

        <div className="mt-8 pt-6 border-t border-slate-100 dark:border-[#1E4630] flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500 dark:text-emerald-200/70">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <Phone className="w-3.5 h-3.5 text-[#16A34A]" /> {hotline}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5 text-[#16A34A]" /> {email}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[#16A34A]" /> {supportHours}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#16A34A]" /> {address}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate({ view: 'become_vendor' })}
            className="inline-flex items-center gap-1.5 font-semibold text-[#16A34A] hover:underline"
          >
            <Store className="w-3.5 h-3.5" />
            {lang === 'bn' ? 'বিক্রেতা হোন' : 'Become a Seller'}
          </button>
        </div>
      </article>
    </div>
  );
}
