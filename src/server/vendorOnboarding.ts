import crypto from 'node:crypto';
import { and, desc, eq, gt, isNull, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  DEFAULT_VENDOR_PERMISSIONS,
  users,
  vendorTokens,
  vendors,
  type UserPermissions,
  type UserRole,
} from '../db/schema.ts';

export type VendorTokenPurpose = 'application_link' | 'set_password';

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function hashVendorToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function generateRawVendorToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function resolvePublicBaseUrl(): string {
  const cleanBaseUrl = (value: string) =>
    value
      .trim()
      .replace(/^['"]+|['"]+$/g, '')
      .trim()
      .replace(/\/+$/, '');
  const isHttpUrl = (url: string) => /^https?:\/\/[^\s]+$/i.test(url);
  const isPrivatePreviewHost = (url: string) => /^https?:\/\/ais-(dev|pre)-[^/]+\.run\.app/i.test(url);
  const configuredPublicUrl = cleanBaseUrl(process.env.PUBLIC_APP_URL || process.env.SITE_URL || '');
  const envAppUrl = cleanBaseUrl(process.env.APP_URL || '');
  return (
    (isHttpUrl(configuredPublicUrl) ? configuredPublicUrl : '') ||
    (isHttpUrl(envAppUrl) && !isPrivatePreviewHost(envAppUrl) ? envAppUrl : '') ||
    'https://shop.digishebabd.com'
  );
}

export async function createVendorToken(params: {
  userId: number;
  vendorId?: number | null;
  purpose: VendorTokenPurpose;
  ttlMs: number;
}): Promise<string> {
  const now = new Date();
  const invalidationConditions = [
    eq(vendorTokens.userId, params.userId),
    eq(vendorTokens.purpose, params.purpose),
    isNull(vendorTokens.usedAt),
  ];
  if (params.vendorId) {
    invalidationConditions.push(eq(vendorTokens.vendorId, params.vendorId));
  }
  await db
    .update(vendorTokens)
    .set({ usedAt: now })
    .where(and(...invalidationConditions));

  const rawToken = generateRawVendorToken();
  await db.insert(vendorTokens).values({
    userId: params.userId,
    vendorId: params.vendorId ?? null,
    purpose: params.purpose,
    tokenHash: hashVendorToken(rawToken),
    expiresAt: new Date(Date.now() + params.ttlMs),
  });
  return rawToken;
}

export async function getValidVendorToken(rawToken: string, purpose: VendorTokenPurpose) {
  const trimmed = rawToken.trim();
  if (trimmed.length < 32) return null;
  const [row] = await db
    .select()
    .from(vendorTokens)
    .where(
      and(
        eq(vendorTokens.tokenHash, hashVendorToken(trimmed)),
        eq(vendorTokens.purpose, purpose),
        isNull(vendorTokens.usedAt),
        gt(vendorTokens.expiresAt, new Date()),
      ),
    )
    .limit(1);
  return row ?? null;
}

export async function markVendorTokenUsed(tokenId: number): Promise<void> {
  await db
    .update(vendorTokens)
    .set({ usedAt: new Date() })
    .where(and(eq(vendorTokens.id, tokenId), isNull(vendorTokens.usedAt)));
}

/**
 * Links an unlinked vendor application to a user account with the same verified
 * email. If that vendor is already approved, the user is upgraded to the vendor
 * role immediately. Safe to call repeatedly.
 */
export async function linkVendorToUserAccount<
  T extends { id: number; email: string; role: UserRole; permissions: UserPermissions },
>(user: T): Promise<{
  user: T;
  vendor: typeof vendors.$inferSelect | null;
  linked: boolean;
  roleUpgraded: boolean;
}> {
  const email = normalizeEmail(user.email);
  let vendor: typeof vendors.$inferSelect | null = null;
  let linked = false;

  const [byUser] = await db.select().from(vendors).where(eq(vendors.userId, user.id)).limit(1);
  if (byUser) {
    vendor = byUser;
  } else {
    const [unlinked] = await db
      .select()
      .from(vendors)
      .where(and(isNull(vendors.userId), sql`lower(${vendors.email}) = ${email}`))
      .orderBy(desc(vendors.createdAt))
      .limit(1);
    if (unlinked) {
      const [updated] = await db
        .update(vendors)
        .set({ userId: user.id, updatedAt: new Date() })
        .where(and(eq(vendors.id, unlinked.id), isNull(vendors.userId)))
        .returning();
      if (updated) {
        vendor = updated;
        linked = true;
      }
    }
  }

  if (vendor && linked) {
    await db
      .update(vendorTokens)
      .set({ usedAt: new Date() })
      .where(
        and(
          eq(vendorTokens.userId, user.id),
          eq(vendorTokens.purpose, 'application_link'),
          isNull(vendorTokens.usedAt),
        ),
      );
  }

  let nextUser = user;
  let roleUpgraded = false;
  if (vendor && vendor.status === 'approved' && user.role === 'customer') {
    const [updatedUser] = await db
      .update(users)
      .set({
        role: 'vendor',
        permissions: { ...DEFAULT_VENDOR_PERMISSIONS },
        updatedAt: new Date(),
      })
      .where(eq(users.id, user.id))
      .returning();
    if (updatedUser) {
      nextUser = {
        ...user,
        role: updatedUser.role,
        permissions: updatedUser.permissions,
      } as T;
      roleUpgraded = true;
    }
  }

  return { user: nextUser, vendor, linked, roleUpgraded };
}
