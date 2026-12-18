import React from 'react';
import { Pressable, Text, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { OnboardingShell } from '../../components/OnboardingShell';
import { useOnboarding } from '../../lib/onboarding-context';
import { colors, radii, spacing, typography } from '../../constants/theme';

// Asked only for older models often sold manual (ASK_GEARBOX in data/cars-seed.ts).
// "Automatic" keeps the inferred type (CVT / DSG / AT) from the schedule.
export default function GearboxStep() {
  const { t } = useTranslation();
  const { draft, setDraft } = useOnboarding();

  const choose = (manual: boolean) => {
    if (manual) setDraft({ transmission: 'manual' });
    else if (!draft.transmission || draft.transmission === 'manual') setDraft({ transmission: 'automatic' });
    router.push('/onboarding/done');
  };

  return (
    <OnboardingShell step={4} totalSteps={4} title={t('onboarding.gearboxTitle')} subtitle={t('onboarding.gearboxHint')}>
      <View>
        <Pressable style={styles.row} onPress={() => choose(false)}>
          <Text style={styles.rowText}>{t('onboarding.gearboxAuto')}</Text>
        </Pressable>
        <Pressable style={styles.row} onPress={() => choose(true)}>
          <Text style={styles.rowText}>{t('onboarding.gearboxManual')}</Text>
        </Pressable>
      </View>
    </OnboardingShell>
  );
}

const styles = StyleSheet.create({
  row: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.sm,
  },
  rowText: { ...typography.body, color: colors.text, fontSize: 17 },
});
