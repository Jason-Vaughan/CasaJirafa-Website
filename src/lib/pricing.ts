/**
 * Single Source of Truth (SSOT) for Casa Jirafa direct-booking seasonal rates,
 * date windows, availability validation, stay calculations, and email quote
 * formatting.
 *
 * OWNERS: To update nightly rates, seasonal date boundaries, Semana Santa
 * dates, minimum-stay requirements, or confirmed taxes/fees, edit ONLY
 * {@link PRICING_CONFIG} below. The public Rates & Seasons table, live
 * reservation calculator, availability validator, and inquiry/confirmation
 * emails all read directly from this configuration.
 */

import type { BlockedDateRange } from "@/lib/calendar";

export type SeasonId = "low" | "shoulder" | "high" | "holiday";

export interface DateWindow {
  /** Inclusive start month (1-12). */
  startMonth: number;
  /** Inclusive start day of month (1-31). */
  startDay: number;
  /** Inclusive end month (1-12). */
  endMonth: number;
  /** Inclusive end day of month (1-31). */
  endDay: number;
}

export interface IsoDateRange {
  /** Inclusive start date in YYYY-MM-DD format. */
  start: string;
  /** Inclusive end date in YYYY-MM-DD format. */
  end: string;
}

export interface SeasonConfig {
  id: SeasonId;
  /** Nightly rate in USD for the entire condo (up to maxGuests registered guests). */
  nightlyRateUsd: number;
  /** Display priority order in the Rates & Seasons overview. */
  displayOrder: number;
  /** Whether this season overrides all non-holiday seasonal rates. */
  overridesOtherSeasons: boolean;
  /** Recurring annual date windows (inclusive, supports year-wrap). */
  dateWindows: DateWindow[];
  /** Whether annual configurable Semana Santa ranges also belong to this season. */
  includesSemanaSanta?: boolean;
}

export interface AdditionalCharge {
  id: string;
  label: string;
  amount: number;
  currency: "USD" | "MXN";
}

export interface SemanaSantaConfig {
  /**
   * Inclusive start offset in days relative to Easter Sunday.
   * Default `-7` corresponds to Palm Sunday.
   */
  startOffsetDays: number;
  /**
   * Inclusive end offset in days relative to Easter Sunday.
   * Default `0` corresponds to Easter Sunday (use e.g. `7` to extend through Semana de Pascua).
   */
  endOffsetDays: number;
}

export interface ExchangeRateConfig {
  /**
   * Percentage loss/spread applied to mid-market USD->MXN rate to account for
   * currency conversion and payment processing fees.
   * Derived from 20.00 -> 19.25 MXN/USD: (20 - 19.25) / 20 = 0.0375 (3.75%).
   */
  conversionSpreadPct: number;
  /** Fallback mid-market MXN per 1 USD used only when live FX APIs are unreachable. */
  fallbackMidMarketMxnPerUsd: number;
}

export interface ExchangeRateQuote {
  /** Mid-market MXN per 1 USD from the FX feed (or fallback). */
  midMarketMxnPerUsd: number;
  /** Effective MXN per 1 USD after subtracting the conversion/processing spread. */
  effectiveMxnPerUsd: number;
  /** Spread fraction applied (e.g. 0.0375 for 3.75%). */
  spreadPct: number;
  /** Effective date reported by the FX source (YYYY-MM-DD). */
  rateDate: string;
  /** FX source identifier preserved on quotes and emails for auditability. */
  source: "frankfurter" | "open-er-api" | "fallback";
}

export interface CheckoutCleaningFee {
  mxnAmount: number;
  usdAmount: number;
  exchangeRate: ExchangeRateQuote;
}

export interface PricingConfig {
  currency: "USD";
  /** IANA timezone used for Puerto Vallarta local calendar dates. */
  timeZone: string;
  maxGuests: number;
  /** Minimum number of nights required for a direct booking inquiry. */
  minNights: number;
  airbnbUrl: string;
  /** Mandatory end-of-stay checkout cleaning fee in MXN. */
  mandatoryCheckoutCleaningMxn: number;
  /** Optional weekly mid-stay housekeeping fee in MXN per service. */
  optionalHousekeepingMxn: number;
  /** Live USD->MXN conversion spread and fallback configuration. */
  exchangeRate: ExchangeRateConfig;
  /** Seasonal pricing tiers and their authoritative date windows. */
  seasons: Record<SeasonId, SeasonConfig>;
  /**
   * Dynamic Semana Santa holiday configuration calculated via the Gregorian
   * Easter computus algorithm for any reservation year.
   */
  semanaSanta: SemanaSantaConfig;
  /**
   * Confirmed mandatory taxes or additional fees.
   * Keep empty unless explicitly confirmed and approved by the owners.
   */
  additionalCharges: AdditionalCharge[];
}

export interface NightlyRateDetail {
  /** Night date in YYYY-MM-DD format (Puerto Vallarta local calendar date). */
  date: string;
  seasonId: SeasonId;
  nightlyRateUsd: number;
}

