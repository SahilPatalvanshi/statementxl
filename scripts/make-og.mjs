/**
 * Draws the social preview image (og.png) and app icons into public/.
 * Run once after changing the name or look:  npm run og
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { Resvg } from '@resvg/resvg-js';

const NAME = 'StatementXL';
const C = { paper: '#eef1ee', ink: '#13233a', ink2: '#33445a', green: '#1e6b52', soft: '#e3efe9', red: '#b3261e', rule: '#cfe0d8', white: '#ffffff' };

/** WOFF 1.0 -> TTF, so the brand font can be used by the rasterizer. */
function woffToTtf(buf) {
  const n = buf.readUInt16BE(12);
  const flavor = buf.readUInt32BE(4);
  const tables = [];
  for (let i = 0; i < n; i++) {
    const o = 44 + i * 20;
    const [tag, off, comp, orig, sum] = [buf.readUInt32BE(o), buf.readUInt32BE(o + 4), buf.readUInt32BE(o + 8), buf.readUInt32BE(o + 12), buf.readUInt32BE(o + 16)];
    const raw = buf.subarray(off, off + comp);
    tables.push({ tag, sum, data: comp < orig ? inflateSync(raw) : raw });
  }
  let pos = 12 + 16 * n;
  const parts = [];
  const head = Buffer.alloc(pos);
  head.writeUInt32BE(flavor, 0);
  head.writeUInt16BE(n, 4);
  let p2 = 1, e = 0;
  while (p2 * 2 <= n) (p2 *= 2), e++;
  head.writeUInt16BE(p2 * 16, 6);
  head.writeUInt16BE(e, 8);
  head.writeUInt16BE(n * 16 - p2 * 16, 10);
  tables.forEach((t, i) => {
    const o = 12 + i * 16;
    head.writeUInt32BE(t.tag, o);
    head.writeUInt32BE(t.sum, o + 4);
    head.writeUInt32BE(pos, o + 8);
    head.writeUInt32BE(t.data.length, o + 12);
    const pad = (4 - (t.data.length % 4)) % 4;
    parts.push(t.data, Buffer.alloc(pad));
    pos += t.data.length + pad;
  });
  return Buffer.concat([head, ...parts]);
}

const fontDir = 'node_modules/@fontsource/schibsted-grotesk/files';
const fontBuffers = [500, 700, 800].map((w) => woffToTtf(readFileSync(`${fontDir}/schibsted-grotesk-latin-${w}-normal.woff`)));
const F = `font-family="Schibsted Grotesk"`;

function logo(x, y, s) {
  const k = s / 26;
  return `<g transform="translate(${x} ${y}) scale(${k})">
    <rect x="1" y="1" width="24" height="24" rx="3" fill="${C.ink}"/>
    <path d="M7 1v24" stroke="${C.red}" stroke-width="1.5"/>
    <path d="M10 8h11M10 13h11M10 18h7" stroke="${C.white}" stroke-width="1.6" stroke-linecap="round"/></g>`;
}

const rows = [
  ['02-Apr', 'Salary credit', '', '58,419.02', '1,84,519.14'],
  ['03-Apr', 'UPI Swiggy', '612.00', '', '1,83,907.14'],
  ['05-Apr', 'ATM withdrawal', '5,000.00', '', '1,78,907.14'],
  ['07-Apr', 'NEFT rent', '18,500.00', '', '1,60,407.14'],
  ['09-Apr', 'Interest credit', '', '1,204.55', '1,61,611.69'],
  ['11-Apr', 'POS Fuel', '2,150.00', '', '1,59,461.69'],
];

