import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { setLanguage, type SupportedLanguage } from '../lib/i18n';
import { track } from '../lib/analytics';
import { colors, radii, spacing, tracking, typography } from '../constants/theme';

// Each language is written in itself, so it reads right whatever the phone is set to.
const OPTIONS: { lang: SupportedLanguage; name: string; hint: string }[] = [
  { lang: 'ar', name: 'العربية', hint: 'كمّل بالعربي' },
  { lang: 'en', name: 'English', hint: 'Continue in English' },
];

/** The very first screen: one tap picks the language. Asked once, changeable on welcome and in Profile. */
export function LanguageStart() {
  const [picked, setPicked] = useState<SupportedLanguage | null>(null);
  const pick = async (lang: SupportedLanguage) => {
    if (picked) return;
    setPicked(lang);
    track('language_chosen', { language: lang });
    try { await setLanguage(lang); } finally { setPicked(null); }
  };
  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.wordmark}>carvalv</Text>
      <Text style={styles.title}>اختار اللغة</Text>
      <Text style={styles.titleEn}>Choose your language</Text>
      <View style={styles.options}>
        {OPTIONS.map((o) => (
          <Pressable
            key={o.lang}
            style={({ pressed }) => [styles.option, (pressed || picked === o.lang) && styles.optionActive]}
            onPress={() => pick(o.lang)}
            disabled={!!picked}
            accessibilityRole="button"
            accessibilityLabel={o.hint}
          >
            {picked === o.lang
              ? <ActivityIndicator color={colors.orange} />
              : <><Text style={styles.name}>{o.name}</Text><Text style={styles.hint}>{o.hint}</Text></>}
          </Pressable>
        ))}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.engineBlack, justifyContent: 'center', paddingHorizontal: spacing.lg },
  wordmark: { fontFamily: 'ChakraPetch_700Bold', fontSize: 40, color: colors.orange, letterSpacing: tracking(-1), textAlign: 'center', marginBottom: spacing.xxl },
  title: { ...typography.title, color: colors.text, textAlign: 'center' },
  titleEn: { ...typography.body, color: colors.textMuted, fontSize: 16, textAlign: 'center', marginTop: 4, marginBottom: spacing.xl },
  options: { gap: spacing.md },
  option: {
    minHeight: 92, alignItems: 'center', justifyContent: 'center', gap: 4,
    backgroundColor: colors.surface, borderRadius: radii.lg, borderWidth: 1.5, borderColor: colors.border,
  },
  optionActive: { borderColor: colors.orange },
  name: { ...typography.title, color: colors.text, fontSize: 24, textAlign: 'center' },
  hint: { ...typography.body, color: colors.textMuted, fontSize: 14, textAlign: 'center' },
});
