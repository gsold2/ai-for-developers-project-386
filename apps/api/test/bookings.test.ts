import {
  createBooking,
  createEventType,
  getEventTypeSlots,
  listGuestBookings,
  listOwnerBookings,
} from "@call-calendar/sdk";
import { afterEach, describe, expect, it } from "vitest";
import { postJson, startTestApp, type TestApp } from "./helpers.ts";

let testApp: TestApp | null = null;

afterEach(async () => {
  await testApp?.close();
  testApp = null;
});

const UUID_V7_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

async function createType(
  app: TestApp,
  id: string,
  durationMinutes: number,
  title = `Тип ${id}`,
): Promise<void> {
  const result = await createEventType({
    baseUrl: app.baseUrl,
    body: { id, title, durationMinutes },
  });
  expect(result.response?.status).toBe(201);
}

describe("booking creation", () => {
  it("creates a booking via SDK, returns UUID v7, and removes occupied time from all schedules", async () => {
    testApp = await startTestApp("2026-12-21T10:00");
    await createType(testApp, "hour", 60, "Часовая встреча");
    await createType(testApp, "half", 30, "Получасовая встреча");

    const created = await createBooking({
      baseUrl: testApp.baseUrl,
      body: {
        eventTypeId: "hour",
        guestName: "  Анна\u00a0",
        start: "2026-12-22T09:00",
      },
    });

    expect(created.response?.status).toBe(201);
    expect(created.error).toBeUndefined();
    expect(created.data).toMatchObject({
      eventTypeId: "hour",
      eventTypeTitle: "Часовая встреча",
      guestName: "Анна",
      start: "2026-12-22T09:00",
      end: "2026-12-22T10:00",
    });
    expect(created.data?.bookingId).toMatch(UUID_V7_PATTERN);

    const hourSlots = await getEventTypeSlots({
      baseUrl: testApp.baseUrl,
      path: { id: "hour" },
    });
    const hourDay = hourSlots.data?.days.find((day) => day.date === "2026-12-22");
    expect(hourDay?.slots[0]?.start).toBe("2026-12-22T10:00");
    expect(hourDay?.slots).toHaveLength(8);

    const halfSlots = await getEventTypeSlots({
      baseUrl: testApp.baseUrl,
      path: { id: "half" },
    });
    const halfDay = halfSlots.data?.days.find((day) => day.date === "2026-12-22");
    expect(halfDay?.slots[0]?.start).toBe("2026-12-22T10:00");
    expect(halfDay?.slots).toHaveLength(16);
  });

  it("treats intervals as half-open: adjacent bookings are allowed and overlaps of any type are rejected", async () => {
    testApp = await startTestApp("2026-12-21T10:00");
    await createType(testApp, "hour", 60);
    await createType(testApp, "half", 30);

    const first = await createBooking({
      baseUrl: testApp.baseUrl,
      body: {
        eventTypeId: "hour",
        guestName: "Анна",
        start: "2026-12-22T09:00",
      },
    });
    expect(first.response?.status).toBe(201);

    const adjacent = await createBooking({
      baseUrl: testApp.baseUrl,
      body: {
        eventTypeId: "half",
        guestName: "Борис",
        start: "2026-12-22T10:00",
      },
    });
    expect(adjacent.response?.status).toBe(201);
    expect(adjacent.data?.end).toBe("2026-12-22T10:30");

    const overlapping = await createBooking({
      baseUrl: testApp.baseUrl,
      body: {
        eventTypeId: "hour",
        guestName: "Вера",
        start: "2026-12-22T09:30",
      },
    });
    expect(overlapping.response?.status).toBe(409);
    expect(overlapping.error).toMatchObject({ code: "CONFLICT" });

    const overlappingOtherType = await createBooking({
      baseUrl: testApp.baseUrl,
      body: {
        eventTypeId: "half",
        guestName: "Вера",
        start: "2026-12-22T10:15",
      },
    });
    expect(overlappingOtherType.response?.status).toBe(409);

    const list = await listOwnerBookings({ baseUrl: testApp.baseUrl });
    expect(list.data?.items).toHaveLength(2);
  });

  it("rejects partial overlap of different durations and hides the occupied slot", async () => {
    testApp = await startTestApp("2026-12-21T10:00");
    await createType(testApp, "hour", 60);
    await createType(testApp, "half", 30);

    const existing = await createBooking({
      baseUrl: testApp.baseUrl,
      body: {
        eventTypeId: "hour",
        guestName: "Анна",
        start: "2026-12-22T10:00",
      },
    });
    expect(existing.response?.status).toBe(201);
    expect(existing.data?.end).toBe("2026-12-22T11:00");

    const slots = await getEventTypeSlots({
      baseUrl: testApp.baseUrl,
      path: { id: "half" },
    });
    const day = slots.data?.days.find((item) => item.date === "2026-12-22");
    expect(day?.slots).toBeDefined();
    expect(day?.slots.some((slot) => slot.start === "2026-12-22T10:30")).toBe(false);

    const overlapping = await createBooking({
      baseUrl: testApp.baseUrl,
      body: {
        eventTypeId: "half",
        guestName: "Борис",
        start: "2026-12-22T10:30",
      },
    });
    expect(overlapping.response?.status).toBe(409);
    expect(overlapping.error).toMatchObject({ code: "CONFLICT" });

    const ownerList = await listOwnerBookings({ baseUrl: testApp.baseUrl });
    expect(ownerList.data?.items).toHaveLength(1);
  });

  it("builds slots inside remaining continuous free segments using the duration step", async () => {
    testApp = await startTestApp("2026-12-21T10:00");
    await createType(testApp, "hour", 60);
    await createType(testApp, "half", 30);

    const halfBooking = await createBooking({
      baseUrl: testApp.baseUrl,
      body: {
        eventTypeId: "half",
        guestName: "Гость",
        start: "2026-12-22T09:30",
      },
    });
    expect(halfBooking.response?.status).toBe(201);

    const hourSlots = await getEventTypeSlots({
      baseUrl: testApp.baseUrl,
      path: { id: "hour" },
    });
    const day = hourSlots.data?.days.find((item) => item.date === "2026-12-22");
    expect(day?.slots.map((slot) => slot.start)).toEqual([
      "2026-12-22T10:00",
      "2026-12-22T11:00",
      "2026-12-22T12:00",
      "2026-12-22T13:00",
      "2026-12-22T14:00",
      "2026-12-22T15:00",
      "2026-12-22T16:00",
      "2026-12-22T17:00",
    ]);

    const notProposed = await createBooking({
      baseUrl: testApp.baseUrl,
      body: {
        eventTypeId: "hour",
        guestName: "Гость 2",
        start: "2026-12-22T10:30",
      },
    });
    expect(notProposed.response?.status).toBe(422);
    expect(notProposed.error).toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("follows the required error precedence", async () => {
    testApp = await startTestApp("2026-12-21T10:00");
    await createType(testApp, "hour", 60);

    const url = `${testApp.baseUrl}/api/bookings`;

    const badDateMissingFields = await postJson(
      url,
      JSON.stringify({ start: "2026-12-22T09:15:00" }),
    );
    expect(badDateMissingFields.status).toBe(400);
    expect(badDateMissingFields.json).toMatchObject({ code: "BAD_REQUEST" });

    const impossibleDate = await postJson(
      url,
      JSON.stringify({
        eventTypeId: "hour",
        guestName: "Гость",
        start: "2026-02-30T09:15",
      }),
    );
    expect(impossibleDate.status).toBe(400);

    const hour24 = await postJson(
      url,
      JSON.stringify({
        eventTypeId: "hour",
        guestName: "Гость",
        start: "2026-12-22T24:00",
      }),
    );
    expect(hour24.status).toBe(400);

    const nonStringStart = await postJson(
      url,
      JSON.stringify({ eventTypeId: "hour", guestName: "Гость", start: 123 }),
    );
    expect(nonStringStart.status).toBe(422);

    const missingName = await postJson(
      url,
      JSON.stringify({ eventTypeId: "hour", start: "2026-12-22T09:00" }),
    );
    expect(missingName.status).toBe(422);

    const offGridBeforeUnknownType = await postJson(
      url,
      JSON.stringify({
        eventTypeId: "missing",
        guestName: "Гость",
        start: "2026-12-22T09:10",
      }),
    );
    expect(offGridBeforeUnknownType.status).toBe(422);

    const unknownType = await postJson(
      url,
      JSON.stringify({
        eventTypeId: "missing",
        guestName: "Гость",
        start: "2026-12-22T09:00",
      }),
    );
    expect(unknownType.status).toBe(404);
    expect(unknownType.json).toMatchObject({ code: "NOT_FOUND" });

    const weekend = await postJson(
      url,
      JSON.stringify({
        eventTypeId: "hour",
        guestName: "Гость",
        start: "2026-12-26T09:00",
      }),
    );
    expect(weekend.status).toBe(422);

    const today = await postJson(
      url,
      JSON.stringify({
        eventTypeId: "hour",
        guestName: "Гость",
        start: "2026-12-21T09:00",
      }),
    );
    expect(today.status).toBe(422);

    const afterWindow = await postJson(
      url,
      JSON.stringify({
        eventTypeId: "hour",
        guestName: "Гость",
        start: "2027-01-05T09:00",
      }),
    );
    expect(afterWindow.status).toBe(422);

    const beforeWork = await postJson(
      url,
      JSON.stringify({
        eventTypeId: "hour",
        guestName: "Гость",
        start: "2026-12-22T08:45",
      }),
    );
    expect(beforeWork.status).toBe(422);

    const endAfterWork = await postJson(
      url,
      JSON.stringify({
        eventTypeId: "hour",
        guestName: "Гость",
        start: "2026-12-22T17:30",
      }),
    );
    expect(endAfterWork.status).toBe(422);

    const firstBooking = await createBooking({
      baseUrl: testApp.baseUrl,
      body: {
        eventTypeId: "hour",
        guestName: "Гость",
        start: "2026-12-22T09:00",
      },
    });
    expect(firstBooking.response?.status).toBe(201);

    const overlapBeforeProposed = await postJson(
      url,
      JSON.stringify({
        eventTypeId: "hour",
        guestName: "Гость",
        start: "2026-12-22T09:15",
      }),
    );
    expect(overlapBeforeProposed.status).toBe(409);

    const notProposedAfterFreeTime = await postJson(
      url,
      JSON.stringify({
        eventTypeId: "hour",
        guestName: "Гость",
        start: "2026-12-22T10:30",
      }),
    );
    expect(notProposedAfterFreeTime.status).toBe(422);
  });

  it("normalizes guest names to NFC and trims only Unicode White_Space", async () => {
    testApp = await startTestApp("2026-12-21T10:00");
    await createType(testApp, "hour", 60);

    const decomposedName = "\u2003\u0438\u0306\u0301  \u0401лка\u00a0";
    const expectedName = decomposedName
      .normalize("NFC")
      .replace(/^\p{White_Space}+|\p{White_Space}+$/gu, "");
    expect(expectedName).not.toBe(decomposedName.trim());
    const created = await createBooking({
      baseUrl: testApp.baseUrl,
      body: {
        eventTypeId: "hour",
        guestName: decomposedName,
        start: "2026-12-22T09:00",
      },
    });
    expect(created.response?.status).toBe(201);
    expect(created.data?.guestName).toBe(expectedName);

    const foundByNormalized = await listGuestBookings({
      baseUrl: testApp.baseUrl,
      query: { guestName: `  ${expectedName} ` },
    });
    expect(foundByNormalized.data?.items).toHaveLength(1);
    expect(foundByNormalized.data?.items[0]?.guestName).toBe(expectedName);

    const differentCase = await listGuestBookings({
      baseUrl: testApp.baseUrl,
      query: { guestName: expectedName.toLowerCase() },
    });
    expect(differentCase.data?.items).toEqual([]);
  });

  it("rejects invalid guest names and never creates a booking or guest for rejected requests", async () => {
    testApp = await startTestApp("2026-12-21T10:00");
    await createType(testApp, "hour", 60);
    const url = `${testApp.baseUrl}/api/bookings`;

    for (const guestName of ["", "   \u2003", "a".repeat(101)]) {
      const response = await postJson(
        url,
        JSON.stringify({
          eventTypeId: "hour",
          guestName,
          start: "2026-12-22T09:00",
        }),
      );
      expect(response.status).toBe(422);
    }

    const malformed = await postJson(url, "{");
    expect(malformed.status).toBe(400);
    const empty = await postJson(url, "");
    expect(empty.status).toBe(422);
    const nullBody = await postJson(url, "null");
    expect(nullBody.status).toBe(422);

    const unknownName = await listGuestBookings({
      baseUrl: testApp.baseUrl,
      query: { guestName: "Неизвестный" },
    });
    expect(unknownName.data?.items).toEqual([]);
    const ownerList = await listOwnerBookings({ baseUrl: testApp.baseUrl });
    expect(ownerList.data?.items).toEqual([]);
  });

  it("ignores unknown fields in booking requests", async () => {
    testApp = await startTestApp("2026-12-21T10:00");
    await createType(testApp, "hour", 60);

    const response = await postJson(
      `${testApp.baseUrl}/api/bookings`,
      JSON.stringify({
        eventTypeId: "hour",
        guestName: "Гость",
        start: "2026-12-22T09:00",
        durationMinutes: 120,
        extra: true,
      }),
    );
    expect(response.status).toBe(201);
    expect(response.json).toMatchObject({
      start: "2026-12-22T09:00",
      end: "2026-12-22T10:00",
    });
  });

  it("allows exactly one success for concurrent requests on the same slot", async () => {
    const app = await startTestApp("2026-12-21T10:00");
    testApp = app;
    await createType(app, "hour", 60);

    const attempts = await Promise.all(
      Array.from({ length: 6 }, () =>
        createBooking({
          baseUrl: app.baseUrl,
          body: {
            eventTypeId: "hour",
            guestName: "Один гость",
            start: "2026-12-22T09:00",
          },
        }),
      ),
    );

    const successful = attempts.filter((attempt) => attempt.response?.status === 201);
    const conflicts = attempts.filter((attempt) => attempt.response?.status === 409);
    expect(successful).toHaveLength(1);
    expect(conflicts).toHaveLength(5);

    const ownerList = await listOwnerBookings({ baseUrl: app.baseUrl });
    expect(ownerList.data?.items).toHaveLength(1);
  });
});
