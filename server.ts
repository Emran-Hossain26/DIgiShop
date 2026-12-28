import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import 'dotenv/config';
import express from 'express';
import { and, asc, desc, eq, gt, gte, ilike, inArray, isNull, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from './src/db/index.ts';
import {
  DEFAULT_ADMIN_PERMISSIONS,
  DEFAULT_CUSTOMER_PERMISSIONS,
  DEFAULT_MODERATOR_PERMISSIONS,
  DEFAULT_STAFF_PERMISSIONS,
  DEFAULT_VENDOR_PERMISSIONS,
  abandonedCarts,
  addresses,
  auditLogs,
  authSessions,
  brands,
  categories,
  cmsBanners,
  coupons,
  notificationLogs,
  orderItems,
  orders,
  passwordResetTokens,
  productQuestions,
  productReviews,
  productVariants,
  products,
  restockAlerts,
  returnRequests,
  siteSettings,
  sponsoredSlots,
  users,
  vendorDocuments,
  vendorPayouts,
  vendorSubOrders,
  vendorTokens,
  vendors,
  wishlists,
  type BoostStatus,
  type BoostZone,
  type DeliveryArea,
  type OrderStatus,
  type PaymentMethod,
  type PaymentStatus,
  type ReturnStatus,
  type SubOrderStatus,
  type UserPermissions,
  type UserRole,
  type VendorStatus,
} from './src/db/schema.ts';
import { DEFAULT_BOOST_PRICING, DEFAULT_PROMO_SETTINGS, DEFAULT_TRUST_BADGES, ensureSeeded } from './src/db/seed.ts';
import { calculateSmartDelivery } from './src/shared/delivery.ts';
import {
  optionalAuth,
  requireAuth,
  requirePermission,
  requireRole,
  resolveEffectivePermissions,
  type AuthRequest,
  type AuthenticatedUser,
} from './src/middleware/auth.ts';
import {
  computeDuplicateFingerprint,
  hashPassword,
  recordOrderTimelineEntry,
  recordStockHistoryEntry,
} from './src/server/readiness.ts';
import { loadPublicReadinessOverlay, registerReadinessRoutes } from './src/server/readinessRoutes.ts';
import {
  sendPasswordResetEmail,
  sendVendorApplicationLinkEmail,
  sendVendorApplicationReceivedEmail,
  sendVendorApprovedEmail,
  sendVendorApprovedInviteEmail,
  sendVendorRejectedEmail,
  sendVendorSuspendedEmail,
} from './src/server/mailer.ts';
import {
  createVendorToken,
  getValidVendorToken,
  linkVendorToUserAccount,
  markVendorTokenUsed,
  normalizeEmail,
  resolvePublicBaseUrl,
} from './src/server/vendorOnboarding.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '10mb' }));

// Security headers & baseline CSRF same-origin protection for browser mutations
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-XSS-Protection', '0');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

  const isMutation = req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH' || req.method === 'DELETE';
  const isWebhook = req.path.startsWith('/api/webhooks/');
  if (isMutation && req.path.startsWith('/api/') && !isWebhook) {
    const originHeader = req.headers.origin;
    const hasBearer = typeof req.headers.authorization === 'string' && req.headers.authorization.startsWith('Bearer ');
    if (originHeader && !hasBearer) {
      try {
        const originHost = new URL(originHeader).host;
        const reqHost = (req.headers['x-forwarded-host'] as string | undefined)?.split(',')[0]?.trim() || req.get('host');
        if (reqHost && originHost !== reqHost && !originHost.startsWith('localhost:')) {
          res.status(403).json({ error: 'Cross-origin request blocked.' });
          return;
        }
      } catch {
        res.status(403).json({ error: 'Invalid request origin.' });
        return;
      }
    }
  }
  next();
});

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function defaultPermissionsForRole(role: UserRole): UserPermissions {
  if (role === 'admin') return { ...DEFAULT_ADMIN_PERMISSIONS };
  if (role === 'moderator') return { ...DEFAULT_MODERATOR_PERMISSIONS };
  if (role === 'staff') return { ...DEFAULT_STAFF_PERMISSIONS };
  if (role === 'vendor') return { ...DEFAULT_VENDOR_PERMISSIONS };
  return { ...DEFAULT_CUSTOMER_PERMISSIONS };
}

const DEFAULT_TELEGRAM_SETTINGS = {
  botToken: '',
  webhookEnabled: false,
  defaultCommissionPercent: 10,
};

async function getTelegramSettings() {
  const rows = await db.select().from(siteSettings).where(eq(siteSettings.key, 'telegram_settings')).limit(1);
  return { ...DEFAULT_TELEGRAM_SETTINGS, ...(rows[0]?.valueJson ?? {}) } as typeof DEFAULT_TELEGRAM_SETTINGS;
}

// STRICT PRIVACY MASKING: Never expose phone, WhatsApp, email, ownerName, full street address, NID/Trade License, or Telegram Chat ID publicly.
function toPublicVendor(v: typeof vendors.$inferSelect, productCount = 0) {
  return {
    id: v.id,
    slug: v.slug,
    shopName: v.shopName,
    isVerified: v.isVerified,
    rating: v.rating,
    totalSold: v.totalSold ?? 0,
    cityArea: v.cityArea || v.district || 'Dhaka',
    freeDeliveryMinOrder: v.freeDeliveryMinOrder,
    insideDhakaFee: v.insideDhakaFee,
    outsideDhakaFee: v.outsideDhakaFee,
    bannerNote: v.bannerNote,
    logoUrl: v.logoUrl || '',
    productCount,
  };
}

function containsContactInfo(text: string): boolean {
  const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/;
  const bdPhoneRegex = /(?:\+?880[\s-]?)?0?1[3-9][\s-]?\d{2}[\s-]?\d{3}[\s-]?\d{3}/;
  const longDigitRun = /\d(?:[\s.-]*\d){7,}/;
  return emailRegex.test(text) || bdPhoneRegex.test(text) || longDigitRun.test(text);
}

async function getBoostPricing() {
  const rows = await db.select().from(siteSettings).where(eq(siteSettings.key, 'boost_pricing')).limit(1);
  return { ...DEFAULT_BOOST_PRICING, ...(rows[0]?.valueJson ?? {}) } as typeof DEFAULT_BOOST_PRICING;
}

// Auto-expiry logic: mark expired active boosts once endDate passes
async function syncSponsoredSlotStatuses() {
  const now = new Date();
  await db
    .update(sponsoredSlots)
    .set({ status: 'expired' })
    .where(and(eq(sponsoredSlots.status, 'active'), sql`${sponsoredSlots.endDate} IS NOT NULL AND ${sponsoredSlots.endDate} < ${now}`));
}

// Escrow wallet calculation: credits net payable ONLY after sub-order reaches DELIVERED
async function computeVendorWallet(vendorId: number) {
  const [subRows, payoutRows, returnRows, boostRows] = await Promise.all([
    db.select().from(vendorSubOrders).where(eq(vendorSubOrders.vendorId, vendorId)),
    db.select().from(vendorPayouts).where(eq(vendorPayouts.vendorId, vendorId)),
    db.select().from(returnRequests).where(and(eq(returnRequests.vendorId, vendorId), eq(returnRequests.status, 'approved'))),
    db.select().from(sponsoredSlots).where(and(eq(sponsoredSlots.vendorId, vendorId), eq(sponsoredSlots.paymentMethod, 'wallet'))),
  ]);
  const nonCancelled = subRows.filter((s) => s.status !== 'cancelled');
  const delivered = nonCancelled.filter((s) => s.status === 'delivered' || s.walletCredited);
  const escrowPendingSubs = nonCancelled.filter((s) => s.status !== 'delivered' && !s.walletCredited);

  const grossSales = nonCancelled.reduce((sum, s) => sum + s.subtotal, 0);
  const totalCommission = delivered.reduce((sum, s) => sum + s.commissionAmount, 0);
  const totalEarning = delivered.reduce((sum, s) => sum + s.vendorEarning, 0);
  const pendingEscrow = escrowPendingSubs.reduce((sum, s) => sum + s.vendorEarning, 0);
  const totalRefunds = returnRows.reduce((sum, r) => sum + r.refundAmount, 0);
  const totalBoostSpend = boostRows.filter((b) => b.status !== 'rejected').reduce((sum, b) => sum + b.feeAmount, 0);
  const totalPaidOut = payoutRows.filter((p) => p.status === 'paid').reduce((sum, p) => sum + p.amount, 0);
  const netPayable = Math.max(0, totalEarning - totalRefunds - totalBoostSpend - totalPaidOut);

  return {
    grossSales,
    totalCommission,
    totalEarning,
    pendingEscrow,
    totalRefunds,
    totalBoostSpend,
    totalPaidOut,
    netPayable,
  };
}

async function resolveVendorForUser(user: AuthenticatedUser) {
  const [byUser] = await db.select().from(vendors).where(eq(vendors.userId, user.id)).limit(1);
  if (byUser) return byUser;
  if (user.role === 'admin') {
    const [official] = await db.select().from(vendors).where(eq(vendors.slug, 'digishop-official')).limit(1);
    if (official) return official;
    const [first] = await db.select().from(vendors).orderBy(asc(vendors.id)).limit(1);
    return first ?? null;
  }
  return null;
}

async function sendOrSimulateTelegram(params: {
  vendor: typeof vendors.$inferSelect | null;
  orderId?: number | null;
  subOrderCode: string;
  payloadText: string;
  tgConfig: typeof DEFAULT_TELEGRAM_SETTINGS;
}) {
  const recipientChatId = params.vendor?.telegramChatId?.trim() || '';
  let deliveryMode: 'simulated' | 'webhook' = 'simulated';
  let status: 'sent' | 'logged' | 'failed' = 'logged';

  if (params.tgConfig.webhookEnabled && params.tgConfig.botToken.trim() && recipientChatId) {
    deliveryMode = 'webhook';
    try {
      const response = await fetch(
        `https://api.telegram.org/bot${params.tgConfig.botToken.trim()}/sendMessage`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: recipientChatId,
            text: params.payloadText,
          }),
        },
      );
      status = response.ok ? 'sent' : 'failed';
    } catch {
      status = 'failed';
    }
  }

  const [saved] = await db
    .insert(notificationLogs)
    .values({
      vendorId: params.vendor?.id ?? null,
      orderId: params.orderId ?? null,
      subOrderCode: params.subOrderCode,
      channel: 'telegram',
      recipientChatId: recipientChatId || 'unconfigured',
      payloadText: params.payloadText,
      deliveryMode,
      status,
    })
    .returning();

  return {
    ...saved,
    vendorShopName: params.vendor?.shopName ?? 'DigiShop Official',
    createdAt: saved.createdAt.toISOString(),
  };
}

async function logAudit(
  actor: AuthenticatedUser,
  action: string,
  entityType: string,
  entityId: string | number,
  summary: string,
  diffJson: Record<string, unknown> = {},
): Promise<void> {
  try {
    await db.insert(auditLogs).values({
      actorUserId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action,
      entityType,
      entityId: String(entityId),
      summary,
      diffJson,
    });
  } catch (error) {
    console.error('Failed to write audit log:', error);
  }
}

function serializeUser(u: {
  id: number;
  uid: string;
  email: string;
  name: string;
  phone: string;
  role: UserRole;
  permissions: UserPermissions;
  isDemo: boolean;
  avatarUrl: string | null;
}) {
  return {
    id: u.id,
    uid: u.uid,
    email: u.email,
    name: u.name,
    phone: u.phone,
    role: u.role,
    permissions: resolveEffectivePermissions(u.role, u.permissions),
    isDemo: u.isDemo,
    avatarUrl: u.avatarUrl,
  };
}

async function writeVendorAudit(
  actor: AuthenticatedUser | null,
  action: string,
  vendorId: number | string,
  summary: string,
  diffJson: Record<string, unknown> = {},
): Promise<void> {
  try {
    await db.insert(auditLogs).values({
      actorUserId: actor?.id ?? null,
      actorName: actor?.name ?? 'Applicant',
      actorRole: actor?.role ?? 'public',
      action,
      entityType: 'vendor',
      entityId: String(vendorId),
      summary,
      diffJson,
    });
  } catch (error) {
    console.error('Failed to write vendor audit log:', error);
  }
}

const ALLOWED_VENDOR_DOC_MIME = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);
const MAX_VENDOR_DOC_BYTES = 2 * 1024 * 1024;
const MAX_VENDOR_DOCS_PER_APPLICATION = 3;

interface VendorDocumentInput {
  docType: 'nid' | 'trade_license' | 'other';
  fileName: string;
  mimeType: string;
  fileSize: number;
  dataBase64: string;
}

function parseVendorDocumentsInput(raw: unknown): { documents: VendorDocumentInput[]; error?: string } {
  if (!raw) return { documents: [] };
  if (!Array.isArray(raw)) return { documents: [], error: 'Invalid document payload.' };
  if (raw.length > MAX_VENDOR_DOCS_PER_APPLICATION) {
    return { documents: [], error: `You can upload up to ${MAX_VENDOR_DOCS_PER_APPLICATION} documents.` };
  }
  const documents: VendorDocumentInput[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const doc = item as Record<string, unknown>;
    const rawDocType = String(doc.docType ?? 'other');
    const docType: VendorDocumentInput['docType'] =
      rawDocType === 'nid' || rawDocType === 'trade_license' ? rawDocType : 'other';
    const fileName = String(doc.fileName ?? '').trim().slice(0, 160) || `${docType}-document`;
    const mimeType = String(doc.mimeType ?? '').trim().toLowerCase();
    if (!ALLOWED_VENDOR_DOC_MIME.has(mimeType)) {
      return { documents: [], error: 'Documents must be JPG, PNG, WEBP or PDF files.' };
    }
    const rawBase64 = String(doc.dataBase64 ?? '').trim();
    const base64 = rawBase64.includes(',') ? rawBase64.slice(rawBase64.indexOf(',') + 1) : rawBase64;
    if (!base64 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) {
      return { documents: [], error: `Document "${fileName}" is not a valid file.` };
    }
    const byteSize = Buffer.from(base64, 'base64').length;
    if (byteSize <= 0 || byteSize > MAX_VENDOR_DOC_BYTES) {
      return { documents: [], error: `Document "${fileName}" must be 2 MB or smaller.` };
    }
    documents.push({ docType, fileName, mimeType, fileSize: byteSize, dataBase64: base64 });
  }
  return { documents };
}

function serializeVendor(v: typeof vendors.$inferSelect) {
  return {
    ...v,
    createdAt: v.createdAt.toISOString(),
    updatedAt: v.updatedAt ? v.updatedAt.toISOString() : v.createdAt.toISOString(),
    reviewedAt: v.reviewedAt ? v.reviewedAt.toISOString() : null,
  };
}

async function getPromoConfig() {
  const rows = await db.select().from(siteSettings).where(eq(siteSettings.key, 'promo')).limit(1);
  return { ...DEFAULT_PROMO_SETTINGS, ...(rows[0]?.valueJson ?? {}) } as typeof DEFAULT_PROMO_SETTINGS;
}

async function getTrustBadges() {
  const rows = await db.select().from(siteSettings).where(eq(siteSettings.key, 'trust_badges')).limit(1);
  const items = (rows[0]?.valueJson as { items?: typeof DEFAULT_TRUST_BADGES } | undefined)?.items;
  return Array.isArray(items) && items.length > 0 ? items : DEFAULT_TRUST_BADGES;
}

type ProductHydrationDeps = {
  catRows: Array<typeof categories.$inferSelect>;
  brandRows: Array<typeof brands.$inferSelect>;
  vendorRows: Array<typeof vendors.$inferSelect>;
};

async function fetchProductHydrationDeps(preloaded?: ProductHydrationDeps): Promise<ProductHydrationDeps> {
  if (preloaded) return preloaded;
  const [catRows, brandRows, vendorRows] = await Promise.all([
    db.select().from(categories),
    db.select().from(brands),
    db.select().from(vendors),
  ]);
  return { catRows, brandRows, vendorRows };
}

async function hydrateProducts(
  productRows: Array<typeof products.$inferSelect>,
  options: { includePrivate?: boolean; preloaded?: ProductHydrationDeps } = {},
) {
  if (productRows.length === 0) return [];
  const productIds = productRows.map((p) => p.id);
  const depsPromise = fetchProductHydrationDeps(options.preloaded);
  const [variants, activeBoosts] = await Promise.all([
    db.select().from(productVariants).where(inArray(productVariants.productId, productIds)).orderBy(asc(productVariants.id)),
    db.select().from(sponsoredSlots).where(and(eq(sponsoredSlots.status, 'active'), inArray(sponsoredSlots.productId, productIds))),
  ]);
  const { catRows, brandRows, vendorRows } = await depsPromise;

  const catById = new Map(catRows.map((c) => [c.id, c]));
  const brandById = new Map(brandRows.map((b) => [b.id, b]));
  const vendorById = new Map(vendorRows.map((v) => [v.id, v]));
  const variantsByProduct = new Map<number, typeof variants>();
  const boostByProduct = new Map<number, typeof activeBoosts[number]>();

  for (const v of variants) {
    const arr = variantsByProduct.get(v.productId) ?? [];
    arr.push(v);
    variantsByProduct.set(v.productId, arr);
  }
  for (const b of activeBoosts) {
    const prev = boostByProduct.get(b.productId);
    if (!prev || b.zone === 'featured_product' || b.zone === 'flash_sale') {
      boostByProduct.set(b.productId, b);
    }
  }

  return productRows.map((p) => {
    const cat = catById.get(p.categoryId);
    const parentCat = cat?.parentId ? catById.get(cat.parentId) : undefined;
    const brand = p.brandId ? brandById.get(p.brandId) : undefined;
    const vendor = p.vendorId ? vendorById.get(p.vendorId) : undefined;
    const boost = boostByProduct.get(p.id);
    const base = {
      ...p,
      categoryNameEn: cat?.nameEn ?? '',
      categoryNameBn: cat?.nameBn ?? '',
      categorySlug: cat?.slug ?? '',
      parentCategorySlug: parentCat?.slug ?? cat?.slug ?? '',
      brandName: brand?.name ?? '',
      vendorId: vendor?.id ?? null,
      vendorShopName: vendor?.shopName ?? 'DigiShop Official',
      vendorSlug: vendor?.slug ?? 'digishop-official',
      vendorVerified: vendor?.isVerified ?? true,
      vendorRating: vendor?.rating ?? 49,
      vendorTotalSold: vendor?.totalSold ?? 0,
      vendorCityArea: vendor?.cityArea || vendor?.district || 'Dhaka',
      vendorFreeDeliveryMin: vendor?.freeDeliveryMinOrder ?? 5000,
      vendorInsideDhakaFee: vendor?.insideDhakaFee ?? 70,
      vendorOutsideDhakaFee: vendor?.outsideDhakaFee ?? 130,
      sponsoredZone: boost?.zone ?? null,
      sponsoredSlotId: boost?.id ?? null,
      isSponsored: Boolean(boost),
      variants: variantsByProduct.get(p.id) ?? [],
    };
    if (!options.includePrivate) {
      return { ...base, costPrice: null, purchasePrice: null };
    }
    return base;
  });
}

async function hydrateOrders(orderRows: Array<typeof orders.$inferSelect>) {
  if (orderRows.length === 0) return [];
  const orderIds = orderRows.map((o) => o.id);
  const [items, subRows, vendorRows] = await Promise.all([
    db.select().from(orderItems).where(inArray(orderItems.orderId, orderIds)).orderBy(asc(orderItems.id)),
    db.select().from(vendorSubOrders).where(inArray(vendorSubOrders.orderId, orderIds)).orderBy(asc(vendorSubOrders.id)),
    db.select().from(vendors),
  ]);
  const vendorById = new Map(vendorRows.map((v) => [v.id, v]));
  const itemsByOrder = new Map<number, typeof items>();
  const subsByOrder = new Map<number, typeof subRows>();
  for (const item of items) {
    const list = itemsByOrder.get(item.orderId) ?? [];
    list.push(item);
    itemsByOrder.set(item.orderId, list);
  }
  for (const sub of subRows) {
    const list = subsByOrder.get(sub.orderId) ?? [];
    list.push(sub);
    subsByOrder.set(sub.orderId, list);
  }
  return orderRows.map((o) => ({
    ...o,
    createdAt: o.createdAt.toISOString(),
    updatedAt: o.updatedAt.toISOString(),
    items: itemsByOrder.get(o.id) ?? [],
    subOrders: (subsByOrder.get(o.id) ?? []).map((s) => {
      const v = vendorById.get(s.vendorId);
      return {
        id: s.id,
        subOrderCode: s.subOrderCode,
        vendorId: s.vendorId,
        vendorShopName: v?.shopName ?? 'DigiShop Official',
        vendorSlug: v?.slug ?? 'digishop-official',
        status: s.status,
        courierName: s.courierName,
        trackingCode: s.trackingCode,
        shippedAt: s.shippedAt ? s.shippedAt.toISOString() : null,
        deliveredAt: s.deliveredAt ? s.deliveredAt.toISOString() : null,
      };
    }),
  }));
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, brand: 'DigiShop' });
});

app.use('/api', async (_req, res, next) => {
  try {
    await ensureSeeded();
    next();
  } catch (error) {
    console.error('Database initialization error:', error);
    res.status(503).json({ error: 'Database is currently unavailable. Please retry in a moment.' });
  }
});

// -------------------- PUBLIC STOREFRONT --------------------

// Short-lived in-memory cache for the storefront payload (data changes rarely;
// admin actions can wait up to the TTL for the next request).
const storefrontCache = new Map<string, { at: number; body: string }>();
const STOREFRONT_CACHE_TTL_MS = 30_000;

