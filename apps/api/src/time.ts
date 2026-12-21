export interface WallDateTime {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
}

export interface CalendarDateParts {
  year: number;
  month: number;
  day: number;
}

export interface Clock {
  now(): WallDateTime;
}

const MOSCOW_TIME_ZONE = "Europe/Moscow";

const moscowFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: MOSCOW_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export function createMoscowClock(now: () => Date = () => new Date()): Clock {
  return {
    now() {
      const parts = moscowFormatter.formatToParts(now());
      const value = (type: Intl.DateTimeFormatPartTypes): number => {
        const part = parts.find((item) => item.type === type);
        return Number(part?.value ?? "0");
      };
      return {
        year: value("year"),
        month: value("month"),
        day: value("day"),
        hour: value("hour"),
        minute: value("minute"),
      };
    },
  };
}

function isLeapYear(year: number): boolean {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

function daysInMonth(year: number, month: number): number {
  switch (month) {
    case 2:
      return isLeapYear(year) ? 29 : 28;
    case 4:
    case 6:
    case 9:
    case 11:
      return 30;
    default:
      return 31;
  }
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  return year >= 0 && month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month);
}

const DATE_TIME_PATTERN = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export function parseWallDateTime(value: string): WallDateTime | null {
  const match = DATE_TIME_PATTERN.exec(value);
  if (!match) {
    return null;
  }
  const [, yearText, monthText, dayText, hourText, minuteText] = match;
  if (!yearText || !monthText || !dayText || !hourText || !minuteText) {
    return null;
  }
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const hour = Number(hourText);
  const minute = Number(minuteText);
  if (!isValidCalendarDate(year, month, day)) {
    return null;
  }
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) {
    return null;
  }
  return { year, month, day, hour, minute };
}

export function parseCalendarDate(value: string): CalendarDateParts | null {
  const match = DATE_PATTERN.exec(value);
  if (!match) {
    return null;
  }
  const [, yearText, monthText, dayText] = match;
  if (!yearText || !monthText || !dayText) {
    return null;
  }
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  if (!isValidCalendarDate(year, month, day)) {
    return null;
  }
  return { year, month, day };
}

function pad(value: number, length = 2): string {
  return String(value).padStart(length, "0");
}

export function formatDateParts(parts: CalendarDateParts): string {
  return `${pad(parts.year, 4)}-${pad(parts.month)}-${pad(parts.day)}`;
}

export function formatWallDateTime(value: WallDateTime): string {
  return `${formatDateParts(value)}T${pad(value.hour)}:${pad(value.minute)}`;
}

export function epochDayOf(value: CalendarDateParts): number {
  return Math.floor(Date.UTC(value.year, value.month - 1, value.day) / 86_400_000);
}

export function fromEpochDay(epochDay: number): CalendarDateParts {
  const date = new Date(epochDay * 86_400_000);
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
  };
}

export function addDays(value: CalendarDateParts, days: number): CalendarDateParts {
  return fromEpochDay(epochDayOf(value) + days);
}

export function dayOfWeek(value: CalendarDateParts): number {
  return new Date(epochDayOf(value) * 86_400_000).getUTCDay();
}

export function isWorkingDay(value: CalendarDateParts): boolean {
  const weekday = dayOfWeek(value);
  return weekday >= 1 && weekday <= 5;
}

export function addMinutes(value: WallDateTime, minutes: number): WallDateTime {
  const totalMinutes = epochDayOf(value) * 1440 + value.hour * 60 + value.minute + minutes;
  const epochDay = Math.floor(totalMinutes / 1440);
  const minuteOfDay = totalMinutes - epochDay * 1440;
  return {
    ...fromEpochDay(epochDay),
    hour: Math.floor(minuteOfDay / 60),
    minute: minuteOfDay % 60,
  };
}

export function atMidnight(value: CalendarDateParts): WallDateTime {
  return { ...value, hour: 0, minute: 0 };
}

export function atTime(value: CalendarDateParts, hour: number, minute: number): WallDateTime {
  return { ...value, hour, minute };
}

export function compareWallDateTime(a: WallDateTime, b: WallDateTime): number {
  if (a.year !== b.year) return a.year - b.year;
  if (a.month !== b.month) return a.month - b.month;
  if (a.day !== b.day) return a.day - b.day;
  if (a.hour !== b.hour) return a.hour - b.hour;
  return a.minute - b.minute;
}

export function toCalendarDate(value: WallDateTime): CalendarDateParts {
  return { year: value.year, month: value.month, day: value.day };
}
