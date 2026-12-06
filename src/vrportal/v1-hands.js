// ---------- VR Portal's v1 engine: three pieces, an excerpt, word for word, of v1/vr-engine.js (VRE.handCursors, VRE.steady, and the pinch rule VRE.pinchSense) ----------
// VRE.handCursors follows each hand's fingertip, carried forward by its speed; VRE.steady is the One Euro filter that steadies a value.
// Only these header lines and the comment line above each block are not VR Portal's. (VRE.store is the loader's.)
// Run inside new Function('VRE','THREE','document','store','D', text): plain statements, no import, export or DOM use.

// v1/vr-engine.js lines 858 to 897 (VRE.handCursors)
  VRE.handCursors = function (o) {
    o = o || {};
    const TIP = o.point == null ? 8 : o.point, LIVE = o.live || 350, CARRY = o.carry == null ? 0.05 : o.carry;
    const mk = (id) => ({ id, ok: false, u: 0.5, v: 0.5, vu: 0, vv: 0, t: -1e9 });
    const C = { L: mk('L'), R: mk('R'), looks: 0, both: 0 };
    const put = (c, p, now) => {
      const ds = (now - c.t) / 1000;
      if (c.ok && ds > 0 && ds < 0.2) { c.vu += ((p.u - c.u) / ds - c.vu) * 0.5; c.vv += ((p.v - c.v) / ds - c.vv) * 0.5; } else c.vu = c.vv = 0;
      c.ok = true; c.u = p.u; c.v = p.v; c.t = now; c.fed = now; c.i = p.i; // (i: which of the hands given this one was, for a page that wants the rest of its points)
    };
    const dist = (c, p) => Math.hypot(c.u - p.u, c.v - p.v);
    C.feed = (all, now) => {
      const pts = (all || []).map((h, i) => (h && h[TIP] ? { u: h[TIP].x, v: h[TIP].y, i } : null)).filter(Boolean).slice(0, 2);
      const liveL = now - C.L.t < LIVE, liveR = now - C.R.t < LIVE;
      C.looks++;
      if (pts.length === 2) {
        C.both++;
        let lFirst;
        if (liveL && liveR) lFirst = dist(C.L, pts[0]) + dist(C.R, pts[1]) <= dist(C.L, pts[1]) + dist(C.R, pts[0]); // (both known: whichever pairing moves them least)
        else if (liveL) lFirst = dist(C.L, pts[0]) <= dist(C.L, pts[1]);
        else if (liveR) lFirst = dist(C.R, pts[1]) <= dist(C.R, pts[0]);
        else lFirst = pts[0].u <= pts[1].u;                                                                          // (neither known: by side)
        put(C.L, pts[lFirst ? 0 : 1], now); put(C.R, pts[lFirst ? 1 : 0], now);
      } else if (pts.length === 1) {
        const p = pts[0];
        const c = liveL && liveR ? (dist(C.L, p) <= dist(C.R, p) ? C.L : C.R) : liveL ? C.L : liveR ? C.R : p.u < 0.5 ? C.L : C.R;
        put(c, p, now);
      }
      if (C.L.fed !== now) C.L.ok = false;
      if (C.R.fed !== now) C.R.ok = false;
      return C;
    };
    // where a cursor is now: where it was last seen, carried forward by its speed for at most a twentieth of a second
    C.at = (c, now, out) => {
      const a = Math.min(CARRY, Math.max(0, (now - c.t) / 1000)), cl = (x) => Math.max(0, Math.min(1, x));
      out = out || [0, 0]; out[0] = cl(c.u + c.vu * a); out[1] = cl(c.v + c.vv * a); return out;
    };
    C.reset = () => { [C.L, C.R].forEach((c) => { c.ok = false; c.t = -1e9; c.vu = c.vv = 0; }); };
    return C;
  };

// v1/vr-engine.js lines 1273 to 1290 (VRE.steady)
  VRE.steady = function (minCut, beta) {
    let x = null, dx = 0, t = 0, a1 = 0, a2 = 0, n = 0;
    const al = (c, dt) => { const r = 2 * Math.PI * c * dt; return r / (r + 1); };
    return {
      get speed() { return dx; },
      reset() { x = null; n = 0; },
      f(v, now) {
        const m = n < 2 ? v : Math.max(Math.min(a1, a2), Math.min(Math.max(a1, a2), v)); // the middle of the last three
        a1 = a2; a2 = v; n++;
        if (x === null || now - t > 250) { x = m; dx = 0; t = now; return x; }
        const dt = Math.max(0.001, (now - t) / 1000);
        t = now;
        dx += ((m - x) / dt - dx) * al(1, dt);
        x += (m - x) * al(minCut + beta * Math.abs(dx), dt);
        return x;
      },
    };
  };

