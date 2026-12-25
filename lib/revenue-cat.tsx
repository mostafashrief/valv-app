import React, { createContext, useContext, useEffect, useState } from 'react';
import Purchases, { LOG_LEVEL, type CustomerInfo, type PurchasesOffering } from 'react-native-purchases';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { scheduleTrialEndingReminder } from './notifications';

const IOS_API_KEY = process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY ?? '';

const ENTITLEMENT_ID = 'pro';

// Purchases.configure() may only run once per app launch.
let configured = false;

export type SubscriptionStatus = 'loading' | 'trial' | 'active' | 'expired';

interface RevenueCatContextValue {
  status: SubscriptionStatus;
  offering: PurchasesOffering | null;
  customerInfo: CustomerInfo | null;
  /** `cancelled`: they closed Apple's sheet. Nothing was bought. */
  purchaseYearly: () => Promise<{ error?: string; cancelled?: boolean }>;
  restorePurchases: () => Promise<{ error?: string; restored?: boolean }>;
  /** Call after Apple's code sheet closes. True once the subscription is active. */
  syncAfterCode: () => Promise<boolean>;
  isProActive: boolean;
  /** RevenueCat app user id (= Supabase user id), shown small on the paywall for support. */
  appUserId: string | null;
  /** Last RevenueCat error, shown small on the paywall so a stuck tester can tell us why. */
  lastError: string | null;
}

// Last known status per user. A RevenueCat/network error must not lock a paying
// user out: we fall back to what we last knew instead of "expired".
const statusKey = (uid: string) => `rc_status_${uid}`;

const RevenueCatContext = createContext<RevenueCatContextValue | undefined>(undefined);

