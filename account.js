// Files kept in the player's own private part of this page's storage, which nobody
// else can read, the page's other viewers included. Without it (signed out, or
// offline) every call answers null and the page uses the browser's own storage.
"use strict";
const Account = (() => {
  const PART = 120000;                                         // bytes to a document, which may hold 256 KB as text
  let ready = null, line = Promise.resolve();
  const open = () => ready ||= (async () => {
    if (!window.claude?.use) return null;
    const [db, user] = await Promise.all([claude.use("db"), claude.use("user")]), id = db && user && await user.id();
    return id ? db.collection("data/users/" + id) : null;
  })().catch(() => null);
  const text = (b) => { let s = ""; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); };
  const bytes = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));
  const one = (work) => { const next = line.then(work, work); line = next.catch(() => {}); return next; };   // one write at a time
  // A note: { found, data }, or null when the store has not said.
  async function read(name) { const c = await open(); if (!c) return null; try { const s = await c.doc(name).get(); return s.exists ? { found: true, data: s.data() } : s.metadata.fromCache ? null : { found: false }; } catch { return null; } }
  const write = (name, data) => one(async () => { const c = await open(); if (!c) return false; await c.doc(name).set(data); return true; });
  const erase = (name) => one(async () => { const c = await open(); if (!c) return false; await c.doc(name).delete(); return true; });
  // A file: its parts first, so a note never names a part that isn't there.
  async function put(name, data) { const parts = Math.ceil(data.length / PART); for (let i = 0; i < parts; ++i) if (!await write(`${name}-${i}`, { b: text(data.subarray(i * PART, (i + 1) * PART)) })) return 0; return parts; }
  async function get(name, parts, size) {
    const list = await Promise.all(Array.from({ length: parts }, (_, i) => read(`${name}-${i}`))); if (!list.every((p) => p && p.found)) return null;
    const all = list.map((p) => bytes(p.data.b)), out = new Uint8Array(all.reduce((t, a) => t + a.length, 0)); let o = 0; for (const a of all) { out.set(a, o); o += a.length; } return out.length === size ? out : null;
  }
  const drop = async (name, parts) => { for (let i = 0; i < parts; ++i) await erase(`${name}-${i}`); };
  return { read, write, erase, put, get, drop };
})();
