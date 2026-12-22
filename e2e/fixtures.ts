import { test as base, expect } from "@playwright/test";

const apiURL = "http://127.0.0.1:18080";

export const test = base.extend<object, { seededEventType: void }>({
  seededEventType: [
    async ({ playwright }, use) => {
      const request = await playwright.request.newContext();
      try {
        const response = await request.post(`${apiURL}/api/owner/event-types`, {
          data: {
            id: "intro-call",
            title: "Знакомство",
            description: "Короткая вводная встреча",
            durationMinutes: 30,
          },
        });
        expect(response.status()).toBe(201);
      } finally {
        await request.dispose();
      }
      await use();
    },
    { scope: "worker", auto: true },
  ],
});

export { expect } from "@playwright/test";
