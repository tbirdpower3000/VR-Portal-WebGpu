// Room measure, for the drawing thread: aim at the foot of a corner (where the wall meets the floor) and pinch, and a mark
// stands there, as a gold post; from your eye height and how far down you look, how far away it is. The window says the
// corners' distances, the walls' lengths between them, and the floor inside the marks. Eye lower / Eye higher set your
// eye height above the floor (every mark moves out or in along its own direction: the angles were what was measured).
// It is VR Portal's own Room measure (written in its home page, not in a part of its engine, so its working is brought
// here as it is), kept under its own saved name (vrRoom), so the marks made in one are there in the other.
// Beside the window, VR Portal's plan seen from above: you at the middle, straight ahead upwards, the marks joined in gold.
// makeRoom(THREE, scene, cam, saved, onSave) -> { app(), choose(id), open(), close(), on, mark(), place(win), stats(), state }

export function makeRoom(THREE, scene, cam, saved, onSave) {
  const R = { h: saved && isFinite(saved.h) ? +saved.h : 1.2, pts: Array.isArray(saved && saved.pts) ? saved.pts.filter((q) => q && isFinite(q.d) && isFinite(q.yaw)).slice(0, 12) : [], on: false, marks: 0, said: '' };
  const posts = new THREE.Group(); posts.visible = false; scene.add(posts);
  const mat = new THREE.MeshBasicMaterial({ color: 0xffd88a, depthTest: false, transparent: true, opacity: 0.9 });
  const lineG = new THREE.CylinderGeometry(0.012, 0.012, 2.4, 6), footG = new THREE.SphereGeometry(0.05, 10, 8);
  // the plan from above, drawn as VR Portal draws it in its window: a square, you at the middle, the marks joined
  const pc = new OffscreenCanvas(256, 256), px = pc.getContext('2d'), ptex = new THREE.CanvasTexture(pc); ptex.colorSpace = THREE.SRGBColorSpace;
  const plan = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: ptex, transparent: true, depthTest: false, depthWrite: false })); plan.visible = false; plan.renderOrder = 15; scene.add(plan);
  const drawPlan = () => {
    const P = R.pts, c = 128, far = Math.max(1.5, ...P.map((q) => q.d)), k = 104 / far;
    px.clearRect(0, 0, 256, 256); px.fillStyle = '#141a24'; px.fillRect(0, 0, 256, 256);
    px.strokeStyle = 'rgba(233,238,245,0.35)'; px.lineWidth = 2; px.strokeRect(8, 8, 240, 240);
    px.fillStyle = '#7fc8ff'; px.beginPath(); px.arc(c, c, 6, 0, 7); px.fill();
    if (P.length) { px.strokeStyle = '#ffd88a'; px.lineWidth = 3; px.beginPath(); P.forEach((q, i) => { const x = c + q.x * k, y = c + q.z * k; if (i) px.lineTo(x, y); else px.moveTo(x, y); }); if (P.length > 2) px.closePath(); px.stroke();
      px.fillStyle = '#ffd88a'; P.forEach((q) => { px.beginPath(); px.arc(c + q.x * k, c + q.z * k, 5, 0, 7); px.fill(); }); }
    ptex.needsUpdate = true;
  };
  const sync = () => {
    while (posts.children.length > R.pts.length) posts.remove(posts.children[posts.children.length - 1]);
    while (posts.children.length < R.pts.length) { const g = new THREE.Group(), line = new THREE.Mesh(lineG, mat), foot = new THREE.Mesh(footG, mat); line.position.y = 1.2; g.add(line); g.add(foot); g.renderOrder = 20; line.renderOrder = foot.renderOrder = 20; posts.add(g); }
    R.pts.forEach((q, i) => { posts.children[i].position.set(q.x, -R.h, q.z); posts.children[i].updateMatrixWorld(true); });
    drawPlan(); onSave({ h: R.h, pts: R.pts });
  };
  const span = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const walls = () => R.pts.slice(1).map((pt, i) => +span(R.pts[i], pt).toFixed(2));
  const area = () => { const P = R.pts; if (P.length < 3) return 0; let s = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; s += a.x * b.z - b.x * a.z; } return +Math.abs(s / 2).toFixed(2); };
  const rescale = (was) => { R.pts.forEach((q) => { const d = (q.d * R.h) / was; q.d = +d.toFixed(3); q.x = +(Math.sin(q.yaw) * d).toFixed(3); q.z = +(-Math.cos(q.yaw) * d).toFixed(3); }); sync(); };
  const f = new THREE.Vector3();
  const api = {
    state: R,
    get on() { return R.on; },
    setEye(h) { if (h > 0.5 && Math.abs(h - R.h) > 0.005) { const was = R.h; R.h = +h.toFixed(3); rescale(was); } }, /* (a headset knows how high it is above the floor) */
    // the plan beside the window (win: the windows' current(): where it stands, how it faces, its size)
    place(win) { if (!win) return; const s = win.h * 0.8; plan.scale.set(s, s, 1); plan.quaternion.copy(win.quat); plan.position.copy(win.pos).add(new THREE.Vector3(win.w / 2 + 0.03 + s / 2, 0, 0).applyQuaternion(win.quat)); plan.updateMatrixWorld(true); },
    open() { R.on = true; posts.visible = true; plan.visible = true; R.said = 'Aim at the foot of a corner and pinch.'; sync(); },
    close() { R.on = false; posts.visible = false; plan.visible = false; },
    // the ring is where it is: if that is below level, a mark is made there on the floor
    mark() {
      cam.updateMatrixWorld(); cam.getWorldDirection(f);
      const down = -Math.asin(Math.max(-1, Math.min(1, f.y))); let yaw = Math.atan2(f.x, -f.z);
      if (down < (4 * Math.PI) / 180) { R.said = 'Aim lower, at where the wall meets the floor.'; return false; }
      if (R.pts.length >= 12) { R.said = 'Twelve marks is the most.'; return false; }
      // (from where the line starts: on a phone the middle of the home; on a headset, the controller's or hand's own place)
      const o = cam.position, t = (R.h + o.y) / Math.sin(down), px = o.x + f.x * t, pz = o.z + f.z * t, d = Math.hypot(px, pz); yaw = Math.atan2(px, -pz);
      R.pts.push({ d: +d.toFixed(3), yaw: +yaw.toFixed(4), x: +(Math.sin(yaw) * d).toFixed(3), z: +(-Math.cos(yaw) * d).toFixed(3) });
      R.marks++; R.said = 'Corner ' + R.pts.length + ': ' + d.toFixed(2) + ' m away.'; sync(); return true;
    },
    app() {
      const P = R.pts, NL = String.fromCharCode(10), L = ['Eye height ' + R.h.toFixed(2) + ' m. ' + R.said];
      if (P.length) L.push('Corners: ' + P.map((q) => q.d.toFixed(1)).join(', ') + ' m away');
      if (P.length > 1) L.push('Walls: ' + walls().map((v) => v.toFixed(1)).join(', ') + ' m');
      if (P.length > 2) L.push('Floor inside the marks: ' + area().toFixed(1) + ' square m');
      return { name: 'Room measure', width: 44, pitchShift: 14, about: L.join(NL), /* (a little above the line of sight: the floor below stays clear to aim at) */
        buttons: [{ id: 'room:lower', label: 'Eye lower' }, { id: 'room:higher', label: 'Eye higher' }, { id: 'room:undo', label: 'Undo' }, { id: 'room:clear', label: 'Clear' }] };
    },
    choose(id) {
      const was = R.h;
      if (id === 'room:lower') { R.h = Math.max(0.6, +(R.h - 0.05).toFixed(2)); rescale(was); }
      else if (id === 'room:higher') { R.h = Math.min(2.2, +(R.h + 0.05).toFixed(2)); rescale(was); }
      else if (id === 'room:undo') { R.pts.pop(); sync(); }
      else if (id === 'room:clear') { R.pts.length = 0; sync(); }
    },
    stats() { return { marks: R.marks, corners: R.pts.length, h: R.h, area: area(), on: R.on }; },
  };
  return api;
}
