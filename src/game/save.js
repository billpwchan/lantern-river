// The saves: JSON documents in localStorage, one key to a town. Nothing here ever writes over, clears or reuses a save
// that is not the town on this page, and nothing deletes one: a new town gets a key of its own, and which town the
// page opens is a separate note (NOW).
//   denghe.town.<id>   a town (version 2), written after every action and now and then as the days pass
//   denghe.now         the key of the town the page opens, or 'new': a town begun and not yet worth writing
//   denghe.save        the town from version 1, before the light had to be carried. Only ever read: played on, it is
//                      written as a town of its own
//   denghe.kept.<at>   whole copies: of the version 1 save as it was found, and of anything that could not be opened
// ?fresh plays without any storage.
export const SAVE_VERSION = 2;
export const V1_KEY = 'denghe.save';
const TOWN = 'denghe.town.', KEPT = 'denghe.kept.', NOW = 'denghe.now';
const ENTER = 'denghe.enter'; // sessionStorage: how the page is to open after a town was chosen

const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
// written, and read back to be sure it is there
const put = (k, raw) => { localStorage.setItem(k, raw); if (localStorage.getItem(k) !== raw) throw new Error('not stored: ' + k); };
const parse = (raw) => { try { const d = JSON.parse(raw); return d && typeof d === 'object' ? d : null; } catch { return null; } };
const known = (d) => !!d?.town && (d.v === 1 || d.v === SAVE_VERSION);
const isFresh = () => { try { const q = new URLSearchParams(location.search); return q.has('fresh') || q.has('apart'); } catch { return false; } };

// a whole copy of what stands at key, once, under a key of its own; true once it is there
function keep(key) {
  const raw = get(key);
  if (raw == null) return true;
  const at = parse(raw)?.at ?? 0;
  let k = KEPT + at.toString(36);
  for (let i = 1; get(k) != null; i++) { if (get(k) === raw) return true; k = KEPT + at.toString(36) + '-' + i; }
  try { put(k, raw); return true; } catch (e) { console.warn('[river] could not keep a copy of', key, e); return false; }
}

// the save this page view opens, settled once: { key, d } or null for a new town (wanted: the key that was asked for,
// readable or not)
let pending, wanted = null;
function choose() {
  if (pending !== undefined) return pending;
  pending = null;
  if (isFresh()) return null;
  const now = get(NOW);
  // no note yet: the town from version 1 if there is one, else the town played last (the note was lost)
  const key = now === 'new' ? null : now ?? (get(V1_KEY) != null ? V1_KEY : latest());
  wanted = key;
  const d = key && parse(get(key));
  if (known(d)) pending = { key, d };
  return pending;
}
function latest() {
  let best = null, at = -1;
  try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i), d = k.startsWith(TOWN) && parse(get(k)); if (known(d) && (d.at ?? 0) > at) { at = d.at ?? 0; best = k; } } } catch {}
  return best;
}
// which old town (Town.seeded) the save about to open was built on, or null for a new town: main.js lays that one out
export function pendingLayout() { return choose()?.d.town.seeded ?? null; }

export function createSave() {
  let timer = 0;
  const fresh = isFresh();
  const s = {
    key: null, // the town on this page, once it has been written
    seen: null, // when that save was last written, as this page knows it
    blocked: fresh,
    // the save to open on this page view
    pending: choose,
    // it could not be opened: a whole copy is kept before anything else may be written. True if a new town may follow
    refuse() {
      choose();
      const key = wanted;
      if (fresh || !key || get(key) == null) return true;
      console.warn('[river] this save cannot be opened here; it stays as it is:', key);
      try { if (keep(key)) { put(NOW, 'new'); return true; } } catch (e) { console.warn(e); }
      s.blocked = true;
      return false;
    },
    // the town that is up came from this save
    opened(p) { if (p.d.v === 1) keep(p.key); else { s.key = p.key; s.seen = p.d.at; } },
    write(d) {
      if (s.blocked) return false;
      try {
        // written since by another tab: that one keeps the key, and this town goes on under a new one
        const there = s.key && parse(get(s.key));
        if (there && there.at !== s.seen) s.key = null;
        const first = !s.key, at = Date.now();
        if (first) { let id = Date.now().toString(36); while (get(TOWN + id) != null) id += '_'; s.key = TOWN + id; }
        try { localStorage.setItem(s.key, JSON.stringify({ ...d, v: SAVE_VERSION, at })); s.seen = at; } catch (e) { if (first) s.key = null; throw e; }
        if (first) localStorage.setItem(NOW, s.key);
        return true;
      } catch (e) {
        console.warn('[river] save failed', e);
        return false;
      }
    },
    // every town there is, the latest first: [{ key, d }]. A version 1 save and its copy count once
    list() {
      if (fresh) return [];
      const out = [], seen = new Set();
      try {
        const keys = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)).filter((k) => k === V1_KEY || k.startsWith(TOWN) || k.startsWith(KEPT));
        for (const k of keys.sort((a, b) => (b === V1_KEY) - (a === V1_KEY))) {
          const d = parse(get(k));
          if (!known(d)) continue;
          if (d.v === 1) { if (seen.has(d.at)) continue; seen.add(d.at); } else if (k.startsWith(KEPT)) continue;
          out.push({ key: k, d });
        }
      } catch (e) { console.warn(e); }
      return out.sort((a, b) => (b.d.at ?? 0) - (a.d.at ?? 0));
    },
    read(key) { const d = parse(get(key)); return !fresh && known(d) ? d : null; },
    // from the next page view on, open this one ('new': a new town)
    next(key, enter) {
      if (fresh) return true;
      try { put(NOW, key); sessionStorage.setItem(ENTER, enter); return true; } catch (e) { console.warn(e); return false; }
    },
    takeEnter() { let v = null; try { v = sessionStorage.getItem(ENTER); sessionStorage.removeItem(ENTER); } catch {} return v; },
    // write soon: several actions in one moment make one write
    soon(fn, ms = 250) {
      clearTimeout(timer);
      timer = setTimeout(fn, ms);
    },
    cancel() { clearTimeout(timer); },
  };
  return s;
}
