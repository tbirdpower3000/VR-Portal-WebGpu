// The view, drawn in a background thread of its own (a module worker with an OffscreenCanvas), so nothing the page does
// can make a picture late. The page sends: the canvas once, the head's turn whenever the motion sensor gives it, and the
// camera's pictures as video frames. This draws the room behind (the camera picture), the tiles on a curve round you,
// and the pointer ring in the middle of the view, for both eyes, as often as the screen allows, and sends back once a
// second how it is going.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.178.0/build/three.webgpu.min.js';
import { makeFont } from './text.js';
import { makeWindows } from './windows.js';
import { makeSurroundings } from './surroundings.js';
import { makeTiles } from './tiles.js';
import { makeTileWall } from './tile-wall.js';
import { makeWater } from './water.js';
import { makeSkyMarks } from './skymarks.js';
import { makeWebcam } from './webcam.js';
import { makeViewer, pooledThree } from './viewer.js';
import { makeBlocks } from './blocks.js';
import { makeTryout } from './tryout.js';
import { makeSelftest } from './selftest.js';
import { makeRoom } from './room.js';
import { makeVideo } from './video.js';
import { makeVideoWall } from './video-wall.js';
import { makePaint } from './paint.js';
import { loadVRPortal } from './vrportal-parts.js';
import { xr as headset, xrWords } from './xr.js';
import { makeXR } from './xr-view.js'; /* (0.29.0: a WebXR headset, Meta Quest) */

const D = Math.PI / 180;
let renderer = null, scene = null, cam = null, stereo = null, back = null, backTex = null, tiles = null, ring = null;
// The 3D viewer's model in a window of its own (the owner, 6 Dec 2026: "lets put the 3-d model in it's own window"): a
// glass frame just behind it, 40 by 26 degrees at 1.45 m (the model stands 1.1 m off, about 22 degrees across), with the
// model's name along its top; shown while a model is open, where the viewer put it.
let viewFrame = null, viewFrameAt = null; /* (40 by 26 degrees at 1.45 m, its middle 6 degrees up: its foot 7 down; the model, about 21 degrees, fits with its name above) */
function placeViewFrame() {
  if (!viewFrame && wins && wins.frame) viewFrame = wins.frame(40, 26, 1.45); if (!viewFrame) return;
  const on = !!(viewer && viewer.v.on && viewer.v.model); viewFrame.group.visible = on; if (!on) { viewFrameAt = null; return; }
  const yaw = viewer.v.place ? viewer.v.place.yaw : 0; if (viewFrameAt !== yaw) { viewFrameAt = yaw; viewFrame.place(yaw, (6 * Math.PI) / 180); }
  viewFrame.setTitle(viewer.v.model.title || '3D viewer');
  // its buttons' window, placed by measurement whenever it is made: its top just under the frame (whose foot is 7
  // degrees down), so it hides nothing of the model, and its lowest button within 40 degrees down
  if (wins && wins.state.app === '3D viewer' && wins.state.layout && viewWinAt !== wins.state.openedAt) { viewWinAt = wins.state.openedAt; wins.moveTo(yaw, -8.5 - wins.state.layout.tall / 2); }
}
let viewWinAt = 0;
let tileWall = null; /* (Settings > Layout: the Wall) */
let refrontVideo = false, testVidFrame = false; /* (testVidFrame: the checks' frame where the video screen is meant to be) */
let surr = null, saved = {}, NAMES = [], VREP = null, tilesApi = null, waterApi = null, vrErr = '', webcam = null, camPending = null, viewer = null, blocks = null, wall = null, REC = null, paint = null, tryout = null, selftest = null, room = null, video = null, skyMarks = null, sky = { on: false, res: 0, width: 0, looks: 0 }; /* (VREP: VR Portal's own drawing code, loaded; tilesApi: the tiles drawn by it) */
 /* (the surroundings, and the choices VR Portal saved) */
let rot = 0; /* (a quarter turn, in degrees, when the page stays upright but the phone is on its side: the camera's picture comes upright to the page, so it is turned back) */
let hs = null; const aimCam = new THREE.PerspectiveCamera(); /* (hs: a headset's head, eyes and hands, xr-view.js, or null; aimCam: a stand-in camera along the line you point, for the parts that aim with a camera) */
let W = 1, H = 1, dpr = 1, across = 100, head = new THREE.Quaternion(), aimed = -1, backend = '';
let lastFrame = null, frames = 0, camFrames = 0, picAspect = 0.5625;
// (step 2) the hand, as the hand thread last sent it: 21 points in parts of the camera's picture, steadied, and the pinch
let hand = null, handAt = 0, testPinch = null, pinch = false, wasPinch = false, handPts = null, picks = 0, pickName = '', pickAt = 0, handMsgs = 0;
const gaps = [], draws = []; let last = 0, sinceReport = 0, going = false, wantGo = false, stopped = false, paused = false;
function resize() { renderer.setSize(W, H, false); cam.aspect = (W / 2) / H; cam.updateProjectionMatrix(); }
function go() { if (going) return; going = true; noArm = performance.now() + 3000; /* (nothing armed for 3 s after Start: VR Portal's settle) */ last = 0; sinceReport = 0; gaps.length = 0; draws.length = 0; raf(draw); }
// the Rust part (head prediction), loaded once; until it is, the sensor's newest reading is used as it is
let core = null, out = null; const LEAD_MS = 25; /* (from drawing a picture to its being on the screen, about one and a half pictures) */
const abs = () => performance.timeOrigin + performance.now(); /* (a clock both threads share: the page sends its own readings on it) */
const coreReady = WebAssembly.instantiateStreaming(fetch(new URL('../wasm/portal_core.wasm', import.meta.url)), {}).then(({ instance }) => { core = instance.exports; out = new Float64Array(core.memory.buffer, core.out_ptr(), 4); }, () => { core = null; });
const predicted = new THREE.Quaternion();
const raf = typeof self.requestAnimationFrame === 'function' ? (f) => self.requestAnimationFrame(f) : (f) => setTimeout(() => f(performance.now()), 16);


function build(names) {
  scene = new THREE.Scene();
  cam = new THREE.PerspectiveCamera(80, (W / 2) / H, 0.05, 200); scene.add(cam);
  stereo = new THREE.StereoCamera(); stereo.eyeSep = 0.064;
  // the room behind: the camera's picture, far away and straight ahead of the head, as wide as the camera sees
  back = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0x000000, depthTest: false, depthWrite: false }));
  back.renderOrder = -20; back.position.z = -90; cam.add(back);
  // (step 5) what is round you: the room, dimmed, a scene, or black (VR Portal's own dial and scenes)
  skyMarks = makeSkyMarks(THREE, scene); /* (step 6: what the sky tracker follows) */
  webcam = makeWebcam(THREE, cam); if (camPending) webcam.set(camPending); /* (step 6: the Webcam's window and its Sending sign) */
  if (headset.on) { hs = makeXR(THREE, renderer, scene, cam); xrBack(); }
  room = makeRoom(THREE, scene, hs ? aimCam : cam, saved.room, (v) => self.postMessage({ save: { vrRoom: v } })); /* (Room measure: VR Portal's, its marks kept under its own name) */
  surr = makeSurroundings(THREE, scene, back); surr.choose(saved.scene || 'sky'); surr.dark(!!saved.dark); surr.set(hs && !headset.room ? 1 : +saved.value || 0); /* (a headset that cannot show the room: the scene) */
  // the tiles: made before Start, each drawn by VR Portal's own code in the style in use (setupTiles, tiles.js)
  tiles = new THREE.Group(); scene.add(tiles); NAMES = names;
  // the pointer: a ring in the middle of the view, 1.25 m ahead
  ring = new THREE.Mesh(new THREE.RingGeometry(0.010, 0.014, 40), new THREE.MeshBasicMaterial({ color: 0xffd88a, depthTest: false, transparent: true }));
  ring.renderOrder = 30; ring.position.z = -1.25; cam.add(ring);
  ringFill = new THREE.Mesh(new THREE.CircleGeometry(0.0095, 32), new THREE.MeshBasicMaterial({ color: 0xffd88a, depthTest: false, transparent: true, opacity: 0.85 })); ringFill.renderOrder = 31; ringFill.scale.setScalar(0.001); ring.add(ringFill); /* (fills as a rest runs) */
  // the hand: 21 small dots where the camera sees its points, half a metre ahead (amber; green while pinching)
  handPts = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0045, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffc94a, depthTest: false, transparent: true, opacity: 0.95 }), 21);
  handPts.renderOrder = 40; handPts.frustumCulled = false; handPts.visible = false; cam.add(handPts);
}
// (0.29.0) On a headset the room is seen through its own cameras: the headset puts it behind whatever is drawn, wherever the
// picture is left clear. So Dimmed and Black are a dark sheet over it, in the place of the phone's camera picture.
function xrBack() { back.material.dispose(); back.material = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, depthTest: false, depthWrite: false }); back.scale.set(900, 900, 1); }
function xrRoomStep() { const s = surr.state, o = s.dark || s.value >= 1 ? 1 : 1 - (back.userData.dim == null ? 1 : back.userData.dim); back.material.opacity = o; back.visible = o > 0.001; }
// what the line you point along lands on, for the ring to sit there: worked out from what aim() found
const hitP = new THREE.Vector3(), hitPlane = new THREE.Plane(), hitN = new THREE.Vector3();
function planeAt(pos, quat) { hitPlane.setFromNormalAndCoplanarPoint(hitN.set(0, 0, 1).applyQuaternion(quat), pos); return ray.ray.intersectPlane(hitPlane, hitP); }
function levelAt(y) { return ray.ray.intersectPlane(hitPlane.set(hitN.set(0, 1, 0), -y), hitP); }
function xrLands() { const w = wins && wins.state.open && wins.state.hover ? wins.current() : null; if (w) return planeAt(w.pos, w.quat);
  if (viewer && viewer.state.hover) return hitP.copy(ray.ray.direction).multiplyScalar(0.9).add(ray.ray.origin);
  if (paint && paint.on && paint.state.hover) { const h = ray.intersectObject(paint.paint.mesh, false)[0]; return h ? h.point : null; }
  if (blocks && blocks.state.hover) { const a = blocks.b.aim, c = a.hit || a.place; return c ? blocks.b.cellWorld(c[0], c[1], c[2]) : levelAt(blocks.b.root.position.y); }
  if (aimed >= 0) { const m = tiles.children[aimed]; return planeAt(m.position, m.quaternion); }
  return room && room.on && ray.ray.direction.y < -0.07 ? levelAt(-room.state.h) : null; }
