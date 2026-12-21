export interface ApiResultLike<T> {
  data?: T;
  error?: unknown;
  response?: Response;
}

export function extractApiError(error: unknown, fallback: string): string {
  if (typeof error === "string" && error.trim() !== "") {
    return error;
  }
  if (error && typeof error === "object") {
    const record = error as Record<string, unknown>;
    if (typeof record.message === "string" && record.message.trim() !== "") {
      return record.message;
    }
  }
  return fallback;
}

export function isConflictError(result: ApiResultLike<unknown>): boolean {
  if (result.response?.status === 409) {
    return true;
  }
  const error = result.error;
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "CONFLICT"
  );
}

export function isNotFoundError(result: ApiResultLike<unknown>): boolean {
  if (result.response?.status === 404) {
    return true;
  }
  const error = result.error;
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "NOT_FOUND"
  );
}
