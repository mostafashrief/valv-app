import { supabase } from './supabase';
import { recordCounts, toItem } from './maintenance';

/**
 * After saving service records: each item counts from its newest record, if that record says
 * more than what we have (see recordCounts). `force` is for corrected records: then the newest
 * one always wins. Returns an error message, or null.
 */
export async function applyLatestRecords(itemIds: string[], currentKm: number, force = false): Promise<string | null> {
  const [items, logs] = await Promise.all([
    supabase.from('maintenance_items').select('*').in('id', itemIds),
    supabase.from('service_logs').select('item_id, done_at, done_at_km').in('item_id', itemIds).order('done_at', { ascending: false }),
  ]);
  if (items.error || logs.error) return (items.error ?? logs.error)!.message;

  const results = await Promise.all((items.data ?? []).map(async (row) => {
    const newest = (logs.data ?? []).find((l) => l.item_id === row.id);
    if (!newest) return null;
    const date = String(newest.done_at).split('T')[0];
    if (!force && !recordCounts(toItem(row), { km: newest.done_at_km, date }, currentKm)) return null;
    // No km on the record: if it was just done, today's odometer is close enough.
    const recent = Date.now() - new Date(date).getTime() < 14 * 86_400_000;
    const km = newest.done_at_km ?? (recent ? currentKm : row.last_done_at_km);
    const { error } = await supabase.from('maintenance_items')
      .update({ last_done_at_km: km, last_done_at: new Date(date).toISOString() }).eq('id', row.id);
    return error?.message ?? null;
  }));
  return results.find(Boolean) ?? null;
}
