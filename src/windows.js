// Windows (step 3), for the drawing thread. A pinch on a tile opens its window in front of you; it stays where it
// opened as the head turns, as in VR Portal. Look at Close and pinch to close it. The window's body and buttons are
// drawn as rounded shapes worked out on the graphics chip (sharp at any distance, like the letters), in the colours of
// VR Portal's own window style ("glass"); the words are the sharp letters of text.js.
// makeWindows(THREE, font, scene) -> { open(app, headQuat), close(), aim(raycaster) -> a button's id | 'window' | '', state }
import { textMesh, material } from './text.js';

const DIST = 1.25;                                         // metres from the eyes
const deg = (d) => 2 * DIST * Math.tan((d * Math.PI) / 360); // a size in degrees, as metres at that distance
// (solid, where VR Portal's glass is 0.9 see-through: here, mixed in linear light, even 0.97 let the tiles behind show
// through the words; checked on a desktop, with and without the lens)
const GLASS = { top: '#2c3c5e', bottom: '#090e1b', alpha: 1, rim: '#ffffff', rimMix: 0.38, ink: '#e9eef5', soft: '#c3cdd7', hot: '#ffd88a', hotInk: '#1b1300' };

// A rounded oblong, with a light rim, on a square 1 m across scaled to w by h: its size, corner and colours are all
// values handed to the graphics chip, so one material serves any button or window. Materials are kept and used
// again (pool): making a new one makes three.js work out its program again, which cost 27 to 40 ms each time a window
// opened or a choice changed it (measured on a desktop).
const pool = [], plane = { geo: null };
function rounded(THREE, w, h, r, c) {
  let m = pool.pop();
  if (!m) {
    const { uv, vec2, abs, max, min, length, float, smoothstep, fwidth, mix, uniform } = THREE.TSL;
    const U = { size: uniform(new THREE.Vector2(1, 1)), r: uniform(0.01), rimW: uniform(0.002), top: uniform(new THREE.Color()), bottom: uniform(new THREE.Color()), rim: uniform(new THREE.Color()), rimMix: uniform(0), alpha: uniform(1) };
    m = new THREE.MeshBasicNodeMaterial({ transparent: true });
    const p = uv().sub(0.5).mul(U.size), q = abs(p).sub(U.size.mul(0.5).sub(U.r));
    const dist = length(max(q, float(0))).add(min(max(q.x, q.y), float(0))).sub(U.r), fw = fwidth(dist); // (from the edge, in metres; inside is below 0)
    const onRim = smoothstep(fw.negate().sub(U.rimW), fw.negate().sub(U.rimW.mul(0.4)), dist);
    m.colorNode = mix(mix(U.bottom, U.top, uv().y), U.rim, onRim.mul(U.rimMix));
    m.opacityNode = float(1).sub(smoothstep(fw.negate(), fw, dist)).mul(U.alpha);
    m.userData.U = U;
  }
  const U = m.userData.U; U.size.value.set(w, h); U.r.value = r; U.rimW.value = Math.min(w, h) * 0.02; paint(U, c);
  if (!plane.geo) plane.geo = new THREE.PlaneGeometry(1, 1);
  const mesh = new THREE.Mesh(plane.geo, m); mesh.scale.set(w, h, 1); mesh.userData.U = U; mesh.userData.pooled = true; return mesh;
}
function paint(U, c) { U.top.value.set(c.top); U.bottom.value.set(c.bottom); U.rim.value.set(c.rim); U.rimMix.value = c.rimMix; U.alpha.value = c.alpha; }

