/* Modul Transaction Management */
import * as db from './db.js';
import { dayKey } from './util.js';

export const METHODS = [
  ['tunai', 'Tunai'], ['qris', 'QRIS'], ['gofood', 'GoFood'], ['grabfood', 'GrabFood'],
  ['shopeefood', 'ShopeeFood'], ['transfer', 'Transfer Bank'], ['lainnya', 'Lainnya']
];
export const methodName = t => {
  const n = METHODS.find(m => m[0] === t.method)?.[1] || t.method;
  return t.method === 'lainnya' && t.otherName ? `${n} - ${t.otherName}` : n;
};
export const list = async () => (await db.all('transactions')).sort((a, b) => b.seq - a.seq);

/* Simpan transaksi. ID transaksi = ID keranjang, sehingga keranjang yang sama
   tidak bisa tersimpan dua kali. Nomor urut diambil dalam transaksi yang sama. */
export function commit(data) {
  return db.run(['transactions', 'settings', 'held'], 'readwrite', (s, done) => {
    const existing = s('transactions').get(data.id);
    existing.onsuccess = () => {
      if (existing.result) return done(existing.result);
      const counter = s('settings').get('counter');
      counter.onsuccess = () => {
        const seq = (counter.result?.value || 0) + 1, now = new Date();
        const trx = { ...data, seq, no: 'TRX-' + String(seq).padStart(6, '0'), date: now.toISOString(), day: dayKey(now) };
        s('settings').put({ key: 'counter', value: seq });
        s('transactions').add(trx);
        s('held').delete(data.id);
        done(trx);
      };
    };
  });
}
