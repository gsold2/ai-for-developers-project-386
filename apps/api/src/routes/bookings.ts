import { randomBytes } from "node:crypto";
import type { BookingList, CreateBookingRequest } from "@call-calendar/sdk";
import type { FastifyInstance } from "fastify";
import { intervalsOverlap, isUpcoming, sortBookings, toBookingResponse } from "../bookings.ts";
import { isJsonObjectBody, sendError } from "../http.ts";
import {
  SLOT_MINUTES,
  WORK_END_HOUR,
  WORK_START_HOUR,
  buildSchedule,
  computeWindow,
} from "../schedule.ts";
import type { AppState, BookingRecord } from "../state.ts";
import {
  addMinutes,
  atTime,
  compareWallDateTime,
  formatDateParts,
  formatWallDateTime,
  isWorkingDay,
  parseWallDateTime,
  toCalendarDate,
  type Clock,
  type WallDateTime,
  type WallInterval,
} from "../time.ts";
import { normalizeGuestName } from "../validation.ts";

function isCreateBookingRequestFields(
  body: Record<string, unknown>,
): body is Record<string, unknown> & CreateBookingRequest {
  return (
    typeof body.eventTypeId === "string" &&
    typeof body.guestName === "string" &&
    typeof body.start === "string"
  );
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

export function registerBookingRoutes(app: FastifyInstance, state: AppState, clock: Clock): void {
  app.post("/api/bookings", async (request, reply) => {
    const body = request.body;
    if (!isJsonObjectBody(body)) {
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

    const interval: WallInterval = {
      start: parsedStart,
      end: addMinutes(parsedStart, eventType.durationMinutes),
    };
    const now = clock.now();
    const { start: windowStart, end: windowEnd } = computeWindow(now);
    const startDate = toCalendarDate(interval.start);
    const workStart = atTime(startDate, WORK_START_HOUR, 0);
    const workEnd = atTime(startDate, WORK_END_HOUR, 0);

    if (
      !isWorkingDay(startDate) ||
      compareWallDateTime(interval.start, windowStart) < 0 ||
      compareWallDateTime(interval.start, windowEnd) >= 0 ||
      compareWallDateTime(interval.end, windowEnd) > 0 ||
      compareWallDateTime(interval.start, workStart) < 0 ||
      compareWallDateTime(interval.end, workEnd) > 0
    ) {
      return sendError(
        reply,
        422,
        "VALIDATION_ERROR",
        "Встреча должна целиком помещаться в рабочее время и окно записи",
      );
    }

    if (state.bookings.some((booking) => intervalsOverlap(interval, booking.interval))) {
      return sendError(reply, 409, "CONFLICT", "Это время уже занято");
    }

    const schedule = buildSchedule(eventType, clock, state.bookings);
    const dateText = formatDateParts(startDate);
    const startText = formatWallDateTime(interval.start);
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

    const booking: BookingRecord = {
      bookingId: createUuidV7(),
      eventTypeId: eventType.id,
      eventTypeTitle: eventType.title,
      guestName: normalizedGuestName,
      interval,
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
}
