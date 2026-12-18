// Calisthenics Awakening Pro: what it unlocks and what it costs. Pure, no React Native imports.
//
// Billing is in TEST MODE: unlocking Pro never charges anyone. To sell it for real, connect a store
// billing library (for example RevenueCat or Google Play Billing) and call `setPro` only after the
// store confirms a purchase. See README "Selling Pro".

export type ProPlan = 'monthly' | 'yearly' | 'lifetime';

export const BILLING_MODE: 'test' | 'live' = 'test';

export interface ProState {
  active: boolean;
  plan: ProPlan | null;
  /** When Pro was unlocked (ms), null when never. */
  since: number | null;
}

export const NO_PRO: ProState = { active: false, plan: null, since: null };

export interface PlanInfo {
  id: ProPlan;
  name: string;
  /** Display price. Real prices come from the store once billing is live. */
  price: string;
  period: string;
  note?: string;
  badge?: string;
}

export const PLANS: PlanInfo[] = [
  { id: 'yearly', name: 'Yearly', price: '$24.99', period: 'per year', note: '$2.08 a month · 7-day free trial', badge: 'SAVE 48%' },
  { id: 'monthly', name: 'Monthly', price: '$3.99', period: 'per month' },
  { id: 'lifetime', name: 'Lifetime', price: '$49.99', period: 'one time', note: 'Pay once, keep it forever' },
];

export type ProFeatureId = 'freeze' | 'history' | 'accents' | 'schedule' | 'insights' | 'support';

export interface ProFeature {
  id: ProFeatureId;
  title: string;
  detail: string;
  /** Ionicons glyph name. */
  icon: string;
}

export const PRO_FEATURES: ProFeature[] = [
  { id: 'freeze', title: 'Streak freeze', detail: 'Miss a day without losing your streak. 2 freezes, refilled weekly.', icon: 'snow' },
  { id: 'history', title: 'Full progress history', detail: '6 months of training calendar, every weigh-in and every workout.', icon: 'stats-chart' },
  { id: 'schedule', title: 'Your own training plan', detail: 'Choose Push, Pull, Legs or rest for each day of the week.', icon: 'calendar' },
  { id: 'accents', title: 'Accent themes', detail: 'Cyan, ember, violet, rose and gold, in dark and light mode.', icon: 'color-palette' },
  { id: 'insights', title: 'Training insights', detail: 'Weekly volume, best week and weight trend at a glance.', icon: 'analytics' },
  { id: 'support', title: 'Support an indie app', detail: 'Pro keeps new skills and features coming.', icon: 'heart' },
];

/** Training calendar weeks shown without and with Pro. */
export const FREE_HISTORY_WEEKS = 4;
export const PRO_HISTORY_WEEKS = 26;
/** Weigh-ins listed without Pro (the chart still shows them all). */
export const FREE_WEIGHT_ROWS = 5;

/** Streak freeze stock: at most this many, one more every 7 days. */
export const FREEZE_MAX = 2;
export const FREEZE_REFILL_DAYS = 7;

export function cleanPro(raw: unknown): ProState {
  if (!raw || typeof raw !== 'object') return NO_PRO;
  const r = raw as Partial<ProState>;
  const plan = r.plan === 'monthly' || r.plan === 'yearly' || r.plan === 'lifetime' ? r.plan : null;
  return { active: r.active === true, plan: r.active === true ? plan : null, since: typeof r.since === 'number' ? r.since : null };
}
