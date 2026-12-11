import { signIn, watch } from './connection.js';
import * as pair from './pairing.js';
import * as cam from './camera.js';
import * as tx from './transfer.js';
import * as fs from './storage.js';

const $ = id => document.getElementById(id);
const status = t => $('status').textContent = t;
const notice = t => { $('notice').textContent = t || ''; $('notice').hidden = !t; };
const guard = fn => async (...a) => { try { await fn(...a); } catch (e) { if (e.name !== 'AbortError') notice(e.message); } };
const button = (label, fn) => { const b = document.createElement('button'); b.textContent = label; b.onclick = guard(fn); return b; };
const fileName = r => `SnapLink_${new Date(r.created_at).toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '_')}_${r.id.slice(0, 6)}.jpg`;
addEventListener('offline', () => notice('Internet disconnected. Transfers resume when you are back online.'));
addEventListener('online', () => notice(''));

async function receiver() {
  $('pc').hidden = false;
  let s = JSON.parse(localStorage.getItem('sl-pc') || 'null'), row, stop, peer = false;
  const blobs = new Map(), urls = new Map(), failed = new Set();
  const downloaded = new Set(JSON.parse(localStorage.getItem('sl-dl') || '[]'));
  const store = () => localStorage.setItem('sl-pc', JSON.stringify(s));

  const folderUI = async () => {
    const ok = await fs.permitted(), name = fs.folderName();
    $('pick').hidden = !fs.supported;
    $('allow').hidden = !name || ok;
    $('folder').textContent = !fs.supported ? 'This browser can’t write to folders. Photos go to Downloads; confirm each one.'
      : !name ? 'No folder selected. Photos wait in the cloud.' : ok ? `Saving to “${name}”` : `Permission needed for “${name}”`;
  };

  let running = false, again = false;
  async function sync() {
    if (running) { again = true; return; }
    running = true;
    try {
      row = await pair.getSession(s.id);
      const rows = await tx.listPhotos(s.id), canSave = await fs.permitted();
      for (const r of rows) {
        const name = fileName(r);
        try {
          if (r.path && !blobs.has(r.id)) blobs.set(r.id, await tx.fetchBlob(r.path));
          if (r.status !== 'saved' && canSave) {
            await fs.save(name, blobs.get(r.id));
            await tx.setStatus(r.id, 'saved'); r.status = 'saved'; failed.delete(r.id);
          } else if (r.status !== 'saved' && !fs.supported && !downloaded.has(r.id)) {
            fs.download(name, blobs.get(r.id)); downloaded.add(r.id);
            localStorage.setItem('sl-dl', JSON.stringify([...downloaded]));
          }
          if (r.status === 'saved' && r.path) await tx.purge(r);
          if (!blobs.has(r.id) && canSave) blobs.set(r.id, await fs.readSaved(name));
        } catch (e) {
          if (r.status !== 'saved') { failed.add(r.id); await tx.setStatus(r.id, 'failed').catch(() => {}); notice(`Could not save ${name}: ${e.message}. Retrying.`); }
        }
      }
      render(rows); await folderUI();
    } catch (e) { notice(`Connection problem: ${e.message}. Retrying.`); }
    running = false;
    if (again) { again = false; sync(); }
  }

  function render(rows) {
    $('empty').hidden = rows.length > 0;
    $('counts').textContent = `${rows.length} received, ${rows.filter(r => r.status === 'saved').length} saved, ${failed.size} failed`;
    $('gallery').replaceChildren(...[...rows].reverse().map(r => {
      const f = document.createElement('figure'), img = new Image(), cap = document.createElement('figcaption'), b = blobs.get(r.id), name = fileName(r);
      if (b && !urls.has(r.id)) urls.set(r.id, URL.createObjectURL(b));
      if (urls.has(r.id)) img.src = urls.get(r.id);
      img.alt = name; img.onclick = () => { $('full').querySelector('img').src = img.src; $('full').showModal(); };
      cap.textContent = `${name}, ${new Date(r.created_at).toLocaleTimeString()}, ${r.status === 'saved' ? 'saved' : failed.has(r.id) ? 'save failed' : 'waiting to be saved'}`;
      f.append(img, cap);
      if (b) f.append(button('Download', () => fs.download(name, b)));
      if (!fs.supported && r.status !== 'saved') f.append(button('Confirm saved', async () => { await tx.setStatus(r.id, 'saved'); await sync(); }));
      f.append(button('Delete', async () => {
        if (!confirm('Remove from SnapLink? A file already in your folder is kept.')) return;
        await tx.removePhoto(r); await sync();
      }));
      return f;
    }));
  }

  function show() { pair.drawQR($('qr'), s.token); $('code').textContent = s.code.replace(/(.{4})/, '$1 '); }
  async function start(fresh) {
    if (fresh || !s || !(await pair.getSession(s.id))) { s = await pair.createSession(); store(); }
    stop?.(); show();
    stop = watch(s.id, 'pc', sync, p => { peer = p; status(p ? 'Phone connected' : 'Waiting for phone'); });
  }
  setInterval(() => {
    if (!row) return;
    const left = new Date(row.phone ? row.expires_at : row.pair_expires_at) - Date.now();
    const t = new Date(Math.max(0, left)).toISOString().slice(11, 19);
    $('countdown').textContent = left <= 0 ? (row.phone ? 'Session expired. Start a new session.' : 'QR code expired. Refresh it.') : `${row.phone ? 'Session' : 'QR code'} expires in ${t}`;
  }, 1000);

  $('newQr').onclick = guard(async () => { s = await pair.refreshPairing(s.id); store(); show(); await sync(); });
  $('newSession').onclick = guard(async () => { if (confirm('Start a new session? Unsaved photos from this one will not be delivered.')) await start(true); });
  $('pick').onclick = guard(async () => { await fs.pickFolder(); notice(''); await sync(); });
  $('allow').onclick = guard(async () => { await fs.allow(); await sync(); });
  await fs.restoreFolder(); await folderUI(); await start();
}

