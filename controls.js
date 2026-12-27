// Touch controls. "Move buttons": the left thumb walks and jumps, and each
// button does one IK+ move, whichever way the fighter faces. "Classic": the
// original joystick and Fire.
"use strict";
const Controls = (() => {
  const UP = 1, DOWN = 2, BACK = 4, FRONT = 8, FIRE = 16;
  // What each stick and Fire combination does in IK+, found by trying all 16.
  const MOVES = [
    ["turn", "Turn", "s", UP | BACK], ["special", "Special", "s", 0],
    ["punch1", "High punch", "p", UP | FRONT], ["kick1", "High kick", "", FIRE | DOWN | FRONT],
    ["punch2", "Mid punch", "p", DOWN | BACK], ["kick2", "Mid kick", "", FIRE | FRONT],
    ["sweep", "Sweep", "", DOWN], ["kick3", "Low kick", "", DOWN | FRONT],
  ];
  // The game looks at the stick every 5th frame, only when the fighter is free,
  // and cuts a move short if the stick is let go early. It also holds a kick for
  // as long as the stick is held. So a button holds the stick until the fighter
  // has started the move, then until it lands, and lets go: one tap, one move,
  // however long the thumb rests there. Moving the left thumb ends a move at once.
  const POSE = 0x67d, TURNING = 58, BLOCK = 19, RISING = 5, DOING = 0x7fc, FREE = [0, 1, 2, 3, 59, 12]; // the fighter's pose; standing and walking ones
  const LANDS = 11, AGAIN = 24, KEPT = 45, GIVE_UP = 60, STEP = 15, RIGHT = 131;       // frames; STEP: a tap's walk back
  const NAMES = new Map(MOVES.filter((m) => m[3]).map((m) => [m[3], m[1]]));
  for (const [k, n] of [[UP, "Jump"], [FIRE | UP, "Flying kick"], [FIRE | UP | FRONT, "Head butt"], [FIRE | DOWN, "Sweep behind"], [FIRE | DOWN | BACK, "Back kick"], [FIRE | BACK, "Somersault"], [FIRE | UP | BACK, "Split kick"]]) NAMES.set(k, n);

  function start(emu, parent, view, settings, settingRows, saves, changeSetting) {
    const press = (i, v) => emu.gameManager.simulateInput(0, i, v);
    const el = (tag, id, cls, into = parent) => { const e = document.createElement(tag); e.id = id; if (cls) e.className = cls; into.append(e); return e; };
    const steer = el("div", "steer", "zone"), hit = el("div", "hit", "zone");
    const tools = el("div", "tools"), hold = el("button", "hold", "", tools), opts = el("button", "opts", "", tools), looks = el("button", "looks", "", tools), backdrop = el("button", "scene", "", tools), keys = el("button", "keys", "", tools), panel = el("div", "panel");
    keys.textContent = "Keys"; opts.textContent = "Settings"; hold.textContent = "Pause"; panel.hidden = true; settingRows(panel);
    const ring = el("div", "ring", "", steer), fire = el("div", "fire", "", hit), acts = el("div", "acts", "", hit);
    const told = el("div", "told"); told.setAttribute("role", "status");
    ring.hidden = true; fire.textContent = "Fire";
    const buttons = new Map(MOVES.map((m) => { const b = el("div", "a-" + m[0], m[2], acts); b.textContent = m[1]; return [b, m]; }));

    // The ball game: the shield has six places, and stays where it was put. [name, the game's number for it, up, down, left, right]
    const pad = el("div", "pad", "", hit), SHIELD = [["Left high", 0, 1, 0, 1, 0], ["Right high", 4, 1, 0, 0, 1], ["Left mid", 1, 0, 0, 1, 0], ["Right mid", 5, 0, 0, 0, 1], ["Left low", 2, 0, 1, 1, 0], ["Right low", 6, 0, 1, 0, 1]];
    const places = new Map(SHIELD.map((s) => { const b = el("div", "s-" + s[1], s[1] < 4 ? "p" : "", pad); b.textContent = s[0]; return [b, s]; }));
    let aim = null, aimed = 0, balls = false;

    // ---- the joystick: fire, up, down, left, right are inputs 0, 4 to 7
    const held = [0, 0, 0, 0, 0], INPUT = [0, 4, 5, 6, 7];
    // After each move the fighter stands: a thumb still held over from it counts for nothing until it moves or lifts.
    let spent = null, px = 0, py = 0, moving = 0;            // the stick as it was then; the thumb's place; when a move by thumb began
    const spend = () => { spent = stick.some(Boolean) || finger !== null && settings.controls ? { stick: stick.join(), x: px, y: py } : null; };
    let tilt = null, stick = [0, 0, 0, 0], move = 0, finger = null, lit = null, began = 0, free = false, landed = 0, turning = null, next = null, thumb = null, stepping = false, before = 0;
    function send() {
      let want;
      if (aim) want = [0, ...aim.slice(2)];
      else if (move) {
        const left = view.facesLeft(), front = !!(move & FRONT), back = !!(move & BACK);
        want = [+!!(move & FIRE), +!!(move & UP), +!!(move & DOWN), +(left ? front : back), +(left ? back : front)];
      } else want = [finger !== null && settings.controls ? 1 : 0, ...stick];
      if ((spent || next) && !move && !aim && !balls && view.inMatch()) want = [0, 0, 0, 0, 0];
      if (settings.still && view.playing()) want = [0, 0, 0, 0, 0];                          // arcade mode, between rounds
      if (!settings.controls && !move && !balls && view.inMatch()) { want[2] = 0; if (want[3] || want[4]) want[1] = 0; } // walk or jump: no punches from the left thumb
      want.forEach((v, i) => { if (held[i] !== v) { held[i] = v; press(INPUT[i], v); } });
    }
    const special = (thumb) => {
      const [up, down, l, r] = thumb, left = view.facesLeft();
      if (down && (left ? r : l)) return FIRE | DOWN | BACK; // turn and back kick
      if (down && !l && !r) return FIRE | DOWN;           // turn and sweep
      if (up) return FIRE | UP | BACK;                    // split kick
      if (l || r) return FIRE | ((left ? l : r) ? UP | FRONT : BACK); // head butt, somersault
      return FIRE | UP;                                   // flying kick
    };

    // ---- left thumb: steers from where it lands
    let id = null, ox = 0, oy = 0, slid = false, empty = false, down = 0; const R = 44, TAP = 260;
    const place = () => { const b = steer.getBoundingClientRect(); ring.style.left = ox - b.left + "px"; ring.style.top = oy - b.top + "px"; };
    // Held sideways, the joystick has a place of its own beside the picture, and is always there.
    const sideways = matchMedia("(orientation: landscape) and (pointer: coarse)");
    const rest = () => { ring.hidden = !sideways.matches; ring.style.setProperty("--x", "0px"); ring.style.setProperty("--y", "0px"); };
    sideways.addEventListener("change", () => stop());
    const stop = () => { id = null; rest(); stick = [0, 0, 0, 0]; tilt = null; spent = null; send(); };
    const cancel = () => { next = null; if (move || turning !== null) done(); else light(null); spent = null; };
    const drag = (e) => {
      const was = stick.join(); px = e.clientX; py = e.clientY;
      let dx = e.clientX - ox, dy = e.clientY - oy; const n = Math.hypot(dx, dy);
      if (n > R) { ox += dx * (1 - R / n); oy += dy * (1 - R / n); dx *= R / n; dy *= R / n; place(); } // the centre follows, so turning back is quick
      const show = sideways.matches ? 0.8 : 1; ring.style.setProperty("--x", dx * show + "px"); ring.style.setProperty("--y", dy * show + "px");
      if (n >= 14) slid = true;
      const low = n >= 14 ? Math.atan2(dy, Math.abs(dx)) / Math.PI * 180 : 0; // diagonally down: only Special looks at it
      tilt = low > 22.5 && low < 67.5 ? [0, 1, +(dx < 0), +(dx > 0)] : null;
      if (n < 14) stick = [0, 0, 0, 0];
      else if (settings.controls || balls) {
        const d = (Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8; // 0 right, 2 down, 4 left, 6 up
        stick = [+(d >= 5 && d <= 7), +(d >= 1 && d <= 3), +(d >= 3 && d <= 5), +(d <= 1 || d === 7)];
      } else {
        const side = Math.abs(dx) >= Math.abs(dy) * 0.8; // four ways, favouring walking
        stick = side ? [0, 0, +(dx < 0), +(dx > 0)] : [+(dy < 0), +(dy > 0), 0, 0];
      }
      if (spent && stick.join() !== spent.stick && Math.hypot(px - spent.x, py - spent.y) > 10) spent = null;
      if (!settings.controls && !balls && stick.join() !== was && (stick[2] || stick[3]) && frames() - began > 5) cancel();
      send();
    };
    steer.addEventListener("pointerdown", (e) => { e.preventDefault(); id = e.pointerId; try { steer.setPointerCapture(id); } catch {} ox = e.clientX; oy = e.clientY; slid = false; down = e.timeStamp; ring.hidden = false; place(); drag(e); });
    steer.addEventListener("pointermove", (e) => { if (e.pointerId === id) drag(e); });
    for (const t of ["pointerup", "pointercancel", "lostpointercapture"]) steer.addEventListener(t, (e) => { if (e.pointerId === id) { stop(); if (t === "pointerup" && !slid) tapped(e); } });
    // A tap anywhere but on a button: a step back, out of whatever move is under way.
    // With the wall behind, stepping back would turn the fighter round.
    const cornered = () => { const x = view.peek(0x680); return view.facesLeft() ? x >= RIGHT : x <= 20; };
    function tapped(e) { if (!settings.controls && !balls && view.inMatch() && !cornered() && e.timeStamp - down < TAP) { cancel(); if (settling || busy()) { next = "back"; asked = frames(); send(); } else go("back"); } }

    // ---- right thumb
    // The button under the thumb, or the nearest one within reach of it.
    function nearest(e, among = buttons) {
      let best = null, d = 34;
      for (const b of among.keys()) {
        const r = b.getBoundingClientRect(), x = Math.max(r.left - e.clientX, 0, e.clientX - r.right), y = Math.max(r.top - e.clientY, 0, e.clientY - r.bottom), n = Math.hypot(x, y);
        if (n < d) { d = n; best = b; }
      }
      return best;
    }
    const naming = () => view.inMatch() && view.peek(0x678) === 4;   // a name for the Hall of Fame: plain Fire takes the letter
    // Title, demo and tables, before you are in a fight: every button is plain Fire, which starts the game.
    const plain = () => !view.inMatch() || naming() || view.peek(0x678) === 8 || !view.peek(0x609);
    const busy = () => !plain() && ![...FREE, RISING].includes(view.peek(POSE));
    let asked = 0, last = null;
    const light = (b) => { if (b === "back") b = null; if (lit) lit.classList.remove("on"); lit = b; if (b) b.classList.add("on"); };
    function done() { if (move && !stepping && view.inMatch()) spend(); move = 0; turning = null; light(next); send(); }
    const release = () => { finger = null; fire.classList.remove("on"); if (!move) send(); };
    const frames = () => emu.gameManager.getFrameNum();
    // Starts a button's move, or keeps it for when a turn under way is over.
    function go(b, thumb = tilt || stick) {
      const m = buttons.get(b);
      fired = b !== "back" && plain();
      light(b); began = frames(); landed = 0; stepping = b === "back";
      free = FREE.includes(view.peek(POSE)); before = view.peek(DOING);
      turning = null;
      if (b === "back") move = BACK;
      else if (plain()) move = FIRE;                  // the intro and the Amiga keyboard want plain Fire
      else if (m[0] === "turn") { turning = view.facesLeft(); move = UP | BACK; }
      else move = m[0] === "special" ? special(thumb) : m[3];
      send(); watch();
    }
    // After the fighter has turned, by any move, the game reads the stick the old
    // way round until it has stood free for a step. Buttons pressed meanwhile wait.
    let fired = false, still = false, side = false, since = 0, stood = 0, settling = false;
    function settle() {
      requestAnimationFrame(settle);
      const n = frames(), left = view.facesLeft();
      practise(n); again(n); speed(n); solid();
      if (still !== !!settings.still) { still = !still; if (still) { next = null; done(); } send(); }
      // A move made by the thumb itself: a jump, or any in Classic.
      const acting = !balls && !move && view.inMatch() && held.includes(1) && ![...FREE, BLOCK].includes(view.peek(POSE)) && !view.peek(0x814) && !view.peek(0x80b);
      if (!acting) moving = 0; else if (!moving) moving = n; else if (n - moving >= LANDS) { moving = 0; spend(); send(); }
      if (balls !== view.shields()) { balls = !balls; aim = null; next = null; done(); layout(); }
      if (aim && (view.peek(0x7f3) === aim[1] || n - aimed > 60 || n < aimed)) { aim = null; light(null); send(); }
      if (left !== side) { side = left; since = n; stood = 0; settling = view.inMatch(); }
      if (settling) {
        if (!FREE.includes(view.peek(POSE))) stood = 0; else if (!stood) stood = n;
        if (stood && n - stood >= 6 || n - since > 90 || n < since) settling = false;
      }
      if (next && n - asked > KEPT) { next = null; if (!move) { light(null); send(); } }
      if (next && !settling && !move && turning === null && !busy()) { const b = next; next = null; go(b, thumb); }
    }
    // Practice: starts the match by itself, and names each move as the fighter starts it.
    let was = false, pressed = 0;
    function practise(n) {
      told.hidden = !(settings.practice === 1 || settings.practice === 2) || !view.inMatch() || !view.playing();
      if (!settings.practice) return;
      if ([5, 7].includes(view.peek(0x678))) return;     // a mini game
      if (!view.playing()) { if (n - pressed > 40 || n < pressed) { pressed = n; press(0, 1); setTimeout(() => press(0, 0), 120); } return; }
      const now = FREE.includes(view.peek(POSE)) ? 0 : view.peek(DOING) || 1; // the move, or 0 for none
      if (now && now !== was && settings.practice === 1) {
        const left = view.facesLeft(), [f, u, d, l, r] = held;
        const code = (f && FIRE) | (u && UP) | (d && DOWN) | ((left ? r : l) && BACK) | ((left ? l : r) && FRONT);
        const name = NAMES.get(code) || (view.peek(POSE) === TURNING ? "Turn" : "");
        if (name) told.textContent = name;
      }
      was = now;
    }
    // When out: the game goes on to its scores and its demonstration. With "New game", back to how the first fight began.
    let fresh = null, inGame = false, out = 0;
    // The game's own speed keys: F8 normal, F7 swift, F6 turbo, F9 the slower one.
    const KEYS = [0x42, 0x41, 0x40, 0x43]; let told2 = 0;
    function speed(n) {
      const key = KEYS[settings.speed] || KEYS[0]; if (n >= told2 && n - told2 < 20) return; told2 = n;
      if (view.inMatch() && [1, 3].includes(view.peek(0x678)) && view.peek(0x60f) !== key - 0x40) view.poke(0x986, key);
    }
    // Over the new graphics the Amiga keyboard is solid, so the original picture doesn't show through it.
    let clear = "";
    function solid() { const want = settings.graphics === 2 ? "0%" : "25%"; if (clear !== want) { clear = want; emu.gameManager.setVariable("puae_vkbd_transparency", want); } }
    function again(n) {
      const now = view.inMatch() && view.peek(0x609) === 1;
      if (settings.practice) { inGame = false; out = 0; return; }
      if (view.playing() && now) { if (!inGame && !out) fresh = emu.gameManager.getState().slice(); inGame = true; out = 0; }
      else if (inGame && view.inMatch() && !view.peek(0x609)) { inGame = false; out = n; }
      if (out && (n < out || !settings.out)) out = 0;
      if (out && fresh) { told.hidden = false; told.textContent = "You are out. New game"; if (n - out > 150) { out = 0; told.hidden = true; emu.gameManager.loadState(fresh); } }
    }
    const greet = () => { told.textContent = settings.practice === 2 ? "Attacker coming" : "Practice: try a move"; };
    let mode = settings.practice; greet(); addEventListener("settings", () => { if (mode !== settings.practice) { mode = settings.practice; greet(); } });
    window.arcade = Arcade.start(view, settings);
    Practice.start(view, settings, (t) => { told.textContent = t; });
    requestAnimationFrame(settle);
    let watching = false;
    function watch() { if (!watching) { watching = true; requestAnimationFrame(check); } }
    function check() {
      watching = false;
      if (!move && turning === null) return;
      const n = frames(), late = n - began > GIVE_UP;
      if (stepping) { if (n - began >= STEP) return done(); send(); }
      else if (fired) { if (n - began > 7) return done(); }
      else if (turning !== null) {
        // Let go as soon as the turn starts: held longer, the stick would add a punch.
        const turned = view.facesLeft() !== turning;
        if (move && (turned || view.peek(POSE) === TURNING)) { move = 0; send(); }
        // Close to an attack, the game blocks instead of turning.
        if (turned || late || view.peek(POSE) === BLOCK && n - began > LANDS) return done();
      } else {
        const busy = !FREE.includes(view.peek(POSE));
        if (!busy) free = true;
        if (!landed && busy && (free || view.peek(DOING) !== before)) landed = n + LANDS; // begun from standing, or in place of another move
        if (landed ? n >= landed : late) return done();
        send();                                          // the facing may have changed
      }
      watch();
    }
    hit.addEventListener("pointerdown", (e) => {
      e.preventDefault(); finger = e.pointerId; try { hit.setPointerCapture(finger); } catch {}
      if (settings.controls) { fire.classList.add("on"); spent = null; return send(); }
      if (balls) { const b = nearest(e, places); if (b) { aim = places.get(b); aimed = frames(); light(b); send(); } return; }
      if (settings.still) return;
      const b = nearest(e); empty = !b; down = e.timeStamp; if (!b) return;
      // Pressed during another move, a button waits for it to end. (Held into it, the stick would freeze that move.)
      if (turning !== null && b.id === "a-turn") return;
      // A thumb that loses the glass for a moment is one press, not two: its own move isn't asked for again while under way.
      const n = frames();
      if (b === last && n >= began && n - began < AGAIN && (move || busy() || next === b)) return;
      last = b;
      if (!plain() && (move || turning !== null || settling || busy())) { next = b; asked = frames(); thumb = (tilt || stick).slice(); light(b); send(); } else go(b);
    });
    for (const t of ["pointerup", "pointercancel", "lostpointercapture"]) hit.addEventListener(t, (e) => { if (e.pointerId === finger) { release(); if (t === "pointerup" && empty) { empty = false; tapped(e); } } });

    // ---- the rest
    keys.addEventListener("click", () => { press(2, 1); setTimeout(() => press(2, 0), 120); keys.blur(); });
    // The look of the picture, changed during play. Arcade mode has only the new one.
    const LOOKS = ["HD", "Original", "16-bit"], SCENES = ["Changes", "Harbour", "Temple", "Garden", "Market", "City", "Snow", "Savanna"];
    const tellLook = () => { looks.innerHTML = `Graphics<small>${LOOKS[settings.graphics]}</small>`; looks.setAttribute("aria-label", "Graphics: " + LOOKS[settings.graphics] + ". Change"); looks.hidden = settings.practice === 5; backdrop.innerHTML = `Scene<small>${SCENES[settings.scene] || "Picture " + (settings.scene - 7)}</small>`; backdrop.setAttribute("aria-label", "Background: " + (SCENES[settings.scene] || "Picture " + (settings.scene - 7)) + ". Change"); backdrop.hidden = settings.practice !== 5 && settings.graphics !== 2; };
    backdrop.addEventListener("click", () => { backdrop.blur(); changeSetting("scene"); });
    looks.addEventListener("click", () => { looks.blur(); changeSetting("graphics"); });
    addEventListener("settings", tellLook); tellLook();
    // Pause, and the settings, which pause the game while they are open.
    let paused = false;
    const run = () => { const stop = paused || !panel.hidden; if (stop !== emu.paused) { if (stop) emu.pause(true); else emu.play(true); } hold.textContent = paused ? "Play" : "Pause"; hold.classList.toggle("on", paused); };
    hold.addEventListener("click", () => { paused = !paused; if (!paused) panel.hidden = true; hold.blur(); run(); });
    const toggle = () => { panel.hidden = !panel.hidden; note.textContent = ""; run(); };
    opts.addEventListener("click", () => { toggle(); opts.blur(); });
    const acting = el("div", "deeds", "", panel), note = el("div", "note", "", panel); note.setAttribute("role", "status");
    const deed = (id, text, what) => { const b = el("button", id, "", acting); b.textContent = text; b.addEventListener("click", async () => { try { await what(b); } catch { note.textContent = "That did not work"; } b.blur(); }); return b; };
    const beginning = emu.gameManager.getState().slice();
    const load = (state) => { emu.gameManager.loadState(state); paused = false; panel.hidden = true; run(); };
    deed("save", "Save my place", async () => { await saves.put(emu.gameManager.getState().slice()); note.textContent = "Saved"; });
    deed("load", "Load my place", async () => { const s = await saves.get(); if (s) load(s); else note.textContent = "Nothing saved yet"; });
    const sound = deed("sound", "", () => { emu.muted = !emu.muted; emu.setVolume(emu.muted ? 0 : emu.volume); tellSound(); });
    const tellSound = () => { sound.textContent = emu.muted ? "Sound: off" : "Sound: on"; };
    tellSound();
    deed("again", "Start again", () => load(beginning));
    deed("done", "Close", toggle);
    function layout() {
      fire.style.display = settings.controls ? "" : "none";
      acts.style.display = settings.controls || balls ? "none" : "";
      pad.style.display = !settings.controls && balls ? "" : "none";
    }
    let controlsWere = "";
    const choose = () => { const now = [settings.controls, settings.practice].join(); if (now === controlsWere) return; controlsWere = now; next = aim = null; layout(); done(); stop(); };
    addEventListener("settings", choose); choose();
    addEventListener("blur", () => { stop(); finger = null; next = null; done(); });
    // iOS can lose the end of a touch: with no fingers left on the glass, nothing stays held.
    for (const t of ["touchend", "touchcancel"]) addEventListener(t, (e) => { if (!e.touches.length) { if (id !== null) stop(); if (finger !== null) release(); } }, true);
  }
  return { start };
})();
