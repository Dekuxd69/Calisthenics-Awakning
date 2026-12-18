// Progress views: weight trend, training calendar and totals. Pure, no React Native imports.
import { addDays, parseDateKey } from './goals';
import type { WorkoutLog } from './workouts';

export interface WeightPoint {
  date: string;
  kg: number;
}

/** Weigh-ins sorted oldest first. */
export function weightSeries(weights: Record<string, number>): WeightPoint[] {
  return Object.entries(weights)
    .filter(([d, kg]) => /^\d{4}-\d{2}-\d{2}$/.test(d) && typeof kg === 'number' && Number.isFinite(kg) && kg > 0)
    .map(([date, kg]) => ({ date, kg }))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/** Change from the first to the last weigh-in in kg, one decimal. 0 with fewer than 2 points. */
export function weightChange(series: WeightPoint[]): number {
  if (series.length < 2) return 0;
  return Math.round((series[series.length - 1].kg - series[0].kg) * 10) / 10;
}

export interface CalendarDay {
  date: string;
  /** 0 nothing, 1 some quests, 2 trained, 3 every quest done. */
  level: 0 | 1 | 2 | 3;
  future: boolean;
  today: boolean;
  frozen: boolean;
}

export interface CalendarInput {
  today: string;
  /** Today's quests: done count and total. */
  todayDone: number;
  todayTotal: number;
  history: Record<string, { done: number; total: number }>;
  workouts: WorkoutLog[];
  frozen: string[];
}

/** Weeks of days (Monday first), oldest week first, ending with the week that holds today. */
export function calendarWeeks(input: CalendarInput, weeks: number): CalendarDay[][] {
  const trained = new Set(input.workouts.map((w) => w.date));
  const frozen = new Set(input.frozen);
  const t = parseDateKey(input.today);
  const mondayOffset = (t.getDay() + 6) % 7;
  const lastMonday = addDays(input.today, -mondayOffset);
  const out: CalendarDay[][] = [];
  for (let w = weeks - 1; w >= 0; w--) {
    const monday = addDays(lastMonday, -7 * w);
    const row: CalendarDay[] = [];
    for (let d = 0; d < 7; d++) {
      const date = addDays(monday, d);
      const isToday = date === input.today;
      const h = isToday ? { done: input.todayDone, total: input.todayTotal } : input.history[date];
      let level: CalendarDay['level'] = 0;
      if (h && h.done > 0) level = 1;
      if (trained.has(date)) level = 2;
      if (h && h.total > 0 && h.done >= h.total) level = 3;
      row.push({ date, level, future: date > input.today, today: isToday, frozen: frozen.has(date) });
    }
    out.push(row);
  }
  return out;
}

export interface Totals {
  workouts: number;
  minutes: number;
  sets: number;
  /** Workouts in the 7 days ending today. */
  thisWeek: number;
  /** Most workouts in any Monday-to-Sunday week. */
  bestWeek: number;
}

export function workoutTotals(workouts: WorkoutLog[], today: string): Totals {
  const weekAgo = addDays(today, -6);
  const perWeek: Record<string, number> = {};
  let minutes = 0;
  let sets = 0;
  let thisWeek = 0;
  for (const w of workouts) {
    minutes += w.seconds / 60;
    sets += w.sets;
    if (w.date >= weekAgo && w.date <= today) thisWeek++;
    const d = parseDateKey(w.date);
    const monday = addDays(w.date, -((d.getDay() + 6) % 7));
    perWeek[monday] = (perWeek[monday] ?? 0) + 1;
  }
  return { workouts: workouts.length, minutes: Math.round(minutes), sets, thisWeek, bestWeek: Math.max(0, ...Object.values(perWeek)) };
}

export interface ChartGeometry {
  line: string;
  area: string;
  points: { x: number; y: number; date: string; kg: number }[];
  min: number;
  max: number;
}

/** SVG path data for a weight line chart in a width × height box. */
export function chartGeometry(series: WeightPoint[], width: number, height: number, pad = 8): ChartGeometry {
  if (series.length === 0) return { line: '', area: '', points: [], min: 0, max: 0 };
  const kgs = series.map((p) => p.kg);
  let min = Math.min(...kgs);
  let max = Math.max(...kgs);
  if (max - min < 2) {
    // Keep small changes from looking like cliffs.
    const mid = (max + min) / 2;
    min = mid - 1;
    max = mid + 1;
  }
  const t0 = parseDateKey(series[0].date).getTime();
  const t1 = parseDateKey(series[series.length - 1].date).getTime();
  const span = Math.max(1, t1 - t0);
  const points = series.map((p) => {
    const x = series.length === 1 ? width / 2 : pad + ((parseDateKey(p.date).getTime() - t0) / span) * (width - pad * 2);
    const y = pad + (1 - (p.kg - min) / (max - min)) * (height - pad * 2);
    return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, date: p.date, kg: p.kg };
  });
  const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x} ${p.y}`).join(' ');
  const last = points[points.length - 1];
  const area = `${line} L${last.x} ${height} L${points[0].x} ${height} Z`;
  return { line, area, points, min, max };
}

export interface Insights {
  /** Days with at least one quest in the last 28, as a percent. */
  consistency: number;
  /** Weekday trained on most, Sunday = 0, or null with no workouts. */
  favouriteDay: number | null;
  /** Average share of planned sets finished, as a percent. */
  completion: number;
  /** Sets in the last 7 days compared with the 7 before. */
  setsThisWeek: number;
  setsLastWeek: number;
}

export function insights(input: { today: string; todayDone: number; history: Record<string, { done: number; total: number }>; workouts: WorkoutLog[] }): Insights {
  let active = input.todayDone > 0 ? 1 : 0;
  for (let i = 1; i < 28; i++) if ((input.history[addDays(input.today, -i)]?.done ?? 0) > 0) active++;
  const byDay = [0, 0, 0, 0, 0, 0, 0];
  let ratio = 0;
  let setsThisWeek = 0;
  let setsLastWeek = 0;
  const weekAgo = addDays(input.today, -6);
  const twoWeeksAgo = addDays(input.today, -13);
  for (const w of input.workouts) {
    byDay[parseDateKey(w.date).getDay()]++;
    ratio += w.totalSets > 0 ? Math.min(1, w.sets / w.totalSets) : 0;
    if (w.date >= weekAgo && w.date <= input.today) setsThisWeek += w.sets;
    else if (w.date >= twoWeeksAgo && w.date < weekAgo) setsLastWeek += w.sets;
  }
  const most = Math.max(...byDay);
  return {
    consistency: Math.round((active / 28) * 100),
    favouriteDay: most > 0 ? byDay.indexOf(most) : null,
    completion: input.workouts.length ? Math.round((ratio / input.workouts.length) * 100) : 0,
    setsThisWeek,
    setsLastWeek,
  };
}
