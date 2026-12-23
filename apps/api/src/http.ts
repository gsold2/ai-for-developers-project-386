import type { ErrorResponse } from "@call-calendar/sdk";
import type { FastifyReply } from "fastify";

export type ErrorCode = ErrorResponse["code"];

export const EMPTY_BODY = Symbol("empty-body");

export class InvalidJsonError extends Error {}

export function sendError(reply: FastifyReply, status: number, code: ErrorCode, message: string) {
  const payload: ErrorResponse = { code, message };
  return reply.status(status).send(payload);
}

export function isJsonObjectBody(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
