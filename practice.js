// Practice: an attacker to defend against (the game's own red fighter, told what
// to do from here instead of by its own thinking), and the two mini games.
"use strict";
const Practice = (() => {
  const MOVES = 1, ATTACKER = 2, BALLS = 3, BOMBS = 4;
  const STATE = 0x678, X = 0x680, LEFT = 0x683, ORDER = 0x7f3, FALLEN = 0x814, STRUCK = 0x80b, STRIKING = 0x817, POSE = 0x67d, BLOCK = 19, OVER = 0x6a5;
  const WALK = 3, TURN = 8;
  const STRIKES = [["Low kick", 4, 50], ["High punch", 2, 34]]; // name, the game's number, how far apart (pixels) it lands
  const SMALL = { 5: BALLS, 7: BOMBS };                          // the game's states for the mini games

  function start(view, settings, tell) {
    const { peek, poke } = view;
    let doing = "rest", since = 0, wait = 60, strike = 0, blocked = false, idle = 0, ours = false, last = 0;
    const go = (what, n, frames = 0) => { doing = what; since = n; wait = frames; };
    const gap = () => { const m = [0, 1].map((i) => 2 * peek(X + i) + (peek(LEFT + i) ? 30 : -8)); return m[1] - m[0]; };

    function attacker(n) {
      poke(X + 2, 212);                                          // the third fighter waits off the screen
      for (let i = 0; i < 3; ++i) poke(0x7d2 + i, 0);            // nobody wins
      const t = n - since, g = gap(), far = Math.abs(g), faces = peek(LEFT + 1) === +(g > 0), [name, code, reach] = STRIKES[strike];
      let order = 0;
      if (doing !== "strike" && (peek(FALLEN) || peek(FALLEN + 1))) { go("rest", n, 45); }
      else if (doing === "rest") { if (t > wait) go("near", n); }
      else if (doing === "near") {
        if (!faces) order = TURN;
        else if (far > reach + 14) order = WALK;
        else if (far > reach + 1) poke(X + 1, peek(X + 1) - Math.sign(g));
        else if (far < reach - 1 && peek(X + 1) > 18 && peek(X + 1) < 150) poke(X + 1, peek(X + 1) + (Math.sign(g) || 1));
        else { go("ready", n, 25 + Math.random() * 50); tell("Ready"); }
      } else if (doing === "ready") {
        if (!faces || far > reach + 14) go("near", n);
        else if (t > wait) { go("warn", n, 28); tell(name + " coming"); }
      } else if (doing === "warn") {
        if (settings.block) poke(STRIKING + 1, 64);              // lets a block start at the warning
        if (t > wait) { go("strike", n, 45); blocked = false; }
      } else if (doing === "strike") {
        if (t < 13) order = code;
        const down = peek(FALLEN) || peek(STRUCK);
        if (peek(POSE) === BLOCK && t < 20) blocked = true;
        if (down || peek(FALLEN + 1) || t > wait) {
          tell(down ? "Hit" : peek(FALLEN + 1) ? "You hit them" : blocked && settings.block ? "Blocked" : "Safe");
          strike = 1 - strike; go("rest", n, 60);
        }
      }
      poke(ORDER + 1, order);
    }

    function step() {
      requestAnimationFrame(step);
      const n = view.frame();
      if (n === last) return;
      if (n < last) go("rest", n, 60);
      last = n;
      const state = peek(STATE), mode = settings.practice;
      if (!view.inMatch() || mode === 5) { idle = n; return; }
      if (SMALL[state]) {
        idle = n;
        if (ours && SMALL[state] !== mode) poke(OVER, 1);        // another game was chosen: end this one
        return;
      }
      if (state !== 1) { idle = n; return; }
      if (mode === BALLS || mode === BOMBS) {
        if (n - idle > 25) { ours = true; idle = n; poke(STATE, mode === BALLS ? 5 : 7); }
        return;
      }
      ours = false;
      if (mode === ATTACKER) attacker(n);
      else if (peek(X + 2) > 174) poke(X + 2, 122);              // back into the match
    }
    requestAnimationFrame(step);
    addEventListener("settings", () => { if (doing !== "rest") go("rest", last, 60); });
  }
  return { start, MOVES, ATTACKER };
})();
