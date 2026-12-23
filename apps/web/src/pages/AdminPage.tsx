import { createEventType, listEventTypes } from "@call-calendar/sdk";
import { Alert, Button, Card, Stack, Text, TextInput, Textarea, Title } from "@mantine/core";
import { useState, type FormEvent } from "react";
import { AdminShell } from "../components/AdminShell";
import { extractApiError, isConflictError } from "../lib/api";
import { formatDuration } from "../lib/format";
import { useLoad } from "../lib/loading";

const loadEventTypes = () => listEventTypes();

export function AdminPage() {
  const { state: catalog, setState: setCatalog } = useLoad(
    loadEventTypes,
    "Не удалось загрузить типы событий",
  );
  const [id, setId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [durationMinutes, setDurationMinutes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) {
      return;
    }
    setSubmitting(true);
    setFormError(null);
    setSuccessMessage(null);

    try {
      const result = await createEventType({
        body: {
          id,
          title,
          description: description === "" ? undefined : description,
          durationMinutes: Number(durationMinutes),
        },
      });

      if (result.data) {
        const created = result.data;
        setCatalog((current) =>
          current.status === "ready"
            ? { status: "ready", data: { items: [...current.data.items, created] } }
            : { status: "ready", data: { items: [created] } },
        );
        setId("");
        setTitle("");
        setDescription("");
        setDurationMinutes("");
        setSuccessMessage("Тип события создан");
        return;
      }

      if (isConflictError(result)) {
        setFormError(
          extractApiError(result.error, "Тип события с таким идентификатором уже существует"),
        );
        return;
      }

      setFormError(extractApiError(result.error, "Не удалось создать тип события"));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AdminShell>
      <Title order={1}>Типы событий</Title>

      <Card withBorder radius="md" padding="lg">
        <form onSubmit={(event) => void handleSubmit(event)}>
          <Stack gap="sm">
            <Title order={2} size="h3">
              Новый тип события
            </Title>
            <TextInput
              label="Идентификатор"
              value={id}
              onChange={(event) => setId(event.currentTarget.value)}
              required
            />
            <TextInput
              label="Название"
              value={title}
              onChange={(event) => setTitle(event.currentTarget.value)}
              required
            />
            <Textarea
              label="Описание"
              value={description}
              onChange={(event) => setDescription(event.currentTarget.value)}
            />
            <TextInput
              label="Длительность (минут)"
              type="number"
              value={durationMinutes}
              onChange={(event) => setDurationMinutes(event.currentTarget.value)}
              required
            />
            {formError ? (
              <Alert color="red" role="alert">
                {formError}
              </Alert>
            ) : null}
            {successMessage ? <Alert color="green">{successMessage}</Alert> : null}
            <Button type="submit" loading={submitting} disabled={submitting}>
              Создать
            </Button>
          </Stack>
        </form>
      </Card>

      <Stack gap="md">
        <Title order={2} size="h3">
          Созданные типы
        </Title>

        {catalog.status === "loading" ? <Text>Загрузка типов событий...</Text> : null}

        {catalog.status === "error" ? (
          <Alert color="red" role="alert">
            {catalog.message}
          </Alert>
        ) : null}

        {catalog.status === "ready" && catalog.data.items.length === 0 ? (
          <Text c="dimmed">Типы событий пока не созданы.</Text>
        ) : null}

        {catalog.status === "ready" && catalog.data.items.length > 0 ? (
          <Stack gap="sm">
            {catalog.data.items.map((eventType) => (
              <Card key={eventType.id} withBorder radius="md" padding="md">
                <Stack gap="xs">
                  <Title order={3} size="h4">
                    {eventType.title}
                  </Title>
                  <Text size="sm">Идентификатор: {eventType.id}</Text>
                  {eventType.description !== "" ? (
                    <Text size="sm">{eventType.description}</Text>
                  ) : null}
                  <Text size="sm">{formatDuration(eventType.durationMinutes)}</Text>
                </Stack>
              </Card>
            ))}
          </Stack>
        ) : null}
      </Stack>
    </AdminShell>
  );
}
