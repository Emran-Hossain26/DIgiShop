export type Language = 'en' | 'bn';
export type UserRole = 'customer' | 'vendor' | 'staff' | 'moderator' | 'admin';
export type VendorStatus = 'pending' | 'approved' | 'suspended';
export type OrderStatus = 'pending' | 'confirmed' | 'shipped' | 'delivered' | 'cancelled';
export type SubOrderStatus = 'pending' | 'accepted' | 'packed' | 'shipped' | 'delivered' | 'cancelled';
export type PaymentMethod = 'cod' | 'bkash' | 'nagad' | 'rocket' | 'sslcommerz';
export type PaymentStatus = 'pending' | 'paid' | 'failed';
export type DeliveryArea = 'inside_dhaka' | 'outside_dhaka';
export type ApprovalStatus = 'published' | 'draft' | 'pending_approval' | 'out_of_stock';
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
  telegramChatId: string;
  status: VendorStatus;
  isVerified: boolean;
  commissionPercent: number;
  freeDeliveryMinOrder: number;
  insideDhakaFee: number;
  outsideDhakaFee: number;
  bannerNote: string;
  cityArea?: string;
  totalSold?: number;
  rating: number;
  productCount?: number;
  createdAt?: string;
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
  trackingCode?: string;
  shippedAt?: string | null;
  deliveredAt?: string | null;
  walletCredited?: boolean;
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
  approvalStatus: ApprovalStatus;
  isFeatured: boolean;
  isActive: boolean;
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

export interface BannerDTO {
  id: number;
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
    trackingCode: string;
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

export interface AdminOverviewDTO {
  totalSales: number | null;
  orderCount: number;
  pendingOrders: number;
  lowStockCount: number;
  outOfStockCount: number;
  activeCustomers: number;
  openQuestions: number;
  draftProducts: number;
  revenueByDay: Array<{ label: string; revenue: number; orders: number }>;
  ordersByStatus: Array<{ status: OrderStatus; count: number }>;
  lowStockProducts: ProductDTO[];
}

export type ActiveRoute =
  | { view: 'home' }
  | { view: 'catalog'; categorySlug?: string; brandSlug?: string; vendorSlug?: string; searchQuery?: string }
  | { view: 'product'; slug: string }
  | { view: 'checkout' }
  | { view: 'sellers' }
  | { view: 'seller'; slug: string }
  | { view: 'become_vendor' }
  | { view: 'info'; slug: string }
  | { view: 'dashboard'; tab?: 'orders' | 'addresses' | 'wishlist' | 'alerts' | 'returns' | 'profile' }
  | { view: 'vendor'; tab?: 'overview' | 'orders' | 'products' | 'qa' | 'boost' | 'coupons' | 'wallet' | 'settings' }
  | { view: 'admin'; tab?: 'overview' | 'products' | 'taxonomy' | 'orders' | 'vendors' | 'boosts' | 'returns' | 'cms' | 'users' | 'audit' | 'questions' | 'notifications' }
  | { view: 'moderator'; tab?: 'orders' | 'products' | 'questions' | 'returns' | 'restock' };
