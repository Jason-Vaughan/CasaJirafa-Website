"use client";

import { useState } from "react";
import { DateRange } from "react-day-picker";
import { format } from "date-fns";
import AvailabilityCalendar from "@/components/AvailabilityCalendar";
import { BlockedDateRange } from "@/lib/calendar";
import { sendInquiryAction } from "@/app/actions/sendInquiry";
import {
  PRICING_CONFIG,
  SeasonId,
  calculateStayPricing,
  formatMxn,
  formatUsd,
} from "@/lib/pricing";

const DEFAULT_SEASON_TITLES: Record<SeasonId, string> = {
  low: "Low Season",
  shoulder: "Shoulder Season",
  high: "High Season",
  holiday: "Holiday Season",
};

interface BookingSectionProps {
  blockedDates: BlockedDateRange[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  dict: any;
  locale?: string;
  showRates?: boolean;
  seasonTitles?: Record<SeasonId, string>;
}

/**
 * Interactive booking section combining the live availability calendar,
 * dynamic seasonal pricing estimate, direct reservation inquiry form, and
 * alternative Airbnb booking link.
 *
 * @param props - Calendar blocked ranges, localized dictionary, and display flags.
 * @returns Client-rendered booking section.
 */
export default function BookingSection({
  blockedDates,
  dict,
  locale = "en",
  showRates = true,
  seasonTitles = DEFAULT_SEASON_TITLES,
}: BookingSectionProps) {
  const [dateRange, setDateRange] = useState<DateRange | undefined>();
  const [isPending, setIsPending] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [isSuccess, setIsSuccess] = useState(false);

  // Format dates for the HTML5 date inputs (YYYY-MM-DD)
  const checkinValue = dateRange?.from ? format(dateRange.from, "yyyy-MM-dd") : "";
  const checkoutValue = dateRange?.to ? format(dateRange.to, "yyyy-MM-dd") : "";

  const pricingEstimate =
    showRates && dateRange?.from && dateRange?.to
      ? calculateStayPricing(dateRange.from, dateRange.to)
      : null;

  const estimateCopy = dict.estimate ?? {
    title: "Estimated Direct-Booking Breakdown",
    selectPrompt:
      "Select your check-in and check-out dates on the calendar to preview your nightly seasonal rate breakdown.",
    nightSingular: "night",
    nightPlural: "nights",
    subtotalLabel: "Estimated Accommodation Subtotal",
    additionalChargesLabel: "Confirmed Additional Charges",
    multiSeasonNote:
      "Your selected dates span multiple seasons; each night is priced at its applicable seasonal rate.",
    scopeNote:
      "Accommodation estimate for the entire condo (up to 4 registered guests). Optional weekly housekeeping is available for MXN $500 per service.",
    inquiryDisclaimer:
      "Submitting a reservation inquiry does not constitute a confirmed booking. We will verify availability and confirm all reservation details directly with you.",
  };

  const airbnbCopy = dict.airbnbAlternative ?? {
    text: "Prefer booking through Airbnb? Airbnb pricing may differ from our direct-booking rates.",
    cta: "Book on Airbnb",
  };

  /**
   * Formats a localized singular/plural night count label.
   *
   * @param count - Number of nights.
   * @returns Formatted label (e.g. "1 night" or "5 nights").
   */
  const formatNightCount = (count: number): string =>
    `${count} ${count === 1 ? estimateCopy.nightSingular : estimateCopy.nightPlural}`;

  /**
   * Submits the guest's direct reservation inquiry via Server Action.
   *
   * @param e - Form submission event.
   */
  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!checkinValue || !checkoutValue) {
      alert(dict.messages.noDates);
      return;
    }

    setIsPending(true);
    setStatusMsg("");
    setIsSuccess(false);

    const formData = new FormData(e.currentTarget);
    // ensure checkin/checkout get included since they are readOnly but we need them in formData
    formData.set("checkin", checkinValue);
    formData.set("checkout", checkoutValue);

