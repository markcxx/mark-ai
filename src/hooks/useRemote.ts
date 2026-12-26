import { useCallback, useEffect, useState } from "react";
import { api, errorText } from "@/lib/api";

export function useRemote<T>(path: string) {
  const [data, setData] = useState<T>();
  const [version, bump] = useState(0);
  const [error, fail] = useState("");
  const [loading, setLoading] = useState(true);
  const reload = useCallback(() => bump((n) => n + 1), []);
  useEffect(() => {
    const request = new AbortController();
    setLoading(true);
    fail("");
    api<T>(path, "GET", undefined, request.signal)
      .then((value) => {
        if (!request.signal.aborted) setData(value);
      })
      .catch((e) => {
        if (!request.signal.aborted) fail(errorText(e));
      })
      .finally(() => {
        if (!request.signal.aborted) setLoading(false);
      });
    return () => request.abort();
  }, [version, path]);
  return { data, error, reload, loading, setData };
}
