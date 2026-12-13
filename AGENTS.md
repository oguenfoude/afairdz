<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# afairdz — Algerian COD landing page (Next.js 16, App Router, Vercel)

Arabic-first RTL store (`src/app/layout.tsx`: `<html lang="ar" dir="rtl">`, Cairo font). Nearly all UI is the single client component `src/app/page.tsx`. No database — config is hardcoded, location/fee data is JSON, orders/leads are appended to a shared Google Sheet + local CSV backups.

## Commands

- `npm run dev` — dev server (re-generates the Next.js agent-rules block above; commit that block if it changes)
- `npm run lint` — eslint flat config (`eslint.config.mjs`, `eslint-config-next`); no prettier
- `npx tsc --noEmit` — typecheck (no `typecheck` script)
- `npm run build` — production build
- Verify gate before shipping: `npm run lint && npx tsc --noEmit && npm run build`
- **No test framework / no CI workflows.** Ad-hoc E2E scripts live in gitignored `scratch/` (e.g. `node scratch/e2e-order.js http://127.0.0.1:3100`, `node scratch/e2e-ui.js <url>`).

## Architecture

- `src/lib/fallback.ts` is the product source of truth (models, packages, delivery-fee overrides, notices). `src/lib/data.ts` returns it directly.
- Wilayas/communes/per-commune fees: `src/data/wilayasData.json` (58 wilayas) via `src/data/wilayas.ts`. `update_fees.js` (repo root) is a one-off migration that rewrites that JSON — do not run blindly.
- `src/lib/phoneGuard.ts` is **in-memory only** (history/blocks reset per serverless invocation). Do not assume persistence.
- API routes (`src/app/api/*`) all export `dynamic = 'force-dynamic'` and set their own `Cache-Control`/`s-maxage`:
  - `POST /api/order` — validate → append `data/orders.csv` backup → append row to Google Sheet → send email → update email-status cell. `maxDuration = 30`.
  - `POST /api/abandoned-lead` — same pattern, sheet tab `السلات المتروكة`, strict "all fields filled" validation. `maxDuration = 30`.
  - `GET /api/models`, `/api/fees`, `/api/settings` — serve fallback data (`s-maxage=60`).
- `next.config.ts` whitelists remote image hosts (imgur, `*.public.blob.vercel-storage.com`) and sets `outputFileTracingIncludes` so `/api/**/*` bundles `public/**/*` in serverless.

## Google Sheet contract (authoritative: `SMS_SHEET_PROTOCOL.md`)

- Sheet ID is hardcoded in `src/lib/googleSheet.ts`. Website owns columns **A:P only** on tab `الطلبات المؤكدة`. **Columns Q:R belong to an external SMS sender — never write there** (past bug clobbered SMS state).
- Never delete/reorder/insert columns; delete whole rows bottom-up only; never touch row 1 headers.
- Phone is written with a leading `'` so the leading zero survives as text.
- Google service-account credentials are **hardcoded in `src/lib/googleSheet.ts`** (not env-driven).
- Status values like `⏳ قيد الإرسال` / `⏳ قيد التأكيد` are matched exactly by the SMS side — keep emoji + Arabic text verbatim.

## Email (`src/lib/mailer.ts`)

- SMTP via nodemailer: `SMTP_USER`/`SMTP_PASS` (or legacy `GOOGLE_EMAIL`/`GOOGLE_APP_PASSWORD`); see `.env.example`. Uses Gmail transport when `SMTP_HOST` is unset/Gmail.
- Recipients: `ADMIN_EMAIL` (comma list) **plus two hardcoded mandatory addresses** (`getAdminRecipients()`).

## Gotchas

- Tailwind **v4** — no `tailwind.config.*`; config/animations live in `src/app/globals.css` via `@import "tailwindcss"`.
- New external image hosts must be added to `next.config.ts` `images.remotePatterns`.
- Watch-model ids are **strings** (`'m1'`…); do not coerce with `Number()` (caused `NaN`/broken selection before).
- `.env*` is gitignored (only `.env.example` committed). `data/*.csv` runtime backups **are tracked** in git.
- `@vercel/blob` is in `package.json` but currently unused; persistence was stripped to fallback/in-memory.
- `README.md` is generic/stale — trust code/config over it. `CLAUDE.md` only points to this file.
- UI copy is Arabic; keep it RTL-aware and in the same tone when editing.
