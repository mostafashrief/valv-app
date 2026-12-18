import React from 'react';
import { fallbackTrial, trialLabel } from '../lib/trial';
import { track } from '../lib/analytics';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Button } from '../components/Button';
import { colors, spacing, typography } from '../constants/theme';

export default function Welcome() {
  const { t } = useTranslation();
  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        <Text style={styles.wordmark}>carvalv</Text>
        <Text style={styles.tagline}>{t('onboarding.welcomeHeadline')}</Text>
        <Text style={styles.sub}>{t('onboarding.welcomeSubheadline')}</Text>
      </View>
      <View style={styles.footer}>
        <View style={styles.trustRow}>
          <Text style={styles.trustDot}>●</Text>
          <Text style={styles.trustText}>{t('onboarding.welcomeTrust', { length: trialLabel(fallbackTrial()) })}</Text>
        </View>
        <Button label={t('onboarding.welcomeCta')} onPress={() => { track('setup_started'); router.push('/onboarding/car-details'); }} style={styles.btn} />
        <Pressable onPress={() => router.push('/auth')} hitSlop={8}>
          <Text style={styles.signIn}>{t('onboarding.haveAccount')}</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.engineBlack, justifyContent: 'space-between' },
  content: { flex: 1, justifyContent: 'center', paddingHorizontal: spacing.lg },
  wordmark: {
    fontFamily: 'ChakraPetch_700Bold',
    fontSize: 36,
    color: colors.orange,
    letterSpacing: -1,
    marginBottom: spacing.lg,
  },
  tagline: {
    fontFamily: 'ChakraPetch_700Bold',
    fontSize: 32,
    color: colors.iconWhite,
    lineHeight: 40,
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
