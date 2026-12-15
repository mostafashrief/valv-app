import React, { createContext, useContext, useEffect, useState } from 'react';
import Purchases, { LOG_LEVEL, type CustomerInfo, type PurchasesOffering } from 'react-native-purchases';
import { Platform } from 'react-native';

const IOS_API_KEY = process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY ?? '';

const ENTITLEMENT_ID = 'pro';

// Purchases.configure() may only run once per app launch.
let configured = false;

export type SubscriptionStatus = 'loading' | 'trial' | 'active' | 'expired';

interface RevenueCatContextValue {
  status: SubscriptionStatus;
  offering: PurchasesOffering | null;
  customerInfo: CustomerInfo | null;
  purchaseMonthly: () => Promise<{ error?: string }>;
  purchaseYearly: () => Promise<{ error?: string }>;
  restorePurchases: () => Promise<{ error?: string }>;
  isProActive: boolean;
}

const RevenueCatContext = createContext<RevenueCatContextValue | undefined>(undefined);

export function RevenueCatProvider({ userId, children }: { userId: string; children: React.ReactNode }) {
  const [status, setStatus] = useState<SubscriptionStatus>('loading');
  const [offering, setOffering] = useState<PurchasesOffering | null>(null);
  const [customerInfo, setCustomerInfo] = useState<CustomerInfo | null>(null);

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
      setStatus(resolveStatus(info));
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
      } catch {
        if (!cancelled) setStatus('expired');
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
      setStatus(resolveStatus(info));
    } catch {
      setStatus('expired');
    }
  };

  const loadOfferings = async () => {
    try {
      const offerings = await Purchases.getOfferings();
      if (offerings.current) setOffering(offerings.current);
    } catch {}
  };

  const resolveStatus = (info: CustomerInfo): SubscriptionStatus => {
    // The RevenueCat entitlement identifier is "Pro" (capital P) and identifiers
    // can't be renamed. Looking up 'pro' exactly meant nobody was ever seen as
    // subscribed, so even paying users stayed on the paywall. Match any case.
    const key = Object.keys(info.entitlements.active).find((k) => k.toLowerCase() === ENTITLEMENT_ID);
    const entitlement = key ? info.entitlements.active[key] : undefined;
    if (!entitlement) return 'expired';
    if (entitlement.periodType === 'TRIAL') return 'trial';
    return 'active';
  };

  const purchaseMonthly = async () => {
    try {
      const monthly = offering?.monthly;
      if (!monthly) return { error: 'Monthly plan not available' };
      await Purchases.purchasePackage(monthly);
      return {};
    } catch (e: any) {
      if (e.userCancelled) return {};
      return { error: e.message ?? 'Purchase failed' };
    }
  };

  const purchaseYearly = async () => {
    try {
      const annual = offering?.annual;
      if (!annual) return { error: 'Yearly plan not available' };
      await Purchases.purchasePackage(annual);
      return {};
    } catch (e: any) {
      if (e.userCancelled) return {};
      return { error: e.message ?? 'Purchase failed' };
    }
  };

  const restorePurchases = async () => {
    try {
      const info = await Purchases.restorePurchases();
      setCustomerInfo(info);
      setStatus(resolveStatus(info));
      return {};
    } catch (e: any) {
      return { error: e.message ?? 'Restore failed' };
    }
  };

  const isProActive = status === 'trial' || status === 'active';

  return (
    <RevenueCatContext.Provider value={{
      status, offering, customerInfo,
      purchaseMonthly, purchaseYearly, restorePurchases,
      isProActive,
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
