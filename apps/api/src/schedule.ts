import type { DaySlots, EventType, Slot } from "@call-calendar/sdk";
import type { BookingRecord } from "./state.ts";
import {
  addDays,
  addMinutes,
  atMidnight,
  atTime,
  compareWallDateTime,
  epochDayOf,
  formatDateParts,
  formatWallDateTime,
  fromEpochDay,
  isWorkingDay,
  toCalendarDate,
  type CalendarDateParts,
  type Clock,
  type WallDateTime,
} from "./time.ts";

export const WINDOW_DAYS = 14;
export const WORK_START_HOUR = 9;
export const WORK_END_HOUR = 18;
export const SLOT_MINUTES = 15;

export function computeWindow(now: WallDateTime) {
  const today = toCalendarDate(now);
  const startDay = addDays(today, 1);
  const start = atMidnight(startDay);
  const end = atMidnight(addDays(startDay, WINDOW_DAYS));
  return { start, end, startDay };
}

function addSegmentSlots(
  slots: Slot[],
  segmentStart: WallDateTime,
  segmentEnd: WallDateTime,
  durationMinutes: number,
): void {
  let slotStart = segmentStart;
  for (;;) {
    const slotEnd = addMinutes(slotStart, durationMinutes);
    if (compareWallDateTime(slotEnd, segmentEnd) > 0) {
      return;
    }
    slots.push({
      start: formatWallDateTime(slotStart),
      end: formatWallDateTime(slotEnd),
    });
    slotStart = slotEnd;
  }
}

function buildDaySlots(
  date: CalendarDateParts,
  durationMinutes: number,
  bookings: readonly BookingRecord[],
): Slot[] {
  if (!isWorkingDay(date)) {
    return [];
  }
  const workStart = atTime(date, WORK_START_HOUR, 0);
  const workEnd = atTime(date, WORK_END_HOUR, 0);
  const busy = bookings
    .map((booking) => booking.interval)
    .filter(
      (interval) =>
        compareWallDateTime(interval.start, workEnd) < 0 &&
        compareWallDateTime(interval.end, workStart) > 0,
    )
    .sort((a, b) => compareWallDateTime(a.start, b.start));

  const slots: Slot[] = [];
  let cursor = workStart;

  for (const interval of busy) {
    if (compareWallDateTime(interval.end, cursor) <= 0) {
      continue;
    }
    if (compareWallDateTime(interval.start, workEnd) >= 0) {
      break;
    }
    if (compareWallDateTime(interval.start, cursor) > 0) {
      addSegmentSlots(slots, cursor, interval.start, durationMinutes);
    }
    if (compareWallDateTime(interval.end, cursor) > 0) {
      cursor = interval.end;
    }
    if (compareWallDateTime(cursor, workEnd) >= 0) {
      break;
    }
  }

  if (compareWallDateTime(cursor, workEnd) < 0) {
    addSegmentSlots(slots, cursor, workEnd, durationMinutes);
  }
  return slots;
}

export function buildSchedule(
  eventType: EventType,
  clock: Clock,
  bookings: readonly BookingRecord[],
): DaySlots[] {
  const { startDay } = computeWindow(clock.now());
  return Array.from({ length: WINDOW_DAYS }, (_, index) => {
    const date = fromEpochDay(epochDayOf(startDay) + index);
    return {
      date: formatDateParts(date),
      slots: buildDaySlots(date, eventType.durationMinutes, bookings),
    };
  });
}
