// The two games between fights, drawn in the 16-bit look: the shield and balls,
// and the bombs. IK+ runs them; this reads where everything is and paints it.
"use strict";
const Bonus = (() => {
  const BALLS = 5, BOMBS = 7, TAU = Math.PI * 2;
  const ACTIVE = 0x70b, HI = 0x6ed, LO = 0x6e3, Y = 0x6c5, TYPE = 0x729, TURN = 0x733, STAGE = 0x747, FUSE = 0x751, BLAST = 0x765, SHARD = 0x76f;
  const PAINT = [["#ff4038", "#fff4e0"], ["#3868f0", "#ffd838"], ["#28b048", "#fff4e0"], ["#f07818", "#40204c"], ["#e8e8f8", "#303048"], ["#9038c0", "#ffc0e8"], ["#ffd020", "#d02818"], ["#ffe878", "#e09010"]];
  function start(view, g, print) {
    const { peek } = view, on = (i) => peek(ACTIVE + i), x = (i) => 2 * peek(HI + i) + (peek(LO + i) >> 7) - 32, y = (i) => peek(Y + i) + 96;
    const was = new Array(10).fill(0), trail = [[], [], [], []], blasts = [], news = []; let sparks = [], out = false, kind = 0;
    const running = () => peek(0x8de) !== 0;
    const dot = (cx, cy, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill(); };
    const oval = (cx, cy, a, b, c) => { g.fillStyle = c; g.beginPath(); g.ellipse(cx, cy, a, b, 0, 0, TAU); g.fill(); };

    // What has changed since the last picture: news holds [what, x, y].
    function look(t) {
      const s = peek(0x678);
      if (s !== kind) { kind = s; was.fill(0); trail.forEach((l) => l.length = 0); blasts.length = 0; sparks = []; out = false; }
      for (let i = 0; i < (s === BALLS ? 4 : 10); ++i) {
        const a = on(i), cx = x(i) + 7, cy = y(i) + (s === BALLS ? 6 : 5);
        const mine = s === BALLS || i < 2;
        if (mine && a & 2 && !(was[i] & 2) && was[i] && !peek(0x6a5)) news.push(["hit", cx, cy]);
        if (s === BALLS && a) { const l = trail[i]; if (!was[i] || l.length && Math.abs(l[l.length - 1][0] - cx) > 40) l.length = 0; if (!l.length || l[l.length - 1][0] !== cx) l.push([cx, cy, t]); while (l.length > 9) l.shift(); } else if (s === BALLS) trail[i].length = 0;
        if (s === BOMBS && i < 2) { const b = a && peek(STAGE + i) === 5; if (b && !(blasts[i])) { blasts[i] = { x: cx, y: cy, t }; news.push(["blast", cx, cy]); } if (!b && blasts[i] && t - blasts[i].t > 900) blasts[i] = null; }
        was[i] = a;
      }
      const o = !!peek(0x6a5); if (o && !out && running()) news.push(["out", 0, 0]); out = o;
      return news.splice(0);
    }

    function ball(cx, cy, type, turn, fast, i, t) {
      const [a, b] = PAINT[type & 7], r = 6.6;
      if (fast) for (const [px, py, at] of trail[i]) { const q = 1 - (t - at) / 220; if (q > 0) { g.globalAlpha = q * 0.5; dot(px, py, r * (0.4 + q * 0.6), q > 0.5 ? "#ffd23f" : "#ff6a18"); } }
      g.globalAlpha = 1;
      dot(cx, cy, r + 0.9, "#1a0620");
      g.save(); g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.clip();
      g.fillStyle = a; g.fillRect(cx - r, cy - r, 2 * r, 2 * r); g.fillStyle = b;
      for (let k = 0; k < 3; ++k) { const w = turn / 9 * Math.PI + k * TAU / 3; g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, r + 1, w, w + TAU / 6); g.fill(); }
      dot(cx, cy, 1.5, b);
      g.globalAlpha = 0.34; g.fillStyle = "#14042c"; g.beginPath(); g.arc(cx, cy, r + 1, 0, TAU); g.arc(cx - 2.2, cy - 2.4, r * 0.98, 0, TAU, true); g.fill();
      g.globalAlpha = 0.9; oval(cx - 2.4, cy - 3, 1.8, 1.2, "#ffffff"); g.restore(); g.globalAlpha = 1;
    }

    function shield(t) {
      if (!peek(0x6a6) || !on(4)) return;
      const way = peek(0x8dd), sx = x(4), cy = y(4) + 12, lost = !!peek(0x6a5);
      g.save();
      g.translate(way === 1 ? sx + 18 : way ? sx + 14.5 : sx + 2.5, cy);
      if (lost) g.rotate(t / 90);
      if (way === 1) {
        oval(0, 0, 14.6, 13.2, "#1a0620"); oval(0, 0, 13.6, 12.2, "#e8a020"); oval(-0.8, -0.9, 12.6, 11.1, "#ffe890"); oval(0, 0, 11.6, 10.2, "#7c1020"); oval(-0.7, -0.8, 10.8, 9.3, "#d02830");
        g.fillStyle = "#ffd23f"; g.beginPath(); for (let k = 0; k < 16; ++k) { const w = k / 16 * TAU - TAU / 4, l = k & 1 ? 3.1 : 7.4; g.lineTo(Math.cos(w) * l * 1.08, Math.sin(w) * l); } g.fill(); oval(0, 0, 2.7, 2.5, "#fff4c0");
        for (let k = 0; k < 8; ++k) { const w = (k + 0.5) / 8 * TAU; dot(Math.cos(w) * 12.6, Math.sin(w) * 11.2, 0.8, "#8a5010"); }
        g.globalAlpha = 0.35; oval(-4.5, -5.4, 5, 2.4, "#ffffff"); g.globalAlpha = 1;
      } else {
        const d = way ? 1 : -1; g.scale(d, 1);
        oval(0, 0, 3.6, 13.2, "#1a0620"); oval(0, 0, 2.7, 12.2, "#e8a020"); oval(0.5, 0, 2.1, 10.6, "#d02830"); oval(1, -1, 1, 7, "#ff7868"); oval(2.1, 0, 1.4, 3, "#ffd23f");
      }
      g.restore();
    }

    function bomb(i, t) {
      const kind = peek(STAGE + i), cx = x(i) + 7, cy = y(i) + 5.5, f = Math.min(35, peek(FUSE + i));
      if (kind === 5) return;
      const hot = f > 17 && Math.floor(t / (f > 25 ? 60 : 130)) & 1, r = 6.6 * (f > 25 ? 1 + 0.06 * Math.sin(t / 25) : 1);
      dot(cx, cy, r + 0.9, "#0c0414"); dot(cx, cy, r, hot ? "#e02818" : "#2c2c44");
      g.save(); g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.clip(); g.globalAlpha = 0.55; dot(cx + 2.4, cy + 2.6, r * 0.94, hot ? "#8c1010" : "#10101f"); g.globalAlpha = 1; oval(cx - 2.5, cy - 2.7, 1.9, 1.3, hot ? "#ffd8b0" : "#c8d0f0"); g.restore();
      g.save(); g.translate(cx, cy); g.fillStyle = "#0c0414"; g.fillRect(-2.6, -9, 5.2, 3.4); g.fillStyle = "#8890b0"; g.fillRect(-1.8, -8.4, 3.6, 2.2);
      const l = 1 - f / 36, px = (q) => 5.5 * q * q, py = (q) => -8.6 - 6.5 * q;
      g.lineCap = "round"; for (const [w, c] of [[2.4, "#0c0414"], [1.2, "#e8c890"]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(0, -8.4); for (let q = 0.2; q <= 1; q += 0.2) g.lineTo(px(q * l), py(q * l)); g.stroke(); }
      const ex = px(l), ey = py(l), k = 1 + 0.35 * Math.sin(t / 22);
      dot(ex, ey, 3.4 * k, "#ff6a1880"); dot(ex, ey, 2 * k, "#ffd23f"); dot(ex, ey, 1, "#ffffff");
      g.strokeStyle = "#fff2b0"; g.lineWidth = 0.7; for (let n = 0; n < 5; ++n) { const w = (n * 2.4 + Math.floor(t / 45) * 1.7) % TAU; g.beginPath(); g.moveTo(ex + Math.cos(w) * 2.4, ey + Math.sin(w) * 2.4); g.lineTo(ex + Math.cos(w) * (4 + n % 3), ey + Math.sin(w) * (4 + n % 3)); g.stroke(); }
      g.restore();
    }
    function shard(i, t) {
      const cx = x(i) + 7, cy = y(i) + 5, n = peek(SHARD + i) & 3;
      g.save(); g.translate(cx, cy); g.globalAlpha = 0.5; dot(0, 0, 5.4, "#ff6a18"); g.globalAlpha = 1; g.rotate(peek(TURN + i) / 8 * TAU);
      const shape = [[[-5, -2], [3, -5], [5, 1], [-1, 4]], [[-4, -4], [5, -1], [1, 5]], [[-5, 0], [-1, -4], [5, -3], [2, 4]], [[-3, -5], [4, -2], [3, 4], [-4, 2]]][n];
      const path = (k) => { g.beginPath(); for (const [a, b] of shape) g.lineTo(a * k, b * k); g.closePath(); };
      g.fillStyle = "#0c0414"; path(1.2); g.fill(); g.fillStyle = "#505070"; path(0.85); g.fill(); g.fillStyle = "#ffb040"; path(0.36); g.fill(); g.restore();
    }
    function blast(b, t) {
      const q = (t - b.t) / 900; if (q >= 1) return;
      const cy = b.y - 8 - q * 12, grow = 1 - (1 - Math.min(1, q * 2.4)) ** 3;
      g.save(); g.globalAlpha = q < 0.12 ? 0.8 : 0; if (q < 0.12) dot(b.x, cy, 44 * (0.5 + q * 4), "#ffffff");
      for (const [c, m, n, last] of [["#3a2438", 1.12, 9, 1], ["#c83010", 0.96, 8, 0.75], ["#ff8a18", 0.74, 7, 0.6], ["#ffe060", 0.5, 6, 0.45], ["#ffffff", 0.27, 5, 0.3]]) {
        if (q > last) continue; g.globalAlpha = Math.min(1, (last - q) * 5);
        dot(b.x, cy, 19 * grow * m, c); for (let k = 0; k < n; ++k) { const w = k / n * TAU + m * 3, l = 19 * grow * m; dot(b.x + Math.cos(w) * l, cy + Math.sin(w) * l * 0.85, (8.5 - k % 3) * grow * (m + 0.35), c); }
      }
      g.restore();
    }

    function shadows() {
      const s = peek(0x678);
      g.fillStyle = "#0a041450";
      for (let i = 0; i < (s === BALLS ? 4 : 10); ++i) if (on(i) && !(s === BOMBS && peek(STAGE + i) === 5)) { const far = Math.max(0, 185 - y(i)); g.beginPath(); g.ellipse(x(i) + 7.5, 193, Math.max(2.5, 7.5 - far * 0.045), 2.4, 0, 0, TAU); g.fill(); }
    }
    function things(t) {
      const s = peek(0x678);
      if (s === BALLS) { shield(t); for (let i = 0; i < 4; ++i) if (on(i)) ball(x(i) + 7, y(i) + 6, peek(TYPE + i), peek(TURN + i), !!(on(i) & 0x20), i, t); }
      else { for (const b of blasts) if (b) blast(b, t); for (let i = 0; i < 10; ++i) if (on(i)) (peek(STAGE + i) === 6 ? shard : bomb)(i, t); }
    }
    return { look, shadows, things, running, count: () => peek(0x69c) };
  }
  return { start, BALLS, BOMBS };
})();
