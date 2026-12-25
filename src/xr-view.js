// The headset (WebXR, Meta Quest), the view's side: the head, the eyes, and what your hands do. The page's side is
// src/xr.js. The controls are Meta's own layout:
//   point with a controller or a hand: a short beam shows the way and a ring sits where it lands
//   the trigger, A, or a pinch picks; held, it draws in Paint and turns a model. The grip turns a model too
//   B or Y goes back (closes what is open); X or the menu button opens Settings
//   either stick to the side turns everything round you by 45 degrees, at a push
// With no controller or hand in sight you aim with your head and rest the ring on a thing, as on the phone.
// Everything the home shows stands round a middle point, straight ahead of where you were when it started; the headset
// gives your head's place and turn from there, so you can lean and step. Recenter puts that middle point back at you.
// makeXR(THREE, renderer, scene, cam) -> { begin(session, draw, ended), head(q), point(ray, headQ), ring(ring, at), render(), recenter(), eyeHeight(), stats() }
import { xr } from './xr.js';
const BEAM = 0.35, TURN = Math.PI / 4; /* (metres: Meta's own length for a controller's beam; its middle choice for a turn) */

export function makeXR(THREE, renderer, scene, cam) {
  const M = () => new THREE.Matrix4(), V = () => new THREE.Vector3(), headM = M(), headInv = M(), rig = M(), m1 = M(), v1 = V(), one = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0), eyes = [], hands = {};
  const S = { on: false, w: 0, h: 0, lost: 0, hand: 'right', points: false, beam: false, held: false, grip: false, turns: 0, backs: 0, swaps: 0, recenters: 0, pulses: 0, floor: 0 };
  let session = null, ready = true, was = {}, over = '', made = false, floorRef = null; const pinches = {};
  const flat = (color, o = {}) => new THREE.MeshBasicMaterial({ color, ...o });

  // the controllers and hands, drawn so you can see them: plain shapes of our own, not Meta's
  function make() { made = true;
    const strip = new OffscreenCanvas(4, 64), g = strip.getContext('2d'), f = g.createLinearGradient(0, 0, 0, 64); f.addColorStop(0, 'rgba(255,255,255,0)'); f.addColorStop(1, 'rgba(255,255,255,0.9)'); g.fillStyle = f; g.fillRect(0, 0, 4, 64);
    // (all marked transparent, though solid: the scene behind is drawn among the see-through things, over everything solid)
    const lay = { transparent: true }, beamMat = flat(0xe9eef5, { map: new THREE.CanvasTexture(strip), transparent: true, depthWrite: false }), dark = flat(0x243049, lay), mid = flat(0x3a4a6c, lay), lit = flat(0xffd88a, lay), skin = flat(0xb9c3d2, lay), ball = new THREE.SphereGeometry(1, 10, 8);
    for (const h of ['left', 'right']) {
      const s = hands[h] = { seen: false, held: false, grip: false, o: V(), d: V(), body: new THREE.Group(), aim: new THREE.Group(), joints: new THREE.InstancedMesh(ball, skin, 25) };
      const add = (geo, mat, x, y, z, rx = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.x = rx; m.renderOrder = 50; s.body.add(m); };
      add(new THREE.CapsuleGeometry(0.016, 0.075, 4, 12), dark, 0, 0, 0.02, Math.PI / 2); add(new THREE.CylinderGeometry(0.026, 0.024, 0.016, 24), mid, 0, 0.012, -0.045);
      add(new THREE.CylinderGeometry(0.008, 0.008, 0.012, 12), dark, 0, 0.024, -0.05); add(new THREE.CylinderGeometry(0.0045, 0.0045, 0.004, 12), lit, h === 'left' ? 0.012 : -0.012, 0.021, -0.034); add(new THREE.BoxGeometry(0.014, 0.02, 0.012), dark, 0, -0.008, -0.064);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.0012, 0.0024, BEAM, 8, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -BEAM / 2 - 0.02), beamMat); beam.renderOrder = 51; s.aim.add(beam);
      s.joints.frustumCulled = false; s.joints.renderOrder = 50; for (const o of [s.body, s.aim, s.joints]) { o.visible = false; o.matrixAutoUpdate = false; scene.add(o); } } }

  // the picture's edges are smoothed as three.js draws it, after the session is made: the headset's own picture is then not
  // smoothed a second time (three.js keeps the picture it draws into, so that is made again when the smoothing changes)
  function smooth(n) { if (renderer._samples === n) return; renderer._samples = n; if (renderer._frameBufferTarget) { renderer._frameBufferTarget.dispose(); renderer._frameBufferTarget = null; } }

  async function begin(s, draw, ended) { const x = renderer.xr; if (!made) make();
    x._useLayers = false; x.setReferenceSpaceType('local'); /* (three.js's older of its two ways, one picture for both eyes; nought is your head when it starts) */
    // hands (and any simple controller): the headset's own pinch
    s.addEventListener('selectstart', (e) => { pinches[e.inputSource.handedness] = true; }); s.addEventListener('selectend', (e) => { delete pinches[e.inputSource.handedness]; });
    s.addEventListener('end', () => { setTimeout(() => smooth(0)); /* (a moment later: three.js, told of the same end just after this, puts that kept picture away itself, and stops part way if it is gone) */ renderer.setAnimationLoop(null); S.on = S.points = S.beam = false; session = null; for (const h in hands) for (const o of [hands[h].body, hands[h].aim, hands[h].joints]) o.visible = false; ended(); }, { once: true });
    await renderer.setAnimationLoop(draw); await x.setSession(s); x.enabled = false; /* (three.js calls draw with each of the headset's pictures and keeps the session; the eyes are drawn here) */
    x.setFoveation(0.5); /* (the picture's rim, where the lenses blur, drawn coarser: smooth before sharp) */
    session = s; rig.identity(); was = {}; over = ''; ready = true; S.floor = 0; floorRef = null; s.requestReferenceSpace('local-floor').then((r) => { floorRef = r; }, () => {});
    Object.assign(S, { on: true, lost: 0, turns: 0, backs: 0, swaps: 0, recenters: 0, pulses: 0 }); for (const h in pinches) delete pinches[h];
    s.updateRenderState({ depthNear: cam.near, depthFar: cam.far }); }

  // where the head is now (its turn into q, its place into the camera), in metres from the middle of the home
  function head(q) { const x = renderer.xr, f = x.getFrame && x.getFrame(), pose = f && f.getViewerPose(x.getReferenceSpace()); if (!pose) { S.lost++; return false; }
    headM.fromArray(pose.transform.matrix); headInv.copy(headM).invert(); headM.premultiply(rig).decompose(cam.position, q, one);
    if (floorRef && !S.floor) { const p = f.getViewerPose(floorRef); if (p && p.transform.position.y > 0.5) S.floor = p.transform.position.y - pose.transform.position.y; } /* (how high the middle of the home stands above the floor, as the headset knows it) */
    return true; }
  // turned on the spot where you stand
  function turnBy(a) { const p = cam.position; m1.makeRotationAxis(UP, a).setPosition(p.x, 0, p.z).multiply(M().makeTranslation(-p.x, 0, -p.z)); rig.premultiply(m1); S.turns++; }
  // straight ahead is where you face now, and the middle of the home is where your head is
  function recenter() { const e = new THREE.Euler().setFromRotationMatrix(headM, 'YXZ'); m1.makeRotationAxis(UP, -e.y).multiply(M().makeTranslation(-cam.position.x, 0, -cam.position.z)); rig.premultiply(m1); headM.premultiply(m1); headM.decompose(cam.position, cam.quaternion, one); cam.updateMatrixWorld(); S.recenters++; }

  const isTouch = (f) => f.gamepad && f.gamepad.mapping === 'xr-standard' && f.gamepad.axes.length >= 4 && f.gamepad.buttons.length >= 6;
  const pulse = (k, ms) => { const f = session && [...session.inputSources].find((x) => x.handedness === S.hand), h = f && f.gamepad && f.gamepad.hapticActuators && f.gamepad.hapticActuators[0]; S.pulses++; if (h && h.pulse) try { const r = h.pulse(k, ms); if (r && r.catch) r.catch(() => {}); } catch (e) {} };

  // the hands, once a picture: the line you point along goes into the ray. Returns what was asked for: { points, back, menu }
  function point(ray) { const x = renderer.xr, f = x.getFrame && x.getFrame(), ref = x.getReferenceSpace(), out = { points: false, back: false, menu: false }; if (!f || !session) return out;
    for (const h in hands) hands[h].seen = false; let kind = '', side = 0;
    for (const src of session.inputSources) { const s = hands[src.handedness], pose = s && f.getPose(src.targetRaySpace, ref), t = isTouch(src), h = src.handedness; if (!pose) continue;
      m1.fromArray(pose.transform.matrix).premultiply(rig); s.aim.matrix.copy(m1); s.o.setFromMatrixPosition(m1); s.d.set(0, 0, -1).transformDirection(m1); s.seen = true; if (t || !kind) kind = t ? 'touch' : 'hands';
      const grip = src.gripSpace && f.getPose(src.gripSpace, ref); if (grip) s.body.matrix.fromArray(grip.transform.matrix).premultiply(rig); s.body.visible = !!grip && !src.hand;
      let n = 0; if (src.hand && f.getJointPose) for (const js of src.hand.values()) { const j = f.getJointPose(js, ref); if (!j || n > 24) continue; m1.fromArray(j.transform.matrix).premultiply(rig).scale(v1.setScalar(Math.min(0.009, j.radius || 0.007))); s.joints.setMatrixAt(n++, m1); }
      s.joints.count = n; if (n) s.joints.instanceMatrix.needsUpdate = true;
      const b = t ? src.gamepad.buttons : [], on = (i) => !!(b[i] && (b[i].pressed || b[i].value > 0.6)), press = (i) => { const k = h + i, now = on(i), hit = now && !was[k]; was[k] = now; return hit; };
      const held = t ? on(0) || on(4) && h === 'right' : !!pinches[h], began = held && !s.held; s.held = held; s.grip = on(1); /* (A is the same as the trigger, wherever the right hand points) */
      if (began && S.hand !== h) { S.hand = h; S.swaps++; } /* (the hand that picks is the hand that points) */
      if (t) { if (press(5)) out.back = true; if (h === 'left' ? press(4) | press(7) : 0) out.menu = true; if (Math.abs(src.gamepad.axes[2]) > Math.abs(side)) side = src.gamepad.axes[2]; } }
    if (kind) xr.scheme = kind; const o = S.hand === 'left' ? 'right' : 'left'; if (!hands[S.hand].seen && hands[o].seen) S.hand = o;
    const now = hands[S.hand]; S.points = out.points = now.seen; S.held = now.seen && now.held; S.grip = now.seen && now.grip; S.beam = now.seen;
    for (const h in hands) { const s = hands[h]; if (!s.seen) s.held = false; s.body.visible = s.body.visible && s.seen; s.joints.visible = s.seen && s.joints.count > 0; s.aim.visible = s.seen && s === now; for (const q of [s.body, s.aim, s.joints]) q.matrixWorldNeedsUpdate = true; }
    if (now.seen) ray.set(now.o, now.d);
    if (Math.abs(side) < 0.3) ready = true; else if (ready && Math.abs(side) > 0.6) { ready = false; turnBy(-Math.sign(side) * TURN); pulse(0.2, 15); }
    if (out.back) S.backs++; return out; }

  // the ring, where the line lands and one size to the eye; nothing there, no ring (the beam still shows the way)
  function ring(r, at) { if (!S.points) { r.position.set(0, 0, -1.25); r.scale.setScalar(1); r.visible = true; return; }
    r.visible = !!at; if (!at) return; v1.copy(at).applyMatrix4(m1.copy(cam.matrixWorld).invert()); if (v1.z > -0.06) { r.visible = false; return; }
    r.scale.setScalar(Math.max(0.2, v1.length()) / 1.25); r.position.copy(v1).multiplyScalar(0.99); }
  // felt in the controller: lightly as the line comes onto something, more as it is picked
  const feel = (on) => { if (on !== over) { over = on; if (on && S.points) pulse(0.15, 10); } };

  function render() { const out = renderer.getOutputRenderTarget(), cams = renderer.xr.getCamera().cameras; if (!out) return; smooth(4); renderer.setScissorTest(true); out.scissorTest = true; renderer.autoClear = true;
    cams.forEach((e, i) => { const eye = eyes[i] || (eyes[i] = new THREE.PerspectiveCamera()), v = e.viewport; eye.matrixAutoUpdate = eye.matrixWorldAutoUpdate = false; eye.near = cam.near; eye.far = cam.far; eye.coordinateSystem = renderer.coordinateSystem;
      eye.matrixWorld.copy(cam.matrixWorld).multiply(headInv).multiply(e.matrix); eye.matrix.copy(eye.matrixWorld); eye.matrixWorldInverse.copy(eye.matrixWorld).invert(); eye.projectionMatrix.copy(e.projectionMatrix); eye.projectionMatrixInverse.copy(e.projectionMatrixInverse);
      renderer.setViewport(v.x, v.y, v.z, v.w); renderer.setScissor(v.x, v.y, v.z, v.w); out.scissor.copy(v); S.w = v.z; S.h = v.w; renderer.render(scene, eye); });
    renderer.autoClear = false; renderer.setScissorTest(false); }
  return { S, begin, head, point, ring, feel, picked: () => pulse(0.5, 30), render, recenter, eyeHeight: () => S.floor, stats: () => ({ ...S, scheme: xr.scheme, yaw: Math.round((new THREE.Euler().setFromQuaternion(cam.quaternion, 'YXZ').y * 180) / Math.PI), x: +cam.position.x.toFixed(2), z: +cam.position.z.toFixed(2) }) };
}
