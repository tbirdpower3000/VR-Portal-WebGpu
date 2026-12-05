// Windows (step 3), for the drawing thread. A pinch on a tile opens its window in front of you; it stays where it
// opened as the head turns, as in VR Portal. Look at Close and pinch to close it. The window's body and buttons are
// drawn as rounded shapes worked out on the graphics chip (sharp at any distance, like the letters), in the colours of
// VR Portal's own window style ("glass"); the words are the sharp letters of text.js.
// makeWindows(THREE, font, scene) -> { open(app, headQuat), close(), aim(raycaster) -> 'close' | 'window' | '', state }
import { textMesh, material } from './text.js';

const DIST = 1.25;                                         // metres from the eyes
const deg = (d) => 2 * DIST * Math.tan((d * Math.PI) / 360); // a size in degrees, as metres at that distance
// (solid, where VR Portal's glass is 0.9 see-through: here, mixed in linear light, even 0.97 let the tiles behind show
// through the words; checked on a desktop, with and without the lens)
const GLASS = { top: '#2c3c5e', bottom: '#090e1b', alpha: 1, rim: '#ffffff', rimMix: 0.38, ink: '#e9eef5', soft: '#c3cdd7', hot: '#ffd88a', hotInk: '#1b1300' };

// a rounded oblong w by h metres, corner r, with a light rim; its colours can be changed (for the lit button)
function rounded(THREE, w, h, r, c) {
  const { uv, vec2, abs, max, min, length, float, smoothstep, fwidth, mix, uniform } = THREE.TSL;
  const U = { top: uniform(new THREE.Color(c.top)), bottom: uniform(new THREE.Color(c.bottom)), rim: uniform(new THREE.Color(c.rim)), rimMix: uniform(c.rimMix), alpha: uniform(c.alpha) };
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true });
  const p = uv().sub(0.5).mul(vec2(w, h)), q = abs(p).sub(vec2(w / 2 - r, h / 2 - r));
  const dist = length(max(q, float(0))).add(min(max(q.x, q.y), float(0))).sub(r), fw = fwidth(dist); // (from the edge, in metres; inside is below 0)
  const rimW = Math.min(w, h) * 0.02;
  const onRim = smoothstep(fw.negate().sub(rimW), fw.negate().sub(rimW * 0.4), dist);
  m.colorNode = mix(mix(U.bottom, U.top, uv().y), U.rim, onRim.mul(U.rimMix));
  m.opacityNode = float(1).sub(smoothstep(fw.negate(), fw, dist)).mul(U.alpha);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); mesh.userData.U = U; return mesh;
}

export function makeWindows(THREE, font, scene) {
  const state = { open: false, app: '', opened: 0, closed: 0, hover: '' };
  let win = null, btn = null;
  const sizes = { title: 3.4, body: 2.6, button: 2.8 }; // (letter sizes in degrees; VR Portal's least is 2.3)
  function close() { if (!win) return; if (state.warm) { state.warm = false; state.closed--; } scene.remove(win); win.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material && o.userData.U) o.material.dispose(); }); win = null; btn = null; state.open = false; state.hover = ''; state.closed++; }
  // warm: a window drawn once behind you, out of sight, so the graphics chip builds its programs before the first real
  // one opens (building them as it opens cost a 67 ms pause in the view, measured on a desktop)
  function open(app, headQ, warm) {
    if (win) { close(); state.closed--; } // (replacing a window is not closing one)
    const W = deg(30), pad = deg(2.4), inner = W - 2 * pad;
    const title = textMesh(THREE, font, app.name, { em: deg(sizes.title), color: GLASS.ink, maxWidth: inner });
    const body = textMesh(THREE, font, app.about || '', { em: deg(sizes.body), color: GLASS.soft, maxWidth: inner, lineHeight: 1.35 });
    const btnW = deg(11), btnH = deg(4.4), gap = deg(2.0);
    const H = pad + title.userData.height + gap + body.userData.height + gap * 1.4 + btnH + pad;
    win = new THREE.Group();
    const panel = rounded(THREE, W, H, deg(2.2), GLASS); panel.renderOrder = 10; win.add(panel);
    title.position.set(-W / 2 + pad, H / 2 - pad, 0.002); title.renderOrder = 12; win.add(title);
    const rule = new THREE.Mesh(new THREE.PlaneGeometry(inner, Math.max(0.0015, deg(0.08))), new THREE.MeshBasicMaterial({ color: GLASS.ink, transparent: true, opacity: 0.16, depthWrite: false }));
    rule.position.set(0, H / 2 - pad - title.userData.height - gap / 2, 0.001); rule.renderOrder = 11; win.add(rule);
    body.position.set(-W / 2 + pad, H / 2 - pad - title.userData.height - gap, 0.002); body.renderOrder = 12; win.add(body);
    btn = rounded(THREE, btnW, btnH, btnH / 2, { top: '#3a4a6c', bottom: '#243049', rim: '#ffffff', rimMix: 0.45, alpha: 0.96 });
    btn.position.set(0, -H / 2 + pad + btnH / 2, 0.003); btn.renderOrder = 13; win.add(btn);
    const label = textMesh(THREE, font, 'Close', { em: deg(sizes.button), color: GLASS.ink, align: 'center' }); label.position.set(0, 0, 0.002); label.renderOrder = 14; btn.add(label); btn.userData.label = label;
    // where it opens: straight ahead of the head, level within 25 degrees up or down, facing you; it then stays put
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(headQ), yaw = Math.atan2(fwd.x, -fwd.z), pitch = Math.max(-25, Math.min(25, (Math.asin(Math.max(-1, Math.min(1, fwd.y))) * 180) / Math.PI)) * (Math.PI / 180);
    win.position.set(Math.sin(yaw) * Math.cos(pitch) * DIST, Math.sin(pitch) * DIST, -Math.cos(yaw) * Math.cos(pitch) * DIST); win.lookAt(0, 0, 0);
    if (warm) { const hot = textMesh(THREE, font, 'Close', { em: deg(sizes.button), color: GLASS.hotInk, align: 'center' }); hot.position.z = 0.004; win.add(hot);
      win.rotateY(Math.PI); win.traverse((o) => { o.frustumCulled = false; }); scene.add(win); state.warm = true; return; }
    scene.add(win); state.open = true; state.app = app.name; state.opened++;
    state.size = { titleDeg: sizes.title, bodyDeg: sizes.body, buttonDeg: sizes.button, closeAcrossDeg: 11 };
  }
  function lit(on) { if (!btn) return; const U = btn.userData.U; U.top.value.set(on ? GLASS.hot : '#3a4a6c'); U.bottom.value.set(on ? '#e9b860' : '#243049'); btn.userData.label.material = material(font, on ? GLASS.hotInk : GLASS.ink); }
  // what the ring is on: the Close button, elsewhere on the window, or neither
  function aim(ray) {
    let now = '';
    if (win) { if (ray.intersectObject(btn, false).length) now = 'close'; else if (ray.intersectObject(win.children[0], false).length) now = 'window'; }
    if (now !== state.hover) { lit(now === 'close'); state.hover = now; }
    return now;
  }
  return { open, close, aim, state };
}
