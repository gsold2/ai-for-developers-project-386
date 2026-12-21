import { createEventType, listEventTypes } from "@call-calendar/sdk";
import { afterEach, describe, expect, it } from "vitest";
import { postJson, startTestApp, type TestApp } from "./helpers.ts";

let testApp: TestApp | null = null;

afterEach(async () => {
  await testApp?.close();
  testApp = null;
});

describe("event types catalog and creation", () => {
  it("creates an event type via the SDK and returns it in the catalog in creation order", async () => {
    testApp = await startTestApp("2026-12-21T10:00");

    const first = await createEventType({
      baseUrl: testApp.baseUrl,
      body: {
        id: "intro-call",
        title: "  Знакомство  ",
        durationMinutes: 60,
      },
    });
    expect(first.response?.status).toBe(201);
    expect(first.error).toBeUndefined();
    expect(first.data).toEqual({
      id: "intro-call",
      title: "Знакомство",
      description: "",
      durationMinutes: 60,
    });

    const second = await createEventType({
      baseUrl: testApp.baseUrl,
      body: {
        id: "deep-dive-2",
        title: "Разбор",
        description: "  Подробный разбор задачи  ",
        durationMinutes: 90,
      },
    });
    expect(second.response?.status).toBe(201);
    expect(second.data).toEqual({
      id: "deep-dive-2",
      title: "Разбор",
      description: "Подробный разбор задачи",
      durationMinutes: 90,
    });

    const catalog = await listEventTypes({ baseUrl: testApp.baseUrl });
    expect(catalog.response?.status).toBe(200);
    expect(catalog.data).toEqual({
      items: [first.data, second.data],
    });

    const rawResponse = await fetch(`${testApp.baseUrl}/api/event-types`);
    expect(rawResponse.status).toBe(200);
    expect(await rawResponse.json()).toEqual({
      items: [first.data, second.data],
    });
  });

  it("normalizes blank and null descriptions to an empty string", async () => {
    testApp = await startTestApp("2026-12-21T10:00");

    const blank = await createEventType({
      baseUrl: testApp.baseUrl,
      body: {
        id: "blank",
        title: "Пустое",
        description: "  \u00a0 ",
        durationMinutes: 15,
      },
    });
    expect(blank.response?.status).toBe(201);
    expect(blank.data?.description).toBe("");

    const withNull = await postJson(
      `${testApp.baseUrl}/api/owner/event-types`,
      JSON.stringify({
        id: "null-description",
        title: "Null",
        description: null,
        durationMinutes: 15,
      }),
    );
    expect(withNull.status).toBe(201);
    expect(withNull.json).toMatchObject({ description: "" });
  });

  it("does not apply NFC normalization to event type titles or descriptions but trims Unicode White_Space", async () => {
    testApp = await startTestApp("2026-12-21T10:00");
    const decomposedTitle = "\u2003и\u0306\u00a0";
    const decomposedDescription = "\u2009е\u0301\u2003";

    const created = await createEventType({
      baseUrl: testApp.baseUrl,
      body: {
        id: "unicode",
        title: decomposedTitle,
        description: decomposedDescription,
        durationMinutes: 30,
      },
    });
    expect(created.response?.status).toBe(201);
    expect(created.data?.title).toBe("и\u0306");
    expect(created.data?.description).toBe("е\u0301");
  });

  it("rejects duplicate ids with 409 CONFLICT only after field validation", async () => {
    testApp = await startTestApp("2026-12-21T10:00");
    await createEventType({
      baseUrl: testApp.baseUrl,
      body: { id: "intro-call", title: "Знакомство", durationMinutes: 60 },
    });

    const duplicate = await createEventType({
      baseUrl: testApp.baseUrl,
      body: { id: "intro-call", title: "Другое", durationMinutes: 30 },
    });
    expect(duplicate.response?.status).toBe(409);
    expect(duplicate.error).toMatchObject({ code: "CONFLICT" });

    const invalidDuplicate = await createEventType({
      baseUrl: testApp.baseUrl,
      body: { id: "intro-call", title: "   ", durationMinutes: 30 },
    });
    expect(invalidDuplicate.response?.status).toBe(422);
    expect(invalidDuplicate.error).toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("validates id, title, description, and duration", async () => {
    testApp = await startTestApp("2026-12-21T10:00");

    const validBase = {
      id: "valid-id",
      title: "Название",
      durationMinutes: 60,
    };

    const invalidCases: unknown[] = [
      { ...validBase, id: "" },
      { ...validBase, id: "Bad" },
      { ...validBase, id: "a_b" },
      { ...validBase, id: "-a" },
      { ...validBase, id: "a-" },
      { ...validBase, id: "a--b" },
      { ...validBase, id: "a".repeat(65) },
      { ...validBase, id: null },
      { ...validBase, id: 123 },
      { ...validBase, title: "" },
      { ...validBase, title: "   \u2003" },
      { ...validBase, title: "a".repeat(101) },
      { ...validBase, title: "😀".repeat(101) },
      { ...validBase, title: null },
      { ...validBase, description: 42 },
      { ...validBase, description: "a".repeat(1001) },
      { ...validBase, durationMinutes: 0 },
      { ...validBase, durationMinutes: -15 },
      { ...validBase, durationMinutes: 7 },
      { ...validBase, durationMinutes: 541 },
      { ...validBase, durationMinutes: 15.5 },
      { ...validBase, durationMinutes: "60" },
      { ...validBase, durationMinutes: null },
      { id: "only-id" },
      {},
    ];

    for (const payload of invalidCases) {
      const response = await postJson(
        `${testApp.baseUrl}/api/owner/event-types`,
        JSON.stringify(payload),
      );
      expect(response.status, JSON.stringify(payload)).toBe(422);
      expect(response.json).toMatchObject({ code: "VALIDATION_ERROR" });
    }

    const acceptedBoundary = await createEventType({
      baseUrl: testApp.baseUrl,
      body: {
        id: "a".repeat(64),
        title: "😀".repeat(100),
        description: "d".repeat(1000),
        durationMinutes: 540,
      },
    });
    expect(acceptedBoundary.response?.status).toBe(201);
    expect(acceptedBoundary.data?.title).toBe("😀".repeat(100));
  });

  it("ignores unknown fields and handles empty or malformed JSON bodies", async () => {
    testApp = await startTestApp("2026-12-21T10:00");

    const withUnknown = await postJson(
      `${testApp.baseUrl}/api/owner/event-types`,
      JSON.stringify({
        id: "unknown-fields",
        title: "Название",
        durationMinutes: 45,
        ownerId: "ignored",
        extra: { nested: true },
      }),
    );
    expect(withUnknown.status).toBe(201);
    expect(withUnknown.json).not.toHaveProperty("ownerId");

    const malformed = await postJson(`${testApp.baseUrl}/api/owner/event-types`, "{");
    expect(malformed.status).toBe(400);
    expect(malformed.json).toMatchObject({ code: "BAD_REQUEST" });

    const emptyJson = await postJson(`${testApp.baseUrl}/api/owner/event-types`, "");
    expect(emptyJson.status).toBe(422);
    expect(emptyJson.json).toMatchObject({ code: "VALIDATION_ERROR" });

    const noBodyResponse = await fetch(`${testApp.baseUrl}/api/owner/event-types`, {
      method: "POST",
    });
    expect(noBodyResponse.status).toBe(422);
    expect(await noBodyResponse.json()).toMatchObject({ code: "VALIDATION_ERROR" });

    const nullBody = await postJson(`${testApp.baseUrl}/api/owner/event-types`, "null");
    expect(nullBody.status).toBe(422);

    const arrayBody = await postJson(`${testApp.baseUrl}/api/owner/event-types`, "[]");
    expect(arrayBody.status).toBe(422);
  });
});
