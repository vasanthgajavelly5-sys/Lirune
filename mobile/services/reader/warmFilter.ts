/**
 * Lirune Reader Mobile — Warm / Blue-Light Filter Pure Logic & Scheduling
 */

import type { ReaderSettings } from '@/models/Book';

export const DEFAULT_WARM_INTENSITY = 35;
export const DEFAULT_WARM_START_MINUTES = 21 * 60; // 21:00
export const DEFAULT_WARM_END_MINUTES = 6 * 60; // 06:00
export const MAX_WARM_OVERLAY_OPACITY = 0.42;

export function clampWarmIntensity(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_WARM_INTENSITY;
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function clampClockMinutes(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  const rounded = Math.round(value);
  return ((rounded % 1440) + 1440) % 1440;
}

export function shiftClockMinutes(currentMinutes: number, deltaMinutes: number): number {
  return clampClockMinutes(currentMinutes + deltaMinutes, currentMinutes);
}

export function formatClockMinutes(minutes: number): string {
  const norm = clampClockMinutes(minutes, 0);
  const hh = Math.floor(norm / 60);
  const mm = norm % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

/**
 * Evaluates whether `nowMinutes` (0..1439) lies inside [startMinutes, endMinutes),
 * cleanly handling overnight midnight wrap such as 21:00 -> 06:00.
 */
export function isWithinWarmSchedule(
  nowMinutes: number,
  startMinutes: number,
  endMinutes: number
): boolean {
  const now = clampClockMinutes(nowMinutes, 0);
  const start = clampClockMinutes(startMinutes, DEFAULT_WARM_START_MINUTES);
  const end = clampClockMinutes(endMinutes, DEFAULT_WARM_END_MINUTES);
  if (start === end) return true;
  if (start < end) {
    return now >= start && now < end;
  }
  // Midnight wrap (e.g. 21:00 .. 06:00)
  return now >= start || now < end;
}

export function isWarmFilterActive(
  settings: Partial<ReaderSettings> | null | undefined,
  nowDate: Date = new Date()
): boolean {
  if (!settings) return false;
  if (settings.warmFilterEnabled) return true;
  if (!settings.warmFilterScheduleEnabled) return false;
  const nowMins = nowDate.getHours() * 60 + nowDate.getMinutes();
  const start = clampClockMinutes(settings.warmFilterStartMinutes, DEFAULT_WARM_START_MINUTES);
  const end = clampClockMinutes(settings.warmFilterEndMinutes, DEFAULT_WARM_END_MINUTES);
  return isWithinWarmSchedule(nowMins, start, end);
}

export function computeWarmOverlayAlpha(
  settings: Partial<ReaderSettings> | null | undefined,
  nowDate: Date = new Date()
): number {
  if (!isWarmFilterActive(settings, nowDate)) return 0;
  const intensity = clampWarmIntensity(settings?.warmFilterIntensity);
  if (intensity <= 0) return 0;
  return Math.round((intensity / 100) * MAX_WARM_OVERLAY_OPACITY * 1000) / 1000;
}
