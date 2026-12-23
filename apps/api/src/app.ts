import { randomBytes } from "node:crypto";
import type {
  Booking,
  BookingList,
  CreateBookingRequest,
  CreateEventTypeRequest,
  DaySlots,
  ErrorResponse,
  EventType,
  EventTypeList,
  HealthResponse,
  Slot,
  SlotsResponse,
} from "@call-calendar/sdk";
import Fastify, { type FastifyInstance, type FastifyReply } from "fastify";
import {
  addDays,
  addMinutes,
  atMidnight,
  atTime,
  compareWallDateTime,
  createMoscowClock,
  formatDateParts,
  formatWallDateTime,
  fromEpochDay,
  epochDayOf,
  isWorkingDay,
  parseWallDateTime,
  toCalendarDate,
  type Clock,
  type WallDateTime,
} from "./time.ts";
import {
  isValidDurationMinutes,
  isValidEventTypeId,
  normalizeDescription,
  normalizeGuestName,
  normalizeTitle,
} from "./validation.ts";

const EMPTY_BODY = Symbol("empty-body");

const WINDOW_DAYS = 14;
const WORK_START_HOUR = 9;
const WORK_END_HOUR = 18;
const SLOT_MINUTES = 15;

type ErrorCode = ErrorResponse["code"];

interface GuestRecord {
  name: string;
  bookingIds: string[];
}

interface AppState {
  eventTypes: EventType[];
  eventTypesById: Map<string, EventType>;
  guests: Map<string, GuestRecord>;
  bookings: Booking[];
}

class InvalidJsonError extends Error {}

export interface BuildAppOptions {
  clock?: Clock;
}

