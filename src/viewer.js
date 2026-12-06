// The 3D viewer (step 6), for the drawing thread: a model floating a little over a metre ahead, seen by both eyes at
// its true depth, that can be turned, pulled apart into its parts, gone through part by part, and seen square-on.
// The viewer itself is VR Portal's own, src/vrportal/18-viewer.js, run unchanged (loaded with the other parts by
// vrportal-parts.js). So are its models: the headset built into it, then every model in VR Portal's models/ list,
// each fetched only when shown; the one last looked at is VR Portal's own saved setting (vrHomeModel).
// What VR Portal's home gives the viewer, and this gives it here: a "pointer" to take hold of the model. Pinch on the
// model and turn your head, and it turns with you; let go, and it carries on turning slowly by itself (unless stopped).
// Its window opens below it, so it does not hide the model.
// makeViewer(THREE, VRE, scene, cam, onSave) -> { app(), choose(id), open(), close(), aim(ray), pinch(on, headQ), update(now), state }

const LIST = 'https://tbirdpower3000.github.io/VR-Portal/models/index.json';
const VIEWS = ['corner', 'front', 'top', 'side'];

// The three.js VR Portal's parts are given: the same, except that the model's material (one for every shape: a model has
// dozens) comes from a pool and goes back to it when the model is put away, its colour and the rest set anew each time.
// three.js's WebGPU drawing works out each new material afresh; measured on a desktop (5 Dec 2026), with the lights
// below kept in the room: opening a model held the view up to 53 ms without the pool, 27 with it, then 14.
export function pooledThree(THREE) {
  const pool = [], made = { n: 0, reused: 0 };
  function MeshLambertMaterial(p) {
    let m = pool.pop(); if (m) made.reused++; else { m = new THREE.MeshLambertMaterial(); made.n++; m.dispose = () => { pool.push(m); }; }
    m.color.set(0xffffff); m.opacity = 1; m.transparent = false; m.side = THREE.FrontSide; m.depthWrite = true; m.userData = {}; m.setValues(p || {}); return m;
  }
  // Blocks draws all the blocks of one colour as one shape (an InstancedMesh), made with room for 384 and shown with as
  // many as are on the table, none at first. three.js's WebGPU drawing (r178) sizes its store of their places by how
  // many there are the first time the shape is drawn (InstanceNode: buffer of max(count, 1)), so only the first block of
  // each colour was ever shown (5 Dec 2026). Here the shape says it has its full room for its first few drawings (both
  // eyes, each way of drawing), the places not in use shrunk to nothing so they show nothing, then its true number.
  class InstancedMesh extends THREE.InstancedMesh {
    constructor(g, m, cap) { super(g, m, cap); this.cap = cap; this.drawnTimes = 0; this.n = cap; this.instanceMatrix.array.fill(0); }
    get count() { return this.drawnTimes < 8 ? this.cap : this.n; }
    set count(v) { this.n = v; }
    onAfterRender() { this.drawnTimes++; }
  }
  const T = Object.create(THREE); Object.defineProperty(T, 'MeshLambertMaterial', { value: MeshLambertMaterial }); Object.defineProperty(T, 'InstancedMesh', { value: InstancedMesh }); Object.defineProperty(T, 'pool', { value: made }); return T; /* (defined, not assigned: three.js's module itself takes no new names) */
}

