# Meta Pixel protocol (authoritative)

Pixel dataset: `1301109644932375` (AFairdz / Affaire DZ). One dataset = one storefront.
Hardcoded as the authoritative default in `src/lib/config.ts`; the legacy
`NEXT_PUBLIC_FACEBOOK_PIXEL_ID` env var is intentionally ignored (it still carries the old
`613015005205444` dataset). Optional rotation override: `NEXT_PUBLIC_META_PIXEL_ID`.

## Rules

1. **One pixel per site.** Only `afairdz.vercel.app` (and its own `afairdz-*.vercel.app`
   deployment aliases) may send events to `1301109644932375`. Never reuse this pixel ID on a
   cloned project/storefront (e.g. `luxestore-puce.vercel.app` is a separate store and must
   never fire into this dataset — it was disabled in the `tiktok` branch's
   `src/components/FacebookPixel.tsx`).
   Host binding is enforced in code: `isPixelHostAllowed()` in `src/lib/config.ts` allows the
   `NEXT_PUBLIC_SITE_URL` host, its own `afairdz-*.vercel.app` aliases, and any host explicitly
   listed in `NEXT_PUBLIC_PIXEL_ALLOWED_HOSTS`. Localhost/preview/foreign hosts get no pixel
   script at all (`src/components/FacebookPixel.tsx`).
2. **Purchase is fired by the browser only, exactly once per placed order - and only
   after the order is stored in the DB (Google Sheet).**
   The order is placed only when the row is confirmed appended to Google Sheets
   (`syncOrderToGoogleSheet()` returns success). `POST /api/order` returns
   `trackPurchase: true` + `orderId` + server-computed `totalPrice` (DZD, for the success
   screen only) ONLY then. Duplicate responses (double-click cache, phone guard, sheet
   duplicate) return `trackPurchase: false` + the original `orderId`. If the Google Sheet
   append fails, or the duplicate lookup in the sheet fails, the route returns HTTP 503 with
   `success: false, trackPurchase: false` (no email, no phone record, no Purchase).
   Failed submissions therefore never count as purchases.
   `src/app/page.tsx` fires `fbq('track','Purchase', { content_type, content_name, content_ids, num_items, order_id }, { eventID: orderId })`
   only when `success === true && trackPurchase === true && !isDuplicate`, and additionally
   guards per `orderId` with an in-memory Set + localStorage/sessionStorage
   (`pixel_purchase_<orderId>`).
   `eventID` MUST always equal the order ID — that is Meta's deduplication key.
3. **No Meta events from WhatsApp buttons or non-order UI.** The WhatsApp CTA never calls
   `trackFBPixel`. `ViewContent` (once per page load) and `InitiateCheckout` (first form focus)
   use session-stable event IDs from `src/lib/attribution.ts`; they are not revenue events.
4. **No server-side CAPI code in this repo.** Do not add a `/api/capi` route or server Purchase
   events without also sending the exact same `event_id` (= order ID) as the browser event;
   otherwise every order is counted twice. The dataset has Meta's one-click
   "Conversions API with Meta" (Meta-enabled CAPI) available in Events Manager — it mirrors the
   pixel server-side and is supposed to deduplicate against the pixel automatically. If Purchase
   reports look ~2x, check **Events Manager -> dataset -> Event Overview / Event Deduplication**
   and either keep it (dedup working) or disconnect it under **Settings -> Conversions API with
   Meta -> Disconnect**. Never enable it alongside a custom CAPI integration.
5. **No monetary values are ever sent to Meta.** Store prices, the order API (`totalPrice`),
   the Google Sheet and the success screen stay in DZD, and the server computes
   unitPrice/subtotal/deliveryFee/discount/totalPrice itself from `SITE_CONFIG` +
   `wilayasData.json` + fee overrides (`src/lib/orderPricing.ts`). Meta Pixel events
   (`ViewContent`, `InitiateCheckout`, `Purchase`) carry NO `value` and NO `currency` - only
   event name + content identifiers (`content_name`, `content_type`, `content_ids`,
   `num_items`) and, for Purchase, `order_id` with `eventID = orderId`. This keeps the Ads
   optimizer on conversion events without price data inflating costs.
