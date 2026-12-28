function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number(raw.trim().replace(/,/g, ''));
  if (!Number.isFinite(parsed)) return fallback;
  const int = Math.floor(parsed);
  return int > 0 ? int : fallback;
}

function normalizeHost(raw: string | undefined): string {
  if (!raw) return '';
  return raw
    .trim()
    .toLowerCase()
    .replace(/^[a-z][a-z0-9+.-]*:\/\//, '')
    .replace(/[/?#].*$/, '')
    .replace(/:\d+$/, '')
    .replace(/\.$/, '');
}

// Store prices are in DZD; Meta events/Ads are reported in USD.
// DZD per 1 USD (default 280), overridable via NEXT_PUBLIC_DZD_PER_USD.
const dzdPerUsdRaw = Number((process.env.NEXT_PUBLIC_DZD_PER_USD || '').trim());
const dzdPerUsd = Number.isFinite(dzdPerUsdRaw) && dzdPerUsdRaw > 0 ? dzdPerUsdRaw : 280;

const siteHost = normalizeHost(process.env.NEXT_PUBLIC_SITE_URL || 'https://afairdz.vercel.app');
const siteHostIsVercel = /^[a-z0-9-]+\.vercel\.app$/.test(siteHost);
// When the canonical host is <project>.vercel.app, every alias/preview host of
// that same Vercel project is <project>-[...].vercel.app. Foreign projects
// (for example luxestore-*.vercel.app) must never share this pixel dataset.
const siteHostVercelAliasPrefix = siteHostIsVercel ? `${siteHost.slice(0, -'.vercel.app'.length)}-` : '';

const allowedPixelHosts = new Set<string>();
if (siteHost) {
  allowedPixelHosts.add(siteHost);
  allowedPixelHosts.add(siteHost.startsWith('www.') ? siteHost.slice(4) : `www.${siteHost}`);
}
const allowedPixelWildcardSuffixes: string[] = [];
for (const entry of (process.env.NEXT_PUBLIC_PIXEL_ALLOWED_HOSTS || '').split(',')) {
  const pattern = entry.trim().toLowerCase();
  if (!pattern) continue;
  if (pattern.startsWith('*.')) {
    const suffix = normalizeHost(pattern.slice(1)); // ".example.com"
    if (suffix) allowedPixelWildcardSuffixes.push(suffix);
  } else {
    const host = normalizeHost(pattern);
    if (host) allowedPixelHosts.add(host);
  }
}

/**
 * Meta Pixel host binding: the browser only initialises/fires the pixel on
 * hosts that belong to this storefront (canonical host from NEXT_PUBLIC_SITE_URL
 * plus its own Vercel aliases, plus optional NEXT_PUBLIC_PIXEL_ALLOWED_HOSTS).
 * Prevents a clone/deployment that inherits the same pixel ID from polluting
 * this dataset.
 */
export interface PixelHostPolicy {
  exact: string[];
  vercelAliasPrefix: string;
  wildcards: string[];
}

export function getPixelHostPolicy(): PixelHostPolicy {
  return {
    exact: Array.from(allowedPixelHosts),
    vercelAliasPrefix: siteHostVercelAliasPrefix,
    wildcards: allowedPixelWildcardSuffixes.slice(),
  };
}

export function isPixelHostAllowed(hostname?: string, policy: PixelHostPolicy = getPixelHostPolicy()): boolean {
  const raw = hostname ?? (typeof window !== 'undefined' ? window.location.hostname : '');
  const host = normalizeHost(raw);
  if (!host) return false;
  if (policy.exact.includes(host)) return true;
  if (policy.vercelAliasPrefix && host.startsWith(policy.vercelAliasPrefix) && host.endsWith('.vercel.app')) {
    return true;
  }
  for (const suffix of policy.wildcards) {
    if (host.endsWith(suffix) && host.length > suffix.length) return true;
  }
  return false;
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
    currency: 'DZD',
    metaCurrency: 'USD',
    dzdPerUsd,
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

/**
 * Convert a DZD order amount to the USD value reported to Meta.
 * Rounded to 2 decimals; the storefront and the Google Sheet stay in DZD.
 */
export function dzdToMetaValue(amountDzd: number): number {
  const safe = Number.isFinite(amountDzd) && amountDzd > 0 ? amountDzd : 0;
  return Math.round((safe / SITE_CONFIG.product.dzdPerUsd) * 100) / 100;
}

export function getWhatsAppUrl(message: string): string | null {
  if (!SITE_CONFIG.whatsappNumber) return null;
  const text = encodeURIComponent(message);
  return `https://wa.me/${SITE_CONFIG.whatsappNumber}${text ? `?text=${text}` : ''}`;
}

export function getWhatsAppOrderMessage(): string {
  return `مرحباً ${SITE_CONFIG.brandName}، أريد طلب: ${SITE_CONFIG.product.title} — ${formatDzd(SITE_CONFIG.product.priceDzd)} (الدفع عند الاستلام).`;
}
