import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

// Same Arabic item names as the app (lib/itemNames.ts). Keep the two in sync.
const AR: Record<string, string> = {
  'ac (cabin) filter': 'فلتر التكييف',
  'air conditioning filter': 'فلتر التكييف',
  'air conditioner filter': 'فلتر التكييف',
  'cabin air filter': 'فلتر التكييف',
  'carbon air purifier filter': 'فلتر تنقية هوا الكابينة (كربون)',
  'air filter': 'فلتر الهوا',
  'engine air filter': 'فلتر الهوا',
  'intake air filter': 'فلتر الهوا',
  'air filter clean & check': 'تنضيف وفحص فلتر الهوا',
  'at fluid': 'زيت الفتيس الأوتوماتيك',
  'automatic gearbox fluid': 'زيت الفتيس الأوتوماتيك',
  'transmission fluid (at)': 'زيت الفتيس الأوتوماتيك',
  'transmission fluid (at) check': 'فحص زيت الفتيس الأوتوماتيك',
  'cvt fluid': 'زيت فتيس CVT',
  'cvt oil': 'زيت فتيس CVT',
  'cvt oil & filter kit': 'زيت وفلتر فتيس CVT',
  'dsg fluid': 'زيت فتيس DSG',
  'gear oil (dsg/gearbox)': 'زيت الفتيس (DSG)',
  'gearbox oil': 'زيت الفتيس',
  'manual transmission oil': 'زيت الفتيس المانيوال',
  'manual transmission oil check': 'فحص زيت الفتيس المانيوال',
  'clutch cooler oil': 'زيت تبريد الدبرياج',
  'clutch oil': 'زيت الدبرياج',
  'front differential oil': 'زيت الدفرنس الأمامي',
  'rear differential oil': 'زيت الدفرنس الخلفي',
  'transfer case oil': 'زيت علبة التحويل',
  'accessories belt': 'سير المجموعة',
  'drive belt': 'سير المجموعة',
  'drive belt kit': 'طقم سير المجموعة',
  'poly v belt': 'سير المجموعة',
  'serpentine belt': 'سير المجموعة',
  'drive belts check': 'فحص سير المجموعة',
  'belt tensioner damper': 'شداد السير',
  'tensioning roller': 'بكرة شداد السير',
  'idler pulley': 'بكرة السير',
  'coolant pump belt': 'سير طرمبة المية',
  'coolant pump drive belt': 'سير طرمبة المية',
  'timing belt': 'سير الكاتينة (التايمنج)',
  'timing belt (toothed belt)': 'سير الكاتينة (التايمنج)',
  'timing belt relay bearing': 'رولمان سير الكاتينة',
  'timing belt tensioner': 'شداد سير الكاتينة',
  'battery': 'البطارية',
  'battery check': 'فحص البطارية',
  'brake fluid': 'زيت الفرامل',
  'brake fluid check': 'فحص زيت الفرامل',
  'brake pads & discs': 'تيل وطنابير الفرامل',
  'brake pads & discs check': 'فحص تيل وطنابير الفرامل',
  'brake system check': 'فحص الفرامل',
  'brake, clutch & exhaust check': 'فحص الفرامل والدبرياج والشكمان',
  'coolant': 'مية الردياتير',
  'engine coolant': 'مية الردياتير',
  'cooling system check': 'فحص دورة التبريد',
  'engine oil': 'زيت الموتور',
  'engine oil & filter': 'زيت الموتور والفلتر',
  'engine oil & filter — initial': 'زيت الموتور والفلتر (أول تغيير)',
  'engine oil & inspection': 'زيت الموتور وفحص عام',
  'engine oil & oil filter': 'زيت الموتور والفلتر',
  'engine oil drain plug seal': 'جلبة مسمار تفريغ الزيت',
  'oil drain plug & seal ring': 'مسمار تفريغ الزيت والجلبة',
  'engine oil filter': 'فلتر الزيت',
  'oil filter': 'فلتر الزيت',
  'fuel filter': 'فلتر البنزين',
  'fuel injector cleaner': 'منظف البخاخات',
  'fuel additive': 'إضافة البنزين',
  'spark plugs': 'البوجيهات',
  'spark plugs (iridium)': 'البوجيهات (إيريديوم)',
  'spark plugs (platinum)': 'البوجيهات (بلاتين)',
  'exhaust system check': 'فحص الشكمان',
  'driveshaft & boots check': 'فحص الكبالن والجلد',
  'steering & suspension check': 'فحص الدركسيون والعفشة',
  'steering, suspension & drive shafts check': 'فحص الدركسيون والعفشة والكبالن',
  'suspension & power train check': 'فحص العفشة ونقل الحركة',
  'body interior & exterior check': 'فحص الهيكل من جوه وبره',
  'electrical switches & components check': 'فحص الكهربا والمفاتيح',
  'engine bay check': 'فحص الموتور',
  'headlight check': 'فحص الفوانيس',
  'seat belts check': 'فحص أحزمة الأمان',
  'tires': 'الكاوتش',
  'tires condition check': 'فحص الكاوتش',
  'tire pressure & wear check': 'فحص ضغط وتآكل الكاوتش',
  'tire rotation & check': 'تبديل وفحص الكاوتش',
  'wheel alignment check (rotate & balance)': 'فحص الترصيص (تبديل ووزن الكاوتش)',
  'timing belt or chain check': 'فحص سير أو جنزير الكاتينة',
  'wiper blades': 'مساحات الزجاج',
};
const nameFor = (name: string, lang: string) => (lang === 'ar' ? AR[name.trim().toLowerCase()] ?? name : name);

