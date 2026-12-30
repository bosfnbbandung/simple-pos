/* Aktivasi: butuh internet satu kali, setelah itu diperiksa secara offline.
   Disimpan di localStorage agar tidak ikut tersalin lewat file backup. */
import { SERVER, PUBLIC_KEY } from './license-config.js';
import { $, esc, uid } from './util.js';

const KEY = 'simplepos-license';
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
const write = v => localStorage.setItem(KEY, JSON.stringify(v));
function deviceId() {
  const s = read();
  if (!s.device) { s.device = (uid() + uid()).slice(0, 24); write(s); }
  return s.device;
}
async function verify(device, signature) {
  try {
    const key = await crypto.subtle.importKey('jwk', PUBLIC_KEY, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    const sig = Uint8Array.from(atob(signature), c => c.charCodeAt(0));
    return await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, sig, new TextEncoder().encode(device));
  } catch { return false; }
}
export async function isActivated() {
  const s = read();
  return !!(PUBLIC_KEY && s.device && s.signature && await verify(s.device, s.signature));
}
export function showActivation(root) {
  root.innerHTML = `<div class="card" style="max-width:420px;margin:24px auto"><h2>Aktivasi SIMPLE POS</h2>
    ${SERVER && PUBLIC_KEY ? '' : '<p class="err">Aplikasi belum dikonfigurasi penjual.</p>'}
    <form id="act"><label>Email yang dipakai saat membeli<input id="email" type="email" required autocomplete="email" value="${esc(read().email || '')}"></label>
    <button class="pri" style="width:100%">Aktifkan</button></form>
    <p id="msg" class="err" role="alert"></p><p class="mu">Internet hanya dibutuhkan saat aktivasi.</p></div>`;
  $('#act').onsubmit = async e => {
    e.preventDefault();
    const email = $('#email').value.trim(), device = deviceId(), button = $('#act button');
    button.disabled = true; $('#msg').textContent = '';
    try {
      const res = await fetch(SERVER.replace(/\/$/, '') + '/activate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, device }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      if (!await verify(device, data.signature)) throw new Error('Kunci tidak cocok. Hubungi penjual.');
      write({ device, email, signature: data.signature });
      location.reload();
    } catch (err) {
      button.disabled = false;
      $('#msg').textContent = err instanceof TypeError || err instanceof SyntaxError ? 'Tidak bisa terhubung ke server. Cek internet.' : err.message;
    }
  };
}