export interface SeasonBreakdownItem {
  seasonId: SeasonId;
  nights: number;
  nightlyRateUsd: number;
  subtotalUsd: number;
}

export interface StayPricingEstimate {
  checkInIso: string;
  checkOutIso: string;
  nights: number;
  currency: "USD";
  subtotalUsd: number;
  /** Mandatory end-of-stay checkout cleaning fee converted from MXN to USD. */
  checkoutCleaningFee: CheckoutCleaningFee | null;
  /** Total in USD including accommodation subtotal, checkout cleaning fee, and any confirmed USD charges. */
  estimatedTotalUsd: number;
  isMultiSeason: boolean;
  breakdown: SeasonBreakdownItem[];
  nightlyDetails: NightlyRateDetail[];
  additionalCharges: AdditionalCharge[];
  /** Deterministic quote fingerprint used for server-side price-change detection. */
  quoteSignature: string;
}

export type StayValidationErrorCode =
  | "invalid_dates"
  | "past_date"
  | "reversed_dates"
  | "min_stay"
  | "unavailable_dates";

export type StayAvailabilityResult =
  | {
      valid: true;
      checkInIso: string;
      checkOutIso: string;
      nights: number;
    }
  | {
      valid: false;
      code: StayValidationErrorCode;
      minNights?: number;
      unavailableNights?: string[];
    };

/**
 * Authoritative configuration for all Casa Jirafa direct-booking rates,
 * seasonal date boundaries, Semana Santa dates, and booking policies.
 */
export const PRICING_CONFIG: PricingConfig = {
  currency: "USD",
  timeZone: "America/Mexico_City",
  maxGuests: 4,
  minNights: 1,
  airbnbUrl: "https://airbnb.com/h/casa-jirafa",
  mandatoryCheckoutCleaningMxn: 500,
  optionalHousekeepingMxn: 500,
  exchangeRate: {
    // 20.00 MXN/USD mid-market -> 19.25 MXN/USD net after fees = 3.75% spread
    conversionSpreadPct: 0.0375,
    fallbackMidMarketMxnPerUsd: 20.0,
  },
  seasons: {
    low: {
      id: "low",
      nightlyRateUsd: 85,
      displayOrder: 1,
      overridesOtherSeasons: false,
      dateWindows: [{ startMonth: 6, startDay: 1, endMonth: 10, endDay: 31 }],
    },
    shoulder: {
      id: "shoulder",
      nightlyRateUsd: 105,
      displayOrder: 2,
      overridesOtherSeasons: false,
      dateWindows: [
        { startMonth: 5, startDay: 1, endMonth: 5, endDay: 31 },
        { startMonth: 11, startDay: 1, endMonth: 11, endDay: 30 },
      ],
    },
    high: {
      id: "high",
      nightlyRateUsd: 125,
      displayOrder: 3,
      overridesOtherSeasons: false,
      dateWindows: [{ startMonth: 12, startDay: 1, endMonth: 4, endDay: 30 }],
    },
    holiday: {
      id: "holiday",
      nightlyRateUsd: 175,
      displayOrder: 4,
      overridesOtherSeasons: true,
      dateWindows: [{ startMonth: 12, startDay: 20, endMonth: 1, endDay: 4 }],
      includesSemanaSanta: true,
    },
  },
  semanaSanta: {
    // Palm Sunday (-7) through Easter Sunday (0), inclusive, computed dynamically for any year
    startOffsetDays: -7,
    endOffsetDays: 0,
  },
  additionalCharges: [],
};

/**
 * Returns all seasonal configurations sorted by display order.
 *
 * @param config - Optional pricing configuration override.
 * @returns Ordered array of seasonal configurations.
 */
export function getOrderedSeasons(
  config: PricingConfig = PRICING_CONFIG
): SeasonConfig[] {
  return Object.values(config.seasons).sort(
    (a, b) => a.displayOrder - b.displayOrder
  );
}

/**
 * Returns the lowest nightly rate in USD across all configured seasons.
 *
 * @param config - Optional pricing configuration override.
 * @returns Starting nightly rate in USD.
 */
export function getStartingNightlyRateUsd(
  config: PricingConfig = PRICING_CONFIG
): number {
  return Math.min(
    ...Object.values(config.seasons).map((season) => season.nightlyRateUsd)
  );
}

/**
 * Returns today's calendar date in Puerto Vallarta's local timezone as YYYY-MM-DD.
 *
 * @param now - Optional reference instant (defaults to current time).
 * @param timeZone - IANA timezone identifier (defaults to PRICING_CONFIG.timeZone).
 * @returns Calendar date formatted as YYYY-MM-DD.
 */
export function getPuertoVallartaTodayIso(
  now: Date = new Date(),
  timeZone: string = PRICING_CONFIG.timeZone
): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);

  const year = parts.find((p) => p.type === "year")?.value ?? "1970";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

