import { Card, Stack, Text, Title } from "@mantine/core";
import type { Booking } from "@call-calendar/sdk";
import { formatDateTime } from "../lib/format";

interface MeetingsListProps {
  items: Booking[];
}

export function MeetingsList({ items }: MeetingsListProps) {
  return (
    <Stack gap="md">
      {items.map((booking) => (
        <Card key={booking.bookingId} withBorder radius="md" padding="md">
          <Stack gap="xs">
            <Title order={3} size="h4">
              {booking.eventTypeTitle}
            </Title>
            <Text size="sm">Гость: {booking.guestName}</Text>
            <Text size="sm">
              Начало: <time dateTime={booking.start}>{formatDateTime(booking.start)}</time>
            </Text>
            <Text size="sm">
              Окончание: <time dateTime={booking.end}>{formatDateTime(booking.end)}</time>
            </Text>
          </Stack>
        </Card>
      ))}
    </Stack>
  );
}
