import i18n from './i18n';

/** Days as people say them: "12 days", "4 months", "1 year" (never "3650 days"). */
export function durationLabel(days: number): string {
  const d = Math.abs(Math.round(days));
  const years = Math.round(d / 365);
  if (years >= 1 && (d >= 1000 || Math.abs(d - years * 365) <= 20)) return i18n.t('trial.year', { count: years });
  if (d >= 60) return i18n.t('trial.month', { count: Math.round(d / 30.4) });
  return i18n.t('trial.day', { count: d });
}

/** "15,000 km or 1 year", "2 years", "10,000 km": how often an item comes round. */
export function intervalLabel(km?: number | null, days?: number | null): string {
  const parts = [
    km ? `${km.toLocaleString('en-US')} ${i18n.t('common.km')}` : null,
    days ? durationLabel(days) : null,
  ].filter(Boolean);
  return parts.join(` ${i18n.t('common.or')} `);
}
