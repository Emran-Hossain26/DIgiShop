import crypto from 'node:crypto';
import type { Express, Request, Response } from 'express';
import { and, desc, eq, gte, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  abandonedCarts,
  auditLogs,
  authSessions,
  brands,
  categories,
  cmsBanners,
  coupons,
  loginAttempts,
  notificationLogs,
  orderItems,
  orders,
  orderTimeline,
  paymentTransactions,
  productQuestions,
  productReviews,
  products,
  productVariants,
  returnRequests,
  siteSettings,
  sponsoredSlots,
  stockHistory,
  systemSettings,
  users,
  vendorPayouts,
  vendors,
  vendorSubOrders,
  type CodSettlementStatus,
  type DeliveryArea,
  type OrderStatus,
  type PaymentMethod,
  type RtoStatus,
  type StockChangeType,
  type SubOrderStatus,
} from '../db/schema.ts';
import {
  requireAuth,
  requirePermission,
  requireRole,
  optionalAuth,
  type AuthRequest,
} from '../middleware/auth.ts';
import type {
  IntegrationsSettingsDTO,
  MarketingSettingsDTO,
  PolicyTemplatesDTO,
  SecuritySettingsDTO,
  SystemOpsSettingsDTO,
} from '../shared/types.ts';
import {
  DEFAULT_INTEGRATIONS_CONFIG,
  DEFAULT_MARKETING_SETTINGS,
  DEFAULT_POLICY_TEMPLATES,
  DEFAULT_SECURITY_SETTINGS,
  DEFAULT_SYSTEM_OPS_SETTINGS,
  buildCourierConsignmentResult,
  buildOtpauthUri,
  generateTotpSecret,
  hashPassword,
  maskSecretValue,
  recordOrderTimelineEntry,
  recordStockHistoryEntry,
  sanitizeText,
  validatePasswordStrength,
  verifyPassword,
  verifyTotpCode,
  type RawIntegrationsConfig,
} from './readiness.ts';

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

async function getSystemSetting<T extends Record<string, unknown>>(
  key: string,
  defaults: T,
): Promise<T> {
  const rows = await db.select().from(systemSettings).where(eq(systemSettings.key, key)).limit(1);
  return { ...defaults, ...(rows[0]?.valueJson ?? {}) } as T;
}

async function upsertSystemSetting(
  key: string,
  category: string,
  valueJson: Record<string, unknown>,
  updatedBy: string,
  isSecret = false,
) {
  await db
    .insert(systemSettings)
    .values({ key, category, valueJson, isSecret, updatedBy, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: systemSettings.key,
      set: { category, valueJson, isSecret, updatedBy, updatedAt: new Date() },
    });
}

export async function loadIntegrationsRaw(): Promise<RawIntegrationsConfig> {
  const rows = await db
    .select()
    .from(systemSettings)
    .where(eq(systemSettings.key, 'integrations_config'))
    .limit(1);
  const stored = (rows[0]?.valueJson ?? {}) as Partial<RawIntegrationsConfig>;
  return {
    payments: {
      sslcommerz: { ...DEFAULT_INTEGRATIONS_CONFIG.payments.sslcommerz, ...(stored.payments?.sslcommerz ?? {}) },
      shurjopay: { ...DEFAULT_INTEGRATIONS_CONFIG.payments.shurjopay, ...(stored.payments?.shurjopay ?? {}) },
      aamarpay: { ...DEFAULT_INTEGRATIONS_CONFIG.payments.aamarpay, ...(stored.payments?.aamarpay ?? {}) },
    },
    couriers: {
      steadfast: { ...DEFAULT_INTEGRATIONS_CONFIG.couriers.steadfast, ...(stored.couriers?.steadfast ?? {}) },
      pathao: { ...DEFAULT_INTEGRATIONS_CONFIG.couriers.pathao, ...(stored.couriers?.pathao ?? {}) },
      redx: { ...DEFAULT_INTEGRATIONS_CONFIG.couriers.redx, ...(stored.couriers?.redx ?? {}) },
    },
  };
}

function maskIntegrations(raw: RawIntegrationsConfig): IntegrationsSettingsDTO {
  return {
    payments: {
      sslcommerz: {
        enabled: raw.payments.sslcommerz.enabled,
        mode: raw.payments.sslcommerz.mode,
        storeId: raw.payments.sslcommerz.storeId,
        storePasswordMasked: maskSecretValue(raw.payments.sslcommerz.storePassword),
      },
      shurjopay: {
        enabled: raw.payments.shurjopay.enabled,
        mode: raw.payments.shurjopay.mode,
        username: raw.payments.shurjopay.username,
        passwordMasked: maskSecretValue(raw.payments.shurjopay.password),
        prefix: raw.payments.shurjopay.prefix,
      },
      aamarpay: {
        enabled: raw.payments.aamarpay.enabled,
        mode: raw.payments.aamarpay.mode,
        storeId: raw.payments.aamarpay.storeId,
        signatureKeyMasked: maskSecretValue(raw.payments.aamarpay.signatureKey),
      },
    },
    couriers: {
      steadfast: {
        enabled: raw.couriers.steadfast.enabled,
        mode: raw.couriers.steadfast.mode,
        apiKeyMasked: maskSecretValue(raw.couriers.steadfast.apiKey),
        secretKeyMasked: maskSecretValue(raw.couriers.steadfast.secretKey),
        insideDhakaCharge: raw.couriers.steadfast.insideDhakaCharge,
        outsideDhakaCharge: raw.couriers.steadfast.outsideDhakaCharge,
      },
      pathao: {
        enabled: raw.couriers.pathao.enabled,
        mode: raw.couriers.pathao.mode,
        clientId: raw.couriers.pathao.clientId,
        clientSecretMasked: maskSecretValue(raw.couriers.pathao.clientSecret),
        storeId: raw.couriers.pathao.storeId,
        insideDhakaCharge: raw.couriers.pathao.insideDhakaCharge,
        outsideDhakaCharge: raw.couriers.pathao.outsideDhakaCharge,
      },
      redx: {
        enabled: raw.couriers.redx.enabled,
        mode: raw.couriers.redx.mode,
        accessTokenMasked: maskSecretValue(raw.couriers.redx.accessToken),
        insideDhakaCharge: raw.couriers.redx.insideDhakaCharge,
        outsideDhakaCharge: raw.couriers.redx.outsideDhakaCharge,
      },
    },
  };
}

export async function loadPublicReadinessOverlay() {
  const [marketing, security, policies, compliance] = await Promise.all([
    getSystemSetting('marketing_settings', DEFAULT_MARKETING_SETTINGS as unknown as Record<string, unknown>),
    getSystemSetting('security_settings', DEFAULT_SECURITY_SETTINGS as unknown as Record<string, unknown>),
    getSystemSetting('policy_templates', DEFAULT_POLICY_TEMPLATES as unknown as Record<string, unknown>),
    getSystemSetting('compliance_settings', {
      dbidNumber: '',
      tradeLicenseRef: '',
      tinRef: '',
      officialHotline: '+880 9611-223344',
      supportHoursEn: 'Sat–Thu, 9:00 AM – 10:00 PM',
      supportHoursBn: 'শনি–বৃহস্পতি, সকাল ৯:০০ – রাত ১০:০০',
      allowGuestCheckout: true,
    } as Record<string, unknown>),
  ]);

  return {
    dbidNumber: String(compliance.dbidNumber ?? ''),
    tradeLicenseRef: String(compliance.tradeLicenseRef ?? ''),
    tinRef: String(compliance.tinRef ?? ''),
    officialHotline: String(compliance.officialHotline ?? ''),
    supportHoursEn: String(compliance.supportHoursEn ?? ''),
    supportHoursBn: String(compliance.supportHoursBn ?? ''),
    allowGuestCheckout: compliance.allowGuestCheckout !== false,
    duplicateOrderCooldownMin: Number(security.duplicateOrderCooldownMin ?? 3),
    ga4MeasurementId: String(marketing.ga4MeasurementId ?? ''),
    gtmContainerId: String(marketing.gtmContainerId ?? ''),
    metaPixelId: String(marketing.metaPixelId ?? ''),
    policies: policies as unknown as PolicyTemplatesDTO,
  };
}

async function writeAudit(
  req: AuthRequest,
  action: string,
  entityType: string,
  entityId: string | number,
  summary: string,
  diffJson: Record<string, unknown> = {},
) {
  try {
    await db.insert(auditLogs).values({
      actorUserId: req.currentUser?.id ?? null,
      actorName: req.currentUser?.name ?? 'System',
      actorRole: req.currentUser?.role ?? 'system',
      action,
      entityType,
      entityId: String(entityId),
      summary: sanitizeText(summary, 500),
      diffJson,
    });
  } catch (err) {
    console.error('writeAudit failed:', err);
  }
}

function getClientIp(req: Request): string {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) return xff.split(',')[0]!.trim().slice(0, 64);
  return (req.socket.remoteAddress || '').slice(0, 64);
}

