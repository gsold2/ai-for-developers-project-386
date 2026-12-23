import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";

const centerOutwardDayIndices = [6, 7, 5, 8, 4, 9, 3, 10, 2, 11, 1, 12, 0, 13];

function formatDate(date: string): string {
  const [year, month, day] = date.split("-");
  if (!year || !month || !day) {
    throw new Error(`Unexpected date value: ${date}`);
  }
  return `${day}.${month}.${year}`;
}

function formatDateTime(date: string, time: string): string {
  return `${formatDate(date)}, ${time}`;
}

async function selectAvailableDay(page: Page): Promise<{ button: Locator; date: string }> {
  const dayButtons = page.getByRole("button").filter({ has: page.locator("time[datetime]") });
  await expect(dayButtons).toHaveCount(14);

  let selectedIndex = -1;
  for (const index of centerOutwardDayIndices) {
    const candidate = dayButtons.nth(index);
    const text = (await candidate.textContent()) ?? "";
    if ((await candidate.isEnabled()) && /\d+ слотов/.test(text)) {
      selectedIndex = index;
      break;
    }
  }

  if (selectedIndex === -1) {
    throw new Error("No available day found in the booking window");
  }

  const button = dayButtons.nth(selectedIndex);
  const date = await button.locator("time[datetime]").getAttribute("datetime");
  if (!date) {
    throw new Error("Selected day has no dateTime attribute");
  }
  await button.click();
  return { button, date };
}

async function expectMeetingTimes(
  page: Page,
  start: { date: string; time: string },
  end: { date: string; time: string },
): Promise<void> {
  const startDateTime = `${start.date}T${start.time}`;
  const endDateTime = `${end.date}T${end.time}`;
  const startText = formatDateTime(start.date, start.time);
  const endText = formatDateTime(end.date, end.time);

  await expect(page.getByText(`Начало: ${startText}`, { exact: true })).toBeVisible();
  await expect(page.locator(`time[datetime="${startDateTime}"]`)).toHaveText(startText);
  await expect(page.getByText(`Окончание: ${endText}`, { exact: true })).toBeVisible();
  await expect(page.locator(`time[datetime="${endDateTime}"]`)).toHaveText(endText);
}

test("гость бронирует встречу и видит её в списке владельца", async ({ page, context }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Записаться" }).click();
  await expect(page).toHaveURL(/\/booking$/);

  await expect(page.getByRole("heading", { name: "Знакомство", level: 2 })).toBeVisible();
  await expect(page.getByText("Короткая вводная встреча", { exact: true })).toBeVisible();
  await expect(page.getByText("30 мин", { exact: true })).toBeVisible();

  await page.getByRole("link", { name: "Выбрать время" }).click();
  await expect(page).toHaveURL(/\/booking\/intro-call$/);
  await expect(page.getByRole("heading", { name: "Выбор времени", level: 1 })).toBeVisible();

  const { date } = await selectAvailableDay(page);
  await expect(page.getByRole("heading", { name: `Свободное время на ${date}` })).toBeVisible();

  const slotButtons = page.getByRole("button", { name: /^\d{2}:\d{2}–\d{2}:\d{2}$/ });
  await expect(slotButtons.first()).toBeVisible();
  const slotText = ((await slotButtons.first().textContent()) ?? "").trim();
  const slotMatch = /^(\d{2}:\d{2})–(\d{2}:\d{2})$/.exec(slotText);
  const startTime = slotMatch?.[1];
  const endTime = slotMatch?.[2];
  if (!startTime || !endTime) {
    throw new Error(`Unexpected slot text: ${slotText}`);
  }

  await slotButtons.first().click();
  await expect(page.getByRole("heading", { name: "Данные гостя" })).toBeVisible();
  await expect(
    page.getByText(`Выбрано: ${date}T${startTime}–${endTime}`, { exact: true }),
  ).toBeVisible();

  await page.getByLabel("Имя").fill("Анна");
  await page.getByRole("button", { name: "Забронировать" }).click();
  await expect(page).toHaveURL(/\/booking\/intro-call\/confirmation$/);

  await expect(
    page.getByRole("heading", { name: "Подтверждение бронирования", level: 1 }),
  ).toBeVisible();
  await expect(page.getByText("Бронирование подтверждено.", { exact: true })).toBeVisible();
  await expect(page.getByText("Тип события: Знакомство", { exact: true })).toBeVisible();
  await expect(page.getByText("Гость: Анна", { exact: true })).toBeVisible();
  await expectMeetingTimes(page, { date, time: startTime }, { date, time: endTime });

  const ownerPage = await context.newPage();
  await ownerPage.goto("/admin/bookings");
  await expect(ownerPage.getByText("Владелец календаря", { exact: true })).toBeVisible();
  await expect(
    ownerPage.getByRole("heading", { name: "Предстоящие встречи", level: 1 }),
  ).toBeVisible();
  await expect(ownerPage.getByRole("heading", { name: "Знакомство", level: 3 })).toHaveCount(1);
  await expect(ownerPage.getByText("Гость: Анна", { exact: true })).toHaveCount(1);
  await expectMeetingTimes(ownerPage, { date, time: startTime }, { date, time: endTime });
});
