import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import BookingSection from "./BookingSection";
import { calculateStayPricing } from "@/lib/pricing";

const sendInquiryActionMock = vi.fn();

vi.mock("@/app/actions/sendInquiry", () => ({
  sendInquiryAction: (...args: unknown[]) => sendInquiryActionMock(...args),
}));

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
    checkin: "Check-in",
    checkout: "Check-out",
    guests: "Number of Guests (max 4)",
    guestSingular: "guest",
    guestPlural: "guests",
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

describe("BookingSection (Live Reservation Price Calculator)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(window, "alert").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows an alert when trying to submit without dates", async () => {
    const user = userEvent.setup();
    render(<BookingSection blockedDates={[]} dict={mockDict} />);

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

  it("renders YOUR STAY summary, housekeeping note (unchecked by default), and Airbnb link", () => {
    render(<BookingSection blockedDates={[]} dict={mockDict} />);

    expect(screen.getByTestId("your-stay-summary")).toBeInTheDocument();
    expect(
      screen.getByText(/This is a reservation inquiry, not a confirmed booking/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Optional weekly housekeeping is available for/i)
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(/optional weekly housekeeping/i)
    ).not.toBeChecked();

    const airbnbLink = screen.getByRole("link", { name: /Book on Airbnb/i });
    expect(airbnbLink).toHaveAttribute(
      "href",
      "https://airbnb.com/h/casa-jirafa"
    );
    expect(airbnbLink).toHaveAttribute("target", "_blank");
    expect(airbnbLink).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("synchronizes calendar selection into form inputs and shows live itemized breakdown without requiring name/email", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(2027, 10, 15)); // Nov 15, 2027 (shows Nov & Dec 2027)

    const user = userEvent.setup({
      advanceTimers: vi.advanceTimersByTime,
    });

    render(<BookingSection blockedDates={[]} dict={mockDict} locale="en" />);

    const nov28Buttons = screen
      .getAllByRole("button", { name: /November 28/i })
      .filter((btn) => !btn.hasAttribute("disabled"));
    const dec5Buttons = screen
      .getAllByRole("button", { name: /December 5/i })
      .filter((btn) => !btn.hasAttribute("disabled"));

    await user.click(nov28Buttons[0]);
    await user.click(dec5Buttons[0]);

    // Form date inputs are automatically populated
    expect(screen.getByLabelText(/Check-in/i)).toHaveValue("2027-11-28");
    expect(screen.getByLabelText(/Check-out/i)).toHaveValue("2027-12-05");

    // YOUR STAY summary renders exact breakdown without requiring name/email
    expect(screen.getByText("November 28, 2027")).toBeInTheDocument();
    expect(screen.getByText("December 5, 2027")).toBeInTheDocument();
    expect(screen.getByText("7 nights")).toBeInTheDocument();
    expect(
      screen.getByText(/3 nights — Shoulder Season @ \$105/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/4 nights — High Season @ \$125/i)
    ).toBeInTheDocument();
    expect(screen.getByTestId("checkout-cleaning-fee-usd")).toHaveTextContent(
      "$26"
    );
    expect(screen.getByTestId("estimated-stay-total")).toHaveTextContent(
      "$841 USD"
    );
  });

  it("recalculates immediately when dates are manually edited and blocks unavailable date ranges", () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(2027, 10, 1)); // Nov 1, 2027

    const blockedDates = [
      {
        start: new Date(Date.UTC(2027, 11, 2, 12, 0, 0)), // Dec 2, 2027
        end: new Date(Date.UTC(2027, 11, 4, 12, 0, 0)), // Dec 4, 2027
      },
    ];

    render(
      <BookingSection blockedDates={blockedDates} dict={mockDict} locale="en" />
    );

    const checkinInput = screen.getByLabelText(/Check-in/i);
    const checkoutInput = screen.getByLabelText(/Check-out/i);

    // Valid checkout on Dec 2 (first morning of blocked range): Nov 28 -> Dec 2 = 3 Shoulder + 1 High = $440 + $26 cleaning = $466 USD
    fireEvent.change(checkinInput, { target: { value: "2027-11-28" } });
    fireEvent.change(checkoutInput, { target: { value: "2027-12-02" } });

    // Calendar view synchronizes to display the manually entered month
    expect(screen.getByText(/November 2027/i)).toBeInTheDocument();
    expect(screen.getByText("4 nights")).toBeInTheDocument();
    expect(screen.getByTestId("estimated-stay-total")).toHaveTextContent(
      "$466 USD"
    );

    // Checking housekeeping must NOT alter the USD total
    const housekeepingCheckbox = screen.getByLabelText(
      /optional weekly housekeeping/i
    );
    fireEvent.click(housekeepingCheckbox);
    expect(screen.getByTestId("estimated-stay-total")).toHaveTextContent(
      "$466 USD"
    );

    // Manually extending checkout past unavailable night Dec 2 triggers inline validation & disables submit
    fireEvent.change(checkoutInput, { target: { value: "2027-12-05" } });
    expect(
      screen.getByText(/Selected dates include unavailable nights/i)
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Send Inquiry/i })
    ).toBeDisabled();
  });

  it("displays updated server quote for guest review if pricing changed before submission", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(2027, 10, 1));

    const updatedEstimate = {
      ...calculateStayPricing("2027-11-28", "2027-12-05"),
      subtotalUsd: 890,
      estimatedTotalUsd: 890,
    };

    sendInquiryActionMock.mockResolvedValueOnce({
      success: false,
      priceChanged: true,
      code: "price_changed",
      updatedEstimate,
      error: "Pricing changed",
    });

    const user = userEvent.setup({
      advanceTimers: vi.advanceTimersByTime,
    });

    render(<BookingSection blockedDates={[]} dict={mockDict} locale="en" />);

    fireEvent.change(screen.getByLabelText(/Check-in/i), {
      target: { value: "2027-11-28" },
    });
    fireEvent.change(screen.getByLabelText(/Check-out/i), {
      target: { value: "2027-12-05" },
    });
    await user.type(screen.getByLabelText(/Name/i), "Alex Rivera");
    await user.type(screen.getByLabelText(/Email/i), "alex@example.com");

    await user.click(screen.getByRole("button", { name: /Send Inquiry/i }));

    expect(
      await screen.findByText(/Pricing has been updated/i)
    ).toBeInTheDocument();
    expect(screen.getByTestId("estimated-stay-total")).toHaveTextContent(
      "$890 USD"
    );
  });
});
