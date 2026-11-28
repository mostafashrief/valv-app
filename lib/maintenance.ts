import i18n from './i18n';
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
    if (km != null && km <= 0) line = t('status.overdueKm', { km: fmt(km) });
    else if (days != null && days <= 0) line = t('status.overdueDays', { count: Math.abs(days) });
    else line = t('home.statusOverdue');
  } else {
    const parts: string[] = [];
    if (km != null) parts.push(t('status.leftKm', { km: fmt(km) }));
    if (days != null) parts.push(t('status.leftDays', { count: days }));
    line = parts.join(' · ');
  }
  if (noHistory && line) line += ` · ${t('status.noRecord')}`;
  return line;
}

export function sortByUrgency(items: MaintenanceItemStatus[]): MaintenanceItemStatus[] {
  // Most urgent first; within the same status, the nearest one first; checks
  // after replacements so the parts that cost money lead.
  return [...items].sort((a, b) =>
    STATUS_RANK[b.status] - STATUS_RANK[a.status]
    || (a.kmRemaining ?? Infinity) - (b.kmRemaining ?? Infinity)
    || (a.action === b.action ? 0 : a.action === 'replace' ? -1 : 1),
  );
}
