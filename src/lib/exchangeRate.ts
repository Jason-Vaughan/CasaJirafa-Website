/**
 * Live USD->MXN exchange rate fetcher for converting peso-denominated fees
 * (such as the mandatory MXN $500 checkout cleaning fee) into USD using
 * Casa Jirafa's configured conversion/processing spread.
 */

import {
  ExchangeRateQuote,
  PRICING_CONFIG,
  PricingConfig,
  buildExchangeRateQuote,
  getDefaultExchangeRateQuote,
  getPuertoVallartaTodayIso,
} from "@/lib/pricing";

const FRANKFURTER_URL =
  "https://api.frankfurter.dev/v1/latest?base=USD&symbols=MXN";
const OPEN_ER_API_URL = "https://open.er-api.com/v6/latest/USD";

/**
 * Fetches the latest USD->MXN mid-market exchange rate from the Frankfurter
 * (ECB) API, with a secondary fallback to Open ER-API, and applies the
 * configured conversion/processing spread from {@link PRICING_CONFIG}.
 * Falls back safely to the configured fallback rate if both APIs are unreachable.
 *
 * @param config - Optional pricing configuration override.
 * @returns Exchange rate quote including mid-market rate, effective rate, date, and source.
 */
export async function getUsdMxnExchangeRate(
  config: PricingConfig = PRICING_CONFIG
): Promise<ExchangeRateQuote> {
  // Primary: Frankfurter (European Central Bank daily reference rates, no API key)
  try {
    const response = await fetch(FRANKFURTER_URL, {
      next: { revalidate: 3600 },
    });
    if (response.ok) {
      const data = (await response.json()) as {
        date?: string;
        rates?: { MXN?: number };
      };
      const mxn = data?.rates?.MXN;
      if (typeof mxn === "number" && Number.isFinite(mxn) && mxn > 0) {
        const rateDate =
          typeof data.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(data.date)
            ? data.date
            : getPuertoVallartaTodayIso(new Date(), config.timeZone);
        return buildExchangeRateQuote(mxn, rateDate, "frankfurter", config);
      }
    }
  } catch (error) {
    console.error("Failed to fetch USD/MXN rate from Frankfurter:", error);
  }

  // Secondary: Open ER-API (no API key)
  try {
    const response = await fetch(OPEN_ER_API_URL, {
      next: { revalidate: 3600 },
    });
    if (response.ok) {
      const data = (await response.json()) as {
        rates?: { MXN?: number };
      };
      const mxn = data?.rates?.MXN;
      if (typeof mxn === "number" && Number.isFinite(mxn) && mxn > 0) {
        return buildExchangeRateQuote(
          mxn,
          getPuertoVallartaTodayIso(new Date(), config.timeZone),
          "open-er-api",
          config
        );
      }
    }
  } catch (error) {
    console.error("Failed to fetch USD/MXN rate from Open ER-API:", error);
  }

  return getDefaultExchangeRateQuote(config);
}
