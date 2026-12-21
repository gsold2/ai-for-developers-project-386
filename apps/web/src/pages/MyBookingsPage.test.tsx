import * as sdk from "@call-calendar/sdk";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderAt } from "../test/renderApp";
import { booking, deferred, resolveFailure, resolveSuccess } from "../test/mocks";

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

describe("my bookings page", () => {
  it("loads and displays upcoming meetings for the entered name", async () => {
    const pending = deferred<Awaited<ReturnType<typeof sdk.listGuestBookings>>>();
    vi.mocked(sdk.listGuestBookings).mockReturnValue(pending.promise as never);
    const user = userEvent.setup();

    renderAt("/my-bookings");
    expect(screen.getByText("Введите имя, чтобы увидеть предстоящие встречи.")).toBeInTheDocument();

    await user.type(screen.getByLabelText(/^Имя/), "Анна");
    await user.click(screen.getByRole("button", { name: "Найти встречи" }));

    expect(sdk.listGuestBookings).toHaveBeenCalledWith({
      query: { guestName: "Анна" },
    });
    expect(screen.getByText("Загрузка встреч...")).toBeInTheDocument();

    pending.resolve(
      resolveSuccess({
        items: [
          booking(),
          booking({
            bookingId: "01a29a17-d739-78df-8c91-103c25e09e70",
            eventTypeTitle: "Разбор",
            guestName: "Борис",
            start: "2026-12-23T10:00",
            end: "2026-12-23T11:00",
          }),
        ],
      }) as never,
    );

    expect(await screen.findByText("Знакомство")).toBeInTheDocument();
    expect(screen.getByText("Разбор")).toBeInTheDocument();
    expect(screen.getByText("Гость: Анна")).toBeInTheDocument();
    expect(screen.getByText("Гость: Борис")).toBeInTheDocument();
    expect(screen.getAllByText(/Начало:/)).toHaveLength(2);
  });

  it("shows an empty state when the guest has no upcoming meetings", async () => {
    vi.mocked(sdk.listGuestBookings).mockResolvedValue(resolveSuccess({ items: [] }) as never);
    const user = userEvent.setup();
    renderAt("/my-bookings");

    await user.type(screen.getByLabelText(/^Имя/), "Неизвестный");
    await user.click(screen.getByRole("button", { name: "Найти встречи" }));

    expect(await screen.findByText("Предстоящих встреч не найдено.")).toBeInTheDocument();
  });

  it("shows an error state", async () => {
    vi.mocked(sdk.listGuestBookings).mockResolvedValue(
      resolveFailure({ code: "VALIDATION_ERROR", message: "Некорректное имя" }, 422) as never,
    );
    const user = userEvent.setup();
    renderAt("/my-bookings");

    await user.type(screen.getByLabelText(/^Имя/), "Анна");
    await user.click(screen.getByRole("button", { name: "Найти встречи" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Некорректное имя");
  });
});
