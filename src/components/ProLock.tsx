import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import { radius, space, useTheme } from '../theme';
import { T, tap } from './ui';

/** Small "PRO" tag for locked rows and the profile. */
export function ProTag({ small }: { small?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: c.primary, borderRadius: radius.pill, paddingHorizontal: small ? 6 : 8, height: small ? 18 : 22 }}>
      <Ionicons name="flash" size={small ? 10 : 12} color={c.onPrimary} />
      <T v="label" color={c.onPrimary} style={{ fontSize: small ? 10 : 11 }}>
        PRO
      </T>
    </View>
  );
}

/** A tappable card that explains what Pro adds here and opens the Pro screen. */
export function ProLock({ title, detail, style, testID }: { title: string; detail: string; style?: StyleProp<ViewStyle>; testID?: string }) {
  const { c } = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${detail}. Opens Pro`}
      onPress={() => {
        tap();
        router.push('/pro');
      }}
      style={({ pressed }) => [
        { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg, borderRadius: radius.lg, borderWidth: 1.5, borderColor: c.primary, borderStyle: 'dashed', backgroundColor: c.primarySoft },
        pressed && { transform: [{ scale: 0.98 }] },
        style,
      ]}
    >
      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name="lock-closed" size={18} color={c.onPrimary} />
      </View>
      <View style={{ flex: 1 }}>
        <T v="bodyStrong">{title}</T>
        <T v="small" color="dim">
          {detail}
        </T>
      </View>
      <Ionicons name="chevron-forward" size={20} color={c.primaryText} />
    </Pressable>
  );
}
