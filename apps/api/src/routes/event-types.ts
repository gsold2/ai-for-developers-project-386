import type {
  CreateEventTypeRequest,
  EventType,
  EventTypeList,
  SlotsResponse,
} from "@call-calendar/sdk";
import type { FastifyInstance } from "fastify";
import { isJsonObjectBody, sendError } from "../http.ts";
import { buildSchedule } from "../schedule.ts";
import type { AppState } from "../state.ts";
import type { Clock } from "../time.ts";
import {
  isValidDurationMinutes,
  isValidEventTypeId,
  normalizeDescription,
  normalizeTitle,
} from "../validation.ts";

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

export function registerEventTypeRoutes(app: FastifyInstance, state: AppState, clock: Clock): void {
  app.get("/api/event-types", async (): Promise<EventTypeList> => ({
    items: state.eventTypes.map((eventType) => ({ ...eventType })),
  }));

  app.post("/api/owner/event-types", async (request, reply) => {
    const body = request.body;
    if (!isJsonObjectBody(body)) {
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
      title: normalizedTitle,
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
}
