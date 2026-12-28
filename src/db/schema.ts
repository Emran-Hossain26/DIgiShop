import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export type UserRole = 'customer' | 'vendor' | 'staff' | 'moderator' | 'admin';
export type VendorStatus = 'pending' | 'approved' | 'suspended' | 'rejected';
export type OrderStatus = 'pending' | 'confirmed' | 'shipped' | 'delivered' | 'cancelled';
export type SubOrderStatus = 'pending' | 'accepted' | 'packed' | 'shipped' | 'delivered' | 'cancelled';
export type PaymentMethod = 'cod' | 'bkash' | 'nagad' | 'rocket' | 'sslcommerz' | 'shurjopay' | 'aamarpay';
export type PaymentStatus = 'pending' | 'paid' | 'failed';
export type DeliveryArea = 'inside_dhaka' | 'outside_dhaka';
export type ApprovalStatus = 'published' | 'draft' | 'pending_approval' | 'out_of_stock';
export type RtoStatus = 'none' | 'initiated' | 'in_transit' | 'returned';
export type CodSettlementStatus = 'pending_settlement' | 'settled' | 'disputed' | 'not_applicable';
export type StockChangeType = 'STOCK_IN' | 'STOCK_OUT' | 'ORDER_DEDUCT' | 'RETURN_RESTORE' | 'MANUAL_ADJUST';
export type OrderTimelineEventType =
  | 'CREATED'
  | 'EDITED'
  | 'PAYMENT_VERIFIED'
  | 'STATUS_CHANGED'
  | 'COURIER_BOOKED'
  | 'RTO_UPDATED'
  | 'COD_SETTLED'
  | 'REFUNDED';

export interface ProductSpec {
  labelEn: string;
  labelBn: string;
  value: string;
}

export interface UserPermissions {
  canManageProducts: boolean;
  canManageCategories: boolean;
  canManageOrders: boolean;
  canViewReports: boolean;
  canDeleteRecords: boolean;
}

export const DEFAULT_CUSTOMER_PERMISSIONS: UserPermissions = {
  canManageProducts: false,
  canManageCategories: false,
  canManageOrders: false,
  canViewReports: false,
  canDeleteRecords: false,
};

export const DEFAULT_MODERATOR_PERMISSIONS: UserPermissions = {
  canManageProducts: true,
  canManageCategories: false,
  canManageOrders: true,
  canViewReports: false,
  canDeleteRecords: false,
};

export const DEFAULT_STAFF_PERMISSIONS: UserPermissions = {
  canManageProducts: false,
  canManageCategories: false,
  canManageOrders: true,
  canViewReports: false,
  canDeleteRecords: false,
};

export const DEFAULT_VENDOR_PERMISSIONS: UserPermissions = {
  canManageProducts: true,
  canManageCategories: false,
  canManageOrders: true,
  canViewReports: false,
  canDeleteRecords: false,
};

