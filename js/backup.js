/* Modul Backup & Restore */
import * as db from './db.js';

export async function exportData() {
  const data = {};
  await db.run(db.STORES, 'readonly', s => db.STORES.forEach(n => {
    const r = s(n).getAll(); r.onsuccess = () => { data[n] = r.result; };
  }));
  return { app: 'SIMPLE POS', version: 1, exportedAt: new Date().toISOString(), data };
}

const int = v => Number.isSafeInteger(v) && v >= 0;
const str = v => typeof v === 'string';
const obj = v => v && typeof v === 'object' && !Array.isArray(v);
const image = v => !v || (str(v) && /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(v));
const id = v => str(v) && /^[a-z0-9]+$/i.test(v);
const items = a => Array.isArray(a) && a.every(i => obj(i) && str(i.name) && str(i.note) && id(i.key) && int(i.price) && int(i.qty) && Array.isArray(i.variations) && i.variations.every(str));

const RULES = {
  categories: c => id(c.id) && str(c.name),
  products: p => id(p.id) && str(p.name) && int(p.price) && image(p.photo) && Array.isArray(p.groups) &&
    p.groups.every(g => id(g.id) && str(g.name) && Array.isArray(g.options) && g.options.every(o => id(o.id) && str(o.name) && int(o.price))),
  transactions: t => id(t.id) && str(t.no) && int(t.seq) && str(t.date) && !isNaN(Date.parse(t.date)) && /^\d{4}-\d\d-\d\d$/.test(t.day) &&
    items(t.items) && int(t.subtotal) && int(t.discount) && int(t.total) && t.total === t.subtotal - t.discount && str(t.method) &&
    int(t.discountValue) && int(t.received) && int(t.change),
  held: h => id(h.id) && items(h.items) && int(h.discountValue),
  settings: s => str(s.key)
};

export function validate(file) {
  if (!obj(file) || file.app !== 'SIMPLE POS' || file.version !== 1 || !obj(file.data)) throw new Error('Ini bukan file backup SIMPLE POS');
  for (const n of db.STORES) {
    const rows = file.data[n];
    if (!Array.isArray(rows) || !rows.every(r => obj(r) && RULES[n](r))) throw new Error(`File backup rusak pada bagian "${n}"`);
    const keys = rows.map(r => n === 'settings' ? r.key : r.id);
    if (new Set(keys).size !== keys.length) throw new Error(`Data ganda pada bagian "${n}"`);
  }
  const nos = file.data.transactions.map(t => t.no);
  if (new Set(nos).size !== nos.length) throw new Error('Nomor transaksi ganda di file backup');
  for (const s of file.data.settings) {
    const v = s.value;
    if (s.key === 'counter' && !int(v)) throw new Error('Penghitung nomor transaksi rusak');
    if (s.key === 'business' && !image(v?.logo)) throw new Error('Logo di backup tidak valid');
    if (s.key === 'qris' && !image(v)) throw new Error('Gambar QRIS di backup tidak valid');
    if (s.key === 'printer' && !(int(v?.chars) && v.chars >= 24 && v.chars <= 64 && int(v.feed))) throw new Error('Pengaturan printer di backup tidak valid');
  }
  return file.data;
}

/* Ganti seluruh data dalam satu transaksi. Penghitung nomor tidak pernah mundur. */
export function restore(file) {
  const data = validate(file);
  return db.run(db.STORES, 'readwrite', s => {
    const current = s('settings').get('counter');
    current.onsuccess = () => {
      const counter = Math.max(current.result?.value || 0, data.settings.find(x => x.key === 'counter')?.value || 0,
        ...data.transactions.map(t => t.seq));
      db.STORES.forEach(n => { s(n).clear(); data[n].forEach(r => s(n).put(r)); });
      s('settings').put({ key: 'counter', value: counter });
    };
  });
}
export const wipe = () => db.run(db.STORES, 'readwrite', s => db.STORES.forEach(n => s(n).clear()));
