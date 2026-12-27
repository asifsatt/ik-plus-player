// The player's own pictures as backgrounds of the 16-bit look. They are turned
// into scenes here, on the device, and kept in this browser and in the player's
// private part of the page's storage.
"use strict";
const Pictures = (() => {
  const W = 320, UP = 158, DOWN = 66, SEEN = 42, MOST = 12, COLOURS = 112;   // dots across, above the floor line, of floor, and how many of those the screen shows
  let items = [], gone = new Set(), store = null, box = null, changed = () => {}, line = Promise.resolve();
  const sheet = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d", { willReadFrequently: true })]; };

  // Plain borders, such as the black sides of a screenshot, are left out.
  function trim(px, w, h) {
    const plain = (n, at) => {                                 // is this row or column nearly all one colour?
      const seen = new Map(); let most = 0; for (let i = 0; i < n; ++i) { const o = at(i), k = (px[o] >> 4) << 8 | (px[o + 1] >> 4) << 4 | px[o + 2] >> 4, v = (seen.get(k) || 0) + 1; seen.set(k, v); if (v > most) most = v; }
      const o = at(n >> 1), l = px[o] + px[o + 1] + px[o + 2]; return most > n * 0.8 && (l < 100 || l > 660);
    };
    let x0 = 0, x1 = w, y0 = 0, y1 = h; const col = (x) => plain(h, (y) => (y * w + x) * 4), row = (y) => plain(x1 - x0, (x) => (y * w + x0 + x) * 4);
    const past = (test, from, step, reach) => { let last = from; for (let q = 0; q < reach; ++q) if (test(from + q * step)) last = from + (q + 1) * step; else if (Math.abs(from + q * step - last) > 45) break; return last; };
    x0 = past(col, 0, 1, w >> 3); x1 = past(col, w - 1, -1, w >> 3) + 1; y0 = past(row, 0, 1, h >> 4); y1 = past(row, h - 1, -1, h >> 4) + 1;
    if (x0) x0 += 2; if (x1 < w) x1 -= 2; if (y0) y0 += 2; if (y1 < h) y1 -= 2;
    return [x0, y0, x1 - x0, y1 - y0];
  }
  // A guess at where the ground starts: the sharpest change from one height to the next, low in the picture.
  function guess(px, w, h, [x0, y0, cw, ch]) {
    const mean = (y, d) => { const s = [0, 0, 0]; let n = 0; for (let q = 0; q < d; ++q) for (let x = x0; x < x0 + cw; x += 3) { const o = ((y + q) * w + x) * 4; s[0] += px[o]; s[1] += px[o + 1]; s[2] += px[o + 2]; ++n; } return s.map((v) => v / n); };
    const d = Math.max(2, Math.round(ch * 0.02)); let best = 0, at = 0.82;
    for (let f = 0.7; f < 0.9; f += 0.005) { const y = y0 + Math.round(ch * f), a = mean(y - d, d), b = mean(y, d), s = a.reduce((t, v, i) => t + Math.abs(v - b[i]), 0) * (1 - Math.abs(f - 0.82) * 2.5); if (s > best) { best = s; at = f; } }
    return best > 16 ? at : 0.82;
  }
  // One dot for each patch of the picture.
  function reduce(px, w, [x0, y0, cw, ch], dw, dh) {
    const out = new Float32Array(dw * dh * 3);
    for (let y = 0; y < dh; ++y) for (let x = 0; x < dw; ++x) {
      const a = Math.floor(x0 + x * cw / dw), b = Math.max(a + 1, Math.floor(x0 + (x + 1) * cw / dw)), c = Math.floor(y0 + y * ch / dh), d = Math.max(c + 1, Math.floor(y0 + (y + 1) * ch / dh)); let r = 0, g = 0, l = 0, n = 0;
      for (let v = c; v < d; ++v) for (let u = a; u < b; ++u) { const o = (v * w + u) * 4; r += px[o]; g += px[o + 1]; l += px[o + 2]; ++n; }
      const o = (y * dw + x) * 3; out[o] = r / n; out[o + 1] = g / n; out[o + 2] = l / n;
    }
    return out;
  }
  // Crisper edges and stronger colour, then a small palette with chequered steps between its colours.
  function machine(src, w, h) {
    const n = w * h, v = new Float32Array(n * 3);
    for (let y = 0; y < h; ++y) for (let x = 0; x < w; ++x) for (let k = 0; k < 3; ++k) {
      const at = (a, b) => src[(Math.min(h - 1, Math.max(0, b)) * w + Math.min(w - 1, Math.max(0, a))) * 3 + k], c = at(x, y);
      v[(y * w + x) * 3 + k] = c + 0.5 * (c - (at(x - 1, y) + at(x + 1, y) + at(x, y - 1) + at(x, y + 1)) / 4);
    }
    for (let i = 0; i < n; ++i) { const o = i * 3, l = v[o] * 0.3 + v[o + 1] * 0.59 + v[o + 2] * 0.11; for (let k = 0; k < 3; ++k) v[o + k] = Math.min(255, Math.max(0, (l + (v[o + k] - l) * 1.14 - 128) * 1.05 + 130)); }
    // The palette: halve the widest group of colours until there are enough.
    const five = (x) => Math.min(31, x / 8 | 0), count = new Map(); for (let i = 0; i < n; ++i) { const k = five(v[i * 3]) << 10 | five(v[i * 3 + 1]) << 5 | five(v[i * 3 + 2]); count.set(k, (count.get(k) || 0) + 1); }
    const span = (list) => { let wide = 0, axis = 0, all = 0; for (const c of list) all += c[3]; for (let k = 0; k < 3; ++k) { let a = 32, b = -1; for (const c of list) { if (c[k] < a) a = c[k]; if (c[k] > b) b = c[k]; } if (b - a > wide) { wide = b - a; axis = k; } } return { list, wide, axis, worth: wide * Math.sqrt(all), all }; };
    const groups = [span([...count].map(([k, c]) => [k >> 10, k >> 5 & 31, k & 31, c]))];
    while (groups.length < COLOURS) {
      let at = -1, top = 0; groups.forEach((q, i) => { if (q.wide && q.worth > top) { top = q.worth; at = i; } }); if (at < 0) break;
      const q = groups[at], list = q.list.sort((a, b) => a[q.axis] - b[q.axis]); let half = 0, cut = 0; while (cut < list.length - 1 && half < q.all / 2) half += list[cut++][3];
      groups.splice(at, 1, span(list.slice(0, cut)), span(list.slice(cut)));
    }
    const palette = groups.filter((q) => q.all).map((q) => [0, 1, 2].map((k) => { const c = Math.round(q.list.reduce((t, e) => t + e[k] * e[3], 0) / q.all); return c << 3 | c >> 2; }));
    const near = new Map(), pick = (r, g, b) => { const key = (r >> 2) << 12 | (g >> 2) << 6 | b >> 2; let best = near.get(key); if (best === undefined) { let d = 1e9; palette.forEach((p, i) => { const q = (p[0] - r) ** 2 * 3 + (p[1] - g) ** 2 * 5 + (p[2] - b) ** 2 * 2; if (q < d) { d = q; best = i; } }); near.set(key, best); } return palette[best]; };
    const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5], out = new ImageData(w, h), c8 = (x) => Math.min(255, Math.max(0, x | 0));
    for (let i = 0; i < n; ++i) { const d = (BAYER[(i / w & 3) * 4 + (i % w & 3)] - 7.5) * 0.8, p = pick(c8(v[i * 3] + d), c8(v[i * 3 + 1] + d), c8(v[i * 3 + 2] + d)); out.data.set([p[0], p[1], p[2], 255], i * 4); }
    return out;
  }
  // The part above the ground stands behind the fighters; the part below becomes the floor.
  async function build(item) {
    const bitmap = await createImageBitmap(new Blob([item.bytes], { type: "image/jpeg" })), w = bitmap.width, h = bitmap.height, [, g] = sheet(w, h); g.drawImage(bitmap, 0, 0); if (bitmap.close) bitmap.close();
    const px = g.getImageData(0, 0, w, h).data, cut = trim(px, w, h), [x0, y0, cw, ch] = cut; if (!item.ground) item.ground = guess(px, w, h, cut);
    const up = ch * item.ground, low = ch - up; let sx = W / cw, sy = UP / up;                // size to fill the screen, squeezed a little rather than cut off
    if (sx > sy) sy = Math.max(sy, sx * 0.86); else sx = Math.max(sx, sy * 0.86);
    const aw = Math.min(cw, W / sx), ah = Math.min(up, UP / sy), fh = Math.min(low, SEEN / sy), left = x0 + (cw - aw) / 2;
    const all = new Float32Array(W * (UP + DOWN) * 3); all.set(reduce(px, w, [left, y0 + up - ah, aw, ah], W, UP)); all.set(reduce(px, w, [left, y0 + up, aw, fh], W, DOWN), W * UP * 3);
    const [small, s] = sheet(W, UP + DOWN); s.putImageData(machine(all, W, UP + DOWN), 0, 0);
    const [far, a] = sheet(640, UP * 2), [floor, f] = sheet(640, 400); a.imageSmoothingEnabled = f.imageSmoothingEnabled = false;
    a.drawImage(small, 0, 0, W, UP, 0, 0, 640, UP * 2); f.drawImage(small, 0, UP, W, DOWN, 0, 268, 640, 132);
    item.stage = { far, near: floor, tint: "#0000", up: 48, picture: true };
    if (item.thumb) { const t = item.thumb.getContext("2d"); t.drawImage(small, 0, 0, W, UP, 0, 0, W, UP); t.drawImage(small, 0, UP, W, DOWN, 0, UP, W, SEEN); }
  }
  const mint = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  let later = 0;
  const keep = () => store("readwrite", (s) => s.put(items.map(({ id, bytes, ground, parts }) => ({ id, bytes, ground, parts })), "pictures")).catch(() => {});
  const note = () => Account.write("pictures", { list: items.filter((i) => i.parts).map(({ id, ground, parts, bytes }) => ({ id, ground, parts, size: bytes.byteLength })) }).catch(() => {});
  const send = async (item) => { try { const n = await Account.put("pic-" + item.id, new Uint8Array(item.bytes)); if (n && gone.has(item.id)) await Account.drop("pic-" + item.id, n); else if (n) { item.parts = n; keep(); await note(); } } catch (e) { console.error(e); } };
  const queue = (work) => (line = line.then(work, work));

  function show() {
    box.replaceChildren(...items.map((item, i) => {
      const row = document.createElement("div"), side = document.createElement("div"), name = document.createElement("b"), label = document.createElement("label"), slide = document.createElement("input"), off = document.createElement("button");
      row.className = "mine"; item.thumb = Object.assign(document.createElement("canvas"), { width: W, height: UP + SEEN }); name.textContent = "Picture " + (i + 1);
      label.textContent = "Ground level"; Object.assign(slide, { type: "range", min: 50, max: 96, step: 1, value: Math.round((1 - item.ground + 0.46) * 100) }); label.append(slide);
      off.textContent = "Remove"; off.setAttribute("aria-label", "Remove picture " + (i + 1));
      let busy = false, again = false;
      const move = async () => { item.ground = 1.46 - slide.value / 100; if (busy) { again = true; return; } busy = true; do { again = false; await queue(() => build(item)); } while (again); busy = false; keep(); clearTimeout(later); later = setTimeout(note, 1200); };
      slide.addEventListener("input", move);
      off.addEventListener("click", () => { items.splice(items.indexOf(item), 1); gone.add(item.id); keep(); show(); changed(); if (item.parts) note().then(() => Account.drop("pic-" + item.id, item.parts)).catch(() => {}); });
      side.append(name, label, off); row.append(item.thumb, side);
      const t = item.thumb.getContext("2d"); if (item.stage) { t.imageSmoothingEnabled = false; t.drawImage(item.stage.far, 0, 0, 640, UP * 2, 0, 0, W, UP); t.drawImage(item.stage.near, 0, 268, 640, 132, 0, UP, W, SEEN); }
      return row;
    }));
  }
  async function add(files, say) {
    let bad = 0, full = false;
    for (const file of files) {
      if (items.length >= MOST) { full = true; break; }
      say("Turning pictures into scenes"); await new Promise((ok) => setTimeout(ok, 20));
      try {
        const b = await createImageBitmap(file), k = Math.min(1, 1300 / b.width, 1300 / b.height * 1.2), [c, g] = sheet(Math.round(b.width * k), Math.round(b.height * k)); g.imageSmoothingQuality = "high"; g.drawImage(b, 0, 0, c.width, c.height); if (b.close) b.close();
        const blob = await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.94)), item = { id: mint(), parts: 0, bytes: await blob.arrayBuffer(), ground: 0 };
        await queue(() => build(item)); items.push(item); show(); changed(); send(item);
      } catch (e) { console.error(e); ++bad; }
    }
    keep(); say(full ? `There is room for ${MOST} pictures. Remove one to add another.` : bad ? `${bad} of the files could not be read as a picture.` : "");
  }
  async function start(store_, box_, changed_) {
    store = store_; box = box_; changed = changed_;
    const load = async (list) => { for (const item of list) try { await queue(() => build(item)); items.push(item); } catch (e) { console.error(e); } };
    await load((await store("readonly", (s) => s.get("pictures")).catch(() => null) || []).map((k) => ({ id: k.id || mint(), bytes: k.bytes, ground: k.ground, parts: k.parts || 0 }))); show(); changed(true);
    // Then what the account holds: pictures added or removed on another device.
    const kept = await Account.read("pictures"); if (!kept) return;
    if (kept.found) {
      const list = kept.data.list, has = new Set(list.map((k) => k.id)); items = items.filter((i) => !i.parts || has.has(i.id));
      for (const k of list) {
        const mine = items.find((i) => i.id === k.id); if (mine) continue;
        const got = await Account.get("pic-" + k.id, k.parts, k.size); if (got && !gone.has(k.id)) await load([{ id: k.id, bytes: got.buffer, ground: k.ground, parts: k.parts }]);
      }
      keep(); show(); changed(true);
    }
    for (const item of items.filter((i) => !i.parts)) await send(item);
  }
  return { start, add, get count() { return items.length; }, stage: (i) => items[i] && items[i].stage, items: () => items };
})();
