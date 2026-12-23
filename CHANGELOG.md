# Changelog

All notable changes to CasaJirafa-Website are documented in this file.

## [Unreleased]

## [0.3.0] - 2026-12-23

### Added
- Centralized seasonal pricing configuration and multi-season stay calculator in `src/lib/pricing.ts` (Low $85 USD, Shoulder $105 USD, High $125 USD, Holiday $175 USD with holiday precedence, dynamic Gregorian Easter computus Semana Santa calculation with configurable `startOffsetDays`/`endOffsetDays` offsets, Puerto Vallarta local-date validation, and shared email quote formatting).
- Redesigned "Rates & Seasons" section (`src/components/Pricing.tsx`) pulling rates, seasonal date windows, and dynamically computed upcoming Semana Santa dates directly from `PRICING_CONFIG`, with guest-friendly seasonal descriptions, transparent stay disclosures, "Book Direct & Save" benefits, and secondary "Book on Airbnb" option (`https://airbnb.com/h/casa-jirafa`).
- Built live "Your Stay" reservation price calculator directly above the Send Inquiry button in `src/components/BookingSection.tsx` with bidirectionally synchronized calendar and manual date inputs, guest count selector, optional weekly housekeeping preference (MXN $500, unchecked by default and separate from USD subtotal), and server-detected price-change review banner.
- Enhanced `src/components/AvailabilityCalendar.tsx` and `src/app/globals.css` with Puerto Vallarta local-date past disabling, `excludeDisabled`, checkout-only boundary day selection/styling, and a calendar legend distinguishing Available, Checkout only, and Unavailable dates.
- Upgraded `src/app/actions/sendInquiry.ts` to revalidate live availability, recalculate seasonal quotes on the server from `PRICING_CONFIG` (never trusting client totals), detect stale quotes before emailing, and include identical itemized breakdowns in both owner inquiry and guest confirmation emails.
- Added value positioning ("More space. More comfort. More Vallarta."), ideal-guest highlights, and complete 13-item property amenities grid to the home page in English, Spanish, and French, and documented pricing configuration maintenance in `README.md` and `FEATURES.md`.
- Added live USD→MXN exchange rate lookup (`src/lib/exchangeRate.ts`) with a configurable 3.75% conversion/processing spread (`20.00 -> 19.25 MXN/USD`) to convert the mandatory end-of-stay checkout cleaning fee (`MXN $500`) into USD across the Rates section, live "Your Stay" calculator, and both owner/guest inquiry emails with full FX rate auditability.
- Added comprehensive unit, server-action, FX, and component tests covering every pricing, calendar, synchronization, availability, and email acceptance criterion.

### Changed
- Updated Meet Your Hosts bio across `en.json`, `es.json`, and `fr.json` to remove `"professional"` and list Jason as a project manager and technical director.
- Updated House Rules across `en.json`, `es.json`, and `fr.json` with pool hours (9:00 AM – 10:00 PM) and an authentic neighborhood expectation note for Puerto Vallarta / Mexico.
- Updated property amenity and policy copy across `en.json`, `es.json`, and `fr.json` to reflect the year-round heated pool and optional weekly housekeeping (MXN $500 per service), and removed fixed 15% savings claims.
- Aligned `ff_rates` default handling in `src/app/[locale]/page.tsx` with `Navbar.tsx` and `FeatureMatrix.tsx` so the "Rates" navigation anchor works reliably on `stage`.
- Added localized "Rates & Seasons" and "Book on Airbnb" links to `src/components/Footer.tsx`.

### Removed
- Removed `ff_rates` feature flag from `FeatureMatrix.tsx` and all component conditionals now that seasonal Rates & Calculator are permanently shipped to production.

## [0.2.2] - 2026-09-16

### Fixed
- Replaced Next.js `<Link>` components with standard `<a>` tags in Navbar components to prevent client-side routing errors for `/guidebook`.
- Updated `src/proxy.ts` to detect `/guidebook` routes and natively redirect to the correct localized path (e.g. `/guidebook/en`), fixing 404 errors when navigating to the external Guidebook Vercel app.

## [0.2.1] - 2026-09-06

### Fixed
- Relocated gallery page inside `[locale]` dynamic route to fix a 400 error in production.
- Updated sitemap generation to output localized URLs (`/en/*`, `/es/*`, `/fr/*`) to prevent SEO regressions.
- Replaced Next.js `<Link>` components with standard `<a>` tags for `/guidebook` external rewrites to fix CI build failures.

### Internal
- Synchronized TangleClaw global rules in `AGENTS.md` to reflect shared plan URLs and merge strategy policy updates.

## [0.2.0] - 2026-08-30

### Added
- Created `vitest` test suite with `react-testing-library` and added tests for iCal parsing, calendar UI rendering, and OpenGraph requirements.
- Implemented `calendar.ts` to fetch and parse live Airbnb ICS data into blocked date ranges.
- Built interactive `AvailabilityCalendar` UI with `react-day-picker` and wired it up to `BookingSection` form.
- Added 1200x630 compressed `opengraph-image.jpg` and `twitter-image.jpg` for strict iMessage/social link previews.

### Fixed
- Resolved Next.js SSR timezone bugs that shifted parsed Airbnb dates when passing them from the server to the client.
- Fixed `react-day-picker` CSS constraints by properly targeting disabled form buttons with `text-decoration` and pointer events.
- Replaced Next.js `<Link>` with native `<a>` tags for intra-page anchor links to fix smooth scrolling.
