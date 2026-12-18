import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import Purchases, { type PurchasesStoreProduct } from 'react-native-purchases';
import i18n from './i18n';

export type TrialUnit = 'day' | 'week' | 'month' | 'year';
export interface Trial { count: number; unit: TrialUnit }

/**
 * Launch offer (founder decision 18 Dec): 6 months free until launch + 90 days, then 1 month.
 * Screens before sign-in can't ask Apple yet (RevenueCat starts at sign-in), so they use this.
 * After the date they say "1 month": they may under-promise, never over-promise.
 * UPDATE when the launch date is known: launch day + 90.
 */
export const LAUNCH_OFFER_ENDS = new Date('2027-03-31T00:00:00+02:00');

export function fallbackTrial(now = Date.now()): Trial {
  return now < LAUNCH_OFFER_ENDS.getTime() ? { count: 6, unit: 'month' } : { count: 1, unit: 'month' };
}

/** The free trial as set in App Store Connect, or null if the product has none. */
export function trialFromProduct(product?: PurchasesStoreProduct | null): Trial | null {
  const intro = product?.introPrice;
  if (!intro || intro.price !== 0) return null;
  const unit = intro.periodUnit?.toLowerCase() as TrialUnit;
  if (!['day', 'week', 'month', 'year'].includes(unit)) return null;
  return { count: intro.periodNumberOfUnits * Math.max(1, intro.cycles || 1), unit };
}

/** "6 months" / "6 شهور" / "شهر" with the right Arabic plural. */
export function trialLabel(trial: Trial): string {
  return i18n.t(`trial.${trial.unit}`, { count: trial.count });
}

/**
 * Paywall: Apple's real trial, and whether this Apple ID can still get it
 * (someone who already used a trial must not be promised another one).
 * trial = null means "no free trial to promise".
 */
export function useStoreTrial(product?: PurchasesStoreProduct | null) {
  const [eligible, setEligible] = useState<boolean | null>(null);
  const fromStore = trialFromProduct(product);

  useEffect(() => {
    if (!product?.identifier || Platform.OS === 'web') return;
    Purchases.checkTrialOrIntroductoryPriceEligibility([product.identifier])
      .then((r) => {
        const s = r[product.identifier]?.status;
        setEligible(s === Purchases.INTRO_ELIGIBILITY_STATUS.INTRO_ELIGIBILITY_STATUS_INELIGIBLE ? false : true);
      })
      .catch(() => setEligible(true));
  }, [product?.identifier]);

  // Product not loaded yet (or web preview): the dated fallback.
  if (!product) return { trial: fallbackTrial(), loading: true };
  if (eligible === false) return { trial: null, loading: false };
  return { trial: fromStore, loading: eligible === null };
}