app.get('/api/storefront', async (_req, res) => {
  try {
    const cachedStorefront = storefrontCache.get('storefront');
    if (cachedStorefront && Date.now() - cachedStorefront.at < STOREFRONT_CACHE_TTL_MS) {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.send(cachedStorefront.body);
      return;
    }
    await syncSponsoredSlotStatuses();
    // Fetch all categories/vendors (not filtered) so product hydration can resolve
    // parent categories and vendor info; the response filters to active/approved only.
    const [catRows, brandRows, bannerRows, basePromo, readinessOverlay, trustBadges, prodRows, vendorRows, activeBoosts] = await Promise.all([
      db.select().from(categories).orderBy(asc(categories.sortOrder), asc(categories.id)),
      db.select().from(brands).orderBy(asc(brands.name)),
      db.select().from(cmsBanners).where(eq(cmsBanners.isActive, true)).orderBy(asc(cmsBanners.sortOrder), asc(cmsBanners.id)),
      getPromoConfig(),
      loadPublicReadinessOverlay(),
      getTrustBadges(),
      db
        .select()
        .from(products)
        .where(and(eq(products.isActive, true), eq(products.isDeleted, false), inArray(products.approvalStatus, ['published', 'out_of_stock'])))
        .orderBy(desc(products.isFeatured), asc(products.id)),
      db.select().from(vendors).orderBy(desc(vendors.isVerified), desc(vendors.rating), asc(vendors.id)),
      db.select().from(sponsoredSlots).where(eq(sponsoredSlots.status, 'active')).orderBy(desc(sponsoredSlots.startDate)),
    ]);
    const promo = { ...basePromo, ...readinessOverlay };

    const countByVendor = new Map<number, number>();
    for (const p of prodRows) {
      if (p.vendorId) countByVendor.set(p.vendorId, (countByVendor.get(p.vendorId) ?? 0) + 1);
    }
    const vendorById = new Map(vendorRows.filter((v) => v.status === 'approved').map((v) => [v.id, v]));
    const prodById = new Map(prodRows.map((p) => [p.id, p]));
    const catById = new Map(catRows.filter((c) => c.isActive).map((c) => [c.id, c]));

    const hydratedSlots = activeBoosts
      .map((s) => {
        const v = vendorById.get(s.vendorId);
        const p = prodById.get(s.productId);
        const c = s.categoryId ? catById.get(s.categoryId) : undefined;
        if (!v || !p || p.stockQty <= 0) return null;
        return {
          id: s.id,
          vendorId: s.vendorId,
          vendorShopName: v.shopName,
          vendorSlug: v.slug,
          vendorVerified: v.isVerified,
          vendorCityArea: v.cityArea || v.district || 'Dhaka',
          productId: s.productId,
          productNameEn: p.nameEn,
          productNameBn: p.nameBn,
          productSlug: p.slug,
          productImage: p.primaryImage,
          productRegularPrice: p.regularPrice,
          productSalePrice: p.salePrice,
          productStockQty: p.stockQty,
          zone: s.zone,
          categoryId: s.categoryId,
          categorySlug: c?.slug ?? '',
          categoryNameEn: c?.nameEn ?? '',
          durationDays: s.durationDays,
          feeAmount: 0,
          paymentMethod: s.paymentMethod,
          paymentRef: '',
          bannerTitle: s.bannerTitle,
          bannerSubtitle: s.bannerSubtitle,
          bannerImageUrl: s.bannerImageUrl || p.primaryImage || '',
          status: s.status,
          startDate: s.startDate ? s.startDate.toISOString() : null,
          endDate: s.endDate ? s.endDate.toISOString() : null,
          viewsCount: s.viewsCount,
          attributedOrders: s.attributedOrders,
          adminNote: '',
          createdAt: s.createdAt.toISOString(),
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    // Serve all active CMS hero banners in priority order (official, seasonal, vendor, sponsored)
    const payload = {
      categories: catRows.filter((c) => c.isActive),
      brands: brandRows,
      banners: bannerRows,
      promo,
      trustBadges,
      vendors: vendorRows.filter((v) => v.status === 'approved').map((v) => toPublicVendor(v, countByVendor.get(v.id) ?? 0)),
      products: await hydrateProducts(prodRows, { preloaded: { catRows, brandRows, vendorRows } }),
      sponsoredSlots: hydratedSlots,
    };
    const body = JSON.stringify(payload);
    storefrontCache.set('storefront', { at: Date.now(), body });
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.send(body);
  } catch (error) {
    console.error('Storefront load failed:', error);
    res.status(500).json({ error: 'Failed to load storefront data.' });
  }
});

app.get('/api/vendors', async (_req, res) => {
  try {
    const [vendorRows, prodRows] = await Promise.all([
      db.select().from(vendors).where(eq(vendors.status, 'approved')).orderBy(desc(vendors.isVerified), desc(vendors.rating), asc(vendors.id)),
      db.select({ vendorId: products.vendorId }).from(products).where(and(eq(products.isActive, true), inArray(products.approvalStatus, ['published', 'out_of_stock']))),
    ]);
    const countByVendor = new Map<number, number>();
    for (const p of prodRows) {
      if (p.vendorId) countByVendor.set(p.vendorId, (countByVendor.get(p.vendorId) ?? 0) + 1);
    }
    res.json({
      vendors: vendorRows.map((v) => toPublicVendor(v, countByVendor.get(v.id) ?? 0)),
    });
  } catch (error) {
    console.error('Load vendors failed:', error);
    res.status(500).json({ error: 'Failed to load verified sellers.' });
  }
});

// Dedicated public Seller Storefront (/seller/:slug) with STRICT privacy masking
app.get('/api/vendors/:slug', async (req, res) => {
  try {
    const slug = String(req.params.slug || '').trim();
    const [vendor] = await db
      .select()
      .from(vendors)
      .where(and(eq(vendors.slug, slug), eq(vendors.status, 'approved')))
      .limit(1);
    if (!vendor) {
      res.status(404).json({ error: 'Seller shop not found.' });
      return;
    }
    const prodRows = await db
      .select()
      .from(products)
      .where(and(eq(products.vendorId, vendor.id), eq(products.isActive, true), inArray(products.approvalStatus, ['published', 'out_of_stock'])))
      .orderBy(desc(products.isFeatured), desc(products.createdAt));

    res.json({
      vendor: toPublicVendor(vendor, prodRows.length),
      products: await hydrateProducts(prodRows),
    });
  } catch (error) {
    console.error('Seller storefront failed:', error);
    res.status(500).json({ error: 'Failed to load seller storefront.' });
  }
});

app.post('/api/boosts/:id/view', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (Number.isFinite(id) && id > 0) {
      await db.update(sponsoredSlots).set({ viewsCount: sql`${sponsoredSlots.viewsCount} + 1` }).where(eq(sponsoredSlots.id, id));
    }
    res.json({ ok: true });
  } catch {
    res.json({ ok: false });
  }
});

const vendorRegisterSchema = z
  .object({
    shopName: z.string().trim().min(2).max(120),
    ownerName: z.string().trim().min(2).max(100),
    phone: z.string().trim().min(8).max(24),
    email: z.string().trim().email(),
    address: z.string().trim().min(5).max(260),
    district: z.string().trim().min(2).max(60).default('Dhaka'),
    telegramChatId: z.string().trim().max(80).optional().default(''),
    nidOrTradeLicense: z.string().trim().max(120).optional().default(''),
    nidNumber: z.string().trim().max(120).optional().default(''),
    tradeLicenseNumber: z.string().trim().max(120).optional().default(''),
    bannerNote: z.string().trim().max(200).optional().default(''),
    documents: z.array(z.unknown()).max(MAX_VENDOR_DOCS_PER_APPLICATION).optional(),
    applicationToken: z.string().trim().max(256).optional(),
  })
  .superRefine((data, ctx) => {
    const hasNid = data.nidNumber.replace(/\s+/g, '').length >= 4;
    const hasTrade = data.tradeLicenseNumber.replace(/\s+/g, '').length >= 4;
    const hasLegacy = data.nidOrTradeLicense.replace(/\s+/g, '').length >= 4;
    if (!hasNid && !hasTrade && !hasLegacy) {
      ctx.addIssue({
        code: 'custom',
        message: 'Please enter a valid NID number or Trade License number.',
        path: ['nidNumber'],
      });
    }
  });

app.post('/api/vendors/register', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = vendorRegisterSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Please complete all required vendor application fields.',
      });
      return;
    }
    const data = parsed.data;
    const rawDocCheck = parseVendorDocumentsInput(data.documents);
    if (rawDocCheck.error) {
      res.status(400).json({ error: rawDocCheck.error });
      return;
    }
    const documents = rawDocCheck.documents;

    // Resolve the owning account: signed-in user first, otherwise a valid
    // one-time application link, otherwise an existing account matching the email.
    let owningUserId: number | null = req.currentUser?.id ?? null;
    let owningUser: typeof users.$inferSelect | null = null;
    let applicationTokenId: number | null = null;

    if (req.currentUser) {
      const [u] = await db.select().from(users).where(eq(users.id, req.currentUser.id)).limit(1);
      owningUser = u ?? null;
    } else if (data.applicationToken) {
      const tokenRow = await getValidVendorToken(data.applicationToken, 'application_link');
      if (!tokenRow) {
        res.status(400).json({ error: 'This vendor application link is invalid or has expired. Please sign in to continue.' });
        return;
      }
      const [u] = await db.select().from(users).where(eq(users.id, tokenRow.userId)).limit(1);
      if (!u) {
        res.status(400).json({ error: 'The account linked to this application link no longer exists.' });
        return;
      }
      owningUserId = u.id;
      owningUser = u;
      applicationTokenId = tokenRow.id;
    }

    const effectiveEmail = normalizeEmail(owningUser ? owningUser.email : data.email);
    if (!owningUser) {
      const [byEmailUser] = await db
        .select()
        .from(users)
        .where(sql`lower(${users.email}) = ${effectiveEmail}`)
        .limit(1);
      if (byEmailUser) {
        owningUserId = byEmailUser.id;
        owningUser = byEmailUser;
      }
    }

    const nidNumber = data.nidNumber.trim();
    const tradeLicenseNumber = data.tradeLicenseNumber.trim();
    const legacyCombined =
      data.nidOrTradeLicense.trim() ||
      [nidNumber ? `NID: ${nidNumber}` : '', tradeLicenseNumber ? `Trade License: ${tradeLicenseNumber}` : '']
        .filter(Boolean)
        .join(' | ');

    // Ownership collision checks: one account = one vendor shop, one email = one active application.
    let existing: typeof vendors.$inferSelect | null = null;
    if (owningUserId) {
      const [byUser] = await db.select().from(vendors).where(eq(vendors.userId, owningUserId)).limit(1);
      if (byUser) existing = byUser;
    }
    if (!existing) {
      const [unlinked] = await db
        .select()
        .from(vendors)
        .where(and(isNull(vendors.userId), sql`lower(${vendors.email}) = ${effectiveEmail}`))
        .orderBy(desc(vendors.createdAt))
        .limit(1);
      if (unlinked) existing = unlinked;
    }
    if (existing && existing.userId === null && owningUserId) {
      const [ownerCollision] = await db
        .select({ id: vendors.id })
        .from(vendors)
        .where(eq(vendors.userId, owningUserId))
        .limit(1);
      if (ownerCollision && ownerCollision.id !== existing.id) {
        res.status(409).json({ error: 'This account already owns a vendor shop.' });
        return;
      }
    }

    if (existing && existing.status !== 'rejected') {
      const statusMessages: Record<string, string> = {
        pending: 'Your vendor application is already waiting for admin approval.',
        approved: 'This account already has an approved vendor shop.',
        suspended: 'This vendor shop is currently suspended. Please contact DigiShop support.',
      };
      res.status(409).json({
        error: statusMessages[existing.status] ?? 'A vendor application already exists for this email.',
        vendorStatus: existing.status,
      });
      return;
    }

    const tgConfig = await getTelegramSettings();
    const baseFields = {
      userId: owningUserId,
      shopName: data.shopName,
      ownerName: data.ownerName,
      phone: data.phone,
      email: effectiveEmail,
      address: data.address,
      district: data.district,
      nidNumber,
      tradeLicenseNumber,
      nidOrTradeLicense: legacyCombined,
      telegramChatId: data.telegramChatId,
      bannerNote: data.bannerNote,
      status: 'pending' as VendorStatus,
      isVerified: false,
      rejectionReason: '',
      reviewedBy: '',
      reviewedAt: null,
      updatedAt: new Date(),
    };

    let vendorRow: typeof vendors.$inferSelect;
    let isReapplication = false;

    if (existing) {
      isReapplication = true;
      await db.delete(vendorDocuments).where(eq(vendorDocuments.vendorId, existing.id));
      const [updated] = await db
        .update(vendors)
        .set(baseFields)
        .where(eq(vendors.id, existing.id))
        .returning();
      vendorRow = updated;
    } else {
      const baseSlug = slugify(data.shopName) || 'seller';
      let slug = baseSlug;
      for (let attempt = 0; attempt < 6; attempt += 1) {
        const [taken] = await db.select({ id: vendors.id }).from(vendors).where(eq(vendors.slug, slug)).limit(1);
        if (!taken) break;
        slug = `${baseSlug}-${Math.floor(100 + Math.random() * 899)}`;
      }
      const [created] = await db
        .insert(vendors)
        .values({
          ...baseFields,
          slug,
          commissionPercent: tgConfig.defaultCommissionPercent,
          freeDeliveryMinOrder: 3000,
          insideDhakaFee: 70,
          outsideDhakaFee: 130,
          rating: 45,
        })
        .returning();
      vendorRow = created;
    }

    if (documents.length > 0) {
      await db.insert(vendorDocuments).values(
        documents.map((doc) => ({
          vendorId: vendorRow.id,
          docType: doc.docType,
          fileName: doc.fileName,
          mimeType: doc.mimeType,
          fileSize: doc.fileSize,
          dataBase64: doc.dataBase64,
        })),
      );
    }

    if (applicationTokenId) {
      await markVendorTokenUsed(applicationTokenId);
    }

    await writeVendorAudit(
      req.currentUser ?? null,
      isReapplication ? 'VENDOR_REAPPLICATION' : 'VENDOR_APPLICATION',
      vendorRow.id,
      `${isReapplication ? 'Re-submitted' : 'Submitted'} vendor application for ${vendorRow.shopName} (${effectiveEmail}) via ${owningUser ? 'account' : 'anonymous form'}`,
      { vendorId: vendorRow.id, email: effectiveEmail, documents: documents.length },
    );

    const appBase = resolvePublicBaseUrl();
    const mailRes = await sendVendorApplicationReceivedEmail({
      to: effectiveEmail,
      recipientName: data.ownerName || owningUser?.name || 'Seller',
      shopName: vendorRow.shopName,
      vendorId: vendorRow.id,
      statusUrl: owningUser ? `${appBase}/become-vendor` : appBase,
    });

    res.status(existing ? 200 : 201).json({
      vendor: serializeVendor(vendorRow),
      message: owningUser
        ? 'Application submitted! It is waiting for admin approval. Check your email for confirmation.'
        : 'Application submitted! It is waiting for admin approval. Once approved, we will email a secure link to create your account password.',
      emailSent: mailRes.sent,
      emailProvider: mailRes.provider ?? null,
    });
  } catch (error) {
    console.error('Vendor registration failed:', error);
    res.status(500).json({ error: 'Could not submit vendor application.' });
  }
});

app.get('/api/vendor-onboarding/application-link', async (req, res) => {
  try {
    const token = typeof req.query.token === 'string' ? req.query.token.trim() : '';
    if (!token) {
      res.status(400).json({ error: 'Application link token is required.' });
      return;
    }
    const tokenRow = await getValidVendorToken(token, 'application_link');
    if (!tokenRow) {
      res.status(400).json({ error: 'This vendor application link is invalid or has expired. Please sign in to continue.' });
      return;
    }
    const [account] = await db.select().from(users).where(eq(users.id, tokenRow.userId)).limit(1);
    if (!account) {
      res.status(404).json({ error: 'The account linked to this application link no longer exists.' });
      return;
    }
    const [existingVendor] = await db.select().from(vendors).where(eq(vendors.userId, account.id)).limit(1);
    res.json({
      account: {
        name: account.name,
        email: account.email,
        phone: account.phone,
      },
      vendorStatus: existingVendor?.status ?? null,
    });
  } catch (error) {
    console.error('Application link lookup failed:', error);
    res.status(500).json({ error: 'Could not verify the application link.' });
  }
});

app.get('/api/vendor-onboarding/my-application', requireAuth, async (req: AuthRequest, res) => {
  try {
    const [userRow] = await db.select().from(users).where(eq(users.id, req.currentUser!.id)).limit(1);
    if (!userRow) {
      res.json({ vendor: null });
      return;
    }
    // Auto-link any same-email unlinked application as a fallback.
    const linked = await linkVendorToUserAccount(userRow);
    const vendor = linked.vendor;
    if (!vendor) {
      res.json({ vendor: null });
      return;
    }
    const docs = await db
      .select({
        id: vendorDocuments.id,
        docType: vendorDocuments.docType,
        fileName: vendorDocuments.fileName,
        mimeType: vendorDocuments.mimeType,
        fileSize: vendorDocuments.fileSize,
        createdAt: vendorDocuments.createdAt,
      })
      .from(vendorDocuments)
      .where(eq(vendorDocuments.vendorId, vendor.id));
    res.json({
      vendor: serializeVendor(vendor),
      documents: docs.map((doc) => ({ ...doc, createdAt: doc.createdAt.toISOString() })),
    });
  } catch (error) {
    console.error('My vendor application lookup failed:', error);
    res.status(500).json({ error: 'Could not load your vendor application.' });
  }
});

app.get('/api/vendor-onboarding/invite/:token', async (req, res) => {
  try {
    const token = String(req.params.token || '').trim();
    const tokenRow = await getValidVendorToken(token, 'set_password');
    if (!tokenRow) {
      res.status(400).json({ error: 'This invitation link is invalid or has expired.' });
      return;
    }
    const [account] = await db.select().from(users).where(eq(users.id, tokenRow.userId)).limit(1);
    if (!account) {
      res.status(404).json({ error: 'The account for this invitation no longer exists.' });
      return;
    }
    const [vendor] = tokenRow.vendorId
      ? await db.select().from(vendors).where(eq(vendors.id, tokenRow.vendorId)).limit(1)
      : [];
    if (vendor && vendor.status !== 'approved') {
      res.status(400).json({ error: `Your vendor application is currently ${vendor.status}. Please contact support.` });
      return;
    }
    res.json({
      account: {
        name: account.name,
        email: account.email,
        hasPassword: Boolean(account.passwordHash),
      },
      vendor: vendor ? { id: vendor.id, shopName: vendor.shopName, status: vendor.status } : null,
      expiresAt: tokenRow.expiresAt.toISOString(),
    });
  } catch (error) {
    console.error('Vendor invite lookup failed:', error);
    res.status(500).json({ error: 'Could not verify the invitation link.' });
  }
});

const vendorInviteAcceptSchema = z.object({
  token: z.string().trim().min(32, 'Invalid or expired invitation link.').max(256),
  password: z.string().min(8, 'Password must be at least 8 characters long.').max(200),
});

app.post('/api/vendor-onboarding/invite/accept', async (req, res) => {
  try {
    const parsed = vendorInviteAcceptSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid invitation request.' });
      return;
    }
    const tokenRow = await getValidVendorToken(parsed.data.token, 'set_password');
    if (!tokenRow) {
      res.status(400).json({ error: 'This invitation link is invalid or has expired. Please contact DigiShop support.' });
      return;
    }
    const [account] = await db.select().from(users).where(eq(users.id, tokenRow.userId)).limit(1);
    if (!account) {
      res.status(404).json({ error: 'The account for this invitation no longer exists.' });
      return;
    }
    if (tokenRow.vendorId) {
      const [vendor] = await db.select().from(vendors).where(eq(vendors.id, tokenRow.vendorId)).limit(1);
      if (!vendor || vendor.status !== 'approved') {
        res.status(400).json({ error: 'Your vendor application is not approved yet.' });
        return;
      }
      if (vendor.userId !== account.id) {
        await db.update(vendors).set({ userId: account.id, updatedAt: new Date() }).where(eq(vendors.id, vendor.id));
      }
    }

    const now = new Date();
    const passwordHash = hashPassword(parsed.data.password);
    const [updatedUser] = await db
      .update(users)
      .set({
        passwordHash,
        role: account.role === 'customer' ? 'vendor' : account.role,
        permissions:
          account.role === 'customer'
            ? { ...DEFAULT_VENDOR_PERMISSIONS }
            : defaultPermissionsForRole(account.role),
        failedLoginAttempts: 0,
        lockedUntil: null,
        updatedAt: now,
      })
      .where(eq(users.id, account.id))
      .returning();

    await markVendorTokenUsed(tokenRow.id);

    // Revoke older sessions, then issue a fresh session so the vendor lands in their dashboard.
    await db
      .update(authSessions)
      .set({ revokedAt: now })
      .where(and(eq(authSessions.userId, account.id), isNull(authSessions.revokedAt)));

    const sessionToken = `dsb_${crypto.randomBytes(32).toString('hex')}`;
    const expiresAt = new Date(Date.now() + 72 * 3600_000);
    await db.insert(authSessions).values({
      token: sessionToken,
      userId: account.id,
      ipAddress: String(req.headers['x-forwarded-for'] ?? req.socket.remoteAddress ?? '').split(',')[0].trim().slice(0, 64),
      userAgent: String(req.headers['user-agent'] ?? 'Browser').slice(0, 180),
      expiresAt,
    });

    await writeVendorAudit(
      null,
      'VENDOR_INVITE_ACCEPTED',
      tokenRow.vendorId ?? account.id,
      `${updatedUser.name} (${updatedUser.email}) accepted vendor invite and set their password`,
      { userId: account.id, vendorId: tokenRow.vendorId ?? null },
    );

    res.json({
      token: sessionToken,
      user: serializeUser(updatedUser),
      message: 'Your vendor account is active. Welcome to your Vendor Desk!',
    });
  } catch (error) {
    console.error('Vendor invite accept failed:', error);
    res.status(500).json({ error: 'Could not activate your vendor account. Please try again.' });
  }
});

app.get('/api/products', async (req, res) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const categorySlug = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const brandSlug = typeof req.query.brand === 'string' ? req.query.brand.trim() : '';
    const vendorSlug = typeof req.query.vendor === 'string' ? req.query.vendor.trim() : '';
    const sort = typeof req.query.sort === 'string' ? req.query.sort : 'featured';
    const dealsOnly = req.query.deals === 'true';

    const conditions = [eq(products.isActive, true), inArray(products.approvalStatus, ['published', 'out_of_stock'])];

    if (categorySlug && categorySlug !== 'all' && categorySlug !== 'deals') {
      const catRows = await db.select().from(categories).where(eq(categories.slug, categorySlug)).limit(1);
      if (catRows[0]) {
        const childCats = await db.select().from(categories).where(eq(categories.parentId, catRows[0].id));
        const ids = [catRows[0].id, ...childCats.map((c) => c.id)];
        conditions.push(inArray(products.categoryId, ids));
      } else {
        res.json({ products: [] });
        return;
      }
    }

    if (brandSlug && brandSlug !== 'all') {
      const brandRows = await db.select().from(brands).where(eq(brands.slug, brandSlug)).limit(1);
      if (brandRows[0]) {
        conditions.push(eq(products.brandId, brandRows[0].id));
      } else {
        res.json({ products: [] });
        return;
      }
    }

    if (vendorSlug && vendorSlug !== 'all') {
      const vendorRows = await db.select().from(vendors).where(and(eq(vendors.slug, vendorSlug), eq(vendors.status, 'approved'))).limit(1);
      if (vendorRows[0]) {
        conditions.push(eq(products.vendorId, vendorRows[0].id));
      } else {
        res.json({ products: [] });
        return;
      }
    }

    if (q) {
      const pattern = `%${q}%`;
      conditions.push(
        or(
          ilike(products.nameEn, pattern),
          ilike(products.nameBn, pattern),
          ilike(products.sku, pattern),
          ilike(products.modelName, pattern),
          ilike(products.shortDescEn, pattern),
        )!,
      );
    }

    const effectivePriceExpr = sql`COALESCE(${products.salePrice}, ${products.regularPrice})`;
    let orderClause = [desc(products.isFeatured), asc(products.id)];
    if (sort === 'price_asc') orderClause = [asc(effectivePriceExpr)];
    if (sort === 'price_desc') orderClause = [desc(effectivePriceExpr)];
    if (sort === 'newest') orderClause = [desc(products.createdAt)];

    let rows = await db.select().from(products).where(and(...conditions)).orderBy(...orderClause);
    if (dealsOnly || categorySlug === 'deals') {
      rows = rows.filter((p) => p.salePrice !== null && p.salePrice < p.regularPrice);
    }
    res.json({ products: await hydrateProducts(rows) });
  } catch (error) {
    console.error('Product query failed:', error);
    res.status(500).json({ error: 'Failed to search products.' });
  }
});

app.get('/api/products/:slug/questions', async (req, res) => {
  try {
    const [prod] = await db.select().from(products).where(eq(products.slug, req.params.slug)).limit(1);
    if (!prod) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    const rows = await db
      .select()
      .from(productQuestions)
      .where(eq(productQuestions.productId, prod.id))
      .orderBy(desc(productQuestions.createdAt));

    res.json({
      questions: rows.map((r) => ({
        ...r,
        repliedAt: r.repliedAt ? r.repliedAt.toISOString() : null,
        createdAt: r.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    console.error('Fetch product questions failed:', error);
    res.status(500).json({ error: 'Failed to load questions.' });
  }
});

app.post('/api/products/:id/questions', requireAuth, async (req: AuthRequest, res) => {
  try {
    const productId = Number(req.params.id);
    const questionText = String(req.body?.questionText ?? '').trim();
    const customerName = String(req.currentUser?.name ?? req.body?.customerName ?? '').trim();
    const rating = Math.min(5, Math.max(1, Number(req.body?.rating ?? 5)));
    if (!questionText || questionText.length < 4) {
      res.status(400).json({ error: 'Please write your question (at least 4 characters).' });
      return;
    }
    if (containsContactInfo(questionText)) {
      res.status(400).json({
        error: 'For your privacy and safety, phone numbers, WhatsApp links, and email addresses are blocked in Q&A.',
      });
      return;
    }
    const [prod] = await db.select().from(products).where(eq(products.id, productId)).limit(1);
    if (!prod) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    const [created] = await db
      .insert(productQuestions)
      .values({
        productId,
        vendorId: prod.vendorId ?? null,
        userId: req.currentUser!.id,
        customerName: customerName || 'Verified Customer',
        questionText,
        rating,
        isPublic: true,
        status: 'open',
      })
      .returning();

    // Notify vendor via Telegram log if linked
    if (prod.vendorId) {
      const [vendor] = await db.select().from(vendors).where(eq(vendors.id, prod.vendorId)).limit(1);
      if (vendor) {
        const tgConfig = await getTelegramSettings();
        await sendOrSimulateTelegram({
          vendor,
          orderId: null,
          subOrderCode: `QA-${created.id}`,
          payloadText: `New Customer Question on DigiShop\nProduct: ${prod.nameEn}\nFrom: ${created.customerName}\nQ: "${questionText}"\nReply from your Vendor Desk → Q&A tab (no phone/email sharing).`,
          tgConfig,
        }).catch(() => {});
      }
    }

    res.status(201).json({
      question: {
        ...created,
        repliedAt: created.repliedAt ? created.repliedAt.toISOString() : null,
        createdAt: created.createdAt.toISOString(),
      },
    });
  } catch (error) {
    console.error('Question insert failed:', error);
    res.status(500).json({ error: 'Could not submit question.' });
  }
});

// Verified Buyer Reviews (only orders marked DELIVERED may review)
app.get('/api/products/:slug/reviews', async (req, res) => {
  try {
    const [prod] = await db.select().from(products).where(eq(products.slug, req.params.slug)).limit(1);
    if (!prod) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    const rows = await db
      .select()
      .from(productReviews)
      .where(eq(productReviews.productId, prod.id))
      .orderBy(desc(productReviews.createdAt));

    const avgRating =
      rows.length > 0 ? Math.round((rows.reduce((s, r) => s + r.rating, 0) / rows.length) * 10) / 10 : 0;

    res.json({
      avgRating,
      reviewCount: rows.length,
      reviews: rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })),
    });
  } catch (error) {
    console.error('Reviews fetch failed:', error);
    res.status(500).json({ error: 'Failed to load reviews.' });
  }
});

app.post('/api/products/:slug/reviews', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.currentUser!;
    const [prod] = await db.select().from(products).where(eq(products.slug, req.params.slug)).limit(1);
    if (!prod) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    const rating = Math.min(5, Math.max(1, Math.round(Number(req.body?.rating ?? 5))));
    const comment = String(req.body?.comment ?? '').trim();
    const photoUrl = String(req.body?.photoUrl ?? '').trim();
    if (!comment || comment.length < 4) {
      res.status(400).json({ error: 'Please write a brief review (at least 4 characters).' });
      return;
    }
    if (photoUrl && !photoUrl.startsWith('https://') && !photoUrl.startsWith('http://') && !photoUrl.startsWith('data:image/') && !photoUrl.startsWith('/')) {
      res.status(400).json({ error: 'Invalid review photo URL.' });
      return;
    }

    // Enforce Verified Buyer check: must have a DELIVERED order or sub-order containing this product
    const userOrders = await db
      .select()
      .from(orders)
      .where(or(eq(orders.userId, user.id), eq(orders.customerEmail, user.email)));
    if (userOrders.length === 0) {
      res.status(403).json({ error: 'Only verified buyers with a DELIVERED order can submit a review.' });
      return;
    }
    const ordIds = userOrders.map((o) => o.id);
    const [ordItems, subRows] = await Promise.all([
      db.select().from(orderItems).where(and(inArray(orderItems.orderId, ordIds), eq(orderItems.productId, prod.id))),
      db.select().from(vendorSubOrders).where(and(inArray(vendorSubOrders.orderId, ordIds), eq(vendorSubOrders.status, 'delivered'))),
    ]);
    const deliveredOrdIds = new Set([
      ...userOrders.filter((o) => o.status === 'delivered').map((o) => o.id),
      ...subRows.map((s) => s.orderId),
    ]);
    const matchingItem = ordItems.find((it) => deliveredOrdIds.has(it.orderId));
    if (!matchingItem) {
      res.status(403).json({ error: 'Only verified buyers whose order is DELIVERED can review this product.' });
      return;
    }

    const matchingSub = subRows.find((s) => s.orderId === matchingItem.orderId && s.vendorId === (prod.vendorId ?? matchingItem.vendorId));
    const [created] = await db
      .insert(productReviews)
      .values({
        productId: prod.id,
        vendorId: prod.vendorId ?? matchingItem.vendorId ?? null,
        userId: user.id,
        orderId: matchingItem.orderId,
        subOrderId: matchingSub?.id ?? null,
        customerName: user.name,
        rating,
        comment,
        photoUrl,
        isVerifiedPurchase: true,
      })
      .returning();

    res.status(201).json({ review: { ...created, createdAt: created.createdAt.toISOString() } });
  } catch (error) {
    console.error('Review submit failed:', error);
    res.status(500).json({ error: 'Could not submit review.' });
  }
});

