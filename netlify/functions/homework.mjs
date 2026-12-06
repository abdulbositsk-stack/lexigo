import { getStore } from '@netlify/blobs';
import { handleHomework } from '../../server/homework.js';
import { blobStore } from '../../server/lib.js';

export default request => {
  let store = null;
  try { store = blobStore(getStore('lexigo-homework-v1')); } catch {}
  return handleHomework(request, process.env, store);
};
export const config = { path: '/api/homework' };
