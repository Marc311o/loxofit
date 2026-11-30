import { useCallback } from "react";

import { useLanguage } from "@/i18n";

/** Whole minutes between two ISO timestamps (at least 1). */
export function minutesBetween(startIso: string, endIso: string): number {
  return Math.max(1, Math.round((Date.parse(endIso) - Date.parse(startIso)) / 60_000));
}

/** "Thu, 26 Nov" in the UI language. */
export function useFormatDay() {
  const language = useLanguage();
  return useCallback(
    (iso: string) =>
      new Date(iso).toLocaleDateString(language, {
        weekday: "short",
        day: "numeric",
        month: "short",
      }),
    [language],
  );
}
