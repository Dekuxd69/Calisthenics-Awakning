// Training reminders: which moments to remind at and what to say. Pure, no React Native imports.
import { dayFocus, type DayFocus } from './goals';

export interface ReminderSlot {
  at: Date;
  title: string;
  body: string;
}

const LINES: Record<DayFocus, { title: string; body: string }> = {
  push: { title: 'Push day is waiting', body: 'Push-ups, pikes and dips. About 20 minutes and your streak stays alive.' },
  pull: { title: 'Pull day is waiting', body: 'Rows and hangs today. Keep the streak going.' },
  legs: { title: 'Legs & core today', body: 'Squats, lunges and a hollow hold. You know the drill.' },
  rest: { title: 'Recovery day', body: 'A short walk and a stretch still counts. Tick one quest to keep your streak.' },
};

/**
 * The next `count` reminder moments, one per day at hour:minute local time. Today is skipped when the
 * time has passed or the day's quests are already done, so nobody gets nagged after training.
 */
export function upcomingReminders(opts: {
  now: Date;
  hour: number;
  minute: number;
  doneToday: boolean;
  schedule: DayFocus[];
  count?: number;
}): ReminderSlot[] {
  const count = opts.count ?? 7;
  const out: ReminderSlot[] = [];
  for (let d = 0; out.length < count && d < count + 1; d++) {
    const at = new Date(opts.now.getFullYear(), opts.now.getMonth(), opts.now.getDate() + d, opts.hour, opts.minute, 0, 0);
    if (d === 0 && (opts.doneToday || at.getTime() <= opts.now.getTime())) continue;
    const line = LINES[dayFocus(at, opts.schedule)];
    out.push({ at, ...line });
  }
  return out;
}

export function formatClock(hour: number, minute: number): string {
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12}:${String(minute).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`;
}
