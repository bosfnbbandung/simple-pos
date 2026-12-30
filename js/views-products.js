/* Halaman Produk */
import * as C from './catalog.js';
import { $, $$, esc, rp, num, uid, toast, modal, closeModal, readImage } from './util.js';

const filter = { q: '', cat: '' };

export async function viewProduk(root) {
  const [prods, cats] = [await C.products(), await C.categories()];
  const refresh = () => viewProduk(root);
  root.innerHTML = `<h2>Produk & Menu</h2><div class="row"><button class="pri" id="new">+ Tambah produk</button><button id="cats">Kelola kategori</button></div>
    <div class="row" style="margin:10px 0"><input class="grow" type="search" id="q" placeholder="Cari produk…" value="${esc(filter.q)}">
    <select id="cat" style="width:40%"><option value="">Semua kategori</option>${cats.map(c => `<option value="${c.id}" ${filter.cat === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div>
    <div class="card list" id="list"></div>`;
  const draw = () => {
    const list = prods.filter(p => (!filter.cat || p.categoryId === filter.cat) && p.name.toLowerCase().includes(filter.q.toLowerCase()));
    $('#list').innerHTML = list.map(p => `<div class="item">
      ${p.photo ? `<img class="thumb" src="${esc(p.photo)}" alt="">` : ''}
      <span style="flex:1;min-width:0"><b>${esc(p.name)}</b><br><span class="mu">${esc(cats.find(c => c.id === p.categoryId)?.name || 'Tanpa kategori')} • ${rp(C.priceLabel(p).price)}${p.groups.length ? ' • variasi' : ''}</span></span>
      <label class="check" title="Aktif"><input type="checkbox" data-active="${p.id}" ${p.active ? 'checked' : ''}>Aktif</label>
      <button data-edit="${p.id}">Edit</button></div>`).join('') || '<p class="mu">Belum ada produk.</p>';
    $$('[data-edit]', root).forEach(b => b.onclick = () => productForm(prods.find(p => p.id === b.dataset.edit), refresh));
    $$('[data-active]', root).forEach(b => b.onchange = async () => {
      const p = prods.find(x => x.id === b.dataset.active); p.active = b.checked;
      await C.saveProduct(p); toast(p.active ? 'Produk diaktifkan' : 'Produk dinonaktifkan');
    });
  };
  $('#q').oninput = e => { filter.q = e.target.value; draw(); };
  $('#cat').onchange = e => { filter.cat = e.target.value; draw(); };
  $('#new').onclick = () => productForm(null, refresh);
  $('#cats').onclick = () => categoryForm(refresh);
  draw();
}

async function categoryForm(done) {
  const cats = await C.categories();
  const s = modal(`<h3>Kategori</h3><div class="row"><input class="grow" id="name" placeholder="Nama kategori baru"><button class="pri" id="add">Tambah</button></div>
    <div class="list">${cats.map(c => `<div class="item"><span>${esc(c.name)}</span><span class="row"><button data-e="${c.id}">Ubah</button><button class="dan" data-d="${c.id}">Hapus</button></span></div>`).join('')}</div>
    <div class="foot"><button id="x">Selesai</button></div>`);
  const act = async fn => { try { await fn(); categoryForm(done); done(); } catch (e) { toast(e.message); } };
  $('#add', s).onclick = () => act(() => C.saveCategory($('#name', s).value));
  $('#x', s).onclick = closeModal;
  $$('[data-e]', s).forEach(b => b.onclick = () => {
    const name = prompt('Nama kategori:', cats.find(c => c.id === b.dataset.e).name);
    if (name !== null) act(() => C.saveCategory(name, b.dataset.e));
  });
  $$('[data-d]', s).forEach(b => b.onclick = () => { if (confirm('Hapus kategori? Produknya tetap ada.')) act(() => C.deleteCategory(b.dataset.d)); });
}

export async function productForm(product, done) {
  const cats = await C.categories();
  const p = product ? structuredClone(product) : { id: '', name: '', price: 0, categoryId: '', photo: '', active: true, groups: [] };
  const s = modal(`<h3>${product ? 'Edit' : 'Tambah'} produk</h3>
    <label>Nama produk<input id="name" value="${esc(p.name)}"></label>
    <label>Harga (Rp)<input id="price" inputmode="numeric" value="${p.price || ''}"></label>
    <label>Kategori<select id="category"><option value="">Tanpa kategori</option>${cats.map(c => `<option value="${c.id}" ${p.categoryId === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
    <button id="newcat">+ Kategori baru</button>
    <label style="margin-top:10px">Foto (opsional)<input type="file" id="photo" accept="image/*"></label>
    <div id="photobox"></div>
    <label class="check"><input type="checkbox" id="active" ${p.active ? 'checked' : ''}>Produk aktif (tampil di Kasir)</label>
    <h3>Variasi</h3><div id="groups"></div><button id="addg">+ Grup variasi</button>
    <div class="foot"><button data-close>Batal</button>${product ? '<button class="dan" id="del">Hapus</button>' : ''}<button class="pri" id="save">Simpan</button></div>`);

  const drawPhoto = () => {
    $('#photobox', s).innerHTML = p.photo ? `<img src="${esc(p.photo)}" alt="" style="max-height:110px"> <button id="rmphoto">Hapus foto</button>` : '';
    if (p.photo) $('#rmphoto', s).onclick = () => { p.photo = ''; drawPhoto(); };
  };
  const drawGroups = () => {
    const box = $('#groups', s);
    box.innerHTML = p.groups.map((g, i) => `<div class="card" data-g="${i}">
      <label>Nama grup<input data-f="name" placeholder="mis. Ukuran, Level" value="${esc(g.name)}"></label>
      <label>Jenis harga<select data-f="mode"><option value="add">Harga tambahan (+)</option><option value="final" ${g.mode === 'final' ? 'selected' : ''}>Harga final (mengganti harga produk)</option></select></label>
      <label class="check"><input type="checkbox" data-f="required" ${g.required ? 'checked' : ''}>Wajib dipilih</label>
      <label class="check"><input type="checkbox" data-f="multi" ${g.multi ? 'checked' : ''} ${g.mode === 'final' ? 'disabled' : ''}>Boleh pilih lebih dari satu</label>
      ${g.options.map((o, j) => `<div class="row" data-o="${j}" style="flex-wrap:nowrap;margin-bottom:6px"><input data-f="oname" placeholder="Pilihan" value="${esc(o.name)}">
        <input data-f="oprice" inputmode="numeric" placeholder="Harga" value="${o.price || ''}" style="width:110px"><button data-rmo aria-label="Hapus pilihan">✕</button></div>`).join('')}
      <div class="row"><button data-addo>+ Pilihan</button><button class="dan" data-rmg>Hapus grup</button></div></div>`).join('');
    $$('[data-g]', box).forEach(el => {
      const g = p.groups[el.dataset.g];
      $('[data-f=name]', el).oninput = e => g.name = e.target.value;
      $('[data-f=mode]', el).onchange = e => { g.mode = e.target.value; if (g.mode === 'final') { g.multi = false; g.required = true; } drawGroups(); };
      $('[data-f=required]', el).onchange = e => g.required = e.target.checked;
      $('[data-f=multi]', el).onchange = e => g.multi = e.target.checked;
      $$('[data-o]', el).forEach(r => {
        const o = g.options[r.dataset.o];
        $('[data-f=oname]', r).oninput = e => o.name = e.target.value;
        $('[data-f=oprice]', r).oninput = e => o.price = num(e.target.value);
        $('[data-rmo]', r).onclick = () => { g.options.splice(r.dataset.o, 1); drawGroups(); };
      });
      $('[data-addo]', el).onclick = () => { g.options.push({ id: uid(), name: '', price: 0 }); drawGroups(); };
      $('[data-rmg]', el).onclick = () => { p.groups.splice(el.dataset.g, 1); drawGroups(); };
    });
  };
  $('#addg', s).onclick = () => { p.groups.push({ id: uid(), name: '', mode: 'add', required: false, multi: false, options: [{ id: uid(), name: '', price: 0 }] }); drawGroups(); };
  $('#photo', s).onchange = async e => {
    if (!e.target.files[0]) return;
    try { p.photo = await readImage(e.target.files[0], 500); drawPhoto(); } catch (err) { toast(err.message); }
  };
  $('#newcat', s).onclick = async () => {
    const name = prompt('Nama kategori baru:');
    if (name === null) return;
    try { const c = await C.saveCategory(name); $('#category', s).add(new Option(c.name, c.id, true, true)); } catch (e) { toast(e.message); }
  };
  $('#save', s).onclick = async () => {
    Object.assign(p, { name: $('#name', s).value, price: num($('#price', s).value), categoryId: $('#category', s).value, active: $('#active', s).checked });
    try { await C.saveProduct(p); closeModal(); toast('Produk disimpan'); done(); } catch (e) { toast(e.message); }
  };
  if (product) $('#del', s).onclick = async () => {
    if (!confirm(`Hapus produk "${product.name}"?`)) return;
    await C.deleteProduct(product.id); closeModal(); done();
  };
  drawPhoto(); drawGroups();
}
