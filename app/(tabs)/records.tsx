import { useTranslation } from 'react-i18next';
import React, { useCallback, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, Pressable,
  ActivityIndicator, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { colors, radii, spacing, tracking, typography } from '../../constants/theme';
import { supabase } from '../../lib/supabase';
import { LogServiceSheet, type LoggableItem } from '../../components/LogServiceSheet';
import { formatDate } from '../../components/DateFields';
import { PartIcon } from '../../components/PartIcon';
import { getItemAction } from '../../lib/maintenance';
import { deleteRecords } from '../../lib/service-records';
import { track } from '../../lib/analytics';
import { PrivatePhoto } from '../../components/PrivatePhoto';
import { useCar } from '../../lib/car-context';
import { Icon } from '../../components/Icon';
import { Button } from '../../components/Button';
import { displayItemName } from '../../lib/itemNames';

type Period = 'year' | 'last_year' | 'all';

interface ServiceLog {
  id: string;
  item_id: string;
  done_at_km: number | null;
  done_at: string;
  cost_egp: number | null;
  workshop: string | null;
  notes: string | null;
  receipt_url: string | null;
  item_name: string;
}

/** One visit: everything recorded at the same km on the same day. */
interface Visit {
  key: string;
  km: number | null;
  date: string;
  logs: ServiceLog[];
  totalCost: number;
}

/** A detail every part of the visit shares is shown once, under the list. */
function shared(logs: ServiceLog[], key: 'notes' | 'receipt_url' | 'workshop'): string | null {
  return logs.every((l) => l[key] === logs[0][key]) ? logs[0][key] : null;
}

function filterByPeriod(logs: ServiceLog[], period: Period): ServiceLog[] {
  if (period === 'all') return logs;
  // By the year written on the record. Comparing times hid a service logged after midnight:
  // its date starts at 02:00 Cairo time, so it counted as the future.
  const year = new Date().getFullYear() - (period === 'last_year' ? 1 : 0);
  return logs.filter((l) => l.done_at.startsWith(String(year)));
}

function groupByVisit(logs: ServiceLog[]): Visit[] {
  const map = new Map<string, ServiceLog[]>();
  for (const log of logs) {
    const key = `${log.done_at_km}|${log.done_at.split('T')[0]}`;
    map.set(key, [...(map.get(key) ?? []), log]);
  }
  return [...map.entries()]
    .map(([key, items]) => ({
      key,
      km: items[0].done_at_km,
      date: items[0].done_at,
      logs: items,
      totalCost: items.reduce((s, l) => s + (l.cost_egp ?? 0), 0),
    }))
    .sort((a, b) => b.date.localeCompare(a.date) || (b.km ?? 0) - (a.km ?? 0));
}

export default function Records() {
  const { t } = useTranslation();
  const { activeCar, reloadCars } = useCar();
  const [items, setItems] = useState<LoggableItem[]>([]);
  const [logOpen, setLogOpen] = useState(false);
  const [allLogs, setAllLogs] = useState<ServiceLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState<Period>('year');
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const load = useCallback(async () => {
    if (!activeCar) return;
    setLoading(true);

    const [{ data }, { data: carItems }] = await Promise.all([
      supabase
        .from('service_logs')
        .select('*, maintenance_items(name)')
        .eq('car_id', activeCar.id)
        .order('done_at', { ascending: false }),
      supabase.from('maintenance_items').select('id, name').eq('car_id', activeCar.id),
    ]);
    setItems((carItems ?? []) as LoggableItem[]);

    const mapped: ServiceLog[] = (data ?? []).map((r: any) => ({
      id: r.id,
      item_id: r.item_id,
      done_at_km: r.done_at_km,
      done_at: r.done_at,
      cost_egp: r.cost_egp,
      workshop: r.workshop ?? null,
      notes: r.notes,
      receipt_url: r.receipt_url,
      item_name: r.maintenance_items?.name ?? t('records.service'),
    }));

    setAllLogs(mapped);
    setLoading(false);
  }, [activeCar]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const filtered = filterByPeriod(allLogs, period);
  const groups = groupByVisit(filtered);
  const totalSpent = filtered.reduce((s, l) => s + (l.cost_egp ?? 0), 0);
  const loggedCount = filtered.length;
  const egp = (n: number) => t('common.egp', { amount: n.toLocaleString('en-US') });

  // Parts changed in this period: how many times, and when last (logs are newest first).
  const changed = new Map<string, { count: number; last: string }>();
  for (const l of filtered) {
    if (getItemAction(l.item_name) !== 'replace') continue;
    const hit = changed.get(l.item_name);
    if (hit) hit.count += 1; else changed.set(l.item_name, { count: 1, last: l.done_at });
  }

  const toggleExpand = (key: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });

  const remove = (logs: ServiceLog[]) => Alert.alert(
    t(logs.length > 1 ? 'records.deleteVisitTitle' : 'records.deleteTitle'), t('records.deleteMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'), style: 'destructive', onPress: async () => {
          const err = await deleteRecords(logs.map((l) => l.id), activeCar!);
          if (err) Alert.alert(t('errors.generic'), err);
          else track('service_deleted', { via: 'records', items: logs.length });
          load();
        },
      },
    ]);

  if (loading && allLogs.length === 0) {
    return (
      <SafeAreaView style={[styles.container, styles.center]}>
        <ActivityIndicator color={colors.orange} size="large" />
      </SafeAreaView>
    );
  }

  if (!activeCar) {
    return (
      <SafeAreaView style={[styles.container, styles.center]}>
        <Text style={styles.empty}>{t('upcoming.noCar')}</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.label}>{t('records.label')}</Text>
          <Text style={styles.title}>{activeCar.brand} {activeCar.model}</Text>
        </View>

        {/* Spending card */}
        <View style={styles.spendCard}>
          <View style={styles.spendTop}>
            <Text style={styles.spendLabel}>{t('records.totalSpent')}</Text>
            <Text style={styles.spendAmount}>{egp(totalSpent)}</Text>
            <Text style={styles.spendSub}>{t('records.servicesLogged', { count: loggedCount })}</Text>
          </View>

          {/* Period filter */}
          <View style={styles.periodRow}>
            {([
              ['year', t('records.periodYear')],
              ['last_year', t('records.periodLastYear')],
              ['all', t('records.periodAll')],
            ] as [Period, string][]).map(([key, label]) => (
              <Pressable
                key={key}
                style={[styles.pill, period === key && styles.pillActive]}
                onPress={() => setPeriod(key)}
              >
                <Text style={[styles.pillText, period === key && styles.pillTextActive]}>
                  {label}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        {items.length > 0 && (
          <Button label={t('log.addPast')} onPress={() => setLogOpen(true)} style={styles.addBtn} />
        )}

        {changed.size > 0 && (
          <View style={styles.changed}>
            <Text style={styles.changedTitle}>{t('summary.parts')}</Text>
            {[...changed.entries()].map(([name, c]) => (
              <View key={name} style={styles.changedRow}>
                <PartIcon name={name} size={40} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.changedName}>{displayItemName(name)}</Text>
                  <Text style={styles.changedLast}>{t('records.lastChanged', { date: formatDate(c.last) })}</Text>
                </View>
                <Text style={styles.changedCount}>×{c.count}</Text>
              </View>
            ))}
          </View>
        )}

        {/* Empty state */}
        {groups.length === 0 && (
          <View style={styles.emptyWrap}>
            <Text style={styles.empty}>{t('records.empty')}</Text>
            <Text style={styles.emptySub}>
              {t('records.emptySub')}
            </Text>
          </View>
        )}

        {/* Visits, newest first */}
        {groups.map((group) => {
          const isOpen = expanded.has(group.key);
          const place = shared(group.logs, 'workshop');
          const notes = shared(group.logs, 'notes');
          const receipt = shared(group.logs, 'receipt_url');
          // One total for the visit sits in its header; prices per part only when there are several.
          const priced = group.logs.filter((l) => l.cost_egp != null).length > 1;
          return (
            <View key={group.key} style={styles.milestoneWrap}>
              <Pressable
                style={styles.milestoneHeader}
                onPress={() => toggleExpand(group.key)}
              >
                <View style={styles.milestoneLeft}>
                  <View style={styles.milestoneDot} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.milestoneKm}>
                      {group.km == null ? t('records.noKm') : t('records.atKm', { km: group.km.toLocaleString('en-US') })}
                    </Text>
                    <Text style={styles.milestoneMeta}>
                      {t('records.servicesLogged', { count: group.logs.length })}
                      {' · '}
                      {formatDate(group.date)}
                    </Text>
                    {place && <Text style={styles.milestonePlace} numberOfLines={1}>{place}</Text>}
                  </View>
                </View>
                <View style={styles.milestoneRight}>
                  {group.totalCost > 0 && (
                    <Text style={styles.milestoneCost}>
                      {egp(group.totalCost)}
                    </Text>
                  )}
                  <Icon name={isOpen ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textMuted} />
                </View>
              </Pressable>

              {isOpen && (
                <View style={styles.logList}>
                  {group.logs.map((log) => (
                    <View key={log.id} style={styles.logCard}>
                      <View style={styles.logTop}>
                        <PartIcon name={log.item_name} size={32} bare />
                        <Text style={styles.logName}>{displayItemName(log.item_name)}</Text>
                        {priced && log.cost_egp != null && <Text style={styles.logCost}>{egp(log.cost_egp)}</Text>}
                        <Pressable onPress={() => router.push(`/item/${log.item_id}?edit=${log.id}`)} hitSlop={12} style={styles.logBtn} accessibilityRole="button" accessibilityLabel={`${t('common.edit')} ${displayItemName(log.item_name)}`}>
                          <Icon name="edit-2" size={17} color={colors.textMuted} />
                        </Pressable>
                        <Pressable onPress={() => remove([log])} hitSlop={12} style={styles.logBtn} accessibilityRole="button" accessibilityLabel={`${t('common.delete')} ${displayItemName(log.item_name)}`}>
                          <Icon name="trash-2" size={17} color={colors.overdue} />
                        </Pressable>
                      </View>
                      {!place && log.workshop ? <Text style={styles.logNotes}>{log.workshop}</Text> : null}
                      {!notes && log.notes ? <Text style={styles.logNotes}>{log.notes}</Text> : null}
                      {!receipt && log.receipt_url ? <PrivatePhoto path={log.receipt_url} style={styles.receiptThumb} /> : null}
                    </View>
                  ))}
                  {(notes || receipt) && (
                    <View style={styles.logCard}>
                      {notes && <Text style={[styles.logNotes, { marginTop: 0 }]}>{notes}</Text>}
                      {receipt && <PrivatePhoto path={receipt} style={styles.receiptThumb} />}
                    </View>
                  )}
                  {group.logs.length > 1 && (
                    <Pressable onPress={() => remove(group.logs)} style={styles.deleteVisit} accessibilityRole="button">
                      <Text style={styles.deleteVisitText}>{t('records.deleteVisit')}</Text>
                    </Pressable>
                  )}
                </View>
              )}
            </View>
          );
        })}

        <View style={{ height: spacing.xxl }} />
      </ScrollView>
      <LogServiceSheet
        visible={logOpen}
        onClose={() => setLogOpen(false)}
        onSaved={() => { reloadCars(); load(); }}
        car={activeCar}
        items={items}
        via="records"
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  center:    { justifyContent: 'center', alignItems: 'center' },
  scroll:    { paddingBottom: spacing.xxl },

  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
  },
  label: { ...typography.label, color: colors.orange, letterSpacing: tracking(1.5) },
  title: { ...typography.title, color: colors.text, marginTop: 4 },

  spendCard: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.lg,
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  spendTop: {
    marginBottom: spacing.md,
  },
  spendAmount: { ...typography.mono, color: colors.text, fontSize: 28, fontWeight: '700', marginTop: 4 },
  spendSub:    { ...typography.label, color: colors.textMuted, fontSize: 12, marginTop: 2 },
  spendLabel:  { ...typography.label, color: colors.textMuted, fontSize: 11, letterSpacing: tracking(1.5) },

  periodRow: { flexDirection: 'row', gap: spacing.sm },
  pill: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 6,
    borderRadius: radii.pill,
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  pillActive:     { borderColor: colors.orange, backgroundColor: colors.orange + '18' },
  pillText:       { ...typography.label, color: colors.textMuted, fontSize: 11 },
  pillTextActive: { color: colors.orange },

  addBtn: { marginHorizontal: spacing.lg, marginBottom: spacing.lg },
  changed: { marginHorizontal: spacing.lg, marginBottom: spacing.lg, backgroundColor: colors.surface, borderRadius: radii.lg, padding: spacing.md, gap: spacing.md },
  changedTitle: { ...typography.title, color: colors.text, fontSize: 18 },
  changedRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  changedName: { ...typography.body, color: colors.text },
  changedLast: { ...typography.body, color: colors.textMuted, fontSize: 12, marginTop: 2 },
  changedCount: { ...typography.mono, color: colors.orange, fontSize: 16 },

  emptyWrap: { paddingTop: spacing.xxl, paddingHorizontal: spacing.lg, alignItems: 'center' },
  empty:     { ...typography.body, color: colors.textMuted, textAlign: 'center' },
  emptySub:  { ...typography.body, color: colors.textMuted, fontSize: 13, textAlign: 'center', marginTop: spacing.sm, lineHeight: 20 },

  milestoneWrap: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  milestoneHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    padding: spacing.md,
  },
  milestoneLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  milestoneDot:  {
    width: 8, height: 8, borderRadius: 4,
    backgroundColor: colors.orange,
  },
  milestoneKm:   { ...typography.mono, color: colors.text, fontSize: 15, fontWeight: '700' },
  milestoneMeta: { ...typography.label, color: colors.textMuted, fontSize: 11, marginTop: 2 },
  milestonePlace: { ...typography.body, color: colors.text, fontSize: 13, marginTop: 2 },
  milestoneRight:{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  milestoneCost: { ...typography.mono, color: colors.orange, fontSize: 13, fontWeight: '700' },

  logList: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  logCard: {
    padding: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border + '88',
  },
  logTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: 4,
  },
  logBtn: { paddingHorizontal: 5, paddingVertical: 4 },
  deleteVisit: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  deleteVisitText: { ...typography.button, color: colors.overdue, fontSize: 14 },
  logName:          { ...typography.body, color: colors.text, fontWeight: '600', flex: 1, marginRight: spacing.sm },
  logCost:          { ...typography.mono, color: colors.text, fontSize: 13, fontWeight: '700' },
  logNotes:         { ...typography.body, color: colors.textMuted, fontSize: 12, marginTop: spacing.sm, lineHeight: 18 },
  receiptThumb:     { width: '100%', height: 120, borderRadius: radii.sm, marginTop: spacing.sm },
});
