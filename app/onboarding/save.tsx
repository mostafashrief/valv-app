import React, { useEffect, useState } from 'react';
import { resetTo } from '../../lib/nav';
import { track } from '../../lib/analytics';
import { View, Text, StyleSheet, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/Button';
import { useAuth } from '../../lib/auth-context';
import { useCar } from '../../lib/car-context';
import { supabase } from '../../lib/supabase';
import { savePendingCar } from '../../lib/schedule';
import { colors, spacing, typography } from '../../constants/theme';

// Right after sign-in: saves the schedule they built before signing in, then
// asks for their details once (new users) or opens the app (returning users).
export default function SaveStep() {
  const { t } = useTranslation();
  const { session } = useAuth();
  const { reloadCars } = useCar();
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
    if (!session?.user) { resetTo('/'); return; }
    setError(null);
    const res = await savePendingCar(session.user.id);
    if ('error' in res) { setError(res.error); return; }
    track('car_saved', { additional_car: false });
    await reloadCars();
    const { data: profile } = await supabase
      .from('profiles').select('first_name, phone').eq('user_id', session.user.id).maybeSingle();
    resetTo(profile?.first_name && profile?.phone ? '/(tabs)' : '/quiz/name');
  };

  useEffect(() => { run(); }, []);

  return (
    <SafeAreaView style={styles.container}>
      {error ? (
        <View style={styles.center}>
          <Text style={styles.text}>{t('errors.generic')}</Text>
          <Text style={styles.muted}>{error}</Text>
          <Button label={t('common.tryAgain')} onPress={run} />
        </View>
      ) : (
        <View style={styles.center}>
          <ActivityIndicator color={colors.orange} size="large" />
          <Text style={styles.text}>{t('reveal.saving')}</Text>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: spacing.lg, gap: spacing.md },
  text: { ...typography.body, color: colors.text, fontSize: 16 },
  muted: { ...typography.body, color: colors.textMuted, fontSize: 13, textAlign: 'center' },
});
