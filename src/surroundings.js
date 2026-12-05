// The surroundings (step 5), for the drawing thread: what is round you behind the tiles and windows. As in VR Portal,
// one dial blends three things: the room as the camera sees it (0), the room dimmed so windows stand out (0.5), and a
// whole scene in its place (1); or Black, nothing at all. The scenes:
//   Sky     VR Portal's still picture (07-sky.js): dusk above, a glow along the horizon, stars, dark ground; painted
//           here by the same code, so there is nothing to download.
//   Waves   VR Portal's moving scene (16-backdrop.js), in its three palettes, Tide, Heather and Ember: a deep colour
//           that lightens toward a level horizon, and three soft bands of light that drift very slowly. Here written
//           in three.js's shading language (TSL), so WebGPU draws it; the same arithmetic, number for number.
//   Hangar  VR Portal's workshop hall (19-hangar.js), also in TSL, number for number.
//   Notebook  VR Portal's ink world, drawn by VR Portal's own code (inkworld.js); made once, before Start (loadInk).
// The choices are VR Portal's own saved settings (vrHomeSurround, vrHomeDark, vrHomeBackdrop): the same site, so a
// choice made in either is the choice in both. A scene this does not have (or the Notebook before it is made) shows
// as Waves, Tide, and says so.
// makeSurroundings(THREE, scene, back) -> { set(v), dark(on), choose(name), next(), tick(ms), label(), state }

const D = Math.PI / 180;
const PAL = {
  tide: { label: 'Tide', low: [0.004, 0.016, 0.035], high: [0.012, 0.050, 0.120], glow: [0.030, 0.150, 0.200], a: [0.10, 0.62, 0.60], b: [0.16, 0.36, 0.78], c: [0.34, 0.74, 0.56] },
  heather: { label: 'Heather', low: [0.022, 0.008, 0.035], high: [0.062, 0.028, 0.125], glow: [0.210, 0.085, 0.180], a: [0.74, 0.34, 0.56], b: [0.44, 0.30, 0.80], c: [0.82, 0.50, 0.46] },
  ember: { label: 'Ember', low: [0.032, 0.012, 0.006], high: [0.095, 0.040, 0.026], glow: [0.250, 0.110, 0.040], a: [0.86, 0.50, 0.16], b: [0.74, 0.27, 0.15], c: [0.88, 0.70, 0.36] },
};
// (every wave's speed is a whole multiple of 0.005 a second: after 400 pi seconds, about 21 minutes, all are back where they began)
const PERIOD = 400 * Math.PI, SPEEDS = [0.05, 0.04, 0.03, 0.06];
import { loadInkWorld } from './inkworld.js';
export const SCENES = ['sky', 'tide', 'heather', 'ember', 'hangar', 'notebook']; /* (VR Portal's order) */

// VR Portal's still sky, painted by its own code (the same random sequence, so the same stars)
export function skyTexture(THREE) {
  const c = new OffscreenCanvas(1024, 512), x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#04070f'); g.addColorStop(0.38, '#0b1730'); g.addColorStop(0.5, '#2a3f6b'); g.addColorStop(0.505, '#0a1322'); g.addColorStop(1, '#05080f');
  x.fillStyle = g; x.fillRect(0, 0, 1024, 512);
  let s = 11; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 520; i++) { const y = Math.acos(rnd()) / Math.PI * 512 * 0.98, b = 0.35 + rnd() * 0.65; x.fillStyle = `rgba(${220 + (rnd() * 35) | 0},${225 + (rnd() * 30) | 0},255,${b})`; x.fillRect(rnd() * 1024, y, rnd() < 0.12 ? 2 : 1, rnd() < 0.12 ? 2 : 1); }
  x.strokeStyle = 'rgba(127,200,255,0.10)'; x.lineWidth = 1;
  for (let k = 1; k <= 6; k++) { const y = 256 + 256 * (1 - 1 / (1 + k * 0.5)) * 0.9; x.beginPath(); x.moveTo(0, y); x.lineTo(1024, y); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; /* (its colours are the ones painted, as in VR Portal) */
  // seen from inside, so flipped to read the right way round. VR Portal flips the sphere (a scale of -1); WebGPU then
  // hides its inner faces, and the sky was all black on the phone (5 Dec 2026). The picture is flipped instead.
  t.wrapS = THREE.RepeatWrapping; t.repeat.x = -1; t.offset.x = 1; return t;
}

