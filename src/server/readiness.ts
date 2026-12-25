import crypto from 'node:crypto';
import type {
  DeliveryArea,
  MarketingSettingsDTO,
  OrderTimelineEventType,
  PolicyTemplatesDTO,
  SecuritySettingsDTO,
  StockChangeType,
  SystemOpsSettingsDTO,
} from '../shared/types.ts';
import { db } from '../db/index.ts';
import { orderTimeline, stockHistory } from '../db/schema.ts';

export const DEFAULT_POLICY_TEMPLATES: PolicyTemplatesDTO = {
  termsEn:
    'All orders placed on DigiShop Bangladesh are subject to stock availability and verification. Prices are listed in Bangladeshi Taka (৳) inclusive of applicable local charges. DigiShop reserves the right to cancel suspected duplicate or fraudulent orders after contacting the customer.',
  termsBn:
    'ডিজিশপ বাংলাদেশে করা সকল অর্ডার স্টক প্রাপ্যতা ও যাচাইকরণের উপর নির্ভরশীল। সকল মূল্য বাংলাদেশি টাকায় (৳) প্রদর্শিত। গ্রাহকের সাথে যোগাযোগের পর সন্দেহজনক ডুপ্লিকেট বা ভুয়া অর্ডার বাতিল করার অধিকার ডিজিশপ সংরক্ষণ করে।',
  deliveryEn:
    'Inside Dhaka Metro: 24–48 business hours via Steadfast / Pathao / DigiShop Express. Outside Dhaka: 2–4 business days nationwide via Steadfast / RedX / Pathao. Cash on Delivery (COD) is available nationwide.',
  deliveryBn:
    'ঢাকা মেট্রোর ভিতরে: ২৪–৪৮ কর্মঘণ্টার মধ্যে Steadfast / Pathao / ডিজিশপ এক্সপ্রেসে ডেলিভারি। ঢাকার বাইরে: ২–৪ কর্মদিবসের মধ্যে সারাদেশে ডেলিভারি। সারাদেশে ক্যাশ অন ডেলিভারি (COD) সুবিধা রয়েছে।',
  returnRefundEn:
    'Eligible items may be returned or replaced within 7 days of delivery if damaged, defective, or mismatched. Products must retain original packaging, warranty card, and invoice. Approved refunds are processed within 5–7 business days via bKash, Nagad, or bank transfer.',
  returnRefundBn:
    'পণ্য ক্ষতিগ্রস্ত, ত্রুটিপূর্ণ বা অর্ডারের সাথে অমিল হলে ডেলিভারির ৭ দিনের মধ্যে রিটার্ন বা রিপ্লেসমেন্ট করা যাবে। মূল প্যাকেজিং, ওয়ারেন্টি কার্ড ও ইনভয়েস অক্ষত থাকতে হবে। অনুমোদিত রিফান্ড ৫–৭ কর্মদিবসের মধ্যে বিকাশ, নগদ বা ব্যাংক ট্রান্সফারে সম্পন্ন হয়।',
  afterSalesEn:
    'Official brand and seller warranty claims are handled through our After-Sales Support Desk. Please retain your DigiShop Order Code and invoice for fast warranty verification during official support hours.',
  afterSalesBn:
    'অফিসিয়াল ব্র্যান্ড ও সেলার ওয়ারেন্টি ক্লেইম আমাদের আফটার-সেলস সাপোর্ট ডেস্কের মাধ্যমে পরিচালিত হয়। দ্রুত ওয়ারেন্টি সেবার জন্য আপনার ডিজিশপ অর্ডার কোড এবং ইনভয়েস সংরক্ষণ করুন।',
};

export const DEFAULT_MARKETING_SETTINGS: MarketingSettingsDTO = {
  ga4MeasurementId: '',
  gtmContainerId: '',
  metaPixelId: '',
  abandonedCartMinutes: 30,
  whatsappFollowupTemplate:
    'Assalamu Alaikum {name}! You left items worth ৳{subtotal} in your DigiShop cart. Complete your order now or reply if you need help!',
};

export const DEFAULT_SECURITY_SETTINGS: SecuritySettingsDTO = {
  requireAdmin2FA: false,
  maxFailedLogins: 5,
  lockoutMinutes: 15,
  passwordMinLength: 8,
  sessionTimeoutHours: 72,
  duplicateOrderCooldownMin: 3,
};

