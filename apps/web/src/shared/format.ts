import type { Difficulty } from '@thw/content-schema';

export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
};

/** The interface is in English for now, so numbers and dates are too. */
const LOCALE = 'en-GB';

/** `digits` is a maximum. In columns, `align` keeps the zeros at the end. */
export function formatNumber(value: number, digits = 0, align = false): string {
  return value.toLocaleString(LOCALE, {
    minimumFractionDigits: align ? digits : 0,
    maximumFractionDigits: digits,
  });
}

/** Rounds down, so 94.97% is never shown as the 95% that would have passed. */
export function formatAccuracy(percent: number, align = false): string {
  return `${formatNumber(Math.floor(percent * 10) / 10, 1, align)}%`;
}

export function formatDuration(ms: number): string {
  const seconds = Math.round(ms / 1_000);
  const minutes = Math.floor(seconds / 60);
  return minutes === 0 ? `${seconds} s` : `${minutes} min ${seconds % 60} s`;
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(LOCALE, { day: 'numeric', month: 'long' });
}

const DAY_MS = 86_400_000;

/** "today", "tomorrow", "in 3 days" or a date. Calendar days, in local time. */
export function formatDue(iso: string, now: Date): string {
  const startOf = (date: Date) =>
    new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const days = Math.round((startOf(new Date(iso)) - startOf(now)) / DAY_MS);
  if (days <= 0) return 'today';
  if (days === 1) return 'tomorrow';
  return days <= 14 ? `in ${days} days` : `on ${formatDate(iso)}`;
}

/** "tag-names-like-this" as people write them. */
export function formatTopic(tag: string): string {
  const words = tag.replaceAll('-', ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Names for keys that would be invisible or unclear in a table. */
export function keyName(ch: string): string {
  if (ch === ' ') return 'space';
  if (ch === '\n') return 'enter';
  return ch;
}