const TEXT = {
  en: {
    overdueOne: (i: string) => `${i} is overdue`,
    overdueMany: (n: number) => `${n} services are overdue`,
    dueSoonOne: (i: string) => `${i} is coming up`,
    dueSoonMany: (n: number) => `${n} services due soon`,
    dueSoonBody: 'Open Carvalv to see your maintenance timeline.',
    sep: ', ', more: ' and more.', end: '.',
  },
  ar: {
    overdueOne: (i: string) => `${i} متأخر`,
    overdueMany: (n: number) => `${n} صيانات متأخرة`,
    dueSoonOne: (i: string) => `${i} قرّب ميعاده`,
    dueSoonMany: (n: number) => `${n} صيانات ميعادها قرّب`,
    dueSoonBody: 'افتح Carvalv وشوف مواعيد الصيانة.',
    sep: '، ', more: ' وغيرهم.', end: '.',
  },
};

interface MaintenanceItem {
  id: string;
  name: string;
  interval_km: number | null;
  interval_days: number | null;
  last_done_at_km: number | null;
  last_done_at: string | null;
}

function calcStatus(item: MaintenanceItem, currentKm: number): 'overdue' | 'dueSoon' | 'healthy' {
  let kmStatus: 'overdue' | 'dueSoon' | 'healthy' = 'healthy';
  let dayStatus: 'overdue' | 'dueSoon' | 'healthy' = 'healthy';

  if (item.interval_km && item.last_done_at_km != null) {
    const nextKm = item.last_done_at_km + item.interval_km;
    const remaining = nextKm - currentKm;
    if (remaining <= 0) kmStatus = 'overdue';
    else if (remaining <= 1500) kmStatus = 'dueSoon';
  }

  if (item.interval_days && item.last_done_at) {
    const lastDate = new Date(item.last_done_at).getTime();
    const nextDate = lastDate + item.interval_days * 86400000;
    const remainingMs = nextDate - Date.now();
    const remainingDays = remainingMs / 86400000;
    if (remainingDays <= 0) dayStatus = 'overdue';
    else if (remainingDays <= 14) dayStatus = 'dueSoon';
  }

  const rank = { overdue: 2, dueSoon: 1, healthy: 0 };
  return rank[kmStatus] >= rank[dayStatus] ? kmStatus : dayStatus;
}

interface Car { user_id: string; current_mileage_km: number | null; maintenance_items: MaintenanceItem[] }

const WEEK_MS = 7 * 86400000 - 3600000; // an hour of slack so "weekly" doesn't slip to 8 days

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

