import { createEventType, getEventTypeSlots } from "@call-calendar/sdk";
import { afterEach, describe, expect, it } from "vitest";
import { createMoscowClock } from "../src/time.ts";
import { startTestApp, type TestApp } from "./helpers.ts";

let testApp: TestApp | null = null;

afterEach(async () => {
  await testApp?.close();
  testApp = null;
});

async function createType(app: TestApp, id: string, durationMinutes: number): Promise<void> {
  const result = await createEventType({
    baseUrl: app.baseUrl,
    body: { id, title: `Тип ${id}`, durationMinutes },
  });
  expect(result.response?.status).toBe(201);
}

describe("event type slots", () => {
  it("returns all 14 window days with weekday working-hour slots and empty weekends", async () => {
    testApp = await startTestApp("2026-12-21T10:00");
    await createType(testApp, "hour", 60);

    const result = await getEventTypeSlots({
      baseUrl: testApp.baseUrl,
      path: { id: "hour" },
    });
    expect(result.response?.status).toBe(200);
    expect(result.error).toBeUndefined();
    const days = result.data?.days ?? [];
    expect(days).toHaveLength(14);
    expect(days[0]?.date).toBe("2026-12-22");
    expect(days[13]?.date).toBe("2027-01-04");

    const expectedDates = [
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
    expect(days.map((day) => day.date)).toEqual(expectedDates);

    for (const day of days) {
      const isWeekend =
        day.date === "2026-12-26" ||
        day.date === "2026-12-27" ||
        day.date === "2027-01-02" ||
        day.date === "2027-01-03";
      if (isWeekend) {
        expect(day.slots, day.date).toEqual([]);
        continue;
      }
      expect(day.slots, day.date).toHaveLength(9);
      expect(day.slots[0]).toEqual({
        start: `${day.date}T09:00`,
        end: `${day.date}T10:00`,
      });
      expect(day.slots[8]).toEqual({
        start: `${day.date}T17:00`,
        end: `${day.date}T18:00`,
      });
      for (const slot of day.slots) {
        expect(slot.start).toMatch(/T\d{2}:(00|15|30|45)$/);
        expect(slot.end).toMatch(/T\d{2}:(00|15|30|45)$/);
      }
    }
  });

  it("uses event duration as slot length and step without partial remainder", async () => {
    testApp = await startTestApp("2026-12-21T10:00");
    await createType(testApp, "ninety", 90);
    await createType(testApp, "full-day", 540);
    await createType(testApp, "fifteen", 15);

    const ninety = await getEventTypeSlots({
      baseUrl: testApp.baseUrl,
      path: { id: "ninety" },
    });
    const workday = ninety.data?.days.find((day) => day.date === "2026-12-22");
    expect(workday?.slots).toHaveLength(6);
    expect(workday?.slots[0]?.start).toBe("2026-12-22T09:00");
    expect(workday?.slots[0]?.end).toBe("2026-12-22T10:30");
    expect(workday?.slots[5]?.start).toBe("2026-12-22T16:30");
    expect(workday?.slots[5]?.end).toBe("2026-12-22T18:00");

    const fullDay = await getEventTypeSlots({
      baseUrl: testApp.baseUrl,
      path: { id: "full-day" },
    });
    expect(fullDay.data?.days[0]?.slots).toEqual([
      { start: "2026-12-22T09:00", end: "2026-12-22T18:00" },
    ]);

    const fifteen = await getEventTypeSlots({
      baseUrl: testApp.baseUrl,
      path: { id: "fifteen" },
    });
    expect(fifteen.data?.days[0]?.slots).toHaveLength(36);
    expect(fifteen.data?.days[0]?.slots[35]).toEqual({
      start: "2026-12-22T17:45",
      end: "2026-12-22T18:00",
    });
  });

  it("shifts the window with the current date from the replaceable clock", async () => {
    testApp = await startTestApp("2026-12-31T23:59");
    await createType(testApp, "hour", 60);

    const first = await getEventTypeSlots({
      baseUrl: testApp.baseUrl,
      path: { id: "hour" },
    });
    expect(first.data?.days[0]?.date).toBe("2027-01-01");
    expect(first.data?.days[13]?.date).toBe("2027-01-14");

    testApp.clock.set("2027-01-02T00:00");
    const shifted = await getEventTypeSlots({
      baseUrl: testApp.baseUrl,
      path: { id: "hour" },
    });
    expect(shifted.data?.days[0]?.date).toBe("2027-01-03");
    expect(shifted.data?.days[13]?.date).toBe("2027-01-16");
  });

  it("returns 404 NOT_FOUND for an unknown event type", async () => {
    testApp = await startTestApp("2026-12-21T10:00");

    const result = await getEventTypeSlots({
      baseUrl: testApp.baseUrl,
      path: { id: "missing" },
    });
    expect(result.response?.status).toBe(404);
    expect(result.error).toMatchObject({ code: "NOT_FOUND" });
  });

  it("derives current wall time from Europe/Moscow for the production clock", () => {
    const clock = createMoscowClock(() => new Date("2026-12-21T22:30:00Z"));
    expect(clock.now()).toEqual({
      year: 2026,
      month: 12,
      day: 22,
      hour: 1,
      minute: 30,
    });
  });
});
