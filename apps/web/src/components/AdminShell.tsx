import { Anchor, Box, Container, Group, Stack, Text } from "@mantine/core";
import type { ReactNode } from "react";
import { Link } from "react-router";

interface AdminShellProps {
  children: ReactNode;
}

export function AdminShell({ children }: AdminShellProps) {
  return (
    <>
      <Box
        component="header"
        py="md"
        style={{ borderBottom: "1px solid var(--mantine-color-gray-3)" }}
      >
        <Container size="md">
          <Group justify="space-between">
            <Text fw={600}>Владелец календаря</Text>
            <Group gap="md">
              <Anchor component={Link} to="/admin">
                Типы событий
              </Anchor>
              <Anchor component={Link} to="/admin/bookings">
                Предстоящие встречи
              </Anchor>
            </Group>
          </Group>
        </Container>
      </Box>
      <Container component="main" size="md" py="xl">
        <Stack gap="xl">{children}</Stack>
      </Container>
    </>
  );
}
