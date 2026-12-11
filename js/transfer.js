import { db, unwrap } from './connection.js';
import { SUPABASE_URL, SUPABASE_KEY, MAX_BYTES } from './supabase-config.js';

export async function upload(sid, id, blob, onProgress) {
  if (blob.type !== 'image/jpeg' || blob.size > MAX_BYTES) throw new Error('Photo must be a JPEG under 25 MB.');
  const path = `${sid}/${id}.jpg`;
  const { data: { session } } = await db.auth.getSession();
  await new Promise((ok, no) => {
    const x = new XMLHttpRequest();
    x.open('POST', `${SUPABASE_URL}/storage/v1/object/photos/${path}`);
    x.setRequestHeader('Authorization', `Bearer ${session.access_token}`);
    x.setRequestHeader('apikey', SUPABASE_KEY);
    x.setRequestHeader('Content-Type', blob.type);
    x.upload.onprogress = e => onProgress(Math.round(e.loaded / e.total * 100));
    x.onload = () => (x.status < 300 || /Duplicate|already exists/i.test(x.responseText)) ? ok() : no(new Error('Upload refused. Pairing may have ended.'));
    x.onerror = x.ontimeout = () => no(new Error('Upload interrupted.'));
    x.timeout = 120000;
    x.send(blob);
  });
  const { error } = await db.from('photos').insert({ id, session_id: sid, path, size: blob.size });
  if (error && error.code !== '23505') throw error;
}
export const listPhotos = async sid => unwrap(await db.from('photos').select('*').eq('session_id', sid).order('created_at'));
export const fetchBlob = async path => unwrap(await db.storage.from('photos').download(path));
export const setStatus = async (id, status) => unwrap(await db.from('photos').update({ status }).eq('id', id));
export async function purge(row) {
  unwrap(await db.storage.from('photos').remove([row.path]));
  unwrap(await db.from('photos').update({ path: null }).eq('id', row.id));
}
export async function removePhoto(row) {
  if (row.path) unwrap(await db.storage.from('photos').remove([row.path]));
  unwrap(await db.from('photos').delete().eq('id', row.id));
}
