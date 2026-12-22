import React, { useCallback, useEffect, useRef, useState } from 'react';
import { track } from '../../lib/analytics';
import {
  View, Text, StyleSheet, FlatList, Pressable, ActivityIndicator,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { colors, radii, spacing, typography } from '../../constants/theme';
import { supabase } from '../../lib/supabase';
import { KeyboardSheet } from '../../components/KeyboardScreen';
import { formatDate, isoToParts, toParts } from '../../components/DateFields';
import { EMPTY_SERVICE, ServiceFields, readService, type ServiceDraft } from '../../components/ServiceFields';
import { PartIcon } from '../../components/PartIcon';
import { PrivatePhoto } from '../../components/PrivatePhoto';
import { useCar } from '../../lib/car-context';
import { calcItemStatus, toItem } from '../../lib/maintenance';
import { applyLatestRecords, deleteRecords } from '../../lib/service-records';
import { intervalLabel } from '../../lib/duration';
import { Button } from '../../components/Button';
import type { MaintenanceItem, MaintenanceStatus } from '../../types/car';
import { parseUserInt } from '../../lib/numbers';
import { BackChevron } from '../../components/Icon';
import { displayItemName } from '../../lib/itemNames';
import { OIL_REMIND_CHOICES, OIL_SOURCE, isEngineOilItem } from '../../lib/oil';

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

interface ServiceLog {
  id: string;
  done_at_km: number | null;
  done_at: string;
  cost_egp: number | null;
  workshop?: string | null;
  notes: string | null;
  receipt_url: string | null;
}

export default function ItemDetail() {
  const { t } = useTranslation();
  const { id, edit } = useLocalSearchParams<{ id: string; edit?: string }>();
  const router = useRouter();
  const { activeCar, reloadCars } = useCar();

  const [item, setItem] = useState<MaintenanceItem | null>(null);
  const [logs, setLogs] = useState<ServiceLog[]>([]);
  const [loading, setLoading] = useState(true);

  // Log modal
  const [logVisible, setLogVisible] = useState(false);
  const [editingLogId, setEditingLogId] = useState<string | null>(null);
  const [draft, setDraft] = useState<ServiceDraft>(EMPTY_SERVICE);
  const [reading, setReading] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    if (!id) return;
    setLoading(true);

    const [{ data: itemData }, { data: logData }] = await Promise.all([
      supabase.from('maintenance_items').select('*').eq('id', id).single(),
      supabase.from('service_logs').select('*').eq('item_id', id).order('done_at', { ascending: false }),
    ]);

    if (itemData) {
      setItem(toItem(itemData));
    }

    setLogs((logData ?? []) as ServiceLog[]);
    setLoading(false);
  }, [id]);

  useEffect(() => { loadData(); }, [loadData]);

  const openLog = (existing?: ServiceLog) => {
    setEditingLogId(existing?.id ?? null);
    setDraft(existing ? {
      km: existing.done_at_km != null ? String(existing.done_at_km) : '',
      date: isoToParts(existing.done_at),
      cost: existing.cost_egp != null ? String(existing.cost_egp) : '',
      workshop: existing.workshop ?? '',
      notes: existing.notes ?? '',
      receiptPath: existing.receipt_url ?? null,
    } : { ...EMPTY_SERVICE, km: String(activeCar?.current_mileage_km ?? ''), date: toParts() });
    setLogVisible(true);
  };

  // "Edit" in Records opens this page with the record's form already open.
  const autoEdit = useRef(edit);
  useEffect(() => {
    const log = logs.find((l) => l.id === autoEdit.current);
    if (log) { autoEdit.current = undefined; openLog(log); }
  }, [logs]);

  const deleteLog = (log: ServiceLog) => Alert.alert(t('records.deleteTitle'), t('records.deleteMessage'), [
    { text: t('common.cancel'), style: 'cancel' },
    {
      text: t('common.delete'), style: 'destructive', onPress: async () => {
        if (!activeCar) return;
        const err = await deleteRecords([log.id], activeCar);
        if (err) Alert.alert(t('errors.generic'), err);
        else track('service_deleted', { via: 'item', items: 1 });
        loadData();
      },
    },
  ]);

  // ── Save service log ──────────────────────────────────────────────────────
  const saveLog = async () => {
    if (!item || !activeCar) return;
    const details = readService(draft, t, false);
    if (!details) return;
    const km = details.done_at_km;

    setSaving(true);

    const logOp = editingLogId
      ? supabase.from('service_logs').update(details).eq('id', editingLogId)
      : supabase.from('service_logs').insert({ ...details, car_id: activeCar.id, item_id: item.id });

    const { error: logErr } = await logOp;
    if (logErr) { setSaving(false); Alert.alert(t('errors.generic'), logErr.message); return; }

    const itemErr = await applyLatestRecords([item.id], activeCar.current_mileage_km, !!editingLogId);

    // A service logged above the car's current reading means the odometer moved on.
    if (km != null && km > activeCar.current_mileage_km) {
      await supabase.from('cars').update({
        current_mileage_km: km, mileage_updated_at: new Date().toISOString(),
      }).eq('id', activeCar.id);
    }

    setSaving(false);
    if (itemErr) { Alert.alert(t('errors.generic'), itemErr); return; }
    track('service_logged', { via: 'item', items: 1, has_cost: details.cost_egp != null, has_receipt: !!details.receipt_url, has_workshop: !!details.workshop, edit: !!editingLogId });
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
      ...OIL_REMIND_CHOICES.map((km) => ({ text: `${km.toLocaleString('en-US')} ${t('common.km')}`, onPress: () => applyOilReminder(km) })),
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
  const dueKm = status?.kmRemaining != null && activeCar ? activeCar.current_mileage_km + status.kmRemaining : null;
  const dueValue = dueKm != null
    ? `${dueKm.toLocaleString('en-US')} ${t('common.km')}`
    : item.intervalDays && item.lastDoneAtDate
      ? formatDate(new Date(new Date(item.lastDoneAtDate).getTime() + item.intervalDays * 86_400_000).toISOString())
      : '—';
  const lastDone = item.lastDoneAtKm != null
    ? `${item.lastDoneAtKm.toLocaleString('en-US')} ${t('common.km')}`
    : item.lastDoneAtDate ? formatDate(item.lastDoneAtDate) : '—';
  const totalSpent = logs.reduce((sum, l) => sum + (l.cost_egp ?? 0), 0);

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <BackChevron />
        </Pressable>
        <PartIcon name={item.name} size={52} />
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

      {/* When it's due, first and biggest; then why */}
      {status && (
        <View style={[styles.statusCard, status.status !== 'healthy' && { borderStartWidth: 4, borderStartColor: accent }]}>
          <Text style={styles.dueLabel}>{t(status.action === 'inspect' ? 'itemDetail.nextCheck' : 'itemDetail.nextChange')}</Text>
          <Text style={styles.dueValue}>{dueValue}</Text>
          <Text style={[styles.statusLine, status.status !== 'healthy' && { color: accent }]}>{status.overdueLine}</Text>

          <View style={styles.factRow}>
            <Text style={styles.factLabel}>{t('itemDetail.every')}</Text>
            <Text style={styles.factValue}>{intervalLabel(item.intervalKm, item.intervalDays)}</Text>
          </View>
          <View style={styles.factRow}>
            <Text style={styles.factLabel}>{t('itemDetail.lastDone')}</Text>
            <Text style={styles.factValue}>{lastDone}</Text>
          </View>
          {totalSpent > 0 && (
            <View style={styles.factRow}>
              <Text style={styles.factLabel}>{t('itemDetail.totalSpent')}</Text>
              <Text style={styles.factValue}>{t('common.egp', { amount: totalSpent.toLocaleString('en-US') })}</Text>
            </View>
          )}
          {logs.length === 0 && item.lastDoneAtKm != null && item.source !== 'verified' && (
            <Text style={styles.statusSub}>{t('itemDetail.assumed')}</Text>
          )}
          {isEngineOilItem(item.name) && (
            <Pressable onPress={changeOilReminder} style={styles.oilBtn} accessibilityRole="button">
              <Text style={styles.oilBtnText}>{t('itemDetail.oilChange')}</Text>
            </Pressable>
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
                  <Text style={styles.logDate}>{formatDate(log.done_at)}</Text>
                  {log.done_at_km != null && (
                    <Text style={styles.logKm}>{log.done_at_km.toLocaleString('en-US')} {t('common.km')}</Text>
                  )}
                </View>
                <View style={styles.logRight}>
                  {log.cost_egp != null && (
                    <Text style={styles.logCost}>{t('common.egp', { amount: log.cost_egp.toLocaleString('en-US') })}</Text>
                  )}
                  <View style={styles.logActions}>
                    <Pressable style={styles.editBtn} onPress={() => openLog(log)} hitSlop={8} accessibilityRole="button">
                      <Text style={styles.editBtnText}>{t('common.edit')}</Text>
                    </Pressable>
                    <Pressable style={styles.editBtn} onPress={() => deleteLog(log)} hitSlop={8} accessibilityRole="button">
                      <Text style={[styles.editBtnText, { color: colors.overdue }]}>{t('common.delete')}</Text>
                    </Pressable>
                  </View>
                </View>
              </View>
              {log.workshop && <Text style={styles.logPlace}>{log.workshop}</Text>}
              {log.notes && <Text style={styles.logNotes}>{log.notes}</Text>}
              {log.receipt_url && (
                <PrivatePhoto path={log.receipt_url} style={styles.receiptThumb} />
              )}
            </View>
          )}
        />
      )}

      <View style={styles.footer}>
        <Button label={t('itemDetail.logService')} onPress={() => openLog()} />
      </View>

      {/* Log modal */}
      <KeyboardSheet
        visible={logVisible}
        onClose={() => setLogVisible(false)}
        title={displayItemName(item.name)}
        subtitle={editingLogId ? t('itemDetail.editTitle') : t('itemDetail.logTitle')}
        footer={
          <>
            <Button label={t('common.cancel')} variant="ghost" onPress={() => setLogVisible(false)} style={{ flex: 1 }} />
            <Button label={t('common.save')} onPress={saveLog} loading={saving || reading} style={{ flex: 2 }} />
          </>
        }
      >
        <ServiceFields
          value={draft}
          onChange={(patch) => setDraft((d) => ({ ...d, ...patch }))}
          onBusy={setReading}
          names={[item.name]}
          carId={activeCar?.id ?? ''}
        />
      </KeyboardSheet>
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
    borderRadius: radii.lg,
    padding: spacing.lg,
    marginBottom: spacing.lg,
  },
  dueLabel: { ...typography.label, color: colors.textMuted },
  dueValue: { ...typography.title, color: colors.text, fontSize: 32, marginTop: 4 },
  statusLine: { ...typography.body, color: colors.textMuted, marginTop: 2, marginBottom: spacing.md },
  factRow: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md, paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.border },
  factLabel: { ...typography.body, color: colors.textMuted, fontSize: 14 },
  factValue: { ...typography.body, color: colors.text, fontSize: 14, fontWeight: '600', flexShrink: 1 },
  statusSub: { ...typography.body, color: colors.textMuted, fontSize: 13, lineHeight: 19, marginTop: spacing.sm },

  sectionHeader: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  sectionLabel: { ...typography.label, color: colors.textMuted },

  emptyHistory: { flex: 1, paddingHorizontal: spacing.lg },
  emptyText: { ...typography.body, color: colors.textMuted },

  logList: { paddingHorizontal: spacing.lg, paddingBottom: spacing.lg },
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
  logActions: { flexDirection: 'row', gap: 20 },
  editBtn: { paddingVertical: 3, paddingHorizontal: 10, borderRadius: radii.pill, borderWidth: 1, borderColor: colors.border },
  editBtnText: { ...typography.label, color: colors.textMuted, fontSize: 11 },
  logPlace: { ...typography.body, color: colors.text, fontSize: 14, marginTop: 4 },
  logNotes: { ...typography.body, color: colors.textMuted, fontSize: 13, marginTop: 4 },
  receiptThumb: { width: '100%', height: 120, borderRadius: radii.sm, marginTop: 8 },

  footer: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.md },
});