app.get('/api/track/:code', async (req, res) => {
  try {
    const code = req.params.code.trim().toUpperCase();
    const rows = await db.select().from(orders).where(eq(orders.orderCode, code)).limit(1);
    if (!rows[0]) {
      res.status(404).json({ error: 'Order code not found.' });
      return;
    }
    const o = rows[0];
    const subRows = await db.select().from(vendorSubOrders).where(eq(vendorSubOrders.orderId, o.id));
    res.json({
      orderCode: o.orderCode,
      status: o.status,
      paymentMethod: o.paymentMethod,
      paymentStatus: o.paymentStatus,
      area: o.area,
      totalAmount: o.totalAmount,
      deliveryAssignee: o.deliveryAssignee,
      createdAt: o.createdAt.toISOString(),
      subOrders: subRows.map((s) => ({
        subOrderCode: s.subOrderCode,
        status: s.status,
        courierName: s.courierName,
        trackingCode: s.trackingCode,
        shippedAt: s.shippedAt ? s.shippedAt.toISOString() : null,
        deliveredAt: s.deliveredAt ? s.deliveredAt.toISOString() : null,
      })),
    });
  } catch (error) {
    console.error('Track order failed:', error);
    res.status(500).json({ error: 'Failed to track order.' });
  }
});

const couponValidateSchema = z.object({
  code: z.string().trim().min(1).max(40),
  subtotal: z.number().nonnegative(),
  items: z
    .array(
      z.object({
        vendorId: z.number().int().positive().nullable().optional(),
        lineTotal: z.number().nonnegative(),
      }),
    )
    .optional(),
});

app.post('/api/coupons/validate', async (req, res) => {
  try {
    const parsed = couponValidateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Enter a valid coupon code.' });
      return;
    }
    const code = parsed.data.code.toUpperCase();
    const rows = await db.select().from(coupons).where(and(eq(coupons.code, code), eq(coupons.isActive, true))).limit(1);
    const coupon = rows[0];
    if (!coupon) {
      res.status(404).json({ error: 'Coupon code not found or inactive.' });
      return;
    }

    let eligibleSubtotal = parsed.data.subtotal;
    let vendorShopName: string | null = null;
    if (coupon.vendorId) {
      const [v] = await db.select({ shopName: vendors.shopName }).from(vendors).where(eq(vendors.id, coupon.vendorId)).limit(1);
      vendorShopName = v?.shopName ?? 'Vendor Shop';
      if (parsed.data.items && parsed.data.items.length > 0) {
        eligibleSubtotal = parsed.data.items
          .filter((it) => it.vendorId === coupon.vendorId)
          .reduce((s, it) => s + it.lineTotal, 0);
        if (eligibleSubtotal <= 0) {
          res.status(400).json({ error: `Coupon ${coupon.code} applies only to ${vendorShopName} products.` });
          return;
        }
      }
    }

    if (eligibleSubtotal < coupon.minOrderAmount) {
      res.status(400).json({ error: `Minimum spend of ৳${coupon.minOrderAmount} required for ${coupon.code}.` });
      return;
    }
    let discountAmount = Math.round((eligibleSubtotal * coupon.discountPercent) / 100);
    if (coupon.maxDiscount && discountAmount > coupon.maxDiscount) {
      discountAmount = coupon.maxDiscount;
    }
    res.json({
      code: coupon.code,
      vendorId: coupon.vendorId,
      vendorShopName,
      scope: coupon.vendorId ? 'vendor' : 'platform',
      discountPercent: coupon.discountPercent,
      discountAmount,
      descriptionEn: coupon.descriptionEn,
      descriptionBn: coupon.descriptionBn,
    });
  } catch (error) {
    console.error('Coupon validation failed:', error);
    res.status(500).json({ error: 'Could not validate coupon.' });
  }
});

const restockSchema = z.object({
  productId: z.number().int().positive(),
  contactEmail: z.string().trim().email().or(z.literal('')).default(''),
  contactPhone: z.string().trim().max(25).default(''),
});

app.post('/api/restock-alerts', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = restockSchema.safeParse(req.body);
    if (!parsed.success || (!parsed.data.contactEmail && !parsed.data.contactPhone)) {
      res.status(400).json({ error: 'Please provide a valid email address or phone number.' });
      return;
    }
    const [inserted] = await db
      .insert(restockAlerts)
      .values({
        productId: parsed.data.productId,
        userId: req.currentUser?.id ?? null,
        contactEmail: parsed.data.contactEmail,
        contactPhone: parsed.data.contactPhone,
      })
      .returning();

    res.status(201).json({ alert: inserted });
  } catch (error) {
    console.error('Restock alert insert failed:', error);
    res.status(500).json({ error: 'Failed to save restock alert.' });
  }
});

// -------------------- AUTHENTICATION --------------------

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Please enter your full name.').max(120),
  email: z.string().trim().email('Please enter a valid email address.').max(160),
  phone: z.string().trim().max(32).optional().default(''),
  password: z.string().min(8, 'Password must be at least 8 characters long.').max(200),
  becomeVendor: z.boolean().optional().default(false),
});

app.post('/api/auth/register', async (req, res) => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid registration details.' });
      return;
    }
    const email = parsed.data.email.toLowerCase();
    const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
    if (existing[0]) {
      res.status(409).json({ error: 'An account with this email already exists. Please sign in instead.' });
      return;
    }

    const passwordHash = hashPassword(parsed.data.password);
    const uid = `usr_${crypto.randomUUID()}`;
    const [created] = await db
      .insert(users)
      .values({
        uid,
        email,
        name: parsed.data.name,
        phone: parsed.data.phone ?? '',
        role: 'customer',
        permissions: DEFAULT_CUSTOMER_PERMISSIONS,
        isDemo: false,
        passwordHash,
        updatedAt: new Date(),
      })
      .returning();

    const token = `dsb_${crypto.randomBytes(32).toString('hex')}`;
    const expiresAt = new Date(Date.now() + 72 * 3600_000);
    await db.insert(authSessions).values({
      token,
      userId: created.id,
      ipAddress: String(req.headers['x-forwarded-for'] ?? req.socket.remoteAddress ?? '').split(',')[0].trim().slice(0, 64),
      userAgent: String(req.headers['user-agent'] ?? 'Browser').slice(0, 180),
      expiresAt,
    });

    // Auto-link any vendor application submitted earlier with this same email.
    const linked = await linkVendorToUserAccount(created);

    let vendorLinkSent = false;
    let vendorLinkUrl: string | null = null;
    if (parsed.data.becomeVendor) {
      const rawToken = await createVendorToken({
        userId: created.id,
        vendorId: linked.vendor?.id ?? null,
        purpose: 'application_link',
        ttlMs: 7 * 24 * 3600_000,
      });
      vendorLinkUrl = `${resolvePublicBaseUrl()}/become-vendor?token=${encodeURIComponent(rawToken)}`;
      const mailRes = await sendVendorApplicationLinkEmail({
        to: created.email,
        recipientName: created.name,
        applyUrl: vendorLinkUrl,
      });
      vendorLinkSent = mailRes.sent;
      if (!mailRes.sent) {
        console.warn(`Vendor registration link email skipped for user #${created.id}: ${mailRes.reason ?? 'unknown'}`);
      }
    }

    res.status(201).json({
      token,
      user: serializeUser(linked.user),
      becomeVendor: parsed.data.becomeVendor,
      linkedVendorStatus: linked.vendor?.status ?? null,
      vendorLinkSent,
    });
  } catch (error) {
    console.error('Registration failed:', error);
    res.status(500).json({ error: 'Could not create your account. Please try again.' });
  }
});

// Sync Firebase Google or Email/Password session into PostgreSQL users table
async function handleAuthSync(req: AuthRequest, res: express.Response) {
  try {
    const incomingName = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const incomingPhone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
    let baseUser = req.currentUser!;
    if ((incomingName && incomingName.length >= 2 && baseUser.name !== incomingName) || (incomingPhone && !baseUser.phone)) {
      const [updated] = await db
        .update(users)
        .set({
          name: incomingName && incomingName.length >= 2 ? incomingName : baseUser.name,
          phone: baseUser.phone || incomingPhone,
          updatedAt: new Date(),
        })
        .where(eq(users.id, baseUser.id))
        .returning();
      if (updated) {
        baseUser = {
          id: updated.id,
          uid: updated.uid,
          email: updated.email,
          name: updated.name,
          phone: updated.phone,
          role: updated.role,
          permissions: resolveEffectivePermissions(updated.role, updated.permissions),
          isDemo: updated.isDemo,
          avatarUrl: updated.avatarUrl,
        };
      }
    }
    // Auto-link any matching vendor application (including approved shops awaiting an account).
    const linked = await linkVendorToUserAccount(baseUser);
    res.json({
      user: serializeUser(linked.user),
      linkedVendorStatus: linked.vendor?.status ?? null,
    });
  } catch (error) {
    console.error('Auth sync failed:', error);
    res.status(500).json({ error: 'Failed to sync user profile.' });
  }
}

app.post('/api/auth/sync', requireAuth, handleAuthSync);
app.post('/api/auth/google', requireAuth, handleAuthSync);

const forgotPasswordLimiter = new Map<string, number[]>();

function checkForgotRateLimit(key: string): boolean {
  const now = Date.now();
  const windowMs = 15 * 60_000;
  const maxRequests = 5;
  const hits = (forgotPasswordLimiter.get(key) ?? []).filter((ts) => now - ts < windowMs);
  if (hits.length >= maxRequests) return false;
  hits.push(now);
  forgotPasswordLimiter.set(key, hits);
  return true;
}

app.post('/api/auth/forgot-password', async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!email || !email.includes('@')) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }

  const genericMessage =
    'If an account exists with this email, a password reset link has been sent.';
  const ip = String(req.headers['x-forwarded-for'] ?? req.socket.remoteAddress ?? '')
    .split(',')[0]
    .trim()
    .slice(0, 64);

  if (!checkForgotRateLimit(`ip:${ip}`) || !checkForgotRateLimit(`email:${email}`)) {
    res.json({ ok: true, message: genericMessage });
    return;
  }

  try {
    const [account] = await db
      .select({ id: users.id, email: users.email, name: users.name })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (account) {
      // Invalidate any previously issued unused tokens for this user
      await db
        .update(passwordResetTokens)
        .set({ usedAt: new Date() })
        .where(and(eq(passwordResetTokens.userId, account.id), isNull(passwordResetTokens.usedAt)));

      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
      const expiresAt = new Date(Date.now() + 30 * 60_000);

      await db.insert(passwordResetTokens).values({
        userId: account.id,
        tokenHash,
        expiresAt,
      });

      const cleanBaseUrl = (value: string) =>
        value
          .trim()
          .replace(/^['"]+|['"]+$/g, '')
          .trim()
          .replace(/\/+$/, '');
      const isHttpUrl = (url: string) => /^https?:\/\/[^\s]+$/i.test(url);
      const configuredPublicUrl = cleanBaseUrl(process.env.PUBLIC_APP_URL || process.env.SITE_URL || '');
      const envAppUrl = cleanBaseUrl(process.env.APP_URL || '');
      const isPrivatePreviewHost = (url: string) =>
        /^https?:\/\/ais-(dev|pre)-[^/]+\.run\.app/i.test(url);
      const appBase =
        (isHttpUrl(configuredPublicUrl) ? configuredPublicUrl : '') ||
        (isHttpUrl(envAppUrl) && !isPrivatePreviewHost(envAppUrl) ? envAppUrl : '') ||
        'https://shop.digishebabd.com';
      const resetUrl = `${appBase}/reset-password?token=${encodeURIComponent(rawToken)}`;

      const mailRes = await sendPasswordResetEmail({
        to: account.email,
        recipientName: account.name,
        resetUrl,
      });

      if (!mailRes.sent && mailRes.reason === 'email_not_configured') {
        console.warn('Password reset email skipped: no email provider/SMTP is configured.');
      }
    }
  } catch (error) {
    console.error('Forgot password error:', error instanceof Error ? error.message : 'unknown');
  }

  // Always return a generic message to avoid revealing which emails are registered
  res.json({ ok: true, message: genericMessage });
});

const resetPasswordSchema = z.object({
  token: z.string().trim().min(32, 'Invalid or expired reset link.').max(256),
  newPassword: z.string().min(8, 'Password must be at least 8 characters long.').max(200),
});

app.post('/api/auth/reset-password', async (req, res) => {
  try {
    const parsed = resetPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid reset request.' });
      return;
    }

    const tokenHash = crypto.createHash('sha256').update(parsed.data.token).digest('hex');
    const [resetRow] = await db
      .select()
      .from(passwordResetTokens)
      .where(
        and(
          eq(passwordResetTokens.tokenHash, tokenHash),
          isNull(passwordResetTokens.usedAt),
          gt(passwordResetTokens.expiresAt, new Date()),
        ),
      )
      .limit(1);

    if (!resetRow) {
      res.status(400).json({ error: 'This password reset link is invalid or has expired. Please request a new one.' });
      return;
    }

    const newPasswordHash = hashPassword(parsed.data.newPassword);
    const now = new Date();

    await db
      .update(users)
      .set({
        passwordHash: newPasswordHash,
        failedLoginAttempts: 0,
        lockedUntil: null,
        updatedAt: now,
      })
      .where(eq(users.id, resetRow.userId));

    await db
      .update(passwordResetTokens)
      .set({ usedAt: now })
      .where(and(eq(passwordResetTokens.userId, resetRow.userId), isNull(passwordResetTokens.usedAt)));

    // Revoke all existing sessions so any prior session is immediately invalidated
    await db
      .update(authSessions)
      .set({ revokedAt: now })
      .where(and(eq(authSessions.userId, resetRow.userId), isNull(authSessions.revokedAt)));

    res.json({
      ok: true,
      message: 'Your password has been updated. Please sign in with your new password.',
    });
  } catch (error) {
    console.error('Reset password error:', error instanceof Error ? error.message : 'unknown');
    res.status(500).json({ error: 'Could not reset password. Please try again.' });
  }
});

app.post('/api/auth/logout', async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    if (authHeader?.startsWith('Bearer dsb_')) {
      const token = authHeader.slice('Bearer '.length).trim();
      await db.delete(authSessions).where(eq(authSessions.token, token));
    }
    res.json({ ok: true });
  } catch {
    res.json({ ok: true });
  }
});

app.get('/api/auth/me', requireAuth, (req: AuthRequest, res) => {
  res.json({ user: req.currentUser });
});

app.patch('/api/auth/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const name = String(req.body?.name ?? '').trim();
    const phone = String(req.body?.phone ?? '').trim();
    if (name.length < 2) {
      res.status(400).json({ error: 'Please provide a valid name.' });
      return;
    }
    const [updated] = await db
      .update(users)
      .set({ name, phone, updatedAt: new Date() })
      .where(eq(users.id, req.currentUser!.id))
      .returning();

    res.json({
      user: {
        id: updated.id,
        uid: updated.uid,
        email: updated.email,
        name: updated.name,
        phone: updated.phone,
        role: updated.role,
        permissions: resolveEffectivePermissions(updated.role, updated.permissions),
        isDemo: updated.isDemo,
        avatarUrl: updated.avatarUrl,
      },
    });
  } catch (error) {
    console.error('Profile update failed:', error);
    res.status(500).json({ error: 'Failed to update profile.' });
  }
});

// -------------------- CUSTOMER DASHBOARD --------------------

app.get('/api/customer/orders', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.currentUser!;
    const rows = await db
      .select()
      .from(orders)
      .where(or(eq(orders.userId, user.id), eq(orders.customerEmail, user.email)))
      .orderBy(desc(orders.createdAt));
    res.json({ orders: await hydrateOrders(rows) });
  } catch (error) {
    console.error('Customer orders failed:', error);
    res.status(500).json({ error: 'Failed to load orders.' });
  }
});

app.get('/api/customer/returns', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.currentUser!;
    const [rows, ordRows, vendorRows] = await Promise.all([
      db.select().from(returnRequests).where(eq(returnRequests.userId, user.id)).orderBy(desc(returnRequests.createdAt)),
      db.select({ id: orders.id, orderCode: orders.orderCode }).from(orders),
      db.select({ id: vendors.id, shopName: vendors.shopName }).from(vendors),
    ]);
    const ordMap = new Map(ordRows.map((o) => [o.id, o.orderCode]));
    const vMap = new Map(vendorRows.map((v) => [v.id, v.shopName]));
    res.json({
      returns: rows.map((r) => ({
        ...r,
        orderCode: ordMap.get(r.orderId) ?? '',
        vendorShopName: r.vendorId ? vMap.get(r.vendorId) ?? '' : '',
        createdAt: r.createdAt.toISOString(),
        resolvedAt: r.resolvedAt ? r.resolvedAt.toISOString() : null,
      })),
    });
  } catch (error) {
    console.error('Customer returns fetch failed:', error);
    res.status(500).json({ error: 'Failed to load return requests.' });
  }
});

app.post('/api/customer/returns', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.currentUser!;
    const orderId = Number(req.body?.orderId);
    const subOrderId = req.body?.subOrderId ? Number(req.body.subOrderId) : null;
    const reason = String(req.body?.reason ?? '').trim();
    const details = String(req.body?.details ?? '').trim();
    const photoUrl = String(req.body?.photoUrl ?? '').trim();

    if (!Number.isFinite(orderId) || !reason) {
      res.status(400).json({ error: 'Order and return reason are required.' });
      return;
    }
    const [ord] = await db
      .select()
      .from(orders)
      .where(and(eq(orders.id, orderId), or(eq(orders.userId, user.id), eq(orders.customerEmail, user.email))))
      .limit(1);
    if (!ord) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const subRows = await db.select().from(vendorSubOrders).where(eq(vendorSubOrders.orderId, ord.id));
    const targetSub = subOrderId ? subRows.find((s) => s.id === subOrderId) : subRows.find((s) => s.status === 'delivered') ?? subRows[0];
    const isDelivered = ord.status === 'delivered' || targetSub?.status === 'delivered';
    if (!isDelivered) {
      res.status(400).json({ error: 'Return/refund requests can only be submitted on DELIVERED orders.' });
      return;
    }

    const [created] = await db
      .insert(returnRequests)
      .values({
        orderId: ord.id,
        subOrderId: targetSub?.id ?? null,
        vendorId: targetSub?.vendorId ?? null,
        userId: user.id,
        customerName: user.name,
        reason,
        details,
        photoUrl,
        refundAmount: targetSub ? targetSub.subtotal : ord.totalAmount,
        status: 'pending',
      })
      .returning();

    res.status(201).json({
      returnRequest: {
        ...created,
        orderCode: ord.orderCode,
        createdAt: created.createdAt.toISOString(),
        resolvedAt: null,
      },
    });
  } catch (error) {
    console.error('Return request failed:', error);
    res.status(500).json({ error: 'Failed to submit return request.' });
  }
});

app.get('/api/customer/addresses', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(addresses)
      .where(eq(addresses.userId, req.currentUser!.id))
      .orderBy(desc(addresses.isDefault), desc(addresses.createdAt));
    res.json({ addresses: rows });
  } catch (error) {
    console.error('Fetch addresses failed:', error);
    res.status(500).json({ error: 'Failed to load addresses.' });
  }
});

const addressSchema = z.object({
  label: z.string().trim().min(1).max(60),
  recipientName: z.string().trim().min(2).max(80),
  phone: z.string().trim().min(6).max(24),
  area: z.enum(['inside_dhaka', 'outside_dhaka']),
  district: z.string().trim().min(2).max(50),
  addressLine: z.string().trim().min(5).max(240),
  isDefault: z.boolean().optional(),
});

app.post('/api/customer/addresses', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = addressSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please complete all required address fields.' });
      return;
    }
    if (parsed.data.isDefault) {
      await db.update(addresses).set({ isDefault: false }).where(eq(addresses.userId, req.currentUser!.id));
    }
    const [created] = await db
      .insert(addresses)
      .values({ ...parsed.data, isDefault: Boolean(parsed.data.isDefault), userId: req.currentUser!.id })
      .returning();
    res.status(201).json({ address: created });
  } catch (error) {
    console.error('Create address failed:', error);
    res.status(500).json({ error: 'Failed to save address.' });
  }
});

app.delete('/api/customer/addresses/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    await db.delete(addresses).where(and(eq(addresses.id, id), eq(addresses.userId, req.currentUser!.id)));
    res.json({ ok: true });
  } catch (error) {
    console.error('Delete address failed:', error);
    res.status(500).json({ error: 'Failed to delete address.' });
  }
});

app.get('/api/customer/wishlist', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db.select({ productId: wishlists.productId }).from(wishlists).where(eq(wishlists.userId, req.currentUser!.id));
    res.json({ productIds: rows.map((r) => r.productId) });
  } catch (error) {
    console.error('Wishlist fetch failed:', error);
    res.status(500).json({ error: 'Failed to load wishlist.' });
  }
});

app.post('/api/customer/wishlist/toggle', requireAuth, async (req: AuthRequest, res) => {
  try {
    const productId = Number(req.body?.productId);
    if (!Number.isInteger(productId) || productId <= 0) {
      res.status(400).json({ error: 'Invalid product ID.' });
      return;
    }
    const existing = await db
      .select()
      .from(wishlists)
      .where(and(eq(wishlists.userId, req.currentUser!.id), eq(wishlists.productId, productId)))
      .limit(1);

    if (existing[0]) {
      await db.delete(wishlists).where(eq(wishlists.id, existing[0].id));
      res.json({ wished: false });
    } else {
      await db.insert(wishlists).values({ userId: req.currentUser!.id, productId });
      res.json({ wished: true });
    }
  } catch (error) {
    console.error('Wishlist toggle failed:', error);
    res.status(500).json({ error: 'Failed to update wishlist.' });
  }
});

app.get('/api/customer/alerts', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.currentUser!;
    const rows = await db
      .select({
        id: restockAlerts.id,
        productId: restockAlerts.productId,
        contactEmail: restockAlerts.contactEmail,
        contactPhone: restockAlerts.contactPhone,
        notified: restockAlerts.notified,
        createdAt: restockAlerts.createdAt,
        productNameEn: products.nameEn,
        productNameBn: products.nameBn,
      })
      .from(restockAlerts)
      .innerJoin(products, eq(restockAlerts.productId, products.id))
      .where(or(eq(restockAlerts.userId, user.id), eq(restockAlerts.contactEmail, user.email)))
      .orderBy(desc(restockAlerts.createdAt));

    res.json({ alerts: rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })) });
  } catch (error) {
    console.error('Customer alerts fetch failed:', error);
    res.status(500).json({ error: 'Failed to load restock alerts.' });
  }
});

// -------------------- CHECKOUT / ORDERS --------------------

const createOrderSchema = z.object({
  customerName: z.string().trim().min(2).max(100),
  customerPhone: z.string().trim().min(8).max(20),
  customerEmail: z.string().trim().email().or(z.literal('')).default(''),
  shippingAddress: z.string().trim().min(6).max(300),
  district: z.string().trim().min(2).max(60).default('Dhaka'),
  area: z.enum(['inside_dhaka', 'outside_dhaka']),
  couponCode: z.string().trim().max(40).optional(),
  paymentMethod: z.enum(['cod', 'bkash', 'nagad', 'rocket', 'sslcommerz']),
  paymentRef: z.string().trim().max(80).default(''),
  notes: z.string().trim().max(300).default(''),
  items: z
    .array(
      z.object({
        productId: z.number().int().positive(),
        variantId: z.number().int().positive().nullable().optional(),
        quantity: z.number().int().min(1).max(20),
      }),
    )
    .min(1),
});

