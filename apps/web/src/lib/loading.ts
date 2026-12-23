import { useCallback, useEffect, useState, type Dispatch, type SetStateAction } from "react";
import { type ApiResultLike, extractApiError, isNotFoundError } from "./api";

export type LoadState<T> =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; data: T };

export function getLoadErrorMessage(
  result: ApiResultLike<unknown>,
  fallbackMessage: string,
  notFoundMessage?: string,
): string {
  if (notFoundMessage !== undefined && isNotFoundError(result)) {
    return notFoundMessage;
  }
  return extractApiError(result.error, fallbackMessage);
}

export function useLoad<T>(
  loader: () => Promise<ApiResultLike<T>>,
  fallbackMessage: string,
  notFoundMessage?: string,
): {
  state: LoadState<T>;
  setState: Dispatch<SetStateAction<LoadState<T>>>;
  reload: () => Promise<T | null>;
} {
  const [state, setState] = useState<LoadState<T>>({ status: "loading" });

  const applyResult = useCallback(
    (result: ApiResultLike<T>): T | null => {
      if (result.error || !result.data) {
        setState({
          status: "error",
          message: getLoadErrorMessage(result, fallbackMessage, notFoundMessage),
        });
        return null;
      }
      setState({ status: "ready", data: result.data });
      return result.data;
    },
    [fallbackMessage, notFoundMessage],
  );

  useEffect(() => {
    let active = true;

    async function load() {
      const result = await loader();
      if (!active) {
        return;
      }
      applyResult(result);
    }

    void load();
    return () => {
      active = false;
    };
  }, [applyResult, loader]);

  const reload = useCallback(async () => {
    const result = await loader();
    return applyResult(result);
  }, [applyResult, loader]);

  return { state, setState, reload };
}
