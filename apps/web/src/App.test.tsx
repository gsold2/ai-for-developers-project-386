import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { App } from "./App";

function renderAt(path: string) {
  return render(
    <MantineProvider>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </MantineProvider>,
  );
}

describe("App routes", () => {
  it("renders the home page with a description and booking links", () => {
    renderAt("/");

    expect(
      screen.getByRole("heading", { level: 1, name: "Календарь звонков" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Сервис записи на встречи без регистрации/)).toBeInTheDocument();

    const ctaLinks = screen.getAllByRole("link", { name: "Записаться" });
    expect(ctaLinks.length).toBeGreaterThan(0);
    for (const link of ctaLinks) {
      expect(link).toHaveAttribute("href", "/booking");
    }
  });

  it("navigates to the booking placeholder from the home page", async () => {
    const user = userEvent.setup();
    renderAt("/");

    const ctaLink = screen.getAllByRole("link", { name: "Записаться" })[0];
    if (!ctaLink) {
      throw new Error("Expected a booking call-to-action link");
    }

    await user.click(ctaLink);

    expect(
      screen.getByRole("heading", { level: 1, name: "Запись на встречу" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/находится в разработке/)).toBeInTheDocument();
  });

  it("redirects unknown routes to the home page", () => {
    renderAt("/unknown");

    expect(
      screen.getByRole("heading", { level: 1, name: "Календарь звонков" }),
    ).toBeInTheDocument();
  });
});
