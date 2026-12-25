import { eq, inArray } from 'drizzle-orm';
import { db } from './index.ts';
import {
  DEFAULT_ADMIN_PERMISSIONS,
  DEFAULT_CUSTOMER_PERMISSIONS,
  DEFAULT_MODERATOR_PERMISSIONS,
  DEFAULT_STAFF_PERMISSIONS,
  DEFAULT_VENDOR_PERMISSIONS,
  addresses,
  auditLogs,
  brands,
  categories,
  cmsBanners,
  coupons,
  notificationLogs,
  orderItems,
  orders,
  productQuestions,
  productReviews,
  productVariants,
  products,
  restockAlerts,
  returnRequests,
  siteSettings,
  sponsoredSlots,
  users,
  vendorPayouts,
  vendorSubOrders,
  vendors,
} from './schema.ts';

let seedPromise: Promise<void> | null = null;
const SEED_VERSION = 'digishop_v6_marketplace_trust';

export const DEFAULT_BOOST_PRICING = {
  hero_banner: { '3': 1500, '7': 3000, '30': 9000 },
  flash_sale: { '3': 900, '7': 1800, '30': 5500 },
  featured_product: { '3': 600, '7': 1200, '30': 3600 },
  category_spotlight: { '3': 500, '7': 1000, '30': 3000 },
};

export const HERO_IMG_GAMING = '/src/assets/images/hero_gaming_combo_1797953971654.jpg';
export const HERO_IMG_SECURITY = '/src/assets/images/hero_security_cameras_1797953972030.jpg';
export const HERO_IMG_FLAGSHIP = '/src/assets/images/hero_flagship_it_1797953973161.jpg';
export const HERO_IMG_WEARABLES = '/src/assets/images/hero_wearables_audio_1797953969914.jpg';
export const HERO_IMG_POWER = '/src/assets/images/hero_power_storage_1797953974405.jpg';

export const HERO_IMG_1 = HERO_IMG_FLAGSHIP;
export const HERO_IMG_2 = HERO_IMG_WEARABLES;
export const IMG_DASHCAM = '/src/assets/images/product_dashcam_4k_1797843757950.jpg';
export const IMG_CHARGER = '/src/assets/images/product_gan_charger_1797843757646.jpg';
export const IMG_POWERBANK = '/src/assets/images/product_powerbank_pd_1797843757469.jpg';
export const IMG_TWS = '/src/assets/images/product_tws_earbuds_1797843758939.jpg';

export const DEFAULT_HERO_BANNERS = [
  {
    badgeType: 'seasonal' as const,
    kickerEn: 'Seasonal Combo Offer',
    kickerBn: 'সিজনাল কম্বো অফার',
    titleEn: 'Complete Your Pro Gaming Setup.',
    titleBn: 'আপনার প্রো গেমিং সেটআপ সম্পূর্ণ করুন।',
    subtitleEn:
      'Wireless gaming joystick, RGB gaming mouse, extended mousepad, mechanical keyboard & wireless gaming headset in one power bundle.',
    subtitleBn:
      'ওয়্যারলেস গেমিং জয়স্টিক, RGB মাউস, এক্সটেন্ডেড মাউসপ্যাড, মেকানিক্যাল কীবোর্ড ও ওয়্যারলেস গেমিং হেডসেট — এক পাওয়ার বান্ডেলে।',
    ctaLabelEn: 'Shop Gaming Combo',
    ctaLabelBn: 'গেমিং কম্বো কিনুন',
    ctaTarget: 'gaming-components',
    secondaryCtaLabelEn: 'Gaming Gear',
    secondaryCtaLabelBn: 'গেমিং গিয়ার',
    secondaryCtaTarget: 'unique-lifestyle-gadgets',
    imageUrl: HERO_IMG_GAMING,
    discountNoteEn: 'Save up to 25%',
    discountNoteBn: 'সর্বোচ্চ ২৫% ছাড়',
    sortOrder: 1,
    isActive: true,
  },
  {
    badgeType: 'vendor' as const,
    kickerEn: 'Smart Security',
    kickerBn: 'স্মার্ট সিকিউরিটি',
    titleEn: '24/7 Protection with CC & Wi-Fi IP Cameras.',
    titleBn: 'সিসি ও ওয়াই-ফাই আইপি ক্যামেরায় ২৪/৭ নিরাপত্তা।',
    subtitleEn:
      '360° pan-tilt Wi-Fi IP cameras, weatherproof bullet CC cameras, smart video doorbells & NVR storage kits with official warranty.',
    subtitleBn:
      '৩৬০° প্যান-টিল্ট ওয়াই-ফাই আইপি ক্যামেরা, ওয়েদারপ্রুফ বুলেট সিসি ক্যামেরা, স্মার্ট ডোরবেল ও NVR কিট — অফিসিয়াল ওয়ারেন্টিসহ।',
    ctaLabelEn: 'Shop Security Cameras',
    ctaLabelBn: 'সিকিউরিটি ক্যামেরা কিনুন',
    ctaTarget: 'ip-camera',
    secondaryCtaLabelEn: 'Smart Gadgets',
    secondaryCtaLabelBn: 'স্মার্ট গ্যাজেটস',
    secondaryCtaTarget: 'unique-lifestyle-gadgets',
    imageUrl: HERO_IMG_SECURITY,
    discountNoteEn: 'Home & Office',
    discountNoteBn: 'বাসা ও অফিস',
    sortOrder: 2,
    isActive: true,
  },
  {
    badgeType: 'official' as const,
    kickerEn: 'DigiShop Flagship Store',
    kickerBn: 'DigiShop ফ্ল্যাগশিপ স্টোর',
    titleEn: 'IT Gear, Genuine Gadgets & Smart Accessories.',
    titleBn: 'আইটি গিয়ার, আসল গ্যাজেটস ও স্মার্ট অ্যাক্সেসরিজ।',
    subtitleEn:
      '100W GaN fast chargers, 4K dash cams, MagSafe power banks, smartwatches & TWS earbuds with same-day Dhaka delivery.',
    subtitleBn:
      '১০০W GaN ফাস্ট চার্জার, ৪K ড্যাশ ক্যাম, ম্যাগসেফ পাওয়ার ব্যাংক, স্মার্টওয়াচ ও TWS ইয়ারবাড — ঢাকায় সেম-ডে ডেলিভারি।',
    ctaLabelEn: 'Shop Flagship Gadgets',
    ctaLabelBn: 'ফ্ল্যাগশিপ গ্যাজেট কিনুন',
    ctaTarget: 'all',
    secondaryCtaLabelEn: 'Computer & IT Gear',
    secondaryCtaLabelBn: 'কম্পিউটার ও আইটি গিয়ার',
    secondaryCtaTarget: 'computer-it-gear',
    imageUrl: HERO_IMG_FLAGSHIP,
    discountNoteEn: 'Use WELCOME10',
    discountNoteBn: 'WELCOME10 কুপন ব্যবহার করুন',
    sortOrder: 3,
    isActive: true,
  },
  {
    badgeType: 'sponsored' as const,
    kickerEn: 'Sponsored',
    kickerBn: 'স্পন্সরড',
    titleEn: 'Next-Gen Smartwatches & Wireless Audio.',
    titleBn: 'নেক্সট-জেন স্মার্টওয়াচ ও ওয়্যারলেস অডিও।',
    subtitleEn:
      'AMOLED calling smartwatches, fitness trackers & active noise-cancelling TWS earbuds built for style and daily performance.',
    subtitleBn:
      'অ্যামোলেড কলিং স্মার্টওয়াচ, ফিটনেস ট্র্যাকার ও অ্যাক্টিভ নয়েজ-ক্যানসেলিং TWS ইয়ারবাড — স্টাইল ও দৈনন্দিন পারফরম্যান্সের জন্য।',
    ctaLabelEn: 'Explore Wearables',
    ctaLabelBn: 'ওয়্যারএবল দেখুন',
    ctaTarget: 'watch-accessories',
    secondaryCtaLabelEn: 'Audio & TWS',
    secondaryCtaLabelBn: 'অডিও ও টিডব্লিউএস',
    secondaryCtaTarget: 'audio-tws',
    imageUrl: HERO_IMG_WEARABLES,
    discountNoteEn: 'Verified Seller',
    discountNoteBn: 'ভেরিফাইড সেলার',
    sortOrder: 4,
    isActive: true,
  },
  {
    badgeType: 'official' as const,
    kickerEn: 'Stay Powered Anywhere',
    kickerBn: 'যেখানেই থাকুন চার্জড থাকুন',
    titleEn: 'Heavy-Duty Power Banks, Storage & Car Tech.',
    titleBn: 'হেভি-ডিউটি পাওয়ার ব্যাংক, স্টোরেজ ও কার টেক।',
    subtitleEn:
      '65W laptop power banks, dual Type-C pendrives, portable SSDs, 4K dual-channel dash cams & fast car chargers with Cash on Delivery.',
    subtitleBn:
      '৬৫W ল্যাপটপ পাওয়ার ব্যাংক, ডুয়াল টাইপ-সি পেনড্রাইভ, পোর্টেবল SSD, ৪K ডুয়াল-চ্যানেল ড্যাশ ক্যাম ও ফাস্ট কার চার্জার — ক্যাশ অন ডেলিভারিতে।',
    ctaLabelEn: 'Shop Power & Storage',
    ctaLabelBn: 'পাওয়ার ও স্টোরেজ কিনুন',
    ctaTarget: 'power-bank',
    secondaryCtaLabelEn: 'Car Accessories',
    secondaryCtaLabelBn: 'কার অ্যাক্সেসরিজ',
    secondaryCtaTarget: 'car-accessories',
    imageUrl: HERO_IMG_POWER,
    discountNoteEn: 'Cash on Delivery',
    discountNoteBn: 'ক্যাশ অন ডেলিভারি',
    sortOrder: 5,
    isActive: true,
  },
];

export async function ensureHeroCampaignBanners(): Promise<void> {
  const marker = await db
    .select()
    .from(siteSettings)
    .where(eq(siteSettings.key, 'hero_campaigns_v2'))
    .limit(1);

  if (marker[0]?.valueJson?.migrated === true) {
    return;
  }

  await db.delete(cmsBanners);
  await db.insert(cmsBanners).values(DEFAULT_HERO_BANNERS);
  await db
    .insert(siteSettings)
    .values({
      key: 'hero_campaigns_v2',
      valueJson: { migrated: true, count: DEFAULT_HERO_BANNERS.length },
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: siteSettings.key,
      set: {
        valueJson: { migrated: true, count: DEFAULT_HERO_BANNERS.length },
        updatedAt: new Date(),
      },
    });
}

export const DEFAULT_TRUST_BADGES = [
  {
    id: 'cod',
    icon: 'Banknote',
    titleEn: 'Cash on Delivery',
    titleBn: 'ক্যাশ অন ডেলিভারি',
    subtitleEn: 'Pay after inspecting across Bangladesh',
    subtitleBn: 'সারা বাংলাদেশে পণ্য দেখে পেমেন্ট',
    enabled: true,
  },
  {
    id: 'same_day',
    icon: 'Zap',
    titleEn: 'Same Day Delivery',
    titleBn: 'সেম ডে ডেলিভারি',
    subtitleEn: 'Orders before 2 PM delivered today in Dhaka',
    subtitleBn: 'দুপুর ২টার আগে অর্ডারে ঢাকায় আজই ডেলিভারি',
    enabled: true,
  },
  {
    id: 'deals',
    icon: 'BadgePercent',
    titleEn: 'Daily Deals',
    titleBn: 'ডেইলি ডিলস',
    subtitleEn: 'Extra 10% off with WELCOME10 coupon',
    subtitleBn: 'WELCOME10 কুপনে অতিরিক্ত ১০% ছাড়',
    enabled: true,
  },
  {
    id: 'warranty',
    icon: 'ShieldCheck',
    titleEn: 'Official Warranty',
    titleBn: 'অফিসিয়াল ওয়ারেন্টি',
    subtitleEn: '100% genuine IT gear, gadgets & accessories',
    subtitleBn: '১০০% জেনুইন আইটি গিয়ার, গ্যাজেট ও অ্যাক্সেসরিজ',
    enabled: true,
  },
];

