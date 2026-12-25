import type { DeliveryArea } from './types.ts';

export interface DeliverableLineItem {
  vendorId?: number | null;
  vendorShopName?: string;
  vendorFreeDeliveryMin?: number;
  vendorInsideDhakaFee?: number;
  vendorOutsideDhakaFee?: number;
  unitPrice: number;
  quantity: number;
}

export interface PlatformDeliveryConfig {
  dhakaFee: number;
  outsideDhakaFee: number;
  freeDhakaThreshold: number;
}

export interface VendorDeliveryBreakdown {
  vendorKey: string;
  vendorId: number | null;
  shopName: string;
  subtotal: number;
  baseFee: number;
  freeThreshold: number;
  freeDeliveryApplied: boolean;
  reason: 'vendor_threshold' | 'platform_threshold' | 'none';
  remainingForFree: number;
  deliveryFee: number;
}

export interface SmartDeliveryResult {
  area: DeliveryArea;
  subtotal: number;
  totalDeliveryFee: number;
  platformFreeApplied: boolean;
  platformThreshold: number;
  remainingForPlatformFree: number;
  breakdown: VendorDeliveryBreakdown[];
}

export function calculateSmartDelivery(
  items: DeliverableLineItem[],
  area: DeliveryArea,
  platform: PlatformDeliveryConfig,
  discountAmount = 0,
): SmartDeliveryResult {
  const safeSubtotal = items.reduce((sum, it) => sum + it.unitPrice * it.quantity, 0);
  const netSubtotal = Math.max(0, safeSubtotal - discountAmount);
  const platformThreshold = Math.max(0, platform.freeDhakaThreshold);
  const platformFreeApplied = area === 'inside_dhaka' && platformThreshold > 0 && netSubtotal >= platformThreshold;
  const remainingForPlatformFree =
    area === 'inside_dhaka' && platformThreshold > 0 ? Math.max(0, platformThreshold - netSubtotal) : 0;

  const groups = new Map<string, VendorDeliveryBreakdown>();

  for (const item of items) {
    const vid = item.vendorId ?? null;
    const key = vid ? `vendor-${vid}` : 'official';
    const existing = groups.get(key);
    const lineTotal = item.unitPrice * item.quantity;
    if (existing) {
      existing.subtotal += lineTotal;
    } else {
      const baseFee =
        area === 'inside_dhaka'
          ? (item.vendorInsideDhakaFee ?? platform.dhakaFee)
          : (item.vendorOutsideDhakaFee ?? platform.outsideDhakaFee);
      const freeThreshold = item.vendorFreeDeliveryMin ?? platformThreshold;
      groups.set(key, {
        vendorKey: key,
        vendorId: vid,
        shopName: item.vendorShopName || 'DigiShop Official',
        subtotal: lineTotal,
        baseFee,
        freeThreshold,
        freeDeliveryApplied: false,
        reason: 'none',
        remainingForFree: 0,
        deliveryFee: baseFee,
      });
    }
  }

  const breakdown = Array.from(groups.values()).map((group) => {
    const vendorQualifies = group.freeThreshold > 0 && group.subtotal >= group.freeThreshold;
    if (vendorQualifies) {
      return {
        ...group,
        freeDeliveryApplied: true,
        reason: 'vendor_threshold' as const,
        remainingForFree: 0,
        deliveryFee: 0,
      };
    }
    if (platformFreeApplied) {
      return {
        ...group,
        freeDeliveryApplied: true,
        reason: 'platform_threshold' as const,
        remainingForFree: 0,
        deliveryFee: 0,
      };
    }
    return {
      ...group,
      freeDeliveryApplied: false,
      reason: 'none' as const,
      remainingForFree: group.freeThreshold > 0 ? Math.max(0, group.freeThreshold - group.subtotal) : 0,
      deliveryFee: group.baseFee,
    };
  });

  const totalDeliveryFee = breakdown.reduce((sum, g) => sum + g.deliveryFee, 0);

  return {
    area,
    subtotal: safeSubtotal,
    totalDeliveryFee,
    platformFreeApplied,
    platformThreshold,
    remainingForPlatformFree,
    breakdown,
  };
}
