import React, { useState } from 'react';
import {
  View, Text, StyleSheet, Pressable, ActivityIndicator, Alert, ScrollView, Platform, Linking,
} from 'react-native';

// Apple's standard EULA (no custom terms yet) and the site's privacy policy.
const TERMS_URL = 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/';
const PRIVACY_URL = 'https://www.carvalv.com/privacy';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import Purchases from 'react-native-purchases';
import { useRevenueCat } from '../lib/revenue-cat';
import { colors, radii, spacing, typography } from '../constants/theme';
import { Icon, IconTile, type FeatherName } from '../components/Icon';

export default function Paywall() {
  const { t } = useTranslation();
  const { offering, purchaseMonthly, purchaseYearly, restorePurchases, status, isProActive } = useRevenueCat();
  const [selected, setSelected] = useState<'monthly' | 'yearly'>('yearly');
  const [loading, setLoading] = useState(false);

  // Read prices from RevenueCat; fall back to hardcoded EGP values
  // Everything price-related comes from the App Store product, so it is always
  // in the shopper's own currency. Hardcoded EGP text sat next to Apple's USD
  // price in TestFlight ("$4.99 / year · Only 20.83 EGP/month").
  const monthlyProduct = offering?.monthly?.product;
  const yearlyProduct = offering?.annual?.product;
  const monthlyPrice = monthlyProduct?.priceString ?? '29.99 EGP';
  const yearlyPrice  = yearlyProduct?.priceString  ?? '249.99 EGP';
  const yearlyPerMonth = yearlyProduct?.pricePerMonthString ?? '20.83 EGP';
  const savingsPct = monthlyProduct && yearlyProduct && monthlyProduct.price > 0
    ? Math.round((1 - yearlyProduct.price / (monthlyProduct.price * 12)) * 100)
    : 31;

  const handleSubscribe = async () => {
    setLoading(true);
    const result = selected === 'yearly' ? await purchaseYearly() : await purchaseMonthly();
    setLoading(false);
    if (result.error) {
      Alert.alert(t('errors.generic'), result.error);
    } else {
      router.replace('/(tabs)');
    }
  };

  const handleRestore = async () => {
    setLoading(true);
    const result = await restorePurchases();
    setLoading(false);
    if (result.error) {
      Alert.alert(t('errors.generic'), result.error);
    } else if (status === 'active' || status === 'trial') {
      router.replace('/(tabs)');
    } else {
      Alert.alert(t('paywall.restore'));
    }
  };

  const handleCode = () => {
    if (Platform.OS === 'ios') {
      try { Purchases.presentCodeRedemptionSheet(); } catch {}
    }
  };

  const PERKS: { icon: string; key: keyof typeof t }[] = [
    { icon: 'calendar', key: 'schedule' },
    { icon: 'file-text', key: 'ai' },
    { icon: 'bell', key: 'reminders' },
    { icon: 'shield', key: 'history' },
    { icon: 'activity', key: 'odometer' },
  ] as any;

  return (
    <SafeAreaView style={styles.container}>
      {isProActive && (
        <Pressable style={styles.closeBtn} onPress={() => router.replace('/(tabs)')}>
          <Icon name="x" size={20} color={colors.text} />
        </Pressable>
      )}
      {!isProActive && (
        // Without a subscription the paywall is a dead end otherwise: this opens
        // Profile (sign out, delete account, language).
        <Pressable
          style={styles.accountBtn}
          onPress={() => router.push('/(tabs)/profile')}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={t('paywall.account')}
        >
          <Icon name="user" size={16} color={colors.textMuted} />
          <Text style={styles.accountText}>{t('paywall.account')}</Text>
        </Pressable>
      )}
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>

        {/* Header */}
        <View style={styles.header}>
          <View style={styles.badgeRow}>
            <Text style={styles.badge}>{t('paywall.badge')}</Text>
          </View>
          <Text style={styles.title}>{t('paywall.title')}</Text>
          <Text style={styles.subtitle}>{t('paywall.subtitle')}</Text>
        </View>

        {/* Benefits */}
        <View style={styles.perks}>
          {PERKS.map((p) => (
            <View key={p.key} style={styles.perkRow}>
              <IconTile name={p.icon as FeatherName} />
              <Text style={styles.perkText}>{t(`paywall.perks.${p.key}`)}</Text>
            </View>
          ))}
        </View>

        {/* Plan selector */}
        <View style={styles.plans}>
          {/* Yearly — prominent, default */}
          <Pressable
            style={[styles.plan, styles.planYearly, selected === 'yearly' && styles.planActive]}
            onPress={() => setSelected('yearly')}
          >
            <View style={styles.planBestBadge}>
              <Text style={styles.planBestText}>{t('paywall.bestValue', { percent: savingsPct })}</Text>
            </View>
            <View style={styles.planContent}>
              <View style={styles.planLeft}>
                <Text style={[styles.planName, selected === 'yearly' && styles.planNameActive]}>
                  {t('paywall.yearly')}
                </Text>
                <Text style={styles.planPrice}>{t('paywall.perYear', { price: yearlyPrice })}</Text>
                <Text style={styles.planPriceMonthly}>{t('paywall.yearlyBreakdown', { price: yearlyPerMonth })}</Text>
              </View>
              <View style={[styles.radio, selected === 'yearly' && styles.radioActive]}>
                {selected === 'yearly' && <View style={styles.radioDot} />}
              </View>
            </View>
          </Pressable>

          {/* Monthly */}
          <Pressable
            style={[styles.plan, selected === 'monthly' && styles.planActive]}
            onPress={() => setSelected('monthly')}
          >
            <View style={styles.planContent}>
              <View style={styles.planLeft}>
                <Text style={[styles.planName, selected === 'monthly' && styles.planNameActive]}>
                  {t('paywall.monthly')}
                </Text>
                <Text style={styles.planPrice}>{t('paywall.perMonth', { price: monthlyPrice })}</Text>
              </View>
              <View style={[styles.radio, selected === 'monthly' && styles.radioActive]}>
                {selected === 'monthly' && <View style={styles.radioDot} />}
              </View>
            </View>
          </Pressable>
        </View>

        {/* CTA */}
        <Pressable style={[styles.cta, loading && styles.ctaLoading]} onPress={handleSubscribe} disabled={loading}>
          {loading
            ? <ActivityIndicator color={colors.engineBlack} />
            : <Text style={styles.ctaText}>{t('paywall.cta')}</Text>
          }
        </Pressable>

        <Text style={styles.ctaHint}>
          {t('paywall.noChargeToday', { price: selected === 'yearly' ? yearlyPrice : monthlyPrice })}
        </Text>

        {/* Trust signals */}
        <View style={styles.trustRow}>
          <View style={styles.trustCell}>
            <Icon name="check" size={12} color={colors.textMuted} />
            <Text style={styles.trustItem}>{t('paywall.cancelAnytime')}</Text>
          </View>
          <View style={styles.trustCell}>
            <Icon name="lock" size={12} color={colors.textMuted} />
            <Text style={styles.trustItem}>{t('paywall.secure')}</Text>
          </View>
        </View>

        {/* Restore */}
        <Pressable style={styles.restore} onPress={handleRestore} disabled={loading}>
          <Text style={styles.restoreText}>{t('paywall.restore')}</Text>
        </Pressable>

        {/* Promo code — iOS only */}
        {Platform.OS === 'ios' && (
          <Pressable style={styles.codeLink} onPress={handleCode}>
            <Text style={styles.codeLinkText}>{t('paywall.haveCode')}</Text>
          </Pressable>
        )}

        <Text style={styles.legal}>{t('paywall.legal')}</Text>
        {/* Apple requires working Terms of Use (EULA) and Privacy Policy links on
            every subscription screen (App Review Guideline 3.1.2). */}
        <View style={styles.legalLinks}>
          <Pressable onPress={() => Linking.openURL(TERMS_URL)} hitSlop={8} accessibilityRole="link">
            <Text style={styles.legalLink}>{t('paywall.terms')}</Text>
          </Pressable>
          <Text style={styles.legalDot}>·</Text>
          <Pressable onPress={() => Linking.openURL(PRIVACY_URL)} hitSlop={8} accessibilityRole="link">
            <Text style={styles.legalLink}>{t('paywall.privacy')}</Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scroll: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxl },

  header: { paddingTop: spacing.xl, alignItems: 'center', marginBottom: spacing.xl },
  badgeRow: { marginBottom: spacing.md },
  badge: {
    backgroundColor: colors.orange,
    borderRadius: radii.pill,
    paddingVertical: 4,
    paddingHorizontal: spacing.md,
    ...typography.label,
    color: colors.engineBlack,
    fontSize: 11,
    letterSpacing: 1,
    overflow: 'hidden',
  },
  title: {
    ...typography.title,
    color: colors.text,
    fontSize: 30,
    textAlign: 'center',
    marginBottom: spacing.sm,
    lineHeight: 38,
  },
  subtitle: {
    ...typography.body,
    color: colors.textMuted,
    textAlign: 'center',
    fontSize: 14,
    lineHeight: 22,
  },

  perks: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing.md,
    gap: spacing.md,
    marginBottom: spacing.lg,
  },
  perkRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  perkText: { ...typography.body, color: colors.text, fontSize: 14, flex: 1, lineHeight: 20 },

  plans: { gap: spacing.sm, marginBottom: spacing.lg },
  plan: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  planYearly: {},
  planActive: { borderColor: colors.orange },
  planBestBadge: {
    backgroundColor: colors.orange,
    paddingVertical: 4,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
  },
  planBestText: {
    ...typography.label,
    color: colors.engineBlack,
    fontSize: 10,
    letterSpacing: 0.8,
  },
  planContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.md,
  },
  planLeft: { flex: 1 },
  planName: { ...typography.body, color: colors.text, fontWeight: '600', fontSize: 16 },
  planNameActive: { color: colors.orange },
  planPrice: { ...typography.mono, color: colors.textMuted, fontSize: 13, marginTop: 2 },
  planPriceMonthly: { ...typography.label, color: colors.healthy, fontSize: 11, marginTop: 2 },

  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioActive: { borderColor: colors.orange },
  radioDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.orange,
  },

  cta: {
    backgroundColor: colors.orange,
    borderRadius: radii.pill,
    paddingVertical: spacing.md + 4,
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  ctaLoading: { opacity: 0.7 },
  ctaText: { ...typography.button, color: colors.engineBlack, fontSize: 16 },
  ctaHint: {
    ...typography.label,
    color: colors.textMuted,
    textAlign: 'center',
    fontSize: 12,
    marginBottom: spacing.md,
  },

  trustRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.md,
    marginBottom: spacing.lg,
    flexWrap: 'wrap',
  },
  trustCell: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  trustItem: { ...typography.label, color: colors.textMuted, fontSize: 11 },

  legalLinks: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: spacing.sm, marginTop: spacing.sm },
  legalLink: { ...typography.label, color: colors.textMuted, fontSize: 11, textDecorationLine: 'underline' },
  legalDot: { color: colors.textMuted, fontSize: 11 },
  accountBtn: {
    position: 'absolute', top: spacing.xl, left: spacing.lg, zIndex: 10,
    flexDirection: 'row', alignItems: 'center', gap: 6,
  },
  accountText: { ...typography.label, color: colors.textMuted, fontSize: 13 },
  restore: { alignItems: 'center', paddingVertical: spacing.sm, marginBottom: spacing.xs },
  restoreText: { ...typography.label, color: colors.textMuted, fontSize: 13 },

  codeLink: { alignItems: 'center', paddingVertical: spacing.sm, marginBottom: spacing.md },
  codeLinkText: { ...typography.label, color: colors.orange, fontSize: 13 },

  legal: {
    ...typography.label,
    color: colors.steel,
    fontSize: 10,
    textAlign: 'center',
    lineHeight: 14,
  },

  closeBtn: {
    position: 'absolute',
    top: spacing.xl,
    right: spacing.lg,
    zIndex: 10,
    padding: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radii.pill,
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnText: { color: colors.textMuted, fontSize: 14, fontWeight: '600' },
});
