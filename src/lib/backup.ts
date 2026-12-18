// Save and restore progress as text, so people can move phones or keep a copy. Pure.
import { sanitize, type AppState } from './state';
import { levelFromXp } from './xp';

export const BACKUP_APP = 'calisthenics-awakening';

export function exportBackup(state: AppState, now: number): string {
  return JSON.stringify({ app: BACKUP_APP, format: 1, exportedAt: new Date(now).toISOString(), state });
}

export type ImportResult = { ok: true; state: AppState } | { ok: false; error: string };

export function parseBackup(text: string, today: string): ImportResult {
  const trimmed = text.trim();
  if (!trimmed) return { ok: false, error: 'Paste your backup first.' };
  let data: unknown;
  try {
    data = JSON.parse(trimmed);
  } catch {
    return { ok: false, error: "That isn't a backup. Copy the whole text you saved." };
  }
  if (!data || typeof data !== 'object' || (data as { app?: unknown }).app !== BACKUP_APP || !(data as { state?: unknown }).state) {
    return { ok: false, error: "That isn't a Calisthenics Awakening backup." };
  }
  const state = sanitize((data as { state: unknown }).state, today);
  // A restored save keeps its badges without replaying every celebration.
  return { ok: true, state: { ...state, seenBadges: Object.keys(state.badges), seenLevel: Math.max(state.seenLevel, levelFromXp(state.xp).level) } };
}
