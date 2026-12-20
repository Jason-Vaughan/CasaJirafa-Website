import { describe, it, expect } from "vitest";
import {
  PRICING_CONFIG,
  PricingConfig,
  calculateStayPricing,
  formatCalendarDate,
  formatMxn,
  formatSeasonDateSummary,
  formatStayQuoteForEmail,
  formatUsd,
  formatUsdAmount,
  getFirstBlockedNightAfter,
  getOrderedSeasons,
  getPuertoVallartaTodayIso,
  getSeasonForDate,
  getStartingNightlyRateUsd,
  isCheckoutOnlyBoundaryDate,
  validateStayAvailability,
} from "./pricing";

describe("Seasonal Pricing Configuration & Calculator (SSOT)", () => {
  it("returns ordered seasons and starting nightly rate from centralized config", () => {
    const ordered = getOrderedSeasons();
    expect(ordered.map((s) => s.id)).toEqual([
      "low",
      "shoulder",
      "high",
      "holiday",
    ]);
    expect(ordered.map((s) => s.nightlyRateUsd)).toEqual([85, 105, 125, 175]);
    expect(getStartingNightlyRateUsd()).toBe(85);
    expect(PRICING_CONFIG.additionalCharges).toEqual([]);
    expect(PRICING_CONFIG.airbnbUrl).toBe("https://airbnb.com/h/casa-jirafa");
    expect(PRICING_CONFIG.optionalHousekeepingMxn).toBe(500);
    expect(PRICING_CONFIG.timeZone).toBe("America/Mexico_City");
  });

  it("updates both seasonal table display and calculator when config rates or windows change", () => {
    const updatedConfig: PricingConfig = {
      ...PRICING_CONFIG,
      seasons: {
        ...PRICING_CONFIG.seasons,
        low: {
          ...PRICING_CONFIG.seasons.low,
          nightlyRateUsd: 95,
          dateWindows: [{ startMonth: 6, startDay: 15, endMonth: 10, endDay: 15 }],
        },
      },
    };

    const ordered = getOrderedSeasons(updatedConfig);
    const lowSeason = ordered.find((s) => s.id === "low")!;
    expect(lowSeason.nightlyRateUsd).toBe(95);
    expect(formatSeasonDateSummary(lowSeason, "en")).toBe("June 15 – October 15");

    const sevenNightsLow = calculateStayPricing(
      "2027-07-01",
      "2027-07-08",
      updatedConfig
    );
    expect(sevenNightsLow.nights).toBe(7);
    expect(sevenNightsLow.subtotalUsd).toBe(7 * 95);
    expect(getStartingNightlyRateUsd(updatedConfig)).toBe(95);
  });

  describe("Acceptance Criteria: 7-night stays, multi-season, holiday & year boundaries", () => {
    it("calculates a 7-night high-season stay correctly ($875 USD)", () => {
      const estimate = calculateStayPricing("2027-02-01", "2027-02-08");
      expect(estimate.nights).toBe(7);
      expect(estimate.isMultiSeason).toBe(false);
      expect(estimate.subtotalUsd).toBe(875);
      expect(estimate.estimatedTotalUsd).toBe(875);
      expect(estimate.breakdown).toEqual([
        { seasonId: "high", nights: 7, nightlyRateUsd: 125, subtotalUsd: 875 },
      ]);
    });

    it("calculates a 7-night low-season stay correctly ($595 USD)", () => {
      const estimate = calculateStayPricing("2027-08-01", "2027-08-08");
      expect(estimate.nights).toBe(7);
      expect(estimate.isMultiSeason).toBe(false);
      expect(estimate.subtotalUsd).toBe(595);
      expect(estimate.estimatedTotalUsd).toBe(595);
      expect(estimate.breakdown).toEqual([
        { seasonId: "low", nights: 7, nightlyRateUsd: 85, subtotalUsd: 595 },
      ]);
    });

    it("calculates Nov 28 – Dec 5, 2027 (3 Shoulder + 4 High = $815 USD)", () => {
      const estimate = calculateStayPricing("2027-11-28", "2027-12-05");
      expect(estimate.nights).toBe(7);
      expect(estimate.isMultiSeason).toBe(true);
      expect(estimate.subtotalUsd).toBe(815);
      expect(estimate.estimatedTotalUsd).toBe(815);
      expect(estimate.breakdown).toEqual([
        {
          seasonId: "shoulder",
          nights: 3,
          nightlyRateUsd: 105,
          subtotalUsd: 315,
        },
        { seasonId: "high", nights: 4, nightlyRateUsd: 125, subtotalUsd: 500 },
      ]);
    });

    it("never charges the checkout date (checking out on Dec 20 stays High Season)", () => {
      // Nights: Dec 18, Dec 19 (both High). Checkout Dec 20 (Holiday) is NOT charged.
      const estimate = calculateStayPricing("2026-12-18", "2026-12-20");
      expect(estimate.nights).toBe(2);
      expect(estimate.subtotalUsd).toBe(250);
      expect(estimate.breakdown).toEqual([
        { seasonId: "high", nights: 2, nightlyRateUsd: 125, subtotalUsd: 250 },
      ]);
    });

    it("calculates December-to-January holiday & high season stay across calendar years", () => {
      // Dec 18, 19 (2 High) + Dec 20..Jan 4 (16 Holiday) + Jan 5 (1 High)
      const estimate = calculateStayPricing("2026-12-18", "2027-01-06");
      expect(estimate.nights).toBe(19);
      expect(estimate.isMultiSeason).toBe(true);
      expect(estimate.subtotalUsd).toBe(3 * 125 + 16 * 175);
      expect(estimate.breakdown).toEqual([
        { seasonId: "high", nights: 3, nightlyRateUsd: 125, subtotalUsd: 375 },
        {
          seasonId: "holiday",
          nights: 16,
          nightlyRateUsd: 175,
          subtotalUsd: 2800,
        },
      ]);
    });

    it("handles leap year stays (Feb 28 – Mar 2, 2028 = 3 nights)", () => {
      const estimate = calculateStayPricing("2028-02-28", "2028-03-02");
      expect(estimate.nights).toBe(3);
      expect(estimate.nightlyDetails.map((d) => d.date)).toEqual([
        "2028-02-28",
        "2028-02-29",
        "2028-03-01",
      ]);
      expect(estimate.subtotalUsd).toBe(3 * 125);
    });
  });

  describe("Seasonal boundaries & Holiday precedence", () => {
    it("resolves all four season boundaries accurately", () => {
      expect(getSeasonForDate("2026-06-01")).toMatchObject({
        id: "low",
        nightlyRateUsd: 85,
      });
      expect(getSeasonForDate("2026-10-31")).toMatchObject({
        id: "low",
        nightlyRateUsd: 85,
      });
      expect(getSeasonForDate("2026-05-01")).toMatchObject({
        id: "shoulder",
        nightlyRateUsd: 105,
      });
      expect(getSeasonForDate("2026-05-31")).toMatchObject({
        id: "shoulder",
        nightlyRateUsd: 105,
      });
      expect(getSeasonForDate("2026-11-01")).toMatchObject({
        id: "shoulder",
        nightlyRateUsd: 105,
      });
      expect(getSeasonForDate("2026-11-30")).toMatchObject({
        id: "shoulder",
        nightlyRateUsd: 105,
      });
      expect(getSeasonForDate("2026-12-01")).toMatchObject({
        id: "high",
        nightlyRateUsd: 125,
      });
      expect(getSeasonForDate("2026-04-30")).toMatchObject({
        id: "high",
        nightlyRateUsd: 125,
      });
    });

    it("overrides High Season during Christmas/New Year and configurable Semana Santa", () => {
      expect(getSeasonForDate("2026-12-19").id).toBe("high");
      expect(getSeasonForDate("2026-12-20").id).toBe("holiday");
      expect(getSeasonForDate("2027-01-04").id).toBe("holiday");
      expect(getSeasonForDate("2027-01-05").id).toBe("high");

      // 2026 Semana Santa: 2026-03-29 through 2026-04-05
      expect(getSeasonForDate("2026-03-28").id).toBe("high");
      expect(getSeasonForDate("2026-03-29").id).toBe("holiday");
      expect(getSeasonForDate("2026-04-05").id).toBe("holiday");
      expect(getSeasonForDate("2026-04-06").id).toBe("high");

      // Custom year override
      const customConfig: PricingConfig = {
        ...PRICING_CONFIG,
        semanaSantaRanges: {
          2031: { start: "2031-04-06", end: "2031-04-13" },
        },
      };
      expect(getSeasonForDate("2031-04-06", customConfig).id).toBe("holiday");
      expect(getSeasonForDate("2031-04-14", customConfig).id).toBe("high");
    });

    it("handles DST transitions without off-by-one night errors", () => {
      const estimate = calculateStayPricing(
        new Date(2026, 9, 31),
        new Date(2026, 10, 3)
      );
      expect(estimate.nights).toBe(3);
      expect(estimate.subtotalUsd).toBe(85 + 2 * 105);
    });
  });

  describe("Availability & Puerto Vallarta Local Date Validation", () => {
    const blockedRanges = [
      {
        start: new Date(Date.UTC(2027, 0, 10, 12, 0, 0)), // Jan 10, 2027
        end: new Date(Date.UTC(2027, 0, 15, 12, 0, 0)), // Jan 15, 2027
      },
    ];

    it("uses Puerto Vallarta timezone for today calculation", () => {
      // 2027-01-10T03:00:00Z is still 2027-01-09 21:00 in Puerto Vallarta (UTC-6)
      const utcEarlyMorning = new Date("2027-01-10T03:00:00Z");
      expect(getPuertoVallartaTodayIso(utcEarlyMorning)).toBe("2027-01-09");
    });

    it("rejects past dates, reversed ranges, and stays spanning unavailable nights", () => {
      expect(
        validateStayAvailability("2027-01-04", "2027-01-07", blockedRanges, {
          todayIso: "2027-01-05",
        })
      ).toMatchObject({ valid: false, code: "past_date" });

      expect(
        validateStayAvailability("2027-01-08", "2027-01-08", blockedRanges, {
          todayIso: "2027-01-05",
        })
      ).toMatchObject({ valid: false, code: "reversed_dates" });

      expect(
        validateStayAvailability("2027-01-09", "2027-01-07", blockedRanges, {
          todayIso: "2027-01-05",
        })
      ).toMatchObject({ valid: false, code: "reversed_dates" });

      // Spans blocked nights Jan 10, 11
      expect(
        validateStayAvailability("2027-01-08", "2027-01-12", blockedRanges, {
          todayIso: "2027-01-05",
        })
      ).toMatchObject({
        valid: false,
        code: "unavailable_dates",
        unavailableNights: ["2027-01-10", "2027-01-11"],
      });
    });

    it("allows valid checkout on the first morning of a blocked reservation and check-in on its checkout day", () => {
      // Checking out on Jan 10 (nights: Jan 7, 8, 9) is valid!
      expect(
        validateStayAvailability("2027-01-07", "2027-01-10", blockedRanges, {
          todayIso: "2027-01-05",
        })
      ).toEqual({
        valid: true,
        checkInIso: "2027-01-07",
        checkOutIso: "2027-01-10",
        nights: 3,
      });

      // Checking in on Jan 15 (previous guest's checkout morning) is valid!
      expect(
        validateStayAvailability("2027-01-15", "2027-01-18", blockedRanges, {
          todayIso: "2027-01-05",
        })
      ).toEqual({
        valid: true,
        checkInIso: "2027-01-15",
        checkOutIso: "2027-01-18",
        nights: 3,
      });

      expect(isCheckoutOnlyBoundaryDate("2027-01-10", blockedRanges)).toBe(true);
      expect(isCheckoutOnlyBoundaryDate("2027-01-11", blockedRanges)).toBe(
        false
      );
      expect(getFirstBlockedNightAfter("2027-01-07", blockedRanges)).toBe(
        "2027-01-10"
      );
    });

    it("enforces configurable minimum-stay policy", () => {
      const threeNightMinConfig: PricingConfig = {
        ...PRICING_CONFIG,
        minNights: 3,
      };
      expect(
        validateStayAvailability("2027-01-06", "2027-01-08", blockedRanges, {
          todayIso: "2027-01-05",
          config: threeNightMinConfig,
        })
      ).toMatchObject({ valid: false, code: "min_stay", minNights: 3 });
    });
  });

  describe("Formatting & Email Quote Consistency", () => {
    it("formats currencies and calendar dates cleanly across locales", () => {
      expect(formatUsd(815, "en")).toBe("$815 USD");
      expect(formatUsdAmount(315, "en")).toBe("$315");
      expect(formatUsd(1250, "fr")).toBe("1 250 $ USD");
      expect(formatMxn(500, "en")).toBe("MXN $500");
      expect(formatMxn(500, "fr")).toBe("500 $ MXN");
      expect(formatCalendarDate("2027-11-28", "en")).toBe("November 28, 2027");
    });

    it("formats email quote matching the website calculation", () => {
      const estimate = calculateStayPricing("2027-11-28", "2027-12-05");
      const text = formatStayQuoteForEmail(estimate, {
        guests: 4,
        housekeepingRequested: true,
      });

      expect(text).toContain("November 28, 2027 (2027-11-28)");
      expect(text).toContain("December 5, 2027 (2027-12-05)");
      expect(text).toContain("Duration: 7 nights");
      expect(text).toContain("Guests: 4 (max 4)");
      expect(text).toContain("3 nights — Shoulder Season @ $105: $315");
      expect(text).toContain("4 nights — High Season @ $125: $500");
      expect(text).toContain("Accommodation subtotal: $815");
      expect(text).toContain("Estimated stay cost: $815 USD");
      expect(text).toContain("Optional Weekly Housekeeping: Requested (MXN $500");
    });
  });
});