app.post('/api/orders', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = createOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please complete all required checkout fields.' });
      return;
    }
    const payload = parsed.data;
    const isMfs = ['bkash', 'nagad', 'rocket'].includes(payload.paymentMethod);
    if (isMfs && payload.paymentRef.trim().length < 5) {
      res.status(400).json({ error: `Please enter a valid ${payload.paymentMethod.toUpperCase()} Transaction ID (TrxID).` });
      return;
    }

    const [promo, readinessOverlay, tgConfig, allVendors, allCats] = await Promise.all([
      getPromoConfig(),
      loadPublicReadinessOverlay(),
      getTelegramSettings(),
      db.select().from(vendors),
      db.select().from(categories),
    ]);

    // Enforce Admin Guest Checkout toggle
    if (!req.currentUser && readinessOverlay.allowGuestCheckout === false) {
      res.status(401).json({ error: 'Please sign in to place an order. Guest checkout is currently disabled.' });
      return;
    }

    // Duplicate Order Prevention (same phone + identical cart within cooldown window)
    const cooldownMin = Math.max(1, Number(readinessOverlay.duplicateOrderCooldownMin ?? 3));
    const dupFingerprint = computeDuplicateFingerprint(payload.customerPhone, payload.items);
    const cutoff = new Date(Date.now() - cooldownMin * 60 * 1000);
    const dupRows = await db
      .select({ id: orders.id, orderCode: orders.orderCode })
      .from(orders)
      .where(and(eq(orders.duplicateFingerprint, dupFingerprint), gte(orders.createdAt, cutoff)))
      .limit(1);
    if (dupRows.length > 0) {
      res.status(429).json({
        error: `Duplicate order detected (${dupRows[0]!.orderCode}). Please wait ${cooldownMin} minute(s) before submitting an identical order.`,
      });
      return;
    }

    const vendorById = new Map(allVendors.map((v) => [v.id, v]));
    const officialVendor = allVendors.find((v) => v.slug === 'digishop-official') ?? allVendors[0] ?? null;
    const catById = new Map(allCats.map((c) => [c.id, c]));

    const txResult = await db.transaction(async (tx) => {
      const preparedItems: Array<{
        productId: number;
        vendorId: number | null;
        categoryId: number;
        productNameEn: string;
        productNameBn: string;
        sku: string;
        variantLabel: string;
        unitPrice: number;
        quantity: number;
        lineTotal: number;
      }> = [];

      let subtotal = 0;

      for (const reqItem of payload.items) {
        const [prod] = await tx.select().from(products).where(eq(products.id, reqItem.productId)).limit(1);
        if (!prod || !prod.isActive || prod.approvalStatus !== 'published') {
          throw new Error('One of the requested products is no longer available.');
        }

        let variantLabel = '';
        let sku = prod.sku;
        let priceDelta = 0;

        if (reqItem.variantId) {
          const [variant] = await tx
            .select()
            .from(productVariants)
            .where(and(eq(productVariants.id, reqItem.variantId), eq(productVariants.productId, prod.id)))
            .limit(1);
          if (!variant) {
            throw new Error(`Selected variant for ${prod.nameEn} is unavailable.`);
          }
          if (variant.stockQty < reqItem.quantity) {
            throw new Error(`Insufficient stock for ${prod.nameEn} (${variant.label}).`);
          }
          variantLabel = variant.label;
          sku = variant.sku;
          priceDelta = variant.priceDelta;

          await tx
            .update(productVariants)
            .set({ stockQty: sql`${productVariants.stockQty} - ${reqItem.quantity}` })
            .where(eq(productVariants.id, variant.id));
        }

        if (prod.stockQty < reqItem.quantity) {
          throw new Error(`Out of stock: ${prod.nameEn}`);
        }

        await tx
          .update(products)
          .set({ stockQty: sql`GREATEST(0, ${products.stockQty} - ${reqItem.quantity})`, updatedAt: new Date() })
          .where(eq(products.id, prod.id));

        const unitPrice = (prod.salePrice ?? prod.regularPrice) + priceDelta;
        const lineTotal = unitPrice * reqItem.quantity;
        subtotal += lineTotal;

        preparedItems.push({
          productId: prod.id,
          vendorId: prod.vendorId ?? officialVendor?.id ?? null,
          categoryId: prod.categoryId,
          productNameEn: prod.nameEn,
          productNameBn: prod.nameBn,
          sku,
          variantLabel,
          unitPrice,
          quantity: reqItem.quantity,
          lineTotal,
        });
      }

      let discountAmount = 0;
      let appliedCoupon: string | null = null;
      if (payload.couponCode) {
        const [coupon] = await tx
          .select()
          .from(coupons)
          .where(and(eq(coupons.code, payload.couponCode.toUpperCase()), eq(coupons.isActive, true)))
          .limit(1);
        if (coupon) {
          const eligibleSubtotal = coupon.vendorId
            ? preparedItems.filter((it) => it.vendorId === coupon.vendorId).reduce((s, it) => s + it.lineTotal, 0)
            : subtotal;
          if (eligibleSubtotal > 0 && eligibleSubtotal >= coupon.minOrderAmount) {
            discountAmount = Math.round((eligibleSubtotal * coupon.discountPercent) / 100);
            if (coupon.maxDiscount && discountAmount > coupon.maxDiscount) {
              discountAmount = coupon.maxDiscount;
            }
            appliedCoupon = coupon.code;
          }
        }
      }

      const deliveryResult = calculateSmartDelivery(
        preparedItems.map((it) => {
          const v = it.vendorId ? vendorById.get(it.vendorId) : officialVendor;
          return {
            vendorId: v?.id ?? null,
            vendorShopName: v?.shopName ?? 'DigiShop Official',
            vendorFreeDeliveryMin: v?.freeDeliveryMinOrder ?? promo.freeDhakaThreshold,
            vendorInsideDhakaFee: v?.insideDhakaFee ?? promo.dhakaFee,
            vendorOutsideDhakaFee: v?.outsideDhakaFee ?? promo.outsideDhakaFee,
            unitPrice: it.unitPrice,
            quantity: it.quantity,
          };
        }),
        payload.area as DeliveryArea,
        {
          dhakaFee: promo.dhakaFee,
          outsideDhakaFee: promo.outsideDhakaFee,
          freeDhakaThreshold: promo.freeDhakaThreshold,
        },
        discountAmount,
      );

      const deliveryFee = deliveryResult.totalDeliveryFee;
      const netSubtotal = Math.max(0, subtotal - discountAmount);
      const totalAmount = netSubtotal + deliveryFee;

      const orderCode = `DG-2026-${Math.floor(1000 + Math.random() * 8999)}`;
      const paymentStatus: PaymentStatus = payload.paymentMethod === 'cod' ? 'pending' : 'paid';
      const paymentRef =
        payload.paymentMethod === 'sslcommerz' && !payload.paymentRef
          ? `SSL-${Date.now().toString().slice(-6)}`
          : payload.paymentRef;

      const [ord] = await tx
        .insert(orders)
        .values({
          orderCode,
          userId: req.currentUser?.id ?? null,
          customerName: payload.customerName,
          customerPhone: payload.customerPhone,
          customerEmail: payload.customerEmail || req.currentUser?.email || '',
          shippingAddress: payload.shippingAddress,
          district: payload.district,
          area: payload.area as DeliveryArea,
          subtotal,
          discountAmount,
          deliveryFee,
          totalAmount,
          couponCode: appliedCoupon,
          paymentMethod: payload.paymentMethod as PaymentMethod,
          paymentStatus,
          paymentRef,
          trxVerified: false,
          isGuest: !req.currentUser,
          duplicateFingerprint: dupFingerprint,
          status: 'pending',
          notes: payload.notes,
        })
        .returning();

      const insertedItems = await tx
        .insert(orderItems)
        .values(
          preparedItems.map((it) => ({
            orderId: ord.id,
            productId: it.productId,
            vendorId: it.vendorId,
            productNameEn: it.productNameEn,
            productNameBn: it.productNameBn,
            sku: it.sku,
            variantLabel: it.variantLabel,
            unitPrice: it.unitPrice,
            quantity: it.quantity,
            lineTotal: it.lineTotal,
          })),
        )
        .returning();

      // Split into Vendor Sub-Orders with snapshotted commission
      const byVendor = new Map<number, typeof preparedItems>();
      for (const it of preparedItems) {
        const vid = it.vendorId ?? officialVendor?.id;
        if (!vid) continue;
        const arr = byVendor.get(vid) ?? [];
        arr.push(it);
        byVendor.set(vid, arr);
      }

      const createdSubOrders: Array<{
        subOrder: typeof vendorSubOrders.$inferSelect;
        vendor: typeof vendors.$inferSelect | null;
      }> = [];

      for (const [vid, itemsForVendor] of byVendor.entries()) {
        const vendor = vendorById.get(vid) ?? null;
        const vSub = itemsForVendor.reduce((s, it) => s + it.lineTotal, 0);
        const deliveryMeta = deliveryResult.breakdown.find((b) => b.vendorId === vid);
        const vDeliveryFee = deliveryMeta?.deliveryFee ?? 0;
        const vFree = deliveryMeta?.freeDeliveryApplied ?? false;

        // Commission precedence: vendor explicit % -> category % -> default %
        const firstCat = catById.get(itemsForVendor[0].categoryId);
        const effectiveCommissionPct =
          vendor && vendor.commissionPercent !== null && vendor.commissionPercent !== undefined
            ? vendor.commissionPercent
            : firstCat?.commissionPercent ?? tgConfig.defaultCommissionPercent;
        const commissionAmount = Math.round((vSub * effectiveCommissionPct) / 100);
        const vendorEarning = Math.max(0, vSub - commissionAmount);
        const subOrderCode = `${orderCode}-V${vid}`;

        const [so] = await tx
          .insert(vendorSubOrders)
          .values({
            orderId: ord.id,
            subOrderCode,
            vendorId: vid,
            subtotal: vSub,
            commissionPercent: effectiveCommissionPct,
            commissionAmount,
            vendorEarning,
            deliveryFee: vDeliveryFee,
            freeDeliveryApplied: vFree,
            customerName: payload.customerName,
            customerPhone: payload.customerPhone,
            shippingAddress: payload.shippingAddress,
            district: payload.district,
            area: payload.area as DeliveryArea,
            status: 'pending',
            itemsJson: itemsForVendor.map((it) => ({
              productId: it.productId,
              nameEn: it.productNameEn,
              sku: it.sku,
              variantLabel: it.variantLabel,
              unitPrice: it.unitPrice,
              quantity: it.quantity,
              lineTotal: it.lineTotal,
            })),
          })
          .returning();

        createdSubOrders.push({ subOrder: so, vendor });
      }

      // Attribute order count to active sponsored boost slots
      const boughtProdIds = preparedItems.map((it) => it.productId);
      if (boughtProdIds.length > 0) {
        await tx
          .update(sponsoredSlots)
          .set({ attributedOrders: sql`${sponsoredSlots.attributedOrders} + 1` })
          .where(and(eq(sponsoredSlots.status, 'active'), inArray(sponsoredSlots.productId, boughtProdIds)));
      }

      return {
        order: {
          ...ord,
          createdAt: ord.createdAt.toISOString(),
          updatedAt: ord.updatedAt.toISOString(),
          items: insertedItems,
        },
        createdSubOrders,
        deliveryBreakdown: deliveryResult.breakdown,
      };
    });

    // Record immutable Order Activity Timeline + Stock History ledger + Abandoned Cart recovery
    await recordOrderTimelineEntry({
      orderId: txResult.order.id,
      eventType: 'CREATED',
      actorName: req.currentUser?.name ?? `${payload.customerName} (Guest)`,
      actorRole: req.currentUser?.role ?? 'customer',
      summary: `Order ${txResult.order.orderCode} placed for ৳${txResult.order.totalAmount.toLocaleString()} via ${payload.paymentMethod.toUpperCase()}`,
    });
    for (const it of txResult.order.items) {
      if (!it.productId) continue;
      const [pNow] = await db.select({ stockQty: products.stockQty }).from(products).where(eq(products.id, it.productId)).limit(1);
      if (pNow) {
        await recordStockHistoryEntry({
          productId: it.productId,
          productNameEn: it.productNameEn,
          sku: it.sku,
          changeType: 'ORDER_DEDUCT',
          qtyChange: -it.quantity,
          previousQty: pNow.stockQty + it.quantity,
          newQty: pNow.stockQty,
          actorUserId: req.currentUser?.id ?? null,
          actorName: req.currentUser?.name ?? payload.customerName,
          note: `Deducted for order ${txResult.order.orderCode}`,
        });
      }
    }
    if (payload.customerPhone.trim()) {
      await db
        .update(abandonedCarts)
        .set({ status: 'recovered', recoveredOrderId: txResult.order.id })
        .where(and(eq(abandonedCarts.customerPhone, payload.customerPhone.trim()), eq(abandonedCarts.status, 'abandoned')))
        .catch(() => undefined);
    }

    // Send or simulate Telegram notification per vendor sub-order (outside transaction)
    const telegramNotifications = [];
    for (const entry of txResult.createdSubOrders) {
      const so = entry.subOrder;
      const itemLines = (so.itemsJson ?? [])
        .map((i) => `• ${i.quantity}x ${i.nameEn}${i.variantLabel ? ` (${i.variantLabel})` : ''} — ৳${i.lineTotal.toLocaleString()}`)
        .join('\n');
      const payloadText = [
        `New DigiShop Order: ${so.subOrderCode}`,
        `Shop: ${entry.vendor?.shopName ?? 'DigiShop Official'}`,
        itemLines,
        `Subtotal: ৳${so.subtotal.toLocaleString()} | Commission (${so.commissionPercent}%): -৳${so.commissionAmount.toLocaleString()}`,
        `Net Earning: ৳${so.vendorEarning.toLocaleString()} | Delivery: ${so.freeDeliveryApplied ? 'FREE' : `৳${so.deliveryFee}`}`,
        `Customer: ${so.customerName} (${so.customerPhone})`,
        `Address: ${so.shippingAddress}, ${so.district}`,
      ].join('\n');

      const log = await sendOrSimulateTelegram({
        vendor: entry.vendor,
        orderId: txResult.order.id,
        subOrderCode: so.subOrderCode,
        payloadText,
        tgConfig,
      });
      telegramNotifications.push(log);
    }

    res.status(201).json({
      order: txResult.order,
      subOrders: txResult.createdSubOrders.map((e) => ({
        ...e.subOrder,
        vendorShopName: e.vendor?.shopName ?? 'DigiShop Official',
        createdAt: e.subOrder.createdAt.toISOString(),
        updatedAt: e.subOrder.updatedAt.toISOString(),
      })),
      deliveryBreakdown: txResult.deliveryBreakdown,
      telegramNotifications,
    });
  } catch (error) {
    console.error('Order creation failed:', error);
    const message = error instanceof Error ? error.message : 'Unable to place order.';
    const status = message.includes('Out of stock') || message.includes('Insufficient stock') ? 409 : 500;
    res.status(status).json({ error: message });
  }
});

// -------------------- VENDOR DASHBOARD ROUTES (/api/vendor/*) --------------------

