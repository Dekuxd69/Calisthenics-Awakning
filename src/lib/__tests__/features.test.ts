/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reducer, initialState, streak, sanitize, weekStrip, type AppState } from '../state';
import { generateGoals, addDays, dayFocus, cleanSchedule, DEFAULT_SCHEDULE, parseDateKey } from '../goals';
import { buildWorkout, totalSets, workoutSteps, estimateMinutes, workoutSummary, levelBump } from '../workouts';
import { parseWeight, formatWeight, displayWeight, parseHeight, formatHeight } from '../units';
import { weightSeries, weightChange, calendarWeeks, workoutTotals } from '../progress';
import { exportBackup, parseBackup } from '../backup';
import { FREEZE_MAX } from '../pro';
import type { Profile } from '../profile';

const profile: Profile = { name: 'A', sex: 'male', age: 25, heightCm: 178, weightKg: 75, goal: 'maintain', activity: 'moderate', diet: 'nonveg' };
const today = '2026-11-26';
const now = Date.UTC(2026, 10, 26, 12);

function withProfile(): AppState {
  return reducer(initialState(today), { type: 'setProfile', profile, today });
}

test('workouts scale with level and build a step list', () => {
  assert.equal(levelBump(1), 0);
  assert.equal(levelBump(5), 2);
  assert.equal(levelBump(99), 10);
  for (const focus of ['push', 'pull', 'legs', 'rest'] as const) {
    const w = buildWorkout(focus, 1);
    assert.ok(w.exercises.length > 0);
    const steps = workoutSteps(w, 60);
    const work = steps.filter((s) => s.kind === 'set');
    assert.equal(work.length, totalSets(w));
    // No rest after the very last set.
    assert.equal(steps[steps.length - 1].kind, 'set');
    assert.ok(estimateMinutes(w, 60) > 0);
    assert.ok(workoutSummary(w).length > 0);
  }
  const easy = buildWorkout('push', 1).exercises[0].reps;
  const hard = buildWorkout('push', 9).exercises[0].reps;
  assert.ok(hard > easy);
});

test('training schedule picks the day focus', () => {
  // 2026-11-26 is a Thursday (4).
  assert.equal(parseDateKey(today).getDay(), 4);
  assert.equal(dayFocus(parseDateKey(today)), DEFAULT_SCHEDULE[4]);
  const allRest = cleanSchedule(['rest', 'rest', 'rest', 'rest', 'rest', 'rest', 'rest']);
  assert.equal(dayFocus(parseDateKey(today), allRest), 'rest');
  assert.deepEqual(cleanSchedule('junk'), DEFAULT_SCHEDULE);
  assert.deepEqual(cleanSchedule(['push', 'nope']), DEFAULT_SCHEDULE);
  const goals = generateGoals({ date: parseDateKey(today), profile, level: 1, progress: {}, custom: [], schedule: allRest });
  const train = goals.find((g) => g.kind === 'train');
  assert.equal(train?.title, 'Recovery flow');
});

test('units convert both ways', () => {
  assert.equal(displayWeight(75, 'imperial'), 165.3);
  assert.equal(formatWeight(75, 'metric'), '75 kg');
  assert.equal(parseWeight('165.3', 'imperial'), 75);
  assert.ok(Number.isNaN(parseWeight('abc', 'metric')));
  assert.ok(Number.isNaN(parseWeight('', 'metric')));
  assert.equal(parseWeight('72,5', 'metric'), 72.5);
  assert.equal(formatHeight(178, 'imperial'), '5′10″');
  assert.equal(parseHeight('70', 'imperial'), 178);
});

