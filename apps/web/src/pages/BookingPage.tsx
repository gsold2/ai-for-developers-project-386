import { listEventTypes, type EventType } from "@call-calendar/sdk";
import {
  Alert,
  Anchor,
  Button,
  Card,
  Container,
  SimpleGrid,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { extractApiError } from "../lib/api";
import { formatDuration } from "../lib/format";

type CatalogState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; items: EventType[] };

export function BookingPage() {
  const [state, setState] = useState<CatalogState>({ status: "loading" });

  useEffect(() => {
    let active = true;

    async function load() {
      const result = await listEventTypes();
      if (!active) {
        return;
      }
      if (result.error || !result.data) {
        setState({
          status: "error",
          message: extractApiError(result.error, "Не удалось загрузить типы событий"),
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
    <Container component="main" size="md" py="xl">
      <Stack gap="lg">
        <Title order={1}>Запись на встречу</Title>

        {state.status === "loading" ? <Text>Загрузка каталога...</Text> : null}

        {state.status === "error" ? (
          <Alert color="red" role="alert">
            {state.message}
          </Alert>
        ) : null}

        {state.status === "ready" && state.items.length === 0 ? (
          <Text c="dimmed">Типы событий пока не созданы.</Text>
        ) : null}

        {state.status === "ready" && state.items.length > 0 ? (
          <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
            {state.items.map((eventType) => (
              <Card key={eventType.id} withBorder radius="md" padding="lg">
                <Stack gap="sm">
                  <Title order={2} size="h3">
                    <Anchor component={Link} to={`/booking/${eventType.id}`}>
                      {eventType.title}
                    </Anchor>
                  </Title>
                  {eventType.description !== "" ? (
                    <Text c="dimmed">{eventType.description}</Text>
                  ) : null}
                  <Text size="sm">{formatDuration(eventType.durationMinutes)}</Text>
                  <Button component={Link} to={`/booking/${eventType.id}`}>
                    Выбрать время
                  </Button>
                </Stack>
              </Card>
            ))}
          </SimpleGrid>
        ) : null}
      </Stack>
    </Container>
  );
}