export const DEFAULT_PROMO_SETTINGS = {
  enabled: true,
  textEn: 'Use coupon WELCOME10 for 10% off your first order. Free Dhaka delivery over ৳5,000.',
  textBn: 'প্রথম অর্ডারে ১০% ছাড়ের জন্য WELCOME10 কুপন ব্যবহার করুন। ৳৫,০০০+ অর্ডারে ঢাকায় ফ্রি ডেলিভারি।',
  couponCode: 'WELCOME10',
  dhakaFee: 70,
  outsideDhakaFee: 130,
  freeDhakaThreshold: 5000,
  taglineEn: 'IT Gear, Gadgets & Accessories',
  taglineBn: 'আইটি গিয়ার, গ্যাজেটস ও অ্যাক্সেসরিজ',
  supportPhone: '+8801924437817',
  supportEmail: 'engremran.it@gmail.com',
  address: 'Kawran Bazar, Dhaka, Bangladesh',
  bkashNumber: '01924437817',
  nagadNumber: '01924437817',
  rocketNumber: '01924437817-4',
};

interface CategorySeed {
  slug: string;
  nameEn: string;
  nameBn: string;
  iconName: string;
  descriptionEn: string;
  descriptionBn: string;
  sortOrder: number;
  showOnHome: boolean;
  subs: Array<{ slug: string; nameEn: string; nameBn: string }>;
}

const FULL_CATEGORY_TREE: CategorySeed[] = [
  {
    slug: 'charger-cable',
    nameEn: 'Charger & Cable',
    nameBn: 'চার্জার ও কেবল',
    iconName: 'Zap',
    descriptionEn: 'PD GaN chargers, wireless pads & heavy-duty fast cables',
    descriptionBn: 'পিডি GaN চার্জার, ওয়্যারলেস চার্জার ও ফাস্ট কেবল',
    sortOrder: 1,
    showOnHome: true,
    subs: [
      { slug: 'pd-gan-charger', nameEn: 'PD GaN Charger', nameBn: 'পিডি GaN চার্জার' },
      { slug: 'usb-charger', nameEn: 'USB Charger', nameBn: 'ইউএসবি চার্জার' },
      { slug: 'gan-charger-set', nameEn: 'GaN Charger Set', nameBn: 'GaN চার্জার সেট' },
      { slug: 'charger-set-connectors', nameEn: 'Charger Set (Type-C / Lightning / Micro)', nameBn: 'চার্জার সেট (টাইপ-সি / লাইটনিং / মাইক্রো)' },
      { slug: 'wireless-charger', nameEn: 'Wireless Charger', nameBn: 'ওয়্যারলেস চার্জার' },
      { slug: 'type-c-pd-cable', nameEn: 'Type-C to Type-C PD Cable', nameBn: 'টাইপ-সি টু টাইপ-সি পিডি কেবল' },
      { slug: 'usb-to-lightning-cable', nameEn: 'USB to Lightning Cable', nameBn: 'ইউএসবি টু লাইটনিং কেবল' },
      { slug: 'multi-cable', nameEn: 'Multi Cable', nameBn: 'মাল্টি কেবল' },
    ],
  },
  {
    slug: 'car-accessories',
    nameEn: 'Car Accessories',
    nameBn: 'কার অ্যাক্সেসরিজ',
    iconName: 'Car',
    descriptionEn: '4K dash cameras, jump starters, chargers & smart car gear',
    descriptionBn: '৪কে ড্যাশ ক্যামেরা, জাম্প স্টার্টার ও স্মার্ট কার গ্যাজেট',
    sortOrder: 2,
    showOnHome: true,
    subs: [
      { slug: '70mai-dash-camera', nameEn: '70mai Dash Camera', nameBn: '৭০মাই ড্যাশ ক্যামেরা' },
      { slug: 'ddpai-dash-camera', nameEn: 'DDPAI Dash Camera', nameBn: 'DDPAI ড্যাশ ক্যামেরা' },
      { slug: '4g-dash-camera', nameEn: '4G Dash Camera', nameBn: '৪জি ড্যাশ ক্যামেরা' },
      { slug: 'dash-camera-accessories', nameEn: 'Dash Camera Accessories', nameBn: 'ড্যাশ ক্যামেরা অ্যাক্সেসরিজ' },
      { slug: 'tire-inflator-jump-starter', nameEn: 'Tire Inflator & Jump Starter', nameBn: 'টায়ার ইনফ্লেটর ও জাম্প স্টার্টার' },
      { slug: 'car-charger', nameEn: 'Car Charger', nameBn: 'কার চার্জার' },
      { slug: 'car-vacuum-cleaner', nameEn: 'Car Vacuum Cleaner', nameBn: 'কার ভ্যাকুয়াম ক্লিনার' },
      { slug: 'car-mobile-holder', nameEn: 'Car Mobile Holder', nameBn: 'কার মোবাইল হোল্ডার' },
      { slug: 'car-air-freshener-humidifier', nameEn: 'Car Air Freshener & Humidifier', nameBn: 'কার এয়ার ফ্রেশনার ও হিউমিডিফায়ার' },
    ],
  },
  {
    slug: 'power-bank',
    nameEn: 'Power Bank',
    nameBn: 'পাওয়ার ব্যাংক',
    iconName: 'BatteryCharging',
    descriptionEn: 'Wired PD laptop banks & Qi2 MagSafe wireless packs',
    descriptionBn: 'ল্যাপটপ পিডি ও ওয়্যারলেস ম্যাগসেফ পাওয়ার ব্যাংক',
    sortOrder: 3,
    showOnHome: true,
    subs: [
      { slug: 'wired-power-bank', nameEn: 'Wired Power Bank (5K / 10K / 20K / 30K)', nameBn: 'ওয়্যার্ড পাওয়ার ব্যাংক (৫K-৩০K)' },
      { slug: 'wireless-magsafe-power-bank', nameEn: 'Wireless / MagSafe Power Bank (10K / 20K)', nameBn: 'ওয়্যারলেস / ম্যাগসেফ পাওয়ার ব্যাংক' },
    ],
  },
  {
    slug: 'audio-tws',
    nameEn: 'Audio & TWS',
    nameBn: 'অডিও ও টিডব্লিউএস',
    iconName: 'Headphones',
    descriptionEn: 'ANC earbuds, neckbands, headphones & Bluetooth speakers',
    descriptionBn: 'এএনসি ইয়ারবাডস, নেকব্যান্ড ও ব্লুটুথ স্পিকার',
    sortOrder: 4,
    showOnHome: true,
    subs: [
      { slug: 'tws-earbuds', nameEn: 'TWS Earbuds', nameBn: 'টিডব্লিউএস ইয়ারবাডস' },
      { slug: 'bluetooth-neckband', nameEn: 'Bluetooth Neckband', nameBn: 'ব্লুটুথ নেকব্যান্ড' },
      { slug: 'bluetooth-headphone', nameEn: 'Bluetooth Headphone', nameBn: 'ব্লুটুথ হেডফোন' },
      { slug: 'wired-earphone', nameEn: 'Wired Earphone (Type-C / 3.5mm)', nameBn: 'ওয়্যার্ড ইয়ারফোন (টাইপ-সি / ৩.৫মিমি)' },
      { slug: 'bluetooth-speaker', nameEn: 'Bluetooth Speaker', nameBn: 'ব্লুটুথ স্পিকার' },
      { slug: 'wired-speaker', nameEn: 'Wired Speaker', nameBn: 'ওয়্যার্ড স্পিকার' },
      { slug: 'audio-accessories', nameEn: 'Audio Accessories', nameBn: 'অডিও অ্যাক্সেসরিজ' },
    ],
  },
  {
    slug: 'computer-it-gear',
    nameEn: 'Computer & IT Gear',
    nameBn: 'কম্পিউটার ও আইটি গিয়ার',
    iconName: 'Monitor',
    descriptionEn: 'Keyboards, mice, SSDs, routers, webcams & IT essentials',
    descriptionBn: 'কীবোর্ড, মাউস, এসএসডি, রাউটার ও আইটি গিয়ার',
    sortOrder: 5,
    showOnHome: true,
    subs: [
      { slug: 'keyboard', nameEn: 'Keyboard', nameBn: 'কীবোর্ড' },
      { slug: 'mouse', nameEn: 'Mouse', nameBn: 'মাউস' },
      { slug: 'mouse-pad', nameEn: 'Mouse Pad', nameBn: 'মাউস প্যাড' },
      { slug: 'laptop-cooler-stand', nameEn: 'Laptop Cooler & Stand', nameBn: 'ল্যাপটপ কুলার ও স্ট্যান্ড' },
      { slug: 'web-cam', nameEn: 'Web Cam', nameBn: 'ওয়েব ক্যাম' },
      { slug: 'pendrive-ssd-hdd', nameEn: 'Pendrive & SSD / Hard Disk', nameBn: 'পেনড্রাইভ ও এসএসডি / হার্ড ডিস্ক' },
      { slug: 'power-cable', nameEn: 'Power Cable', nameBn: 'পাওয়ার কেবল' },
      { slug: 'monitor', nameEn: 'Monitor', nameBn: 'মনিটর' },
      { slug: 'networking-routers', nameEn: 'Networking & Routers', nameBn: 'নেটওয়ার্কিং ও রাউটার' },
      { slug: 'ip-camera', nameEn: 'IP Camera', nameBn: 'আইপি ক্যামেরা' },
      { slug: 'universal-travel-adapter', nameEn: 'Universal Travel Adapter', nameBn: 'ইউনিভার্সাল ট্রাভেল অ্যাডাপ্টার' },
    ],
  },
  {
    slug: 'watch-accessories',
    nameEn: 'Watch & Accessories',
    nameBn: 'স্মার্ট ওয়াচ ও অ্যাক্সেসরিজ',
    iconName: 'Watch',
    descriptionEn: 'AMOLED smart watches, bands, straps & magnetic chargers',
    descriptionBn: 'স্মার্ট ওয়াচ, রিস্ট ব্যান্ড, স্ট্র্যাপ ও চার্জার',
    sortOrder: 6,
    showOnHome: true,
    subs: [
      { slug: 'smart-watch', nameEn: 'Smart Watch', nameBn: 'স্মার্ট ওয়াচ' },
      { slug: 'smart-wrist-band', nameEn: 'Smart Wrist Band', nameBn: 'স্মার্ট রিস্ট ব্যান্ড' },
      { slug: 'watch-strap', nameEn: 'Watch Strap', nameBn: 'ওয়াচ স্ট্র্যাপ' },
      { slug: 'watch-charger', nameEn: 'Watch Charger', nameBn: 'ওয়াচ চার্জার' },
      { slug: 'watch-protector', nameEn: 'Watch Protector', nameBn: 'ওয়াচ প্রোটেক্টর' },
    ],
  },
  {
    slug: 'mobile-accessories',
    nameEn: 'Mobile Accessories',
    nameBn: 'মোবাইল অ্যাক্সেসরিজ',
    iconName: 'Smartphone',
    descriptionEn: 'Protectors, cases, OTG adapters & high-speed memory cards',
    descriptionBn: 'স্ক্রিন প্রোটেক্টর, কভার, ওটিজি ও মেমোরি কার্ড',
    sortOrder: 7,
    showOnHome: false,
    subs: [
      { slug: 'screen-protector', nameEn: 'Screen Protector', nameBn: 'স্ক্রিন প্রোটেক্টর' },
      { slug: 'phone-cover', nameEn: 'Phone Cover', nameBn: 'ফোন কভার' },
      { slug: 'camera-protector', nameEn: 'Camera Protector', nameBn: 'ক্যামেরা প্রোটেক্টর' },
      { slug: 'otg-adapter', nameEn: 'OTG Adapter', nameBn: 'ওটিজি অ্যাডাপ্টার' },
      { slug: 'memory-card', nameEn: 'Memory Card', nameBn: 'মেমোরি কার্ড' },
    ],
  },
  {
    slug: 'hub-cables',
    nameEn: 'Multifunctional Hub & Cables',
    nameBn: 'মাল্টিফাংশনাল হাব ও কেবল',
    iconName: 'Cable',
    descriptionEn: 'USB-C hubs, docking stations, HDMI cables & card readers',
    descriptionBn: 'টাইপ-সি হাব, ডকিং স্টেশন ও এইচডিএমআই কেবল',
    sortOrder: 8,
    showOnHome: false,
    subs: [
      { slug: 'type-c-hub', nameEn: 'Type-C Hub', nameBn: 'টাইপ-সি হাব' },
      { slug: 'docking-station', nameEn: 'Docking Station', nameBn: 'ডকিং স্টেশন' },
      { slug: 'usb-multi-hub', nameEn: 'USB Multi Hub', nameBn: 'ইউএসবি মাল্টি হাব' },
      { slug: 'hdmi-cable', nameEn: 'HDMI Cable', nameBn: 'এইচডিএমআই কেবল' },
      { slug: 'card-reader', nameEn: 'Card Reader', nameBn: 'কার্ড রিডার' },
    ],
  },
  {
    slug: 'unique-lifestyle-gadgets',
    nameEn: 'Unique & Lifestyle Gadgets',
    nameBn: 'ইউনিক ও লাইফস্টাইল গ্যাজেট',
    iconName: 'Sparkles',
    descriptionEn: 'Styluses, creator gear, desk lamps, strips & trackers',
    descriptionBn: 'স্টাইলাস, ক্রিয়েটর টুলস, ডেস্ক ল্যাম্প ও ট্র্যাকার',
    sortOrder: 9,
    showOnHome: false,
    subs: [
      { slug: 'stylus', nameEn: 'Stylus', nameBn: 'স্টাইলাস' },
      { slug: 'gaming-components', nameEn: 'Gaming Components', nameBn: 'গেমিং কম্পোনেন্টস' },
      { slug: 'content-creator-tools', nameEn: 'Content Creator Tools', nameBn: 'কনটেন্ট ক্রিয়েটর টুলস' },
      { slug: 'smart-desk-lamp', nameEn: 'Smart Desk Lamp & Light', nameBn: 'স্মার্ট ডেস্ক ল্যাম্প ও লাইট' },
      { slug: 'power-strip', nameEn: 'Power Strip', nameBn: 'পাওয়ার স্ট্রিপ' },
      { slug: 'wireless-adapter', nameEn: 'Wireless Adapter', nameBn: 'ওয়্যারলেস অ্যাডাপ্টার' },
      { slug: 'multifunctional-tools', nameEn: 'Multifunctional Tools', nameBn: 'মাল্টিফাংশনাল টুলস' },
      { slug: 'smart-tracker', nameEn: 'Smart Tracker', nameBn: 'স্মার্ট ট্র্যাকার' },
    ],
  },
];

