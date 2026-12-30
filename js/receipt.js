/* Modul Receipt Generator: susun baris struk (dipakai untuk pratinjau dan ESC/POS) */
import * as db from './db.js';
import { fmtDate, fmtTime, thousands } from './util.js';
import { methodName } from './transactions.js';

export const BUSINESS = { name: 'Nama Usaha Anda', address: '', phone: '', logo: '', header: '', footer: 'TERIMA KASIH\nSELAMAT MENIKMATI', cashier: '' };
export const PRINTER = { paper: '58', chars: 32, font: 'normal', logo: true, cut: false, feed: 3 };
export const getBusiness = () => db.getSetting('business', BUSINESS);
export const getPrinter = () => db.getSetting('printer', PRINTER);
export const defaultChars = (paper, font) => paper === '80' ? (font === 'small' ? 64 : 48) : (font === 'small' ? 42 : 32);

/* Printer thermal umumnya hanya mendukung ASCII */
export const ascii = s => String(s ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/[^\x20-\x7e\n]/g, '?');

export function wrap(text, width) {
  const out = [];
  for (const para of ascii(text).split('\n')) {
    let line = '';
    for (let word of para.split(' ')) {
      while (word.length > width) { if (line) { out.push(line); line = ''; } out.push(word.slice(0, width)); word = word.slice(width); }
      if (!line) line = word;
      else if (line.length + 1 + word.length <= width) line += ' ' + word;
      else { out.push(line); line = word; }
    }
    out.push(line);
  }
  return out;
}
export function pair(left, right, width) {
  left = ascii(left); right = ascii(right);
  if (left.length + right.length < width) return [left + ' '.repeat(width - left.length - right.length) + right];
  return [...wrap(left, width), ...wrap(right, width).map(r => r.padStart(width))];
}
/* Hasil: daftar {t: teks, center, bold, big} */
export function build(trx, biz, width) {
  const L = [];
  const text = (t, o = {}) => wrap(t, o.big ? Math.floor(width / 2) : width).forEach(x => L.push({ t: x, ...o }));
  const row = (a, b, o = {}) => pair(a, b, width).forEach(x => L.push({ t: x, ...o }));
  const line = c => L.push({ t: c.repeat(width) });
  text(biz.name, { center: true, bold: true, big: true });
  if (biz.address) text(biz.address, { center: true });
  if (biz.phone) text('HP: ' + biz.phone, { center: true });
  if (biz.header) text(biz.header, { center: true });
  line('=');
  text('No: ' + trx.no);
  text(`Tanggal: ${fmtDate(trx.date)} ${fmtTime(trx.date)}`);
  if (trx.cashier) text('Kasir: ' + trx.cashier);
  line('-');
  for (const i of trx.items) {
    text(i.name);
    if (i.variations.length) text('  + ' + i.variations.join(', '));
    if (i.note) text('  * ' + i.note);
    row(`${i.qty} x ${thousands(i.price)}`, thousands(i.qty * i.price));
  }
  line('-');
  row('Subtotal', thousands(trx.subtotal));
  if (trx.discount) row('Diskon' + (trx.discountType === 'percent' ? ` ${trx.discountValue}%` : ''), '-' + thousands(trx.discount));
  row('TOTAL', thousands(trx.total), { bold: true });
  line('-');
  text('Metode: ' + methodName(trx));
  if (trx.method === 'tunai') { row('Uang diterima', thousands(trx.received)); row('Kembalian', thousands(trx.change)); }
  if (biz.footer) { L.push({ t: '' }); text(biz.footer, { center: true }); }
  line('=');
  return L;
}
export const preview = (lines, width) => lines.map(l => {
  const t = l.center ? ' '.repeat(Math.max(0, Math.floor((width - l.t.length) / 2))) + l.t : l.t;
  return t;
}).join('\n');
