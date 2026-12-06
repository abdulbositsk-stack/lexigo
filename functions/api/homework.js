// Cloudflare Pages Function: POST /api/homework
// Needs a KV namespace bound as LEXIGO_KV.
import { handleHomework } from '../../server/homework.js';
import { kvStore } from '../../server/lib.js';

export const onRequest = ({ request, env }) =>
  handleHomework(request, env, env.LEXIGO_KV ? kvStore(env.LEXIGO_KV, 'homework:') : null);
