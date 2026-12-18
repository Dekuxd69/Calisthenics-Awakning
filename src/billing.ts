// The one place that talks to a payment store. Today it runs in TEST MODE: nothing is charged and
// Pro unlocks straight away, so the paywall and every Pro feature can be tried end to end.
//
// To sell Pro for real (see README "Selling Pro"):
//   1. Create the products in Google Play Console (and App Store Connect for iOS).
//   2. Add a billing library, for example RevenueCat (react-native-purchases) or expo-iap.
//   3. Replace the bodies of `purchase` and `restore` below with the library calls, set
//      BILLING_MODE to 'live' in src/lib/pro.ts, and show the store's real prices.
// Only ever unlock Pro after the store confirms the purchase.
import { BILLING_MODE, type ProPlan } from './lib/pro';

export type PurchaseResult = { ok: true; plan: ProPlan } | { ok: false; cancelled?: boolean; error?: string };

export const isTestBilling = BILLING_MODE === 'test';

export async function purchase(plan: ProPlan): Promise<PurchaseResult> {
  if (isTestBilling) {
    await new Promise((r) => setTimeout(r, 600));
    return { ok: true, plan };
  }
  return { ok: false, error: 'Purchases are not set up yet.' };
}

/** Looks up purchases made on this store account before, e.g. after reinstalling. */
export async function restore(): Promise<PurchaseResult> {
  if (isTestBilling) return { ok: false, error: 'Nothing to restore in test mode.' };
  return { ok: false, error: 'Purchases are not set up yet.' };
}