// Simple in-memory IP rate limiter for login attempts (backup to DB lockout)
const loginRateWindow = new Map<string, { count: number; resetAt: number }>();

function checkIpRateLimit(ip: string, maxAttempts = 20, windowMs = 15 * 60 * 1000): boolean {
  const now = Date.now();
  const entry = loginRateWindow.get(ip);
  if (!entry || entry.resetAt < now) {
    loginRateWindow.set(ip, { count: 1, resetAt: now + windowMs });
    return true;
  }
  entry.count += 1;
  return entry.count <= maxAttempts;
}

function escapeCsvCell(val: unknown): string {
  const str = String(val ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function escapeSqlValue(val: unknown): string {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'number' || typeof val === 'bigint') return Number.isFinite(Number(val)) ? String(val) : 'NULL';
  if (typeof val === 'boolean') return val ? 'TRUE' : 'FALSE';
  if (val instanceof Date) return `'${val.toISOString()}'`;
  if (typeof val === 'object') return `'${JSON.stringify(val).replace(/'/g, "''")}'::jsonb`;
  return `'${String(val).replace(/'/g, "''")}'`;
}

export function registerReadinessRoutes(app: Express) {
  // ---------------- 1. COMPLIANCE & POLICIES ----------------
  app.get('/api/policies', async (_req, res) => {
    try {
      const overlay = await loadPublicReadinessOverlay();
      res.json(overlay);
    } catch (err) {
      console.error('GET /api/policies error:', err);
      res.status(500).json({ error: 'Failed to load policies.' });
    }
  });

  app.get('/api/admin/settings/compliance', requireRole(['admin']), async (_req, res) => {
    try {
      const overlay = await loadPublicReadinessOverlay();
      res.json({ compliance: overlay });
    } catch {
      res.status(500).json({ error: 'Failed to load compliance settings.' });
    }
  });

  app.put('/api/admin/settings/compliance', requireRole(['admin']), async (req: AuthRequest, res) => {
    try {
      const schema = z.object({
        dbidNumber: z.string().max(100).optional(),
        tradeLicenseRef: z.string().max(120).optional(),
        tinRef: z.string().max(100).optional(),
        officialHotline: z.string().max(60).optional(),
        supportHoursEn: z.string().max(160).optional(),
        supportHoursBn: z.string().max(160).optional(),
        allowGuestCheckout: z.boolean().optional(),
        policies: z
          .object({
            termsEn: z.string().max(8000),
            termsBn: z.string().max(8000),
            deliveryEn: z.string().max(8000),
            deliveryBn: z.string().max(8000),
            returnRefundEn: z.string().max(8000),
            returnRefundBn: z.string().max(8000),
            afterSalesEn: z.string().max(8000),
            afterSalesBn: z.string().max(8000),
          })
          .optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid compliance settings payload.' });
        return;
      }
      const d = parsed.data;
      const actor = req.currentUser?.name ?? 'Admin';
      const existing = await getSystemSetting('compliance_settings', {
        dbidNumber: '',
        tradeLicenseRef: '',
        tinRef: '',
        officialHotline: '+880 9611-223344',
        supportHoursEn: 'Sat–Thu, 9:00 AM – 10:00 PM',
        supportHoursBn: 'শনি–বৃহস্পতি, সকাল ৯:০০ – রাত ১০:০০',
        allowGuestCheckout: true,
      } as Record<string, unknown>);

      await upsertSystemSetting(
        'compliance_settings',
        'compliance',
        {
          dbidNumber: sanitizeText(d.dbidNumber ?? existing.dbidNumber, 100),
          tradeLicenseRef: sanitizeText(d.tradeLicenseRef ?? existing.tradeLicenseRef, 120),
          tinRef: sanitizeText(d.tinRef ?? existing.tinRef, 100),
          officialHotline: sanitizeText(d.officialHotline ?? existing.officialHotline, 60),
          supportHoursEn: sanitizeText(d.supportHoursEn ?? existing.supportHoursEn, 160),
          supportHoursBn: sanitizeText(d.supportHoursBn ?? existing.supportHoursBn, 160),
          allowGuestCheckout: d.allowGuestCheckout ?? existing.allowGuestCheckout ?? true,
        },
        actor,
      );

      if (d.policies) {
        await upsertSystemSetting(
          'policy_templates',
          'compliance',
          {
            termsEn: sanitizeText(d.policies.termsEn, 8000),
            termsBn: sanitizeText(d.policies.termsBn, 8000),
            deliveryEn: sanitizeText(d.policies.deliveryEn, 8000),
            deliveryBn: sanitizeText(d.policies.deliveryBn, 8000),
            returnRefundEn: sanitizeText(d.policies.returnRefundEn, 8000),
            returnRefundBn: sanitizeText(d.policies.returnRefundBn, 8000),
            afterSalesEn: sanitizeText(d.policies.afterSalesEn, 8000),
            afterSalesBn: sanitizeText(d.policies.afterSalesBn, 8000),
          },
          actor,
        );
      }

      await writeAudit(req, 'COMPLIANCE_UPDATED', 'settings', 'compliance_settings', 'Updated BD DBID, policy templates, and guest checkout settings');
      const overlay = await loadPublicReadinessOverlay();
      res.json({ compliance: overlay });
    } catch (err) {
      console.error('PUT /api/admin/settings/compliance error:', err);
      res.status(500).json({ error: 'Failed to save compliance settings.' });
    }
  });

  // ---------------- 2. ABANDONED CARTS ----------------
  app.post('/api/cart/heartbeat', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const schema = z.object({
        sessionKey: z.string().min(6).max(120),
        customerName: z.string().max(120).optional(),
        customerPhone: z.string().max(30).optional(),
        customerEmail: z.string().max(160).optional(),
        district: z.string().max(60).optional(),
        items: z
          .array(
            z.object({
              productId: z.number().int().positive(),
              nameEn: z.string().max(240),
              sku: z.string().max(80),
              quantity: z.number().int().positive(),
              unitPrice: z.number().int().nonnegative(),
              variantLabel: z.string().max(120).optional(),
            }),
          )
          .max(50),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success || parsed.data.items.length === 0) {
        res.status(400).json({ error: 'Invalid cart heartbeat.' });
        return;
      }
      const d = parsed.data;
      const subtotal = d.items.reduce((sum, it) => sum + it.unitPrice * it.quantity, 0);
      await db
        .insert(abandonedCarts)
        .values({
          sessionKey: sanitizeText(d.sessionKey, 120),
          userId: req.currentUser?.id ?? null,
          customerName: sanitizeText(d.customerName ?? req.currentUser?.name ?? '', 120),
          customerPhone: sanitizeText(d.customerPhone ?? req.currentUser?.phone ?? '', 30),
          customerEmail: sanitizeText(d.customerEmail ?? req.currentUser?.email ?? '', 160),
          district: sanitizeText(d.district ?? 'Dhaka', 60),
          itemsJson: d.items.map((it) => ({
            ...it,
            nameEn: sanitizeText(it.nameEn, 240),
            sku: sanitizeText(it.sku, 80),
            variantLabel: it.variantLabel ? sanitizeText(it.variantLabel, 120) : undefined,
          })),
          subtotal,
          status: 'abandoned',
          lastSeenAt: new Date(),
        })
        .onConflictDoUpdate({
          target: abandonedCarts.sessionKey,
          set: {
            userId: req.currentUser?.id ?? null,
            customerName: sanitizeText(d.customerName ?? req.currentUser?.name ?? '', 120),
            customerPhone: sanitizeText(d.customerPhone ?? req.currentUser?.phone ?? '', 30),
            customerEmail: sanitizeText(d.customerEmail ?? req.currentUser?.email ?? '', 160),
            district: sanitizeText(d.district ?? 'Dhaka', 60),
            itemsJson: d.items,
            subtotal,
            lastSeenAt: new Date(),
          },
        });
      res.json({ ok: true });
    } catch (err) {
      console.error('Cart heartbeat error:', err);
      res.status(500).json({ error: 'Failed to save cart snapshot.' });
    }
  });

  app.get('/api/admin/abandoned-carts', requireRole(['admin', 'moderator']), async (_req, res) => {
    try {
      const rows = await db.select().from(abandonedCarts).orderBy(desc(abandonedCarts.lastSeenAt)).limit(200);
      res.json({
        carts: rows.map((r) => ({
          ...r,
          lastSeenAt: r.lastSeenAt.toISOString(),
          createdAt: r.createdAt.toISOString(),
        })),
      });
    } catch {
      res.status(500).json({ error: 'Failed to load abandoned carts.' });
    }
  });

  app.patch('/api/admin/abandoned-carts/:id', requireRole(['admin', 'moderator']), async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const status = z.enum(['abandoned', 'contacted', 'recovered']).safeParse(req.body?.status);
      if (!Number.isInteger(id) || !status.success) {
        res.status(400).json({ error: 'Invalid status update.' });
        return;
      }
      await db.update(abandonedCarts).set({ status: status.data }).where(eq(abandonedCarts.id, id));
      await writeAudit(req, 'ABANDONED_CART_UPDATED', 'abandoned_cart', id, `Marked abandoned cart #${id} as ${status.data}`);
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Failed to update cart status.' });
    }
  });

  // ---------------- 3. ADVANCED ORDER MANAGEMENT ----------------
  app.post('/api/admin/orders/bulk-status', requirePermission('canManageOrders'), async (req: AuthRequest, res) => {
    try {
      const schema = z.object({
        orderIds: z.array(z.number().int().positive()).min(1).max(100),
        status: z.enum(['pending', 'confirmed', 'shipped', 'delivered', 'cancelled']),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Select orders and a valid target status.' });
        return;
      }
      const { orderIds, status } = parsed.data;
      const existingOrders = await db.select().from(orders).where(inArray(orders.id, orderIds));
      let updated = 0;

      for (const ord of existingOrders) {
        if (ord.status === status) continue;
        await db.update(orders).set({ status, updatedAt: new Date(), updatedBy: req.currentUser?.name ?? 'Admin' }).where(eq(orders.id, ord.id));

        // Atomic stock restore on cancellation from non-cancelled state
        if (status === 'cancelled' && ord.status !== 'cancelled') {
          const items = await db.select().from(orderItems).where(eq(orderItems.orderId, ord.id));
          for (const it of items) {
            if (!it.productId) continue;
            const [prod] = await db.select().from(products).where(eq(products.id, it.productId)).limit(1);
            if (!prod) continue;
            const newQty = prod.stockQty + it.quantity;
            await db.update(products).set({ stockQty: newQty, updatedAt: new Date() }).where(eq(products.id, prod.id));
            await recordStockHistoryEntry({
              productId: prod.id,
              productNameEn: prod.nameEn,
              sku: it.sku,
              changeType: 'RETURN_RESTORE',
              qtyChange: it.quantity,
              previousQty: prod.stockQty,
              newQty,
              actorUserId: req.currentUser?.id ?? null,
              actorName: req.currentUser?.name ?? 'Admin',
              note: `Bulk cancel order ${ord.orderCode}`,
            });
          }
        }

        await recordOrderTimelineEntry({
          orderId: ord.id,
          eventType: 'STATUS_CHANGED',
          actorName: req.currentUser?.name ?? 'Admin',
          actorRole: req.currentUser?.role ?? 'admin',
          summary: `Status bulk-updated from ${ord.status} to ${status}`,
        });
        updated += 1;
      }

      await writeAudit(req, 'ORDERS_BULK_STATUS', 'order', orderIds.join(','), `Bulk-updated ${updated} order(s) to ${status}`);
      res.json({ updated, status });
    } catch (err) {
      console.error('Bulk order status error:', err);
      res.status(500).json({ error: 'Failed to bulk-update orders.' });
    }
  });

  app.post('/api/vendor/sub-orders/bulk-status', requireRole(['vendor', 'admin']), async (req: AuthRequest, res) => {
    try {
      const schema = z.object({
        subOrderIds: z.array(z.number().int().positive()).min(1).max(100),
        status: z.enum(['accepted', 'packed', 'shipped', 'delivered', 'cancelled']),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Select sub-orders and a valid status.' });
        return;
      }
      const userVendorRows = await db.select().from(vendors).where(eq(vendors.userId, req.currentUser!.id)).limit(1);
      const userVendor = userVendorRows[0];
      const rows = await db.select().from(vendorSubOrders).where(inArray(vendorSubOrders.id, parsed.data.subOrderIds));
      let updated = 0;

      for (const so of rows) {
        if (req.currentUser!.role !== 'admin' && (!userVendor || so.vendorId !== userVendor.id)) continue;
        if (so.status === parsed.data.status) continue;
        await db
          .update(vendorSubOrders)
          .set({
            status: parsed.data.status as SubOrderStatus,
            shippedAt: parsed.data.status === 'shipped' ? new Date() : so.shippedAt,
            deliveredAt: parsed.data.status === 'delivered' ? new Date() : so.deliveredAt,
            walletCredited: parsed.data.status === 'delivered' ? true : so.walletCredited,
            updatedAt: new Date(),
          })
          .where(eq(vendorSubOrders.id, so.id));

        await recordOrderTimelineEntry({
          orderId: so.orderId,
          subOrderId: so.id,
          eventType: 'STATUS_CHANGED',
          actorName: req.currentUser?.name ?? 'Vendor',
          actorRole: req.currentUser?.role ?? 'vendor',
          summary: `Sub-order ${so.subOrderCode} bulk-updated to ${parsed.data.status}`,
        });
        updated += 1;
      }
      res.json({ updated, status: parsed.data.status });
    } catch {
      res.status(500).json({ error: 'Failed to bulk-update sub-orders.' });
    }
  });

  app.get('/api/admin/orders/:id/timeline', requirePermission('canManageOrders'), async (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id)) {
        res.status(400).json({ error: 'Invalid order id.' });
        return;
      }
      const events = await db
        .select()
        .from(orderTimeline)
        .where(eq(orderTimeline.orderId, id))
        .orderBy(desc(orderTimeline.createdAt));
      res.json({
        timeline: events.map((e) => ({
          ...e,
          createdAt: e.createdAt.toISOString(),
        })),
      });
    } catch {
      res.status(500).json({ error: 'Failed to load order timeline.' });
    }
  });

  app.patch('/api/admin/orders/:id/edit', requirePermission('canManageOrders'), async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const schema = z.object({
        customerName: z.string().min(2).max(120).optional(),
        customerPhone: z.string().min(6).max(30).optional(),
        shippingAddress: z.string().min(4).max(300).optional(),
        district: z.string().min(2).max(60).optional(),
        area: z.enum(['inside_dhaka', 'outside_dhaka']).optional(),
        notes: z.string().max(500).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!Number.isInteger(id) || !parsed.success) {
        res.status(400).json({ error: 'Invalid order edit payload.' });
        return;
      }
      const [ord] = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
      if (!ord) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      if (ord.status === 'shipped' || ord.status === 'delivered') {
        res.status(409).json({ error: 'Cannot edit delivery details after order is shipped.' });
        return;
      }
      const d = parsed.data;
      const patch = {
        customerName: d.customerName ? sanitizeText(d.customerName, 120) : ord.customerName,
        customerPhone: d.customerPhone ? sanitizeText(d.customerPhone, 30) : ord.customerPhone,
        shippingAddress: d.shippingAddress ? sanitizeText(d.shippingAddress, 300) : ord.shippingAddress,
        district: d.district ? sanitizeText(d.district, 60) : ord.district,
        area: (d.area ?? ord.area) as DeliveryArea,
        notes: d.notes !== undefined ? sanitizeText(d.notes, 500) : ord.notes,
        updatedBy: req.currentUser?.name ?? 'Admin',
        updatedAt: new Date(),
      };
      await db.update(orders).set(patch).where(eq(orders.id, id));
      await recordOrderTimelineEntry({
        orderId: id,
        eventType: 'EDITED',
        actorName: req.currentUser?.name ?? 'Admin',
        actorRole: req.currentUser?.role ?? 'admin',
        summary: `Updated delivery info (${patch.customerName}, ${patch.district})`,
        metaJson: { before: { shippingAddress: ord.shippingAddress, district: ord.district }, after: { shippingAddress: patch.shippingAddress, district: patch.district } },
      });
      await writeAudit(req, 'ORDER_EDITED', 'order', id, `Edited order ${ord.orderCode} delivery details`);
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Failed to edit order.' });
    }
  });

  // ---------------- 4. INTEGRATIONS: PAYMENTS & COURIERS ----------------
  app.get('/api/admin/settings/integrations', requireRole(['admin']), async (_req, res) => {
    try {
      const raw = await loadIntegrationsRaw();
      res.json({ integrations: maskIntegrations(raw) });
    } catch {
      res.status(500).json({ error: 'Failed to load integrations settings.' });
    }
  });

  app.put('/api/admin/settings/integrations', requireRole(['admin']), async (req: AuthRequest, res) => {
    try {
      const current = await loadIntegrationsRaw();
      const b = req.body ?? {};
      const next: RawIntegrationsConfig = {
        payments: {
          sslcommerz: {
            enabled: Boolean(b.payments?.sslcommerz?.enabled ?? current.payments.sslcommerz.enabled),
            mode: b.payments?.sslcommerz?.mode === 'live' ? 'live' : 'sandbox',
            storeId: sanitizeText(b.payments?.sslcommerz?.storeId ?? current.payments.sslcommerz.storeId, 120),
            storePassword:
              typeof b.payments?.sslcommerz?.storePassword === 'string' && b.payments.sslcommerz.storePassword.trim()
                ? b.payments.sslcommerz.storePassword.trim()
                : current.payments.sslcommerz.storePassword,
          },
          shurjopay: {
            enabled: Boolean(b.payments?.shurjopay?.enabled ?? current.payments.shurjopay.enabled),
            mode: b.payments?.shurjopay?.mode === 'live' ? 'live' : 'sandbox',
            username: sanitizeText(b.payments?.shurjopay?.username ?? current.payments.shurjopay.username, 120),
            prefix: sanitizeText(b.payments?.shurjopay?.prefix ?? current.payments.shurjopay.prefix, 20) || 'DGSP',
            password:
              typeof b.payments?.shurjopay?.password === 'string' && b.payments.shurjopay.password.trim()
                ? b.payments.shurjopay.password.trim()
                : current.payments.shurjopay.password,
          },
          aamarpay: {
            enabled: Boolean(b.payments?.aamarpay?.enabled ?? current.payments.aamarpay.enabled),
            mode: b.payments?.aamarpay?.mode === 'live' ? 'live' : 'sandbox',
            storeId: sanitizeText(b.payments?.aamarpay?.storeId ?? current.payments.aamarpay.storeId, 120),
            signatureKey:
              typeof b.payments?.aamarpay?.signatureKey === 'string' && b.payments.aamarpay.signatureKey.trim()
                ? b.payments.aamarpay.signatureKey.trim()
                : current.payments.aamarpay.signatureKey,
          },
        },
        couriers: {
          steadfast: {
            enabled: Boolean(b.couriers?.steadfast?.enabled ?? current.couriers.steadfast.enabled),
            mode: b.couriers?.steadfast?.mode === 'live' ? 'live' : 'sandbox',
            apiKey:
              typeof b.couriers?.steadfast?.apiKey === 'string' && b.couriers.steadfast.apiKey.trim()
                ? b.couriers.steadfast.apiKey.trim()
                : current.couriers.steadfast.apiKey,
            secretKey:
              typeof b.couriers?.steadfast?.secretKey === 'string' && b.couriers.steadfast.secretKey.trim()
                ? b.couriers.steadfast.secretKey.trim()
                : current.couriers.steadfast.secretKey,
            insideDhakaCharge: Math.max(0, Number(b.couriers?.steadfast?.insideDhakaCharge ?? current.couriers.steadfast.insideDhakaCharge)),
            outsideDhakaCharge: Math.max(0, Number(b.couriers?.steadfast?.outsideDhakaCharge ?? current.couriers.steadfast.outsideDhakaCharge)),
          },
          pathao: {
            enabled: Boolean(b.couriers?.pathao?.enabled ?? current.couriers.pathao.enabled),
            mode: b.couriers?.pathao?.mode === 'live' ? 'live' : 'sandbox',
            clientId: sanitizeText(b.couriers?.pathao?.clientId ?? current.couriers.pathao.clientId, 120),
            storeId: sanitizeText(b.couriers?.pathao?.storeId ?? current.couriers.pathao.storeId, 80),
            clientSecret:
              typeof b.couriers?.pathao?.clientSecret === 'string' && b.couriers.pathao.clientSecret.trim()
                ? b.couriers.pathao.clientSecret.trim()
                : current.couriers.pathao.clientSecret,
            insideDhakaCharge: Math.max(0, Number(b.couriers?.pathao?.insideDhakaCharge ?? current.couriers.pathao.insideDhakaCharge)),
            outsideDhakaCharge: Math.max(0, Number(b.couriers?.pathao?.outsideDhakaCharge ?? current.couriers.pathao.outsideDhakaCharge)),
          },
          redx: {
            enabled: Boolean(b.couriers?.redx?.enabled ?? current.couriers.redx.enabled),
            mode: b.couriers?.redx?.mode === 'live' ? 'live' : 'sandbox',
            accessToken:
              typeof b.couriers?.redx?.accessToken === 'string' && b.couriers.redx.accessToken.trim()
                ? b.couriers.redx.accessToken.trim()
                : current.couriers.redx.accessToken,
            insideDhakaCharge: Math.max(0, Number(b.couriers?.redx?.insideDhakaCharge ?? current.couriers.redx.insideDhakaCharge)),
            outsideDhakaCharge: Math.max(0, Number(b.couriers?.redx?.outsideDhakaCharge ?? current.couriers.redx.outsideDhakaCharge)),
          },
        },
      };

      await upsertSystemSetting('integrations_config', 'integrations', next as unknown as Record<string, unknown>, req.currentUser?.name ?? 'Admin', true);
      await writeAudit(req, 'INTEGRATIONS_UPDATED', 'settings', 'integrations_config', 'Updated payment & courier API configuration');
      res.json({ integrations: maskIntegrations(next) });
    } catch (err) {
      console.error('PUT integrations error:', err);
      res.status(500).json({ error: 'Failed to save integrations settings.' });
    }
  });

  // Payment Gateway Webhook with Idempotency Protection (unique transaction_id)
  app.post('/api/webhooks/payment/:provider', async (req: Request, res: Response) => {
    try {
      const providerRaw = String(req.params.provider || '').toLowerCase();
      if (!['sslcommerz', 'shurjopay', 'aamarpay'].includes(providerRaw)) {
        res.status(400).json({ error: 'Unsupported payment provider.' });
        return;
      }
      const provider = providerRaw as PaymentMethod;
      const body = (req.body ?? {}) as Record<string, unknown>;
      const transactionId = sanitizeText(
        body.transaction_id ?? body.tran_id ?? body.val_id ?? body.pg_txnid ?? body.sp_order_id ?? '',
        120,
      );
      const orderCode = sanitizeText(body.order_code ?? body.value_a ?? body.opt_a ?? '', 60);
      const statusRaw = String(body.status ?? 'paid').toLowerCase();
      const amount = Math.max(0, Math.round(Number(body.amount ?? body.currency_amount ?? 0)));

      if (!transactionId) {
        res.status(400).json({ error: 'transaction_id is required.' });
        return;
      }

      // Idempotency check
      const existing = await db
        .select()
        .from(paymentTransactions)
        .where(eq(paymentTransactions.transactionId, transactionId))
        .limit(1);
      if (existing.length > 0) {
        res.status(200).json({
          idempotent: true,
          message: 'Webhook already processed for this transaction_id.',
          transaction: existing[0],
        });
        return;
      }

      const rawCfg = await loadIntegrationsRaw();
      const mode = rawCfg.payments[provider as 'sslcommerz' | 'shurjopay' | 'aamarpay']?.mode ?? 'sandbox';

      const [matchedOrder] = orderCode
        ? await db.select().from(orders).where(eq(orders.orderCode, orderCode)).limit(1)
        : [];

      const txStatus = ['paid', 'valid', 'success', 'successful', 'completed'].includes(statusRaw)
        ? 'paid'
        : ['failed', 'cancel', 'cancelled'].includes(statusRaw)
          ? 'failed'
          : 'initiated';

      const [created] = await db
        .insert(paymentTransactions)
        .values({
          transactionId,
          provider,
          orderId: matchedOrder?.id ?? null,
          orderCode: matchedOrder?.orderCode ?? orderCode,
          amount: amount || matchedOrder?.totalAmount || 0,
          currency: 'BDT',
          status: txStatus,
          mode,
          rawPayload: body,
        })
        .returning();

      if (matchedOrder && txStatus === 'paid') {
        await db
          .update(orders)
          .set({
            paymentStatus: 'paid',
            paymentRef: transactionId,
            trxVerified: true,
            trxVerifiedBy: `${provider} webhook`,
            status: matchedOrder.status === 'pending' ? 'confirmed' : matchedOrder.status,
            updatedAt: new Date(),
          })
          .where(eq(orders.id, matchedOrder.id));

        await recordOrderTimelineEntry({
          orderId: matchedOrder.id,
          eventType: 'PAYMENT_VERIFIED',
          actorName: `${provider.toUpperCase()} Webhook`,
          actorRole: 'system',
          summary: `Verified ${provider.toUpperCase()} payment (${transactionId}) — ৳${amount || matchedOrder.totalAmount}`,
          metaJson: { mode, provider, transactionId },
        });
      }

      res.status(200).json({ idempotent: false, transaction: created });
    } catch (err) {
      console.error('Payment webhook error:', err);
      res.status(500).json({ error: 'Webhook processing failed.' });
    }
  });

  app.get('/api/admin/payment-transactions', requireRole(['admin']), async (_req, res) => {
    try {
      const rows = await db.select().from(paymentTransactions).orderBy(desc(paymentTransactions.createdAt)).limit(100);
      res.json({
        transactions: rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })),
      });
    } catch {
      res.status(500).json({ error: 'Failed to load transactions.' });
    }
  });

  // One-click Courier Consignment Creation (Steadfast / Pathao / RedX)
  app.post('/api/admin/orders/:id/courier/consignment', requirePermission('canManageOrders'), async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const schema = z.object({ provider: z.enum(['steadfast', 'pathao', 'redx']) });
      const parsed = schema.safeParse(req.body);
      if (!Number.isInteger(id) || !parsed.success) {
        res.status(400).json({ error: 'Invalid courier provider.' });
        return;
      }
      const [ord] = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
      if (!ord) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      const cfg = await loadIntegrationsRaw();
      const consignment = buildCourierConsignmentResult(parsed.data.provider, ord.orderCode, ord.area, cfg);

      await db
        .update(orders)
        .set({
          courierName: consignment.courierName,
          courierConsignmentId: consignment.consignmentId,
          trackingCode: consignment.trackingCode,
          courierCharge: consignment.courierCharge,
          status: ord.status === 'pending' || ord.status === 'confirmed' ? 'shipped' : ord.status,
          updatedBy: req.currentUser?.name ?? 'Admin',
          updatedAt: new Date(),
        })
        .where(eq(orders.id, id));

      await db
        .update(vendorSubOrders)
        .set({
          courierName: consignment.courierName,
          courierConsignmentId: consignment.consignmentId,
          trackingCode: consignment.trackingCode,
          courierCharge: consignment.courierCharge,
          status: 'shipped',
          shippedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(vendorSubOrders.orderId, id));

      await recordOrderTimelineEntry({
        orderId: id,
        eventType: 'COURIER_BOOKED',
        actorName: req.currentUser?.name ?? 'Admin',
        actorRole: req.currentUser?.role ?? 'admin',
        summary: `Booked ${consignment.courierName} (${consignment.mode}) consignment ${consignment.consignmentId} · Tracking ${consignment.trackingCode} · Fee ৳${consignment.courierCharge}`,
      });
      await writeAudit(req, 'COURIER_CONSIGNMENT_CREATED', 'order', id, `Created ${consignment.courierName} consignment for ${ord.orderCode}`);
      res.json({ consignment });
    } catch (err) {
      console.error('Consignment error:', err);
      res.status(500).json({ error: 'Failed to create courier consignment.' });
    }
  });

  app.patch('/api/admin/orders/:id/courier/rto', requirePermission('canManageOrders'), async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const parsed = z.enum(['none', 'initiated', 'in_transit', 'returned']).safeParse(req.body?.rtoStatus);
      if (!Number.isInteger(id) || !parsed.success) {
        res.status(400).json({ error: 'Invalid RTO status.' });
        return;
      }
      const [ord] = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
      if (!ord) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      await db.update(orders).set({ rtoStatus: parsed.data as RtoStatus, updatedAt: new Date() }).where(eq(orders.id, id));
      await db.update(vendorSubOrders).set({ rtoStatus: parsed.data as RtoStatus, updatedAt: new Date() }).where(eq(vendorSubOrders.orderId, id));

      // Auto-restore stock when RTO reaches 'returned'
      if (parsed.data === 'returned' && ord.rtoStatus !== 'returned') {
        const items = await db.select().from(orderItems).where(eq(orderItems.orderId, id));
        for (const it of items) {
          if (!it.productId) continue;
          const [prod] = await db.select().from(products).where(eq(products.id, it.productId)).limit(1);
          if (!prod) continue;
          const newQty = prod.stockQty + it.quantity;
          await db.update(products).set({ stockQty: newQty, updatedAt: new Date() }).where(eq(products.id, prod.id));
          await recordStockHistoryEntry({
            productId: prod.id,
            productNameEn: prod.nameEn,
            sku: it.sku,
            changeType: 'RETURN_RESTORE',
            qtyChange: it.quantity,
            previousQty: prod.stockQty,
            newQty,
            actorUserId: req.currentUser?.id ?? null,
            actorName: req.currentUser?.name ?? 'Admin',
            note: `RTO returned for order ${ord.orderCode}`,
          });
        }
      }

      await recordOrderTimelineEntry({
        orderId: id,
        eventType: 'RTO_UPDATED',
        actorName: req.currentUser?.name ?? 'Admin',
        actorRole: req.currentUser?.role ?? 'admin',
        summary: `RTO status updated to ${parsed.data}`,
      });
      res.json({ ok: true, rtoStatus: parsed.data });
    } catch {
      res.status(500).json({ error: 'Failed to update RTO status.' });
    }
  });

  app.patch('/api/admin/orders/:id/cod-settlement', requireRole(['admin']), async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const parsed = z.enum(['pending_settlement', 'settled', 'disputed', 'not_applicable']).safeParse(req.body?.status);
      if (!Number.isInteger(id) || !parsed.success) {
        res.status(400).json({ error: 'Invalid COD settlement status.' });
        return;
      }
      const status = parsed.data as CodSettlementStatus;
      await db
        .update(orders)
        .set({
          codSettlementStatus: status,
          codSettledAt: status === 'settled' ? new Date() : null,
          updatedAt: new Date(),
        })
        .where(eq(orders.id, id));
      await db
        .update(vendorSubOrders)
        .set({
          codSettlementStatus: status,
          codSettledAt: status === 'settled' ? new Date() : null,
          updatedAt: new Date(),
        })
        .where(eq(vendorSubOrders.orderId, id));
      await recordOrderTimelineEntry({
        orderId: id,
        eventType: 'COD_SETTLED',
        actorName: req.currentUser?.name ?? 'Admin',
        actorRole: req.currentUser?.role ?? 'admin',
        summary: `COD settlement marked ${status}`,
      });
      await writeAudit(req, 'COD_SETTLEMENT_UPDATED', 'order', id, `COD settlement set to ${status}`);
      res.json({ ok: true, codSettlementStatus: status });
    } catch {
      res.status(500).json({ error: 'Failed to update COD settlement.' });
    }
  });

  // ---------------- 5. STOCK HISTORY, SOFT DELETE & CSV IMPORT/EXPORT ----------------
  app.get('/api/admin/stock-history', requireRole(['admin', 'moderator', 'staff']), async (req, res) => {
    try {
      const productId = req.query.productId ? Number(req.query.productId) : null;
      const rows = productId && Number.isInteger(productId)
        ? await db.select().from(stockHistory).where(eq(stockHistory.productId, productId)).orderBy(desc(stockHistory.createdAt)).limit(150)
        : await db.select().from(stockHistory).orderBy(desc(stockHistory.createdAt)).limit(150);
      res.json({
        history: rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })),
      });
    } catch {
      res.status(500).json({ error: 'Failed to load stock history.' });
    }
  });

  app.post('/api/admin/products/:id/stock-adjust', requireRole(['admin', 'moderator', 'staff']), async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const schema = z.object({
        changeType: z.enum(['STOCK_IN', 'STOCK_OUT', 'MANUAL_ADJUST']),
        quantity: z.number().int(),
        note: z.string().max(240).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!Number.isInteger(id) || !parsed.success) {
        res.status(400).json({ error: 'Invalid stock adjustment.' });
        return;
      }
      const [prod] = await db.select().from(products).where(eq(products.id, id)).limit(1);
      if (!prod) {
        res.status(404).json({ error: 'Product not found.' });
        return;
      }
      const delta =
        parsed.data.changeType === 'STOCK_OUT'
          ? -Math.abs(parsed.data.quantity)
          : parsed.data.changeType === 'STOCK_IN'
            ? Math.abs(parsed.data.quantity)
            : parsed.data.quantity;
      const newQty = Math.max(0, prod.stockQty + delta);
      await db.update(products).set({ stockQty: newQty, updatedAt: new Date() }).where(eq(products.id, id));
      await recordStockHistoryEntry({
        productId: prod.id,
        productNameEn: prod.nameEn,
        sku: prod.sku,
        changeType: parsed.data.changeType as StockChangeType,
        qtyChange: newQty - prod.stockQty,
        previousQty: prod.stockQty,
        newQty,
        actorUserId: req.currentUser?.id ?? null,
        actorName: req.currentUser?.name ?? 'Admin',
        note: parsed.data.note || `Manual ${parsed.data.changeType}`,
      });
      res.json({ ok: true, previousQty: prod.stockQty, newQty });
    } catch {
      res.status(500).json({ error: 'Stock adjustment failed.' });
    }
  });

  app.get('/api/admin/products/trash', requireRole(['admin', 'moderator']), async (_req, res) => {
    try {
      const rows = await db
        .select()
        .from(products)
        .where(eq(products.isDeleted, true))
        .orderBy(desc(products.deletedAt));
      res.json({
        products: rows.map((p) => ({
          ...p,
          deletedAt: p.deletedAt ? p.deletedAt.toISOString() : null,
          createdAt: p.createdAt.toISOString(),
          updatedAt: p.updatedAt.toISOString(),
        })),
      });
    } catch {
      res.status(500).json({ error: 'Failed to load trash.' });
    }
  });

  app.post('/api/admin/products/:id/restore', requireRole(['admin']), async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id)) {
        res.status(400).json({ error: 'Invalid product id.' });
        return;
      }
      await db
        .update(products)
        .set({ isDeleted: false, deletedAt: null, isActive: true, updatedAt: new Date() })
        .where(eq(products.id, id));
      await writeAudit(req, 'PRODUCT_RESTORED', 'product', id, `Restored product #${id} from Trash`);
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Failed to restore product.' });
    }
  });

  app.get('/api/admin/products/export-csv', requireRole(['admin', 'moderator']), async (_req, res) => {
    try {
      const rows = await db.select().from(products).where(eq(products.isDeleted, false)).orderBy(desc(products.id));
      const catRows = await db.select().from(categories);
      const catMap = new Map(catRows.map((c) => [c.id, c.slug]));
      const headers = ['sku', 'nameEn', 'nameBn', 'categorySlug', 'regularPrice', 'salePrice', 'purchasePrice', 'stockQty', 'lowStockThreshold', 'warrantyType', 'approvalStatus'];
      const lines = [
        headers.join(','),
        ...rows.map((p) =>
          [
            p.sku,
            p.nameEn,
            p.nameBn,
            catMap.get(p.categoryId) ?? '',
            p.regularPrice,
            p.salePrice ?? '',
            p.purchasePrice ?? p.costPrice ?? '',
            p.stockQty,
            p.lowStockThreshold,
            p.warrantyType,
            p.approvalStatus,
          ]
            .map(escapeCsvCell)
            .join(','),
        ),
      ];
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="digishop-catalog-export.csv"');
      res.send(lines.join('\n'));
    } catch {
      res.status(500).json({ error: 'CSV export failed.' });
    }
  });

  app.post('/api/admin/products/import-csv', requireRole(['admin']), async (req: AuthRequest, res) => {
    try {
      const schema = z.object({
        rows: z
          .array(
            z.object({
              sku: z.string().min(2).max(80),
              nameEn: z.string().min(2).max(240),
              nameBn: z.string().max(240).optional(),
              categorySlug: z.string().optional(),
              regularPrice: z.number().int().positive(),
              salePrice: z.number().int().positive().nullable().optional(),
              purchasePrice: z.number().int().nonnegative().nullable().optional(),
              stockQty: z.number().int().nonnegative(),
            }),
          )
          .min(1)
          .max(500),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid CSV import payload.' });
        return;
      }
      const catRows = await db.select().from(categories);
      const catBySlug = new Map(catRows.map((c) => [c.slug.toLowerCase(), c.id]));
      const fallbackCatId = catRows[0]?.id;
      if (!fallbackCatId) {
        res.status(400).json({ error: 'Create at least one category before importing products.' });
        return;
      }
      let imported = 0;
      let skipped = 0;
      const errors: string[] = [];

      for (const r of parsed.data.rows) {
        try {
          const sku = sanitizeText(r.sku, 80).toUpperCase();
          const existing = await db.select({ id: products.id }).from(products).where(eq(products.sku, sku)).limit(1);
          if (existing.length > 0) {
            skipped += 1;
            continue;
          }
          const catId = (r.categorySlug && catBySlug.get(r.categorySlug.toLowerCase())) || fallbackCatId;
          const slug = `${slugify(r.nameEn)}-${crypto.randomBytes(2).toString('hex')}`;
          const [created] = await db
            .insert(products)
            .values({
              slug,
              sku,
              nameEn: sanitizeText(r.nameEn, 240),
              nameBn: sanitizeText(r.nameBn || r.nameEn, 240),
              categoryId: catId,
              regularPrice: r.regularPrice,
              salePrice: r.salePrice ?? null,
              purchasePrice: r.purchasePrice ?? null,
              costPrice: r.purchasePrice ?? null,
              stockQty: r.stockQty,
              approvalStatus: 'published',
              isActive: true,
              isDeleted: false,
            })
            .returning();
          if (created) {
            await recordStockHistoryEntry({
              productId: created.id,
              productNameEn: created.nameEn,
              sku: created.sku,
              changeType: 'STOCK_IN',
              qtyChange: created.stockQty,
              previousQty: 0,
              newQty: created.stockQty,
              actorUserId: req.currentUser?.id ?? null,
              actorName: req.currentUser?.name ?? 'Admin',
              note: 'Bulk CSV import',
            });
          }
          imported += 1;
        } catch (rowErr) {
          errors.push(`SKU ${r.sku}: ${rowErr instanceof Error ? rowErr.message : 'failed'}`);
        }
      }

      await writeAudit(req, 'PRODUCTS_CSV_IMPORT', 'product', 'csv', `Imported ${imported} products (${skipped} skipped)`);
      res.json({ imported, skipped, errors });
    } catch {
      res.status(500).json({ error: 'CSV import failed.' });
    }
  });

  // ---------------- 6. MARKETING SETTINGS ----------------
  app.get('/api/admin/settings/marketing', requireRole(['admin']), async (_req, res) => {
    try {
      const settings = await getSystemSetting(
        'marketing_settings',
        DEFAULT_MARKETING_SETTINGS as unknown as Record<string, unknown>,
      );
      res.json({ marketing: settings as unknown as MarketingSettingsDTO });
    } catch {
      res.status(500).json({ error: 'Failed to load marketing settings.' });
    }
  });

  app.put('/api/admin/settings/marketing', requireRole(['admin']), async (req: AuthRequest, res) => {
    try {
      const schema = z.object({
        ga4MeasurementId: z.string().max(40),
        gtmContainerId: z.string().max(40),
        metaPixelId: z.string().max(40),
        abandonedCartMinutes: z.number().int().min(5).max(1440),
        whatsappFollowupTemplate: z.string().max(500),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid marketing configuration.' });
        return;
      }
      const clean = {
        ga4MeasurementId: sanitizeText(parsed.data.ga4MeasurementId, 40).replace(/[^A-Za-z0-9-]/g, ''),
        gtmContainerId: sanitizeText(parsed.data.gtmContainerId, 40).replace(/[^A-Za-z0-9-]/g, ''),
        metaPixelId: sanitizeText(parsed.data.metaPixelId, 40).replace(/[^0-9]/g, ''),
        abandonedCartMinutes: parsed.data.abandonedCartMinutes,
        whatsappFollowupTemplate: sanitizeText(parsed.data.whatsappFollowupTemplate, 500),
      };
      await upsertSystemSetting('marketing_settings', 'marketing', clean, req.currentUser?.name ?? 'Admin');
      await writeAudit(req, 'MARKETING_UPDATED', 'settings', 'marketing_settings', 'Updated GA4/GTM/Meta Pixel & abandoned cart settings');
      res.json({ marketing: clean });
    } catch {
      res.status(500).json({ error: 'Failed to save marketing settings.' });
    }
  });

  // ---------------- 7. SECURITY, 2FA, RATE LIMITING & SESSIONS ----------------
  app.get('/api/admin/security/overview', requireRole(['admin']), async (req: AuthRequest, res) => {
    try {
      const [settings, sessions, attempts, meRows] = await Promise.all([
        getSystemSetting('security_settings', DEFAULT_SECURITY_SETTINGS as unknown as Record<string, unknown>),
        db
          .select({
            id: authSessions.id,
            token: authSessions.token,
            userId: authSessions.userId,
            ipAddress: authSessions.ipAddress,
            userAgent: authSessions.userAgent,
            lastActiveAt: authSessions.lastActiveAt,
            expiresAt: authSessions.expiresAt,
            createdAt: authSessions.createdAt,
            revokedAt: authSessions.revokedAt,
            userName: users.name,
            userEmail: users.email,
            userRole: users.role,
          })
          .from(authSessions)
          .innerJoin(users, eq(authSessions.userId, users.id))
          .orderBy(desc(authSessions.lastActiveAt))
          .limit(60),
        db.select().from(loginAttempts).orderBy(desc(loginAttempts.createdAt)).limit(50),
        db.select({ totpEnabled: users.totpEnabled, passwordHash: users.passwordHash }).from(users).where(eq(users.id, req.currentUser!.id)).limit(1),
      ]);
      const authHeader = req.headers.authorization || '';
      const currentToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

      res.json({
        settings: settings as unknown as SecuritySettingsDTO,
        currentUserTotpEnabled: Boolean(meRows[0]?.totpEnabled),
        currentUserHasPassword: Boolean(meRows[0]?.passwordHash),
        sessions: sessions
          .filter((s) => !s.revokedAt && s.expiresAt.getTime() > Date.now())
          .map((s) => ({
            id: s.id,
            userId: s.userId,
            userName: s.userName,
            userEmail: s.userEmail,
            userRole: s.userRole,
            ipAddress: s.ipAddress || 'unknown',
            userAgent: s.userAgent || 'Browser Session',
            lastActiveAt: s.lastActiveAt.toISOString(),
            expiresAt: s.expiresAt.toISOString(),
            createdAt: s.createdAt.toISOString(),
            isCurrent: s.token === currentToken,
          })),
        attempts: attempts.map((a) => ({ ...a, createdAt: a.createdAt.toISOString() })),
      });
    } catch (err) {
      console.error('Security overview error:', err);
      res.status(500).json({ error: 'Failed to load security overview.' });
    }
  });

  app.put('/api/admin/security/settings', requireRole(['admin']), async (req: AuthRequest, res) => {
    try {
      const schema = z.object({
        requireAdmin2FA: z.boolean(),
        maxFailedLogins: z.number().int().min(3).max(20),
        lockoutMinutes: z.number().int().min(5).max(120),
        passwordMinLength: z.number().int().min(8).max(32),
        sessionTimeoutHours: z.number().int().min(1).max(720),
        duplicateOrderCooldownMin: z.number().int().min(1).max(60),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid security policy values.' });
        return;
      }
      await upsertSystemSetting('security_settings', 'security', parsed.data, req.currentUser?.name ?? 'Admin');
      await writeAudit(req, 'SECURITY_POLICY_UPDATED', 'settings', 'security_settings', 'Updated 2FA, rate-limit, and session policies');
      res.json({ settings: parsed.data });
    } catch {
      res.status(500).json({ error: 'Failed to save security policy.' });
    }
  });

  app.post('/api/admin/security/password', requireRole(['admin']), async (req: AuthRequest, res) => {
    try {
      const password = String(req.body?.newPassword ?? '');
      const sec = await getSystemSetting('security_settings', DEFAULT_SECURITY_SETTINGS as unknown as Record<string, unknown>);
      const errMsg = validatePasswordStrength(password, Number(sec.passwordMinLength ?? 8));
      if (errMsg) {
        res.status(400).json({ error: errMsg });
        return;
      }
      const passwordHash = hashPassword(password);
      await db.update(users).set({ passwordHash }).where(eq(users.id, req.currentUser!.id));
      await writeAudit(req, 'ADMIN_PASSWORD_UPDATED', 'user', req.currentUser!.id, 'Updated strong admin password');
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Failed to update password.' });
    }
  });

  app.post('/api/admin/security/2fa/setup', requireRole(['admin']), async (req: AuthRequest, res) => {
    try {
      const secret = generateTotpSecret();
      await db.update(users).set({ totpSecret: secret, totpEnabled: false }).where(eq(users.id, req.currentUser!.id));
      const otpauthUri = buildOtpauthUri(secret, req.currentUser!.email, 'DigiShop');
      res.json({ secret, otpauthUri });
    } catch {
      res.status(500).json({ error: 'Failed to initiate 2FA setup.' });
    }
  });

  app.post('/api/admin/security/2fa/verify', requireRole(['admin']), async (req: AuthRequest, res) => {
    try {
      const code = String(req.body?.code ?? '');
      const [me] = await db.select().from(users).where(eq(users.id, req.currentUser!.id)).limit(1);
      if (!me?.totpSecret) {
        res.status(400).json({ error: 'Start 2FA setup first.' });
        return;
      }
      if (!verifyTotpCode(me.totpSecret, code)) {
        res.status(400).json({ error: 'Invalid 6-digit authenticator code.' });
        return;
      }
      await db.update(users).set({ totpEnabled: true }).where(eq(users.id, me.id));
      await writeAudit(req, 'ADMIN_2FA_ENABLED', 'user', me.id, `Enabled TOTP 2FA for ${me.email}`);
      res.json({ ok: true, totpEnabled: true });
    } catch {
      res.status(500).json({ error: 'Failed to verify 2FA code.' });
    }
  });

  app.post('/api/admin/security/2fa/disable', requireRole(['admin']), async (req: AuthRequest, res) => {
    try {
      await db.update(users).set({ totpEnabled: false, totpSecret: '' }).where(eq(users.id, req.currentUser!.id));
      await writeAudit(req, 'ADMIN_2FA_DISABLED', 'user', req.currentUser!.id, 'Disabled TOTP 2FA');
      res.json({ ok: true, totpEnabled: false });
    } catch {
      res.status(500).json({ error: 'Failed to disable 2FA.' });
    }
  });

  app.delete('/api/admin/security/sessions/:id', requireRole(['admin']), async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id)) {
        res.status(400).json({ error: 'Invalid session id.' });
        return;
      }
      await db.delete(authSessions).where(eq(authSessions.id, id));
      await writeAudit(req, 'SESSION_REVOKED', 'session', id, `Revoked active session #${id}`);
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Failed to revoke session.' });
    }
  });

  // Rate-limited password login endpoint (with optional 2FA check)
  app.post('/api/auth/login', async (req: Request, res: Response) => {
    const ip = getClientIp(req);
    try {
      if (!checkIpRateLimit(ip)) {
        res.status(429).json({ error: 'Too many login attempts. Please wait 15 minutes.' });
        return;
      }
      const schema = z.object({
        email: z.string().email().max(160),
        password: z.string().min(1).max(200),
        totpCode: z.string().max(10).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Enter a valid email and password.' });
        return;
      }
      const email = parsed.data.email.trim().toLowerCase();
      const sec = await getSystemSetting('security_settings', DEFAULT_SECURITY_SETTINGS as unknown as Record<string, unknown>);
      const maxFails = Number(sec.maxFailedLogins ?? 5);
      const lockoutMin = Number(sec.lockoutMinutes ?? 15);
      const sessionHours = Number(sec.sessionTimeoutHours ?? 72);

      const [account] = await db.select().from(users).where(eq(users.email, email)).limit(1);
      if (!account) {
        await db.insert(loginAttempts).values({ identifier: email, ipAddress: ip, success: false, reason: 'unknown_user' });
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }

      if (account.lockedUntil && account.lockedUntil.getTime() > Date.now()) {
        await db.insert(loginAttempts).values({ identifier: email, ipAddress: ip, success: false, reason: 'account_locked' });
        res.status(429).json({ error: `Account locked due to failed attempts. Try again after ${account.lockedUntil.toLocaleTimeString()}.` });
        return;
      }

      if (!account.passwordHash || !verifyPassword(parsed.data.password, account.passwordHash)) {
        const nextFails = (account.failedLoginAttempts ?? 0) + 1;
        const lockedUntil = nextFails >= maxFails ? new Date(Date.now() + lockoutMin * 60 * 1000) : null;
        await db
          .update(users)
          .set({ failedLoginAttempts: nextFails, lockedUntil })
          .where(eq(users.id, account.id));
        await db.insert(loginAttempts).values({ identifier: email, ipAddress: ip, success: false, reason: lockedUntil ? 'locked_out' : 'bad_password' });
        await db.insert(auditLogs).values({
          actorUserId: account.id,
          actorName: account.name,
          actorRole: account.role,
          action: lockedUntil ? 'LOGIN_LOCKOUT' : 'LOGIN_FAILED',
          entityType: 'auth',
          entityId: email,
          summary: `Failed login attempt #${nextFails} from ${ip}${lockedUntil ? ` — locked for ${lockoutMin}m` : ''}`,
        });
        res.status(401).json({ error: lockedUntil ? `Too many failed attempts. Locked for ${lockoutMin} minutes.` : 'Invalid email or password.' });
        return;
      }

      if (account.totpEnabled && account.totpSecret) {
        if (!parsed.data.totpCode || !verifyTotpCode(account.totpSecret, parsed.data.totpCode)) {
          res.status(403).json({ requires2FA: true, error: 'Enter your 6-digit authenticator code.' });
          return;
        }
      }

      await db.update(users).set({ failedLoginAttempts: 0, lockedUntil: null }).where(eq(users.id, account.id));
      await db.insert(loginAttempts).values({ identifier: email, ipAddress: ip, success: true, reason: 'ok' });

      const token = `dsb_${crypto.randomBytes(32).toString('hex')}`;
      const expiresAt = new Date(Date.now() + sessionHours * 3600 * 1000);
      await db.insert(authSessions).values({
        token,
        userId: account.id,
        ipAddress: ip,
        userAgent: sanitizeText(String(req.headers['user-agent'] ?? 'Browser'), 180),
        expiresAt,
      });

      res.json({
        token,
        user: {
          id: account.id,
          uid: account.uid,
          email: account.email,
          name: account.name,
          phone: account.phone,
          role: account.role,
          permissions: account.permissions,
          isDemo: account.isDemo,
          avatarUrl: account.avatarUrl,
        },
      });
    } catch (err) {
      console.error('Login error:', err);
      res.status(500).json({ error: 'Authentication failed.' });
    }
  });

  // ---------------- 8. SYSTEM HEALTH & OPS ----------------
  app.get('/api/admin/system/health', requireRole(['admin']), async (_req, res) => {
    try {
      const start = Date.now();
      let dbConnected = true;
      try {
        await db.execute(sql`SELECT 1`);
      } catch {
        dbConnected = false;
      }
      const dbLatencyMs = Date.now() - start;
      const mem = process.memoryUsage();
      const [
        prodC,
        ordC,
        subC,
        usrC,
        vendC,
        stockHC,
        abandonedC,
        opsSettings,
        recentErrors,
      ] = await Promise.all([
        db.select({ c: sql<number>`count(*)::int` }).from(products),
        db.select({ c: sql<number>`count(*)::int` }).from(orders),
        db.select({ c: sql<number>`count(*)::int` }).from(vendorSubOrders),
        db.select({ c: sql<number>`count(*)::int` }).from(users),
        db.select({ c: sql<number>`count(*)::int` }).from(vendors),
        db.select({ c: sql<number>`count(*)::int` }).from(stockHistory),
        db.select({ c: sql<number>`count(*)::int` }).from(abandonedCarts),
        getSystemSetting('system_ops_settings', DEFAULT_SYSTEM_OPS_SETTINGS as unknown as Record<string, unknown>),
        db
          .select()
          .from(auditLogs)
          .where(
            sql`${auditLogs.action} ILIKE '%FAIL%' OR ${auditLogs.action} ILIKE '%LOCKOUT%' OR ${auditLogs.action} ILIKE '%ERROR%'`,
          )
          .orderBy(desc(auditLogs.createdAt))
          .limit(20),
      ]);

      res.json({
        status: dbConnected ? 'healthy' : 'degraded',
        dbConnected,
        dbLatencyMs,
        uptimeSeconds: Math.round(process.uptime()),
        memoryUsedMb: Math.round(mem.heapUsed / 1024 / 1024),
        memoryTotalMb: Math.round(mem.heapTotal / 1024 / 1024),
        nodeVersion: process.version,
        tableCounts: {
          products: prodC[0]?.c ?? 0,
          orders: ordC[0]?.c ?? 0,
          subOrders: subC[0]?.c ?? 0,
          users: usrC[0]?.c ?? 0,
          vendors: vendC[0]?.c ?? 0,
          stockHistory: stockHC[0]?.c ?? 0,
          abandonedCarts: abandonedC[0]?.c ?? 0,
        },
        recentErrors: recentErrors.map((e) => ({ ...e, createdAt: e.createdAt.toISOString() })),
        opsSettings: opsSettings as unknown as SystemOpsSettingsDTO,
        checkedAt: new Date().toISOString(),
      });
    } catch (err) {
      console.error('System health error:', err);
      res.status(500).json({ error: 'Health check failed.' });
    }
  });

  app.put('/api/admin/system/ops-settings', requireRole(['admin']), async (req: AuthRequest, res) => {
    try {
      const schema = z.object({
        domainName: z.string().max(160),
        domainExpiryDate: z.string().max(32),
        sslExpiryDate: z.string().max(32),
        storageProvider: z.string().max(120),
        storageStatusNote: z.string().max(300),
        backupSchedule: z.enum(['daily', 'weekly', 'manual']),
        offsiteBackupLocation: z.string().max(240),
        offsiteBackupStatus: z.enum(['configured', 'pending', 'warning']),
        lastRestoreTestDate: z.string().max(32),
        lastBackupAt: z.string().max(64).optional(),
        failedBackupAlert: z.boolean(),
        failedBackupMessage: z.string().max(300),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid system operations payload.' });
        return;
      }
      await upsertSystemSetting('system_ops_settings', 'ops', parsed.data as unknown as Record<string, unknown>, req.currentUser?.name ?? 'Admin');
      await writeAudit(req, 'SYSTEM_OPS_UPDATED', 'settings', 'system_ops_settings', 'Updated domain/SSL reminders and backup metadata');
      res.json({ opsSettings: parsed.data });
    } catch {
      res.status(500).json({ error: 'Failed to save system operations settings.' });
    }
  });

  // ---------------- 9. BACKUP & EXPORT CENTER ----------------
  app.get('/api/admin/backups/export', requireRole(['admin']), async (req: AuthRequest, res) => {
    try {
      const format = req.query.format === 'sql' ? 'sql' : 'json';
      const [
        catRows,
        brandRows,
        vendorRows,
        prodRows,
        varRows,
        orderRows,
        itemRows,
        subRows,
        returnRows,
        boostRows,
        payoutRows,
        couponRows,
        bannerRows,
        stockRows,
        timelineRows,
        abandonedRows,
        txRows,
        siteCfgRows,
        sysCfgRows,
        auditRows,
      ] = await Promise.all([
        db.select().from(categories),
        db.select().from(brands),
        db.select().from(vendors),
        db.select().from(products),
        db.select().from(productVariants),
        db.select().from(orders),
        db.select().from(orderItems),
        db.select().from(vendorSubOrders),
        db.select().from(returnRequests),
        db.select().from(sponsoredSlots),
        db.select().from(vendorPayouts),
        db.select().from(coupons),
        db.select().from(cmsBanners),
        db.select().from(stockHistory),
        db.select().from(orderTimeline),
        db.select().from(abandonedCarts),
        db.select().from(paymentTransactions),
        db.select().from(siteSettings),
        db.select().from(systemSettings),
        db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(500),
      ]);

      // Never export secret API keys inside backup snapshots downloaded to browser
      const safeSysCfg = sysCfgRows.map((r) => (r.isSecret ? { ...r, valueJson: { masked: true } } : r));
      const safeSiteCfg = siteCfgRows.map((r) =>
        r.key === 'telegram_settings' ? { ...r, valueJson: { ...(r.valueJson ?? {}), botToken: '[REDACTED]' } } : r,
      );

      // Update lastBackupAt timestamp
      const curOps = await getSystemSetting('system_ops_settings', DEFAULT_SYSTEM_OPS_SETTINGS as unknown as Record<string, unknown>);
      await upsertSystemSetting(
        'system_ops_settings',
        'ops',
        { ...curOps, lastBackupAt: new Date().toISOString(), failedBackupAlert: false, failedBackupMessage: '' },
        req.currentUser?.name ?? 'Admin',
      );
      await writeAudit(req, 'DATABASE_BACKUP_EXPORTED', 'backup', format, `Exported full ${format.toUpperCase()} snapshot`);

      const stamp = new Date().toISOString().slice(0, 10);
      if (format === 'sql') {
        const dumpTable = (name: string, rows: Array<Record<string, unknown>>) => {
          if (rows.length === 0) return `-- Table ${name}: 0 rows\n`;
          const cols = Object.keys(rows[0]!);
          const colList = cols.map((c) => `"${c.replace(/[A-Z]/g, (m) => `_${m.toLowerCase()}`)}"`).join(', ');
          const inserts = rows.map(
            (r) => `INSERT INTO "${name}" (${colList}) VALUES (${cols.map((c) => escapeSqlValue(r[c])).join(', ')});`,
          );
          return `-- Table ${name} (${rows.length} rows)\n${inserts.join('\n')}\n`;
        };
        const sqlDump = [
          `-- DigiShop PostgreSQL Snapshot (${new Date().toISOString()})`,
          `-- Note: Secret API keys redacted for safe storage.`,
          'BEGIN;',
          dumpTable('categories', catRows as unknown as Array<Record<string, unknown>>),
          dumpTable('brands', brandRows as unknown as Array<Record<string, unknown>>),
          dumpTable('vendors', vendorRows as unknown as Array<Record<string, unknown>>),
          dumpTable('products', prodRows as unknown as Array<Record<string, unknown>>),
          dumpTable('orders', orderRows as unknown as Array<Record<string, unknown>>),
          dumpTable('stock_history', stockRows as unknown as Array<Record<string, unknown>>),
          dumpTable('order_timeline', timelineRows as unknown as Array<Record<string, unknown>>),
          'COMMIT;',
        ].join('\n\n');
        res.setHeader('Content-Type', 'application/sql; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="digishop-backup-${stamp}.sql"`);
        res.send(sqlDump);
        return;
      }

      const snapshot = {
        exportedAt: new Date().toISOString(),
        exportedBy: req.currentUser?.email ?? 'admin',
        secretsRedacted: true,
        tables: {
          categories: catRows,
          brands: brandRows,
          vendors: vendorRows,
          products: prodRows,
          productVariants: varRows,
          orders: orderRows,
          orderItems: itemRows,
          vendorSubOrders: subRows,
          returnRequests: returnRows,
          sponsoredSlots: boostRows,
          vendorPayouts: payoutRows,
          coupons: couponRows,
          cmsBanners: bannerRows,
          stockHistory: stockRows,
          orderTimeline: timelineRows,
          abandonedCarts: abandonedRows,
          paymentTransactions: txRows,
          siteSettings: safeSiteCfg,
          systemSettings: safeSysCfg,
          auditLogs: auditRows,
        },
      };
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="digishop-backup-${stamp}.json"`);
      res.send(JSON.stringify(snapshot, null, 2));
    } catch (err) {
      console.error('Backup export error:', err);
      res.status(500).json({ error: 'Failed to export database snapshot.' });
    }
  });

  // Also expose recent questions / notifications quick count if needed
  app.get('/api/admin/readiness/summary', requireAuth, requireRole(['admin', 'moderator']), async (_req, res) => {
    try {
      const [trashC, abandonedC, notifC, qC, rC] = await Promise.all([
        db.select({ c: sql<number>`count(*)::int` }).from(products).where(eq(products.isDeleted, true)),
        db.select({ c: sql<number>`count(*)::int` }).from(abandonedCarts).where(eq(abandonedCarts.status, 'abandoned')),
        db.select({ c: sql<number>`count(*)::int` }).from(notificationLogs),
        db.select({ c: sql<number>`count(*)::int` }).from(productQuestions).where(eq(productQuestions.status, 'open')),
        db.select({ c: sql<number>`count(*)::int` }).from(productReviews),
      ]);
      res.json({
        trashCount: trashC[0]?.c ?? 0,
        abandonedCount: abandonedC[0]?.c ?? 0,
        notificationsCount: notifC[0]?.c ?? 0,
        openQuestionsCount: qC[0]?.c ?? 0,
        reviewsCount: rC[0]?.c ?? 0,
      });
    } catch {
      res.status(500).json({ error: 'Summary failed.' });
    }
  });
}
