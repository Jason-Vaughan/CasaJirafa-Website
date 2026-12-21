"use client";

import { useMemo, useState } from "react";
import { DateRange } from "react-day-picker";
import AvailabilityCalendar, {
  CalendarLegendLabels,
} from "@/components/AvailabilityCalendar";
import { BlockedDateRange } from "@/lib/calendar";
import { sendInquiryAction } from "@/app/actions/sendInquiry";
import {
  ExchangeRateQuote,
  PRICING_CONFIG,
  SeasonId,
  StayPricingEstimate,
  StayValidationErrorCode,
  calculateStayPricing,
  formatCalendarDate,
  formatMxn,
  formatUsd,
  formatUsdAmount,
  getDefaultExchangeRateQuote,
  getPuertoVallartaTodayIso,
  toIsoDateString,
  toLocalNoonDate,
  validateStayAvailability,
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
  exchangeRate?: ExchangeRateQuote;
}

/**
 * Interactive direct-booking section combining the live availability calendar,
 * bidirectionally synchronized check-in/check-out inputs, live "Your Stay"
 * seasonal pricing summary, mandatory FX-converted checkout cleaning fee,
 * optional housekeeping preference, server-verified inquiry submission, and
 * alternative Airbnb booking link.
 *
 * @param props - Blocked ranges, localized dictionary, locale, FX quote, and display flags.
 * @returns Client-rendered booking section.
 */
