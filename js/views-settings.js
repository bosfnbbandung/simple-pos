/* Halaman Pengaturan */
import * as db from './db.js';
import { getBusiness, getPrinter, defaultChars } from './receipt.js';
import { printRawBT, printBrowser } from './rawbt.js';
import { exportData, restore, validate, wipe } from './backup.js';
import * as Cart from './cart.js';
import { $, $$, esc, num, toast, readImage, download, dayKey } from './util.js';

const field = (id, label, value, extra = '') => `<label>${label}<input id="${id}" value="${esc(value)}" ${extra}></label>`;
const section = (title, html, open) => `<details class="card" ${open ? 'open' : ''}><summary style="min-height:30px"><b>${title}</b></summary><div style="padding-top:10px">${html}</div></details>`;
const opt = (v, label, cur) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${label}</option>`;
let opened = '';

export async function viewPengaturan(root) {
  const biz = await getBusiness(), pr = await getPrinter();
  const bank = await db.getSetting('bank', { name: '', number: '', holder: '' });
  const qris = await db.getSetting('qris', ''), app = await db.getSetting('app', { discount: true });
  const persisted = await navigator.storage?.persisted?.();
  const sec = (key, title, html) => section(title, html, opened === key).replace('<details', `<details data-k="${key}"`);
  root.innerHTML = `<h2>Pengaturan</h2>
  ${sec('biz', '🏪 Identitas usaha & logo', `${field('name', 'Nama brand', biz.name)}${field('address', 'Alamat usaha', biz.address)}${field('phone', 'Nomor HP/WhatsApp', biz.phone, 'inputmode="tel"')}${field('cashier', 'Nama kasir (opsional)', biz.cashier)}
    <label>Logo usaha<input type="file" id="logo" accept="image/*"></label>${biz.logo ? `<img src="${esc(biz.logo)}" alt="Logo" style="max-height:90px"> <button id="rmlogo">Hapus logo</button><br>` : ''}
    <button class="pri" id="savebiz">Simpan identitas</button>`)}
  ${sec('receipt', '🧾 Pengaturan struk', `<label>Pesan header<textarea id="header" rows="2">${esc(biz.header)}</textarea></label><label>Pesan footer<textarea id="footer" rows="3">${esc(biz.footer)}</textarea></label><button class="pri" id="savereceipt">Simpan struk</button>`)}
  ${sec('printer', '🖨️ Printer (RawBT)', `<label>Ukuran kertas<select id="paper">${opt('58', '58 mm', pr.paper)}${opt('80', '80 mm', pr.paper)}</select></label>
    <label>Ukuran font<select id="font">${opt('normal', 'Normal', pr.font)}${opt('small', 'Kecil', pr.font)}${opt('tall', 'Tinggi (2x tinggi)', pr.font)}</select></label>
    ${field('chars', 'Karakter per baris', pr.chars, 'inputmode="numeric"')}${field('feed', 'Baris kosong setelah struk', pr.feed, 'inputmode="numeric"')}
    <label class="check"><input type="checkbox" id="plogo" ${pr.logo ? 'checked' : ''}>Cetak logo</label>
    <label class="check"><input type="checkbox" id="cut" ${pr.cut ? 'checked' : ''}>Potong kertas otomatis (jika printer mendukung)</label>
    <div class="row"><button class="pri" id="saveprinter">Simpan printer</button><button id="test">Tes cetak RawBT</button><button id="testb">Tes cetak browser</button></div>`)}
  ${sec('qris', '📱 QRIS', `<label>Unggah gambar QRIS Anda<input type="file" id="qris" accept="image/*"></label>${qris ? `<img class="qris" src="${esc(qris)}" alt="QRIS"><button class="dan" id="rmqris">Hapus QRIS</button>` : '<p class="mu">Belum ada gambar.</p>'}`)}
  ${sec('bank', '🏦 Rekening bank', `${field('bname', 'Nama bank', bank.name)}${field('bnumber', 'Nomor rekening', bank.number, 'inputmode="numeric"')}${field('bholder', 'Nama pemilik rekening', bank.holder)}<button class="pri" id="savebank">Simpan rekening</button>`)}
  ${sec('disc', '🏷️ Diskon', `<label class="check"><input type="checkbox" id="discount" ${app.discount ? 'checked' : ''}>Aktifkan fitur diskon</label>`)}
  ${sec('backup', '💾 Backup dan restore', `<p class="mu">Simpan file backup di Google Drive/WhatsApp secara rutin. Data hilang jika data browser dihapus atau HP rusak.</p>
    <button class="pri" id="backup">Unduh backup (JSON)</button><label style="margin-top:12px">Restore dari file<input type="file" id="restore" accept=".json,application/json"></label>`)}
  ${sec('wipe', '🗑️ Hapus seluruh data', `<p class="mu">Menghapus produk, transaksi, dan pengaturan. Tidak bisa dibatalkan.</p><button class="dan" id="wipe">Hapus seluruh data</button>`)}
  ${sec('about', 'ℹ️ Informasi aplikasi', `<p><b>SIMPLE POS</b> versi 1.0<br>Aplikasi kasir offline. Data tersimpan hanya di perangkat ini.</p>
    <p class="mu">Mode offline: ${navigator.serviceWorker?.controller ? '✅ siap' : '⏳ buka ulang sekali saat online'}<br>Penyimpanan permanen: ${persisted ? '✅ aktif' : 'belum diberikan browser'}</p>`)}`;

  $$('details', root).forEach(d => d.ontoggle = () => { if (d.open) opened = d.dataset.k; });
  const refresh = () => viewPengaturan(root);
  const saved = () => { toast('Tersimpan'); window.dispatchEvent(new Event('biz-changed')); };
  const saveBiz = async patch => { await db.setSetting('business', { ...await getBusiness(), ...patch }); saved(); };
  const v = id => $('#' + id).value.trim();
  const upload = (id, max, type, fn) => $('#' + id).onchange = async e => {
    if (!e.target.files[0]) return;
    try { await fn(await readImage(e.target.files[0], max, type)); refresh(); } catch (err) { toast(err.message); }
  };

  $('#savebiz').onclick = () => saveBiz({ name: v('name') || 'Nama Usaha', address: v('address'), phone: v('phone'), cashier: v('cashier') });
  upload('logo', 400, 'image/png', logo => saveBiz({ logo }));
  if ($('#rmlogo')) $('#rmlogo').onclick = async () => { await saveBiz({ logo: '' }); refresh(); };
  $('#savereceipt').onclick = () => saveBiz({ header: v('header'), footer: v('footer') });

  const auto = () => $('#chars').value = defaultChars($('#paper').value, $('#font').value);
  $('#paper').onchange = $('#font').onchange = auto;
  const savePrinter = async () => {
    const chars = Math.min(64, Math.max(24, num($('#chars').value) || 32));
    await db.setSetting('printer', { paper: $('#paper').value, font: $('#font').value, chars, feed: Math.min(10, num($('#feed').value)), logo: $('#plogo').checked, cut: $('#cut').checked });
    $('#chars').value = chars;
  };
  const sample = () => ({ no: 'TES-000000', date: new Date().toISOString(), cashier: biz.cashier, method: 'tunai', discountType: 'nominal', discountValue: 5000,
    items: [{ name: 'Lele Goreng', variations: [], note: '', qty: 2, price: 15000 }, { name: 'Es Teh', variations: ['Large'], note: 'tanpa gula', qty: 2, price: 4000 }],
    subtotal: 38000, discount: 5000, total: 33000, received: 50000, change: 17000 });
  $('#saveprinter').onclick = async () => { await savePrinter(); toast('Tersimpan'); };
  $('#test').onclick = async () => { await savePrinter(); if (!await printRawBT(sample())) toast('RawBT hanya ada di Android'); };
  $('#testb').onclick = async () => { await savePrinter(); printBrowser(sample()); };

  // QRIS disimpan PNG agar tetap tajam saat dipindai
  upload('qris', 1400, 'image/png', async data => { await db.setSetting('qris', data); toast('QRIS tersimpan'); });
  if ($('#rmqris')) $('#rmqris').onclick = async () => { if (confirm('Hapus gambar QRIS?')) { await db.setSetting('qris', ''); refresh(); } };
  $('#savebank').onclick = async () => { await db.setSetting('bank', { name: v('bname'), number: v('bnumber'), holder: v('bholder') }); toast('Tersimpan'); };
  $('#discount').onchange = async e => { await db.setSetting('app', { ...app, discount: e.target.checked }); toast('Tersimpan'); };

  $('#backup').onclick = async () => download(`simplepos-backup-${dayKey()}.json`, JSON.stringify(await exportData()), 'application/json');
  $('#restore').onchange = async e => {
    const file = e.target.files[0]; if (!file) return;
    try {
      let json; try { json = JSON.parse(await file.text()); } catch { throw new Error('File bukan JSON yang valid'); }
      const d = validate(json);
      if (!confirm(`Restore ${d.products.length} produk dan ${d.transactions.length} transaksi?\nSEMUA data sekarang akan diganti.`)) return;
      await restore(json); Cart.reset(); window.dispatchEvent(new Event('biz-changed')); toast('Restore berhasil'); refresh();
    } catch (err) { toast(err.message); }
    finally { e.target.value = ''; }
  };
  $('#wipe').onclick = async () => {
    if (prompt('Ketik HAPUS untuk menghapus seluruh data:') !== 'HAPUS') return toast('Dibatalkan');
    await wipe(); Cart.reset(); window.dispatchEvent(new Event('biz-changed')); toast('Semua data dihapus'); refresh();
  };
}