app.get('/api/vendor/me', requireRole(['vendor', 'admin']), async (req: AuthRequest, res) => {
  try {
    const vendor = await resolveVendorForUser(req.currentUser!);
    if (!vendor) {
      res.status(404).json({ error: 'No vendor shop is linked to this account yet.' });
      return;
    }
    const [wallet, payoutRows, prodRows, notifRows, allNotifCountRows, subOrderTrendRows] = await Promise.all([
      computeVendorWallet(vendor.id),
      db.select().from(vendorPayouts).where(eq(vendorPayouts.vendorId, vendor.id)).orderBy(desc(vendorPayouts.createdAt)),
      db.select().from(products).where(eq(products.vendorId, vendor.id)).orderBy(desc(products.updatedAt)),
      db.select().from(notificationLogs).where(eq(notificationLogs.vendorId, vendor.id)).orderBy(desc(notificationLogs.createdAt)).limit(30),
      db.select({ id: notificationLogs.id }).from(notificationLogs).where(eq(notificationLogs.vendorId, vendor.id)),
      db
        .select({
          subtotal: vendorSubOrders.subtotal,
          status: vendorSubOrders.status,
          createdAt: vendorSubOrders.createdAt,
        })
        .from(vendorSubOrders)
        .where(eq(vendorSubOrders.vendorId, vendor.id)),
    ]);

    const now = new Date();
    const startOfThisMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const startOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    let thisMonthSales = 0;
    let lastMonthSales = 0;
    for (const s of subOrderTrendRows) {
      if (s.status === 'cancelled') continue;
      if (s.createdAt >= startOfThisMonth) thisMonthSales += s.subtotal;
      else if (s.createdAt >= startOfLastMonth && s.createdAt < startOfThisMonth) lastMonthSales += s.subtotal;
    }
    const grossRevenueTrendPct =
      lastMonthSales > 0 ? Math.round(((thisMonthSales - lastMonthSales) / lastMonthSales) * 100) : null;

    res.json({
      vendor: { ...vendor, createdAt: vendor.createdAt.toISOString(), productCount: prodRows.length },
      wallet,
      grossRevenueTrendPct,
      totalAlertsSent: allNotifCountRows.length,
      payouts: payoutRows.map((p) => ({
        ...p,
        vendorShopName: vendor.shopName,
        createdAt: p.createdAt.toISOString(),
        paidAt: p.paidAt ? p.paidAt.toISOString() : null,
      })),
      notifications: notifRows.map((n) => ({
        ...n,
        vendorShopName: vendor.shopName,
        createdAt: n.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    console.error('Vendor me failed:', error);
    res.status(500).json({ error: 'Failed to load vendor dashboard.' });
  }
});

app.patch('/api/vendor/settings', requireRole(['vendor', 'admin']), async (req: AuthRequest, res) => {
  try {
    const vendor = await resolveVendorForUser(req.currentUser!);
    if (!vendor) {
      res.status(404).json({ error: 'Vendor shop not found.' });
      return;
    }
    const updates: Partial<typeof vendors.$inferInsert> = {};
    if (typeof req.body?.shopName === 'string' && req.body.shopName.trim().length >= 2) {
      updates.shopName = req.body.shopName.trim();
    }
    if (typeof req.body?.address === 'string' && req.body.address.trim()) {
      updates.address = req.body.address.trim();
    }
    if (typeof req.body?.telegramChatId === 'string') {
      updates.telegramChatId = req.body.telegramChatId.trim();
    }
    if (typeof req.body?.bannerNote === 'string') {
      updates.bannerNote = req.body.bannerNote.trim();
    }
    if (typeof req.body?.logoUrl === 'string') {
      const logoRaw = req.body.logoUrl.trim();
      if (logoRaw === '') {
        updates.logoUrl = '';
      } else {
        const logoMatch = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(logoRaw);
        if (!logoMatch || logoRaw.length > 1_500_000) {
          res.status(400).json({ error: 'Shop logo must be a PNG, JPG or WEBP image under 1 MB.' });
          return;
        }
        updates.logoUrl = logoRaw;
      }
    }
    if (typeof req.body?.freeDeliveryMinOrder === 'number' && req.body.freeDeliveryMinOrder >= 0) {
      updates.freeDeliveryMinOrder = Math.round(req.body.freeDeliveryMinOrder);
    }
    if (typeof req.body?.insideDhakaFee === 'number' && req.body.insideDhakaFee >= 0) {
      updates.insideDhakaFee = Math.round(req.body.insideDhakaFee);
    }
    if (typeof req.body?.outsideDhakaFee === 'number' && req.body.outsideDhakaFee >= 0) {
      updates.outsideDhakaFee = Math.round(req.body.outsideDhakaFee);
    }
    updates.updatedAt = new Date();
    const [updated] = await db.update(vendors).set(updates).where(eq(vendors.id, vendor.id)).returning();
    res.json({ vendor: { ...updated, createdAt: updated.createdAt.toISOString() } });
  } catch (error) {
    console.error('Vendor settings update failed:', error);
    res.status(500).json({ error: 'Failed to update vendor settings.' });
  }
});

const safeImageSchema = z
  .string()
  .trim()
  .refine(
    (val) => !val || val.startsWith('https://') || val.startsWith('http://') || val.startsWith('data:image/') || val.startsWith('/'),
    'Image must be a valid URL or image upload.',
  );

const productSpecSchema = z.object({
  labelEn: z.string().trim().min(1).max(80),
  labelBn: z.string().trim().max(80).default(''),
  value: z.string().trim().min(1).max(200),
});

const productVariantInputSchema = z.object({
  id: z.number().int().positive().optional(),
  label: z.string().trim().min(1).max(80),
  attributeType: z.string().trim().min(1).max(40).default('Color'),
  sku: z.string().trim().min(1).max(60),
  priceDelta: z.number().int().default(0),
  stockQty: z.number().int().min(0).default(0),
});

const richProductSchema = z.object({
  sku: z.string().trim().min(2).max(50),
  modelName: z.string().trim().max(80).default(''),
  slug: z.string().trim().max(180).optional(),
  nameEn: z.string().trim().min(3).max(180),
  nameBn: z.string().trim().max(180).default(''),
  shortDescEn: z.string().trim().max(320).default(''),
  shortDescBn: z.string().trim().max(320).default(''),
  descriptionEn: z.string().trim().max(5000).default(''),
  descriptionBn: z.string().trim().max(5000).default(''),
  categoryId: z.number().int().positive(),
  brandId: z.number().int().positive().nullable().optional(),
  regularPrice: z.number().int().positive(),
  salePrice: z.number().int().positive().nullable().optional(),
  costPrice: z.number().int().min(0).nullable().optional(),
  purchasePrice: z.number().int().min(0).nullable().optional(),
  stockQty: z.number().int().min(0),
  lowStockThreshold: z.number().int().min(0).default(5),
  primaryImage: safeImageSchema.nullable().optional(),
  galleryImages: z.array(safeImageSchema).max(12).default([]),
  svgKind: z.string().trim().default('charger'),
  specs: z.array(productSpecSchema).max(40).default([]),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
  warrantyType: z.string().trim().max(60).default('Official Warranty'),
  warrantyDuration: z.string().trim().max(60).default('12 Months'),
  warrantyTextEn: z.string().trim().max(160).default(''),
  warrantyTextBn: z.string().trim().max(160).default(''),
  weightKg: z.string().trim().max(30).default(''),
  seoTitle: z.string().trim().max(180).default(''),
  seoDescription: z.string().trim().max(320).default(''),
  metaKeywords: z.string().trim().max(400).default(''),
  approvalStatus: z.enum(['published', 'draft', 'pending_approval', 'out_of_stock']).optional(),
  isFeatured: z.boolean().default(false),
  isActive: z.boolean().default(true),
  variants: z.array(productVariantInputSchema).max(40).optional(),
});

function buildWarrantyText(type: string, duration: string, fallback: string) {
  if (fallback.trim()) return fallback.trim();
  if (type === 'No Warranty') return 'No Warranty';
  return `${duration || '12 Months'} ${type || 'Official Warranty'}`.trim();
}

function resolveGallery(primaryImage: string | null | undefined, galleryImages: string[]) {
  const cleanGallery = galleryImages.filter((u) => Boolean(u && u.trim()));
  const primary = primaryImage && primaryImage.trim() ? primaryImage.trim() : cleanGallery[0] ?? null;
  if (primary && !cleanGallery.includes(primary)) {
    return { primaryImage: primary, galleryImages: [primary, ...cleanGallery] };
  }
  return { primaryImage: primary, galleryImages: cleanGallery };
}

async function syncProductVariants(
  productId: number,
  variantsInput: Array<z.infer<typeof productVariantInputSchema>> | undefined,
) {
  if (variantsInput === undefined) return;
  await db.delete(productVariants).where(eq(productVariants.productId, productId));
  if (variantsInput.length === 0) return;
  await db.insert(productVariants).values(
    variantsInput.map((v) => ({
      productId,
      label: v.label,
      attributeType: v.attributeType || 'Color',
      sku: v.sku,
      priceDelta: v.priceDelta,
      stockQty: v.stockQty,
    })),
  );
}

async function uniqueCategorySlug(baseName: string) {
  const base = slugify(baseName) || `cat-${Date.now().toString().slice(-4)}`;
  const existing = await db.select({ id: categories.id }).from(categories).where(eq(categories.slug, base)).limit(1);
  if (existing.length === 0) return base;
  return `${base}-${Math.floor(100 + Math.random() * 899)}`;
}

async function uniqueBrandSlug(baseName: string) {
  const base = slugify(baseName) || `brand-${Date.now().toString().slice(-4)}`;
  const existing = await db.select({ id: brands.id }).from(brands).where(eq(brands.slug, base)).limit(1);
  if (existing.length === 0) return base;
  return `${base}-${Math.floor(100 + Math.random() * 899)}`;
}

async function uniqueProductSlug(baseText: string, excludeId?: number) {
  const base = slugify(baseText) || `product-${Date.now().toString().slice(-4)}`;
  const existing = await db.select({ id: products.id }).from(products).where(eq(products.slug, base)).limit(1);
  if (existing.length === 0 || (excludeId !== undefined && existing[0].id === excludeId)) {
    return base;
  }
  return `${base}-${Math.floor(100 + Math.random() * 899)}`;
}

app.get('/api/vendor/products', requireRole(['vendor', 'admin']), async (req: AuthRequest, res) => {
  try {
    const vendor = await resolveVendorForUser(req.currentUser!);
    if (!vendor) {
      res.json({ products: [] });
      return;
    }
    const rows = await db.select().from(products).where(eq(products.vendorId, vendor.id)).orderBy(desc(products.updatedAt));
    res.json({ products: await hydrateProducts(rows, { includePrivate: true }) });
  } catch (error) {
    console.error('Vendor products fetch failed:', error);
    res.status(500).json({ error: 'Failed to load vendor products.' });
  }
});

app.post('/api/vendor/categories', requireRole(['vendor', 'admin']), async (req: AuthRequest, res) => {
  try {
    const nameEn = String(req.body?.nameEn ?? '').trim();
    const nameBn = String(req.body?.nameBn ?? nameEn).trim();
    if (!nameEn) {
      res.status(400).json({ error: 'Category name is required.' });
      return;
    }
    const slug = await uniqueCategorySlug(nameEn);
    const [created] = await db
      .insert(categories)
      .values({
        slug,
        nameEn,
        nameBn: nameBn || nameEn,
        parentId: req.body?.parentId ? Number(req.body.parentId) : null,
        iconName: String(req.body?.iconName ?? 'Package'),
        showOnHome: false,
        sortOrder: 30,
      })
      .returning();
    await logAudit(req.currentUser!, 'CATEGORY_CREATE', 'category', created.slug, `Vendor added category ${created.nameEn}`);
    res.status(201).json({ category: created });
  } catch (error) {
    console.error('Vendor category create failed:', error);
    res.status(500).json({ error: 'Failed to add category.' });
  }
});

app.post('/api/vendor/brands', requireRole(['vendor', 'admin']), async (req: AuthRequest, res) => {
  try {
    const name = String(req.body?.name ?? '').trim();
    const country = String(req.body?.country ?? '').trim();
    const logoRaw = String(req.body?.logoUrl ?? '').trim();
    if (!name) {
      res.status(400).json({ error: 'Brand name is required.' });
      return;
    }
    const parsedLogo = safeImageSchema.safeParse(logoRaw);
    if (!parsedLogo.success) {
      res.status(400).json({ error: 'Brand logo must be a valid URL.' });
      return;
    }
    const slug = await uniqueBrandSlug(name);
    const [created] = await db.insert(brands).values({ slug, name, country, logoUrl: logoRaw }).returning();
    await logAudit(req.currentUser!, 'BRAND_CREATE', 'brand', created.slug, `Vendor added brand ${created.name}`);
    res.status(201).json({ brand: created });
  } catch (error) {
    console.error('Vendor brand create failed:', error);
    res.status(500).json({ error: 'Failed to add brand.' });
  }
});

app.post('/api/vendor/products', requireRole(['vendor', 'admin']), async (req: AuthRequest, res) => {
  try {
    const vendor = await resolveVendorForUser(req.currentUser!);
    if (!vendor) {
      res.status(404).json({ error: 'Vendor shop not found.' });
      return;
    }
    const parsed = richProductSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid product fields.' });
      return;
    }
    const data = parsed.data;
    if (data.salePrice !== null && data.salePrice !== undefined && data.salePrice > data.regularPrice) {
      res.status(400).json({ error: 'Sale price cannot exceed regular price.' });
      return;
    }
    const { variants: variantsInput, ...fields } = data;
    const { primaryImage, galleryImages } = resolveGallery(fields.primaryImage, fields.galleryImages);
    let approvalStatus = fields.approvalStatus ?? 'pending_approval';
    if (approvalStatus === 'published' && req.currentUser!.role !== 'admin') {
      approvalStatus = vendor.status === 'approved' ? 'pending_approval' : 'draft';
    }
    if (fields.stockQty === 0 && approvalStatus !== 'draft' && approvalStatus !== 'pending_approval') {
      approvalStatus = 'out_of_stock';
    }
    const warrantyEn = buildWarrantyText(fields.warrantyType, fields.warrantyDuration, fields.warrantyTextEn);
    const slug = await uniqueProductSlug(fields.slug || fields.nameEn);
    const [created] = await db
      .insert(products)
      .values({
        ...fields,
        nameBn: fields.nameBn || fields.nameEn,
        shortDescBn: fields.shortDescBn || fields.shortDescEn,
        descriptionBn: fields.descriptionBn || fields.descriptionEn,
        warrantyTextEn: warrantyEn,
        warrantyTextBn: fields.warrantyTextBn || warrantyEn,
        slug,
        vendorId: vendor.id,
        approvalStatus,
        isActive: approvalStatus !== 'draft',
        primaryImage,
        galleryImages,
      })
      .returning();

    await syncProductVariants(created.id, variantsInput);
    const [hydrated] = await hydrateProducts([created], { includePrivate: true });
    res.status(201).json({ product: hydrated });
  } catch (error) {
    console.error('Vendor product create failed:', error);
    res.status(500).json({ error: 'Could not add product. SKU may already exist.' });
  }
});

app.put('/api/vendor/products/:id', requireRole(['vendor', 'admin']), async (req: AuthRequest, res) => {
  try {
    const vendor = await resolveVendorForUser(req.currentUser!);
    if (!vendor) {
      res.status(404).json({ error: 'Vendor shop not found.' });
      return;
    }
    const id = Number(req.params.id);
    const [existing] = await db
      .select()
      .from(products)
      .where(and(eq(products.id, id), eq(products.vendorId, vendor.id)))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Product not found in your shop.' });
      return;
    }
    const parsed = richProductSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid product fields.' });
      return;
    }
    const data = parsed.data;
    if (data.salePrice !== null && data.salePrice !== undefined && data.salePrice > data.regularPrice) {
      res.status(400).json({ error: 'Sale price cannot exceed regular price.' });
      return;
    }
    const { variants: variantsInput, ...fields } = data;
    const { primaryImage, galleryImages } = resolveGallery(fields.primaryImage, fields.galleryImages);
    let approvalStatus = fields.approvalStatus ?? existing.approvalStatus;
    if (approvalStatus === 'published' && existing.approvalStatus !== 'published' && req.currentUser!.role !== 'admin') {
      approvalStatus = 'pending_approval';
    }
    if (fields.stockQty === 0 && approvalStatus !== 'draft' && approvalStatus !== 'pending_approval') {
      approvalStatus = 'out_of_stock';
    }
    const warrantyEn = buildWarrantyText(fields.warrantyType, fields.warrantyDuration, fields.warrantyTextEn);
    const slug = fields.slug ? await uniqueProductSlug(fields.slug, id) : existing.slug;
    const [updated] = await db
      .update(products)
      .set({
        ...fields,
        slug,
        nameBn: fields.nameBn || existing.nameBn,
        shortDescBn: fields.shortDescBn || existing.shortDescBn,
        descriptionBn: fields.descriptionBn || existing.descriptionBn,
        warrantyTextEn: warrantyEn,
        warrantyTextBn: fields.warrantyTextBn || warrantyEn,
        primaryImage,
        galleryImages,
        approvalStatus,
        isActive: approvalStatus !== 'draft',
        updatedAt: new Date(),
      })
      .where(and(eq(products.id, id), eq(products.vendorId, vendor.id)))
      .returning();

    await syncProductVariants(id, variantsInput);
    const [hydrated] = await hydrateProducts([updated], { includePrivate: true });
    res.json({ product: hydrated });
  } catch (error) {
    console.error('Vendor product update failed:', error);
    res.status(500).json({ error: 'Could not update product. SKU may already exist.' });
  }
});

app.get('/api/vendor/orders', requireRole(['vendor', 'admin']), async (req: AuthRequest, res) => {
  try {
    const vendor = await resolveVendorForUser(req.currentUser!);
    if (!vendor) {
      res.json({ orders: [] });
      return;
    }
    const rows = await db
      .select()
      .from(vendorSubOrders)
      .where(eq(vendorSubOrders.vendorId, vendor.id))
      .orderBy(desc(vendorSubOrders.createdAt));

    const parentIds = Array.from(new Set(rows.map((r) => r.orderId).filter(Boolean)));
    const parentOrders =
      parentIds.length > 0
        ? await db
            .select({
              id: orders.id,
              paymentMethod: orders.paymentMethod,
              paymentStatus: orders.paymentStatus,
              paymentRef: orders.paymentRef,
            })
            .from(orders)
            .where(inArray(orders.id, parentIds))
        : [];
    const parentMap = new Map(parentOrders.map((o) => [o.id, o]));

    res.json({
      orders: rows.map((r) => {
        const parent = parentMap.get(r.orderId);
        return {
          ...r,
          vendorShopName: vendor.shopName,
          paymentMethod: parent?.paymentMethod ?? 'cod',
          paymentStatus: parent?.paymentStatus ?? 'unpaid',
          trxId: parent?.paymentRef ? parent.paymentRef : null,
          createdAt: r.createdAt.toISOString(),
          updatedAt: r.updatedAt.toISOString(),
        };
      }),
    });
  } catch (error) {
    console.error('Vendor orders failed:', error);
    res.status(500).json({ error: 'Failed to load vendor orders.' });
  }
});

app.patch('/api/vendor/orders/:id/status', requireRole(['vendor', 'admin']), async (req: AuthRequest, res) => {
  try {
    const vendor = await resolveVendorForUser(req.currentUser!);
    if (!vendor) {
      res.status(404).json({ error: 'Vendor shop not found.' });
      return;
    }
    const id = Number(req.params.id);
    const nextStatus = String(req.body?.status ?? '') as SubOrderStatus;
    if (!['pending', 'accepted', 'packed', 'shipped', 'delivered', 'cancelled'].includes(nextStatus)) {
      res.status(400).json({ error: 'Invalid sub-order status.' });
      return;
    }
    const [existing] = await db
      .select()
      .from(vendorSubOrders)
      .where(and(eq(vendorSubOrders.id, id), eq(vendorSubOrders.vendorId, vendor.id)))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Sub-order not found for your shop.' });
      return;
    }

    const updates: Partial<typeof vendorSubOrders.$inferInsert> = {
      status: nextStatus,
      updatedAt: new Date(),
    };

    if (nextStatus === 'shipped') {
      const courierName = String(req.body?.courierName ?? existing.courierName ?? '').trim();
      const trackingCode = String(req.body?.trackingCode ?? existing.trackingCode ?? '').trim();
      if (!['Steadfast', 'Pathao', 'RedX', 'Self-Delivery'].includes(courierName) || trackingCode.length < 3) {
        res.status(400).json({
          error: 'Please select a Courier Name (Steadfast, Pathao, RedX, or Self-Delivery) and enter a Tracking Code.',
        });
        return;
      }
      updates.courierName = courierName;
      updates.trackingCode = trackingCode;
      updates.shippedAt = new Date();
    }

    if (nextStatus === 'delivered' && existing.status !== 'delivered') {
      updates.deliveredAt = new Date();
      updates.walletCredited = true; // Escrow release!
      const qtySold = Array.isArray(existing.itemsJson)
        ? existing.itemsJson.reduce((s, it) => s + (it.quantity || 1), 0)
        : 1;
      await db.update(vendors).set({ totalSold: sql`${vendors.totalSold} + ${qtySold}` }).where(eq(vendors.id, vendor.id));
    }

    const [updated] = await db
      .update(vendorSubOrders)
      .set(updates)
      .where(and(eq(vendorSubOrders.id, id), eq(vendorSubOrders.vendorId, vendor.id)))
      .returning();

    res.json({
      order: {
        ...updated,
        vendorShopName: vendor.shopName,
        shippedAt: updated.shippedAt ? updated.shippedAt.toISOString() : null,
        deliveredAt: updated.deliveredAt ? updated.deliveredAt.toISOString() : null,
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
      },
    });
  } catch (error) {
    console.error('Vendor order status update failed:', error);
    res.status(500).json({ error: 'Failed to update sub-order status.' });
  }
});

// Vendor Q&A Inbox (Strictly blocks contact details in replies)
app.get('/api/vendor/questions', requireRole(['vendor', 'admin']), async (req: AuthRequest, res) => {
  try {
    const vendor = await resolveVendorForUser(req.currentUser!);
    if (!vendor) {
      res.json({ questions: [] });
      return;
    }
    const vendorProds = await db.select().from(products).where(eq(products.vendorId, vendor.id));
    const prodIds = vendorProds.map((p) => p.id);
    if (prodIds.length === 0) {
      res.json({ questions: [] });
      return;
    }
    const qRows = await db
      .select()
      .from(productQuestions)
      .where(inArray(productQuestions.productId, prodIds))
      .orderBy(desc(productQuestions.createdAt));
    const prodMap = new Map(vendorProds.map((p) => [p.id, p]));
    res.json({
      questions: qRows.map((q) => ({
        ...q,
        productNameEn: prodMap.get(q.productId)?.nameEn ?? '',
        productSlug: prodMap.get(q.productId)?.slug ?? '',
        vendorShopName: vendor.shopName,
        repliedAt: q.repliedAt ? q.repliedAt.toISOString() : null,
        createdAt: q.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    console.error('Vendor questions failed:', error);
    res.status(500).json({ error: 'Failed to load questions.' });
  }
});

app.patch('/api/vendor/questions/:id/reply', requireRole(['vendor', 'admin']), async (req: AuthRequest, res) => {
  try {
    const vendor = await resolveVendorForUser(req.currentUser!);
    if (!vendor) {
      res.status(404).json({ error: 'Vendor shop not found.' });
      return;
    }
    const id = Number(req.params.id);
    const replyText = String(req.body?.replyText ?? '').trim();
    if (!replyText) {
      res.status(400).json({ error: 'Reply cannot be empty.' });
      return;
    }
    if (containsContactInfo(replyText)) {
      res.status(400).json({
        error: 'Do not include phone numbers, WhatsApp, or emails in public replies.',
      });
      return;
    }
    const [q] = await db.select().from(productQuestions).where(eq(productQuestions.id, id)).limit(1);
    if (!q) {
      res.status(404).json({ error: 'Question not found.' });
      return;
    }
    const [prod] = await db.select().from(products).where(eq(products.id, q.productId)).limit(1);
    if (!prod || prod.vendorId !== vendor.id) {
      res.status(403).json({ error: 'You can only answer questions for your own products.' });
      return;
    }
    const [updated] = await db
      .update(productQuestions)
      .set({ replyText, repliedBy: vendor.shopName, status: 'answered', repliedAt: new Date() })
      .where(eq(productQuestions.id, id))
      .returning();

    res.json({
      question: {
        ...updated,
        productNameEn: prod.nameEn,
        repliedAt: updated.repliedAt ? updated.repliedAt.toISOString() : null,
        createdAt: updated.createdAt.toISOString(),
      },
    });
  } catch (error) {
    console.error('Vendor reply failed:', error);
    res.status(500).json({ error: 'Failed to submit reply.' });
  }
});

// Vendor-scoped Coupons
app.get('/api/vendor/coupons', requireRole(['vendor', 'admin']), async (req: AuthRequest, res) => {
  try {
    const vendor = await resolveVendorForUser(req.currentUser!);
    if (!vendor) {
      res.json({ coupons: [] });
      return;
    }
    const rows = await db.select().from(coupons).where(eq(coupons.vendorId, vendor.id)).orderBy(desc(coupons.id));
    res.json({
      coupons: rows.map((c) => ({ ...c, vendorShopName: vendor.shopName })),
    });
  } catch (error) {
    console.error('Vendor coupons failed:', error);
    res.status(500).json({ error: 'Failed to load vendor coupons.' });
  }
});

app.post('/api/vendor/coupons', requireRole(['vendor', 'admin']), async (req: AuthRequest, res) => {
  try {
    const vendor = await resolveVendorForUser(req.currentUser!);
    if (!vendor) {
      res.status(404).json({ error: 'Vendor shop not found.' });
      return;
    }
    const code = String(req.body?.code ?? '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const discountPercent = Math.min(50, Math.max(1, Math.round(Number(req.body?.discountPercent ?? 5))));
    const minOrderAmount = Math.max(0, Math.round(Number(req.body?.minOrderAmount ?? 500)));
    const maxDiscount = req.body?.maxDiscount ? Math.max(10, Math.round(Number(req.body.maxDiscount))) : null;
    if (code.length < 3) {
      res.status(400).json({ error: 'Coupon code must be at least 3 alphanumeric characters.' });
      return;
    }
    const [created] = await db
      .insert(coupons)
      .values({
        code,
        vendorId: vendor.id,
        discountPercent,
        minOrderAmount,
        maxDiscount,
        isActive: true,
        descriptionEn: `${discountPercent}% off ${vendor.shopName} items only`,
        descriptionBn: `শুধুমাত্র ${vendor.shopName}-এর পণ্যে ${discountPercent}% ছাড়`,
      })
      .returning();
    res.status(201).json({ coupon: { ...created, vendorShopName: vendor.shopName } });
  } catch (error) {
    console.error('Vendor coupon create failed:', error);
    res.status(500).json({ error: 'Could not create coupon. Code may already exist.' });
  }
});

// Vendor Sponsored Placement / Boost Booking
app.get('/api/vendor/boosts', requireRole(['vendor', 'admin']), async (req: AuthRequest, res) => {
  try {
    await syncSponsoredSlotStatuses();
    const vendor = await resolveVendorForUser(req.currentUser!);
    if (!vendor) {
      res.json({ boosts: [], pricing: await getBoostPricing(), walletBalance: 0 });
      return;
    }
    const [rows, prodRows, catRows, pricing, wallet] = await Promise.all([
      db.select().from(sponsoredSlots).where(eq(sponsoredSlots.vendorId, vendor.id)).orderBy(desc(sponsoredSlots.createdAt)),
      db.select().from(products).where(eq(products.vendorId, vendor.id)),
      db.select().from(categories),
      getBoostPricing(),
      computeVendorWallet(vendor.id),
    ]);
    const prodMap = new Map(prodRows.map((p) => [p.id, p]));
    const catMap = new Map(catRows.map((c) => [c.id, c]));
    res.json({
      pricing,
      walletBalance: wallet.netPayable,
      boosts: rows.map((s) => ({
        ...s,
        vendorShopName: vendor.shopName,
        vendorSlug: vendor.slug,
        productNameEn: prodMap.get(s.productId)?.nameEn ?? '',
        productSlug: prodMap.get(s.productId)?.slug ?? '',
        productImage: prodMap.get(s.productId)?.primaryImage ?? null,
        categoryNameEn: s.categoryId ? catMap.get(s.categoryId)?.nameEn ?? '' : '',
        startDate: s.startDate ? s.startDate.toISOString() : null,
        endDate: s.endDate ? s.endDate.toISOString() : null,
        createdAt: s.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    console.error('Vendor boosts failed:', error);
    res.status(500).json({ error: 'Failed to load boost campaigns.' });
  }
});

app.post('/api/vendor/boosts', requireRole(['vendor', 'admin']), async (req: AuthRequest, res) => {
  try {
    const vendor = await resolveVendorForUser(req.currentUser!);
    if (!vendor) {
      res.status(404).json({ error: 'Vendor shop not found.' });
      return;
    }
    const productId = Number(req.body?.productId);
    const zone = String(req.body?.zone ?? '') as BoostZone;
    const durationDays = Number(req.body?.durationDays);
    const paymentMethod = (['wallet', 'bkash', 'nagad'].includes(req.body?.paymentMethod)
      ? req.body.paymentMethod
      : 'bkash') as 'wallet' | 'bkash' | 'nagad';
    const paymentRef = String(req.body?.paymentRef ?? '').trim();
    const bannerTitle = String(req.body?.bannerTitle ?? '').trim();
    const bannerSubtitle = String(req.body?.bannerSubtitle ?? '').trim();
    const bannerImageUrl = String(req.body?.bannerImageUrl ?? '').trim();

    if (!['hero_banner', 'flash_sale', 'featured_product', 'category_spotlight'].includes(zone)) {
      res.status(400).json({ error: 'Select a valid placement zone.' });
      return;
    }
    if (![3, 7, 30].includes(durationDays)) {
      res.status(400).json({ error: 'Duration must be 3, 7, or 30 days.' });
      return;
    }

    const [prod] = await db
      .select()
      .from(products)
      .where(and(eq(products.id, productId), eq(products.vendorId, vendor.id)))
      .limit(1);
    if (!prod || prod.approvalStatus !== 'published' || prod.stockQty <= 0) {
      res.status(400).json({ error: 'Only PUBLISHED and In Stock products can be boosted.' });
      return;
    }
    if (zone === 'flash_sale') {
      const pctOff = prod.salePrice ? ((prod.regularPrice - prod.salePrice) / prod.regularPrice) * 100 : 0;
      if (pctOff < 15) {
        res.status(400).json({ error: 'Flash Sale / Hot Deals requires at least 15% discount on this product.' });
        return;
      }
    }

    const pricing = await getBoostPricing();
    const durKey = String(durationDays) as '3' | '7' | '30';
    const feeAmount = pricing[zone][durKey];

    if (paymentMethod === 'wallet') {
      const wallet = await computeVendorWallet(vendor.id);
      if (wallet.netPayable < feeAmount) {
        res.status(400).json({
          error: `Insufficient cleared wallet balance (৳${wallet.netPayable}). Choose bKash/Nagad TrxID instead.`,
        });
        return;
      }
    } else if (paymentRef.length < 5) {
      res.status(400).json({ error: `Enter a valid ${paymentMethod.toUpperCase()} TrxID.` });
      return;
    }

    const [created] = await db
      .insert(sponsoredSlots)
      .values({
        vendorId: vendor.id,
        productId: prod.id,
        zone,
        categoryId: prod.categoryId,
        durationDays,
        feeAmount,
        paymentMethod,
        paymentRef: paymentMethod === 'wallet' ? `WAL-${vendor.id}-${Date.now().toString().slice(-4)}` : paymentRef,
        bannerTitle: bannerTitle || prod.nameEn,
        bannerSubtitle: bannerSubtitle || `Verified Seller Spotlight · ${vendor.cityArea || 'Dhaka'}`,
        bannerImageUrl: bannerImageUrl || prod.primaryImage || '',
        status: 'pending',
      })
      .returning();

    res.status(201).json({
      boost: {
        ...created,
        productNameEn: prod.nameEn,
        startDate: null,
        endDate: null,
        createdAt: created.createdAt.toISOString(),
      },
    });
  } catch (error) {
    console.error('Vendor boost create failed:', error);
    res.status(500).json({ error: 'Failed to submit boost request.' });
  }
});

// -------------------- ADMIN, MODERATOR & STAFF ROUTES --------------------

app.get('/api/admin/overview', requireRole(['admin', 'moderator', 'staff']), async (req: AuthRequest, res) => {
  try {
    await syncSponsoredSlotStatuses();
    const canViewReports = req.currentUser!.role === 'admin' || req.currentUser!.permissions.canViewReports;
    const canManageOrders = req.currentUser!.role === 'admin' || req.currentUser!.permissions.canManageOrders;
    const rawRange = typeof req.query.range === 'string' ? req.query.range : '7d';
    const range: '7d' | '30d' | '1y' = rawRange === '30d' || rawRange === '1y' ? rawRange : '7d';

    const [allOrders, allSubOrders, allVendors, allBoosts, allReturns, allProducts, allUsers, allQuestions] =
      await Promise.all([
        db.select().from(orders).orderBy(desc(orders.createdAt)),
        db.select().from(vendorSubOrders).orderBy(desc(vendorSubOrders.createdAt)),
        db.select().from(vendors),
        db.select().from(sponsoredSlots),
        db.select().from(returnRequests),
        db.select().from(products).orderBy(asc(products.stockQty)),
        db.select().from(users),
        db.select().from(productQuestions),
      ]);

    const orderMap = new Map(allOrders.map((o) => [o.id, o]));
    const vendorMap = new Map(allVendors.map((v) => [v.id, v]));

    const nonCancelledOrders = allOrders.filter((o) => o.status !== 'cancelled');
    const nonCancelledSubs = allSubOrders.filter((s) => s.status !== 'cancelled');
    const paidBoosts = allBoosts.filter((b) => b.status === 'active' || b.status === 'expired');

    const totalSales = canViewReports ? nonCancelledOrders.reduce((sum, o) => sum + o.totalAmount, 0) : null;

    const nowMs = Date.now();
    const dayMs = 86400_000;
    let grossRevenueTrendPct: number | null = null;
    if (canViewReports) {
      const last30 = nonCancelledOrders
        .filter((o) => nowMs - new Date(o.createdAt).getTime() <= 30 * dayMs)
        .reduce((sum, o) => sum + o.totalAmount, 0);
      const prev30 = nonCancelledOrders
        .filter((o) => {
          const age = nowMs - new Date(o.createdAt).getTime();
          return age > 30 * dayMs && age <= 60 * dayMs;
        })
        .reduce((sum, o) => sum + o.totalAmount, 0);
      grossRevenueTrendPct = prev30 > 0 ? Math.round(((last30 - prev30) / prev30) * 1000) / 10 : null;
    }

    const salesCommissionEarned = canViewReports
      ? nonCancelledSubs.reduce((sum, s) => sum + s.commissionAmount, 0)
      : null;
    const boostRevenueEarned = canViewReports
      ? paidBoosts.reduce((sum, b) => sum + b.feeAmount, 0)
      : null;
    const platformCommissionEarned =
      canViewReports && salesCommissionEarned !== null && boostRevenueEarned !== null
        ? salesCommissionEarned + boostRevenueEarned
        : null;

    const pendingOrders = allOrders.filter((o) => o.status === 'pending').length;
    const pendingSubOrdersCount = allSubOrders.filter((s) => s.status === 'pending').length;
    const activeVendorsCount = allVendors.filter((v) => v.status === 'approved').length;
    const pendingVendorApprovalsCount = allVendors.filter((v) => v.status === 'pending').length;
    const pendingBoostRequestsCount = allBoosts.filter((b) => b.status === 'pending').length;
    const pendingRefundsCount = allReturns.filter((r) => r.status === 'pending').length;
    const activeBoostSlots = allBoosts.filter((b) => b.status === 'active');
    const boostTotalViews = activeBoostSlots.reduce((sum, b) => sum + b.viewsCount, 0);
    const boostTotalOrders = activeBoostSlots.reduce((sum, b) => sum + b.attributedOrders, 0);

    const lowStockProducts = allProducts.filter((p) => p.isActive && p.stockQty <= p.lowStockThreshold);
    const outOfStockCount = allProducts.filter((p) => p.isActive && p.stockQty === 0).length;
    const activeCustomers = allUsers.filter((u) => u.role === 'customer').length;
    const openQuestions = allQuestions.filter((q) => q.status === 'open').length;
    const draftProducts = allProducts.filter((p) => p.approvalStatus === 'draft').length;

    // Build strictly live time-series buckets (no synthetic filler values)
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    let buckets: Array<{ label: string; startMs: number; endMs: number; revenue: number; commission: number; orders: number }> = [];

    if (range === '7d') {
      for (let i = 6; i >= 0; i--) {
        const sMs = startOfToday - i * dayMs;
        const d = new Date(sMs);
        const label = i === 0 ? 'Today' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        buckets.push({ label, startMs: sMs, endMs: sMs + dayMs, revenue: 0, commission: 0, orders: 0 });
      }
    } else if (range === '30d') {
      for (let i = 29; i >= 0; i--) {
        const sMs = startOfToday - i * dayMs;
        const d = new Date(sMs);
        const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        buckets.push({ label, startMs: sMs, endMs: sMs + dayMs, revenue: 0, commission: 0, orders: 0 });
      }
    } else {
      for (let i = 11; i >= 0; i--) {
        const start = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
        const label = start.toLocaleDateString('en-US', { month: 'short' });
        buckets.push({ label, startMs: start.getTime(), endMs: end.getTime(), revenue: 0, commission: 0, orders: 0 });
      }
    }

    if (canViewReports) {
      for (const o of nonCancelledOrders) {
        const t = new Date(o.createdAt).getTime();
        const b = buckets.find((bk) => t >= bk.startMs && t < bk.endMs);
        if (b) {
          b.revenue += o.totalAmount;
          b.orders += 1;
        }
      }
      for (const s of nonCancelledSubs) {
        const t = new Date(s.createdAt).getTime();
        const b = buckets.find((bk) => t >= bk.startMs && t < bk.endMs);
        if (b) b.commission += s.commissionAmount;
      }
      for (const boost of paidBoosts) {
        const t = new Date(boost.startDate ?? boost.createdAt).getTime();
        const b = buckets.find((bk) => t >= bk.startMs && t < bk.endMs);
        if (b) b.commission += boost.feeAmount;
      }
    }

    // Top 3 performing approved vendors by live gross sales & commission
    const vendorStatsMap = new Map<number, { grossSales: number; commissionEarned: number }>();
    for (const s of nonCancelledSubs) {
      const prev = vendorStatsMap.get(s.vendorId) ?? { grossSales: 0, commissionEarned: 0 };
      prev.grossSales += s.subtotal;
      prev.commissionEarned += s.commissionAmount;
      vendorStatsMap.set(s.vendorId, prev);
    }
    const topVendors = allVendors
      .filter((v) => v.status === 'approved')
      .map((v) => {
        const st = vendorStatsMap.get(v.id) ?? { grossSales: 0, commissionEarned: 0 };
        return {
          id: v.id,
          shopName: v.shopName,
          slug: v.slug,
          cityArea: v.cityArea || v.district,
          rating: Number(v.rating ?? 0),
          totalSold: v.totalSold ?? 0,
          grossSales: canViewReports ? st.grossSales : 0,
          commissionEarned: canViewReports ? st.commissionEarned : 0,
          isVerified: v.isVerified,
        };
      })
      .sort((a, b) => b.grossSales - a.grossSales || b.totalSold - a.totalSold)
      .slice(0, 3);

    // Flattened recent vendor sub-orders for 1:1 overview table
    const recentSubOrders = canManageOrders
      ? allSubOrders.slice(0, 25).map((s) => {
          const parent = orderMap.get(s.orderId);
          const vendor = vendorMap.get(s.vendorId);
          const items = Array.isArray(s.itemsJson) ? s.itemsJson : [];
          return {
            id: s.id,
            orderId: s.orderId,
            orderCode: parent?.orderCode ?? s.subOrderCode,
            subOrderCode: s.subOrderCode,
            vendorId: s.vendorId,
            vendorShopName: vendor?.shopName ?? 'DigiShop Official',
            customerName: s.customerName,
            customerPhone: s.customerPhone,
            district: s.district,
            area: s.area,
            courierName: s.courierName ?? '',
            trackingCode: s.trackingCode ?? '',
            subtotal: s.subtotal,
            deliveryFee: s.deliveryFee,
            totalAmount: s.subtotal + s.deliveryFee,
            commissionPercent: s.commissionPercent,
            commissionAmount: canViewReports ? s.commissionAmount : 0,
            vendorEarning: canViewReports ? s.vendorEarning : 0,
            status: s.status,
            parentStatus: parent?.status ?? 'pending',
            paymentMethod: parent?.paymentMethod ?? 'cod',
            paymentStatus: parent?.paymentStatus ?? 'pending',
            paymentRef: parent?.paymentRef ?? '',
            trxVerified: Boolean(parent?.trxVerified),
            itemCount: items.reduce((acc, it) => acc + (Number(it.quantity) || 1), 0),
            createdAt: s.createdAt.toISOString(),
            updatedAt: s.updatedAt.toISOString(),
          };
        })
      : [];

    const statusList: OrderStatus[] = ['pending', 'confirmed', 'shipped', 'delivered', 'cancelled'];
    const ordersByStatus = statusList.map((status) => ({
      status,
      count: allOrders.filter((o) => o.status === status).length,
    }));

    res.json({
      totalSales,
      grossRevenueTrendPct,
      salesCommissionEarned,
      boostRevenueEarned,
      platformCommissionEarned,
      orderCount: allOrders.length,
      pendingOrders,
      pendingSubOrdersCount,
      pendingOrdersCombined: pendingOrders + pendingSubOrdersCount,
      activeVendorsCount,
      pendingVendorApprovalsCount,
      pendingBoostRequestsCount,
      pendingRefundsCount,
      activeBoostSlotsCount: activeBoostSlots.length,
      boostTotalViews,
      boostTotalOrders,
      lowStockCount: lowStockProducts.length,
      outOfStockCount,
      activeCustomers: Math.max(activeCustomers, new Set(allOrders.map((o) => o.customerPhone)).size),
      openQuestions,
      draftProducts,
      analyticsRange: range,
      revenueByDay: canViewReports
        ? buckets.map(({ label, revenue, commission, orders: ordCount }) => ({ label, revenue, commission, orders: ordCount }))
        : [],
      ordersByStatus,
      lowStockProducts: await hydrateProducts(lowStockProducts.slice(0, 6)),
      topVendors,
      recentSubOrders,
    });
  } catch (error) {
    console.error('Admin overview failed:', error);
    res.status(500).json({ error: 'Failed to load overview.' });
  }
});

app.get('/api/admin/sub-orders', requirePermission('canManageOrders'), async (req: AuthRequest, res) => {
  try {
    const canViewReports = req.currentUser!.role === 'admin' || req.currentUser!.permissions.canViewReports;
    const statusFilter = typeof req.query.status === 'string' ? req.query.status.toLowerCase() : 'all';
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

    const [allSubOrders, allOrders, allVendors] = await Promise.all([
      db.select().from(vendorSubOrders).orderBy(desc(vendorSubOrders.createdAt)),
      db.select().from(orders),
      db.select().from(vendors),
    ]);

    const orderMap = new Map(allOrders.map((o) => [o.id, o]));
    const vendorMap = new Map(allVendors.map((v) => [v.id, v]));

    let rows = allSubOrders.map((s) => {
      const parent = orderMap.get(s.orderId);
      const vendor = vendorMap.get(s.vendorId);
      const items = Array.isArray(s.itemsJson) ? s.itemsJson : [];
      return {
        id: s.id,
        orderId: s.orderId,
        orderCode: parent?.orderCode ?? s.subOrderCode,
        subOrderCode: s.subOrderCode,
        vendorId: s.vendorId,
        vendorShopName: vendor?.shopName ?? 'DigiShop Official',
        customerName: s.customerName,
        customerPhone: s.customerPhone,
        district: s.district,
        area: s.area,
        courierName: s.courierName ?? '',
        trackingCode: s.trackingCode ?? '',
        subtotal: s.subtotal,
        deliveryFee: s.deliveryFee,
        totalAmount: s.subtotal + s.deliveryFee,
        commissionPercent: s.commissionPercent,
        commissionAmount: canViewReports ? s.commissionAmount : 0,
        vendorEarning: canViewReports ? s.vendorEarning : 0,
        status: s.status,
        parentStatus: parent?.status ?? 'pending',
        paymentMethod: parent?.paymentMethod ?? 'cod',
        paymentStatus: parent?.paymentStatus ?? 'pending',
        paymentRef: parent?.paymentRef ?? '',
        trxVerified: Boolean(parent?.trxVerified),
        itemCount: items.reduce((acc, it) => acc + (Number(it.quantity) || 1), 0),
        createdAt: s.createdAt.toISOString(),
        updatedAt: s.updatedAt.toISOString(),
      };
    });

    if (statusFilter && statusFilter !== 'all') {
      rows = rows.filter((r) => r.status === statusFilter);
    }
    if (q) {
      rows = rows.filter(
        (r) =>
          r.subOrderCode.toLowerCase().includes(q) ||
          r.orderCode.toLowerCase().includes(q) ||
          r.customerName.toLowerCase().includes(q) ||
          r.district.toLowerCase().includes(q) ||
          r.vendorShopName.toLowerCase().includes(q) ||
          r.trackingCode.toLowerCase().includes(q),
      );
    }

    res.json({ subOrders: rows });
  } catch (error) {
    console.error('Admin sub-orders fetch failed:', error);
    res.status(500).json({ error: 'Failed to load sub-orders.' });
  }
});

app.get('/api/admin/orders', requirePermission('canManageOrders'), async (req, res) => {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status : 'all';
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';

    const conditions = [];
    if (status && status !== 'all') {
      conditions.push(eq(orders.status, status as OrderStatus));
    }
    if (q) {
      const pat = `%${q}%`;
      conditions.push(
        or(ilike(orders.orderCode, pat), ilike(orders.customerName, pat), ilike(orders.customerPhone, pat), ilike(orders.paymentRef, pat))!,
      );
    }

    const rows =
      conditions.length > 0
        ? await db.select().from(orders).where(and(...conditions)).orderBy(desc(orders.createdAt))
        : await db.select().from(orders).orderBy(desc(orders.createdAt));

    res.json({ orders: await hydrateOrders(rows) });
  } catch (error) {
    console.error('Admin orders failed:', error);
    res.status(500).json({ error: 'Failed to load orders.' });
  }
});

app.patch('/api/admin/orders/:id/status', requirePermission('canManageOrders'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const [existing] = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }

    const updates: Partial<typeof orders.$inferInsert> = { updatedAt: new Date() };
    const summaryParts: string[] = [];

    if (req.body?.status && ['pending', 'confirmed', 'shipped', 'delivered', 'cancelled'].includes(req.body.status)) {
      updates.status = req.body.status as OrderStatus;
      summaryParts.push(`status ${existing.status} → ${req.body.status}`);
      if (req.body.status === 'delivered') updates.paymentStatus = 'paid';
      if (req.body.status === 'cancelled' && existing.paymentStatus === 'paid') {
        updates.paymentStatus = 'failed';
      }
    }
    if (req.body?.paymentStatus && ['pending', 'paid', 'failed'].includes(req.body.paymentStatus)) {
      updates.paymentStatus = req.body.paymentStatus as PaymentStatus;
    }
    if (typeof req.body?.trxVerified === 'boolean') {
      updates.trxVerified = req.body.trxVerified;
      updates.trxVerifiedBy = req.body.trxVerified ? req.currentUser!.name : '';
      summaryParts.push(req.body.trxVerified ? `verified TrxID ${existing.paymentRef}` : 'unverified TrxID');
    }
    if (typeof req.body?.deliveryAssignee === 'string') {
      updates.deliveryAssignee = req.body.deliveryAssignee.trim();
      summaryParts.push(`assigned delivery to "${updates.deliveryAssignee}"`);
    }

    const [updated] = await db.update(orders).set(updates).where(eq(orders.id, id)).returning();

    await logAudit(
      req.currentUser!,
      'ORDER_UPDATE',
      'order',
      existing.orderCode,
      `Order ${existing.orderCode}: ${summaryParts.join(', ') || 'updated'}`,
    );

    const [hydrated] = await hydrateOrders([updated]);
    res.json({ order: hydrated });
  } catch (error) {
    console.error('Order status update failed:', error);
    res.status(500).json({ error: 'Failed to update order.' });
  }
});

app.get('/api/admin/products', requireRole(['admin', 'moderator', 'staff']), async (_req, res) => {
  try {
    const rows = await db.select().from(products).where(eq(products.isDeleted, false)).orderBy(desc(products.updatedAt));
    res.json({ products: await hydrateProducts(rows, { includePrivate: true }) });
  } catch (error) {
    console.error('Admin products failed:', error);
    res.status(500).json({ error: 'Failed to load catalog.' });
  }
});

app.post('/api/admin/products', requirePermission('canManageProducts'), async (req: AuthRequest, res) => {
  try {
    const parsed = richProductSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid product fields.' });
      return;
    }
    const actor = req.currentUser!;
    const data = parsed.data;
    if (data.salePrice !== null && data.salePrice !== undefined && data.salePrice > data.regularPrice) {
      res.status(400).json({ error: 'Sale price cannot exceed regular price.' });
      return;
    }
    const { variants: variantsInput, ...fields } = data;
    const { primaryImage, galleryImages } = resolveGallery(fields.primaryImage, fields.galleryImages);
    let approvalStatus = fields.approvalStatus ?? (actor.role === 'admin' ? 'published' : 'pending_approval');
    if (fields.stockQty === 0 && approvalStatus !== 'draft' && approvalStatus !== 'pending_approval') {
      approvalStatus = 'out_of_stock';
    }
    const warrantyEn = buildWarrantyText(fields.warrantyType, fields.warrantyDuration, fields.warrantyTextEn);
    const slug = await uniqueProductSlug(fields.slug || fields.nameEn);

    const [created] = await db
      .insert(products)
      .values({
        ...fields,
        nameBn: fields.nameBn || fields.nameEn,
        shortDescBn: fields.shortDescBn || fields.shortDescEn,
        descriptionBn: fields.descriptionBn || fields.descriptionEn,
        warrantyTextEn: warrantyEn,
        warrantyTextBn: fields.warrantyTextBn || warrantyEn,
        slug,
        approvalStatus,
        isActive: approvalStatus !== 'draft',
        primaryImage,
        galleryImages,
      })
      .returning();

    await syncProductVariants(created.id, variantsInput);
    await logAudit(
      actor,
      approvalStatus === 'draft' ? 'PRODUCT_DRAFT' : 'PRODUCT_CREATE',
      'product',
      created.sku,
      `${approvalStatus === 'draft' ? 'Saved draft' : 'Created'} product ${created.nameEn}`,
    );

    const [hydrated] = await hydrateProducts([created], { includePrivate: true });
    res.status(201).json({ product: hydrated });
  } catch (error) {
    console.error('Create product failed:', error);
    res.status(500).json({ error: 'Failed to create product. SKU may already exist.' });
  }
});

app.put('/api/admin/products/:id', requirePermission('canManageProducts'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const parsed = richProductSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid product update fields.' });
      return;
    }
    const [existing] = await db.select().from(products).where(eq(products.id, id)).limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    const data = parsed.data;
    if (data.salePrice !== null && data.salePrice !== undefined && data.salePrice > data.regularPrice) {
      res.status(400).json({ error: 'Sale price cannot exceed regular price.' });
      return;
    }
    const { variants: variantsInput, ...fields } = data;
    const { primaryImage, galleryImages } = resolveGallery(fields.primaryImage, fields.galleryImages);
    let approvalStatus = fields.approvalStatus ?? existing.approvalStatus;
    if (fields.stockQty === 0 && approvalStatus !== 'draft' && approvalStatus !== 'pending_approval') {
      approvalStatus = 'out_of_stock';
    }
    const warrantyEn = buildWarrantyText(fields.warrantyType, fields.warrantyDuration, fields.warrantyTextEn);
    const slug = fields.slug ? await uniqueProductSlug(fields.slug, id) : existing.slug;
    const [updated] = await db
      .update(products)
      .set({
        ...fields,
        slug,
        nameBn: fields.nameBn || existing.nameBn,
        shortDescBn: fields.shortDescBn || existing.shortDescBn,
        descriptionBn: fields.descriptionBn || existing.descriptionBn,
        warrantyTextEn: warrantyEn,
        warrantyTextBn: fields.warrantyTextBn || warrantyEn,
        primaryImage,
        galleryImages,
        approvalStatus,
        isActive: approvalStatus !== 'draft',
        updatedAt: new Date(),
      })
      .where(eq(products.id, id))
      .returning();

    await syncProductVariants(id, variantsInput);
    await logAudit(
      req.currentUser!,
      'PRODUCT_UPDATE',
      'product',
      updated.sku,
      `Updated ${updated.nameEn}: price ৳${existing.salePrice ?? existing.regularPrice} → ৳${updated.salePrice ?? updated.regularPrice}, stock ${existing.stockQty} → ${updated.stockQty}`,
    );

    const [hydrated] = await hydrateProducts([updated], { includePrivate: true });
    res.json({ product: hydrated });
  } catch (error) {
    console.error('Update product failed:', error);
    res.status(500).json({ error: 'Failed to update product. SKU may already exist.' });
  }
});

app.patch('/api/admin/products/:id/approve', requireRole(['admin']), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const [updated] = await db
      .update(products)
      .set({ approvalStatus: 'published', isActive: true, updatedAt: new Date() })
      .where(eq(products.id, id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    await logAudit(req.currentUser!, 'PRODUCT_APPROVE', 'product', updated.sku, `Approved and published draft product ${updated.nameEn}`);
    res.json({ product: updated });
  } catch (error) {
    console.error('Approve failed:', error);
    res.status(500).json({ error: 'Failed to approve product.' });
  }
});

app.post('/api/admin/products/bulk', requireRole(['admin']), async (req: AuthRequest, res) => {
  try {
    const productIds = Array.isArray(req.body?.productIds) ? req.body.productIds.map(Number).filter(Boolean) : [];
    const stockDelta = typeof req.body?.stockDelta === 'number' ? req.body.stockDelta : 0;
    const pricePercentDelta = typeof req.body?.pricePercentDelta === 'number' ? req.body.pricePercentDelta : 0;

    if (productIds.length === 0) {
      res.status(400).json({ error: 'Select at least one product for bulk edit.' });
      return;
    }

    for (const pid of productIds) {
      const [p] = await db.select().from(products).where(eq(products.id, pid)).limit(1);
      if (!p) continue;
      const nextStock = Math.max(0, p.stockQty + stockDelta);
      const factor = 1 + pricePercentDelta / 100;
      const nextRegular = Math.max(50, Math.round(p.regularPrice * factor));
      const nextSale = p.salePrice ? Math.max(50, Math.round(p.salePrice * factor)) : null;

      await db
        .update(products)
        .set({ stockQty: nextStock, regularPrice: nextRegular, salePrice: nextSale, updatedAt: new Date() })
        .where(eq(products.id, pid));
    }

    await logAudit(
      req.currentUser!,
      'BULK_UPDATE',
      'products',
      `${productIds.length} items`,
      `Bulk updated ${productIds.length} products (stock delta ${stockDelta >= 0 ? '+' : ''}${stockDelta}, price ${pricePercentDelta >= 0 ? '+' : ''}${pricePercentDelta}%)`,
    );
    res.json({ ok: true, count: productIds.length });
  } catch (error) {
    console.error('Bulk update failed:', error);
    res.status(500).json({ error: 'Bulk update failed.' });
  }
});

app.patch('/api/admin/products/:id/stock', requireRole(['admin', 'moderator', 'staff']), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const stockQty = Number(req.body?.stockQty);
    if (!Number.isInteger(stockQty) || stockQty < 0) {
      res.status(400).json({ error: 'Stock quantity must be a non-negative integer.' });
      return;
    }
    const [existing] = await db.select().from(products).where(eq(products.id, id)).limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    const [updated] = await db.update(products).set({ stockQty, updatedAt: new Date() }).where(eq(products.id, id)).returning();
    await logAudit(req.currentUser!, 'STOCK_ADJUST', 'product', updated.sku, `Stock adjusted for ${updated.nameEn}: ${existing.stockQty} → ${stockQty}`);
    const [hydrated] = await hydrateProducts([updated]);
    res.json({ product: hydrated });
  } catch (error) {
    console.error('Stock adjust failed:', error);
    res.status(500).json({ error: 'Failed to adjust stock.' });
  }
});

app.delete('/api/admin/products/:id', requirePermission('canDeleteRecords'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const [existing] = await db.select().from(products).where(eq(products.id, id)).limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    await db
      .update(products)
      .set({ isDeleted: true, deletedAt: new Date(), isActive: false, updatedAt: new Date() })
      .where(eq(products.id, id));
    await logAudit(req.currentUser!, 'PRODUCT_SOFT_DELETE', 'product', existing.sku, `Moved product ${existing.nameEn} to Trash`);
    res.json({ ok: true, softDeleted: true });
  } catch (error) {
    console.error('Delete product failed:', error);
    res.status(500).json({ error: 'Failed to delete product.' });
  }
});

// Taxonomy CRUD
app.get('/api/admin/taxonomy', requireRole(['admin', 'moderator', 'staff']), async (_req, res) => {
  try {
    const [catRows, brandRows] = await Promise.all([
      db.select().from(categories).where(eq(categories.isActive, true)).orderBy(asc(categories.sortOrder), asc(categories.id)),
      db.select().from(brands).orderBy(asc(brands.name)),
    ]);
    res.json({ categories: catRows, brands: brandRows });
  } catch (error) {
    console.error('Taxonomy fetch failed:', error);
    res.status(500).json({ error: 'Failed to load categories and brands.' });
  }
});

app.post('/api/admin/categories', requirePermission('canManageCategories'), async (req: AuthRequest, res) => {
  try {
    const nameEn = String(req.body?.nameEn ?? '').trim();
    const nameBn = String(req.body?.nameBn ?? nameEn).trim();
    if (!nameEn) {
      res.status(400).json({ error: 'Category name is required.' });
      return;
    }
    const slug = await uniqueCategorySlug(nameEn);
    const [created] = await db
      .insert(categories)
      .values({
        slug,
        nameEn,
        nameBn: nameBn || nameEn,
        parentId: req.body?.parentId ? Number(req.body.parentId) : null,
        iconName: String(req.body?.iconName ?? 'Package'),
        descriptionEn: String(req.body?.descriptionEn ?? '').trim(),
        descriptionBn: String(req.body?.descriptionBn ?? '').trim(),
        metaTitle: String(req.body?.metaTitle ?? '').trim(),
        metaDescription: String(req.body?.metaDescription ?? '').trim(),
        metaKeywords: String(req.body?.metaKeywords ?? '').trim(),
        showOnHome: Boolean(req.body?.showOnHome ?? false),
        sortOrder: Number(req.body?.sortOrder ?? 20),
      })
      .returning();

    await logAudit(req.currentUser!, 'CATEGORY_CREATE', 'category', created.slug, `Created category ${created.nameEn}`);
    res.status(201).json({ category: created });
  } catch (error) {
    console.error('Create category failed:', error);
    res.status(500).json({ error: 'Failed to create category.' });
  }
});

app.patch('/api/admin/categories/:id', requirePermission('canManageCategories'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const updates: Partial<typeof categories.$inferInsert> = {};
    if (typeof req.body?.showOnHome === 'boolean') updates.showOnHome = req.body.showOnHome;
    if (typeof req.body?.nameEn === 'string' && req.body.nameEn.trim()) updates.nameEn = req.body.nameEn.trim();
    if (typeof req.body?.nameBn === 'string' && req.body.nameBn.trim()) updates.nameBn = req.body.nameBn.trim();
    if (typeof req.body?.descriptionEn === 'string') updates.descriptionEn = req.body.descriptionEn.trim();
    if (typeof req.body?.descriptionBn === 'string') updates.descriptionBn = req.body.descriptionBn.trim();
    if (typeof req.body?.metaTitle === 'string') updates.metaTitle = req.body.metaTitle.trim();
    if (typeof req.body?.metaDescription === 'string') updates.metaDescription = req.body.metaDescription.trim();
    if (typeof req.body?.metaKeywords === 'string') updates.metaKeywords = req.body.metaKeywords.trim();
    const [updated] = await db.update(categories).set(updates).where(eq(categories.id, id)).returning();
    if (!updated) {
      res.status(404).json({ error: 'Category not found.' });
      return;
    }
    await logAudit(req.currentUser!, 'CATEGORY_UPDATE', 'category', updated.slug, `Updated category ${updated.nameEn}`);
    res.json({ category: updated });
  } catch (error) {
    console.error('Update category failed:', error);
    res.status(500).json({ error: 'Failed to update category.' });
  }
});

app.delete('/api/admin/categories/:id', requirePermission('canDeleteRecords'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const [updated] = await db.update(categories).set({ isActive: false, showOnHome: false }).where(eq(categories.id, id)).returning();
    if (updated) {
      await logAudit(req.currentUser!, 'CATEGORY_DISABLE', 'category', updated.slug, `Removed category ${updated.nameEn}`);
    }
    res.json({ ok: true });
  } catch (error) {
    console.error('Delete category failed:', error);
    res.status(500).json({ error: 'Failed to remove category.' });
  }
});

app.post('/api/admin/brands', requirePermission('canManageCategories'), async (req: AuthRequest, res) => {
  try {
    const name = String(req.body?.name ?? '').trim();
    const country = String(req.body?.country ?? '').trim();
    const logoUrl = String(req.body?.logoUrl ?? '').trim();
    if (!name) {
      res.status(400).json({ error: 'Brand name is required.' });
      return;
    }
    const parsedLogo = safeImageSchema.safeParse(logoUrl);
    if (!parsedLogo.success) {
      res.status(400).json({ error: 'Brand logo must be a valid URL.' });
      return;
    }
    const slug = await uniqueBrandSlug(name);
    const [created] = await db.insert(brands).values({ slug, name, country, logoUrl }).returning();
    await logAudit(req.currentUser!, 'BRAND_CREATE', 'brand', created.slug, `Added brand ${created.name}`);
    res.status(201).json({ brand: created });
  } catch (error) {
    console.error('Create brand failed:', error);
    res.status(500).json({ error: 'Failed to create brand.' });
  }
});

app.delete('/api/admin/brands/:id', requirePermission('canDeleteRecords'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    await db.delete(brands).where(eq(brands.id, id));
    res.json({ ok: true });
  } catch (error) {
    console.error('Delete brand failed:', error);
    res.status(500).json({ error: 'Failed to delete brand.' });
  }
});

