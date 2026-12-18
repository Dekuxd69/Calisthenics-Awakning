import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { isTestBilling, purchase, restore } from '../billing';
import { Illustration } from '../components/art/Illustrations';
import { ProTag } from '../components/ProLock';
import { Screen } from '../components/Screen';
import { useToast } from '../components/Toast';
import { Button, Card, IconButton, T, tap, type IconName } from '../components/ui';
import { FREEZE_MAX, PLANS, PRO_FEATURES, type ProPlan } from '../lib/pro';
import { useStore } from '../store';
import { ff, radius, space, useTheme } from '../theme';

const PLAN_NAME: Record<ProPlan, string> = { monthly: 'Monthly', yearly: 'Yearly', lifetime: 'Lifetime' };

export default function ProScreen() {
  const { state, dispatch, today } = useStore();
  const { c, reduceMotion } = useTheme();
  const toast = useToast();
  const [plan, setPlan] = useState<ProPlan>('yearly');
  const [busy, setBusy] = useState(false);
  const shine = useRef(new Animated.Value(0)).current;
  const pro = state.pro;

  useEffect(() => {
    if (reduceMotion) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(shine, { toValue: 1, duration: 1600, useNativeDriver: true }),
        Animated.timing(shine, { toValue: 0, duration: 1600, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [shine, reduceMotion]);

  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const buy = async () => {
    setBusy(true);
    const r = await purchase(plan);
    setBusy(false);
    if (r.ok) {
      dispatch({ type: 'setPro', active: true, plan: r.plan, today, now: Date.now() });
      tap('success');
      toast('Welcome to Pro', 'xp');
    } else if (!r.cancelled) toast(r.error ?? 'Something went wrong. Try again.', 'error');
  };

  const doRestore = async () => {
    const r = await restore();
    if (r.ok) {
      dispatch({ type: 'setPro', active: true, plan: r.plan, today, now: Date.now() });
      toast('Pro restored', 'xp');
    } else toast(r.error ?? 'No purchases found.', 'info');
  };

  const selected = PLANS.find((p) => p.id === plan)!;
  const cta = plan === 'yearly' ? 'Start 7-day free trial' : plan === 'lifetime' ? 'Unlock Pro forever' : 'Unlock Pro';

  return (
    <Screen edges={['top', 'bottom']}>
      <View style={styles.top}>
        <IconButton icon="close" label="Close" onPress={close} testID="pro-close" />
        {pro.active ? <ProTag /> : <View />}
      </View>

      <View style={styles.hero}>
        <Animated.View style={{ transform: [{ scale: shine.interpolate({ inputRange: [0, 1], outputRange: [1, 1.05] }) }] }}>
          <Illustration name="trophy" size={140} />
        </Animated.View>
        <T v="label" color="lime" center style={{ marginTop: space.md }}>
          CALISTHENICS AWAKENING PRO
        </T>
        <T v="display" center style={{ marginTop: 4 }}>
          {pro.active ? "You're Pro" : 'Train like an S-Rank'}
        </T>
        <T color="dim" center style={{ marginTop: space.sm, maxWidth: 320 }}>
          {pro.active ? 'Every feature is unlocked. Thanks for backing the app.' : 'Keep your streak safe, plan your own week and see every bit of progress.'}
        </T>
      </View>

      <Card style={{ padding: space.sm, marginTop: space.lg }}>
        {PRO_FEATURES.map((f, i) => (
          <View key={f.id} style={[styles.feature, i > 0 && { borderTopWidth: 1, borderTopColor: c.border }]}>
            <View style={[styles.featureIcon, { backgroundColor: c.primarySoft }]}>
              <Ionicons name={f.icon as IconName} size={20} color={c.primaryText} />
            </View>
            <View style={{ flex: 1 }}>
              <T v="bodyStrong">{f.title}</T>
              <T v="small" color="dim">
                {f.detail}
              </T>
            </View>
            {pro.active ? <Ionicons name="checkmark-circle" size={22} color={c.primaryText} /> : null}
          </View>
        ))}
      </Card>

      {pro.active ? (
        <>
          <Card style={{ marginTop: space.lg }}>
            <View style={styles.statusRow}>
              <T color="dim">Plan</T>
              <T v="bodyStrong">{pro.plan ? PLAN_NAME[pro.plan] : 'Pro'}</T>
            </View>
            <View style={styles.statusRow}>
              <T color="dim">Streak freezes</T>
              <T v="bodyStrong">
                {state.freeze.stock} of {FREEZE_MAX}
              </T>
            </View>
            <View style={styles.statusRow}>
              <T color="dim">Freezes used</T>
              <T v="bodyStrong">{state.freeze.used.length}</T>
            </View>
          </Card>
          <Button label="Pick an accent colour" icon="color-palette" variant="secondary" onPress={() => router.push('/settings')} style={{ marginTop: space.lg }} />
          {isTestBilling ? (
            <Button
              label="Turn off Pro (test mode)"
              variant="ghost"
              onPress={() => {
                dispatch({ type: 'setPro', active: false, plan: null, today, now: Date.now() });
                toast('Pro turned off', 'info');
              }}
              style={{ marginTop: space.xs }}
              testID="pro-off"
            />
          ) : null}
        </>
      ) : (
        <>
          <View style={{ gap: space.sm, marginTop: space.lg }}>
            {PLANS.map((p) => {
              const active = p.id === plan;
              return (
                <Pressable
                  key={p.id}
                  testID={`plan-${p.id}`}
                  onPress={() => {
                    tap();
                    setPlan(p.id);
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={`${p.name}, ${p.price} ${p.period}`}
                  style={[styles.plan, { backgroundColor: c.surface, borderColor: active ? c.primary : c.border }]}
                >
                  <View style={[styles.radio, { borderColor: active ? c.primary : c.muted }]}>{active ? <View style={[styles.radioDot, { backgroundColor: c.primary }]} /> : null}</View>
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                      <T v="bodyStrong">{p.name}</T>
                      {p.badge ? (
                        <View style={[styles.badge, { backgroundColor: c.primary }]}>
                          <Text style={[styles.badgeText, { color: c.onPrimary }]}>{p.badge}</Text>
                        </View>
                      ) : null}
                    </View>
                    {p.note ? (
                      <T v="small" color="faint">
                        {p.note}
                      </T>
                    ) : null}
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <T v="h2">{p.price}</T>
                    <T v="small" color="faint">
                      {p.period}
                    </T>
                  </View>
                </Pressable>
              );
            })}
          </View>

          {isTestBilling ? (
            <View style={[styles.test, { backgroundColor: c.surfaceHigh }]}>
              <Ionicons name="flask" size={16} color={c.textDim} />
              <T v="small" color="dim" style={{ flex: 1 }}>
                Test mode: no payment is taken and prices are examples. Real purchases switch on when the app is published.
              </T>
            </View>
          ) : null}

          <Pressable
            onPress={buy}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel={cta}
            testID="pro-buy"
            style={({ pressed }) => [styles.cta, { backgroundColor: c.primary }, pressed && { transform: [{ scale: 0.98 }] }, busy && { opacity: 0.7 }]}
          >
            {busy ? <ActivityIndicator color={c.onPrimary} /> : <Text style={[styles.ctaText, { color: c.onPrimary }]}>{cta}</Text>}
          </Pressable>
          <T v="small" color="faint" center style={{ marginTop: space.sm }}>
            {plan === 'yearly'
              ? `Free for 7 days, then ${selected.price} a year. Cancel any time before the trial ends.`
              : plan === 'monthly'
                ? `${selected.price} a month. Cancel any time.`
                : `${selected.price} once. No subscription.`}
          </T>
          <Pressable onPress={doRestore} style={{ alignSelf: 'center', padding: space.md }} accessibilityRole="button" testID="pro-restore">
            <T v="small" color="dim" style={{ textDecorationLine: 'underline' }}>
              Restore purchases
            </T>
          </Pressable>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  hero: { alignItems: 'center', marginTop: space.md },
  feature: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md },
  featureIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  plan: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg, borderRadius: radius.lg, borderWidth: 2 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 10, height: 10, borderRadius: 5 },
  badge: { paddingHorizontal: 8, height: 20, borderRadius: radius.pill, justifyContent: 'center' },
  badgeText: { fontFamily: ff.bold, fontSize: 10, letterSpacing: 0.4 },
  test: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm, padding: space.md, borderRadius: radius.md, marginTop: space.lg },
  cta: { minHeight: 58, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', marginTop: space.lg },
  ctaText: { fontFamily: ff.semibold, fontSize: 17 },
  statusRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: space.sm },
});
