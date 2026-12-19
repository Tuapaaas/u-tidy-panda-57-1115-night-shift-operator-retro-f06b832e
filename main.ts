// Night Shift Operator — retro-futuristic mission patch.
// Zero-dependency Node program: analytic raster shapes at 2x, box-downsampled,
// encoded as PNG with the built-in zlib. Writes /output/entry.png (1024x1024).
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

const S = 1024;          // final size
const SS = 2;            // supersampling factor
const W = S * SS;
const px = new Uint8ClampedArray(W * W * 3);

type RGB = [number, number, number];
const NAVY: RGB = [7, 20, 43];       // deep ink navy (ground)
const FIELD: RGB = [11, 42, 74];     // patch field
const FIELD2: RGB = [16, 64, 92];    // sunburst ray
const CREAM: RGB = [246, 234, 205];
const ORANGE: RGB = [242, 101, 34];  // signal orange
const TEAL: RGB = [20, 168, 160];
const MUSTARD: RGB = [240, 180, 41];
const DARK: RGB = [5, 14, 32];       // visor

function set(x: number, y: number, c: RGB) {
  if (x < 0 || y < 0 || x >= W || y >= W) return;
  const i = (y * W + x) * 3;
  px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2];
}
const X = (v: number) => Math.round(v * SS);

function fillAll(c: RGB) {
  for (let i = 0; i < W * W; i++) { px[i * 3] = c[0]; px[i * 3 + 1] = c[1]; px[i * 3 + 2] = c[2]; }
}
function circle(cx: number, cy: number, r: number, c: RGB) {
  const [a, b, rr] = [X(cx), X(cy), X(r)];
  for (let y = b - rr; y <= b + rr; y++)
    for (let x = a - rr; x <= a + rr; x++) {
      const dx = x - a, dy = y - b;
      if (dx * dx + dy * dy <= rr * rr) set(x, y, c);
    }
}
function ring(cx: number, cy: number, r: number, wdt: number, c: RGB) {
  const [a, b, rr, ww] = [X(cx), X(cy), X(r), X(wdt)];
  const ro = rr + ww / 2, ri = rr - ww / 2;
  for (let y = Math.floor(b - ro); y <= b + ro; y++)
    for (let x = Math.floor(a - ro); x <= a + ro; x++) {
      const d = Math.hypot(x - a, y - b);
      if (d <= ro && d >= ri) set(x, y, c);
    }
}
function rect(x0: number, y0: number, x1: number, y1: number, c: RGB) {
  for (let y = X(y0); y < X(y1); y++) for (let x = X(x0); x < X(x1); x++) set(x, y, c);
}
function rrect(cx: number, cy: number, hw: number, hh: number, rad: number, c: RGB) {
  for (let y = X(cy - hh); y <= X(cy + hh); y++)
    for (let x = X(cx - hw); x <= X(cx + hw); x++) {
      const qx = Math.abs(x / SS - cx) - (hw - rad);
      const qy = Math.abs(y / SS - cy) - (hh - rad);
      const d = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0);
      if (d <= rad) set(x, y, c);
    }
}
function poly(pts: [number, number][], c: RGB) {
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const x0 = X(Math.min(...xs)), x1 = X(Math.max(...xs));
  const y0 = X(Math.min(...ys)), y1 = X(Math.max(...ys));
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const fx = x / SS, fy = y / SS;
      let inside = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [xi, yi] = pts[i], [xj, yj] = pts[j];
        if ((yi > fy) !== (yj > fy) && fx < ((xj - xi) * (fy - yi)) / (yj - yi) + xi) inside = !inside;
      }
      if (inside) set(x, y, c);
    }
}
function thickLine(x0: number, y0: number, x1: number, y1: number, wdt: number, c: RGB) {
  const pad = wdt / 2 + 2;
  const minx = Math.min(x0, x1) - pad, maxx = Math.max(x0, x1) + pad;
  const miny = Math.min(y0, y1) - pad, maxy = Math.max(y0, y1) + pad;
  const dx = x1 - x0, dy = y1 - y0, len2 = dx * dx + dy * dy;
  for (let y = X(miny); y <= X(maxy); y++)
    for (let x = X(minx); x <= X(maxx); x++) {
      const fx = x / SS, fy = y / SS;
      let t = len2 ? ((fx - x0) * dx + (fy - y0) * dy) / len2 : 0;
      t = Math.max(0, Math.min(1, t));
      if (Math.hypot(fx - (x0 + t * dx), fy - (y0 + t * dy)) <= wdt / 2) set(x, y, c);
    }
}
// Rotated ellipse outline (the orbit swoosh), drawn only where keep() allows.
function orbitRing(cx: number, cy: number, a: number, b: number, ang: number, wdt: number, c: RGB,
                   keep: (x: number, y: number) => boolean) {
  const R = a + wdt;
  const ca = Math.cos(ang), sa = Math.sin(ang);
  for (let y = X(cy - R); y <= X(cy + R); y++)
    for (let x = X(cx - R); x <= X(cx + R); x++) {
      const fx = x / SS - cx, fy = y / SS - cy;
      const u = fx * ca + fy * sa, v = -fx * sa + fy * ca;
      const q = Math.hypot(u / a, v / b);
      if (Math.abs(q - 1) * Math.min(a, b) <= wdt / 2 && keep(x / SS, y / SS)) set(x, y, c);
    }
}
function crescent(cx: number, cy: number, r: number, ox: number, oy: number, c: RGB) {
  for (let y = X(cy - r); y <= X(cy + r); y++)
    for (let x = X(cx - r); x <= X(cx + r); x++) {
      const fx = x / SS, fy = y / SS;
      if (Math.hypot(fx - cx, fy - cy) <= r && Math.hypot(fx - (cx + ox), fy - (cy + oy)) > r * 0.86) set(x, y, c);
    }
}
function star4(cx: number, cy: number, r: number, c: RGB) {
  const k = r * 0.22;
  poly([[cx, cy - r], [cx + k, cy - k], [cx + r, cy], [cx + k, cy + k],
        [cx, cy + r], [cx - k, cy + k], [cx - r, cy], [cx - k, cy - k]], c);
}
function star5(cx: number, cy: number, r: number, c: RGB) {
  const pts: [number, number][] = [];
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.45;
    const t = -Math.PI / 2 + (i * Math.PI) / 5;
    pts.push([cx + rad * Math.cos(t), cy + rad * Math.sin(t)]);
  }
  poly(pts, c);
}