async function runSeedInternal(): Promise<void> {
  await ensureHeroCampaignBanners();

  const versionRow = await db
    .select()
    .from(siteSettings)
    .where(eq(siteSettings.key, 'seed_version'))
    .limit(1);

  if (versionRow[0]?.valueJson?.version === SEED_VERSION) {
    return;
  }

  console.log('Seeding DigiShop 9-category physical IT gear & gadgets catalog...');

  // 1. Ensure Demo Users with explicit granular permissions
  const demoUserRows = [
    {
      uid: 'demo-admin-dsb',
      email: 'admin@digishop.com.bd',
      name: 'Engr. Emran Hossain (Admin)',
      phone: '+8801924437817',
      role: 'admin' as const,
      permissions: DEFAULT_ADMIN_PERMISSIONS,
      isDemo: true,
    },
    {
      uid: 'demo-moderator-dsb',
      email: 'moderator@digishop.com.bd',
      name: 'Sadia Afrin (Moderator)',
      phone: '01715223344',
      role: 'moderator' as const,
      permissions: DEFAULT_MODERATOR_PERMISSIONS,
      isDemo: true,
    },
    {
      uid: 'demo-staff-dsb',
      email: 'staff@digishop.com.bd',
      name: 'Nusrat Jahan (Staff)',
      phone: '01712008899',
      role: 'staff' as const,
      permissions: DEFAULT_STAFF_PERMISSIONS,
      isDemo: true,
    },
    {
      uid: 'demo-vendor-dsb',
      email: 'vendor@digishop.com.bd',
      name: 'Karim Uddin (TechGear Hub)',
      phone: '01719884422',
      role: 'vendor' as const,
      permissions: DEFAULT_VENDOR_PERMISSIONS,
      isDemo: true,
    },
    {
      uid: 'demo-customer-dsb',
      email: 'rafiq.ahmed@example.com',
      name: 'Rafiq Ahmed',
      phone: '01819556677',
      role: 'customer' as const,
      permissions: DEFAULT_CUSTOMER_PERMISSIONS,
      isDemo: true,
    },
  ];

  for (const u of demoUserRows) {
    await db
      .insert(users)
      .values(u)
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          name: u.name,
          email: u.email,
          phone: u.phone,
          role: u.role,
          permissions: u.permissions,
          isDemo: true,
        },
      });
  }

  const [adminUser] = await db.select().from(users).where(eq(users.uid, 'demo-admin-dsb')).limit(1);
  const [modUser] = await db.select().from(users).where(eq(users.uid, 'demo-moderator-dsb')).limit(1);
  const [vendorUser] = await db.select().from(users).where(eq(users.uid, 'demo-vendor-dsb')).limit(1);
  const [customerUser] = await db.select().from(users).where(eq(users.uid, 'demo-customer-dsb')).limit(1);

  // 1B. Seed Marketplace Vendors (3 Approved Verified + 1 Pending Application)
  const vendorSeeds = [
    {
      userId: adminUser?.id ?? null,
      slug: 'digishop-official',
      shopName: 'DigiShop Official',
      ownerName: 'Engr. Emran Hossain',
      phone: '+8801924437817',
      email: 'engremran.it@gmail.com',
      address: 'Kawran Bazar, Dhaka, Bangladesh',
      district: 'Dhaka',
      nidOrTradeLicense: 'TRAD/DNCC/004821/2024',
      telegramChatId: '-1001924437817',
      status: 'approved' as const,
      isVerified: true,
      commissionPercent: 0,
      freeDeliveryMinOrder: 5000,
      insideDhakaFee: 70,
      outsideDhakaFee: 130,
      bannerNote: 'Direct official warehouse stock with instant local warranty.',
      rating: 49,
    },
    {
      userId: vendorUser?.id ?? null,
      slug: 'techgear-hub-bd',
      shopName: 'TechGear Hub BD',
      ownerName: 'Karim Uddin',
      phone: '01719884422',
      email: 'vendor@digishop.com.bd',
      address: 'Shop 412, Multiplan Center, Elephant Road, Dhaka',
      district: 'Dhaka',
      nidOrTradeLicense: 'TRAD/DSCC/082914/2025',
      telegramChatId: '5849201142',
      status: 'approved' as const,
      isVerified: true,
      commissionPercent: 8,
      freeDeliveryMinOrder: 2000,
      insideDhakaFee: 60,
      outsideDhakaFee: 120,
      bannerNote: 'Fast-dispatch GaN chargers, laptop hubs, car cameras & IT accessories.',
      rating: 48,
    },
    {
      userId: null,
      slug: 'soundwave-gadgets',
      shopName: 'SoundWave Gadgets',
      ownerName: 'Tanvir Ahmed',
      phone: '01844112299',
      email: 'sales@soundwavegadgets.bd',
      address: 'Jamuna Future Park, Level 4, Dhaka',
      district: 'Dhaka',
      nidOrTradeLicense: 'TRAD/DNCC/112039/2025',
      telegramChatId: '6128409931',
      status: 'approved' as const,
      isVerified: true,
      commissionPercent: 10,
      freeDeliveryMinOrder: 1500,
      insideDhakaFee: 60,
      outsideDhakaFee: 110,
      bannerNote: 'Authorized audio, ANC earbuds, smart watches & lifestyle gear.',
      rating: 47,
    },
    {
      userId: null,
      slug: 'apex-mobile-zone',
      shopName: 'Apex Mobile Zone',
      ownerName: 'Mahmudul Hasan',
      phone: '01933776655',
      email: 'owner@apexmobile.bd',
      address: 'GEC Circle, Nasirabad, Chattogram',
      district: 'Chattogram',
      nidOrTradeLicense: 'NID-1994152884410',
      telegramChatId: '7741029384',
      status: 'pending' as const,
      isVerified: false,
      commissionPercent: 12,
      freeDeliveryMinOrder: 3000,
      insideDhakaFee: 80,
      outsideDhakaFee: 110,
      bannerNote: 'Phone protectors, cases, OTG adapters & power banks.',
      rating: 45,
    },
  ];

  const vendorIdBySlug: Record<string, number> = {};
  for (const v of vendorSeeds) {
    const [row] = await db
      .insert(vendors)
      .values(v)
      .onConflictDoUpdate({
        target: vendors.slug,
        set: {
          userId: v.userId,
          shopName: v.shopName,
          ownerName: v.ownerName,
          phone: v.phone,
          email: v.email,
          address: v.address,
          district: v.district,
          telegramChatId: v.telegramChatId,
          commissionPercent: v.commissionPercent,
          freeDeliveryMinOrder: v.freeDeliveryMinOrder,
          insideDhakaFee: v.insideDhakaFee,
          outsideDhakaFee: v.outsideDhakaFee,
          bannerNote: v.bannerNote,
        },
      })
      .returning();
    vendorIdBySlug[v.slug] = row.id;
  }

  if (customerUser) {
    const existingAddr = await db.select().from(addresses).where(eq(addresses.userId, customerUser.id)).limit(1);
    if (existingAddr.length === 0) {
      await db.insert(addresses).values([
        {
          userId: customerUser.id,
          label: 'Home — Dhanmondi',
          recipientName: 'Rafiq Ahmed',
          phone: '01819556677',
          area: 'inside_dhaka',
          district: 'Dhaka',
          addressLine: 'House 24, Road 9/A, Dhanmondi R/A, Dhaka 1209',
          isDefault: true,
        },
      ]);
    }
  }

  // 2. Upsert ALL 10 Parent Categories + ALL Sub-Categories cleanly
  const catIdBySlug: Record<string, number> = {};

  for (const parent of FULL_CATEGORY_TREE) {
    const [pRow] = await db
      .insert(categories)
      .values({
        slug: parent.slug,
        nameEn: parent.nameEn,
        nameBn: parent.nameBn,
        parentId: null,
        iconName: parent.iconName,
        descriptionEn: parent.descriptionEn,
        descriptionBn: parent.descriptionBn,
        sortOrder: parent.sortOrder,
        showOnHome: parent.showOnHome,
        isActive: true,
      })
      .onConflictDoUpdate({
        target: categories.slug,
        set: {
          nameEn: parent.nameEn,
          nameBn: parent.nameBn,
          parentId: null,
          iconName: parent.iconName,
          descriptionEn: parent.descriptionEn,
          descriptionBn: parent.descriptionBn,
          sortOrder: parent.sortOrder,
          showOnHome: parent.showOnHome,
          isActive: true,
        },
      })
      .returning();

    catIdBySlug[parent.slug] = pRow.id;

    let subOrder = 1;
    for (const sub of parent.subs) {
      const [sRow] = await db
        .insert(categories)
        .values({
          slug: sub.slug,
          nameEn: sub.nameEn,
          nameBn: sub.nameBn,
          parentId: pRow.id,
          iconName: parent.iconName,
          sortOrder: subOrder++,
          showOnHome: false,
          isActive: true,
        })
        .onConflictDoUpdate({
          target: categories.slug,
          set: {
            nameEn: sub.nameEn,
            nameBn: sub.nameBn,
            parentId: pRow.id,
            iconName: parent.iconName,
            sortOrder: subOrder - 1,
            isActive: true,
          },
        })
        .returning();
      catIdBySlug[sub.slug] = sRow.id;
    }
  }

  // Remove Digital Products & Software products, variants, questions, alerts, categories & software-only brands
  const removedProductSlugs = [
    'windows-11-pro-retail-key',
    'windows-11-pro-genuine-license',
    'ms-office-2024-pro-plus',
    'kaspersky-total-security-1pc',
  ];
  const removedBySlug = await db
    .select({ id: products.id })
    .from(products)
    .where(inArray(products.slug, removedProductSlugs));
  const removedByKind = await db
    .select({ id: products.id })
    .from(products)
    .where(eq(products.svgKind, 'software'));
  const rIds = Array.from(new Set([...removedBySlug, ...removedByKind].map((r) => r.id)));
  if (rIds.length > 0) {
    await db.update(orderItems).set({ productId: null }).where(inArray(orderItems.productId, rIds));
    await db.delete(productVariants).where(inArray(productVariants.productId, rIds));
    await db.delete(productQuestions).where(inArray(productQuestions.productId, rIds));
    await db.delete(restockAlerts).where(inArray(restockAlerts.productId, rIds));
    await db.delete(products).where(inArray(products.id, rIds));
  }

  const removedCatSlugs = [
    'operating-systems',
    'office-suites',
    'antivirus-security',
    'creative-ai-tools',
    'cloud-storage-subscriptions',
    'business-software-erp',
    'digital-products-software',
    'digital-software',
  ];
  // Reassign any stray products in removed categories to charger-cable before deleting
  const fallbackCatId = catIdBySlug['charger-cable'];
  if (fallbackCatId) {
    const strayCats = await db
      .select({ id: categories.id })
      .from(categories)
      .where(inArray(categories.slug, removedCatSlugs));
    if (strayCats.length > 0) {
      await db
        .update(products)
        .set({ categoryId: fallbackCatId })
        .where(inArray(products.categoryId, strayCats.map((c) => c.id)));
    }
  }
  await db.delete(categories).where(inArray(categories.slug, removedCatSlugs));

  // Hide legacy v1 parent category slugs so only the crisp 9-category tree renders
  const legacySlugs = ['dash-cameras', 'chargers', 'power-banks', 'tws-audio', 'cables-hubs'];
  for (const oldSlug of legacySlugs) {
    await db.update(categories).set({ isActive: false, showOnHome: false }).where(eq(categories.slug, oldSlug));
  }

  // Remove software-only brands
  await db.update(products).set({ brandId: null }).where(
    inArray(
      products.brandId,
      (await db.select({ id: brands.id }).from(brands).where(inArray(brands.slug, ['microsoft', 'kaspersky']))).map(
        (b) => b.id,
      ).concat([-1]),
    ),
  );
  await db.delete(brands).where(inArray(brands.slug, ['microsoft', 'kaspersky']));

  // 3. Upsert Hardware Brands
  const brandSeeds = [
    { slug: 'anker', name: 'Anker', country: 'USA / China', isFeatured: true },
    { slug: 'baseus', name: 'Baseus', country: 'China', isFeatured: true },
    { slug: 'ugreen', name: 'Ugreen', country: 'China', isFeatured: true },
    { slug: 'mcdodo', name: 'Mcdodo', country: 'China', isFeatured: true },
    { slug: '70mai', name: '70mai', country: 'China', isFeatured: true },
    { slug: 'ddpai', name: 'DDPAI', country: 'China', isFeatured: true },
    { slug: 'soundcore', name: 'Soundcore', country: 'USA / China', isFeatured: true },
    { slug: 'oneplus', name: 'OnePlus', country: 'China', isFeatured: false },
    { slug: 'sandisk', name: 'SanDisk', country: 'USA', isFeatured: false },
    { slug: 'amazfit', name: 'Amazfit', country: 'China', isFeatured: true },
    { slug: 'logitech', name: 'Logitech', country: 'Switzerland', isFeatured: true },
    { slug: 'tp-link', name: 'TP-Link', country: 'China', isFeatured: false },
    { slug: 'xiaomi', name: 'Xiaomi', country: 'China', isFeatured: true },
  ];

  const brandIdBySlug: Record<string, number> = {};
  for (const b of brandSeeds) {
    const [row] = await db
      .insert(brands)
      .values(b)
      .onConflictDoUpdate({
        target: brands.slug,
        set: { name: b.name, country: b.country, isFeatured: b.isFeatured },
      })
      .returning();
    brandIdBySlug[b.slug] = row.id;
  }

  // 4. Upsert Realistic Demo Products across ALL 9 physical categories
  const catalogProducts = [
    // 1. Charger & Cable
    {
      slug: 'anker-prime-100w-gan-pd',
      sku: 'DG-CH-A100G',
      nameEn: 'Anker Prime 100W GaN Wall Charger (3-Port USB-C PD 3.0)',
      nameBn: 'অ্যাঙ্কার প্রাইম ১০০ ওয়াট GaN ওয়াল চার্জার (৩-পোর্ট পিডি)',
      shortDescEn: 'Charge MacBook Pro, iPad & phone simultaneously at 100W peak.',
      shortDescBn: 'একসাথে ল্যাপটপ, ট্যাব ও ফোন ১০০ ওয়াট গতিতে চার্জ করুন।',
      descriptionEn: 'Ultra-compact GaNPrime power brick with ActiveShield 2.0 thermal protection and foldable pins.',
      descriptionBn: 'অ্যাক্টিভশিল্ড ২.০ সুরক্ষাসহ কমপ্যাক্ট ১০০ ওয়াট GaN চার্জার।',
      categorySlug: 'charger-cable',
      brandSlug: 'anker',
      regularPrice: 6800,
      salePrice: 5690,
      stockQty: 22,
      primaryImage: IMG_CHARGER,
      svgKind: 'charger',
      isFeatured: true,
      specs: [
        { labelEn: 'Output', labelBn: 'আউটপুট', value: '100W PD 3.0 / PPS' },
        { labelEn: 'Ports', labelBn: 'পোর্ট', value: '2× USB-C + 1× USB-A' },
      ],
      variants: [
        { label: 'Space Black · 100W', attributeType: 'Wattage', sku: 'DG-CH-A100G-BLK', priceDelta: 0, stockQty: 14 },
        { label: 'With 240W Cable', attributeType: 'Wattage', sku: 'DG-CH-A100G-CBL', priceDelta: 850, stockQty: 8 },
      ],
    },
    {
      slug: 'ugreen-nexode-65w-gan-ii',
      sku: 'DG-CH-UG65',
      nameEn: 'Ugreen Nexode 65W GaN II Fast Charger (3-Port Travel Edition)',
      nameBn: 'ইউগ্রিন নেক্সোড ৬৫ ওয়াট GaN II ফাস্ট চার্জার',
      shortDescEn: 'Lightweight 65W PD adapter compatible with laptops & phones.',
      shortDescBn: 'ল্যাপটপ ও ফোনের জন্য হালকা ৬৫ ওয়াট পিডি অ্যাডাপ্টার।',
      descriptionEn: 'ThermalGuard safety system charges ultrabooks and flagship phones safely overnight.',
      descriptionBn: 'থার্মালগার্ড প্রোটেকশনসহ নিরাপদ ফাস্ট চার্জিং অ্যাডাপ্টার।',
      categorySlug: 'charger-cable',
      brandSlug: 'ugreen',
      regularPrice: 3650,
      salePrice: 2990,
      stockQty: 28,
      primaryImage: IMG_CHARGER,
      svgKind: 'charger',
      isFeatured: true,
      specs: [
        { labelEn: 'Max Power', labelBn: 'সর্বোচ্চ পাওয়ার', value: '65W PD / QC 4+' },
        { labelEn: 'Weight', labelBn: 'ওজন', value: '128g' },
      ],
      variants: [{ label: 'Space Gray', attributeType: 'Color', sku: 'DG-CH-UG65-GRY', priceDelta: 0, stockQty: 28 }],
    },
    {
      slug: 'mcdodo-100w-digital-pd-cable',
      sku: 'DG-CB-MCD100',
      nameEn: 'Mcdodo 100W LED Display Type-C to Type-C PD Fast Cable (2m)',
      nameBn: 'ম্যাকডোডো ১০০ ওয়াট এলইডি ডিসপ্লে টাইপ-সি পিডি কেবল (২ মিটার)',
      shortDescEn: 'Live wattage LED readout with braided nylon jacket.',
      shortDescBn: 'লাইভ ওয়াটেজ ডিসপ্লেসহ টেকসই নাইলন ব্রেইডেড কেবল।',
      descriptionEn: 'Monitor real-time charging watts right on the connector housing with E-Marker smart chip safety.',
      descriptionBn: 'কানেক্টরে সরাসরি চার্জিং ওয়াটেজ দেখার সুবিধা ও স্মার্ট চিপ সুরক্ষা।',
      categorySlug: 'charger-cable',
      brandSlug: 'mcdodo',
      regularPrice: 1350,
      salePrice: 990,
      stockQty: 3,
      primaryImage: null,
      svgKind: 'cable',
      isFeatured: false,
      specs: [
        { labelEn: 'Power', labelBn: 'পাওয়ার', value: '100W (5A / 20V)' },
        { labelEn: 'Length', labelBn: 'দৈর্ঘ্য', value: '2 Meters' },
      ],
      variants: [{ label: '2m · Black', attributeType: 'Storage', sku: 'DG-CB-MCD100-2M', priceDelta: 0, stockQty: 3 }],
    },

    // 3. Car Accessories
    {
      slug: '70mai-a810-4k-dual-hdr',
      sku: 'DG-CR-A810',
      nameEn: '70mai A810 4K HDR Dual-Channel Dash Camera (Front + Rear)',
      nameBn: '৭০মাই A810 ৪কে HDR ডুয়াল চ্যানেল ড্যাশ ক্যামেরা',
      shortDescEn: 'Sony Starvis 2 IMX678 sensor, built-in GPS & ADAS alerts.',
      shortDescBn: 'সনি স্টারভিস ২ সেন্সর, জিপিএস ও এডিএএস সতর্কতা।',
      descriptionEn: 'Flagship night-vision dash cam engineered to capture clear license plates across Dhaka traffic.',
      descriptionBn: 'দিন ও রাতে স্পষ্ট নম্বর প্লেট ধারণে সক্ষম ফ্ল্যাগশিপ ড্যাশ ক্যামেরা।',
      categorySlug: 'car-accessories',
      brandSlug: '70mai',
      regularPrice: 17900,
      salePrice: 15490,
      stockQty: 14,
      primaryImage: IMG_DASHCAM,
      svgKind: 'dashcam',
      isFeatured: true,
      specs: [
        { labelEn: 'Sensor', labelBn: 'সেন্সর', value: 'Sony Starvis 2 IMX678' },
        { labelEn: 'Resolution', labelBn: 'রেজুলেশন', value: '4K Front + 1080p Rear' },
      ],
      variants: [
        { label: 'Front + Rear Set', attributeType: 'Edition', sku: 'DG-CR-A810-SET', priceDelta: 0, stockQty: 9 },
        { label: 'With Hardwire Kit', attributeType: 'Edition', sku: 'DG-CR-A810-HWK', priceDelta: 1650, stockQty: 5 },
      ],
    },
    {
      slug: 'ddpai-z50-pro-supercapacitor',
      sku: 'DG-CR-Z50P',
      nameEn: 'DDPAI Z50 Pro 4K Dash Camera (Supercapacitor NightVIS 2.0)',
      nameBn: 'DDPAI Z50 Pro ৪কে ড্যাশ ক্যামেরা (সুপারক্যাপাসিটর)',
      shortDescEn: 'Heat-resistant supercapacitor built for Bangladesh summer.',
      shortDescBn: 'বাংলাদেশের গরমের জন্য নিরাপদ সুপারক্যাপাসিটর ড্যাশ ক্যাম।',
      descriptionEn: 'Zero battery swelling risk with crisp 4K UHD recording and fast 5GHz Wi-Fi app transfer.',
      descriptionBn: '৫ গিগাহার্জ ওয়াই-ফাই ও ইমারজেন্সি জি-সেন্সর লকিং সুবিধা।',
      categorySlug: 'car-accessories',
      brandSlug: 'ddpai',
      regularPrice: 13500,
      salePrice: 11850,
      stockQty: 8,
      primaryImage: IMG_DASHCAM,
      svgKind: 'dashcam',
      isFeatured: false,
      specs: [
        { labelEn: 'Power', labelBn: 'পাওয়ার', value: 'Built-in Supercapacitor' },
        { labelEn: 'Wi-Fi', labelBn: 'ওয়াই-ফাই', value: '5GHz Fast Download' },
      ],
      variants: [{ label: 'Single Front', attributeType: 'Edition', sku: 'DG-CR-Z50P-F', priceDelta: 0, stockQty: 8 }],
    },
    {
      slug: '70mai-up03-hardwire-kit',
      sku: 'DG-CR-HWK',
      nameEn: '70mai UP03 Type-C Hardwire Kit (24H Parking Monitor)',
      nameBn: '৭০মাই UP03 টাইপ-সি হার্ডওয়্যার কিট (২৪ ঘণ্টা পার্কিং)',
      shortDescEn: 'Restocking soon — use Notify Me to get instant alert.',
      shortDescBn: 'শীঘ্রই রিস্টক হবে — অ্যালার্টের জন্য Notify Me দিন।',
      descriptionEn: 'Connects dash camera directly to the vehicle fuse box with low-voltage battery cutoff.',
      descriptionBn: 'ব্যাটারি সুরক্ষিত রেখে নিরবচ্ছিন্ন পার্কিং রেকর্ডিং কিট।',
      categorySlug: 'car-accessories',
      brandSlug: '70mai',
      regularPrice: 2200,
      salePrice: 1790,
      stockQty: 0,
      primaryImage: null,
      svgKind: 'cable',
      isFeatured: false,
      specs: [{ labelEn: 'Connector', labelBn: 'কানেক্টর', value: 'USB Type-C' }],
      variants: [{ label: 'Type-C Kit', attributeType: 'Edition', sku: 'DG-CR-HWK-C', priceDelta: 0, stockQty: 0 }],
    },

    // 4. Power Bank
    {
      slug: 'baseus-adaman-20000-65w',
      sku: 'DG-PB-BA65',
      nameEn: 'Baseus Adaman 20,000mAh 65W Metal Digital Power Bank',
      nameBn: 'বেসিয়াস অ্যাডামান ২০,০০০mAh ৬৫ ওয়াট মেটাল পাওয়ার ব্যাংক',
      shortDescEn: 'Laptop PD charging with LED wattage & percentage display.',
      shortDescBn: 'এলইডি ডিসপ্লেসহ ল্যাপটপ ফাস্ট চার্জিং পাওয়ার ব্যাংক।',
      descriptionEn: 'Anodized alloy casing with 65W bidirectional USB-C charging.',
      descriptionBn: 'মজবুত অ্যালয় বডি ও ৬৫ ওয়াট টু-ওয়ে ফাস্ট চার্জিং।',
      categorySlug: 'power-bank',
      brandSlug: 'baseus',
      regularPrice: 5200,
      salePrice: 4290,
      stockQty: 18,
      primaryImage: IMG_POWERBANK,
      svgKind: 'powerbank',
      isFeatured: true,
      specs: [
        { labelEn: 'Capacity', labelBn: 'ক্যাপাসিটি', value: '20,000mAh / 74Wh' },
        { labelEn: 'Output', labelBn: 'আউটপুট', value: '65W PD 3.0' },
      ],
      variants: [
        { label: '20,000mAh', attributeType: 'Storage', sku: 'DG-PB-BA65-20K', priceDelta: 0, stockQty: 12 },
        { label: '30,000mAh', attributeType: 'Storage', sku: 'DG-PB-BA65-30K', priceDelta: 1200, stockQty: 6 },
      ],
    },
    {
      slug: 'anker-maggo-qi2-10000',
      sku: 'DG-PB-AMG10',
      nameEn: 'Anker MagGo 10,000mAh Qi2 MagSafe Wireless Power Bank (15W)',
      nameBn: 'অ্যাঙ্কার ম্যাগগো ১০,০০০mAh Qi2 ম্যাগসেফ পাওয়ার ব্যাংক',
      shortDescEn: 'Snap-on 15W wireless charging + built-in stand.',
      shortDescBn: '১৫ ওয়াট ওয়্যারলেস ম্যাগনেটিক চার্জিং ও স্ট্যান্ড।',
      descriptionEn: 'Certified Qi2 15W magnetic wireless output plus 27W USB-C wired fast charging.',
      descriptionBn: '১৫ ওয়াট ওয়্যারলেস ও ২৭ ওয়াট তারযুক্ত ফাস্ট চার্জিং।',
      categorySlug: 'power-bank',
      brandSlug: 'anker',
      regularPrice: 7400,
      salePrice: 6490,
      stockQty: 3,
      primaryImage: IMG_POWERBANK,
      svgKind: 'powerbank',
      isFeatured: true,
      specs: [
        { labelEn: 'Wireless', labelBn: 'ওয়্যারলেস', value: '15W Certified Qi2' },
        { labelEn: 'Wired', labelBn: 'তারযুক্ত', value: '27W USB-C PD' },
      ],
      variants: [{ label: 'Obsidian Black', attributeType: 'Color', sku: 'DG-PB-AMG10-BLK', priceDelta: 0, stockQty: 3 }],
    },

    // 5. Mobile Accessories
    {
      slug: 'sandisk-extreme-128gb-microsd',
      sku: 'DG-MB-SD128',
      nameEn: 'SanDisk Extreme 128GB A2 U3 V30 High-Speed MicroSD Card',
      nameBn: 'স্যানডিস্ক এক্সট্রিম ১২৮জিবি A2 U3 মেমোরি কার্ড',
      shortDescEn: 'Up to 190MB/s read — built for 4K dash cams & phones.',
      shortDescBn: '১৯০MB/s রিড স্পিড — ৪কে ড্যাশ ক্যাম ও ফোনের জন্য।',
      descriptionEn: 'Temperature-proof, waterproof memory card engineered for continuous 4K recording.',
      descriptionBn: '৪কে ভিডিও রেকর্ডিংয়ের জন্য টেকসই হাই-স্পিড মেমোরি কার্ড।',
      categorySlug: 'mobile-accessories',
      brandSlug: 'sandisk',
      regularPrice: 2150,
      salePrice: 1790,
      stockQty: 26,
      primaryImage: null,
      svgKind: 'cable',
      isFeatured: false,
      specs: [{ labelEn: 'Speed Class', labelBn: 'স্পিড ক্লাস', value: 'A2 / U3 / V30 (190MB/s)' }],
      variants: [
        { label: '128GB', attributeType: 'Storage', sku: 'DG-MB-SD128-128', priceDelta: 0, stockQty: 18 },
        { label: '256GB', attributeType: 'Storage', sku: 'DG-MB-SD128-256', priceDelta: 1400, stockQty: 8 },
      ],
    },
    {
      slug: 'ugreen-usb-c-otg-adapter',
      sku: 'DG-MB-OTG01',
      nameEn: 'Ugreen Aluminum USB-C to USB 3.0 OTG Adapter (5Gbps)',
      nameBn: 'ইউগ্রিন অ্যালুমিনিয়াম ইউএসবি-সি টু ইউএসবি ৩.০ ওটিজি অ্যাডাপ্টার',
      shortDescEn: 'Connect flash drives, keyboards & mice to any USB-C phone.',
      shortDescBn: 'ফোনে পেনড্রাইভ, কীবোর্ড ও মাউস সংযুক্ত করুন।',
      descriptionEn: 'Compact anodized aluminum shell supporting 5Gbps data sync.',
      descriptionBn: '৫Gbps ডেটা ট্রান্সফার সাপোর্টেড কমপ্যাক্ট ওটিজি অ্যাডাপ্টার।',
      categorySlug: 'mobile-accessories',
      brandSlug: 'ugreen',
      regularPrice: 650,
      salePrice: 490,
      stockQty: 40,
      primaryImage: null,
      svgKind: 'cable',
      isFeatured: false,
      specs: [{ labelEn: 'Transfer Rate', labelBn: 'গতি', value: '5Gbps USB 3.0' }],
      variants: [{ label: 'Space Gray', attributeType: 'Color', sku: 'DG-MB-OTG01-GRY', priceDelta: 0, stockQty: 40 }],
    },

    // 6. Watch & Accessories
    {
      slug: 'amazfit-active-2-amoled',
      sku: 'DG-WT-AMZA2',
      nameEn: 'Amazfit Active 2 Round AMOLED Smart Watch (GPS + BT Calling)',
      nameBn: 'অ্যামাজফিট অ্যাক্টিভ ২ অ্যামোলেড স্মার্ট ওয়াচ (জিপিএস ও কলিং)',
      shortDescEn: 'Stainless bezel, 10-day battery & 160+ sports modes.',
      shortDescBn: '১০ দিন ব্যাটারি ব্যাকআপ, জিপিএস ও ব্লুটুথ কলিং।',
      descriptionEn: 'Crystal-clear 2000-nit display with SpO2, heart rate, and sleep coaching.',
      descriptionBn: '২০০০ নিট উজ্জ্বল ডিসপ্লে ও হেলথ মনিটরিং সুবিধা।',
      categorySlug: 'watch-accessories',
      brandSlug: 'amazfit',
      regularPrice: 12900,
      salePrice: 10990,
      stockQty: 7,
      primaryImage: null,
      svgKind: 'powerbank',
      isFeatured: false,
      specs: [
        { labelEn: 'Display', labelBn: 'ডিসপ্লে', value: '1.32" AMOLED 2000 nits' },
        { labelEn: 'Battery', labelBn: 'ব্যাটারি', value: 'Up to 10 Days' },
      ],
      variants: [{ label: 'Obsidian Silicone', attributeType: 'Color', sku: 'DG-WT-AMZA2-BLK', priceDelta: 0, stockQty: 7 }],
    },
    {
      slug: 'xiaomi-smart-band-9-global',
      sku: 'DG-WT-XMB9',
      nameEn: 'Xiaomi Smart Band 9 Global Edition (21-Day Battery, 1.62" AMOLED)',
      nameBn: 'শাওমি স্মার্ট ব্যান্ড ৯ গ্লোবাল (২১ দিন ব্যাটারি ব্যাকআপ)',
      shortDescEn: 'Sleek aluminum frame, 5ATM waterproof & sleep tracking.',
      shortDescBn: 'অ্যালুমিনিয়াম ফ্রেম, ৫ এটিএম ওয়াটারপ্রুফ ও স্লিপ ট্র্যাকার।',
      descriptionEn: 'Lightweight daily fitness companion with 60Hz smooth display refresh rate.',
      descriptionBn: '৬০Hz ডিসপ্লে ও দৈনন্দিন ফিটনেস ট্র্যাকিং ব্যান্ড।',
      categorySlug: 'watch-accessories',
      brandSlug: 'xiaomi',
      regularPrice: 4490,
      salePrice: 3890,
      stockQty: 0,
      primaryImage: null,
      svgKind: 'powerbank',
      isFeatured: false,
      specs: [{ labelEn: 'Waterproof', labelBn: 'ওয়াটারপ্রুফ', value: '5ATM' }],
      variants: [{ label: 'Midnight Black', attributeType: 'Color', sku: 'DG-WT-XMB9-BLK', priceDelta: 0, stockQty: 0 }],
    },

    // 7. Audio & TWS
    {
      slug: 'soundcore-liberty-4-nc-tws',
      sku: 'DG-AU-SL4NC',
      nameEn: 'Anker Soundcore Liberty 4 NC Adaptive ANC TWS Earbuds',
      nameBn: 'অ্যাঙ্কার সাউন্ডকোর লিবার্টি ৪ এনসি অ্যাডাপটিভ এএনসি ইয়ারবাডস',
      shortDescEn: 'Up to 98.5% noise reduction, Hi-Res LDAC & 50h battery.',
      shortDescBn: '৯৮.৫% নয়েজ ক্যান্সেলেশন ও ৫০ ঘণ্টা ব্যাটারি ব্যাকআপ।',
      descriptionEn: 'Custom 11mm drivers, Adaptive ANC 2.0, multipoint Bluetooth 5.3, and wireless case.',
      descriptionBn: 'মাল্টিপয়েন্ট ব্লুটুথ ৫.৩ ও ওয়্যারলেস চার্জিং কেসসহ ফ্ল্যাগশিপ ইয়ারবাড।',
      categorySlug: 'audio-tws',
      brandSlug: 'soundcore',
      regularPrice: 8900,
      salePrice: 7490,
      stockQty: 16,
      primaryImage: IMG_TWS,
      svgKind: 'tws',
      isFeatured: true,
      specs: [
        { labelEn: 'ANC', labelBn: 'নয়েজ ক্যান্সেলেশন', value: 'Adaptive ANC 2.0 (50dB)' },
        { labelEn: 'Battery', labelBn: 'ব্যাটারি', value: '10h / 50h Total' },
      ],
      variants: [
        { label: 'Velvet Black', attributeType: 'Color', sku: 'DG-AU-SL4NC-BLK', priceDelta: 0, stockQty: 10 },
        { label: 'Navy Blue', attributeType: 'Color', sku: 'DG-AU-SL4NC-NVY', priceDelta: 150, stockQty: 6 },
      ],
    },
    {
      slug: 'oneplus-buds-3-dual-anc',
      sku: 'DG-AU-OPB3',
      nameEn: 'OnePlus Buds 3 Dual-Driver 49dB ANC TWS Earbuds',
      nameBn: 'ওয়ানপ্লাস বাডস ৩ ডুয়াল-ড্রাইভার ৪৯dB এএনসি ইয়ারবাডস',
      shortDescEn: '10.4mm woofer + 6mm tweeter, LHDC 5.0 & IP55 rating.',
      shortDescBn: 'ডুয়াল ড্রাইভার সাউন্ড, LHDC ৫.০ ও IP55 রেটিং।',
      descriptionEn: 'Metallic stem design with 7 hours playback from a quick 10-minute charge.',
      descriptionBn: 'মাত্র ১০ মিনিট চার্জে ৭ ঘণ্টা প্লেব্যাক সুবিধা।',
      categorySlug: 'audio-tws',
      brandSlug: 'oneplus',
      regularPrice: 6500,
      salePrice: 5490,
      stockQty: 11,
      primaryImage: IMG_TWS,
      svgKind: 'tws',
      isFeatured: false,
      specs: [{ labelEn: 'Drivers', labelBn: 'ড্রাইভার', value: '10.4mm + 6mm Dual' }],
      variants: [{ label: 'Metallic Gray', attributeType: 'Color', sku: 'DG-AU-OPB3-GRY', priceDelta: 0, stockQty: 11 }],
    },
    {
      slug: 'baseus-bowie-m2s-pro-anc',
      sku: 'DG-AU-BBM2S',
      nameEn: 'Baseus Bowie M2s Pro Spatial Audio 52dB ANC TWS Earbuds',
      nameBn: 'বেসিয়াস বাউয়ি M2s প্রো ৫২dB এএনসি ইয়ারবাডস',
      shortDescEn: 'Popular budget flagship — currently restocking soon.',
      shortDescBn: 'জনপ্রিয় বাজেট ফ্ল্যাগশিপ — খুব শীঘ্রই রিস্টক হবে।',
      descriptionEn: '52dB hybrid ANC paired with 0.06s low-latency gaming mode.',
      descriptionBn: '৫২ ডেসিবেল নয়েজ ক্যান্সেলেশন ও লো-লেটেন্সি গেমিং মোড।',
      categorySlug: 'audio-tws',
      brandSlug: 'baseus',
      regularPrice: 3800,
      salePrice: 3190,
      stockQty: 0,
      primaryImage: null,
      svgKind: 'tws',
      isFeatured: false,
      specs: [{ labelEn: 'Bluetooth', labelBn: 'ব্লুটুথ', value: 'Version 5.4' }],
      variants: [{ label: 'Moon White', attributeType: 'Color', sku: 'DG-AU-BBM2S-WHT', priceDelta: 0, stockQty: 0 }],
    },

    // 8. Multifunctional Hub & Cables
    {
      slug: 'ugreen-revodok-7in1-hub',
      sku: 'DG-HB-UG71',
      nameEn: 'Ugreen Revodok 7-in-1 USB-C Hub (4K60 HDMI, 100W PD, SD/TF)',
      nameBn: 'ইউগ্রিন রেভোডক ৭-ইন-১ ইউএসবি-সি হাব (৪কে HDMI ও ১০০ ওয়াট পিডি)',
      shortDescEn: 'Expand MacBook & ultrabooks with crisp 4K display & card reader.',
      shortDescBn: 'ল্যাপটপের জন্য ৪কে এইচডিএমআই, ইউএসবি ৩.০ ও কার্ড রিডার হাব।',
      descriptionEn: 'Aluminum body hub featuring 4K@60Hz HDMI, 100W PD pass-through, 2× USB-A 3.0, and SD/TF slots.',
      descriptionBn: 'অ্যালুমিনিয়াম বডি, ১০০ ওয়াট পাস-থ্রু চার্জিং ও ৪কে ৬০Hz আউটপুট।',
      categorySlug: 'hub-cables',
      brandSlug: 'ugreen',
      regularPrice: 3900,
      salePrice: 3250,
      stockQty: 19,
      primaryImage: null,
      svgKind: 'cable',
      isFeatured: false,
      specs: [
        { labelEn: 'HDMI', labelBn: 'এইচডিএমআই', value: '4K @ 60Hz' },
        { labelEn: 'Power Delivery', labelBn: 'পিডি চার্জ', value: '100W Pass-through' },
      ],
      variants: [{ label: '7-in-1 Space Gray', attributeType: 'Edition', sku: 'DG-HB-UG71-SG', priceDelta: 0, stockQty: 19 }],
    },
    {
      slug: 'baseus-8k-hdmi-21-cable',
      sku: 'DG-HB-BH8K',
      nameEn: 'Baseus High Definition 8K@60Hz Braided HDMI 2.1 Cable (2m)',
      nameBn: 'বেসিয়াস ৮কে ৬০Hz ব্রেইডেড এইচডিএমআই ২.১ কেবল (২ মিটার)',
      shortDescEn: '48Gbps bandwidth ideal for gaming monitors & smart TVs.',
      shortDescBn: 'গেমিং মনিটর ও স্মার্ট টিভির জন্য ৪৮Gbps কেবল।',
      descriptionEn: 'Gold-plated connectors and nylon shielding supporting HDR10+ and eARC.',
      descriptionBn: 'গোল্ড প্লেটেড কানেক্টরসহ HDR10+ ও eARC সাপোর্টেড কেবল।',
      categorySlug: 'hub-cables',
      brandSlug: 'baseus',
      regularPrice: 1200,
      salePrice: 890,
      stockQty: 25,
      primaryImage: null,
      svgKind: 'cable',
      isFeatured: false,
      specs: [{ labelEn: 'Bandwidth', labelBn: 'ব্যান্ডউইথ', value: '48Gbps HDMI 2.1' }],
      variants: [{ label: '2m Braided', attributeType: 'Storage', sku: 'DG-HB-BH8K-2M', priceDelta: 0, stockQty: 25 }],
    },

    // 9. Computer & IT Gear
    {
      slug: 'logitech-mx-master-3s-mouse',
      sku: 'DG-IT-LMX3S',
      nameEn: 'Logitech MX Master 3S Wireless Performance Mouse (8000 DPI)',
      nameBn: 'লজিটেক MX Master 3S ওয়্যারলেস মাউস (৮০০০ ডিপিআই)',
      shortDescEn: 'Quiet clicks, MagSpeed wheel & multi-OS Flow productivity.',
      shortDescBn: 'সাইলেন্ট ক্লিক ও ম্যাগস্পিড স্ক্রলসহ প্রোডাক্টিভিটি মাউস।',
      descriptionEn: 'Ergonomic flagship mouse engineered for developers, editors, and analysts.',
      descriptionBn: 'ডেভেলপার ও এডিটরদের জন্য আরগোনমিক ফ্ল্যাগশিপ ওয়্যারলেস মাউস।',
      categorySlug: 'computer-it-gear',
      brandSlug: 'logitech',
      regularPrice: 12500,
      salePrice: 11290,
      stockQty: 5,
      primaryImage: null,
      svgKind: 'charger',
      isFeatured: false,
      specs: [
        { labelEn: 'Sensor', labelBn: 'সেন্সর', value: '8000 DPI Darkfield' },
        { labelEn: 'Battery', labelBn: 'ব্যাটারি', value: '70 Days USB-C' },
      ],
      variants: [{ label: 'Graphite', attributeType: 'Color', sku: 'DG-IT-LMX3S-GR', priceDelta: 0, stockQty: 5 }],
    },
    {
      slug: 'tplink-archer-ax23-wifi6',
      sku: 'DG-IT-AX23',
      nameEn: 'TP-Link Archer AX23 AX1800 Dual-Band Wi-Fi 6 Gigabit Router',
      nameBn: 'টিপি-লিংক আর্চার AX23 ওয়াই-ফাই ৬ গিগাবিট রাউটার',
      shortDescEn: 'High-speed dual-band coverage for offices & apartments.',
      shortDescBn: 'অফিস ও বাসার জন্য হাই-স্পিড ডুয়াল-ব্যান্ড ওয়াই-ফাই ৬ রাউটার।',
      descriptionEn: 'Supports OFDMA, MU-MIMO, and OneMesh expansion for lag-free video calls.',
      descriptionBn: 'ল্যাগ-ফ্রি মিটিং ও স্ট্রিমিংয়ের জন্য ওয়াই-ফাই ৬ গিগাবিট রাউটার।',
      categorySlug: 'computer-it-gear',
      brandSlug: 'tp-link',
      regularPrice: 5400,
      salePrice: 4690,
      stockQty: 12,
      primaryImage: null,
      svgKind: 'charger',
      isFeatured: false,
      specs: [{ labelEn: 'Speed', labelBn: 'গতি', value: 'AX1800 (1.8 Gbps)' }],
      variants: [{ label: 'AX1800 Gigabit', attributeType: 'Edition', sku: 'DG-IT-AX23-BD', priceDelta: 0, stockQty: 12 }],
    },

    // 10. Unique & Lifestyle Gadgets
    {
      slug: 'baseus-i-wok-monitor-light',
      sku: 'DG-LF-BWOK',
      nameEn: 'Baseus i-Wok Asymmetric USB Monitor Light Bar (Eye-Care LED)',
      nameBn: 'বেসিয়াস i-Wok মনিটর লাইট বার (আই-কেয়ার এলইডি)',
      shortDescEn: 'Zero screen glare with stepless brightness & color temp.',
      shortDescBn: 'স্ক্রিনে কোনো প্রতিফলন ছাড়াই আরামদায়ক ডেস্ক লাইটিং।',
      descriptionEn: 'Weighted clip fits curved and flat monitors cleanly while freeing desk space.',
      descriptionBn: 'ফ্ল্যাট ও কার্ভড মনিটরে সহজেই ফিট হয় ও চোখের আরাম দেয়।',
      categorySlug: 'unique-lifestyle-gadgets',
      brandSlug: 'baseus',
      regularPrice: 3200,
      salePrice: 2590,
      stockQty: 9,
      primaryImage: null,
      svgKind: 'charger',
      isFeatured: false,
      specs: [{ labelEn: 'Color Temp', labelBn: 'কালার টেম্পারেচার', value: '2800K – 5500K' }],
      variants: [{ label: 'Pro Black', attributeType: 'Color', sku: 'DG-LF-BWOK-BLK', priceDelta: 0, stockQty: 9 }],
    },
    {
      slug: 'ugreen-smart-tracker-finder',
      sku: 'DG-LF-UGTRK',
      nameEn: 'Ugreen FineTrack Smart Bluetooth Item Finder (Apple Find My)',
      nameBn: 'ইউগ্রিন ফাইনট্র্যাক স্মার্ট ব্লুটুথ ট্র্যাকার',
      shortDescEn: 'Track keys, wallets, bags & luggage effortlessly.',
      shortDescBn: 'চাবি, মানিব্যাগ ও ল্যাগেজ সহজেই খুঁজে পান।',
      descriptionEn: 'Ultra-loud alert chime with replaceable 2-year coin battery.',
      descriptionBn: '২ বছর ব্যাটারি ব্যাকআপসহ স্মার্ট আইটেম লোকেটর।',
      categorySlug: 'unique-lifestyle-gadgets',
      brandSlug: 'ugreen',
      regularPrice: 1850,
      salePrice: 1490,
      stockQty: 4,
      primaryImage: null,
      svgKind: 'powerbank',
      isFeatured: false,
      specs: [{ labelEn: 'Battery Life', labelBn: 'ব্যাটারি', value: '2 Years Replaceable' }],
      variants: [{ label: 'Single Tag', attributeType: 'Edition', sku: 'DG-LF-UGTRK-1', priceDelta: 0, stockQty: 4 }],
    },
  ];

  let firstProductId: number | null = null;
  let secondProductId: number | null = null;

  for (const seed of catalogProducts) {
    const { categorySlug, brandSlug, variants, ...rest } = seed;
    const categoryId = catIdBySlug[categorySlug];
    if (!categoryId) continue;
    const brandId = brandIdBySlug[brandSlug] ?? null;

    const [prod] = await db
      .insert(products)
      .values({
        ...rest,
        categoryId,
        brandId,
        galleryImages: rest.primaryImage ? [rest.primaryImage] : [],
        approvalStatus: 'published',
        isActive: true,
      })
      .onConflictDoUpdate({
        target: products.slug,
        set: {
          nameEn: rest.nameEn,
          nameBn: rest.nameBn,
          categoryId,
          brandId,
          regularPrice: rest.regularPrice,
          salePrice: rest.salePrice,
          primaryImage: rest.primaryImage,
          svgKind: rest.svgKind,
          isFeatured: rest.isFeatured,
          isActive: true,
        },
      })
      .returning();

    if (!firstProductId) firstProductId = prod.id;
    else if (!secondProductId) secondProductId = prod.id;

    const existingVars = await db.select().from(productVariants).where(eq(productVariants.productId, prod.id));
    if (existingVars.length === 0 && variants.length > 0) {
      await db.insert(productVariants).values(variants.map((v) => ({ ...v, productId: prod.id })));
    }
  }

  // Assign every product across the 3 approved vendors for realistic multi-vendor marketplace
  const allActiveProducts = await db.select().from(products);
  const officialId = vendorIdBySlug['digishop-official'];
  const techGearId = vendorIdBySlug['techgear-hub-bd'];
  const soundWaveId = vendorIdBySlug['soundwave-gadgets'];

  for (const prod of allActiveProducts) {
    const catEntry = Object.entries(catIdBySlug).find(([, cid]) => cid === prod.categoryId);
    const catSlug = catEntry?.[0] ?? '';
    let assignedVendorId = officialId;
    if (['charger-cable', 'hub-cables', 'computer-it-gear'].includes(catSlug)) {
      assignedVendorId = prod.id % 2 === 0 ? techGearId : officialId;
    } else if (['audio-tws', 'watch-accessories', 'unique-lifestyle-gadgets'].includes(catSlug)) {
      assignedVendorId = soundWaveId;
    } else if (['car-accessories', 'mobile-accessories'].includes(catSlug)) {
      assignedVendorId = techGearId;
    } else if (catSlug === 'power-bank') {
      assignedVendorId = prod.id % 2 === 0 ? officialId : techGearId;
    }
    if (assignedVendorId) {
      await db.update(products).set({ vendorId: assignedVendorId }).where(eq(products.id, prod.id));
    }
  }

  // Seed telegram_settings if not already saved
  const existingTg = await db.select().from(siteSettings).where(eq(siteSettings.key, 'telegram_settings')).limit(1);
  if (existingTg.length === 0) {
    await db.insert(siteSettings).values({
      key: 'telegram_settings',
      valueJson: {
        botToken: '',
        webhookEnabled: false,
        defaultCommissionPercent: 10,
      },
      updatedAt: new Date(),
    });
  }

  // 5. Update CMS Banners & Settings for DigiShop rebrand
  await db
    .insert(siteSettings)
    .values({ key: 'promo', valueJson: DEFAULT_PROMO_SETTINGS, updatedAt: new Date() })
    .onConflictDoUpdate({ target: siteSettings.key, set: { valueJson: DEFAULT_PROMO_SETTINGS, updatedAt: new Date() } });

  await db
    .insert(siteSettings)
    .values({ key: 'trust_badges', valueJson: { items: DEFAULT_TRUST_BADGES }, updatedAt: new Date() })
    .onConflictDoUpdate({ target: siteSettings.key, set: { valueJson: { items: DEFAULT_TRUST_BADGES }, updatedAt: new Date() } });

  const existingBanners = await db.select().from(cmsBanners);
  if (existingBanners.length === 0) {
    await db.insert(cmsBanners).values(DEFAULT_HERO_BANNERS);
  }

  // 6. Seed Coupons
  await db
    .insert(coupons)
    .values([
      {
        code: 'WELCOME10',
        discountPercent: 10,
        minOrderAmount: 1000,
        maxDiscount: 2000,
        isActive: true,
        descriptionEn: '10% off your first order (up to ৳2,000)',
        descriptionBn: 'প্রথম অর্ডারে ১০% ছাড় (সর্বোচ্চ ৳২,০০০)',
      },
      {
        code: 'DIGI5',
        discountPercent: 5,
        minOrderAmount: 1500,
        maxDiscount: 1000,
        isActive: true,
        descriptionEn: '5% extra discount on IT gear & gadgets',
        descriptionBn: 'আইটি গিয়ার ও গ্যাজেটে অতিরিক্ত ৫% ছাড়',
      },
    ])
    .onConflictDoNothing();

  // 7. Seed sample Product Questions/Reviews for hardware products
  const existingQs = await db.select().from(productQuestions).limit(1);
  if (existingQs.length === 0 && firstProductId && secondProductId) {
    await db.insert(productQuestions).values([
      {
        productId: firstProductId,
        customerName: 'Tareq Mahmud',
        questionText: 'Does this 100W GaN charger support fast PD charging for MacBook Pro M3 and iPhone together?',
        rating: 5,
        status: 'open',
      },
      {
        productId: secondProductId,
        customerName: 'Farhana Islam',
        questionText: 'Is a Type-C to Type-C 100W cable included inside the box or sold separately?',
        rating: 4,
        status: 'open',
      },
      {
        productId: firstProductId,
        customerName: 'Kamrul Hasan',
        questionText: 'Super fast delivery inside Dhaka and genuine Anker packaging. Very satisfied!',
        rating: 5,
        replyText: 'Thank you for choosing DigiShop! Feel free to ask any follow-up questions here.',
        repliedBy: 'Sadia Afrin (Moderator)',
        status: 'answered',
        repliedAt: new Date(Date.now() - 86400_000),
      },
    ]);
  }

  // 8. Seed a sample Restock Alert & Nagad/bKash order if needed
  const existingAlerts = await db.select().from(restockAlerts).limit(1);
  const [oosProduct] = await db.select().from(products).where(eq(products.sku, 'DG-AU-BBM2S')).limit(1);
  if (existingAlerts.length === 0 && oosProduct) {
    await db.insert(restockAlerts).values({
      productId: oosProduct.id,
      userId: customerUser?.id ?? null,
      contactEmail: 'rafiq.ahmed@example.com',
      contactPhone: '01819556677',
      notified: false,
    });
  }

  const existingOrd = await db.select().from(orders).where(eq(orders.orderCode, 'DG-2026-2041')).limit(1);
  if (existingOrd.length === 0 && firstProductId) {
    const [ord] = await db
      .insert(orders)
      .values({
        orderCode: 'DG-2026-2041',
        userId: customerUser?.id ?? null,
        customerName: 'Nayeem Siddiqui',
        customerPhone: '01911223344',
        customerEmail: 'nayeem@example.com',
        shippingAddress: 'House 15, Mirpur DOHS, Dhaka',
        district: 'Dhaka',
        area: 'inside_dhaka',
        subtotal: 5690,
        discountAmount: 0,
        deliveryFee: 0,
        totalAmount: 5690,
        paymentMethod: 'nagad',
        paymentStatus: 'paid',
        paymentRef: 'NGD48291TX',
        trxVerified: false,
        status: 'pending',
      })
      .returning();

    await db.insert(orderItems).values({
      orderId: ord.id,
      productId: firstProductId,
      productNameEn: 'Anker Prime 100W GaN Wall Charger (3-Port USB-C PD 3.0)',
      productNameBn: 'অ্যাঙ্কার প্রাইম ১০০ ওয়াট GaN ওয়াল চার্জার (৩-পোর্ট পিডি)',
      sku: 'DG-CH-A100G',
      variantLabel: 'Space Black · 100W',
      unitPrice: 5690,
      quantity: 1,
      lineTotal: 5690,
    });
  }

  // 9. Seed initial vendor sub-orders, payout & notification logs for populated Vendor & Admin dashboards
  const existingSubOrders = await db.select().from(vendorSubOrders).limit(1);
  const [sampleOrder] = await db.select().from(orders).where(eq(orders.orderCode, 'DG-2026-2041')).limit(1);
  if (existingSubOrders.length === 0 && sampleOrder && techGearId && soundWaveId) {
    await db.insert(vendorSubOrders).values([
      {
        orderId: sampleOrder.id,
        subOrderCode: `${sampleOrder.orderCode}-V${techGearId}`,
        vendorId: techGearId,
        subtotal: 5690,
        commissionPercent: 8,
        commissionAmount: 455,
        vendorEarning: 5235,
        deliveryFee: 0,
        freeDeliveryApplied: true,
        customerName: sampleOrder.customerName,
        customerPhone: sampleOrder.customerPhone,
        shippingAddress: sampleOrder.shippingAddress,
        district: sampleOrder.district,
        area: sampleOrder.area,
        status: 'accepted',
        itemsJson: [
          {
            productId: firstProductId,
            nameEn: 'Anker Prime 100W GaN Wall Charger (3-Port USB-C PD 3.0)',
            sku: 'DG-CH-A100G',
            variantLabel: 'Space Black · 100W',
            unitPrice: 5690,
            quantity: 1,
            lineTotal: 5690,
          },
        ],
      },
      {
        orderId: sampleOrder.id,
        subOrderCode: `${sampleOrder.orderCode}-V${soundWaveId}`,
        vendorId: soundWaveId,
        subtotal: 7490,
        commissionPercent: 10,
        commissionAmount: 749,
        vendorEarning: 6741,
        deliveryFee: 0,
        freeDeliveryApplied: true,
        customerName: 'Tasnim Chowdhury',
        customerPhone: '01755667788',
        shippingAddress: 'House 8, Road 12, Banani, Dhaka',
        district: 'Dhaka',
        area: 'inside_dhaka',
        status: 'delivered',
        itemsJson: [
          {
            productId: secondProductId,
            nameEn: 'Anker Soundcore Liberty 4 NC Adaptive ANC TWS Earbuds',
            sku: 'DG-AU-SL4NC',
            variantLabel: 'Velvet Black',
            unitPrice: 7490,
            quantity: 1,
            lineTotal: 7490,
          },
        ],
      },
    ]);

    await db.insert(vendorPayouts).values([
      {
        vendorId: techGearId,
        amount: 4200,
        method: 'bkash',
        reference: 'BKX9924812',
        status: 'paid',
        note: 'Weekly marketplace settlement',
        paidAt: new Date(Date.now() - 2 * 86400_000),
      },
      {
        vendorId: soundWaveId,
        amount: 5500,
        method: 'bank',
        reference: 'EBL-2026-4410',
        status: 'paid',
        note: 'Monthly EFT payout',
        paidAt: new Date(Date.now() - 4 * 86400_000),
      },
    ]);

    await db.insert(notificationLogs).values([
      {
        vendorId: techGearId,
        orderId: sampleOrder.id,
        subOrderCode: `${sampleOrder.orderCode}-V${techGearId}`,
        channel: 'telegram',
        recipientChatId: '5849201142',
        payloadText: `New DigiShop Order: ${sampleOrder.orderCode}-V${techGearId}\nItems: 1x Anker Prime 100W GaN Wall Charger (৳5,690)\nCommission (8%): -৳455 | Net: ৳5,235\nDelivery: FREE\nCustomer: ${sampleOrder.customerName} (${sampleOrder.customerPhone})\nAddress: ${sampleOrder.shippingAddress}`,
        deliveryMode: 'simulated',
        status: 'logged',
      },
    ]);
  }

  // 10. v6 Marketplace Trust, Vendor Privacy & Sponsored Boost Slots Seed
  await db.update(vendors).set({ cityArea: 'Kawran Bazar, Dhaka', totalSold: 420 }).where(eq(vendors.slug, 'digishop-official'));
  await db.update(vendors).set({ cityArea: 'Elephant Road, Dhaka', totalSold: 185 }).where(eq(vendors.slug, 'techgear-hub-bd'));
  await db.update(vendors).set({ cityArea: 'Gulshan, Dhaka', totalSold: 142 }).where(eq(vendors.slug, 'soundwave-gadgets'));
  await db.update(vendors).set({ cityArea: 'Banani, Dhaka', totalSold: 0 }).where(eq(vendors.slug, 'apex-mobile-zone'));

  // Scrub any old phone numbers from public Q&A replies
  await db
    .update(productQuestions)
    .set({ replyText: 'Thank you for choosing DigiShop! Ask us here anytime about warranty or compatibility.' })
    .where(eq(productQuestions.repliedBy, 'Sadia Afrin (Moderator)'));

  // Ensure boost_pricing exists
  const existingPricing = await db.select().from(siteSettings).where(eq(siteSettings.key, 'boost_pricing')).limit(1);
  if (existingPricing.length === 0) {
    await db.insert(siteSettings).values({
      key: 'boost_pricing',
      valueJson: DEFAULT_BOOST_PRICING,
      updatedAt: new Date(),
    });
  }

  // Vendor-scoped coupon example
  if (techGearId) {
    await db
      .insert(coupons)
      .values({
        code: 'TECHGEAR5',
        vendorId: techGearId,
        discountPercent: 5,
        minOrderAmount: 1000,
        maxDiscount: 800,
        isActive: true,
        descriptionEn: '5% off TechGear Hub BD items only',
        descriptionBn: 'শুধুমাত্র TechGear Hub BD-এর পণ্যে ৫% ছাড়',
      })
      .onConflictDoNothing();
  }

  // Ensure sample products & vendors exist for Q&A, reviews, returns, and boost slots
  const allProds = await db.select().from(products);
  const pubProds = allProds.filter((p) => p.approvalStatus === 'published' && p.stockQty > 0);
  const techProds = pubProds.filter((p) => p.vendorId === techGearId);
  const soundProds = pubProds.filter((p) => p.vendorId === soundWaveId);
  const firstBoostProd = techProds[0] ?? pubProds[0];
  const secondBoostProd = soundProds[0] ?? pubProds[1] ?? firstBoostProd;
  const flashProd =
    pubProds.find((p) => p.salePrice && (p.regularPrice - p.salePrice) / p.regularPrice >= 0.15) ??
    pubProds.find((p) => p.salePrice && p.salePrice < p.regularPrice) ??
    firstBoostProd;
  const spotlightProd = techProds[1] ?? pubProds[2] ?? firstBoostProd;

  // Ensure flashProd genuinely has >= 15% discount for flash sale rule
  if (flashProd && (!flashProd.salePrice || (flashProd.regularPrice - flashProd.salePrice) / flashProd.regularPrice < 0.15)) {
    const newSale = Math.round(flashProd.regularPrice * 0.8);
    await db.update(products).set({ salePrice: newSale }).where(eq(products.id, flashProd.id));
  }

  // Tag existing questions with vendorId for vendor Q&A inbox
  const allQs = await db.select().from(productQuestions);
  for (const q of allQs) {
    if (!q.vendorId) {
      const prod = allProds.find((p) => p.id === q.productId);
      if (prod?.vendorId) {
        await db.update(productQuestions).set({ vendorId: prod.vendorId }).where(eq(productQuestions.id, q.id));
      }
    }
  }

  // Add a sample vendor Q&A linked to techGearId
  if (firstBoostProd && techGearId && allQs.length < 4) {
    await db.insert(productQuestions).values({
      productId: firstBoostProd.id,
      vendorId: techGearId,
      customerName: 'Nadia Chowdhury',
      questionText: 'Does it include UK 3-pin plug adapter for Bangladesh wall sockets?',
      rating: 5,
      replyText: 'Yes! Every unit includes official warranty support and works directly with BD 220V sockets.',
      repliedBy: 'TechGear Hub BD',
      isPublic: true,
      status: 'answered',
      repliedAt: new Date(Date.now() - 3 * 3600_000),
    });
  }

  // Update one sub-order to delivered + courier tracking so escrow wallet, reviews & returns work immediately
  const subRows = await db.select().from(vendorSubOrders);
  const deliveredCandidate = subRows.find((s) => s.vendorId === soundWaveId) ?? subRows[0];
  if (deliveredCandidate && (deliveredCandidate.status !== 'delivered' || !deliveredCandidate.trackingCode)) {
    await db
      .update(vendorSubOrders)
      .set({
        status: 'delivered',
        courierName: deliveredCandidate.courierName || 'Steadfast',
        trackingCode: deliveredCandidate.trackingCode || 'STD-DG-204109',
        shippedAt: deliveredCandidate.shippedAt ?? new Date(Date.now() - 2 * 86400_000),
        deliveredAt: deliveredCandidate.deliveredAt ?? new Date(Date.now() - 86400_000),
        walletCredited: true,
      })
      .where(eq(vendorSubOrders.id, deliveredCandidate.id));
  }

  // Seed Verified Buyer Reviews
  const existingReviews = await db.select().from(productReviews).limit(1);
  if (existingReviews.length === 0 && customerUser && firstBoostProd) {
    await db.insert(productReviews).values([
      {
        productId: firstBoostProd.id,
        vendorId: firstBoostProd.vendorId ?? techGearId ?? null,
        userId: customerUser.id,
        orderId: deliveredCandidate?.orderId ?? null,
        subOrderId: deliveredCandidate?.id ?? null,
        customerName: 'Rafiq Ahmed',
        rating: 5,
        comment: 'Genuine sealed box, zero heating under full load. Arrived next morning via Steadfast!',
        photoUrl: IMG_CHARGER,
        isVerifiedPurchase: true,
      },
      ...(secondBoostProd
        ? [
            {
              productId: secondBoostProd.id,
              vendorId: secondBoostProd.vendorId ?? soundWaveId ?? null,
              userId: customerUser.id,
              orderId: deliveredCandidate?.orderId ?? null,
              subOrderId: deliveredCandidate?.id ?? null,
              customerName: 'Saima Rahman',
              rating: 5,
              comment: 'Crystal clear sound and impressive ANC on Dhaka commute. Worth every taka.',
              photoUrl: IMG_TWS,
              isVerifiedPurchase: true,
            },
          ]
        : []),
    ]);
  }

  // Seed Return Request sample
  const existingReturns = await db.select().from(returnRequests).limit(1);
  if (existingReturns.length === 0 && customerUser && deliveredCandidate) {
    await db.insert(returnRequests).values({
      orderId: deliveredCandidate.orderId,
      subOrderId: deliveredCandidate.id,
      vendorId: deliveredCandidate.vendorId,
      userId: customerUser.id,
      customerName: 'Rafiq Ahmed',
      reason: 'Missing Accessory in Box',
      details: 'Extra silicone ear-tip pouch was missing from the outer sleeve. Requesting partial replacement/refund.',
      photoUrl: IMG_TWS,
      refundAmount: 500,
      status: 'pending',
    });
  }

  // Seed Sponsored Boost Slots (Active + Pending)
  const existingBoosts = await db.select().from(sponsoredSlots).limit(1);
  if (existingBoosts.length === 0 && firstBoostProd && secondBoostProd && techGearId && soundWaveId) {
    const now = Date.now();
    await db.insert(sponsoredSlots).values([
      {
        vendorId: techGearId,
        productId: firstBoostProd.id,
        zone: 'hero_banner',
        categoryId: firstBoostProd.categoryId,
        durationDays: 7,
        feeAmount: 3000,
        paymentMethod: 'bkash',
        paymentRef: 'BKX7741029',
        bannerTitle: `${firstBoostProd.nameEn}`,
        bannerSubtitle: 'Verified Seller Spotlight · Express dispatch from Elephant Road, Dhaka.',
        bannerImageUrl: HERO_IMG_2,
        status: 'active',
        startDate: new Date(now - 86400_000),
        endDate: new Date(now + 6 * 86400_000),
        viewsCount: 384,
        attributedOrders: 14,
      },
      {
        vendorId: soundWaveId,
        productId: flashProd.id,
        zone: 'flash_sale',
        categoryId: flashProd.categoryId,
        durationDays: 7,
        feeAmount: 1800,
        paymentMethod: 'wallet',
        paymentRef: 'WAL-SW-102',
        status: 'active',
        startDate: new Date(now - 12 * 3600_000),
        endDate: new Date(now + 5 * 86400_000),
        viewsCount: 512,
        attributedOrders: 19,
      },
      {
        vendorId: techGearId,
        productId: firstBoostProd.id,
        zone: 'featured_product',
        categoryId: firstBoostProd.categoryId,
        durationDays: 7,
        feeAmount: 1200,
        paymentMethod: 'bkash',
        paymentRef: 'BKX8819201',
        status: 'active',
        startDate: new Date(now - 2 * 86400_000),
        endDate: new Date(now + 5 * 86400_000),
        viewsCount: 296,
        attributedOrders: 9,
      },
      {
        vendorId: soundWaveId,
        productId: spotlightProd.id,
        zone: 'category_spotlight',
        categoryId: spotlightProd.categoryId,
        durationDays: 3,
        feeAmount: 500,
        paymentMethod: 'nagad',
        paymentRef: 'NGD4412098',
        status: 'pending',
        viewsCount: 0,
        attributedOrders: 0,
      },
    ]);
  }

  // Audit Log Entry
  await db.insert(auditLogs).values({
    actorUserId: adminUser?.id ?? modUser?.id ?? null,
    actorName: 'Engr. Emran Hossain (Admin)',
    actorRole: 'admin',
    action: 'CATALOG_SEED',
    entityType: 'system',
    entityId: SEED_VERSION,
    summary: 'Upgraded DigiShop to v6: Vendor Privacy, Escrow Courier Fulfillment, Reviews, Returns, Vendor Coupons & Sponsored Boost Slots',
  });

  // Mark seed version complete
  await db
    .insert(siteSettings)
    .values({ key: 'seed_version', valueJson: { version: SEED_VERSION }, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: siteSettings.key,
      set: { valueJson: { version: SEED_VERSION }, updatedAt: new Date() },
    });

  console.log('DigiShop v6 marketplace trust & sponsored slots seed complete.');
}

export async function ensureSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runSeedInternal().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  await seedPromise;
}
