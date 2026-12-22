import { SITE_CONFIG } from './config';

export const QUANTITY_OPTIONS = [1, 2, 3] as const;
export type QuantityOption = (typeof QUANTITY_OPTIONS)[number];

export interface PricingBreakdown {
  quantity: number;
  unitPrice: number;
  discountedExtraUnitPrice: number;
  subtotal: number;
  discount: number;
  originalTotal: number;
  totalPrice: number;
  deliveryFee: number;
}

/**
 * First item is full price; every extra item gets extraItemDiscountPercent off
 * (e.g. 1600 -> extra item 1280). Delivery is charged once.
 * originalTotal uses the struck original price (e.g. 1600 -> 3200 per item).
 */
export function computePricing(
  quantity: number,
  unitPrice: number = SITE_CONFIG.product.priceDzd,
  deliveryFee = 0,
  originalUnitPrice: number = SITE_CONFIG.product.originalPriceDzd
): PricingBreakdown {
  const safeQuantity = Number.isFinite(quantity) ? Math.min(3, Math.max(1, Math.round(quantity))) : 1;
  const safeUnitPrice =
    Number.isFinite(unitPrice) && unitPrice > 0 ? Math.round(unitPrice) : SITE_CONFIG.product.priceDzd;
  const safeOriginalUnitPrice =
    Number.isFinite(originalUnitPrice) && originalUnitPrice > 0
      ? Math.round(originalUnitPrice)
      : SITE_CONFIG.product.originalPriceDzd;
  const discountedExtraUnitPrice = Math.round(
    safeUnitPrice * (1 - SITE_CONFIG.product.extraItemDiscountPercent / 100)
  );
  const originalTotal = Math.max(safeOriginalUnitPrice, safeUnitPrice) * safeQuantity;
  const subtotal = safeUnitPrice + (safeQuantity - 1) * discountedExtraUnitPrice;
  const discount = originalTotal - subtotal;
  const safeDeliveryFee = Number.isFinite(deliveryFee) && deliveryFee > 0 ? Math.round(deliveryFee) : 0;

  return {
    quantity: safeQuantity,
    unitPrice: safeUnitPrice,
    discountedExtraUnitPrice,
    subtotal,
    discount,
    originalTotal,
    totalPrice: subtotal + safeDeliveryFee,
    deliveryFee: safeDeliveryFee,
  };
}

export function getQuantityPricing(
  unitPrice: number = SITE_CONFIG.product.priceDzd
): PricingBreakdown[] {
  return QUANTITY_OPTIONS.map((quantity) => computePricing(quantity, unitPrice, 0));
}