export function RevenueCatProvider({ userId, children }: { userId: string; children: React.ReactNode }) {
  const [status, setStatus] = useState<SubscriptionStatus>('loading');
  const [offering, setOffering] = useState<PurchasesOffering | null>(null);
  const [customerInfo, setCustomerInfo] = useState<CustomerInfo | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);

  const applyStatus = (next: SubscriptionStatus) => {
    setStatus(next);
    if (userId && next !== 'loading') AsyncStorage.setItem(statusKey(userId), next).catch(() => {});
  };

  // On an error, use the cached status; with no cache, stay "expired" (paywall).
  const failSoft = async (e: any) => {
    setLastError(String(e?.code ?? e?.message ?? e).slice(0, 60));
    const cached = userId ? await AsyncStorage.getItem(statusKey(userId)).catch(() => null) : null;
    setStatus((cached as SubscriptionStatus) || 'expired');
  };

  useEffect(() => {
    if (!userId) return;
    if (Platform.OS === 'web') { setStatus('trial'); return; }
    if (!IOS_API_KEY) {
      // Missing key = misconfigured build. Never grant free Pro in production:
      // show the paywall instead. Dev builds keep access so local work isn't blocked.
      if (__DEV__) { setStatus('trial'); return; }
      console.error('[RevenueCat] EXPO_PUBLIC_REVENUECAT_IOS_KEY is missing; gating Pro behind the paywall.');
      setStatus('expired');
      return;
    }

    let cancelled = false;
    const onInfo = (info: CustomerInfo) => {
      if (cancelled) return;
      setCustomerInfo(info);
      setLastError(null);
      applyStatus(resolveStatus(info));
    };

    (async () => {
      try {
        // configure() must run once per app launch; later account switches use logIn().
        if (!configured) {
          Purchases.setLogLevel(LOG_LEVEL.ERROR);
          Purchases.configure({ apiKey: IOS_API_KEY, appUserID: userId });
          configured = true;
        } else {
          await Purchases.logIn(userId);
        }
      } catch (e) {
        if (!cancelled) failSoft(e);
        return;
      }
      if (cancelled) return;
      Purchases.addCustomerInfoUpdateListener(onInfo);
      loadCustomerInfo();
      loadOfferings();
    })();

    return () => {
      cancelled = true;
      try { Purchases.removeCustomerInfoUpdateListener(onInfo); } catch {}
    };
  }, [userId]);

  // Signed out: forget the previous user's entitlement on this device.
  useEffect(() => {
    if (userId || !configured || Platform.OS === 'web') return;
    setStatus('loading');
    setCustomerInfo(null);
    Purchases.isAnonymous()
      .then((anon) => { if (!anon) return Purchases.logOut(); })
      .catch(() => {});
  }, [userId]);

  const loadCustomerInfo = async () => {
    try {
      const info = await Purchases.getCustomerInfo();
      setCustomerInfo(info);
      setLastError(null);
      applyStatus(resolveStatus(info));
    } catch (e) {
      failSoft(e);
    }
  };

  const loadOfferings = async () => {
    try {
      const offerings = await Purchases.getOfferings();
      if (offerings.current) setOffering(offerings.current);
      else setLastError('no current offering');
    } catch (e: any) {
      setLastError(String(e?.code ?? e?.message ?? e).slice(0, 60));
    }
  };

  const resolveStatus = (info: CustomerInfo): SubscriptionStatus => {
    // The RevenueCat entitlement identifier is "Pro" (capital P) and identifiers
    // can't be renamed. Looking up 'pro' exactly meant nobody was ever seen as
    // subscribed, so even paying users stayed on the paywall. Match any case.
    const key = Object.keys(info.entitlements.active).find((k) => k.toLowerCase() === ENTITLEMENT_ID);
    const entitlement = key ? info.entitlements.active[key] : undefined;
    if (!entitlement) return 'expired';
    if (entitlement.periodType === 'TRIAL') {
      // Only warn if it will actually renew (they haven't cancelled already).
      const ends = entitlement.willRenew && entitlement.expirationDate ? new Date(entitlement.expirationDate) : null;
      scheduleTrialEndingReminder(ends).catch(() => {});
      return 'trial';
    }
    return 'active';
  };

  const purchaseYearly = async () => {
    try {
      const annual = offering?.annual;
      if (!annual) return { error: 'Yearly plan not available' };
      // Use the answer right away: waiting for the listener could bounce a payer back to the paywall.
      const { customerInfo: info } = await Purchases.purchasePackage(annual);
      setCustomerInfo(info);
      applyStatus(resolveStatus(info));
      return {};
    } catch (e: any) {
      if (e.userCancelled) return { cancelled: true };
      setLastError(String(e?.code ?? e?.message ?? e).slice(0, 60));
      return { error: e.message ?? 'Purchase failed' };
    }
  };

  const restorePurchases = async () => {
    try {
      const info = await Purchases.restorePurchases();
      const next = resolveStatus(info);
      setCustomerInfo(info);
      applyStatus(next);
      return { restored: next !== 'expired' };
    } catch (e: any) {
      return { error: e.message ?? 'Restore failed' };
    }
  };

  // After a code is redeemed in Apple's sheet, RevenueCat may not know yet, so the user stayed
  // on the paywall until they tapped Restore. Sends the new transaction, without an Apple sign-in prompt.
  const syncAfterCode = async () => {
    try {
      const { customerInfo: info } = await Purchases.syncPurchasesForResult();
      const next = resolveStatus(info);
      setCustomerInfo(info);
      applyStatus(next);
      return next !== 'expired';
    } catch {
      return false;
    }
  };

  const isProActive = status === 'trial' || status === 'active';

  return (
    <RevenueCatContext.Provider value={{
      status, offering, customerInfo,
      purchaseYearly, restorePurchases, syncAfterCode,
      isProActive, appUserId: userId || null, lastError,
    }}>
      {children}
    </RevenueCatContext.Provider>
  );
}

export function useRevenueCat() {
  const ctx = useContext(RevenueCatContext);
  if (!ctx) throw new Error('useRevenueCat must be used within RevenueCatProvider');
  return ctx;
}