// Waves in TSL. Its colours are the numbers VR Portal's shader writes straight to the screen, so they are taken as
// screen colours and turned into linear light (sRGBTransferEOTF) for three.js to turn back on the way out.
export function wavesMaterial(THREE, name) {
  const p = PAL[name] || PAL.tide, T = THREE.TSL, { positionLocal, sin, uniform, vec2, vec3, float, smoothstep, mix, min, abs, fract, dot, screenCoordinate, sRGBTransferEOTF } = T;
  const v3 = (k) => vec3(p[k][0], p[k][1], p[k][2]);
  const phase = uniform(new THREE.Vector4()), opacity = uniform(1);
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, transparent: true, depthTest: false, depthWrite: false });
  const d = positionLocal.normalize(), y = d.y; // (the direction out from the head, in the room's own axes: up is up)
  const w1 = sin(d.x.mul(3.3).add(phase.x)), w2 = sin(d.z.mul(2.7).sub(phase.y)), w3 = sin(d.x.add(d.z).mul(2.0).add(phase.z)), w4 = sin(d.x.sub(d.z).mul(4.1).sub(phase.w));
  const da = y.sub(0.21).sub(w1.mul(0.12)).sub(w2.mul(0.06)).div(w3.mul(0.025).add(0.065)); // (how far this point is from the middle of each band, in band widths)
  const db = y.sub(0.48).sub(w3.mul(0.11)).add(w1.mul(0.06)).div(w4.mul(0.030).add(0.095));
  const dc = y.sub(0.05).sub(w2.mul(0.08)).sub(w4.mul(0.05)).div(w1.mul(0.015).add(0.045));
  const ra = w4.mul(0.10).add(0.26).div(da.mul(da).add(1)), rb = w2.mul(0.07).add(0.17).div(db.mul(db).add(1)), rc = w3.mul(0.08).add(0.20).div(dc.mul(dc).add(1));
  const up = smoothstep(-0.55, 0.85, y), hz = float(1).sub(min(float(1), abs(y.sub(0.02)).mul(2.6)));
  let col = mix(v3('low'), v3('high'), up).add(v3('glow').mul(hz.mul(hz).mul(0.5)));
  col = col.add(v3('a').mul(ra).add(v3('b').mul(rb)).add(v3('c').mul(rc)).mul(smoothstep(-0.30, 0.02, y))); // (the bands belong to the sky: they fade out below the horizon)
  col = col.add(fract(fract(dot(screenCoordinate.xy, vec2(0.06711056, 0.00583715))).mul(52.9829189)).sub(0.5).div(255)); // (a grain finer than one step of colour, so the slow gradient does not show as stripes)
  m.colorNode = sRGBTransferEOTF(col.max(0)); m.opacityNode = opacity;
  m.userData = { phase, opacity, name };
  return m;
}