test('weigh-ins: profile seeds the log, newest drives the profile', () => {
  let s = withProfile();
  assert.deepEqual(s.weights, { [today]: 75 });
  s = reducer(s, { type: 'logWeight', date: addDays(today, 1), kg: 74.26 });
  assert.equal(s.weights[addDays(today, 1)], 74.3);
  assert.equal(s.profile?.weightKg, 74.3);
  // An older entry doesn't change the current weight.
  s = reducer(s, { type: 'logWeight', date: addDays(today, -5), kg: 77 });
  assert.equal(s.profile?.weightKg, 74.3);
  // Nonsense is ignored.
  assert.equal(reducer(s, { type: 'logWeight', date: today, kg: 5 }), s);
  assert.equal(reducer(s, { type: 'logWeight', date: 'soon', kg: 70 }), s);
  s = reducer(s, { type: 'removeWeight', date: addDays(today, -5) });
  const series = weightSeries(s.weights);
  assert.deepEqual(series.map((p) => p.date), [today, addDays(today, 1)]);
  assert.equal(weightChange(series), -0.7);
});

test('a workout logs and ticks the training quest when half done', () => {
  const s0 = withProfile();
  const goals = generateGoals({ date: parseDateKey(today), profile, level: 1, progress: {}, custom: [] });
  const train = goals.find((g) => g.kind === 'train')!;
  const base = { date: today, focus: 'push' as const, totalSets: 13, seconds: 900, at: now };
  const little = reducer(s0, { type: 'completeWorkout', log: { ...base, sets: 3 }, goals, today, now });
  assert.equal(little.workouts.length, 1);
  assert.ok(!(train.id in little.day.done));
  const most = reducer(s0, { type: 'completeWorkout', log: { ...base, sets: 10 }, goals, today, now });
  assert.ok(train.id in most.day.done);
  assert.equal(most.xp, train.xp);
  assert.ok('workout-1' in most.badges);
  const totals = workoutTotals(most.workouts, today);
  assert.equal(totals.workouts, 1);
  assert.equal(totals.minutes, 15);
  assert.equal(totals.thisWeek, 1);
});

test('Pro gates accents and schedule; losing Pro puts them back', () => {
  let s = withProfile();
  s = reducer(s, { type: 'setSettings', settings: { accent: 'violet', units: 'imperial', restSeconds: 999 } });
  assert.equal(s.settings.accent, 'lime');
  assert.equal(s.settings.units, 'imperial');
  assert.equal(s.settings.restSeconds, 300);
  s = reducer(s, { type: 'setPro', active: true, plan: 'yearly', today, now });
  assert.equal(s.freeze.stock, FREEZE_MAX);
  s = reducer(s, { type: 'setSettings', settings: { accent: 'violet', schedule: ['push', 'push', 'push', 'push', 'push', 'push', 'rest'] } });
  assert.equal(s.settings.accent, 'violet');
  assert.equal(s.settings.schedule[0], 'push');
  s = reducer(s, { type: 'setPro', active: false, plan: null, today, now });
  assert.equal(s.settings.accent, 'lime');
  assert.deepEqual(s.settings.schedule, DEFAULT_SCHEDULE);
  assert.equal(s.freeze.stock, 0);
});

test('streak freezes cover a missed day for Pro only', () => {
  const goals = generateGoals({ date: parseDateKey(today), profile, level: 1, progress: {}, custom: [] });
  const play = (pro: boolean) => {
    let s = withProfile();
    if (pro) s = reducer(s, { type: 'setPro', active: true, plan: 'monthly', today, now });
    s = reducer(s, { type: 'toggleGoal', goal: goals[0], goals, today, now });
    // Skip the next day entirely, come back the day after.
    const back = addDays(today, 2);
    s = reducer(s, { type: 'rollover', today: back });
    s = reducer(s, { type: 'toggleGoal', goal: goals[0], goals, today: back, now });
    return s;
  };
  const free = play(false);
  assert.equal(streak(free), 1);
  const paid = play(true);
  assert.equal(streak(paid), 2);
  assert.deepEqual(paid.freeze.used, [addDays(today, 1)]);
  assert.equal(paid.freeze.stock, FREEZE_MAX - 1);
  assert.ok(weekStrip(paid).some((d) => d.frozen));
});