// the hands, once a picture, after what is pointed at is known: a pick as the trigger or pinch closes; held, it is the
// pinch that Paint draws with and that turns a model (turned two and a half times as far as the hand, which turns less than a head does)
const turnQ = new THREE.Quaternion(), turnE = new THREE.Euler();
function xrHands(ask) {
  ring.visible = true; hs.ring(ring, hs.S.points ? xrLands() : null); hs.feel(targetNow() || (blocks && blocks.state.hover ? 'blocks' : ''));
  if (ask.back) goBack(); else if (ask.menu) { if (wins && wins.state.open && /^(Settings|Status|About)/.test(wins.state.app)) goBack(); else if (wins) { putAway(); setPage = ''; wins.open(settingsApp(), predicted); } }
  pinch = hs.S.held || hs.S.grip && !!(viewer && viewer.v.on); if (hs.S.held && !wasPinch && pickNow('trigger')) hs.picked(); wasPinch = hs.S.held; handSeenAt = hs.S.points ? performance.now() : 0; /* (pointing: resting the ring picks nothing) */
  const d = ray.ray.direction; return hs.S.points ? turnQ.setFromEuler(turnE.set(Math.max(-1.4, Math.min(1.4, Math.asin(Math.max(-1, Math.min(1, d.y))) * 2.5)), Math.atan2(-d.x, -d.z) * 2.5, 0, 'YXZ')) : predicted; }
// every tool put away, the home's tiles back
function putAway() { if (viewer) viewer.close(); if (blocks) blocks.close(); if (paint) paint.close(); if (room) room.close(); if (wins && wins.state.open) wins.close(); }
// B or Y: one step back: from a page of Settings to its front, else what is open is closed
function goBack() { if (wins && wins.state.open && setPage && /^(Settings|Status|About)/.test(wins.state.app)) { choose('set:' + (setPage === 'status' || setPage === 'aboutapp' ? 'page:about' : 'back')); return; } putAway(); }

// (step 7) Picking, in VR Portal's three ways: a pinch; the viewer's button (it taps the screen: the page passes it on);
// or resting the ring on a thing for a second, while no hand has been seen for three (VR Portal's 'Rest to pick', its
// own saved setting vrHomeRest, on unless switched off there). As in VR Portal: the ring fills as a rest runs, and once
// it has picked a thing it must leave and come back before it picks that thing again.
const REST_MS = 1000, NO_HAND_MS = 3000, pickedBy = { pinch: 0, rest: 0, tap: 0, trigger: 0 }; /* (trigger: on a headset, the controller's trigger, or its hands' pinch) */
let restOn = true, handSeenAt = 0, dwellOn = '', dwellT = 0, spent = '', cool = 0, fill = 0, ringFill = null;
function pickNow(how) {
  if (wins && wins.state.hover === 'close') { if (wins.state.app === '3D viewer' && viewer) viewer.close(); if (wins.state.app === 'Blocks' && blocks) blocks.close(); wins.close(); } /* (the model, or the table, goes with its window) */
  else if (wins && wins.state.hover && wins.state.hover !== 'window') choose(wins.state.hover);
  else if (wall && wall.on && wall.state.hover) wallPick(); /* (the wall of videos: a card plays, a shelf, a page, or Close) */
  else if (paint && paint.on && paint.state.hover) paint.act(how); /* (Paint: a tap or a rest picks the tool the ring is on; a pinch is Paint's own, held for a stroke or let go on a tool) */
  else if (blocks && blocks.state.hover) { blocks.act(); blocksWin(); } /* (the ring on the table: a block put down, or taken away) */
  else if (room && room.on && aimed < 0) { room.mark(); roomWin(); } /* (Room measure: a pinch on nothing marks a corner where the ring is, as in VR Portal) */
  else if (aimed >= 0 && tiles.children[aimed].userData.name === 'Recenter') { picks++; pickName = 'Recenter'; pickAt = performance.now(); recenterNow(); } /* (no window of its own, as in VR Portal: straight ahead set, and a note says so) */
  else if (aimed >= 0) { picks++; pickName = tiles.children[aimed].userData.name; pickAt = performance.now(); if (tileWall) tileWall.setRecent(aimed); /* (for the Wall's Continue) */ if (viewer && pickName !== '3D viewer') viewer.close(); if (blocks && pickName !== 'Blocks') blocks.close(); if (paint && pickName !== 'Paint') paint.close(); if (wall && pickName !== 'Video') wall.close(); if (pickName === 'Video' && wall) { openWall(); return (pickedBy[how]++, armed = '', fromT = 0, true); } if (wins) { if (pickName === 'Paint' && paint) wins.close(); /* (Paint has the view to itself: no window, its tools are on the sheet) */ const app = appFor(pickName); if (pickName === 'Paint' && paint) { paint.open(); return (pickedBy[how]++, armed = '', fromT = 0, true); } wins.open(app, pickName === 'Blocks' && blocks && blocks.on ? blocks.where() : predicted); if (pickName === 'Room measure' && room) room.place(wins.current()); if (waterApi) waterApi.burst(aimed, wins.current(), performance.now()); } }
  else return false;
  pickedBy[how]++; armed = ''; fromT = 0; /* (after any pick nothing stays armed: in VR Portal the tiles step aside as a window opens, which forgets it; here they stay, so it is forgotten here) */ return true; /* (counted only when something was picked) */
}
// what the ring is on that a pick would act on: a window's button, or a tile
const targetNow = () => (wins && wins.state.open && wins.state.hover && wins.state.hover !== 'window' ? 'w:' + wins.state.hover : paint && paint.on && paint.state.zone ? 'p:' + paint.state.zone : aimed >= 0 ? 't:' + aimed : '');
// A rest picks only a thing the ring was brought to, VR Portal's rule (its 03-pointer.js, "armed"), learnt on the phone:
// tiles had opened themselves with no hand in view, from the head's own sway and from things appearing under the ring.
//   - the thing was there before the ring came onto it (by 150 ms): a window opening under the ring is not picked;
//   - the ring came onto it by a turn of the head, at least 2.5 degrees from where it pointed 0.9 s before, one way
//     (back by more than 0.6 degrees is sway), counted for 2.5 s after it came on;
//   - for 3 s after Start nothing is armed (the phone is still being put into the viewer).
const APPROACH_DEG = 2.5, BACK_DEG = 0.6, ARM_WINDOW_MS = 2500, trail = [], fromV = new THREE.Vector3();
let hoverWas = '', armed = '', fromT = 0, fromMax = 0, noArm = 0;
const sinceOf = (t) => (t.startsWith('w:') ? (wins.state.openedAt || 0) : 0); /* (when it appeared: a window's buttons when it opened; the tiles are there from the start) */
const startFrom = (now) => { let k = -1; for (let i = 0; i < trail.length; i++) { if (now - trail[i].t >= 900) k = i; else break; } if (k < 0) return -1;
  fromV.copy(trail[k].v); let max = 0; for (let i = k + 1; i <= trail.length; i++) { const d = (i < trail.length ? trail[i].v : fwd).angleTo(fromV) / D; if (d > max) max = d; else if (d < max - BACK_DEG) return 0; } fromMax = max; return 1; };
function arm(now, t) {
  trail.push({ t: now, v: fwd.clone() }); while (trail.length && now - trail[0].t > 1500) trail.shift();
  if (t !== hoverWas) { hoverWas = t; fromT = 0;
    if (t && now > noArm && now - sinceOf(t) > 150) { const way = startFrom(now); if (way >= 0 && fwd.angleTo(fromV) / D >= APPROACH_DEG) armed = t; else if (way === 1) fromT = now; } }
  if (t && fromT && armed !== t) { const d = fwd.angleTo(fromV) / D; if (d > fromMax) fromMax = d; else if (d < fromMax - BACK_DEG) fromT = 0; if (fromT && now - fromT <= ARM_WINDOW_MS && d >= APPROACH_DEG) armed = t; }
  return !!t && armed === t;
}
function rest(now) {
  const t = targetNow(), noHand = now - handSeenAt > NO_HAND_MS, isArmed = arm(now, t);
  if (backAt && t && now - backAt < 600) { spent = t; backAt = 0; } else if (backAt && now - backAt >= 600) backAt = 0; /* (the tiles just came back under the ring: the tile it lands on is not picked until the ring has left it) */
  if (spent && t !== spent) spent = ''; /* (it has left the thing it picked: that thing can be picked again) */
  if (restOn && noHand && isArmed && t !== spent && now > cool) {
    if (dwellOn !== t) { dwellOn = t; dwellT = now; }
    fill = Math.min(1, (now - dwellT) / REST_MS);
    if (fill >= 1) { spent = t; cool = now + 600; dwellOn = ''; fill = 0; pickNow('rest'); }
  } else { dwellOn = ''; fill = 0; }
  ring.material.color.setHex(t ? 0xffd88a : restOn && noHand ? 0x9fb0c6 : 0xe9eef5); /* (gold on a thing; blue-grey while resting is what picks) */
  ringFill.scale.setScalar(Math.max(0.001, fill));
}

