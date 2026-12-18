// Metric / imperial helpers. Everything is stored in kg and cm; units only change what the user sees and types.

export type Units = 'metric' | 'imperial';

export const KG_PER_LB = 0.45359237;
export const CM_PER_IN = 2.54;

export function kgToLb(kg: number): number {
  return kg / KG_PER_LB;
}

export function lbToKg(lb: number): number {
  return lb * KG_PER_LB;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Weight in the user's unit, one decimal. */
export function displayWeight(kg: number, units: Units): number {
  return round1(units === 'imperial' ? kgToLb(kg) : kg);
}

export function weightUnit(units: Units): string {
  return units === 'imperial' ? 'lb' : 'kg';
}

export function formatWeight(kg: number, units: Units): string {
  return `${displayWeight(kg, units)} ${weightUnit(units)}`;
}

/** Parses a typed weight in the user's unit back to kg. NaN when it isn't a number. */
export function parseWeight(raw: string, units: Units): number {
  const n = Number(raw.trim().replace(',', '.'));
  if (!raw.trim() || !Number.isFinite(n)) return NaN;
  return round1(units === 'imperial' ? lbToKg(n) : n);
}

export function formatHeight(cm: number, units: Units): string {
  if (units === 'metric') return `${Math.round(cm)} cm`;
  const totalIn = Math.round(cm / CM_PER_IN);
  return `${Math.floor(totalIn / 12)}′${totalIn % 12}″`;
}

/** Height in the user's unit for an input box: cm, or total inches. */
export function displayHeight(cm: number, units: Units): number {
  return units === 'imperial' ? Math.round(cm / CM_PER_IN) : Math.round(cm);
}

export function heightUnit(units: Units): string {
  return units === 'imperial' ? 'in' : 'cm';
}

export function parseHeight(raw: string, units: Units): number {
  const n = Number(raw.trim().replace(',', '.'));
  if (!raw.trim() || !Number.isFinite(n)) return NaN;
  return Math.round(units === 'imperial' ? n * CM_PER_IN : n);
}