export function makeWindows(THREE, font, scene) {
  const state = { open: false, app: '', opened: 0, closed: 0, hover: '' };
  let win = null, btns = [];
  // (letter sizes in degrees, the size of the letters as set, of which capitals are 0.727 in the Inter face: so words have
  // capitals 2.33 degrees tall, the VR test room's rule of 2.3 and VR Portal's least; until 6 Dec 2026 1.9 and 2.0)
  const sizes = { title: 3.6, body: 3.2, button: 3.2 };
  // a button, and one that is on (a lighter face and a brighter rim): gold is kept for one thing only, the button the ring is
  // on (the art director's rule; until 7 Dec 2026 a switch that was on wore a gold rim too, and gold was everywhere)
  const BTN = { top: '#3a4a6c', bottom: '#243049', rim: '#ffffff', rimMix: 0.45, alpha: 0.96 }, SEL = { top: '#5a73a6', bottom: '#3a4d78', rim: '#ffffff', rimMix: 0.85, alpha: 0.96 };
  function close() { if (!win) return; if (state.warm) { state.warm = false; state.closed--; } scene.remove(win); win.traverse((o) => { if (o.userData.pooled) pool.push(o.material); else if (o.geometry) o.geometry.dispose(); }); win = null; btns = []; state.open = false; state.hover = ''; state.closed++; } /* (the shapes' materials go back to the pool; the words' geometry is let go) */
  // A window: app = { name, about, buttons: [{ id, label, selected, wide }] } (choices, two to a row; wide ones take a
  // row of their own), with Close always last, below them. keep: made again where it is (after a choice changes it).
  // warm: a window drawn once behind you, out of sight, so the graphics chip builds its programs before the first real
  // one opens (building them as it opens cost a 67 ms pause in the view, measured on a desktop).
  function open(app, headQ, warm, keep) {
    const was = keep && win ? { p: win.position.clone(), q: win.quaternion.clone(), hover: state.hover } : null;
    if (win) { close(); state.closed--; } // (replacing a window is not closing one)
    // the buttons' words first, to know how wide the window must be: each button's words no wider than 88% of it (the VR
    // test room's rule is 90%); a window is widened for them, never narrowed below what its app asks
    const pad = deg(2.4), gapW = deg(2.0) * 0.6, colsN = Math.max(2, Math.min(4, app.cols || 2));
    const labels = (app.buttons || []).map((b) => textMesh(THREE, font, b.label, { em: deg(sizes.button), color: GLASS.ink, align: 'center' }));
    const need = (app.buttons || []).reduce((m, b, i) => Math.max(m, b.wide ? labels[i].userData.width / 0.88 : (labels[i].userData.width / 0.88) * colsN + gapW * (colsN - 1)), 0);
    const W = Math.max(deg(app.width || (app.buttons ? 34 : 30)), need + 2 * pad), inner = W - 2 * pad; /* (wider with choices: two to a row, each on one line; an app may ask for more) */
    const title = textMesh(THREE, font, app.title || app.name, { /* (title: what the window says at its top, where it is not just its name) */ em: deg(sizes.title), color: GLASS.ink, maxWidth: inner });
    const body = textMesh(THREE, font, app.about || '', { em: deg(sizes.body), color: GLASS.soft, maxWidth: inner, lineHeight: 1.35 });
    const btnW = deg(11), btnH = deg(4.4), gap = deg(2.0), half = (inner - gap * 0.6) / 2;
    // the choices, laid out in rows from the top: [ { b, x, w, row } ]
    const laid = []; let row = 0, col = 0;
    // (app.cols: three or four to a row for a window with many buttons, as VR Portal's Video window has; two otherwise)
    const cols = Math.max(2, Math.min(4, app.cols || 2)), cw = (inner - gap * 0.6 * (cols - 1)) / cols;
    for (const b of app.buttons || []) { if (b.wide) { if (col) { row++; col = 0; } laid.push({ b, x: 0, w: inner, row }); row++; continue; } laid.push({ b, x: -inner / 2 + cw / 2 + col * (cw + gap * 0.6), w: cw, row }); col++; if (col === cols) { row++; col = 0; } }
    const rows = row + (col ? 1 : 0), choicesH = rows ? rows * btnH + (rows - 1) * gap * 0.5 + gap : 0;
    const H = pad + title.userData.height + gap + body.userData.height + gap * 1.4 + choicesH + btnH + pad;
    win = new THREE.Group();
    const panel = rounded(THREE, W, H, deg(2.2), GLASS); panel.renderOrder = 10; win.add(panel);
    title.position.set(-W / 2 + pad, H / 2 - pad, 0.002); title.renderOrder = 12; win.add(title);
    const rule = new THREE.Mesh(new THREE.PlaneGeometry(inner, Math.max(0.0015, deg(0.08))), new THREE.MeshBasicMaterial({ color: GLASS.ink, transparent: true, opacity: 0.16, depthWrite: false }));
    rule.position.set(0, H / 2 - pad - title.userData.height - gap / 2, 0.001); rule.renderOrder = 11; win.add(rule);
    body.position.set(-W / 2 + pad, H / 2 - pad - title.userData.height - gap, 0.002); body.renderOrder = 12; win.add(body);
    const top = H / 2 - pad - title.userData.height - gap - body.userData.height - gap * 1.4;
    const laidOut = []; /* (each button where it is, for the measured layout below) */
    const button = (id, label, x, y, w, selected, made) => {
      const m = rounded(THREE, w, btnH, btnH / 2, selected ? SEL : BTN);
      m.position.set(x, y, 0.003); m.renderOrder = 13; win.add(m);
      const t = made || textMesh(THREE, font, label, { em: deg(sizes.button), color: GLASS.ink, align: 'center' }); t.position.set(x, y, 0.005); t.renderOrder = 14; win.add(t); /* (beside the button, not in it: the button is a scaled square) */
      m.userData.id = id; m.userData.label = t; m.userData.text = label; m.userData.selected = !!selected; btns.push(m); laidOut.push({ id, x, y, w, h: btnH, tw: t.userData.width }); return m;
    };
    laid.forEach((l) => button(l.b.id, l.b.label, l.x, top - l.row * (btnH + gap * 0.5) - btnH / 2, l.w, l.b.selected, labels[(app.buttons || []).indexOf(l.b)]));
    button('close', 'Close', 0, -H / 2 + pad + btnH / 2, btnW, false);
    if (was) { win.position.copy(was.p); win.quaternion.copy(was.q); }
    else {
      // where it opens: straight ahead of the head, level within 25 degrees up or down, facing you; it then stays put
      const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(headQ), yaw = Math.atan2(fwd.x, -fwd.z), pitch = Math.max(-45, Math.min(25, (Math.asin(Math.max(-1, Math.min(1, fwd.y))) * 180) / Math.PI + (app.pitchShift || 0))) * (Math.PI / 180); /* (pitchShift: an app's window may open lower, as the 3D viewer's does, below its model) */
      win.position.set(Math.sin(yaw) * Math.cos(pitch) * DIST, Math.sin(pitch) * DIST, -Math.cos(yaw) * Math.cos(pitch) * DIST); win.lookAt(0, 0, 0);
    }
    if (warm) { const hot = textMesh(THREE, font, 'Close', { em: deg(sizes.button), color: GLASS.hotInk, align: 'center' }); hot.position.z = 0.004; win.add(hot);
      win.rotateY(Math.PI); win.traverse((o) => { o.frustumCulled = false; }); scene.add(win); state.warm = true; return; }
    scene.add(win); state.open = true; state.app = app.name; state.about = app.about; state.openedAt = performance.now(); if (!was) state.opened++; /* (openedAt: when its buttons appeared, for resting: a thing that appears under the ring is not picked) */
    state.size = { titleDeg: sizes.title, bodyDeg: sizes.body, buttonDeg: sizes.button, closeAcrossDeg: 11 };
    // The window measured, in degrees as seen from the eye (for the checks, against the VR test room's rules: capitals at
    // least 2.3 degrees tall, things to pick at least 3 across, words no wider than 90% of their button, at least 1 degree
    // between buttons, nothing more than 40 degrees down): capitals are 0.727 of a letter's size in the Inter face.
    { const toDeg = (m) => (2 * Math.atan(m / 2 / DIST) * 180) / Math.PI, CAP = 0.727, wp = (Math.asin(Math.max(-1, Math.min(1, win.position.y / DIST))) * 180) / Math.PI;
      state.layout = { pitch: +wp.toFixed(1), caps: { title: +(sizes.title * CAP).toFixed(2), body: +(sizes.body * CAP).toFixed(2), button: +(sizes.button * CAP).toFixed(2) },
        gapAcross: +toDeg(gap * 0.6).toFixed(2), gapDown: +toDeg(gap * 0.5).toFixed(2), wide: +toDeg(W).toFixed(1), tall: +toDeg(H).toFixed(1),
        buttons: laidOut.map((b) => ({ id: b.id, across: +toDeg(b.w).toFixed(1), tall: +toDeg(b.h).toFixed(1), fit: +(b.tw / b.w).toFixed(2), pitch: +(wp + toDeg(b.y)).toFixed(1), side: +toDeg(Math.abs(b.x)).toFixed(1) })) }; } /* (side: how far its middle is from the window's middle, as the VR test room measures it) */
    if (was && was.hover) { state.hover = ''; win.updateMatrixWorld(true); } // (the ring's button is lit again on the next look)
  }
  function lit(id, on) { const b = btns.find((x) => x.userData.id === id); if (!b) return; paint(b.userData.U, b.userData.selected ? SEL : BTN); if (on) { b.userData.U.top.value.set(GLASS.hot); b.userData.U.bottom.value.set('#e9b860'); } b.userData.label.material = material(font, on ? GLASS.hotInk : GLASS.ink); }
  // the same window with its choices changed (which is marked, a button's words): changed in place, nothing made anew
  function update(app) {
    if (!win || state.app !== app.name || app.about !== state.about) return false; const want = app.buttons || []; /* (its words changed too: made again where it is) */
    if (want.length !== btns.length - 1 || want.some((b, k) => btns[k].userData.id !== b.id)) return false;
    want.forEach((b, k) => { const m = btns[k]; m.userData.selected = !!b.selected;
      if (b.label !== m.userData.text) { const old = m.userData.label, t = textMesh(THREE, font, b.label, { em: deg(sizes.button), color: GLASS.ink, align: 'center' }); t.position.copy(old.position); t.renderOrder = 14; win.remove(old); old.geometry.dispose(); win.add(t); m.userData.label = t; m.userData.text = b.label; }
      lit(b.id, state.hover === b.id); });
    return true;
  }
  // what the ring is on: a button (its id), elsewhere on the window ('window'), or neither ('')
  function aim(ray) {
    let now = '';
    if (win) { const hit = btns.find((b) => ray.intersectObject(b, false).length); now = hit ? hit.userData.id : ray.intersectObject(win.children[0], false).length ? 'window' : ''; }
    if (now !== state.hover) { if (state.hover) lit(state.hover, false); if (now && now !== 'window') lit(now, true); state.hover = now; }
    return now;
  }
  // where the open window is, and its size (for the Water style's burst)
  const current = () => (win ? { pos: win.position.clone(), quat: win.quaternion.clone(), w: win.children[0].scale.x, h: win.children[0].scale.y } : null);
  // the open window moved to stand at this yaw (radians) and pitch (degrees), facing you; its measured layout moved with it
  function moveTo(yaw, pitchDeg) { if (!win) return; const pitch = (pitchDeg * Math.PI) / 180, was = state.layout ? state.layout.pitch : 0;
    win.position.set(Math.sin(yaw) * Math.cos(pitch) * DIST, Math.sin(pitch) * DIST, -Math.cos(yaw) * Math.cos(pitch) * DIST); win.lookAt(0, 0, 0); win.updateMatrixWorld(true);
    if (state.layout) { const d = pitchDeg - was; state.layout.pitch = +pitchDeg.toFixed(1); state.layout.buttons.forEach((b) => { b.pitch = +(b.pitch + d).toFixed(1); }); } }
  // A frame: a glass panel with a name along its top, nothing on it to pick, for something that stands in front of it (the
  // 3D viewer's model). wDeg, hDeg: its size in degrees at dist metres; its name's capitals 2.6 degrees (as a title).
  // -> { group, setTitle(text), place(yaw, pitch) }
  function frame(wDeg, hDeg, dist) {
    const at = (d) => 2 * dist * Math.tan((d * Math.PI) / 360), w = at(wDeg), h = at(hDeg), g = new THREE.Group();
    const back = rounded(THREE, w, h, at(2.2), GLASS); back.renderOrder = -5; back.material.depthWrite = false; g.add(back); /* (drawn before the model, so the model stands in front of it) */
    let name = null, tab = null;
    const api = { group: g,
      // its name in a tab on its top edge, like a window's title bar: above the glass, so the model in front never hides it
      setTitle(text) { if (name && name.userData.text === text) return; if (name) { g.remove(name); name.geometry.dispose(); } if (tab) { g.remove(tab); pool.push(tab.material); tab = null; }
        name = textMesh(THREE, font, text, { em: at(sizes.title), color: GLASS.ink, maxWidth: w - 2 * at(2.4) }); name.userData.text = text;
        const tw = name.userData.width + 2 * at(2.2), th = name.userData.height + 2 * at(1.1); tab = rounded(THREE, tw, th, at(1.6), GLASS); tab.renderOrder = -5; tab.material.depthWrite = false;
        tab.position.set(-w / 2 + at(2.4) + tw / 2, h / 2 + th / 2 + at(0.6), 0); g.add(tab);
        name.position.set(-w / 2 + at(2.4) + at(2.2), h / 2 + at(0.6) + th - at(1.1), 0.002); name.renderOrder = -4; g.add(name); },
      place(yaw, pitch) { g.position.set(Math.sin(yaw) * Math.cos(pitch) * dist, Math.sin(pitch) * dist, -Math.cos(yaw) * Math.cos(pitch) * dist); g.lookAt(0, 0, 0); g.updateMatrixWorld(true); } };
    scene.add(g); g.visible = false; return api;
  }
  return { open, close, aim, update, current, moveTo, frame, state };
}
