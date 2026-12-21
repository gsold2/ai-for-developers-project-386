import * as sdk from "@call-calendar/sdk";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderAt } from "../test/renderApp";
import { booking, deferred, eventType, resolveFailure, resolveSuccess } from "../test/mocks";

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

describe("admin page", () => {
  it("shows the fixed owner header, created event types, and a link to upcoming bookings", async () => {
    vi.mocked(sdk.listEventTypes).mockResolvedValue(
      resolveSuccess({ items: [eventType()] }) as never,
    );

    renderAt("/admin");

    expect(screen.getByText("Владелец календаря")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Предстоящие встречи" })).toHaveAttribute(
      "href",
      "/admin/bookings",
    );
    expect(await screen.findByText("Знакомство")).toBeInTheDocument();
    expect(screen.getByText("Идентификатор: intro-call")).toBeInTheDocument();
    expect(screen.getByText("30 мин")).toBeInTheDocument();
  });

  it("creates an event type through the SDK and shows it in the admin list", async () => {
    vi.mocked(sdk.listEventTypes).mockResolvedValue(resolveSuccess({ items: [] }) as never);
    const created = eventType({
      id: "deep-dive",
      title: "Глубокий разбор",
      description: "Длинная встреча",
      durationMinutes: 90,
    });
    vi.mocked(sdk.createEventType).mockResolvedValue(resolveSuccess(created) as never);
    const user = userEvent.setup();

    renderAt("/admin");
    expect(await screen.findByText("Типы событий пока не созданы.")).toBeInTheDocument();

    await user.type(screen.getByLabelText(/^Идентификатор/), "deep-dive");
    await user.type(screen.getByLabelText(/^Название/), "Глубокий разбор");
    await user.type(screen.getByLabelText(/^Описание/), "Длинная встреча");
    await user.type(screen.getByLabelText(/^Длительность/), "90");
    await user.click(screen.getByRole("button", { name: "Создать" }));

    expect(sdk.createEventType).toHaveBeenCalledWith({
      body: {
        id: "deep-dive",
        title: "Глубокий разбор",
        description: "Длинная встреча",
        durationMinutes: 90,
      },
    });
    expect(await screen.findByText("Тип события создан")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 3, name: "Глубокий разбор" })).toBeInTheDocument();
    expect(screen.getByText("Идентификатор: deep-dive")).toBeInTheDocument();
    expect(screen.getByLabelText(/^Идентификатор/)).toHaveValue("");
  });

  it("shows a duplicate id error", async () => {
    vi.mocked(sdk.listEventTypes).mockResolvedValue(resolveSuccess({ items: [] }) as never);
    vi.mocked(sdk.createEventType).mockResolvedValue(
      resolveFailure(
        { code: "CONFLICT", message: 'Event type with id "intro-call" already exists' },
        409,
      ) as never,
    );
    const user = userEvent.setup();

    renderAt("/admin");
    await screen.findByText("Типы событий пока не созданы.");
    await user.type(screen.getByLabelText(/^Идентификатор/), "intro-call");
    await user.type(screen.getByLabelText(/^Название/), "Знакомство");
    await user.type(screen.getByLabelText(/^Длительность/), "30");
    await user.click(screen.getByRole("button", { name: "Создать" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("already exists");
  });

  it("shows loading and API error states for the event type list", async () => {
    const pending = deferred<Awaited<ReturnType<typeof sdk.listEventTypes>>>();
    vi.mocked(sdk.listEventTypes).mockReturnValue(pending.promise as never);
    const first = renderAt("/admin");
    expect(screen.getByText("Загрузка типов событий...")).toBeInTheDocument();
    first.unmount();

    vi.mocked(sdk.listEventTypes).mockResolvedValue(
      resolveFailure({ code: "INTERNAL_ERROR", message: "Каталог недоступен" }, 500) as never,
    );
    renderAt("/admin");
    expect(await screen.findByRole("alert")).toHaveTextContent("Каталог недоступен");
  });
});

describe("admin bookings page", () => {
  it("shows meetings of all types with loading and empty states", async () => {
    vi.mocked(sdk.listOwnerBookings).mockResolvedValue(resolveSuccess({ items: [] }) as never);
    const first = renderAt("/admin/bookings");
    expect(screen.getByText("Владелец календаря")).toBeInTheDocument();
    expect(await screen.findByText("Предстоящих встреч нет.")).toBeInTheDocument();
    first.unmount();

    const pending = deferred<Awaited<ReturnType<typeof sdk.listOwnerBookings>>>();
    vi.mocked(sdk.listOwnerBookings).mockReturnValue(pending.promise as never);
    renderAt("/admin/bookings");
    expect(screen.getByText("Загрузка встреч...")).toBeInTheDocument();

    pending.resolve(
      resolveSuccess({
        items: [
          booking(),
          booking({
            bookingId: "01a29a17-d739-78df-8c91-103c25e09e70",
            eventTypeId: "deep-dive",
            eventTypeTitle: "Разбор",
            guestName: "Борис",
          }),
        ],
      }) as never,
    );

    expect(await screen.findByText("Знакомство")).toBeInTheDocument();
    expect(screen.getByText("Разбор")).toBeInTheDocument();
    expect(screen.getByText("Гость: Борис")).toBeInTheDocument();
  });

  it("shows an API error state", async () => {
    vi.mocked(sdk.listOwnerBookings).mockResolvedValue(
      resolveFailure({ code: "INTERNAL_ERROR", message: "Список недоступен" }, 500) as never,
    );
    renderAt("/admin/bookings");

    expect(await screen.findByRole("alert")).toHaveTextContent("Список недоступен");
  });

  it("navigates from the admin page to upcoming bookings", async () => {
    vi.mocked(sdk.listEventTypes).mockResolvedValue(resolveSuccess({ items: [] }) as never);
    vi.mocked(sdk.listOwnerBookings).mockResolvedValue(
      resolveSuccess({ items: [booking()] }) as never,
    );
    const user = userEvent.setup();

    renderAt("/admin");
    await user.click(await screen.findByRole("link", { name: "Предстоящие встречи" }));

    expect(
      await screen.findByRole("heading", { level: 1, name: "Предстоящие встречи" }),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(sdk.listOwnerBookings).toHaveBeenCalledTimes(1);
    });
    expect(await screen.findByText("Знакомство")).toBeInTheDocument();
  });
});
