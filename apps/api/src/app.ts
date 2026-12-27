import type { HealthResponse } from "@call-calendar/sdk";
import Fastify, { type FastifyInstance } from "fastify";
import { EMPTY_BODY, InvalidJsonError, sendError } from "./http.ts";
import { registerBookingRoutes } from "./routes/bookings.ts";
import { registerEventTypeRoutes } from "./routes/event-types.ts";
import { registerWebStatic } from "./static.ts";
import { createAppState } from "./state.ts";
import { createMoscowClock, type Clock } from "./time.ts";

export interface BuildAppOptions {
  clock?: Clock;
  webDistDir?: string;
}

export function buildApp(options: BuildAppOptions = {}): FastifyInstance {
  const app = Fastify();
  const clock = options.clock ?? createMoscowClock();
  const state = createAppState();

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

  registerEventTypeRoutes(app, state, clock);
  registerBookingRoutes(app, state, clock);

  if (options.webDistDir !== undefined) {
    registerWebStatic(app, options.webDistDir);
  }

  return app;
}