function chunks<T>(list: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

/** Which items are due, as short codes: "o" + id when overdue, "s" + id when due soon. */
function fingerprint(overdue: MaintenanceItem[], dueSoon: MaintenanceItem[]): string {
  return [...overdue.map((i) => 'o' + i.id.slice(0, 8)), ...dueSoon.map((i) => 's' + i.id.slice(0, 8))].sort().join(',');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

  // Sends pushes to every user, so only the scheduler may call it. The cron job
  // sends a new-style secret key (sb_secret_…), which isn't the legacy
  // SUPABASE_SERVICE_ROLE_KEY env value, so ask Auth directly: only secret /
  // service-role keys may list users. The public anon key gets 401/403.
  const bearer = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const adminCheck = bearer
    ? await fetch(`${Deno.env.get('SUPABASE_URL')}/auth/v1/admin/users?per_page=1`, {
        headers: { apikey: bearer, Authorization: `Bearer ${bearer}` },
      })
    : null;
  const allowed = adminCheck?.ok === true;
  if (!allowed) return new Response('Unauthorized', { status: 401, headers: cors });

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );

  const { data: profiles, error: profilesErr } = await supabase
    .from('profiles')
    .select('user_id, push_token, language, last_push_at, last_push_key')
    .not('push_token', 'is', null);
  if (profilesErr) return json({ error: profilesErr.message }, 500);
  if (!profiles?.length) return json({ sent: 0 });

  // All cars and items in a few requests (it used to be two per user, which timed out).
  const cars: Car[] = [];
  for (const ids of chunks(profiles.map((p) => p.user_id), 50)) {
    const { data, error } = await supabase
      .from('cars')
      .select('user_id, current_mileage_km, maintenance_items(id, name, interval_km, interval_days, last_done_at_km, last_done_at)')
      .in('user_id', ids)
      .limit(1000);
    if (error) return json({ error: error.message }, 500);
    cars.push(...((data ?? []) as Car[]));
  }

  const now = Date.now();
  const outbox: { userId: string; key: string; message: Record<string, unknown> }[] = [];

  for (const profile of profiles) {
    const overdue: MaintenanceItem[] = [];
    const dueSoon: MaintenanceItem[] = [];
    for (const car of cars.filter((c) => c.user_id === profile.user_id)) {
      for (const item of car.maintenance_items ?? []) {
        const status = calcStatus(item, car.current_mileage_km ?? 0);
        if (status === 'overdue') overdue.push(item);
        else if (status === 'dueSoon') dueSoon.push(item);
      }
    }
    if (overdue.length === 0 && dueSoon.length === 0) continue;

    // One push when something new becomes due, then at most one a week. The same message
    // every day is how people end up turning notifications off.
    const key = fingerprint(overdue, dueSoon);
    const known = new Set((profile.last_push_key ?? '').split(','));
    const somethingNew = key.split(',').some((k) => !known.has(k));
    const weekPassed = !profile.last_push_at || now - new Date(profile.last_push_at).getTime() >= WEEK_MS;
    if (!somethingNew && !weekPassed) continue;

    // Arabic is the app default, so anyone without a saved language gets Arabic.
    const lang = profile.language === 'en' ? 'en' : 'ar';
    const T = TEXT[lang];
    const title = overdue.length > 0
      ? overdue.length === 1 ? T.overdueOne(nameFor(overdue[0].name, lang)) : T.overdueMany(overdue.length)
      : dueSoon.length === 1 ? T.dueSoonOne(nameFor(dueSoon[0].name, lang)) : T.dueSoonMany(dueSoon.length);
    const body = overdue.length > 0
      ? overdue.slice(0, 3).map((i) => nameFor(i.name, lang)).join(T.sep) + (overdue.length > 3 ? T.more : T.end)
      : T.dueSoonBody;

    outbox.push({
      userId: profile.user_id,
      key,
      message: {
        to: profile.push_token, title, body,
        sound: overdue.length > 0 ? 'default' : undefined,
        data: { type: 'maintenance', status: overdue.length > 0 ? 'overdue' : 'dueSoon' },
      },
    });
  }

  let sent = 0;
  const errors: Record<string, number> = {};
  for (const batch of chunks(outbox, 100)) { // Expo's limit per request
    const res = await fetch(EXPO_PUSH_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(batch.map((o) => o.message)),
    });
    const tickets = (await res.json().catch(() => null))?.data ?? [];
    await Promise.all(batch.map(async (o, i) => {
      const ticket = tickets[i];
      if (ticket?.status === 'ok') {
        sent++;
        await supabase.from('profiles')
          .update({ last_push_at: new Date(now).toISOString(), last_push_key: o.key })
          .eq('user_id', o.userId);
        return;
      }
      const why = ticket?.details?.error ?? `http_${res.status}`;
      errors[why] = (errors[why] ?? 0) + 1;
      // The app was deleted from that phone: stop trying.
      if (why === 'DeviceNotRegistered') {
        await supabase.from('profiles').update({ push_token: null }).eq('user_id', o.userId);
      }
    }));
  }

  return json({ sent, waiting: profiles.length - outbox.length, errors });
});
