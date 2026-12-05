// The Water style's moving water (step 5), for the drawing thread: VR Portal's 28-water.js, its two WebGL shaders
// rewritten in three.js's shading language (TSL) number for number, and its motion as it is.
//   - In each tile's vial (drawn still in the tile's picture by VR Portal's own drawVial), water in the app's colour,
//     deeper and darker towards the bottom, light playing through it, a bright meniscus, small waves that never stop,
//     a glint and a rim. Turn the head and the water lags and sloshes back (a damped spring, about a second and a half);
//     look up or down and it bobs; rest the ring on a tile and its water rises a little and rings out in ripples.
//   - Open a tile and its vial splashes, and a sheet of its water bursts out over the space the window opens into, then
//     drains away downwards to show it: about nine tenths of a second. It is no target for the ring.
// One material serves all 21 vials: each tile's colour, ripple, level and phase are its own, read per tile
// (onObjectUpdate), so nothing is made anew while the view runs.
// makeWater(THREE, VRE, tilesApi, scene) -> { update(nowMs, headQuat, aimedIndex), burst(index, winBox), meshes, flood }

export function makeWater(THREE, VRE, tiles, scene) {
  const T = THREE.TSL, { Fn, uniform, uv, vec2, vec3, float, sin, abs, max, min, length, clamp, mix, smoothstep, select, atan, sRGBTransferEOTF } = T;
  const rev = (a, b, x) => float(1).sub(smoothstep(b, a, x)); // (GLSL's smoothstep with its edges the other way round)
  const box = (p, b, r) => { const q = abs(p).sub(b).add(r); return length(max(q, float(0))).add(min(max(q.x, q.y), float(0))).sub(r); };
  const time = uniform(0), tilt = uniform(0), bob = uniform(0);
  // each vial's own values, read from its mesh as it is drawn
  const own = (k, v) => uniform(v).onObjectUpdate(({ object }) => object.userData[k]);
  const col = uniform(new THREE.Vector3(1, 1, 1)).onObjectUpdate(({ object }) => object.userData.col);
  const rip = own('rip', 0), level = own('lvl', 0.58), phase = own('phase', 0);
  const vial = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  const parts = Fn(() => {
    const p = uv().sub(0.5).toVar(), d = box(p, vec2(0.40, 0.40), 0.12).toVar(), t = time.add(phase);
    const ring = rip.mul(0.022).mul(sin(length(p.sub(vec2(0.0, 0.1))).mul(38.0).sub(t.mul(9.0))));
    const surf = level.sub(0.5).add(bob).add(tilt.mul(p.x)).add(sin(p.x.mul(17.0).add(t.mul(2.1))).mul(0.010)).add(sin(p.x.mul(29.0).sub(t.mul(3.3))).mul(0.006)).add(ring);
    const below = surf.sub(p.y).toVar(), inW = smoothstep(-0.008, 0.008, below), depth = clamp(below.div(0.75), 0.0, 1.0);
    const top = mix(col, vec3(1.0), 0.38), deep = col.mul(0.62), c3 = mix(top, deep, depth).toVar();
    const c = sin(p.x.mul(23.0).add(t.mul(1.3)).add(sin(p.y.mul(11.0).add(t)))).mul(sin(p.y.mul(19.0).sub(t.mul(1.7)).add(p.x.mul(7.0))));
    c3.addAssign(smoothstep(0.55, 1.0, c).mul(0.10).mul(float(1).sub(depth)));
    const a = inW.mul(0.74).toVar(), men = rev(0.018, 0.0, abs(below));
    c3.assign(mix(c3, vec3(1.0), men.mul(0.75))); a.assign(max(a, men.mul(0.85)));
    const glint = rev(0.035, 0.0, abs(p.x.add(0.26).add(p.y.mul(0.18)))).mul(smoothstep(-0.3, 0.3, p.y)), rim = smoothstep(-0.025, 0.0, d);
    c3.assign(mix(c3, vec3(1.0), glint.mul(0.55).add(rim.mul(0.35)))); a.assign(max(a, glint.mul(0.45).add(rim.mul(0.5))));
    a.assign(select(d.greaterThan(0), float(0), a)); // (outside the vial: nothing, where VR Portal's shader discards)
    return T.vec4(c3, a);
  })();
  vial.colorNode = sRGBTransferEOTF(parts.xyz); vial.opacityNode = parts.w; // (VR Portal's numbers are screen colours)
  // the burst: one sheet, reused, over the space the window opens into
  const fTime = uniform(0), fill = uniform(0), drain = uniform(0), asp = uniform(1.5), org = uniform(new THREE.Vector2(0, 0.08)), fCol = uniform(new THREE.Vector3(1, 1, 1));
  const floodMat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthTest: false, depthWrite: false });
  const fparts = Fn(() => {
    const p = uv().sub(0.5).mul(vec2(asp, 1.0)).toVar(), sheet = box(p, vec2(asp.mul(0.5).sub(0.01), 0.49), 0.08);
    const q = p.sub(org), r = length(q), ang = atan(q.y, q.x);
    const edge = fill.mul(asp.add(0.6)).mul(sin(ang.mul(7.0).add(fTime.mul(6.0))).mul(0.07).add(sin(ang.mul(13.0).sub(fTime.mul(9.0))).mul(0.05)).add(1.0)).toVar();
    const inside = rev(edge, edge.sub(0.035), r);
    const lvl = float(0.52).sub(drain.mul(1.15)).add(sin(p.x.mul(9.0).add(fTime.mul(5.0))).mul(0.025)).add(sin(p.x.mul(23.0).sub(fTime.mul(7.0))).mul(0.012)).toVar();
    const below = rev(lvl.add(0.008), lvl.sub(0.008), p.y), depth = clamp(lvl.sub(p.y), 0.0, 1.0);
    const c3 = mix(mix(fCol, vec3(1.0), 0.35), fCol.mul(0.6), depth).toVar();
    const c = sin(p.x.mul(14.0).add(fTime.mul(1.7)).add(sin(p.y.mul(8.0).add(fTime)))).mul(sin(p.y.mul(12.0).sub(fTime.mul(2.1)).add(p.x.mul(5.0))));
    c3.addAssign(smoothstep(0.55, 1.0, c).mul(0.09));
    const foam = rev(0.03, 0.0, abs(r.sub(edge).add(0.015))).mul(float(1).sub(T.step(0.999, fill))).add(rev(0.02, 0.0, abs(p.y.sub(lvl))).mul(T.step(0.001, drain)));
    c3.assign(mix(c3, vec3(1.0), foam.mul(0.7)));
    const a = inside.mul(below).mul(0.82).add(foam.mul(inside).mul(below).mul(0.15));
    return T.vec4(c3, select(sheet.greaterThan(0), float(0), a));
  })();
  floodMat.colorNode = sRGBTransferEOTF(fparts.xyz); floodMat.opacityNode = fparts.w;
  const flood = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), floodMat); flood.renderOrder = 60; flood.visible = false; flood.frustumCulled = false; scene.add(flood);

  // the vials: one flat square on each tile, over its badge
  const B = VRE.styles.water.tile.badge, S = B.size || 156, { TW, TH } = tiles.size;
  const geo = new THREE.PlaneGeometry((S / 600) * TW, (S / 420) * TH), srgb = new THREE.Color();
  const meshes = tiles.group.children.map((tile, i) => {
    const m = new THREE.Mesh(geo, vial); m.renderOrder = 2; m.position.set(0, ((210 - 108) / 420) * TH, 0.001); m.visible = false;
    srgb.setStyle(VRE.tone(tile.userData.app.color, 0.78, 0.55).replace(/hsla\((.*),[^,]*\)$/, 'hsl($1)')).convertLinearToSRGB(); /* (the app's hue, made clear and bright; as a screen colour) */
    m.userData = { col: new THREE.Vector3(srgb.r, srgb.g, srgb.b), rip: 0, lvl: 0.58, phase: i * 1.7 }; tile.add(m); return m;
  });
  const W = { on: false, tilt: 0, tv: 0, bob: 0, bv: 0, yaw: null, pitch: null, t0: 0, last: 0, bursts: 0, F: null };
  const dir = new THREE.Vector3(), ease = (t) => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
  const api = {
    meshes, flood, state: W,
    // each picture: the water's motion (only in the Water style, and the burst whenever one is running)
    update(now, headQ, aimed) {
      if (W.F) { const t = (now - W.F.t0) / 1000; fTime.value = t; fill.value = ease(t / 0.32); drain.value = ease((t - 0.38) / 0.5); if (t > 0.92) { flood.visible = false; W.F = null; } }
      const want = VRE.styleName === 'water';
      if (want !== W.on) { W.on = want; meshes.forEach((m) => { m.visible = want; }); W.yaw = null; }
      if (!want) return;
      const dt = Math.min(0.05, W.last ? (now - W.last) / 1000 : 0.016); W.last = now;
      dir.set(0, 0, -1).applyQuaternion(headQ);
      const yaw = Math.atan2(dir.x, -dir.z), pitch = Math.asin(Math.max(-1, Math.min(1, dir.y)));
      let wy = 0, wp = 0;
      if (W.yaw != null && dt > 0) { let dy = yaw - W.yaw; if (dy > Math.PI) dy -= 2 * Math.PI; if (dy < -Math.PI) dy += 2 * Math.PI; wy = dy / dt; wp = (pitch - W.pitch) / dt; }
      W.yaw = yaw; W.pitch = pitch;
      // a damped spring: the head's turn pushes the water one way, and it settles back (about a second and a half)
      W.tv += (-38 * W.tilt - 3.2 * W.tv - 2.2 * Math.max(-3, Math.min(3, wy))) * dt; W.tilt = Math.max(-0.45, Math.min(0.45, W.tilt + W.tv * dt));
      W.bv += (-30 * W.bob - 3.0 * W.bv + 0.12 * Math.max(-3, Math.min(3, wp))) * dt; W.bob = Math.max(-0.06, Math.min(0.06, W.bob + W.bv * dt));
      time.value = (now - (W.t0 || (W.t0 = now))) / 1000; tilt.value = W.tilt; bob.value = W.bob;
      meshes.forEach((m, i) => { const u = m.userData, on = i === aimed; u.rip += ((on ? 1 : 0) - u.rip) * Math.min(1, dt * (on ? 6 : 1.5)); u.lvl += ((on ? 0.66 : 0.58) - u.lvl) * Math.min(1, dt * 4); });
    },
    // a tile opened in the Water style: its vial splashes and its water bursts over the window's space (win: { pos, quat, w, h })
    burst(i, win, now) {
      if (VRE.styleName !== 'water' || !meshes[i]) return false;
      const m = meshes[i]; m.userData.rip = 2; m.userData.lvl = 0.9;
      fCol.value.copy(m.userData.col);
      if (win) { flood.position.copy(win.pos).multiplyScalar(Math.max(0.4, (win.pos.length() - 0.05) / win.pos.length())); flood.quaternion.copy(win.quat); flood.scale.set(win.w * 1.04, win.h * 1.04, 1); }
      flood.updateMatrixWorld(true); const v = flood.worldToLocal(m.getWorldPosition(new THREE.Vector3()));
      asp.value = flood.scale.x / flood.scale.y; org.value.set(Math.max(-0.9, Math.min(0.9, v.x * asp.value)), Math.max(-0.7, Math.min(0.7, v.y)));
      flood.visible = true; W.F = { t0: now }; W.bursts++; return true;
    },
  };
  return api;
}
