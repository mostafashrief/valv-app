import React, { useState } from 'react';
import { View, Text, StyleSheet, ActivityIndicator, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useTranslation } from 'react-i18next';
import * as FileSystem from 'expo-file-system/legacy';
import { useAuth } from '../../lib/auth-context';
import { useCar } from '../../lib/car-context';
import { supabase } from '../../lib/supabase';
import { Button } from '../../components/Button';
import { BackButton } from '../../components/BackButton';
import { colors, spacing, typography } from '../../constants/theme';
import { IconTile } from '../../components/Icon';

export default function UploadBooklet() {
  const { t } = useTranslation();
  const { session } = useAuth();
  const { activeCar } = useCar();
  const [uploading, setUploading] = useState(false);
  const [done, setDone] = useState(false);

  const handlePick = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert(t('itemDetail.photoPermissionTitle'), t('booklet.photoPermission'));
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsMultipleSelection: true,
      quality: 0.8,
    });

    if (result.canceled) return;

    setUploading(true);
    try {
      const { data: { session: s } } = await supabase.auth.getSession();
      const uploadedUrls: string[] = [];

      await Promise.all(result.assets.map(async (asset) => {
        const ext = (asset.uri.split('.').pop() ?? 'jpg').toLowerCase();
        const path = `booklets/${session?.user.id}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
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
        const { data: urlData } = supabase.storage.from('receipts').getPublicUrl(path);
        uploadedUrls.push(urlData.publicUrl);
      }));

      // Record the upload against the active car so we can reference it later
      if (activeCar && uploadedUrls.length > 0) {
        await supabase.from('booklet_uploads').insert({
          car_id: activeCar.id,
          user_id: session?.user.id,
          photo_urls: uploadedUrls,
          uploaded_at: new Date().toISOString(),
        });
      }

      setDone(true);
    } catch (err) {
      Alert.alert(t('itemDetail.uploadFailed'), String(err));
    } finally {
      setUploading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <BackButton />
      <View style={styles.content}>
        <View style={styles.emoji}><IconTile name="book-open" size={64} /></View>
        <Text style={styles.title}>{t('quiz.booklet.title')}</Text>
        <Text style={styles.subtitle}>{t('quiz.booklet.subtitle')}</Text>
        {done && (
          <View style={styles.successBadge}>
            <Text style={styles.successText}>{t('quiz.booklet.done')}</Text>
          </View>
        )}
      </View>
      <View style={styles.footer}>
        {uploading ? (
          <View style={styles.uploadingRow}>
            <ActivityIndicator color={colors.orange} />
            <Text style={styles.uploadingText}>{t('quiz.booklet.uploading')}</Text>
          </View>
        ) : done ? (
          <Button label={t('common.back')} onPress={() => router.back()} />
        ) : (
          <>
            <Button label={t('quiz.booklet.pick')} onPress={handlePick} />
            <Text style={styles.skip} onPress={() => router.back()}>{t('quiz.booklet.skip')}</Text>
          </>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background, justifyContent: 'space-between' },
  content: { flex: 1, justifyContent: 'center', paddingHorizontal: spacing.lg, alignItems: 'center' },
  emoji: { fontSize: 64, marginBottom: spacing.lg },
  title: { ...typography.title, color: colors.text, fontSize: 28, textAlign: 'center', marginBottom: spacing.sm },
  subtitle: { ...typography.body, color: colors.textMuted, textAlign: 'center' },
  successBadge: {
    marginTop: spacing.lg,
    backgroundColor: colors.healthy + '22',
    borderRadius: 8,
    padding: spacing.md,
  },
  successText: { ...typography.body, color: colors.healthy, textAlign: 'center' },
  footer: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xl, gap: spacing.md },
  uploadingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  uploadingText: { ...typography.body, color: colors.textMuted },
  skip: { ...typography.body, color: colors.textMuted, textAlign: 'center', paddingVertical: spacing.sm },
});
