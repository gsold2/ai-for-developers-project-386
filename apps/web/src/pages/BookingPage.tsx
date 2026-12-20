import { Container, Stack, Text, Title } from "@mantine/core";

export function BookingPage() {
  return (
    <Container component="main" size="sm" py="xl">
      <Stack gap="xs">
        <Title order={1}>Запись на встречу</Title>
        <Text c="dimmed">Раздел находится в разработке.</Text>
      </Stack>
    </Container>
  );
}
