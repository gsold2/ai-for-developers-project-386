export function formatDate(date: string): string {
  const [year, month, day] = date.split("-");
  if (!year || !month || !day) {
    return date;
  }
  return `${day}.${month}.${year}`;
}

export function formatTime(value: string): string {
  const match = /T(\d{2}:\d{2})$/.exec(value);
  return match?.[1] ?? value;
}

export function formatDateTime(value: string): string {
  const [datePart, timePart] = value.split("T");
  if (!datePart || !timePart) {
    return value;
  }
  return `${formatDate(datePart)}, ${timePart}`;
}

export function formatDuration(minutes: number): string {
  return `${minutes} мин`;
}