/**
 * Normalizes a Date or YYYY-MM-DD string to a local calendar Date at noon
 * so daylight-saving transitions cannot cause off-by-one day shifts.
 *
 * @param input - A Date instance or YYYY-MM-DD string.
 * @returns Local Date set to 12:00:00, or an invalid Date if unparseable.
 */
export function toLocalNoonDate(input: Date | string): Date {
  if (typeof input === "string") {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(input.trim());
    if (!match) {
      return new Date(NaN);
    }
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const parsed = new Date(year, month - 1, day, 12, 0, 0, 0);
    if (
      parsed.getFullYear() !== year ||
      parsed.getMonth() !== month - 1 ||
      parsed.getDate() !== day
    ) {
      return new Date(NaN);
    }
    return parsed;
  }

  if (Number.isNaN(input.getTime())) {
    return new Date(NaN);
  }

  return new Date(
    input.getFullYear(),
    input.getMonth(),
    input.getDate(),
    12,
    0,
    0,
    0
  );
}

/**
 * Formats a Date or YYYY-MM-DD input into a canonical YYYY-MM-DD calendar string.
 *
 * @param input - Date instance or YYYY-MM-DD string.
 * @returns Calendar date formatted as YYYY-MM-DD, or empty string if invalid.
 */
export function toIsoDateString(input: Date | string): string {
  const date = toLocalNoonDate(input);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Adds a whole number of calendar days to a YYYY-MM-DD string without timezone drift.
 *
 * @param isoDate - Starting calendar date (YYYY-MM-DD).
 * @param days - Positive or negative number of days to shift.
 * @returns Shifted calendar date (YYYY-MM-DD).
 */
export function addCalendarDays(isoDate: string, days: number): string {
  const date = toLocalNoonDate(isoDate);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  date.setDate(date.getDate() + days);
  return toIsoDateString(date);
}

/**
 * Formats a YYYY-MM-DD calendar date into a human-readable localized date
 * without timezone shifting (e.g., "November 28, 2027").
 *
 * @param isoDate - Calendar date in YYYY-MM-DD format.
 * @param locale - Active site locale ('en', 'es', or 'fr').
 * @returns Localized full calendar date string.
 */
export function formatCalendarDate(
  isoDate: string,
  locale: string = "en"
): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) {
    return isoDate;
  }
  const utcNoon = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12, 0, 0)
  );
  const intlLocale =
    locale === "es" ? "es-MX" : locale === "fr" ? "fr-FR" : "en-US";
  return new Intl.DateTimeFormat(intlLocale, {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(utcNoon);
}

/**
 * Formats a recurring month/day DateWindow into a localized human-readable range
 * directly from {@link PRICING_CONFIG} so updating dates updates all tables.
 *
 * @param window - Recurring annual DateWindow.
 * @param locale - Active site locale ('en', 'es', or 'fr').
 * @returns Localized date range string (e.g., "June 1 – October 31").
 */
export function formatDateWindow(
  window: DateWindow,
  locale: string = "en"
): string {
  const intlLocale =
    locale === "es" ? "es-MX" : locale === "fr" ? "fr-FR" : "en-US";
  const fmt = new Intl.DateTimeFormat(intlLocale, {
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
  const startDate = new Date(
    Date.UTC(2028, window.startMonth - 1, window.startDay, 12, 0, 0)
  );
  const endDate = new Date(
    Date.UTC(2028, window.endMonth - 1, window.endDay, 12, 0, 0)
  );
  return `${fmt.format(startDate)} – ${fmt.format(endDate)}`;
}

/**
 * Formats all date windows for a season directly from {@link SeasonConfig}.
 *
 * @param season - Season configuration from PRICING_CONFIG.
 * @param locale - Active site locale ('en', 'es', or 'fr').
 * @param semanaSantaLabel - Localized label appended when Semana Santa applies.
 * @returns Human-readable season date summary.
 */
export function formatSeasonDateSummary(
  season: SeasonConfig,
  locale: string = "en",
  semanaSantaLabel: string = "Semana Santa"
): string {
  const joiner = locale === "es" ? " y " : locale === "fr" ? " et " : " & ";
  const parts = season.dateWindows.map((win) => formatDateWindow(win, locale));
  if (season.includesSemanaSanta) {
    parts.push(semanaSantaLabel);
  }
  return parts.join(joiner);
}

/**
 * Checks whether a calendar month/day falls inside an inclusive DateWindow,
 * supporting windows that wrap across the December-to-January boundary.
 *
 * @param month - 1-indexed month (1-12).
 * @param day - 1-indexed day of month (1-31).
 * @param window - Inclusive calendar date window.
 * @returns True if the month/day falls within the window.
 */
function isWithinDateWindow(
  month: number,
  day: number,
  window: DateWindow
): boolean {
  const value = month * 100 + day;
  const start = window.startMonth * 100 + window.startDay;
  const end = window.endMonth * 100 + window.endDay;

  if (start <= end) {
    return value >= start && value <= end;
  }
  // Wraps across year boundary (e.g., Dec 20 – Jan 4)
  return value >= start || value <= end;
}

/**
 * Computes Gregorian Easter Sunday for any year >= 1583 using the anonymous
 * Meeus/Jones/Butcher computus algorithm without hardcoded tables or APIs.
 *
 * @param year - Four-digit Gregorian calendar year.
 * @returns Easter Sunday calendar date in YYYY-MM-DD format.
 */
export function getEasterSundayIso(year: number): string {
  if (!Number.isInteger(year) || year < 1583) {
    throw new Error(`Invalid Gregorian year for Easter calculation: ${year}`);
  }

  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31); // 3 = March, 4 = April
  const day = ((h + l - 7 * m + 114) % 31) + 1;

  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/**
 * Computes the inclusive Semana Santa holiday date range for a given year
 * by applying the configured start and end offsets to Gregorian Easter Sunday.
 *
 * @param year - Four-digit Gregorian calendar year.
 * @param config - Optional pricing configuration override.
 * @returns Inclusive start and end dates (YYYY-MM-DD) for Semana Santa.
 */
export function getSemanaSantaRange(
  year: number,
  config: PricingConfig = PRICING_CONFIG
): IsoDateRange {
  const easterIso = getEasterSundayIso(year);
  const startOffset = Math.min(
    config.semanaSanta.startOffsetDays,
    config.semanaSanta.endOffsetDays
  );
  const endOffset = Math.max(
    config.semanaSanta.startOffsetDays,
    config.semanaSanta.endOffsetDays
  );

  return {
    start: addCalendarDays(easterIso, startOffset),
    end: addCalendarDays(easterIso, endOffset),
  };
}

/**
 * Returns the next upcoming (or currently active) Semana Santa date range
 * relative to Puerto Vallarta's local calendar date.
 *
 * @param todayIso - Optional YYYY-MM-DD reference date (defaults to PV today).
 * @param config - Optional pricing configuration override.
 * @returns Inclusive Semana Santa range for the current or next calendar year.
 */
export function getUpcomingSemanaSantaRange(
  todayIso?: string,
  config: PricingConfig = PRICING_CONFIG
): IsoDateRange {
  const referenceIso =
    todayIso ?? getPuertoVallartaTodayIso(new Date(), config.timeZone);
  const currentYear = Number(referenceIso.slice(0, 4));
  const thisYearRange = getSemanaSantaRange(currentYear, config);

  if (referenceIso <= thisYearRange.end) {
    return thisYearRange;
  }
  return getSemanaSantaRange(currentYear + 1, config);
}

/**
 * Formats an inclusive IsoDateRange into a localized display range
 * (e.g., "March 21 – March 28, 2027").
 *
 * @param range - Inclusive YYYY-MM-DD start and end dates.
 * @param locale - Active site locale ('en', 'es', or 'fr').
 * @returns Localized human-readable date range.
 */
export function formatIsoDateRange(
  range: IsoDateRange,
  locale: string = "en"
): string {
  const startYear = range.start.slice(0, 4);
  const endYear = range.end.slice(0, 4);

  if (startYear === endYear) {
    const startMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(range.start);
    if (startMatch) {
      const intlLocale =
        locale === "es" ? "es-MX" : locale === "fr" ? "fr-FR" : "en-US";
      const startNoYear = new Intl.DateTimeFormat(intlLocale, {
        month: "long",
        day: "numeric",
        timeZone: "UTC",
      }).format(
        new Date(
          Date.UTC(
            Number(startMatch[1]),
            Number(startMatch[2]) - 1,
            Number(startMatch[3]),
            12,
            0,
            0
          )
        )
      );
      return `${startNoYear} – ${formatCalendarDate(range.end, locale)}`;
    }
  }

  return `${formatCalendarDate(range.start, locale)} – ${formatCalendarDate(range.end, locale)}`;
}

/**
 * Checks whether a normalized local date matches any date window (or dynamic
 * Gregorian Easter computus Semana Santa range) configured on a {@link SeasonConfig}.
 *
 * @param date - Normalized local Date.
 * @param season - Season configuration to test.
 * @param config - Full pricing configuration.
 * @returns True if the date falls within this season's rules.
 */
function matchesSeason(
  date: Date,
  season: SeasonConfig,
  config: PricingConfig
): boolean {
  const month = date.getMonth() + 1;
  const day = date.getDate();

  for (const window of season.dateWindows) {
    if (isWithinDateWindow(month, day, window)) {
      return true;
    }
  }

  if (season.includesSemanaSanta) {
    const iso = toIsoDateString(date);
    const year = date.getFullYear();
    for (const candidateYear of [year - 1, year, year + 1]) {
      const range = getSemanaSantaRange(candidateYear, config);
      if (iso >= range.start && iso <= range.end) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Resolves the applicable season configuration for a single calendar night.
 * Seasons marked with `overridesOtherSeasons` (Holiday Season) take precedence
 * over all standard seasonal rates.
 *
 * @param dateInput - Night date as Date or YYYY-MM-DD string.
 * @param config - Optional pricing configuration override.
 * @returns The matching {@link SeasonConfig} for that night.
 */
export function getSeasonForDate(
  dateInput: Date | string,
  config: PricingConfig = PRICING_CONFIG
): SeasonConfig {
  const date = toLocalNoonDate(dateInput);
  if (Number.isNaN(date.getTime())) {
    throw new Error(
      `Invalid date provided to getSeasonForDate: ${String(dateInput)}`
    );
  }

  const allSeasons = getOrderedSeasons(config);

  // Override seasons (Holiday) take precedence over standard seasons
  for (const season of allSeasons) {
    if (season.overridesOtherSeasons && matchesSeason(date, season, config)) {
      return season;
    }
  }

  // Standard seasonal tiers
  for (const season of allSeasons) {
    if (!season.overridesOtherSeasons && matchesSeason(date, season, config)) {
      return season;
    }
  }

  return config.seasons.high;
}

/**
 * Builds an {@link ExchangeRateQuote} by applying the configured conversion and
 * processing spread to a mid-market USD->MXN exchange rate.
 *
 * @param midMarketMxnPerUsd - Mid-market MXN per 1 USD.
 * @param rateDate - Rate date string (YYYY-MM-DD).
 * @param source - FX provider identifier.
 * @param config - Optional pricing configuration override.
 * @returns Structured exchange rate quote with effective rate.
 */
export function buildExchangeRateQuote(
  midMarketMxnPerUsd: number,
  rateDate: string,
  source: ExchangeRateQuote["source"],
  config: PricingConfig = PRICING_CONFIG
): ExchangeRateQuote {
  const spreadPct = config.exchangeRate.conversionSpreadPct;
  const effectiveMxnPerUsd = Number(
    (midMarketMxnPerUsd * (1 - spreadPct)).toFixed(4)
  );

  return {
    midMarketMxnPerUsd: Number(midMarketMxnPerUsd.toFixed(4)),
    effectiveMxnPerUsd,
    spreadPct,
    rateDate,
    source,
  };
}

/**
 * Returns a deterministic fallback {@link ExchangeRateQuote} using the
 * configured fallback mid-market rate (20.00 MXN/USD -> 19.25 effective).
 *
 * @param config - Optional pricing configuration override.
 * @returns Fallback exchange rate quote.
 */
export function getDefaultExchangeRateQuote(
  config: PricingConfig = PRICING_CONFIG
): ExchangeRateQuote {
  return buildExchangeRateQuote(
    config.exchangeRate.fallbackMidMarketMxnPerUsd,
    getPuertoVallartaTodayIso(new Date(), config.timeZone),
    "fallback",
    config
  );
}

/**
 * Converts an MXN fee amount to its whole-dollar USD equivalent using the
 * effective exchange rate (after conversion/processing spread), rounding up to
 * the nearest whole USD so the owners never come up short on peso payouts.
 *
 * @param mxnAmount - Fee amount in Mexican pesos.
 * @param exchangeRate - Exchange rate quote containing effectiveMxnPerUsd.
 * @returns Whole-dollar USD equivalent.
 */
export function convertMxnToUsd(
  mxnAmount: number,
  exchangeRate: ExchangeRateQuote
): number {
  if (mxnAmount <= 0 || exchangeRate.effectiveMxnPerUsd <= 0) {
    return 0;
  }
  return Math.ceil(mxnAmount / exchangeRate.effectiveMxnPerUsd);
}

/**
 * Computes a deterministic signature string for a stay pricing estimate so the
 * server can verify whether pricing or FX conversion changed since the guest
 * viewed their quote.
 *
 * @param estimate - Breakdown, fees, and total fields of a stay pricing estimate.
 * @returns Deterministic signature string.
 */
export function buildQuoteSignature(
  estimate: Pick<
    StayPricingEstimate,
    | "checkInIso"
    | "checkOutIso"
    | "nights"
    | "subtotalUsd"
    | "checkoutCleaningFee"
    | "estimatedTotalUsd"
    | "breakdown"
    | "additionalCharges"
  >
): string {
  const breakdownPart = estimate.breakdown
    .map((b) => `${b.seasonId}:${b.nights}:${b.nightlyRateUsd}`)
    .join("|");
  const cleaningPart = estimate.checkoutCleaningFee
    ? `clean=${estimate.checkoutCleaningFee.mxnAmount}mxn:${estimate.checkoutCleaningFee.usdAmount}usd`
    : "clean=0";
  const chargesPart = estimate.additionalCharges
    .map((c) => `${c.id}:${c.amount}:${c.currency}`)
    .join("|");
  return `${estimate.checkInIso}..${estimate.checkOutIso}|n=${estimate.nights}|sub=${estimate.subtotalUsd}|${cleaningPart}|tot=${estimate.estimatedTotalUsd}|${breakdownPart}|chg=${chargesPart}`;
}

/**
 * Calculates the nightly seasonal breakdown, mandatory end-of-stay checkout
 * cleaning fee (converted from MXN using the effective USD/MXN rate), and
 * estimated total for a stay from check-in (inclusive) to check-out (exclusive).
 * The check-out date is never billed as a night.
 *
 * @param checkIn - Check-in date (first night of stay).
 * @param checkOut - Check-out date (departure day; not billed).
 * @param config - Optional pricing configuration override.
 * @param exchangeRate - Optional live USD->MXN exchange rate quote.
 * @returns Structured stay pricing estimate.
 */
export function calculateStayPricing(
  checkIn: Date | string,
  checkOut: Date | string,
  config: PricingConfig = PRICING_CONFIG,
  exchangeRate?: ExchangeRateQuote
): StayPricingEstimate {
  const start = toLocalNoonDate(checkIn);
  const end = toLocalNoonDate(checkOut);
  const checkInIso = toIsoDateString(start);
  const checkOutIso = toIsoDateString(end);

  if (
    Number.isNaN(start.getTime()) ||
    Number.isNaN(end.getTime()) ||
    end <= start
  ) {
    const emptyBase = {
      checkInIso,
      checkOutIso,
      nights: 0,
      currency: config.currency,
      subtotalUsd: 0,
      checkoutCleaningFee: null,
      estimatedTotalUsd: 0,
      isMultiSeason: false,
      breakdown: [],
      nightlyDetails: [],
      additionalCharges: [...config.additionalCharges],
    };
    return {
      ...emptyBase,
      quoteSignature: buildQuoteSignature(emptyBase),
    };
  }

  const nightlyDetails: NightlyRateDetail[] = [];
  const grouped = new Map<SeasonId, SeasonBreakdownItem>();

  const cursor = new Date(start.getTime());
  while (cursor < end) {
    const season = getSeasonForDate(cursor, config);
    const iso = toIsoDateString(cursor);

    nightlyDetails.push({
      date: iso,
      seasonId: season.id,
      nightlyRateUsd: season.nightlyRateUsd,
    });

    const existing = grouped.get(season.id);
    if (existing) {
      existing.nights += 1;
      existing.subtotalUsd += season.nightlyRateUsd;
    } else {
      grouped.set(season.id, {
        seasonId: season.id,
        nights: 1,
        nightlyRateUsd: season.nightlyRateUsd,
        subtotalUsd: season.nightlyRateUsd,
      });
    }

    cursor.setDate(cursor.getDate() + 1);
  }

  const breakdown = Array.from(grouped.values());
  const subtotalUsd = breakdown.reduce((sum, item) => sum + item.subtotalUsd, 0);

  const resolvedRate = exchangeRate ?? getDefaultExchangeRateQuote(config);
  const checkoutCleaningFee: CheckoutCleaningFee | null =
    config.mandatoryCheckoutCleaningMxn > 0
      ? {
          mxnAmount: config.mandatoryCheckoutCleaningMxn,
          usdAmount: convertMxnToUsd(
            config.mandatoryCheckoutCleaningMxn,
            resolvedRate
          ),
          exchangeRate: resolvedRate,
        }
      : null;

  const additionalUsd = config.additionalCharges
    .filter((charge) => charge.currency === "USD")
    .reduce((sum, charge) => sum + charge.amount, 0);
  const estimatedTotalUsd =
    subtotalUsd + (checkoutCleaningFee?.usdAmount ?? 0) + additionalUsd;

  const resultBase = {
    checkInIso,
    checkOutIso,
    nights: nightlyDetails.length,
    currency: config.currency,
    subtotalUsd,
    checkoutCleaningFee,
    estimatedTotalUsd,
    isMultiSeason: breakdown.length > 1,
    breakdown,
    nightlyDetails,
    additionalCharges: [...config.additionalCharges],
  };

  return {
    ...resultBase,
    quoteSignature: buildQuoteSignature(resultBase),
  };
}

/**
 * Checks whether a single calendar night (YYYY-MM-DD) is occupied by any
 * blocked reservation range `[start, end)`.
 *
 * @param isoDate - Night date in YYYY-MM-DD format.
 * @param blockedRanges - Existing blocked reservation ranges.
 * @returns True if the night is unavailable for staying.
 */
export function isNightBlocked(
  isoDate: string,
  blockedRanges: BlockedDateRange[]
): boolean {
  if (!isoDate) return true;
  return blockedRanges.some((range) => {
    const startIso = toIsoDateString(range.start);
    const endIso = toIsoDateString(range.end);
    return Boolean(startIso && endIso && isoDate >= startIso && isoDate < endIso);
  });
}

/**
 * Checks whether a calendar date is the start of a blocked reservation whose
 * preceding night is available—meaning a guest cannot check in on this date,
 * but MAY check out on this morning.
 *
 * @param isoDate - Calendar date in YYYY-MM-DD format.
 * @param blockedRanges - Existing blocked reservation ranges.
 * @returns True if this date is a checkout-only boundary date.
 */
export function isCheckoutOnlyBoundaryDate(
  isoDate: string,
  blockedRanges: BlockedDateRange[]
): boolean {
  if (!isoDate) return false;
  const startsBlockedRange = blockedRanges.some(
    (range) => toIsoDateString(range.start) === isoDate
  );
  if (!startsBlockedRange) return false;

  const previousNight = addCalendarDays(isoDate, -1);
  return !isNightBlocked(previousNight, blockedRanges);
}

/**
 * Returns the earliest blocked reservation start date strictly after a given
 * check-in date. This date is the latest valid checkout date before hitting
 * an unavailable night.
 *
 * @param checkInIso - Selected check-in date (YYYY-MM-DD).
 * @param blockedRanges - Existing blocked reservation ranges.
 * @returns Earliest blocked start date after check-in, or null if none.
 */
export function getFirstBlockedNightAfter(
  checkInIso: string,
  blockedRanges: BlockedDateRange[]
): string | null {
  if (!checkInIso) return null;
  let earliest: string | null = null;

  for (const range of blockedRanges) {
    const startIso = toIsoDateString(range.start);
    if (startIso && startIso > checkInIso) {
      if (!earliest || startIso < earliest) {
        earliest = startIso;
      }
    }
  }

  return earliest;
}

/**
 * Validates a proposed stay against Puerto Vallarta's local calendar date,
 * chronological ordering, minimum-stay policy, and live blocked reservations.
 * Allows valid checkout dates on the first morning of an existing booking
 * without permitting stays that span unavailable nights.
 *
 * @param checkIn - Proposed check-in date.
 * @param checkOut - Proposed check-out date.
 * @param blockedRanges - Live blocked reservation ranges.
 * @param options - Optional overrides for reference date or pricing config.
 * @returns Structured availability validation result.
 */
export function validateStayAvailability(
  checkIn: Date | string,
  checkOut: Date | string,
  blockedRanges: BlockedDateRange[],
  options?: {
    todayIso?: string;
    config?: PricingConfig;
  }
): StayAvailabilityResult {
  const config = options?.config ?? PRICING_CONFIG;
  const todayIso =
    options?.todayIso ?? getPuertoVallartaTodayIso(new Date(), config.timeZone);

  const checkInIso = toIsoDateString(checkIn);
  const checkOutIso = toIsoDateString(checkOut);

  if (!checkInIso || !checkOutIso) {
    return { valid: false, code: "invalid_dates" };
  }

  if (checkInIso < todayIso) {
    return { valid: false, code: "past_date" };
  }

  if (checkOutIso <= checkInIso) {
    return { valid: false, code: "reversed_dates" };
  }

  const unavailableNights: string[] = [];
  let nights = 0;
  let cursorIso = checkInIso;

  while (cursorIso < checkOutIso) {
    nights += 1;
    if (isNightBlocked(cursorIso, blockedRanges)) {
      unavailableNights.push(cursorIso);
    }
    cursorIso = addCalendarDays(cursorIso, 1);
  }

  if (nights < config.minNights) {
    return { valid: false, code: "min_stay", minNights: config.minNights };
  }

  if (unavailableNights.length > 0) {
    return { valid: false, code: "unavailable_dates", unavailableNights };
  }

  return {
    valid: true,
    checkInIso,
    checkOutIso,
    nights,
  };
}

/**
 * Formats a numeric USD amount unambiguously with the USD currency code.
 *
 * @param amount - Dollar amount to format.
 * @param locale - Active site locale ('en', 'es', or 'fr').
 * @returns Formatted currency string (e.g. "$815 USD" or "815 $ USD").
 */
export function formatUsd(amount: number, locale: string = "en"): string {
  const formattedNumber = new Intl.NumberFormat(
    locale === "fr" ? "fr-FR" : "en-US",
    { maximumFractionDigits: 0 }
  )
    .format(amount)
    .replace(/[\u00a0\u202f]/g, " ");

  if (locale === "fr") {
    return `${formattedNumber} $ USD`;
  }
  return `$${formattedNumber} USD`;
}

/**
 * Formats a compact USD amount for itemized breakdown lines alongside a
 * clearly labeled USD total (e.g. "$105" or "105 $").
 *
 * @param amount - Dollar amount to format.
 * @param locale - Active site locale ('en', 'es', or 'fr').
 * @returns Compact dollar string.
 */
export function formatUsdAmount(amount: number, locale: string = "en"): string {
  const formattedNumber = new Intl.NumberFormat(
    locale === "fr" ? "fr-FR" : "en-US",
    { maximumFractionDigits: 0 }
  )
    .format(amount)
    .replace(/[\u00a0\u202f]/g, " ");

  if (locale === "fr") {
    return `${formattedNumber} $`;
  }
  return `$${formattedNumber}`;
}

/**
 * Formats a numeric MXN amount unambiguously with the MXN currency code.
 *
 * @param amount - Peso amount to format.
 * @param locale - Active site locale ('en', 'es', or 'fr').
 * @returns Formatted currency string (e.g. "MXN $500").
 */
export function formatMxn(amount: number, locale: string = "en"): string {
  const formattedNumber = new Intl.NumberFormat(
    locale === "fr" ? "fr-FR" : "en-US",
    { maximumFractionDigits: 0 }
  )
    .format(amount)
    .replace(/[\u00a0\u202f]/g, " ");

  if (locale === "fr") {
    return `${formattedNumber} $ MXN`;
  }
  return `MXN $${formattedNumber}`;
}

const DEFAULT_EMAIL_SEASON_LABELS: Record<SeasonId, string> = {
  low: "Low Season",
  shoulder: "Shoulder Season",
  high: "High Season",
  holiday: "Holiday Season",
};

/**
 * Formats a plain-text reservation quote summary shared across owner inquiry
 * emails and guest confirmation emails so website quotes and emails always match.
 *
 * @param estimate - Server-calculated stay pricing estimate.
 * @param options - Optional guest count, housekeeping preference, and config.
 * @returns Plain-text itemized stay quote.
 */
export function formatStayQuoteForEmail(
  estimate: StayPricingEstimate,
  options?: {
    guests?: number;
    housekeepingRequested?: boolean;
    config?: PricingConfig;
    seasonLabels?: Record<SeasonId, string>;
  }
): string {
  const config = options?.config ?? PRICING_CONFIG;
  const labels = options?.seasonLabels ?? DEFAULT_EMAIL_SEASON_LABELS;
  const nightWord = estimate.nights === 1 ? "night" : "nights";

  const breakdownLines = estimate.breakdown.map((item) => {
    const rowNightWord = item.nights === 1 ? "night" : "nights";
    return `  - ${item.nights} ${rowNightWord} — ${labels[item.seasonId]} @ ${formatUsdAmount(item.nightlyRateUsd, "en")}: ${formatUsdAmount(item.subtotalUsd, "en")}`;
  });

  const cleaningLines: string[] = [];
  if (estimate.checkoutCleaningFee) {
    const { mxnAmount, usdAmount, exchangeRate } = estimate.checkoutCleaningFee;
    const spreadDisplay = `${(exchangeRate.spreadPct * 100).toFixed(2)}%`;
    cleaningLines.push(
      `Checkout cleaning fee (${formatMxn(mxnAmount, "en")}): ${formatUsdAmount(usdAmount, "en")}`
    );
    cleaningLines.push(
      `  FX reference: ${exchangeRate.effectiveMxnPerUsd.toFixed(2)} MXN/USD effective (${exchangeRate.midMarketMxnPerUsd.toFixed(2)} mid-market minus ${spreadDisplay} conversion/processing spread; source: ${exchangeRate.source}, date: ${exchangeRate.rateDate})`
    );
  }

  const chargeLines =
    estimate.additionalCharges.length > 0
      ? [
          "Configured Taxes & Fees:",
          ...estimate.additionalCharges.map(
            (charge) =>
              `  - ${charge.label}: ${
                charge.currency === "MXN"
                  ? formatMxn(charge.amount, "en")
                  : formatUsd(charge.amount, "en")
              }`
          ),
        ]
      : [
          "Other Taxes / Fees: None configured online (any other applicable details are confirmed by the owners).",
        ];

  const housekeepingLine = options?.housekeepingRequested
    ? `Optional Weekly Housekeeping: Requested (${formatMxn(config.optionalHousekeepingMxn, "en")} per service, billed separately from USD stay estimate)`
    : `Optional Weekly Housekeeping: Not requested (available on request for ${formatMxn(config.optionalHousekeepingMxn, "en")} per service)`;

  const lines = [
    `Check-in: ${formatCalendarDate(estimate.checkInIso, "en")} (${estimate.checkInIso})`,
    `Check-out: ${formatCalendarDate(estimate.checkOutIso, "en")} (${estimate.checkOutIso})`,
    `Duration: ${estimate.nights} ${nightWord}`,
    ...(options?.guests
      ? [`Guests: ${options.guests} (max ${config.maxGuests})`]
      : []),
    "",
    "Itemized Seasonal Rate Breakdown:",
    ...breakdownLines,
    "-----------------------------------------",
    `Accommodation subtotal: ${formatUsdAmount(estimate.subtotalUsd, "en")}`,
    ...cleaningLines,
    `Estimated stay cost: ${formatUsd(estimate.estimatedTotalUsd, "en")}`,
    "",
    ...chargeLines,
    housekeepingLine,
    "",
    "Note: Rates are for the entire condo, accommodating up to four guests. This is a reservation inquiry, not a confirmed booking. Final pricing and availability are subject to owner confirmation.",
  ];

  return lines.join("\n");
}