// Product Questions & Moderation Queue
app.get('/api/admin/questions', requireRole(['admin', 'moderator', 'staff']), async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: productQuestions.id,
        productId: productQuestions.productId,
        productNameEn: products.nameEn,
        customerName: productQuestions.customerName,
        questionText: productQuestions.questionText,
        rating: productQuestions.rating,
        replyText: productQuestions.replyText,
        repliedBy: productQuestions.repliedBy,
        status: productQuestions.status,
        repliedAt: productQuestions.repliedAt,
        createdAt: productQuestions.createdAt,
      })
      .from(productQuestions)
      .innerJoin(products, eq(productQuestions.productId, products.id))
      .orderBy(asc(productQuestions.status), desc(productQuestions.createdAt));

    res.json({
      questions: rows.map((r) => ({
        ...r,
        repliedAt: r.repliedAt ? r.repliedAt.toISOString() : null,
        createdAt: r.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    console.error('Admin questions failed:', error);
    res.status(500).json({ error: 'Failed to load questions.' });
  }
});

app.patch('/api/admin/questions/:id/reply', requireRole(['admin', 'moderator']), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const replyText = String(req.body?.replyText ?? '').trim();
    if (!replyText) {
      res.status(400).json({ error: 'Reply text cannot be empty.' });
      return;
    }
    const [updated] = await db
      .update(productQuestions)
      .set({ replyText, repliedBy: req.currentUser!.name, status: 'answered', repliedAt: new Date() })
      .where(eq(productQuestions.id, id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Question not found.' });
      return;
    }
    await logAudit(req.currentUser!, 'QUESTION_REPLY', 'question', id, `Replied to customer question #${id}`);
    res.json({ question: updated });
  } catch (error) {
    console.error('Reply failed:', error);
    res.status(500).json({ error: 'Failed to save reply.' });
  }
});

// CMS (Admin Only)
app.get('/api/admin/cms', requireRole(['admin']), async (_req, res) => {
  try {
    const [banners, promo, trustBadges, catRows] = await Promise.all([
      db.select().from(cmsBanners).orderBy(asc(cmsBanners.sortOrder), asc(cmsBanners.id)),
      getPromoConfig(),
      getTrustBadges(),
      db.select().from(categories).where(eq(categories.isActive, true)).orderBy(asc(categories.sortOrder), asc(categories.id)),
    ]);
    res.json({ banners, promo, trustBadges, categories: catRows });
  } catch (error) {
    console.error('Admin CMS fetch failed:', error);
    res.status(500).json({ error: 'Failed to load CMS configuration.' });
  }
});

app.put('/api/admin/cms/settings', requireRole(['admin']), async (req: AuthRequest, res) => {
  try {
    const { promo, trustBadges } = req.body ?? {};
    if (promo) {
      await db
        .insert(siteSettings)
        .values({ key: 'promo', valueJson: promo, updatedAt: new Date() })
        .onConflictDoUpdate({ target: siteSettings.key, set: { valueJson: promo, updatedAt: new Date() } });
    }
    if (Array.isArray(trustBadges)) {
      await db
        .insert(siteSettings)
        .values({ key: 'trust_badges', valueJson: { items: trustBadges }, updatedAt: new Date() })
        .onConflictDoUpdate({ target: siteSettings.key, set: { valueJson: { items: trustBadges }, updatedAt: new Date() } });
    }
    await logAudit(req.currentUser!, 'CMS_UPDATE', 'settings', 'storefront', 'Updated promo bar, footer contact details, delivery fees, or trust badges');
    res.json({ promo: await getPromoConfig(), trustBadges: await getTrustBadges() });
  } catch (error) {
    console.error('CMS settings update failed:', error);
    res.status(500).json({ error: 'Failed to save CMS settings.' });
  }
});

app.post('/api/admin/cms/banners', requireRole(['admin']), async (req: AuthRequest, res) => {
  try {
    const body = req.body ?? {};
    const validBadges = ['official', 'seasonal', 'vendor', 'sponsored'] as const;
    const badgeType = validBadges.includes(body.badgeType) ? body.badgeType : 'official';
    const [created] = await db
      .insert(cmsBanners)
      .values({
        badgeType,
        kickerEn: String(body.kickerEn ?? '').trim(),
        kickerBn: String(body.kickerBn ?? '').trim(),
        titleEn: String(body.titleEn ?? 'New Campaign Slide').trim() || 'New Campaign Slide',
        titleBn: String(body.titleBn ?? 'নতুন ক্যাম্পেইন স্লাইড').trim() || 'নতুন ক্যাম্পেইন স্লাইড',
        subtitleEn: String(body.subtitleEn ?? '').trim(),
        subtitleBn: String(body.subtitleBn ?? '').trim(),
        ctaLabelEn: String(body.ctaLabelEn ?? 'Shop Now').trim() || 'Shop Now',
        ctaLabelBn: String(body.ctaLabelBn ?? 'এখনই কিনুন').trim() || 'এখনই কিনুন',
        ctaTarget: String(body.ctaTarget ?? 'all').trim() || 'all',
        secondaryCtaLabelEn: String(body.secondaryCtaLabelEn ?? 'Browse Deals').trim() || 'Browse Deals',
        secondaryCtaLabelBn: String(body.secondaryCtaLabelBn ?? 'অফার দেখুন').trim() || 'অফার দেখুন',
        secondaryCtaTarget: String(body.secondaryCtaTarget ?? 'deals').trim() || 'deals',
        imageUrl: String(body.imageUrl ?? '/src/assets/images/hero_flagship_it_1797953973161.jpg').trim(),
        discountNoteEn: String(body.discountNoteEn ?? '').trim(),
        discountNoteBn: String(body.discountNoteBn ?? '').trim(),
        sortOrder: Number.isFinite(Number(body.sortOrder)) ? Number(body.sortOrder) : 99,
        isActive: body.isActive !== false,
      })
      .returning();
    await logAudit(req.currentUser!, 'BANNER_CREATE', 'banner', created.id, `Created hero banner: ${created.titleEn}`);
    res.status(201).json({ banner: created });
  } catch (error) {
    console.error('Banner create failed:', error);
    res.status(500).json({ error: 'Failed to create banner.' });
  }
});

app.patch('/api/admin/cms/banners/:id', requireRole(['admin']), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const allowed = [
      'badgeType', 'titleEn', 'titleBn', 'subtitleEn', 'subtitleBn',
      'kickerEn', 'kickerBn', 'ctaLabelEn', 'ctaLabelBn', 'ctaTarget',
      'secondaryCtaLabelEn', 'secondaryCtaLabelBn', 'secondaryCtaTarget',
      'imageUrl', 'discountNoteEn', 'discountNoteBn', 'sortOrder', 'isActive',
    ] as const;
    const validBadges = ['official', 'seasonal', 'vendor', 'sponsored'];
    const updates: Record<string, unknown> = {};
    for (const k of allowed) {
      if (!(k in (req.body ?? {}))) continue;
      if (k === 'badgeType') {
        if (validBadges.includes(req.body[k])) updates[k] = req.body[k];
      } else if (k === 'sortOrder') {
        const n = Number(req.body[k]);
        if (Number.isFinite(n)) updates[k] = n;
      } else {
        updates[k] = req.body[k];
      }
    }
    const [updated] = await db.update(cmsBanners).set(updates).where(eq(cmsBanners.id, id)).returning();
    if (!updated) {
      res.status(404).json({ error: 'Banner not found.' });
      return;
    }
    await logAudit(req.currentUser!, 'BANNER_UPDATE', 'banner', updated.id, `Updated hero banner: ${updated.titleEn}`);
    res.json({ banner: updated });
  } catch (error) {
    console.error('Banner update failed:', error);
    res.status(500).json({ error: 'Failed to update banner.' });
  }
});

