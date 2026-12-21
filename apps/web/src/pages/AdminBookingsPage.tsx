import { listOwnerBookings, type Booking } from "@call-calendar/sdk";
import { Alert, Stack, Text, Title } from "@mantine/core";
import { useEffect, useState } from "react";
import { AdminShell } from "../components/AdminShell";
import { MeetingsList } from "../components/MeetingsList";
import { extractApiError } from "../lib/api";

type BookingsState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; items: Booking[] };

export function AdminBookingsPage() {
  const [state, setState] = useState<BookingsState>({ status: "loading" });

  useEffect(() => {
    let active = true;

    async function load() {
      const result = await listOwnerBookings();
      if (!active) {
        return;
      }
      if (result.error || !result.data) {
        setState({
          status: "error",
          message: extractApiError(result.error, "Не удалось загрузить встречи"),
        });
        return;
      }
      setState({ status: "ready", items: result.data.items });
    }

    void load();
    return () => {
      active = false;
    };
  }, []);

  return (
    <AdminShell>
      <Title order={1}>Предстоящие встречи</Title>

      {state.status === "loading" ? <Text>Загрузка встреч...</Text> : null}

      {state.status === "error" ? (
        <Alert color="red" role="alert">
          {state.message}
        </Alert>
      ) : null}

      {state.status === "ready" && state.items.length === 0 ? (
        <Text c="dimmed">Предстоящих встреч нет.</Text>
      ) : null}

      {state.status === "ready" && state.items.length > 0 ? (
        <Stack gap="md">
          <MeetingsList items={state.items} />
        </Stack>
      ) : null}
    </AdminShell>
  );
}
