// The tiles (step 5, the styles), for the drawing thread. Each tile's picture is drawn by VR Portal's own code (VRE.card,
// from its 06-home.js) in the style in use: Glass, Paper, Neon, Colour, Plain, Studio, Water or Notebook, VR Portal's
// eight. The tile aimed at wears VR Portal's outline. Sizes are VR Portal's too: each tile 15 degrees wide and 10.5 tall
// on a curve 1.5 m round you, 16.2 degrees from one to the next and 11.6 from row to row.
// makeTiles(THREE, VRE, scene, apps) -> { group, draw(i), restyle(), step(), aim(ray) -> index or -1, outline }
// A change of style redraws one tile a picture (step), so it never holds up the view.

const D = Math.PI / 180, R = 1.5, PER_ROW = 7, STEP = 16.2 * D, ROW = 11.6 * D;
const sizeAt = (deg) => 2 * R * Math.tan((deg * D) / 2);

export function makeTiles(THREE, VRE, scene, apps) {
  const TW = sizeAt(15), TH = sizeAt(10.5), geo = new THREE.PlaneGeometry(TW, TH), group = new THREE.Group(); scene.add(group);
  const rows = Math.ceil(apps.length / PER_ROW);
  apps.forEach((app, i) => {
    const row = Math.floor(i / PER_ROW), col = i % PER_ROW, yaw = (col - (PER_ROW - 1) / 2) * STEP, pitch = ((rows - 1) / 2 - row) * ROW;
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ transparent: true, color: 0x444444 }));
    m.position.set(Math.sin(yaw) * Math.cos(pitch) * R, Math.sin(pitch) * R, -Math.cos(yaw) * Math.cos(pitch) * R); m.lookAt(0, 0, 0); /* (the first of a row on the left) */
    m.userData = { name: app.name, i, app, yaw, pitch }; group.add(m); /* (yaw, pitch: its place in the rows) */
  });
  // a picture from VR Portal's drawing code: its colours are as painted (VR Portal shows them so), with smaller copies for a slant
  const picture = (c) => { const t = c.isTexture ? c : new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const outline = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false })); outline.renderOrder = 1; outline.visible = false; scene.add(outline);
  const state = { drawn: 0, queue: [], ms: 0 };
  const api = {
    group, outline, state, size: { TW, TH }, R, STEP, ROW,
    // a tile put at a place (yaw, pitch, in radians) and size (1 as in the rows), for another layout; home(i): back to its row
    put(i, yaw, pitch, s) { const m = group.children[i]; m.position.set(Math.sin(yaw) * Math.cos(pitch) * R, Math.sin(pitch) * R, -Math.cos(yaw) * Math.cos(pitch) * R); m.lookAt(0, 0, 0); m.scale.setScalar(s || 1); m.visible = true; m.updateMatrixWorld(true); },
    home(i) { const m = group.children[i]; api.put(i, m.userData.yaw, m.userData.pitch, 1); },
    lift: 0, lifted: null, /* (Depth, in Settings: the tile aimed at lifted this many metres towards you, as VR Portal's home's setLift) */
    extra: null, /* (another thing to aim at as a tile: { mesh, i } (the Wall's Continue tile, which is tile i shown again)) */
    draw(i) { const m = group.children[i], t0 = performance.now(), tex = picture(VRE.card(m.userData.app)); const first = !m.material.map; if (m.material.map) m.material.map.dispose(); m.material.map = tex; if (first) { m.material.color.set(0xffffff); m.material.needsUpdate = true; } /* (only the first picture changes the material's program; marking it changed each time cost 80 ms on the first change of style) */ state.drawn++; const took = performance.now() - t0; state.ms += took; state.worst = Math.max(state.worst || 0, took); },
    drawAll() { group.children.forEach((m, i) => api.draw(i)); api.restyleOutline(); },
    // Before Start: one tile drawn in every style, out of sight, and the style in use put back (not saved). The browser
    // draws these pictures with its own graphics code, which prepares each kind of effect (a glow, a blurred shadow, a
    // gradient) the first time it is used, and the screen waits meanwhile: the first change of style held the view
    // 80 ms (desktop, 5 Dec 2026). Reading one pixel back makes the browser finish each picture there and then.
    warmStyles() { const was = VRE.styleName, apps = group.children.map((m) => m.userData.app);
      for (const n of VRE.styleNames) { VRE.styleName = n; VRE.style = VRE.styles[n]; if (VRE.type && VRE.type.useHand) VRE.type.useHand(!!VRE.style.hand);
        for (const app of apps.slice(0, 4)) { const t = VRE.card(app); t.image.getContext('2d').getImageData(0, 0, 1, 1); t.dispose(); }
        VRE.outlineReset(); const o = VRE.outlineTex(); o.image.getContext('2d').getImageData(0, 0, 1, 1); o.dispose(); }
      VRE.styleName = was; VRE.style = VRE.styles[was]; if (VRE.type && VRE.type.useHand) VRE.type.useHand(!!VRE.style.hand); VRE.outlineReset(); },
    restyleOutline() { VRE.outlineReset(); const first = !outline.material.map; if (outline.material.map) outline.material.map.dispose(); outline.material.map = picture(VRE.outlineTex()); if (first) outline.material.needsUpdate = true; },
    // a new style: the outline at once, the tiles one a picture
    restyle() { const t0 = performance.now(); api.restyleOutline(); state.outlineMs = Math.max(state.outlineMs || 0, performance.now() - t0); state.queue = group.children.map((m, i) => i); },
    step() { if (state.queue.length) api.draw(state.queue.shift()); },
    // which tile the ring is on (the ray from the eyes), or -1; the outline follows it
    aim(ray, blocked) {
      let best = -1;
      let on = null; if (!blocked) { const list = api.extra && api.extra.mesh.visible ? group.children.concat([api.extra.mesh]) : group.children, hit = ray.intersectObjects(list, false)[0]; if (hit) { best = hit.object.userData.i; on = hit.object; } }
      if (api.lifted && api.lifted !== (on || group.children[best])) { api.lifted.position.setLength(R); api.lifted = null; } /* (Depth: the tile aimed at stands nearer; the last one goes back) */
      if (best >= 0 && api.lift > 0 && !api.lifted) { api.lifted = on || group.children[best]; api.lifted.position.setLength(R - api.lift); }
      if (best >= 0) { const m = on || group.children[best]; outline.position.copy(m.position).multiplyScalar(0.995); outline.quaternion.copy(m.quaternion); outline.scale.copy(m.scale); outline.visible = true; } else outline.visible = false;
      return best;
    },
  };
  return api;
}
