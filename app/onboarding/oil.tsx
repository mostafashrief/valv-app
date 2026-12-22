import React from 'react';
import { track } from '../../lib/analytics';
import { Pressable, Text, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { OnboardingShell } from '../../components/OnboardingShell';
import { useOnboarding } from '../../lib/onboarding-context';
import { colors, radii, spacing, typography } from '../../constants/theme';
import { OIL_DEFAULT_REMIND_KM, gradeForUnsure, type OilGrade } from '../../lib/oil';
import { asksGearbox } from '../../data/cars-seed';

// One question everyone in Egypt can answer: "10,000 km oil or 5,000 km oil?"
export default function OilStep() {
  const { t } = useTranslation();
  const { draft, setDraft } = useOnboarding();

  const steps = asksGearbox(draft.brand, draft.model) ? 3 : 2;

  const choose = (grade: OilGrade | 'unsure') => {
    const g = grade === 'unsure' ? gradeForUnsure(draft.mileageKm ?? 0) : grade;
    setDraft({ oilRemindKm: OIL_DEFAULT_REMIND_KM[g] });
    track('oil_selected', { grade });
    router.push('/onboarding/schedule');
  };

  const Option = ({ title, sub, onPress }: { title: string; sub: string; onPress: () => void }) => (
    <Pressable style={styles.row} onPress={onPress}>
      <Text style={styles.rowText}>{title}</Text>
      <Text style={styles.rowSub}>{sub}</Text>
    </Pressable>
  );

  return (
    <OnboardingShell step={steps} totalSteps={steps} title={t('onboarding.oilTitle')} subtitle={t('onboarding.oilHint')}>
      <View>
        <Option title={t('onboarding.oil10k')} sub={t('onboarding.oil10kSub')} onPress={() => choose('10k')} />
        <Option title={t('onboarding.oil5k')} sub={t('onboarding.oil5kSub')} onPress={() => choose('5k')} />
        <Option title={t('onboarding.oilUnsure')} sub={t('onboarding.oilUnsureSub')} onPress={() => choose('unsure')} />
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
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.sm,
  },
  rowText: { ...typography.body, color: colors.text, fontSize: 17 },
  rowSub: { ...typography.body, color: colors.textMuted, fontSize: 13, marginTop: 2 },
});
