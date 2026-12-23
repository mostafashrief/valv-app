import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { SignJWT, importPKCS8 } from 'npm:jose@5';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

const BUCKET = 'receipts';
const STORAGE_PREFIX = `${Deno.env.get('SUPABASE_URL')}/storage/v1/object/public/${BUCKET}/`;

// Every file under a storage prefix, depth-first (folders come back with id = null).
async function listAll(admin: any, prefix: string): Promise<string[]> {
  const out: string[] = [];
  const { data } = await admin.storage.from(BUCKET).list(prefix, { limit: 1000 });
  for (const entry of data ?? []) {
    const path = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.id === null) out.push(...(await listAll(admin, path)));
    else out.push(path);
  }
  return out;
}

// Apple requires apps that offer Sign in with Apple to revoke the user's token
// when they delete their account (App Review Guideline 5.1.1(v)). The app sends
// a fresh authorization code; we exchange it for a refresh token and revoke it.
// Needs these Edge Function secrets: APPLE_TEAM_ID, APPLE_KEY_ID,
// APPLE_PRIVATE_KEY (the .p8 contents) and APPLE_CLIENT_ID (the bundle ID).
async function revokeApple(code: string): Promise<'revoked' | 'not_configured' | 'failed'> {
  const teamId = Deno.env.get('APPLE_TEAM_ID');
  const keyId = Deno.env.get('APPLE_KEY_ID');
  const privateKey = Deno.env.get('APPLE_PRIVATE_KEY');
  const clientId = Deno.env.get('APPLE_CLIENT_ID') ?? 'com.carvalv.app';
  if (!teamId || !keyId || !privateKey) return 'not_configured';
  try {
    const key = await importPKCS8(privateKey.replace(/\\n/g, '\n'), 'ES256');
    const clientSecret = await new SignJWT({})
      .setProtectedHeader({ alg: 'ES256', kid: keyId })
      .setIssuer(teamId)
      .setSubject(clientId)
      .setAudience('https://appleid.apple.com')
      .setIssuedAt()
      .setExpirationTime('5m')
      .sign(key);
    const form = (o: Record<string, string>) => new URLSearchParams(o).toString();
    const headers = { 'Content-Type': 'application/x-www-form-urlencoded' };
    const tokenRes = await fetch('https://appleid.apple.com/auth/token', {
      method: 'POST', headers,
      body: form({ client_id: clientId, client_secret: clientSecret, code, grant_type: 'authorization_code' }),
    });
    const tokens = await tokenRes.json();
    const token = tokens.refresh_token ?? tokens.access_token;
    if (!token) return 'failed';
    const revokeRes = await fetch('https://appleid.apple.com/auth/revoke', {
      method: 'POST', headers,
      body: form({
        client_id: clientId, client_secret: clientSecret, token,
        token_type_hint: tokens.refresh_token ? 'refresh_token' : 'access_token',
      }),
    });
    return revokeRes.ok ? 'revoked' : 'failed';
  } catch (e) {
    console.error('[delete-account] Apple revoke failed:', e);
    return 'failed';
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  const authHeader = req.headers.get('Authorization');
  if (!authHeader) return new Response('Unauthorized', { status: 401, headers: corsHeaders });

  // Client with user's JWT — for RLS-protected deletes
  const userClient = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    { global: { headers: { Authorization: authHeader } } }
  );

  // Admin client — for storage and deleting the auth user
  const adminClient = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );

  // Verify JWT and get user id
  const { data: { user }, error: userError } = await userClient.auth.getUser();
  if (userError || !user) return new Response('Unauthorized', { status: 401, headers: corsHeaders });
  const userId = user.id;

  let appleCode: string | undefined;
  try { appleCode = (await req.json())?.apple_authorization_code; } catch { /* no body */ }

  // ── Uploaded photos (receipts, odometer scans, booklets) ─────────────────────
  // New uploads live under "<userId>/…" and "booklets/<userId>/…". Older ones
  // used shared folders, so also remove every file a service log points at.
  const { data: userCars } = await userClient.from('cars').select('id').eq('user_id', userId);
  const carIds = (userCars ?? []).map((c: any) => c.id);
  const files = new Set<string>([
    ...(await listAll(adminClient, userId)),
    ...(await listAll(adminClient, `booklets/${userId}`)),
  ]);
  if (carIds.length > 0) {
    const { data: logs } = await userClient.from('service_logs').select('receipt_url').in('car_id', carIds);
    for (const l of logs ?? []) {
      if (typeof l.receipt_url === 'string' && l.receipt_url.startsWith(STORAGE_PREFIX)) {
        const path = decodeURIComponent(l.receipt_url.slice(STORAGE_PREFIX.length));
        // receipt_url is written by the app, so never trust it to point at someone else's folder.
        if (!/^(booklets\/)?[0-9a-f]{8}-[0-9a-f-]{27}\//i.test(path)) files.add(path);
      }
    }
  }
  const paths = [...files];
  for (let i = 0; i < paths.length; i += 100) {
    const { error } = await adminClient.storage.from(BUCKET).remove(paths.slice(i, i + 100));
    if (error) console.error('[delete-account] storage remove failed:', error.message);
  }

  // ── Rows, in FK order: service_logs → mileage_logs → maintenance_items → cars → profiles
  if (carIds.length > 0) {
    await userClient.from('service_logs').delete().in('car_id', carIds);
    await userClient.from('mileage_logs').delete().in('car_id', carIds);
    await userClient.from('maintenance_items').delete().in('car_id', carIds);
    await userClient.from('cars').delete().in('id', carIds);
  }
  await userClient.from('profiles').delete().eq('user_id', userId);

  // ── Sign in with Apple token ─────────────────────────────────────────────────
  const apple = appleCode ? await revokeApple(appleCode) : 'not_requested';

  // ── Auth user (cascades booklet_uploads and other user_id tables) ─────────────
  const { error: deleteError } = await adminClient.auth.admin.deleteUser(userId);
  if (deleteError) return json({ error: deleteError.message }, 500);

  return json({ success: true, files_removed: paths.length, apple });
});
