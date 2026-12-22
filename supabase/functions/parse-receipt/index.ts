import Anthropic from 'npm:@anthropic-ai/sdk@0.37.0';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};


// Only signed-in Carvalv users may spend Claude credit. The public anon key also
// passes Supabase's JWT check, so verify there's a real user behind the token.
async function requireUser(req: Request): Promise<Response | null> {
  const auth = req.headers.get('Authorization') ?? '';
  const res = await fetch(`${Deno.env.get('SUPABASE_URL')}/auth/v1/user`, {
    headers: { Authorization: auth, apikey: req.headers.get('apikey') ?? Deno.env.get('SUPABASE_ANON_KEY') ?? '' },
  });
  if (!res.ok) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401, headers: { ...cors, 'Content-Type': 'application/json' },
    });
  }
  return null;
}

// Only read images from this project's own storage, never arbitrary URLs.
function isOwnStorageUrl(url: string): boolean {
  const base = `${Deno.env.get('SUPABASE_URL')}/storage/v1/object/`;
  return typeof url === 'string' && url.startsWith(base);
}

// The model sometimes wraps JSON in ```json fences; strip them before parsing.
function parseModelJson(raw: string): Record<string, unknown> {
  const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  return JSON.parse(cleaned || '{}');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

  const denied = await requireUser(req);
  if (denied) return denied;

  try {
    const { image_url } = await req.json();
    if (!image_url || !isOwnStorageUrl(image_url)) {
      return new Response(JSON.stringify({ error: 'image_url must point to Carvalv storage' }), {
        status: 400, headers: { ...cors, 'Content-Type': 'application/json' },
      });
    }

    const client = new Anthropic({ apiKey: Deno.env.get('ANTHROPIC_API_KEY')! });

    const msg = await client.messages.create({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 512,
      messages: [{
        role: 'user',
        content: [
          { type: 'image', source: { type: 'url', url: image_url } },
          {
            type: 'text',
            text: `This is a car service receipt. Extract info and return ONLY valid JSON — no markdown, no explanation:
{
  "done_at_km": <odometer/mileage as integer, or null>,
  "done_at_date": <"YYYY-MM-DD", or null>,
  "cost_egp": <total amount as number, or null>,
  "workshop": <name of the garage, dealer or shop as printed, max 60 chars, or null>,
  "notes": <the parts and oil used with brand, grade or size as printed, max 120 chars, or null>
}`,
          },
        ],
      }],
    });

    const raw = msg.content[0].type === 'text' ? msg.content[0].text.trim() : '{}';
    const parsed = parseModelJson(raw);

    return new Response(JSON.stringify(parsed), {
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
  }
});
