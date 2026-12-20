/**
 * Centralized seasonal pricing configuration and stay-calculation utilities
 * for Casa Jirafa direct bookings.
 *
 * Update seasonal nightly rates, Semana Santa dates, or confirmed additional
 * charges in {@link PRICING_CONFIG} to keep all pages and calculators in sync.
 */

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
  /** Nightly rate in USD for the entire condo (up to 4 registered guests). */
  nightlyRateUsd: number;
  /** Display priority order in the Rates & Seasons overview. */
  displayOrder: number;
  /** Whether this season overrides all non-holiday seasonal rates. */
  overridesOtherSeasons: boolean;
}

export interface AdditionalCharge {
  id: string;
  label: string;
  amount: number;
  currency: "USD" | "MXN";
}

export interface PricingConfig {
  currency: "USD";
  maxGuests: number;
  airbnbUrl: string;
  optionalHousekeepingMxn: number;
  /** Ordered list of seasonal pricing tiers. */
  seasons: Record<SeasonId, SeasonConfig>;
  /** Fixed annual holiday date windows (inclusive, supports year-wrap). */
  fixedHolidayWindows: DateWindow[];
  /**
   * Configurable annual Semana Santa holiday ranges (inclusive YYYY-MM-DD).
   * Semana Santa dates change every year; adjust or add years here.
   */
  semanaSantaRanges: Record<number, IsoDateRange>;
  /**
   * Confirmed mandatory additional charges.
   * Keep empty unless explicitly confirmed by the property owners.
   */
  additionalCharges: AdditionalCharge[];
}

export interface NightlyRateDetail {
  /** Night date in YYYY-MM-DD format. */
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
  nights: number;
  currency: "USD";
  subtotalUsd: number;
  isMultiSeason: boolean;
  breakdown: SeasonBreakdownItem[];
  nightlyDetails: NightlyRateDetail[];
  additionalCharges: AdditionalCharge[];
}

/**
 * Single source of truth for Casa Jirafa direct-booking seasonal rates.
 */
export const PRICING_CONFIG: PricingConfig = {
  currency: "USD",
  maxGuests: 4,
  airbnbUrl: "https://airbnb.com/h/casa-jirafa",
  optionalHousekeepingMxn: 500,
  seasons: {
    low: {
      id: "low",
      nightlyRateUsd: 85,
      displayOrder: 1,
      overridesOtherSeasons: false,
    },
    shoulder: {
      id: "shoulder",
      nightlyRateUsd: 105,
      displayOrder: 2,
      overridesOtherSeasons: false,
    },
    high: {
      id: "high",
      nightlyRateUsd: 125,
      displayOrder: 3,
      overridesOtherSeasons: false,
    },
    holiday: {
      id: "holiday",
      nightlyRateUsd: 175,
      displayOrder: 4,
      overridesOtherSeasons: true,
    },
  },
  fixedHolidayWindows: [
    // December 20 – January 4 (spans year boundary)
    { startMonth: 12, startDay: 20, endMonth: 1, endDay: 4 },
  ],
  semanaSantaRanges: {
    // Palm Sunday through Easter Sunday (inclusive)
    2025: { start: "2025-04-13", end: "2025-04-20" },
    2026: { start: "2026-03-29", end: "2026-04-05" },
    2027: { start: "2027-03-21", end: "2027-03-28" },
    2028: { start: "2028-04-09", end: "2028-04-16" },
    2029: { start: "2029-03-25", end: "2029-04-01" },
    2030: { start: "2030-04-14", end: "2030-04-21" },
  },
  additionalCharges: [],
};

/**
 * Ordered list of all seasonal configurations for rendering UI cards and tables.
 *
 * @param config - Optional pricing configuration override.
 * @returns Seasons sorted by display order.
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
 * Formats a local Date into a YYYY-MM-DD calendar string.
 *
 * @param date - Local Date instance.
 * @returns Calendar date formatted as YYYY-MM-DD.
 */
export function toIsoDateString(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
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
 * Checks whether a normalized local date falls within any configured holiday
 * window (fixed December/January holidays or configurable Semana Santa range).
 *
 * @param date - Normalized local Date.
 * @param config - Pricing configuration.
 * @returns True if holiday pricing applies to this night.
 */
function isHolidayDate(date: Date, config: PricingConfig): boolean {
  const month = date.getMonth() + 1;
  const day = date.getDate();

  for (const window of config.fixedHolidayWindows) {
    if (isWithinDateWindow(month, day, window)) {
      return true;
    }
  }

  const iso = toIsoDateString(date);
  for (const range of Object.values(config.semanaSantaRanges)) {
    if (iso >= range.start && iso <= range.end) {
      return true;
    }
  }

  return false;
}

/**
 * Resolves the applicable season configuration for a single calendar night.
 * Holiday pricing takes precedence over all other seasonal rates.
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
    throw new Error(`Invalid date provided to getSeasonForDate: ${String(dateInput)}`);
  }

  if (isHolidayDate(date, config)) {
    return config.seasons.holiday;
  }

  const month = date.getMonth() + 1;

  // Low Season: June 1 – October 31
  if (month >= 6 && month <= 10) {
    return config.seasons.low;
  }

  // Shoulder Season: May 1 – May 31 and November 1 – November 30
  if (month === 5 || month === 11) {
    return config.seasons.shoulder;
  }

  // High Season: December 1 – April 30
  return config.seasons.high;
}

/**
 * Calculates the nightly seasonal breakdown and estimated accommodation
 * subtotal for a stay from check-in (inclusive) to check-out (exclusive).
 *
 * @param checkIn - Check-in date (first night of stay).
 * @param checkOut - Check-out date (departure day; not billed as a night).
 * @param config - Optional pricing configuration override.
 * @returns Structured stay pricing estimate.
 */
export function calculateStayPricing(
  checkIn: Date | string,
  checkOut: Date | string,
  config: PricingConfig = PRICING_CONFIG
): StayPricingEstimate {
  const start = toLocalNoonDate(checkIn);
  const end = toLocalNoonDate(checkOut);

  if (
    Number.isNaN(start.getTime()) ||
    Number.isNaN(end.getTime()) ||
    end <= start
  ) {
    return {
      nights: 0,
      currency: config.currency,
      subtotalUsd: 0,
      isMultiSeason: false,
      breakdown: [],
      nightlyDetails: [],
      additionalCharges: [...config.additionalCharges],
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

  return {
    nights: nightlyDetails.length,
    currency: config.currency,
    subtotalUsd,
    isMultiSeason: breakdown.length > 1,
    breakdown,
    nightlyDetails,
    additionalCharges: [...config.additionalCharges],
  };
}

/**
 * Formats a numeric USD amount unambiguously with the USD currency code.
 *
 * @param amount - Dollar amount to format.
 * @param locale - Active site locale ('en', 'es', or 'fr').
 * @returns Formatted currency string (e.g. "$85 USD" or "85 $ USD").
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