export default function BookingSection({
  blockedDates,
  dict,
  locale = "en",
  showRates = true,
  seasonTitles = DEFAULT_SEASON_TITLES,
  exchangeRate,
}: BookingSectionProps) {
  const [checkinInput, setCheckinInput] = useState("");
  const [checkoutInput, setCheckoutInput] = useState("");
  const [guests, setGuests] = useState<number>(2);
  const [housekeepingRequested, setHousekeepingRequested] = useState(false);
  const [isPending, setIsPending] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [isSuccess, setIsSuccess] = useState(false);
  const [serverUpdatedEstimate, setServerUpdatedEstimate] =
    useState<StayPricingEstimate | null>(null);
  const [priceChangedNotice, setPriceChangedNotice] = useState(false);

  const pvTodayIso = getPuertoVallartaTodayIso();
  const resolvedExchangeRate = useMemo(
    () => exchangeRate ?? getDefaultExchangeRateQuote(),
    [exchangeRate]
  );
  const housekeepingFeeFormatted = formatMxn(
    PRICING_CONFIG.optionalHousekeepingMxn,
    locale
  );

  // Derive calendar DateRange directly from form date inputs so both stay 100% synchronized
  const selectedRange: DateRange | undefined = useMemo(() => {
    const fromDate = checkinInput ? toLocalNoonDate(checkinInput) : undefined;
    const toDate = checkoutInput ? toLocalNoonDate(checkoutInput) : undefined;
    const validFrom =
      fromDate && !Number.isNaN(fromDate.getTime()) ? fromDate : undefined;
    const validTo =
      toDate && !Number.isNaN(toDate.getTime()) ? toDate : undefined;

    if (!validFrom && !validTo) return undefined;
    return { from: validFrom, to: validTo };
  }, [checkinInput, checkoutInput]);

  // Live availability & date-range validation
  const validation = useMemo(() => {
    if (!checkinInput || !checkoutInput) return null;
    return validateStayAvailability(checkinInput, checkoutInput, blockedDates, {
      todayIso: pvTodayIso,
    });
  }, [checkinInput, checkoutInput, blockedDates, pvTodayIso]);

  // Live seasonal pricing calculation (or server-refreshed estimate after price change)
  const activeEstimate: StayPricingEstimate | null = useMemo(() => {
    if (!showRates || !validation || !validation.valid) return null;
    if (
      serverUpdatedEstimate &&
      serverUpdatedEstimate.checkInIso === validation.checkInIso &&
      serverUpdatedEstimate.checkOutIso === validation.checkOutIso
    ) {
      return serverUpdatedEstimate;
    }
    return calculateStayPricing(
      validation.checkInIso,
      validation.checkOutIso,
      PRICING_CONFIG,
      resolvedExchangeRate
    );
  }, [showRates, validation, serverUpdatedEstimate, resolvedExchangeRate]);

  const estimateCopy = dict.estimate ?? {
    heading: "YOUR STAY",
    selectPrompt:
      "Select your check-in and check-out dates on the calendar (or enter them above) to see your live itemized price breakdown.",
    checkinLabel: "Check-in:",
    checkoutLabel: "Check-out:",
    durationLabel: "Duration:",
    nightSingular: "night",
    nightPlural: "nights",
    subtotalLabel: "Accommodation subtotal",
    checkoutCleaningLabel: "Checkout cleaning fee",
    fxReferenceTemplate:
      "Converted at {effectiveRate} MXN/USD effective ({midMarketRate} mid-market − {spreadPct}% conversion/processing spread · {rateDate})",
    estimatedTotalLabel: "Estimated stay cost",
    additionalChargesLabel: "Configured taxes & fees",
    entireCondoNote:
      "Rates are for the entire condo, accommodating up to four guests.",
    housekeepingInfoPrefix: "Optional weekly housekeeping is available for ",
    housekeepingInfoSuffix: " per service.",
    housekeepingCheckboxLabel:
      "Add note: I'm interested in optional weekly housekeeping",
    housekeepingSelectedNote:
      "Optional weekly housekeeping requested (billed separately from USD accommodation subtotal).",
    priceChangedBanner:
      "Pricing has been updated since you loaded this quote. Please review the updated total below and click Send Inquiry to submit.",
    inquiryDisclaimer:
      "This is a reservation inquiry, not a confirmed booking. Final pricing and availability are subject to owner confirmation.",
  };

  const validationCopy: Record<StayValidationErrorCode, string> = {
    invalid_dates:
      dict.validation?.invalidDates ??
      "Please enter valid check-in and check-out dates.",
    past_date:
      dict.validation?.pastDate ??
      "Check-in date cannot be in the past (Puerto Vallarta local time).",
    reversed_dates:
      dict.validation?.reversedDates ??
      "Check-out date must be after the check-in date.",
    min_stay: (
      dict.validation?.minStay ??
      "Minimum stay is {minNights} night(s)."
    ).replace("{minNights}", String(PRICING_CONFIG.minNights)),
    unavailable_dates:
      dict.validation?.unavailableDates ??
      "Selected dates include unavailable nights. Please choose available dates.",
  };

  const calendarLegend: CalendarLegendLabels = dict.calendarLegend ?? {
    available: "Available",
    unavailable: "Unavailable",
    checkoutOnly: "Checkout only",
  };

  const airbnbCopy = dict.airbnbAlternative ?? {
    text: "Prefer booking through Airbnb? Airbnb pricing may differ from our direct-booking rates.",
    cta: "Book on Airbnb",
  };

  const guestsLabel = dict.labels?.guests ?? "Number of Guests";
  const guestOptionSingular = dict.labels?.guestSingular ?? "guest";
  const guestOptionPlural = dict.labels?.guestPlural ?? "guests";

  /**
   * Formats a localized singular/plural night count label.
   *
   * @param count - Number of nights.
   * @returns Formatted label (e.g. "1 night" or "7 nights").
   */
  const formatNightCount = (count: number): string =>
    `${count} ${count === 1 ? estimateCopy.nightSingular : estimateCopy.nightPlural}`;

  /**
   * Synchronizes calendar range selection into the editable form date inputs.
   *
   * @param range - Newly selected DateRange from AvailabilityCalendar.
   */
  const handleCalendarSelect = (range: DateRange | undefined) => {
    setCheckinInput(range?.from ? toIsoDateString(range.from) : "");
    setCheckoutInput(range?.to ? toIsoDateString(range.to) : "");
    setServerUpdatedEstimate(null);
    setPriceChangedNotice(false);
    setStatusMsg("");
  };

  /**
   * Handles manual editing of the check-in date input and syncs the calendar.
   *
   * @param value - New YYYY-MM-DD value from the check-in input.
   */
  const handleCheckinChange = (value: string) => {
    setCheckinInput(value);
    setServerUpdatedEstimate(null);
    setPriceChangedNotice(false);
    setStatusMsg("");
  };

  /**
   * Handles manual editing of the check-out date input and syncs the calendar.
   *
   * @param value - New YYYY-MM-DD value from the check-out input.
   */
  const handleCheckoutChange = (value: string) => {
    setCheckoutInput(value);
    setServerUpdatedEstimate(null);
    setPriceChangedNotice(false);
    setStatusMsg("");
  };

  /**
   * Submits the guest's direct reservation inquiry to the server action,
   * handling availability errors and server-detected price updates gracefully.
   *
   * @param e - Form submission event.
   */
  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!checkinInput || !checkoutInput) {
      alert(dict.messages.noDates);
      return;
    }

    if (validation && !validation.valid) {
      setIsSuccess(false);
      setStatusMsg(validationCopy[validation.code]);
      return;
    }

    setIsPending(true);
    setStatusMsg("");
    setIsSuccess(false);

    const formData = new FormData(e.currentTarget);
    formData.set("checkin", checkinInput);
    formData.set("checkout", checkoutInput);
    formData.set("guests", String(guests));
    formData.set("housekeeping", housekeepingRequested ? "yes" : "no");

    if (activeEstimate) {
      formData.set("quotedSubtotalUsd", String(activeEstimate.subtotalUsd));
      formData.set("quotedTotalUsd", String(activeEstimate.estimatedTotalUsd));
      formData.set("quotedSignature", activeEstimate.quoteSignature);
    }

    try {
      const result = await sendInquiryAction(formData);

      if (result.success) {
        setIsSuccess(true);
        setStatusMsg(dict.messages.success);
        (e.target as HTMLFormElement).reset();
        setCheckinInput("");
        setCheckoutInput("");
        setGuests(2);
        setHousekeepingRequested(false);
        setServerUpdatedEstimate(null);
        setPriceChangedNotice(false);
      } else if (result.priceChanged && result.updatedEstimate) {
        setIsSuccess(false);
        setServerUpdatedEstimate(result.updatedEstimate);
        setPriceChangedNotice(true);
        setStatusMsg(estimateCopy.priceChangedBanner);
      } else {
        setIsSuccess(false);
        setStatusMsg(dict.messages.error + (result.error ?? ""));
      }
    } catch {
      setIsSuccess(false);
      setStatusMsg(dict.messages.unexpected);
    } finally {
      setIsPending(false);
    }
  };

  const guestOptions = Array.from(
    { length: PRICING_CONFIG.maxGuests },
    (_, i) => i + 1
  );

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
          <div className="w-full lg:w-7/12 flex justify-center lg:justify-start">
            <AvailabilityCalendar
              blockedRanges={blockedDates}
              selectedRange={selectedRange}
              onSelectRange={handleCalendarSelect}
              legendLabels={calendarLegend}
            />
          </div>

          <div className="w-full lg:w-5/12 bg-stone-800 p-6 sm:p-8 rounded-2xl shadow-lg border border-stone-700">
            <h3 className="text-2xl font-bold mb-6">{dict.formTitle}</h3>
            <form className="flex flex-col gap-5" onSubmit={handleSubmit}>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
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
                    min={pvTodayIso}
                    value={checkinInput}
                    onChange={(e) => handleCheckinChange(e.target.value)}
                    disabled={isPending}
                    className="mt-2 block w-full rounded-md border-0 py-2 px-3 bg-stone-900 text-white shadow-sm ring-1 ring-inset ring-stone-700 focus:ring-2 focus:ring-inset focus:ring-[#c54b34] sm:text-sm sm:leading-6"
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
                    min={checkinInput || pvTodayIso}
                    value={checkoutInput}
                    onChange={(e) => handleCheckoutChange(e.target.value)}
                    disabled={isPending}
                    className="mt-2 block w-full rounded-md border-0 py-2 px-3 bg-stone-900 text-white shadow-sm ring-1 ring-inset ring-stone-700 focus:ring-2 focus:ring-inset focus:ring-[#c54b34] sm:text-sm sm:leading-6"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="guests"
                  className="block text-sm font-medium text-stone-300"
                >
                  {guestsLabel}
                </label>
                <select
                  id="guests"
                  name="guests"
                  value={guests}
                  onChange={(e) => setGuests(Number(e.target.value))}
                  disabled={isPending}
                  className="mt-2 block w-full rounded-md border-0 py-2 px-3 bg-stone-900 text-white shadow-sm ring-1 ring-inset ring-stone-700 focus:ring-2 focus:ring-inset focus:ring-[#c54b34] sm:text-sm sm:leading-6"
                >
                  {guestOptions.map((count) => (
                    <option key={count} value={count}>
                      {count}{" "}
                      {count === 1 ? guestOptionSingular : guestOptionPlural}
                    </option>
                  ))}
                </select>
              </div>

              {/* Optional Weekly Housekeeping Preference (unchecked by default, separate from USD subtotal) */}
              <div className="rounded-xl border border-stone-700/80 bg-stone-900/60 p-4">
                <p className="text-xs text-stone-300">
                  {estimateCopy.housekeepingInfoPrefix}
                  <strong className="font-semibold text-white">
                    {housekeepingFeeFormatted}
                  </strong>
                  {estimateCopy.housekeepingInfoSuffix}
                </p>
                <label
                  htmlFor="housekeeping"
                  className="mt-3 flex items-start gap-2.5 text-sm text-stone-200 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    id="housekeeping"
                    name="housekeeping"
                    checked={housekeepingRequested}
                    onChange={(e) => setHousekeepingRequested(e.target.checked)}
                    disabled={isPending}
                    className="mt-0.5 h-4 w-4 rounded border-stone-600 bg-stone-800 text-[#c54b34] focus:ring-[#c54b34]"
                  />
                  <span>
                    {estimateCopy.housekeepingCheckboxLabel} (
                    {housekeepingFeeFormatted})
                  </span>
                </label>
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
                  rows={3}
                  className="mt-2 block w-full rounded-md border-0 py-2 px-3 bg-stone-900 text-white shadow-sm ring-1 ring-inset ring-stone-700 focus:ring-2 focus:ring-inset focus:ring-[#c54b34] sm:text-sm sm:leading-6"
                  placeholder={dict.placeholders.message}
                  disabled={isPending}
                ></textarea>
              </div>

              {/* YOUR STAY Reservation Summary — Immediately Above Send Inquiry Button */}
              {showRates && (
                <div
                  aria-live="polite"
                  data-testid="your-stay-summary"
                  className="rounded-xl border border-stone-600 bg-stone-900/90 p-5 shadow-inner"
                >
                  <h4 className="text-xs font-bold uppercase tracking-widest text-[#f39c8a]">
                    {estimateCopy.heading}
                  </h4>

                  {validation && !validation.valid ? (
                    <p
                      role="alert"
                      className="mt-3 rounded-lg bg-red-950/70 border border-red-800/70 px-3.5 py-2.5 text-sm text-red-200"
                    >
                      {validationCopy[validation.code]}
                    </p>
                  ) : activeEstimate && activeEstimate.nights > 0 ? (
                    <div className="mt-3 space-y-4">
                      {priceChangedNotice && (
                        <div
                          role="alert"
                          className="rounded-lg bg-amber-950/70 border border-amber-600/60 px-3.5 py-2.5 text-xs text-amber-200"
                        >
                          {estimateCopy.priceChangedBanner}
                        </div>
                      )}

                      <dl className="space-y-1 text-sm text-stone-200">
                        <div className="flex justify-between gap-3">
                          <dt className="text-stone-400">
                            {estimateCopy.checkinLabel}
                          </dt>
                          <dd className="font-medium text-white">
                            {formatCalendarDate(
                              activeEstimate.checkInIso,
                              locale
                            )}
                          </dd>
                        </div>
                        <div className="flex justify-between gap-3">
                          <dt className="text-stone-400">
                            {estimateCopy.checkoutLabel}
                          </dt>
                          <dd className="font-medium text-white">
                            {formatCalendarDate(
                              activeEstimate.checkOutIso,
                              locale
                            )}
                          </dd>
                        </div>
                        <div className="flex justify-between gap-3">
                          <dt className="text-stone-400">
                            {estimateCopy.durationLabel}
                          </dt>
                          <dd className="font-medium text-white">
                            {formatNightCount(activeEstimate.nights)}
                          </dd>
                        </div>
                      </dl>

                      <ul className="space-y-2 border-t border-stone-700/80 pt-3 text-sm text-stone-200">
                        {activeEstimate.breakdown.map((item) => (
                          <li
                            key={item.seasonId}
                            className="flex items-baseline justify-between gap-3"
                          >
                            <span>
                              {formatNightCount(item.nights)} —{" "}
                              {seasonTitles[item.seasonId]} @{" "}
                              {formatUsdAmount(item.nightlyRateUsd, locale)}
                            </span>
                            <span className="font-medium text-white tabular-nums">
                              {formatUsdAmount(item.subtotalUsd, locale)}
                            </span>
                          </li>
                        ))}
                      </ul>

                      <div className="border-t border-stone-700 pt-3 space-y-2">
                        <div className="flex items-baseline justify-between gap-3 text-sm text-stone-300">
                          <span>{estimateCopy.subtotalLabel}</span>
                          <span className="font-medium text-white tabular-nums">
                            {formatUsdAmount(activeEstimate.subtotalUsd, locale)}
                          </span>
                        </div>

                        {activeEstimate.checkoutCleaningFee && (
                          <div className="space-y-1">
                            <div className="flex items-baseline justify-between gap-3 text-sm text-stone-300">
                              <span>
                                {estimateCopy.checkoutCleaningLabel ??
                                  "Checkout cleaning fee"}{" "}
                                (
                                {formatMxn(
                                  activeEstimate.checkoutCleaningFee.mxnAmount,
                                  locale
                                )}
                                )
                              </span>
                              <span
                                data-testid="checkout-cleaning-fee-usd"
                                className="font-medium text-white tabular-nums"
                              >
                                {formatUsdAmount(
                                  activeEstimate.checkoutCleaningFee.usdAmount,
                                  locale
                                )}
                              </span>
                            </div>
                            <p className="text-[11px] leading-snug text-stone-400">
                              {(
                                estimateCopy.fxReferenceTemplate ??
                                "Converted at {effectiveRate} MXN/USD effective ({midMarketRate} mid-market − {spreadPct}% conversion/processing spread · {rateDate})"
                              )
                                .replace(
                                  "{effectiveRate}",
                                  activeEstimate.checkoutCleaningFee.exchangeRate.effectiveMxnPerUsd.toFixed(
                                    2
                                  )
                                )
                                .replace(
                                  "{midMarketRate}",
                                  activeEstimate.checkoutCleaningFee.exchangeRate.midMarketMxnPerUsd.toFixed(
                                    2
                                  )
                                )
                                .replace(
                                  "{spreadPct}",
                                  (
                                    activeEstimate.checkoutCleaningFee
                                      .exchangeRate.spreadPct * 100
                                  ).toFixed(2)
                                )
                                .replace(
                                  "{rateDate}",
                                  activeEstimate.checkoutCleaningFee
                                    .exchangeRate.rateDate
                                )}
                            </p>
                          </div>
                        )}

                        {activeEstimate.additionalCharges.length > 0 && (
                          <div className="space-y-1.5 pt-1 text-sm text-stone-300">
                            <p className="text-xs font-semibold uppercase tracking-wide text-stone-400">
                              {estimateCopy.additionalChargesLabel}
                            </p>
                            {activeEstimate.additionalCharges.map((charge) => (
                              <div
                                key={charge.id}
                                className="flex items-baseline justify-between gap-3"
                              >
                                <span>{charge.label}</span>
                                <span className="font-medium text-white tabular-nums">
                                  {charge.currency === "MXN"
                                    ? formatMxn(charge.amount, locale)
                                    : formatUsd(charge.amount, locale)}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="flex items-baseline justify-between gap-3 pt-2 border-t border-stone-700/80">
                          <span className="text-base font-semibold text-white">
                            {estimateCopy.estimatedTotalLabel}
                          </span>
                          <span
                            data-testid="estimated-stay-total"
                            className="text-2xl font-bold text-white tabular-nums"
                          >
                            {formatUsd(
                              activeEstimate.estimatedTotalUsd,
                              locale
                            )}
                          </span>
                        </div>
                      </div>

                      {housekeepingRequested && (
                        <p className="text-xs text-amber-200/90">
                          {estimateCopy.housekeepingSelectedNote}
                        </p>
                      )}

                      <div className="space-y-1.5 pt-2 border-t border-stone-800 text-xs leading-relaxed text-stone-400">
                        <p>{estimateCopy.entireCondoNote}</p>
                        <p>{estimateCopy.inquiryDisclaimer}</p>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-2.5 space-y-2">
                      <p className="text-sm text-stone-300">
                        {estimateCopy.selectPrompt}
                      </p>
                      <p className="text-xs text-stone-400">
                        {estimateCopy.inquiryDisclaimer}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {statusMsg && !priceChangedNotice && (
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
                disabled={isPending || Boolean(validation && !validation.valid)}
                className="rounded-md bg-[#c54b34] px-3.5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-[#a63f2b] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isPending ? dict.button.sending : dict.button.idle}
              </button>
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
