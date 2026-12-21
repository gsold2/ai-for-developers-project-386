const WHITE_SPACE_EDGES = /^\p{White_Space}+|\p{White_Space}+$/gu;
const EVENT_TYPE_ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function trimWhiteSpace(value: string): string {
  return value.replace(WHITE_SPACE_EDGES, "");
}

export function codePointLength(value: string): number {
  return Array.from(value).length;
}

export function isValidEventTypeId(value: string): boolean {
  return value.length >= 1 && value.length <= 64 && EVENT_TYPE_ID_PATTERN.test(value);
}

export function normalizeGuestName(value: string): string | null {
  const normalized = trimWhiteSpace(value.normalize("NFC"));
  const length = codePointLength(normalized);
  return length >= 1 && length <= 100 ? normalized : null;
}

export interface NormalizedTitle {
  value: string;
}

export function normalizeTitle(value: string): NormalizedTitle | null {
  const trimmed = trimWhiteSpace(value);
  const length = codePointLength(trimmed);
  return length >= 1 && length <= 100 ? { value: trimmed } : null;
}

export function normalizeDescription(value: string | null | undefined): string | null {
  if (value === undefined || value === null) {
    return "";
  }
  const trimmed = trimWhiteSpace(value);
  return codePointLength(trimmed) <= 1000 ? trimmed : null;
}

export function isValidDurationMinutes(value: number): boolean {
  return Number.isInteger(value) && value > 0 && value <= 540 && value % 15 === 0;
}
