/* Modul Cart dan Discount Management */
import { uid } from './util.js';
import { unitPrice } from './catalog.js';

const KEY = 'simplepos-cart';
const blank = () => ({ id: uid(), items: [], discountType: 'percent', discountValue: 0 });
export let cart = blank();
try { const c = JSON.parse(localStorage.getItem(KEY)); if (c?.items) cart = c; } catch { /* abaikan */ }

export function save() { try { localStorage.setItem(KEY, JSON.stringify(cart)); } catch { /* abaikan */ } }
export function reset(data) { cart = data || blank(); save(); }

export function add(product, selected = [], qty = 1, note = '') {
  const variations = product.groups.flatMap(g => g.options.filter(o => selected.includes(o.id)).map(o => o.name));
  const price = unitPrice(product, selected);
  const same = cart.items.find(i => i.productId === product.id && i.price === price && i.note === note && i.variations.join() === variations.join());
  if (same) same.qty += qty;
  else cart.items.push({ key: uid(), productId: product.id, name: product.name, variations, price, qty, note });
  save();
}
export function setQty(key, qty) {
  const i = cart.items.find(x => x.key === key);
  if (!i) return;
  if (qty <= 0) cart.items = cart.items.filter(x => x !== i); else i.qty = Math.min(qty, 9999);
  save();
}
export function setDiscount(type, value) {
  cart.discountType = type;
  cart.discountValue = type === 'percent' ? Math.min(value, 100) : value;
  save();
}
export function totals(c = cart, enabled = true) {
  const subtotal = c.items.reduce((s, i) => s + i.price * i.qty, 0);
  let discount = 0;
  if (enabled) discount = c.discountType === 'percent' ? Math.round(subtotal * c.discountValue / 100) : c.discountValue;
  discount = Math.min(Math.max(discount, 0), subtotal);
  return { subtotal, discount, total: subtotal - discount, count: c.items.reduce((s, i) => s + i.qty, 0) };
}