const mtx = new THREE.Matrix4(), hp = new THREE.Vector3();
function placeHand() {
  if (!hand || !showHand) { handPts.visible = false; return; } /* (Settings > Show my hand) */
  const k = 2 * Math.tan((across * D) / 2);
  for (let i = 0; i < 21; i++) { const px = (hand[i * 3] - 0.5) * k, py = (0.5 - hand[i * 3 + 1]) * k * picAspect, c = Math.cos(rot * D), s = Math.sin(rot * D); hp.set(px * c - py * s, px * s + py * c, -1).normalize().multiplyScalar(0.5); mtx.makeTranslation(hp.x, hp.y, hp.z); handPts.setMatrixAt(i, mtx); }
  handPts.instanceMatrix.needsUpdate = true; handPts.material.color.set(pinch ? 0x6fe39a : 0xffc94a); handPts.visible = true;
  // a pinch that closes while the ring is on a tile picks it (it swells for a moment; nothing opens yet)
  if (pinch && !wasPinch) pickNow('pinch');
  wasPinch = pinch;
}

// a new camera picture: handed to the graphics chip as it is (a video frame), or, where that is not offered, as a picture
function setPicture(frame) {
  if (typeof THREE.VideoFrameTexture === 'function' && typeof VideoFrame !== 'undefined' && frame instanceof VideoFrame) {
    if (!backTex || !backTex.isVideoFrameTexture) { if (backTex) backTex.dispose(); backTex = new THREE.VideoFrameTexture(); backTex.colorSpace = THREE.SRGBColorSpace; back.material.map = backTex; back.material.color.setScalar(back.userData.dim == null ? 1 : back.userData.dim); back.material.needsUpdate = true; }
    backTex.setFrame(frame); if (lastFrame) lastFrame.close(); lastFrame = frame;
  } else {
    if (!backTex || backTex.isVideoFrameTexture) { if (backTex) backTex.dispose(); backTex = new THREE.Texture(frame); backTex.colorSpace = THREE.SRGBColorSpace; back.material.map = backTex; back.material.color.set(0xffffff); back.material.needsUpdate = true; }
    else { if (backTex.image && backTex.image.close) backTex.image.close(); backTex.image = frame; }
    backTex.needsUpdate = true;
  }
  const fw = frame.displayWidth || frame.width, fh = frame.displayHeight || frame.height, k = 2 * Math.tan((across * D) / 2) * 90; picAspect = fh / fw;
  back.scale.set(k, (k * fh) / fw, 1); back.rotation.z = rot * D; /* (turned with the page's quarter turn undone: on the screen it lies as the camera took it) */ camFrames++;
}

// ---------- fitting each eye's picture to the viewer's lenses ----------
// The same fitting as VR Portal's engine (VRE.lens), for the Google Cardboard of 2015 with the figures from Google's own
// viewer profile: lenses 63.9 mm apart, 39.3 mm from the screen, their centres 35 mm above the edge the phone rests on,
// and a pincushion stretch of 1 + k1 r^2 + k2 r^4. Each eye is drawn flat into a picture of its own, with its middle
// on the lens's axis and at the size that makes angles true; that picture is then put on the screen through the
// opposite of the lens's stretch (here, on the graphics chip, in WebGPU's own shading language through three.js's TSL),
// so the lens undoes it. Drawn out to 45 degrees from the lens's axis, fading to black from 41.
const VIEWER = { lensSep: 63.9, toScreen: 39.3, baseline: 35, k1: 0.33582564, k2: 0.55348791, maxDeg: 45 };
const PT_PER_MM = 460 / 3 / 25.4, BEZEL_MM = 2.8, EYE_CAP = 2200; /* (an iPhone's screen: 460 pixels to the inch, three to the point; the most pixels across an eye's picture, as VR Portal's home) */
const lens = { on: true, size: 100, key: '', eyes: [], fov: null };
const lensStretch = (r) => r * (1 + VIEWER.k1 * r * r + VIEWER.k2 * r * r * r * r);
let lensScene = null, lensCam = null;
function lensBuild() {
  const { Fn, uniform, uv, vec2, vec3, vec4, float, texture, smoothstep, length, dot, select, positionGeometry } = THREE.TSL;
  const flip = true; /* (a picture drawn by three.js is read top row first, with WebGPU and with WebGL alike: checked in both) */
  lensScene = new THREE.Scene(); lensCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  lens.eyes = [-1, 1].map((side) => {
    const rt = new THREE.RenderTarget(64, 64, { depthBuffer: true }); rt.texture.minFilter = rt.texture.magFilter = THREE.LinearFilter;
    const U = { size: uniform(new THREE.Vector2(1, 1)), c: uniform(new THREE.Vector2(0.5, 0.5)), f: uniform(new THREE.Vector4(1, 1, 1, 1)), k: uniform(new THREE.Vector2(VIEWER.k1, VIEWER.k2)), rmax: uniform(1) };
    const map = texture(rt.texture), m = new THREE.MeshBasicNodeMaterial({ depthTest: false, depthWrite: false });
    m.vertexNode = vec4(positionGeometry.xy, 0, 1); /* (a quad over this eye's half of the screen, with no camera) */
    m.colorNode = Fn(() => {
      const su = vec2(uv().x.mul(0.5).add(side < 0 ? 0 : 0.5), uv().y);              // this spot, across the whole screen (0 to 1, from the bottom left)
      const p = su.sub(U.c).mul(U.size), r2 = dot(p, p);                              // from the lens centre, in screen-to-lens distances
      const v = p.mul(float(1).add(r2.mul(U.k.x)).add(r2.mul(r2).mul(U.k.y)));       // where the lens makes it appear: the direction to show here
      const t = vec2(v.x.add(U.f.x).div(U.f.x.add(U.f.y)), v.y.add(U.f.z).div(U.f.z.add(U.f.w)));
      const shade = float(1).sub(smoothstep(U.rmax.mul(0.87), U.rmax, length(v)));
      const inside = t.x.greaterThanEqual(0).and(t.x.lessThanEqual(1)).and(t.y.greaterThanEqual(0)).and(t.y.lessThanEqual(1));
      const tt = flip ? vec2(t.x, float(1).sub(t.y)) : t; 
      return vec4(select(inside, map.sample(tt).rgb.mul(shade), vec3(0)), 1);
    })();
    const g = new THREE.PlaneGeometry(1, 2); g.translate(side * 0.5, 0, 0);
    const q = new THREE.Mesh(g, m); q.frustumCulled = false; lensScene.add(q);
    const cam = new THREE.PerspectiveCamera(); cam.matrixAutoUpdate = false;
    return { side, rt, U, map, cam };
  });
}
// for this screen: how far each eye can see each way and where the lens centres fall; made again when the screen, the
// picture size or the sharpness changes
function lensFit(w, h) {
  const pr = renderer.getPixelRatio(), key = [w, h, pr, lens.size].join(); if (key === lens.key) return; lens.key = key;
  const mm = PT_PER_MM * (lens.size / 100), wmm = w / mm, hmm = h / mm, d = VIEWER.toScreen, cap = Math.tan(VIEWER.maxDeg * D);
  const see = (dist) => Math.min(cap, lensStretch(Math.max(0, dist) / d));
  const below = Math.min(hmm * 0.7, Math.max(hmm * 0.3, VIEWER.baseline - BEZEL_MM));
  const outer = see((wmm - VIEWER.lensSep) / 2), inner = see(VIEWER.lensSep / 2), down = see(below), up = see(hmm - below);
  lens.fov = { outer: Math.atan(outer) / D, inner: Math.atan(inner) / D, up: Math.atan(up) / D, down: Math.atan(down) / D };
  const perTan = d * mm * pr, k = Math.min(1, EYE_CAP / ((outer + inner) * perTan), EYE_CAP / ((up + down) * perTan));
  const ew = Math.max(64, Math.round((outer + inner) * perTan * k)), eh = Math.max(64, Math.round((up + down) * perTan * k)); lens.ew = ew; lens.eh = eh;
  const n = cam.near, f = cam.far;
  lens.eyes.forEach((e) => { const lft = e.side < 0 ? outer : inner, rgt = e.side < 0 ? inner : outer;
    e.U.size.value.set(wmm / d, hmm / d); e.U.rmax.value = cap;
    e.U.c.value.set(0.5 + (e.side * VIEWER.lensSep) / 2 / wmm, below / hmm); e.U.f.value.set(lft, rgt, down, up);
    e.cam.coordinateSystem = renderer.coordinateSystem; /* (WebGPU's depth runs 0 to 1, WebGL's -1 to 1: made for the one in use) */
    e.cam.projectionMatrix.makePerspective(-lft * n, rgt * n, up * n, -down * n, n, f, renderer.coordinateSystem);
    e.cam.projectionMatrixInverse.copy(e.cam.projectionMatrix).invert();
    e.rt.setSize(ew, eh); });
}
const eyeM = new THREE.Matrix4();
// Where a direction (in the head's own axes, -z ahead) is drawn for one eye (side -1 left, 1 right), in the canvas's
// points, and how many points one unit of tangent is there: for Video's players, laid over the view on the page. With
// the lens fitting, its stretch is run backwards (where on the phone's screen this direction is drawn, so the lens shows
// it there), by Newton's method; without it, each eye's plain view. The screen is taken as 2.2 m off, as VR Portal does,
// so each eye sees it a little to its own side.
const lensDeriv = (r) => 1 + 3 * VIEWER.k1 * r * r + 5 * VIEWER.k2 * r * r * r * r;
function eyeSpot(d, side) {
  if (d.z > -0.05) return null;
  const tx = d.x / -d.z - (side * stereo.eyeSep) / 2 / 2.2, ty = d.y / -d.z;
  if (lens.on && lens.eyes.length) {
    lensFit(W, H); const e = lens.eyes[side < 0 ? 0 : 1], rho = Math.hypot(tx, ty), cap = Math.tan(VIEWER.maxDeg * D); if (rho > cap) return null;
    let r = rho; for (let i = 0; i < 8; i++) r -= (lensStretch(r) - rho) / lensDeriv(r); r = Math.max(0, r);
    const k = rho > 1e-6 ? r / rho : 1, sz = e.U.size.value, c = e.U.c.value, sx = c.x + (tx * k) / sz.x, sy = c.y + (ty * k) / sz.y;
    return { x: sx * W, y: (1 - sy) * H, unit: W / sz.x / lensDeriv(r) };
  }
  // without the lens fitting: the point 2.2 m off along this direction, put through the very camera that draws this eye
  stereo.update(cam); const ec = side < 0 ? stereo.cameraL : stereo.cameraR;
  spotP.copy(d).multiplyScalar(2.2 / Math.hypot(d.x, d.y, d.z)).applyMatrix4(cam.matrixWorld); spotQ.copy(d).multiplyScalar(2.2 / Math.hypot(d.x, d.y, d.z)).add(spotU.set(0.022, 0, 0)).applyMatrix4(cam.matrixWorld);
  spotP.project(ec); spotQ.project(ec); if (spotP.z > 1) return null;
  const x0 = (side < 0 ? 0 : W / 2) + ((spotP.x + 1) / 2) * (W / 2), y0 = ((1 - spotP.y) / 2) * H, x1 = (side < 0 ? 0 : W / 2) + ((spotQ.x + 1) / 2) * (W / 2), y1 = ((1 - spotQ.y) / 2) * H;
  return { x: x0, y: y0, unit: Math.hypot(x1 - x0, y1 - y0) / 0.01 }; /* (0.022 m across at 2.2 m: a hundredth of a unit of tangent) */
}
const spotP = new THREE.Vector3(), spotQ = new THREE.Vector3(), spotU = new THREE.Vector3();
function lensRender() {
  lensFit(W, H); const half = stereo.eyeSep / 2;
  lens.eyes.forEach((e) => {
    e.cam.matrix.copy(cam.matrixWorld).multiply(eyeM.makeTranslation(e.side * half, 0, 0)); e.cam.matrixWorld.copy(e.cam.matrix); e.cam.matrixWorldInverse.copy(e.cam.matrixWorld).invert();
    renderer.setRenderTarget(e.rt); renderer.clear(); renderer.render(scene, e.cam); });
  renderer.setRenderTarget(null); renderer.setScissorTest(false); renderer.setViewport(0, 0, W, H); renderer.render(lensScene, lensCam);
}

