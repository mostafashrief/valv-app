import React, { useState } from 'react';
import {
  View, Text, Pressable, StyleSheet, ActivityIndicator,
  TextInput, ScrollView, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { useTranslation } from 'react-i18next';
import { useQuiz } from '../../lib/quiz-context';
import { useAuth } from '../../lib/auth-context';
import { supabase } from '../../lib/supabase';
import { BackButton } from '../../components/BackButton';
import { Button } from '../../components/Button';
import { colors, radii, spacing, typography } from '../../constants/theme';
import { Icon, IconTile } from '../../components/Icon';

type Mode = null | 'photos' | 'text' | 'voice';

export default function QuizRecords() {
  const { t } = useTranslation();
  const { setDraft } = useQuiz();
  const { session } = useAuth();

  const [mode, setMode] = useState<Mode>(null);
  const [uploading, setUploading] = useState(false);
  const [textNote, setTextNote] = useState('');

  const goNext = async () => {
    // Map UI modes to HasRecords DB values
    const recordsValue: 'receipts' | 'booklet' | 'none' =
      mode === 'photos' ? 'receipts' :
      mode === 'text'   ? 'receipts' : // text note treated as having records
      'none';

    setDraft({ hasRecords: recordsValue });

    // Persist text note to profile notes column if user typed something
    if (mode === 'text' && textNote.trim() && session?.user) {
      await supabase.from('profiles').upsert(
        { user_id: session.user.id, service_notes: textNote.trim() },
        { onConflict: 'user_id' },
      );
    }

    router.push('/quiz/driving');
  };

  // ── Photo upload ──────────────────────────────────────────────────────────
  const handlePhotos = async () => {
    setMode('photos');
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsMultipleSelection: true,
      quality: 0.8,
    });
    if (result.canceled) return;

    setUploading(true);
    try {
      const { data: { session: s } } = await supabase.auth.getSession();
      await Promise.all(result.assets.map(async (asset) => {
        const ext = (asset.uri.split('.').pop() ?? 'jpg').toLowerCase();
        const path = `${session?.user.id}/records/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
        await FileSystem.uploadAsync(
          `https://fxziatkzwpzoyhuoumxk.supabase.co/storage/v1/object/receipts/${path}`,
          asset.uri,
          {
            httpMethod: 'POST',
            uploadType: FileSystem.FileSystemUploadType.MULTIPART,
            fieldName: 'file',
            mimeType: `image/${ext}`,
            headers: { Authorization: `Bearer ${s?.access_token}`, 'x-upsert': 'true' },
          }
        );
      }));
    } catch (e) {
      Alert.alert(t('itemDetail.uploadFailed'), String(e));
    } finally {
      setUploading(false);
    }
  };


  return (
    <SafeAreaView style={styles.container}>
      <BackButton />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <Text style={styles.step}>4 / 5</Text>
        <Text style={styles.title}>{t('intro.recordsTitle')}</Text>
        <Text style={styles.subtitle}>{t('intro.recordsSub')}</Text>

        {/* Option 1 — Upload photos */}
        <Pressable
          style={[styles.option, mode === 'photos' && styles.optionActive]}
          onPress={handlePhotos}
          disabled={uploading}
        >
          <View style={styles.optionLeft}>
            <IconTile name="camera" />
            <View>
              <Text style={[styles.optionLabel, mode === 'photos' && styles.optionLabelActive]}>
                {t('intro.optPhotos')}
              </Text>
              <Text style={styles.optionSub}>{t('intro.optPhotosSub')}</Text>
            </View>
          </View>
          {uploading && mode === 'photos' && <ActivityIndicator color={colors.orange} size="small" />}
          {mode === 'photos' && !uploading && <Icon name="check" size={16} color={colors.orange} />}
        </Pressable>

        {/* Option 2 — Type what you remember */}
        <Pressable
          style={[styles.option, mode === 'text' && styles.optionActive]}
          onPress={() => setMode(mode === 'text' ? null : 'text')}
        >
          <View style={styles.optionLeft}>
            <IconTile name="edit-3" />
            <View>
              <Text style={[styles.optionLabel, mode === 'text' && styles.optionLabelActive]}>
                {t('intro.optText')}
              </Text>
              <Text style={styles.optionSub}>{t('intro.optTextSub')}</Text>
            </View>
          </View>
        </Pressable>

        {mode === 'text' && (
          <TextInput
            style={styles.textArea}
            value={textNote}
            onChangeText={setTextNote}
            placeholder={t('intro.optTextEg')}
            placeholderTextColor={colors.textMuted}
            multiline
            numberOfLines={4}
            autoFocus
          />
        )}

        {/* Option 4 — Fresh start */}
        <Pressable
          style={[styles.option, mode === null && styles.optionFresh]}
          onPress={() => setMode(null)}
        >
          <View style={styles.optionLeft}>
            <IconTile name="rotate-ccw" color={colors.healthy} />
            <View>
              <Text style={[styles.optionLabel, mode === null && styles.optionLabelFresh]}>
                {t('intro.optFresh')}
              </Text>
              <Text style={styles.optionSub}>{t('intro.optFreshSub')}</Text>
            </View>
          </View>
          {mode === null && <Icon name="check" size={16} color={colors.orange} />}
        </Pressable>

        <View style={styles.footer}>
          <Button
            label={uploading ? t('intro.uploading') : t('intro.continue')}
            onPress={goNext}
            disabled={uploading}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scroll: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.xxl },
  step: { ...typography.label, color: colors.orange, marginBottom: spacing.sm },
  title: { ...typography.title, color: colors.text, fontSize: 28 },
  subtitle: { ...typography.body, color: colors.textMuted, marginTop: 4, marginBottom: spacing.lg },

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
  optionActive: { borderColor: colors.orange, backgroundColor: colors.orange + '12' },
  optionFresh: { borderColor: colors.healthy, backgroundColor: colors.healthy + '12' },
  optionLeft: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flex: 1 },
  optionEmoji: { fontSize: 22 },
  optionLabel: { ...typography.body, color: colors.text, fontWeight: '600', fontSize: 15 },
  optionLabelActive: { color: colors.orange },
  optionLabelFresh: { color: colors.healthy },
  optionSub: { ...typography.body, color: colors.textMuted, fontSize: 12, marginTop: 2 },
  check: { fontSize: 16, color: colors.orange },

  textArea: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.orange + '55',
    padding: spacing.md,
    color: colors.text,
    ...typography.body,
    fontSize: 15,
    minHeight: 100,
    marginBottom: spacing.sm,
    textAlignVertical: 'top',
  },

  optionDisabled: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    opacity: 0.5,
  },
  optionLabelDisabled: { ...typography.body, color: colors.textMuted, fontWeight: '600', fontSize: 15 },
  soonBadge: { ...typography.label, color: colors.textMuted, fontSize: 10 },

  footer: { marginTop: spacing.lg },
});
