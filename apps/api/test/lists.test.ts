import {
  createBooking,
  createEventType,
  listGuestBookings,
  listOwnerBookings,
} from "@call-calendar/sdk";
import { afterEach, describe, expect, it } from "vitest";
import { startTestApp, type TestApp } from "./helpers.ts";

let testApp: TestApp | null = null;

afterEach(async () => {
  await testApp?.close();
  testApp = null;
});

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

async function book(
  app: TestApp,
  eventTypeId: string,
  guestName: string,
  start: string,
): Promise<void> {
  const result = await createBooking({
    baseUrl: app.baseUrl,
    body: { eventTypeId, guestName, start },
  });
  expect(result.response?.status).toBe(201);
}

describe("upcoming booking lists", () => {
  it("filters guest bookings by processed name and returns all event types sorted by start for the owner", async () => {
    testApp = await startTestApp("2026-12-21T10:00");
    await createType(testApp, "hour", 60, "Час");
    await createType(testApp, "half", 30, "Полчаса");

    await book(testApp, "half", "Анна", "2026-12-22T10:00");
    await book(testApp, "hour", "Борис", "2026-12-22T09:00");
    await book(testApp, "hour", "Анна", "2026-12-22T11:30");
    await book(testApp, "half", "Анна", "2027-01-04T09:00");

    const anna = await listGuestBookings({
      baseUrl: testApp.baseUrl,
      query: { guestName: "\u00a0Анна " },
    });
    expect(anna.response?.status).toBe(200);
    expect(anna.data?.items.map((item) => item.start)).toEqual([
      "2026-12-22T10:00",
      "2026-12-22T11:30",
      "2027-01-04T09:00",
    ]);
    expect(anna.data?.items.map((item) => item.eventTypeTitle)).toEqual([
      "Полчаса",
      "Час",
      "Полчаса",
    ]);
    expect(anna.data?.items.every((item) => item.guestName === "Анна")).toBe(true);

    const annaWithDifferentCase = await listGuestBookings({
      baseUrl: testApp.baseUrl,
      query: { guestName: "анна" },
    });
    expect(annaWithDifferentCase.data?.items).toEqual([]);

    const owner = await listOwnerBookings({ baseUrl: testApp.baseUrl });
    expect(owner.response?.status).toBe(200);
    expect(owner.data?.items.map((item) => item.start)).toEqual([
      "2026-12-22T09:00",
      "2026-12-22T10:00",
      "2026-12-22T11:30",
      "2027-01-04T09:00",
    ]);
    expect(owner.data?.items.map((item) => item.guestName)).toEqual([
      "Борис",
      "Анна",
      "Анна",
      "Анна",
    ]);
  });

  it("returns 422 for missing or invalid guestName query parameter", async () => {
    testApp = await startTestApp("2026-12-21T10:00");

    const urls = [
      `${testApp.baseUrl}/api/bookings`,
      `${testApp.baseUrl}/api/bookings?guestName=`,
      `${testApp.baseUrl}/api/bookings?guestName=%20%20`,
      `${testApp.baseUrl}/api/bookings?guestName=${encodeURIComponent("a".repeat(101))}`,
    ];

    for (const url of urls) {
      const response = await fetch(url);
      expect(response.status, url).toBe(422);
      expect(await response.json()).toMatchObject({ code: "VALIDATION_ERROR" });
    }

    const invalidName = await listGuestBookings({
      baseUrl: testApp.baseUrl,
      query: { guestName: " \u2003 " },
    });
    expect(invalidName.response?.status).toBe(422);
    expect(invalidName.error).toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("returns an empty guest list for an unknown name without creating a record", async () => {
    testApp = await startTestApp("2026-12-21T10:00");
    await createType(testApp, "hour", 60);
    await book(testApp, "hour", "Анна", "2026-12-22T09:00");

    const unknown = await listGuestBookings({
      baseUrl: testApp.baseUrl,
      query: { guestName: "Неизвестный" },
    });
    expect(unknown.response?.status).toBe(200);
    expect(unknown.data).toEqual({ items: [] });

    const owner = await listOwnerBookings({ baseUrl: testApp.baseUrl });
    expect(owner.data?.items).toHaveLength(1);
  });

  it("includes ongoing meetings and enforces lower and upper window boundaries", async () => {
    testApp = await startTestApp("2026-12-21T10:00");
    await createType(testApp, "hour", 60);
    await book(testApp, "hour", "Гость", "2026-12-22T09:00");

    testApp.clock.set("2026-12-22T09:30");
    const ongoingGuest = await listGuestBookings({
      baseUrl: testApp.baseUrl,
      query: { guestName: "Гость" },
    });
    expect(ongoingGuest.data?.items).toHaveLength(1);

    const ongoingOwner = await listOwnerBookings({ baseUrl: testApp.baseUrl });
    expect(ongoingOwner.data?.items).toHaveLength(1);

    testApp.clock.set("2026-12-22T09:59");
    const almostEnded = await listOwnerBookings({ baseUrl: testApp.baseUrl });
    expect(almostEnded.data?.items).toHaveLength(1);

    testApp.clock.set("2026-12-22T10:00");
    const ended = await listOwnerBookings({ baseUrl: testApp.baseUrl });
    expect(ended.data?.items).toEqual([]);
    const endedGuest = await listGuestBookings({
      baseUrl: testApp.baseUrl,
      query: { guestName: "Гость" },
    });
    expect(endedGuest.data?.items).toEqual([]);

    testApp.clock.set("2026-12-07T10:00");
    const beyondWindow = await listOwnerBookings({ baseUrl: testApp.baseUrl });
    expect(beyondWindow.data?.items).toEqual([]);

    testApp.clock.set("2026-12-08T10:00");
    const insideWindow = await listOwnerBookings({ baseUrl: testApp.baseUrl });
    expect(insideWindow.data?.items).toHaveLength(1);
  });

  it("confirms the owner-create, guest-book, guest-list, owner-list chain through the SDK", async () => {
    testApp = await startTestApp("2026-12-21T10:00");
    await createType(testApp, "intro", 45, "Вводный звонок");

    const booking = await createBooking({
      baseUrl: testApp.baseUrl,
      body: {
        eventTypeId: "intro",
        guestName: "Мария",
        start: "2026-12-22T09:00",
      },
    });
    expect(booking.response?.status).toBe(201);

    const guestList = await listGuestBookings({
      baseUrl: testApp.baseUrl,
      query: { guestName: "Мария" },
    });
    expect(guestList.data?.items).toEqual([booking.data]);

    const ownerList = await listOwnerBookings({ baseUrl: testApp.baseUrl });
    expect(ownerList.data?.items).toEqual([booking.data]);
  });
});