export const DEFAULT_SYSTEM_OPS_SETTINGS: SystemOpsSettingsDTO = {
  domainName: 'digishop.com.bd',
  domainExpiryDate: '2027-06-30',
  sslExpiryDate: '2027-03-15',
  storageProvider: 'PostgreSQL + Object Storage Ready',
  storageStatusNote: 'Healthy — image compression hints (WebP + lazy loading) active.',
  backupSchedule: 'daily',
  offsiteBackupLocation: 'Configure S3 / Google Cloud Storage bucket URI',
  offsiteBackupStatus: 'pending',
  lastRestoreTestDate: '',
  lastBackupAt: '',
  failedBackupAlert: false,
  failedBackupMessage: '',
};

export interface RawIntegrationsConfig {
  payments: {
    sslcommerz: { enabled: boolean; mode: 'sandbox' | 'live'; storeId: string; storePassword: string };
    shurjopay: { enabled: boolean; mode: 'sandbox' | 'live'; username: string; password: string; prefix: string };
    aamarpay: { enabled: boolean; mode: 'sandbox' | 'live'; storeId: string; signatureKey: string };
  };
  couriers: {
    steadfast: { enabled: boolean; mode: 'sandbox' | 'live'; apiKey: string; secretKey: string; insideDhakaCharge: number; outsideDhakaCharge: number };
    pathao: { enabled: boolean; mode: 'sandbox' | 'live'; clientId: string; clientSecret: string; storeId: string; insideDhakaCharge: number; outsideDhakaCharge: number };
    redx: { enabled: boolean; mode: 'sandbox' | 'live'; accessToken: string; insideDhakaCharge: number; outsideDhakaCharge: number };
  };
}

export const DEFAULT_INTEGRATIONS_CONFIG: RawIntegrationsConfig = {
  payments: {
    sslcommerz: { enabled: true, mode: 'sandbox', storeId: '', storePassword: '' },
    shurjopay: { enabled: false, mode: 'sandbox', username: '', password: '', prefix: 'DGSP' },
    aamarpay: { enabled: false, mode: 'sandbox', storeId: '', signatureKey: '' },
  },
  couriers: {
    steadfast: { enabled: true, mode: 'sandbox', apiKey: '', secretKey: '', insideDhakaCharge: 60, outsideDhakaCharge: 120 },
    pathao: { enabled: true, mode: 'sandbox', clientId: '', clientSecret: '', storeId: '', insideDhakaCharge: 65, outsideDhakaCharge: 130 },
    redx: { enabled: true, mode: 'sandbox', accessToken: '', insideDhakaCharge: 70, outsideDhakaCharge: 135 },
  },
};

export function maskSecretValue(value: string | undefined | null): string {
  const s = (value || '').trim();
  if (!s) return '';
  if (s.length <= 4) return '••••';
  return `••••${s.slice(-4)}`;
}

export function sanitizeText(input: unknown, maxLen = 1000): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<[^>]*>/g, '')
    .replace(/javascript:/gi, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .trim()
    .slice(0, maxLen);
}

export function isValidHttpOrRelativeUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  if (!stored || !stored.includes(':')) return false;
  const [salt, keyHex] = stored.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(keyHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function validatePasswordStrength(password: string, minLength = 8): string | null {
  if (password.length < minLength) return `Password must be at least ${minLength} characters long.`;
  if (!/[A-Z]/.test(password)) return 'Password must contain at least one uppercase letter.';
  if (!/[a-z]/.test(password)) return 'Password must contain at least one lowercase letter.';
  if (!/[0-9]/.test(password)) return 'Password must contain at least one number.';
  if (!/[^A-Za-z0-9]/.test(password)) return 'Password must contain at least one special character.';
  return null;
}

// RFC 6238 TOTP (zero external deps)
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function generateTotpSecret(bytesLen = 20): string {
  const buf = crypto.randomBytes(bytesLen);
  let bits = 0;
  let value = 0;
  let output = '';
  for (let i = 0; i < buf.length; i++) {
    value = (value << 8) | buf[i]!;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31]!;
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31]!;
  }
  return output;
}

function base32ToBuffer(input: string): Buffer {
  const clean = input.replace(/=+$/g, '').toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export function generateTotpToken(secret: string, stepOffset = 0): string {
  const key = base32ToBuffer(secret);
  const counter = Math.floor(Date.now() / 30000) + stepOffset;
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter), 0);
  const hmac = crypto.createHmac('sha1', key).update(msg).digest();
  const offset = hmac[hmac.length - 1]! & 0x0f;
  const code =
    ((hmac[offset]! & 0x7f) << 24) |
    ((hmac[offset + 1]! & 0xff) << 16) |
    ((hmac[offset + 2]! & 0xff) << 8) |
    (hmac[offset + 3]! & 0xff);
  return String(code % 1_000_000).padStart(6, '0');
}

