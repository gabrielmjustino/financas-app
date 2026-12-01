// Gera ícones PNG (fundo azul + barras) sem dependências.
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
};

function icon(size, rounded) {
  const px = Buffer.alloc(size * size * 4);
  const bg = [29, 78, 216], white = [255, 255, 255], green = [134, 239, 172];
  const r = rounded ? size * 0.22 : 0;
  const bars = [
    { x: 0.22, y: 0.53, h: 0.25, c: white },
    { x: 0.44, y: 0.38, h: 0.40, c: white },
    { x: 0.66, y: 0.22, h: 0.56, c: green },
  ];
  const bw = 0.125;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = (y * size + x) * 4;
    // cantos arredondados
    let inside = true;
    if (r) {
      const cx = x < r ? r : x > size - r ? size - r : x;
      const cy = y < r ? r : y > size - r ? size - r : y;
      inside = (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
    }
    let col = bg;
    const u = x / size, v = y / size;
    for (const b of bars) if (u >= b.x && u <= b.x + bw && v >= b.y && v <= b.y + b.h) col = b.c;
    px[i] = col[0]; px[i + 1] = col[1]; px[i + 2] = col[2]; px[i + 3] = inside ? 255 : 0;
  }
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) px.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0)),
  ]);
}

mkdirSync('public/icons', { recursive: true });
writeFileSync('public/icons/icon-180.png', icon(180, false)); // iOS arredonda sozinho
writeFileSync('public/icons/icon-192.png', icon(192, true));
writeFileSync('public/icons/icon-512.png', icon(512, false));
console.log('ícones gerados');
