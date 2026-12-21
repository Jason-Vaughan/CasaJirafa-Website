import React from "react";
import { cookies } from "next/headers";
import { getDictionary, Locale } from "@/i18n/dictionaries";
import {
  ExchangeRateQuote,
  PRICING_CONFIG,
  convertMxnToUsd,
  formatIsoDateRange,
  formatMxn,
  formatSeasonDateSummary,
  formatUsd,
  getDefaultExchangeRateQuote,
  getOrderedSeasons,
  getUpcomingSemanaSantaRange,
} from "@/lib/pricing";

interface PricingProps {
  exchangeRate?: ExchangeRateQuote;
}

/**
 * Renders the seasonal direct-booking "Rates & Seasons" section, including
 * transparent rate cards, pricing disclosures, direct-booking benefits, and
 * the alternative Airbnb booking option.
 *
 * @param props - Optional live USD/MXN exchange rate quote for cleaning fee display.
 * @returns Server-rendered Rates & Seasons section.
 */
export default async function Pricing({ exchangeRate }: PricingProps = {}) {
  const cookieStore = await cookies();
  const locale = (cookieStore.get("NEXT_LOCALE")?.value as Locale) || "en";
  const dict = await getDictionary(locale);
  const seasons = getOrderedSeasons();
  const resolvedRate = exchangeRate ?? getDefaultExchangeRateQuote();
  const upcomingSemanaSanta = formatIsoDateRange(
    getUpcomingSemanaSantaRange(),
    locale
  );
  const housekeepingFee = formatMxn(
    PRICING_CONFIG.optionalHousekeepingMxn,
    locale
  );
  const checkoutCleaningFee = formatMxn(
    PRICING_CONFIG.mandatoryCheckoutCleaningMxn,
    locale
  );
  const checkoutCleaningUsd = formatUsd(
    convertMxnToUsd(PRICING_CONFIG.mandatoryCheckoutCleaningMxn, resolvedRate),
    locale
  );

  return (
    <section
      className="py-24 bg-stone-50 border-t border-stone-200 scroll-mt-20"
      id="pricing"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Section Heading */}
        <div className="text-center max-w-3xl mx-auto mb-12">
          <h2 className="text-3xl font-bold tracking-tight text-stone-900 sm:text-4xl">
            {dict.pricing.title}
          </h2>
          <p className="mt-4 text-lg text-stone-600">{dict.pricing.subtitle}</p>
          <div className="mt-5">
            <span className="inline-flex items-center rounded-full bg-white px-4 py-1.5 text-xs sm:text-sm font-medium text-stone-700 ring-1 ring-inset ring-stone-200 shadow-xs">
              {dict.pricing.entireCondoBadge}
            </span>
          </div>
        </div>

        {/* Seasonal Rate Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {seasons.map((season) => {
            const copy = dict.pricing.seasons[season.id];
            const isHoliday = season.overridesOtherSeasons;
            const isLow = season.id === "low";

            return (
              <div
                key={season.id}
                className={`flex flex-col justify-between rounded-2xl bg-white p-6 shadow-sm border transition-shadow hover:shadow-md ${
                  isHoliday
                    ? "border-[#c54b34]/40 ring-1 ring-[#c54b34]/15"
                    : "border-stone-200"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <h3 className="text-lg font-semibold text-stone-900">
                      {copy.title}
                    </h3>
                    <span
                      className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        isHoliday
                          ? "bg-[#c54b34]/10 text-[#c54b34]"
                          : isLow
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-stone-100 text-stone-700"
                      }`}
                    >
                      {copy.badge}
                    </span>
                  </div>

                  <p className="text-xs font-medium uppercase tracking-wide text-stone-500">
                    {formatSeasonDateSummary(season, locale)}
                  </p>

                  <div className="mt-5 flex items-baseline gap-1.5">
                    <span className="text-3xl font-bold tracking-tight text-stone-900">
                      {formatUsd(season.nightlyRateUsd, locale)}
                    </span>
                    <span className="text-sm text-stone-500">
                      {dict.pricing.perNight}
                    </span>
                  </div>

                  <p className="mt-4 text-sm leading-relaxed text-stone-600">
                    {copy.description}
                  </p>
                </div>

                {"footnote" in copy && copy.footnote && (
                  <div className="mt-4 pt-3 border-t border-stone-100 space-y-1.5 text-xs text-stone-500">
                    {season.includesSemanaSanta &&
                      "upcomingSemanaSantaLabel" in copy && (
                        <p className="font-medium text-stone-700">
                          {copy.upcomingSemanaSantaLabel}{" "}
                          <span>{upcomingSemanaSanta}</span>
                        </p>
                      )}
                    <p>{copy.footnote}</p>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Rate Disclosures */}
        <div className="mt-10 rounded-2xl border border-stone-200 bg-white p-6 sm:p-8 shadow-sm">
          <h3 className="text-base font-semibold text-stone-900">
            {dict.pricing.notes.title}
          </h3>
          <ul className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3 text-sm text-stone-600">
            {dict.pricing.notes.items.map((item: string, idx: number) => (
              <li key={idx} className="flex items-start gap-2.5">
                <span
                  aria-hidden="true"
                  className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#c54b34]"
                />
                <span>
                  {item
                    .replace("{housekeepingFee}", housekeepingFee)
                    .replace("{checkoutCleaningFee}", checkoutCleaningFee)
                    .replace("{checkoutCleaningUsd}", checkoutCleaningUsd)}
                </span>
              </li>
            ))}
          </ul>
        </div>

        {/* Direct Booking Benefits & Airbnb Alternative */}
        <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Primary: Book Direct & Save */}
          <div className="lg:col-span-7 flex flex-col justify-between rounded-2xl border-2 border-[#c54b34] bg-white p-8 shadow-sm">
            <div>
              <h3 className="text-2xl font-bold tracking-tight text-stone-900">
                {dict.pricing.directBooking.title}
              </h3>
              <p className="mt-3 text-base text-stone-600">
                {dict.pricing.directBooking.subtitle}
              </p>

              <ul className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm text-stone-700">
                {dict.pricing.directBooking.benefits.map(
                  (benefit: string, idx: number) => (
                    <li key={idx} className="flex items-start gap-2.5">
                      <svg
                        aria-hidden="true"
                        className="h-5 w-5 shrink-0 text-[#c54b34]"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M5 13l4 4L19 7"
                        />
                      </svg>
                      <span>{benefit}</span>
                    </li>
                  )
                )}
              </ul>
            </div>

            <div className="mt-8">
              <a
                href="#book"
                className="inline-flex w-full sm:w-auto items-center justify-center rounded-full bg-[#c54b34] px-8 py-3.5 text-base font-semibold text-white shadow-sm hover:bg-[#a63f2b] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c54b34] transition-all"
              >
                {dict.pricing.directBooking.cta}
              </a>
            </div>
          </div>

          {/* Secondary: Book on Airbnb */}
          <div className="lg:col-span-5 flex flex-col justify-between rounded-2xl border border-stone-200 bg-stone-100/70 p-8">
            <div>
              <h3 className="text-xl font-semibold tracking-tight text-stone-900">
                {dict.pricing.airbnbBooking.title}
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-stone-600">
                {dict.pricing.airbnbBooking.subtitle}
              </p>
            </div>

            <div className="mt-8">
              <a
                href={PRICING_CONFIG.airbnbUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-full border border-stone-300 bg-white px-7 py-3 text-sm font-semibold text-stone-800 shadow-xs hover:bg-stone-50 hover:border-stone-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-700 transition-all"
              >
                <span>{dict.pricing.airbnbBooking.cta}</span>
                <svg
                  aria-hidden="true"
                  className="h-4 w-4 text-stone-500"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
                  />
                </svg>
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
