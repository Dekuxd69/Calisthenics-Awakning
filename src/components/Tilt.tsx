import { Accelerometer } from 'expo-sensors';
import React, { createContext, useContext, useEffect, useRef } from 'react';
import { Animated, AppState, Easing, Platform } from 'react-native';
import { useTheme } from '../theme';

/** Device tilt in the range -1..1 on both axes, smoothed. Drives parallax layers. */
const Ctx = createContext<Animated.ValueXY | null>(null);

/** 100 ms is smooth enough for a gentle parallax and uses far less battery than 60 ms. */
const SENSOR_INTERVAL_MS = 100;

export function TiltProvider({ children }: { children: React.ReactNode }) {
  const tilt = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const { reduceMotion } = useTheme();

  useEffect(() => {
    if (reduceMotion) {
      // Less motion: hold the art still, centred.
      tilt.setValue({ x: 0, y: 0 });
      return;
    }
    let sub: { remove: () => void } | null = null;
    let drift: Animated.CompositeAnimation | null = null;
    let cancelled = false;
    let sensorOk: boolean | null = null;
    let sx = 0;
    let sy = 0;

    const startDrift = () => {
      // No sensor (web, simulator): a slow figure-eight drift keeps the layers alive.
      drift?.stop();
      drift = Animated.loop(
        Animated.sequence([
          Animated.timing(tilt, { toValue: { x: 0.6, y: -0.3 }, duration: 3200, easing: Easing.inOut(Easing.sin), useNativeDriver: false }),
          Animated.timing(tilt, { toValue: { x: -0.6, y: 0.3 }, duration: 3200, easing: Easing.inOut(Easing.sin), useNativeDriver: false }),
        ]),
      );
      drift.start();
    };
    const startSensor = () => {
      if (sub) return;
      Accelerometer.setUpdateInterval(SENSOR_INTERVAL_MS);
      sub = Accelerometer.addListener(({ x, y }) => {
        // Low-pass filter, then clamp. y is offset because people hold phones tilted towards them.
        sx = sx * 0.75 + x * 0.25;
        sy = sy * 0.75 + (y + 0.5) * 0.25;
        tilt.setValue({ x: Math.max(-1, Math.min(1, sx * 2)), y: Math.max(-1, Math.min(1, sy * 2)) });
      });
    };
    const stopAll = () => {
      sub?.remove();
      sub = null;
      drift?.stop();
      drift = null;
    };
    const resume = () => {
      if (cancelled) return;
      if (Platform.OS === 'web' || sensorOk === false) startDrift();
      else if (sensorOk) startSensor();
    };

    if (Platform.OS === 'web') {
      sensorOk = false;
      resume();
    } else {
      Accelerometer.isAvailableAsync()
        .then((ok) => {
          sensorOk = ok;
          if (AppState.currentState === 'active') resume();
        })
        .catch(() => {
          sensorOk = false;
          resume();
        });
    }
    // The sensor keeps firing in the background unless we stop it, which drains the battery.
    const appSub = AppState.addEventListener('change', (s) => (s === 'active' ? resume() : stopAll()));
    return () => {
      cancelled = true;
      appSub.remove();
      stopAll();
    };
  }, [tilt, reduceMotion]);

  return <Ctx.Provider value={tilt}>{children}</Ctx.Provider>;
}

const ZERO = new Animated.ValueXY({ x: 0, y: 0 });

export function useTilt(): Animated.ValueXY {
  return useContext(Ctx) ?? ZERO;
}

/** Transform for a parallax layer: depth > 0 moves with the tilt, < 0 against it. */
export function parallax(tilt: Animated.ValueXY, depth: number) {
  return [
    { translateX: tilt.x.interpolate({ inputRange: [-1, 1], outputRange: [-depth, depth] }) },
    { translateY: tilt.y.interpolate({ inputRange: [-1, 1], outputRange: [-depth, depth] }) },
  ];
}