async function camera(secret) {
  const sid = await pair.joinSession(secret);
  if (!sid) throw new Error('This QR code or pairing code is invalid, expired or already used. Refresh the QR code on the PC.');
  history.replaceState(null, '', `#t=${secret}`);
  $('join').hidden = true; $('phone').hidden = false;
  const video = $('video'), items = [];
  let shot, busy = false;

  const draw = () => $('queue').replaceChildren(...items.slice().reverse().map(i => {
    const li = document.createElement('li');
    li.textContent = `Photo ${i.n}: ${i.text} `;
    if (i.state === 'error') li.append(button('Retry', () => { i.state = 'queued'; return pump(); }));
    return li;
  }));
  async function pump() {
    if (busy) return;
    const i = items.find(x => x.state === 'queued');
    if (!i) return;
    busy = true; i.state = 'sending';
    try {
      await tx.upload(sid, i.id, i.blob, p => { i.text = `uploading ${p}%`; draw(); });
      i.state = 'sent'; i.text = 'uploaded, waiting for PC'; i.blob = null;
    } catch (e) { i.state = 'error'; i.text = e.message; }
    busy = false; draw(); pump();
  }
  const retry = () => { items.forEach(i => { if (i.state === 'error') i.state = 'queued'; }); pump(); };
  setInterval(retry, 10000); addEventListener('online', retry);

  watch(sid, 'phone', async () => {
    try {
      for (const r of await tx.listPhotos(sid)) {
        const i = items.find(x => x.id === r.id);
        if (i) { i.text = r.status === 'saved' ? '✓ saved on PC' : r.status === 'failed' ? 'PC could not save yet, check the PC' : 'uploaded, waiting for PC'; i.state = 'sent'; }
      }
      draw();
    } catch { /* next poll */ }
  }, p => status(p ? 'PC connected' : 'PC offline, photos will wait'));

  const mode = taken => {
    $('preview').hidden = !taken; video.hidden = Boolean(taken);
    $('shutter').hidden = Boolean(taken); $('retake').hidden = $('send').hidden = !taken;
  };
  const open = async () => {
    try { await cam.startCamera(video); $('restart').hidden = true; notice(''); }
    catch (e) { $('restart').hidden = false; notice(cam.cameraError(e)); }
  };
  $('shutter').onclick = guard(async () => {
    $('shutter').disabled = true;
    try { shot = await cam.capture(video); URL.revokeObjectURL($('preview').src); $('preview').src = URL.createObjectURL(shot); mode(true); }
    finally { $('shutter').disabled = false; }
  });
  $('retake').onclick = () => mode(false);
  $('send').onclick = () => { items.push({ id: crypto.randomUUID(), n: items.length + 1, blob: shot, state: 'queued', text: 'queued' }); mode(false); draw(); pump(); };
  $('restart').onclick = open;
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !cam.isLive()) open(); });
  addEventListener('beforeunload', e => { if (items.some(i => i.blob)) e.preventDefault(); });
  await open();
}

guard(async () => {
  await signIn();
  const token = new URLSearchParams(location.hash.slice(1)).get('t');
  if (token) return camera(token);
  if (/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent)) {
    $('join').hidden = false; status('Not paired');
    $('joinBtn').onclick = guard(() => { notice(''); return camera($('codeInput').value.replace(/\s/g, '').toUpperCase()); });
    return;
  }
  await receiver();
})();