test('freezes refill weekly up to the cap', () => {
  let s = reducer(withProfile(), { type: 'setPro', active: true, plan: 'yearly', today, now });
  s = { ...s, freeze: { ...s.freeze, stock: 0 } };
  s = reducer(s, { type: 'rollover', today: addDays(today, 7) });
  assert.equal(s.freeze.stock, 1);
  s = reducer(s, { type: 'rollover', today: addDays(today, 40) });
  assert.equal(s.freeze.stock, FREEZE_MAX);
});

test('calendar marks days by effort', () => {
  const weeks = calendarWeeks(
    {
      today,
      todayDone: 2,
      todayTotal: 2,
      history: { [addDays(today, -1)]: { done: 1, total: 4 } },
      workouts: [{ date: addDays(today, -2), focus: 'push', sets: 10, totalSets: 13, seconds: 600, at: 0 }],
      frozen: [addDays(today, -3)],
    },
    4,
  );
  assert.equal(weeks.length, 4);
  const days = weeks.flat();
  assert.ok(days.every((d, i) => i === 0 || d.date === addDays(days[i - 1].date, 1)));
  assert.equal(parseDateKey(days[0].date).getDay(), 1);
  const get = (d: string) => days.find((x) => x.date === d)!;
  assert.equal(get(today).level, 3);
  assert.ok(get(today).today);
  assert.equal(get(addDays(today, -1)).level, 1);
  assert.equal(get(addDays(today, -2)).level, 2);
  assert.ok(get(addDays(today, -3)).frozen);
  assert.ok(get(addDays(today, 1)).future);
});

test('backup round-trips progress but not Pro', () => {
  let s = withProfile();
  s = reducer(s, { type: 'logWeight', date: addDays(today, 1), kg: 74 });
  s = { ...s, xp: 500, pro: { active: true, plan: 'lifetime', since: now } };
  const text = exportBackup(s, now);
  const parsed = parseBackup(text, today);
  assert.ok(parsed.ok);
  if (!parsed.ok) return;
  assert.equal(parsed.state.xp, 500);
  assert.equal(parsed.state.weights[addDays(today, 1)], 74);
  const fresh = initialState(today);
  const restored = reducer(fresh, { type: 'restore', state: parsed.state });
  assert.equal(restored.xp, 500);
  assert.equal(restored.pro.active, false);
  assert.equal(parseBackup('', today).ok, false);
  assert.equal(parseBackup('{bad', today).ok, false);
  assert.equal(parseBackup('{"app":"other","state":{}}', today).ok, false);
});

test('old saves upgrade without a burst of badge celebrations', () => {
  const old = { version: 2, xp: 900, warmups: 12, questsDone: 30, day: { date: today, done: {}, chest: 0, total: 0 }, settings: { theme: 'light', haptics: false } };
  const s = sanitize(old, today);
  assert.equal(s.version, 3);
  assert.equal(s.settings.theme, 'light');
  assert.equal(s.settings.haptics, false);
  assert.equal(s.settings.accent, 'lime');
  assert.equal(s.pro.active, false);
  assert.deepEqual(s.workouts, []);
  assert.deepEqual(Object.keys(s.badges).sort(), [...s.seenBadges].sort());
  // Pro-only settings in a save without Pro fall back.
  const sneaky = sanitize({ ...old, version: 3, settings: { accent: 'gold', schedule: ['push', 'push', 'push', 'push', 'push', 'push', 'push'] } }, today);
  assert.equal(sneaky.settings.accent, 'lime');
  assert.deepEqual(sneaky.settings.schedule, DEFAULT_SCHEDULE);
});

