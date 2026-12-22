function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number(raw.trim().replace(/,/g, ''));
  if (!Number.isFinite(parsed)) return fallback;
  const int = Math.floor(parsed);
  return int > 0 ? int : fallback;
}

const rawWhatsAppNumber = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || '213673898526';

export const SITE_CONFIG = {
  brandName: 'Affaire DZ',
  siteUrl: (process.env.NEXT_PUBLIC_SITE_URL || 'https://afairdz.vercel.app').replace(/\/+$/, ''),
  product: {
    title: 'ساعة أنيقة + خاتم + براسلي + علبة هدايا مجانية',
    description:
      'عرض من Affaire DZ: ساعة كوارتز أنيقة مع خاتم ستانلس ستيل وبراسلي كلاسيكي داخل علبة هدايا مجانية. الدفع عند الاستلام بعد المعاينة، توصيل لجميع الولايات خلال 24–48 ساعة، وضمان التبديل.',
    priceDzd: parsePositiveInt(process.env.NEXT_PUBLIC_PRODUCT_PRICE, 1600),
    originalPriceDzd: parsePositiveInt(process.env.NEXT_PUBLIC_PRODUCT_ORIGINAL_PRICE, 3200),
    extraItemDiscountPercent: 20,
    currency: process.env.NEXT_PUBLIC_FACEBOOK_PIXEL_CURRENCY || 'DZD',
  },
  trustBadges: [
    'الدفع عند الاستلام بعد المعاينة',
    'توصيل لجميع الولايات (24–48 ساعة)',
    'ضمان التبديل',
  ],
  pixelId: (process.env.NEXT_PUBLIC_FACEBOOK_PIXEL_ID || process.env.NEXT_PUBLIC_PIXEL_ID || '').trim(),
  whatsappNumber: rawWhatsAppNumber.replace(/\D/g, '') || '213673898526',
} as const;

export function formatDzd(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `${safe.toLocaleString('en-US')} دج`;
}

export function getWhatsAppUrl(message: string): string | null {
  if (!SITE_CONFIG.whatsappNumber) return null;
  const text = encodeURIComponent(message);
  return `https://wa.me/${SITE_CONFIG.whatsappNumber}${text ? `?text=${text}` : ''}`;
}

export function getWhatsAppOrderMessage(): string {
  return `مرحباً ${SITE_CONFIG.brandName}، أريد طلب: ${SITE_CONFIG.product.title} — ${formatDzd(SITE_CONFIG.product.priceDzd)} (الدفع عند الاستلام).`;
}