export function verifyTotpCode(secret: string, code: string): boolean {
  const clean = (code || '').replace(/\D/g, '');
  if (!secret || clean.length !== 6) return false;
  for (const offset of [-1, 0, 1]) {
    const expected = generateTotpToken(secret, offset);
    if (
      expected.length === clean.length &&
      crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(clean))
    ) {
      return true;
    }
  }
  return false;
}

export function buildOtpauthUri(secret: string, accountEmail: string, issuer = 'DigiShop'): string {
  const label = encodeURIComponent(`${issuer}:${accountEmail}`);
  return `otpauth://totp/${label}?secret=${encodeURIComponent(secret)}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
}

export function computeDuplicateFingerprint(
  phone: string,
  items: Array<{ productId: number; variantId?: number | null; quantity: number }>,
): string {
  const cleanPhone = phone.replace(/\D/g, '').slice(-11);
  const sorted = [...items]
    .map((it) => `${it.productId}:${it.variantId ?? 0}:${it.quantity}`)
    .sort()
    .join('|');
  return crypto.createHash('sha256').update(`${cleanPhone}#${sorted}`).digest('hex').slice(0, 32);
}

export function computeCourierCharge(
  provider: 'steadfast' | 'pathao' | 'redx',
  area: DeliveryArea,
  config: RawIntegrationsConfig,
  weightKg = 1,
): number {
  const entry = config.couriers[provider];
  const base = area === 'inside_dhaka' ? entry.insideDhakaCharge : entry.outsideDhakaCharge;
  const extraKg = Math.max(0, Math.ceil(weightKg) - 1);
  return base + extraKg * 20;
}

export function buildCourierConsignmentResult(
  provider: 'steadfast' | 'pathao' | 'redx',
  orderCode: string,
  area: DeliveryArea,
  config: RawIntegrationsConfig,
): {
  courierName: string;
  consignmentId: string;
  trackingCode: string;
  courierCharge: number;
  mode: 'sandbox' | 'live';
} {
  const prefix = provider === 'steadfast' ? 'STF' : provider === 'pathao' ? 'PTH' : 'RDX';
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  const suffix = orderCode.replace(/[^A-Z0-9]/gi, '').slice(-6).toUpperCase();
  const mode = config.couriers[provider].mode;
  const displayName = provider === 'steadfast' ? 'Steadfast' : provider === 'pathao' ? 'Pathao' : 'RedX';
  return {
    courierName: displayName,
    consignmentId: `${prefix}-CN-${suffix}-${rand}`,
    trackingCode: `${prefix}-${suffix}-${rand}`,
    courierCharge: computeCourierCharge(provider, area, config),
    mode,
  };
}

export async function recordStockHistoryEntry(params: {
  productId: number;
  variantId?: number | null;
  productNameEn: string;
  sku: string;
  changeType: StockChangeType;
  qtyChange: number;
  previousQty: number;
  newQty: number;
  actorUserId?: number | null;
  actorName?: string;
  note?: string;
}) {
  try {
    await db.insert(stockHistory).values({
      productId: params.productId,
      variantId: params.variantId ?? null,
      productNameEn: params.productNameEn,
      sku: params.sku,
      changeType: params.changeType,
      qtyChange: params.qtyChange,
      previousQty: params.previousQty,
      newQty: params.newQty,
      actorUserId: params.actorUserId ?? null,
      actorName: params.actorName || 'System',
      note: sanitizeText(params.note || '', 300),
    });
  } catch (err) {
    console.error('recordStockHistoryEntry failed:', err);
  }
}

export async function recordOrderTimelineEntry(params: {
  orderId: number;
  subOrderId?: number | null;
  eventType: OrderTimelineEventType;
  actorName?: string;
  actorRole?: string;
  summary: string;
  metaJson?: Record<string, unknown>;
}) {
  try {
    await db.insert(orderTimeline).values({
      orderId: params.orderId,
      subOrderId: params.subOrderId ?? null,
      eventType: params.eventType,
      actorName: params.actorName || 'System',
      actorRole: params.actorRole || 'system',
      summary: sanitizeText(params.summary, 500),
      metaJson: params.metaJson ?? {},
    });
  } catch (err) {
    console.error('recordOrderTimelineEntry failed:', err);
  }
}
