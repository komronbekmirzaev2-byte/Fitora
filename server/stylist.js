// FITORA AI Stylist – server side. The API key lives only in environment variables (ANTHROPIC_API_KEY) and never reaches the browser.
// Used by server/index.js (production) and by the Vite dev middleware (vite.config.js).

const SLOTS = ['inner', 'mid', 'outer', 'bottom', 'shoes', 'headwear', 'eyewear', 'wrist', 'bag'];
const LANG_NAME = { ru: 'Russian', uz: 'Uzbek (Latin script)' };
const TASKS = {
  chat: 'Answer the user message as a personal stylist. If the user asks for a look, also return an outfit.',
  create: 'Build ONE complete, stylish outfit from the available items that fits the occasion and weather. Always return an outfit.',
  ootd: 'Pick the "outfit of the day": one fresh, wearable outfit from the available items. Always return an outfit.',
  gaps: 'Analyse the wardrobe and say what is missing (basics, colours, layers, shoes). Return an outfit only if a good one can be made.',
  analyse: 'Analyse the CURRENT outfit: colours, fit/silhouette, occasion, what to improve. Do not invent items. outfit may be null.',
};

export const aiConfigured = (env) => !!(env.ANTHROPIC_API_KEY && String(env.ANTHROPIC_API_KEY).trim());

const clip = (s, n) => String(s ?? '').slice(0, n);

export function buildPrompt(body) {
  const lang = body.lang === 'uz' ? 'uz' : 'ru';
  const task = TASKS[body.task] ? body.task : 'chat';
  const pool = (Array.isArray(body.pool) ? body.pool : []).slice(0, 120).map((p) => ({
    id: clip(p.id, 40),
    slot: SLOTS.includes(p.slot) ? p.slot : null,
    name: clip(p.name, 60),
    colour: clip(p.colour, 30),
    fabric: clip(p.fabric, 20),
    source: p.source === 'wardrobe' ? 'wardrobe' : 'catalog',
  })).filter((p) => p.id && p.slot);
  const current = (Array.isArray(body.current) ? body.current : []).slice(0, 12).map((p) => ({ slot: clip(p.slot, 12), name: clip(p.name, 60), colour: clip(p.colour, 30) }));
  const system = [
    'You are FITORA AI, a friendly, concrete fashion stylist inside a virtual 3D try-on app.',
    `ALWAYS write the user-facing text in ${LANG_NAME[lang]}, regardless of the language of the item names.`,
    'You may ONLY use items from the AVAILABLE ITEMS list (use their exact ids). Never invent items, brands, shops or prices.',
    'Item slots: inner = base tee/shirt, mid = hoodie/sweater, outer = jacket, bottom = trousers/jeans/shorts, shoes, headwear, eyewear, wrist = watch, bag.',
    'A good outfit has at least: a top (inner or mid), a bottom and shoes. Layers are optional. Prefer wardrobe items over catalog items.',
    'Keep colours harmonious: 1-2 neutrals + at most one accent. Match the weather: cold -> outer layer, rain -> jacket, hot -> light tops/shorts.',
    'Reply as ONE JSON object and nothing else: {"reply": string (max ~900 characters, plain text, no markdown tables), "outfit": null | {"<slot>": "<item id>", ...}, "missing": string[] (short names of useful pieces the user does not have, max 5)}.',
    `Task: ${TASKS[task]}`,
  ].join('\n');
  const ctx = [
    `AVAILABLE ITEMS (JSON): ${JSON.stringify(pool)}`,
    current.length ? `CURRENT OUTFIT (JSON): ${JSON.stringify(current)}` : 'CURRENT OUTFIT: empty',
    body.weather ? `WEATHER: ${clip(body.weather, 120)}` : '',
    body.occasion ? `OCCASION: ${clip(body.occasion, 60)}` : '',
  ].filter(Boolean).join('\n');
  const history = (Array.isArray(body.messages) ? body.messages : []).slice(-8).filter((m) => m && (m.role === 'user' || m.role === 'assistant') && m.content).map((m) => ({ role: m.role, content: clip(m.content, 1500) }));
  if (!history.length || history[history.length - 1].role !== 'user') history.push({ role: 'user', content: clip(body.text || 'Suggest an outfit.', 1500) });
  history[0] = history[0].role === 'user' ? history[0] : { role: 'user', content: '(start)' };
  history[history.length - 1] = { role: 'user', content: `${ctx}\n\nUSER REQUEST: ${history[history.length - 1].content}` };
  return { system, messages: history, pool, lang };
}