app.delete('/api/admin/cms/banners/:id', requireRole(['admin']), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const [deleted] = await db.delete(cmsBanners).where(eq(cmsBanners.id, id)).returning();
    if (!deleted) {
      res.status(404).json({ error: 'Banner not found.' });
      return;
    }
    await logAudit(req.currentUser!, 'BANNER_DELETE', 'banner', deleted.id, `Deleted hero banner: ${deleted.titleEn}`);
    res.json({ ok: true, id: deleted.id });
  } catch (error) {
    console.error('Banner delete failed:', error);
    res.status(500).json({ error: 'Failed to delete banner.' });
  }
});

// Users, Roles & Granular Permissions (Admin Only)
app.get('/api/admin/users', requireRole(['admin']), async (_req, res) => {
  try {
    const rows = await db.select().from(users).orderBy(asc(users.id));
    res.json({
      users: rows.map((u) => ({
        id: u.id,
        uid: u.uid,
        email: u.email,
        name: u.name,
        phone: u.phone,
        role: u.role,
        permissions: resolveEffectivePermissions(u.role, u.permissions),
        isDemo: u.isDemo,
        avatarUrl: u.avatarUrl,
        createdAt: u.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    console.error('Admin users failed:', error);
    res.status(500).json({ error: 'Failed to load users.' });
  }
});

app.post('/api/admin/users', requireRole(['admin']), async (req: AuthRequest, res) => {
  try {
    const name = String(req.body?.name ?? '').trim();
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const phone = String(req.body?.phone ?? '').trim();
    const role = (req.body?.role ?? 'moderator') as UserRole;
    if (!name || !email || !['customer', 'vendor', 'staff', 'moderator', 'admin'].includes(role)) {
      res.status(400).json({ error: 'Provide valid name, email, and role.' });
      return;
    }
    const [created] = await db
      .insert(users)
      .values({
        uid: `managed-${crypto.randomBytes(8).toString('hex')}`,
        name,
        email,
        phone,
        role,
        permissions: defaultPermissionsForRole(role),
        isDemo: false,
      })
      .returning();

    await logAudit(req.currentUser!, 'USER_CREATE', 'user', created.email, `Created user ${created.email} with role ${role}`);
    res.status(201).json({ user: created });
  } catch (error) {
    console.error('Create user failed:', error);
    res.status(500).json({ error: 'Could not create user. Email may already exist.' });
  }
});

app.patch('/api/admin/users/:id/role', requireRole(['admin']), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const role = req.body?.role as UserRole;
    if (!['customer', 'vendor', 'staff', 'moderator', 'admin'].includes(role)) {
      res.status(400).json({ error: 'Invalid role.' });
      return;
    }
    const [existing] = await db.select().from(users).where(eq(users.id, id)).limit(1);
    if (!existing) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const [updated] = await db
      .update(users)
      .set({ role, permissions: defaultPermissionsForRole(role) })
      .where(eq(users.id, id))
      .returning();

    await logAudit(
      req.currentUser!,
      'ROLE_CHANGE',
      'user',
      existing.email,
      `Changed role for ${existing.email} from ${existing.role} to ${role}`,
    );
    res.json({ user: { ...updated, permissions: resolveEffectivePermissions(updated.role, updated.permissions) } });
  } catch (error) {
    console.error('Role update failed:', error);
    res.status(500).json({ error: 'Failed to update user role.' });
  }
});

app.patch('/api/admin/users/:id/permissions', requireRole(['admin']), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const [existing] = await db.select().from(users).where(eq(users.id, id)).limit(1);
    if (!existing) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const nextPerms: UserPermissions = {
      canManageProducts: Boolean(req.body?.canManageProducts),
      canManageCategories: Boolean(req.body?.canManageCategories),
      canManageOrders: Boolean(req.body?.canManageOrders),
      canViewReports: Boolean(req.body?.canViewReports),
      canDeleteRecords: Boolean(req.body?.canDeleteRecords),
    };
    const [updated] = await db.update(users).set({ permissions: nextPerms }).where(eq(users.id, id)).returning();
    await logAudit(
      req.currentUser!,
      'PERMISSION_UPDATE',
      'user',
      existing.email,
      `Updated granular permissions for ${existing.email}`,
      nextPerms as unknown as Record<string, unknown>,
    );
    res.json({ user: { ...updated, permissions: nextPerms } });
  } catch (error) {
    console.error('Permissions update failed:', error);
    res.status(500).json({ error: 'Failed to update permissions.' });
  }
});

// Audit Logs & Restock Alerts
app.get('/api/admin/audit-logs', requireRole(['admin', 'moderator', 'staff']), async (_req, res) => {
  try {
    const rows = await db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(100);
    res.json({ logs: rows.map((l) => ({ ...l, createdAt: l.createdAt.toISOString() })) });
  } catch (error) {
    console.error('Audit logs failed:', error);
    res.status(500).json({ error: 'Failed to load audit logs.' });
  }
});

app.get('/api/admin/restock-alerts', requireRole(['admin', 'moderator', 'staff']), async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: restockAlerts.id,
        productId: restockAlerts.productId,
        contactEmail: restockAlerts.contactEmail,
        contactPhone: restockAlerts.contactPhone,
        notified: restockAlerts.notified,
        createdAt: restockAlerts.createdAt,
        productNameEn: products.nameEn,
        productNameBn: products.nameBn,
      })
      .from(restockAlerts)
      .innerJoin(products, eq(restockAlerts.productId, products.id))
      .orderBy(asc(restockAlerts.notified), desc(restockAlerts.createdAt));

    res.json({ alerts: rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })) });
  } catch (error) {
    console.error('Restock alerts fetch failed:', error);
    res.status(500).json({ error: 'Failed to load restock alerts.' });
  }
});

app.patch('/api/admin/restock-alerts/:id/notify', requireRole(['admin', 'moderator', 'staff']), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const [updated] = await db.update(restockAlerts).set({ notified: true }).where(eq(restockAlerts.id, id)).returning();
    if (!updated) {
      res.status(404).json({ error: 'Alert not found.' });
      return;
    }
    await logAudit(req.currentUser!, 'RESTOCK_NOTIFY', 'restock_alert', id, `Marked restock alert #${id} as notified`);
    res.json({ alert: updated });
  } catch (error) {
    console.error('Restock notify failed:', error);
    res.status(500).json({ error: 'Failed to update alert.' });
  }
});

// -------------------- ADMIN: VENDORS, COMMISSIONS, PAYOUTS & TELEGRAM --------------------

app.get('/api/admin/vendors', requireRole(['admin']), async (_req, res) => {
  try {
    const [vendorRows, prodRows, payoutRows] = await Promise.all([
      db.select().from(vendors).orderBy(asc(vendors.status), desc(vendors.createdAt)),
      db.select({ vendorId: products.vendorId }).from(products),
      db.select().from(vendorPayouts).orderBy(desc(vendorPayouts.createdAt)),
    ]);

    const result = await Promise.all(
      vendorRows.map(async (v) => {
        const productCount = prodRows.filter((p) => p.vendorId === v.id).length;
        const wallet = await computeVendorWallet(v.id);
        return {
          ...serializeVendor(v),
          productCount,
          grossSales: wallet.grossSales,
          totalCommission: wallet.totalCommission,
          pendingEscrow: wallet.pendingEscrow,
          totalRefunds: wallet.totalRefunds,
          totalPaidOut: wallet.totalPaidOut,
          netPayable: wallet.netPayable,
        };
      }),
    );

    res.json({
      vendors: result,
      payouts: payoutRows.map((p) => ({
        ...p,
        vendorShopName: vendorRows.find((v) => v.id === p.vendorId)?.shopName ?? '',
        createdAt: p.createdAt.toISOString(),
        paidAt: p.paidAt ? p.paidAt.toISOString() : null,
      })),
    });
  } catch (error) {
    console.error('Admin vendors fetch failed:', error);
    res.status(500).json({ error: 'Failed to load vendors.' });
  }
});

app.get('/api/admin/vendors/:id', requireRole(['admin']), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid vendor id.' });
      return;
    }
    const [vendor] = await db.select().from(vendors).where(eq(vendors.id, id)).limit(1);
    if (!vendor) {
      res.status(404).json({ error: 'Vendor not found.' });
      return;
    }
    const [linkedUserRows, docRows, wallet, prodRows, subRows, payoutRows, timelineRows] = await Promise.all([
      vendor.userId ? db.select().from(users).where(eq(users.id, vendor.userId)).limit(1) : Promise.resolve([]),
      db.select().from(vendorDocuments).where(eq(vendorDocuments.vendorId, vendor.id)).orderBy(desc(vendorDocuments.createdAt)),
      computeVendorWallet(vendor.id),
      db.select().from(products).where(eq(products.vendorId, vendor.id)).orderBy(desc(products.createdAt)).limit(8),
      db.select().from(vendorSubOrders).where(eq(vendorSubOrders.vendorId, vendor.id)).orderBy(desc(vendorSubOrders.createdAt)).limit(10),
      db.select().from(vendorPayouts).where(eq(vendorPayouts.vendorId, vendor.id)).orderBy(desc(vendorPayouts.createdAt)).limit(10),
      db
        .select()
        .from(auditLogs)
        .where(and(eq(auditLogs.entityType, 'vendor'), inArray(auditLogs.entityId, [String(vendor.id), vendor.slug])))
        .orderBy(desc(auditLogs.createdAt))
        .limit(60),
    ]);

    const orderIds = subRows.map((s) => s.orderId);
    const orderRows = orderIds.length
      ? await db.select({ id: orders.id, orderCode: orders.orderCode }).from(orders).where(inArray(orders.id, orderIds))
      : [];
    const orderCodeById = new Map(orderRows.map((o) => [o.id, o.orderCode]));
    const linkedUser = linkedUserRows[0]
      ? {
          id: linkedUserRows[0].id,
          email: linkedUserRows[0].email,
          name: linkedUserRows[0].name,
          phone: linkedUserRows[0].phone,
          role: linkedUserRows[0].role,
          hasPassword: Boolean(linkedUserRows[0].passwordHash),
          hasGoogle: Boolean(linkedUserRows[0].firebaseUid),
        }
      : null;

    const timeline = timelineRows.map((t) => ({
      id: t.id,
      action: t.action,
      actorName: t.actorName,
      actorRole: t.actorRole,
      summary: t.summary,
      createdAt: t.createdAt.toISOString(),
    }));
    if (!timeline.some((t) => t.action === 'VENDOR_APPLICATION')) {
      timeline.push({
        id: 0,
        action: 'VENDOR_APPLICATION',
        actorName: vendor.ownerName,
        actorRole: 'applicant',
        summary: `Vendor application created for ${vendor.shopName}`,
        createdAt: vendor.createdAt.toISOString(),
      });
    }

    res.json({
      vendor: {
        ...serializeVendor(vendor),
        linkedUser,
        documents: docRows.map((doc) => ({
          id: doc.id,
          vendorId: doc.vendorId,
          docType: doc.docType,
          fileName: doc.fileName,
          mimeType: doc.mimeType,
          fileSize: doc.fileSize,
          createdAt: doc.createdAt.toISOString(),
        })),
      },
      wallet,
      summary: {
        productCount: prodRows.length,
        activeProductCount: prodRows.filter((p) => p.isActive).length,
        subOrderCount: subRows.length,
        deliveredSubOrderCount: subRows.filter((s) => s.status === 'delivered').length,
        pendingSubOrderCount: subRows.filter((s) => !['delivered', 'cancelled'].includes(s.status)).length,
      },
      recentProducts: prodRows.map((p) => ({
        id: p.id,
        nameEn: p.nameEn,
        sku: p.sku,
        regularPrice: p.regularPrice,
        salePrice: p.salePrice,
        stockQty: p.stockQty,
        approvalStatus: p.approvalStatus,
        isActive: p.isActive,
        createdAt: p.createdAt.toISOString(),
      })),
      recentSubOrders: subRows.map((s) => ({
        id: s.id,
        subOrderCode: s.subOrderCode,
        orderCode: orderCodeById.get(s.orderId) ?? `#${s.orderId}`,
        customerName: s.customerName,
        subtotal: s.subtotal,
        commissionAmount: s.commissionAmount,
        vendorEarning: s.vendorEarning,
        status: s.status,
        createdAt: s.createdAt.toISOString(),
      })),
      payouts: payoutRows.map((p) => ({
        id: p.id,
        amount: p.amount,
        method: p.method,
        reference: p.reference,
        status: p.status,
        note: p.note,
        createdAt: p.createdAt.toISOString(),
        paidAt: p.paidAt ? p.paidAt.toISOString() : null,
      })),
      timeline,
    });
  } catch (error) {
    console.error('Admin vendor detail fetch failed:', error);
    res.status(500).json({ error: 'Failed to load vendor profile.' });
  }
});

app.get('/api/admin/vendors/:id/documents/:docId', requireRole(['admin']), async (req, res) => {
  try {
    const vendorId = Number(req.params.id);
    const docId = Number(req.params.docId);
    const [doc] = await db
      .select()
      .from(vendorDocuments)
      .where(and(eq(vendorDocuments.id, docId), eq(vendorDocuments.vendorId, vendorId)))
      .limit(1);
    if (!doc) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    res.json({
      id: doc.id,
      fileName: doc.fileName,
      mimeType: doc.mimeType,
      fileSize: doc.fileSize,
      dataBase64: doc.dataBase64,
    });
  } catch (error) {
    console.error('Vendor document fetch failed:', error);
    res.status(500).json({ error: 'Failed to load vendor document.' });
  }
});

app.patch('/api/admin/vendors/:id/notes', requireRole(['admin']), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const adminNotes = typeof req.body?.adminNotes === 'string' ? req.body.adminNotes.trim().slice(0, 4000) : '';
    const [existing] = await db.select().from(vendors).where(eq(vendors.id, id)).limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Vendor not found.' });
      return;
    }
    const [updated] = await db
      .update(vendors)
      .set({ adminNotes, updatedAt: new Date() })
      .where(eq(vendors.id, id))
      .returning();
    await writeVendorAudit(
      req.currentUser!,
      'VENDOR_NOTE',
      updated.id,
      `Admin notes updated for ${updated.shopName}`,
      { vendorId: updated.id },
    );
    res.json({ vendor: serializeVendor(updated) });
  } catch (error) {
    console.error('Vendor notes update failed:', error);
    res.status(500).json({ error: 'Failed to save admin notes.' });
  }
});

app.patch('/api/admin/vendors/:id', requireRole(['admin']), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const [existing] = await db.select().from(vendors).where(eq(vendors.id, id)).limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Vendor not found.' });
      return;
    }
    const actor = req.currentUser!;
    const now = new Date();
    const nextStatus =
      typeof req.body?.status === 'string' && ['pending', 'approved', 'suspended', 'rejected'].includes(req.body.status)
        ? (req.body.status as VendorStatus)
        : null;

    const updates: Partial<typeof vendors.$inferInsert> = {};
    let statusChanged = false;
    let emailSent = false;
    let emailReason: string | undefined;
    let emailProvider: string | null = null;
    let accountCreated = false;
    let inviteSent = false;
    let linkedUserId = existing.userId;

    if (nextStatus && nextStatus !== existing.status) {
      statusChanged = true;
      updates.status = nextStatus;
      updates.reviewedBy = actor.name;
      updates.reviewedAt = now;
      if (nextStatus === 'rejected') {
        const reason =
          String(req.body?.rejectionReason ?? req.body?.reason ?? '').trim() ||
          existing.rejectionReason.trim();
        if (reason.length < 3) {
          res.status(400).json({ error: 'Please provide a rejection reason so it can be included in the email.' });
          return;
        }
        updates.rejectionReason = reason.slice(0, 600);
        updates.isVerified = false;
      } else if (nextStatus === 'suspended') {
        const reason = String(req.body?.reason ?? req.body?.rejectionReason ?? '').trim().slice(0, 600);
        if (reason.length >= 3) updates.rejectionReason = reason;
      } else if (nextStatus === 'approved') {
        updates.isVerified = true;
        updates.rejectionReason = '';
      } else if (nextStatus === 'pending') {
        updates.reviewedBy = '';
        updates.reviewedAt = null;
        updates.rejectionReason = '';
      }
    }
    if (typeof req.body?.isVerified === 'boolean') updates.isVerified = req.body.isVerified;
    if (typeof req.body?.commissionPercent === 'number' && req.body.commissionPercent >= 0 && req.body.commissionPercent <= 60) {
      updates.commissionPercent = Math.round(req.body.commissionPercent);
    }
    if (typeof req.body?.freeDeliveryMinOrder === 'number' && req.body.freeDeliveryMinOrder >= 0) {
      updates.freeDeliveryMinOrder = Math.round(req.body.freeDeliveryMinOrder);
    }
    if (typeof req.body?.adminNotes === 'string') {
      updates.adminNotes = req.body.adminNotes.trim().slice(0, 4000);
    }
    updates.updatedAt = now;

    let updated = existing;
    if (Object.keys(updates).length > 0) {
      const [row] = await db.update(vendors).set(updates).where(eq(vendors.id, id)).returning();
      updated = row;
    }

    if (statusChanged && nextStatus === 'approved') {
      const appBase = resolvePublicBaseUrl();
      const email = normalizeEmail(updated.email);
      let account: typeof users.$inferSelect | null = null;
      if (linkedUserId) {
        const [u] = await db.select().from(users).where(eq(users.id, linkedUserId)).limit(1);
        account = u ?? null;
      }
      if (!account) {
        const [byEmail] = await db
          .select()
          .from(users)
          .where(sql`lower(${users.email}) = ${email}`)
          .limit(1);
        account = byEmail ?? null;
      }

      if (account) {
        const [otherVendor] = await db
          .select({ id: vendors.id, shopName: vendors.shopName })
          .from(vendors)
          .where(and(eq(vendors.userId, account.id), sql`${vendors.id} <> ${updated.id}`))
          .limit(1);
        if (otherVendor) {
          // Roll back status change to prevent one account owning two shops.
          await db
            .update(vendors)
            .set({
              status: existing.status,
              reviewedBy: existing.reviewedBy,
              reviewedAt: existing.reviewedAt,
              isVerified: existing.isVerified,
              rejectionReason: existing.rejectionReason,
              updatedAt: existing.updatedAt,
            })
            .where(eq(vendors.id, id));
          res.status(409).json({
            error: `This email already owns another vendor shop (${otherVendor.shopName}). Resolve ownership before approving.`,
          });
          return;
        }
        linkedUserId = account.id;
        await db
          .update(vendors)
          .set({ userId: account.id, updatedAt: now })
          .where(eq(vendors.id, updated.id));
        updated = { ...updated, userId: account.id };
        if (account.role === 'customer') {
          await db
            .update(users)
            .set({
              role: 'vendor',
              permissions: { ...DEFAULT_VENDOR_PERMISSIONS },
              updatedAt: now,
            })
            .where(eq(users.id, account.id));
        }

        if (account.passwordHash) {
          const mailRes = await sendVendorApprovedEmail({
            to: account.email,
            recipientName: account.name,
            shopName: updated.shopName,
            loginUrl: `${appBase}/vendor`,
          });
          emailSent = mailRes.sent;
          emailReason = mailRes.reason;
          emailProvider = mailRes.provider ?? null;
        } else {
          // Google-only account (or account with no password): send a one-time set-password invite.
          const rawToken = await createVendorToken({
            userId: account.id,
            vendorId: updated.id,
            purpose: 'set_password',
            ttlMs: 48 * 3600_000,
          });
          const inviteUrl = `${appBase}/vendor-invite?token=${encodeURIComponent(rawToken)}`;
          if (account.firebaseUid) {
            const mailRes = await sendVendorApprovedEmail({
              to: account.email,
              recipientName: account.name,
              shopName: updated.shopName,
              loginUrl: `${appBase}/vendor`,
              isPasswordlessGoogle: true,
            });
            emailSent = mailRes.sent;
            emailReason = mailRes.reason;
            emailProvider = mailRes.provider ?? null;
          } else {
            const mailRes = await sendVendorApprovedInviteEmail({
              to: account.email,
              recipientName: account.name,
              shopName: updated.shopName,
              inviteUrl,
            });
            emailSent = mailRes.sent;
            emailReason = mailRes.reason;
            emailProvider = mailRes.provider ?? null;
            inviteSent = mailRes.sent;
          }
        }
      } else {
        // No account exists yet: create a passwordless vendor account and email a
        // one-time, hashed, 48-hour set-password invite link.
        const [createdUser] = await db
          .insert(users)
          .values({
            uid: `usr_${crypto.randomUUID()}`,
            email,
            name: updated.ownerName || updated.shopName,
            phone: updated.phone,
            role: 'vendor',
            permissions: { ...DEFAULT_VENDOR_PERMISSIONS },
            isDemo: false,
            passwordHash: '',
            updatedAt: now,
          })
          .returning();
        accountCreated = true;
        linkedUserId = createdUser.id;
        await db
          .update(vendors)
          .set({ userId: createdUser.id, updatedAt: now })
          .where(eq(vendors.id, updated.id));
        updated = { ...updated, userId: createdUser.id };

        const rawToken = await createVendorToken({
          userId: createdUser.id,
          vendorId: updated.id,
          purpose: 'set_password',
          ttlMs: 48 * 3600_000,
        });
        const inviteUrl = `${appBase}/vendor-invite?token=${encodeURIComponent(rawToken)}`;
        const mailRes = await sendVendorApprovedInviteEmail({
          to: createdUser.email,
          recipientName: createdUser.name,
          shopName: updated.shopName,
          inviteUrl,
        });
        emailSent = mailRes.sent;
        emailReason = mailRes.reason;
        emailProvider = mailRes.provider ?? null;
        inviteSent = mailRes.sent;
      }

      await writeVendorAudit(
        actor,
        'VENDOR_APPROVED',
        updated.id,
        `Approved vendor ${updated.shopName} (${updated.email}); ${accountCreated ? 'created vendor account and sent set-password invite' : inviteSent ? 'sent set-password invite' : 'notified existing account'}`,
        { vendorId: updated.id, linkedUserId, accountCreated, emailSent, emailReason: emailReason ?? null },
      );
    } else if (statusChanged && nextStatus === 'rejected') {
      const reason = updated.rejectionReason || String(req.body?.reason ?? '').trim();
      if (existing.userId) {
        const [account] = await db.select().from(users).where(eq(users.id, existing.userId)).limit(1);
        if (account && account.role === 'vendor') {
          await db
            .update(users)
            .set({ role: 'customer', permissions: { ...DEFAULT_CUSTOMER_PERMISSIONS }, updatedAt: now })
            .where(eq(users.id, account.id));
        }
      }
      const mailRes = await sendVendorRejectedEmail({
        to: updated.email,
        recipientName: updated.ownerName || updated.shopName,
        shopName: updated.shopName,
        reason,
        reapplyUrl: `${resolvePublicBaseUrl()}/become-vendor`,
      });
      emailSent = mailRes.sent;
      emailReason = mailRes.reason;
      emailProvider = mailRes.provider ?? null;
      await writeVendorAudit(
        actor,
        'VENDOR_REJECTED',
        updated.id,
        `Rejected vendor ${updated.shopName}: ${reason}`,
        { vendorId: updated.id, reason, emailSent },
      );
    } else if (statusChanged && nextStatus === 'suspended') {
      const reason = String(req.body?.reason ?? req.body?.rejectionReason ?? '').trim();
      const mailRes = await sendVendorSuspendedEmail({
        to: updated.email,
        recipientName: updated.ownerName || updated.shopName,
        shopName: updated.shopName,
        reason,
      });
      emailSent = mailRes.sent;
      emailReason = mailRes.reason;
      emailProvider = mailRes.provider ?? null;
      await writeVendorAudit(
        actor,
        'VENDOR_SUSPENDED',
        updated.id,
        `Suspended vendor ${updated.shopName}${reason ? `: ${reason}` : ''}`,
        { vendorId: updated.id, reason, emailSent },
      );
    } else {
      await writeVendorAudit(
        actor,
        'VENDOR_UPDATE',
        updated.id,
        `Updated vendor ${updated.shopName} (status: ${updated.status}, commission: ${updated.commissionPercent}%)`,
        {
          vendorId: updated.id,
          status: updated.status,
          commissionPercent: updated.commissionPercent,
          isVerified: updated.isVerified,
          adminNotesUpdated: typeof req.body?.adminNotes === 'string',
        },
      );
    }

    res.json({
      vendor: serializeVendor(updated),
      emailSent,
      emailReason: emailReason ?? null,
      emailProvider,
      accountCreated,
      inviteSent,
      message:
        nextStatus === 'approved'
          ? emailSent
            ? accountCreated || inviteSent
              ? 'Vendor approved. A one-time set-password invite email has been sent.'
              : 'Vendor approved. The vendor has been notified by email.'
            : 'Vendor approved, but the email could not be sent. Check email provider settings.'
          : nextStatus === 'rejected'
            ? 'Vendor application rejected.'
            : nextStatus === 'suspended'
              ? 'Vendor suspended.'
              : 'Vendor updated.',
    });
  } catch (error) {
    console.error('Admin vendor update failed:', error);
    res.status(500).json({ error: 'Failed to update vendor.' });
  }
});

