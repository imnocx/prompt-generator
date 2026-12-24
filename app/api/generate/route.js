// Berjalan hanya di server: API key tidak pernah dikirim ke browser.
import { KEYS, LIMITS, buildRequest } from '../../../lib/request.mjs';

export const maxDuration = 60;
const hits = new Map(); // limit per instance server (best effort)

const reply = (body, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const fail = (error, status) => reply({ error }, status);

function limited(ip) {
  const now = Date.now();
  if (hits.size > 5000) hits.clear();
  const recent = (hits.get(ip) || []).filter((t) => now - t < 60_000);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > 8;
}

export async function POST(req) {
  const origin = req.headers.get('origin');
  let sameOrigin = false;
  try { sameOrigin = new URL(origin).host === req.headers.get('host'); } catch {}
  if (!sameOrigin) return fail('Permintaan ditolak.', 403);
  if (!req.headers.get('content-type')?.includes('application/json')) return fail('Format tidak didukung.', 415);

  const ip = req.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'local';
  if (limited(ip)) return fail('Terlalu sering. Coba lagi dalam 1 menit.', 429);

  let body;
  try {
    const raw = await req.text();
    if (raw.length > LIMITS.body) return fail('Referensi atau teks terlalu besar.', 413);
    body = JSON.parse(raw);
  } catch { return fail('Data tidak valid.', 400); }

  const request = buildRequest(body);
  if (request.error) return fail(request.error, 400);

  const key = process.env.GEMINI_API_KEY;
  if (!key) return fail('GEMINI_API_KEY belum diatur di server.', 500);
  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';

  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      signal: AbortSignal.timeout(55_000),
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: request.system }] },
        contents: [{ role: 'user', parts: request.parts }],
        generationConfig: {
          maxOutputTokens: 8192,
          responseMimeType: 'application/json',
          responseSchema: {
            type: 'OBJECT',
            properties: Object.fromEntries(KEYS.map((k) => [k, { type: 'STRING' }])),
            required: KEYS,
          },
        },
      }),
    });
    if (!res.ok) {
      console.error('Gemini status', res.status);
      return fail(res.status === 429 ? 'Kuota Gemini habis. Coba lagi nanti.' : 'Layanan AI sedang bermasalah.', 502);
    }
    const data = await res.json();
    const text = data.candidates?.[0]?.content?.parts?.filter((p) => !p.thought).map((p) => p.text || '').join('');
    const parsed = JSON.parse(text);
    if (!KEYS.every((k) => typeof parsed[k] === 'string')) throw new Error('shape');
    return reply(Object.fromEntries(KEYS.map((k) => [k, parsed[k]])));
  } catch (e) {
    console.error('Generate failed', e.name);
    return fail('Gagal membuat prompt. Coba lagi.', 502);
  }
}
