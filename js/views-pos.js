/* Halaman Kasir dan modul Payment Management */
import * as db from './db.js';
import * as C from './catalog.js';
import * as Cart from './cart.js';
import { commit, METHODS } from './transactions.js';
import { printRawBT, printBrowser, isAndroid } from './rawbt.js';
import { build, preview, getBusiness, getPrinter } from './receipt.js';
import { $, $$, esc, rp, num, thousands, toast, modal, closeModal, fmtDate, fmtTime } from './util.js';
import { productForm } from './views-products.js';

let filter = { q: '', cat: '' }, cartOpen = false;

export const productCard = p => {
  const { from, price } = C.priceLabel(p);
  return `<button class="prod" data-product="${p.id}">
    ${p.photo ? `<img src="${esc(p.photo)}" alt="">` : `<span class="ph">${esc(p.name[0].toUpperCase())}</span>`}
    <span>${esc(p.name)}</span><b>${from ? 'mulai ' : ''}${rp(price)}</b></button>`;
};

export async function viewKasir(root) {
  const [prods, cats, app, held] = [await C.products(), await C.categories(), await db.getSetting('app', { discount: true }), await db.all('held')];
  const active = prods.filter(p => p.active);
  if (filter.cat && !cats.some(c => c.id === filter.cat)) filter.cat = '';
  root.innerHTML = `<div class="pos"><section>
    <div class="row"><input class="grow" id="q" type="search" placeholder="Cari produk…" value="${esc(filter.q)}">
      <button id="new">+ Tambah produk</button></div>
    <div class="chips">${[{ id: '', name: 'Semua' }, ...cats].map(c => `<button data-cat="${c.id}" class="${filter.cat === c.id ? 'on' : ''}">${esc(c.name)}</button>`).join('')}
      ${held.length ? `<button id="held">📋 Tersimpan (${held.length})</button>` : ''}</div>
    <div class="grid" id="grid"></div></section>
    <aside class="cart card" id="cart"></aside></div>
    <button class="pri cartbar" id="bar"></button>`;

  const drawGrid = () => {
    const list = active.filter(p => (!filter.cat || p.categoryId === filter.cat) && p.name.toLowerCase().includes(filter.q.toLowerCase()));
    $('#grid').innerHTML = list.map(productCard).join('') || '<p class="mu">Belum ada produk aktif yang cocok. Tekan "+ Tambah produk".</p>';
    $$('[data-product]', $('#grid')).forEach(b => b.onclick = () => {
      const p = active.find(x => x.id === b.dataset.product);
      if (p.groups.length) pickVariation(p, drawCart);
      else { Cart.add(p); drawCart(); toast(p.name + ' ditambahkan'); }
    });
  };

  function drawCart() {
    const box = $('#cart'), c = Cart.cart, t = Cart.totals(c, app.discount);
    if (!box) return;
    box.classList.toggle('open', cartOpen);
    box.innerHTML = `<div class="between"><h3>Keranjang (${t.count})</h3><button class="close" id="close">✕ Tutup</button></div>
      <div class="list">${c.items.map(i => `<div class="item" style="display:block">
        <div class="between"><b>${esc(i.name)}</b><b>${rp(i.price * i.qty)}</b></div>
        <div class="mu">${esc(i.variations.join(', '))} @ ${rp(i.price)}</div>
        <input data-note="${i.key}" placeholder="Catatan (mis. tanpa sambal)" value="${esc(i.note)}">
        <div class="between" style="margin-top:6px"><span class="qty"><button data-dec="${i.key}" aria-label="Kurangi">−</button><b>${i.qty}</b>
          <button data-inc="${i.key}" aria-label="Tambah">+</button></span><button class="dan" data-del="${i.key}">Hapus</button></div></div>`).join('') || '<p class="mu">Keranjang kosong.</p>'}</div>
      ${app.discount ? `<h3 style="margin-top:12px">Diskon</h3><div class="row">
        ${[5, 10, 15, 20].map(p => `<button data-pct="${p}" class="${c.discountType === 'percent' && c.discountValue === p ? 'on' : ''}">${p}%</button>`).join('')}
        <button data-pct="0">Tanpa</button></div>
        <div class="row" style="margin-top:8px"><select id="dtype" style="width:120px"><option value="percent">Persen %</option><option value="nominal" ${c.discountType === 'nominal' ? 'selected' : ''}>Rupiah</option></select>
        <input class="grow" id="dval" inputmode="numeric" placeholder="Isi diskon" value="${c.discountValue || ''}"></div>` : ''}
      <div class="between" style="margin-top:12px"><span>Subtotal</span><span>${rp(t.subtotal)}</span></div>
      <div class="between"><span>Diskon</span><span>-${rp(t.discount)}</span></div>
      <div class="between total"><span>Total</span><span>${rp(t.total)}</span></div>
      <div class="quick"><button class="dan" id="clear">Kosongkan keranjang</button><button id="hold">Simpan transaksi</button></div>
      <button class="pri" id="pay" style="width:100%" ${c.items.length ? '' : 'disabled'}>Bayar dan cetak struk</button>`;
    const bar = $('#bar');
    bar.textContent = `🛒 ${t.count} item • ${rp(t.total)} — Lihat keranjang`;
    bar.hidden = !c.items.length && !held.length;

    $('#close').onclick = () => { cartOpen = false; drawCart(); };
    $$('[data-inc],[data-dec],[data-del]', box).forEach(b => b.onclick = () => {
      const key = b.dataset.inc || b.dataset.dec || b.dataset.del;
      const qty = c.items.find(i => i.key === key).qty;
      Cart.setQty(key, b.dataset.inc ? qty + 1 : b.dataset.dec ? qty - 1 : 0);
      drawCart();
    });
    $$('[data-note]', box).forEach(x => x.oninput = () => { c.items.find(i => i.key === x.dataset.note).note = x.value; Cart.save(); });
    $$('[data-pct]', box).forEach(b => b.onclick = () => { Cart.setDiscount('percent', +b.dataset.pct); drawCart(); });
    if (app.discount) {
      $('#dtype').onchange = e => { Cart.setDiscount(e.target.value, 0); drawCart(); };
      $('#dval').onchange = e => {
        let v = num(e.target.value);
        const max = $('#dtype').value === 'percent' ? 100 : t.subtotal;
        if (v > max) { v = max; toast('Diskon tidak boleh melebihi subtotal'); }
        Cart.setDiscount($('#dtype').value, v); drawCart();
      };
    }
    $('#clear').onclick = () => { if (c.items.length && confirm('Kosongkan keranjang?')) { Cart.reset(); drawCart(); } };
    $('#hold').onclick = async () => {
      if (!c.items.length) return toast('Keranjang masih kosong');
      const name = prompt('Nama/nomor meja untuk transaksi ini:', c.label || '');
      if (name === null) return;
      await db.put('held', { ...c, label: name.trim(), savedAt: new Date().toISOString() });
      Cart.reset(); cartOpen = false; toast('Transaksi disimpan (belum dibayar)'); viewKasir(root);
    };
    $('#pay').onclick = () => payment(Cart.totals(Cart.cart, app.discount), () => { cartOpen = false; viewKasir(root); });
  }

  $('#q').oninput = e => { filter.q = e.target.value; drawGrid(); };
  $$('[data-cat]', root).forEach(b => b.onclick = () => { filter.cat = b.dataset.cat; viewKasir(root); });
  $('#new').onclick = () => productForm(null, () => viewKasir(root));
  $('#bar').onclick = () => { cartOpen = true; drawCart(); };
  if ($('#held')) $('#held').onclick = () => heldList(held, () => viewKasir(root));
  drawGrid(); drawCart();
}

