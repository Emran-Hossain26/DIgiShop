import type { Request, Response, NextFunction } from 'express';
import { and, eq, gt } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  DEFAULT_ADMIN_PERMISSIONS,
  DEFAULT_CUSTOMER_PERMISSIONS,
  DEFAULT_MODERATOR_PERMISSIONS,
  DEFAULT_STAFF_PERMISSIONS,
  DEFAULT_VENDOR_PERMISSIONS,
  authSessions,
  users,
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
        .where(and(eq(authSessions.token, rawToken), gt(authSessions.expiresAt, new Date())))
        .limit(1);
      if (!rows[0]) return null;
      return {
        ...rows[0],
        permissions: resolveEffectivePermissions(rows[0].role, rows[0].permissions),
      };
    } catch (error) {
      console.error('Demo session lookup error:', error);
      return null;
    }
  }

  // 2. Cryptographically verify Firebase ID token
  try {
    const decoded = await adminAuth.verifyIdToken(rawToken);
    const email = decoded.email ?? `${decoded.uid}@users.digishop.com.bd`;
    const name = decoded.name ?? email.split('@')[0];
    const avatarUrl = decoded.picture ?? null;

    const existingByUid = await db
      .select()
      .from(users)
      .where(eq(users.uid, decoded.uid))
      .limit(1);

    if (existingByUid[0]) {
      const u = existingByUid[0];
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

    // Link by email if a user already exists with that email (preserve role/permissions).
    const existingByEmail = await db
      .select()
      .from(users)
      .where(eq(users.email, email))
      .limit(1);
    if (existingByEmail[0]) {
      const u = existingByEmail[0];
      const updated = await db
        .update(users)
        .set({ uid: decoded.uid, email, name, avatarUrl })
        .where(eq(users.id, u.id))
        .returning();
      const linked = updated[0];
      return {
        id: linked.id,
        uid: linked.uid,
        email: linked.email,
        name: linked.name,
        phone: linked.phone,
        role: linked.role,
        permissions: resolveEffectivePermissions(linked.role, linked.permissions),
        isDemo: linked.isDemo,
        avatarUrl: linked.avatarUrl,
      };
    }

    const upserted = await db
      .insert(users)
      .values({
        uid: decoded.uid,
        email,
        name,
        avatarUrl,
        role: 'customer',
        permissions: DEFAULT_CUSTOMER_PERMISSIONS,
        isDemo: false,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email, name, avatarUrl },
      })
      .returning();

    const u = upserted[0];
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
