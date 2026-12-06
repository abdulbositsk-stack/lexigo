import { getStore } from '@netlify/blobs';
import { handleAuth } from '../../server/auth.js';
import { blobStore } from '../../server/lib.js';

export default request => {
  let store = null;
  try { store = blobStore(getStore('lexigo-auto-telegram-v1')); } catch {}
  return handleAuth(request, process.env, store);
};
export const config = { path: '/api/auth' };
