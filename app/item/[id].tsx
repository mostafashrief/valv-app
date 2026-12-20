import React, { useCallback, useEffect, useState } from 'react';
import { track } from '../../lib/analytics';
import {
  View, Text, StyleSheet, FlatList, Pressable, ActivityIndicator,
  Modal, TextInput, KeyboardAvoidingView, Platform, Alert, ScrollView, Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { useTranslation } from 'react-i18next';
import { colors, radii, spacing, typography } from '../../constants/theme';
import { supabase } from '../../lib/supabase';
import { temporaryPhotoUrl } from '../../lib/photos';
import { PrivatePhoto } from '../../components/PrivatePhoto';
import { useCar } from '../../lib/car-context';
import { calcItemStatus } from '../../lib/maintenance';
import type { MaintenanceItem, MaintenanceStatus } from '../../types/car';
import { parseUserInt, toLatinDigits } from '../../lib/numbers';
import { BackChevron, Icon } from '../../components/Icon';
import { displayItemName } from '../../lib/itemNames';
import { OIL_REMIND_CHOICES, OIL_SOURCE, isEngineOilItem } from '../../lib/oil';

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL!;
const PARSE_RECEIPT_FN = `${SUPABASE_URL}/functions/v1/parse-receipt`;

const STATUS_COLOR: Record<MaintenanceStatus, string> = {
  overdue: colors.overdue,
  dueSoon: colors.dueSoon,
  healthy: colors.healthy,
};
const STATUS_LABEL_KEY: Record<MaintenanceStatus, string> = {
  overdue: 'home.statusOverdue',
  dueSoon: 'home.statusDueSoon',
  healthy: 'home.statusOk',
};
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

interface ServiceLog {
  id: string;
  done_at_km: number | null;
  done_at: string;
  cost_egp: number | null;
  notes: string | null;
  receipt_url: string | null;
}

export default function ItemDetail() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { activeCar, reloadCars } = useCar();

  const [item, setItem] = useState<MaintenanceItem | null>(null);
  const [logs, setLogs] = useState<ServiceLog[]>([]);
  const [loading, setLoading] = useState(true);

  // Log modal
  const [logVisible, setLogVisible] = useState(false);
  const [editingLogId, setEditingLogId] = useState<string | null>(null);
  const [doneAtKm, setDoneAtKm] = useState('');
  const [doneAtDate, setDoneAtDate] = useState('');
  const [costEgp, setCostEgp] = useState('');
  const [notes, setNotes] = useState('');
  const [receiptUri, setReceiptUri] = useState<string | null>(null);   // photo just picked, on this phone
  const [receiptPath, setReceiptPath] = useState<string | null>(null); // saved photo, in private storage
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    if (!id) return;
    setLoading(true);

    const [{ data: itemData }, { data: logData }] = await Promise.all([
      supabase.from('maintenance_items').select('*').eq('id', id).single(),
      supabase.from('service_logs').select('*').eq('item_id', id).order('done_at', { ascending: false }),
    ]);

    if (itemData) {
      setItem({
        id: itemData.id,
        name: itemData.name,
        intervalKm: itemData.interval_km ?? undefined,
        intervalDays: itemData.interval_days ?? undefined,
        lastDoneAtKm: itemData.last_done_at_km ?? undefined,
        lastDoneAtDate: itemData.last_done_at ? itemData.last_done_at.split('T')[0] : undefined,
        source: itemData.source,
      });
    }

    setLogs((logData ?? []) as ServiceLog[]);
    setLoading(false);
  }, [id]);

  useEffect(() => { loadData(); }, [loadData]);

  const openLog = (existing?: ServiceLog) => {
    setEditingLogId(existing?.id ?? null);
    setDoneAtKm(existing?.done_at_km != null ? String(existing.done_at_km) : String(activeCar?.current_mileage_km ?? ''));
    setDoneAtDate(existing ? existing.done_at.split('T')[0] : new Date().toISOString().split('T')[0]);
    setCostEgp(existing?.cost_egp != null ? String(existing.cost_egp) : '');
    setNotes(existing?.notes ?? '');
    setReceiptUri(null);
    setReceiptPath(existing?.receipt_url ?? null);
    setLogVisible(true);
  };

  // ── Receipt upload + AI parse ─────────────────────────────────────────────
  const pickAndParseReceipt = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) { Alert.alert(t('itemDetail.photoPermissionTitle'), t('itemDetail.photoPermission')); return; }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.7,
    });
    if (result.canceled || !result.assets[0]) return;

    const asset = result.assets[0];
    setReceiptUri(asset.uri);
    setParsing(true);

    try {
      const rawExt = (asset.uri.split('.').pop() ?? 'jpg').toLowerCase();
      const ext = rawExt === 'jpg' ? 'jpeg' : rawExt; // "image/jpg" is not a valid MIME type
      const { data: { session: s } } = await supabase.auth.getSession();
      // Scoped to the user's folder so receipts never collide or mix between accounts.
      const path = `${s?.user.id ?? 'anon'}/receipts/${Date.now()}.${rawExt}`;
      const uploadRes = await FileSystem.uploadAsync(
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
      if (uploadRes.status >= 400) throw new Error(uploadRes.body);

      setReceiptPath(path);
      const imageUrl = await temporaryPhotoUrl(path);
      if (!imageUrl) return; // the photo is saved; only the auto-fill is skipped

      // Call AI parse function
      const res = await fetch(PARSE_RECEIPT_FN, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${s?.access_token}`,
        },
        body: JSON.stringify({ image_url: imageUrl }),
      });

      if (res.ok) {
        const parsed = await res.json();
        if (parsed.done_at_km) setDoneAtKm(String(parsed.done_at_km));
        if (parsed.done_at_date) setDoneAtDate(parsed.done_at_date);
        if (parsed.cost_egp) setCostEgp(String(parsed.cost_egp));
        if (parsed.notes) setNotes(parsed.notes);
      }
    } catch (err) {
      console.error('[receipt] upload/parse failed:', err);
      Alert.alert(t('itemDetail.uploadFailed'), t('itemDetail.uploadFailedMessage'));
    } finally {
      setParsing(false);
    }
  };

  // ── Save service log ──────────────────────────────────────────────────────
  const saveLog = async () => {
    if (!item || !activeCar) return;
    const km = doneAtKm ? parseUserInt(doneAtKm) : null;
    const cost = costEgp ? parseFloat(toLatinDigits(costEgp).replace(/[,\s]/g, '')) : null;

    if (km !== null && isNaN(km)) { Alert.alert(t('home.mileageInvalid')); return; }
    if (cost !== null && (isNaN(cost) || cost < 0)) { Alert.alert(t('itemDetail.invalidCost')); return; }

    const logDate = toLatinDigits(doneAtDate.trim()) || new Date().toISOString().split('T')[0];
    // An invalid date made `new Date(...).toISOString()` throw and the save crash.
    if (!DATE_RE.test(logDate) || isNaN(new Date(logDate).getTime())) {
      Alert.alert(t('itemDetail.invalidDate'));
      return;
    }
    if (new Date(logDate).getTime() > Date.now() + 86_400_000) {
      Alert.alert(t('itemDetail.futureDate'));
      return;
    }

    setSaving(true);

    const logPayload = {
      done_at_km: km,
      done_at: logDate,
      cost_egp: cost,
      notes: notes || null,
      receipt_url: receiptPath,
    };

    const logOp = editingLogId
      ? supabase.from('service_logs').update(logPayload).eq('id', editingLogId)
      : supabase.from('service_logs').insert({ ...logPayload, car_id: activeCar.id, item_id: item.id });

    const { error: logErr } = await logOp;
    if (logErr) { setSaving(false); Alert.alert(t('errors.generic'), logErr.message); return; }

    // "Last done" = the most recent record, not whichever one was saved last.
    // Editing an old record used to overwrite it and reset the countdown.
    const { data: allLogs } = await supabase
      .from('service_logs')
      .select('done_at, done_at_km')
      .eq('item_id', item.id)
      .order('done_at', { ascending: false })
      .limit(1);
    const latest = allLogs?.[0];
    const { error: itemErr } = await supabase.from('maintenance_items').update({
      last_done_at_km: latest?.done_at_km ?? km ?? activeCar.current_mileage_km,
      last_done_at: new Date(latest?.done_at ?? logDate).toISOString(),
    }).eq('id', item.id);

    // A service logged above the car's current reading means the odometer moved on.
    if (km != null && km > activeCar.current_mileage_km) {
      await supabase.from('cars').update({
        current_mileage_km: km, mileage_updated_at: new Date().toISOString(),
      }).eq('id', activeCar.id);
    }

    setSaving(false);
    if (itemErr) { Alert.alert(t('errors.generic'), itemErr.message); return; }
    track('service_logged', { via: 'item', items: 1, has_cost: cost != null, has_receipt: !!receiptPath, edit: !!editingLogId });
    setLogVisible(false);
    loadData();
    reloadCars();
  };

  // Oil reminder: the user picks any km (we only remind). Applies to every oil-change
  // item of this car (oil, filter, drain plug seal) so they stay in step.
  const applyOilReminder = async (km: number) => {
    if (!activeCar) return;
    const { data: carItems } = await supabase.from('maintenance_items').select('id, name').eq('car_id', activeCar.id);
    const ids = (carItems ?? []).filter((r: any) => isEngineOilItem(r.name)).map((r: any) => r.id);
    if (ids.length === 0) return;
    track('oil_reminder_changed', { km });
    const { error: err } = await supabase.from('maintenance_items').update({ interval_km: km, source: OIL_SOURCE }).in('id', ids);
    if (err) { Alert.alert(t('errors.generic'), err.message); return; }
    loadData();
  };

  const changeOilReminder = () => {
    Alert.alert(t('itemDetail.oilRemindTitle'), undefined, [
      ...OIL_REMIND_CHOICES.map((km) => ({ text: `${km.toLocaleString('en-US')} km`, onPress: () => applyOilReminder(km) })),
      {
        text: t('itemDetail.oilCustom'),
        onPress: () => Alert.prompt(t('itemDetail.oilCustomPrompt'), undefined, (v?: string) => {
          const n = parseUserInt(v ?? '');
          if (Number.isNaN(n) || n < 1000 || n > 30000) { Alert.alert(t('itemDetail.oilInvalid')); return; }
          applyOilReminder(n);
        }, 'plain-text', '', 'number-pad'),
      },
      { text: t('common.cancel'), style: 'cancel' as const },
    ]);
  };

  if (loading || !item) {
    return (
      <SafeAreaView style={[styles.container, styles.center]}>
        <ActivityIndicator color={colors.orange} size="large" />
      </SafeAreaView>
    );
  }

  const status = activeCar ? calcItemStatus(item, activeCar.current_mileage_km) : null;
  const accent = status ? STATUS_COLOR[status.status] : colors.textMuted;
  const totalSpent = logs.reduce((sum, l) => sum + (l.cost_egp ?? 0), 0);

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <BackChevron />
        </Pressable>
        <View style={styles.headerInfo}>
          <Text style={styles.itemName}>{displayItemName(item.name)}</Text>
          {status && (
            <View style={[styles.statusBadge, { backgroundColor: accent + '22' }]}>
              <Text style={[styles.statusBadgeText, { color: accent }]}>
                {t(STATUS_LABEL_KEY[status.status])}
              </Text>
            </View>
          )}
        </View>
      </View>

      {/* Status card */}
      {status && (
        <View style={[styles.statusCard, { borderLeftColor: accent }]}>
          <Text style={styles.statusLine}>{status.overdueLine || t('itemDetail.upToDate')}</Text>
          {item.intervalKm && (
            <Text style={styles.statusSub}>{t('itemDetail.everyKm', { km: item.intervalKm.toLocaleString('en-US') })}</Text>
          )}
          {isEngineOilItem(item.name) && (
            <Pressable onPress={changeOilReminder} style={styles.oilBtn}>
              <Text style={styles.oilBtnText}>{t('itemDetail.oilChange')}</Text>
            </Pressable>
          )}
          {item.intervalDays && (
            <Text style={styles.statusSub}>{t('itemDetail.everyDays', { count: item.intervalDays })}</Text>
          )}
          {totalSpent > 0 && (
            <Text style={styles.statusSub}>{t('itemDetail.totalSpent', { amount: totalSpent.toLocaleString('en-US') })}</Text>
          )}
        </View>
      )}

      {/* History */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionLabel}>{t('itemDetail.serviceHistory')}</Text>
      </View>

      {logs.length === 0 ? (
        <View style={styles.emptyHistory}>
          <Text style={styles.emptyText}>{t('itemDetail.noHistory')}</Text>
        </View>
      ) : (
        <FlatList
          data={logs}
          keyExtractor={(l) => l.id}
          contentContainerStyle={styles.logList}
          renderItem={({ item: log }) => (
            <View style={styles.logCard}>
              <View style={styles.logRow}>
                <View>
                  <Text style={styles.logDate}>{log.done_at.split('T')[0]}</Text>
                  {log.done_at_km != null && (
                    <Text style={styles.logKm}>{log.done_at_km.toLocaleString()} {t('common.km')}</Text>
                  )}
                </View>
                <View style={styles.logRight}>
                  {log.cost_egp != null && (
                    <Text style={styles.logCost}>{log.cost_egp.toLocaleString()} EGP</Text>
                  )}
                  <Pressable style={styles.editBtn} onPress={() => openLog(log)}>
                    <Text style={styles.editBtnText}>{t('common.edit')}</Text>
                  </Pressable>
                </View>
              </View>
              {log.notes && <Text style={styles.logNotes}>{log.notes}</Text>}
              {log.receipt_url && (
                <PrivatePhoto path={log.receipt_url} style={styles.receiptThumb} />
              )}
            </View>
          )}
        />
      )}

      {/* Log service FAB */}
      <Pressable style={styles.fab} onPress={() => openLog()}>
        <Text style={styles.fabText}>{t('itemDetail.logService')}</Text>
      </Pressable>

      {/* Log modal */}
      <Modal visible={logVisible} transparent animationType="slide">
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.overlay}
        >
          <ScrollView style={styles.sheet} contentContainerStyle={{ paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
            <Text style={styles.sheetTitle}>{displayItemName(item.name)}</Text>
            <Text style={styles.sheetSub}>{editingLogId ? t('itemDetail.editTitle') : t('itemDetail.logTitle')}</Text>

            <Text style={styles.fieldLabel}>{t('itemDetail.doneAtKm')}</Text>
            <TextInput
              style={styles.fieldInput}
              value={doneAtKm}
              onChangeText={setDoneAtKm}
              keyboardType="numeric"
              placeholder={t('itemDetail.odometerPlaceholder')}
              placeholderTextColor={colors.textMuted}
            />

            <Text style={styles.fieldLabel}>{t('itemDetail.doneAtDate')}</Text>
            <TextInput
              style={styles.fieldInput}
              value={doneAtDate}
              onChangeText={setDoneAtDate}
              placeholder={t('itemDetail.datePlaceholder')}
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
            />

            <Text style={styles.fieldLabel}>{t('itemDetail.cost')}</Text>
            <TextInput
              style={styles.fieldInput}
              value={costEgp}
              onChangeText={setCostEgp}
              keyboardType="numeric"
              placeholder={t('itemDetail.costPlaceholder')}
              placeholderTextColor={colors.textMuted}
            />

            <Text style={styles.fieldLabel}>{t('itemDetail.notes')}</Text>
            <TextInput
              style={[styles.fieldInput, { height: 72, textAlignVertical: 'top' }]}
              value={notes}
              onChangeText={setNotes}
              placeholder={t('itemDetail.notesPlaceholder')}
              placeholderTextColor={colors.textMuted}
              multiline
            />

            {/* Receipt upload */}
            <Pressable style={styles.receiptBtn} onPress={pickAndParseReceipt} disabled={parsing}>
              {parsing ? (
                <ActivityIndicator color={colors.orange} size="small" />
              ) : receiptUri ? (
                <Image source={{ uri: receiptUri }} style={styles.receiptPreview} resizeMode="cover" />
              ) : receiptPath ? (
                <PrivatePhoto path={receiptPath} style={styles.receiptPreview} />
              ) : (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Icon name="paperclip" size={16} color={colors.orange} />
                  <Text style={styles.receiptBtnText}>{t('addService.receiptUpload')}</Text>
                </View>
              )}
            </Pressable>

            <View style={styles.actions}>
              <Pressable style={styles.cancelBtn} onPress={() => setLogVisible(false)}>
                <Text style={styles.cancelText}>{t('common.cancel')}</Text>
              </Pressable>
              <Pressable style={styles.saveBtn} onPress={saveLog} disabled={saving}>
                <Text style={styles.saveText}>{saving ? t('common.loading') : t('common.save')}</Text>
              </Pressable>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  center: { justifyContent: 'center', alignItems: 'center' },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
    gap: spacing.md,
  },
  backBtn: { padding: 4 },
  backText: { fontSize: 24, color: colors.text },
  headerInfo: { flex: 1, gap: 6 },
  itemName: { ...typography.title, color: colors.text, fontSize: 22 },
  statusBadge: { alignSelf: 'flex-start', borderRadius: radii.pill, paddingVertical: 3, paddingHorizontal: spacing.md },
  statusBadgeText: { ...typography.label, fontSize: 11 },

  statusCard: {
    marginHorizontal: spacing.lg,
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderLeftWidth: 4,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  statusLine: { ...typography.body, color: colors.text, fontWeight: '600' },
  statusSub: { ...typography.body, color: colors.textMuted, fontSize: 13, marginTop: 4 },

  sectionHeader: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  sectionLabel: { ...typography.label, color: colors.textMuted },

  emptyHistory: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyText: { ...typography.body, color: colors.textMuted },

  logList: { paddingHorizontal: spacing.lg, paddingBottom: 100 },
  logCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  logRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 4 },
  logRight: { alignItems: 'flex-end', gap: 6 },
  logDate: { ...typography.label, color: colors.textMuted },
  logCost: { ...typography.mono, color: colors.orange, fontSize: 13 },
  logKm: { ...typography.mono, color: colors.text, fontSize: 12, marginTop: 2 },
  oilBtn: { alignSelf: 'flex-start', marginTop: spacing.sm, paddingVertical: 6, paddingHorizontal: 12, borderRadius: radii.pill, borderWidth: 1, borderColor: colors.orange },
  oilBtnText: { ...typography.label, color: colors.orange, fontSize: 12 },
  editBtn: { paddingVertical: 3, paddingHorizontal: 10, borderRadius: radii.pill, borderWidth: 1, borderColor: colors.border },
  editBtnText: { ...typography.label, color: colors.textMuted, fontSize: 11 },
  logNotes: { ...typography.body, color: colors.textMuted, fontSize: 13, marginTop: 4 },
  receiptThumb: { width: '100%', height: 120, borderRadius: radii.sm, marginTop: 8 },

  fab: {
    position: 'absolute',
    bottom: 32,
    alignSelf: 'center',
    backgroundColor: colors.orange,
    borderRadius: radii.pill,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xl,
  },
  fabText: { ...typography.button, color: colors.espresso },

  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.6)' },
  sheet: {
    backgroundColor: colors.carbon,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: spacing.lg,
    maxHeight: '90%',
  },
  sheetTitle: { ...typography.title, color: colors.text, fontSize: 20, marginBottom: 4 },
  sheetSub: { ...typography.body, color: colors.textMuted, marginBottom: spacing.lg },
  fieldLabel: { ...typography.label, color: colors.textMuted, marginBottom: 4 },
  fieldInput: {
    ...typography.body,
    color: colors.text,
    borderBottomWidth: 1.5,
    borderBottomColor: colors.border,
    paddingVertical: spacing.sm,
    marginBottom: spacing.md,
  },
  receiptBtn: {
    borderWidth: 1.5,
    borderColor: colors.border,
    borderStyle: 'dashed',
    borderRadius: radii.md,
    padding: spacing.md,
    alignItems: 'center',
    marginBottom: spacing.lg,
    minHeight: 56,
    justifyContent: 'center',
  },
  receiptBtnText: { ...typography.body, color: colors.textMuted },
  receiptPreview: { width: '100%', height: 140, borderRadius: radii.sm },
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
  saveText: { ...typography.button, color: colors.espresso },
});
