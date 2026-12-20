import { describe, it, expect } from "vitest";
import {
  PRICING_CONFIG,
  PricingConfig,
  calculateStayPricing,
  formatMxn,
  formatUsd,
  getOrderedSeasons,
  getSeasonForDate,
  getStartingNightlyRateUsd,
} from "./pricing";

describe("Seasonal Pricing Configuration & Calculator", () => {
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
  });

  describe("Seasonal date boundaries", () => {
    it("resolves Low Season (June 1 – October 31) at $85 USD", () => {
      expect(getSeasonForDate("2026-06-01")).toMatchObject({
        id: "low",
        nightlyRateUsd: 85,
      });
      expect(getSeasonForDate("2026-08-15")).toMatchObject({
        id: "low",
        nightlyRateUsd: 85,
      });
      expect(getSeasonForDate("2026-10-31")).toMatchObject({
        id: "low",
        nightlyRateUsd: 85,
      });
    });

    it("resolves Shoulder Season (May 1 – May 31 and November 1 – November 30) at $105 USD", () => {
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
    });

    it("resolves High Season (December 1 – April 30 outside holiday windows) at $125 USD", () => {
      expect(getSeasonForDate("2026-12-01")).toMatchObject({
        id: "high",
        nightlyRateUsd: 125,
      });
      expect(getSeasonForDate("2026-12-19")).toMatchObject({
        id: "high",
        nightlyRateUsd: 125,
      });
      expect(getSeasonForDate("2027-01-05")).toMatchObject({
        id: "high",
        nightlyRateUsd: 125,
      });
      expect(getSeasonForDate("2028-02-29")).toMatchObject({
        id: "high",
        nightlyRateUsd: 125,
      });
      expect(getSeasonForDate("2026-04-30")).toMatchObject({
        id: "high",
        nightlyRateUsd: 125,
      });
    });
  });

  describe("Holiday precedence & configurable Semana Santa", () => {
    it("overrides High Season during Christmas & New Year (December 20 – January 4)", () => {
      expect(getSeasonForDate("2026-12-19").id).toBe("high");
      expect(getSeasonForDate("2026-12-20")).toMatchObject({
        id: "holiday",
        nightlyRateUsd: 175,
      });
      expect(getSeasonForDate("2026-12-31")).toMatchObject({
        id: "holiday",
        nightlyRateUsd: 175,
      });
      expect(getSeasonForDate("2027-01-01")).toMatchObject({
        id: "holiday",
        nightlyRateUsd: 175,
      });
      expect(getSeasonForDate("2027-01-04")).toMatchObject({
        id: "holiday",
        nightlyRateUsd: 175,
      });
      expect(getSeasonForDate("2027-01-05").id).toBe("high");
    });

    it("overrides High Season during configured Semana Santa ranges", () => {
      // 2026 Semana Santa: 2026-03-29 through 2026-04-05
      expect(getSeasonForDate("2026-03-28").id).toBe("high");
      expect(getSeasonForDate("2026-03-29")).toMatchObject({
        id: "holiday",
        nightlyRateUsd: 175,
      });
      expect(getSeasonForDate("2026-04-05")).toMatchObject({
        id: "holiday",
        nightlyRateUsd: 175,
      });
      expect(getSeasonForDate("2026-04-06").id).toBe("high");

      // 2027 Semana Santa: 2027-03-21 through 2027-03-28
      expect(getSeasonForDate("2027-03-20").id).toBe("high");
      expect(getSeasonForDate("2027-03-21").id).toBe("holiday");
      expect(getSeasonForDate("2027-03-28").id).toBe("holiday");
      expect(getSeasonForDate("2027-03-29").id).toBe("high");
    });

    it("respects custom configurable Semana Santa dates overriding another season", () => {
      const customConfig: PricingConfig = {
        ...PRICING_CONFIG,
        semanaSantaRanges: {
          2031: { start: "2031-04-06", end: "2031-04-13" },
        },
      };

      expect(getSeasonForDate("2031-04-05", customConfig).id).toBe("high");
      expect(getSeasonForDate("2031-04-06", customConfig).id).toBe("holiday");
      expect(getSeasonForDate("2031-04-13", customConfig).id).toBe("holiday");
      expect(getSeasonForDate("2031-04-14", customConfig).id).toBe("high");
    });
  });

  describe("Multi-season stay calculations", () => {
    it("calculates High -> Shoulder transition accurately", () => {
      // Nights: Apr 29 (high), Apr 30 (high), May 1 (shoulder), May 2 (shoulder)
      const estimate = calculateStayPricing("2026-04-29", "2026-05-03");
      expect(estimate.nights).toBe(4);
      expect(estimate.isMultiSeason).toBe(true);
      expect(estimate.subtotalUsd).toBe(2 * 125 + 2 * 105);
      expect(estimate.breakdown).toEqual([
        { seasonId: "high", nights: 2, nightlyRateUsd: 125, subtotalUsd: 250 },
        {
          seasonId: "shoulder",
          nights: 2,
          nightlyRateUsd: 105,
          subtotalUsd: 210,
        },
      ]);
    });

    it("calculates Shoulder -> Low transition accurately", () => {
      // Nights: May 30, May 31 (shoulder), Jun 1, Jun 2 (low)
      const estimate = calculateStayPricing("2026-05-30", "2026-06-03");
      expect(estimate.nights).toBe(4);
      expect(estimate.isMultiSeason).toBe(true);
      expect(estimate.subtotalUsd).toBe(2 * 105 + 2 * 85);
      expect(estimate.breakdown).toEqual([
        {
          seasonId: "shoulder",
          nights: 2,
          nightlyRateUsd: 105,
          subtotalUsd: 210,
        },
        { seasonId: "low", nights: 2, nightlyRateUsd: 85, subtotalUsd: 170 },
      ]);
    });

    it("calculates High -> Holiday -> High stay across New Year", () => {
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

    it("calculates High -> Semana Santa Holiday stay", () => {
      // Mar 27, 28 (2 High) + Mar 29, 30, 31, Apr 1 (4 Holiday)
      const estimate = calculateStayPricing("2026-03-27", "2026-04-02");
      expect(estimate.nights).toBe(6);
      expect(estimate.isMultiSeason).toBe(true);
      expect(estimate.subtotalUsd).toBe(2 * 125 + 4 * 175);
    });

    it("handles DST transitions without off-by-one night errors", () => {
      // Fall-back weekend: Oct 31 (Low) + Nov 1, Nov 2 (Shoulder)
      const estimate = calculateStayPricing(
        new Date(2026, 9, 31),
        new Date(2026, 10, 3)
      );
      expect(estimate.nights).toBe(3);
      expect(estimate.isMultiSeason).toBe(true);
      expect(estimate.subtotalUsd).toBe(85 + 2 * 105);
    });

    it("returns zero nights for invalid, same-day, or reversed ranges", () => {
      expect(calculateStayPricing("2026-06-10", "2026-06-10").nights).toBe(0);
      expect(calculateStayPricing("2026-06-15", "2026-06-10").nights).toBe(0);
      expect(calculateStayPricing("not-a-date", "2026-06-10").nights).toBe(0);
    });
  });

  describe("Unambiguous currency formatting", () => {
    it("formats USD with explicit currency code across locales", () => {
      expect(formatUsd(85, "en")).toBe("$85 USD");
      expect(formatUsd(1250, "en")).toBe("$1,250 USD");
      expect(formatUsd(175, "es")).toBe("$175 USD");
      expect(formatUsd(1250, "fr")).toBe("1 250 $ USD");
    });

    it("formats MXN with explicit currency code across locales", () => {
      expect(formatMxn(500, "en")).toBe("MXN $500");
      expect(formatMxn(500, "es")).toBe("MXN $500");
      expect(formatMxn(500, "fr")).toBe("500 $ MXN");
    });
  });
});
