/* Modul RawBT Integration: ESC/POS -> base64 -> intent Android (lihat https://rawbt.ru/start.html) */
import { $, esc } from './util.js';
import { build, preview, getBusiness, getPrinter } from './receipt.js';

const ESC = 0x1b, GS = 0x1d;

function logoRaster(src, paper) {
  return new Promise(ok => {
    const img = new Image();
    img.onload = () => {
      const maxW = paper === '80' ? 384 : 256, maxH = 160;
      const s = Math.min(maxW / img.width, maxH / img.height, 1);
      const w = Math.max(8, Math.floor(img.width * s / 8) * 8), h = Math.max(1, Math.round(img.height * s));
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const x = c.getContext('2d');
      x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(img, 0, 0, w, h);
      const px = x.getImageData(0, 0, w, h).data, bw = w / 8;
      const out = [GS, 0x76, 0x30, 0, bw & 255, bw >> 8, h & 255, h >> 8];
      for (let y = 0; y < h; y++) for (let b = 0; b < bw; b++) {
        let v = 0;
        for (let k = 0; k < 8; k++) {
          const i = (y * w + b * 8 + k) * 4;
          if (px[i] * .299 + px[i + 1] * .587 + px[i + 2] * .114 < 150) v |= 128 >> k;
        }
        out.push(v);
      }
      ok(out);
    };
    img.onerror = () => ok([]);
    img.src = src;
  });
}

export async function escpos(lines, biz, printer) {
  const bytes = [ESC, 0x40, ESC, 0x4d, printer.font === 'small' ? 1 : 0];
  if (printer.logo && biz.logo) bytes.push(ESC, 0x61, 1, ...await logoRaster(biz.logo, printer.paper), 10);
  const tall = printer.font === 'tall' ? 0x01 : 0;
  for (const l of lines) {
    bytes.push(ESC, 0x61, l.center ? 1 : 0, ESC, 0x45, l.bold ? 1 : 0, GS, 0x21, l.big ? 0x11 : tall);
    for (const ch of l.t) bytes.push(ch.charCodeAt(0));
    bytes.push(10);
  }
  bytes.push(GS, 0x21, 0, ESC, 0x45, 0, ESC, 0x61, 0, ESC, 0x64, printer.feed);
  if (printer.cut) bytes.push(GS, 0x56, 66, 0);
  return new Uint8Array(bytes);
}
const base64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode(...u8.subarray(i, i + 8192)); return btoa(s); };
export const intentUrl = bytes => `intent:base64,${base64(bytes)}#Intent;scheme=rawbt;package=ru.a402d.rawbtprinter;end;`;
export const isAndroid = () => /android/i.test(navigator.userAgent);

export async function printRawBT(trx) {
  const [biz, printer] = [await getBusiness(), await getPrinter()];
  const url = intentUrl(await escpos(build(trx, biz, printer.chars), biz, printer));
  window.__lastPrintUrl = url; // untuk pengujian
  if (isAndroid()) location.href = url;
  return isAndroid();
}
/* Cadangan untuk laptop: cetak lewat dialog cetak browser */
export async function printBrowser(trx) {
  const [biz, printer] = [await getBusiness(), await getPrinter()];
  const logo = printer.logo && biz.logo ? `<img src="${esc(biz.logo)}" alt="">` : '';
  $('#print-area').innerHTML = `${logo}<pre>${esc(preview(build(trx, biz, printer.chars), printer.chars))}</pre>`;
  window.print();
}