app.post('/api/admin/vendors/:id/resend-email', requireRole(['admin']), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid vendor id.' });
      return;
    }
    const [vendor] = await db.select().from(vendors).where(eq(vendors.id, id)).limit(1);
    if (!vendor) {
      res.status(404).json({ error: 'Vendor not found.' });
      return;
    }
    if (vendor.status !== 'approved') {
      res.status(400).json({ error: 'Only approved vendors can receive an approval or invite email.' });
      return;
    }

    const actor = req.currentUser!;
    const now = new Date();
    const appBase = resolvePublicBaseUrl();
    const email = normalizeEmail(vendor.email);
    let account: typeof users.$inferSelect | null = null;
    if (vendor.userId) {
      const [byId] = await db.select().from(users).where(eq(users.id, vendor.userId)).limit(1);
      account = byId ?? null;
    }
    if (!account) {
      const [byEmail] = await db
        .select()
        .from(users)
        .where(sql`lower(${users.email}) = ${email}`)
        .limit(1);
      account = byEmail ?? null;
    }

    let accountCreated = false;
    if (!account) {
      const [createdUser] = await db
        .insert(users)
        .values({
          uid: `usr_${crypto.randomUUID()}`,
          email,
          name: vendor.ownerName || vendor.shopName,
          phone: vendor.phone,
          role: 'vendor',
          permissions: { ...DEFAULT_VENDOR_PERMISSIONS },
          isDemo: false,
          passwordHash: '',
          updatedAt: now,
        })
        .returning();
      account = createdUser;
      accountCreated = true;
      await db.update(vendors).set({ userId: createdUser.id, updatedAt: now }).where(eq(vendors.id, vendor.id));
    } else {
      if (vendor.userId !== account.id) {
        const [otherVendor] = await db
          .select({ id: vendors.id, shopName: vendors.shopName })
          .from(vendors)
          .where(and(eq(vendors.userId, account.id), sql`${vendors.id} <> ${vendor.id}`))
          .limit(1);
        if (otherVendor) {
          res.status(409).json({
            error: `This email already owns another vendor shop (${otherVendor.shopName}). Resolve ownership before resending.`,
          });
          return;
        }
        await db.update(vendors).set({ userId: account.id, updatedAt: now }).where(eq(vendors.id, vendor.id));
      }
      if (account.role === 'customer') {
        await db
          .update(users)
          .set({
            role: 'vendor',
            permissions: { ...DEFAULT_VENDOR_PERMISSIONS },
            updatedAt: now,
          })
          .where(eq(users.id, account.id));
      }
    }

    let mailRes: Awaited<ReturnType<typeof sendVendorApprovedEmail>>;
    let inviteSent = false;
    if (account.passwordHash) {
      mailRes = await sendVendorApprovedEmail({
        to: account.email,
        recipientName: account.name,
        shopName: vendor.shopName,
        loginUrl: `${appBase}/vendor`,
      });
    } else if (account.firebaseUid) {
      mailRes = await sendVendorApprovedEmail({
        to: account.email,
        recipientName: account.name,
        shopName: vendor.shopName,
        loginUrl: `${appBase}/vendor`,
        isPasswordlessGoogle: true,
      });
    } else {
      const rawToken = await createVendorToken({
        userId: account.id,
        vendorId: vendor.id,
        purpose: 'set_password',
        ttlMs: 48 * 3600_000,
      });
      const inviteUrl = `${appBase}/vendor-invite?token=${encodeURIComponent(rawToken)}`;
      mailRes = await sendVendorApprovedInviteEmail({
        to: account.email,
        recipientName: account.name,
        shopName: vendor.shopName,
        inviteUrl,
      });
      inviteSent = mailRes.sent;
    }

    await writeVendorAudit(
      actor,
      'VENDOR_EMAIL_RESENT',
      vendor.id,
      `Resent ${inviteSent ? 'set-password invite' : 'approval'} email to ${account.email} for ${vendor.shopName}`,
      {
        vendorId: vendor.id,
        linkedUserId: account.id,
        accountCreated,
        inviteSent,
        emailSent: mailRes.sent,
        emailReason: mailRes.reason ?? null,
      },
    );

    res.json({
      emailSent: mailRes.sent,
      emailReason: mailRes.reason ?? null,
      emailProvider: mailRes.provider ?? null,
      accountCreated,
      inviteSent,
      message: mailRes.sent
        ? inviteSent
          ? 'A fresh one-time set-password invite email has been sent.'
          : 'The approval email has been resent.'
        : mailRes.reason === 'email_not_configured'
          ? 'Email provider is not configured, so no email was sent.'
          : `Could not send email: ${mailRes.reason || 'unknown error'}`,
    });
  } catch (error) {
    console.error('Admin vendor resend email failed:', error);
    res.status(500).json({ error: 'Failed to resend vendor email.' });
  }
});

app.post('/api/admin/vendors/:id/payouts', requireRole(['admin']), async (req: AuthRequest, res) => {
  try {
    const vendorId = Number(req.params.id);
    const amount = Number(req.body?.amount);
    const method = (['bkash', 'nagad', 'bank'].includes(req.body?.method) ? req.body.method : 'bkash') as 'bkash' | 'nagad' | 'bank';
    const reference = String(req.body?.reference ?? '').trim() || `SET-${Date.now().toString().slice(-6)}`;
    const note = String(req.body?.note ?? '').trim();

    if (!Number.isFinite(amount) || amount <= 0) {
      res.status(400).json({ error: 'Enter a valid payout amount.' });
      return;
    }
    const [vendor] = await db.select().from(vendors).where(eq(vendors.id, vendorId)).limit(1);
    if (!vendor) {
      res.status(404).json({ error: 'Vendor not found.' });
      return;
    }
    const [created] = await db
      .insert(vendorPayouts)
      .values({
        vendorId,
        amount: Math.round(amount),
        method,
        reference,
        status: 'paid',
        note,
        paidAt: new Date(),
      })
      .returning();

    await logAudit(req.currentUser!, 'VENDOR_PAYOUT', 'vendor_payout', created.id, `Settled ৳${created.amount} to ${vendor.shopName} via ${method.toUpperCase()} (${reference})`);
    res.status(201).json({
      payout: {
        ...created,
        vendorShopName: vendor.shopName,
        createdAt: created.createdAt.toISOString(),
        paidAt: created.paidAt ? created.paidAt.toISOString() : null,
      },
    });
  } catch (error) {
    console.error('Vendor payout failed:', error);
    res.status(500).json({ error: 'Failed to record payout.' });
  }
});

app.patch('/api/admin/categories/:id/commission', requireRole(['admin']), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const raw = req.body?.commissionPercent;
    const commissionPercent = raw === null || raw === '' || raw === undefined ? null : Math.max(0, Math.min(60, Math.round(Number(raw))));
    const [updated] = await db.update(categories).set({ commissionPercent }).where(eq(categories.id, id)).returning();
    if (!updated) {
      res.status(404).json({ error: 'Category not found.' });
      return;
    }
    await logAudit(req.currentUser!, 'CATEGORY_COMMISSION', 'category', updated.slug, `Set commission for ${updated.nameEn} to ${commissionPercent ?? 'default'}%`);
    res.json({ category: updated });
  } catch (error) {
    console.error('Category commission update failed:', error);
    res.status(500).json({ error: 'Failed to update category commission.' });
  }
});

app.get('/api/admin/notifications', requireRole(['admin']), async (_req, res) => {
  try {
    const [logs, vendorRows] = await Promise.all([
      db.select().from(notificationLogs).orderBy(desc(notificationLogs.createdAt)).limit(100),
      db.select().from(vendors),
    ]);
    const vendorMap = new Map(vendorRows.map((v) => [v.id, v.shopName]));
    res.json({
      logs: logs.map((l) => ({
        ...l,
        vendorShopName: l.vendorId ? vendorMap.get(l.vendorId) ?? '' : 'DigiShop Official',
        createdAt: l.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    console.error('Notification logs fetch failed:', error);
    res.status(500).json({ error: 'Failed to load notification logs.' });
  }
});

app.get('/api/admin/settings/telegram', requireRole(['admin']), async (_req, res) => {
  try {
    const settings = await getTelegramSettings();
    res.json({ settings });
  } catch (error) {
    console.error('Telegram settings fetch failed:', error);
    res.status(500).json({ error: 'Failed to load Telegram settings.' });
  }
});

app.put('/api/admin/settings/telegram', requireRole(['admin']), async (req: AuthRequest, res) => {
  try {
    const next = {
      botToken: typeof req.body?.botToken === 'string' ? req.body.botToken.trim() : '',
      webhookEnabled: Boolean(req.body?.webhookEnabled),
      defaultCommissionPercent: Math.max(0, Math.min(60, Math.round(Number(req.body?.defaultCommissionPercent ?? 10)))),
    };
    await db
      .insert(siteSettings)
      .values({ key: 'telegram_settings', valueJson: next, updatedAt: new Date() })
      .onConflictDoUpdate({ target: siteSettings.key, set: { valueJson: next, updatedAt: new Date() } });

    await logAudit(req.currentUser!, 'TELEGRAM_SETTINGS', 'settings', 'telegram', `Updated Telegram settings (webhookEnabled=${next.webhookEnabled}, defaultCommission=${next.defaultCommissionPercent}%)`);
    res.json({ settings: next });
  } catch (error) {
    console.error('Telegram settings update failed:', error);
    res.status(500).json({ error: 'Failed to save Telegram settings.' });
  }
});

// -------------------- ADMIN & MODERATOR: RETURN / REFUND REQUESTS --------------------

app.get('/api/admin/returns', requireRole(['admin', 'moderator']), async (_req, res) => {
  try {
    const [rows, ordRows, subRows, vendorRows] = await Promise.all([
      db.select().from(returnRequests).orderBy(desc(returnRequests.createdAt)),
      db.select({ id: orders.id, orderCode: orders.orderCode }).from(orders),
      db.select({ id: vendorSubOrders.id, subOrderCode: vendorSubOrders.subOrderCode }).from(vendorSubOrders),
      db.select({ id: vendors.id, shopName: vendors.shopName }).from(vendors),
    ]);
    const ordMap = new Map(ordRows.map((o) => [o.id, o.orderCode]));
    const subMap = new Map(subRows.map((s) => [s.id, s.subOrderCode]));
    const vMap = new Map(vendorRows.map((v) => [v.id, v.shopName]));
    res.json({
      returns: rows.map((r) => ({
        ...r,
        orderCode: ordMap.get(r.orderId) ?? '',
        subOrderCode: r.subOrderId ? subMap.get(r.subOrderId) ?? '' : '',
        vendorShopName: r.vendorId ? vMap.get(r.vendorId) ?? '' : '',
        createdAt: r.createdAt.toISOString(),
        resolvedAt: r.resolvedAt ? r.resolvedAt.toISOString() : null,
      })),
    });
  } catch (error) {
    console.error('Admin returns fetch failed:', error);
    res.status(500).json({ error: 'Failed to load return requests.' });
  }
});

app.patch('/api/admin/returns/:id', requireRole(['admin', 'moderator']), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const status = String(req.body?.status ?? '') as ReturnStatus;
    const adminNote = String(req.body?.adminNote ?? '').trim();
    if (!['approved', 'rejected'].includes(status)) {
      res.status(400).json({ error: 'Status must be approved or rejected.' });
      return;
    }
    const [updated] = await db
      .update(returnRequests)
      .set({
        status,
        adminNote,
        resolvedBy: req.currentUser!.name,
        resolvedAt: new Date(),
      })
      .where(eq(returnRequests.id, id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Return request not found.' });
      return;
    }
    await logAudit(
      req.currentUser!,
      `RETURN_${status.toUpperCase()}`,
      'return_request',
      updated.id,
      `${status} return #${updated.id} (৳${updated.refundAmount})`,
    );
    res.json({
      returnRequest: {
        ...updated,
        createdAt: updated.createdAt.toISOString(),
        resolvedAt: updated.resolvedAt ? updated.resolvedAt.toISOString() : null,
      },
    });
  } catch (error) {
    console.error('Admin return resolve failed:', error);
    res.status(500).json({ error: 'Failed to resolve return request.' });
  }
});

// -------------------- ADMIN: SPONSORED PLACEMENTS / BOOST SLOTS CMS --------------------

app.get('/api/admin/boosts', requireRole(['admin']), async (_req, res) => {
  try {
    await syncSponsoredSlotStatuses();
    const [rows, vendorRows, prodRows, catRows, pricing] = await Promise.all([
      db.select().from(sponsoredSlots).orderBy(asc(sponsoredSlots.status), desc(sponsoredSlots.createdAt)),
      db.select().from(vendors),
      db.select().from(products),
      db.select().from(categories),
      getBoostPricing(),
    ]);
    const vMap = new Map(vendorRows.map((v) => [v.id, v]));
    const pMap = new Map(prodRows.map((p) => [p.id, p]));
    const cMap = new Map(catRows.map((c) => [c.id, c]));
    res.json({
      pricing,
      boosts: rows.map((s) => ({
        ...s,
        vendorShopName: vMap.get(s.vendorId)?.shopName ?? '',
        vendorSlug: vMap.get(s.vendorId)?.slug ?? '',
        productNameEn: pMap.get(s.productId)?.nameEn ?? '',
        productSlug: pMap.get(s.productId)?.slug ?? '',
        productImage: pMap.get(s.productId)?.primaryImage ?? null,
        productRegularPrice: pMap.get(s.productId)?.regularPrice ?? 0,
        productSalePrice: pMap.get(s.productId)?.salePrice ?? null,
        productStockQty: pMap.get(s.productId)?.stockQty ?? 0,
        categoryNameEn: s.categoryId ? cMap.get(s.categoryId)?.nameEn ?? '' : '',
        startDate: s.startDate ? s.startDate.toISOString() : null,
        endDate: s.endDate ? s.endDate.toISOString() : null,
        createdAt: s.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    console.error('Admin boosts fetch failed:', error);
    res.status(500).json({ error: 'Failed to load sponsored placements.' });
  }
});

app.patch('/api/admin/boosts/:id', requireRole(['admin']), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const action = String(req.body?.status ?? '') as BoostStatus;
    const adminNote = String(req.body?.adminNote ?? '').trim();
    if (!['active', 'rejected', 'expired'].includes(action)) {
      res.status(400).json({ error: 'Invalid boost status.' });
      return;
    }
    const [existing] = await db.select().from(sponsoredSlots).where(eq(sponsoredSlots.id, id)).limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Boost request not found.' });
      return;
    }
    const updates: Partial<typeof sponsoredSlots.$inferInsert> = {
      status: action,
      adminNote,
    };
    if (action === 'active') {
      const start = req.body?.startDate ? new Date(req.body.startDate) : new Date();
      const end = new Date(start.getTime() + existing.durationDays * 86400_000);
      updates.startDate = start;
      updates.endDate = end;
    }
    const [updated] = await db.update(sponsoredSlots).set(updates).where(eq(sponsoredSlots.id, id)).returning();
    await logAudit(req.currentUser!, `BOOST_${action.toUpperCase()}`, 'sponsored_slot', updated.id, `Set boost #${updated.id} (${updated.zone}) to ${action}`);
    res.json({
      boost: {
        ...updated,
        startDate: updated.startDate ? updated.startDate.toISOString() : null,
        endDate: updated.endDate ? updated.endDate.toISOString() : null,
        createdAt: updated.createdAt.toISOString(),
      },
    });
  } catch (error) {
    console.error('Admin boost update failed:', error);
    res.status(500).json({ error: 'Failed to update boost request.' });
  }
});

app.put('/api/admin/settings/boost-pricing', requireRole(['admin']), async (req: AuthRequest, res) => {
  try {
    const incoming = req.body?.pricing ?? {};
    const num = (val: unknown, fallback: number) => {
      const n = Math.round(Number(val));
      return Number.isFinite(n) && n >= 0 ? n : fallback;
    };
    const next = {
      hero_banner: {
        '3': num(incoming?.hero_banner?.['3'], DEFAULT_BOOST_PRICING.hero_banner['3']),
        '7': num(incoming?.hero_banner?.['7'], DEFAULT_BOOST_PRICING.hero_banner['7']),
        '30': num(incoming?.hero_banner?.['30'], DEFAULT_BOOST_PRICING.hero_banner['30']),
      },
      flash_sale: {
        '3': num(incoming?.flash_sale?.['3'], DEFAULT_BOOST_PRICING.flash_sale['3']),
        '7': num(incoming?.flash_sale?.['7'], DEFAULT_BOOST_PRICING.flash_sale['7']),
        '30': num(incoming?.flash_sale?.['30'], DEFAULT_BOOST_PRICING.flash_sale['30']),
      },
      featured_product: {
        '3': num(incoming?.featured_product?.['3'], DEFAULT_BOOST_PRICING.featured_product['3']),
        '7': num(incoming?.featured_product?.['7'], DEFAULT_BOOST_PRICING.featured_product['7']),
        '30': num(incoming?.featured_product?.['30'], DEFAULT_BOOST_PRICING.featured_product['30']),
      },
      category_spotlight: {
        '3': num(incoming?.category_spotlight?.['3'], DEFAULT_BOOST_PRICING.category_spotlight['3']),
        '7': num(incoming?.category_spotlight?.['7'], DEFAULT_BOOST_PRICING.category_spotlight['7']),
        '30': num(incoming?.category_spotlight?.['30'], DEFAULT_BOOST_PRICING.category_spotlight['30']),
      },
    };
    await db
      .insert(siteSettings)
      .values({ key: 'boost_pricing', valueJson: next, updatedAt: new Date() })
      .onConflictDoUpdate({ target: siteSettings.key, set: { valueJson: next, updatedAt: new Date() } });
    await logAudit(req.currentUser!, 'BOOST_PRICING_UPDATE', 'settings', 'boost_pricing', 'Updated sponsored slot flat-rate pricing');
    res.json({ pricing: next });
  } catch (error) {
    console.error('Boost pricing update failed:', error);
    res.status(500).json({ error: 'Failed to update boost pricing.' });
  }
});

// -------------------- DYNAMIC SEO: SITEMAP.XML & ROBOTS.TXT --------------------

function xmlEscape(val: string): string {
  return val
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function resolveCanonicalBase(req: express.Request): string {
  const configured = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (configured) return configured;
  const protoHeader = (req.headers['x-forwarded-proto'] as string | undefined)?.split(',')[0]?.trim();
  const proto = protoHeader || req.protocol || 'https';
  const host = (req.headers['x-forwarded-host'] as string | undefined)?.split(',')[0]?.trim() || req.get('host') || 'localhost:3000';
  return `${proto}://${host}`;
}

app.get('/robots.txt', (req, res) => {
  const baseUrl = resolveCanonicalBase(req);
  const body = [
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin',
    'Disallow: /vendor',
    'Disallow: /moderator',
    'Disallow: /dashboard',
    'Disallow: /checkout',
    'Disallow: /cart',
    'Disallow: /api/',
    '',
    `Sitemap: ${baseUrl}/sitemap.xml`,
    '',
  ].join('\n');
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.send(body);
});

app.get('/sitemap.xml', async (req, res) => {
  try {
    const baseUrl = resolveCanonicalBase(req);
    const [catRows, brandRows, vendorRows, productRows] = await Promise.all([
      db.select().from(categories).where(eq(categories.isActive, true)).orderBy(asc(categories.sortOrder)),
      db.select().from(brands).orderBy(asc(brands.name)),
      db.select().from(vendors).where(eq(vendors.status, 'approved')).orderBy(asc(vendors.shopName)),
      db
        .select()
        .from(products)
        .where(
          and(
            eq(products.isActive, true),
            eq(products.approvalStatus, 'published'),
            eq(products.isDeleted, false),
          ),
        )
        .orderBy(desc(products.updatedAt)),
    ]);

    const todayIso = new Date().toISOString().slice(0, 10);
    const urls: Array<{ loc: string; lastmod: string; changefreq: string; priority: string }> = [
      { loc: `${baseUrl}/`, lastmod: todayIso, changefreq: 'daily', priority: '1.0' },
      { loc: `${baseUrl}/catalog`, lastmod: todayIso, changefreq: 'daily', priority: '0.9' },
      { loc: `${baseUrl}/sellers`, lastmod: todayIso, changefreq: 'weekly', priority: '0.8' },
      { loc: `${baseUrl}/become-vendor`, lastmod: todayIso, changefreq: 'monthly', priority: '0.6' },
      { loc: `${baseUrl}/about`, lastmod: todayIso, changefreq: 'monthly', priority: '0.5' },
      { loc: `${baseUrl}/contact`, lastmod: todayIso, changefreq: 'monthly', priority: '0.5' },
      { loc: `${baseUrl}/faq`, lastmod: todayIso, changefreq: 'weekly', priority: '0.7' },
      { loc: `${baseUrl}/warranty`, lastmod: todayIso, changefreq: 'monthly', priority: '0.6' },
      { loc: `${baseUrl}/policies/terms`, lastmod: todayIso, changefreq: 'yearly', priority: '0.4' },
      { loc: `${baseUrl}/policies/privacy`, lastmod: todayIso, changefreq: 'yearly', priority: '0.4' },
      { loc: `${baseUrl}/policies/refund`, lastmod: todayIso, changefreq: 'yearly', priority: '0.4' },
      { loc: `${baseUrl}/policies/delivery`, lastmod: todayIso, changefreq: 'yearly', priority: '0.4' },
      { loc: `${baseUrl}/policies/warranty`, lastmod: todayIso, changefreq: 'yearly', priority: '0.4' },
      { loc: `${baseUrl}/policies/cancellation`, lastmod: todayIso, changefreq: 'yearly', priority: '0.3' },
      { loc: `${baseUrl}/policies/exchange`, lastmod: todayIso, changefreq: 'yearly', priority: '0.3' },
      { loc: `${baseUrl}/policies/emi`, lastmod: todayIso, changefreq: 'yearly', priority: '0.3' },
      { loc: `${baseUrl}/policies/pre-order`, lastmod: todayIso, changefreq: 'yearly', priority: '0.3' },
    ];

    const parentMap = new Map(catRows.filter((c) => c.parentId === null).map((c) => [c.id, c]));
    for (const c of catRows) {
      if (c.parentId === null) {
        urls.push({
          loc: `${baseUrl}/category/${encodeURIComponent(c.slug)}`,
          lastmod: todayIso,
          changefreq: 'daily',
          priority: '0.8',
        });
      } else {
        const parent = parentMap.get(c.parentId);
        const pathUrl = parent
          ? `/category/${encodeURIComponent(parent.slug)}/${encodeURIComponent(c.slug)}`
          : `/category/${encodeURIComponent(c.slug)}`;
        urls.push({ loc: `${baseUrl}${pathUrl}`, lastmod: todayIso, changefreq: 'daily', priority: '0.75' });
      }
    }

    for (const b of brandRows) {
      urls.push({
        loc: `${baseUrl}/brand/${encodeURIComponent(b.slug)}`,
        lastmod: todayIso,
        changefreq: 'weekly',
        priority: '0.7',
      });
    }

    for (const v of vendorRows) {
      urls.push({
        loc: `${baseUrl}/seller/${encodeURIComponent(v.slug)}`,
        lastmod: todayIso,
        changefreq: 'weekly',
        priority: '0.75',
      });
    }

    for (const p of productRows) {
      const lm = p.updatedAt ? new Date(p.updatedAt).toISOString().slice(0, 10) : todayIso;
      urls.push({
        loc: `${baseUrl}/product/${encodeURIComponent(p.slug)}`,
        lastmod: lm,
        changefreq: 'daily',
        priority: '0.9',
      });
    }

    const xml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      ...urls.map(
        (u) =>
          `  <url>\n    <loc>${xmlEscape(u.loc)}</loc>\n    <lastmod>${u.lastmod}</lastmod>\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`,
      ),
      '</urlset>',
    ].join('\n');

    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=1800');
    res.send(xml);
  } catch (error) {
    console.error('Sitemap generation failed:', error);
    res.status(500).type('text/plain').send('Failed to generate sitemap');
  }
});

// Mount Production-Readiness Router (compliance, integrations, webhooks, stock history, abandoned carts, 2FA/security, health, backups)
registerReadinessRoutes(app);

// Ensure Service Worker and Web App Manifest serve with optimal PWA headers
app.get('/sw.js', (_req, res, next) => {
  const swPath = path.resolve(__dirname, 'public', 'sw.js');
  if (fs.existsSync(swPath)) {
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Service-Worker-Allowed', '/');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.sendFile(swPath);
    return;
  }
  next();
});

app.get('/manifest.json', (_req, res, next) => {
  const mPath = path.resolve(__dirname, 'public', 'manifest.json');
  if (fs.existsSync(mPath)) {
    res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.sendFile(mPath);
    return;
  }
  next();
});

// Serve generated campaign & product image assets in both dev and production
const assetImagesDir = path.resolve(__dirname, 'src', 'assets', 'images');
if (fs.existsSync(assetImagesDir)) {
  app.use('/src/assets/images', express.static(assetImagesDir, { maxAge: '7d' }));
}

// -------------------- VITE / STATIC SERVING --------------------

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  const port = Number(process.env.PORT ?? 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`DigiShop server running on http://0.0.0.0:${port}`);
  });
}

export default app;
export { app };

if (!process.env.VERCEL) {
  startServer().catch((err) => {
    console.error('Server boot error:', err);
    process.exit(1);
  });
}
