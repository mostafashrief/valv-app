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
  'accessories belt': 'سير الموتور',
  'drive belt': 'سير الموتور',
  'drive belt kit': 'طقم سير الموتور',
  'poly v belt': 'سير الموتور',
  'serpentine belt': 'سير الموتور',
  'drive belts check': 'فحص سيور الموتور',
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

  // Fetch all profiles that have a push token
  const { data: profiles, error: profilesErr } = await supabase
    .from('profiles')
    // profiles is keyed by user_id; selecting 'id' made every run fail with
    // "column profiles.id does not exist", so no push was ever sent.
    .select('user_id, push_token, language')
    .not('push_token', 'is', null);

  if (profilesErr) {
    return new Response(JSON.stringify({ error: profilesErr.message }), { status: 500, headers: cors });
  }

  const messages: object[] = [];
  let sent = 0;

  for (const profile of profiles ?? []) {
    // Get their active car
    const { data: cars } = await supabase
      .from('cars')
      .select('id, current_mileage_km')
      .eq('user_id', profile.user_id)
      .limit(1);

    if (!cars || cars.length === 0) continue;
    const car = cars[0];

    // Get maintenance items
    const { data: items } = await supabase
      .from('maintenance_items')
      .select('id, name, interval_km, interval_days, last_done_at_km, last_done_at')
      .eq('car_id', car.id);

    if (!items || items.length === 0) continue;

    const overdue = items.filter((i) => calcStatus(i, car.current_mileage_km ?? 0) === 'overdue');
    const dueSoon = items.filter((i) => calcStatus(i, car.current_mileage_km ?? 0) === 'dueSoon');

    if (overdue.length === 0 && dueSoon.length === 0) continue;

    // Arabic is the app default, so anyone without a saved language gets Arabic.
    const lang = profile.language === 'en' ? 'en' : 'ar';
    const T = TEXT[lang];
    const title = overdue.length > 0
      ? overdue.length === 1
        ? T.overdueOne(nameFor(overdue[0].name, lang))
        : T.overdueMany(overdue.length)
      : dueSoon.length === 1
        ? T.dueSoonOne(nameFor(dueSoon[0].name, lang))
        : T.dueSoonMany(dueSoon.length);

    const body = overdue.length > 0
      ? overdue.slice(0, 3).map((i) => nameFor(i.name, lang)).join(T.sep) + (overdue.length > 3 ? T.more : T.end)
      : T.dueSoonBody;

    messages.push({
      to: profile.push_token,
      title,
      body,
      sound: overdue.length > 0 ? 'default' : undefined,
      data: { type: 'maintenance', status: overdue.length > 0 ? 'overdue' : 'dueSoon' },
    });
    sent++;
  }

  if (messages.length === 0) {
    return new Response(JSON.stringify({ sent: 0, message: 'No users with pending items' }), { headers: cors });
  }

  // Send to Expo Push API in batches of 100
  const results = [];
  for (let i = 0; i < messages.length; i += 100) {
    const batch = messages.slice(i, i + 100);
    const res = await fetch(EXPO_PUSH_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(batch),
    });
    results.push(await res.json());
  }

  return new Response(JSON.stringify({ sent, results }), { headers: cors });
});
