/* Halaman Dashboard, Riwayat, Laporan */
import { list, METHODS, methodName } from './transactions.js';
import { summarize, between, range, toCSV } from './reports.js';
import { showReceipt } from './views-pos.js';
import { $, $$, esc, rp, dayKey, addDays, fmtDate, fmtTime, download } from './util.js';

const stat = (label, value) => `<div class="card"><small>${label}</small><b>${value}</b></div>`;
const trxRows = trx => trx.map(t => `<div class="item"><span><b>${esc(t.no)}</b><br><span class="mu">${fmtDate(t.date)} ${fmtTime(t.date)} • ${esc(methodName(t))}</span></span>
  <span class="row"><b>${rp(t.total)}</b><button data-trx="${t.id}">Detail</button></span></div>`).join('') || '<p class="mu">Belum ada transaksi.</p>';
const bind = (root, all) => $$('[data-trx]', root).forEach(b => b.onclick = () => showReceipt(all.find(t => t.id === b.dataset.trx)));
const methodTable = s => `<table><tr><th>Metode</th><th>Total</th></tr>${METHODS.map(m => `<tr><td>${m[1]}</td><td>${rp(s.methods[m[0]])}</td></tr>`).join('')}</table>`;

function chart(all) {
  const days = [...Array(7)].map((_, i) => addDays(dayKey(), i - 6));
  const vals = days.map(d => summarize(between(all, [d, d])).omzet), max = Math.max(...vals, 1);
  const short = v => v >= 1e6 ? (v / 1e6).toFixed(1).replace('.', ',') + 'jt' : v >= 1e3 ? Math.round(v / 1e3) + 'rb' : v;
  return `<svg class="chart" viewBox="0 0 350 170" role="img" aria-label="Grafik omzet 7 hari">${vals.map((v, i) => {
    const h = Math.round(v / max * 120), x = i * 50 + 10;
    return `<rect x="${x}" y="${145 - h}" width="30" height="${h}" rx="4"/><text x="${x + 15}" y="${138 - h}" text-anchor="middle">${v ? short(v) : ''}</text>
      <text x="${x + 15}" y="162" text-anchor="middle">${days[i].slice(8)}/${days[i].slice(5, 7)}</text>`;
  }).join('')}</svg>`;
}

export async function viewDashboard(root) {
  const all = await list(), s = summarize(between(all, range('harian')));
  root.innerHTML = `<h2>Hari ini, ${fmtDate(new Date())}</h2>
    <div class="stats">${stat('Total omzet', rp(s.omzet))}${stat('Total transaksi', s.count)}${stat('Produk terjual', s.sold)}${stat('Rata-rata transaksi', rp(s.average))}</div>
    <a class="btn pri" href="#kasir" style="width:100%;margin-bottom:12px">+ Transaksi baru</a>
    <div class="two"><div class="card"><h3>Omzet 7 hari terakhir</h3>${chart(all)}</div>
    <div class="card"><h3>Metode pembayaran hari ini</h3>${methodTable(s)}</div></div>
    <div class="card list"><h3>Transaksi terbaru</h3>${trxRows(all.slice(0, 5))}</div>`;
  bind(root, all);
}

const hist = { q: '', from: '', to: '' };
export async function viewRiwayat(root) {
  const all = await list();
  root.innerHTML = `<h2>Riwayat transaksi</h2><input type="search" id="q" placeholder="Cari nomor, produk, atau metode…" value="${esc(hist.q)}">
    <div class="row" style="margin:8px 0;flex-wrap:nowrap"><label class="grow">Dari<input type="date" id="from" value="${hist.from}"></label><label class="grow">Sampai<input type="date" id="to" value="${hist.to}"></label></div>
    <div class="card" id="sum"></div><div class="card list" id="list"></div>`;
  let limit = 100;
  const draw = () => {
    const q = hist.q.toLowerCase();
    const found = all.filter(t => (!hist.from || t.day >= hist.from) && (!hist.to || t.day <= hist.to) &&
      (!q || [t.no, methodName(t), ...t.items.map(i => i.name)].join(' ').toLowerCase().includes(q)));
    const s = summarize(found);
    $('#sum').innerHTML = `<div class="between"><span>${s.count} transaksi • ${s.sold} produk</span><b>${rp(s.omzet)}</b></div>`;
    $('#list').innerHTML = trxRows(found.slice(0, limit)) + (found.length > limit ? '<button id="more">Tampilkan lebih banyak</button>' : '');
    if ($('#more')) $('#more').onclick = () => { limit += 100; draw(); };
    bind(root, all);
  };
  $('#q').oninput = e => { hist.q = e.target.value; draw(); };
  $('#from').onchange = e => { hist.from = e.target.value; draw(); };
  $('#to').onchange = e => { hist.to = e.target.value; draw(); };
  draw();
}

const rep = { period: 'harian', date: '' };
export async function viewLaporan(root) {
  const all = await list(), date = rep.date || dayKey(), r = range(rep.period, date);
  const trx = between(all, r), s = summarize(trx);
  const nice = k => k.split('-').reverse().join('/');
  root.innerHTML = `<h2>Laporan penjualan</h2><div class="row">${['harian', 'mingguan', 'bulanan'].map(p => `<button class="grow ${rep.period === p ? 'on' : ''}" data-p="${p}">${p[0].toUpperCase() + p.slice(1)}</button>`).join('')}</div>
    <label style="margin-top:10px">Pilih tanggal<input type="date" id="date" value="${date}"></label>
    <p class="mu">Periode ${nice(r[0])}${r[0] !== r[1] ? ' – ' + nice(r[1]) : ''}</p>
    <div class="stats">${stat('Omzet (setelah diskon)', rp(s.omzet))}${stat('Total transaksi', s.count)}${stat('Produk terjual', s.sold)}${stat('Total diskon', rp(s.discount))}</div>
    <div class="two"><div class="card"><h3>Per metode pembayaran</h3>${methodTable(s)}</div>
    <div class="card"><h3>Produk terlaris</h3><table><tr><th>Produk</th><th>Terjual</th></tr>${s.top.map(p => `<tr><td>${esc(p.name)}</td><td>${p.qty}</td></tr>`).join('')}</table></div></div>
    <button class="pri" id="csv" style="width:100%">Ekspor CSV</button>`;
  $$('[data-p]', root).forEach(b => b.onclick = () => { rep.period = b.dataset.p; viewLaporan(root); });
  $('#date').onchange = e => { rep.date = e.target.value; viewLaporan(root); };
  $('#csv').onclick = () => download(`laporan-${rep.period}-${r[0]}.csv`, toCSV(trx, r), 'text/csv;charset=utf-8');
}
