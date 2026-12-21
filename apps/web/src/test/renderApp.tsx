import { MantineProvider } from "@mantine/core";
import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { App } from "../App";

export function renderAt(path: string, state?: unknown) {
  return render(
    <MantineProvider>
      <MemoryRouter initialEntries={[{ pathname: path, state }]}>
        <App />
      </MemoryRouter>
    </MantineProvider>,
  );
}