// which tile the ring is on: the one nearest the middle of the view, within its own size
const fwd = new THREE.Vector3(), to = new THREE.Vector3(), origin = new THREE.Vector3(), ray = new THREE.Raycaster();

// (step 3) the windows, and the sharp letters they are written in; made once the Rust part is in (it makes the letters' distance field)
let font = null, wins = null, APPS = [], fontErr = '';
// VR Portal's own list of apps: each one's icon, colour and short description (waited for by the tiles, 4 s at most)
const appsReady = Promise.race([fetch('https://tbirdpower3000.github.io/VR-Portal/apps.json').then((r) => r.json()).then((j) => { APPS = j.apps || []; }, () => {}), new Promise((r) => setTimeout(r, 4000))]);
async function startWindows() {
  try { await coreReady; } catch (e) {}
  try { font = await makeFont(THREE, core); wins = makeWindows(THREE, font, scene); if (hs) { const { open, update } = wins, say = (a) => ({ ...a, about: xrWords(a.about) }); wins.open = (a, ...r) => open(say(a), ...r); wins.update = (a) => update(say(a)); } /* (a headset's own words) */ wins.open(surroundingsApp(), predicted, true); } catch (e) { fontErr = (e && e.message) || String(e); }
}
// the Surroundings window: VR Portal's four choices and its scene, with the one in use marked
function surroundingsApp() { const s = surr.state, v = s.value, scn = surr.label();
  return { name: 'Surroundings', about: 'Your room, your room dimmed, or a scene round you. Pinch the scene' + String.fromCharCode(8217) + 's name for the next one.' + (s.wanted !== s.now ? ' (VR Portal' + String.fromCharCode(8217) + 's ' + s.wanted + ' is not here yet.)' : ''), buttons: [
    { id: 'room', label: 'My room', selected: !s.dark && v === 0 }, { id: 'dim', label: 'Dimmed', selected: !s.dark && v === 0.5 },
    { id: 'scene', label: 'Scene', selected: !s.dark && v === 1 }, { id: 'black', label: 'Black', selected: s.dark },
    { id: 'next', label: scn, wide: true }] }; }
// Recenter: where you face now becomes straight ahead (the page does it), and a short note straight ahead says so, as
// VR Portal's "Straight ahead set", then goes by itself. Whatever was open is closed: it stood where the old straight ahead put it.
let noteT = 0;
function recenterNow() { if (viewer) viewer.close(); if (blocks) blocks.close(); if (paint) paint.close(); if (wall) wall.close(); if (hs && hs.S.on) { hs.recenter(); predicted.copy(cam.quaternion); } else self.postMessage({ recenter: true });
  if (video && video.on) { video.state.said = 'Straight ahead set'; video.state.saidAt = performance.now(); return; } /* (a video playing: it comes back in front with its window, and its own words say so) */
  if (wins) { const p = Math.asin(Math.max(-1, Math.min(1, fwd.set(0, 0, -1).applyQuaternion(predicted).y))); wins.open({ name: 'Straight ahead set', about: 'Where you are facing now is straight ahead: the tiles are in front of you.' }, new THREE.Quaternion().setFromEuler(new THREE.Euler(p, 0, 0, 'YXZ'))); }
  clearTimeout(noteT); noteT = setTimeout(() => { if (wins && wins.state.app === 'Straight ahead set') wins.close(); }, 1800); }
// Paint's short note (what to do, as VR Portal's own says it): a small window that goes by itself and does not hide the sheet
let paintNoteT = 0;
function paintNote(lines, ms) { if (!wins) return; wins.open({ name: 'Paint', about: lines.join(String.fromCharCode(10)) }, predicted); clearTimeout(paintNoteT); paintNoteT = setTimeout(() => { if (wins && wins.state.app === 'Paint') wins.close(); }, ms || 2500); }
const roomWin = () => { if (!room || !wins || wins.state.app !== 'Room measure') return; const app = room.app(); if (!wins.update(app)) wins.open(app, predicted, false, true); room.place(wins.current()); };
// Video: the wall (its tile) and the screen (a card on the wall). The screen's window remade where it is when its words change.
const vidWin = () => { if (!video || !wins || wins.state.app !== 'Video') return; const app = video.app(); if (!wins.update(app)) wins.open(app, predicted, false, true); vidPlaceWin(false); };
// the Video window placed by measurement, under the screen (video.js: anchor), whenever it is made or remade
function vidPlaceWin(first) { const L = wins && wins.state.layout; if (!L || !video) return; const mid = first || video.state.anchorAgain ? video.anchor(L.tall) : video.winMid(L.tall); wins.moveTo(video.state.yaw, mid); }
function openWall() { if (!wall) return; if (wins) wins.close(); if (video && video.on) video.close(); wall.open(predicted);
  const link = String(VREP.store.get('vrHomeVideo', '') || ''), m = /[?&]list=([\w-]{10,})/.exec(link); if (m && Date.now() - (REC.T.fetched['list:' + m[1]] || 0) > 6 * 36e5) self.postMessage({ vid: { readList: m[1] } }); /* (a pasted playlist's videos become cards) */
  if (REC.on() && REC.fresh().length < 6) REC.fill('').then(() => { if (wall.on) wall.redraw(); }); }
