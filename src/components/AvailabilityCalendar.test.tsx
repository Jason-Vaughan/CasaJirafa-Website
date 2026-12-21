import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import AvailabilityCalendar from "./AvailabilityCalendar";

// Mock matchMedia which is required by react-day-picker
Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: vi.fn().mockImplementation((query) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(), // deprecated
    removeListener: vi.fn(), // deprecated
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});

describe("AvailabilityCalendar", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("renders standard, unavailable, and checkout-only boundary dates distinctly", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2027, 0, 1, 12, 0, 0)); // Jan 1, 2027

    const blockedRanges = [
      {
        start: new Date(2027, 0, 26), // Jan 26 (checkout-only boundary since Jan 25 is free)
        end: new Date(2027, 1, 2), // Feb 2
      },
      {
        start: new Date(2027, 1, 2), // Feb 2 (back-to-back after Feb 1)
        end: new Date(2027, 2, 9), // Mar 9
      },
    ];

    render(<AvailabilityCalendar blockedRanges={blockedRanges} />);

    // Jan 26 should be styled as checkout-only (distinct from mid-stay unavailable nights)
    const day26 = screen
      .getAllByText("26")
      .find((el) => el.tagName === "BUTTON");
    expect(day26).toBeDefined();
    expect(
      day26!.classList.contains("casa-checkout-only-day") ||
        day26!.parentElement?.classList.contains("casa-checkout-only-day")
    ).toBe(true);

    // Jan 28 should be blocked (middle of first range)
    const day28 = screen
      .getAllByText("28")
      .find((el) => el.tagName === "BUTTON");
    expect(day28).toBeDefined();
    expect(
      day28!.classList.contains("casa-booked-day") ||
        day28!.parentElement?.classList.contains("casa-booked-day")
    ).toBe(true);

    // Feb 15 should be blocked (middle of second range)
    const day15s = screen
      .getAllByText("15")
      .filter(
        (el) =>
          el.tagName === "BUTTON" && !el.classList.contains("rdp-day_outside")
      );
    const isFeb15Blocked = day15s.some(
      (el) =>
        el.classList.contains("casa-booked-day") ||
        el.parentElement?.classList.contains("casa-booked-day")
    );
    expect(isFeb15Blocked).toBe(true);

    // Legend distinguishes Available, Checkout only, and Unavailable
    expect(screen.getByText("Available")).toBeInTheDocument();
    expect(screen.getByText("Checkout only")).toBeInTheDocument();
    expect(screen.getByText("Unavailable")).toBeInTheDocument();
  });

  it("enables the first checkout-only boundary date when selecting checkout after an earlier check-in", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2027, 0, 1, 12, 0, 0));

    const blockedRanges = [
      {
        start: new Date(2027, 0, 20), // Jan 20
        end: new Date(2027, 0, 25), // Jan 25
      },
    ];

    render(
      <AvailabilityCalendar
        blockedRanges={blockedRanges}
        selectedRange={{ from: new Date(2027, 0, 17), to: undefined }}
      />
    );

    const jan20Btn = screen
      .getAllByRole("button", { name: /January 20/i })
      .find((el) => !el.classList.contains("rdp-day_outside"));
    const jan21Btn = screen
      .getAllByRole("button", { name: /January 21/i })
      .find((el) => !el.classList.contains("rdp-day_outside"));

    // Jan 20 is enabled as a valid checkout date, while Jan 21 remains disabled
    expect(jan20Btn).toBeDefined();
    expect(jan20Btn).not.toBeDisabled();
    expect(jan21Btn).toBeDefined();
    expect(jan21Btn).toBeDisabled();
  });
});
