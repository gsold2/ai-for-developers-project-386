import { createBooking, getEventTypeSlots, type Slot } from "@call-calendar/sdk";
import {
  Alert,
  Box,
  Button,
  Card,
  Container,
  Group,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
  Title,
} from "@mantine/core";
import { useCallback, useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router";
import { extractApiError, isConflictError } from "../lib/api";
import { formatTime } from "../lib/format";
import { useLoad } from "../lib/loading";

export function BookingCalendarPage() {
  const { eventTypeId = "" } = useParams();
  const navigate = useNavigate();
  const loadSlots = useCallback(
    () => getEventTypeSlots({ path: { id: eventTypeId } }),
    [eventTypeId],
  );
  const { state: schedule, reload } = useLoad(
    loadSlots,
    "Не удалось загрузить расписание",
    "Тип события не найден",
  );
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<Slot | null>(null);
  const [guestName, setGuestName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [conflictMessage, setConflictMessage] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  async function reloadSlots() {
    const data = await reload();
    if (!data) {
      return;
    }
    const nextDays = data.days;
    setSelectedDate((current) =>
      current !== null && nextDays.some((day) => day.date === current) ? current : null,
    );
  }

  const days = schedule.status === "ready" ? schedule.data.days : [];
  const hasAnySlots = days.some((day) => day.slots.length > 0);
  const selectedDay = days.find((day) => day.date === selectedDate) ?? null;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || !selectedSlot) {
      return;
    }
    setSubmitting(true);
    setSubmitError(null);
    setConflictMessage(null);

    try {
      const result = await createBooking({
        body: {
          eventTypeId,
          guestName,
          start: selectedSlot.start,
        },
      });

      if (result.data) {
        void navigate(`/booking/${eventTypeId}/confirmation`, {
          state: { booking: result.data },
        });
        return;
      }

      if (isConflictError(result)) {
        setConflictMessage("Это время уже занято. Выберите другое время.");
        setSelectedSlot(null);
        await reloadSlots();
        return;
      }

      setSubmitError(extractApiError(result.error, "Не удалось создать бронирование"));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Container component="main" size="md" py="xl">
      <Stack gap="lg">
        <Title order={1}>Выбор времени</Title>

        {schedule.status === "loading" ? <Text>Загрузка расписания...</Text> : null}

        {schedule.status === "error" ? (
          <Alert color="red" role="alert">
            {schedule.message}
          </Alert>
        ) : null}

        {schedule.status === "ready" ? (
          <>
            {!hasAnySlots ? <Alert color="blue">В окне записи нет свободных слотов.</Alert> : null}

            <SimpleGrid cols={{ base: 2, sm: 4, md: 7 }} spacing="xs">
              {days.map((day) => {
                const disabled = day.slots.length === 0;
                return (
                  <Button
                    key={day.date}
                    variant={selectedDate === day.date ? "filled" : "outline"}
                    disabled={disabled}
                    onClick={() => {
                      setSelectedDate(day.date);
                      setSelectedSlot(null);
                      setConflictMessage(null);
                      setSubmitError(null);
                    }}
                    h="auto"
                    py="xs"
                  >
                    <Stack gap={0} align="center">
                      <time dateTime={day.date}>{day.date}</time>
                      <Text size="xs" c={disabled ? "dimmed" : undefined}>
                        {disabled ? "нет слотов" : `${day.slots.length} слотов`}
                      </Text>
                    </Stack>
                  </Button>
                );
              })}
            </SimpleGrid>

            {selectedDay && selectedDay.slots.length > 0 ? (
              <Card withBorder radius="md" padding="lg">
                <Stack gap="sm">
                  <Title order={2} size="h4">
                    Свободное время на {selectedDay.date}
                  </Title>
                  <Group gap="xs">
                    {selectedDay.slots.map((slot) => (
                      <Button
                        key={slot.start}
                        variant={selectedSlot?.start === slot.start ? "filled" : "light"}
                        aria-pressed={selectedSlot?.start === slot.start}
                        onClick={() => {
                          setSelectedSlot(slot);
                          setConflictMessage(null);
                          setSubmitError(null);
                        }}
                      >
                        {formatTime(slot.start)}–{formatTime(slot.end)}
                      </Button>
                    ))}
                  </Group>
                </Stack>
              </Card>
            ) : null}

            {conflictMessage ? (
              <Alert color="red" role="alert">
                {conflictMessage}
              </Alert>
            ) : null}

            {selectedSlot ? (
              <Box component="form" onSubmit={(event) => void handleSubmit(event)}>
                <Stack gap="sm">
                  <Title order={2} size="h4">
                    Данные гостя
                  </Title>
                  <Text size="sm">
                    Выбрано: {selectedSlot.start}–{formatTime(selectedSlot.end)}
                  </Text>
                  <TextInput
                    label="Имя"
                    value={guestName}
                    onChange={(event) => setGuestName(event.currentTarget.value)}
                    required
                  />
                  {submitError ? (
                    <Alert color="red" role="alert">
                      {submitError}
                    </Alert>
                  ) : null}
                  <Button type="submit" loading={submitting} disabled={submitting}>
                    Забронировать
                  </Button>
                </Stack>
              </Box>
            ) : null}
          </>
        ) : null}
      </Stack>
    </Container>
  );
}
