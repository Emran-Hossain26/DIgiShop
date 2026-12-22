import type { CategoryDTO, ProductDTO, PublicVendorDTO } from '../shared/types.ts';

export interface SeoConfig {
  title: string;
  description: string;
  keywords?: string;
  canonicalPath?: string;
  ogType?: 'website' | 'product';
  ogImage?: string;
  robots?: string;
  jsonLd?: Record<string, unknown> | Array<Record<string, unknown>>;
}

function setMetaTag(attr: 'name' | 'property', key: string, content: string) {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function setCanonical(href: string) {
  let el = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', 'canonical');
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

function setJsonLd(payload?: SeoConfig['jsonLd']) {
  const id = 'digishop-jsonld';
  const existing = document.getElementById(id);
  if (!payload) {
    existing?.remove();
    return;
  }
  const script = existing ?? document.createElement('script');
  script.id = id;
  script.setAttribute('type', 'application/ld+json');
  script.textContent = JSON.stringify(payload);
  if (!existing) document.head.appendChild(script);
}

export function applyPageSeo(cfg: SeoConfig) {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  const origin = window.location.origin;
  const canonicalUrl = cfg.canonicalPath ? `${origin}${cfg.canonicalPath}` : `${origin}${window.location.pathname}`;
  const ogImage = cfg.ogImage
    ? cfg.ogImage.startsWith('http')
      ? cfg.ogImage
      : `${origin}${cfg.ogImage.startsWith('/') ? '' : '/'}${cfg.ogImage}`
    : `${origin}/pwa-512x512.png`;

  document.title = cfg.title;
  setMetaTag('name', 'description', cfg.description);
  if (cfg.keywords) setMetaTag('name', 'keywords', cfg.keywords);
  setMetaTag('name', 'robots', cfg.robots ?? 'index, follow');
  setCanonical(canonicalUrl);

  setMetaTag('property', 'og:title', cfg.title);
  setMetaTag('property', 'og:description', cfg.description);
  setMetaTag('property', 'og:type', cfg.ogType ?? 'website');
  setMetaTag('property', 'og:url', canonicalUrl);
  setMetaTag('property', 'og:image', ogImage);
  setMetaTag('property', 'og:site_name', 'DigiShop');

  setMetaTag('name', 'twitter:card', 'summary_large_image');
  setMetaTag('name', 'twitter:title', cfg.title);
  setMetaTag('name', 'twitter:description', cfg.description);
  setMetaTag('name', 'twitter:image', ogImage);

  setJsonLd(cfg.jsonLd);
}

export function buildHomeSeo(origin: string): SeoConfig {
  return {
    title: 'DigiShop — IT Gear, Gadgets & Accessories in Bangladesh',
    description:
      'Shop genuine GaN chargers, 4K dash cams, TWS earbuds, power banks, smart watches, and IT gear in Bangladesh with bKash, Nagad, card, or Cash on Delivery.',
    keywords:
      'DigiShop, gadgets Bangladesh, IT gear BD, GaN charger price in Bangladesh, TWS earbuds BD, dash cam Bangladesh, power bank Dhaka',
    canonicalPath: '/',
    ogType: 'website',
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'Organization',
        name: 'DigiShop',
        url: origin,
        logo: `${origin}/pwa-512x512.png`,
        contactPoint: {
          '@type': 'ContactPoint',
          telephone: '+8801924437817',
          contactType: 'customer service',
          areaServed: 'BD',
          availableLanguage: ['English', 'Bengali'],
        },
        address: {
          '@type': 'PostalAddress',
          streetAddress: 'Kawran Bazar',
          addressLocality: 'Dhaka',
          addressCountry: 'BD',
        },
      },
      {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: 'DigiShop',
        url: origin,
        potentialAction: {
          '@type': 'SearchAction',
          target: `${origin}/catalog?q={search_term_string}`,
          'query-input': 'required name=search_term_string',
        },
      },
    ],
  };
}

export function buildProductSeo(
  product: ProductDTO,
  origin: string,
  ratingInfo?: { avgRating: number; reviewCount: number },
): SeoConfig {
  const brand = product.brandName || 'Genuine';
  const price = product.salePrice ?? product.regularPrice;
  const title =
    product.seoTitle?.trim() || `${product.nameEn} Price in Bangladesh | ${brand} | DigiShop`;
  const description =
    product.seoDescription?.trim() ||
    `${product.nameEn} by ${brand} — ৳${price.toLocaleString('en-US')}. ${product.shortDescEn || 'Authentic product with official warranty.'} ${product.warrantyTextEn || 'Official Warranty'}. Fast delivery across Bangladesh from DigiShop.`;
  const keywords =
    product.metaKeywords?.trim() ||
    [
      product.nameEn,
      product.sku,
      brand,
      product.categoryNameEn,
      'price in Bangladesh',
      'buy online BD',
      'DigiShop',
    ]
      .filter(Boolean)
      .join(', ');

  const productPath = `/product/${product.slug}`;
  const productLd: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.nameEn,
    image: product.primaryImage
      ? product.primaryImage.startsWith('http')
        ? product.primaryImage
        : `${origin}${product.primaryImage}`
      : `${origin}/pwa-512x512.png`,
    description,
    sku: product.sku,
    brand: { '@type': 'Brand', name: brand },
    offers: {
      '@type': 'Offer',
      url: `${origin}${productPath}`,
      priceCurrency: 'BDT',
      price: String(price),
      availability:
        product.stockQty > 0
          ? 'https://schema.org/InStock'
          : 'https://schema.org/OutOfStock',
      itemCondition: 'https://schema.org/NewCondition',
    },
  };

  if (ratingInfo && ratingInfo.reviewCount > 0) {
    productLd.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: String(ratingInfo.avgRating),
      reviewCount: String(ratingInfo.reviewCount),
    };
  }

  const breadcrumbs: Array<Record<string, unknown>> = [
    { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
  ];
  if (product.categoryNameEn) {
    breadcrumbs.push({
      '@type': 'ListItem',
      position: 2,
      name: product.categoryNameEn,
      item: `${origin}/category/${product.categorySlug || 'all'}`,
    });
  }
  breadcrumbs.push({
    '@type': 'ListItem',
    position: breadcrumbs.length + 1,
    name: product.nameEn,
    item: `${origin}${productPath}`,
  });

  return {
    title,
    description,
    keywords,
    canonicalPath: productPath,
    ogType: 'product',
    ogImage: product.primaryImage ?? undefined,
    jsonLd: [
      productLd,
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: breadcrumbs,
      },
    ],
  };
}

