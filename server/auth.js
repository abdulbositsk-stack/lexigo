import { json as reply, randomBytes, sha256Hex, toHex } from './lib.js';
import { collectSharedPairs, sharedBotInfo, sharedToken, telegram } from './auto-telegram.js';

// Teacher logins for LexiGo, through the shared LexiGo Telegram bot.
//   start            -> { nonce, bot }  the page opens t.me/<bot>?start=lg<nonce>
//   check { nonce }  -> { token, me } once the teacher pressed Start in the bot
//   me { token, stats } -> who is signed in, whether blocked, whether admin
//   users / block / unblock   (the owner only; a blocked teacher cannot open LexiGo)
// Stored per teacher: Telegram id, name, @username, first and last visit,
// numbers of classes and students. Sessions keep only a hash of the token.
// If the bot is not set up, "enabled: false" tells the page to skip login.
const ADMIN = env => String(env.LEXIGO_ADMIN_TG_ID || '5516285772');
const SESSION_DAYS = 365;
const nonceOk = n => /^[A-Za-z0-9]{24}$/.test(String(n || ''));
const tokenOk = t => /^[a-f0-9]{64}$/.test(String(t || ''));

async function session(store, token) {
  if (!tokenOk(token)) return null;
  const s = await store.get('sess/' + await sha256Hex(token) + '.json');
  return s && s.exp > Date.now() ? s : null;
}
function view(u, env) {
  return { id: u.id, name: u.name, username: u.username, blocked: !!u.blocked, admin: u.id === ADMIN(env) };
}

export async function handleAuth(request, env, store) {
  if (request.method !== 'POST') return reply(405, { ok: false, error: 'POST only.' });
  let body;
  try { body = await request.json(); } catch { return reply(400, { ok: false, error: 'Invalid request.' }); }
  const token = sharedToken(env);
  if (!token || !store) return reply(200, { ok: true, enabled: false });
  const now = Date.now();

  try {
    if (body.action === 'start') {
      const nonce = [...randomBytes(24)].map(b => 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789'[b % 55]).join('');
      await store.set('login/' + nonce + '.json', JSON.stringify({ exp: now + 15 * 60 * 1000 }));
      const bot = await sharedBotInfo(env);
      return reply(200, { ok: true, enabled: true, nonce, bot: bot && bot.username });
    }

    if (body.action === 'check') {
      if (!nonceOk(body.nonce)) return reply(400, { ok: false, error: 'Invalid login.' });
      let w = await store.get('login/' + body.nonce + '.json');
      if (!w || w.exp < now) return reply(200, { ok: true, expired: true });
      if (!w.user) { await collectSharedPairs(store, token); w = await store.get('login/' + body.nonce + '.json'); }
      if (!w || !w.user) return reply(200, { ok: true, waiting: true });
      await store.delete('login/' + body.nonce + '.json').catch(() => {});
      const ukey = 'user/' + w.user.id + '.json';
      const old = await store.get(ukey);
      const u = { ...(old || { joined: now, classes: 0, students: 0 }), ...w.user, last: now, blocked: old ? !!old.blocked : false };
      await store.set(ukey, JSON.stringify(u));
      if (!old && u.id !== ADMIN(env)) {
        telegram(token, 'sendMessage', { chat_id: ADMIN(env), text: '🆕 LexiGo\'ga yangi o\'qituvchi kirdi: ' + u.name + (u.username ? ' (@' + u.username + ')' : '') }).catch(() => {});
      }
      const t = toHex(randomBytes(32));
      await store.set('sess/' + await sha256Hex(t) + '.json', JSON.stringify({ id: u.id, exp: now + SESSION_DAYS * 86400000 }));
      return reply(200, { ok: true, token: t, me: view(u, env) });
    }

    const s = await session(store, body.token);
    if (!s) return reply(401, { ok: false, login: true, error: 'Please sign in again.' });
    const ukey = 'user/' + s.id + '.json';
    const u = await store.get(ukey);
    if (!u) return reply(401, { ok: false, login: true, error: 'Please sign in again.' });

    if (body.action === 'me') {
      const st = body.stats || {};
      const classes = Math.max(0, Math.min(9999, Number(st.classes) || 0)), students = Math.max(0, Math.min(99999, Number(st.students) || 0));
      // Save at most once an hour, or when the numbers changed (KV writes are limited).
      if (now - (u.last || 0) > 3600000 || classes !== u.classes || students !== u.students) {
        await store.set(ukey, JSON.stringify({ ...u, last: now, classes, students }));
      }
      return reply(200, { ok: true, enabled: true, me: view(u, env) });
    }

    if (u.id !== ADMIN(env)) return reply(403, { ok: false, error: 'Only the LexiGo owner can do this.' });

    if (body.action === 'users') {
      const keys = await store.list('user/');
      const users = (await Promise.all(keys.map(k => store.get(k)))).filter(Boolean)
        .map(x => ({ id: x.id, name: x.name, username: x.username, joined: x.joined, last: x.last, classes: x.classes || 0, students: x.students || 0, blocked: !!x.blocked, admin: x.id === ADMIN(env) }))
        .sort((a, b) => (b.last || 0) - (a.last || 0));
      return reply(200, { ok: true, users });
    }

    if (body.action === 'block' || body.action === 'unblock') {
      const id = String(body.id || '').replace(/\D/g, '');
      if (!id || id === ADMIN(env)) return reply(400, { ok: false, error: 'You cannot block this account.' });
      const tk = 'user/' + id + '.json', t = await store.get(tk);
      if (!t) return reply(404, { ok: false, error: 'Teacher not found.' });
      await store.set(tk, JSON.stringify({ ...t, blocked: body.action === 'block' }));
      return reply(200, { ok: true });
    }

    return reply(400, { ok: false, error: 'Unknown action.' });
  } catch (e) {
    return reply(500, { ok: false, error: 'Sign-in failed. Try again in a moment.' });
  }
}
