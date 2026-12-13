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
  { id: 'm2', name: 'الموديل 2', image: '/images/products/tg-03-v2.webp', available: true, order: 1 },
  { id: 'm3', name: 'الموديل 3', image: '/images/products/tg-04.webp', available: true, order: 2 },
  { id: 'm5', name: 'الموديل 5', image: '/images/products/tg-08.webp', available: true, order: 3 },
  { id: 'm8', name: 'الموديل 8', image: '/images/products/tg-13.webp', available: true, order: 4 },
  { id: 'm9', name: 'الموديل 9', image: '/images/products/tg-14.webp', available: true, order: 5 },
  { id: 'm10', name: 'الموديل 10', image: '/images/products/tg-15.webp', available: true, order: 6 },
  { id: 'm11', name: 'الموديل 11', image: '/images/products/tg-16.webp', available: true, order: 7 },
  { id: 'm12', name: 'الموديل 12', image: '/images/products/tg-17.webp', available: true, order: 8 },
  { id: 'm13', name: 'الموديل 13', image: '/images/products/tg-18.webp', available: true, order: 9 },
  { id: 'm14', name: 'الموديل 14', image: '/images/products/tg-19.webp', available: true, order: 10 },
];

export const FALLBACK_PACKAGES: PackageOffer[] = [
  { quantity: 1, title: '1 ساعة', pricePerUnit: 1600, totalPrice: 1600, originalTotal: 3200, savings: 1600, bonus: '1600 دج' },
  { quantity: 2, title: '2 ساعات', pricePerUnit: 1500, totalPrice: 3000, originalTotal: 6400, savings: 3400, bonus: '3000 دج (توفير 200 دج)' },
  { quantity: 3, title: '3 ساعات', pricePerUnit: 1400, totalPrice: 4200, originalTotal: 9600, savings: 5400, bonus: '4200 دج (توفير 600 دج)' },
];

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