function playVideo(resume) { if (wall) wall.close(); if (!video || !wins) return; video.open(predicted, resume); wins.open(video.app(), predicted); vidPlaceWin(true); }
function wallPick() { const r = wall.pick(); if (r === 'close') wall.close(); else if (r && r.play) playVideo({ id: r.play, t: 0, single: true }); }
const blocksWin = () => { if (!blocks || !wins || wins.state.app !== 'Blocks') return; const app = blocks.app(); if (!wins.update(app)) wins.open(app, blocks.where(), false, true); };
function choose(id) {
  if (wins.state.app === 'Blocks' && blocks && id.startsWith('blk:')) { blocks.choose(id); blocksWin(); if (id === 'blk:clear') setTimeout(() => { if (wins.state.open && wins.state.app === 'Blocks' && blocks.on) blocksWin(); }, 3100); return; } /* ("Sure? Again" goes back after three seconds; only while Blocks is still open: until 0.28.0 it opened the window again after a Close) */
  if (id.startsWith('opt:')) { chooseOpt(id); return; }
  if (wins.state.app === 'Video' && video && id.startsWith('vid:')) { video.choose(id); vidWin(); return; }
  if (wins.state.app === 'Room measure' && room && id.startsWith('room:')) { room.choose(id); roomWin(); return; }
  if (id === 'self:run' && selftest) { if (!selftest.T.running) { wins.close(); selftest.go().then(() => { if (wins) wins.open(selftest.app(), predicted); }); } return; }
  if (wins.state.app === 'Try-out' && tryout && id.startsWith('try:')) { tryout.choose(id); const app = tryout.app(); if (!wins.update(app)) wins.open(app, predicted, false, true); return; }
  if (id === 'page:open') { const a = appObj(wins.state.app); if (a && a.url) { self.postMessage({ go: { url: a.url, name: a.name } }); wins.close(); } return; }
  if (id === 'game:play') { const a = appObj(wins.state.app); if (a && a.url) { self.postMessage({ play: { url: a.url, name: a.name } }); wins.close(); } return; } /* (the page opens it: a game's page needs a frame on the page) */
  if (wins.state.app === 'Bird tracker' && id.startsWith('sky:')) { chooseSky(id); return; }
  if (wins.state.app === '3D viewer' && id.startsWith('mod:')) { viewer.choose(id).then(() => { if (wins.state.app === '3D viewer') wins.open(viewer.app(), predicted, false, true); }); return; } /* (its words change with each choice: the window is made again where it is) */
  if (wins.state.app === 'Webcam' && id.startsWith('cam:')) { const req = webcam.choose(id); if (req) self.postMessage({ camCtl: req }); return; } /* (the page does it, and says how it stands) */
  if (/^(Settings|Status|About)/.test(wins.state.app) && id.startsWith('set:')) { const k = id.slice(4), again = () => { const app = settingsApp(); if (!wins.update(app)) wins.open(app, predicted, false, true); };
    if (k.startsWith('page:')) setPage = k.slice(5); else if (k === 'back') setPage = ''; else if (k === 'status' || k === 'aboutapp') setPage = k;
    else if (k === 'hands') { handsOn = !handsOn; self.postMessage({ handsOn, save: { vrHomeHands: handsOn } }); if (!handsOn) { hand = null; pinch = false; } }
    else if (k === 'showhand') { showHand = !showHand; self.postMessage({ save: { vrHomeHandModel: showHand } }); }
    else if (k === 'finger' && paint) paint.paint.aim(paint.paint.S.aim === 'finger' ? 'spread' : 'finger'); /* (Paint keeps it, under VR Portal's own name) */
    else if (k === 'depth') { depthOn = !depthOn; if (tilesApi) tilesApi.lift = depthOn ? 0.07 : 0; self.postMessage({ save: { vrHomeDepth: depthOn } }); }
    if (k === 'style') { const n = VREP.styleNames; VREP.setStyle(n[(n.indexOf(VREP.styleName) + 1) % n.length]); tilesApi.restyle(); }
    else if (k === 'layout' && tileWall) { tileWall.set(!tileWall.on); self.postMessage({ save: { vrHomeLayout: tileWall.on ? 'wall' : 'rows' } }); }
    else if (k === 'rest') { restOn = !restOn; self.postMessage({ save: { vrHomeRest: restOn } }); }
    else if (k === 'cam') self.postMessage({ camSet: { front: !camState.front } }); /* (the page switches it, and says when it is done) */
    else if (k === 'hd') self.postMessage({ camSet: { hd: !camState.hd } });
    again(); return; }
  if (wins.state.app === 'Settings' && id.startsWith('style:')) { VREP.setStyle(id.slice(6)); tilesApi.restyle(); const app = settingsApp(); if (!wins.update(app)) wins.open(app, predicted, false, true); return; } /* (VR Portal's setStyle saves it as vrStyle, as there) */
  if (wins.state.app !== 'Surroundings') return;
  if (id === 'room' || id === 'dim' || id === 'scene') { surr.dark(false); surr.set(id === 'room' ? 0 : id === 'dim' ? 0.5 : 1); }
  else if (id === 'black') surr.dark(true);
  else if (id === 'next') { surr.next(); if (surr.state.value < 1 || surr.state.dark) { surr.dark(false); surr.set(1); } } /* (a new scene is shown at once) */
  self.postMessage({ save: { vrHomeSurround: surr.state.value, vrHomeDark: surr.state.dark, vrHomeBackdrop: surr.state.now } }); /* (the page keeps them: VR Portal's own settings) */
  const app = surroundingsApp(); if (!wins.update(app)) wins.open(app, predicted, false, true);
}
// (step 9) the games that run here, through the adapter: every page VR Portal's list says can run inside its home
// ("inside": true, and a game, not a tool). Their window offers Play. A game's own choices (Skeet's aim, Fruit
// Slicer's blade) are kept where VR Portal keeps them, so a choice made there holds here too.
const isGame = (name) => { const a = appObj(name); return !!(a && a.kind === 'page' && a.inside && a.url && (a.group || 'games') === 'games'); };
// A game's own choices (VR Portal's apps.json: options), made on its window before Play, as on VR Portal's card: each a
// button that says what is chosen ("Aim: Finger gun", "Both hands: on") and changes it when picked. Kept under the names
// the game itself reads, so the game starts the way the window says. At most six, as VR Portal shows.
let OPTS = {};
const optsOf = (a) => (Array.isArray(a.options) ? a.options : []).filter((q) => q && typeof q.key === 'string' && /^[A-Za-z][A-Za-z0-9]{2,40}$/.test(q.key) && typeof q.label === 'string' && q.label.trim()).slice(0, 6).map((q) => {
  const ch = Array.isArray(q.choices) ? q.choices.filter((c) => Array.isArray(c) && typeof c[0] === 'string' && typeof c[1] === 'string' && c[1].trim()).slice(0, 4).map((c) => [c[0], c[1].trim().slice(0, 18)]) : null;
  return ch && ch.length > 1 ? { key: q.key, label: q.label.trim().slice(0, 14), choices: ch, def: ch.some((c) => c[0] === q.default) ? q.default : ch[0][0] } : { key: q.key, label: q.label.trim().slice(0, 18), def: q.default === true }; });
const optNow = (q) => { const v = OPTS[q.key] == null ? q.def : OPTS[q.key]; return q.choices ? (q.choices.some((c) => c[0] === v) ? v : q.def) : v === true; };
const optLabel = (q) => { const v = optNow(q); return q.label + ': ' + (q.choices ? q.choices.find((c) => c[0] === v)[1] : v ? 'on' : 'off'); };
function gameApp(name) { const a = appObj(name), opts = optsOf(a), labels = opts.map(optLabel), longest = Math.max(0, ...labels.map((l) => l.length));
  return { name, width: opts.length ? Math.max(34, Math.min(66, 8 + longest * 2.9)) : undefined, /* (wide enough for two choices to a row, each on one line) */
    about: (a.about || '') + ' It runs right here. To come back, look down at your feet, or hold the viewer' + String.fromCharCode(8217) + 's button.',
    buttons: opts.map((q, i) => ({ id: 'opt:' + q.key, label: labels[i], wide: opts.length === 1 })) /* (a lone choice takes the row) */.concat([{ id: 'game:play', label: 'Play', wide: true }]) }; }
function chooseOpt(id) { const name = wins.state.app, q = optsOf(appObj(name)).find((x) => 'opt:' + x.key === id); if (!q) return;
  const v = optNow(q), next = q.choices ? q.choices[(q.choices.findIndex((c) => c[0] === v) + 1) % q.choices.length][0] : !v;
  OPTS[q.key] = next; self.postMessage({ save: { [q.key]: next } });
  const app = gameApp(name); if (!wins.update(app)) wins.open(app, predicted, false, true); }
// A page of VR Portal's that cannot run inside a home (the HVAC calculator): as in VR Portal, its window offers Open,
// which leaves this page for that one (the browser's Back comes back here)
const isPage = (name) => { const a = appObj(name); return !!(a && a.kind === 'page' && !a.inside && a.url); };
function pageApp(name) { const a = appObj(name); return { name: a.name, about: (a.about || '') + ' It opens as a page of its own, outside the viewer; the browser' + String.fromCharCode(8217) + 's Back button comes back here.', buttons: [{ id: 'page:open', label: 'Open', wide: true }] }; }
function appFor(name) { if (name === 'Paint' && paint) return { name: 'Paint', about: 'A sheet to draw on. Pinch and turn your head to draw.' }; if (name === 'Room measure' && room) { if (hs) room.setEye(hs.eyeHeight()); room.open(); return room.app(); } if (name === 'Self-test' && selftest) return selftest.app(); if (name === 'Try-out' && tryout) { tryout.ready().then(() => { if (wins.state.app === 'Try-out') wins.open(tryout.app(), predicted, false, true); }); return tryout.app(); } if (isGame(name)) return gameApp(name); if (isPage(name)) return pageApp(name); if (name === 'Blocks' && blocks) { blocks.open(); return blocks.app(); } if (name === '3D viewer' && viewer) { viewer.open().then(() => { if (wins.state.app === '3D viewer') wins.open(viewer.app(), predicted, false, true); }); /* (made again where it is: its words change once the model is open) */ return viewer.app(); } if (name === 'Webcam') return webcam.app(); if (name === 'Bird tracker') return birdApp(); if (name === 'Surroundings' && surr) return surroundingsApp(); if (name === 'Settings' && VREP && tilesApi) { setPage = ''; return settingsApp(); } /* (it opens on its front page) */
  const a = APPS.find((x) => x.name === name) || APPS.find((x) => x.name.startsWith(name) || name.startsWith(x.name));
  return { name, about: ((a && a.about) || 'Part of VR Portal.') + String.fromCharCode(10) + 'It opens here in a later step of this rebuild; for now, look at Close and pinch.' }; }
// The tiles (and the Water style's water under them) put away and brought back: while Video is in use (the owner, 6 Dec
// 2026: "can we have tiles disappear while we are using the video app"). Closing the screen goes back to the wall, and
// closing the wall brings the tiles back.
let tilesAway = false, backAt = 0;
const toolOpen = () => { if (!wins || !wins.state.open) return false; const a = APPS.find((x) => x.name === wins.state.app); return !!(a && a.kind === 'window' && (a.group || '') !== 'home'); }; /* (a tool's window is open: apps.json, kind window, not the home's own) */
function setTilesAway(away) { if (away === tilesAway || !tiles) return; tilesAway = away; tiles.visible = !away; if (!away) backAt = performance.now(); if (away && tilesApi && tilesApi.outline) tilesApi.outline.visible = false; /* (the highlight of the tile last aimed at goes too: on the phone it stayed, a frame floating by the video, 6 Dec 2026) */ if (waterApi) { const on = !away && waterApi.state.on; waterApi.meshes.forEach((m) => { m.visible = on; }); } }
function aim() {
  fwd.set(0, 0, -1).applyQuaternion(predicted); ray.set(hs ? cam.position : origin, fwd); const ask = hs && hs.S.on ? hs.point(ray.ray) : null;
  if (hs) { aimCam.position.copy(ray.ray.origin); aimCam.up.set(0, 1, 0); aimCam.lookAt(to.copy(ray.ray.origin).add(ray.ray.direction)); aimCam.updateMatrixWorld(); } /* (on a headset you point with a controller or a hand; else with the head, as on the phone) */
  const onWin = !!(wins && wins.state.open && wins.aim(ray)); /* (the ring on an open window: no tile behind it is aimed at) */
  const onModel = !!(viewer && viewer.aim(ray, onWin)); /* (nor one behind the model) */
  const onTable = !!(blocks && blocks.aim(ray, onWin || onModel)); /* (nor one behind the Blocks table) */
  const onSheet = !!(paint && paint.aim(ray, onWin && !(wins.state.app === 'Paint'))); /* (Paint's sheet comes before the tiles; its own short note does not hide it) */
  const onWall = !!(wall && wall.aim(ray, onWin)); /* (the wall of videos stands before the tiles) */
  placeViewFrame(); if (tileWall) tileWall.tick(performance.now());
  setTilesAway(!(selftest && selftest.T.running) && !!((video && video.on) || (wall && wall.on) || (viewer && viewer.v.on) || (paint && paint.on) || (blocks && blocks.on) || (room && room.on) || toolOpen()));
  /* (0.28.0, the owner: "make the in engine apps run in their own windows without the tiles": every tool made here (Blocks,
     Video, Paint, Room measure, Objects, 3D viewer, Bird tracker) has the room to itself while its window is open; the home's
     own windows (Settings, Webcam, Recenter...) still open over the tiles. Close brings the tiles back.) */ /* (and while the 3D viewer is open: its model stands alone in its own window) */ /* (while Video is in use the tiles step away: the screen and the wall have the room) */
  aimed = tilesApi && !tilesAway ? tilesApi.aim(ray, onWin || onModel || onTable || onSheet || onWall) : -1;
  return ask;
}

