import { listOwnerBookings } from "@call-calendar/sdk";
import { Alert, Stack, Text, Title } from "@mantine/core";
import { AdminShell } from "../components/AdminShell";
import { MeetingsList } from "../components/MeetingsList";
import { useLoad } from "../lib/loading";

const loadOwnerBookings = () => listOwnerBookings();

export function AdminBookingsPage() {
  const { state } = useLoad(loadOwnerBookings, "Не удалось загрузить встречи");

  return (
    <AdminShell>
      <Title order={1}>Предстоящие встречи</Title>

      {state.status === "loading" ? <Text>Загрузка встреч...</Text> : null}

      {state.status === "error" ? (
        <Alert color="red" role="alert">
          {state.message}
        </Alert>
      ) : null}

      {state.status === "ready" && state.data.items.length === 0 ? (
        <Text c="dimmed">Предстоящих встреч нет.</Text>
      ) : null}

      {state.status === "ready" && state.data.items.length > 0 ? (
        <Stack gap="md">
          <MeetingsList items={state.data.items} />
        </Stack>
      ) : null}
    </AdminShell>
  );
}
