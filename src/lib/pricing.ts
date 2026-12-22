import { SITE_CONFIG } from './config';

export const QUANTITY_OPTIONS = [1, 2, 3] as const;
export type QuantityOption = (typeof QUANTITY_OPTIONS)[number];

export const DEFAULT_BASE_PRICE_DZD = 1600;
export const QUANTITY_TOTAL_PRICES_DZD: Record<QuantityOption, number> = {
  1: 1600,
  2: 3000,
  3: 4500,
};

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
 * Bundle totals: 1 piece = 1,600 دج, 2 pieces = 3,000 دج, 3 pieces = 4,500 دج.
 * The base price comes from config for qty 1; tiers scale proportionally if the
 * base price is overridden via env. Delivery is charged once.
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
  const tierTotal = QUANTITY_TOTAL_PRICES_DZD[safeQuantity as QuantityOption];
  const subtotal = safeQuantity === 1
    ? safeUnitPrice
    : safeUnitPrice === DEFAULT_BASE_PRICE_DZD
      ? tierTotal
      : Math.round((safeUnitPrice * tierTotal) / DEFAULT_BASE_PRICE_DZD);
  const discountedExtraUnitPrice = safeQuantity === 1 ? safeUnitPrice : Math.round(subtotal / safeQuantity);
  const originalTotal = Math.max(safeOriginalUnitPrice, safeUnitPrice) * safeQuantity;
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
