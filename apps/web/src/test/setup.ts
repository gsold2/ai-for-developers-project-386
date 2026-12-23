import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach, vi } from "vitest";

vi.mock("@call-calendar/sdk", () => ({
  createBooking: vi.fn(),
  createEventType: vi.fn(),
  getEventTypeSlots: vi.fn(),
  healthCheck: vi.fn(),
  listEventTypes: vi.fn(),
  listGuestBookings: vi.fn(),
  listOwnerBookings: vi.fn(),
}));

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
});
