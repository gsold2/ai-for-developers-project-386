import { listEventTypes } from "@call-calendar/sdk";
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
import { Link } from "react-router";
import { formatDuration } from "../lib/format";
import { useLoad } from "../lib/loading";

const loadEventTypes = () => listEventTypes();

export function BookingPage() {
  const { state } = useLoad(loadEventTypes, "Не удалось загрузить типы событий");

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

        {state.status === "ready" && state.data.items.length === 0 ? (
          <Text c="dimmed">Типы событий пока не созданы.</Text>
        ) : null}

        {state.status === "ready" && state.data.items.length > 0 ? (
          <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
            {state.data.items.map((eventType) => (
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
