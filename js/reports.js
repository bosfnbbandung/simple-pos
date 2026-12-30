/* Modul Reporting */
import { addDays, dayKey, fmtTime } from './util.js';
import { METHODS, methodName } from './transactions.js';

/* period: harian | mingguan (Senin-Minggu) | bulanan */
export function range(period, date = dayKey()) {
  if (period === 'harian') return [date, date];
  if (period === 'mingguan') {
    const dow = (new Date(date + 'T00:00:00Z').getUTCDay() + 6) % 7;
    const from = addDays(date, -dow);
    return [from, addDays(from, 6)];
  }
  const [y, m] = date.split('-').map(Number);
  return [date.slice(0, 8) + '01', new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10)];
}
export const between = (list, [a, b]) => list.filter(t => t.day >= a && t.day <= b);

export function summarize(list) {
  const methods = Object.fromEntries(METHODS.map(m => [m[0], 0])), prods = new Map();
  let omzet = 0, discount = 0, sold = 0, subtotal = 0;
  for (const t of list) {
    omzet += t.total; discount += t.discount; subtotal += t.subtotal;
    methods[t.method] += t.total;
    for (const i of t.items) {
      sold += i.qty;
      const p = prods.get(i.name) || { name: i.name, qty: 0, amount: 0 };
      p.qty += i.qty; p.amount += i.qty * i.price; prods.set(i.name, p);
    }
  }
  return {
    omzet, discount, subtotal, sold, count: list.length, methods,
    average: list.length ? Math.round(omzet / list.length) : 0,
    top: [...prods.values()].sort((a, b) => b.qty - a.qty || b.amount - a.amount).slice(0, 10)
  };
}
const cell = v => {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s) && typeof v !== 'number') s = "'" + s; // cegah rumus di Excel
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export function toCSV(list, [from, to]) {
  const s = summarize(list);
  const rows = [
    ['Laporan SIMPLE POS'], ['Periode', from, to], [],
    ['Omzet (setelah diskon)', s.omzet], ['Total diskon', s.discount], ['Total transaksi', s.count], ['Produk terjual', s.sold], [],
    ['Metode', 'Total'], ...METHODS.map(m => [m[1], s.methods[m[0]]]), [],
    ['Produk terlaris', 'Jumlah', 'Nilai sebelum diskon'], ...s.top.map(p => [p.name, p.qty, p.amount]), [],
    ['No', 'Tanggal', 'Jam', 'Item', 'Subtotal', 'Diskon', 'Total', 'Metode', 'Uang diterima', 'Kembalian'],
    ...[...list].sort((a, b) => a.seq - b.seq).map(t => [t.no, t.day, fmtTime(t.date),
      t.items.map(i => `${i.qty}x ${i.name}${i.variations.length ? ` (${i.variations.join(', ')})` : ''}`).join(', '),
      t.subtotal, t.discount, t.total, methodName(t), t.method === 'tunai' ? t.received : '', t.method === 'tunai' ? t.change : ''])
  ];
  return '\ufeff' + rows.map(r => r.map(cell).join(';')).join('\r\n');
}