// both eyes, through the lens fitting or side by side
function renderFrame(fitted) {
  if (hs && hs.S.on) { hs.render(); return; }
  stereo.update(cam);
  if (fitted) lensRender(); else {
  renderer.setScissorTest(false); renderer.clear(); renderer.setScissorTest(true);
  renderer.setScissor(0, 0, W / 2, H); renderer.setViewport(0, 0, W / 2, H); renderer.render(scene, stereo.cameraL);
  renderer.setScissor(W / 2, 0, W / 2, H); renderer.setViewport(W / 2, 0, W / 2, H); renderer.render(scene, stereo.cameraR); }
}

// Before Start: everything made and drawn once, out of sight behind the start page, both with and without the lens
// fitting, with a stand-in camera picture (so the camera's own first picture needs no new graphics-chip program), the
// hand's dots and a window. Then nothing is drawn until Start.
// (step 5, the styles) VR Portal's own drawing code, loaded once; the tiles drawn by it in the style in use. Its
// typefaces are waited for (a few seconds at most), as VR Portal draws its tiles again once they arrive.
async function setupTiles() {
  try {
    VREP = await loadVRPortal(pooledThree(THREE), { /* (three.js with the model's materials pooled: viewer.js) */ vrStyle: saved.style || 'glass', vrBlocks: saved.blocks || [], ...(saved.kept || {}), ...(saved.tryout ? { vrwgTryout: saved.tryout } : {}) }, (k, v) => self.postMessage({ save: { [k]: v } }));
    await Promise.race([VREP.type.ready, new Promise((r) => setTimeout(r, 4000))]);
    await appsReady;
    scene.remove(tiles); tilesApi = makeTiles(THREE, VREP, scene, NAMES.map(appObj), hs ? 4 : undefined); /* (a headset has fewer tiles: four to a row) */ tiles = tilesApi.group; tilesApi.warmStyles(); tilesApi.drawAll(); tileWall = makeTileWall(THREE, tilesApi, scene, VREP.type && VREP.type.font ? (w, px) => VREP.type.font(w, px) : null); if (saved.kept && saved.kept.vrHomeLayout === 'wall' && !hs) tileWall.set(true); tilesApi.lift = depthOn ? 0.07 : 0; waterApi = makeWater(THREE, VREP, tilesApi, scene);
    viewer = makeViewer(THREE, VREP, scene, cam, (k, v) => self.postMessage({ save: { [k]: v } }), saved.model || 'headset', (obj) => renderer.compileAsync(obj, cam, scene)); /* (step 6: the 3D viewer, VR Portal's own; its models prepared in the background before they are shown) */
    blocks = makeBlocks(THREE, VREP, viewer.room, cam, hs ? aimCam : null);
    // (Video: VR Portal's own choosing of what plays next, word for word; the screen's places and its window here; the wall of videos)
    REC = new Function('VRE', (await (await fetch(new URL('./vrportal/12-video-rec.js', import.meta.url))).text()) + '\nreturn REC;')(VREP);
    const roomCtl = { label: () => (!surr ? '-' : surr.state.dark ? 'black' : surr.state.value < 0.25 ? 'mine' : surr.state.value < 0.75 ? 'dim' : 'sky'),
      step() { const s = surr.state; let said; if (s.dark) { surr.dark(false); surr.set(0); said = 'Your room'; } else if (s.value >= 0.75) { surr.dark(true); said = 'All black'; } else { surr.set(s.value < 0.25 ? 0.5 : 1); said = s.value < 0.75 ? 'Your room, dimmed' : 'The scene'; }
        self.postMessage({ save: { vrHomeSurround: surr.state.value, vrHomeDark: surr.state.dark } }); return said; } }; /* (VR Portal's Room button: your room, dimmed, the scene, all black, and round again) */
    video = makeVideo(THREE, REC, VREP.store, (msg) => self.postMessage(msg), roomCtl);
    wall = makeVideoWall(THREE, scene, REC, VREP.store, VREP.type && VREP.type.font ? (w, px) => VREP.type.font(w, px) : null);
    paint = makePaint(THREE, VREP, viewer.room, cam, paintNote, () => ({ w: 1, h: picAspect, across, turn: rot })); /* (step 10: Paint, VR Portal's own) */
    tryout = makeTryout(VREP, new URL('../tryout.json', import.meta.url).href); /* (VR Portal's Try-out, this rebuild's list) */
    selftest = makeSelftest(VREP, { surr, viewer, blocks, note: (t) => { if (t && wins) wins.open({ name: 'Self-test', about: t }, predicted); } }); /* (VR Portal's self-test, counting this thread's own pictures) */ /* (step 9: Blocks, VR Portal's own, lit by the room's lights) */
  } catch (e) { vrErr = (e && e.message) || String(e); }
}
// an app as VR Portal lists it (its icon and colour), for its tile
function appObj(name) { const a = APPS.find((x) => x.name === name) || APPS.find((x) => x.name.startsWith(name) || name.startsWith(x.name)); return a ? Object.assign({}, a, { name: a.name }) : { name, icon: name[0], color: '#35507a' }; }
// the Settings window: VR Portal's eight styles, the one in use marked
// the Bird tracker window: follow the sky (BirdTrack, in its own thread) on or off, and the picture's width it looks at
const RES = [0, 320, 640, 960, 1280, 1920];
function birdApp() { const w = sky.res ? String(sky.res) : 'Auto' + (sky.on && sky.width ? ' (' + sky.width + ')' : ' (640)');
  return { name: 'Bird tracker', about: 'Finds small things moving against the sky and rings each one, gold once sure, with a line to where it is going. Point the camera at open sky.', buttons: [
    { id: 'sky:on', label: 'Follow', selected: sky.on }, { id: 'sky:off', label: 'Stop', selected: !sky.on }, { id: 'sky:res', label: 'Picture: ' + w, wide: true }] }; }
function chooseSky(id) {
  if (id === 'sky:on') sky.on = true; else if (id === 'sky:off') sky.on = false; else if (id === 'sky:res') sky.res = RES[(RES.indexOf(sky.res) + 1) % RES.length];
  self.postMessage({ skyCtl: { on: sky.on, res: sky.res } }); if (!sky.on) skyMarks.set([], 0);
  const app = birdApp(); if (!wins.update(app)) wins.open(app, predicted, false, true);
}
// Settings, as VR Portal's, in sections, so a page shows only a few choices (the owner, 7 Dec 2026: "it feels too
// cluttered"): Controls, Look, Camera, and About this app. Each choice is kept under VR Portal's own name, so one setting
// serves both. Look > Layout: the tiles in rows, or the Wall (tile-wall.js).
let camState = { front: false, hd: false, got: '' }, setPage = '', handsOn = true, showHand = true, depthOn = false, fpsNow = 0, VERSION_SHOWN = '';
const onOff = (v) => (v ? 'on' : 'off');
function settingsApp() {
  const W = (id, label, on) => ({ id: 'set:' + id, label, wide: true, selected: !!on }), back = W('back', 'Back');
  if (setPage === 'controls') return { name: 'Settings: Controls', width: 36, about: '', buttons: [W('hands', 'Hands: ' + onOff(handsOn), handsOn), W('rest', 'Rest to pick: ' + onOff(restOn), restOn), W('showhand', 'Show my hand: ' + onOff(showHand), showHand),
    W('finger', 'Finger brush: ' + onOff(paint && paint.paint.S.aim === 'finger'), paint && paint.paint.S.aim === 'finger'), back] };
  if (hs) { // (a headset: its own controls and its own cameras, so other choices)
    if (setPage === 'controls') return { name: 'Settings: Controls', width: 48, about: (headset.scheme === 'hands' ? ['Pinch: pick what you point at.', 'Pinch and move: draw, or turn a model.', 'Pick Close to go back.'] : ['Trigger or A: pick what you point at.', 'Hold it and move: draw, or turn a model.', 'B or Y: back. X or the menu button: Settings.', 'Stick to the side: turn by 45 degrees.']).join(String.fromCharCode(10)), buttons: [back] };
    if (setPage === 'look') return { name: 'Settings: Look', width: 36, about: '', buttons: [W('style', 'Style: ' + VREP.style.label), W('depth', 'Depth: ' + onOff(depthOn), depthOn), back] };
    if (setPage === 'status') return { name: 'Status', width: 48, about: [fpsNow + ' pictures a second, WebGL', headset.device, headset.scheme === 'hands' ? 'Using your hands' : 'Using the Touch controllers', 'Version ' + VERSION_SHOWN].join(String.fromCharCode(10)), buttons: [W('page:about', 'Back')] };
    if (setPage === 'aboutapp') return { name: 'About', width: 48, about: ['Games, Video, Webcam and the Bird tracker', 'are for the phone: they are not here yet.'].join(String.fromCharCode(10)), buttons: [W('page:about', 'Back')] };
    if (!setPage) return { name: 'Settings', width: 36, about: '', buttons: [W('page:controls', 'Controls'), W('page:look', 'Look'), W('page:about', 'About this app')] }; }
  if (setPage === 'look') return { name: 'Settings: Look', width: 36, about: '', buttons: [W('style', 'Style: ' + VREP.style.label), W('layout', 'Layout: ' + (tileWall && tileWall.on ? 'Wall' : 'Rows')), W('depth', 'Depth: ' + onOff(depthOn), depthOn), back] };
  if (setPage === 'camera') return { name: 'Settings: Camera', width: 36, about: camState.got ? 'It gives ' + camState.got + '.' : '', buttons: [W('cam', 'Camera: ' + (camState.front ? 'front' : 'back')), W('hd', 'Picture: ' + (camState.hd ? '1080p' : '720p')), back] };
  if (setPage === 'about') return { name: 'Settings: About', width: 36, about: '', buttons: [W('status', 'Status'), W('aboutapp', 'About'), back] };
  if (setPage === 'status') return { name: 'Status', width: 40, about: [fpsNow + ' pictures a second, ' + (backend.includes('WebGPU') ? 'WebGPU' : 'WebGL'), 'Hand: ' + (!handsOn ? 'off' : handSeenAt && performance.now() - handSeenAt < 3000 ? 'in view' : 'not in view'),
    'Camera: ' + (camState.front ? 'front' : 'back') + (camState.got ? ', ' + camState.got : ''), 'Version ' + VERSION_SHOWN].join(String.fromCharCode(10)), buttons: [W('page:about', 'Back')] };
  if (setPage === 'aboutapp') return { name: 'About', width: 40, about: ['Your head aims. Your hand picks, held low.', 'Windows stay put as your head turns.', 'It cannot follow your eyes, or where you walk.'].join(String.fromCharCode(10)), buttons: [W('page:about', 'Back')] };
  return { name: 'Settings', width: 36, about: 'Shared with VR Portal.', buttons: [W('page:controls', 'Controls'), W('page:look', 'Look'), W('page:camera', 'Camera'), W('page:about', 'About this app')] };
}

