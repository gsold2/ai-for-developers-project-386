import type { Booking } from "@call-calendar/sdk";
import { Button, Container, Group, Stack, Text, Title } from "@mantine/core";
import { Link, useLocation } from "react-router";
import { formatDateTime } from "../lib/format";

function getBookingFromState(state: unknown): Booking | null {
  if (!state || typeof state !== "object" || !("booking" in state)) {
    return null;
  }
  const booking = (state as { booking?: unknown }).booking;
  if (
    !booking ||
    typeof booking !== "object" ||
    !("bookingId" in booking) ||
    !("eventTypeTitle" in booking) ||
    !("guestName" in booking) ||
    !("start" in booking) ||
    !("end" in booking)
  ) {
    return null;
  }
  const record = booking as Record<string, unknown>;
  if (
    typeof record.bookingId !== "string" ||
    typeof record.eventTypeTitle !== "string" ||
    typeof record.guestName !== "string" ||
    typeof record.start !== "string" ||
    typeof record.end !== "string"
  ) {
    return null;
  }
  return booking as Booking;
}

export function ConfirmationPage() {
  const location = useLocation();
  const booking = getBookingFromState(location.state);

  return (
    <Container component="main" size="sm" py="xl">
      <Stack gap="lg">
        <Title order={1}>Подтверждение бронирования</Title>

        {booking ? (
          <>
            <Text>Бронирование подтверждено.</Text>
            <Stack gap="xs">
              <Text>Тип события: {booking.eventTypeTitle}</Text>
              <Text>Гость: {booking.guestName}</Text>
              <Text>
                Начало: <time dateTime={booking.start}>{formatDateTime(booking.start)}</time>
              </Text>
              <Text>
                Окончание: <time dateTime={booking.end}>{formatDateTime(booking.end)}</time>
              </Text>
            </Stack>
          </>
        ) : (
          <Text>Данные о бронировании недоступны.</Text>
        )}

        <Group>
          <Button component={Link} to="/booking">
            В каталог
          </Button>
          <Button component={Link} to="/my-bookings" variant="light">
            Мои встречи
          </Button>
        </Group>
      </Stack>
    </Container>
  );
}
