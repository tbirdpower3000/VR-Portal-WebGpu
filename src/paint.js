// Paint (step 10): a white sheet floating in front of you, with a strip of tools along its foot. Pinch and turn your head
// to draw (the ring is the brush tip), or pinch with the hand as the brush where the camera sees one. The tools (eight
// colours, three widths, Eraser, Undo, Clear, the brush, Close) are picked by ring and pinch, or by the viewer's button,
// or by resting the ring on one.
// The drawing is VR Portal's own Paint, src/vrportal/11-paint.js, run unchanged (loaded with the other parts, with the
// hand parts it asks for: v1-hands.js, 02-pinch.js, 22-tuning.js). What VR Portal's home gives it, this gives it here:
//   a pointer   one target (the sheet); here the ring's place on it is worked out from the head's line of sight, and a
//               held pinch is "down": it locks on the sheet when it closed there, and letting go on a tool picks the tool
//   the hand    where the camera sees it (21 points as parts of the picture) and whether it is pinching
//   a note      a short window ("Paint: Pinch and turn your head to draw") that goes by itself; it does not block the sheet
//   the room    the room wrapper, as Blocks has it
// There is no window of its own: the tools are on the sheet, and its own Close tool puts it away.
// makePaint(THREE, VRE, room, cam, note, view) -> { open(), close(), warm(render), on, aim(ray, blocked), act(how), update(now, held, hand, handAt), stats(), state }
//   note(lines, ms)   shows the words for a while;  view()   the camera's picture: { w, h, across, turn }

export function makePaint(THREE, VRE, room, cam, note, view) {
  const targets = [], S = { opened: 0, hover: false, zone: '', hit: null, down: false, wasHeld: false, taps: 0, said: '' };
  const P = { lock: null, down: false, hover: null, hit: null }; /* (the pointer's state as Paint reads it) */
  const pointer = { add(t) { targets.push(t); return t; }, remove(t) { const i = targets.indexOf(t); if (i >= 0) targets.splice(i, 1); }, state: P };
  const lm = Array.from({ length: 21 }, () => ({ x: 0, y: 0, z: 0 })), H = { seen: false, pinch: false, t: 0, all: null, allAt: 0 };
  const sh = { camera: cam, scene: { add: (o) => { room.add(o); }, remove: (o) => { room.remove(o); } }, pointer, hand: H, head: { jumped: false }, dev: { on: false, lm: null },
    handControl: () => true, note: (lines, ms) => { S.said = lines.join(' / '); if (note && !S.quiet) note(lines, ms); } };
  const p = VRE.paint({ view });
  p.attach(sh);
  const target = targets[0], inv = new THREE.Matrix4(), o = new THREE.Vector3(), d = new THREE.Vector3();
  // where the line of sight crosses the sheet's plane, in the sheet's own metres (x right, y up from its middle); null when it does not cross in front
  const cross = (ray) => {
    p.mesh.updateWorldMatrix(true, false); inv.copy(p.mesh.matrixWorld).invert();
    o.copy(ray.ray.origin).applyMatrix4(inv); d.copy(ray.ray.direction).transformDirection(inv);
    if (Math.abs(d.z) < 1e-6) return null; const t = -o.z / d.z; if (!(t > 0)) return null;
    return { x: o.x + d.x * t, y: o.y + d.y * t, z: 0 };
  };
  const inside = (h) => !!h && Math.abs(h.x) <= target.hw && Math.abs(h.y) <= target.hh;
  const api = {
    paint: p, state: S,
    get on() { return p.on; },
    open() { if (p.on) return; sh.head.jumped = false; p.open(); S.opened++; },
    close() { if (!p.on) return; p.close(); S.hover = false; S.zone = ''; P.lock = null; P.down = false; P.hover = null; P.hit = null; },
    // is the ring on the sheet? (a window or the model in front of it comes first; the note it shows itself does not count)
    aim(ray, blocked) {
      if (!p.on) { S.hover = false; return false; }
      const h = cross(ray), was = P.hover === target;
      S.hit = h; P.hit = h;
      const on = !blocked && inside(h); /* (while a stroke is held the brush follows the line of sight even beyond the sheet's edge: P.hit stays) */
      S.hover = on; P.hover = on ? target : null;
      if (on !== was && target.on.hover) target.on.hover(on);
      if (on && target.on.move) target.on.move(h);
      S.zone = on && target.on.zone ? target.on.zone(h) : '';
      return on;
    },
    // a pick on what the ring is on: the viewer's button or a rest picks a tool at once; a pinch is followed by update() (it draws, or picks on letting go)
    act(how) {
      if (!p.on || !S.hover || !P.hit) return false;
      if (how === 'tap' || how === 'rest') { S.taps++; target.on.select(P.hit); }
      return true;
    },
    // each picture: the held pinch (what the pointer calls down), the hand, and Paint's own update
    update(now, held, hand, handAt) {
      if (!p.on) return;
      if (held && !S.wasHeld) { if (S.hover) { P.lock = target; } } /* (a pinch that closed on the sheet locks to it) */
      P.down = !!held;
      if (!held && S.wasHeld) { const was = P.lock; P.lock = null; P.down = false; if (was === target && P.hit && inside(P.hit) && target.on.select) target.on.select(P.hit); } /* (let go on a tool: it is picked; Paint ignores it when the pinch was a stroke) */
      S.wasHeld = !!held;
      H.seen = !!hand; H.pinch = !!held; H.t = handAt || 0;
      if (hand) { for (let i = 0; i < 21; i++) { lm[i].x = hand[i * 3]; lm[i].y = hand[i * 3 + 1]; lm[i].z = hand[i * 3 + 2] || 0; } sh.dev.lm = lm; H.all = [lm]; H.allAt = handAt || 0; }
      else { sh.dev.lm = null; H.all = null; }
      p.update();
    },
    // before Start: the sheet made and drawn once, out of sight, so its first opening needs no new program; put away again
    async warm(render) { S.quiet = true; p.open(); render(); render(); p.close(); S.quiet = false; S.opened = 0; },
    // the strokes on the sheet now (those after the last Clear)
    strokes() { const a = p.S.strokes; let from = 0; a.forEach((s, i) => { if (s.clear) from = i + 1; }); return a.slice(from).length; },
    stats() { return { opened: S.opened, strokes: api.strokes(), drawn: p.S.drawn, mode: p.S.mode, on: p.on, said: S.said, taps: S.taps }; },
  };
  return api;
}