/** Pull the JSON object out of the model text (tolerates ``` fences) and validate it against the pool. */
export function parseModelText(text, pool) {
  let obj = null;
  const m = String(text).match(/\{[\s\S]*\}/);
  if (m) {
    try {
      obj = JSON.parse(m[0]);
    } catch {
      obj = null;
    }
  }
  if (!obj || typeof obj !== 'object') return { reply: clip(text, 1200).trim() || '…', outfit: null, missing: [] };
  const ids = new Map(pool.map((p) => [p.id, p]));
  let outfit = null;
  if (obj.outfit && typeof obj.outfit === 'object') {
    outfit = {};
    for (const [slot, id] of Object.entries(obj.outfit)) {
      const p = ids.get(String(id));
      if (SLOTS.includes(slot) && p && p.slot === slot) outfit[slot] = p.id;
    }
    if (!Object.keys(outfit).length) outfit = null;
  }
  return {
    reply: clip(obj.reply, 1500).trim() || '…',
    outfit,
    missing: Array.isArray(obj.missing) ? obj.missing.slice(0, 5).map((s) => clip(s, 40)) : [],
  };
}

export async function handleStylist(body, env = process.env) {
  if (!aiConfigured(env)) return { status: 503, json: { error: 'not_configured' } };
  const { system, messages, pool } = buildPrompt(body || {});
  const base = (env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com').replace(/\/$/, '');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 45000);
  try {
    const r = await fetch(`${base}/v1/messages`, {
      method: 'POST',
      signal: ctrl.signal,
      headers: { 'content-type': 'application/json', 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: env.FITORA_AI_MODEL || 'claude-sonnet-4-5', max_tokens: 1200, system, messages }),
    });
    if (!r.ok) {
      const detail = clip(await r.text().catch(() => ''), 300);
      return { status: 502, json: { error: 'upstream', status: r.status, detail } };
    }
    const data = await r.json();
    const text = (data.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('\n');
    return { status: 200, json: parseModelText(text, pool) };
  } catch (e) {
    return { status: 504, json: { error: e && e.name === 'AbortError' ? 'timeout' : 'network' } };
  } finally {
    clearTimeout(timer);
  }
}

// very small in-memory rate limit: 20 requests / minute / IP
const hits = new Map();
export function rateLimited(ip) {
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter((t) => now - t < 60000);
  arr.push(now);
  hits.set(ip, arr);
  if (hits.size > 5000) hits.clear();
  return arr.length > 20;
}

/** Shared HTTP handler for /api/* (Node req/res). Returns true when the request was handled. */
export async function handleApi(req, res, env = process.env) {
  const url = (req.url || '').split('?')[0];
  if (!url.startsWith('/api/')) return false;
  const send = (status, json) => {
    res.statusCode = status;
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.setHeader('cache-control', 'no-store');
    res.end(JSON.stringify(json));
  };
  if (url === '/api/health') return send(200, { ai: aiConfigured(env) }), true;
  if (url === '/api/stylist' && req.method === 'POST') {
    const ip = req.socket && req.socket.remoteAddress ? req.socket.remoteAddress : 'x';
    if (rateLimited(ip)) return send(429, { error: 'rate_limited' }), true;
    let raw = '';
    let tooBig = false;
    req.on('data', (c) => {
      raw += c;
      if (raw.length > 120000) {
        tooBig = true;
        req.destroy();
      }
    });
    await new Promise((ok) => req.on('end', ok).on('close', ok));
    if (tooBig) return send(413, { error: 'too_large' }), true;
    let body;
    try {
      body = JSON.parse(raw || '{}');
    } catch {
      return send(400, { error: 'bad_json' }), true;
    }
    const out = await handleStylist(body, env);
    return send(out.status, out.json), true;
  }
  return send(404, { error: 'not_found' }), true;
}
