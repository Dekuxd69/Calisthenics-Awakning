import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, StyleSheet, useColorScheme } from 'react-native';
import type { AccentId, ThemeMode } from './lib/state';

export interface Palette {
  bg: string;
  surface: string;
  surfaceHigh: string;
  border: string;
  text: string;
  textDim: string;
  textFaint: string;
  /** Lime, used as a fill. */
  primary: string;
  /** Lime-family colour that stays readable as text or an icon on the background. */
  primaryText: string;
  /** Text and icons drawn on top of a lime fill. */
  onPrimary: string;
  primarySoft: string;
  /** Lighter and darker shades of the accent, for art, confetti and button edges. */
  primaryLight: string;
  primaryDeep: string;
  success: string;
  warning: string;
  danger: string;
  dangerSoft: string;
  overlay: string;
  /** Locked / inactive circles. */
  muted: string;
  mutedEdge: string;
}

export const LIME = '#C6F432';
export const LIME_DEEP = '#8DB814';

export const DARK: Palette = {
  bg: '#0A0A0A',
  surface: '#161616',
  surfaceHigh: '#212121',
  border: '#262626',
  text: '#FFFFFF',
  textDim: '#A3A3A3',
  textFaint: '#7C7C7C',
  primary: LIME,
  primaryText: LIME,
  onPrimary: '#0A0A0A',
  primarySoft: '#232B0E',
  primaryLight: '#E4FF7A',
  primaryDeep: '#7FA30F',
  success: LIME,
  warning: '#FFB020',
  danger: '#FF5F57',
  dangerSoft: '#2A1514',
  overlay: 'rgba(0,0,0,0.78)',
  muted: '#2A2A2A',
  mutedEdge: '#1C1C1C',
};

export const LIGHT: Palette = {
  bg: '#F3F3EF',
  surface: '#FFFFFF',
  surfaceHigh: '#ECECE6',
  border: '#E3E3DC',
  text: '#0A0A0A',
  textDim: '#4A4A4A',
  textFaint: '#6F6F6F',
  primary: LIME,
  primaryText: '#4C6B00',
  onPrimary: '#0A0A0A',
  primarySoft: '#EEF9CF',
  primaryLight: '#E4FF7A',
  primaryDeep: '#7FA30F',
  success: '#4C6B00',
  warning: '#B26A00',
  danger: '#D93025',
  dangerSoft: '#FDECEA',
  overlay: 'rgba(10,10,10,0.45)',
  muted: '#E2E2DB',
  mutedEdge: '#CACAC2',
};

interface Accent {
  name: string;
  fill: string;
  light: string;
  deep: string;
  textDark: string;
  textLight: string;
  softDark: string;
  softLight: string;
}

export const ACCENTS: Record<AccentId, Accent> = {
  lime: { name: 'Lime', fill: LIME, light: '#E4FF7A', deep: '#7FA30F', textDark: LIME, textLight: '#4C6B00', softDark: '#232B0E', softLight: '#EEF9CF' },
  cyan: { name: 'Glacier', fill: '#3FE0D0', light: '#A6F4EC', deep: '#14A89A', textDark: '#5CE8DA', textLight: '#00756B', softDark: '#0D2A27', softLight: '#DBF8F4' },
  ember: { name: 'Ember', fill: '#FF7A2F', light: '#FFB98A', deep: '#C9501A', textDark: '#FF8D4D', textLight: '#B04300', softDark: '#2E1A0E', softLight: '#FFE9DB' },
  violet: { name: 'Shadow', fill: '#A78BFA', light: '#D4C7FF', deep: '#7457E0', textDark: '#B9A2FF', textLight: '#5B3DC4', softDark: '#1E1830', softLight: '#EEE9FF' },
  rose: { name: 'Sakura', fill: '#FF6B9A', light: '#FFB3CB', deep: '#D63D70', textDark: '#FF85AC', textLight: '#B0204F', softDark: '#2E1420', softLight: '#FFE6EE' },
  gold: { name: 'S-Rank Gold', fill: '#FFC83D', light: '#FFE49A', deep: '#C99412', textDark: '#FFD25E', textLight: '#8A6200', softDark: '#2B230C', softLight: '#FFF4D6' },
};

export function paletteFor(dark: boolean, accent: AccentId): Palette {
  const base = dark ? DARK : LIGHT;
  if (accent === 'lime') return base;
  const a = ACCENTS[accent] ?? ACCENTS.lime;
  return {
    ...base,
    primary: a.fill,
    primaryText: dark ? a.textDark : a.textLight,
    primarySoft: dark ? a.softDark : a.softLight,
    primaryLight: a.light,
    primaryDeep: a.deep,
  };
}

export const radius = { sm: 12, md: 18, lg: 26, pill: 999 };
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };

/** Outfit font families. Custom fonts ignore fontWeight on Android, so pick a family instead. */
export const ff = {
  regular: 'Outfit_400Regular',
  medium: 'Outfit_500Medium',
  semibold: 'Outfit_600SemiBold',
  bold: 'Outfit_700Bold',
  black: 'Outfit_800ExtraBold',
};

export const font = {
  hero: { fontSize: 44, fontFamily: ff.semibold, letterSpacing: -1.5 },
  display: { fontSize: 32, fontFamily: ff.semibold, letterSpacing: -1 },
  h1: { fontSize: 26, fontFamily: ff.semibold, letterSpacing: -0.6 },
  h2: { fontSize: 18, fontFamily: ff.semibold, letterSpacing: -0.2 },
  body: { fontSize: 15, fontFamily: ff.regular, lineHeight: 21 },
  bodyStrong: { fontSize: 15, fontFamily: ff.semibold, lineHeight: 21 },
  small: { fontSize: 13, fontFamily: ff.regular, lineHeight: 18 },
  label: { fontSize: 12, fontFamily: ff.medium, letterSpacing: 0.4 },
};

interface ThemeValue {
  c: Palette;
  dark: boolean;
  /** True when the user or the phone asks for less motion. */
  reduceMotion: boolean;
}

const Ctx = createContext<ThemeValue>({ c: DARK, dark: true, reduceMotion: false });

/** Follows the phone's own "reduce motion" accessibility setting. */
function useSystemReduceMotion(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled?.()
      .then((v) => alive && setOn(!!v))
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', (v: boolean) => setOn(!!v));
    return () => {
      alive = false;
      sub?.remove?.();
    };
  }, []);
  return on;
}

export function ThemeRoot({
  mode,
  accent = 'lime',
  reduceMotion = false,
  children,
}: {
  mode: ThemeMode;
  accent?: AccentId;
  reduceMotion?: boolean;
  children: React.ReactNode;
}) {
  const system = useColorScheme();
  const systemReduce = useSystemReduceMotion();
  const dark = mode === 'dark' || (mode === 'system' && system !== 'light');
  const calm = reduceMotion || systemReduce;
  const value = useMemo(() => ({ c: paletteFor(dark, accent), dark, reduceMotion: calm }), [dark, accent, calm]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTheme() {
  return useContext(Ctx);
}

/** Theme-aware StyleSheet: `const s = useStyles(makeStyles)`. */
export function useStyles<T>(factory: (c: Palette) => T): T {
  const { c } = useTheme();
  return useMemo(() => StyleSheet.create(factory(c) as never) as T, [c, factory]);
}
