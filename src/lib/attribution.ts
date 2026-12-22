export const ATTRIBUTION_KEYS = [
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_content',
  'utm_term',
  'fbclid',
  'landing_url',
  'referrer',
] as const;

export type AttributionKey = (typeof ATTRIBUTION_KEYS)[number];
export type AttributionData = Partial<Record<AttributionKey, string>>;

const ATTRIBUTION_STORAGE_KEY = 'afairdz_attribution_v1';
const SESSION_ID_KEY = 'afairdz_session_id_v1';
const EVENT_ID_PREFIX = 'afairdz_event_id_v1_';
const MAX_FIELD_LENGTH = 300;

function cleanValue(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, MAX_FIELD_LENGTH);
}

/** Server-safe sanitizer: keeps only the known attribution keys as length-capped strings. */
export function sanitizeAttribution(input: unknown): AttributionData {
  if (!input || typeof input !== 'object') return {};
  const source = input as Record<string, unknown>;
  const result: AttributionData = {};
  for (const key of ATTRIBUTION_KEYS) {
    const value = cleanValue(source[key]);
    if (value) result[key] = value;
  }
  return result;
}

function safeSessionGet(key: string): string | null {
  try {
    if (typeof window === 'undefined') return null;
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeLocalGet(key: string): string | null {
  try {
    if (typeof window === 'undefined') return null;
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function persistAttribution(value: string) {
  try {
    window.sessionStorage.setItem(ATTRIBUTION_STORAGE_KEY, value);
  } catch {
    /* storage unavailable */
  }
  try {
    window.localStorage.setItem(ATTRIBUTION_STORAGE_KEY, value);
  } catch {
    /* storage unavailable */
  }
}

export function getStoredAttribution(): AttributionData | null {
  if (typeof window === 'undefined') return null;
  const raw = safeSessionGet(ATTRIBUTION_STORAGE_KEY) || safeLocalGet(ATTRIBUTION_STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    const clean = sanitizeAttribution(parsed);
    return Object.keys(clean).length > 0 ? clean : null;
  } catch {
    return null;
  }
}

/**
 * Capture UTM parameters + fbclid + landing URL/referrer, merge with any prior
 * stored values (first landing URL/referrer are kept), and persist in both
 * sessionStorage and localStorage.
 */
export function captureAttribution(): AttributionData {
  if (typeof window === 'undefined') return {};

  const prior = getStoredAttribution() || {};
  const fromUrl: AttributionData = {};

  try {
    const params = new URLSearchParams(window.location.search);
    for (const key of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'fbclid'] as const) {
      const value = cleanValue(params.get(key));
      if (value) fromUrl[key] = value;
    }
  } catch {
    /* ignore malformed URL */
  }

  const currentLandingUrl = cleanValue(window.location.href);
  const currentReferrer = cleanValue(typeof document !== 'undefined' ? document.referrer : '');

  const merged = sanitizeAttribution({
    ...prior,
    ...fromUrl,
    landing_url: prior.landing_url || currentLandingUrl,
    referrer: prior.referrer || currentReferrer,
  });

  try {
    persistAttribution(JSON.stringify(merged));
  } catch {
    /* ignore storage serialization errors */
  }

  return merged;
}

let memorySessionId = '';

export function getOrCreateSessionId(): string {
  if (typeof window === 'undefined') return '';
  const existing = safeSessionGet(SESSION_ID_KEY);
  if (existing) return existing;
  if (!memorySessionId) {
    memorySessionId = `s_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  }
  try {
    window.sessionStorage.setItem(SESSION_ID_KEY, memorySessionId);
  } catch {
    /* storage unavailable; keep in-memory */
  }
  return memorySessionId;
}

/** Stable per session per event name (used as Meta eventID). */
export function getEventId(eventName: string): string {
  if (typeof window === 'undefined') return '';
  const storageKey = `${EVENT_ID_PREFIX}${eventName}`;
  const existing = safeSessionGet(storageKey);
  if (existing) return existing;
  const id = `${getOrCreateSessionId() || 'session'}_${eventName}`;
  try {
    window.sessionStorage.setItem(storageKey, id);
  } catch {
    /* storage unavailable */
  }
  return id;
}
