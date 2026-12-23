import React from 'react';
import { fallbackTrial, trialLabel } from '../lib/trial';
import { track } from '../lib/analytics';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import i18n, { setLanguage, useLanguageChosen } from '../lib/i18n';
import { LanguageStart } from '../components/LanguageStart';
import { Button } from '../components/Button';
import { Icon } from '../components/Icon';
import { PartIcon } from '../components/PartIcon';
import { displayItemName } from '../lib/itemNames';
import { colors, radii, spacing, tracking, typography, textStart } from '../constants/theme';

// What you get, shown instead of described: the same card you'll see on Home.
function SampleCard() {
  const { t } = useTranslation();
  return (
    <View style={styles.sample} accessible accessibilityLabel={t('onboarding.sampleA11y')}>
      <Text style={styles.sampleLabel}>{t('next.title')}</Text>
      <Text style={styles.sampleKm}>70,000 {t('common.km')}</Text>
      <Text style={styles.sampleIn}>{t('next.inKm', { km: '1,200' })}</Text>
      <View style={styles.sampleParts}>
        {['Engine oil & oil filter', 'Air filter', 'Brake fluid'].map((n) => (
          <View key={n} style={styles.samplePart}>
            <PartIcon name={n} size={34} bare />
            <Text style={styles.samplePartText} numberOfLines={2}>{displayItemName(n)}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

export default function Welcome() {
  const { t } = useTranslation();
  const chosen = useLanguageChosen();
  if (chosen === null) return <View style={styles.container} />;
  if (!chosen) return <LanguageStart />;
  const other = i18n.language === 'ar' ? 'en' : 'ar';
  return (
    <SafeAreaView style={styles.container}>
      <Pressable style={styles.lang} onPress={() => setLanguage(other)} hitSlop={10} accessibilityRole="button">
        <Icon name="globe" size={15} color={colors.textMuted} />
        <Text style={styles.langText}>{other === 'en' ? 'English' : 'العربية'}</Text>
      </Pressable>
      <View style={styles.content}>
        <Text style={styles.wordmark}>carvalv</Text>
        <SampleCard />
        <Text style={styles.tagline}>{t('onboarding.welcomeHeadline')}</Text>
        <Text style={styles.sub}>{t('onboarding.welcomeSubheadline')}</Text>
      </View>
      <View style={styles.footer}>
        <View style={styles.trustRow}>
          <Text style={styles.trustDot}>●</Text>
          <Text style={styles.trustText}>{t('onboarding.welcomeTrust', { length: trialLabel(fallbackTrial()) })}</Text>
        </View>
        <Button label={t('onboarding.welcomeCta')} onPress={() => { track('setup_started'); router.push('/onboarding/car-details'); }} style={styles.btn} />
        <Pressable onPress={() => router.push('/auth?returning=1')} hitSlop={8}>
          <Text style={styles.signIn}>{t('onboarding.haveAccount')}</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.engineBlack, justifyContent: 'space-between' },
  content: { flex: 1, justifyContent: 'center', paddingHorizontal: spacing.lg },
  lang: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-end', paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  langText: { ...typography.body, color: colors.textMuted, fontSize: 14 },
  wordmark: {
    ...textStart,
    fontFamily: 'ChakraPetch_700Bold',
    fontSize: 36,
    color: colors.orange,
    letterSpacing: tracking(-1),
    marginBottom: spacing.lg,
  },
  sample: {
    backgroundColor: colors.surface, borderRadius: radii.lg, borderStartWidth: 4, borderStartColor: colors.orange,
    padding: spacing.lg, marginBottom: spacing.xl,
  },
  sampleLabel: { ...typography.label, color: colors.textMuted },
  sampleKm: { ...typography.title, color: colors.text, fontSize: 30, marginTop: 4 },
  sampleIn: { ...typography.body, color: colors.orange },
  sampleParts: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  samplePart: { flex: 1, alignItems: 'center', gap: 4, backgroundColor: colors.background, borderRadius: radii.md, paddingVertical: spacing.sm, paddingHorizontal: 4 },
  samplePartText: { ...typography.body, color: colors.text, fontSize: 12, lineHeight: 16, textAlign: 'center' },
  tagline: {
    ...textStart,
    fontFamily: 'ChakraPetch_700Bold',
    fontSize: 30,
    color: colors.iconWhite,
    lineHeight: 38,
    marginBottom: spacing.md,
  },
  sub: {
    ...typography.body,
    color: colors.textMuted,
    fontSize: 16,
    lineHeight: 24,
  },
  footer: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xl, gap: spacing.md },
  trustRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  trustDot: { color: colors.healthy, fontSize: 8 },
  trustText: { ...typography.label, color: colors.textMuted, fontSize: 12 },
  btn: {},
  signIn: { ...typography.body, color: colors.textMuted, fontSize: 14, textAlign: 'center', textDecorationLine: 'underline' },
});
