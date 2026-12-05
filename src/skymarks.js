// What the sky tracker follows, drawn where it is (step 6, the Bird tracker), for the drawing thread. BirdTrack, in its
// own thread, sends each target's direction in the room and where it will be a second ahead. Each is marked with a
// ring where it is and a line to where it is going: gold once BirdTrack is sure of it, grey before. Between looks (a
// few a second) each mark is carried along its own path to the moment of the picture being drawn, so it moves
// smoothly instead of jumping at each look.
// makeSkyMarks(THREE, scene) -> { set(targets, tMs), update(nowMs), state }

const DIST = 12, D = Math.PI / 180, MAX = 3;

export function makeSkyMarks(THREE, scene) {
  const group = new THREE.Group(); scene.add(group);
  const ringGeo = new THREE.RingGeometry(0.85, 1, 48);
  const marks = [...Array(MAX)].map(() => {
    const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffd88a, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false }));
    ring.renderOrder = 35; ring.frustumCulled = false; ring.visible = false;
    const lineGeo = new THREE.BufferGeometry(); lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(6), 3));
    const line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: 0xffd88a, transparent: true, opacity: 0.8, depthTest: false, depthWrite: false }));
    line.renderOrder = 35; line.frustumCulled = false; line.visible = false;
    group.add(ring, line); return { ring, line };
  });
  let list = [], at = 0;
  const state = { shown: 0, seen: 0 };
  const a = new THREE.Vector3(), b = new THREE.Vector3(), p = new THREE.Vector3();
  return {
    group, state,
    set(targets, tMs) { list = targets || []; at = tMs; if (list.length) { state.seen++; state.first = { dir: list[0].dir, sure: list[0].sure, t: tMs }; } },
    update(nowMs) {
      const lag = Math.max(0, Math.min(0.5, (nowMs - at) / 1000)); state.shown = 0;
      marks.forEach((m, i) => {
        const k = list[i]; if (!k || !at) { m.ring.visible = m.line.visible = false; return; }
        a.fromArray(k.dir).normalize(); b.fromArray(k.ahead || k.dir).normalize();
        p.copy(a).lerp(b, lag).normalize().multiplyScalar(DIST); // (where it is now: along its path to where it will be in a second)
        const size = Math.max(3, Math.min(10, ((k.size || 0) * 68) * 1.6)) * D * DIST, sure = k.sure >= 0.5, colour = sure ? 0xffd88a : 0xb8c0cc;
        m.ring.position.copy(p); m.ring.lookAt(0, 0, 0); m.ring.scale.setScalar(size / 2 * (i === 0 ? 1 : 0.8)); m.ring.material.color.set(colour); m.ring.material.opacity = sure ? 0.95 : 0.6; m.ring.visible = true;
        const pos = m.line.geometry.attributes.position.array; p.toArray(pos, 0); b.multiplyScalar(DIST).toArray(pos, 3); m.line.geometry.attributes.position.needsUpdate = true;
        m.line.material.color.set(colour); m.line.visible = sure; state.shown++;
      });
    },
  };
}
