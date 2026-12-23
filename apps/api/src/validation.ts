const WHITE_SPACE_EDGES = /^\p{White_Space}+|\p{White_Space}+$/gu;
const EVENT_TYPE_ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function trimWhiteSpace(value: string): string {
  return value.replace(WHITE_SPACE_EDGES, "");
}

export function codePointLength(value: string): number {
  return Array.from(value).length;
}

function trimAndLimitCodePoints(
  value: string,
  minLength: number,
  maxLength: number,
): string | null {
  const trimmed = trimWhiteSpace(value);
  const length = codePointLength(trimmed);
  return length >= minLength && length <= maxLength ? trimmed : null;
}

export function isValidEventTypeId(value: string): boolean {
  return value.length >= 1 && value.length <= 64 && EVENT_TYPE_ID_PATTERN.test(value);
}

export function normalizeGuestName(value: string): string | null {
  return trimAndLimitCodePoints(value.normalize("NFC"), 1, 100);
}

export function normalizeTitle(value: string): string | null {
  return trimAndLimitCodePoints(value, 1, 100);
}

export function normalizeDescription(value: string | null | undefined): string | null {
  if (value === undefined || value === null) {
    return "";
  }
  return trimAndLimitCodePoints(value, 0, 1000);
}

export function isValidDurationMinutes(value: number): boolean {
  return Number.isInteger(value) && value > 0 && value <= 540 && value % 15 === 0;
}
