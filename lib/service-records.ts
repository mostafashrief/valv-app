import { supabase } from './supabase';
import { recordCounts, toItem } from './maintenance';
import { PHOTO_BUCKET, photoPath } from './photos';
import { assumedLastDoneDate, assumedLastDoneKm } from './schedule';
import type { Car } from './car-context';

const day = (d: string) => String(d).split('T')[0];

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
    const own = (logs.data ?? []).filter((l) => l.item_id === row.id);
    const newest = own[0];
    if (!newest) return null;
    const date = day(newest.done_at);
    if (!force && !recordCounts(toItem(row), { km: newest.done_at_km, date }, currentKm)) return null;
    // No km on the record: if it was just done, today's odometer is close enough.
    const recent = Date.now() - new Date(date).getTime() < 14 * 86_400_000;
    const km = newest.done_at_km ?? (recent ? currentKm : row.last_done_at_km);
    // First real record: keep what the item counted from, so deleting the record can undo it.
    const keep = !force && own.length === 1 && 'setup_done_at_km' in row && row.setup_done_at_km == null && row.setup_done_at == null
      ? { setup_done_at_km: row.last_done_at_km, setup_done_at: row.last_done_at } : {};
    const { error } = await supabase.from('maintenance_items')
      .update({ last_done_at_km: km, last_done_at: new Date(date).toISOString(), ...keep }).eq('id', row.id);
    return error?.message ?? null;
  }));
  return results.find(Boolean) ?? null;
}

interface LogRow {
  id: string; item_id: string; done_at_km: number | null; done_at: string; cost_egp: number | null; receipt_url: string | null;
}

/**
 * Deletes records that were saved by mistake and undoes what they changed: spending, and the
 * reminder of each part. Returns an error message, or null.
 */
export async function deleteRecords(ids: string[], car: Car): Promise<string | null> {
  const { data, error } = await supabase.from('service_logs')
    .select('id, item_id, done_at_km, done_at, cost_egp, receipt_url').eq('car_id', car.id).order('done_at', { ascending: false });
  if (error) return error.message;
  const all = (data ?? []) as LogRow[];
  const gone = all.filter((l) => ids.includes(l.id));
  const kept = all.filter((l) => !ids.includes(l.id));
  if (!gone.length) return null;

  // A visit's total sits on one of its parts. Deleting that part must not delete the whole bill.
  const moved: string[] = [];
  for (const g of gone.filter((l) => l.cost_egp != null)) {
    const visit = (l: LogRow) => l.done_at_km === g.done_at_km && day(l.done_at) === day(g.done_at);
    const rest = kept.filter(visit);
    if (!rest.length || all.filter(visit).filter((l) => l.cost_egp != null).length > 1) continue;
    const { error: e } = await supabase.from('service_logs').update({ cost_egp: g.cost_egp }).eq('id', rest[0].id);
    if (e) return e.message;
    moved.push(rest[0].id);
  }

  const { data: deleted, error: delError } = await supabase.from('service_logs').delete().in('id', gone.map((l) => l.id)).select('id');
  if (delError || (deleted ?? []).length !== gone.length) {
    if (moved.length) await supabase.from('service_logs').update({ cost_egp: null }).in('id', moved);
    return delError?.message ?? 'not deleted';
  }

  const { data: items, error: itemsError } = await supabase.from('maintenance_items').select('*').in('id', [...new Set(gone.map((l) => l.item_id))]);
  if (itemsError) return itemsError.message;
  const results = await Promise.all((items ?? []).map(async (row) => {
    // Old history that never moved the reminder: nothing to undo.
    const wasCounted = gone.some((l) => l.item_id === row.id && row.last_done_at && day(l.done_at) === day(row.last_done_at)
      && (l.done_at_km == null || l.done_at_km === row.last_done_at_km));
    if (!wasCounted) return null;

    let from: { last_done_at_km: number | null; last_done_at: string | null };
    if (row.setup_done_at_km != null || row.setup_done_at != null) {
      from = { last_done_at_km: row.setup_done_at_km, last_done_at: row.setup_done_at };
    } else {
      // Not kept (older app version): same assumption as at setup, the schedule was followed.
      const i = { name: row.name, interval_km: row.interval_km, interval_days: row.interval_days, source: row.source ?? '' };
      from = {
        last_done_at_km: i.interval_km ? assumedLastDoneKm(i, car.current_mileage_km) : null,
        last_done_at: i.interval_days ? assumedLastDoneDate(i, car.current_mileage_km, car.year).toISOString() : null,
      };
    }
    const newest = kept.find((l) => l.item_id === row.id);
    if (newest && recordCounts(toItem({ ...row, ...from }), { km: newest.done_at_km, date: day(newest.done_at) }, car.current_mileage_km)) {
      from = { last_done_at_km: newest.done_at_km ?? from.last_done_at_km, last_done_at: new Date(day(newest.done_at)).toISOString() };
    }
    const { error: e } = await supabase.from('maintenance_items').update(from).eq('id', row.id);
    return e?.message ?? null;
  }));

  // The receipt photo goes too, unless another record still shows it. Never blocks the delete.
  const photos = [...new Set(gone.map((l) => l.receipt_url).filter((p): p is string => !!p))]
    .filter((p) => !kept.some((l) => l.receipt_url === p)).map(photoPath);
  if (photos.length) await supabase.storage.from(PHOTO_BUCKET).remove(photos).catch(() => {});
  return results.find(Boolean) ?? null;
}
