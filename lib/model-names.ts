/**
 * PostgREST filter for a model name. Names with "–" or "·" were once imported into
 * maintenance_schedules garbled ("Optra (2009‚Äì2014)"), which left those cars with no schedule.
 * We match both spellings, so it works before and after supabase/fix_garbled_models_2026-12-21.sql.
 * Quoted because names can hold brackets, dots or commas, and users can type their own.
 */
export function modelFilter(model: string): string {
  const clean = model.replace(/["\\]/g, '');
  const garbled = clean.replace(/–/g, '‚Äì').replace(/·/g, '¬∑');
  return [...new Set([clean, garbled])].map((m) => `model.eq."${m}"`).join(',');
}
