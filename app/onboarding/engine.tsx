import React, { useState } from 'react';
import { View, Text, Pressable, StyleSheet, ScrollView } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { OnboardingShell } from '../../components/OnboardingShell';
import { Button } from '../../components/Button';
import { useOnboarding } from '../../lib/onboarding-context';
import { colors, radii, spacing, typography } from '../../constants/theme';
import type { TransmissionType, TimingSystemType } from '../../types/car';
import { Icon } from '../../components/Icon';

const TRANSMISSIONS: { value: TransmissionType; label: string; sub: string }[] = [
  { value: 'automatic', label: 'setup.engineAt', sub: 'setup.engineAtSub' },
  { value: 'cvt',       label: 'setup.engineCvt', sub: 'setup.engineCvtSub' },
  { value: 'dsg',       label: 'setup.engineDsg', sub: 'setup.engineDsgSub' },
  { value: 'manual',    label: 'setup.engineManual', sub: 'setup.engineManualSub' },
];

const TIMING: { value: TimingSystemType; label: string; sub: string }[] = [
  { value: 'chain', label: 'setup.timingChain', sub: 'setup.timingChainSub' },
  { value: 'belt',  label: 'setup.timingBelt', sub: 'setup.timingBeltSub' },
  { value: 'unknown', label: 'setup.timingUnknown', sub: 'setup.timingUnknownSub' },
];

export default function EngineStep() {
  const { t } = useTranslation();
  const { setDraft } = useOnboarding();
  const [transmission, setTransmission] = useState<TransmissionType | null>(null);
  const [timingSystem, setTimingSystem] = useState<TimingSystemType | null>(null);

  const canContinue = transmission !== null && timingSystem !== null;

  const handleNext = () => {
    if (!canContinue) return;
    setDraft({ transmission, timingSystem });
    router.push('/onboarding/done');
  };

  return (
    <OnboardingShell
      step={5}
      totalSteps={6}
      title="{t('setup.engineTitle')}"
      subtitle="{t('setup.engineSubtitle')}"
      footer={<Button label={t('common.next')} onPress={handleNext} disabled={!canContinue} />}
    >
      <ScrollView showsVerticalScrollIndicator={false}>
        <Text style={styles.sectionLabel}>{t('setup.transmissionLabel')}</Text>
        {TRANSMISSIONS.map((opt) => (
          <Pressable
            key={opt.value}
            style={[styles.option, transmission === opt.value && styles.optionActive]}
            onPress={() => setTransmission(opt.value)}
          >
            <View style={styles.optionInner}>
              <Text style={[styles.optionLabel, transmission === opt.value && styles.optionLabelActive]}>
                {t(opt.label)}
              </Text>
              <Text style={styles.optionSub}>{t(opt.sub)}</Text>
            </View>
            {transmission === opt.value && <Icon name="check" size={16} color={colors.orange} />}
          </Pressable>
        ))}

        <Text style={[styles.sectionLabel, { marginTop: spacing.lg }]}>{t('setup.timingLabel')}</Text>
        {TIMING.map((opt) => (
          <Pressable
            key={opt.value}
            style={[styles.option, timingSystem === opt.value && styles.optionActive]}
            onPress={() => setTimingSystem(opt.value)}
          >
            <View style={styles.optionInner}>
              <Text style={[styles.optionLabel, timingSystem === opt.value && styles.optionLabelActive]}>
                {t(opt.label)}
              </Text>
              <Text style={styles.optionSub}>{t(opt.sub)}</Text>
            </View>
            {timingSystem === opt.value && <Icon name="check" size={16} color={colors.orange} />}
          </Pressable>
        ))}

        <Text style={styles.hint}>
          {t('setup.timingHint')}
        </Text>
      </ScrollView>
    </OnboardingShell>
  );
}

const styles = StyleSheet.create({
  sectionLabel: {
    ...typography.label,
    color: colors.textMuted,
    fontSize: 11,
    letterSpacing: 1,
    marginBottom: spacing.sm,
  },
  option: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  optionActive: {
    borderColor: colors.orange,
    backgroundColor: colors.orange + '12',
  },
  optionInner: { flex: 1 },
  optionLabel: {
    ...typography.body,
    color: colors.text,
    fontWeight: '600',
    fontSize: 15,
  },
  optionLabelActive: { color: colors.orange },
  optionSub: {
    ...typography.body,
    color: colors.textMuted,
    fontSize: 12,
    marginTop: 2,
  },
  check: { fontSize: 16, color: colors.orange, marginLeft: spacing.sm },
  hint: {
    ...typography.body,
    color: colors.textMuted,
    fontSize: 12,
    marginTop: spacing.md,
    marginBottom: spacing.xl,
    lineHeight: 18,
  },
});
