// Lending the hand finder to a game (step 9). VR Portal's games, run inside a home, use the home's hand finder when it
// is lent (VR Portal's engine, VRE.hands: "if (VRE.host && VRE.host.hands) return ..."), in place of loading one of
// their own, which costs seconds and memory and, on the phone, once did not see the hand. This lends the rebuild's,
// in the shape VR Portal's home lends its own (its 10-shell.js): one hand for a game, two for a game that uses both,
// with the look for two hands held apart that Zombie Siege uses.
// The difference: here the hand finder works in its own background thread, and a game asks for an answer at once. So
// each time a game asks, the camera's newest picture goes to the thread (unless it is still busy with the last), and
// the game is given the newest answer that has come back: at most one camera picture behind (on the phone a look takes
// about a camera picture's time, or less). While a game plays, the thread looks for two hands in the whole picture.
// makeLender({ video: () => <video>, send: (frame) => bool (false: busy, frame not taken), post: (msg) => void })
//   -> { one, two, got(raw), start(), stop(), looks, answers }

const EMPTY = { landmarks: [], worldLandmarks: [], handednesses: [] };
const copyHand = (h) => h.map((q) => ({ x: q.x, y: q.y, z: q.z }));
const copyRes = (r) => ({ landmarks: r.landmarks.map(copyHand), worldLandmarks: (r.worldLandmarks || []).map(copyHand), handednesses: (r.handednesses || []).map((c) => c.map((x) => Object.assign({}, x))) });
const mid = (h) => h[9]; /* (the middle finger's knuckle: where a hand is, as VR Portal's own pick uses) */

export function makeLender(o) {
  let last = null, id = 0, on = false;
  const L = { looks: 0, answers: 0, sent: 0, found: 0 };
  const ask = (src) => {
    const v = src && src.tagName === 'VIDEO' ? src : o.video(); L.looks++;
    if (!on || !v || v.readyState < 2 || typeof VideoFrame === 'undefined') return;
    try { const f = new VideoFrame(v); if (o.send(f)) L.sent++; else f.close(); } catch (e) {}
  };
  const pick = (all, at) => { if (!all || all.length < 2 || !at) return 0; const d = (h) => Math.hypot(mid(h).x - at.x, mid(h).y - at.y); return d(all[1]) < d(all[0]) ? 1 : 0; };
  const handSys = { on: 'GPU', err: '', fails: 0, make: null, swapping: false, lent: true };
  const errText = (e) => String((e && (e.message || e.name)) || e || 'unknown').slice(0, 120);

  const make = (both) => {
    let at = null;
    const roi = { count: 0, found: 0, lost: 0, two: both, sUsed: 1, lUsed: 0, tUsed: 0 };
    const H = { handSys, errText, loadHands: async () => {}, handSwap() {}, roi, roiSource: () => o.video(), pick, count: both ? 2 : 1,
      roiAfter(lm, all) { roi.count = all ? all.length : lm ? 1 : 0; if (lm) { roi.found++; roi.lost = 0; at = { x: mid(lm).x, y: mid(lm).y }; } else roi.lost++; },
      gestures: { on: false, all: [], err: 'hand shapes are not lent here' }, setGestures: async () => false,
      get looks() { return L.looks; },
      lm: { detectForVideo(src) { ask(src); const r = last || EMPTY; if (!both && r.landmarks.length > 1) { const i = pick(r.landmarks, at), one = (a) => (a && a[i] ? [a[i]] : []); return copyRes({ landmarks: one(r.landmarks), worldLandmarks: one(r.worldLandmarks), handednesses: one(r.handednesses) }); } return copyRes(r); }, close() {} } };
    if (both) {
      // two hands held apart (VR Portal's lookApart): a place kept for each, matched to the nearest hand found; a hand
      // unseen for 0.4 s is let go. Here the whole picture is looked at each time, so both are found wherever they are.
      const ap = { main: null, other: null, looks: 0, searches: 0, turns: 0, founds: 0, out: { main: null, fresh: false, otherFresh: false, looked: true, all: [], worlds: [], handed: [], mode: 'both' } };
      let seen = 0;
      const box = (pts) => { let x0 = 1, x1 = 0, y0 = 1, y1 = 0; for (const q of pts) { if (q.x < x0) x0 = q.x; if (q.x > x1) x1 = q.x; if (q.y < y0) y0 = q.y; if (q.y > y1) y1 = q.y; } return { x0, x1, y0, y1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, size: Math.max(x1 - x0, y1 - y0) }; };
      const set = (slot, pts, world, handed, now) => Object.assign(slot || {}, { pts, world, handed, t: now }, box(pts));
      H.apart = ap;
      H.lookApart = (time, now, rightFirst) => {
        ask(); ap.looks++;
        if (ap.main && now - ap.main.t >= 400) ap.main = null;
        if (ap.other && now - ap.other.t >= 400) ap.other = null;
        if (!ap.main && ap.other) { ap.main = ap.other; ap.other = null; }
        if (rightFirst && ap.main && ap.other && ap.other.cx > ap.main.cx + 0.03) { const x = ap.main; ap.main = ap.other; ap.other = x; }
        let mFresh = false, oFresh = false;
        if (last && id !== seen) { /* (a new answer: never the same sighting twice) */
          seen = id; const r = copyRes(last), found = r.landmarks.map((pts, i) => Object.assign({ pts, i, used: false }, box(pts)));
          const nearest = (slot) => { let best = null, bd = 0.3; for (const f of found) { if (f.used) continue; const d = Math.hypot(f.cx - slot.cx, f.cy - slot.cy); if (d < bd) { bd = d; best = f; } } return best; };
          if (ap.main) { const f = nearest(ap.main); if (f) { f.used = true; set(ap.main, f.pts, r.worldLandmarks[f.i], r.handednesses[f.i], now); mFresh = true; } }
          if (ap.other) { const f = nearest(ap.other); if (f) { f.used = true; set(ap.other, f.pts, r.worldLandmarks[f.i], r.handednesses[f.i], now); oFresh = true; } }
          for (const f of found) { if (f.used) continue;
            if (!ap.main) { ap.main = set(null, f.pts, r.worldLandmarks[f.i], r.handednesses[f.i], now); mFresh = true; f.used = true; }
            else if (!ap.other && Math.hypot(f.cx - ap.main.cx, f.cy - ap.main.cy) > 0.1) { ap.other = set(null, f.pts, r.worldLandmarks[f.i], r.handednesses[f.i], now); oFresh = true; f.used = true; ap.founds++; } }
        }
        const out = ap.out; out.main = ap.main ? ap.main.pts : null; out.fresh = mFresh; out.otherFresh = oFresh;
        out.all.length = out.worlds.length = out.handed.length = 0;
        [ap.main, ap.other].forEach((h) => { if (h) { out.all.push(h.pts); out.worlds.push(h.world); out.handed.push(h.handed); } });
        roi.count = out.all.length; if (ap.main) { roi.lost = 0; roi.found++; } else roi.lost++;
        return out;
      };
    }
    return H;
  };

  L.one = make(false); L.two = make(true);
  L.got = (raw) => { last = raw; id++; L.answers++; if (raw.landmarks.length) L.found++; };
  L.start = () => { on = true; last = null; L.looks = L.answers = L.sent = L.found = 0; o.post({ lend: 2 }); };
  L.stop = () => { on = false; last = null; o.post({ lend: 0 }); };
  return L;
}
