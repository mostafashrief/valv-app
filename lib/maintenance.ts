import i18n from './i18n';
import { durationLabel } from './duration';
import type { MaintenanceItem, MaintenanceStatus } from '../types/car';

export type ItemAction = 'replace' | 'inspect';

export interface MaintenanceItemStatus {
  item: MaintenanceItem;
  status: MaintenanceStatus;
  action: ItemAction;
  kmRemaining: number | null;
  daysRemaining: number | null;
  /** True when the user never logged this item, so "due" is the next schedule milestone. */
  noHistory: boolean;
  overdueLine: string; // one-liner shown in the card
}

// Dealer schedules mix parts you replace (oil, filters, plugs) with things the
// workshop only looks at ("Brake system check"). They need different weight in
// the UI, so classify by name. "Engine oil & inspection" is a replacement:
// it matches "oil", and "inspection" alone is not treated as a check.
const INSPECT_PATTERN = /\b(check|checks|inspect)\b|فحص|كشف/i;

export function getItemAction(name: string): ItemAction {
  return INSPECT_PATTERN.test(name) ? 'inspect' : 'replace';
}

/** maintenance_items row -> MaintenanceItem. One place, so every screen reads it the same way. */
export function toItem(row: {
  id: string; name: string; interval_km: number | null; interval_days: number | null;
  last_done_at_km: number | null; last_done_at: string | null; source: string | null;
}): MaintenanceItem {
  return {
    id: row.id,
    name: row.name,
    intervalKm: row.interval_km ?? undefined,
    intervalDays: row.interval_days ?? undefined,
    lastDoneAtKm: row.last_done_at_km ?? undefined,
    lastDoneAtDate: row.last_done_at ? row.last_done_at.split('T')[0] : undefined,
    source: row.source ?? '',
  };
}

/**
 * Does the newest real record replace what the item counts from? At setup we ASSUME the last
 * service was done on schedule. A real record beats that guess, unless it's old history the
 * user is adding (oil at 20,000 km on a 64,000 km car), which must not reset the countdown.
 */
export function recordCounts(
  item: Pick<MaintenanceItem, 'intervalKm' | 'intervalDays' | 'lastDoneAtKm' | 'lastDoneAtDate'>,
  record: { km: number | null; date: string },
  currentKm: number,
): boolean {
  if (item.intervalKm && record.km != null) {
    return record.km >= (item.lastDoneAtKm ?? 0) || record.km + item.intervalKm > currentKm;
  }
  if (!item.lastDoneAtDate || record.date >= item.lastDoneAtDate) return true;
  if (!item.intervalDays) return false;
  return new Date(record.date).getTime() + item.intervalDays * 86_400_000 > Date.now();
}

export function calcItemStatus(
  item: MaintenanceItem,
  currentKm: number,
): MaintenanceItemStatus {
  const today = new Date();
  const noHistory = item.lastDoneAtKm == null && item.lastDoneAtDate == null;

  // ── Mileage-based ────────────────────────────────────────────────────────────
  let kmRemaining: number | null = null;
  if (item.intervalKm != null && item.intervalKm > 0) {
    if (item.lastDoneAtKm != null) {
      kmRemaining = item.lastDoneAtKm + item.intervalKm - currentKm;
    } else {
      // Never logged: dealer schedules run on fixed milestones (10k, 20k, 30k…),
      // so the next service is the next multiple of the interval. Without this,
      // every new item showed "OK" with an empty line.
      const nextMilestone = Math.ceil((currentKm + 1) / item.intervalKm) * item.intervalKm;
      kmRemaining = nextMilestone - currentKm;
    }
  }

  // ── Time-based ───────────────────────────────────────────────────────────────
  let daysRemaining: number | null = null;
  if (item.intervalDays != null && item.lastDoneAtDate != null) {
    const dueDate = new Date(item.lastDoneAtDate);
    dueDate.setDate(dueDate.getDate() + item.intervalDays);
    daysRemaining = Math.round((dueDate.getTime() - today.getTime()) / 86_400_000);
  }

  // ── Pick worst status between mileage and time axes ──────────────────────────
  const status = worst(resolveKmStatus(kmRemaining), resolveTimeStatus(daysRemaining));

  return {
    item,
    status,
    action: getItemAction(item.name),
    kmRemaining,
    daysRemaining,
    noHistory,
    overdueLine: buildLine(status, kmRemaining, daysRemaining, noHistory),
  };
}

function resolveKmStatus(km: number | null): MaintenanceStatus {
  if (km == null) return 'healthy';
  if (km <= 0) return 'overdue';
  if (km <= 1500) return 'dueSoon';
  return 'healthy';
}

function resolveTimeStatus(days: number | null): MaintenanceStatus {
  if (days == null) return 'healthy';
  if (days <= 0) return 'overdue';
  if (days <= 14) return 'dueSoon';
  return 'healthy';
}

const STATUS_RANK: Record<MaintenanceStatus, number> = {
  healthy: 0,
  dueSoon: 1,
  overdue: 2,
};

function worst(a: MaintenanceStatus, b: MaintenanceStatus): MaintenanceStatus {
  return STATUS_RANK[a] >= STATUS_RANK[b] ? a : b;
}

const fmt = (n: number) => Math.abs(n).toLocaleString('en-US');

function buildLine(
  status: MaintenanceStatus,
  km: number | null,
  days: number | null,
  noHistory: boolean,
): string {
  const t = i18n.t.bind(i18n);
  let line: string;
  if (status === 'overdue') {
    if (km != null && km < 0) line = t('status.overdueKm', { km: fmt(km) });
    else if (days != null && days < 0) line = t('status.overdueTime', { time: durationLabel(days) });
    else line = t('status.dueNow');
  } else if (km != null && days != null) {
    line = t('status.leftBoth', { km: fmt(km), time: durationLabel(days) });
  } else if (km != null) {
    line = t('status.leftKm', { km: fmt(km) });
  } else {
    line = days != null ? t('status.leftTime', { time: durationLabel(days) }) : '';
  }
  if (noHistory && line) line += ` · ${t('status.noRecord')}`;
  return line;
}

// Km and days on one scale (about 40 km a day), so a date-only item isn't always last.
const urgency = (s: MaintenanceItemStatus) =>
  Math.min(s.kmRemaining ?? Infinity, (s.daysRemaining ?? Infinity) * 40);

export function sortByUrgency(items: MaintenanceItemStatus[]): MaintenanceItemStatus[] {
  // Most urgent first; within the same status, the nearest one first; checks
  // after replacements so the parts that cost money lead.
  return [...items].sort((a, b) =>
    STATUS_RANK[b.status] - STATUS_RANK[a.status]
    || urgency(a) - urgency(b)
    || (a.action === b.action ? 0 : a.action === 'replace' ? -1 : 1),
  );
}
