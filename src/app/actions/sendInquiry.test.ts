import { describe, it, expect, vi, beforeEach } from "vitest";
import { sendInquiryAction } from "./sendInquiry";
import {
  PRICING_CONFIG,
  buildExchangeRateQuote,
  calculateStayPricing,
} from "@/lib/pricing";

const sendEmailMock = vi.fn();
const getBlockedDatesMock = vi.fn();
const getUsdMxnExchangeRateMock = vi.fn();

const FIXED_FX_QUOTE = buildExchangeRateQuote(20.0, "2026-12-20", "frankfurter");

vi.mock("resend", () => ({
  Resend: vi.fn().mockImplementation(function () {
    return {
      emails: {
        send: sendEmailMock,
      },
    };
  }),
}));

vi.mock("@/lib/calendar", () => ({
  getBlockedDates: (...args: unknown[]) => getBlockedDatesMock(...args),
}));

vi.mock("@/lib/exchangeRate", () => ({
  getUsdMxnExchangeRate: (...args: unknown[]) =>
    getUsdMxnExchangeRateMock(...args),
}));

describe("sendInquiryAction (Server-Side Quote & Availability Verification)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getBlockedDatesMock.mockResolvedValue([]);
    getUsdMxnExchangeRateMock.mockResolvedValue(FIXED_FX_QUOTE);
    sendEmailMock.mockResolvedValue({ data: { id: "msg_123" }, error: null });
  });

  it("recalculates pricing on the server and sends matching itemized breakdown to both owners and guest", async () => {
    const expected = calculateStayPricing(
      "2027-11-28",
      "2027-12-05",
      PRICING_CONFIG,
      FIXED_FX_QUOTE
    );

    const formData = new FormData();
    formData.set("name", "Alex Rivera");
    formData.set("email", "alex@example.com");
    formData.set("guests", "3");
    formData.set("checkin", "2027-11-28");
    formData.set("checkout", "2027-12-05");
    formData.set("housekeeping", "yes");
    formData.set("message", "Excited to visit Vallarta!");
    formData.set("quotedSubtotalUsd", String(expected.subtotalUsd));
    formData.set("quotedTotalUsd", String(expected.estimatedTotalUsd));
    formData.set("quotedSignature", expected.quoteSignature);

    const result = await sendInquiryAction(formData);

    expect(result.success).toBe(true);
    expect(sendEmailMock).toHaveBeenCalledTimes(2);

    const [hostPayload, guestPayload] = sendEmailMock.mock.calls.map(
      (call) => call[0]
    );

    // Owner inquiry email checks
    expect(hostPayload.to).toEqual(["jason@visualworksav.com"]);
    expect(hostPayload.cc).toEqual(["rosie19.rd@gmail.com"]);
    expect(hostPayload.text).toContain("Guest Name: Alex Rivera");
    expect(hostPayload.text).toContain("Guest Email: alex@example.com");
    expect(hostPayload.text).toContain("Guests: 3 (max 4)");
    expect(hostPayload.text).toContain("November 28, 2027 (2027-11-28)");
    expect(hostPayload.text).toContain("December 5, 2027 (2027-12-05)");
    expect(hostPayload.text).toContain("Duration: 7 nights");
    expect(hostPayload.text).toContain(
      "3 nights — Shoulder Season @ $105: $315"
    );
    expect(hostPayload.text).toContain("4 nights — High Season @ $125: $500");
    expect(hostPayload.text).toContain("Accommodation subtotal: $815");
    expect(hostPayload.text).toContain("Checkout cleaning fee (MXN $500): $26");
    expect(hostPayload.text).toContain("19.25 MXN/USD effective");
    expect(hostPayload.text).toContain("Estimated stay cost: $841 USD");
    expect(hostPayload.text).toContain(
      "Optional Weekly Housekeeping: Requested (MXN $500"
    );
    expect(hostPayload.text).toContain("Excited to visit Vallarta!");

    // Guest confirmation email must include the exact same itemized breakdown
    expect(guestPayload.to).toEqual(["alex@example.com"]);
    expect(guestPayload.text).toContain(
      "3 nights — Shoulder Season @ $105: $315"
    );
    expect(guestPayload.text).toContain("4 nights — High Season @ $125: $500");
    expect(guestPayload.text).toContain("Checkout cleaning fee (MXN $500): $26");
    expect(guestPayload.text).toContain("Estimated stay cost: $841 USD");
    expect(guestPayload.text).toContain(
      "Optional Weekly Housekeeping: Requested (MXN $500"
    );
  });

  it("rejects stale or tampered client totals and returns updated server quote without emailing", async () => {
    const formData = new FormData();
    formData.set("name", "Alex Rivera");
    formData.set("email", "alex@example.com");
    formData.set("guests", "2");
    formData.set("checkin", "2027-11-28");
    formData.set("checkout", "2027-12-05");
    formData.set("quotedSubtotalUsd", "100"); // tampered / stale client total
    formData.set("quotedSignature", "stale-signature");

    const result = await sendInquiryAction(formData);

    expect(result.success).toBe(false);
    expect(result.priceChanged).toBe(true);
    expect(result.code).toBe("price_changed");
    expect(result.updatedEstimate?.subtotalUsd).toBe(815);
    expect(result.updatedEstimate?.estimatedTotalUsd).toBe(841);
    expect(sendEmailMock).not.toHaveBeenCalled();
  });

  it("revalidates live availability on the server and blocks reservations spanning unavailable nights", async () => {
    getBlockedDatesMock.mockResolvedValue([
      {
        start: new Date(Date.UTC(2027, 11, 1, 12, 0, 0)), // Dec 1, 2027
        end: new Date(Date.UTC(2027, 11, 4, 12, 0, 0)), // Dec 4, 2027
      },
    ]);

    const formData = new FormData();
    formData.set("name", "Alex Rivera");
    formData.set("email", "alex@example.com");
    formData.set("guests", "2");
    formData.set("checkin", "2027-11-28");
    formData.set("checkout", "2027-12-05");

    const result = await sendInquiryAction(formData);

    expect(result.success).toBe(false);
    expect(result.code).toBe("unavailable_dates");
    expect(sendEmailMock).not.toHaveBeenCalled();
  });

  it("applies dynamically calculated Gregorian Easter Semana Santa holiday rates for distant future years", async () => {
    // 2035 Easter = March 25 => Palm Sunday March 18 – Easter Sunday March 25
    // Stay: Mar 17 (1 High @ $125) + Mar 18, 19 (2 Holiday @ $175) = $475 + $26 cleaning = $501 USD
    const expected = calculateStayPricing(
      "2035-03-17",
      "2035-03-20",
      PRICING_CONFIG,
      FIXED_FX_QUOTE
    );
    expect(expected.subtotalUsd).toBe(475);
    expect(expected.estimatedTotalUsd).toBe(501);

    const formData = new FormData();
    formData.set("name", "Samira Lopez");
    formData.set("email", "samira@example.com");
    formData.set("guests", "2");
    formData.set("checkin", "2035-03-17");
    formData.set("checkout", "2035-03-20");
    formData.set("quotedSubtotalUsd", String(expected.subtotalUsd));
    formData.set("quotedTotalUsd", String(expected.estimatedTotalUsd));
    formData.set("quotedSignature", expected.quoteSignature);

    const result = await sendInquiryAction(formData);

    expect(result.success).toBe(true);
    expect(sendEmailMock).toHaveBeenCalledTimes(2);
    const [hostPayload, guestPayload] = sendEmailMock.mock.calls.map(
      (call) => call[0]
    );
    expect(hostPayload.text).toContain("1 night — High Season @ $125: $125");
    expect(hostPayload.text).toContain("2 nights — Holiday Season @ $175: $350");
    expect(hostPayload.text).toContain("Estimated stay cost: $501 USD");
    expect(guestPayload.text).toContain("Estimated stay cost: $501 USD");
  });

  it("rejects invalid guest counts exceeding Condo max occupancy", async () => {
    const formData = new FormData();
    formData.set("name", "Alex Rivera");
    formData.set("email", "alex@example.com");
    formData.set("guests", "5");
    formData.set("checkin", "2027-11-28");
    formData.set("checkout", "2027-12-05");

    const result = await sendInquiryAction(formData);

    expect(result.success).toBe(false);
    expect(result.code).toBe("invalid_guests");
    expect(sendEmailMock).not.toHaveBeenCalled();
  });
});
