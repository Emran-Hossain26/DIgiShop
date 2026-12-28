import type { Request, Response, NextFunction } from 'express';
import { and, eq, gt, isNull, or } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  DEFAULT_ADMIN_PERMISSIONS,
  DEFAULT_CUSTOMER_PERMISSIONS,
  DEFAULT_MODERATOR_PERMISSIONS,
  DEFAULT_STAFF_PERMISSIONS,
  DEFAULT_VENDOR_PERMISSIONS,
  authSessions,
  users,
  vendors,
  type UserPermissions,
  type UserRole,
} from '../db/schema.ts';
import { adminAuth } from '../lib/firebase-admin.ts';

export interface AuthenticatedUser {
  id: number;
  uid: string;
  email: string;
  name: string;
  phone: string;
  role: UserRole;
  permissions: UserPermissions;
  isDemo: boolean;
  avatarUrl: string | null;
}

export interface AuthRequest extends Request {
  currentUser?: AuthenticatedUser;
}

export function resolveEffectivePermissions(role: UserRole, stored?: Partial<UserPermissions> | null): UserPermissions {
  if (role === 'admin') return { ...DEFAULT_ADMIN_PERMISSIONS };
  const base =
    role === 'moderator'
      ? DEFAULT_MODERATOR_PERMISSIONS
      : role === 'vendor'
        ? DEFAULT_VENDOR_PERMISSIONS
        : role === 'staff'
          ? DEFAULT_STAFF_PERMISSIONS
          : DEFAULT_CUSTOMER_PERMISSIONS;
  return {
    canManageProducts: typeof stored?.canManageProducts === 'boolean' ? stored.canManageProducts : base.canManageProducts,
    canManageCategories: typeof stored?.canManageCategories === 'boolean' ? stored.canManageCategories : base.canManageCategories,
    canManageOrders: typeof stored?.canManageOrders === 'boolean' ? stored.canManageOrders : base.canManageOrders,
    canViewReports: typeof stored?.canViewReports === 'boolean' ? stored.canViewReports : base.canViewReports,
    canDeleteRecords: typeof stored?.canDeleteRecords === 'boolean' ? stored.canDeleteRecords : base.canDeleteRecords,
  };
}

