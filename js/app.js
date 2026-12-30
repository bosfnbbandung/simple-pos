/* Navigasi dan pendaftaran PWA */
import { open } from './db.js';
import { isActivated, showActivation } from './license.js';
import { getBusiness } from './receipt.js';
import { viewKasir } from './views-pos.js';
import { viewProduk } from './views-products.js';
import { viewDashboard, viewRiwayat, viewLaporan } from './views-data.js';
import { viewPengaturan } from './views-settings.js';
import { $, closeModal } from './util.js';

const PAGES = {
  dashboard: ['📊', 'Dashboard', viewDashboard], kasir: ['🛒', 'Kasir', viewKasir], produk: ['🍽️', 'Produk', viewProduk],
  riwayat: ['🧾', 'Riwayat', viewRiwayat], laporan: ['📈', 'Laporan', viewLaporan], pengaturan: ['⚙️', 'Atur', viewPengaturan]
};
async function route() {
  const key = PAGES[location.hash.slice(1)] ? location.hash.slice(1) : 'dashboard';
  $('#nav').innerHTML = Object.entries(PAGES).map(([k, [icon, label]]) => `<a href="#${k}" class="${k === key ? 'on' : ''}"><i>${icon}</i>${label}</a>`).join('');
  closeModal();
  try { await PAGES[key][2]($('#view')); } catch (e) { console.error(e); $('#view').textContent = 'Terjadi kesalahan: ' + e.message; }
  window.scrollTo(0, 0);
}
const header = async () => { $('#biz').textContent = (await getBusiness()).name; };

async function start() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(e => console.warn('SW gagal', e));
  navigator.storage?.persist?.();
  if (!await isActivated()) { $('#nav').hidden = true; showActivation($('#view')); return; }
  try { await open(); } catch { $('#view').textContent = 'Database tidak bisa dibuka. Jangan gunakan mode Incognito/Private.'; return; }
  window.addEventListener('hashchange', route);
  window.addEventListener('biz-changed', header);
  await header(); await route();
}
start();
