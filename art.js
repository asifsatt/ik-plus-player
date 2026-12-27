// Arcade mode's fighters: each pose is read from the game's own memory and
// repainted at several times the size, with rounded shading, folds and outlines.
"use strict";
const Art = (() => {
  const RIGHT = 0x48220, LEFT = 0x57820, CELL = 80, TOP = 16, PAD = 3;  // the game's two pose tables; a pose is up to 80 x 80, from line 16
  // The game's colour numbers: 1 skin, 2 suit, 3 suit in shade, 4 hair, 5 skin in shade, 6 belt, 7 white
  const PART = [0, 1, 2, 2, 3, 1, 4, 5], SHADE = [0, 0, 0, 1, 0, 1, 0, 0];

  function decode(peek, pose, left) {
    const word = (a) => peek(a) << 8 | peek(a + 1), T = left ? LEFT : RIGHT;
    let a = T + 4 * pose; const off = word(a) << 16 | word(a + 2);
    if (!off || off > 0x40000) return null;
    const px = new Uint8Array(CELL * CELL);
    let any = 0;
    a = RIGHT + off;                                           // both tables count from the first
    for (let piece = 0; piece < 40; ++piece) {
      let at = word(a), rows = word(a + 2) & 0x7f; a += 4;
      if (!word(a - 2)) break;
      if (at > 0x7fff) at -= 0x10000;
      let y = Math.floor(at / 160), x = at - y * 160;
      if (x >= 120) { x -= 160; ++y; }
      for (let r = 0; r < rows; ++r, a += 6) {
        const p = word(a), q = word(a + 2), s = word(a + 4);
        for (let b = 0; b < 16; ++b) {
          const c = (p >> 15 - b & 1) | (q >> 15 - b & 1) << 1 | (s >> 15 - b & 1) << 2, X = x * 8 + b, Y = y + r - TOP;
          if (c && X >= 0 && X < CELL && Y >= 0 && Y < CELL) { px[Y * CELL + X] = c; ++any; }
        }
      }
    }
    return any ? px : null;
  }

  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  // Six tones of a colour: shadows go towards violet, lights towards warm white.
  const ramp = (h) => { const c = rgb(h); return [mix(c, [28, 8, 44], 0.78), mix(c, [40, 14, 62], 0.56), mix(c, [58, 26, 74], 0.3), c, mix(c, [255, 240, 200], 0.32), mix(c, [255, 252, 236], 0.66)].map((v) => v.map(Math.round)); };
  const looks = new Map();
  const look = (l) => { if (!looks.has(l)) looks.set(l, [null, l.skin, l.suit, l.hair, l.belt, l.band].map((h) => h && ramp(h))); return looks.get(l); };

  function blur(from, w, h, r) {                              // three box passes: near enough to round
    let a = from, b = new Float32Array(w * h);
    for (let pass = 0; pass < 2; ++pass) {
      for (let y = 0; y < h; ++y) { let s = 0; for (let x = -r; x < w; ++x) { if (x + r < w) s += a[y * w + x + r]; if (x - r - 1 >= 0) s -= a[y * w + x - r - 1]; if (x >= 0) b[y * w + x] = s / (2 * r + 1); } }
      const c = new Float32Array(w * h);
      for (let x = 0; x < w; ++x) { let s = 0; for (let y = -r; y < h; ++y) { if (y + r < h) s += b[(y + r) * w + x]; if (y - r - 1 >= 0) s -= b[(y - r - 1) * w + x]; if (y >= 0) c[y * w + x] = s / (2 * r + 1); } }
      a = c;
    }
    return a;
  }

  const DOTS = new Float32Array(65536); for (let q = 0; q < 256; ++q) for (let p = 0; p < 256; ++p) { const s = Math.sin(p * 127.1 + q * 311.7) * 43758.5453; DOTS[q * 256 + p] = s - Math.floor(s); }
  const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), p = i & 255, q = (i + 1) & 255, r = (j & 255) << 8, s = (j + 1 & 255) << 8; return (DOTS[r + p] * (1 - a) + DOTS[r + q] * a) * (1 - b) + (DOTS[s + p] * (1 - a) + DOTS[s + q] * a) * b; };
  function masked(part, a, b) { const m = new Float32Array(part.length); for (let o = 0; o < part.length; ++o) { const v = part[o]; if (a ? v === a || v === b : v) m[o] = 1; } return m; }

  // A picture of the pose, K dots to each of the game's pixels.
  function bake(px, colours, K) {
    const box = measure(px), w = (box.hi - box.lo + 1 + 2 * PAD) * K, h = (box.low - box.high + 1 + 2 * PAD) * K, ramps = look(colours);
    const at = (x, y) => x < 0 || y < 0 || x >= CELL || y >= CELL ? 0 : px[y * CELL + x];
    const part = new Uint8Array(w * h), dark = new Float32Array(w * h), sum = new Float32Array(6), R = 0.62;
    // How much each of the 9 game pixels around counts, for the K x K dots of a pixel.
    const G = new Float32Array(K * K * 9);
    for (let v = 0, k = 0; v < K; ++v) for (let u = 0; u < K; ++u) for (let q = -1; q <= 1; ++q) for (let p = -1; p <= 1; ++p) G[k++] = Math.exp(-((p - (u + 0.5) / K + 0.5) ** 2 + (q - (v + 0.5) / K + 0.5) ** 2) / (2 * R * R));
    const near = new Uint8Array(9);
    for (let gy = 0; gy < h / K; ++gy) for (let gx = 0; gx < w / K; ++gx) {
      const i = gx - PAD + box.lo, j = gy - PAD + box.high; let any = 0;
      for (let q = -1, k = 0; q <= 1; ++q) for (let p = -1; p <= 1; ++p) any |= near[k++] = at(i + p, j + q);
      if (!any) continue;
      for (let v = 0; v < K; ++v) for (let u = 0; u < K; ++u) {
        sum.fill(0); let d = 0, all = 0; const from = (v * K + u) * 9, o = (gy * K + v) * w + gx * K + u;
        for (let k = 0; k < 9; ++k) { const c = near[k], g = G[from + k]; sum[PART[c]] += g; if (c) { all += g; if (SHADE[c]) d += g; } }
        let best = 0; for (let c = 1; c < 6; ++c) if (sum[c] > sum[best] || !best && sum[c] * 1.1 > sum[0]) best = c;
        if (!best && all > sum[0]) { best = 1; for (let c = 2; c < 6; ++c) if (sum[c] > sum[best]) best = c; }
        part[o] = best; dark[o] = all ? d / all : 0;
      }
    }
    // Height: rounder where a limb or the body is thicker.
    const height = new Float32Array(w * h);
    for (const group of [[1], [2, 4], [3, 5]]) {
      const m = masked(part, group[0], group[1]), a = blur(m, w, h, Math.round(K * 0.7)), b = blur(m, w, h, Math.round(K * 2));
      for (let o = 0; o < w * h; ++o) if (m[o]) height[o] = Math.sqrt(Math.max(0, a[o] - 0.3)) * 1.3 + Math.sqrt(b[o]) * 2.6;
    }
    const whole = blur(masked(part), w, h, Math.round(K * 3));
    for (let o = 0; o < w * h; ++o) height[o] += whole[o] * 3 - dark[o] * 0.5;
    const belt = [], out = new Uint8ClampedArray(w * h * 4), soft = blur(height, w, h, Math.max(1, K >> 2));
    const set = (o, c) => { out[o * 4] = c[0]; out[o * 4 + 1] = c[1]; out[o * 4 + 2] = c[2]; out[o * 4 + 3] = 255; };
    for (let y = 1; y < h - 1; ++y) for (let x = 1; x < w - 1; ++x) {
      const o = y * w + x, p = part[o];
      if (!p) {
        let near = 0;
        for (let q = -1; q <= 1; ++q) for (let r = -1; r <= 1; ++r) near = near || part[o + q * w + r];
        if (near) set(o, [26, 10, 30]);
        continue;
      }
      let hx = (soft[o + 1] - soft[o - 1]) * K * 0.5, hy = (soft[o + w] - soft[o - w]) * K * 0.5;
      if (p === 2) {                                          // folds in the suit
        const f = noise((x + y * 0.55) / K / 2.1 + 7, (y - x * 0.35) / K / 5.5), g = noise((x + 1 + y * 0.55) / K / 2.1 + 7, (y - (x + 1) * 0.35) / K / 5.5);
        hx += (g - f) * K * 1.5;
      }
      const len = Math.hypot(hx, hy, 1.15);
      let t = (hx * 0.5 + hy * 0.72 + 0.62) / len;            // lit from above, a little from the left
      t = 2.9 * t + 1.45 - dark[o] * 1.15 + ((x ^ y) & 1 ? 0.13 : -0.13);
      if (p === 3) t -= 0.5; if (p === 5) t += 0.7; if (p === 1) t += 0.15;
      // A dark line where one part lies over another.
      for (const q of [o + 1, o + w]) if (part[q] && part[q] !== p && !(p === 5 || part[q] === 5)) { t = Math.min(t - 1.6, 1.3); break; }
      const tone = Math.max(0, Math.min(5, Math.round(t))); if (p === 4) belt.push(o, tone);
      set(o, ramps[p][tone]);
    }
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    c.getContext("2d").putImageData(new ImageData(out, w, h), 0, 0);
    return { image: c, px32: new Uint32Array(out.buffer), x: box.lo - PAD, y: box.high - PAD, box, K, belt, tied: colours.belt };
  }
  // The same picture with a belt of another colour.
  function tie(pic, colour) {
    const r = ramp(colour), px = pic.px32, b = pic.belt; pic.tied = colour;
    for (let i = 0; i < b.length; i += 2) { const c = r[b[i + 1]]; px[b[i]] = (255 << 24 | c[2] << 16 | c[1] << 8 | c[0]) >>> 0; }
    pic.image.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(px.buffer), pic.image.width, pic.image.height), 0, 0);
  }

  // Where a pose is: its middle, lowest line, and the back of its head (for the headband's ends).
  function measure(px) {
    let sx = 0, n = 0, low = 0, lo = CELL, hi = 0, high = CELL, hx = 0, hy = 0, hn = 0;
    for (let y = 0, o = 0; y < CELL; ++y) for (let x = 0; x < CELL; ++x, ++o) if (px[o]) {
      sx += x; ++n; low = y; if (x < lo) lo = x; if (x > hi) hi = x; if (y < high) high = y;
      if (px[o] === 4) { hx += x; hy += y; ++hn; }
    }
    return { mid: sx / n, low, lo, hi, high, head: hn ? [hx / hn, hy / hn] : null };
  }
  return { decode, bake, tie, measure, CELL, TOP, PAD, mix, rgb, noise };
})();