// v1/vr-engine.js lines 1434-1569: the pinch, measured and learnt (VRE.pinchRatio, pinchLearnOn, pinchTimedOn, pinchSense), which v2 part 02-pinch.js wraps as VRE.pinch
  // ---------- the pinch, measured and learnt (1.21.0) ----------
  // The owner: "improve the data and recognition of pinches, use lessons from prior builds or hand control games".
  // Every page used one fixed rule: thumb tip to index tip over wrist to middle knuckle, closed below 0.30, open above
  // 0.48, seen twice running. It suits an average hand at an average distance. Two earlier builds did better, and this
  // part brings their lessons here, so the home and the games can share them:
  //  - Hand Hub's measure that tilting the palm does not change: the hand's size is the mean of two bones (wrist to
  //    middle knuckle, and the knuckles' width scaled to match), so a hand turned edge-on does not look small.
  //  - The atlas's learning: how open this hand rests (a slow average of the open hand) and how far its pinches close
  //    (the middle of the last five firmest points); then it closes two thirds of the way from open to firm and lets go
  //    a third of the way, inside safe limits. A hand whose pinch never quite reached 0.30 (a near miss: the fingers
  //    closed most of the way and opened again) counts that as one of its firm points, so the rule comes to meet it.
  //  - The atlas's flicker rule: three pinches that let go within 160 ms inside ten seconds widen the gap.
  //  - Hand Hub's deliberate pinch: a hand that comes into view already closed does not pinch until it has opened once.
  // Learning only changes anything when it is switched on (`learn`, or the saved switch vrPinchLearnOn); off, the
  // pinch is decided exactly as before. Either way it measures, and keeps the measures for each hand on this phone
  // (vrPinchHands), so that switched on it starts from what it has already seen. The figures go in the report.
  //   const p = VRE.pinchSense({ side: 'main' })   side names the hand whose measures are kept ('main', 'other');
  //                                                 with no side nothing is kept and nothing is learnt
  //   p.feed(points, now)        one sighting (21 points, the 3D ones where there are any) or null: true while pinched
  //   p.pinching, p.ratio        the answer, and the gap as it was judged
  //   p.levels                   { on, off, learnt }: where it closes and opens now
  //   VRE.pinchSense.info(side)  the figures for the report;  VRE.pinchSense.lines()  one line for each hand seen
  //   VRE.pinchSense.levels(side) where that hand closes and opens now
  //   VRE.pinchTimedOn()         the Quick pinch switch (1.23.0): a pinch seen closing fast is believed at once
  //   VRE.pinchLearnOn()         the saved switch;  VRE.pinchRatio(points, tilt)  the gap of one sighting
  const PD3 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0));
  VRE.pinchRatio = (p, tilt) => {
    if (!p || p.length < 21) return null;
    const tip = PD3(p[4], p[8]);
    if (!tilt) return tip / Math.max(1e-6, PD3(p[0], p[9]));
    return tip / Math.max(1e-6, (PD3(p[0], p[9]) + 1.35 * PD3(p[5], p[17])) / 2);
  };
  VRE.pinchLearnOn = () => !!VRE.store.get('vrPinchLearnOn', false);
  // (1.23.0) Quick pinch, its own switch (vrPinchTimed), off to begin with. A pinch had to be seen on two looks running:
  // with the hands apart each hand is looked at every other time, so that cost about four looks, and a quick pinch
  // could fall between them. Switched on, a closing pinch is believed at once when the fingers were seen closing fast
  // (2.5 palm-lengths a second or more since the last sighting, now below the closing level). Letting go keeps the
  // two-look rule, so a held drag is not dropped. (The research also offered "closed for 45 ms by the clock": left out,
  // as time can only be seen to pass on a second sighting, which the two-look rule already takes.) (Closing speed as
  // the sign of a pinch's start: Qiu et al. 2026, a study of bare-hand pinches.)
  VRE.pinchTimedOn = () => !!VRE.store.get('vrPinchTimed', false);
  const PINCH_MEM = { hands: null, stats: {} };
  const pinchHand = (side) => {
    if (!PINCH_MEM.hands) { const v = VRE.store.get('vrPinchHands', null); PINCH_MEM.hands = v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
    let h = PINCH_MEM.hands[side];
    if (!h || typeof h !== 'object') h = PINCH_MEM.hands[side] = {};
    if (!(isFinite(h.open) && h.open > 0 && h.open < 3)) h.open = null; /* (what was saved is checked: a bad figure is dropped, not used) */
    h.mins = Array.isArray(h.mins) ? h.mins.filter((m) => isFinite(m) && m >= 0 && m < 1.5).slice(-5) : [];
    h.nOn = isFinite(h.nOn) ? Math.max(-0.06, Math.min(0, h.nOn)) : 0; h.nOff = isFinite(h.nOff) ? Math.max(0, Math.min(0.12, h.nOff)) : 0;
    return h;
  };
  const pinchStat = (side) => PINCH_MEM.stats[side] || (PINCH_MEM.stats[side] = { looks: 0, pinches: 0, flickers: 0, near: 0, carried: 0, lost: 0, held: [], widened: 0 });
  const pinchSave = () => { try { VRE.store.set('vrPinchHands', PINCH_MEM.hands); } catch (e) { /* (a full or refused store only loses the memory, not the pinch) */ } };
  const pinchFirm = (h) => { if (h.mins.length < 3) return null; const s = h.mins.slice().sort((a, b) => a - b); return s[s.length >> 1]; };
  const pinchLevels = (side, learn) => {
    if (!learn || !side) return { on: 0.3, off: 0.48, learnt: false };
    const h = pinchHand(side), firm = pinchFirm(h), gap = h.open != null && firm != null ? h.open - firm : 0, known = gap > 0.15;
    const on = Math.max(0.16, Math.min(0.42, (known ? h.open - (2 / 3) * gap : 0.3) + h.nOn));
    const off = Math.max(on + 0.08, Math.min(0.62, (known ? h.open - gap / 3 : 0.48) + h.nOff));
    return { on: +on.toFixed(3), off: +off.toFixed(3), learnt: known };
  };
  VRE.pinchSense = function (opts) {
    const o = Object.assign({ twice: 2, coast: 200, near: 0.08 }, opts || {}), side = o.side || '';
    const wantLearn = () => !!side && (typeof o.learn === 'function' ? o.learn() : o.learn == null ? VRE.pinchLearnOn() : !!o.learn);
    const wantTimed = () => (typeof o.timed === 'function' ? o.timed() : o.timed == null ? !!side && VRE.pinchTimedOn() : !!o.timed);
    let lastR = null, lastT = 0, saysT = 0;
    let pinch = false, n = 0, ratio = 1, lostAt = 0, openSeen = false, onAt = 0, dip = Infinity, minIn = Infinity, flicks = [], last = null;
    const S = side ? pinchStat(side) : null, H = side ? pinchHand(side) : null;
    const api = {
      get pinching() { return pinch; },
      get ratio() { return ratio; },
      get levels() { return last || pinchLevels(side, wantLearn()); },
      feed(pts, now) {
        now = now || performance.now();
        if (!pts) {
          if (pinch && o.coast > 0) { lostAt = lostAt || now; if (now - lostAt <= o.coast) return true; }
          if (pinch && S) S.lost++;
          pinch = false; n = 0; lostAt = 0; openSeen = false; dip = Infinity; minIn = Infinity; lastR = null; saysT = 0; return false;
        }
        lostAt = 0;
        const learn = wantLearn(), L = (last = pinchLevels(side, learn)), tilt = VRE.pinchRatio(pts, true);
        ratio = learn ? tilt : VRE.pinchRatio(pts, false); /* (off: the gap exactly as it has always been measured) */
        if (S) {
          S.looks++;
          // measuring, whether or not it is learning: the open hand (a slow average, only while open and clear of a dip)
          const T = pinchLevels(side, true);
          if (!pinch && tilt > T.on + 0.1) H.open = H.open == null ? tilt : H.open + (tilt - H.open) * 0.02;
          if (pinch) minIn = Math.min(minIn, tilt);
          else if (tilt < T.on + o.near && tilt >= T.on) dip = Math.min(dip, tilt);
          else if (dip < Infinity && tilt > T.on + o.near + 0.07) { S.near++; H.mins.push(+dip.toFixed(3)); H.mins = H.mins.slice(-5); dip = Infinity; pinchSave(); } /* (a near miss: closed most of the way and opened again) */
        }
        if (!pinch && ratio > L.off) openSeen = true;
        const says = pinch ? !(ratio > L.off) : ratio < L.on;
        const fast = lastR != null && now - lastT < 150 && (lastR - ratio) / Math.max(0.001, (now - lastT) / 1000) >= 2.5; lastR = ratio; lastT = now;
        if (says === pinch) { n = 0; saysT = 0; return pinch; }
        if (!saysT) saysT = now;
        const quick = says && !pinch && wantTimed() && fast; /* (quick pinch: seen closing fast) */
        if (++n < o.twice && !quick) return pinch;
        n = 0; saysT = 0;
        if (says && !openSeen) { if (S && !api._carried) { S.carried++; api._carried = true; } if (learn) return pinch; } /* (a hand that came into view already closed: counted; learning, it must open first) */
        api._carried = false;
        pinch = says;
        if (pinch) { onAt = now; dip = Infinity; minIn = tilt; if (S) S.pinches++; }
        else {
          openSeen = true;
          if (S) {
            S.held.push(Math.round(now - onAt)); if (S.held.length > 20) S.held.shift();
            if (minIn < Infinity) { H.mins.push(+minIn.toFixed(3)); H.mins = H.mins.slice(-5); }
            if (now - onAt < 160) {
              S.flickers++; flicks = flicks.filter((t) => now - t < 10000); flicks.push(now);
              if (flicks.length >= 3 && learn) { flicks = []; H.nOn = Math.max(-0.06, H.nOn - 0.02); H.nOff = Math.min(0.12, H.nOff + 0.04); S.widened++; }
            }
            pinchSave();
          }
          minIn = Infinity;
        }
        return pinch;
      },
      reset() { pinch = false; n = 0; lostAt = 0; openSeen = false; dip = Infinity; minIn = Infinity; lastR = null; saysT = 0; },
    };
    return api;
  };
  VRE.pinchSense.info = (side) => {
    const S = PINCH_MEM.stats[side], H = pinchHand(side), L = pinchLevels(side, VRE.pinchLearnOn()), firm = pinchFirm(H);
    const held = S && S.held.length ? S.held.slice().sort((a, b) => a - b)[S.held.length >> 1] : 0;
    return { side, learn: VRE.pinchLearnOn(), on: L.on, off: L.off, learnt: L.learnt, open: H.open == null ? null : +H.open.toFixed(2), firm: firm == null ? null : +firm.toFixed(2), firms: H.mins.length,
      looks: S ? S.looks : 0, pinches: S ? S.pinches : 0, flickers: S ? S.flickers : 0, near: S ? S.near : 0, carried: S ? S.carried : 0, lost: S ? S.lost : 0, widened: S ? S.widened : 0, heldMs: held };
  };
  VRE.pinchSense.lines = () => Object.keys(PINCH_MEM.stats).filter((s) => PINCH_MEM.stats[s].looks).map((s) => {
    const i = VRE.pinchSense.info(s);
    return 'Pinch, ' + (s === 'main' ? 'picking hand' : s === 'other' ? 'other hand' : s) + ': ' + (i.learn ? (i.learnt ? 'learnt' : 'learning') : 'fixed') + ', closes below ' + i.on + ', opens above ' + i.off +
      '; open hand ' + (i.open == null ? '?' : i.open) + ', firm pinch ' + (i.firm == null ? '? (' + i.firms + ' of 3 seen)' : i.firm) + '; ' + i.pinches + ' pinches, ' + i.near + ' near misses, ' + i.flickers + ' flickers' + (i.widened ? ' (gap widened ' + i.widened + 'x)' : '') + ', ' + i.carried + ' came in closed, ' + i.lost + ' lost while held; held ' + (i.heldMs / 1000).toFixed(2) + ' s (middle)';
  });
  VRE.pinchSense.levels = (side) => pinchLevels(side || 'main', VRE.pinchLearnOn()); /* (where a hand closes and opens now: the drawn hand goes gold by the same rule) */
  VRE.pinchSense.forget = () => { PINCH_MEM.hands = {}; PINCH_MEM.stats = {}; pinchSave(); };

