import React, { useCallback, useState } from 'react';
import { track } from '../../lib/analytics';
import {
  View, Text, StyleSheet, FlatList, Pressable,
  ActivityIndicator, TextInput, Alert, Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import * as ImagePicker from 'expo-image-picker';
import { colors, inputStart, radii, spacing, typography } from '../../constants/theme';
import { supabase } from '../../lib/supabase';
import { temporaryPhotoUrl } from '../../lib/photos';
import { useCar } from '../../lib/car-context';
import { useAuth } from '../../lib/auth-context';
import { KeyboardSheet } from '../../components/KeyboardScreen';
import { LogServiceSheet } from '../../components/LogServiceSheet';
import { NextServiceCard } from '../../components/NextServiceCard';
import { PartIcon } from '../../components/PartIcon';
import { YearSummaryCard } from '../../components/YearSummaryCard';
import { calcItemStatus, sortByUrgency, toItem, type MaintenanceItemStatus } from '../../lib/maintenance';
import { addMissingItems } from '../../lib/schedule';
import { parseUserInt } from '../../lib/numbers';
import type { MaintenanceStatus } from '../../types/car';
import { Icon, CarIcon } from '../../components/Icon';
import { displayItemName, isAdditive } from '../../lib/itemNames';

const STATUS_COLOR: Record<MaintenanceStatus, string> = {
  overdue: colors.overdue,
  dueSoon: colors.dueSoon,
  healthy: colors.healthy,
};

const fmt = (n: number) => n.toLocaleString('en-US');
/** More than this at once is probably a typo, so we ask. */
const BIG_KM_JUMP = 5000;

function sourceBadge(source: string, t: (k: string, o?: any) => string): { label: string; color: string } | null {
  if (source === 'estimated') return { label: t('home.sourceEstimated'), color: colors.textMuted };
  if (source === 'oil') return { label: t('home.sourceOil'), color: colors.healthy };
  if (source.startsWith('manual:')) return { label: t('home.sourceManual', { brand: source.slice(7) }), color: colors.healthy };
  if (source && source !== 'verified') return { label: t('home.sourceOfficial', { brand: source }), color: colors.healthy };
  return null;
}

function ItemCard({ s, onPress, statusLabel }: {
  s: MaintenanceItemStatus;
  onPress: () => void;
  statusLabel: string;
}) {
  const { t } = useTranslation();
  const accent = STATUS_COLOR[s.status];
  const src = sourceBadge(s.item.source ?? '', t);
  const isInspect = s.action === 'inspect';
  const actionColor = isInspect ? colors.actionInspect : colors.actionReplace;
  return (
    <Pressable
      style={({ pressed }) => [
        styles.card,
        isInspect && styles.cardInspect,
        s.status !== 'healthy' && { borderStartWidth: 4, borderStartColor: accent },
        { opacity: pressed ? 0.85 : 1 },
      ]}
      onPress={onPress}
    >
      <PartIcon name={s.item.name} />
      <View style={styles.cardBody}>
        <View style={styles.cardTop}>
          <Text style={[styles.cardName, isInspect && styles.cardNameInspect]}>{displayItemName(s.item.name)}</Text>
          {/* Only what needs attention gets a badge: fifteen green "OK"s hide the one red. */}
          {s.status !== 'healthy' && (
            <View style={[styles.badge, { backgroundColor: accent + '33' }]}>
              <Text style={[styles.badgeText, { color: accent }]}>{statusLabel}</Text>
            </View>
          )}
        </View>
        <Text style={[styles.cardLine, s.status !== 'healthy' && { color: accent }]}>{s.overdueLine}</Text>
        <Text style={styles.cardMeta}>
          <Text style={{ color: actionColor }}>{isInspect ? t('home.actionInspect') : isAdditive(s.item.name) ? t('home.actionAdd') : t('home.actionReplace')}</Text>
          {src ? `  ·  ${src.label}` : ''}
        </Text>
      </View>
    </Pressable>
  );
}

export default function Home() {
  const { t } = useTranslation();
  const router = useRouter();
  const { activeCar, reloadCars } = useCar();
  const { session } = useAuth();

  const STATUS_LABEL: Record<MaintenanceStatus, string> = {
    overdue: t('home.statusOverdue'),
    dueSoon: t('home.statusDueSoon'),
    healthy: t('home.statusOk'),
  };
  const [statuses, setStatuses] = useState<MaintenanceItemStatus[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [logVisible, setLogVisible] = useState(false);
  const [newMileage, setNewMileage] = useState('');
  const [saving, setSaving] = useState(false);

  // AI odometer
  const [scanning, setScanning] = useState(false);
  const [scannedPreview, setScannedPreview] = useState<string | null>(null);

  // Streak
  const [streak, setStreak] = useState(0);

  const [pastOpen, setPastOpen] = useState(false);
  const [addVisible, setAddVisible] = useState(false);
  const [newItemName, setNewItemName] = useState('');
  const [newItemKm, setNewItemKm] = useState('');
  const [newItemDays, setNewItemDays] = useState('');

  // On focus too: a service logged on an item page must show here straight away.
  useFocusEffect(useCallback(() => {
    if (!activeCar) { setLoading(false); return; }
    loadItems(activeCar.id, activeCar.current_mileage_km);
    loadStreak(activeCar.id);
  }, [activeCar]));

  const loadStreak = async (carId: string) => {
    const { data } = await supabase
      .from('mileage_logs')
      .select('logged_at')
      .eq('car_id', carId)
      .order('logged_at', { ascending: false });
    if (!data || data.length === 0) { setStreak(0); return; }

    // Count consecutive weeks (Mon–Sun) that have at least one log
    let count = 0;
    const now = new Date();
    // Get start of current week (Monday)
    const startOfWeek = (d: Date) => {
      const day = d.getDay(); // 0=Sun
      const diff = (day === 0 ? -6 : 1 - day);
      const s = new Date(d);
      s.setDate(s.getDate() + diff);
      s.setHours(0, 0, 0, 0);
      return s;
    };

    let weekStart = startOfWeek(now);
    for (let i = 0; i < 52; i++) {
      const weekEnd = new Date(weekStart);
      weekEnd.setDate(weekEnd.getDate() + 7);
      const hasLog = data.some((row) => {
        const d = new Date(row.logged_at);
        return d >= weekStart && d < weekEnd;
      });
      if (!hasLog && i > 0) break; // gap — stop streak
      if (hasLog) count++;
      weekStart = new Date(weekStart);
      weekStart.setDate(weekStart.getDate() - 7);
    }
    setStreak(count);
  };

  const loadItems = async (carId: string, currentKm: number) => {
    setLoading(true);
    setError(null);
    const { data, error: err } = await supabase
      .from('maintenance_items')
      .select('*')
      .eq('car_id', carId);
    if (err) { setError(err.message); setLoading(false); return; }

    if (await addMissingItems(carId, (data ?? []).map((r) => r.name)).catch(() => false)) return loadItems(carId, currentKm);

    setStatuses(sortByUrgency((data as Parameters<typeof toItem>[0][]).map((row) => calcItemStatus(toItem(row), currentKm))));
    setLoading(false);
  };

  const refresh = () => {
    if (activeCar) loadItems(activeCar.id, activeCar.current_mileage_km);
  };

  const openLogKm = () => {
    setNewMileage(activeCar ? String(activeCar.current_mileage_km) : '');
    setScannedPreview(null);
    setLogVisible(true);
  };

  const scanOdometer = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) { Alert.alert(t('home.scanPermission')); return; }

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 0.7,
      base64: false,
    });
    if (result.canceled || !result.assets[0]) return;

    const asset = result.assets[0];
    setScanning(true);
    setScannedPreview(asset.uri);

    try {
      // Upload to Supabase Storage
      // Scope uploads to the user's folder so files never collide or mix between accounts.
      const fileName = `${session?.user.id ?? 'anon'}/odometer/${Date.now()}.jpg`;
      const response = await fetch(asset.uri);
      const blob = await response.blob();
      const arrayBuffer = await blob.arrayBuffer();
      const { error: uploadError } = await supabase.storage
        .from('receipts')
        .upload(fileName, arrayBuffer, { contentType: 'image/jpeg' });
      if (uploadError) throw uploadError;

      const imageUrl = await temporaryPhotoUrl(fileName);
      if (!imageUrl) throw new Error('no photo link');

      // Call edge function
      const fnRes = await supabase.functions.invoke('parse-odometer', {
        body: { image_url: imageUrl },
      });
      if (fnRes.error) throw fnRes.error;
      const km: number | null = fnRes.data?.mileage_km ?? null;
      if (km && km > 0) {
        setNewMileage(String(km));
      } else {
        Alert.alert(t('home.scanUnreadable'), t('home.scanManual'));
      }
    } catch {
      Alert.alert(t('home.scanFailed'), t('home.scanManual'));
    } finally {
      setScanning(false);
    }
  };

  const saveKm = async () => {
    if (!activeCar) return;
    const km = parseUserInt(newMileage);
    if (isNaN(km) || km <= 0) { Alert.alert(t('home.mileageInvalid')); return; }
    const change = km - activeCar.current_mileage_km;
    const ask = (title: string, message: string, yes: string) => Alert.alert(title, message, [
      { text: t('common.cancel'), style: 'cancel' },
      { text: yes, onPress: () => writeKm(km) },
    ]);
    // A typo (640,000 instead of 64,000) used to be permanent: km could never go down again.
    if (change < 0) {
      ask(t('home.kmLowerTitle'), t('home.kmLowerMessage', { from: fmt(activeCar.current_mileage_km), to: fmt(km) }), t('home.kmLowerYes'));
      return;
    }
    if (change > BIG_KM_JUMP) {
      ask(t('home.kmJumpTitle', { km: fmt(change) }), t('home.kmJumpMessage', { from: fmt(activeCar.current_mileage_km), to: fmt(km) }), t('home.kmJumpYes'));
      return;
    }
    await writeKm(km);
  };

  const writeKm = async (km: number) => {
    if (!activeCar) return;
    setSaving(true);
    const now = new Date().toISOString();
    const [updateRes] = await Promise.all([
      supabase.from('cars').update({ current_mileage_km: km, mileage_updated_at: now }).eq('id', activeCar.id),
      supabase.from('mileage_logs').insert({ car_id: activeCar.id, mileage_km: km, logged_at: now }),
    ]);
    setSaving(false);
    if (updateRes.error) { Alert.alert(t('errors.generic'), updateRes.error.message); return; }
    track('km_logged', { scanned: !!scannedPreview });
    setLogVisible(false);
    reloadCars();
    loadStreak(activeCar.id);
  };

  const saveCustomItem = async () => {
    if (!activeCar) return;
    if (!newItemName.trim()) { Alert.alert(t('home.addCustomNameError')); return; }
    const km = newItemKm ? parseUserInt(newItemKm) : null;
    const days = newItemDays ? parseUserInt(newItemDays) : null;
    if (Number.isNaN(km) || Number.isNaN(days)) { Alert.alert(t('home.mileageInvalid')); return; }
    if (!km && !days) { Alert.alert(t('home.addCustomIntervalError')); return; }

    setSaving(true);
    const { error: err } = await supabase.from('maintenance_items').insert({
      car_id: activeCar.id,
      name: newItemName.trim(),
      interval_km: km,
      interval_days: days,
      // Counts from today. Left empty, a days-only item never came due at all.
      last_done_at_km: km ? activeCar.current_mileage_km : null,
      last_done_at: new Date().toISOString(),
      source: 'verified', // their own number, not our estimate
    });
    setSaving(false);
    if (err) { Alert.alert(t('errors.generic'), err.message); return; }
    setAddVisible(false);
    setNewItemName(''); setNewItemKm(''); setNewItemDays('');
    refresh();
  };

  const overdueCount = statuses.filter((s) => s.status === 'overdue').length;
  const dueSoonCount = statuses.filter((s) => s.status === 'dueSoon').length;
  const isEstimated = statuses.length > 0 && statuses.every((s) => ['estimated', 'oil', 'verified'].includes(s.item.source));

  if (!activeCar && !loading) {
    return (
      <SafeAreaView style={[styles.container, styles.center]}>
        <Text style={styles.emptyText}>{t('home.noCar')}</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <View>
          <Text style={styles.carLabel}>
            {activeCar ? `${activeCar.brand} ${activeCar.model} · ${activeCar.year}` : '…'}
          </Text>
          <Text style={styles.mileage}>
            {activeCar ? activeCar.current_mileage_km.toLocaleString('en-US') : '—'} {t('common.km')}
          </Text>
          {streak > 0 && (
            <View style={styles.streakRow}><CarIcon name="fire" size={14} color={colors.orange} /><Text style={styles.streak}>{t('home.streak', { count: streak })}</Text></View>
          )}
        </View>
        <Pressable style={styles.logBtn} onPress={openLogKm}>
          <Text style={styles.logBtnText}>{t('home.logKm')}</Text>
        </Pressable>
      </View>

      {error && <Text style={[styles.chipText, { color: colors.overdue, marginHorizontal: spacing.lg }]}>{error}</Text>}

      {loading && statuses.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.orange} size="large" />
        </View>
      ) : (
        <FlatList
          data={statuses}
          keyExtractor={(s) => s.item.id}
          renderItem={({ item: s }) => (
            <ItemCard
              s={s}
              onPress={() => router.push(`/item/${s.item.id}`)}
              statusLabel={STATUS_LABEL[s.status]}
            />
          )}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          onRefresh={refresh}
          refreshing={loading}
          ListHeaderComponent={activeCar && statuses.length > 0 ? (
            <>
              <NextServiceCard statuses={statuses} car={activeCar} onChanged={() => { reloadCars(); refresh(); }} />
              <YearSummaryCard car={activeCar} onLogPast={() => setPastOpen(true)} />
              {isEstimated && (
                <Pressable style={styles.estimatedBanner} onPress={() => router.push('/item/upload-booklet')}>
                  <Icon name="book-open" size={18} color={colors.orange} />
                  <Text style={styles.estimatedBannerText}>{t('home.estimatedBanner')}</Text>
                </Pressable>
              )}
              <Text style={styles.listTitle}>{t('home.allItems')}</Text>
            </>
          ) : null}
          ListFooterComponent={
            <Pressable style={styles.addItemBtn} onPress={() => setAddVisible(true)}>
              <Text style={styles.addItemText}>{t('home.addCustomItem')}</Text>
            </Pressable>
          }
        />
      )}

      {activeCar && (
        <LogServiceSheet
          visible={pastOpen}
          onClose={() => setPastOpen(false)}
          onSaved={() => { reloadCars(); refresh(); }}
          car={activeCar}
          items={statuses.map((s) => ({ id: s.item.id, name: s.item.name }))}
          via="home"
        />
      )}

      {/* Log km modal */}
      <KeyboardSheet
        visible={logVisible}
        onClose={() => setLogVisible(false)}
        title={t('home.updateMileageTitle')}
        subtitle={t('home.updateMileageCurrent', { mileage: activeCar?.current_mileage_km.toLocaleString('en-US') })}
        footer={
          <>
              <Pressable style={styles.cancelBtn} onPress={() => setLogVisible(false)}>
                <Text style={styles.cancelText}>{t('common.cancel')}</Text>
              </Pressable>
              <Pressable style={styles.saveBtn} onPress={saveKm} disabled={saving || scanning}>
                <Text style={styles.saveText}>{saving ? t('common.loading') : t('home.updateMileageSave')}</Text>
              </Pressable>
          </>
        }
      >
            {/* Scan button */}
            <Pressable style={styles.scanBtn} onPress={scanOdometer} disabled={scanning}>
              {scannedPreview ? (
                <Image source={{ uri: scannedPreview }} style={styles.scanPreview} resizeMode="cover" />
              ) : null}
              {!scannedPreview && <Icon name={scanning ? 'loader' : 'camera'} size={16} color={colors.textMuted} />}
              <Text style={styles.scanBtnText}>
                {scanning ? t('home.scanReading') : scannedPreview ? t('home.scanRetake') : t('home.scanCta')}
              </Text>
            </Pressable>

            <TextInput
              style={styles.kmInput}
              value={newMileage}
              onChangeText={setNewMileage}
              keyboardType="numeric"
              placeholder={t('home.updateMileagePlaceholder')}
              placeholderTextColor={colors.steel}
            />
      </KeyboardSheet>

      {/* Add custom item modal */}
      <KeyboardSheet
        visible={addVisible}
        onClose={() => setAddVisible(false)}
        title={t('home.addCustomTitle')}
        subtitle={t('home.addCustomSubtitle')}
        footer={
          <>
              <Pressable style={styles.cancelBtn} onPress={() => setAddVisible(false)}>
                <Text style={styles.cancelText}>{t('common.cancel')}</Text>
              </Pressable>
              <Pressable style={styles.saveBtn} onPress={saveCustomItem} disabled={saving}>
                <Text style={styles.saveText}>{saving ? t('common.loading') : t('home.addCustomCta')}</Text>
              </Pressable>
          </>
        }
      >
            <Text style={styles.fieldLabel}>{t('home.addCustomName')}</Text>
            <TextInput
              style={styles.fieldInput}
              value={newItemName}
              onChangeText={setNewItemName}
              placeholder={t('home.addCustomNamePlaceholder')}
              placeholderTextColor={colors.steel}
              autoFocus
            />
            <Text style={styles.fieldLabel}>{t('home.addCustomKm')}</Text>
            <TextInput
              style={styles.fieldInput}
              value={newItemKm}
              onChangeText={setNewItemKm}
              keyboardType="numeric"
              placeholder={t('home.addCustomKmPlaceholder')}
              placeholderTextColor={colors.steel}
            />
            <Text style={styles.fieldLabel}>{t('home.addCustomDays')}</Text>
            <TextInput
              style={styles.fieldInput}
              value={newItemDays}
              onChangeText={setNewItemDays}
              keyboardType="numeric"
              placeholder={t('home.addCustomDaysPlaceholder')}
              placeholderTextColor={colors.steel}
            />
      </KeyboardSheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyText: { ...typography.body, color: colors.textMuted },

  header: {
    flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between',
    paddingHorizontal: spacing.lg, paddingTop: spacing.lg, paddingBottom: spacing.md,
  },
  carLabel: { ...typography.label, color: colors.textMuted },
  mileage: { ...typography.monoLarge, color: colors.text, marginTop: 2 },
  streakRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  streak: { ...typography.label, color: colors.orange, fontSize: 12 },
  logBtn: {
    backgroundColor: colors.orange, borderRadius: radii.pill,
    paddingVertical: spacing.sm, paddingHorizontal: spacing.md,
  },
  logBtnText: { ...typography.button, color: colors.engineBlack, fontSize: 14 },

  summaryRow: {
    flexDirection: 'row', gap: spacing.sm,
    paddingHorizontal: spacing.lg, paddingBottom: spacing.md,
  },
  chip: { borderRadius: radii.pill, paddingVertical: 4, paddingHorizontal: spacing.md },
  chipText: { ...typography.label, fontSize: 12 },
  allClear: { ...typography.body, color: colors.healthy, fontWeight: '600' },

  listTitle: { ...typography.title, color: colors.text, fontSize: 20, marginBottom: spacing.md },
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxl },
  card: {
    backgroundColor: colors.surface, borderRadius: radii.md,
    padding: spacing.md, marginBottom: spacing.sm,
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
  },
  // Checks sit one step back: darker surface, lighter name weight.
  cardInspect: { backgroundColor: '#22221F' },
  cardNameInspect: { fontWeight: '500' },
  cardBody: { flex: 1 },
  cardMeta: { ...typography.body, color: colors.textMuted, fontSize: 12, marginTop: 4 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardName: { ...typography.body, color: colors.text, fontWeight: '600', flex: 1 },
  badge: { borderRadius: radii.pill, paddingVertical: 2, paddingHorizontal: spacing.sm, marginLeft: spacing.sm },
  badgeText: { ...typography.label, fontSize: 10 },
  cardLine: { ...typography.body, color: colors.textMuted, marginTop: 4 },
  estimatedBanner: {
    marginBottom: spacing.lg,
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    padding: spacing.md,
  },
  estimatedBannerText: { ...typography.body, color: colors.text, fontSize: 14, lineHeight: 20, flex: 1 },

  addItemBtn: { alignItems: 'center', paddingVertical: spacing.lg },
  addItemText: { ...typography.button, color: colors.orange, fontSize: 15 },

  fieldLabel: { ...typography.label, color: colors.textMuted, marginBottom: 4 },
  fieldInput: {
    ...typography.body, color: colors.text,
    borderBottomWidth: 1.5, borderBottomColor: colors.border,
    paddingVertical: spacing.sm, marginBottom: spacing.md,
    ...inputStart,
  },
  scanBtn: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    borderWidth: 1.5, borderColor: colors.border, borderRadius: radii.md,
    paddingVertical: spacing.sm, paddingHorizontal: spacing.md,
    marginBottom: spacing.md,
  },
  scanPreview: { width: 48, height: 36, borderRadius: 4 },
  scanBtnText: { ...typography.body, color: colors.textMuted, fontSize: 14 },
  kmInput: {
    ...typography.mono, fontSize: 28, color: colors.text,
    borderBottomWidth: 2, borderBottomColor: colors.orange,
    paddingVertical: spacing.sm, marginBottom: spacing.lg,
    ...inputStart,
  },
  cancelBtn: {
    flex: 1, borderWidth: 1, borderColor: colors.border,
    borderRadius: radii.pill, paddingVertical: spacing.md, alignItems: 'center',
  },
  cancelText: { ...typography.button, color: colors.textMuted },
  saveBtn: {
    flex: 1, backgroundColor: colors.orange,
    borderRadius: radii.pill, paddingVertical: spacing.md, alignItems: 'center',
  },
  saveText: { ...typography.button, color: colors.engineBlack },
});
