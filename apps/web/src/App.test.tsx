import * as sdk from "@call-calendar/sdk";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderAt } from "./test/renderApp";
import { resolveSuccess } from "./test/mocks";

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

describe("App routes", () => {
  it("renders the home page with booking, my bookings, and admin links", () => {
    renderAt("/");

    expect(
      screen.getByRole("heading", { level: 1, name: "Календарь звонков" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Сервис записи на встречи без регистрации/)).toBeInTheDocument();

    const bookingLinks = screen.getAllByRole("link", { name: "Записаться" });
    expect(bookingLinks.length).toBeGreaterThan(0);
    for (const link of bookingLinks) {
      expect(link).toHaveAttribute("href", "/booking");
    }
    expect(screen.getByRole("link", { name: "Мои встречи" })).toHaveAttribute(
      "href",
      "/my-bookings",
    );
    expect(screen.getByRole("link", { name: "Админка" })).toHaveAttribute("href", "/admin");
  });

  it("navigates to the admin page from the home page", async () => {
    const user = userEvent.setup();
    vi.mocked(sdk.listEventTypes).mockResolvedValue(resolveSuccess({ items: [] }) as never);
    renderAt("/");

    await user.click(screen.getByRole("link", { name: "Админка" }));

    expect(await screen.findByText("Владелец календаря")).toBeInTheDocument();
    expect(
      await screen.findByRole("heading", { level: 1, name: "Типы событий" }),
    ).toBeInTheDocument();
  });

  it("navigates to my bookings from the home page", async () => {
    const user = userEvent.setup();
    renderAt("/");

    await user.click(screen.getByRole("link", { name: "Мои встречи" }));

    expect(
      await screen.findByRole("heading", { level: 1, name: "Мои встречи" }),
    ).toBeInTheDocument();
  });

  it("redirects unknown routes to the home page", async () => {
    renderAt("/unknown");

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { level: 1, name: "Календарь звонков" }),
      ).toBeInTheDocument();
    });
  });
});
