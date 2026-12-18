import React, { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, FlatList, Pressable,
  ActivityIndicator, Modal, TextInput, KeyboardAvoidingView, Platform, Alert, Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import * as ImagePicker from 'expo-image-picker';
import { colors, radii, spacing, typography } from '../../constants/theme';
import { supabase } from '../../lib/supabase';
import { useCar } from '../../lib/car-context';
import { useAuth } from '../../lib/auth-context';
import { calcItemStatus, sortByUrgency, type MaintenanceItemStatus } from '../../lib/maintenance';
import { scheduleMaintenceNotifications } from '../../lib/notifications';
import { parseUserInt } from '../../lib/numbers';
import type { MaintenanceItem, MaintenanceStatus } from '../../types/car';
import { Icon, CarIcon } from '../../components/Icon';
import { displayItemName } from '../../lib/itemNames';

const STATUS_COLOR: Record<MaintenanceStatus, string> = {
  overdue: colors.overdue,
  dueSoon: colors.dueSoon,
  healthy: colors.healthy,
};

// STATUS_LABEL built dynamically via t() in component

interface ItemRow {
  id: string;
  name: string;
  interval_km: number | null;
  interval_days: number | null;
  last_done_at_km: number | null;
  last_done_at: string | null;
  source: 'estimated' | 'verified';
}

function sourceBadge(source: string, t: (k: string, o?: any) => string): { label: string; color: string } | null {
  if (source === 'estimated') return { label: t('home.sourceEstimated'), color: colors.textMuted };
  if (source === 'oil') return { label: t('home.sourceOil'), color: colors.healthy };
  if (source.startsWith('manual:')) return { label: t('home.sourceManual', { brand: source.slice(7) }), color: colors.healthy };
  if (source && source !== 'verified') return { label: t('home.sourceOfficial', { brand: source }), color: colors.healthy };
  return null;
}

function ItemCard({ s, onPress, statusLabel, tapLabel }: {
  s: MaintenanceItemStatus;
  onPress: () => void;
  statusLabel: string;
  tapLabel: string;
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
        { borderLeftColor: accent, opacity: pressed ? 0.85 : 1 },
      ]}
      onPress={onPress}
    >
      <View style={styles.cardTop}>
        <View style={[styles.actionTag, { borderColor: actionColor + '66', backgroundColor: actionColor + (isInspect ? '1A' : '14') }]}>
          <Text style={[styles.actionTagText, { color: actionColor }]}>
            {isInspect ? t('home.actionInspect') : t('home.actionReplace')}
          </Text>
        </View>
        <Text style={[styles.cardName, isInspect && styles.cardNameInspect]}>{displayItemName(s.item.name)}</Text>
        <View style={[styles.badge, { backgroundColor: accent + '33' }]}>
          <Text style={[styles.badgeText, { color: accent }]}>{statusLabel}</Text>
        </View>
      </View>
      <Text style={styles.cardLine}>{s.overdueLine}</Text>
      <View style={styles.cardBottom}>
        {src && (
          <View style={[styles.sourceBadge, { backgroundColor: src.color + '22' }]}>
            <Text style={[styles.sourceBadgeText, { color: src.color }]}>{src.label}</Text>
          </View>
        )}
        <Text style={styles.tapHint}>{tapLabel}</Text>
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

  const [addVisible, setAddVisible] = useState(false);
  const [newItemName, setNewItemName] = useState('');
  const [newItemKm, setNewItemKm] = useState('');
  const [newItemDays, setNewItemDays] = useState('');

  useEffect(() => {
    if (!activeCar) { setLoading(false); return; }
    loadItems(activeCar.id, activeCar.current_mileage_km);
    loadStreak(activeCar.id);
  }, [activeCar]);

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

    const mapped: MaintenanceItem[] = (data as ItemRow[]).map((row) => ({
      id: row.id,
      name: row.name,
      intervalKm: row.interval_km ?? undefined,
      intervalDays: row.interval_days ?? undefined,
      lastDoneAtKm: row.last_done_at_km ?? undefined,
      lastDoneAtDate: row.last_done_at ? row.last_done_at.split('T')[0] : undefined,
      source: row.source,
    }));

    setStatuses(sortByUrgency(mapped.map((item) => calcItemStatus(item, currentKm))));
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

      const { data: urlData } = supabase.storage.from('receipts').getPublicUrl(fileName);

      // Call edge function
      const fnRes = await supabase.functions.invoke('parse-odometer', {
        body: { image_url: urlData.publicUrl },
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
    if (km < activeCar.current_mileage_km) {
      Alert.alert(t('home.mileageDownError'), t('home.mileageDownMessage', { mileage: activeCar.current_mileage_km.toLocaleString() }));
      return;
    }
    setSaving(true);
    const now = new Date().toISOString();
    const [updateRes] = await Promise.all([
      supabase.from('cars').update({ current_mileage_km: km, mileage_updated_at: now }).eq('id', activeCar.id),
      supabase.from('mileage_logs').insert({ car_id: activeCar.id, mileage_km: km, logged_at: now }),
    ]);
    setSaving(false);
    if (updateRes.error) { Alert.alert(t('errors.generic'), updateRes.error.message); return; }
    setLogVisible(false);
    reloadCars();
    loadStreak(activeCar.id);

    // Reschedule maintenance notifications with updated mileage
    const { data: items } = await supabase
      .from('maintenance_items')
      .select('*')
      .eq('car_id', activeCar.id);
    if (items) {
      const mapped: MaintenanceItem[] = items.map((row: any) => ({
        id: row.id,
        name: row.name,
        intervalKm: row.interval_km ?? undefined,
        intervalDays: row.interval_days ?? undefined,
        lastDoneAtKm: row.last_done_at_km ?? undefined,
        lastDoneAtDate: row.last_done_at ? row.last_done_at.split('T')[0] : undefined,
        source: row.source,
      }));
      scheduleMaintenceNotifications(mapped, km);
    }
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
      last_done_at_km: null,
      last_done_at: null,
      source: 'estimated',
    });
    setSaving(false);
    if (err) { Alert.alert(t('errors.generic'), err.message); return; }
    setAddVisible(false);
    setNewItemName(''); setNewItemKm(''); setNewItemDays('');
    refresh();
  };

  const overdueCount = statuses.filter((s) => s.status === 'overdue').length;
  const dueSoonCount = statuses.filter((s) => s.status === 'dueSoon').length;
  const isEstimated = statuses.length > 0 && statuses.every((s) => s.item.source === 'estimated');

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
            {activeCar ? activeCar.current_mileage_km.toLocaleString() : '—'} km
          </Text>
          {streak > 0 && (
            <View style={styles.streakRow}><CarIcon name="fire" size={14} color={colors.orange} /><Text style={styles.streak}>{t('home.streak', { count: streak })}</Text></View>
          )}
        </View>
        <Pressable style={styles.logBtn} onPress={openLogKm}>
          <Text style={styles.logBtnText}>{t('home.logKm')}</Text>
        </Pressable>
      </View>

      {isEstimated && (
        <Pressable style={styles.estimatedBanner} onPress={() => router.push('/item/upload-booklet')}>
          <Text style={styles.estimatedBannerText}>{t('home.estimatedBanner')}</Text>
        </Pressable>
      )}

      <View style={styles.summaryRow}>
        {overdueCount > 0 && (
          <View style={[styles.chip, { backgroundColor: colors.overdue + '22' }]}>
            <Text style={[styles.chipText, { color: colors.overdue }]}>{t('home.overdueCount', { count: overdueCount })}</Text>
          </View>
        )}
        {dueSoonCount > 0 && (
          <View style={[styles.chip, { backgroundColor: colors.dueSoon + '22' }]}>
            <Text style={[styles.chipText, { color: colors.dueSoon }]}>{t('home.dueSoonCount', { count: dueSoonCount })}</Text>
          </View>
        )}
        {overdueCount === 0 && dueSoonCount === 0 && !loading && (
          <Text style={styles.allClear}>{t('home.allClear')}</Text>
        )}
        {error && <Text style={[styles.chipText, { color: colors.overdue }]}>{error}</Text>}
      </View>

      {loading ? (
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
              tapLabel={t('home.tapToLog')}
            />
          )}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          onRefresh={refresh}
          refreshing={loading}
          ListFooterComponent={
            <Pressable style={styles.addItemBtn} onPress={() => setAddVisible(true)}>
              <Text style={styles.addItemText}>{t('home.addCustomItem')}</Text>
            </Pressable>
          }
        />
      )}

      {/* Log km modal */}
      <Modal visible={logVisible} transparent animationType="slide">
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.overlay}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>{t('home.updateMileageTitle')}</Text>
            <Text style={styles.sheetSub}>
              {t('home.updateMileageCurrent', { mileage: activeCar?.current_mileage_km.toLocaleString() })}
            </Text>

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
            <View style={styles.actions}>
              <Pressable style={styles.cancelBtn} onPress={() => setLogVisible(false)}>
                <Text style={styles.cancelText}>{t('common.cancel')}</Text>
              </Pressable>
              <Pressable style={styles.saveBtn} onPress={saveKm} disabled={saving || scanning}>
                <Text style={styles.saveText}>{saving ? t('common.loading') : t('home.updateMileageSave')}</Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Add custom item modal */}
      <Modal visible={addVisible} transparent animationType="slide">
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.overlay}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>{t('home.addCustomTitle')}</Text>
            <Text style={styles.sheetSub}>{t('home.addCustomSubtitle')}</Text>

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
            <View style={styles.actions}>
              <Pressable style={styles.cancelBtn} onPress={() => setAddVisible(false)}>
                <Text style={styles.cancelText}>{t('common.cancel')}</Text>
              </Pressable>
              <Pressable style={styles.saveBtn} onPress={saveCustomItem} disabled={saving}>
                <Text style={styles.saveText}>{saving ? t('common.loading') : t('home.addCustomCta')}</Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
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

  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxl },
  card: {
    backgroundColor: colors.surface, borderRadius: radii.md,
    borderLeftWidth: 4, padding: spacing.md, marginBottom: spacing.sm,
  },
  // Checks sit one step back: darker surface, lighter name weight.
  cardInspect: { backgroundColor: '#22221F' },
  cardNameInspect: { fontWeight: '500' },
  actionTag: {
    borderWidth: 1, borderRadius: radii.sm,
    paddingVertical: 2, paddingHorizontal: 6, marginRight: spacing.sm,
  },
  actionTagText: { ...typography.label, fontSize: 10, letterSpacing: 0.4 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardName: { ...typography.body, color: colors.text, fontWeight: '600', flex: 1 },
  badge: { borderRadius: radii.pill, paddingVertical: 2, paddingHorizontal: spacing.sm, marginLeft: spacing.sm },
  badgeText: { ...typography.label, fontSize: 10 },
  cardLine: { ...typography.body, color: colors.textMuted, marginTop: 4 },
  cardBottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 },
  estimated: { ...typography.label, color: colors.steel, fontSize: 9 },
  sourceBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    marginRight: 6,
  },
  sourceBadgeText: {
    fontSize: 9,
    fontWeight: '600',
    letterSpacing: 0.3,
  },
  tapHint: { ...typography.label, color: colors.orange, fontSize: 10, marginLeft: 'auto' },

  estimatedBanner: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderLeftWidth: 3,
    borderLeftColor: colors.orange,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  estimatedBannerText: { ...typography.body, color: colors.textMuted, fontSize: 13 },

  addItemBtn: { alignItems: 'center', paddingVertical: spacing.lg },
  addItemText: { ...typography.body, color: colors.textMuted },

  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.6)' },
  sheet: {
    backgroundColor: colors.carbon, borderTopLeftRadius: 20,
    borderTopRightRadius: 20, padding: spacing.lg, paddingBottom: 40,
  },
  sheetTitle: { ...typography.title, color: colors.text, fontSize: 20, marginBottom: 6 },
  sheetSub: { ...typography.body, color: colors.textMuted, marginBottom: spacing.lg },
  fieldLabel: { ...typography.label, color: colors.textMuted, marginBottom: 4 },
  fieldInput: {
    ...typography.body, color: colors.text,
    borderBottomWidth: 1.5, borderBottomColor: colors.border,
    paddingVertical: spacing.sm, marginBottom: spacing.md,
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
  },
  actions: { flexDirection: 'row', gap: spacing.sm },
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
