import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import BookingSection from "./BookingSection";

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

const mockDict = {
  title: "Mock Title",
  subtitle: "Mock Subtitle",
  formTitle: "Mock Form Title",
  labels: {
    name: "Name",
    email: "Email",
    checkin: "Checkin",
    checkout: "Checkout",
    message: "Message",
  },
  placeholders: {
    message: "Any special requests or questions?",
  },
  button: {
    idle: "Send Inquiry",
    sending: "Sending...",
  },
  messages: {
    success: "Thanks",
    error: "Failed to send: ",
    unexpected: "An unexpected error occurred. Please try again.",
    noDates: "Please select your desired dates on the calendar first!",
  },
};

describe("BookingSection", () => {
  beforeEach(() => {
    vi.spyOn(window, "alert").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows an alert when trying to submit without dates", async () => {
    const user = userEvent.setup();
    render(<BookingSection blockedDates={[]} dict={mockDict} />);

    // Fill required HTML5 fields to pass validation
    const nameInput = screen.getByLabelText(/Name/i);
    const emailInput = screen.getByLabelText(/Email/i);

    await user.type(nameInput, "John Doe");
    await user.type(emailInput, "john@example.com");

    const submitBtn = screen.getByRole("button", { name: /Send Inquiry/i });
    await user.click(submitBtn);

    expect(window.alert).toHaveBeenCalledWith(
      "Please select your desired dates on the calendar first!"
    );
  });

  it("renders non-binding inquiry disclaimer and Airbnb booking link", () => {
    render(<BookingSection blockedDates={[]} dict={mockDict} />);

    expect(
      screen.getByText(/does not constitute a confirmed booking/i)
    ).toBeInTheDocument();

    const airbnbLink = screen.getByRole("link", { name: /Book on Airbnb/i });
    expect(airbnbLink).toHaveAttribute(
      "href",
      "https://airbnb.com/h/casa-jirafa"
    );
    expect(airbnbLink).toHaveAttribute("target", "_blank");
    expect(airbnbLink).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("displays seasonal breakdown and subtotal when selecting dates spanning multiple seasons", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(2026, 4, 15)); // May 15, 2026 (shows May & June)

    const user = userEvent.setup({
      advanceTimers: vi.advanceTimersByTime,
    });

    render(<BookingSection blockedDates={[]} dict={mockDict} locale="en" />);

    // Select May 30 (Shoulder: $105) through June 3 (checkout) => 2 Shoulder + 2 Low ($85) = $380 USD
    const may30Buttons = screen
      .getAllByRole("button", { name: /May 30/i })
      .filter((btn) => !btn.hasAttribute("disabled"));
    const june3Buttons = screen
      .getAllByRole("button", { name: /June 3/i })
      .filter((btn) => !btn.hasAttribute("disabled"));

    expect(may30Buttons.length).toBeGreaterThan(0);
    expect(june3Buttons.length).toBeGreaterThan(0);

    await user.click(may30Buttons[0]);
    await user.click(june3Buttons[0]);

    expect(screen.getByText("4 nights")).toBeInTheDocument();
    expect(
      screen.getByText(/Shoulder Season · 2 nights × \$105 USD/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Low Season · 2 nights × \$85 USD/i)
    ).toBeInTheDocument();
    expect(screen.getByText("$380 USD")).toBeInTheDocument();
    expect(screen.getByText(/span multiple seasons/i)).toBeInTheDocument();
  });
});
