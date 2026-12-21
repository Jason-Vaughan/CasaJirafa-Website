"use server";

import { Resend } from "resend";
import { getBlockedDates } from "@/lib/calendar";
import { getUsdMxnExchangeRate } from "@/lib/exchangeRate";
import {
  PRICING_CONFIG,
  StayPricingEstimate,
  StayValidationErrorCode,
  calculateStayPricing,
  formatStayQuoteForEmail,
  validateStayAvailability,
} from "@/lib/pricing";

export interface SendInquiryResult {
  success: boolean;
  error?: string;
  code?:
    | StayValidationErrorCode
    | "missing_fields"
    | "invalid_guests"
    | "price_changed"
    | "send_failed";
  priceChanged?: boolean;
  updatedEstimate?: StayPricingEstimate;
  data?: unknown;
}

const VALIDATION_ERROR_MESSAGES: Record<StayValidationErrorCode, string> = {
  invalid_dates: "Please provide valid check-in and check-out dates.",
  past_date: "Check-in date cannot be in the past.",
  reversed_dates: "Check-out date must be after the check-in date.",
  min_stay: `Minimum stay is ${PRICING_CONFIG.minNights} night(s).`,
  unavailable_dates:
    "Your selected dates include unavailable nights. Please choose available dates.",
};

/**
 * Validates availability against the live Airbnb iCal feed, recalculates the
 * seasonal stay quote on the server from {@link PRICING_CONFIG}, checks for
 * stale client quotes, and delivers itemized inquiry and confirmation emails
 * via Resend without blocking the calendar or creating a confirmed booking.
 *
 * @param formData - Submitted direct-booking inquiry form fields.
 * @returns Structured action result indicating success, validation failure, or price update.
 */
export async function sendInquiryAction(
  formData: FormData
): Promise<SendInquiryResult> {
  const resend = new Resend(process.env.RESEND_API_KEY || "re_dummy_key");
  try {
    const name = String(formData.get("name") ?? "").trim();
    const email = String(formData.get("email") ?? "").trim();
    const checkin = String(formData.get("checkin") ?? "").trim();
    const checkout = String(formData.get("checkout") ?? "").trim();
    const message = String(formData.get("message") ?? "").trim();
    const rawGuests = formData.get("guests");
    const guests = rawGuests ? Number(rawGuests) : 1;
    const rawHousekeeping = String(formData.get("housekeeping") ?? "").trim().toLowerCase();
    const housekeepingRequested =
      rawHousekeeping === "on" ||
      rawHousekeeping === "true" ||
      rawHousekeeping === "yes";
    const quotedSignature = String(formData.get("quotedSignature") ?? "").trim();
    const rawQuotedSubtotal = formData.get("quotedSubtotalUsd");
    const rawQuotedTotal = formData.get("quotedTotalUsd");

    if (!name || !email || !checkin || !checkout) {
      return {
        success: false,
        code: "missing_fields",
        error: "Missing required fields",
      };
    }

    if (
      !Number.isInteger(guests) ||
      guests < 1 ||
      guests > PRICING_CONFIG.maxGuests
    ) {
      return {
        success: false,
        code: "invalid_guests",
        error: `Guest count must be between 1 and ${PRICING_CONFIG.maxGuests}.`,
      };
    }

    // Revalidate live availability and fetch live USD/MXN exchange rate in parallel
    const [blockedDates, exchangeRate] = await Promise.all([
      getBlockedDates(),
      getUsdMxnExchangeRate(),
    ]);
    const availability = validateStayAvailability(
      checkin,
      checkout,
      blockedDates
    );

    if (!availability.valid) {
      return {
        success: false,
        code: availability.code,
        error: VALIDATION_ERROR_MESSAGES[availability.code],
      };
    }

    // Recalculate pricing & FX cleaning fee strictly on the server from PRICING_CONFIG
    const serverEstimate = calculateStayPricing(
      availability.checkInIso,
      availability.checkOutIso,
      PRICING_CONFIG,
      exchangeRate
    );

    // Detect if pricing or exchange-rate conversion changed since the guest viewed their quote
    const signatureMismatch =
      Boolean(quotedSignature) &&
      quotedSignature !== serverEstimate.quoteSignature;
    const subtotalMismatch =
      rawQuotedSubtotal !== null &&
      String(rawQuotedSubtotal).trim() !== "" &&
      Number(rawQuotedSubtotal) !== serverEstimate.subtotalUsd;
    const totalMismatch =
      rawQuotedTotal !== null &&
      String(rawQuotedTotal).trim() !== "" &&
      Number(rawQuotedTotal) !== serverEstimate.estimatedTotalUsd;

    if (signatureMismatch || subtotalMismatch || totalMismatch) {
      return {
        success: false,
        code: "price_changed",
        priceChanged: true,
        updatedEstimate: serverEstimate,
        error:
          "Pricing has been updated since you viewed this quote. Please review the updated estimate before submitting.",
      };
    }

    const formattedQuote = formatStayQuoteForEmail(serverEstimate, {
      guests,
      housekeepingRequested,
    });

    const hostEmail = resend.emails.send({
      from: "Casa Jirafa Inquiries <inquiries@casajirafapv.com>",
      to: ["jason@visualworksav.com"],
      cc: ["rosie19.rd@gmail.com"],
      replyTo: email,
      subject: `New Booking Inquiry from ${name} (${availability.checkInIso} to ${availability.checkOutIso})`,
      text: `
New Direct Booking Inquiry — Casa Jirafa

Guest Name: ${name}
Guest Email: ${email}

${formattedQuote}

Guest Message:
${message || "(No additional message provided)"}
      `.trim(),
    });

    const guestEmail = resend.emails.send({
      from: "Casa Jirafa <inquiries@casajirafapv.com>",
      to: [email],
      subject: "We received your Casa Jirafa booking inquiry!",
      text: `
Hi ${name.split(" ")[0]},

Thank you for your interest in Casa Jirafa! We have received your direct booking inquiry and are reviewing availability.

YOUR STAY SUMMARY
${formattedQuote}

For your records, here is a copy of your message:
"${message || "(No additional message provided)"}"

Warm regards,
Jason & Rosie
Casa Jirafa
      `.trim(),
    });

    const [hostResponse, guestResponse] = await Promise.all([
      hostEmail,
      guestEmail,
    ]);

    if (hostResponse.error || guestResponse.error) {
      console.error("Resend error:", hostResponse.error || guestResponse.error);
      return {
        success: false,
        code: "send_failed",
        error: (hostResponse.error || guestResponse.error)?.message,
      };
    }

    return { success: true, data: hostResponse.data };
  } catch (error) {
    console.error("Failed to send inquiry:", error);
    return {
      success: false,
      code: "send_failed",
      error: "Failed to send inquiry",
    };
  }
}
