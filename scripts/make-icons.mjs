// Draws the placeholder app icons (a five-bar tally) without any image library.
// Run with: npm run icons
import { mkdirSync, writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';

const BLUE = [0x1d, 0x4f, 0xc4];
const WHITE = [0xff, 0xff, 0xff];

// Line segments on a 64 by 64 grid, matching public/icons/favicon.svg.
const STROKES = [
  [19, 17, 19, 47],
  [28, 17, 28, 47],
  [37, 17, 37, 47],
  [46, 17, 46, 47],
  [11, 42, 53, 22],
];

function distanceToSegment(px, py, [ax, ay, bx, by]) {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}

function png(size, pixel) {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      raw.set(pixel(x + 0.5, y + 0.5), y * (size * 4 + 1) + 1 + x * 4);
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 6, 0, 0, 0], 8); // 8 bits per channel, RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** `inset` shrinks the drawing, so that "maskable" icons survive being cropped. */
function icon(size, { radius, inset }) {
  const unit = size / 64;
  const corner = radius * unit;
  return png(size, (x, y) => {
    const scaled = (value) => (value / unit - 32) / inset + 32;
    const stroke = Math.min(...STROKES.map((s) => distanceToSegment(scaled(x), scaled(y), s)));
    const ink = Math.max(0, Math.min(1, (2.5 - stroke) * inset * unit + 0.5));
    const cx = Math.max(corner - x, 0, x - (size - corner));
    const cy = Math.max(corner - y, 0, y - (size - corner));
    const alpha = Math.max(0, Math.min(1, corner - Math.hypot(cx, cy) + 0.5));
    const colour = BLUE.map((c, i) => Math.round(c + (WHITE[i] - c) * ink));
    return [...colour, Math.round((radius === 0 ? 1 : alpha) * 255)];
  });
}

const directory = new URL('../public/icons/', import.meta.url);
mkdirSync(directory, { recursive: true });
const icons = {
  'icon-192.png': icon(192, { radius: 14, inset: 1 }),
  'icon-512.png': icon(512, { radius: 14, inset: 1 }),
  'icon-maskable-512.png': icon(512, { radius: 0, inset: 0.8 }),
  'apple-touch-icon.png': icon(180, { radius: 0, inset: 0.9 }),
};
for (const [name, data] of Object.entries(icons)) writeFileSync(new URL(name, directory), data);
console.log(`Wrote ${Object.keys(icons).length} icons to public/icons/`);
