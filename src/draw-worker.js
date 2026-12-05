// The view, drawn in a background thread of its own (a module worker with an OffscreenCanvas), so nothing the page does
// can make a picture late. The page sends: the canvas once, the head's turn whenever the motion sensor gives it, and the
// camera's pictures as video frames. This draws the room behind (the camera picture), the tiles on a curve round you,
// and the pointer ring in the middle of the view, for both eyes, as often as the screen allows, and sends back once a
// second how it is going.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.178.0/build/three.webgpu.min.js';

const D = Math.PI / 180;
let renderer = null, scene = null, cam = null, stereo = null, back = null, backTex = null, tiles = null, ring = null;
let rot = 0; /* (a quarter turn, in degrees, when the page stays upright but the phone is on its side: the camera's picture comes upright to the page, so it is turned back) */
let W = 1, H = 1, dpr = 1, across = 100, head = new THREE.Quaternion(), aimed = -1, backend = '';
let lastFrame = null, frames = 0, camFrames = 0;
const gaps = [], draws = []; let last = 0, sinceReport = 0;
// the Rust part (head prediction), loaded once; until it is, the sensor's newest reading is used as it is
let core = null, out = null; const LEAD_MS = 25; /* (from drawing a picture to its being on the screen, about one and a half pictures) */
const abs = () => performance.timeOrigin + performance.now(); /* (a clock both threads share: the page sends its own readings on it) */
WebAssembly.instantiateStreaming(fetch(new URL('../wasm/portal_core.wasm', import.meta.url)), {}).then(({ instance }) => { core = instance.exports; out = new Float64Array(core.memory.buffer, core.out_ptr(), 4); }, () => { core = null; });
const predicted = new THREE.Quaternion();
const raf = typeof self.requestAnimationFrame === 'function' ? (f) => self.requestAnimationFrame(f) : (f) => setTimeout(() => f(performance.now()), 16);

function tileTexture(name, i, lit) {
  const c = new OffscreenCanvas(256, 360), g = c.getContext('2d');
  g.fillStyle = lit ? '#ffd88a' : 'hsl(' + ((i * 37) % 360) + ',36%,28%)'; g.beginPath(); g.roundRect(6, 6, 244, 348, 30); g.fill();
  g.fillStyle = lit ? '#1b1300' : 'rgba(255,255,255,0.92)'; g.beginPath(); g.arc(128, 132, 60, 0, 7); g.fill();
  g.fillStyle = lit ? '#1b1300' : '#ffffff'; g.font = '600 34px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText(name, 128, 292);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function build(names) {
  scene = new THREE.Scene();
  cam = new THREE.PerspectiveCamera(80, (W / 2) / H, 0.05, 200); scene.add(cam);
  stereo = new THREE.StereoCamera(); stereo.eyeSep = 0.064;
  // the room behind: the camera's picture, far away and straight ahead of the head, as wide as the camera sees
  back = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0x000000, depthTest: false, depthWrite: false }));
  back.renderOrder = -20; back.position.z = -90; cam.add(back);
  // the tiles: rows of seven on a curve 1.5 m round you, 16.2 degrees apart, each a picture of its own
  tiles = new THREE.Group(); scene.add(tiles);
  names.forEach((n, i) => { const row = Math.floor(i / 7), col = i % 7, yaw = (col - 3) * 16.2 * D, pitch = (1 - row) * 15.2 * D, R = 1.5;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.21, 0.295), new THREE.MeshBasicMaterial({ map: tileTexture(n, i, false), transparent: true }));
    m.position.set(Math.sin(yaw) * Math.cos(pitch) * R, Math.sin(pitch) * R, -Math.cos(yaw) * Math.cos(pitch) * R); m.lookAt(0, 0, 0); /* (the first of a row on the left) */
    m.userData = { name: n, i, plain: m.material.map, lit: null }; tiles.add(m); });
  // the pointer: a ring in the middle of the view, 1.25 m ahead
  ring = new THREE.Mesh(new THREE.RingGeometry(0.010, 0.014, 40), new THREE.MeshBasicMaterial({ color: 0xffd88a, depthTest: false, transparent: true }));
  ring.renderOrder = 30; ring.position.z = -1.25; cam.add(ring);
}

