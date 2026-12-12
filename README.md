# MayaBox

Send gifts to loved ones in Nepal from anywhere in the world. Local gift shops list cakes, flowers, festival hampers and handmade goods; buyers abroad pay by card or PayPal; the money is held centrally and released to the seller only after delivery is confirmed with a photo.

The brand name comes from one config value (`NEXT_PUBLIC_BRAND_NAME` / `src/lib/config.ts`).

## Features

- **Buyers**: pick the recipient's city, browse by occasion (Dashain, Tihar, Teej, Chhath, birthdays...), see prices in USD/CAD/AUD/GBP/EUR/NPR, cart, checkout with recipient details, landmark, map pin, delivery date and time slot (shown in Nepal time and the buyer's own time zone), order tracking with photo proof, reviews of products and sellers.
- **Sellers**: onboarding with PAN/VAT, bank or eSewa/Khalti payout details and seller agreement; admin approval; delivery areas with per-city fees; products listed as **Local** (only cities the seller delivers to) or **Deliver anywhere** (shipped across Nepal); up to 8 images and 1 video per product; order dashboard with accept, out for delivery and delivered (photo required, optional recipient OTP); payout history.
- **Escrow**: payment is captured into the platform account; each seller's share is a `HELD` payout that becomes `READY` 48h after delivery (configurable) unless support puts it on hold; admin marks it `PAID` with a bank reference. Commission is configurable.
- **Customer support**: every order with payment status, delivery status, timeline, notes, refunds, payout hold/release, and complaints tracked against a 15-day SLA.
- Responsive for phone, tablet and desktop.

## Stack

Next.js 16 (App Router, Server Actions) · TypeScript · Tailwind CSS 4 · Drizzle ORM on SQLite (Postgres-ready) · jose cookie sessions with roles · Stripe Checkout (test mode) and PayPal Orders (sandbox) behind a `PaymentProvider` interface, plus a MOCK provider for local development · Vitest.

## Getting started

```bash
npm install
cp .env.example .env.local
npm run db:seed        # creates ./data/app.db with demo shops (add -- --force to reset)
npm run dev            # http://localhost:3000
```

Demo logins (password `password123`): `buyer@mayabox.test`, `cakes@mayabox.test` (seller), `support@mayabox.test`, `admin@mayabox.test`.

Without Stripe or PayPal keys the checkout uses the MOCK provider, which simulates a successful card or PayPal payment so the whole order flow can be tested locally.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm test` | Unit tests (Vitest) |
| `npm run typecheck` | TypeScript |
| `npm run lint` | ESLint |
| `npm run db:generate` | Create a migration after editing `src/db/schema.ts` |
| `npm run db:seed` | Seed demo data |

Migrations in `./drizzle` are applied automatically on startup.

## Project layout

```
src/app            routes (buyer pages, /seller, /support, /admin, /api webhooks)
src/app/actions    server actions
src/db             schema and connection
src/lib            config, money, validation, auth, domain rules (pricing, delivery slots, escrow)
src/server         data access and services (catalog, orders, payments, payouts)
tests/unit         unit tests
scripts/seed.ts    demo data
```