// ---- 5x7 bitmap lettering (drawn as solid blocks: crisp at patch size) ----
const GLYPH: Record<string, string[]> = {
  A: [".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  E: ["#####", "#....", "#....", "####.", "#....", "#....", "#####"],
  F: ["#####", "#....", "#....", "####.", "#....", "#....", "#...."],
  G: [".####", "#....", "#....", "#.###", "#...#", "#...#", ".###."],
  H: ["#...#", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  I: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "#####"],
  M: ["#...#", "##.##", "#.#.#", "#.#.#", "#...#", "#...#", "#...#"],
  N: ["#...#", "##..#", "##..#", "#.#.#", "#..##", "#..##", "#...#"],
  O: [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  P: ["####.", "#...#", "#...#", "####.", "#....", "#....", "#...."],
  R: ["####.", "#...#", "#...#", "####.", "#.#..", "#..#.", "#...#"],
  S: [".####", "#....", "#....", ".###.", "....#", "....#", "####."],
  T: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
  U: ["#...#", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  "0": [".###.", "#..##", "#.#.#", "##..#", "#...#", "#...#", ".###."],
  "3": ["####.", "....#", "....#", ".###.", "....#", "....#", "####."],
  "7": ["#####", "....#", "...#.", "..#..", "..#..", "..#..", "..#.."],
  ":": [".....", "..#..", "..#..", ".....", "..#..", "..#..", "....."],
  " ": [".....", ".....", ".....", ".....", ".....", ".....", "....."],
};
function textWidth(s: string, scale: number) { return s.length * 6 * scale - scale; }
function drawText(s: string, cx: number, top: number, scale: number, c: RGB) {
  let x = cx - textWidth(s, scale) / 2;
  for (const ch of s) {
    const g = GLYPH[ch];
    if (g) for (let r = 0; r < 7; r++) for (let col = 0; col < 5; col++)
      if (g[r][col] === "#") rect(x + col * scale, top + r * scale, x + (col + 1) * scale, top + (r + 1) * scale, c);
    x += 6 * scale;
  }
}

// ============================== the patch ==============================
fillAll(NAVY);
// sparse starfield on the ground outside the patch
let seed = 70307;
const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
for (let i = 0; i < 130; i++) {
  const x = rnd() * S, y = rnd() * S;
  if (Math.hypot(x - 512, y - 512) < 492) continue;
  circle(x, y, 1.6 + rnd() * 2.2, rnd() > 0.75 ? MUSTARD : CREAM);
}

// patch body: cream rim, orange pinstripe, navy field
circle(512, 512, 474, CREAM);
circle(512, 512, 452, ORANGE);
circle(512, 512, 440, FIELD);
// stitched dashes on the cream rim (sleeve-patch cue)
for (let i = 0; i < 72; i++) {
  const t = (i / 72) * Math.PI * 2;
  if (i % 2) continue;
  thickLine(512 + 463 * Math.cos(t), 512 + 463 * Math.sin(t),
            512 + 463 * Math.cos(t + 0.045), 512 + 463 * Math.sin(t + 0.045), 5, NAVY);
}
// sunburst rays inside the field, clipped to the field circle
for (let i = 0; i < 24; i++) {
  if (i % 2) continue;
  const t0 = (i / 24) * Math.PI * 2, t1 = ((i + 1) / 24) * Math.PI * 2;
  const pts: [number, number][] = [[512, 512]];
  for (let k = 0; k <= 4; k++) {
    const t = t0 + ((t1 - t0) * k) / 4;
    pts.push([512 + 438 * Math.cos(t), 512 + 438 * Math.sin(t)]);
  }
  poly(pts, FIELD2);
}
ring(512, 512, 440, 6, CREAM);

// crescent moon cradling the operator from the left
crescent(330, 470, 235, 105, -38, CREAM);
crescent(330, 470, 235, 118, -42, MUSTARD); // thin mustard inner edge illusion via offset redraw below
crescent(318, 470, 228, 108, -38, CREAM);

// stars inside the field
star4(252, 252, 28, MUSTARD);
star4(706, 640, 24, CREAM);
star4(252, 700, 26, TEAL);
star4(820, 520, 20, CREAM);
circle(742, 408, 7, CREAM); circle(238, 300, 7, MUSTARD); circle(806, 700, 6, TEAL);

// orbit swoosh behind the robot (upper arc), front arc added later
const ORBIT_ANG = -0.42;
orbitRing(512, 540, 392, 150, ORBIT_ANG, 17, TEAL, (x, y) => y < 560 - (x - 512) * 0.44);

// ---- robot operator (the focal emblem) ----
// antenna + mustard star (below the title banner)
thickLine(512, 292, 512, 238, 13, CREAM);
star5(512, 216, 34, MUSTARD);
circle(512, 216, 8, ORANGE);
// ear caps
rrect(322, 470, 34, 62, 16, ORANGE);
rrect(702, 470, 34, 62, 16, ORANGE);
circle(322, 470, 15, NAVY); circle(702, 470, 15, NAVY);
// helmet dome: cream shell, bold navy outline feel via larger dark dome behind
circle(512, 478, 196, NAVY);
circle(512, 478, 182, CREAM);
rect(330, 478, 694, 612, CREAM);
rect(316, 600, 708, 626, NAVY);           // helmet base band
rect(330, 588, 694, 612, ORANGE);         // signal stripe
// dome rivets along the shell
for (const rx of [392, 512, 632]) circle(rx, 340, 9, ORANGE);
// visor: deep navy, glowing orange eyes, teal mouth grille
rrect(512, 486, 138, 96, 44, NAVY);
rrect(512, 486, 126, 84, 38, DARK);
circle(458, 466, 34, ORANGE); circle(566, 466, 34, ORANGE);
circle(458, 466, 17, MUSTARD); circle(566, 466, 17, MUSTARD);
circle(458, 466, 7, CREAM); circle(566, 466, 7, CREAM);
for (let i = 0; i < 5; i++) rect(466 + i * 24, 528, 478 + i * 24, 556, TEAL);
// neck + chest control panel with three lit buttons
rect(478, 626, 546, 652, NAVY);
poly([[408, 652], [616, 652], [656, 756], [368, 756]], MUSTARD);
poly([[428, 668], [596, 668], [626, 740], [398, 740]], NAVY);
circle(462, 704, 21, ORANGE); circle(512, 704, 21, MUSTARD); circle(562, 704, 21, CREAM);

// orbit front arc sweeping across the chest, with planet + satellite
orbitRing(512, 540, 392, 150, ORBIT_ANG, 17, TEAL, (x, y) => y >= 560 - (x - 512) * 0.44);
circle(858, 368, 40, ORANGE);             // ringed planet, upper right
orbitRing(858, 368, 64, 21, -0.42, 10, MUSTARD, () => true);
circle(846, 356, 10, CREAM);
rrect(168, 706, 30, 18, 6, CREAM);        // satellite, lower left
rect(112, 694, 140, 718, TEAL); rect(196, 694, 224, 718, TEAL);
circle(168, 706, 8, ORANGE);

// ---- lettering: straight, bold, spelled exactly ----
// top title on a navy banner laid over the rim (reads at sleeve size)
poly([[168, 92], [856, 92], [884, 140], [856, 188], [168, 188], [140, 140]], CREAM);
poly([[178, 102], [846, 102], [870, 140], [846, 178], [178, 178], [154, 140]], NAVY);
drawText("NIGHT SHIFT", 512, 108, 9, CREAM);
// bottom ribbon banner
poly([[196, 812], [828, 812], [866, 862], [828, 912], [196, 912], [158, 862]], ORANGE);
poly([[196, 812], [828, 812], [866, 862], [828, 912], [196, 912], [158, 862]], ORANGE);
rect(196, 812, 828, 824, MUSTARD);
drawText("OPERATOR", 512, 828, 10, NAVY);
// small print above the ribbon + shift clock inside the field
drawText("AUTONOMOUS UNIT 07", 512, 766, 4, CREAM);
drawText("03:00", 756, 222, 5, MUSTARD);

// ============================== PNG encode ==============================
const raw = Buffer.alloc(S * (1 + S * 3));
for (let y = 0; y < S; y++) {
  raw[y * (1 + S * 3)] = 0; // filter: none
  for (let x = 0; x < S; x++) {
    // 2x2 box downsample
    let r = 0, g = 0, b = 0;
    for (let dy = 0; dy < SS; dy++) for (let dx = 0; dx < SS; dx++) {
      const i = ((y * SS + dy) * W + x * SS + dx) * 3;
      r += px[i]; g += px[i + 1]; b += px[i + 2];
    }
    const o = y * (1 + S * 3) + 1 + x * 3;
    raw[o] = r / (SS * SS); raw[o + 1] = g / (SS * SS); raw[o + 2] = b / (SS * SS);
  }
}
const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(S, 0); ihdr.writeUInt32BE(S, 4);
ihdr[8] = 8; ihdr[9] = 2; // 8-bit RGB
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk("IHDR", ihdr),
  chunk("IDAT", deflateSync(raw, { level: 9 })),
  chunk("IEND", Buffer.alloc(0)),
]);

const out = process.argv[2] || process.env.OUTPUT || "/output/entry.png";
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, png);
console.log(`wrote ${out} ${png.length} bytes ${S}x${S}`);
