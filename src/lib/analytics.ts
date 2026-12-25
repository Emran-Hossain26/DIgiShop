import { apiFetch } from './api.ts';
import type { PromoSettings } from '../shared/types.ts';

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    fbq?: (...args: unknown[]) => void;
  }
}

const GA_SCRIPT_ID = 'digishop-ga4-script';
const GTM_SCRIPT_ID = 'digishop-gtm-script';
const META_SCRIPT_ID = 'digishop-meta-pixel-script';

function sanitizeTrackingId(raw: string | undefined, pattern: RegExp): string {
  if (!raw) return '';
  const cleaned = raw.trim();
  return pattern.test(cleaned) ? cleaned : '';
}

export function injectAnalyticsScripts(promo: PromoSettings | null | undefined) {
  if (typeof window === 'undefined' || !promo) return;

  const ga4Id = sanitizeTrackingId(promo.ga4MeasurementId, /^G-[A-Z0-9]{4,16}$/i);
  if (ga4Id && !document.getElementById(GA_SCRIPT_ID)) {
    const script = document.createElement('script');
    script.id = GA_SCRIPT_ID;
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(ga4Id)}`;
    document.head.appendChild(script);

    window.dataLayer = window.dataLayer || [];
    window.gtag = function gtag(...args: unknown[]) {
      window.dataLayer?.push(args);
    };
    window.gtag('js', new Date());
    window.gtag('config', ga4Id, { send_page_view: true });
  }

  const gtmId = sanitizeTrackingId(promo.gtmContainerId, /^GTM-[A-Z0-9]{4,12}$/i);
  if (gtmId && !document.getElementById(GTM_SCRIPT_ID)) {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
    const script = document.createElement('script');
    script.id = GTM_SCRIPT_ID;
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(gtmId)}`;
    document.head.appendChild(script);
  }

  const pixelId = sanitizeTrackingId(promo.metaPixelId, /^\d{6,20}$/);
  if (pixelId && !document.getElementById(META_SCRIPT_ID)) {
    const script = document.createElement('script');
    script.id = META_SCRIPT_ID;
    script.async = true;
    script.src = 'https://connect.facebook.net/en_US/fbevents.js';
    document.head.appendChild(script);

    const queue: unknown[][] = [];
    const fbqFn = (...args: unknown[]) => {
      queue.push(args);
    };
    window.fbq = fbqFn;
    window.fbq('init', pixelId);
    window.fbq('track', 'PageView');
  }
}

export function trackViewItem(item: {
  id: number;
  name: string;
  price: number;
  category?: string;
}) {
  try {
    window.gtag?.('event', 'view_item', {
      currency: 'BDT',
      value: item.price,
      items: [{ item_id: String(item.id), item_name: item.name, price: item.price, item_category: item.category }],
    });
    window.fbq?.('track', 'ViewContent', {
      content_ids: [String(item.id)],
      content_name: item.name,
      content_type: 'product',
      value: item.price,
      currency: 'BDT',
    });
  } catch {
    // Ignore tracking failures
  }
}

export function trackAddToCart(item: {
  id: number;
  name: string;
  price: number;
  qty: number;
}) {
  try {
    window.gtag?.('event', 'add_to_cart', {
      currency: 'BDT',
      value: item.price * item.qty,
      items: [{ item_id: String(item.id), item_name: item.name, price: item.price, quantity: item.qty }],
    });
    window.fbq?.('track', 'AddToCart', {
      content_ids: [String(item.id)],
      content_name: item.name,
      content_type: 'product',
      value: item.price * item.qty,
      currency: 'BDT',
    });
  } catch {
    // Ignore tracking failures
  }
}

export function trackBeginCheckout(items: Array<{ id: number; name: string; price: number; qty: number }>, value: number) {
  try {
    window.gtag?.('event', 'begin_checkout', {
      currency: 'BDT',
      value,
      items: items.map((i) => ({ item_id: String(i.id), item_name: i.name, price: i.price, quantity: i.qty })),
    });
    window.fbq?.('track', 'InitiateCheckout', {
      value,
      currency: 'BDT',
      num_items: items.reduce((s, i) => s + i.qty, 0),
    });
  } catch {
    // Ignore tracking failures
  }
}

export function trackPurchase(orderCode: string, value: number, items: Array<{ id: number; name: string; price: number; qty: number }>) {
  try {
    window.gtag?.('event', 'purchase', {
      transaction_id: orderCode,
      currency: 'BDT',
      value,
      items: items.map((i) => ({ item_id: String(i.id), item_name: i.name, price: i.price, quantity: i.qty })),
    });
    window.fbq?.('track', 'Purchase', {
      value,
      currency: 'BDT',
      order_id: orderCode,
    });
  } catch {
    // Ignore tracking failures
  }
}

let heartbeatTimer: number | null = null;
const SESSION_KEY = 'digishop_cart_session_id';

export function getCartSessionId(): string {
  try {
    let existing = window.localStorage.getItem(SESSION_KEY);
    if (!existing) {
      existing = `cs_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      window.localStorage.setItem(SESSION_KEY, existing);
    }
    return existing;
  } catch {
    return `cs_${Date.now()}`;
  }
}

export function sendCartHeartbeat(payload: {
  items: Array<{ productId: number; name: string; qty: number; price: number }>;
  cartTotal: number;
  customerName?: string;
  customerPhone?: string;
  customerEmail?: string;
}) {
  if (typeof window === 'undefined' || payload.items.length === 0) return;
  if (heartbeatTimer) window.clearTimeout(heartbeatTimer);
  heartbeatTimer = window.setTimeout(() => {
    void apiFetch('/api/cart/heartbeat', {
      method: 'POST',
      body: JSON.stringify({
        sessionId: getCartSessionId(),
        items: payload.items,
        cartTotal: payload.cartTotal,
        customerName: payload.customerName,
        customerPhone: payload.customerPhone,
        customerEmail: payload.customerEmail,
      }),
    }).catch(() => undefined);
  }, 1500);
}
