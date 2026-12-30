/* Modul Product, Category, dan Variation Management */
import * as db from './db.js';
import { uid } from './util.js';

const byName = (a, b) => a.name.localeCompare(b.name, 'id');
export const categories = async () => (await db.all('categories')).sort(byName);
export const products = async () => (await db.all('products')).sort(byName);

export async function saveCategory(name, id) {
  name = name.trim();
  if (!name) throw new Error('Nama kategori wajib diisi');
  if ((await categories()).some(c => c.id !== id && c.name.toLowerCase() === name.toLowerCase())) throw new Error('Kategori sudah ada');
  const c = { id: id || uid(), name };
  await db.put('categories', c);
  return c;
}
export const deleteCategory = async id => {
  const list = await products();
  await db.run(['categories', 'products'], 'readwrite', s => {
    s('categories').delete(id);
    list.filter(p => p.categoryId === id).forEach(p => s('products').put({ ...p, categoryId: '' }));
  });
};
export function validateProduct(p) {
  if (!p.name.trim()) return 'Nama produk wajib diisi';
  if (p.groups.filter(g => g.mode === 'final').length > 1) return 'Hanya boleh satu grup dengan jenis "harga final"';
  for (const g of p.groups) {
    if (!g.name.trim()) return 'Nama grup variasi wajib diisi';
    if (!g.options.length) return `Grup "${g.name}" belum punya pilihan`;
    if (g.options.some(o => !o.name.trim())) return `Ada pilihan tanpa nama di grup "${g.name}"`;
  }
  return '';
}
export async function saveProduct(p) {
  const error = validateProduct(p);
  if (error) throw new Error(error);
  // grup harga final hanya boleh dipilih satu
  p.groups.forEach(g => { if (g.mode === 'final') g.multi = false; });
  await db.put('products', { ...p, id: p.id || uid(), name: p.name.trim() });
}
export const deleteProduct = id => db.del('products', id);

/* Harga satuan: grup "final" mengganti harga dasar, grup "add" menambah */
export function unitPrice(product, selected) {
  let base = product.price, extra = 0;
  for (const g of product.groups) for (const o of g.options) {
    if (!selected.includes(o.id)) continue;
    if (g.mode === 'final') base = o.price; else extra += o.price;
  }
  return base + extra;
}
export function missingRequired(product, selected) {
  return product.groups.find(g => g.required && !g.options.some(o => selected.includes(o.id)))?.name;
}
export const priceLabel = p => {
  const final = p.groups.find(g => g.mode === 'final' && g.required);
  if (!final) return { from: false, price: p.price };
  const prices = final.options.map(o => o.price);
  return { from: new Set(prices).size > 1, price: Math.min(...prices) };
};
