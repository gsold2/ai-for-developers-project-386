import * as sdk from "@call-calendar/sdk";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { renderAt } from "../test/renderApp";
import { booking, deferred, makeDays, resolveFailure, resolveSuccess } from "../test/mocks";

describe("booking calendar page", () => {
  it("shows all 14 days, hides slots until a day is chosen, and shows slots for the chosen day", async () => {
    const pending = deferred<Awaited<ReturnType<typeof sdk.getEventTypeSlots>>>();
    vi.mocked(sdk.getEventTypeSlots).mockReturnValue(pending.promise as never);

    renderAt("/booking/intro-call");
    expect(screen.getByText("Загрузка расписания...")).toBeInTheDocument();

    pending.resolve(resolveSuccess({ days: makeDays() }) as never);

    const firstDay = await screen.findByRole("button", { name: /2026-12-22/ });
    const secondDay = screen.getByRole("button", { name: /2026-12-23/ });
    expect(firstDay).toBeEnabled();
    expect(secondDay).toBeDisabled();
    expect(
      screen
        .getAllByRole("button")
        .filter((button) => /202\d-\d{2}-\d{2}/.test(button.textContent ?? "")),
    ).toHaveLength(14);
    expect(screen.queryByRole("button", { name: "09:00–09:30" })).not.toBeInTheDocument();

    await userEvent.setup().click(firstDay);

    expect(screen.getByRole("button", { name: "09:00–09:30" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "09:30–10:00" })).toBeInTheDocument();
    expect(screen.queryByLabelText(/^Имя/)).not.toBeInTheDocument();

    await userEvent.setup().click(screen.getByRole("button", { name: "09:00–09:30" }));
    expect(screen.getByLabelText(/^Имя/)).toBeInTheDocument();
  });

  it("shows an empty state when there are no slots in the whole window", async () => {
    vi.mocked(sdk.getEventTypeSlots).mockResolvedValue(
      resolveSuccess({ days: makeDays(false) }) as never,
    );
    renderAt("/booking/intro-call");

    expect(await screen.findByText("В окне записи нет свободных слотов.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /2026-12-22/ })).toBeDisabled();
  });

  it("shows an error state for a missing event type and generic API errors", async () => {
    vi.mocked(sdk.getEventTypeSlots).mockResolvedValue(
      resolveFailure({ code: "NOT_FOUND", message: "Event type not found" }, 404) as never,
    );
    const first = renderAt("/booking/missing");
    expect(await screen.findByRole("alert")).toHaveTextContent("Тип события не найден");
    first.unmount();

    vi.mocked(sdk.getEventTypeSlots).mockResolvedValue(
      resolveFailure({ code: "INTERNAL_ERROR", message: "Ошибка сервера" }, 500) as never,
    );
    renderAt("/booking/intro-call");
    expect(await screen.findByRole("alert")).toHaveTextContent("Ошибка сервера");
  });

  it("submits a booking through the SDK, disables repeated submission, and navigates to confirmation", async () => {
    vi.mocked(sdk.getEventTypeSlots).mockResolvedValue(
      resolveSuccess({ days: makeDays() }) as never,
    );
    const created = booking();
    const pending = deferred<Awaited<ReturnType<typeof sdk.createBooking>>>();
    vi.mocked(sdk.createBooking).mockReturnValue(pending.promise as never);
    const user = userEvent.setup();

    renderAt("/booking/intro-call");

    await user.click(await screen.findByRole("button", { name: /2026-12-22/ }));
    await user.click(screen.getByRole("button", { name: "09:00–09:30" }));
    await user.type(screen.getByLabelText(/^Имя/), "Анна");
    const submit = screen.getByRole("button", { name: "Забронировать" });
    await user.click(submit);

    expect(sdk.createBooking).toHaveBeenCalledTimes(1);
    expect(sdk.createBooking).toHaveBeenCalledWith({
      body: {
        eventTypeId: "intro-call",
        guestName: "Анна",
        start: "2026-12-22T09:00",
      },
    });
    expect(submit).toBeDisabled();
    await user.click(submit);
    expect(sdk.createBooking).toHaveBeenCalledTimes(1);

    pending.resolve(resolveSuccess(created) as never);

    expect(
      await screen.findByRole("heading", { level: 1, name: "Подтверждение бронирования" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Знакомство/)).toBeInTheDocument();
    expect(screen.getByText(/Анна/)).toBeInTheDocument();
    expect(screen.getByText("22.12.2026, 09:00")).toBeInTheDocument();
    expect(screen.getByText("22.12.2026, 09:30")).toBeInTheDocument();
  });

  it("shows a conflict message, reloads slots, preserves the selected day, and clears the unavailable slot", async () => {
    const initialDays = makeDays();
    const reloadedDays = makeDays();
    const firstDay = initialDays[0];
    if (!firstDay) {
      throw new Error("Expected a first day");
    }
    firstDay.slots = [
      { start: "2026-12-22T09:00", end: "2026-12-22T09:30" },
      { start: "2026-12-22T09:30", end: "2026-12-22T10:00" },
    ];
    const reloadedFirstDay = reloadedDays[0];
    if (!reloadedFirstDay) {
      throw new Error("Expected a reloaded first day");
    }
    reloadedFirstDay.slots = [{ start: "2026-12-22T09:30", end: "2026-12-22T10:00" }];

    vi.mocked(sdk.getEventTypeSlots)
      .mockResolvedValueOnce(resolveSuccess({ days: initialDays }) as never)
      .mockResolvedValueOnce(resolveSuccess({ days: reloadedDays }) as never);
    vi.mocked(sdk.createBooking).mockResolvedValue(
      resolveFailure(
        { code: "CONFLICT", message: "The selected time is already booked" },
        409,
      ) as never,
    );
    const user = userEvent.setup();

    renderAt("/booking/intro-call");
    await user.click(await screen.findByRole("button", { name: /2026-12-22/ }));
    await user.click(screen.getByRole("button", { name: "09:00–09:30" }));
    await user.type(screen.getByLabelText(/^Имя/), "Анна");
    await user.click(screen.getByRole("button", { name: "Забронировать" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Это время уже занято. Выберите другое время.",
    );
    await waitFor(() => {
      expect(sdk.getEventTypeSlots).toHaveBeenCalledTimes(2);
    });
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "09:00–09:30" })).not.toBeInTheDocument();
    });
    expect(screen.getByRole("button", { name: "09:30–10:00" })).toBeInTheDocument();
    expect(screen.queryByLabelText(/^Имя/)).not.toBeInTheDocument();
  });

  it("shows the shared not-found message when reloading slots after a conflict returns 404", async () => {
    vi.mocked(sdk.getEventTypeSlots)
      .mockResolvedValueOnce(resolveSuccess({ days: makeDays() }) as never)
      .mockResolvedValueOnce(
        resolveFailure({ code: "NOT_FOUND", message: "Event type not found" }, 404) as never,
      );
    vi.mocked(sdk.createBooking).mockResolvedValue(
      resolveFailure(
        { code: "CONFLICT", message: "The selected time is already booked" },
        409,
      ) as never,
    );
    const user = userEvent.setup();

    renderAt("/booking/intro-call");
    await user.click(await screen.findByRole("button", { name: /2026-12-22/ }));
    await user.click(screen.getByRole("button", { name: "09:00–09:30" }));
    await user.type(screen.getByLabelText(/^Имя/), "Анна");
    await user.click(screen.getByRole("button", { name: "Забронировать" }));

    await waitFor(() => {
      expect(sdk.getEventTypeSlots).toHaveBeenCalledTimes(2);
    });
    expect(await screen.findByRole("alert")).toHaveTextContent("Тип события не найден");
  });

  it("shows a message without booking details when confirmation is opened directly", () => {
    renderAt("/booking/intro-call/confirmation");

    expect(screen.getByText("Данные о бронировании недоступны.")).toBeInTheDocument();
    expect(screen.queryByText(/Гость:/)).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "В каталог" })).toHaveAttribute("href", "/booking");
    expect(screen.getByRole("link", { name: "Мои встречи" })).toHaveAttribute(
      "href",
      "/my-bookings",
    );
  });

  it("shows booking details when confirmation state is present", () => {
    renderAt("/booking/intro-call/confirmation", { booking: booking() });

    expect(screen.getByText("Тип события: Знакомство")).toBeInTheDocument();
    expect(screen.getByText("Гость: Анна")).toBeInTheDocument();
    expect(screen.getByText("22.12.2026, 09:00")).toBeInTheDocument();
    expect(screen.getByText("22.12.2026, 09:30")).toBeInTheDocument();
  });
});