function sendError(reply: FastifyReply, status: number, code: ErrorCode, message: string) {
  const payload: ErrorResponse = { code, message };
  return reply.status(status).send(payload);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isCreateEventTypeRequestFields(
  body: Record<string, unknown>,
): body is Record<string, unknown> & CreateEventTypeRequest {
  const { id, title, description, durationMinutes } = body;
  return (
    typeof id === "string" &&
    typeof title === "string" &&
    typeof durationMinutes === "number" &&
    (description === undefined || description === null || typeof description === "string")
  );
}

function isCreateBookingRequestFields(
  body: Record<string, unknown>,
): body is Record<string, unknown> & CreateBookingRequest {
  return (
    typeof body.eventTypeId === "string" &&
    typeof body.guestName === "string" &&
    typeof body.start === "string"
  );
}

function parseStoredDateTime(value: string): WallDateTime {
  const parsed = parseWallDateTime(value);
  if (!parsed) {
    throw new Error(`Invalid stored date-time: ${value}`);
  }
  return parsed;
}

function createUuidV7(): string {
  const timestamp = Date.now().toString(16).padStart(12, "0").slice(-12);
  const random = randomBytes(10).toString("hex");
  const variantNibble = ((Number.parseInt(random.slice(3, 4), 16) & 0x3) | 0x8).toString(16);
  return [
    timestamp.slice(0, 8),
    timestamp.slice(8, 12),
    `7${random.slice(0, 3)}`,
    `${variantNibble}${random.slice(4, 7)}`,
    random.slice(7, 19),
  ].join("-");
}

function computeWindow(now: WallDateTime) {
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
  date: ReturnType<typeof toCalendarDate>,
  durationMinutes: number,
  bookings: Booking[],
): Slot[] {
  if (!isWorkingDay(date)) {
    return [];
  }
  const workStart = atTime(date, WORK_START_HOUR, 0);
  const workEnd = atTime(date, WORK_END_HOUR, 0);
  const busy = bookings
    .map((booking) => ({
      start: parseStoredDateTime(booking.start),
      end: parseStoredDateTime(booking.end),
    }))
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

function buildSchedule(eventType: EventType, clock: Clock, bookings: Booking[]): DaySlots[] {
  const { startDay } = computeWindow(clock.now());
  return Array.from({ length: WINDOW_DAYS }, (_, index) => {
    const date = fromEpochDay(epochDayOf(startDay) + index);
    return {
      date: formatDateParts(date),
      slots: buildDaySlots(date, eventType.durationMinutes, bookings),
    };
  });
}

function isUpcoming(booking: Booking, now: WallDateTime, windowEnd: WallDateTime): boolean {
  const start = parseStoredDateTime(booking.start);
  const end = parseStoredDateTime(booking.end);
  return compareWallDateTime(end, now) > 0 && compareWallDateTime(start, windowEnd) < 0;
}

function sortBookings(bookings: Booking[]): Booking[] {
  return [...bookings].sort((a, b) => {
    const startDifference = compareWallDateTime(
      parseStoredDateTime(a.start),
      parseStoredDateTime(b.start),
    );
    if (startDifference !== 0) {
      return startDifference;
    }
    if (a.bookingId < b.bookingId) return -1;
    if (a.bookingId > b.bookingId) return 1;
    return 0;
  });
}

function toBookingResponse(booking: Booking): Booking {
  return {
    bookingId: booking.bookingId,
    eventTypeId: booking.eventTypeId,
    eventTypeTitle: booking.eventTypeTitle,
    guestName: booking.guestName,
    start: booking.start,
    end: booking.end,
  };
}

export function buildApp(options: BuildAppOptions = {}): FastifyInstance {
  const app = Fastify();
  const clock = options.clock ?? createMoscowClock();
  const state: AppState = {
    eventTypes: [],
    eventTypesById: new Map(),
    guests: new Map(),
    bookings: [],
  };

  app.removeContentTypeParser("application/json");
  app.addContentTypeParser("application/json", { parseAs: "string" }, (_request, body, done) => {
    const raw = typeof body === "string" ? body : body.toString("utf8");
    if (raw.trim() === "") {
      done(null, EMPTY_BODY);
      return;
    }
    try {
      const parsed: unknown = JSON.parse(raw);
      done(null, parsed);
    } catch {
      done(new InvalidJsonError("Malformed JSON body"), undefined);
    }
  });

  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof InvalidJsonError) {
      return sendError(reply, 400, "BAD_REQUEST", "Некорректный JSON в теле запроса");
    }
    app.log.error(error);
    return reply.status(500).send({
      code: "INTERNAL_ERROR",
      message: "Внутренняя ошибка сервера",
    });
  });

  app.get("/health", async (): Promise<HealthResponse> => ({ status: "ok" }));

  app.get("/api/event-types", async (): Promise<EventTypeList> => ({
    items: state.eventTypes.map((eventType) => ({ ...eventType })),
  }));

  app.post("/api/owner/event-types", async (request, reply) => {
    const body = request.body;
    if (body === EMPTY_BODY || body === undefined || !isRecord(body)) {
      return sendError(reply, 422, "VALIDATION_ERROR", "Тело запроса должно быть JSON-объектом");
    }

    if (!isCreateEventTypeRequestFields(body)) {
      return sendError(
        reply,
        422,
        "VALIDATION_ERROR",
        "Отсутствуют обязательные поля или неверный тип поля",
      );
    }

    const payload: CreateEventTypeRequest = body;
    const { id, title, description, durationMinutes } = payload;

    if (!isValidEventTypeId(id)) {
      return sendError(
        reply,
        422,
        "VALIDATION_ERROR",
        "Идентификатор типа события должен состоять из строчных латинских букв, цифр и одиночных дефисов длиной до 64 символов",
      );
    }

    const normalizedTitle = normalizeTitle(title);
    if (!normalizedTitle) {
      return sendError(
        reply,
        422,
        "VALIDATION_ERROR",
        "Название типа события должно содержать от 1 до 100 кодовых точек",
      );
    }

    const normalizedDescription = normalizeDescription(description);
    if (normalizedDescription === null) {
      return sendError(
        reply,
        422,
        "VALIDATION_ERROR",
        "Описание типа события не должно превышать 1000 кодовых точек",
      );
    }

    if (!isValidDurationMinutes(durationMinutes)) {
      return sendError(
        reply,
        422,
        "VALIDATION_ERROR",
        "Длительность должна быть положительным целым числом минут, кратным 15, и не превышать 540",
      );
    }

    if (state.eventTypesById.has(id)) {
      return sendError(
        reply,
        409,
        "CONFLICT",
        `Тип события с идентификатором "${id}" уже существует`,
      );
    }

    const eventType: EventType = {
      id,
      title: normalizedTitle.value,
      description: normalizedDescription,
      durationMinutes,
    };
    state.eventTypes.push(eventType);
    state.eventTypesById.set(id, eventType);

    return reply.status(201).send({ ...eventType });
  });

  app.get<{ Params: { id: string } }>("/api/event-types/:id/slots", async (request, reply) => {
    const eventType = state.eventTypesById.get(request.params.id);
    if (!eventType) {
      return sendError(reply, 404, "NOT_FOUND", "Тип события не найден");
    }
    const response: SlotsResponse = { days: buildSchedule(eventType, clock, state.bookings) };
    return response;
  });

  app.post("/api/bookings", async (request, reply) => {
    const body = request.body;
    if (body === EMPTY_BODY || body === undefined || !isRecord(body)) {
      return sendError(reply, 422, "VALIDATION_ERROR", "Тело запроса должно быть JSON-объектом");
    }

    const start = body.start;

    let parsedStart: WallDateTime | null = null;
    if (typeof start === "string") {
      parsedStart = parseWallDateTime(start);
      if (!parsedStart) {
        return sendError(
          reply,
          400,
          "BAD_REQUEST",
          "Начало встречи должно быть корректной датой и временем в формате YYYY-MM-DDTHH:mm",
        );
      }
    }

    if (!isCreateBookingRequestFields(body) || parsedStart === null) {
      return sendError(
        reply,
        422,
        "VALIDATION_ERROR",
        "Отсутствуют обязательные поля или неверный тип поля",
      );
    }

    const payload: CreateBookingRequest = body;
    const normalizedGuestName = normalizeGuestName(payload.guestName);
    if (!normalizedGuestName) {
      return sendError(
        reply,
        422,
        "VALIDATION_ERROR",
        "Имя гостя должно содержать от 1 до 100 кодовых точек",
      );
    }

    if (parsedStart.minute % SLOT_MINUTES !== 0) {
      return sendError(
        reply,
        422,
        "VALIDATION_ERROR",
        "Минуты начала должны быть 00, 15, 30 или 45",
      );
    }

    const eventType = state.eventTypesById.get(payload.eventTypeId);
    if (!eventType) {
      return sendError(reply, 404, "NOT_FOUND", "Тип события не найден");
    }

    const end = addMinutes(parsedStart, eventType.durationMinutes);
    const now = clock.now();
    const { start: windowStart, end: windowEnd } = computeWindow(now);
    const startDate = toCalendarDate(parsedStart);
    const workStart = atTime(startDate, WORK_START_HOUR, 0);
    const workEnd = atTime(startDate, WORK_END_HOUR, 0);

    if (
      !isWorkingDay(startDate) ||
      compareWallDateTime(parsedStart, windowStart) < 0 ||
      compareWallDateTime(parsedStart, windowEnd) >= 0 ||
      compareWallDateTime(end, windowEnd) > 0 ||
      compareWallDateTime(parsedStart, workStart) < 0 ||
      compareWallDateTime(end, workEnd) > 0
    ) {
      return sendError(
        reply,
        422,
        "VALIDATION_ERROR",
        "Встреча должна целиком помещаться в рабочее время и окно записи",
      );
    }

    const overlaps = state.bookings.some((booking) => {
      const existingStart = parseStoredDateTime(booking.start);
      const existingEnd = parseStoredDateTime(booking.end);
      return (
        compareWallDateTime(parsedStart, existingEnd) < 0 &&
        compareWallDateTime(existingStart, end) < 0
      );
    });
    if (overlaps) {
      return sendError(reply, 409, "CONFLICT", "Это время уже занято");
    }

    const schedule = buildSchedule(eventType, clock, state.bookings);
    const dateText = formatDateParts(startDate);
    const startText = formatWallDateTime(parsedStart);
    const day = schedule.find((item) => item.date === dateText);
    const isProposed = day?.slots.some((slot) => slot.start === startText) ?? false;
    if (!isProposed) {
      return sendError(
        reply,
        422,
        "VALIDATION_ERROR",
        "Начало встречи не совпадает со свободным слотом выбранного типа события",
      );
    }

    let guest = state.guests.get(normalizedGuestName);
    if (!guest) {
      guest = { name: normalizedGuestName, bookingIds: [] };
      state.guests.set(normalizedGuestName, guest);
    }

    const booking: Booking = {
      bookingId: createUuidV7(),
      eventTypeId: eventType.id,
      eventTypeTitle: eventType.title,
      guestName: normalizedGuestName,
      start: startText,
      end: formatWallDateTime(end),
    };
    state.bookings.push(booking);
    guest.bookingIds.push(booking.bookingId);

    return reply.status(201).send(toBookingResponse(booking));
  });

  app.get("/api/bookings", async (request, reply) => {
    const query = request.query as { guestName?: unknown } | undefined;
    const guestName = query?.guestName;
    if (typeof guestName !== "string") {
      return sendError(reply, 422, "VALIDATION_ERROR", "Параметр guestName обязателен");
    }
    const normalizedGuestName = normalizeGuestName(guestName);
    if (!normalizedGuestName) {
      return sendError(
        reply,
        422,
        "VALIDATION_ERROR",
        "Имя гостя должно содержать от 1 до 100 кодовых точек",
      );
    }

    const now = clock.now();
    const { end: windowEnd } = computeWindow(now);
    const items = sortBookings(
      state.bookings.filter(
        (booking) =>
          booking.guestName === normalizedGuestName && isUpcoming(booking, now, windowEnd),
      ),
    ).map(toBookingResponse);
    const response: BookingList = { items };
    return response;
  });

  app.get("/api/owner/bookings", async () => {
    const now = clock.now();
    const { end: windowEnd } = computeWindow(now);
    const items = sortBookings(
      state.bookings.filter((booking) => isUpcoming(booking, now, windowEnd)),
    ).map(toBookingResponse);
    const response: BookingList = { items };
    return response;
  });

  return app;
}
