# Meta Pixel protocol (authoritative)

Pixel dataset: `613015005205444` (AFairdz / Affaire DZ). One dataset = one storefront.

## Rules

1. **One pixel per site.** Only `afairdz.vercel.app` (and its own `afairdz-*.vercel.app`
   deployment aliases) may send events to `613015005205444`. Never reuse this pixel ID on a
   cloned project/storefront (e.g. `luxestore-puce.vercel.app` is a separate store and must
   never fire into this dataset — it was disabled in the `tiktok` branch's
   `src/components/FacebookPixel.tsx`).
   Host binding is enforced in code: `isPixelHostAllowed()` in `src/lib/config.ts` allows the
   `NEXT_PUBLIC_SITE_URL` host, its own `afairdz-*.vercel.app` aliases, and any host explicitly
   listed in `NEXT_PUBLIC_PIXEL_ALLOWED_HOSTS`. Localhost/preview/foreign hosts get no pixel
   script at all (`src/components/FacebookPixel.tsx`).
2. **Purchase is fired by the browser only, exactly once per order.**
   `POST /api/order` returns `trackPurchase: true` + `orderId` + server-computed `totalPrice` +
   `currency` ONLY for a newly created order. Duplicate responses (double-click cache, phone
   guard, sheet duplicate) return `trackPurchase: false` and the original `orderId`.
   `src/app/page.tsx` fires `fbq('track','Purchase', { value, currency, ..., order_id }, { eventID: orderId })`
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
5. **Store money is DZD; Meta events are USD.** Prices, the Google Sheet and the success
   screen stay in DZD. Meta Pixel values (`ViewContent`, `InitiateCheckout`, `Purchase`) are
   converted to USD at `SITE_CONFIG.product.dzdPerUsd` (default 280, override with
   `NEXT_PUBLIC_DZD_PER_USD`) and reported with `currency: 'USD'`, because the Ads account is
   billed in USD. `POST /api/order` returns the DZD `totalPrice` plus the converted
   `pixelValue` + `pixelCurrency: 'USD'`. The browser never sends money fields: the server
   computes unitPrice/subtotal/deliveryFee/discount/totalPrice itself from `SITE_CONFIG` +
   `wilayasData.json` + fee overrides (`src/lib/orderPricing.ts`), so the sheet row, the API
   response and the Pixel Purchase value always describe the same order amount.
