import { listGuestBookings, type Booking } from "@call-calendar/sdk";
import { Alert, Button, Container, Stack, Text, TextInput, Title } from "@mantine/core";
import { useState, type FormEvent } from "react";
import { MeetingsList } from "../components/MeetingsList";
import { extractApiError } from "../lib/api";

type BookingsState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; items: Booking[] };

export function MyBookingsPage() {
  const [guestName, setGuestName] = useState("");
  const [state, setState] = useState<BookingsState>({ status: "idle" });

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (guestName.trim() === "") {
      setState({ status: "error", message: "Введите имя" });
      return;
    }
    setState({ status: "loading" });
    const result = await listGuestBookings({ query: { guestName } });
    if (result.error || !result.data) {
      setState({
        status: "error",
        message: extractApiError(result.error, "Не удалось загрузить встречи"),
      });
      return;
    }
    setState({ status: "ready", items: result.data.items });
  }

  return (
    <Container component="main" size="md" py="xl">
      <Stack gap="lg">
        <Title order={1}>Мои встречи</Title>

        <form onSubmit={(event) => void handleSubmit(event)}>
          <Stack gap="sm">
            <TextInput
              label="Имя"
              value={guestName}
              onChange={(event) => setGuestName(event.currentTarget.value)}
              required
            />
            <Button type="submit" loading={state.status === "loading"}>
              Найти встречи
            </Button>
          </Stack>
        </form>

        {state.status === "idle" ? (
          <Text c="dimmed">Введите имя, чтобы увидеть предстоящие встречи.</Text>
        ) : null}

        {state.status === "loading" ? <Text>Загрузка встреч...</Text> : null}

        {state.status === "error" ? (
          <Alert color="red" role="alert">
            {state.message}
          </Alert>
        ) : null}

        {state.status === "ready" && state.items.length === 0 ? (
          <Text c="dimmed">Предстоящих встреч не найдено.</Text>
        ) : null}

        {state.status === "ready" && state.items.length > 0 ? (
          <MeetingsList items={state.items} />
        ) : null}
      </Stack>
    </Container>
  );
}