async function prime() {
  const t0 = performance.now(); await setupTiles(); await startWindows();
  try { const c = new OffscreenCanvas(64, 36), g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 64, 36); if (!hs) setPicture(new VideoFrame(c, { timestamp: 0 })); camFrames = 0; } catch (e) {}
  handPts.visible = true; cam.quaternion.copy(predicted); cam.updateMatrixWorld();
  skyMarks.set([{ dir: [0, 0, -1], ahead: [0.1, 0, -1], sure: 1, size: 0.02 }], abs()); skyMarks.update(abs()); webcam.sign.visible = true; /* (the marks and the Sending sign drawn once too) */
  try { await surr.loadInk(VREP); } catch (e) { surr.state.inkErr = (e && e.message) || String(e); } /* (the Notebook's picture of ink) */
  const was = surr.state.wanted, wasV = surr.state.value, wasDark = surr.state.dark; surr.dark(false);
  for (const n of surr.names) { surr.choose(n); surr.set(0.75); renderFrame(true); renderFrame(false); } /* (each scene once, half over the room, so choosing one later needs no new program) */
  surr.choose(was); surr.dark(wasDark); surr.set(wasV);
  if (viewer) await viewer.warm(() => { renderFrame(!lens.on); renderFrame(lens.on); }); /* (the 3D viewer's materials made and drawn once) */
  if (blocks) await blocks.warm(() => { renderFrame(!lens.on); renderFrame(lens.on); }); /* (the Blocks table and a block of each colour, drawn once) */
  if (paint) await paint.warm(() => { renderFrame(!lens.on); renderFrame(lens.on); }); /* (the Paint sheet, drawn once) */
  if (video && wins) { wins.open(video.app(), predicted); renderFrame(!lens.on); renderFrame(lens.on); wins.close(); } /* (the Video window, the largest, made and drawn once: made first when a video started, it held the view 67 ms) */
  if (wall) { wall.open(predicted); renderFrame(!lens.on); renderFrame(lens.on); wall.close(); wall.state.opened = 0; } /* (the wall of videos too) */
  if (waterApi) { waterApi.meshes.forEach((m) => { m.visible = true; }); waterApi.flood.visible = true; } /* (the Water style's water and burst drawn once too) */
  renderFrame(!lens.on); renderFrame(lens.on); /* (the other way first: the one in use is left on the screen) */
  if (waterApi) { const on = VREP.styleName === 'water'; waterApi.meshes.forEach((m) => { m.visible = on; }); waterApi.state.on = on; waterApi.flood.visible = false; }
  handPts.visible = false; webcam.sign.visible = false; skyMarks.set([], 0); skyMarks.update(abs()); if (wins && wins.state.warm) wins.close();
  try { bench = going ? null : await gpuBench(); } catch (e) { bench = null; } /* (not once Start has come: it would hold up the view) */
  self.postMessage({ primed: true, ms: performance.now() - t0, bench });
}

// (step 4, measured first) What the lens fitting costs the graphics chip: before Start, out of sight, 30 pictures are
// drawn with it and 30 without, and the time until the graphics chip has finished each set is taken (WebGPU's
// onSubmittedWorkDone, which every WebGPU browser has). Worth doing the fitting in the same pass as the drawing only
// if the difference is a real share of a picture's 16.7 ms.
let bench = null;
async function gpuBench() {
  const q = renderer.backend && renderer.backend.device && renderer.backend.device.queue; if (!q || !q.onSubmittedWorkDone) return null;
  const N = 30, one = async (fitted) => { if (going) throw new Error('Start came first'); await q.onSubmittedWorkDone(); const t = performance.now(); for (let i = 0; i < N; i++) renderFrame(fitted); await q.onSubmittedWorkDone(); return (performance.now() - t) / N; };
  await one(true); await one(false); /* (a first round of each, not counted) */
  const off = await one(false), on = await one(true), off2 = await one(false), on2 = await one(true);
  return { on: +((on + on2) / 2).toFixed(2), off: +((off + off2) / 2).toFixed(2), eyePx: lens.ew ? lens.ew + 'x' + lens.eh : '', screenPx: Math.round(W * renderer.getPixelRatio()) + 'x' + Math.round(H * renderer.getPixelRatio()) };
}

function draw(now) {
  if (stopped) return; /* (Stop: no more pictures) */
  if (!(hs && hs.S.on)) raf(draw); /* (a headset calls each picture itself) */
  if (paused) { last = 0; return; } /* (a game is playing over the view: nothing is drawn or worked out) */ surr.tick(performance.now()); if (tilesApi) tilesApi.step();
  if (last) { gaps.push(now - last); } last = now;
  if (hs && hs.S.on) hs.head(predicted); else if (core && core.head_at(abs() + LEAD_MS)) { if (out.buffer !== core.memory.buffer) out = new Float64Array(core.memory.buffer, core.out_ptr(), 4); predicted.set(out[0], out[1], out[2], out[3]); } else predicted.copy(head);
  cam.quaternion.copy(predicted); cam.updateMatrixWorld(); const ask = aim(), turner = ask ? xrHands(ask) : predicted; if (hs) xrRoomStep(); placeHand(); if (waterApi) waterApi.update(performance.now(), predicted, aimed); skyMarks.update(abs()); webcam.tick(performance.now()); if (viewer) { viewer.pinch(pinch, turner); viewer.update(performance.now()); } if (room && room.on && !(wins && wins.state.open && wins.state.app === 'Room measure')) room.close(); if (viewer && viewer.v.on && !(selftest && selftest.T.running) && !(wins && wins.state.open && wins.state.app === '3D viewer')) viewer.close(); /* (the model goes with its window, however that was closed) */ if (video && video.on && !(wins && wins.state.open && wins.state.app === 'Video')) { const back = video.state.fromWall; video.close(); if (back && !(wins && wins.state.open) && !(paint && paint.on)) wall.open(predicted); } /* (the screen goes with its window; from the wall, back to the wall, as in VR Portal) */ if (video && video.on) self.postMessage({ vidPlace: video.place(cam, eyeSpot, [-1, 1]) }); if (video && (testVidFrame || video.frame)) video.debugFrame(scene, testVidFrame); /* (the marks go with the window) */ if (blocks) { if (blocks.on && !(selftest && selftest.T.running) && !(wins && wins.state.open && wins.state.app === 'Blocks')) blocks.close(); blocks.update(performance.now()); } /* (the table goes with its window, however that was closed, as VR Portal's onGone) */ if (paint) { if (paint.on && wins && wins.state.open && wins.state.app !== 'Paint' && !wins.state.warm) paint.close(); /* (another window opened: the sheet is put away) */ paint.update(performance.now(), testPinch != null ? testPinch : pinch, hand, handAt); } rest(performance.now());
  tiles.children.forEach((m, i) => { const s = i === aimed && performance.now() - pickAt < 300 && pickName === m.userData.name ? 1.18 : 1; m.scale.setScalar(s); });
  const t0 = performance.now(); renderFrame(lens.on);
  draws.push(performance.now() - t0); frames++;
  if (now - sinceReport >= 1000) { sinceReport = now; const g = gaps.splice(0), d = draws.splice(0), sorted = g.slice().sort((a, b) => a - b); fpsNow = g.length;
    self.postMessage({ stats: { xr: hs && hs.S.on ? hs.stats() : null, pictures: g.length, late: g.filter((x) => x > 25).length, worst: sorted.length ? sorted[sorted.length - 1] : 0, drawMs: d.length ? d.reduce((a, b) => a + b, 0) / d.length : 0, camFrames, aimed: aimed >= 0 ? tiles.children[aimed].userData.name : '', backend, rust: !!core, lens: lens.on ? { size: lens.size, ew: lens.ew, eh: lens.eh, fov: lens.fov } : null, turnRate: core ? +core.head_rate().toFixed(1) : null, picks, pickName, handMsgs, picking: { rest: restOn, by: pickedBy }, viewer: viewer ? { opened: viewer.state.opened, turned: viewer.state.turned, on: viewer.v.on, model: viewer.v.on && viewer.v.model ? viewer.v.model.title : '' } : null, blocks: blocks ? blocks.stats() : null, paint: paint ? paint.stats() : null, tryout: tryout ? tryout.line() : null, selftest: selftest && selftest.T.results.length ? selftest.lines() : null, room: room ? room.stats() : null, video: video ? video.stats() : null, wall: wall ? wall.stats() : null, tilesAway, viewFrame: !!(viewFrame && viewFrame.group.visible), layout: tileWall ? tileWall.stats() : null, setOpts: 'hands ' + onOff(handsOn) + ', rest to pick ' + onOff(restOn) + ', show my hand ' + onOff(showHand) + ', depth ' + onOff(depthOn) + (paint ? ', finger brush ' + onOff(paint.paint.S.aim === 'finger') : ''), tiles: tilesApi ? { water: waterApi ? { on: waterApi.state.on, bursts: waterApi.state.bursts } : null, style: VREP.style.label, drawn: tilesApi.state.drawn, ms: Math.round(tilesApi.state.ms), worst: Math.round(tilesApi.state.worst || 0), outlineMs: Math.round(tilesApi.state.outlineMs || 0), face: VREP.type.loaded ? 'Inter' : 'the phone' + String.fromCharCode(8217) + 's own' } : vrErr ? { error: vrErr } : null, skyMarks: skyMarks ? { seen: skyMarks.state.seen, first: skyMarks.state.first || null } : null, surround: surr ? { value: surr.state.value, dark: surr.state.dark, scene: surr.label(), wanted: surr.state.wanted, ticks: surr.state.ticks, inkMs: surr.state.inkMs, inkErr: surr.state.inkErr } : null, windows: wins ? { hover: wins.state.hover, opened: wins.state.opened, closed: wins.state.closed, open: wins.state.open ? wins.state.app : '', size: wins.state.size || null, layout: wins.state.layout || null } : null, font: font ? { face: font.face, sdf: font.sdf, ms: Math.round(font.ms), sdfMs: Math.round(font.sdfMs), sheet: font.size.join('x') } : fontErr ? { error: fontErr } : null } }); handMsgs = 0; camFrames = 0; }
}

