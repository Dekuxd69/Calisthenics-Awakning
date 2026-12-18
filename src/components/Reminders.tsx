import * as Notifications from 'expo-notifications';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { upcomingReminders } from '../lib/reminders';
import { useStore } from '../store';
import { useToast } from './Toast';

const CHANNEL = 'training';
const supported = Platform.OS === 'ios' || Platform.OS === 'android';

if (supported) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
  });
}

/** Asks for notification permission. True when reminders can be shown. */
export async function ensureNotificationPermission(): Promise<boolean> {
  if (!supported) return false;
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(CHANNEL, { name: 'Training reminders', importance: Notifications.AndroidImportance.DEFAULT });
    }
    const current = await Notifications.getPermissionsAsync();
    if (current.granted) return true;
    if (!current.canAskAgain) return false;
    const asked = await Notifications.requestPermissionsAsync();
    return asked.granted;
  } catch {
    return false;
  }
}

/**
 * Keeps the next week of training reminders scheduled. Rebuilt when the time, schedule or today's
 * progress changes, so a finished day doesn't get a reminder and each day names its own workout.
 */
export function Reminders() {
  const { state, dispatch, today } = useStore();
  const toast = useToast();
  const { reminder, schedule } = state.settings;
  const doneToday = state.day.date === today && state.day.total > 0 && Object.keys(state.day.done).length >= state.day.total;
  const run = useRef(0);

  useEffect(() => {
    if (!supported) return;
    const id = ++run.current;
    (async () => {
      try {
        await Notifications.cancelAllScheduledNotificationsAsync();
        if (!reminder.on) return;
        const ok = await ensureNotificationPermission();
        if (id !== run.current) return;
        if (!ok) {
          dispatch({ type: 'setSettings', settings: { reminder: { ...reminder, on: false } } });
          toast('Allow notifications in your phone settings to get reminders.', 'error');
          return;
        }
        const slots = upcomingReminders({ now: new Date(), hour: reminder.hour, minute: reminder.minute, doneToday, schedule });
        for (const s of slots) {
          if (id !== run.current) return;
          await Notifications.scheduleNotificationAsync({
            content: { title: s.title, body: s.body },
            trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: s.at, channelId: CHANNEL },
          });
        }
      } catch {
        // Reminders are best-effort; never crash the app over them.
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reminder.on, reminder.hour, reminder.minute, schedule.join(','), doneToday, today]);

  return null;
}
