This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Updating Direct-Booking Pricing & Seasons

All seasonal nightly rates, seasonal date windows, annual Semana Santa dates, minimum-stay policies, optional housekeeping pricing, and confirmed additional charges are maintained in a single source of truth:

- **Configuration file:** `src/lib/pricing.ts` (`PRICING_CONFIG`)

Updating `PRICING_CONFIG` automatically updates:
1. The public **Rates & Seasons** section (`src/components/Pricing.tsx`) and starting-rate callout (`src/app/[locale]/page.tsx`).
2. The live **"Your Stay"** reservation calculator (`src/components/BookingSection.tsx`).
3. Live availability and minimum-stay validation (`src/components/AvailabilityCalendar.tsx` and `src/app/actions/sendInquiry.ts`).
4. Server-recalculated quotes embedded in both the owner inquiry email and guest confirmation email (`src/app/actions/sendInquiry.ts`).

To update rates or dates:
- **Nightly rates & date windows:** Edit `PRICING_CONFIG.seasons.{low,shoulder,high,holiday}` (`nightlyRateUsd` and `dateWindows`). Holiday rates automatically override standard seasonal rates.
- **Semana Santa (dynamic Gregorian Easter computus):** Easter Sunday is calculated dynamically for any reservation year via `getEasterSundayIso(year)` with zero hardcoded annual tables or external APIs. By default, `PRICING_CONFIG.semanaSanta` applies holiday pricing from Palm Sunday (`startOffsetDays: -7`) through Easter Sunday (`endOffsetDays: 0`) inclusive. Edit `startOffsetDays` or `endOffsetDays` to extend (e.g., `endOffsetDays: 7` for Semana de Pascua) or shorten the premium period across the pricing display, calculator, and inquiry emails simultaneously.
- **Minimum stay:** Adjust `PRICING_CONFIG.minNights`.
- **Mandatory checkout cleaning fee & FX spread:** Adjust `PRICING_CONFIG.mandatoryCheckoutCleaningMxn` (`500` MXN) and `PRICING_CONFIG.exchangeRate` (`conversionSpreadPct: 0.0375` = 3.75% spread derived from `20.00 -> 19.25 MXN/USD`, and `fallbackMidMarketMxnPerUsd: 20.0`). Live USD→MXN rates are fetched automatically in `src/lib/exchangeRate.ts` (Frankfurter ECB API primary, Open ER-API secondary, config fallback) and referenced on every website quote and inquiry email.
- **Optional weekly housekeeping fee:** Adjust `PRICING_CONFIG.optionalHousekeepingMxn`.
- **Confirmed taxes or mandatory fees:** Add entries to `PRICING_CONFIG.additionalCharges` once confirmed by the owners.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