// (0.29.0) the headset's session begins: the page has asked for it (src/xr.js), and draws no other way until it ends. The
// view is kept when it ends (a phone's is made anew), so Enter VR again starts at once.
async function xrGo() { if (!hs || !tilesApi && !vrErr) { wantXr = true; return; } wantXr = false; const s = headset.session; if (!s) return;
  try { surr.set(headset.room || surr.state.dark ? surr.state.value : 1); await hs.begin(s, draw, () => { going = false; stopped = true; putAway(); });
    stopped = false; going = true; last = 0; sinceReport = 0; gaps.length = draws.length = 0; wasPinch = true; /* (wasPinch: the press that opened it picks nothing) */ }
  catch (e) { self.postMessage({ error: 'The headset view could not start: ' + ((e && e.message) || e) }); } }
let wantXr = false;

self.onmessage = async (e) => {
  const m = e.data;
  if (m.xrGo) xrGo();
  if (m.canvas) {
    camState.hd = !!(m.kept && m.kept.vrHomeCam1080); const kp = m.kept || {}; VERSION_SHOWN = m.version || ''; handsOn = kp.vrHomeHands !== false; showHand = kp.vrHomeHandModel !== false; depthOn = kp.vrHomeDepth === true;
    saved = Object.assign({}, m.surround || {}, { style: m.style, model: m.model, blocks: Array.isArray(m.blocks) ? m.blocks : [], kept: m.kept || {}, tryout: m.tryout || null, room: m.room || null }); OPTS = Object.assign({}, m.opts || {}); restOn = m.rest !== false; W = m.w; H = m.h; dpr = m.dpr; rot = m.rot || 0; across = m.across || across;
    try {
      renderer = new THREE.WebGPURenderer({ canvas: m.canvas, antialias: false, forceWebGL: !!m.webgl || headset.on }); /* (webgl: for checking the fallback) */
      await renderer.init(); renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); renderer.autoClear = false;
      backend = renderer.backend && renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL (WebGPU not available here)';
      if (m.lens) Object.assign(lens, m.lens); if (headset.on) lens.on = false; build(m.names); lensBuild(); resize(); self.postMessage({ ready: true, backend }); if (wantGo) go(); await prime(); if (wantXr) xrGo();
    } catch (err) { self.postMessage({ error: 'Drawing could not start: ' + ((err && err.message) || err) }); }
  }
  if (m.size) { W = m.size.w; H = m.size.h; rot = m.size.rot || 0; if (cam) resize(); } /* (before the room is built, it is kept for then) */
  if (m.stop) { stopped = true; if (lastFrame) { lastFrame.close(); lastFrame = null; } } /* (Stop: the camera picture held is let go before the thread is ended) */
  if (m.frame && stopped) { if (m.frame.close) m.frame.close(); return; }
  if (m.pause != null) { paused = !!m.pause; if (!paused) { gaps.length = 0; noArm = performance.now() + 1500; } } /* (back from a game: nothing armed for a moment, as after Start) */
  if (m.camState) { camState = m.camState; if (wins && /^Settings/.test(wins.state.app)) { const app = settingsApp(); if (!wins.update(app)) wins.open(app, predicted, false, true); } } /* (the camera as it now is: Settings says so) */
  if (m.across) across = m.across; /* (the width of the lens that opened: 100 or 68 degrees) */
  if (m.tap && going) pickNow('tap'); /* (the viewer's button) */
  if (m.go) { wantGo = true; if (cam) go(); } /* (Start; if it comes before the room is built, it waits for it) */
  if (m.headReset && core) core.head_reset(); /* (straight ahead set afresh: the head's earlier readings forgotten) */
  if (m.head) { head.set(m.head[0], m.head[1], m.head[2], m.head[3]); if (core) core.head_push(m.t, m.head[0], m.head[1], m.head[2], m.head[3]); }
  if (m.frame) { if (back) setPicture(m.frame); else if (m.frame.close) m.frame.close(); } /* (a picture that came before the room was built is let go at once) */
  if (m.lens) { Object.assign(lens, m.lens); lens.key = ''; }
  if (m.vidState && video) { video.set(m.vidState); vidWin(); }
  if (m.vidEvent && video) { if (m.vidEvent.ended) video.ended(m.vidEvent.frac); if (m.vidEvent.list) { video.listed(m.vidEvent.list, m.vidEvent.ids); if (wall && wall.on) wall.redraw(); } }
  if (m.headReset && video && video.on) refrontVideo = true; /* (Recenter: the screen comes back in front, with its window) */
  if (refrontVideo && m.head && video && video.on) { refrontVideo = false; video.recenter(new THREE.Quaternion(m.head[0], m.head[1], m.head[2], m.head[3])); if (wins && wins.state.app === 'Video') { wins.open(video.app(), new THREE.Quaternion(m.head[0], m.head[1], m.head[2], m.head[3])); vidPlaceWin(true); } } /* (the page says how the video stands: the window follows) */
  if (m.test && wins) { if (m.test.pinch !== undefined) testPinch = m.test.pinch; /* (for the checks: a held pinch with no hand; null gives it back to the hand) */ if (m.test.open) { if (paint && m.test.open !== 'Paint') paint.close(); if (wall && m.test.open !== 'Video') wall.close(); if (m.test.open === 'Video' && wall) openWall(); else if (m.test.open === 'Paint' && paint) { wins.close(); paint.open(); } else { const app = appFor(m.test.open); wins.open(app, m.test.open === 'Blocks' && blocks && blocks.on ? blocks.where() : predicted); if (m.test.open === 'Room measure' && room) room.place(wins.current()); } } /* (as a pick opens it) */ if (m.test.close) { wins.close(); if (paint) paint.close(); if (wall) wall.close(); } if (m.test.wall && wall && wall.on) { wall.state.hover = m.test.wall; wallPick(); } /* (a place on the wall picked, as by the ring) */ if (m.test.recenter) recenterNow(); if (m.test.rest != null) restOn = !!m.test.rest; /* (for the checks: Rest to pick off or on, not kept) */ if (m.test.vidFrame != null && video) testVidFrame = !!m.test.vidFrame; if (m.test.selftestFast && selftest) selftest.state.fast = true; if (m.test.choose) choose(m.test.choose);
    if (m.test.tile != null && tilesApi) { if (m.test.style) { VREP.setStyle(m.test.style); tilesApi.draw(m.test.tile); } tilesApi.group.children[m.test.tile].material.map.image.convertToBlob().then((b) => b.arrayBuffer()).then((buf) => self.postMessage({ testTile: buf }, [buf])); } } /* (for the checks) */
  if (m.skyPort) { if (m.skyRes != null) sky.res = m.skyRes; m.skyPort.onmessage = (ev) => { const s = ev.data; skyMarks.set(s.sky, s.t); }; } /* (the sky tracker talks to this thread directly) */
  if (m.camState && !webcam) camPending = m.camState; /* (Start came before the room was built: kept for then) */
  if (m.camState && webcam) { webcam.set(m.camState); const here = wins && wins.state.app === 'Webcam'; if (wins && (here || m.camState.asking)) wins.open(webcam.app(), predicted, false, here); } /* (a PC asking opens the window, as in VR Portal) */
  if (m.skyStatus) { sky.width = m.skyStatus.width; sky.looks = m.skyStatus.looks; if (wins && wins.state.app === 'Bird tracker') wins.update(birdApp()); }
  if (m.handPort) m.handPort.onmessage = (ev) => { const h = ev.data; if (!handsOn) return; /* (Settings > Hands: off) */ hand = h.hand; pinch = !!h.pinch; handMsgs++; if (h.hand) { handSeenAt = performance.now(); handAt = handSeenAt; } }; /* (the hand thread talks to this one directly) */
};
