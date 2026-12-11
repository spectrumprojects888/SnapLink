let dir = null;
export const supported = 'showDirectoryPicker' in window;
const idb = (mode, fn) => new Promise((ok, no) => {
  const open = indexedDB.open('snaplink', 1);
  open.onupgradeneeded = () => open.result.createObjectStore('kv');
  open.onerror = () => no(open.error);
  open.onsuccess = () => {
    const tx = open.result.transaction('kv', mode), r = fn(tx.objectStore('kv'));
    tx.oncomplete = () => ok(r.result); tx.onerror = () => no(tx.error);
  };
});
export async function restoreFolder() { if (supported) dir = await idb('readonly', s => s.get('dir')) || null; }
export async function pickFolder() {
  dir = await showDirectoryPicker({ mode: 'readwrite' });
  await idb('readwrite', s => s.put(dir, 'dir'));
}
export const folderName = () => dir?.name;
export const permitted = async () => Boolean(dir) && await dir.queryPermission({ mode: 'readwrite' }) === 'granted';
export const allow = () => dir.requestPermission({ mode: 'readwrite' });   // needs a click

export async function save(name, blob) {
  const file = await dir.getFileHandle(name, { create: true });
  const w = await file.createWritable();
  await w.write(blob); await w.close();
  if ((await file.getFile()).size !== blob.size) throw new Error('Written file is incomplete.');
}
export const readSaved = async name => (await dir.getFileHandle(name)).getFile();
export function download(name, blob) {
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
