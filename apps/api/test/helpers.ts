import type { FastifyInstance } from "fastify";
import { buildApp } from "../src/app.ts";
import { parseWallDateTime, type WallDateTime } from "../src/time.ts";

export function wall(value: string): WallDateTime {
  const parsed = parseWallDateTime(value);
  if (!parsed) {
    throw new Error(`Invalid wall date-time: ${value}`);
  }
  return parsed;
}

export interface TestClock {
  now(): WallDateTime;
  set(value: string): void;
}

export interface TestApp {
  app: FastifyInstance;
  baseUrl: string;
  clock: TestClock;
  close(): Promise<void>;
}

export interface StartTestAppOptions {
  webDistDir?: string;
}

export async function startTestApp(
  initialNow: string,
  options: StartTestAppOptions = {},
): Promise<TestApp> {
  let current = wall(initialNow);
  const clock: TestClock = {
    now: () => current,
    set: (value) => {
      current = wall(value);
    },
  };
  const app = buildApp({ clock, webDistDir: options.webDistDir });
  await app.listen({ host: "127.0.0.1", port: 0 });
  const address = app.server.address();
  if (address === null || typeof address === "string") {
    await app.close();
    throw new Error("Expected the API to listen on a TCP port");
  }
  return {
    app,
    baseUrl: `http://127.0.0.1:${address.port}`,
    clock,
    close: async () => {
      await app.close();
    },
  };
}

export async function postJson(
  url: string,
  body: string,
  contentType = "application/json",
): Promise<{ status: number; json: unknown }> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": contentType },
    body,
  });
  const text = await response.text();
  return {
    status: response.status,
    json: text === "" ? null : (JSON.parse(text) as unknown),
  };
}