test('reminders skip a finished or past today and name each day', async () => {
  const { upcomingReminders, formatClock } = await import('../reminders');
  const morning = new Date(2026, 10, 26, 9, 0);
  const base = { hour: 18, minute: 30, schedule: DEFAULT_SCHEDULE };
  const a = upcomingReminders({ ...base, now: morning, doneToday: false });
  assert.equal(a.length, 7);
  assert.equal(a[0].at.getDate(), 26);
  assert.equal(a[0].at.getHours(), 18);
  const b = upcomingReminders({ ...base, now: morning, doneToday: true });
  assert.equal(b[0].at.getDate(), 27);
  const late = upcomingReminders({ ...base, now: new Date(2026, 10, 26, 20, 0), doneToday: false });
  assert.equal(late[0].at.getDate(), 27);
  // Sunday is a rest day in the default plan.
  const sunday = a.find((s) => s.at.getDay() === 0)!;
  assert.equal(sunday.title, 'Recovery day');
  assert.equal(formatClock(18, 5), '6:05 PM');
  assert.equal(formatClock(0, 0), '12:00 AM');
});

test('player catches up after time in the background', async () => {
  const { advanceTimed, stepSeconds } = await import('../workouts');
  const w = buildWorkout('push', 1); // push-ups ×4, pike ×3, dips ×3, plank 3×30s
  const steps = workoutSteps(w, 60);
  // Find the first plank set.
  const plank = steps.findIndex((s) => s.kind === 'set' && w.exercises[s.exercise].id === 'plank');
  assert.equal(stepSeconds(w, steps[plank]), 30);
  const t0 = 1_000_000;
  // Still holding: nothing changes.
  let r = advanceTimed(w, steps, plank, t0 + 30_000, t0 + 10_000);
  assert.deepEqual(r, { index: plank, endAt: t0 + 30_000, setsAdded: 0, finished: false });
  // 100 s later: plank (30) + rest (60) done, now 10 s into the second plank.
  r = advanceTimed(w, steps, plank, t0 + 30_000, t0 + 100_000);
  assert.equal(r.index, plank + 2);
  assert.equal(r.setsAdded, 1);
  assert.equal(r.endAt, t0 + 120_000);
  // Way later: every remaining timed step is done and the workout is finished.
  r = advanceTimed(w, steps, plank, t0 + 30_000, t0 + 10_000_000);
  assert.ok(r.finished);
  assert.equal(r.setsAdded, 3);
  // A rest that runs out stops at the next rep set.
  const rest0 = steps.findIndex((s) => s.kind === 'rest');
  r = advanceTimed(w, steps, rest0, t0 + 60_000, t0 + 500_000);
  assert.equal(r.index, rest0 + 1);
  assert.equal(stepSeconds(w, steps[r.index]), 0);
});

test('weight chart geometry and insights', async () => {
  const { chartGeometry, insights } = await import('../progress');
  assert.equal(chartGeometry([], 300, 120).line, '');
  const one = chartGeometry([{ date: today, kg: 70 }], 300, 120);
  assert.equal(one.points[0].x, 150);
  const g = chartGeometry(
    [
      { date: today, kg: 80 },
      { date: addDays(today, 10), kg: 76 },
    ],
    300,
    120,
  );
  assert.equal(g.points[0].x, 8);
  assert.equal(g.points[1].x, 292);
  // Heavier is higher on screen (smaller y).
  assert.ok(g.points[0].y < g.points[1].y);
  assert.ok(g.line.startsWith('M8 '));
  assert.ok(g.area.endsWith('Z'));
  const ins = insights({
    today,
    todayDone: 1,
    history: { [addDays(today, -1)]: { done: 2, total: 4 } },
    workouts: [
      { date: today, focus: 'push', sets: 10, totalSets: 10, seconds: 600, at: 0 },
      { date: addDays(today, -7), focus: 'pull', sets: 5, totalSets: 10, seconds: 600, at: 0 },
    ],
  });
  assert.equal(ins.consistency, 7);
  assert.equal(ins.favouriteDay, 4);
  assert.equal(ins.completion, 75);
  assert.equal(ins.setsThisWeek, 10);
  assert.equal(ins.setsLastWeek, 5);
});
