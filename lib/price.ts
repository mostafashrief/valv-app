import { getLocales } from 'expo-localization';
import type { PurchasesStoreProduct } from 'react-native-purchases';
import i18n from './i18n';

// The plan's price in Egypt, as set in App Store Connect. Update both if it changes there.
const EGYPT_YEARLY = 249.99;
const EGYPT_MONTHLY = 20.83;

function phoneIsInEgypt(): boolean {
  try {
    if (Intl.DateTimeFormat().resolvedOptions().timeZone === 'Africa/Cairo') return true;
  } catch {}
  try { return getLocales()[0]?.regionCode === 'EG'; } catch { return false; }
}

/**
 * What the paywall shows. TestFlight hands apps the US price ("$4.99") even when Apple's own
 * sheet charges in EGP (known Apple/RevenueCat behaviour), so on a phone in Egypt any non-EGP
 * price is replaced by the Egyptian one. Elsewhere (an App Review tester) Apple's price stands.
 */
export function yearlyPriceText(product?: PurchasesStoreProduct | null): { year: string; month: string | null } {
  const useEgypt = !product || (product.currencyCode !== 'EGP' && phoneIsInEgypt());
  if (useEgypt || product.currencyCode === 'EGP') {
    const year = useEgypt ? EGYPT_YEARLY : product.price;
    const month = useEgypt ? EGYPT_MONTHLY : product.pricePerMonth ?? product.price / 12;
    return {
      year: i18n.t('common.egp', { amount: year.toFixed(2) }),
      month: i18n.t('common.egp', { amount: month.toFixed(2) }),
    };
  }
  return { year: product.priceString, month: product.pricePerMonthString ?? null };
}