// The Hangar in TSL: VR Portal's workshop hall (19-hangar.js), number for number. The hall is 16 m wide, 8 m high and
// 48 m long; you stand in its middle, eyes 1.5 m above the floor. A concrete floor in 2 m slabs with two yellow
// lanes, steel walls with ribs and a striped band at their foot, a roof of trusses, and two rows of warm work lights
// that pool on the floor. Every line is drawn wider and fainter the farther off it is, so far lines melt into the haze
// instead of flickering as the head turns. It does not move; the lights breathe by two parts in a hundred over 32 s.
export function hangarMaterial(THREE) {
  const T = THREE.TSL, { Fn, If, positionLocal, uniform, vec2, vec3, float, smoothstep, mix, min, max, abs, fract, dot, exp, screenCoordinate, sRGBTransferEOTF } = T;
  const glow = uniform(1), opacity = uniform(1);
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, transparent: true, depthTest: false, depthWrite: false });
  // how near a point is to the nearest of a set of lines `per` apart: 1 on the line, 0 a width away; wider and softer with distance t
  const ln = (u, per, w, t) => { const d = abs(fract(u.div(per).add(0.5)).sub(0.5)).mul(per), ww = t.mul(0.006).add(w); return float(1).sub(smoothstep(ww, ww.mul(2).add(0.004), d)).mul(w).div(ww); };
  m.colorNode = Fn(() => {
    const d = positionLocal.normalize();
    const tx = float(8).div(max(abs(d.x), 0.0001)), ty = d.y.lessThan(0).select(float(1.5), float(6.5)).div(max(abs(d.y), 0.0001)), tz = float(24).div(max(abs(d.z), 0.0001));
    const t = min(tx, min(ty, tz)).toVar(), p = d.mul(t).toVar();
    const warm = vec3(1.0, 0.72, 0.42);
    // the nearest lamp: two rows, 4 m either side of the middle, one every 6 m along the hall
    const lx = abs(p.x).sub(4.0), lz = fract(p.z.div(6.0).add(0.5)).sub(0.5).mul(6.0), r2 = lx.mul(lx).add(lz.mul(lz)).toVar();
    const col = vec3(0).toVar();
    If(t.equal(ty).and(d.y.lessThan(0)), () => { // the floor: slabs 2 m square, two yellow lanes, a pool of light under each lamp
      col.assign(vec3(0.105, 0.110, 0.118));
      col.mulAssign(float(1).sub(max(ln(p.x, 2.0, 0.012, t), ln(p.z, 2.0, 0.012, t)).mul(0.55)));
      col.assign(mix(col, vec3(0.42, 0.33, 0.05), ln(abs(p.x).sub(6.0), 400.0, 0.05, t).mul(0.85)));
      col.addAssign(warm.mul(glow.mul(0.34).div(r2.mul(0.20).add(1))));
    }).ElseIf(t.equal(ty), () => { // the roof: trusses across every 4 m, rails along every 2 m, and the lamps themselves
      col.assign(vec3(0.040, 0.045, 0.054));
      col.addAssign(vec3(0.085, 0.092, 0.105).mul(max(ln(p.z, 4.0, 0.14, t), ln(p.x, 2.0, 0.04, t).mul(0.6))));
      col.addAssign(warm.mul(glow.mul(float(1).sub(smoothstep(0.10, 0.20, r2)).mul(0.9).add(float(0.30).div(r2.mul(0.7).add(1))))));
    }).Else(() => { // a wall: ribs every 4 m, a seam every 2.5 m up, a striped band at its foot; the end walls carry a great door
      const u = t.equal(tx).select(p.z, p.x).toVar();
      const lit = float(1).sub(smoothstep(-1.5, 6.5, p.y)).toVar(); // (the lamps light the foot of the wall more than its top)
      col.assign(vec3(0.062, 0.072, 0.090).mul(lit.mul(1.2).add(0.50)));
      col.addAssign(vec3(0.050, 0.058, 0.070).mul(ln(u, 4.0, 0.10, t)));
      col.mulAssign(float(1).sub(ln(p.y.sub(1.0), 2.5, 0.015, t).mul(0.45)));
      If(t.notEqual(tx), () => { const door = float(1).sub(smoothstep(4.9, 5.0, abs(p.x))).mul(float(1).sub(smoothstep(4.4, 4.5, p.y)));
        col.assign(mix(col, vec3(0.085, 0.088, 0.092).mul(lit.mul(0.6).add(0.6)).mul(float(1).sub(ln(p.y, 1.0, 0.02, t).mul(0.4))), door)); });
      const band = float(1).sub(smoothstep(-1.12, -1.08, p.y));
      const stripe = smoothstep(0.42, 0.50, abs(fract(u.add(p.y).mul(0.9)).sub(0.5)).mul(2.0));
      col.assign(mix(col, mix(vec3(0.020, 0.020, 0.020), vec3(0.30, 0.235, 0.035), stripe), band.mul(0.8).div(t.mul(0.05).add(1)))); // (far off the stripes run together into one dull band)
    });
    const haze = float(1).sub(exp(t.mul(-0.030))); // (the far end is lost in a blue-grey haze, a little warmed by the lamps)
    col.assign(mix(col, vec3(0.046, 0.052, 0.062).add(warm.mul(0.012)), haze));
    col.addAssign(fract(fract(dot(screenCoordinate.xy, vec2(0.06711056, 0.00583715))).mul(52.9829189)).sub(0.5).div(255)); // (a grain finer than one step of colour)
    return sRGBTransferEOTF(col.max(0)); // (VR Portal's numbers are screen colours: turned into linear light for three.js to turn back)
  })();
  m.opacityNode = opacity; m.userData = { glow, opacity, name: 'hangar' };
  return m;
}

