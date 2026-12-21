import {
  Box,
  Button,
  Card,
  Container,
  Group,
  SimpleGrid,
  Stack,
  Text,
  ThemeIcon,
  Title,
} from "@mantine/core";
import { Link } from "react-router";

const steps = [
  {
    title: "Выберите тип встречи",
    description: "Посмотрите доступные типы встреч и выберите подходящий.",
  },
  {
    title: "Выберите свободное время",
    description: "Посмотрите свободные интервалы и выберите удобное время.",
  },
  {
    title: "Подтвердите бронирование",
    description: "Укажите имя и подтвердите бронирование — регистрация не нужна.",
  },
];

export function HomePage() {
  return (
    <>
      <Box component="main">
        <Container size="md" py="xl">
          <Stack gap="xl">
            <Stack gap="md">
              <Title order={1}>Календарь звонков</Title>
              <Text size="lg" c="dimmed">
                Сервис записи на встречи без регистрации: выберите тип встречи, свободное время и
                подтвердите бронирование.
              </Text>
              <Group>
                <Button component={Link} to="/booking" size="lg">
                  Записаться
                </Button>
                <Button component={Link} to="/my-bookings" variant="light" size="lg">
                  Мои встречи
                </Button>
                <Button component={Link} to="/admin" variant="subtle" size="lg">
                  Админка
                </Button>
              </Group>
            </Stack>

            <Stack gap="md">
              <Title order={2}>Как это работает</Title>
              <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="md">
                {steps.map((step, index) => (
                  <Card key={step.title} withBorder radius="md" padding="lg">
                    <Stack gap="xs">
                      <ThemeIcon variant="light" size="lg" radius="xl">
                        {index + 1}
                      </ThemeIcon>
                      <Text fw={600}>{step.title}</Text>
                      <Text c="dimmed">{step.description}</Text>
                    </Stack>
                  </Card>
                ))}
              </SimpleGrid>
            </Stack>

            <Card withBorder radius="md" padding="lg">
              <Stack align="flex-start" gap="sm">
                <Title order={2} size="h3">
                  Готовы записаться?
                </Title>
                <Button component={Link} to="/booking">
                  Записаться
                </Button>
              </Stack>
            </Card>
          </Stack>
        </Container>
      </Box>

      <Box component="footer" py="md">
        <Container size="md">
          <Text size="sm" c="dimmed" ta="center">
            Календарь звонков
          </Text>
        </Container>
      </Box>
    </>
  );
}
