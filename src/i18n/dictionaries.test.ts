import { describe, it, expect } from "vitest";
import { getDictionary, Locale } from "./dictionaries";

describe("i18n Dictionaries", () => {
  it("should load English dictionary properly", async () => {
    const dict = await getDictionary("en");
    expect(dict.navbar.title).toBe("Casa Jirafa");
    expect(dict.hosts.title).toBe("Meet Your Hosts");
    expect(dict.condoIntro.spacious.title).toBe("Spacious Layout");
  });

  it("should load Spanish dictionary properly", async () => {
    const dict = await getDictionary("es");
    expect(dict.navbar.title).toBe("Casa Jirafa");
    expect(dict.hosts.title).toBe("Conoce a tus Anfitriones");
    expect(dict.condoIntro.spacious.title).toBe("Distribución Espaciosa");
  });

  it("should load French dictionary properly", async () => {
    const dict = await getDictionary("fr");
    expect(dict.hosts.title).toBe("Rencontrez vos Hôtes");
  });

  it("should fallback to English for unknown locale", async () => {
    // We cast to any to simulate invalid input at runtime
    const dict = await getDictionary("de" as unknown as "en");
    expect(dict.hosts.title).toBe("Meet Your Hosts");
  });

  it("keeps seasonal pricing, amenity accuracy, and housekeeping copy consistent across EN, ES, and FR", async () => {
    const locales: Locale[] = ["en", "es", "fr"];

    for (const locale of locales) {
      const dict = await getDictionary(locale);
      const serialized = JSON.stringify(dict);

      // All four seasons must be present with title and description (dates come from PRICING_CONFIG SSOT)
      for (const seasonKey of ["low", "shoulder", "high", "holiday"] as const) {
        expect(dict.pricing.seasons[seasonKey].title.length).toBeGreaterThan(0);
        expect(
          dict.pricing.seasons[seasonKey].description.length
        ).toBeGreaterThan(0);
        expect("dates" in dict.pricing.seasons[seasonKey]).toBe(false);
      }

      // Must not advertise a fixed percentage of savings (e.g., 15%)
      expect(serialized).not.toMatch(/15\s?%/);

      // Must not claim the pool is only heated during winter
      expect(serialized.toLowerCase()).not.toMatch(
        /winter months|meses de invierno|mois d'hiver/
      );

      // Must accurately list all 13 property amenities
      expect(dict.condoIntro.amenitiesList).toHaveLength(13);

      // Host bio must not contain the unnecessary word "professional" (or ES/FR equivalents)
      expect(dict.hosts.p1.toLowerCase()).not.toMatch(
        /professional|profesional|professionnel/
      );

      // Optional housekeeping & mandatory checkout cleaning fees must reference SSOT placeholders (not hardcoded 500)
      expect(dict.policies.additional.cleaning.value).toContain(
        "{checkoutCleaningFee}"
      );
      expect(dict.policies.additional.cleaning.value).toContain(
        "{housekeepingFee}"
      );
      expect(dict.condoIntro.amenitiesList[1]).toContain("{housekeepingFee}");
      expect(serialized).not.toContain("MXN $500");
      expect(serialized).not.toContain("500 $ MXN");
    }
  });
});