export function makeViewer(THREE, VRE, scene, cam, onSave, firstModel, prepare) {
  // the pointer VR Portal's viewer asks for: it adds one target (an unseen plane in front of the model) and takes it away
  const targets = [];
  const pointer = { add(t) { targets.push(t); return t; }, remove(t) { const i = targets.indexOf(t); if (i >= 0) targets.splice(i, 1); } };
  // Its lights stay in the room for good. VR Portal's viewer adds a soft sky light and a sun as a model opens and takes
  // them away as it closes; each change of the room's lights made three.js work out everything in the room afresh, the
  // tiles and every word included: 120 to 160 ms at each opening, whatever the model (desktop, 5 Dec 2026). The same two
  // lights are put here once (only the models are lit by them), and the viewer's own adding and taking away of its
  // lights is let pass.
  const lights = new THREE.Group(), sun = new THREE.DirectionalLight(0xffffff, 0.42); lights.add(new THREE.HemisphereLight(0xffffff, 0x4a5868, 0.52)); sun.position.set(2, 4, 3); lights.add(sun); scene.add(lights);
  const isLights = (o) => o && o.isGroup && o.children.length && o.children.every((c) => c.isLight);
  const room = { add: (o) => (isLights(o) ? room : (scene.add(o), room)), remove: (o) => (isLights(o) ? room : (scene.remove(o), room)) };
  const v = VRE.viewer({ scene: room, camera: cam, pointer });
  const S = { list: [], i: 0, busy: '', err: '', opened: 0, turned: 0, view: 'corner', listed: null, hover: false, held: null, cache: {} };
  const listed = () => S.listed || (S.listed = VRE.viewer.list(LIST).then((L) => { S.list = L; }, () => { S.list = Object.keys(VRE.models).map((k) => ({ id: k, title: VRE.models[k].title, builtIn: true })); }));
  // a model just opened is kept out of sight while three.js prepares it in the background (prepare), then shown
  const ready = async () => { if (!v.on || !v.root || !prepare) return; v.root.visible = false; try { await prepare(v.root); } catch (e) {} if (v.root) v.root.visible = true; };
  const yp = (q) => { const f = new THREE.Vector3(0, 0, -1).applyQuaternion(q); return [Math.atan2(f.x, -f.z), Math.asin(Math.max(-1, Math.min(1, f.y)))]; };
  const api = {
    v, state: S, room, /* (room: the scene with its lights kept for good, for Blocks too) */
    // show model i of the list (its file fetched the first time), where the last one was
    async show(i) {
      await listed(); const L = S.list; if (S.busy || !L.length) return false; i = ((i % L.length) + L.length) % L.length; const e = L[i];
      S.busy = e.title; S.err = '';
      try { const m = e.builtIn ? VRE.models[e.id] : S.cache[e.url] || (S.cache[e.url] = await VRE.viewer.fetch(e.url)); const at = v.place; v.close(); if (!(await v.open(m, at))) throw new Error('it did not open'); await ready(); S.i = i; onSave('vrHomeModel', e.id); S.view = 'corner'; }
      catch (er) { S.err = e.title + ' could not be shown: ' + String((er && er.message) || er).slice(0, 90); }
      S.busy = ''; return true;
    },
    async open() { if (v.on) return; S.opened++; await v.open('headset'); await ready(); S.i = 0; await listed(); const k = S.list.findIndex((e) => e.id === firstModel); if (k > 0) await api.show(k); },
    close() { v.close(); S.held = null; S.hover = false; },
    app() {
      const p = v.part(), n = v.model ? v.model.parts.length : 0, d = v.on ? v.size() : null, r = (q) => (q >= 100 ? Math.round(q) : Math.round(q * 10) / 10);
      const size = d ? r(d[0]) + ' x ' + r(d[1]) + ' x ' + r(d[2]) + ' ' + v.unit : '';
      const about = S.busy ? 'Fetching ' + S.busy + '...' : S.err ? S.err : !v.on ? 'Opening...' : p ? (v.sel + 1) + ' of ' + n + ': ' + p.name + '. ' + (p.desc || '') + (p.spec ? ' (' + p.spec + ')' : '') : (v.model.title || '') + ': ' + n + ' parts, ' + size + '. Pinch on it and turn your head to turn it.';
      return { name: '3D viewer', width: 60, cols: 3, pitchShift: -31, about, buttons: [ /* (three to a row, so the window is short: it is placed under the model's own window, its lowest button within 40 degrees down) */ /* (words, not arrows: the letter sheet has no arrows) */
        { id: 'mod:prev', label: 'Previous' }, { id: 'mod:next', label: 'Next model' },
        { id: 'mod:pull', label: v.t > 0.5 ? 'Put together' : 'Pull apart' }, { id: 'mod:part', label: v.sel < 0 ? 'Part by part' : 'Next part', selected: v.sel >= 0 },
        { id: 'mod:turn', label: v.turn ? 'Turning: on' : 'Turning: off', selected: v.turn }, { id: 'mod:view', label: 'View: ' + S.view }] };
    },
    async choose(id) {
      if (id === 'mod:prev' || id === 'mod:next') await api.show(S.i + (id === 'mod:next' ? 1 : -1));
      else if (id === 'mod:pull') v.pull(v.t > 0.5 ? 0 : 1);
      else if (id === 'mod:part') v.step(1);
      else if (id === 'mod:turn') v.turning();
      else if (id === 'mod:view') { S.view = VIEWS[(VIEWS.indexOf(S.view) + 1) % VIEWS.length]; v.view(S.view); }
    },
    // is the ring on the model? (its unseen plane)
    aim(ray, blocked) { const t = targets[0]; S.hover = !!(t && v.on && !blocked && ray.intersectObject(t.object, false).length); return S.hover; },
    // a pinch on the model takes hold of it; the head's turn while it is held turns the model (as VR Portal's pointer does)
    pinch(on, headQ) {
      const t = targets[0]; if (!t || !t.on) return;
      if (on && !S.held && S.hover) { S.held = yp(headQ); if (t.on.dragStart) t.on.dragStart(); S.turned++; }
      else if (on && S.held) { const [y, p] = yp(headQ); if (t.on.drag) t.on.drag({ dyaw: ((y - S.held[0] + Math.PI * 3) % (Math.PI * 2)) - Math.PI, dpitch: p - S.held[1] }); } /* (as VR Portal's pointer counts it: now less then) */
      else if (!on && S.held) { S.held = null; if (t.on.dragEnd) t.on.dragEnd(); }
    },
    update(now) { v.update(now); },
    // before Start: the headset opened once out of sight and drawn, so its materials and programs are made, then put away
    async warm(render) { await v.open('headset'); render(); v.close(); S.opened = 0; },
  };
  return api;
}
