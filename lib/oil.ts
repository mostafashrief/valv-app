// Engine oil reminders, the Egyptian way (founder decision 18 Dec 2026, field practice):
// - People buy "10,000 km oil" (5W-30 / 5W-40 / 10W-40) or "5,000 km oil" (20W-50).
// - Careful owners change early: 8,000 km on 10k oil, 4,000 km on 5k oil -> our defaults.
// - Engines past ~200,000 km usually move to 5k oil.
// - The manual's oil interval (often 15,000 km) is never shown. We are only a reminder:
//   the user can set any km they want.

export type OilGrade = '10k' | '5k';

export const OIL_DEFAULT_REMIND_KM: Record<OilGrade, number> = { '10k': 8000, '5k': 4000 };
export const OIL_REMIND_CHOICES = [4000, 5000, 8000, 10000];
export const HIGH_MILEAGE_KM = 200000;

/** Badge tag stored in maintenance_items.source for oil items. */
export const OIL_SOURCE = 'oil';

export function gradeForUnsure(currentKm: number): OilGrade {
  return currentKm >= HIGH_MILEAGE_KM ? '5k' : '10k';
}

/** Items that follow the oil change (oil, oil filter, drain plug seal), not one-off "initial" services. */
export function isEngineOilItem(name: string): boolean {
  const n = name.toLowerCase();
  if (n.includes('initial')) return false;
  return n.includes('engine oil') || n === 'oil filter' || n.startsWith('oil drain plug');
}
