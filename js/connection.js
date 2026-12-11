import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';
import { SUPABASE_URL, SUPABASE_KEY } from './supabase-config.js';
export const db = createClient(SUPABASE_URL, SUPABASE_KEY);

export async function signIn() {
  const { data } = await db.auth.getSession();
  if (data.session) return;
  const { error } = await db.auth.signInAnonymously();
  if (error) throw error;
}
export const unwrap = ({ data, error }) => { if (error) throw error; return data; };

// Presence shows whether the other device is open. Polling covers missed realtime events.
export function watch(sid, role, onChange, onPeer) {
  const ch = db.channel(`s:${sid}`, { config: { presence: { key: role } } });
  ch.on('presence', { event: 'sync' }, () => onPeer(Boolean(ch.presenceState()[role === 'pc' ? 'phone' : 'pc'])))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'photos', filter: `session_id=eq.${sid}` }, onChange)
    .subscribe(s => { if (s === 'SUBSCRIBED') { ch.track({ at: Date.now() }); onChange(); } else onPeer(false); });
  const timer = setInterval(onChange, 5000);
  addEventListener('online', onChange);
  return () => { clearInterval(timer); removeEventListener('online', onChange); db.removeChannel(ch); };
}
