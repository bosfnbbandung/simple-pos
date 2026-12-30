/* Modul Database (IndexedDB) */
const NAME = 'simple-pos', VERSION = 1;
export const STORES = ['categories', 'products', 'transactions', 'held', 'settings'];
let dbp;

export function open() {
  return dbp ||= new Promise((ok, fail) => {
    const r = indexedDB.open(NAME, VERSION);
    r.onupgradeneeded = () => {
      const db = r.result;
      for (const s of STORES) {
        const st = db.createObjectStore(s, { keyPath: s === 'settings' ? 'key' : 'id' });
        if (s === 'transactions') {
          st.createIndex('no', 'no', { unique: true });
          st.createIndex('day', 'day');
        }
      }
    };
    r.onsuccess = () => { r.result.onversionchange = () => r.result.close(); ok(r.result); };
    r.onerror = () => fail(r.error);
  });
}
/* Jalankan beberapa operasi dalam satu transaksi: semua berhasil atau semua batal */
export async function run(stores, mode, fn) {
  const db = await open();
  return new Promise((ok, fail) => {
    const t = db.transaction(stores, mode, { durability: 'strict' });
    let out;
    t.oncomplete = () => ok(out);
    t.onabort = t.onerror = () => fail(t.error || new Error('Penyimpanan gagal'));
    out = fn(n => t.objectStore(n), v => { out = v; });
  });
}
const req = (store, method, arg) => run([store], method.startsWith('get') ? 'readonly' : 'readwrite',
  (s, done) => { const r = s(store)[method](arg); r.onsuccess = () => done(r.result); });

export const all = s => req(s, 'getAll');
export const get = (s, k) => req(s, 'get', k);
export const put = (s, v) => req(s, 'put', v);
export const del = (s, k) => req(s, 'delete', k);
export const getSetting = async (key, def) => {
  const r = await get('settings', key);
  return def && typeof def === 'object' ? { ...def, ...r?.value } : r?.value ?? def;
};
export const setSetting = (key, value) => put('settings', { key, value });