export function buildCategorySeo(
  cat: CategoryDTO | null,
  parentCat: CategoryDTO | null,
  origin: string,
  fallbackLabel = 'All IT Gear & Gadgets',
): SeoConfig {
  const name = cat?.nameEn || fallbackLabel;
  const title = cat?.metaTitle?.trim() || `${name} Price in Bangladesh — Buy Online | DigiShop`;
  const description =
    cat?.metaDescription?.trim() ||
    cat?.descriptionEn?.trim() ||
    `Explore genuine ${name} in Bangladesh at the best prices. Official warranty, verified sellers, fast Dhaka & nationwide delivery on DigiShop.`;
  const keywords =
    cat?.metaKeywords?.trim() ||
    `${name}, ${name} price in Bangladesh, buy ${name} online BD, DigiShop`;

  const path = cat
    ? parentCat
      ? `/category/${parentCat.slug}/${cat.slug}`
      : `/category/${cat.slug}`
    : '/catalog';

  const items: Array<Record<string, unknown>> = [
    { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
  ];
  if (parentCat) {
    items.push({
      '@type': 'ListItem',
      position: 2,
      name: parentCat.nameEn,
      item: `${origin}/category/${parentCat.slug}`,
    });
  }
  items.push({
    '@type': 'ListItem',
    position: items.length + 1,
    name,
    item: `${origin}${path}`,
  });

  return {
    title,
    description,
    keywords,
    canonicalPath: path,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: items,
    },
  };
}

export function buildSellerSeo(vendor: PublicVendorDTO, origin: string): SeoConfig {
  const city = vendor.cityArea || 'Dhaka';
  const starRating = vendor.rating > 5 ? vendor.rating / 10 : vendor.rating;
  return {
    title: `${vendor.shopName} — Verified Seller on DigiShop`,
    description: `Shop authentic IT gear & gadgets from ${vendor.shopName} (${city}) on DigiShop. Rated ${starRating.toFixed(1)}★ with ${vendor.totalSold ?? 0} orders fulfilled.`,
    keywords: `${vendor.shopName}, DigiShop seller, verified shop ${city}, IT gear Bangladesh`,
    canonicalPath: `/seller/${vendor.slug}`,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
        { '@type': 'ListItem', position: 2, name: 'Verified Sellers', item: `${origin}/sellers` },
        { '@type': 'ListItem', position: 3, name: vendor.shopName, item: `${origin}/seller/${vendor.slug}` },
      ],
    },
  };
}

export function buildBrandSeo(brandName: string, brandSlug: string, origin: string): SeoConfig {
  return {
    title: `${brandName} Products Price in Bangladesh | DigiShop`,
    description: `Buy 100% genuine ${brandName} gadgets, chargers, and accessories in Bangladesh with official warranty and fast Cash on Delivery from DigiShop.`,
    keywords: `${brandName}, ${brandName} Bangladesh, ${brandName} price BD, genuine ${brandName}, DigiShop`,
    canonicalPath: `/brand/${brandSlug}`,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
        { '@type': 'ListItem', position: 2, name: 'Catalog', item: `${origin}/catalog` },
        { '@type': 'ListItem', position: 3, name: brandName, item: `${origin}/brand/${brandSlug}` },
      ],
    },
  };
}

export function buildFaqSeo(origin: string): SeoConfig {
  const faqs = [
    {
      q: 'How fast is delivery inside and outside Dhaka?',
      a: 'Inside Dhaka orders arrive within 24–48 hours. Outside Dhaka courier delivery takes 2–4 business days via Steadfast, Pathao, or RedX.',
    },
    {
      q: 'Which payment methods does DigiShop accept?',
      a: 'We accept bKash, Nagad, Rocket, Visa/Mastercard, and Cash on Delivery across Bangladesh.',
    },
    {
      q: 'Are all products genuine with official warranty?',
      a: 'Yes, every item listed by DigiShop Official and our verified sellers carries authentic manufacturer or seller replacement warranty.',
    },
    {
      q: 'How can I request a return or refund?',
      a: 'Open your Account Dashboard → Orders, select any delivered order, and submit a return request with reason and photo evidence.',
    },
  ];
  return {
    title: 'FAQ & Help Center | DigiShop Bangladesh',
    description: 'Find answers about delivery times, bKash/Nagad payments, warranty claims, returns, and selling on DigiShop Bangladesh.',
    keywords: 'DigiShop FAQ, delivery Bangladesh, warranty claim BD, bKash payment help',
    canonicalPath: '/faq',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: faqs.map((f) => ({
        '@type': 'Question',
        name: f.q,
        acceptedAnswer: { '@type': 'Answer', text: f.a },
      })),
    },
  };
}
