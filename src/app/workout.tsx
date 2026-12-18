import { Ionicons } from '@expo/vector-icons';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { router } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Illustration, Pictogram } from '../components/art/Illustrations';
import { FOCUS_POSE } from '../components/art/poses';
import { Screen } from '../components/Screen';
import { useToast } from '../components/Toast';
import { Button, Card, Chip, IconButton, ProgressBar, T, tap } from '../components/ui';
import { dayFocus, FOCUS_LABEL, FOCUS_ORDER, parseDateKey, type DayFocus } from '../lib/goals';
import { formatSeconds } from '../lib/warmup';
import { advanceTimed, buildWorkout, estimateMinutes, stepSeconds, totalSets, workoutSteps, type Step } from '../lib/workouts';
import { useStore } from '../store';
import { ff, radius, space, useStyles, useTheme, type Palette } from '../theme';

type Phase = 'overview' | 'running' | 'done';

const FOCUS_CHIP: Record<DayFocus, string> = { push: 'Push', pull: 'Pull', legs: 'Legs', rest: 'Recovery' };

/** Countdown ring for timed holds and rests. */
function Ring({ progress, size = 230, color }: { progress: number; size?: number; color: string }) {
  const { c } = useTheme();
  const stroke = 14;
  const r = (size - stroke) / 2;
  const len = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(1, progress));
  return (
    <Svg width={size} height={size} style={{ transform: [{ rotate: '-90deg' }] }}>
      <Circle cx={size / 2} cy={size / 2} r={r} stroke={c.surfaceHigh} strokeWidth={stroke} fill="none" />
      <Circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={`${len} ${len}`} strokeDashoffset={len * (1 - p)} />
    </Svg>
  );
}

