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

/** "1:05" for a rest, "1:02:05" for a long workout. */
export function formatClock(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = String(seconds % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

/**
 * A typed load -> the API's decimal string, or null when it isn't one.
 * Accepts both "62,5" and "62.5" - Polish keyboards type a comma.
 */
export function parseWeight(input: string): string | null {
  const normalized = input.trim().replace(",", ".");
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(normalized)) return null;
  return normalized;
}

/** The API's "62.50" -> "62,5" / "62.5" in the UI language. */
export function useFormatWeight() {
  const language = useLanguage();
  return useCallback(
    (weight: string) => Number(weight).toLocaleString(language, { maximumFractionDigits: 2 }),
    [language],
  );
}

/** A workout running longer than this was left open - nobody trains for six hours. */
export const STALE_AFTER_HOURS = 6;

export function isStale(startedIso: string, now: number): boolean {
  return now - Date.parse(startedIso) > STALE_AFTER_HOURS * 3_600_000;
}