function toAuthenticatedUser(u: {
  id: number;
  uid: string;
  email: string;
  name: string;
  phone: string;
  role: UserRole;
  permissions: Partial<UserPermissions> | null;
  isDemo: boolean;
  avatarUrl: string | null;
}): AuthenticatedUser {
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

async function resolveUserFromHeader(authHeader: string | undefined): Promise<AuthenticatedUser | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }

  const rawToken = authHeader.slice('Bearer '.length).trim();
  if (!rawToken) return null;

  // 1. Check database opaque session token (prefix: dsb_)
  if (rawToken.startsWith('dsb_')) {
    try {
      const rows = await db
        .select({
          id: users.id,
          uid: users.uid,
          email: users.email,
          name: users.name,
          phone: users.phone,
          role: users.role,
          permissions: users.permissions,
          isDemo: users.isDemo,
          avatarUrl: users.avatarUrl,
        })
        .from(authSessions)
        .innerJoin(users, eq(authSessions.userId, users.id))
        .where(
          and(
            eq(authSessions.token, rawToken),
            isNull(authSessions.revokedAt),
            gt(authSessions.expiresAt, new Date()),
          ),
        )
        .limit(1);
      if (!rows[0]) return null;
      return toAuthenticatedUser(rows[0]);
    } catch (error) {
      console.error('Session lookup error:', error);
      return null;
    }
  }

  // 2. Cryptographically verify Firebase ID token (Google or Email/Password)
  try {
    const decoded = await adminAuth.verifyIdToken(rawToken);
    const email = (decoded.email ?? `${decoded.uid}@users.digishop.com.bd`).trim().toLowerCase();
    const displayName = (decoded.name ?? email.split('@')[0] ?? 'Customer').trim();
    const avatarUrl = decoded.picture ?? null;

    const existing = await db
      .select()
      .from(users)
      .where(or(eq(users.firebaseUid, decoded.uid), eq(users.uid, decoded.uid)))
      .limit(1);

    if (existing[0]) {
      const u = existing[0];
      // Backfill firebaseUid or avatar if missing
      if (!u.firebaseUid || (!u.avatarUrl && avatarUrl)) {
        const [updated] = await db
          .update(users)
          .set({
            firebaseUid: u.firebaseUid ?? decoded.uid,
            avatarUrl: u.avatarUrl ?? avatarUrl,
            updatedAt: new Date(),
          })
          .where(eq(users.id, u.id))
          .returning();
        if (updated) return toAuthenticatedUser(updated);
      }
      return toAuthenticatedUser(u);
    }

    // Safely link an existing account with the same verified email
    if (decoded.email_verified && decoded.email) {
      const byEmail = await db
        .select()
        .from(users)
        .where(eq(users.email, email))
        .limit(1);
      if (byEmail[0]) {
        const [linked] = await db
          .update(users)
          .set({
            firebaseUid: decoded.uid,
            avatarUrl: byEmail[0].avatarUrl ?? avatarUrl,
            updatedAt: new Date(),
          })
          .where(eq(users.id, byEmail[0].id))
          .returning();
        if (linked) return toAuthenticatedUser(linked);
      }
    }

    // Brand-new Firebase user: insert with default 'customer' role
    const [created] = await db
      .insert(users)
      .values({
        uid: decoded.uid,
        firebaseUid: decoded.uid,
        email,
        name: displayName,
        avatarUrl,
        role: 'customer',
        permissions: DEFAULT_CUSTOMER_PERMISSIONS,
        isDemo: false,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: users.email,
        set: {
          firebaseUid: decoded.uid,
          avatarUrl,
          updatedAt: new Date(),
        },
      })
      .returning();

    return toAuthenticatedUser(created);
  } catch (error) {
    console.error('Firebase ID token verification failed:', error);
    return null;
  }
}

export const optionalAuth = async (req: AuthRequest, _res: Response, next: NextFunction): Promise<void> => {
  req.currentUser = (await resolveUserFromHeader(req.headers.authorization)) ?? undefined;
  next();
};

export const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  const user = await resolveUserFromHeader(req.headers.authorization);
  if (!user) {
    res.status(401).json({ error: 'Authentication required. Please sign in to continue.' });
    return;
  }
  req.currentUser = user;
  next();
};

export const requireRole = (allowed: UserRole[]) => {
  return async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    const user = await resolveUserFromHeader(req.headers.authorization);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!allowed.includes(user.role)) {
      res.status(403).json({ error: 'You do not have permission to perform this action.' });
      return;
    }
    // A vendor whose shop is suspended/rejected/unapproved must not be able to use
    // any vendor dashboard API, even while their user account still has the vendor role.
    if (user.role === 'vendor') {
      try {
        const [vendor] = await db
          .select({ status: vendors.status })
          .from(vendors)
          .where(eq(vendors.userId, user.id))
          .limit(1);
        if (!vendor || vendor.status !== 'approved') {
          res.status(403).json({
            error:
              vendor?.status === 'suspended'
                ? 'Your vendor account has been suspended. Please contact DigiShop support.'
                : 'Your vendor account is not approved yet. Please contact DigiShop support.',
            vendorStatus: vendor?.status ?? 'unlinked',
          });
          return;
        }
      } catch (error) {
        console.error('Vendor status check failed:', error);
        res.status(500).json({ error: 'Could not verify vendor account status.' });
        return;
      }
    }
    req.currentUser = user;
    next();
  };
};

export const requirePermission = (perm: keyof UserPermissions) => {
  return async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    const user = await resolveUserFromHeader(req.headers.authorization);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (user.role === 'admin' || user.permissions[perm]) {
      req.currentUser = user;
      next();
      return;
    }
    res.status(403).json({ error: `Permission denied: missing ${perm}.` });
  };
};
