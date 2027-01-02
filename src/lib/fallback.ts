import { computePricing, QUANTITY_OPTIONS } from './pricing';

export interface WatchModel {
  id: string;
  name: string;
  image: string;
  badge?: string;
  colorName?: string;
  description?: string;
  available: boolean;
  order: number;
}

export interface PackageOffer {
  quantity: number;
  title: string;
  pricePerUnit: number;
  totalPrice: number;
  originalTotal: number;
  savings: number;
  bonus: string;
}

export const FALLBACK_MODELS: WatchModel[] = [
  { id: 'm1', name: 'الموديل 1', image: '/images/products/tg-04.webp', available: true, order: 1 },
  { id: 'm2', name: 'الموديل 2', image: '/images/products/tg-14.webp', available: true, order: 2 },
  { id: 'm3', name: 'الموديل 3', image: '/images/products/tg-15.webp', available: true, order: 3 },
  { id: 'm4', name: 'الموديل 4', image: '/images/products/tg-17.webp', available: true, order: 4 },
  { id: 'm5', name: 'الموديل 5', image: '/images/products/tg-19.webp', available: true, order: 5 },
  { id: 'm6', name: 'الموديل 6', image: '/images/products/tg-20.webp', available: true, order: 6 },
  { id: 'm7', name: 'الموديل 7', image: '/images/products/tg-21.webp', available: true, order: 7 },
  { id: 'm8', name: 'الموديل 8', image: '/images/products/tg-22.webp', available: true, order: 8 },
  { id: 'm9', name: 'الموديل 9', image: '/images/products/tg-23.webp', available: true, order: 9 },
];

export const FALLBACK_PACKAGES: PackageOffer[] = QUANTITY_OPTIONS.map((quantity) => {
  const pricing = computePricing(quantity);
  return {
    quantity,
    title: quantity === 1 ? 'قطعة واحدة' : `${quantity} قطع`,
    pricePerUnit: quantity === 1 ? pricing.unitPrice : pricing.discountedExtraUnitPrice,
    totalPrice: pricing.subtotal,
    originalTotal: pricing.originalTotal,
    savings: pricing.discount,
    bonus: quantity === 1
      ? `${pricing.subtotal} دج`
      : `${pricing.subtotal} دج (توفير ${pricing.discount} دج)`,
  };
});

export interface FeeOverride {
  wilayaId: number;
  communeId?: number;
  home?: number;
  office?: number;
}

export const FALLBACK_FEES: FeeOverride[] = [];

export const FALLBACK_SETTINGS = {
  notices: '',
};