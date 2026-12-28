export type Language = 'en' | 'bn';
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
export type ReturnStatus = 'pending' | 'approved' | 'rejected';
export type BoostZone = 'hero_banner' | 'flash_sale' | 'featured_product' | 'category_spotlight';
export type BoostStatus = 'pending' | 'active' | 'rejected' | 'expired';

export interface UserPermissions {
  canManageProducts: boolean;
  canManageCategories: boolean;
  canManageOrders: boolean;
  canViewReports: boolean;
  canDeleteRecords: boolean;
}

export interface ProductSpec {
  labelEn: string;
  labelBn: string;
  value: string;
}

export interface ProductVariantDTO {
  id: number;
  productId: number;
  label: string;
  attributeType: string;
  sku: string;
  priceDelta: number;
  stockQty: number;
}

export interface CategoryDTO {
  id: number;
  slug: string;
  nameEn: string;
  nameBn: string;
  parentId: number | null;
  iconName: string;
  descriptionEn: string;
  descriptionBn: string;
  metaTitle?: string;
  metaDescription?: string;
  metaKeywords?: string;
  sortOrder: number;
  commissionPercent?: number | null;
  showOnHome: boolean;
  isActive: boolean;
}

export interface VendorDTO {
  id: number;
  userId: number | null;
  slug: string;
  shopName: string;
  ownerName: string;
  phone: string;
  email: string;
  address: string;
  district: string;
  nidOrTradeLicense?: string;
  nidNumber?: string;
  tradeLicenseNumber?: string;
  telegramChatId: string;
  status: VendorStatus;
  isVerified: boolean;
  commissionPercent: number;
  freeDeliveryMinOrder: number;
  insideDhakaFee: number;
  outsideDhakaFee: number;
  bannerNote: string;
  logoUrl?: string;
  adminNotes?: string;
  rejectionReason?: string;
  reviewedBy?: string;
  reviewedAt?: string | null;
  cityArea?: string;
  totalSold?: number;
  rating: number;
  productCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface VendorDocumentDTO {
  id: number;
  vendorId: number;
  docType: 'nid' | 'trade_license' | 'other';
  fileName: string;
  mimeType: string;
  fileSize: number;
  createdAt: string;
}

export interface VendorDetailDTO {
  vendor: VendorDTO & {
    linkedUser: {
      id: number;
      email: string;
      name: string;
      phone: string;
      role: UserRole;
      hasPassword: boolean;
      hasGoogle: boolean;
    } | null;
    documents: VendorDocumentDTO[];
  };
  wallet: {
    grossSales: number;
    totalCommission: number;
    totalEarning: number;
    pendingEscrow: number;
    totalRefunds: number;
    totalBoostSpend: number;
    totalPaidOut: number;
    netPayable: number;
  };
  summary: {
    productCount: number;
    activeProductCount: number;
    subOrderCount: number;
    deliveredSubOrderCount: number;
    pendingSubOrderCount: number;
  };
  recentProducts: Array<{
    id: number;
    nameEn: string;
    sku: string;
    regularPrice: number;
    salePrice: number | null;
    stockQty: number;
    approvalStatus: ApprovalStatus;
    isActive: boolean;
    createdAt: string;
  }>;
  recentSubOrders: Array<{
    id: number;
    subOrderCode: string;
    orderCode: string;
    customerName: string;
    subtotal: number;
    commissionAmount: number;
    vendorEarning: number;
    status: SubOrderStatus;
    createdAt: string;
  }>;
  payouts: Array<{
    id: number;
    amount: number;
    method: 'bkash' | 'nagad' | 'bank';
    reference: string;
    status: 'pending' | 'paid';
    note: string;
    createdAt: string;
    paidAt: string | null;
  }>;
  timeline: Array<{
    id: number;
    action: string;
    actorName: string;
    actorRole: string;
    summary: string;
    createdAt: string;
  }>;
}

export interface PublicVendorDTO {
  id: number;
  slug: string;
  shopName: string;
  isVerified: boolean;
  rating: number;
  totalSold: number;
  cityArea: string;
  freeDeliveryMinOrder: number;
  insideDhakaFee: number;
  outsideDhakaFee: number;
  bannerNote: string;
  logoUrl?: string;
  productCount: number;
}

export interface VendorSubOrderItemDTO {
  productId: number | null;
  nameEn: string;
  sku: string;
  variantLabel: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

export interface VendorSubOrderDTO {
  id: number;
  orderId: number;
  subOrderCode: string;
  vendorId: number;
  vendorShopName?: string;
  subtotal: number;
  commissionPercent: number;
  commissionAmount: number;
  vendorEarning: number;
  deliveryFee: number;
  freeDeliveryApplied: boolean;
  customerName: string;
  customerPhone: string;
  shippingAddress: string;
  district: string;
  area: DeliveryArea;
  status: SubOrderStatus;
  courierName?: string;
  courierConsignmentId?: string;
  trackingCode?: string;
  courierCharge?: number;
  rtoStatus?: RtoStatus;
  codSettlementStatus?: CodSettlementStatus;
  codSettledAt?: string | null;
  shippedAt?: string | null;
  deliveredAt?: string | null;
  walletCredited?: boolean;
  paymentMethod?: string;
  paymentStatus?: string;
  trxId?: string | null;
  itemsJson: VendorSubOrderItemDTO[];
  createdAt: string;
  updatedAt: string;
}

export interface VendorPayoutDTO {
  id: number;
  vendorId: number;
  vendorShopName?: string;
  amount: number;
  method: 'bkash' | 'nagad' | 'bank';
  reference: string;
  status: 'pending' | 'paid';
  note: string;
  createdAt: string;
  paidAt: string | null;
}

export interface NotificationLogDTO {
  id: number;
  vendorId: number | null;
  vendorShopName?: string;
  orderId: number | null;
  subOrderCode: string;
  channel: string;
  recipientChatId: string;
  payloadText: string;
  deliveryMode: 'simulated' | 'webhook';
  status: 'sent' | 'logged' | 'failed';
  createdAt: string;
}

export interface TelegramSettingsDTO {
  botToken: string;
  webhookEnabled: boolean;
  defaultCommissionPercent: number;
}

export interface BrandDTO {
  id: number;
  slug: string;
  name: string;
  country: string;
  logoUrl?: string;
  isFeatured: boolean;
}

export interface ProductDTO {
  id: number;
  slug: string;
  sku: string;
  modelName?: string;
  nameEn: string;
  nameBn: string;
  shortDescEn: string;
  shortDescBn: string;
  descriptionEn: string;
  descriptionBn: string;
  categoryId: number;
  categoryNameEn?: string;
  categoryNameBn?: string;
  categorySlug?: string;
  parentCategorySlug?: string;
  brandId: number | null;
  brandName?: string;
  vendorId?: number | null;
  vendorShopName?: string;
  vendorSlug?: string;
  vendorVerified?: boolean;
  vendorRating?: number;
  vendorTotalSold?: number;
  vendorCityArea?: string;
  vendorFreeDeliveryMin?: number;
  vendorInsideDhakaFee?: number;
  vendorOutsideDhakaFee?: number;
  sponsoredZone?: BoostZone | null;
  sponsoredSlotId?: number | null;
  isSponsored?: boolean;
  regularPrice: number;
  salePrice: number | null;
  costPrice?: number | null;
  purchasePrice?: number | null;
  stockQty: number;
  lowStockThreshold: number;
  primaryImage: string | null;
  galleryImages: string[];
  svgKind: string;
  specs: ProductSpec[];
  tags?: string[];
  warrantyType?: string;
  warrantyDuration?: string;
  warrantyTextEn: string;
  warrantyTextBn: string;
  weightKg?: string;
  seoTitle: string;
  seoDescription: string;
  metaKeywords?: string;
  approvalStatus: ApprovalStatus;
  isFeatured: boolean;
  isActive: boolean;
  isDeleted?: boolean;
  deletedAt?: string | null;
  variants: ProductVariantDTO[];
}

export interface ProductQuestionDTO {
  id: number;
  productId: number;
  productNameEn?: string;
  productSlug?: string;
  vendorId?: number | null;
  vendorShopName?: string;
  customerName: string;
  questionText: string;
  rating: number;
  replyText: string;
  repliedBy: string;
  status: 'open' | 'answered';
  repliedAt: string | null;
  createdAt: string;
}

export interface ProductReviewDTO {
  id: number;
  productId: number;
  vendorId: number | null;
  customerName: string;
  rating: number;
  comment: string;
  photoUrl: string;
  isVerifiedPurchase: boolean;
  createdAt: string;
}

export interface ReturnRequestDTO {
  id: number;
  orderId: number;
  orderCode?: string;
  subOrderId: number | null;
  subOrderCode?: string;
  vendorId: number | null;
  vendorShopName?: string;
  customerName: string;
  reason: string;
  details: string;
  photoUrl: string;
  refundAmount: number;
  status: ReturnStatus;
  adminNote: string;
  resolvedBy: string;
  createdAt: string;
  resolvedAt: string | null;
}

export interface SponsoredSlotDTO {
  id: number;
  vendorId: number;
  vendorShopName?: string;
  vendorSlug?: string;
  vendorVerified?: boolean;
  vendorCityArea?: string;
  productId: number;
  productNameEn?: string;
  productNameBn?: string;
  productSlug?: string;
  productImage?: string | null;
  productRegularPrice?: number;
  productSalePrice?: number | null;
  productStockQty?: number;
  zone: BoostZone;
  categoryId: number | null;
  categorySlug?: string;
  categoryNameEn?: string;
  durationDays: number;
  feeAmount: number;
  paymentMethod: 'wallet' | 'bkash' | 'nagad';
  paymentRef: string;
  bannerTitle: string;
  bannerSubtitle: string;
  bannerImageUrl: string;
  status: BoostStatus;
  startDate: string | null;
  endDate: string | null;
  viewsCount: number;
  attributedOrders: number;
  adminNote: string;
  createdAt: string;
}

export interface BoostPricingMatrix {
  hero_banner: { '3': number; '7': number; '30': number };
  flash_sale: { '3': number; '7': number; '30': number };
  featured_product: { '3': number; '7': number; '30': number };
  category_spotlight: { '3': number; '7': number; '30': number };
}

export interface CouponDTO {
  id: number;
  code: string;
  vendorId: number | null;
  vendorShopName?: string | null;
  discountPercent: number;
  minOrderAmount: number;
  maxDiscount: number | null;
  isActive: boolean;
  descriptionEn: string;
  descriptionBn: string;
}

export type BannerBadgeType = 'official' | 'seasonal' | 'vendor' | 'sponsored';

export interface BannerDTO {
  id: number;
  badgeType?: BannerBadgeType;
  kickerEn: string;
  kickerBn: string;
  titleEn: string;
  titleBn: string;
  subtitleEn: string;
  subtitleBn: string;
  ctaLabelEn: string;
  ctaLabelBn: string;
  ctaTarget: string;
  secondaryCtaLabelEn: string;
  secondaryCtaLabelBn: string;
  secondaryCtaTarget: string;
  imageUrl: string;
  discountNoteEn: string;
  discountNoteBn: string;
  sortOrder: number;
  isActive: boolean;
}

export interface TrustBadgeItem {
  id: string;
  icon: string;
  titleEn: string;
  titleBn: string;
  subtitleEn: string;
  subtitleBn: string;
  enabled: boolean;
}

export interface PromoSettings {
  enabled: boolean;
  textEn: string;
  textBn: string;
  couponCode: string;
  dhakaFee: number;
  outsideDhakaFee: number;
  freeDhakaThreshold: number;
  taglineEn: string;
  taglineBn: string;
  supportPhone: string;
  supportEmail: string;
  address: string;
  bkashNumber: string;
  nagadNumber: string;
  rocketNumber: string;
  // Compliance & Guest Checkout
  dbidNumber?: string;
  tradeLicenseRef?: string;
  tinRef?: string;
  officialHotline?: string;
  supportHoursEn?: string;
  supportHoursBn?: string;
  allowGuestCheckout?: boolean;
  duplicateOrderCooldownMin?: number;
  // Public Marketing IDs (safe for storefront injection)
  ga4MeasurementId?: string;
  gtmContainerId?: string;
  metaPixelId?: string;
  // Policy overrides (EN / BN)
  policies?: PolicyTemplatesDTO;
}

export interface CartItem {
  productId: number;
  variantId: number | null;
  slug: string;
  nameEn: string;
  nameBn: string;
  sku: string;
  variantLabel: string;
  unitPrice: number;
  regularPrice: number;
  quantity: number;
  maxStock: number;
  primaryImage: string | null;
  svgKind: string;
  vendorId?: number | null;
  vendorShopName?: string;
  vendorFreeDeliveryMin?: number;
  vendorInsideDhakaFee?: number;
  vendorOutsideDhakaFee?: number;
}

export interface UserDTO {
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

export interface AddressDTO {
  id: number;
  label: string;
  recipientName: string;
  phone: string;
  area: DeliveryArea;
  district: string;
  addressLine: string;
  isDefault: boolean;
}

export interface OrderItemDTO {
  id: number;
  productId: number | null;
  productNameEn: string;
  productNameBn: string;
  sku: string;
  variantLabel: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

export interface OrderDTO {
  id: number;
  orderCode: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  shippingAddress: string;
  district: string;
  area: DeliveryArea;
  subtotal: number;
  discountAmount: number;
  deliveryFee: number;
  totalAmount: number;
  couponCode: string | null;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paymentRef: string;
  trxVerified: boolean;
  trxVerifiedBy: string;
  deliveryAssignee: string;
  isGuest?: boolean;
  courierName?: string;
  courierConsignmentId?: string;
  trackingCode?: string;
  courierCharge?: number;
  rtoStatus?: RtoStatus;
  codSettlementStatus?: CodSettlementStatus;
  codSettledAt?: string | null;
  status: OrderStatus;
  notes: string;
  createdAt: string;
  items: OrderItemDTO[];
  subOrders?: Array<{
    id: number;
    subOrderCode: string;
    vendorId: number;
    vendorShopName: string;
    vendorSlug: string;
    status: SubOrderStatus;
    courierName: string;
    courierConsignmentId?: string;
    trackingCode: string;
    courierCharge?: number;
    rtoStatus?: RtoStatus;
    codSettlementStatus?: CodSettlementStatus;
    shippedAt: string | null;
    deliveredAt: string | null;
  }>;
}

export interface AuditLogDTO {
  id: number;
  actorName: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  createdAt: string;
}

export interface RestockAlertDTO {
  id: number;
  productId: number;
  productNameEn?: string;
  productNameBn?: string;
  contactEmail: string;
  contactPhone: string;
  notified: boolean;
  createdAt: string;
}

export type AdminAnalyticsRange = '7d' | '30d' | '1y';

export interface AdminSubOrderRowDTO {
  id: number;
  orderId: number;
  orderCode: string;
  subOrderCode: string;
  vendorId: number;
  vendorShopName: string;
  customerName: string;
  customerPhone: string;
  district: string;
  area: DeliveryArea;
  courierName: string;
  trackingCode: string;
  subtotal: number;
  deliveryFee: number;
  totalAmount: number;
  commissionPercent: number;
  commissionAmount: number;
  vendorEarning: number;
  status: SubOrderStatus;
  parentStatus: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: string;
  paymentRef: string;
  trxVerified: boolean;
  itemCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminTopVendorDTO {
  id: number;
  shopName: string;
  slug: string;
  cityArea: string;
  rating: number;
  totalSold: number;
  grossSales: number;
  commissionEarned: number;
  isVerified: boolean;
}

export interface AdminOverviewDTO {
  totalSales: number | null;
  grossRevenueTrendPct: number | null;
  salesCommissionEarned: number | null;
  boostRevenueEarned: number | null;
  platformCommissionEarned: number | null;
  orderCount: number;
  pendingOrders: number;
  pendingSubOrdersCount: number;
  pendingOrdersCombined: number;
  activeVendorsCount: number;
  pendingVendorApprovalsCount: number;
  pendingBoostRequestsCount: number;
  pendingRefundsCount: number;
  activeBoostSlotsCount: number;
  boostTotalViews: number;
  boostTotalOrders: number;
  lowStockCount: number;
  outOfStockCount: number;
  activeCustomers: number;
  openQuestions: number;
  draftProducts: number;
  analyticsRange: AdminAnalyticsRange;
  revenueByDay: Array<{ label: string; revenue: number; commission: number; orders: number }>;
  ordersByStatus: Array<{ status: OrderStatus; count: number }>;
  lowStockProducts: ProductDTO[];
  topVendors: AdminTopVendorDTO[];
  recentSubOrders: AdminSubOrderRowDTO[];
}

export interface PolicyTemplatesDTO {
  termsEn: string;
  termsBn: string;
  deliveryEn: string;
  deliveryBn: string;
  returnRefundEn: string;
  returnRefundBn: string;
  afterSalesEn: string;
  afterSalesBn: string;
}

export interface StockHistoryDTO {
  id: number;
  productId: number;
  variantId: number | null;
  productNameEn: string;
  sku: string;
  changeType: StockChangeType;
  qtyChange: number;
  previousQty: number;
  newQty: number;
  actorName: string;
  note: string;
  createdAt: string;
}

export interface OrderTimelineDTO {
  id: number;
  orderId: number;
  subOrderId: number | null;
  eventType: OrderTimelineEventType;
  actorName: string;
  actorRole: string;
  summary: string;
  metaJson: Record<string, unknown>;
  createdAt: string;
}

export interface AbandonedCartDTO {
  id: number;
  sessionKey: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  district: string;
  itemsJson: Array<{
    productId: number;
    nameEn: string;
    sku: string;
    quantity: number;
    unitPrice: number;
    variantLabel?: string;
  }>;
  subtotal: number;
  status: 'abandoned' | 'contacted' | 'recovered';
  lastSeenAt: string;
  createdAt: string;
}

export interface IntegrationsSettingsDTO {
  payments: {
    sslcommerz: { enabled: boolean; mode: 'sandbox' | 'live'; storeId: string; storePasswordMasked: string; storePassword?: string };
    shurjopay: { enabled: boolean; mode: 'sandbox' | 'live'; username: string; passwordMasked: string; password?: string; prefix: string };
    aamarpay: { enabled: boolean; mode: 'sandbox' | 'live'; storeId: string; signatureKeyMasked: string; signatureKey?: string };
  };
  couriers: {
    steadfast: { enabled: boolean; mode: 'sandbox' | 'live'; apiKeyMasked: string; secretKeyMasked: string; apiKey?: string; secretKey?: string; insideDhakaCharge: number; outsideDhakaCharge: number };
    pathao: { enabled: boolean; mode: 'sandbox' | 'live'; clientId: string; clientSecretMasked: string; clientSecret?: string; storeId: string; insideDhakaCharge: number; outsideDhakaCharge: number };
    redx: { enabled: boolean; mode: 'sandbox' | 'live'; accessTokenMasked: string; accessToken?: string; insideDhakaCharge: number; outsideDhakaCharge: number };
  };
}

export interface PaymentTransactionDTO {
  id: number;
  transactionId: string;
  provider: PaymentMethod;
  orderId: number | null;
  orderCode: string;
  amount: number;
  currency: string;
  status: 'initiated' | 'paid' | 'failed' | 'refunded';
  mode: 'sandbox' | 'live';
  createdAt: string;
}

export interface MarketingSettingsDTO {
  ga4MeasurementId: string;
  gtmContainerId: string;
  metaPixelId: string;
  abandonedCartMinutes: number;
  whatsappFollowupTemplate: string;
}

export interface SecuritySettingsDTO {
  requireAdmin2FA: boolean;
  maxFailedLogins: number;
  lockoutMinutes: number;
  passwordMinLength: number;
  sessionTimeoutHours: number;
  duplicateOrderCooldownMin: number;
}

export interface ActiveSessionDTO {
  id: number;
  userId: number;
  userName: string;
  userEmail: string;
  userRole: UserRole;
  ipAddress: string;
  userAgent: string;
  lastActiveAt: string;
  expiresAt: string;
  createdAt: string;
  isCurrent: boolean;
}

export interface LoginAttemptDTO {
  id: number;
  identifier: string;
  ipAddress: string;
  success: boolean;
  reason: string;
  createdAt: string;
}

export interface SystemHealthDTO {
  status: 'healthy' | 'degraded';
  dbConnected: boolean;
  dbLatencyMs: number;
  uptimeSeconds: number;
  memoryUsedMb: number;
  memoryTotalMb: number;
  nodeVersion: string;
  tableCounts: Record<string, number>;
  recentErrors: AuditLogDTO[];
  opsSettings: SystemOpsSettingsDTO;
  checkedAt: string;
}

export interface SystemOpsSettingsDTO {
  domainName: string;
  domainExpiryDate: string;
  sslExpiryDate: string;
  storageProvider: string;
  storageStatusNote: string;
  backupSchedule: 'daily' | 'weekly' | 'manual';
  offsiteBackupLocation: string;
  offsiteBackupStatus: 'configured' | 'pending' | 'warning';
  lastRestoreTestDate: string;
  lastBackupAt: string;
  failedBackupAlert: boolean;
  failedBackupMessage: string;
}

export type ActiveRoute =
  | { view: 'home' }
  | { view: 'catalog'; categorySlug?: string; brandSlug?: string; vendorSlug?: string; searchQuery?: string }
  | { view: 'product'; slug: string }
  | { view: 'checkout' }
  | { view: 'sellers' }
  | { view: 'seller'; slug: string }
  | { view: 'become_vendor' }
  | { view: 'vendor_invite'; token: string }
  | { view: 'info'; slug: string }
  | { view: 'dashboard'; tab?: 'orders' | 'addresses' | 'wishlist' | 'alerts' | 'returns' | 'profile' }
  | { view: 'vendor'; tab?: 'overview' | 'orders' | 'products' | 'qa' | 'qa_coupons' | 'boost' | 'coupons' | 'wallet' | 'delivery_telegram' | 'settings' }
  | { view: 'admin'; tab?: 'overview' | 'orders' | 'products' | 'taxonomy' | 'vendors' | 'boosts' | 'returns' | 'users' | 'audit' | 'settings' | 'integrations' | 'marketing' | 'security' | 'health' | 'backups' | 'docs' | 'cms' | 'questions' | 'notifications' }
  | { view: 'moderator'; tab?: 'orders' | 'products' | 'questions' | 'returns' | 'restock' };
