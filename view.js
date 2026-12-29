// What the player sees: the emulator's 360 x 288 picture, cropped, with
// in-between frames for the fighters (Motion: smooth) and smoothed edges
// (Graphics: HD). IK+ moves its fighters 10 times a second. Between two of its
// steps each fighter is slid from where it was to where it is, over the
// game's own clean copy of the scene, which it keeps to rub the fighters out with.
"use strict";
const View = (() => {
  const FW = 360, FH = 288;                   // the emulator's picture
  const X0 = 20, Y0 = 26, W = 320, H = 200;   // the game's own part of it, in a match
  const TOP = 104;                            // fighters are below this line; the water, which moves, is above it
  const P_X = 0x680, P_LEFT = 0x683;          // the game's memory: 3 fighters' x (in 2 pixels), and facing (1: left)
  const CLEAN = 0x2c5ca;                      // the scene without fighters: 4 bitplanes, line by line

  function start(emu, settings) {
    const gm = emu.gameManager, core = emu.canvas;
    core.width = FW; core.height = FH;
    const gl = core.getContext("webgl2") || core.getContext("webgl");
    const canvas = document.createElement("canvas"); canvas.id = "view";
    core.parentNode.append(canvas);
    let screen = Screen.create(canvas, false, () => { dirty = true; }), flat = null;
    if (!screen) flat = canvas.getContext("2d");

    // ---- the Amiga's memory, inside the emulator's
    const heap = () => (gm.Module || emu.Module).HEAPU8;
    const SIGN = [[0x400, 0x4f], [0x401, 0xf9], [0x403, 7], [0x404, 0x80], [0x406, 0x20], [0x407, 0x4c], [0x1a58, 0x10], [0x1a59, 0x39], [0x1a5b, 0xbf], [0x1a5c, 0xec]];
    let base = -1, looked = 0;
    const look = () => {
      if (base >= 0 || performance.now() - looked < 1500) return;
      looked = performance.now();
      const h = heap(), words = new Int32Array(h.buffer, 0, h.length >> 2), first = 0x0700f94f; // 4f f9 00 07, at $400
      for (let i = words.indexOf(first); i >= 0; i = words.indexOf(first, i + 1)) {
        const a = i * 4 - 0x400;
        if (a >= 0 && SIGN.every(([o, v]) => h[a + o] === v)) { base = a; return; }
      }
    };
    // Changes to the game's code while it runs. [address, the game's byte, ours, when]
    const alone = () => settings.practice && !duel(), attacked = () => settings.practice === 2, duel = () => attacked() || settings.practice === 5, any = () => !!settings.practice;
    const CHANGES = [
      [0x7785, 3, 1, alone], [0x7785, 3, 2, duel],                             // how many fighters take turns
      [0x94c8, 0x42, 0x4e, alone], [0x94c9, 0x40, 0x75, alone],                     // red isn't drawn
      [0x95ce, 0x42, 0x4e, any], [0x95cf, 0x40, 0x75, any],                         // blue isn't drawn
      [0x7996, 0x42, 0x4e, () => alone() || settings.still], [0x7997, 0x38, 0x75, () => alone() || settings.still], // nothing hits
      [0x7025, 0xb8, 0x75, () => attacked() || settings.still],                     // red waits for practice.js's orders
      [0x11e8, 0x67, 0x60, any],                                                   // the clock stops
      [0x7557, 14, 255, () => !!settings.block],                                   // a blocking fighter can't be hit
    ];
    function change() {
      if (base < 0) return;
      const h = heap(), want = new Map(), known = new Map();
      for (const [a, was, now, when] of CHANGES) { known.set(a, [...(known.get(a) || [was]), now]); if (when()) want.set(a, now); else if (!want.has(a)) want.set(a, was); }
      for (const [a, v] of want) if (h[base + a] !== v && known.get(a).includes(h[base + a])) h[base + a] = v;
    }
    const poke = (a, v) => { if (base >= 0) heap()[base + a] = v; };
    const peek = (a) => base < 0 ? 0 : heap()[base + a];

    // ---- reading the picture
    const raw = new Uint8Array(FW * FH * 4), frame = new Uint32Array(FW * FH), BLACK = 0xff000000;
    function grab() {
      const b = gl.getParameter(gl.FRAMEBUFFER_BINDING), pack = gl.getParameter(gl.PACK_ALIGNMENT);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.pixelStorei(gl.PACK_ALIGNMENT, 4);
      gl.readPixels(0, 0, FW, FH, gl.RGBA, gl.UNSIGNED_BYTE, raw);
      gl.pixelStorei(gl.PACK_ALIGNMENT, pack);
      gl.bindFramebuffer(gl.FRAMEBUFFER, b);
      const r = new Uint32Array(raw.buffer);
      for (let y = 0; y < FH; ++y) for (let x = 0, o = y * FW, i = (FH - 1 - y) * FW; x < FW; ++x) frame[o + x] = r[i + x] | BLACK;
    }
    // A match draws only inside its window; the intro and the Amiga keyboard draw outside it.
    let wide = true, inside = 0, keyed = false;
    // The Amiga keyboard over a match: its last row of eleven grey keys lies below the game's window.
    function keyboard() {
      if (![1, 3, 4, 5, 6, 7].includes(peek(0x678))) return false;
      let n = 0;
      for (let k = 0; k < 11; ++k) { const c = frame[227 * FW + 24 + 29 * k], r = c & 255, g = c >> 8 & 255, b = c >> 16 & 255; if (Math.max(r, g, b) - Math.min(r, g, b) < 24 && r > 30) ++n; }
      return n > 8;
    }
    function crop() {
      let out = false;
      for (let y = 0; y < FH && !out; ++y) {
        const row = y >= Y0 && y < Y0 + H;
        for (let x = 0; x < FW; ++x) { if (row && x === X0) x = X0 + W; if (frame[y * FW + x] !== BLACK) { out = true; break; } }
      }
      const was = keyed; keyed = out && base >= 0 && keyboard();
      inside = out ? 0 : was ? 25 : inside + 1;                // it closes at once
      if (wide !== (inside < 25)) { wide = inside < 25; reset(); }
    }

    // ---- fighters and scene
    const N = W * H, now32 = new Uint32Array(N), plate = new Uint32Array(N), index = new Uint8Array(N), paint = new Uint32Array(H * 16), who = new Uint8Array(N), shown = new Uint32Array(N);
    const fighters = [0, 1, 2].map(() => ({ x: 160, cut: new Uint32Array(N), old: new Uint32Array(N), from: 0, to: 0, oldFrom: 0, oldTo: 0, sx: 0, sy: 0, t: 0, held: false }));
    const STEP = 100;                         // ms: the game's step
    let usable = false;
    const reset = () => { usable = false; for (const f of fighters) { f.cut.fill(0); f.old.fill(0); f.from = f.to = f.oldFrom = f.oldTo = f.sx = f.sy = 0; f.held = false; } };
    const middle = (i) => i && (alone() || i === 2 && duel()) ? -999 : 2 * peek(P_X + i) + (peek(P_LEFT + i) ? 30 : -8);
    const slide = (f, t) => Math.max(0, 1 - (t - f.t) / STEP);

    // How far the fighter moved: the shift that lays its last pose best over the new one.
    function shift(f) {
      const { cut, old } = f, a = Math.max(24, f.from), b = Math.min(W - 24, f.to);
      const miss = (dx, dy, s) => {
        let n = 0;
        for (let y = TOP + 14; y < H - 8; y += s) for (let x = a, o = y * W, q = (y - dy) * W - dx; x < b; x += s) if (cut[o + x] !== old[q + x]) ++n;
        return n * s * s;
      };
      let best = miss(0, 0, 3), dx = 0, dy = 0; const still = best;
      for (let y = -12; y <= 12; y += 3) for (let x = -20; x <= 20; x += 2) { const m = miss(x, y, 3) + (Math.abs(x) + Math.abs(y)) * 2; if (m < best) { best = m; dx = x; dy = y; } }
      if (best > still * 0.93) return [0, 0];    // a change of pose on the spot
      best = 1e9; const [cx, cy] = [dx, dy];
      for (let y = cy - 1; y <= cy + 1; ++y) for (let x = cx - 1; x <= cx + 1; ++x) { const m = miss(x, y, 2); if (m < best) { best = m; dx = x; dy = y; } }
      return [dx, dy];
    }

    // Colour numbers (0 to 15) of the lines from TOP down, from 4 bitplanes in the game's memory.
    const SCREENS = [0x70000, 0x78000];          // the game draws in one while the other is shown
    function planes(at, into) {
      const m = heap(); at += base;
      for (let y = TOP, o = TOP * W; y < H; ++y) for (let q = at + y * 160, e = q + 40; q < e; ++q) {
        const p0 = m[q], p1 = m[q + 40], p2 = m[q + 80], p3 = m[q + 120];
        for (let k = 7; k >= 0; --k) into[o++] = (p0 >> k & 1) | (p1 >> k & 1) << 1 | (p2 >> k & 1) << 2 | (p3 >> k & 1) << 3;
      }
    }
    // Which of the two screens is the one in the picture: there, a colour number has one colour all along a line.
    const tried = new Uint32Array(16);
    function misfit(cells) {
      let miss = 0;
      for (let y = TOP + 1; y < H; y += 4) {
        tried.fill(0);
        for (let x = 0, o = y * W; x < W; ++x, ++o) { const c = cells[o]; if (!tried[c]) tried[c] = now32[o]; else if (tried[c] !== now32[o]) ++miss; }
      }
      return miss;
    }
    const seenNow = new Uint32Array(N);
    let live = new Uint8Array(N), other = new Uint8Array(N), which = 0;
    function read() {
      planes(SCREENS[which], live);
      let miss = misfit(live);
      if (miss > 4) {
        planes(SCREENS[1 - which], other);
        const m = misfit(other);
        if (m < miss) { which = 1 - which; [live, other] = [other, live]; miss = m; }
      }
      stats.miss = miss;
      if (miss > 60) return false;
      planes(CLEAN, index);
      for (let o = TOP * W; o < N; ++o) paint[(o / W | 0) * 16 + live[o]] = now32[o];   // a colour not on the line now keeps its last
      return true;
    }

    // ---- the fighters' shapes: what differs from the clean scene, in pieces
    const piece = new Uint8Array(N), queue = new Int32Array(N);
    function shapes(mid) {
      who.fill(0);
      for (let o = TOP * W; o < N; ++o) piece[o] = live[o] !== index[o] ? 1 : 0;
      for (let i = 0; i < 3; ++i) if (peek(0x8bb + i)) {        // the points, over a fighter's head: left as they are
        const x0 = Math.max(0, 2 * peek(0x8ca + i) - 34), y0 = Math.max(TOP, peek(0x8cd + i) - 1);
        for (let y = y0; y < Math.min(H, y0 + 13); ++y) piece.fill(0, y * W + x0, y * W + Math.min(W, x0 + 36));
      }
      // Pinholes, where a fighter has the very colour of the floor behind.
      for (let y = TOP + 1; y < H - 1; ++y) for (let x = 2, o = y * W + 2; x < W - 2; ++x, ++o)
        if (!piece[o] && (piece[o - 1] & 1 && (piece[o + 1] | piece[o + 2]) & 1 || piece[o - W] & 1 && piece[o + W] & 1)) piece[o] = 2;
      for (let s = TOP * W; s < N; ++s) {
        if (!piece[s]) continue;
        let head = 0, tail = 0, lo = W, hi = 0;
        queue[tail++] = s; piece[s] = 0;
        while (head < tail) {
          const o = queue[head++], x = o % W;
          if (x < lo) lo = x; if (x > hi) hi = x;
          for (let dy = -W; dy <= W; dy += W) for (let dx = -1; dx <= 1; ++dx) {
            const q = o + dy + dx;
            if (q >= TOP * W && q < N && piece[q] && Math.abs(q % W - x) < 2) { piece[q] = 0; queue[tail++] = q; }
          }
        }
        if (tail < 300) continue;                                // stars, balls and the like
        let one = 0, count = 0;
        for (let i = 0; i < 3; ++i) if (mid[i] > lo - 10 && mid[i] < hi + 10) { one = i + 1; ++count; }
        if (count === 1) for (let i = 0; i < tail; ++i) who[queue[i]] = one;   // two together are left as the game drew them
      }
    }

    const copy = () => { for (let y = 0; y < H; ++y) now32.set(frame.subarray((y + Y0) * FW + X0, (y + Y0) * FW + X0 + W), y * W); };
    function study(t) {
      copy();
      if (base < 0) return;
      // Each picture stays for 5 frames, and in the last the game already wipes its memory: read it when it first appears.
      // A few pixels of the scene twinkle in between; that isn't a new picture.
      let fresh = usable ? 0 : 99;
      for (let o = TOP * W; fresh < 40 && o < N; ++o) if (now32[o] !== seenNow[o]) ++fresh;
      if (fresh < 40) return;
      seenNow.set(now32);
      if (!read()) { if (usable) reset(); return; }
      usable = true;
      const mid = [0, 1, 2].map(middle);
      shapes(mid);
      for (let o = TOP * W; o < N; ++o) if (who[o]) plate[o] = paint[(o / W | 0) * 16 + index[o]];
      for (let i = 0; i < 3; ++i) {
        const f = fighters[i], k = i + 1;
        let lo = W, hi = 0, count = 0, diff = 0;
        for (let o = TOP * W, x = 0; o < N; ++o) { const v = who[o] === k ? now32[o] : 0; if (v) { ++count; if (x < lo) lo = x; if (x >= hi) hi = x + 1; } if (v !== f.cut[o]) ++diff; if (++x === W) x = 0; }
        f.x = mid[i];
        if (!diff) continue;
        const s = slide(f, t), hx = f.sx * s, hy = f.sy * s;     // where it is drawn at this moment
        [f.cut, f.old] = [f.old, f.cut];
        f.oldFrom = f.from; f.oldTo = f.to;
        for (let o = TOP * W; o < N; ++o) f.cut[o] = who[o] === k ? now32[o] : 0;
        if (!count) { f.from = f.to = 0; f.sx = f.sy = 0; f.held = false; continue; }
        f.from = Math.min(lo, f.oldFrom); f.to = Math.max(hi, f.oldTo);
        const [dx, dy] = f.held && diff > 40 ? shift(f) : [0, 0];
        f.from = lo; f.to = hi;
        if (diff <= 40) continue;
        f.sx = f.held ? Math.max(-24, Math.min(24, hx - dx)) : 0; f.sy = f.held ? Math.max(-16, Math.min(16, hy - dy)) : 0;
        f.t = t; f.held = true;
      }
    }

    function put(cells, from, to, ox, oy) {
      for (let y = TOP; y < H; ++y) {
        const q = y + oy; if (q < 0 || q >= H) continue;
        for (let x = from, o = y * W + from; x < to; ++x, ++o) {
          const v = cells[o], w = x + ox;
          if (v && w >= 0 && w < W) { const at = q * W + w; shown[at] = v; }
        }
      }
    }
    // The picture for this moment; true while anything still moves.
    function compose(t) {
      let busy = false;
      for (let o = 0; o < N; ++o) shown[o] = who[o] ? plate[o] : now32[o];
      for (const f of fighters) {
        const s = slide(f, t), ox = Math.round(f.sx * s), oy = Math.round(f.sy * s);
        if (s && (f.sx || f.sy)) busy = true;
        put(f.cut, f.from, f.to, ox, oy);
      }
      return busy;
    }

    // ---- showing it
    let dirty = true, seen = -1, busy = false, size = "", stats = { frames: 0, changes: 0 };
    function show(cells, w, h) {
      const hd = settings.graphics !== 1 && screen, k = hd ? most : 1, want = [w, h, k].join();
      if (size !== want) {
        size = want; canvas.width = w * k; canvas.height = h * k;
        canvas.style.imageRendering = hd ? "auto" : "pixelated";
        canvas.style.setProperty("--wide", "calc(" + 100 * w / h + " * var(--u, 1dvh))");
      }
      const px = new Uint8Array(cells.buffer, cells.byteOffset, w * h * 4);
      if (screen) screen.draw(px, w, h, k); else flat.putImageData(new ImageData(new Uint8ClampedArray(px), w, h), 0, 0);
      ++stats.changes;
    }
    let most = 4, count = 0, since = 0;          // HD's size: 4 times, or 2 where 4 is too much for the device
    function pace(t) {
      if (++count < 90) return;
      const each = (t - since) / count;
      count = 0; since = t;
      if (each > 24 && each < 200 && most === 4 && settings.graphics !== 1) { most = 2; dirty = true; }
      stats.each = each; stats.most = most;
    }
    let rest = 0, painted = false;
    function tick() {
      requestAnimationFrame(tick);
      const n = gm.getFrameNum(), t = performance.now(), fresh = n !== seen;
      pace(t);
      if (!fresh && !busy && !dirty) return;
      if (fresh) { seen = n; look(); change(); const skin = window.arcade && arcade.skin(); if (skin && painted && ++rest < 3 && !keyed) { ++stats.frames; return; }   // arcade.js needs the game's picture only now and then, and reading it is slow
        rest = 0; painted = skin; grab(); crop(); if (skin) { if (!keyed) copy(); reset(); } else if (!wide && settings.practice !== 5) { study(t); stats.cost = (stats.cost || 0) * 0.95 + (performance.now() - t) * 0.05; } }
      ++stats.frames; dirty = false; busy = false;
      if (settings.practice === 5 || window.arcade && arcade.skin()) return;                     // arcade.js draws
      if (wide) show(frame, FW, FH);
      else if (settings.motion === 0 && usable) { busy = compose(t); show(shown, W, H); }
      else show(now32, W, H);
    }
    requestAnimationFrame(tick);
    addEventListener("settings", () => { dirty = true; });
    return { cells: () => ({ shown, now32, frame }), peek, poke, frame: () => gm.getFrameNum(), facesLeft: () => peek(P_LEFT) === 1, shields: () => peek(0x678) === 5 && !wide, playing: () => peek(0x678) === 1, inMatch: () => !wide && base >= 0, keyboard: () => keyed, stats, fighters, canvas, smooth: () => usable, debug: () => ({ usable, wide, base, fit: stats.fit, f: fighters.map((f) => [f.x, f.from, f.to, f.held, f.sx, f.sy]) }) };
  }
  return { start };
})();