// a new camera picture: handed to the graphics chip as it is (a video frame), or, where that is not offered, as a picture
function setPicture(frame) {
  if (typeof THREE.VideoFrameTexture === 'function' && typeof VideoFrame !== 'undefined' && frame instanceof VideoFrame) {
    if (!backTex || !backTex.isVideoFrameTexture) { if (backTex) backTex.dispose(); backTex = new THREE.VideoFrameTexture(); backTex.colorSpace = THREE.SRGBColorSpace; back.material.map = backTex; back.material.color.set(0xffffff); back.material.needsUpdate = true; }
    backTex.setFrame(frame); if (lastFrame) lastFrame.close(); lastFrame = frame;
  } else {
    if (!backTex || backTex.isVideoFrameTexture) { if (backTex) backTex.dispose(); backTex = new THREE.Texture(frame); backTex.colorSpace = THREE.SRGBColorSpace; back.material.map = backTex; back.material.color.set(0xffffff); back.material.needsUpdate = true; }
    else { if (backTex.image && backTex.image.close) backTex.image.close(); backTex.image = frame; }
    backTex.needsUpdate = true;
  }
  const fw = frame.displayWidth || frame.width, fh = frame.displayHeight || frame.height, k = 2 * Math.tan((across * D) / 2) * 90;
  back.scale.set(k, (k * fh) / fw, 1); back.rotation.z = rot * D; /* (turned with the page's quarter turn undone: on the screen it lies as the camera took it) */ camFrames++;
}

// which tile the ring is on: the one nearest the middle of the view, within its own size
const fwd = new THREE.Vector3(), to = new THREE.Vector3();
function aim() {
  fwd.set(0, 0, -1).applyQuaternion(predicted); let best = -1, bestA = 4.5 * D;
  tiles.children.forEach((m, i) => { to.copy(m.position).normalize(); const a = fwd.angleTo(to); if (a < bestA) { bestA = a; best = i; } });
  if (best === aimed) return; const was = tiles.children[aimed]; if (was) was.material.map = was.userData.plain;
  const now = tiles.children[best]; if (now) { if (!now.userData.lit) now.userData.lit = tileTexture(now.userData.name, now.userData.i, true); now.material.map = now.userData.lit; } aimed = best;
}

function draw(now) {
  raf(draw);
  if (last) { gaps.push(now - last); } last = now;
  if (core && core.head_at(abs() + LEAD_MS)) { if (out.buffer !== core.memory.buffer) out = new Float64Array(core.memory.buffer, core.out_ptr(), 4); predicted.set(out[0], out[1], out[2], out[3]); } else predicted.copy(head);
  cam.quaternion.copy(predicted); cam.updateMatrixWorld(); aim();
  const t0 = performance.now(); stereo.update(cam);
  renderer.setScissorTest(false); renderer.clear(); renderer.setScissorTest(true);
  renderer.setScissor(0, 0, W / 2, H); renderer.setViewport(0, 0, W / 2, H); renderer.render(scene, stereo.cameraL);
  renderer.setScissor(W / 2, 0, W / 2, H); renderer.setViewport(W / 2, 0, W / 2, H); renderer.render(scene, stereo.cameraR);
  draws.push(performance.now() - t0); frames++;
  if (now - sinceReport >= 1000) { sinceReport = now; const g = gaps.splice(0), d = draws.splice(0), sorted = g.slice().sort((a, b) => a - b);
    self.postMessage({ stats: { pictures: g.length, late: g.filter((x) => x > 25).length, worst: sorted.length ? sorted[sorted.length - 1] : 0, drawMs: d.length ? d.reduce((a, b) => a + b, 0) / d.length : 0, camFrames, aimed: aimed >= 0 ? tiles.children[aimed].userData.name : '', backend, rust: !!core, turnRate: core ? +core.head_rate().toFixed(1) : null } }); camFrames = 0; }
}

self.onmessage = async (e) => {
  const m = e.data;
  if (m.canvas) {
    W = m.w; H = m.h; dpr = m.dpr; rot = m.rot || 0; across = m.across || across;
    try {
      renderer = new THREE.WebGPURenderer({ canvas: m.canvas, antialias: false });
      await renderer.init(); renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); renderer.autoClear = false;
      backend = renderer.backend && renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL (WebGPU not available here)';
      build(m.names); self.postMessage({ ready: true, backend }); raf(draw);
    } catch (err) { self.postMessage({ error: 'Drawing could not start: ' + ((err && err.message) || err) }); }
  }
  if (m.size && renderer) { W = m.size.w; H = m.size.h; rot = m.size.rot || 0; renderer.setSize(W, H, false); cam.aspect = (W / 2) / H; cam.updateProjectionMatrix(); }
  if (m.head) { head.set(m.head[0], m.head[1], m.head[2], m.head[3]); if (core) core.head_push(m.t, m.head[0], m.head[1], m.head[2], m.head[3]); }
  if (m.frame && back) setPicture(m.frame);
};