function sheet() {
  const x = 700, y = 120, w = 440, rh = 44;
  let s = `<g transform="rotate(-3 ${x + w / 2} 330)">
  <rect x="${x + 8}" y="${y + 14}" width="${w}" height="${80 + rows.length * rh + 30}" rx="10" fill="${C.ink}" opacity="0.12"/>
  <rect x="${x}" y="${y}" width="${w}" height="${80 + rows.length * rh + 30}" rx="10" fill="${C.white}" stroke="#d7ddd9"/>
  <path d="M${x} ${y + 10} a10 10 0 0 1 10 -10 h${w - 20} a10 10 0 0 1 10 10 v52 h-${w} z" fill="${C.ink}"/>
  <rect x="${x}" y="${y + 62}" width="${w}" height="5" fill="${C.green}"/>
  <text x="${x + 22}" y="${y + 42}" ${F} font-weight="800" font-size="24" fill="${C.white}">${NAME}</text>
  <text x="${x + w - 22}" y="${y + 40}" ${F} font-weight="500" font-size="16" fill="#a9bacb" text-anchor="end">Transactions</text>
  <line x1="${x + 44}" y1="${y + 67}" x2="${x + 44}" y2="${y + 80 + rows.length * rh + 30}" stroke="${C.red}" stroke-width="1.5"/>
  <line x1="${x + 48}" y1="${y + 67}" x2="${x + 48}" y2="${y + 80 + rows.length * rh + 30}" stroke="${C.red}" stroke-width="1.5"/>`;
  rows.forEach((r, i) => {
    const ry = y + 80 + i * rh;
    s += `<line x1="${x}" y1="${ry + rh}" x2="${x + w}" y2="${ry + rh}" stroke="${C.rule}"/>
    <text x="${x + 58}" y="${ry + 28}" ${F} font-weight="500" font-size="16" fill="${C.ink2}">${r[0]}</text>
    <text x="${x + 128}" y="${ry + 28}" ${F} font-weight="500" font-size="16" fill="${C.ink}">${r[1]}</text>
    <text x="${x + w - 70}" y="${ry + 28}" ${F} font-weight="700" font-size="16" fill="${r[2] ? C.red : C.green}" text-anchor="end">${r[2] || r[3]}</text>
    <path d="M${x + w - 46} ${ry + 22} l6 6 l12 -13" stroke="${C.green}" stroke-width="3.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
  });
  return s + '</g>';
}

const og = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="${C.paper}"/>
  <rect width="1200" height="10" fill="${C.ink}"/>
  ${logo(70, 70, 46)}
  <text x="130" y="104" ${F} font-weight="800" font-size="32" fill="${C.ink}">${NAME}</text>
  <text ${F} font-weight="800" font-size="64" fill="${C.ink}" letter-spacing="-2">
    <tspan x="66" y="245">Bank statement</tspan><tspan x="66" y="325">PDF to Excel</tspan>
  </text>
  <text ${F} font-weight="500" font-size="27" fill="${C.ink2}">
    <tspan x="70" y="400">Free for every Indian bank.</tspan><tspan x="70" y="440">Your PDF never leaves your browser.</tspan>
  </text>
  <circle cx="80" cy="526" r="8" fill="${C.green}"/><circle cx="80" cy="526" r="14" fill="none" stroke="${C.soft}" stroke-width="6"/>
  <text x="106" y="535" ${F} font-weight="700" font-size="24" fill="${C.green}">No upload. Works offline.</text>
  ${sheet()}
</svg>`;

const icon = (size, pad) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <rect width="${size}" height="${size}" fill="${C.ink}"/>${logo(pad, pad, size - pad * 2)}</svg>`;

const render = (svg, file) => {
  const png = new Resvg(svg, { font: { fontBuffers, loadSystemFonts: false, defaultFontFamily: 'Schibsted Grotesk' } }).render().asPng();
  writeFileSync(`public/${file}`, png);
  console.log(file, png.length, 'bytes');
};
render(og, 'og.png');
render(icon(512, 64), 'icon-512.png');
render(icon(192, 24), 'icon-192.png');
render(icon(180, 22), 'apple-touch-icon.png');

writeFileSync(
  'public/site.webmanifest',
  JSON.stringify(
    {
      name: `${NAME}: bank statement PDF to Excel`,
      short_name: NAME,
      start_url: '/',
      display: 'standalone',
      background_color: C.paper,
      theme_color: C.ink,
      icons: [
        { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        { src: '/favicon.svg', sizes: 'any', type: 'image/svg+xml' },
      ],
    },
    null,
    2,
  ) + '\n',
);