export default function WorkoutScreen() {
  const { c } = useTheme();
  const styles = useStyles(makeStyles);
  const { state, dispatch, goals, today, level } = useStore();
  const toast = useToast();
  const { reduceMotion } = useTheme();
  const rest = state.settings.restSeconds;

  const [focus, setFocus] = useState<DayFocus>(() => dayFocus(parseDateKey(today), state.settings.schedule));
  const workout = useMemo(() => buildWorkout(focus, level.level), [focus, level.level]);
  const steps = useMemo(() => workoutSteps(workout, rest), [workout, rest]);
  const planned = totalSets(workout);

  const [phase, setPhase] = useState<Phase>('overview');
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [left, setLeft] = useState(0);
  const [setsDone, setSetsDone] = useState(0);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const endAt = useRef(0);
  const startedAt = useRef(0);
  const logged = useRef(false);
  const pop = useRef(new Animated.Value(1)).current;

  const step: Step | undefined = steps[index];
  const exIndex = step ? (step.kind === 'set' ? step.exercise : step.next.exercise) : 0;
  const exercise = workout.exercises[exIndex];
  const timed = stepSeconds(workout, step) > 0;
  const stepLength = stepSeconds(workout, step);

  const finish = useCallback(
    (done: number) => {
      setPhase('done');
      setConfirmEnd(false);
      if (logged.current || done === 0) return;
      logged.current = true;
      const seconds = Math.round((Date.now() - startedAt.current) / 1000);
      const trainDone = 'train' in state.day.done;
      dispatch({ type: 'completeWorkout', log: { date: today, focus, sets: done, totalSets: planned, seconds, at: Date.now() }, goals, today, now: Date.now() });
      tap('success');
      const quest = goals.find((g) => g.kind === 'train');
      if (!trainDone && quest && done / planned >= 0.5) toast(`Workout complete! +${quest.xp} EXP`, 'xp');
      else toast('Workout saved', 'info');
    },
    [dispatch, focus, goals, planned, state.day.done, toast, today],
  );

  /** Moves to step i. Timed steps start their clock from `from` so time is never lost. */
  const enter = useCallback(
    (i: number, from: number, done: number) => {
      if (i >= steps.length) {
        finish(done);
        return;
      }
      const secs = stepSeconds(workout, steps[i]);
      endAt.current = from + secs * 1000;
      setIndex(i);
      setLeft(Math.max(0, Math.ceil((endAt.current - Date.now()) / 1000)));
      setPaused(false);
      if (!reduceMotion) {
        pop.setValue(0.9);
        Animated.spring(pop, { toValue: 1, friction: 6, tension: 140, useNativeDriver: true }).start();
      }
    },
    [finish, pop, reduceMotion, steps, workout],
  );

  const completeSet = (counted: boolean) => {
    if (!step) return;
    const done = step.kind === 'set' && counted ? setsDone + 1 : setsDone;
    setSetsDone(done);
    tap(step.kind === 'set' && counted ? 'success' : 'light');
    enter(index + 1, Date.now(), done);
  };

  // Wall-clock tick for timed steps. Time that ran on while the app was in the background carries
  // over: a finished hold counts, rests run out, and the player stops at the next rep set.
  useEffect(() => {
    if (phase !== 'running' || paused || !timed) return;
    const id = setInterval(() => {
      const now = Date.now();
      if (now < endAt.current) {
        setLeft(Math.ceil((endAt.current - now) / 1000));
        return;
      }
      const r = advanceTimed(workout, steps, index, endAt.current, now);
      const done = setsDone + r.setsAdded;
      setSetsDone(done);
      tap('heavy');
      if (r.finished) finish(done);
      else enter(r.index, r.endAt - stepSeconds(workout, steps[r.index]) * 1000, done);
    }, 250);
    return () => clearInterval(id);
  }, [phase, paused, timed, index, setsDone, steps, workout, enter, finish]);

  // Keep the screen on for the whole session.
  useEffect(() => {
    if (phase !== 'running') return;
    const tag = 'workout';
    activateKeepAwakeAsync(tag).catch(() => {});
    return () => {
      deactivateKeepAwake(tag).catch(() => {});
    };
  }, [phase]);

  const start = () => {
    startedAt.current = Date.now();
    logged.current = false;
    setSetsDone(0);
    setPhase('running');
    enter(0, Date.now(), 0);
  };

  const togglePause = () => {
    if (paused) {
      endAt.current = Date.now() + left * 1000;
      setPaused(false);
    } else setPaused(true);
  };

  const addRest = () => {
    endAt.current += 15_000;
    setLeft((l) => l + 15);
  };

  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const askClose = () => {
    if (phase !== 'running') return close();
    if (setsDone === 0) return close();
    setConfirmEnd(true);
  };

  const minutes = estimateMinutes(workout, rest);
  const quest = goals.find((g) => g.kind === 'train');
  const trainDone = 'train' in state.day.done;

  return (
    <Screen edges={['top', 'bottom']}>
      <View style={styles.top}>
        <IconButton icon="close" label="Close workout" onPress={askClose} testID="workout-close" />
        <T v="label" color="faint">
          {FOCUS_LABEL[focus].toUpperCase()}
        </T>
        <View style={{ width: 44 }} />
      </View>

      {phase === 'overview' ? (
        <>
          <View style={styles.introRow}>
            <View style={{ flex: 1 }}>
              <T v="display">{workout.title}</T>
              <T color="dim" style={{ marginTop: space.sm }}>
                {planned} sets · about {minutes} min · {trainDone ? 'quest done' : `+${quest?.xp ?? workout.xp} EXP`}
              </T>
            </View>
            <View style={[styles.art, { backgroundColor: c.primarySoft }]}>
              <Pictogram pose={FOCUS_POSE[focus]} size={84} color={c.primaryText} />
            </View>
          </View>
          <T v="label" color="faint" style={{ marginTop: space.lg, marginBottom: space.sm }}>
            CHANGE TODAY&apos;S WORKOUT
          </T>
          <Chip options={FOCUS_ORDER.map((f) => ({ value: f, label: FOCUS_CHIP[f] }))} value={focus} onChange={setFocus} />
          <Card style={{ marginTop: space.lg, padding: space.sm }}>
            {workout.exercises.map((e, i) => (
              <View key={e.id} style={[styles.row, i > 0 && { borderTopWidth: 1, borderTopColor: c.border }]}>
                <View style={[styles.num, { backgroundColor: c.surfaceHigh }]}>
                  <Text style={styles.numText}>{i + 1}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}>{e.name}</Text>
                  <Text style={styles.cue} numberOfLines={2}>
                    {e.cue}
                  </Text>
                </View>
                <Text style={styles.dose}>
                  {e.sets}×{e.reps > 0 ? e.reps : formatSeconds(e.seconds)}
                </Text>
              </View>
            ))}
          </Card>
          <T v="small" color="faint" center style={{ marginTop: space.md }}>
            {rest > 0 ? `${rest} s rest between sets. Change it in settings.` : 'No rest between sets. Change it in settings.'}
          </T>
          <Button label="Start workout" icon="play" onPress={start} style={{ marginTop: space.lg }} testID="workout-start" />
        </>
      ) : phase === 'done' ? (
        <View style={{ alignItems: 'center', marginTop: space.xxl }}>
          <Illustration name="trophy" size={170} />
          <T v="display" center style={{ marginTop: space.lg }}>
            {setsDone >= planned ? 'Workout complete' : setsDone > 0 ? 'Good session' : 'No sets logged'}
          </T>
          <View style={styles.stats}>
            <View style={[styles.stat, { backgroundColor: c.surface }]}>
              <T v="h1">
                {setsDone}/{planned}
              </T>
              <T v="small" color="faint">
                sets
              </T>
            </View>
            <View style={[styles.stat, { backgroundColor: c.surface }]}>
              <T v="h1">{formatSeconds(Math.round((Date.now() - startedAt.current) / 1000))}</T>
              <T v="small" color="faint">
                time
              </T>
            </View>
          </View>
          {setsDone > 0 && setsDone / planned < 0.5 ? (
            <T color="dim" center style={{ marginTop: space.md }}>
              Finish at least half the sets to complete the training quest.
            </T>
          ) : null}
          <Button label="Back to today" onPress={close} style={{ marginTop: space.xl, alignSelf: 'stretch' }} testID="workout-done" />
          <Button label="See progress" variant="secondary" onPress={() => router.replace('/progress')} style={{ marginTop: space.sm, alignSelf: 'stretch' }} />
        </View>
      ) : step ? (
        <>
          <View style={{ marginTop: space.md }}>
            <ProgressBar value={index / steps.length} height={6} />
          </View>
          {confirmEnd ? (
            <Card style={{ marginTop: space.lg }}>
              <T v="h2">End this workout?</T>
              <T color="dim" style={{ marginTop: 4 }}>
                You&apos;ve done {setsDone} of {planned} sets. I&apos;ll save what you did.
              </T>
              <Button label="Save and end" onPress={() => finish(setsDone)} style={{ marginTop: space.lg }} testID="workout-end-save" />
              <Button label="Keep going" variant="secondary" onPress={() => setConfirmEnd(false)} style={{ marginTop: space.sm }} />
            </Card>
          ) : null}

          <T v="label" color="lime" center style={{ marginTop: space.xl }}>
            {step.kind === 'rest' ? 'REST' : `EXERCISE ${exIndex + 1} OF ${workout.exercises.length} · SET ${step.set + 1} OF ${exercise.sets}`}
          </T>
          <T v="h1" center style={{ marginTop: space.sm }}>
            {step.kind === 'rest' ? `Next: ${exercise.name}` : exercise.name}
          </T>

          <Animated.View style={[styles.center, { transform: [{ scale: pop }] }]}>
            {timed ? (
              <View style={styles.ringWrap}>
                <Ring progress={stepLength > 0 ? 1 - left / stepLength : 1} color={step.kind === 'rest' ? c.textDim : c.primary} />
                <View style={styles.ringCenter}>
                  <Text style={styles.time} accessibilityLiveRegion="polite">
                    {formatSeconds(left)}
                  </Text>
                  <T color="faint">{paused ? 'Paused' : step.kind === 'rest' ? 'Breathe' : 'Hold'}</T>
                </View>
              </View>
            ) : (
              <View style={[styles.reps, { backgroundColor: c.primarySoft }]}>
                <Text style={[styles.repNum, { color: c.primaryText }]}>{exercise.reps}</Text>
                <T v="label" color="lime">
                  REPS
                </T>
              </View>
            )}
          </Animated.View>

          <Card>
            <T center>{exercise.cue}</T>
          </Card>

          {step.kind === 'rest' ? (
            <View style={styles.controls}>
              <Pressable onPress={addRest} style={styles.ctrl} accessibilityRole="button" accessibilityLabel="Add 15 seconds">
                <Text style={styles.ctrlText}>+15s</Text>
              </Pressable>
              <Pressable onPress={togglePause} style={[styles.ctrl, styles.ctrlMain]} accessibilityRole="button" accessibilityLabel={paused ? 'Resume' : 'Pause'}>
                <Ionicons name={paused ? 'play' : 'pause'} size={30} color={c.onPrimary} />
              </Pressable>
              <Pressable onPress={() => completeSet(false)} style={styles.ctrl} accessibilityRole="button" accessibilityLabel="Skip rest" testID="workout-skip-rest">
                <Ionicons name="play-skip-forward" size={22} color={c.text} />
              </Pressable>
            </View>
          ) : timed ? (
            <View style={styles.controls}>
              <Pressable onPress={() => completeSet(false)} style={styles.ctrl} accessibilityRole="button" accessibilityLabel="Skip set">
                <Ionicons name="play-skip-forward" size={22} color={c.text} />
              </Pressable>
              <Pressable onPress={togglePause} style={[styles.ctrl, styles.ctrlMain]} accessibilityRole="button" accessibilityLabel={paused ? 'Resume' : 'Pause'}>
                <Ionicons name={paused ? 'play' : 'pause'} size={30} color={c.onPrimary} />
              </Pressable>
              <Pressable onPress={() => completeSet(true)} style={styles.ctrl} accessibilityRole="button" accessibilityLabel="Finish hold now">
                <Ionicons name="checkmark" size={24} color={c.text} />
              </Pressable>
            </View>
          ) : (
            <>
              <Button label="Set done" icon="checkmark" onPress={() => completeSet(true)} style={{ marginTop: space.xl }} testID="workout-set-done" />
              <Button label="Skip this set" variant="ghost" onPress={() => completeSet(false)} style={{ marginTop: space.xs }} />
            </>
          )}
          <T v="small" color="faint" center style={{ marginTop: space.md }}>
            {setsDone} of {planned} sets done
          </T>
        </>
      ) : null}
    </Screen>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    introRow: { flexDirection: 'row', alignItems: 'center', marginTop: space.lg, gap: space.md },
    art: { width: 104, height: 104, borderRadius: 52, alignItems: 'center', justifyContent: 'center' },
    row: { flexDirection: 'row', alignItems: 'center', padding: space.md, gap: space.md },
    num: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
    numText: { color: c.textDim, fontFamily: ff.semibold },
    name: { color: c.text, fontFamily: ff.semibold, fontSize: 16 },
    cue: { color: c.textFaint, fontFamily: ff.regular, fontSize: 13, marginTop: 2 },
    dose: { color: c.primaryText, fontFamily: ff.semibold, fontSize: 16 },
    stats: { flexDirection: 'row', gap: space.md, marginTop: space.lg, alignSelf: 'stretch' },
    stat: { flex: 1, borderRadius: radius.md, padding: space.lg, alignItems: 'center' },
    center: { alignItems: 'center', justifyContent: 'center', marginVertical: space.lg },
    ringWrap: { alignItems: 'center', justifyContent: 'center' },
    ringCenter: { position: 'absolute', alignItems: 'center' },
    time: { color: c.text, fontSize: 60, fontFamily: ff.semibold, letterSpacing: -2, fontVariant: ['tabular-nums'] },
    reps: { width: 200, height: 200, borderRadius: 100, alignItems: 'center', justifyContent: 'center' },
    repNum: { fontSize: 88, fontFamily: ff.semibold, letterSpacing: -3, lineHeight: 96 },
    controls: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: space.xl, marginTop: space.xl },
    ctrl: { width: 56, height: 56, borderRadius: 28, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' },
    ctrlMain: { width: 76, height: 76, borderRadius: 38, backgroundColor: c.primary },
    ctrlText: { color: c.text, fontFamily: ff.semibold, fontSize: 15 },
  });
