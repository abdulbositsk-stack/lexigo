import { json as reply, randomBytes, sha256Hex } from './lib.js';

// Homework links for LexiGo. A teacher makes a word quiz and gets two codes:
// the public id goes in the link students open; the teacher key (never
// stored, only its hash) reads the results. Each student's answer is a
// separate record, so many students can submit at once without losing any.
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const TTL = 60 * 24 * 3600;          // links and results are kept 60 days
const MAX_WORDS = 60, MAX_SUBMITS = 300;

const code = n => [...randomBytes(n)].map(b => ALPHABET[b % 32]).join('');
const clean = (v, n) => { const c = String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return c.length === n && [...c].every(ch => ALPHABET.includes(ch)) ? c : ''; };
const str = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);

function cleanWords(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set(), out = [];
  for (const w of list) {
    const word = str(w && w.word, 60), uzb = str(w && w.uzb, 80);
    if (!word || !uzb || seen.has(word.toLowerCase())) continue;
    seen.add(word.toLowerCase());
    out.push({ word, uzb, emoji: str(w.emoji, 8) });
    if (out.length >= MAX_WORDS) break;
  }
  return out;
}

// Lexify (a different site) reads homework words with action "get", so the
// answers allow any origin. Results need the teacher key, so this is safe.
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400' };
export async function handleHomework(request, env, store) {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  const res = await handle(request, env, store);
  for (const [k, v] of Object.entries(CORS)) res.headers.set(k, v);
  return res;
}

async function handle(request, env, store) {
  if (request.method !== 'POST') return reply(405, { ok: false, error: 'Use POST.' });
  let body;
  try { body = await request.json(); } catch { return reply(400, { ok: false, error: 'Invalid request.' }); }
  if (!store) return reply(503, { ok: false, error: 'Homework storage is unavailable right now.' });

  try {
    if (body.action === 'create') {
      const words = cleanWords(body.words);
      if (words.length < 4) return reply(400, { ok: false, error: 'A homework needs at least 4 words with Uzbek meanings.' });
      const id = code(10), key = code(24);
      const meta = {
        title: str(body.title, 80) || 'Homework', className: str(body.className, 60),
        words, createdAt: Date.now(), keyHash: await sha256Hex('lexigo-hw:' + key)
      };
      await store.set('hw/' + id + '/meta.json', JSON.stringify(meta), { ttl: TTL });
      return reply(200, { ok: true, id, key, createdAt: meta.createdAt });
    }

    const id = clean(body.id, 10);
    if (!id) return reply(400, { ok: false, error: 'That homework link is not valid.' });
    const meta = await store.get('hw/' + id + '/meta.json');
    if (!meta) return reply(404, { ok: false, error: 'This homework was not found. It may have expired.' });

    if (body.action === 'get') {
      return reply(200, { ok: true, title: meta.title, className: meta.className, words: meta.words, closed: !!meta.closed });
    }

    if (body.action === 'submit') {
      if (meta.closed) return reply(403, { ok: false, error: 'The teacher has closed this homework.' });
      const name = str(body.name, 40);
      if (!name) return reply(400, { ok: false, error: 'Write your name first.' });
      const known = new Map(meta.words.map(w => [w.word.toLowerCase(), w]));
      const answers = (Array.isArray(body.answers) ? body.answers : []).slice(0, MAX_WORDS)
        .filter(a => a && known.has(String(a.word || '').toLowerCase()))
        .map(a => ({ word: known.get(String(a.word).toLowerCase()).word, pass: !!a.pass }));
      if (!answers.length) return reply(400, { ok: false, error: 'No answers to save.' });
      const keys = await store.list('hw/' + id + '/r/');
      if (keys.length >= MAX_SUBMITS) return reply(429, { ok: false, error: 'This homework has too many answers already.' });
      const rec = {
        name, answers, score: answers.filter(a => a.pass).length, total: answers.length,
        durationMs: Math.max(0, Math.min(Number(body.durationMs) || 0, 6 * 3600 * 1000)), at: Date.now()
      };
      await store.set('hw/' + id + '/r/' + rec.at + '-' + code(4), JSON.stringify(rec), { ttl: TTL });
      return reply(200, { ok: true, score: rec.score, total: rec.total });
    }

    // Teacher actions need the key.
    const key = clean(body.key, 24);
    if (!key || (await sha256Hex('lexigo-hw:' + key)) !== meta.keyHash) return reply(403, { ok: false, error: 'This device cannot read the results of that homework.' });

    if (body.action === 'results') {
      const keys = await store.list('hw/' + id + '/r/');
      const results = (await Promise.all(keys.map(k => store.get(k)))).filter(Boolean).sort((a, b) => a.at - b.at);
      return reply(200, { ok: true, title: meta.title, words: meta.words.length, closed: !!meta.closed, results });
    }
    if (body.action === 'close' || body.action === 'reopen') {
      meta.closed = body.action === 'close';
      await store.set('hw/' + id + '/meta.json', JSON.stringify(meta), { ttl: TTL });
      return reply(200, { ok: true, closed: meta.closed });
    }
    return reply(400, { ok: false, error: 'Unknown action.' });
  } catch (error) {
    return reply(500, { ok: false, error: 'Homework service failed. Try again in a moment.' });
  }
}