function heldList(held, refresh) {
  const s = modal(`<h3>Transaksi tersimpan</h3><div class="list">${held.map(h => `<div class="item"><span><b>${esc(h.label || 'Tanpa nama')}</b><br>
    <span class="mu">${fmtDate(h.savedAt)} ${fmtTime(h.savedAt)} • ${rp(Cart.totals(h).total)}</span></span>
    <span class="row"><button class="pri" data-load="${h.id}">Buka</button><button class="dan" data-rm="${h.id}">Hapus</button></span></div>`).join('')}</div>
    <div class="foot"><button data-close>Tutup</button></div>`);
  $$('[data-load]', s).forEach(b => b.onclick = async () => {
    if (Cart.cart.items.length && !confirm('Keranjang sekarang akan diganti. Lanjutkan?')) return;
    Cart.reset(held.find(h => h.id === b.dataset.load));
    await db.del('held', b.dataset.load);
    cartOpen = true; closeModal(); refresh();
  });
  $$('[data-rm]', s).forEach(b => b.onclick = async () => {
    if (!confirm('Hapus transaksi tersimpan ini?')) return;
    await db.del('held', b.dataset.rm); closeModal(); refresh();
  });
}

function pickVariation(p, done) {
  let qty = 1;
  const s = modal(`<h3>${esc(p.name)}</h3>${p.groups.map(g => `<fieldset class="card"><legend><b>${esc(g.name)}</b>
    <span class="mu">${g.required ? 'wajib' : 'opsional'}${g.multi ? ', boleh lebih dari satu' : ''}</span></legend>
    ${g.options.map(o => `<label class="check"><input type="${g.multi || !g.required ? 'checkbox' : 'radio'}" name="${g.id}" value="${o.id}" data-single="${g.multi ? '' : 1}">
    <span class="grow">${esc(o.name)}</span><span>${g.mode === 'final' ? rp(o.price) : o.price ? '+' + rp(o.price) : ''}</span></label>`).join('')}</fieldset>`).join('')}
    <label>Catatan<input id="note" placeholder="Opsional"></label>
    <div class="qty"><button id="dec">−</button><b id="qty">1</b><button id="inc">+</button></div>
    <div class="foot"><button data-close>Batal</button><button class="pri" id="ok"></button></div>`);
  const selected = () => $$('fieldset input:checked', s).map(i => i.value);
  const update = () => { $('#qty', s).textContent = qty; $('#ok', s).textContent = 'Tambah • ' + rp(C.unitPrice(p, selected()) * qty); };
  $$('fieldset input', s).forEach(i => i.onchange = () => {
    if (i.checked && i.dataset.single) $$(`input[name="${i.name}"]`, s).forEach(o => { if (o !== i) o.checked = false; });
    update();
  });
  $('#inc', s).onclick = () => { qty++; update(); };
  $('#dec', s).onclick = () => { qty = Math.max(1, qty - 1); update(); };
  $('#ok', s).onclick = () => {
    const missing = C.missingRequired(p, selected());
    if (missing) return toast(`Pilih dulu: ${missing}`);
    Cart.add(p, selected(), qty, $('#note', s).value.trim());
    closeModal(); done();
  };
  update();
}