    try {
      const result = await sendInquiryAction(formData);

      if (result.success) {
        setIsSuccess(true);
        setStatusMsg(dict.messages.success);
        (e.target as HTMLFormElement).reset();
        setDateRange(undefined);
      } else {
        setIsSuccess(false);
        setStatusMsg(dict.messages.error + result.error);
      }
    } catch {
      setIsSuccess(false);
      setStatusMsg(dict.messages.unexpected);
    } finally {
      setIsPending(false);
    }
  };

  return (
    <section id="book" className="py-24 bg-stone-900 text-white scroll-mt-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-3xl mx-auto mb-16">
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
            {dict.title}
          </h2>
          <p className="mt-4 text-lg text-stone-300">{dict.subtitle}</p>
        </div>

        <div className="flex flex-col lg:flex-row gap-12 lg:gap-8 justify-between items-start">
          <div className="w-full lg:w-7/12 flex flex-col items-center lg:items-start gap-6">
            <AvailabilityCalendar
              blockedRanges={blockedDates}
              selectedRange={dateRange}
              onSelectRange={setDateRange}
            />

            {/* Seasonal Pricing Estimate Panel */}
            {showRates && (
              <div
                aria-live="polite"
                className="w-full rounded-2xl border border-stone-700 bg-stone-800/80 p-6 shadow-md"
              >
                <div className="flex items-center justify-between gap-4 border-b border-stone-700 pb-3">
                  <h3 className="text-base font-semibold text-white">
                    {estimateCopy.title}
                  </h3>
                  {pricingEstimate && pricingEstimate.nights > 0 && (
                    <span className="rounded-full bg-[#c54b34]/20 px-3 py-0.5 text-xs font-semibold text-[#f39c8a]">
                      {formatNightCount(pricingEstimate.nights)}
                    </span>
                  )}
                </div>

                {pricingEstimate && pricingEstimate.nights > 0 ? (
                  <div className="mt-4 space-y-4">
                    <ul className="space-y-2 text-sm text-stone-200">
                      {pricingEstimate.breakdown.map((item) => (
                        <li
                          key={item.seasonId}
                          className="flex items-center justify-between gap-4"
                        >
                          <span>
                            {seasonTitles[item.seasonId]} ·{" "}
                            {formatNightCount(item.nights)} ×{" "}
                            {formatUsd(item.nightlyRateUsd, locale)}
                          </span>
                          <span className="font-medium text-white">
                            {formatUsd(item.subtotalUsd, locale)}
                          </span>
                        </li>
                      ))}
                    </ul>

                    {pricingEstimate.isMultiSeason && (
                      <p className="text-xs text-stone-300">
                        {estimateCopy.multiSeasonNote}
                      </p>
                    )}

                    {pricingEstimate.additionalCharges.length > 0 && (
                      <div className="border-t border-stone-700 pt-3 space-y-1.5 text-sm text-stone-200">
                        <p className="text-xs font-semibold uppercase tracking-wide text-stone-400">
                          {estimateCopy.additionalChargesLabel}
                        </p>
                        {pricingEstimate.additionalCharges.map((charge) => (
                          <div
                            key={charge.id}
                            className="flex items-center justify-between gap-4"
                          >
                            <span>{charge.label}</span>
                            <span className="font-medium text-white">
                              {charge.currency === "MXN"
                                ? formatMxn(charge.amount, locale)
                                : formatUsd(charge.amount, locale)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-4 border-t border-stone-700 pt-3">
                      <span className="text-sm font-semibold text-white">
                        {estimateCopy.subtotalLabel}
                      </span>
                      <span className="text-xl font-bold text-white">
                        {formatUsd(pricingEstimate.subtotalUsd, locale)}
                      </span>
                    </div>

                    <p className="text-xs leading-relaxed text-stone-400">
                      {estimateCopy.scopeNote}
                    </p>
                  </div>
                ) : (
                  <p className="mt-3 text-sm text-stone-300">
                    {estimateCopy.selectPrompt}
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="w-full lg:w-5/12 bg-stone-800 p-8 rounded-2xl shadow-lg border border-stone-700">
            <h3 className="text-2xl font-bold mb-6">{dict.formTitle}</h3>
            <form className="flex flex-col gap-6" onSubmit={handleSubmit}>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div>
                  <label
                    htmlFor="name"
                    className="block text-sm font-medium text-stone-300"
                  >
                    {dict.labels.name}
                  </label>
                  <input
                    type="text"
                    id="name"
                    name="name"
                    required
                    className="mt-2 block w-full rounded-md border-0 py-2 px-3 bg-stone-900 text-white shadow-sm ring-1 ring-inset ring-stone-700 focus:ring-2 focus:ring-inset focus:ring-[#c54b34] sm:text-sm sm:leading-6"
                    disabled={isPending}
                  />
                </div>
                <div>
                  <label
                    htmlFor="email"
                    className="block text-sm font-medium text-stone-300"
                  >
                    {dict.labels.email}
                  </label>
                  <input
                    type="email"
                    id="email"
                    name="email"
                    required
                    className="mt-2 block w-full rounded-md border-0 py-2 px-3 bg-stone-900 text-white shadow-sm ring-1 ring-inset ring-stone-700 focus:ring-2 focus:ring-inset focus:ring-[#c54b34] sm:text-sm sm:leading-6"
                    disabled={isPending}
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div>
                  <label
                    htmlFor="checkin"
                    className="block text-sm font-medium text-stone-300"
                  >
                    {dict.labels.checkin}
                  </label>
                  <input
                    type="date"
                    id="checkin"
                    name="checkin"
                    value={checkinValue}
                    readOnly
                    className="mt-2 block w-full rounded-md border-0 py-2 px-3 bg-stone-900 text-white shadow-sm ring-1 ring-inset ring-stone-700 focus:ring-2 focus:ring-inset focus:ring-[#c54b34] sm:text-sm sm:leading-6 opacity-70 cursor-not-allowed"
                  />
                </div>
                <div>
                  <label
                    htmlFor="checkout"
                    className="block text-sm font-medium text-stone-300"
                  >
                    {dict.labels.checkout}
                  </label>
                  <input
                    type="date"
                    id="checkout"
                    name="checkout"
                    value={checkoutValue}
                    readOnly
                    className="mt-2 block w-full rounded-md border-0 py-2 px-3 bg-stone-900 text-white shadow-sm ring-1 ring-inset ring-stone-700 focus:ring-2 focus:ring-inset focus:ring-[#c54b34] sm:text-sm sm:leading-6 opacity-70 cursor-not-allowed"
                  />
                </div>
              </div>
              <div>
                <label
                  htmlFor="message"
                  className="block text-sm font-medium text-stone-300"
                >
                  {dict.labels.message}
                </label>
                <textarea
                  id="message"
                  name="message"
                  rows={4}
                  className="mt-2 block w-full rounded-md border-0 py-2 px-3 bg-stone-900 text-white shadow-sm ring-1 ring-inset ring-stone-700 focus:ring-2 focus:ring-inset focus:ring-[#c54b34] sm:text-sm sm:leading-6"
                  placeholder={dict.placeholders.message}
                  disabled={isPending}
                ></textarea>
              </div>

              {statusMsg && (
                <div
                  className={`p-3 rounded-md text-sm ${
                    isSuccess
                      ? "bg-green-900/50 text-green-200"
                      : "bg-red-900/50 text-red-200"
                  }`}
                >
                  {statusMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={isPending}
                className="mt-2 rounded-md bg-[#c54b34] px-3.5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-[#a63f2b] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isPending ? dict.button.sending : dict.button.idle}
              </button>

              <p className="text-xs leading-relaxed text-stone-400">
                {estimateCopy.inquiryDisclaimer}
              </p>
            </form>

            {/* Alternative Booking via Airbnb */}
            <div className="mt-6 pt-6 border-t border-stone-700 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <p className="text-xs leading-relaxed text-stone-300">
                {airbnbCopy.text}
              </p>
              <a
                href={PRICING_CONFIG.airbnbUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full border border-stone-500 px-4 py-2 text-xs font-semibold text-stone-100 hover:bg-stone-700 hover:border-stone-400 transition-colors"
              >
                <span>{airbnbCopy.cta}</span>
                <svg
                  aria-hidden="true"
                  className="h-3.5 w-3.5"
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
