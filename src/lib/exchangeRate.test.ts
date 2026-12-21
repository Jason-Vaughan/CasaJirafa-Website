import { describe, it, expect, vi, afterEach } from "vitest";
import { getUsdMxnExchangeRate } from "./exchangeRate";
import { PRICING_CONFIG } from "./pricing";

describe("getUsdMxnExchangeRate (Live USD/MXN with Conversion Spread)", () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("fetches mid-market rate from Frankfurter and applies the 3.75% conversion/processing spread", async () => {
    global.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        amount: 1.0,
        base: "USD",
        date: "2026-12-18",
        rates: { MXN: 20.0 },
      }),
    });

    const quote = await getUsdMxnExchangeRate();

    expect(quote.source).toBe("frankfurter");
    expect(quote.rateDate).toBe("2026-12-18");
    expect(quote.midMarketMxnPerUsd).toBe(20);
    expect(quote.spreadPct).toBe(0.0375);
    expect(quote.effectiveMxnPerUsd).toBe(19.25);
  });

  it("falls back to Open ER-API when Frankfurter fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    global.fetch = vi
      .fn()
      .mockRejectedValueOnce(new Error("Frankfurter timeout"))
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          rates: { MXN: 18.0 },
        }),
      });

    const quote = await getUsdMxnExchangeRate();

    expect(quote.source).toBe("open-er-api");
    expect(quote.midMarketMxnPerUsd).toBe(18);
    // 18 * (1 - 0.0375) = 17.325
    expect(quote.effectiveMxnPerUsd).toBe(17.325);
  });

  it("falls back gracefully to configured fallback rate when all FX APIs fail", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    global.fetch = vi.fn().mockRejectedValue(new Error("Offline"));

    const quote = await getUsdMxnExchangeRate();

    expect(quote.source).toBe("fallback");
    expect(quote.midMarketMxnPerUsd).toBe(
      PRICING_CONFIG.exchangeRate.fallbackMidMarketMxnPerUsd
    );
    expect(quote.effectiveMxnPerUsd).toBe(19.25);
  });
});