export function makeSurroundings(THREE, scene, back) {
  const state = { value: 0, dark: false, now: 'tide', wanted: 'tide', ticks: 0 };
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(60, 48, 24), null);
  sphere.renderOrder = -10; sphere.frustumCulled = false; sphere.visible = false; scene.add(sphere);
  const mats = {};
  const skyMat = () => mats.sky || (mats.sky = new THREE.MeshBasicMaterial({ map: skyTexture(THREE), side: THREE.BackSide, transparent: true, depthTest: false, depthWrite: false }));
  let ink = null;
  const matFor = (n) => (n === 'sky' ? skyMat() : n === 'notebook' ? (ink ? ink.material : matFor('tide')) : mats[n] || (mats[n] = n === 'hangar' ? hangarMaterial(THREE) : wavesMaterial(THREE, n)));
  const setOpacity = (o) => { const m = sphere.material; if (!m) return; if (m.userData && m.userData.opacity) m.userData.opacity.value = o; else m.opacity = o; };
  const api = {
    state, names: SCENES,
    label: (n = state.now) => (n === 'sky' ? 'Sky' : n === 'hangar' ? 'Hangar' : n === 'notebook' ? 'Notebook' : 'Waves, ' + PAL[n].label),
    // 0 the room as the camera sees it, 0.5 the room dimmed, 1 the scene in its place (VR Portal's own blend)
    set(v) {
      state.value = v = Math.max(0, Math.min(1, v));
      const b = v <= 0.5 ? 1 - v * 1.3 : 0.35 * (1 - (v - 0.5) * 2);
      back.userData.dim = Math.max(0, b); if (back.material.map) back.material.color.setScalar(back.userData.dim);
      setOpacity(v <= 0.5 ? 0 : (v - 0.5) * 2);
      sphere.visible = v > 0.5; back.visible = v < 1;
      if (state.dark) { sphere.visible = false; back.visible = false; }
    },
    dark(on) { state.dark = !!on; api.set(state.value); },
    choose(n) { state.wanted = n; state.now = SCENES.includes(n) && (n !== 'notebook' || ink) ? n : 'tide'; sphere.material = matFor(state.now); if (ink) ink.attach(sphere, state.now === 'notebook'); api.set(state.value); },
    // the Notebook's picture of ink, drawn once by VR Portal's own code (a few hundred milliseconds): before Start
    async loadInk(VRE) { const t = performance.now(); ink = await loadInkWorld(THREE, VRE); state.inkMs = Math.round(performance.now() - t); if (state.wanted === 'notebook') api.choose('notebook'); },
    next() { api.choose(SCENES[(SCENES.indexOf(state.now) + 1) % SCENES.length]); return state.now; },
    // each picture: Waves drifts by the clock, and only while it is in view
    tick(ms) { const m = sphere.material; if (!sphere.visible || !m || !m.userData) return;
      if (m.userData.ink) { ink.update(m.userData.opacity.value, ms); state.inked = (state.inked || 0) + 1; return; } /* (the boat and gulls move by the clock) */
      if (m.userData.glow) { m.userData.glow.value = 1 + 0.02 * Math.sin((ms / 1000) * (2 * Math.PI / 32)); state.hall = (state.hall || 0) + 1; return; } /* (the Hangar's lights breathe: too little and too slow to be seen as a flicker) */
      if (!m.userData.phase) return; state.ticks++; const t = ((ms / 1000) % PERIOD + PERIOD) % PERIOD; m.userData.phase.value.set(...SPEEDS.map((k) => (t * k) % (2 * Math.PI))); },
    // every scene's material, for drawing once before Start (so choosing one later needs no new graphics-chip program)
    all: () => SCENES.map(matFor), sphere,
  };
  return api;
}