export const DEFAULT_ADMIN_PERMISSIONS: UserPermissions = {
  canManageProducts: true,
  canManageCategories: true,
  canManageOrders: true,
  canViewReports: true,
  canDeleteRecords: true,
};

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  firebaseUid: text('firebase_uid'),
  email: text('email').notNull().unique(),
  name: text('name').notNull(),
  phone: text('phone').notNull().default(''),
  role: text('role').$type<UserRole>().notNull().default('customer'),
  permissions: jsonb('permissions')
    .$type<UserPermissions>()
    .notNull()
    .default(DEFAULT_CUSTOMER_PERMISSIONS),
  isDemo: boolean('is_demo').notNull().default(false),
  avatarUrl: text('avatar_url'),
  passwordHash: text('password_hash').notNull().default(''),
  totpSecret: text('totp_secret').notNull().default(''),
  totpEnabled: boolean('totp_enabled').notNull().default(false),
  failedLoginAttempts: integer('failed_login_attempts').notNull().default(0),
  lockedUntil: timestamp('locked_until'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const authSessions = pgTable('auth_sessions', {
  id: serial('id').primaryKey(),
  token: text('token').notNull().unique(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  ipAddress: text('ip_address').notNull().default(''),
  userAgent: text('user_agent').notNull().default(''),
  lastActiveAt: timestamp('last_active_at').defaultNow().notNull(),
  revokedAt: timestamp('revoked_at'),
  expiresAt: timestamp('expires_at').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const passwordResetTokens = pgTable('password_reset_tokens', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  tokenHash: text('token_hash').notNull().unique(),
  expiresAt: timestamp('expires_at').notNull(),
  usedAt: timestamp('used_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const categories = pgTable('categories', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  nameEn: text('name_en').notNull(),
  nameBn: text('name_bn').notNull(),
  parentId: integer('parent_id'),
  iconName: text('icon_name').notNull().default('Package'),
  descriptionEn: text('description_en').notNull().default(''),
  descriptionBn: text('description_bn').notNull().default(''),
  metaTitle: text('meta_title').notNull().default(''),
  metaDescription: text('meta_description').notNull().default(''),
  metaKeywords: text('meta_keywords').notNull().default(''),
  sortOrder: integer('sort_order').notNull().default(0),
  commissionPercent: integer('commission_percent'),
  showOnHome: boolean('show_on_home').notNull().default(true),
  isActive: boolean('is_active').notNull().default(true),
});

export const vendors = pgTable('vendors', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  slug: text('slug').notNull().unique(),
  shopName: text('shop_name').notNull(),
  ownerName: text('owner_name').notNull(),
  phone: text('phone').notNull(),
  email: text('email').notNull(),
  address: text('address').notNull().default(''),
  district: text('district').notNull().default('Dhaka'),
  nidOrTradeLicense: text('nid_or_trade_license').notNull().default(''),
  nidNumber: text('nid_number').notNull().default(''),
  tradeLicenseNumber: text('trade_license_number').notNull().default(''),
  telegramChatId: text('telegram_chat_id').notNull().default(''),
  status: text('status').$type<VendorStatus>().notNull().default('pending'),
  isVerified: boolean('is_verified').notNull().default(false),
  commissionPercent: integer('commission_percent').notNull().default(10),
  freeDeliveryMinOrder: integer('free_delivery_min_order').notNull().default(2000),
  insideDhakaFee: integer('inside_dhaka_fee').notNull().default(70),
  outsideDhakaFee: integer('outside_dhaka_fee').notNull().default(130),
  bannerNote: text('banner_note').notNull().default(''),
  logoUrl: text('logo_url').notNull().default(''),
  adminNotes: text('admin_notes').notNull().default(''),
  rejectionReason: text('rejection_reason').notNull().default(''),
  reviewedBy: text('reviewed_by').notNull().default(''),
  reviewedAt: timestamp('reviewed_at'),
  cityArea: text('city_area').notNull().default('Dhaka'),
  totalSold: integer('total_sold').notNull().default(0),
  rating: integer('rating').notNull().default(5),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const vendorDocuments = pgTable('vendor_documents', {
  id: serial('id').primaryKey(),
  vendorId: integer('vendor_id')
    .references(() => vendors.id, { onDelete: 'cascade' })
    .notNull(),
  docType: text('doc_type').$type<'nid' | 'trade_license' | 'other'>().notNull().default('other'),
  fileName: text('file_name').notNull(),
  mimeType: text('mime_type').notNull(),
  fileSize: integer('file_size').notNull().default(0),
  dataBase64: text('data_base64').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const vendorTokens = pgTable('vendor_tokens', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  vendorId: integer('vendor_id').references(() => vendors.id, { onDelete: 'cascade' }),
  purpose: text('purpose').$type<'application_link' | 'set_password'>().notNull(),
  tokenHash: text('token_hash').notNull().unique(),
  expiresAt: timestamp('expires_at').notNull(),
  usedAt: timestamp('used_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const brands = pgTable('brands', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  country: text('country').notNull().default(''),
  logoUrl: text('logo_url').notNull().default(''),
  isFeatured: boolean('is_featured').notNull().default(false),
});

export const products = pgTable('products', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  sku: text('sku').notNull().unique(),
  modelName: text('model_name').notNull().default(''),
  nameEn: text('name_en').notNull(),
  nameBn: text('name_bn').notNull(),
  shortDescEn: text('short_desc_en').notNull().default(''),
  shortDescBn: text('short_desc_bn').notNull().default(''),
  descriptionEn: text('description_en').notNull().default(''),
  descriptionBn: text('description_bn').notNull().default(''),
  categoryId: integer('category_id')
    .references(() => categories.id, { onDelete: 'restrict' })
    .notNull(),
  brandId: integer('brand_id').references(() => brands.id, { onDelete: 'set null' }),
  vendorId: integer('vendor_id').references(() => vendors.id, { onDelete: 'set null' }),
  regularPrice: integer('regular_price').notNull(),
  salePrice: integer('sale_price'),
  costPrice: integer('cost_price'),
  purchasePrice: integer('purchase_price'),
  stockQty: integer('stock_qty').notNull().default(0),
  lowStockThreshold: integer('low_stock_threshold').notNull().default(5),
  primaryImage: text('primary_image'),
  galleryImages: jsonb('gallery_images').$type<string[]>().notNull().default([]),
  svgKind: text('svg_kind').notNull().default('charger'),
  specs: jsonb('specs').$type<ProductSpec[]>().notNull().default([]),
  tags: jsonb('tags').$type<string[]>().notNull().default([]),
  warrantyType: text('warranty_type').notNull().default('Official Warranty'),
  warrantyDuration: text('warranty_duration').notNull().default('12 Months'),
  warrantyTextEn: text('warranty_text_en').notNull().default('12 Months Official Warranty'),
  warrantyTextBn: text('warranty_text_bn').notNull().default('১২ মাসের অফিসিয়াল ওয়ারেন্টি'),
  weightKg: text('weight_kg').notNull().default(''),
  seoTitle: text('seo_title').notNull().default(''),
  seoDescription: text('seo_description').notNull().default(''),
  metaKeywords: text('meta_keywords').notNull().default(''),
  approvalStatus: text('approval_status').$type<ApprovalStatus>().notNull().default('published'),
  isFeatured: boolean('is_featured').notNull().default(false),
  isActive: boolean('is_active').notNull().default(true),
  isDeleted: boolean('is_deleted').notNull().default(false),
  deletedAt: timestamp('deleted_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const productVariants = pgTable('product_variants', {
  id: serial('id').primaryKey(),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  label: text('label').notNull(),
  attributeType: text('attribute_type').notNull().default('Color'),
  sku: text('sku').notNull(),
  priceDelta: integer('price_delta').notNull().default(0),
  stockQty: integer('stock_qty').notNull().default(0),
});

export const productQuestions = pgTable('product_questions', {
  id: serial('id').primaryKey(),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  vendorId: integer('vendor_id').references(() => vendors.id, { onDelete: 'set null' }),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  customerName: text('customer_name').notNull(),
  questionText: text('question_text').notNull(),
  rating: integer('rating').notNull().default(5),
  replyText: text('reply_text').notNull().default(''),
  repliedBy: text('replied_by').notNull().default(''),
  isPublic: boolean('is_public').notNull().default(true),
  status: text('status').$type<'open' | 'answered'>().notNull().default('open'),
  repliedAt: timestamp('replied_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const productReviews = pgTable('product_reviews', {
  id: serial('id').primaryKey(),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  vendorId: integer('vendor_id').references(() => vendors.id, { onDelete: 'set null' }),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  orderId: integer('order_id').references(() => orders.id, { onDelete: 'set null' }),
  subOrderId: integer('sub_order_id').references(() => vendorSubOrders.id, { onDelete: 'set null' }),
  customerName: text('customer_name').notNull(),
  rating: integer('rating').notNull().default(5),
  comment: text('comment').notNull().default(''),
  photoUrl: text('photo_url').notNull().default(''),
  isVerifiedPurchase: boolean('is_verified_purchase').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const addresses = pgTable('addresses', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  label: text('label').notNull().default('Home'),
  recipientName: text('recipient_name').notNull(),
  phone: text('phone').notNull(),
  area: text('area').$type<DeliveryArea>().notNull().default('inside_dhaka'),
  district: text('district').notNull().default('Dhaka'),
  addressLine: text('address_line').notNull(),
  isDefault: boolean('is_default').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const wishlists = pgTable(
  'wishlists',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('wishlists_user_product_uidx').on(table.userId, table.productId)],
);

export const restockAlerts = pgTable('restock_alerts', {
  id: serial('id').primaryKey(),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  contactEmail: text('contact_email').notNull().default(''),
  contactPhone: text('contact_phone').notNull().default(''),
  notified: boolean('notified').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const coupons = pgTable('coupons', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  vendorId: integer('vendor_id').references(() => vendors.id, { onDelete: 'cascade' }),
  discountPercent: integer('discount_percent').notNull(),
  minOrderAmount: integer('min_order_amount').notNull().default(0),
  maxDiscount: integer('max_discount'),
  isActive: boolean('is_active').notNull().default(true),
  descriptionEn: text('description_en').notNull().default(''),
  descriptionBn: text('description_bn').notNull().default(''),
});

export const orders = pgTable('orders', {
  id: serial('id').primaryKey(),
  orderCode: text('order_code').notNull().unique(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  customerName: text('customer_name').notNull(),
  customerPhone: text('customer_phone').notNull(),
  customerEmail: text('customer_email').notNull().default(''),
  shippingAddress: text('shipping_address').notNull(),
  district: text('district').notNull().default('Dhaka'),
  area: text('area').$type<DeliveryArea>().notNull().default('inside_dhaka'),
  subtotal: integer('subtotal').notNull(),
  discountAmount: integer('discount_amount').notNull().default(0),
  deliveryFee: integer('delivery_fee').notNull(),
  totalAmount: integer('total_amount').notNull(),
  couponCode: text('coupon_code'),
  paymentMethod: text('payment_method').$type<PaymentMethod>().notNull().default('cod'),
  paymentStatus: text('payment_status').$type<PaymentStatus>().notNull().default('pending'),
  paymentRef: text('payment_ref').notNull().default(''),
  trxVerified: boolean('trx_verified').notNull().default(false),
  trxVerifiedBy: text('trx_verified_by').notNull().default(''),
  deliveryAssignee: text('delivery_assignee').notNull().default(''),
  isGuest: boolean('is_guest').notNull().default(false),
  duplicateFingerprint: text('duplicate_fingerprint').notNull().default(''),
  courierName: text('courier_name').notNull().default(''),
  courierConsignmentId: text('courier_consignment_id').notNull().default(''),
  trackingCode: text('tracking_code').notNull().default(''),
  courierCharge: integer('courier_charge').notNull().default(0),
  rtoStatus: text('rto_status').$type<RtoStatus>().notNull().default('none'),
  codSettlementStatus: text('cod_settlement_status').$type<CodSettlementStatus>().notNull().default('pending_settlement'),
  codSettledAt: timestamp('cod_settled_at'),
  updatedBy: text('updated_by').notNull().default(''),
  status: text('status').$type<OrderStatus>().notNull().default('pending'),
  notes: text('notes').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const orderItems = pgTable('order_items', {
  id: serial('id').primaryKey(),
  orderId: integer('order_id')
    .references(() => orders.id, { onDelete: 'cascade' })
    .notNull(),
  productId: integer('product_id').references(() => products.id, { onDelete: 'set null' }),
  vendorId: integer('vendor_id').references(() => vendors.id, { onDelete: 'set null' }),
  productNameEn: text('product_name_en').notNull(),
  productNameBn: text('product_name_bn').notNull(),
  sku: text('sku').notNull(),
  variantLabel: text('variant_label').notNull().default(''),
  unitPrice: integer('unit_price').notNull(),
  quantity: integer('quantity').notNull(),
  lineTotal: integer('line_total').notNull(),
});

export interface SubOrderLineItem {
  productId: number | null;
  nameEn: string;
  sku: string;
  variantLabel: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

export const vendorSubOrders = pgTable('vendor_sub_orders', {
  id: serial('id').primaryKey(),
  orderId: integer('order_id')
    .references(() => orders.id, { onDelete: 'cascade' })
    .notNull(),
  subOrderCode: text('sub_order_code').notNull().unique(),
  vendorId: integer('vendor_id')
    .references(() => vendors.id, { onDelete: 'cascade' })
    .notNull(),
  subtotal: integer('subtotal').notNull(),
  commissionPercent: integer('commission_percent').notNull().default(10),
  commissionAmount: integer('commission_amount').notNull().default(0),
  vendorEarning: integer('vendor_earning').notNull().default(0),
  deliveryFee: integer('delivery_fee').notNull().default(0),
  freeDeliveryApplied: boolean('free_delivery_applied').notNull().default(false),
  customerName: text('customer_name').notNull(),
  customerPhone: text('customer_phone').notNull(),
  shippingAddress: text('shipping_address').notNull(),
  district: text('district').notNull().default('Dhaka'),
  area: text('area').$type<DeliveryArea>().notNull().default('inside_dhaka'),
  status: text('status').$type<SubOrderStatus>().notNull().default('pending'),
  courierName: text('courier_name').notNull().default(''),
  courierConsignmentId: text('courier_consignment_id').notNull().default(''),
  trackingCode: text('tracking_code').notNull().default(''),
  courierCharge: integer('courier_charge').notNull().default(0),
  rtoStatus: text('rto_status').$type<RtoStatus>().notNull().default('none'),
  codSettlementStatus: text('cod_settlement_status').$type<CodSettlementStatus>().notNull().default('pending_settlement'),
  codSettledAt: timestamp('cod_settled_at'),
  shippedAt: timestamp('shipped_at'),
  deliveredAt: timestamp('delivered_at'),
  walletCredited: boolean('wallet_credited').notNull().default(false),
  itemsJson: jsonb('items_json').$type<SubOrderLineItem[]>().notNull().default([]),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export type ReturnStatus = 'pending' | 'approved' | 'rejected';

export const returnRequests = pgTable('return_requests', {
  id: serial('id').primaryKey(),
  orderId: integer('order_id')
    .references(() => orders.id, { onDelete: 'cascade' })
    .notNull(),
  subOrderId: integer('sub_order_id').references(() => vendorSubOrders.id, { onDelete: 'set null' }),
  vendorId: integer('vendor_id').references(() => vendors.id, { onDelete: 'set null' }),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  customerName: text('customer_name').notNull(),
  reason: text('reason').notNull(),
  details: text('details').notNull().default(''),
  photoUrl: text('photo_url').notNull().default(''),
  refundAmount: integer('refund_amount').notNull().default(0),
  status: text('status').$type<ReturnStatus>().notNull().default('pending'),
  adminNote: text('admin_note').notNull().default(''),
  resolvedBy: text('resolved_by').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  resolvedAt: timestamp('resolved_at'),
});

export type BoostZone = 'hero_banner' | 'flash_sale' | 'featured_product' | 'category_spotlight';
export type BoostStatus = 'pending' | 'active' | 'rejected' | 'expired';

export const sponsoredSlots = pgTable('sponsored_slots', {
  id: serial('id').primaryKey(),
  vendorId: integer('vendor_id')
    .references(() => vendors.id, { onDelete: 'cascade' })
    .notNull(),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  zone: text('zone').$type<BoostZone>().notNull(),
  categoryId: integer('category_id').references(() => categories.id, { onDelete: 'set null' }),
  durationDays: integer('duration_days').notNull().default(7),
  feeAmount: integer('fee_amount').notNull().default(0),
  paymentMethod: text('payment_method').$type<'wallet' | 'bkash' | 'nagad'>().notNull().default('bkash'),
  paymentRef: text('payment_ref').notNull().default(''),
  bannerTitle: text('banner_title').notNull().default(''),
  bannerSubtitle: text('banner_subtitle').notNull().default(''),
  bannerImageUrl: text('banner_image_url').notNull().default(''),
  status: text('status').$type<BoostStatus>().notNull().default('pending'),
  startDate: timestamp('start_date'),
  endDate: timestamp('end_date'),
  viewsCount: integer('views_count').notNull().default(0),
  attributedOrders: integer('attributed_orders').notNull().default(0),
  adminNote: text('admin_note').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const vendorPayouts = pgTable('vendor_payouts', {
  id: serial('id').primaryKey(),
  vendorId: integer('vendor_id')
    .references(() => vendors.id, { onDelete: 'cascade' })
    .notNull(),
  amount: integer('amount').notNull(),
  method: text('method').$type<'bkash' | 'nagad' | 'bank'>().notNull().default('bkash'),
  reference: text('reference').notNull().default(''),
  status: text('status').$type<'pending' | 'paid'>().notNull().default('paid'),
  note: text('note').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  paidAt: timestamp('paid_at'),
});

export const notificationLogs = pgTable('notification_logs', {
  id: serial('id').primaryKey(),
  vendorId: integer('vendor_id').references(() => vendors.id, { onDelete: 'set null' }),
  orderId: integer('order_id').references(() => orders.id, { onDelete: 'set null' }),
  subOrderCode: text('sub_order_code').notNull().default(''),
  channel: text('channel').notNull().default('telegram'),
  recipientChatId: text('recipient_chat_id').notNull().default(''),
  payloadText: text('payload_text').notNull(),
  deliveryMode: text('delivery_mode').$type<'simulated' | 'webhook'>().notNull().default('simulated'),
  status: text('status').$type<'sent' | 'logged' | 'failed'>().notNull().default('logged'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const cmsBanners = pgTable('cms_banners', {
  id: serial('id').primaryKey(),
  badgeType: text('badge_type').$type<'official' | 'seasonal' | 'vendor' | 'sponsored'>().notNull().default('official'),
  kickerEn: text('kicker_en').notNull().default(''),
  kickerBn: text('kicker_bn').notNull().default(''),
  titleEn: text('title_en').notNull(),
  titleBn: text('title_bn').notNull(),
  subtitleEn: text('subtitle_en').notNull().default(''),
  subtitleBn: text('subtitle_bn').notNull().default(''),
  ctaLabelEn: text('cta_label_en').notNull().default('Shop Now'),
  ctaLabelBn: text('cta_label_bn').notNull().default('এখনই কিনুন'),
  ctaTarget: text('cta_target').notNull().default('all'),
  secondaryCtaLabelEn: text('secondary_cta_label_en').notNull().default('Browse Deals'),
  secondaryCtaLabelBn: text('secondary_cta_label_bn').notNull().default('অফার দেখুন'),
  secondaryCtaTarget: text('secondary_cta_target').notNull().default('deals'),
  imageUrl: text('image_url').notNull(),
  discountNoteEn: text('discount_note_en').notNull().default(''),
  discountNoteBn: text('discount_note_bn').notNull().default(''),
  sortOrder: integer('sort_order').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
});

export const siteSettings = pgTable('site_settings', {
  key: text('key').primaryKey(),
  valueJson: jsonb('value_json').$type<Record<string, unknown>>().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  actorUserId: integer('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
  actorName: text('actor_name').notNull(),
  actorRole: text('actor_role').notNull(),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id').notNull(),
  summary: text('summary').notNull(),
  diffJson: jsonb('diff_json').$type<Record<string, unknown>>().default({}),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const stockHistory = pgTable('stock_history', {
  id: serial('id').primaryKey(),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  variantId: integer('variant_id').references(() => productVariants.id, { onDelete: 'set null' }),
  productNameEn: text('product_name_en').notNull().default(''),
  sku: text('sku').notNull().default(''),
  changeType: text('change_type').$type<StockChangeType>().notNull(),
  qtyChange: integer('qty_change').notNull(),
  previousQty: integer('previous_qty').notNull(),
  newQty: integer('new_qty').notNull(),
  actorUserId: integer('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
  actorName: text('actor_name').notNull().default('System'),
  note: text('note').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const orderTimeline = pgTable('order_timeline', {
  id: serial('id').primaryKey(),
  orderId: integer('order_id')
    .references(() => orders.id, { onDelete: 'cascade' })
    .notNull(),
  subOrderId: integer('sub_order_id').references(() => vendorSubOrders.id, { onDelete: 'set null' }),
  eventType: text('event_type').$type<OrderTimelineEventType>().notNull(),
  actorName: text('actor_name').notNull().default('System'),
  actorRole: text('actor_role').notNull().default('system'),
  summary: text('summary').notNull(),
  metaJson: jsonb('meta_json').$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export interface AbandonedCartItem {
  productId: number;
  nameEn: string;
  sku: string;
  quantity: number;
  unitPrice: number;
  variantLabel?: string;
}

export const abandonedCarts = pgTable('abandoned_carts', {
  id: serial('id').primaryKey(),
  sessionKey: text('session_key').notNull().unique(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  customerName: text('customer_name').notNull().default(''),
  customerPhone: text('customer_phone').notNull().default(''),
  customerEmail: text('customer_email').notNull().default(''),
  district: text('district').notNull().default('Dhaka'),
  itemsJson: jsonb('items_json').$type<AbandonedCartItem[]>().notNull().default([]),
  subtotal: integer('subtotal').notNull().default(0),
  status: text('status').$type<'abandoned' | 'contacted' | 'recovered'>().notNull().default('abandoned'),
  recoveredOrderId: integer('recovered_order_id').references(() => orders.id, { onDelete: 'set null' }),
  lastSeenAt: timestamp('last_seen_at').defaultNow().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const paymentTransactions = pgTable('payment_transactions', {
  id: serial('id').primaryKey(),
  transactionId: text('transaction_id').notNull().unique(),
  provider: text('provider').$type<PaymentMethod>().notNull(),
  orderId: integer('order_id').references(() => orders.id, { onDelete: 'set null' }),
  orderCode: text('order_code').notNull().default(''),
  amount: integer('amount').notNull().default(0),
  currency: text('currency').notNull().default('BDT'),
  status: text('status').$type<'initiated' | 'paid' | 'failed' | 'refunded'>().notNull().default('initiated'),
  mode: text('mode').$type<'sandbox' | 'live'>().notNull().default('sandbox'),
  rawPayload: jsonb('raw_payload').$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const systemSettings = pgTable('system_settings', {
  key: text('key').primaryKey(),
  category: text('category').notNull().default('general'),
  valueJson: jsonb('value_json').$type<Record<string, unknown>>().notNull().default({}),
  isSecret: boolean('is_secret').notNull().default(false),
  updatedBy: text('updated_by').notNull().default('System'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const loginAttempts = pgTable('login_attempts', {
  id: serial('id').primaryKey(),
  identifier: text('identifier').notNull(),
  ipAddress: text('ip_address').notNull().default(''),
  success: boolean('success').notNull().default(false),
  reason: text('reason').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

