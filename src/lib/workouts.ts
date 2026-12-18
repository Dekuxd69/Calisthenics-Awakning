// Guided workouts for each training day. Pure data and helpers, no React Native imports.
import type { DayFocus } from './goals';

export interface Exercise {
  id: string;
  name: string;
  sets: number;
  /** Reps per set, or 0 when the set is a timed hold. */
  reps: number;
  /** Seconds per set for timed holds, 0 for rep sets. */
  seconds: number;
  cue: string;
}

export interface Workout {
  focus: DayFocus;
  title: string;
  exercises: Exercise[];
  xp: number;
}

export interface WorkoutLog {
  /** Local date YYYY-MM-DD. */
  date: string;
  focus: DayFocus;
  /** Sets finished out of the sets planned. */
  sets: number;
  totalSets: number;
  /** Wall-clock length in seconds. */
  seconds: number;
  at: number;
}

/** Volume grows slowly with level so the workout keeps up with you. */
export function levelBump(level: number): number {
  return Math.min(10, Math.max(0, Math.floor((level - 1) / 2)));
}

const ex = (id: string, name: string, sets: number, reps: number, seconds: number, cue: string): Exercise => ({ id, name, sets, reps, seconds, cue });

export function buildWorkout(focus: DayFocus, level: number): Workout {
  const b = levelBump(level);
  switch (focus) {
    case 'push':
      return {
        focus,
        title: 'Push workout',
        xp: 40,
        exercises: [
          ex('pushup', 'Push-ups', 4, 6 + b, 0, 'Body in one line. Chest to the floor, lock out at the top.'),
          ex('pike', 'Pike push-ups', 3, 5 + b, 0, 'Hips high. Lower your head in front of your hands.'),
          ex('dips', 'Bench dips', 3, 8 + b, 0, 'Shoulders down. Go until your upper arm is level.'),
          ex('plank', 'Plank', 3, 0, 30 + b * 3, 'Squeeze glutes and abs. Breathe slowly.'),
        ],
      };
    case 'pull':
      return {
        focus,
        title: 'Pull workout',
        xp: 40,
        exercises: [
          ex('rows', 'Bodyweight rows', 4, 8 + b, 0, 'Body straight. Pull your chest to the bar.'),
          ex('hang', 'Dead hang', 3, 0, 20 + b * 2, 'Full grip, shoulders gently engaged.'),
          ex('scap', 'Scapular pulls', 3, 8 + b, 0, 'Arms straight. Pull your shoulder blades down.'),
          ex('curl', 'Towel curls', 3, 10 + b, 0, 'Pull a towel under your foot. Slow on the way down.'),
        ],
      };
    case 'legs':
      return {
        focus,
        title: 'Legs & core workout',
        xp: 40,
        exercises: [
          ex('squat', 'Squats', 4, 15 + b, 0, 'Knees follow toes. Hips below knees.'),
          ex('lunge', 'Lunges (each leg)', 3, 8 + b, 0, 'Long step, back knee nearly touches.'),
          ex('hollow', 'Hollow hold', 3, 0, 20 + b * 2, 'Lower back pressed down. Arms by your ears.'),
          ex('calf', 'Calf raises', 3, 15 + b, 0, 'Pause at the top for a second.'),
        ],
      };
    default:
      return {
        focus: 'rest',
        title: 'Recovery flow',
        xp: 25,
        exercises: [
          ex('walk', 'Easy walk', 1, 0, 600, 'Relaxed pace. Get some fresh air if you can.'),
          ex('hips', 'Hip flexor stretch', 2, 0, 45, 'Half kneel, squeeze the back glute, lean forward gently.'),
          ex('ham', 'Hamstring stretch', 2, 0, 45, 'Hinge at the hips with a straight back.'),
          ex('chest', 'Doorway chest stretch', 2, 0, 40, 'Forearm on the frame, step through slowly.'),
        ],
      };
  }
}

export function totalSets(w: Workout): number {
  return w.exercises.reduce((t, e) => t + e.sets, 0);
}

/** Short line for the daily quest, e.g. "4× 6 push-ups · 3× 5 pike push-ups". */
export function workoutSummary(w: Workout, max = 3): string {
  return w.exercises
    .slice(0, max)
    .map((e) => `${e.sets}× ${e.reps > 0 ? e.reps : `${e.seconds}s`} ${e.name.toLowerCase().replace(/ \(each leg\)/, '')}`)
    .join(' · ');
}

/** Rough length in minutes: work time plus rest between sets. */
export function estimateMinutes(w: Workout, restSeconds: number): number {
  let s = 0;
  for (const e of w.exercises) {
    const work = e.reps > 0 ? e.reps * 3 : e.seconds;
    s += e.sets * work + Math.max(0, e.sets - 1) * restSeconds + restSeconds;
  }
  return Math.max(1, Math.round(s / 60));
}

/** One step of the guided player: either a set to do or a rest. */
export type Step =
  | { kind: 'set'; exercise: number; set: number }
  | { kind: 'rest'; seconds: number; next: { exercise: number; set: number } };

/** The ordered list of sets and rests the player walks through. No rest after the final set. */
export function workoutSteps(w: Workout, restSeconds: number): Step[] {
  const steps: Step[] = [];
  w.exercises.forEach((e, ei) => {
    for (let si = 0; si < e.sets; si++) {
      steps.push({ kind: 'set', exercise: ei, set: si });
      const last = ei === w.exercises.length - 1 && si === e.sets - 1;
      if (!last && restSeconds > 0) {
        const next = si + 1 < e.sets ? { exercise: ei, set: si + 1 } : { exercise: ei + 1, set: 0 };
        steps.push({ kind: 'rest', seconds: restSeconds, next });
      }
    }
  });
  return steps;
}

/** Seconds a step runs by itself: a rest, a timed hold, or 0 for a rep set that waits for "done". */
export function stepSeconds(w: Workout, step: Step | undefined): number {
  if (!step) return 0;
  if (step.kind === 'rest') return step.seconds;
  const e = w.exercises[step.exercise];
  return e.reps === 0 ? e.seconds : 0;
}

/**
 * Catches the player up with the clock. From step `index`, which ends at `endAt`, it runs through
 * every timed step whose time has passed, counting finished holds, and stops at the first step
 * still running or at a rep set (which waits for the user).
 */
export function advanceTimed(
  w: Workout,
  steps: Step[],
  index: number,
  endAt: number,
  now: number,
): { index: number; endAt: number; setsAdded: number; finished: boolean } {
  let i = index;
  let end = endAt;
  let setsAdded = 0;
  while (i < steps.length) {
    const secs = stepSeconds(w, steps[i]);
    if (secs === 0 || now < end) break;
    if (steps[i].kind === 'set') setsAdded++;
    i++;
    end += stepSeconds(w, steps[i]) * 1000;
  }
  return { index: i, endAt: end, setsAdded, finished: i >= steps.length };
}
