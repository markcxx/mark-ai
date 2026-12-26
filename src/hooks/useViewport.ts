import { useSyncExternalStore } from "react";

export function useMatch(query: string) {
  const media = window.matchMedia(query);
  return useSyncExternalStore(
    (notify) => {
      media.addEventListener("change", notify);
      return () => media.removeEventListener("change", notify);
    },
    () => media.matches,
  );
}
export const useMobile = () => useMatch("(max-width: 767px)");
export const useOverlay = () => useMatch("(max-width: 1040px)");
