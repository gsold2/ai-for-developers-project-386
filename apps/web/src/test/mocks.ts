import type { Booking, DaySlots, EventType } from "@call-calendar/sdk";

export function eventType(overrides: Partial<EventType> = {}): EventType {
  return {
    id: "intro-call",
    title: "Знакомство",
    description: "Короткая вводная встреча",
    durationMinutes: 30,
    ...overrides,
  };
}

export function booking(overrides: Partial<Booking> = {}): Booking {
  return {
    bookingId: "01a29a17-d739-78df-8c91-103c25e09e6f",
    eventTypeId: "intro-call",
    eventTypeTitle: "Знакомство",
    guestName: "Анна",
    start: "2026-12-22T09:00",
    end: "2026-12-22T09:30",
    ...overrides,
  };
}

export function makeDays(withSlots = true): DaySlots[] {
  const dates = [
    "2026-12-22",
    "2026-12-23",
    "2026-12-24",
    "2026-12-25",
    "2026-12-26",
    "2026-12-27",
    "2026-12-28",
    "2026-12-29",
    "2026-12-30",
    "2026-12-31",
    "2027-01-01",
    "2027-01-02",
    "2027-01-03",
    "2027-01-04",
  ];
  return dates.map((date, index) => ({
    date,
    slots:
      withSlots && index === 0
        ? [
            { start: `${date}T09:00`, end: `${date}T09:30` },
            { start: `${date}T09:30`, end: `${date}T10:00` },
          ]
        : [],
  }));
}

export function resolveSuccess<T>(data: T): Promise<{ data: T; error: undefined }> {
  return Promise.resolve({ data, error: undefined });
}

export function resolveFailure(
  error: unknown,
  status: number,
): Promise<{ data: undefined; error: unknown; response: Response }> {
  return Promise.resolve({
    data: undefined,
    error,
    response: new Response(null, { status }),
  });
}

export function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}
