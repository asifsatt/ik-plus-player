// Arcade mode: one against one up a ladder of six, with energy bars, rounds and
// knock-outs. IK+ itself still does the fighting, every move and hit; this keeps
// the score its own way and draws everything afresh (art.js, stages.js).
"use strict";
const Arcade = (() => {
  const MODE = 5, K = 3;                                      // K: dots of a fighter to one of the game's pixels
  const X = 0x680, LEFT = 0x683, POSE = 0x67d, STRUCK = 0x80b, FALLEN = 0x814, STRIKING = 0x817, DOING = 0x7fc;
  const FREE = [0, 1, 2, 3, 59, 12], LYING = 43, CHEER = 24;
  const YOU = { name: "YOU", skin: "#e8a070", suit: "#e6e6f0", hair: "#2c2038", belt: "#d02030", band: "#f04040" };
  // skill: the game's own level of thinking (0 to 5) and how often it answers an attack (5 most); hurts: how hard it hits
  const RIVALS = [
    { name: "RENZO", from: "Harbour", stage: "harbour", skill: 0, guard: 0, hurts: 0.7, skin: "#d89060", suit: "#d03028", hair: "#181828", belt: "#282838", band: "#f8d040" },
    { name: "MIRA", from: "Garden hall", stage: "dojo", skill: 1, guard: 1, hurts: 0.8, skin: "#c07848", suit: "#2f9a5a", hair: "#702818", belt: "#f0d050", band: "#fff0d0" },
    { name: "TOLK", from: "Night temple", stage: "temple", skill: 2, guard: 2, hurts: 0.9, skin: "#8c5434", suit: "#e8a028", hair: "#141018", belt: "#5c2080", band: "#5c2080" },
    { name: "ISKA", from: "Garden hall", stage: "dojo", skill: 3, guard: 3, hurts: 1, skin: "#f0b890", suit: "#3a60c8", hair: "#d8a840", belt: "#f0f0f0", band: "#f0f0f0" },
    { name: "BRAM", from: "Harbour", stage: "harbour", skill: 4, guard: 4, hurts: 1.1, skin: "#b87048", suit: "#8c3aa8", hair: "#b0b0c0", belt: "#40d0c0", band: "#40d0c0" },
    { name: "MASTER KURO", from: "Night temple", stage: "temple", skill: 5, guard: 5, hurts: 1.25, skin: "#d8a078", suit: "#34343f", hair: "#e8e8f0", belt: "#e02828", band: "#e02828" },
  ];
  const HARM = { 2: 16, 4: 15, 5: 17, 6: 15, 9: 28, 0xa: 28, 0xb: 18, 0xc: 22, 0xd: 21, 0xe: 26, 0xf: 28, 0x10: 27 };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = (t) => 1 - (1 - clamp(t, 0, 1)) ** 3;

  function start(view, settings) {
    const { peek, poke } = view, W = 960, H = 600;
    const canvas = document.createElement("canvas"); canvas.id = "arcade"; canvas.width = W; canvas.height = H; canvas.hidden = true;
    view.canvas.after(canvas);
    let g = canvas.getContext("2d", { alpha: false }), posted = "";
    const plaque = Object.assign(document.createElement("canvas"), { width: W, height: 96 }).getContext("2d");
    const inMatch = () => view.inMatch() || view.keyboard();                                 // the match goes on behind the Amiga keyboard
    const on = () => settings.practice === MODE;
    // Graphics: 16-bit, for the match itself and for practice. Between fights too, up to the title and score table.
    const RED = { ...RIVALS[0], suit: "#d02c28", belt: "#ee66ee", band: "#ee66ee" }, BLUE = { name: "BLUE", skin: "#c88050", suit: "#2c58d0", hair: "#141420", belt: "#f0d040", band: "#f0d040" };
    const small = () => inMatch() && [Bonus.BALLS, Bonus.BOMBS].includes(peek(0x678));   // a bonus game
    const skin = () => settings.graphics === 2 && !on() && (ready() || small() || verdict());
    const verdict = () => inMatch() && [3, 4].includes(peek(0x678));                    // the fight is over: the old master has his say
    const who = (i) => on() ? (i ? foe : YOU) : [YOU, RED, BLUE][i];
    const digits = new Map(), scores = ["0", "0", "0"];                         // read off the game's own top lines
    const marks = [0, 0, 0];
    const SENSEI = { name: "SENSEI", skin: "#d8a078", suit: "#f0ece0", hair: "#e8e8f0", belt: "#282030", band: "#282030" };
    const game = Bonus.start(view, g, (...a) => print(...a));
    const SCENES = ["harbour", "temple", "dojo", "market", "neon", "snow", "savanna"], every = () => 7 + Pictures.count, stageOf = (i) => Pictures.stage(i - 7) || Stages.get(SCENES[i % 7]);   // the painted ones, then the player's own pictures
    let spot = Pictures.count ? 7 + Math.floor(Math.random() * Pictures.count) : Math.floor(Math.random() * 7), chosen = settings.scene, outfit = -1, playing = false, dressed = false;

    // ---- pictures of the poses, made as they are needed and ahead of time
    const poses = new Map(), made = new Map(); let ahead = [];
    let loaded = false;                                        // the game has put its poses in place by its first fight
    const pose = (p, left) => { const k = p * 2 + left; if (!poses.has(k)) poses.set(k, Art.decode(peek, p, left)); return poses.get(k); };
    function picture(who, p, left) {
      if (!loaded) return null;
      if (!made.has(who)) made.set(who, new Map());
      const m = made.get(who), k = p * 2 + left;
      if (!m.has(k)) { const px = pose(p, left); m.set(k, px && Art.bake(px, who, K)); }
      const pic = m.get(k); if (pic && who === YOU && pic.tied !== YOU.belt) Art.tie(pic, YOU.belt);
      return pic;
    }
    // Your belt, by the game's own rule: the points, in hundreds, that each colour takes.
    const BELTS = [[0x500, "#24242e"], [0x380, "#a05818"], [0x260, "#a828a8"], [0x180, "#48d048"], [0x100, "#f6dc28"], [0, "#ffffff"]];
    const belt = () => { const n = peek(0x7d6) << 8 | peek(0x7d7); YOU.belt = YOU.band = BELTS.find(([least]) => n >= least)[1]; };
    const OFTEN = [0, 1, 2, 3, 59, 12, 58, 32, 33, 5, 13, 7, 14, 22, 69, 23, 6, 16, 15, 20, 17, 18, 40, 41, 42, 43, 34, 54, 55, 56, 57, 44, 45, 46, 47, 24, 60, 61, 28, 29, 30, 31, 8, 9, 10, 11, 4, 21, 35, 36, 37, 38, 39, 19, 25, 26, 27, 62, 63, 64, 65, 66, 67, 68];
    const prepare = (who, lead) => { ahead = ahead.filter((a) => a[0] === YOU); for (const p of OFTEN) for (const l of [lead, 1 - lead]) ahead.push([who, p, l]); };
    const bakeSome = (ms) => { if (!loaded) return; const end = performance.now() + ms; while (ahead.length && performance.now() < end) { const a = ahead.shift(), m = made.get(a[0]); if (!(m && m.has(a[1] * 2 + a[2]))) picture(...a); } if (!ahead.length && loaded) readySome(end - performance.now()); };

    // ---- the way from one pose to the next, worked out once for each pair
    const ways = new Map(), PACE = 92;                         // PACE: ms a change of pose takes; the game changes them every 100
    const way = (p, l, q, r) => { const k = (p * 2 + l) * 256 + q * 2 + r; if (!ways.has(k)) { const a = pose(p, l), b = pose(q, r); ways.set(k, a && b ? Tween.match(a, b) : null); } return ways.get(k); };
    // The changes a fight is made of, readied while there is time.
    const PAIRS = [[13, 0], [0, 58], [0, 1], [5, 0], [0, 13], [1, 2], [58, 0], [60, 61], [61, 62], [2, 3], [5, 22], [33, 32], [32, 33], [33, 0], [0, 60], [16, 6], [6, 13], [22, 69], [69, 23], [23, 5], [15, 20], [20, 15], [15, 0], [13, 7], [7, 14], [14, 7], [7, 13], [3, 59], [59, 12], [40, 41], [41, 42], [42, 43], [29, 30], [30, 31], [31, 8], [8, 9], [9, 10], [10, 11], [11, 4], [4, 28], [0, 12], [0, 5], [48, 49], [49, 48], [48, 0], [12, 0], [28, 5], [12, 59], [0, 33], [25, 27], [27, 26], [0, 29], [43, 57], [57, 56], [56, 54], [54, 55], [55, 34], [17, 18], [18, 17], [17, 0], [26, 0], [34, 0], [44, 45], [45, 46], [46, 47], [0, 40], [47, 53], [53, 52], [52, 34], [0, 17], [1, 0], [13, 21], [21, 13], [0, 25], [59, 3], [3, 2], [2, 1], [0, 44], [34, 58], [65, 66], [66, 67], [67, 68], [68, 66], [66, 65], [65, 0], [0, 65], [13, 60], [1, 25], [2, 0], [33, 58], [2, 5], [1, 22], [22, 40], [3, 0], [3, 58], [1, 12], [59, 0], [5, 17], [58, 44], [59, 13], [0, 15], [13, 6], [6, 16], [12, 1], [59, 5], [59, 44], [5, 33], [13, 58], [26, 40], [12, 29], [34, 25], [12, 40], [22, 23], [23, 22], [22, 5], [13, 5], [3, 1], [34, 13], [1, 58], [34, 29], [28, 65]];
    let soon = [];
    const readySome = (ms) => { const end = performance.now() + ms; while (soon.length && performance.now() < end) way(...soon.shift()); };

    // ---- the fight
    let rival = 0, round = 1, wins = [0, 0], health = [100, 100], shown = [100, 100], score = 0, clock = 60, phase = "off", since = 0, foe = RIVALS[0], over = -1, perfect = false, called = false, tick = 0;
    const tally = { changes: 0, between: 0, not: {} };
    let cost = 0, sparks = [], words = [], held = 0, blow = [0, 0], down = [false, false], ghosts = [], flash = 0, best = 0;
    const seen = [0, 1, 2].map(() => ({ p: 0, left: 0, x: 0, off: 0, t: 0, mid: 0 }));
    try { best = +localStorage.getItem("ikplus-arcade") || 0; } catch {}
    const turn = (p, t) => { phase = p; since = t; heard = 0; settings.still = p !== "fight"; };
    const EXTRA = { 1: Bonus.BALLS, 3: Bonus.BOMBS }, ENOUGH = { 5: 20, 7: 12 }, ALL = { 5: 64, 7: 32 };   // the fight a bonus round follows; how many come; how many IK+ sends
    let heard = 0, extra = null;
    const cue = (n, name) => { if (heard < n) heard = n; };
    const ready = () => inMatch() && view.playing();
    function meet(n, t) { rival = n; foe = RIVALS[n]; for (const r of RIVALS) if (r !== foe) made.delete(r); round = 1; wins = [0, 0]; prepare(foe, 1); turn("versus", t); }
    function begin(t) { health = [100, 100]; shown = [100, 100]; clock = 60; over = -1; sparks = []; words = []; ghosts = []; called = false; turn("intro", t); }
    const settled = () => [0, 1].every((i) => !peek(STRUCK + i) && !peek(FALLEN + i) && FREE.includes(peek(POSE + i)));
    function places() { poke(X, 38); poke(X + 1, 100); if (FREE.includes(peek(POSE))) poke(LEFT, 0); if (FREE.includes(peek(POSE + 1))) poke(LEFT + 1, 1); }

    function finish(t) {                                       // the round is decided: over is the winner, or 2 for a draw
      over = health[0] === health[1] ? 2 : health[0] > health[1] ? 0 : 1; perfect = over < 2 && health[over] === 100;
      if (over < 2) ++wins[over]; else { ++wins[0]; ++wins[1]; if (wins[0] > 1 && wins[1] > 1) wins[0] = wins[1] = 1; }
      if (over === 0) { score += 1000 + clock * 50 + (perfect ? 5000 : 0); }
      turn("over", t);
    }
    function next(t) {
      if (wins[0] >= 2) { if (EXTRA[rival]) { extra = { kind: EXTRA[rival], hits: 0, sent: 0, begun: 0, all: false }; turn("bonus", t); } else if (rival + 1 < RIVALS.length) meet(rival + 1, t); else turn("champion", t); }
      else if (wins[1] >= 2) turn("continue", t);
      else { ++round; begin(t); }
    }
    function keep() { if (score > best) { best = score; try { localStorage.setItem("ikplus-arcade", best); } catch {} } }

    const keepers = () => { for (let i = 0; i < 3; ++i) poke(0x7d2 + i, 0); poke(X + 2, 212); };   // the game's own match never ends
    function fight(t) {
      keepers(); poke(0x83d, foe.skill); poke(0x8ff, foe.guard); poke(0x900, Math.max(1, foe.guard));
      for (const i of [0, 1]) {
        if (peek(STRIKING + i)) blow[i] = peek(DOING + i);
        const hit = !!peek(STRUCK + i);
        if (hit && !down[i] && phase === "fight") {
          const from = 1 - i, harm = Math.round((HARM[blow[from]] || 16) * (from ? foe.hurts : 1));
          health[i] = Math.max(0, health[i] - harm);
          const big = harm > 20 || !health[i], a = seen[i], x = a.x + (seen[from].x - a.x) * 0.25, y = 128 + Math.random() * 22;
          sparks.push({ x, y, t, big, turn: Math.random() * 3 }); held = t + (big ? 150 : 90); if (!health[i]) { flash = t; held = t + 420; }
          if (!from) { score += harm * 20; words.push({ text: "+" + harm * 20, x, y: y - 8, t }); }
          if (!health[i]) finish(t);
        }
        down[i] = hit;
      }
    }

    // Anything pressed moves the between screens on.
    function pressed(e) {
      if (!on() || phase === "off" || e.target.closest && e.target.closest("#tools, #panel")) return;
      const t = performance.now(), after = t - since;
      if (phase === "versus" && after > 1200 && ready()) begin(t);
      else if (phase === "continue" && after > 700) { score = 0; meet(rival, t); }
      else if ((phase === "gameover" || phase === "champion") && after > 1500) { score = 0; meet(0, t); }
    }
    addEventListener("pointerdown", pressed, true); addEventListener("keydown", (e) => { if (!e.repeat) pressed(e); }, true);

    // A bonus round: IK+ is sent into its own game, and cannot cost a fight.
    function bonus(t) {
      const s = peek(0x678), after = t - since;
      if (phase === "bonusover") { if (after > 3400 && ready()) meet(rival + 1, t); return; }
      if (!extra.begun) {
        if (s === 1 && inMatch()) { keepers(); if (after < 900) places(); else if (after > 1700 && (settled() || after > 5000)) poke(0x678, extra.kind); }
        else if (s === extra.kind) { extra.begun = t; settings.still = false; }
      } else if (s === extra.kind) {
        settings.still = false;
        if (game.running()) {
          if (peek(0x69c) >= ENOUGH[extra.kind] && peek(0x69c) < ALL[extra.kind]) { extra.sent = ENOUGH[extra.kind]; poke(0x69c, ALL[extra.kind]); }
          else if (peek(0x69c) < ALL[extra.kind]) extra.sent = peek(0x69c);
          extra.all = !!peek(0x69d) && !peek(0x6a5);
        }
      } else if (s === 1) { if (extra.all) score += 5000; turn("bonusover", t); }
      else if (s !== extra.kind) meet(rival + 1, t);
    }
    function step(t) {
      const after = t - since;
      dressed = false;
      if (phase === "bonus" || phase === "bonusover") return bonus(t);
      if (small() && game.running() && !peek(0x6a5)) poke(0x6a5, 1);   // left over from practice: end it
      if (phase === "off") { score = 0; ahead = []; prepare(YOU, 0); ahead.length && meet(0, t); }
      if (!ready()) { if (!["versus", "continue", "gameover", "champion"].includes(phase)) meet(rival, t); return; }
      if (!loaded) { loaded = true; soon = PAIRS.flatMap(([p, q]) => [[p, 0, q, 0], [p, 1, q, 1]]); since = Math.max(since, t - 1500); }
      fight(t);
      if (phase === "versus") { if (after > 3600 && (ahead.length < 60 || after > 9000)) begin(t); }
      else if (phase === "intro") { if (after < 700) { places(); if (!settled() && after > 600) since = t - 600; } if (after > 2400) { turn("fight", t); tick = t; } }
      else if (phase === "fight") { if (t - tick >= 1000) { tick += Math.max(1000, Math.floor((t - tick) / 1000) * 1000); if (--clock <= 0) { clock = 0; finish(t); } } }
      else if (phase === "over") { if (after > (perfect ? 4900 : 4300)) next(t); }
      else if (phase === "continue") { if (after > 10500) { keep(); turn("gameover", t); } }
      if (phase === "champion") keep();
    }

    // ---- drawing
    const LOWER = 24;                                          // the scenery stands this much lower than it was painted
    let front = 0; const struck = [false, false, false];
    let cam = 160, zoom = 1.2, was = 0, thisFrame = -1, lastNew = 0;
    const shadow = (x, wide) => { g.fillStyle = "#0a041460"; g.beginPath(); g.ellipse(x, 191, Math.max(9, wide * 0.52), 3.6, 0, 0, 7); g.fill(); };
    function look(i, t) {                                      // where fighter i is now, in the game's pixels
      const s = seen[i], frozen = on() && over >= 0 && phase === "over" && t - since > 260;
      let p = peek(POSE + i), left = peek(LEFT + i) ? 1 : 0, x = 2 * peek(X + i) - 32;
      if (frozen && over !== 2) {                              // the loser stays down, the winner celebrates
        if (i !== over) { if (p === LYING || p === 47 || s.stay) { if (!s.stay) s.stay = [p, left, x]; [p, left, x] = s.stay; } }
        else if (t - since > 1300 && (FREE.includes(p) || s.stay)) { if (!s.stay) s.stay = [CHEER, left, x]; [p, left, x] = s.stay; }
      } else if (phase !== "over") s.stay = null;
      if (p >= 70 && !on() && s.last) return s.last;           // the old master, drawn for a moment in a fighter's place
      const pic = picture(who(i), p, left); if (!pic) return s.last || null;
      const before = s.last, wasP = s.p, wasLeft = s.left;
      const mid = x + pic.box.mid;
      if (p !== s.p || left !== s.left || x !== s.px) {
        const now = s.mid + s.off * clamp(1 - (t - s.t) / 100, 0, 1), d = now - mid;
        const spinning = [8, 9, 10, 11, 4, 28, 29, 30, 31, 16, 18, 24, 66, 67, 68].includes(p);
        if (spinning && s.last && on()) ghosts.push({ ...s.last, move: null, t, i });
        s.off = Math.abs(d) < 46 ? d : 0; s.t = t;
        s.move = null;
        if (settings.motion === 0 && before && Math.abs(d) < 46 && (p !== wasP || left !== wasLeft) && before.i === i && !(t < held)) { const m = way(wasP, wasLeft, p, left); if (m) s.move = { m, A: before.pic, B: pic }; }
        if (p !== wasP) { ++tally.changes; if (s.move) ++tally.between; else tally.not[wasP + ">" + p] = Math.round(d); }
        s.p = p; s.left = left; s.px = x; s.mid = mid;
      }
      const slide = s.off * clamp(1 - (t - s.t) / 100, 0, 1);
      s.x = mid + slide;
      const f = { pic, x: x + slide + pic.x, y: Art.TOP + 96 + pic.y, i, wide: pic.box.hi - pic.box.lo, mid: s.x, left };
      const q = (t - s.t) / PACE;
      if (s.move && q < 1 && q >= 0) {
        const { m, A, B } = s.move, z = Tween.draw(i, A, B, m, q), mix = (a, b) => a + (b - a) * q;
        f.move = z; f.mx = s.mid + s.off * (1 - q) - z.R; f.my = Art.TOP + 96 + mix(m.ca[1], m.cb[1]) + 0.5 - z.R;
        f.mx += 0.5; f.wide = mix(A.box.hi - A.box.lo, f.wide); f.mid = s.x = s.mid + s.off * (1 - q);
        if (A.box.head && B.box.head) f.head = [f.mid + mix(A.box.head[0] - A.box.mid, B.box.head[0] - B.box.mid), Art.TOP + 96 + mix(A.box.head[1], B.box.head[1])];
      } else s.move = null;
      return s.last = f;
    }
    const stamp = (f) => f.move ? g.drawImage(f.move.canvas, f.mx, f.my, f.move.R * 2, f.move.R * 2) : g.drawImage(f.pic.image, f.x, f.y, f.pic.image.width / K, f.pic.image.height / K);
    // The ends of the headband, trailing behind.
    function ribbon(f, t) {
      const h = f.pic.box.head; if (!h) return;
      const band = who(f.i).band, dir = f.left ? 1 : -1, x = (f.head ? f.head[0] : f.x - f.pic.x + h[0]) + dir * 7, y = f.head ? f.head[1] : f.y - f.pic.y + h[1], v = clamp((seen[f.i].off * (1 - Math.min(1, (t - seen[f.i].t) / 100))) * -dir * 0.12, -1, 2);
      for (const [k, c] of [[0, "#1a0a1e"], [1, band]]) for (const e of [0, 1]) {
        g.strokeStyle = c; g.lineWidth = k ? 1.5 : 2.7; g.lineCap = "round"; g.beginPath(); g.moveTo(x, y);
        for (let q = 1; q <= 5; ++q) g.lineTo(x + dir * q * (2.1 + v * 0.4), y + q * (1.3 + e * 0.9 - v * 0.3) + Math.sin(t / 130 - q * 0.9 + e + f.i) * q * 0.34);
        g.stroke();
      }
    }
    function burst(s, t) {
      const q = (t - s.t) / (s.big ? 330 : 230); if (q > 1) return false;
      g.save(); g.translate(s.x, s.y); g.rotate(s.turn);
      const r = (s.big ? 34 : 22) * (0.45 + ease(q) * 0.75);
      for (const [c, m] of [["#ff6a18", 1], ["#ffd23f", 0.74], ["#ffffff", 0.45]]) {
        g.fillStyle = c; g.globalAlpha = 1 - q * q; g.beginPath();
        for (let k = 0; k < 20; ++k) { const a = k / 20 * Math.PI * 2, l = r * m * (k & 1 ? 0.34 : 0.75 + 0.35 * Math.sin(k * 5.1 + s.turn * 9)); g.lineTo(Math.cos(a) * l, Math.sin(a) * l); }
        g.fill();
      }
      g.fillStyle = "#fff2b0"; for (let k = 0; k < 9; ++k) { const a = k * 2.4 + s.turn, l = r * (0.5 + q * 1.5); g.fillRect(Math.cos(a) * l, Math.sin(a) * l + q * q * 14, 2, 2); }
      g.restore(); return true;
    }
    function scene(t, now, fighters, more) {
      const stage = stageOf(settings.scene ? settings.scene - 1 : spot), dots = Stages.W / 320;
      const layer = (name, p, y0, y1) => {                     // p: how much of the camera's movement it follows
        const z = 1 / (1 - p * (1 - 1 / zoom)), c = 160 + (cam - 160) * p, k = 3 * z, base = 600 - 200 * k;
        g.setTransform(k, 0, 0, k, 480 - c * k, base);
        if (stage.up) { g.drawImage(stage[name], 0, 0, 640, stage[name].height, 0, LOWER - stage.up / 2, 320, stage[name].height / 2); return; }   // a picture reaches the top by itself
        g.drawImage(stage[name], 0, 0, 640, 2, 0, y0 - 4, 320, LOWER + 5);
        g.drawImage(stage[name], 0, y0 * dots, 640, (y1 - y0) * dots, 0, y0 + LOWER, 320, y1 - y0);
        if (stage.moving && name !== "near") { g.translate(0, LOWER); g.scale(1 / dots, 1 / dots); stage.moving(g, t / 1000, name); }
      };
      g.imageSmoothingEnabled = false;
      if (stage.picture) layer("far", 0.72); else { layer("far", 0.45, 0, 135); layer("mid", 0.72, 0, 136); }
      // The floor slides line by line, the near edge fastest.
      const k = 3 * zoom, base = 600 - 200 * k, top = Stages.FLOOR / dots + LOWER, mz = 3 / (1 - 0.72 * (1 - 1 / zoom)), my = 600 - 200 * mz + top * mz;
      const rows = 44;
      for (let r = 0; r < rows; ++r) {
        const a = r / rows, y = my + (600 - my) * a, h = (600 - my) / rows + 1, p = 0.72 + 0.28 * Math.min(1, a * 1.12), z = 3 / (1 - p * (1 - 1 / zoom)), c = 160 + (cam - 160) * p;
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.drawImage(stage.near, 0, Stages.FLOOR + a * 132, 640, 3, 480 - c * z, y, 320 * z, h);
      }
      g.fillStyle = stage.tint; g.fillRect(0, 0, W, H);
      g.setTransform(k, 0, 0, k, 480 - cam * k, base);
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "medium";
      for (const f of fighters) shadow(f.mid, f.wide); if (more && !more.plain) game.shadows();
      ghosts = ghosts.filter((s) => t - s.t < 260);
      for (const s of ghosts) { g.globalAlpha = 0.34 * (1 - (t - s.t) / 260); stamp(s); }
      g.globalAlpha = 1;
      // Whoever struck last stays in front: two fighters who overlap must not keep changing places.
      for (const i of [0, 1, 2]) { const s = !!peek(STRIKING + i); if (s && !struck[i]) front = i; struck[i] = s; }
      for (const f of [...fighters].sort((a, b) => (a.i === front) - (b.i === front))) { ribbon(f, t); stamp(f); }
      if (more) more(t);
      sparks = sparks.filter((s) => burst(s, t));
      words = words.filter((s) => t - s.t < 900);
      for (const s of words) { g.globalAlpha = 1 - ((t - s.t) / 900) ** 3; print(s.text, s.x, s.y - ease((t - s.t) / 900) * 12, 7, "center"); }
      g.globalAlpha = 1;
      g.setTransform(1, 0, 0, 1, 0, 0);
    }

    // Lettering: heavy, slanted, yellow into red with a dark edge.
    function print(text, x, y, size, align = "center", colours = ["#fffbd0", "#ffd23f", "#f0501c"], slant = -0.14) {
      g.save(); g.translate(x, y);
      g.font = `italic 900 ${size * 1.12}px ${FIGHTER}`; g.textAlign = align; g.textBaseline = "alphabetic"; g.lineJoin = "round";
      g.strokeStyle = "#1a0620"; g.lineWidth = size * 0.24; g.strokeText(text, 0, size * 0.05);
      const f = g.createLinearGradient(0, -size * 0.75, 0, 0); colours.forEach((c, i) => f.addColorStop(i / (colours.length - 1), c));
      g.fillStyle = f; g.fillText(text, 0, 0); g.restore();
    }
    const WHITE = ["#ffffff", "#ffffff", "#c8d0f0"];
    function face(who, x, y, size, left) {
      const pic = picture(who, 0, left); if (!pic || !pic.box.head) return;
      const [hx, hy] = pic.box.head, r = 11.5, sx = (hx + (left ? -2 : 2) - r - pic.x) * K, sy = (hy + 1.5 - r * 0.8 - pic.y) * K;
      const b = g.createLinearGradient(0, y, 0, y + size); b.addColorStop(0, "#4868b8"); b.addColorStop(1, "#1c1c58");
      g.fillStyle = "#1a0620"; g.fillRect(x - 5, y - 5, size + 10, size + 10); g.fillStyle = "#ffd23f"; g.fillRect(x - 3, y - 3, size + 6, size + 6); g.fillStyle = b; g.fillRect(x, y, size, size);
      g.save(); g.beginPath(); g.rect(x, y, size, size); g.clip(); g.imageSmoothingEnabled = false; const q = size / (2 * r * K); g.drawImage(pic.image, x - sx * q, y - sy * q, pic.image.width * q, pic.image.height * q); g.restore();
    }
    function bars(t) {
      const L = 356, y = 34, h = 26;
      for (const i of [0, 1]) {
        shown[i] += (health[i] - shown[i]) * (t < held + 350 ? 0 : 0.09);
        const x = i ? 480 + 46 : 480 - 46 - L, at = (v) => L * v / 100, low = health[i] <= 25 && Math.floor(t / 130) & 1;
        g.fillStyle = "#1a0620"; g.fillRect(x - 6, y - 6, L + 12, h + 12); g.fillStyle = "#fff"; g.fillRect(x - 3, y - 3, L + 6, h + 6); g.fillStyle = "#5c1018"; g.fillRect(x, y, L, h);
        g.fillStyle = "#fff"; g.fillRect(i ? x : x + L - at(shown[i]), y, at(shown[i]), h);
        const f = g.createLinearGradient(0, y, 0, y + h); (low ? ["#ffb0a0", "#ff3020", "#a01010"] : ["#fff8a0", "#ffd020", "#e08808"]).forEach((c, k) => f.addColorStop(k / 2, c));
        g.fillStyle = f; g.fillRect(i ? x : x + L - at(health[i]), y, at(health[i]), h);
        print(i ? foe.name : "YOU", i ? x + L - 58 : x + 58, y + h + 27, 21, i ? "right" : "left", WHITE);
        face(i ? foe : YOU, i ? x + L - 48 : x, y + h + 12, 48, i);
        for (let k = 0; k < 2; ++k) { const cx = i ? x + 14 + k * 28 : x + L - 14 - k * 28, cy = y + h + 21; g.fillStyle = "#1a0620"; g.beginPath(); g.arc(cx, cy, 11, 0, 7); g.fill(); g.fillStyle = wins[i] > k ? "#ffd23f" : "#4a3a58"; g.beginPath(); g.arc(cx, cy, 7.5, 0, 7); g.fill(); if (wins[i] > k) { g.fillStyle = "#fff8c0"; g.beginPath(); g.arc(cx - 2, cy - 2, 2.6, 0, 7); g.fill(); } }
      }
      print("KO", 478, y + 24, 30, "center", health[0] <= 25 || health[1] <= 25 ? ["#fff", "#ff5030", "#c01010"] : ["#fff", "#ff8050", "#c81818"]);
      print(String(clock).padStart(2, "0"), 480, y + 74, 42, "center", clock <= 10 ? ["#fff", "#ff6040", "#c01010"] : undefined, 0);
      print(String(score).padStart(6, "0"), 78, 22, 17, "left", WHITE, 0); print("BEST " + String(Math.max(best, score)).padStart(6, "0"), 882, 22, 17, "right", WHITE, 0);
    }
    const slam = (text, t0, t, size = 104, y = 300, c) => { const q = ease((t - t0) / 170); if (t < t0) return; g.globalAlpha = Math.min(1, q + 0.2); print(text, 480, y + size * 0.3, size * (1 + (1 - q) * 1.6), "center", c); g.globalAlpha = 1; };
    function rays(t, a, b) { g.fillStyle = a; g.fillRect(0, 0, W, H); g.fillStyle = b; for (let k = 0; k < 14; ++k) { const q = k / 14 * Math.PI * 2 + t / 5000; g.beginPath(); g.moveTo(480, 310); g.lineTo(480 + Math.cos(q) * 900, 310 + Math.sin(q) * 900); g.lineTo(480 + Math.cos(q + 0.22) * 900, 310 + Math.sin(q + 0.22) * 900); g.fill(); } }
    function body(who, p, left, x, foot, size) { const pic = picture(who, p, left); if (!pic) return; g.imageSmoothingEnabled = false; const w = pic.image.width / K * size, h = pic.image.height / K * size; g.drawImage(pic.image, x - (pic.box.mid - pic.x) * size, foot - h + Art.PAD * size, w, h); }
    function versus(t) {
      const q = ease((t - since) / 420), f = Math.floor(t / 260) % 4, idle = [0, 1, 2, 1][f];
      rays(t, "#241048", "#3a1a68");
      g.fillStyle = "#b82418"; g.beginPath(); g.moveTo(-20, 150); g.lineTo(520 * q, 110); g.lineTo(430 * q, 480); g.lineTo(-20, 520); g.fill();
      g.fillStyle = "#1c50b0"; g.beginPath(); g.moveTo(980, 120); g.lineTo(980 - 500 * q, 110); g.lineTo(980 - 550 * q, 480); g.lineTo(980, 510); g.fill();
      body(YOU, idle, 0, 230 - (1 - q) * 500, 478, 6.4); body(foe, idle, 1, 730 + (1 - q) * 500, 478, 6.4);
      slam("VS", since + 350, t, 120, 300);
      print("YOU", 40, 548, 44, "left", WHITE); print(foe.name, 920, 548, 44, "right", WHITE);
      print(`FIGHT ${rival + 1} OF ${RIVALS.length}`, 480, 62, 34); print(foe.from, 480, 96, 22, "center", WHITE);
      for (let k = 0; k < RIVALS.length; ++k) { const x = 480 + (k - 2.5) * 30; g.fillStyle = k < rival ? "#ffd23f" : k === rival ? "#ff5030" : "#6a5a88"; g.fillRect(x - 9, 572, 18, 10); }
      if (!ready()) { g.globalAlpha = 0.6 + 0.4 * Math.sin(t / 200); print("GET READY", 480, 548, 24, "center", WHITE); g.globalAlpha = 1; }
    }
    function banners(t) {
      const a = t - since;
      if (phase === "intro") { if (a > 500) cue(1, round < 3 ? "round" + round : "final"); if (a > 1750) cue(2, "fight"); }
      if (phase === "over") { if (a > 60) cue(1, clock ? "ko" : "timeup"); if (a > 1700) cue(2, over === 2 ? "draw" : over ? "lose" : "win"); if (a > 2900 && perfect) cue(3, "perfect"); }
      if (phase === "intro") { if (a > 500 && a < 1650) slam(round < 3 ? "ROUND " + round : "FINAL ROUND", since + 500, t, round < 3 ? 104 : 84); else if (a >= 1750) slam("FIGHT!", since + 1750, t, 124); }
      if (phase === "fight" && a < 260) slam("FIGHT!", since - 600, t, 124);
      if (phase === "over") {
        if (a < 1700) slam(clock ? "K.O." : "TIME UP", since + 60, t, clock ? 170 : 110, 290, ["#fff", "#ff6030", "#b01010"]);
        else { slam(over === 2 ? "DRAW" : over ? foe.name + " WINS" : "YOU WIN", since + 1700, t, over === 1 && foe.name.length > 7 ? 66 : 92, 270); if (perfect && a > 2900) slam("PERFECT!", since + 2900, t, 52, 370, WHITE); else if (over === 0 && a > 2300 && !perfect) print("TIME BONUS " + clock * 50, 480, 372, 30, "center", WHITE); }
      }
    }
    function after(t) {
      const a = t - since; if (a > 80) cue(1, { continue: "continue", gameover: "over", champion: "champion" }[phase]);
      if (phase === "continue") {
        rays(t, "#180c30", "#241446"); body(YOU, LYING, 0, 480, 520, 6);
        slam("CONTINUE?", since, t, 84, 150); slam(String(Math.max(0, 9 - Math.floor(a / 1000))), since + Math.floor(a / 1000) * 1000, t, 150, 300); print("Press any button", 480, 566, 26, "center", WHITE);
      } else if (phase === "gameover") {
        rays(t, "#100818", "#1c1028"); slam("GAME OVER", since, t, 100, 230); print("SCORE " + score, 480, 350, 40, "center", WHITE); print("BEST " + best, 480, 400, 30, "center", WHITE); if (a > 1500) print("Press any button for a new game", 480, 540, 26, "center", WHITE);
      } else {
        rays(t, "#b83818", "#d85820"); body(YOU, CHEER, 0, 480, 500, 6.5); slam("CHAMPION!", since, t, 104, 110); print("SCORE " + score, 480, 546, 34, "center", WHITE); if (a > 1500) print("Press any button to play again", 480, 584, 22, "center", WHITE);
      }
    }

    // ---- the bonus rounds, in arcade mode and in the match and practice
    let told = 0, hello = 0;
    let played = false; const stood = [null, null, null];
    function mini(t, dt) {
      const s = peek(0x678), going = game.running(), balls = s === Bonus.BALLS;
      for (const [what, x, y] of game.look(t)) {
        if (what === "hit") { sparks.push({ x, y, t, big: false, turn: Math.random() * 3 }); words.push({ text: on() ? "+500" : "+100", x, y: y - 10, t }); if (on() && extra) { ++extra.hits; score += 500; } }
        else if (what === "out") { const a = seen[peek(0x679)] || seen[0]; sparks.push({ x: a.x, y: 140, t, big: true, turn: 1 }); flash = t; }
      }
      // While the old master talks, the game now and then draws him in a fighter's place: the fighter is still there.
      if (told !== s) stood.fill(null);
      const fighters = [0, 1, 2].filter((i) => peek(0x609 + i)).map((i) => peek(POSE + i) < 69 ? stood[i] = look(i, t) : stood[i]).filter(Boolean);
      const k = 1 - 0.9 ** (dt / 16); zoom += (1 - zoom) * k; if (Math.abs(zoom - 1) < 0.004) zoom = 1; const half = 160 / zoom; cam = clamp(cam + (160 - cam) * k, half, 320 - half);
      if (told !== s) { told = s; hello = t; }
      if (!settings.practice && !settings.scene && t - hello > 1500) stageOf((spot + 1) % every());   // the next scene, made ready
      if (!going) hello = Math.max(hello, t - 400);
      const teach = going ? 1 - (t - hello - 400) / 350 : 1;    // the old master says what to do, then steps out
      scene(t, 0, fighters, (t) => {
        if (teach > 0) {
          const pic = picture(SENSEI, 70 + [0, 1, 2, 1][Math.floor(t / 260) % 4], 0) || picture(SENSEI, 70, 0);
          if (pic) { g.save(); g.globalAlpha = teach; g.translate(-(1 - teach) * 60, 0); g.drawImage(pic.image, 56 + pic.x, Art.TOP + 96 + pic.y, pic.image.width / K, pic.image.height / K); g.restore(); }
        }
        game.things(t);
      });
      if (t - flash < 160 && flash) { g.fillStyle = `rgba(255,255,255,${0.7 * (1 - (t - flash) / 160)})`; g.fillRect(0, 0, W, H); }
      if (teach > 0) {
        g.globalAlpha = clamp(teach, 0, 1);
        const lines = balls ? ["STOP THE BALLS", "WITH YOUR SHIELD"] : ["KICK THE BOMBS AWAY", "BEFORE THEY GO OFF"], w = balls ? 420 : 470;
        g.fillStyle = "#1a0620"; g.fillRect(96, 254, w + 12, 100); g.beginPath(); g.moveTo(190, 350); g.lineTo(214, 392); g.lineTo(240, 350); g.fill(); g.fillStyle = "#fff8e0"; g.fillRect(102, 260, w, 88); g.beginPath(); g.moveTo(198, 346); g.lineTo(215, 378); g.lineTo(232, 346); g.fill();
        g.fillStyle = "#b01828"; g.font = `italic 900 34px ${FIGHTER}`; g.textAlign = "center"; g.textBaseline = "alphabetic"; lines.forEach((l, i) => g.fillText(l, 102 + w / 2, 297 + i * 36, w - 24)); g.globalAlpha = 1;
      }
    }
    function tally2(t) {                                        // the arcade's own figures over a bonus round
      print("BONUS ROUND", 480, 44, 38); print(String(score).padStart(6, "0"), 78, 34, 24, "left", WHITE, 0);
      if (extra && extra.sent) print(`${extra.kind === Bonus.BALLS ? "BALL" : "BOMB"} ${extra.sent} OF ${ENOUGH[extra.kind]}`, 882, 34, 24, "right", WHITE, 0);
    }
    function card(t) {
      const a = t - since, balls = extra.kind === Bonus.BALLS;
      if (phase === "bonus") {
        rays(t, "#0c3c50", "#125a70"); slam("BONUS ROUND", since + 150, t, 92, 150); if (a > 150) cue(1, "bonus");
        body(YOU, balls ? 58 : 66, 0, 480, 500, 5.4); if (a > 700) slam(balls ? "SHIELD AND BALLS" : "BOMBS", since + 700, t, 52, 545, WHITE);
      } else {
        rays(t, "#0c3c50", "#125a70"); body(YOU, extra.all ? CHEER : 0, 0, 480, 540, 4.6);
        slam(extra.all ? "PERFECT!" : "BONUS", since + 100, t, 96, 110); if (extra.all && a > 100) cue(1, "perfect");
        if (a > 700) print(`${extra.hits} ${balls ? (extra.hits === 1 ? "BALL" : "BALLS") + " STOPPED" : (extra.hits === 1 ? "BOMB" : "BOMBS") + " KICKED"}`, 480, 220, 40, "center", WHITE);
        if (a > 1200) print(`+${extra.hits * 500 + (extra.all ? 5000 : 0)}`, 480, 282, 54);
      }
    }

    // ---- the match: a call at each round
    let bout = 0, bowed = false, call = 0, went = 0, bye = false, ended = false;
    const flag = document.createElement("div"); flag.id = "call"; flag.hidden = true; canvas.after(flag);   // for the HD and original pictures
    function rounds(t) {
      const s = peek(0x678), people = [0, 1, 2].some((i) => peek(0x609 + i));
      if (on() || settings.practice || !inMatch() || s === 8) { bout = 0; bowed = false; call = 0; bye = false; flag.hidden = true; return; }
      if (!people) { if (bye) { bye = false; ; } bout = 0; bowed = false; call = 0; flag.hidden = true; return; }
      const bow = s === 1 && [48, 49].includes(peek(POSE));
      if (s === 1 && bow && !bowed && t - went > 1500) { ++bout; bye = true; ended = false; call = t; went = 0; ; }
      if (bowed && !bow && call && !went) { if (s === 1) { went = t; ; } else call = 0; }
      bowed = bow;
      if (s === 3 && !ended) { ended = true; const d = [0, 1, 2].map((i) => peek(0x7d2 + i)); if (peek(0x609) && d[0] > d[1] && d[0] > d[2]) ; }
      const small = s === Bonus.BALLS || s === Bonus.BOMBS; if (small && small !== rounds.small) ; rounds.small = small;
      if (went && t - went > 850 || s !== 1) { call = 0; if (t - went > 1500) went = 0; }
      const text = !call ? "" : went ? "FIGHT!" : "ROUND " + bout;
      const plain = !canvas.hidden; if (flag.hidden !== (plain || !text)) flag.hidden = plain || !text;
      if (!flag.hidden) { if (flag.textContent !== text) flag.textContent = text; const r = view.canvas.getBoundingClientRect(); flag.style.left = r.left + "px"; flag.style.width = r.width + "px"; flag.style.top = r.top + r.height * 0.3 + "px"; flag.style.fontSize = r.width * 0.11 + "px"; }
    }
    const calls = (t) => { if (call) { if (went) slam("FIGHT!", went, t, 124, 250); else slam("ROUND " + bout, call, t, 104, 250); } };

    // What the old master says after a fight, read off the game's own picture: a
    // grey panel, with 5 lines of 8 dots to a letter as in the game's lettering.
    const PANEL = 0xffcccccc, LETTERS = 0x90fd - 0x43 * 5, codes = new Map();
    function letters() { if (codes.size) return; for (let c = 0x21; c < 0x5b; ++c) { if (c === 0x40) continue; const k = [0, 1, 2, 3, 4].map((r) => peek(LETTERS + c * 5 + r)).join(); if (k !== "0,0,0,0,0" && !codes.has(k)) codes.set(k, String.fromCharCode(c)); } }
    function speech() {
      const px = view.cells().now32; let from = 0, len = 0;
      for (let x = 0, n = 0; x < 320; ++x) { n = px[118 * 320 + x] === PANEL ? n + 1 : 0; if (n > len) { len = n; from = x - n + 1; } }
      if (len < 60) return null;
      letters(); const lines = [];
      for (let y = 118; y < 134; ++y) for (const tall of [1, 2]) {
        const line = []; let n = 0, odd = 0;
        for (let x = from + 2; x + 8 <= from + len; x += 8) {
          let ink = 0; const k = []; for (let r = 0; r < 5; ++r) { let b = 0; for (let q = 0; q < 8; ++q) { const c = px[(y + r * tall) * 320 + x + q]; if (c !== PANEL) { b |= 128 >> q; ink = c; } } k.push(b); }
          const c = codes.get(k.join()); if (c) ++n; else if (ink) ++odd; line.push([c || " ", ink]);
        }
        if (n > 1 && odd * 3 < n) { line.forEach((c, i) => { if (c[0] === "0" && [line[i - 1], line[i + 1]].some((d) => d && /[A-Z]/.test(d[0]))) c[0] = "O"; });   // one shape serves for both
          while (line.length && line.at(-1)[0] === " ") line.pop(); while (line.length && line[0][0] === " ") line.shift(); lines.push(line); y += 5 * tall; break; }
      }
      return lines.length ? lines : null;
    }
    // Where he stands: his shape laid over the picture, one colour to each colour number.
    function standing() {
      const px = view.cells().now32, a = pose(70, 0), top = Art.TOP; if (!a) return null; let best = 1e9, at = 0, all = 0; const spots = []; for (let o = 0; o < a.length; ++o) if (a[o] && (o * 7 + (o / 80 | 0)) % 3 === 0) spots.push([o % 80, o / 80 | 0, a[o]]);
      for (let x = -40; x < 300; ++x) { const seen = new Map(); let miss = 0; all = 0; for (const [sx, sy, c] of spots) { const q = x + sx, y = top + 96 + sy; if (q < 0 || q > 319 || y > 199) { ++miss; continue; } ++all; const o = px[y * 320 + q]; if (!seen.has(c)) seen.set(c, new Map()); const m = seen.get(c); m.set(o, (m.get(o) || 0) + 1); } let same = 0; for (const m of seen.values()) same += Math.max(...m.values()); miss += all - same; if (miss < best) { best = miss; at = x; } }
      return best < spots.length * 0.25 ? at : null;
    }
    const talk = { lines: null, x: 0, t: 0, read: 0, shown: 0 };
    function listen(t) {
      if (t - talk.read > 90) { talk.read = t; const l = verdict() ? speech() : null; if (l) { if (!talk.shown || !talk.lines) { const x = standing(); talk.x = x === null ? 100 : x; } talk.lines = l; talk.t = t; } }
      talk.shown = clamp(talk.shown + (t - talk.t < 200 && talk.lines ? 0.09 : -0.09), 0, 1); if (!verdict() && !talk.shown) talk.lines = null;
      if (talk.shown === 1 && !settings.scene && peek(0x678) === 4) stageOf((spot + 1) % every());   // the next scene, made while he talks
      return talk.shown > 0 && talk.lines;
    }
    function master(t) { const pic = picture(SENSEI, 70 + [0, 1, 2, 1][Math.floor(t / 260) % 4], 0) || picture(SENSEI, 70, 0); if (!pic) return; g.globalAlpha = talk.shown; g.drawImage(pic.image, talk.x + pic.x, Art.TOP + 96 + pic.y, pic.image.width / K, pic.image.height / K); g.globalAlpha = 1; }
    master.plain = true;
    function words2() {                                        // his words, in the bonus rounds' lettering
      const lines = talk.lines, high = 28 + lines.length * 34, pic = picture(SENSEI, 70, 0), sx = 480 + (talk.x + (pic ? pic.box.mid : 16) - cam) * 3 * zoom;
      const runs = lines.map((l) => { const out = []; for (const [c, ink] of l) { const last = out.at(-1); if (last && (c === " " || last[1] === ink)) last[0] += c; else out.push([c, ink]); } return out; });
      g.font = `italic 900 32px ${FIGHTER}`; g.textAlign = "left"; g.textBaseline = "alphabetic";
      const wide = runs.map((r) => r.reduce((n, [s]) => n + g.measureText(s).width, 0)), w = Math.max(200, ...wide) + 44, x = clamp(sx - w / 2, 14, W - w - 14), y = 346 - high, q = clamp(sx, x + 40, x + w - 40);
      g.globalAlpha = talk.shown; g.fillStyle = "#1a0620"; g.fillRect(x - 6, y - 6, w + 12, high + 12); g.beginPath(); g.moveTo(q - 25, 350); g.lineTo(q, 392); g.lineTo(q + 25, 350); g.fill(); g.fillStyle = "#fff8e0"; g.fillRect(x, y, w, high); g.beginPath(); g.moveTo(q - 17, 344); g.lineTo(q, 378); g.lineTo(q + 17, 344); g.fill();
      runs.forEach((r, i) => { let at = x + (w - wide[i]) / 2; for (const [s, ink] of r) { const R = ink & 255, G = ink >> 8 & 255, B = ink >> 16 & 255; g.fillStyle = R > 150 && B < 100 ? "#c81828" : B > 150 && R < 100 ? "#1c50c8" : R > 100 && R === G ? "#8a7a78" : "#2a1030"; g.fillText(s, at, y + 41 + i * 34); at += g.measureText(s).width; } });
      g.globalAlpha = 1;
    }

    // The match as IK+ plays it, in the new clothes.
    // The Hall of Fame, where a good score is given a name: read off the game's own table and written larger.
    const bits = (v) => { let n = 0; for (; v; v &= v - 1) ++n; return n; };
    const close = (k) => { let best = " ", d = 5; for (const [key, c] of codes) { const n = key.split(",").reduce((t, v, r) => t + bits(v ^ k[r]), 0); if (n < d) { d = n; best = c; } } return best; };   // a letter with a speck of the background in it
    const fame = { rows: null, t: 0, read: 0 };
    function table(t) {
      if (peek(0x678) !== 4) { fame.rows = null; return; }
      if (t - fame.read > 60) {
        fame.read = t; letters(); const px = view.cells().now32, rows = [];
        for (let y = 128; y <= 176; y += 8) {
          let s = ""; for (let x = 80; x < 296; x += 8) { const k = []; for (let r = 0; r < 5; ++r) { let b = 0; for (let q = 0; q < 8; ++q) { const c = px[(y + r) * 320 + x + q]; if (c === 0xffcccccc || c === 0xff00cccc) b |= 128 >> q; } k.push(b); } s += k.some(Boolean) ? codes.get(k.join()) || close(k) : " "; }
          rows.push(s);
        }
        const cut = (s, a, b) => s.slice(a, b).trim();
        if (/^P[O0]S/.test(rows[0])) { fame.t = t; fame.rows = rows.slice(1).map((s) => [cut(s, 0, 4), cut(s, 4, 10).replace(/0/g, "O").replace(/[^A-Z]/g, "."), cut(s, 10, 20).replace(/[^A-Z0-9]+/g, " ").replace(/0/g, "O"), cut(s, 20, 27).replace(/O/g, "0").replace(/\D/g, "")]).filter((r) => r[3]); }
      }
      if (!fame.rows || t - fame.t > 600) return;
      g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = "#140820e0"; g.fillRect(150, 128, 660, 420); g.fillStyle = "#ffd23f"; g.fillRect(150, 128, 660, 4); g.fillRect(150, 544, 660, 4);
      print("HALL OF FAME", 480, 182, 44);
      fame.rows.forEach((r, i) => { const y = 236 + i * 44, now = peek(0x609) && r[3] === scores[0]; [[r[0], 200, "right"], [r[1], 236, "left"], [r[2], 400, "left"], [r[3], 772, "right"]].forEach(([s, x, a]) => print(s, x, y, 30, a, now ? undefined : WHITE)); });
      print("Slide to change the letter, tap a button for the next", 480, 526, 21, "center", WHITE);
    }
    // The Amiga keyboard, key by key, over the match.
    let keys = null;
    function keyboard() {
      const cells = view.cells().frame; if (!keys) { keys = document.createElement("canvas"); keys.width = 360; keys.height = 288; }
      keys.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(cells.buffer, cells.byteOffset, cells.length * 4), 360, 288), 0, 0);
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingEnabled = false; g.globalAlpha = 0.9;
      for (let r = 0; r < 8; ++r) for (let c = 0; c < 11; ++c) { const x = 21 + 29 * c, y = r ? 62 + 21 * r : 58, h = r ? 20 : 19; g.drawImage(keys, x, y, 28, h, (x - 20) * 3, 84 + (r ? 21 * r : 0) * 3, 84, h * 3); }
      g.restore();
    }
    function match(t) {
      if (!loaded || !dressed) { if (!loaded) soon = PAIRS.flatMap(([p, q]) => [[p, 0, q, 0], [p, 1, q, 1]]); loaded = dressed = true; ahead = []; for (const p of OFTEN) for (const [w, l] of [[YOU, 0], [RED, 1], [BLUE, 1], [YOU, 1], [RED, 0], [BLUE, 0]]) if (w === YOU || settings.practice !== 1) ahead.push([w, p, l]); }
      const dt = Math.min(60, t - was); was = t; bakeSome(3);
      if (small()) { mini(t, dt); strip(); if (!settings.practice) print("BONUS ROUND", 480, 122, 36); return; }
      const talking = listen(t), there = settings.practice === 0 ? [0, 1, 2] : settings.practice === 2 ? [0, 1] : [0];
      const fighters = there.map((i) => look(i, t)).filter(Boolean);
      for (const i of there) {
        const hit = !!peek(STRUCK + i);
        if (hit && !down[i]) { sparks.push({ x: seen[i].x, y: 130 + Math.random() * 20, t, big: peek(STRUCK + i) > 1, turn: Math.random() * 3 }); }
        down[i] = hit;
      }
      if (fighters.length) {
        const m = fighters.map((f) => f.mid); if (talking) m.push(talk.x + 16); const a = Math.min(...m), b = Math.max(...m), k = 1 - 0.9 ** (dt / 16);
        zoom += (clamp(320 / (b - a + 100), 1, 1.4) - zoom) * k * 0.4; const half = 160 / zoom; cam = clamp(cam + (clamp((a + b) / 2, half, 320 - half) - cam) * k, half, 320 - half);
      }
      scene(t, 0, fighters, talking ? master : null);
      if (talking) words2();
      for (const i of there) {                                 // the points, as the game counts them, where it shows them
        const n = peek(0x8bb + i);
        if (n && !marks[i]) words.push({ text: "+" + parseInt(peek(0x83c).toString(16), 10) * 100, x: 2 * peek(0x8ca + i) - 21, y: peek(0x8cd + i) + 4, t });
        marks[i] = n;
      }
      calls(t); strip(); table(t);
    }
    function strip() {
      const px = view.cells().now32, ink = (x, y) => (px[y * 320 + x] & 0xffffff) !== 0;
      const number = (x0) => { let s = ""; for (let x = x0; x < x0 + 48; x += 8) { const k = []; for (let r = 9; r < 15; ++r) { let b = 0; for (let q = 0; q < 8; ++q) if (ink(x + q, r)) b |= 128 >> q; k.push(b); } const c = digits.get(k.join()); if (c !== undefined) s += c; } return s; };
      if (!digits.size) for (let c = 0; c < 10; ++c) digits.set([0, 1, 2, 3, 4, 5].map((r) => peek(0x8e9f + c * 8 + r)).join(), c);   // the figures of its top lines
      const lit = (x) => { const c = px[3 * 320 + x], R = c & 255, G = c >> 8 & 255, B = c >> 16 & 255; return R > 150 || Math.abs(R - B) > 30 || Math.abs(R - G) > 30; };
      const nums = [0, 1, 2].map((i) => number(i * 80)), dots = [0, 1, 2].map((i) => [0, 1, 2, 3, 4, 5].map((k) => lit(i * 80 + k * 8 + 1) + 2 * lit(i * 80 + k * 8 + 5))), time = peek(0x7df), low = time <= 0x10 && peek(0x678) === 1;
      nums.forEach((s, i) => { if (/^\d+$/.test(s)) scores[i] = s; });
      const now = [scores, dots, time, low, peek(0x7cf), document.fonts.check("italic 900 20px Fighter")].join();
      if (now !== posted) { posted = now; const screen = g; g = plaque; try { g.clearRect(0, 0, W, 96); poster(dots, time, low); } finally { g = screen; } }   // drawn afresh only when a figure changes
      g.drawImage(plaque.canvas, 0, 0);
    }
    function poster(dots, time, low) {
      const shade = g.createLinearGradient(0, 0, 0, 92); shade.addColorStop(0, "#12061ce0"); shade.addColorStop(0.7, "#12061c90"); shade.addColorStop(1, "#12061c00"); g.fillStyle = shade; g.fillRect(0, 0, W, 92);
      const LOOK = [["YOU", "#ffffff", ["#ffffff", "#ffffff", "#b8c4e8"]], ["RED", "#ff4030", ["#ffe0d0", "#ff6048", "#d01c20"]], ["BLUE", "#48a0ff", ["#e0f4ff", "#58b0ff", "#2060e0"]]];
      for (const i of [0, 1, 2]) {
        const x = 18 + i * 224;
        print(LOOK[i][0], x, 29, 25, "left", LOOK[i][2]); print(scores[i], x + 200, 72, 40, "right");
        for (let k = 0; k < 6; ++k) { const X = x + 88 + k * 20; g.fillStyle = "#1a0620"; g.beginPath(); g.arc(X, 20, 10, 0, 7); g.fill(); g.fillStyle = "#5a4868"; g.beginPath(); g.arc(X, 20, 7, 0, 7); g.fill(); g.fillStyle = i ? LOOK[i][1] : "#ffd23f"; const a = dots[i][k] & 1, b = dots[i][k] & 2; if (a || b) { g.beginPath(); g.arc(X, 20, 7, a ? Math.PI / 2 : -Math.PI / 2, a && b ? Math.PI * 2.5 : a ? Math.PI * 1.5 : Math.PI / 2); g.fill(); } }
      }
      print("TIME", 770, 29, 25, "center", WHITE); print(time.toString(16).padStart(2, "0"), 770, 78, 50, "center", low ? ["#fff", "#ff6040", "#c01010"] : undefined);
      print("LEVEL", 886, 29, 25, "center", WHITE); print(peek(0x7cf).toString(16), 886, 78, 50, "center");
    }

    let gap = 16.7, last = 0, load = 0, spent = 0, thin = 0, wait = 6000, paceT = 0, paceN = 0, odd = false;
    function draw(t) {
      requestAnimationFrame(draw);
      const began = performance.now();
      const plain = skin(), mine = on() || plain;
      if (!on()) { const p = view.playing(); if (!settings.practice && inMatch()) { if (!peek(0x609)) playing = true; else if (p && playing) { playing = false; spot = (spot + 1) % every(); played = false; }   // a new match, a new scene
        if (small()) played = true;                            // and another after every mini game
        else if (p && played) { played = false; spot = (spot + 1) % every(); } } }
      rounds(t);
      if (canvas.hidden === mine) { canvas.hidden = !mine; view.canvas.style.display = mine ? "none" : ""; }
      // Drawing must not hold the game back: where the device can't keep up, only every second picture is drawn.
      gap += (Math.min(100, t - (last || t)) - gap) * 0.05; last = t; load = load * 0.95 + spent * 0.05; spent = 0;
      // Only when the game itself falls behind its 50 steps a second.
      if (t - paceT > 1500) { const n = view.frame(), rate = (n - paceN) / (t - paceT) * 1000, long = t - paceT > 2500; paceN = n; paceT = t; if (!long && n > 200 && rate > 5) { if (rate < 45 && !thin) { thin = t; wait *= 2; } else if (thin && t - thin > wait && rate > 48.5) thin = 0; } }
      if (plain && thin && (odd = !odd)) return;
      if (!on()) { if (phase !== "off") { phase = "off"; settings.still = false; made.clear(); ahead = []; dressed = false; } if (plain && outfit !== settings.practice) { outfit = settings.practice; dressed = false; } if (plain) { belt(); match(t); if (view.keyboard()) keyboard(); spent = performance.now() - began; } return; }
      const between = phase === "bonus" || phase === "bonusover";
      if (view.frame() !== thisFrame || !ready() && !between) { thisFrame = view.frame(); lastNew = t; step(t); }
      else if (t - lastNew > 150) since += Math.min(100, t - was), tick += Math.min(100, t - was);  // the game is paused: so is this
      const dt = Math.min(60, t - was); was = t;
      bakeSome(phase === "versus" ? 14 : phase === "fight" ? 2 : 6);
      g.setTransform(1, 0, 0, 1, 0, 0);
      if (phase === "bonus" || phase === "bonusover") { if (phase === "bonus" && small()) { mini(t, dt); tally2(t); } else card(t); return; }
      if (phase === "versus" || !ready()) { if (["continue", "gameover", "champion"].includes(phase)) after(t); else versus(t); return; }
      if (["continue", "gameover", "champion"].includes(phase)) return after(t);
      const stopped = t < held;                                // a blow lands: everything holds for a moment
      const fighters = stopped && draw.last ? draw.last : [0, 1].map((i) => look(i, t)).filter(Boolean); draw.last = fighters;
      if (fighters.length === 2) {
        const a = fighters[0].mid, b = fighters[1].mid, want = clamp(320 / (Math.abs(a - b) + 112), 1.12, 1.5), k = 1 - 0.9 ** (dt / 16);
        zoom += (want - zoom) * k * 0.7; const half = 160 / zoom; cam += (clamp((a + b) / 2, half, 320 - half) - cam) * k; cam = clamp(cam, half, 320 - half);
      }
      scene(t, 0, fighters);
      if (t - flash < 160 && flash) { g.fillStyle = `rgba(255,255,255,${0.8 * (1 - (t - flash) / 160)})`; g.fillRect(0, 0, W, H); }
      bars(t); banners(t); cost = cost * 0.97 + (performance.now() - began) * 0.03;
      const fade = phase === "over" ? (t - since - (perfect ? 4600 : 4000)) / 300 : phase === "intro" ? 1 - (t - since) / 400 : 0;
      if (fade > 0) { g.fillStyle = `rgba(0,0,0,${Math.min(1, fade)})`; g.fillRect(0, 0, W, H); }
    }
    requestAnimationFrame(draw);
    addEventListener("settings", () => { if (settings.scene !== chosen) { if (!settings.scene) spot = (chosen + Math.floor(Math.random() * (every() - 1))) % every(); chosen = settings.scene; } if (!on()) settings.still = false; });
    const hush = () => { talk.shown = 0; talk.lines = null; };
    return { canvas, skin, ways: () => [...ways].map(([k, m]) => { if (!m) return null; const A = picture(YOU, k >> 9, k >> 8 & 1), B = picture(YOU, k >> 1 & 127, k & 1); return A && B && { k: [k >> 9, k >> 8 & 1, k >> 1 & 127, k & 1], m, A, B }; }).filter(Boolean), state: () => ({ drawn: seen.map((s) => s.last && [s.p, s.left, s.x, s.last.i, !!s.move, s.px]), ghosts: ghosts.length, front, said: talk.shown > 0 && talk.lines ? talk.lines.map((l) => l.map((c) => c[0]).join("")) : null, at: talk.x, spot: SCENES[settings.scene ? settings.scene - 1 : spot] || "picture" + ((settings.scene ? settings.scene - 1 : spot) - 6), phase, rival, round, wins, health, clock, score, ahead: ahead.length, zoom, cam, cost, thin: !!thin, load, tally, extra, bout, call: !!call, went: !!went }), set: (o) => { if (o.wins) wins = o.wins; if (o.health) health = o.health; if (o.clock) clock = o.clock; if (o.rival !== undefined) meet(o.rival, performance.now()); if (o.phase) turn(o.phase, performance.now()); } };
  }
  return { start, MODE };
})();
