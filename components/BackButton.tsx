import { Pressable, Text, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { colors, spacing, typography } from '../constants/theme';
import { BackChevron } from './Icon';

/** onPress: for screens with their own steps; by default it leaves the screen. */
export function BackButton({ onPress }: { onPress?: () => void } = {}) {
  const { t } = useTranslation();
  return (
    <Pressable style={styles.btn} onPress={onPress ?? (() => router.back())} accessibilityRole="button" hitSlop={8}>
      <View style={styles.row}>
        <BackChevron size={16} color={colors.textMuted} />
        <Text style={styles.text}>{t('common.back')}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: { alignSelf: 'flex-start', paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  text: { ...typography.label, color: colors.textMuted, fontSize: 14 },
});
