import { healthCheck } from "@call-calendar/sdk";
import { Alert, Badge, Card, Container, Group, Loader, Stack, Text, Title } from "@mantine/core";
import { useEffect, useState } from "react";

type ApiState = { kind: "loading" } | { kind: "ok"; status: string } | { kind: "error" };

export function App() {
  const [apiState, setApiState] = useState<ApiState>({ kind: "loading" });

  useEffect(() => {
    let active = true;

    async function checkApi() {
      try {
        const { data } = await healthCheck({ throwOnError: true });
        if (!active) {
          return;
        }
        if (data.status === "ok") {
          setApiState({ kind: "ok", status: data.status });
        } else {
          setApiState({ kind: "error" });
        }
      } catch {
        if (active) {
          setApiState({ kind: "error" });
        }
      }
    }

    void checkApi();

    return () => {
      active = false;
    };
  }, []);

  return (
    <Container size="sm" py="xl">
      <Stack gap="lg">
        <Title order={1}>Календарь звонков</Title>

        <Card withBorder shadow="sm" radius="md" padding="lg">
          <Stack gap="sm">
            <Text fw={600}>Статус сервиса</Text>

            {apiState.kind === "loading" && (
              <Group gap="xs">
                <Loader size="sm" />
                <Text>Проверяем доступность API…</Text>
              </Group>
            )}

            {apiState.kind === "ok" && (
              <Badge color="green" size="lg" data-testid="api-status">
                API доступен: {apiState.status}
              </Badge>
            )}

            {apiState.kind === "error" && (
              <Alert color="red" title="API недоступен" role="alert" data-testid="api-error">
                Не удалось получить статус API. Убедитесь, что сервер запущен, и попробуйте обновить
                страницу.
              </Alert>
            )}
          </Stack>
        </Card>
      </Stack>
    </Container>
  );
}
