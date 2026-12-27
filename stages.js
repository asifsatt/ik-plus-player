// The stages, painted when first needed. Each is layers of 640 x
// 400 dots (2 to one of the game's pixels) and a function for what moves.
"use strict";
const Stages = (() => {
  const W = 640, H = 400, FLOOR = 268;                        // where the floor starts, in dots
  const { rgb, mix, noise } = Art;
  const css = (c) => `rgb(${c.map(Math.round)})`;
  const sheet = (w = W, h = H) => { const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d"); return [c, g]; };
  const rand = (seed) => () => { seed = seed * 16807 % 2147483647; return seed / 2147483647; };

  // Bands of colour with a chequered edge, as on 16-bit machines.
  function sky(g, stops, y0, y1, bands = 26) {
    const list = stops.map(rgb), at = (t) => { const p = Math.min(0.9999, Math.max(0, t)) * (list.length - 1), i = Math.floor(p); return css(mix(list[i], list[i + 1], p - i)); };
    const h = (y1 - y0) / bands;
    for (let b = 0; b < bands; ++b) { g.fillStyle = at((b + 0.5) / bands); g.fillRect(0, Math.floor(y0 + b * h), W, Math.ceil(h) + 1); }
    for (let b = 1; b < bands; ++b) { const y = Math.floor(y0 + b * h); g.fillStyle = at((b + 0.5) / bands); for (let x = 0; x < W; x += 4) { g.fillRect(x, y - 2, 2, 2); g.fillRect(x + 2, y - 4, 2, 2); } }
  }
  function ridge(g, colour, light, base, tall, rough, seed) {
    for (let x = 0; x < W; x += 2) {
      const y = base - tall * (0.35 * noise(x / 150 + seed, 1) + 0.4 * noise(x / 64 + seed, 4) + 0.25 * noise(x / 19, seed) * rough);
      const next = base - tall * (0.35 * noise((x + 8) / 150 + seed, 1) + 0.4 * noise((x + 8) / 64 + seed, 4) + 0.25 * noise((x + 8) / 19, seed) * rough);
      g.fillStyle = colour; g.fillRect(x, y, 2, base - y);
      if (next > y) { g.fillStyle = light; for (let q = 0; q < Math.min(46, (next - y) * 9); q += 2) if (noise(x / 9, (y + q) / 9 + seed) > 0.42) g.fillRect(x, y + q, 2, 2); }
    }
  }
  function cloud(g, x, y, s, colours, seed) {
    const r = rand(seed), puffs = Array.from({ length: 13 }, (_, i) => [x + (i - 6) * s * 0.42 + r() * s * 0.3, y - Math.cos((i - 6) / 6.6 * 1.5) * s * 0.42 * (0.6 + r() * 0.7), s * (0.24 + r() * 0.2)]);
    colours.forEach((c, k) => { g.fillStyle = c; for (const [a, b, q] of puffs) for (let dy = -q; dy < q * 0.55; dy += 2) { const half = Math.sqrt(q * q - dy * dy) - k * 3; if (half > 0) g.fillRect(Math.round((a - half - k * 2) / 2) * 2, Math.round((b + dy - k * 4) / 2) * 2, Math.round(half) * 2, 2); } });
  }
  // The floor, in perspective, towards a point above its far edge.
  function floor(g, colours, joint, shine, kind) {
    const [a, b] = colours.map(rgb);
    for (let y = FLOOR; y < H; y += 2) {
      const t = (y - FLOOR) / (H - FLOOR), depth = 1 / (0.2 + t * 0.8), row = Math.floor(depth * (kind === "tiles" ? 3.4 : 1.6)), edge = Math.floor(1 / (0.2 + (t + 0.016) * 0.8) * (kind === "tiles" ? 3.4 : 1.6)) !== row;
      for (let x = 0; x < W; x += 2) {
        const u = (x - W / 2) * depth / (kind === "tiles" ? 82 : 46) + (kind === "tiles" ? (row & 1) * 0.5 : 0) + 100, col = Math.floor(u), f = u - col, wide = 0.016 * depth;
        const grain = kind === "tiles" ? noise(x / 5, y / 3) * 0.5 : noise(u * 5, depth * 7 + col * 9) * 0.65;
        let c = mix(a, b, Math.min(1, grain + 0.35 * noise(col * 3.7, row * 5.1)));
        c = mix(c, [0, 0, 10], 0.42 * (1 - t) ** 2);
        if (f < wide * 1.6) c = rgb(joint); else if (f < wide * 3.4) c = mix(c, rgb(shine), 0.4);
        if (kind !== "boards" && edge) c = rgb(joint);
        g.fillStyle = css(c); g.fillRect(x, y, 2, 2);
      }
    }
    g.fillStyle = joint; g.fillRect(0, FLOOR, W, 3);
  }
  const block = (g, x, y, w, h, c, lit, dark) => { g.fillStyle = c; g.fillRect(x, y, w, h); g.fillStyle = lit; g.fillRect(x, y, w, 2); g.fillRect(x, y, 2, h); g.fillStyle = dark; g.fillRect(x, y + h - 3, w, 3); g.fillRect(x + w - 4, y, 4, h); };
  function roof(g, x, y, half, tall, c, lit, dark) {        // a tiled roof with turned-up ends
    for (let q = 0; q < tall; q += 2) {
      const t = q / tall, w = half * (0.42 + 0.58 * t ** 1.7);
      g.fillStyle = c; g.fillRect(x - w, y + q, w * 2, 2);
      for (let k = -9; k <= 9; ++k) { g.fillStyle = k < 0 ? lit : dark; g.fillRect(x + k / 9.4 * w, y + q, 2, 2); }
    }
    g.fillStyle = dark; g.fillRect(x - half - 6, y + tall, half * 2 + 12, 5);
    for (const s of [-1, 1]) for (let q = 0; q < 16; q += 2) { g.fillStyle = q < 6 ? lit : c; g.fillRect(x + s * (half + 4 + q * 0.7) - 4, y + tall - q * 0.75, 8, 5); }
    g.fillStyle = lit; g.fillRect(x - half * 0.44, y - 5, half * 0.88, 5);
  }
  function lantern(g, x, y, s, glow) {
    g.fillStyle = "#1c1018"; g.fillRect(x - 1, y - s * 1.5, 2, s);
    for (let q = -s; q <= s; q += 2) { const w = Math.sqrt(s * s - q * q * 0.72) * 0.9; g.fillStyle = "#c8281c"; g.fillRect(x - w, y + q, w * 2, 2); g.fillStyle = "#ff7a30"; g.fillRect(x - w * 0.6, y + q, w * 1.1, 2); g.fillStyle = "#ffd878"; g.fillRect(x - w * 0.3, y + q, w * 0.5, 2); if (q % 6 === 0) { g.fillStyle = "#8c1410"; g.fillRect(x - w, y + q, w * 2, 1); } }
    g.fillStyle = "#1c1018"; g.fillRect(x - s * 0.5, y - s - 3, s, 4); g.fillRect(x - s * 0.5, y + s, s, 4);
    if (glow) { const k = g.createRadialGradient(x, y, s * 0.4, x, y, s * 4); k.addColorStop(0, "#ff902844"); k.addColorStop(1, "#ff902800"); g.fillStyle = k; g.fillRect(x - s * 4, y - s * 4, s * 8, s * 8); }
  }

  const list = {
    harbour() {
      const [far, g] = sheet(), [mid, m] = sheet(), [near, f] = sheet();
      sky(g, ["#2c1450", "#7a1f58", "#d8403c", "#f88438", "#ffd070"], 0, 206);
      g.fillStyle = "#fff0b0"; for (let y = -46; y < 46; y += 2) { const w = Math.sqrt(46 * 46 - y * y); g.fillStyle = y < -10 ? "#fff4c0" : y < 16 ? "#ffe078" : "#ffc048"; g.fillRect(320 - w, 166 + y, w * 2, 2); }
      [[90, 84, 74, 3], [250, 50, 54, 8], [452, 98, 82, 5], [600, 58, 62, 11]].forEach(([x, y, s, n]) => cloud(g, x, y, s, ["#8c2858", "#d04c50", "#ff9458"], n));
      ridge(g, "#6a2450", "#b04050", 208, 66, 1, 3); ridge(g, "#3c1840", "#7a2c48", 208, 34, 1, 21);
      for (let y = 206; y < FLOOR; y += 2) { const t = (y - 206) / 62; g.fillStyle = css(mix(rgb("#e86848"), rgb("#2c2058"), t)); g.fillRect(0, y, W, 2); }
      // Torii gate out in the water, and piles of the pier.
      const red = ["#b82c20", "#f06838", "#5c1420"];
      block(m, 236, 104, 15, 164, ...red); block(m, 389, 104, 15, 164, ...red); block(m, 218, 122, 204, 11, ...red);
      for (let q = 0; q < 18; q += 2) { m.fillStyle = q < 6 ? "#38202c" : q < 9 ? "#f06838" : "#a02820"; for (let x = 188; x < 452; x += 2) m.fillRect(x, 84 + q - ((x - 320) / 132) ** 2 * 12, 2, 2); }
      block(m, 310, 101, 20, 22, "#38202c", "#e0a040", "#180c18");
      for (const x of [20, 128, 512, 620]) { block(m, x - 7, 196, 14, 72, "#4c2c28", "#8c5438", "#241418"); m.fillStyle = "#c8a070"; m.fillRect(x - 9, 212, 18, 5); m.fillRect(x - 9, 219, 18, 4); }
      m.fillStyle = "#241418"; for (const [a, b] of [[20, 128], [512, 620]]) for (let x = a; x < b; x += 2) m.fillRect(x, 214 + Math.sin((x - a) / (b - a) * Math.PI) * 18, 2, 3);
      floor(f, ["#7c4830", "#b87848"], "#2c1420", "#e8a868", "boards");
      return { far, mid, near, tint: "#ff904018", moving(g, t) {
        for (let y = 210; y < FLOOR; y += 4) for (let k = 0; k < 9; ++k) { const n = noise(k * 7.3 + t * 0.9, y), sun = k < 4, x = sun ? 320 + (n - 0.5) * (60 + (y - 206) * 1.6) : (noise(k * 3.1, y * 1.7) * 700 + t * 9) % 660 - 20; g.fillStyle = sun ? n > 0.5 ? "#ffe890" : "#ffa850" : "#f07858"; g.fillRect(Math.round(x / 2) * 2, y, sun ? 14 + n * 20 : 12, 2); }
        for (let k = 0; k < 3; ++k) { const x = (t * 14 + k * 230) % 760 - 40, y = 70 + k * 26 + Math.sin(t + k) * 6, w = Math.sin(t * 7 + k * 2) * 6; g.fillStyle = "#3c1838"; g.fillRect(x, y, 6, 2); g.fillRect(x - 8, y - w, 8, 2); g.fillRect(x + 6, y - w, 8, 2); }
      } };
    },
    temple() {
      const [far, g] = sheet(), [mid, m] = sheet(), [near, f] = sheet(), r = rand(77);
      sky(g, ["#050a24", "#0c1c4c", "#20407c", "#4878a8"], 0, 260);
      for (let k = 0; k < 90; ++k) { g.fillStyle = r() > 0.6 ? "#fff" : "#88a8e0"; g.fillRect(Math.floor(r() * 320) * 2, Math.floor(r() * 80) * 2, 2, 2); }
      for (let y = -38; y < 38; y += 2) { const w = Math.sqrt(38 * 38 - y * y); g.fillStyle = "#f4f4dc"; g.fillRect(496 - w, 70 + y, w * 2, 2); }
      g.fillStyle = "#d0d4c4"; for (const [x, y, s] of [[484, 58, 9], [508, 78, 12], [490, 88, 6], [512, 54, 5]]) for (let q = -s; q < s; q += 2) { const w = Math.sqrt(s * s - q * q); g.fillRect(x - w, y + q, w * 2, 2); }
      [[120, 78, 70, 4], [400, 118, 82, 9], [590, 126, 66, 13]].forEach(([x, y, s, n]) => cloud(g, x, y, s, ["#1c3468", "#30548c", "#5c84b4"], n));
      ridge(g, "#182c5c", "#385c94", 268, 128, 1, 9); ridge(g, "#101c40", "#203868", 268, 76, 1, 31);
      // A pagoda of three floors with lit windows, and pines.
      const px = 214, tiles = ["#2c4468", "#5c88b0", "#141c38"];
      [[92, 214, 54], [76, 158, 50], [60, 106, 46]].forEach(([half, y, tall]) => {
        block(m, px - half * 0.72, y, half * 1.44, tall, "#7c2424", "#c04830", "#3c1020");
        for (let k = -2; k <= 2; ++k) { m.fillStyle = "#ffb840"; m.fillRect(px + k * half * 0.27 - 7, y + 16, 14, tall - 26); m.fillStyle = "#fff0a0"; m.fillRect(px + k * half * 0.27 - 4, y + 19, 8, 9); m.fillStyle = "#5c1818"; m.fillRect(px + k * half * 0.27 - 1, y + 16, 2, tall - 26); m.fillRect(px + k * half * 0.27 - 7, y + 27, 14, 2); }
        roof(m, px, y - 24, half + 10, 26, ...tiles);
      });
      m.fillStyle = "#d8a040"; m.fillRect(px - 2, 46, 4, 32); for (let q = 0; q < 4; ++q) m.fillRect(px - 7, 52 + q * 6, 14, 2);
      for (const [x, s] of [[24, 1.2], [96, 0.8], [352, 0.9], [440, 1.25], [540, 0.95], [622, 1.3]]) for (let k = 0; k < 6; ++k) for (let q = 0; q < 26 * s; q += 2) { const w = (q * 0.8 + k * 4) * s, y = 268 - 168 * s + k * 22 * s + q; m.fillStyle = "#0c2030"; m.fillRect(x - w, y, w * 2, 2); m.fillStyle = "#1c4850"; if (q % 6 < 4) m.fillRect(x - w, y, w * 0.7, 2); }
      block(m, 0, 238, 128, 30, "#38446c", "#7088b0", "#1c2444"); block(m, 300, 238, 340, 30, "#38446c", "#7088b0", "#1c2444");
      floor(f, ["#38486c", "#6880a4"], "#141c34", "#a0bcd8", "tiles");
      return { far, mid, near, tint: "#2040a020", moving(g, t, layer) {
        if (layer !== "mid") return;
        for (const [x, k] of [[60, 0], [340, 1], [420, 2], [500, 3], [580, 4]]) lantern(g, x + Math.sin(t * 1.3 + k) * 3, 192 + (k & 1) * 6, 12, true);
        g.fillStyle = "#1c1018"; g.fillRect(320, 166, 280, 2);
      } };
    },
    dojo() {
      const [far, g] = sheet(), [mid, m] = sheet(), [near, f] = sheet();
      sky(g, ["#60b0e8", "#a0d8f0", "#e8f4e0"], 0, 230); ridge(g, "#6898b8", "#e8f0f8", 240, 128, 0.7, 14); ridge(g, "#4c8060", "#7cb070", 268, 70, 1, 5);
      const wood = ["#784828", "#b87c48", "#40241c"];
      m.fillStyle = "#5c3420"; m.fillRect(0, 0, W, 60); for (let x = 0; x < W; x += 40) block(m, x, 0, 14, 52, ...wood); block(m, 0, 50, W, 16, ...wood);
      // Paper screens, with a wide opening on the garden.
      const paper = (x, w) => { m.fillStyle = "#f0e4c4"; m.fillRect(x, 66, w, 170); m.fillStyle = "#fff8e0"; m.fillRect(x + 4, 70, w - 30, 70); for (let q = 0; q <= w; q += w / 4) { m.fillStyle = "#6c4028"; m.fillRect(x + q - 1, 66, 3, 170); } for (let q = 66; q < 236; q += 28) { m.fillStyle = "#6c4028"; m.fillRect(x, q, w, 3); } };
      paper(8, 100); paper(122, 92); paper(426, 92); paper(532, 100);
      for (const x of [0, 108, 212, 414, 518, 626]) block(m, x, 60, 14, 208, ...wood);
      block(m, 0, 234, 226, 34, ...wood); block(m, 414, 234, 226, 34, ...wood);
      // A sign over the opening and long banners.
      block(m, 262, 62, 116, 36, "#301c18", "#e0b050", "#180c0c"); m.fillStyle = "#f0c860"; for (const [x, r] of [[284, 5], [320, 11], [356, 5]]) for (let y = -r; y < r; y += 2) { const w = Math.sqrt(r * r - y * y); m.fillRect(x - w, 80 + y, w * 2, 2); }
      for (const [x, c, l, d] of [[150, "#b82828", "#e85838", "#681420"], [468, "#2848a0", "#5080d8", "#142058"]]) { block(m, x, 74, 34, 146, c, l, d); m.fillStyle = "#fff0d0"; for (let y = -12; y < 12; y += 2) { const w = Math.sqrt(144 - y * y); m.fillRect(x + 17 - w, 104 + y, w * 2, 2); } for (let k = 0; k < 3; ++k) { m.fillRect(x + 6, 132 + k * 22, 22, 4); m.fillRect(x + 6, 140 + k * 22, 22, 4); } }
      floor(f, ["#a86c38", "#d8a058"], "#5c3020", "#ffe0a0", "boards");
      return { far, mid, near, tint: "#fff0c010", moving(g, t, layer) {
        if (layer !== "far") return;
        for (let k = 0; k < 16; ++k) { const y = (t * (16 + k % 5 * 4) + k * 41) % 280, x = 216 + (k * 53 + Math.sin(t * 1.4 + k) * 18 + t * 8) % 210; g.fillStyle = k & 1 ? "#ffc0d8" : "#ff90b8"; g.fillRect(Math.round(x / 2) * 2, Math.round(y / 2) * 2, 4, 2); }
      } };
    },
    market() {                                                 // a festival street at night
      const [far, g] = sheet(), [mid, m] = sheet(), [near, f] = sheet(), r = rand(41);
      sky(g, ["#140c38", "#3c1c60", "#8c3468", "#e87850"], 0, 250); for (let k = 0; k < 60; ++k) { g.fillStyle = "#e8d0f0"; g.fillRect(Math.floor(r() * 320) * 2, Math.floor(r() * 60) * 2, 2, 2); }
      ridge(g, "#48204c", "#743458", 268, 96, 0.8, 17);
      for (let k = 0; k < 9; ++k) { const x = k * 76 - 20, h = 60 + r() * 60; block(g, x, 268 - h, 70, h, "#582848", "#84405c", "#381830"); for (let y = 268 - h + 14; y < 250; y += 22) for (const q of [14, 42]) { g.fillStyle = r() > 0.4 ? "#ffc858" : "#38183c"; g.fillRect(x + q, y, 10, 12); } }
      [["#d88048", "#f0a868", "#8c4030"], ["#3c8c88", "#68b8a8", "#1c4c58"], ["#c84c50", "#f08070", "#742838"], ["#e0b050", "#f8d888", "#906830"]].forEach((c, k) => { const x = [-20, 112, 400, 536][k], w = 124, y = [58, 92, 84, 50][k];
        block(m, x, y, w, 268 - y, ...c); m.fillStyle = c[2]; m.fillRect(x - 4, y - 6, w + 8, 8);
        for (let a = 0; a < 2; ++a) for (let b = 0; b < 2; ++b) { const X = x + 20 + a * 52, Y = y + 20 + b * 56; if (Y > 178) continue; block(m, X, Y, 30, 38, (a + b + k) & 1 ? "#ffd068" : "#3c2440", "#fff0b0", "#6c3028"); m.fillStyle = "#4c7c50"; m.fillRect(X - 10, Y - 2, 9, 42); m.fillRect(X + 31, Y - 2, 9, 42); m.fillStyle = "#e85870"; for (let q = 0; q < 5; ++q) m.fillRect(X - 2 + q * 7, Y + 38 - (q & 1) * 3, 5, 5); } });
      for (const [x, a, b] of [[4, "#e03c40", "#fff0dc"], [122, "#f0b828", "#fff0dc"], [406, "#3870c8", "#fff0dc"], [534, "#38a058", "#fff0dc"]]) { for (let q = 0; q < 8; ++q) { m.fillStyle = q & 1 ? b : a; m.fillRect(x + q * 13, 190, 13, 16); m.fillRect(x + q * 13 + 1, 206, 11, 4); } block(m, x + 4, 236, 96, 32, "#7c4828", "#b07040", "#482818"); for (let q = 0; q < 9; ++q) { m.fillStyle = ["#f09030", "#e04840", "#70b040"][(q + x) % 3]; m.fillRect(x + 9 + q * 10, 229 - (q & 1) * 2, 8, 8); } }
      floor(f, ["#7c5c64", "#a88084"], "#38202c", "#e0b8a0", "tiles");
      return { far, mid, near, tint: "#ff805014", moving(g, t, layer) { if (layer !== "mid") return; const at = (x, k) => 40 + k * 26 + Math.sin((x % 214) / 214 * Math.PI) * 24 + Math.sin(t + x / 90) * 2; for (let k = 0; k < 2; ++k) for (let x = 6 + k * 12; x < W; x += 24) { const c = ["#ff5848", "#ffd048", "#58d0ff", "#78e868"][(x / 24 + k | 0) % 4], on = Math.sin(t * 3 + x) > -0.6; g.fillStyle = "#180c20"; g.fillRect(x - 10, at(x, k) - 3, 24, 1); g.fillStyle = on ? c : "#583048"; g.fillRect(x, at(x, k), 5, 6); if (on) { g.fillStyle = "#fffbe0"; g.fillRect(x + 1, at(x, k) + 1, 2, 2); } } } };
    },
    neon() {                                                   // a wet city roof between tall signs
      const [far, g] = sheet(), [mid, m] = sheet(), [near, f] = sheet(), r = rand(97);
      sky(g, ["#080818", "#181440", "#40205c", "#a03468"], 0, 268);
      for (let k = 0; k < 15; ++k) { const x = k * 46 - 20, h = 90 + r() * 130; block(g, x, 268 - h, 44, h, "#141430", "#28285c", "#0a0a1c"); for (let y = 268 - h + 8; y < 262; y += 8) for (let q = 5; q < 38; q += 8) if (r() > 0.55) { g.fillStyle = ["#ffd878", "#78d8f0", "#e878c0"][Math.floor(r() * 3)]; g.fillRect(x + q, y, 4, 4); } }
      for (const [x, w, y] of [[-10, 118, 24], [532, 118, 40]]) { block(m, x, y, w, 244, "#201c38", "#403c70", "#100c1c"); for (let q = y + 14; q < 250; q += 20) for (let a = 10; a < w - 14; a += 20) { m.fillStyle = r() > 0.5 ? "#f8c860" : "#342c54"; m.fillRect(x + a, q, 12, 11); } }
      block(m, 108, 206, 424, 8, "#38345c", "#6864a0", "#181428"); for (let x = 112; x < 532; x += 28) block(m, x, 212, 5, 56, "#38345c", "#6864a0", "#181428"); block(m, 0, 252, W, 16, "#2c284c", "#5450a0", "#141024");
      block(m, 160, 150, 60, 60, "#48445c", "#7c78a0", "#242038"); block(m, 440, 170, 44, 40, "#48445c", "#7c78a0", "#242038");
      floor(f, ["#28284c", "#484878"], "#100c20", "#a060d0", "tiles");
      for (let k = 0; k < 90; ++k) { f.fillStyle = ["#ff409040", "#40e0f040", "#ffd06038"][k % 3]; f.fillRect(Math.floor(r() * 320) * 2, FLOOR + 6 + Math.floor(r() * 62) * 2, 10 + r() * 30, 2); }
      const glyph = (g, x, y, c, n) => { g.fillStyle = c; for (let a = 0; a < 5; ++a) for (let b = 0; b < 5; ++b) if (noise(a * 3.3 + n * 9, b * 4.7 + n) > 0.45) g.fillRect(x + a * 5, y + b * 5, 4, 4); };
      return { far, mid, near, tint: "#a040ff16", moving(g, t, layer) {
        if (layer === "mid") for (const [x, y, n, c, k] of [[116, 40, 4, "#ff4890", 0], [504, 62, 4, "#40e8f8", 2], [252, 176, 1, "#ffd848", 4]]) { const on = Math.sin(t * 9 + k) > -0.9 || Math.floor(t * 20) & 1; g.fillStyle = "#120c20"; g.fillRect(x - 5, y - 5, 35, n * 32 + 6); g.fillStyle = on ? c : "#40304c"; g.fillRect(x - 5, y - 5, 35, 2); g.fillRect(x - 5, y + n * 32 - 1, 35, 2); for (let q = 0; q < n; ++q) glyph(g, x, y + q * 32, on ? c : "#40304c", q + k); }
        if (layer === "mid") { g.fillStyle = "#90a0e050"; for (let k = 0; k < 60; ++k) { const y = (t * 520 + k * 97) % 400, x = (k * 137 + y * 0.12) % 640; g.fillRect(x, y, 1, 12); } } } };
    },
    snow() {                                                   // a high camp under the northern lights
      const [far, g] = sheet(), [mid, m] = sheet(), [near, f] = sheet(), r = rand(58);
      sky(g, ["#081434", "#103c5c", "#287c84", "#90d0c0"], 0, 268); for (let k = 0; k < 80; ++k) { g.fillStyle = "#e0f8ff"; g.fillRect(Math.floor(r() * 320) * 2, Math.floor(r() * 70) * 2, 2, 2); }
      ridge(g, "#4c7ca0", "#e8f8ff", 268, 176, 1, 6); ridge(g, "#2c5478", "#a8d0e8", 268, 96, 1, 24);
      const tent = (x, s) => { for (let q = 0; q < 34 * s; q += 2) { const w = (18 + q * 1.5) * s; m.fillStyle = "#e8e0d0"; m.fillRect(x - w, 214 - 34 * s + q, w * 2, 2); m.fillStyle = "#fffaf0"; m.fillRect(x - w, 214 - 34 * s + q, w * 0.6, 2); } const w = 69 * s; block(m, x - w, 214, w * 2, 54, "#e0d8c8", "#fffaf0", "#a89c90"); m.fillStyle = "#c04830"; m.fillRect(x - w, 214, w * 2, 6); m.fillStyle = "#e8b040"; for (let q = 0; q < w * 2 - 6; q += 12) m.fillRect(x - w + q, 224, 7, 4); block(m, x - 13, 226, 26, 42, "#c8582c", "#f09048", "#702818"); };
      tent(108, 0.95); tent(560, 1.1);
      for (const x of [226, 446]) { block(m, x, 128, 6, 140, "#6c4830", "#a07048", "#382418"); }
      block(m, 252, 240, 130, 28, "#5c7890", "#d8ecf8", "#344c64"); m.fillStyle = "#f4fcff"; m.fillRect(0, 258, W, 10); for (let k = 0; k < 40; ++k) m.fillRect(k * 16 + r() * 10, 254 - r() * 5, 14, 8);
      floor(f, ["#b8d0e4", "#f0f8ff"], "#a8c4dc", "#ffffff", "snow");
      return { far, mid, near, tint: "#60c0ff12", moving(g, t, layer) {
        if (layer === "far") for (let k = 0; k < 3; ++k) for (let x = 0; x < W; x += 6) { const y = 30 + k * 22 + Math.sin(x / 90 + t * 0.4 + k) * 20 + Math.sin(x / 31 - t * 0.7) * 6; g.fillStyle = ["#60f8b018", "#58d8f818", "#b078f814"][k]; g.fillRect(x, y, 6, 46 + Math.sin(x / 20 + t) * 12); }
        else { for (let x = 230; x < 446; x += 18) { const y = 130 + Math.sin((x - 230) / 216 * Math.PI) * 20; g.fillStyle = ["#e04838", "#f0c040", "#4080d0", "#48a858", "#f4f0e4"][(x / 18 | 0) % 5]; g.fillRect(x, y, 12, 13 + Math.sin(t * 5 + x) * 3); } g.fillStyle = "#ffffffc0"; for (let k = 0; k < 70; ++k) { const y = (t * (34 + k % 5 * 12) + k * 53) % 400, x = (k * 91 + Math.sin(t + k) * 24 + t * 22) % 640; g.fillRect(x, y, 2 + (k & 1), 2 + (k & 1)); } } } };
    },
    savanna() {                                                // open grassland at the end of the day
      const [far, g] = sheet(), [mid, m] = sheet(), [near, f] = sheet(), r = rand(23);
      sky(g, ["#4c2458", "#b03c50", "#f07838", "#ffc850", "#fff0a0"], 0, 270);
      for (let y = -58; y < 58; y += 2) { const w = Math.sqrt(58 * 58 - y * y); g.fillStyle = y < 0 ? "#fff8d0" : "#ffe890"; g.fillRect(410 - w, 170 + y, w * 2, 2); }
      [[120, 70, 80, 4], [300, 44, 50, 19], [560, 86, 76, 12]].forEach(([x, y, s, n]) => cloud(g, x, y, s, ["#a03c50", "#e07048", "#ffb060"], n));
      for (let x = 0; x < W; x += 2) { const d = Math.abs(x - 170), y = d < 26 ? 128 : 128 + (d - 26) * 0.62 + noise(x / 12, 3) * 6; if (y < 240) { g.fillStyle = "#7c3858"; g.fillRect(x, y, 2, 250 - y); if (y < 156 + noise(x / 8, 9) * 14) { g.fillStyle = "#ffe8c8"; g.fillRect(x, y, 2, 12 + noise(x / 7, 2) * 10); } } }
      ridge(g, "#a85c38", "#e09848", 268, 40, 1, 12);
      const tree = (x, s) => { m.fillStyle = "#341c20"; for (let q = 0; q < 110 * s; q += 2) m.fillRect(x - 5 * s + Math.sin(q / 30) * 5 * s, 268 - q, (12 - q * 0.05) * s, 2); for (let k = -2; k <= 2; ++k) for (let q = 0; q < 46 * s; q += 2) m.fillRect(x + k * q * 0.55, 200 - 34 * s - q * 0.6, 5 * s, 3); for (const [a, b, w, h] of [[-34, 104, 58, 11], [30, 112, 66, 12], [0, 126, 76, 12]]) for (let q = -h; q < h; q += 2) { const z = Math.sqrt(1 - (q / h) ** 2) * w * s; m.fillStyle = q < -2 ? "#74702c" : "#38401c"; m.fillRect(x + a * s - z, 268 - (b + 26) * s + q * s, z * 2, 3); } };
      tree(70, 1.35); tree(566, 1.1);
      for (let x = 0; x < W; x += 4) { const h = 10 + noise(x / 13, 6) * 24; m.fillStyle = r() > 0.5 ? "#b87c30" : "#7c4c24"; m.fillRect(x, 268 - h, 3, h); m.fillStyle = "#f0c058"; m.fillRect(x, 268 - h, 2, 4); }
      floor(f, ["#a8683c", "#d8a050"], "#90542c", "#ffd888", "snow");
      return { far, mid, near, tint: "#ff902018", moving(g, t, layer) { if (layer === "far") { for (let k = 0; k < 5; ++k) { const x = 700 - (t * 16 + k * 46) % 860, y = 226 + (k & 1) * 5, n = Math.sin(t * 6 + k) * 2; g.fillStyle = "#4c2030"; g.fillRect(x, y, 16, 7); g.fillRect(x - 4, y - 14, 4, 16); g.fillRect(x - 8, y - 16, 7, 4); g.fillRect(x + 2 + n, y + 7, 2, 11); g.fillRect(x + 12 - n, y + 7, 2, 11); } } else { g.fillStyle = "#fff0a0"; for (let k = 0; k < 24; ++k) { const x = (k * 71 + t * 20) % 640, y = 150 + (k * 37) % 100 + Math.sin(t * 2 + k) * 8; g.fillRect(x, y, 2, 2); } } } };
    },
  };
  const made = new Map();
  return { get: (n) => { if (!made.has(n)) made.set(n, list[n]()); return made.get(n); }, W, H, FLOOR };
})();
