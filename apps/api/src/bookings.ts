import type { Booking } from "@call-calendar/sdk";
import type { BookingRecord } from "./state.ts";
import {
  compareWallDateTime,
  formatWallDateTime,
  type WallDateTime,
  type WallInterval,
} from "./time.ts";

export function intervalsOverlap(a: WallInterval, b: WallInterval): boolean {
  return compareWallDateTime(a.start, b.end) < 0 && compareWallDateTime(b.start, a.end) < 0;
}

export function isUpcoming(
  booking: BookingRecord,
  now: WallDateTime,
  windowEnd: WallDateTime,
): boolean {
  return (
    compareWallDateTime(booking.interval.end, now) > 0 &&
    compareWallDateTime(booking.interval.start, windowEnd) < 0
  );
}

export function sortBookings(bookings: readonly BookingRecord[]): BookingRecord[] {
  return [...bookings].sort((a, b) => {
    const startDifference = compareWallDateTime(a.interval.start, b.interval.start);
    if (startDifference !== 0) {
      return startDifference;
    }
    if (a.bookingId < b.bookingId) return -1;
    if (a.bookingId > b.bookingId) return 1;
    return 0;
  });
}

export function toBookingResponse(booking: BookingRecord): Booking {
  return {
    bookingId: booking.bookingId,
    eventTypeId: booking.eventTypeId,
    eventTypeTitle: booking.eventTypeTitle,
    guestName: booking.guestName,
    start: formatWallDateTime(booking.interval.start),
    end: formatWallDateTime(booking.interval.end),
  };
}
