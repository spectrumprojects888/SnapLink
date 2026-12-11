import { db, unwrap } from './connection.js';
export const createSession = async () => unwrap(await db.rpc('create_session'));
export const refreshPairing = async id => unwrap(await db.rpc('refresh_pairing', { p_session: id }));
export const joinSession = async secret => unwrap(await db.rpc('join_session', { p_secret: secret }));
export const getSession = async id => unwrap(await db.from('sessions').select('id,phone,expires_at,pair_expires_at').eq('id', id).maybeSingle());
export function drawQR(el, token) {
  el.replaceChildren();
  new QRCode(el, { text: `${location.origin}${location.pathname}#t=${token}`, width: 240, height: 240 });
}
