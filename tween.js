// In-between poses. IK+ changes a fighter's pose 10 times a second; this works
// out where each part of one pose goes in the next, and draws any moment of the way.
"use strict";
const Tween = (() => {
  const N = Art.CELL, KIND = [0, 1, 2, 2, 3, 1, 4, 3];         // skin, suit, hair and headband, belt
  const middle = (px) => { let x = 0, y = 0, n = 0; for (let o = 0; o < N * N; ++o) if (px[o]) { x += o % N; y += o / N | 0; ++n; } return [x / n, y / n]; };
  function dots(px, most) {                                    // an even sample of the pose
    let n = 0; for (let o = 0; o < N * N; ++o) if (px[o]) ++n;
    const every = Math.max(1, n / most), out = []; let k = every / 2;
    for (let o = 0; o < N * N; ++o) if (px[o] && (k += 1) >= every) { k -= every; out.push(o % N, o / N | 0, KIND[px[o]]); }
    return out;
  }
  // The turn that lays pose a best over b; 0 unless turning is clearly better.
  function turn(a, ca, b, cb) {
    const p = dots(a, 260);
    const miss = (w) => { const c = Math.cos(w), s = Math.sin(w); let n = 0; for (let i = 0; i < p.length; i += 3) { const x = p[i] - ca[0], y = p[i + 1] - ca[1], X = Math.round(c * x - s * y + cb[0]), Y = Math.round(s * x + c * y + cb[1]), v = X >= 0 && Y >= 0 && X < N && Y < N ? b[Y * N + X] : 0; n += !v ? 1.4 : KIND[v] !== p[i + 2] ? 1 : 0; } return n / (p.length / 3); };
    const still = miss(0); let best = still, at = 0;
    if (still < 0.45) return 0;
    for (let d = -150; d <= 150; d += 10) { const w = d * Math.PI / 180, m = miss(w) + Math.abs(d) * 0.0009; if (m < best) { best = m; at = w; } }
    return best < still * 0.74 ? at : 0;
  }
  // Each dot of a is sent to a place in b so that all of b is covered, by the shortest ways, skin to skin and suit to suit.
  function match(a, b) {
    const ca = middle(a), cb = middle(b), w = turn(a, ca, b, cb), c = Math.cos(w), s = Math.sin(w), p = dots(a, 230), q = dots(b, 230), n = p.length / 3, m = q.length / 3;
    const X = new Float32Array(n), Y = new Float32Array(n), K = new Float32Array(n * m), u = new Float32Array(n).fill(1), v = new Float32Array(m).fill(1);
    for (let i = 0; i < n; ++i) {
      const x = p[i * 3] - ca[0], y = p[i * 3 + 1] - ca[1]; X[i] = c * x - s * y; Y[i] = s * x + c * y;
      for (let j = 0; j < m; ++j) { const dx = X[i] - q[j * 3] + cb[0], dy = Y[i] - q[j * 3 + 1] + cb[1]; K[i * m + j] = Math.exp(-(dx * dx + dy * dy + (p[i * 3 + 2] === q[j * 3 + 2] ? 0 : 130)) / 26) + 1e-12; }
    }
    for (let r = 0; r < 26; ++r) {
      for (let i = 0; i < n; ++i) { let t = 0; for (let j = 0, o = i * m; j < m; ++j) t += K[o + j] * v[j]; u[i] = 1 / n / t; }
      const t = new Float32Array(m); for (let i = 0; i < n; ++i) { const k = u[i]; for (let j = 0, o = i * m; j < m; ++j) t[j] += K[o + j] * k; }
      for (let j = 0; j < m; ++j) v[j] = 1 / m / t[j];
    }
    // From a on, and from b back: the first half of the way is drawn with one, the second with the other.
    const U = new Float32Array(m), V = new Float32Array(m), tx = new Float32Array(n), ty = new Float32Array(n), bx = new Float32Array(m), by = new Float32Array(m), bt = new Float32Array(m);
    for (let j = 0; j < m; ++j) { U[j] = q[j * 3] - cb[0]; V[j] = q[j * 3 + 1] - cb[1]; }
    for (let i = 0; i < n; ++i) { let t = 0, x = 0, y = 0; for (let j = 0, o = i * m; j < m; ++j) { const k = K[o + j] * v[j], l = K[o + j] * u[i]; t += k; x += k * U[j]; y += k * V[j]; bt[j] += l; bx[j] += l * X[i]; by[j] += l * Y[i]; } tx[i] = x / t - X[i]; ty[i] = y / t - Y[i]; }
    for (let j = 0; j < m; ++j) { bx[j] = bx[j] / bt[j] - U[j]; by[j] = by[j] / bt[j] - V[j]; }
    // Neighbours of the same kind move together.
    const settle = (n, X, Y, ex, ey, kind, c, s) => {
      const e = new Float32Array(n * 2), at = new Float32Array(n * 2);
      for (let i = 0; i < n; ++i) {
        let t = 0, x = 0, y = 0;
        for (let j = 0; j < n; ++j) { const d = (X[i] - X[j]) ** 2 + (Y[i] - Y[j]) ** 2; if (d > 60) continue; const k = Math.exp(-d / 14) * (kind[i * 3 + 2] === kind[j * 3 + 2] ? 1 : 0.15); t += k; x += k * ex[j]; y += k * ey[j]; }
        x /= t; y /= t; e[i * 2] = c * x + s * y; e[i * 2 + 1] = -s * x + c * y;
        at[i * 2] = c * X[i] + s * Y[i]; at[i * 2 + 1] = -s * X[i] + c * Y[i];
      }
      return { at, e, n };
    };
    return { ca, cb, w, on: { ...settle(n, X, Y, tx, ty, p, c, s), w, c0: ca }, back: { ...settle(m, U, V, bx, by, q, 1, 0), w: -w, c0: cb } };
  }
  const G = 3, MAX = 60, wide = new Float32Array(MAX * MAX * 3);
  const canvases = [], sheet = (i) => { if (!canvases[i]) { const c = document.createElement("canvas"); canvases[i] = { c, g: c.getContext("2d"), image: null }; } return canvases[i]; };
  // The pose at moment t (0 to 1) between pictures A and B, about their moving middle, on a canvas kept for `slot`.
  function draw(slot, A, B, both, t) {
    const late = t > 0.5, m = late ? both.back : both.on, P = late ? B : A; if (late) t = 1 - t;
    const K = A.K, R = 46, S = 2 * R, size = S * K, cells = Math.ceil(S / G) + 1, z = sheet(slot);
    if (!z.image) { z.c.width = z.c.height = size; z.image = z.g.createImageData(size, size); z.px = new Uint32Array(z.image.data.buffer); }
    const ct = Math.cos(t * m.w), st = Math.sin(t * m.w);
    wide.fill(0, 0, cells * cells * 3);
    for (let i = 0; i < m.n; ++i) {
      const ex = m.e[i * 2], ey = m.e[i * 2 + 1], ax = m.at[i * 2] + t * ex, ay = m.at[i * 2 + 1] + t * ey, x = (ct * ax - st * ay + R) / G, y = (st * ax + ct * ay + R) / G, X = Math.round(x), Y = Math.round(y);
      for (let q = Math.max(0, Y - 3); q <= Math.min(cells - 1, Y + 3); ++q) for (let p = Math.max(0, X - 3); p <= Math.min(cells - 1, X + 3); ++p) { const k = Math.exp(-((p - x) ** 2 + (q - y) ** 2) * 1.5) + 1e-6, o = (q * cells + p) * 3; wide[o] += k; wide[o + 1] += k * ex; wide[o + 2] += k * ey; }
    }
    for (let o = 0; o < cells * cells * 3; o += 3) if (wide[o]) { wide[o + 1] /= wide[o]; wide[o + 2] /= wide[o]; }
    const out = z.px; out.fill(0);
    const src = P.px32, pw = P.image.width, ph = P.image.height, c0 = m.c0;
    // One picture at a time, never two over each other: at the middle both have been bent to the same shape.
    const cw = Math.cos(-t * m.w), sw = Math.sin(-t * m.w);
    for (let y = 0; y < size; ++y) {
      const wy = (y + 0.5) / K - R, gy = (wy + R) / G, j = gy | 0, fy = gy - j;
      for (let x = 0; x < size; ++x) {
        const wx = (x + 0.5) / K - R, gx = (wx + R) / G, i = gx | 0, o = (j * cells + i) * 3, below = o + cells * 3;
        if (!wide[o] && !wide[o + 3] && !wide[below] && !wide[below + 3]) continue;
        const fx = gx - i, a = (1 - fx) * (1 - fy), b = fx * (1 - fy), c = (1 - fx) * fy, d = fx * fy;
        const ex = (wide[o + 1] * a + wide[o + 4] * b + wide[below + 1] * c + wide[below + 4] * d) * t, ey = (wide[o + 2] * a + wide[o + 5] * b + wide[below + 2] * c + wide[below + 5] * d) * t;
        const sx = cw * wx - sw * wy - ex + c0[0] + 0.5 - P.x, sy = sw * wx + cw * wy - ey + c0[1] + 0.5 - P.y;
        const X = Math.floor(sx * K), Y = Math.floor(sy * K);
        if (X >= 0 && Y >= 0 && X < pw && Y < ph) out[y * size + x] = src[Y * pw + X];
      }
    }
    z.g.putImageData(z.image, 0, 0);
    return { canvas: z.c, R };
  }
  return { match, draw };
})();
