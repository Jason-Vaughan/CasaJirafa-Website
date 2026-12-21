"use client";

import { useState } from "react";
import { DayPicker, DateRange } from "react-day-picker";
import "react-day-picker/dist/style.css";
import { BlockedDateRange } from "@/lib/calendar";
import {
  getFirstBlockedNightAfter,
  getPuertoVallartaTodayIso,
  isCheckoutOnlyBoundaryDate,
  isNightBlocked,
  toIsoDateString,
} from "@/lib/pricing";

export interface CalendarLegendLabels {
  available: string;
  unavailable: string;
  checkoutOnly: string;
}

interface CalendarProps {
  blockedRanges: BlockedDateRange[];
  selectedRange?: DateRange;
  onSelectRange?: (range: DateRange | undefined) => void;
  legendLabels?: CalendarLegendLabels;
}

const DEFAULT_LEGEND: CalendarLegendLabels = {
  available: "Available",
  unavailable: "Unavailable",
  checkoutOnly: "Checkout only",
};

/**
 * Interactive two-month availability calendar synchronized with Casa Jirafa's
 * live blocked ranges. Uses Puerto Vallarta local calendar dates to disable
 * past dates and clearly distinguishes unavailable nights from valid
 * checkout-only boundary mornings.
 *
 * @param props - Blocked ranges, active selection, selection handler, and legend labels.
 * @returns Client-rendered availability calendar.
 */
export default function AvailabilityCalendar({
  blockedRanges,
  selectedRange,
  onSelectRange,
  legendLabels = DEFAULT_LEGEND,
}: CalendarProps) {
  const todayIso = getPuertoVallartaTodayIso();
  const isPickingCheckout = Boolean(selectedRange?.from && !selectedRange?.to);
  const selectedFromIso = selectedRange?.from
    ? toIsoDateString(selectedRange.from)
    : "";
  const validCheckoutBoundaryIso = isPickingCheckout
    ? getFirstBlockedNightAfter(selectedFromIso, blockedRanges)
    : null;

  const [displayMonth, setDisplayMonth] = useState<Date>(
    () => selectedRange?.from ?? new Date()
  );
  const [syncedFromIso, setSyncedFromIso] = useState(selectedFromIso);

  // When dates are edited manually in the form to a month outside the visible
  // 2-month window, navigate the calendar so both views stay synchronized.
  if (selectedFromIso && selectedFromIso !== syncedFromIso) {
    setSyncedFromIso(selectedFromIso);
    if (selectedRange?.from) {
      const visibleStart =
        displayMonth.getFullYear() * 12 + displayMonth.getMonth();
      const targetMonth =
        selectedRange.from.getFullYear() * 12 + selectedRange.from.getMonth();
      if (targetMonth < visibleStart || targetMonth > visibleStart + 1) {
        setDisplayMonth(
          new Date(
            selectedRange.from.getFullYear(),
            selectedRange.from.getMonth(),
            1
          )
        );
      }
    }
  }

  /**
   * Determines whether a calendar date is a checkout-only boundary date
   * (first morning of an upcoming reservation whose prior night is open).
   *
   * @param date - Candidate calendar date.
   * @returns True if this date is a checkout-only boundary.
   */
  const isCheckoutOnlyDay = (date: Date): boolean => {
    const iso = toIsoDateString(date);
    if (!iso || iso < todayIso) return false;
    return isCheckoutOnlyBoundaryDate(iso, blockedRanges);
  };

  /**
   * Determines whether a date is disabled for clicking in the current selection state.
   * When choosing a checkout date, the first blocked night after check-in is
   * enabled so guests can check out on that morning without spanning blocked nights.
   *
   * @param date - Candidate calendar date.
   * @returns True if clicking this date should be prevented.
   */
  const disabledDates = (date: Date): boolean => {
    const iso = toIsoDateString(date);
    if (!iso || iso < todayIso) return true;

    if (isPickingCheckout) {
      if (validCheckoutBoundaryIso && iso === validCheckoutBoundaryIso) {
        return false;
      }
      if (validCheckoutBoundaryIso && iso > validCheckoutBoundaryIso) {
        return true;
      }
    }

    return isNightBlocked(iso, blockedRanges);
  };

  /**
   * Marks strictly unavailable dates (past dates and blocked nights that are
   * not checkout-only boundaries) for visual styling.
   *
   * @param date - Candidate calendar date.
   * @returns True if the date should render with unavailable styling.
   */
  const isUnavailableDay = (date: Date): boolean => {
    const iso = toIsoDateString(date);
    if (!iso || iso < todayIso) return true;
    if (isCheckoutOnlyDay(date)) return false;
    return isNightBlocked(iso, blockedRanges);
  };

  return (
    <div className="bg-stone-800 p-4 rounded-xl inline-block shadow-lg mx-auto overflow-x-auto w-full max-w-full custom-calendar-wrapper border border-stone-700">
      <DayPicker
        mode="range"
        numberOfMonths={2}
        month={displayMonth}
        onMonthChange={setDisplayMonth}
        disabled={disabledDates}
        excludeDisabled
        selected={selectedRange}
        onSelect={onSelectRange}
        showOutsideDays
        fixedWeeks
        modifiers={{
          booked: isUnavailableDay,
          checkoutOnly: isCheckoutOnlyDay,
        }}
        modifiersClassNames={{
          booked: "casa-booked-day",
          checkoutOnly: "casa-checkout-only-day",
        }}
      />

      <div className="mt-4 pt-3 border-t border-stone-700 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-stone-300">
        <span className="inline-flex items-center gap-2">
          <span
            aria-hidden="true"
            className="h-3 w-3 rounded-full bg-stone-200 inline-block"
          />
          {legendLabels.available}
        </span>
        <span className="inline-flex items-center gap-2">
          <span
            aria-hidden="true"
            className="h-3 w-3 rounded-full border border-dashed border-amber-400 inline-block"
          />
          {legendLabels.checkoutOnly}
        </span>
        <span className="inline-flex items-center gap-2">
          <span
            aria-hidden="true"
            className="inline-block text-stone-400 line-through decoration-[#c54b34] decoration-2 font-semibold leading-none"
          >
            15
          </span>
          {legendLabels.unavailable}
        </span>
      </div>
    </div>
  );
}
