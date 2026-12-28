import { SITE_CONFIG } from './config';
import { computePricing, type PricingBreakdown } from './pricing';
import { getFeeOverrides } from './data';
import { getCommuneByName, type Commune } from '@/data/wilayas';
import type { FeeOverride } from './fallback';

const DEFAULT_DOMICILE_FEE_DZD = 650;
const DEFAULT_DESK_FEE_DZD = 450;

/**
 * Delivery fee resolved from the same data the storefront renders:
 * commune override > wilaya override > commune static fee > default.
 * Mirrors the calculation in `src/app/page.tsx` (domicileFee / deskFee).
 */
export function resolveDeliveryFee(
  overrides: FeeOverride[],
  wilayaId: number,
  communeName: string,
  deliveryType: 'domicile' | 'desk'
): number {
  const commune: Commune | undefined = getCommuneByName(wilayaId, communeName);
  const wilayaOverride = overrides.find(o => o.wilayaId === wilayaId && !o.communeId);
  const communeOverride = commune
    ? overrides.find(o => o.wilayaId === wilayaId && o.communeId === commune.commune_id)
    : undefined;
  const domicileFee = communeOverride?.home ?? wilayaOverride?.home ?? commune?.domicile?.fee_da ?? DEFAULT_DOMICILE_FEE_DZD;
  const deskFee = communeOverride?.office ?? wilayaOverride?.office ?? commune?.stop_desk?.fee_da ?? DEFAULT_DESK_FEE_DZD;
  return deliveryType === 'desk' ? deskFee : domicileFee;
}

export interface ServerOrderPricingInput {
  wilayaId: number;
  communeName: string;
  deliveryType: 'domicile' | 'desk';
  quantity: number;
}

/**
 * Authoritative order pricing for POST /api/order. Money values sent by the
 * browser are ignored: the sheet row, the API response and the Meta Purchase
 * value all use this breakdown.
 */
export async function computeServerOrderPricing(input: ServerOrderPricingInput): Promise<PricingBreakdown> {
  const overrides = await getFeeOverrides();
  const deliveryFee = resolveDeliveryFee(overrides, input.wilayaId, input.communeName, input.deliveryType);
  return computePricing(input.quantity, SITE_CONFIG.product.priceDzd, deliveryFee);
}
