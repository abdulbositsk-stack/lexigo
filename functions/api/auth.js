// Cloudflare Pages Function: POST /api/auth (teacher login and admin list).
// Uses the same KV namespace and prefix as the Telegram bot, because login
// messages arrive through the same bot update queue.
import { handleAuth } from '../../server/auth.js';
import { kvStore } from '../../server/lib.js';

export const onRequest = ({ request, env }) =>
  handleAuth(request, env, env.LEXIGO_KV ? kvStore(env.LEXIGO_KV, 'tg:') : null);