async function payment(t, done) {
  const [bank, qris, biz] = [await db.getSetting('bank', { name: '', number: '', holder: '' }), await db.getSetting('qris', ''), await getBusiness()];
  let method = 'tunai', received = 0, other = '', busy = false;
  const s = modal(`<div class="between"><h3>Pembayaran</h3><button data-close>✕</button></div>
    <div class="between total"><span>Total tagihan</span><span>${rp(t.total)}</span></div>
    <div class="methods">${METHODS.map(m => `<button data-m="${m[0]}">${m[1]}</button>`).join('')}</div>
    <div id="body"></div><div class="foot"><button class="pri" id="ok"></button></div>`);
  const body = $('#body', s), ok = $('#ok', s);

  const check = () => {
    let valid = true;
    if (method === 'tunai') {
      valid = received >= t.total;
      $('#cash', s).value = received ? thousands(received) : '';
      $('#change', s).innerHTML = valid ? `<div class="between total"><span>Kembalian</span><span>${rp(received - t.total)}</span></div>`
        : `<p class="err">Uang diterima kurang ${rp(t.total - received)}</p>`;
    }
    if (method === 'lainnya') valid = !!other.trim();
    ok.disabled = !valid || busy;
  };
  const draw = () => {
    $$('[data-m]', s).forEach(b => b.classList.toggle('on', b.dataset.m === method));
    ok.textContent = method === 'tunai' ? 'BAYAR' : method === 'qris' || method === 'transfer' ? 'Konfirmasi pembayaran diterima' : 'Selesaikan transaksi';
    if (method === 'tunai') {
      body.innerHTML = `<label>Uang diterima<input id="cash" inputmode="numeric" placeholder="0"></label>
        <div class="quick">${[10000, 20000, 50000, 100000].map(n => `<button data-cash="${n}">${rp(n)}</button>`).join('')}
        <button id="exact">UANG PAS</button><button id="erase" class="dan">HAPUS</button></div><div id="change"></div>`;
      $$('[data-cash]', s).forEach(b => b.onclick = () => { received = +b.dataset.cash; check(); });
      $('#exact', s).onclick = () => { received = t.total; check(); };
      $('#erase', s).onclick = () => { received = 0; check(); };
      $('#cash', s).oninput = e => { received = num(e.target.value); check(); };
    } else if (method === 'qris') {
      body.innerHTML = qris ? `<img class="qris" src="${esc(qris)}" alt="QRIS"><p class="total" style="text-align:center">${rp(t.total)}</p>
        <p class="mu">Cek sendiri dana sudah masuk (aplikasi bank/e-wallet) sebelum konfirmasi. Aplikasi tidak memverifikasi otomatis.</p>`
        : '<p class="err">Gambar QRIS belum diunggah. Buka Pengaturan → QRIS.</p>';
    } else if (method === 'transfer') {
      body.innerHTML = bank.number ? `<div class="card"><b>${esc(bank.name)}</b><div class="total">${esc(bank.number)}</div>a.n. ${esc(bank.holder)}</div>
        <p class="mu">Cek mutasi rekening sebelum konfirmasi.</p>` : '<p class="err">Rekening belum diisi. Buka Pengaturan → Rekening bank.</p>';
    } else if (method === 'lainnya') {
      body.innerHTML = `<label>Nama metode<input id="other" maxlength="30" placeholder="Voucher, Bon, …" value="${esc(other)}"></label>
        <div class="row">${['Voucher', 'Bon', 'Internal'].map(x => `<button data-o="${x}">${x}</button>`).join('')}</div>`;
      $('#other', s).oninput = e => { other = e.target.value; check(); };
      $$('[data-o]', s).forEach(b => b.onclick = () => { other = $('#other', s).value = b.dataset.o; check(); });
    } else body.innerHTML = '<p class="mu">Transaksi dicatat sesuai metode yang dipilih.</p>';
    check();
  };
  $$('[data-m]', s).forEach(b => b.onclick = () => { method = b.dataset.m; draw(); });

  ok.onclick = async () => {
    if (busy) return;
    if (method === 'qris' && !qris && !confirm('Gambar QRIS belum ada. Tetap catat sebagai QRIS?')) return;
    busy = true; ok.disabled = true;
    try {
      const c = Cart.cart, app = await db.getSetting('app', { discount: true });
      const totals = Cart.totals(c, app.discount);
      const trx = await commit({
        id: c.id, items: c.items, subtotal: totals.subtotal, discount: totals.discount, total: totals.total,
        discountType: c.discountType, discountValue: totals.discount ? c.discountValue : 0,
        method, otherName: method === 'lainnya' ? other.trim() : '', cashier: biz.cashier,
        received: method === 'tunai' ? received : 0, change: method === 'tunai' ? received - totals.total : 0
      });
      Cart.reset();
      done();
      showReceipt(trx, true);
      if (isAndroid()) printRawBT(trx).catch(() => toast('Gagal mencetak. Tekan Cetak RawBT.'));
    } catch (e) {
      busy = false; check(); toast('Gagal menyimpan: ' + e.message);
    }
  };
  draw();
}

/* Dipakai setelah bayar dan untuk cetak ulang dari Riwayat */
export async function showReceipt(trx, fresh) {
  const [biz, printer] = [await getBusiness(), await getPrinter()];
  const s = modal(`<h3>${fresh ? '✅ Transaksi tersimpan' : 'Detail ' + esc(trx.no)}</h3>
    ${trx.method === 'tunai' && fresh ? `<div class="between total"><span>Kembalian</span><span>${rp(trx.change)}</span></div>` : ''}
    ${printer.logo && biz.logo ? `<img src="${esc(biz.logo)}" alt="" style="display:block;margin:auto;max-height:70px">` : ''}
    <pre class="struk">${esc(preview(build(trx, biz, printer.chars), printer.chars))}</pre>
    <div class="foot"><button data-close>${fresh ? 'Transaksi baru' : 'Tutup'}</button><button id="browser">Cetak browser</button><button class="pri" id="raw">Cetak RawBT</button></div>`);
  $('#browser', s).onclick = () => printBrowser(trx);
  $('#raw', s).onclick = async () => { if (!await printRawBT(trx)) toast('RawBT hanya ada di Android. Di laptop pakai "Cetak browser".'); };
}
