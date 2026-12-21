import * as sdk from "@call-calendar/sdk";
import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderAt } from "../test/renderApp";
import { deferred, eventType, resolveFailure, resolveSuccess } from "../test/mocks";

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

describe("guest catalog page", () => {
  it("shows a loading state and then renders event types with title, description, and duration", async () => {
    const pending = deferred<Awaited<ReturnType<typeof sdk.listEventTypes>>>();
    vi.mocked(sdk.listEventTypes).mockReturnValue(pending.promise as never);

    renderAt("/booking");
    expect(screen.getByText("Загрузка каталога...")).toBeInTheDocument();

    pending.resolve(
      resolveSuccess({
        items: [
          eventType(),
          eventType({
            id: "deep-dive",
            title: "Подробный разбор",
            description: "",
            durationMinutes: 90,
          }),
        ],
      }) as never,
    );

    expect(await screen.findByRole("link", { name: "Знакомство" })).toHaveAttribute(
      "href",
      "/booking/intro-call",
    );
    expect(screen.getByText("Короткая вводная встреча")).toBeInTheDocument();
    expect(screen.getByText("30 мин")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Подробный разбор" })).toHaveAttribute(
      "href",
      "/booking/deep-dive",
    );
    expect(screen.getByText("90 мин")).toBeInTheDocument();
  });

  it("shows an empty state when no event types exist", async () => {
    vi.mocked(sdk.listEventTypes).mockResolvedValue(resolveSuccess({ items: [] }) as never);
    renderAt("/booking");

    expect(await screen.findByText("Типы событий пока не созданы.")).toBeInTheDocument();
  });

  it("shows an API error state", async () => {
    vi.mocked(sdk.listEventTypes).mockResolvedValue(
      resolveFailure(
        { code: "INTERNAL_ERROR", message: "Сервис временно недоступен" },
        500,
      ) as never,
    );
    renderAt("/booking");

    expect(await screen.findByRole("alert")).toHaveTextContent("Сервис временно недоступен");
  });
});
