// The Notebook scene (step 5), for the drawing thread: VR Portal's ink world, the scene drawn the way the owner draws.
// A ruled page all round you, a horizon in pen, a sea in loose hatching, outlined clouds, a rock with an arch, a sun half
// set, a headland and the rocket behind you; a sailing boat that drifts and bobs, and gulls that glide and flap.
//
// The drawing itself is VR Portal's own code, unchanged: src/vrportal/29-notebook.js (the pen that goes over each line
// twice and wobbles) and src/vrportal/30-inkworld.js (the scene, the boat and the gulls), copied from VR Portal at its
// 2.72.0 (commit 6f6f381). They are run here as they are, with a drawing surface that works in a background thread in
// place of the page's (OffscreenCanvas). Only the paper is new: VR Portal draws it with a WebGL shader, which WebGPU
// cannot run, so its arithmetic is rewritten below in three.js's shading language (TSL), number for number.
// loadInkWorld(THREE) -> { material, attach(sphere, on), update(opacity, ms) }

const H0 = -0.70, H1 = 0.84; // (the band of ink, as heights on a drum of radius 1: as in 30-inkworld.js)

export async function loadInkWorld(THREE) {
  const VRE = {}, document = { createElement: () => new OffscreenCanvas(1, 1) }; /* (all the code asks of the page) */
  for (const f of ['29-notebook.js', '30-inkworld.js']) {
    const src = await (await fetch(new URL('./vrportal/' + f, import.meta.url))).text();
    new Function('VRE', 'THREE', 'document', src)(VRE, THREE, document);
  }
  const ink = VRE.inkWorld, old = ink.make(), tex = old.uniforms.uInk.value; old.dispose(); /* (its WebGL material is made only to get the picture of ink it carries) */
  // the paper, the faint blue rules and the ink, worked out for each point as VR Portal's shader does. Its numbers are
  // screen colours, mixed as screen colours, and turned into linear light at the end for three.js to turn back.
  const { Fn, If, positionLocal, uniform, vec2, vec3, float, smoothstep, mix, max, abs, fract, length, atan, texture, sRGBTransferEOTF } = THREE.TSL;
  const opacity = uniform(1), m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, transparent: true, depthTest: false, depthWrite: false });
  const rev = (a, b, x) => float(1).sub(smoothstep(b, a, x)); // (GLSL's smoothstep with its edges the other way round; WGSL's does not allow it)
  m.colorNode = Fn(() => {
    const d = positionLocal.normalize(), h = d.y.div(max(length(vec2(d.x, d.z)), 0.05)).toVar(), u = atan(d.x, d.z.negate()).div(6.2831853).add(0.5);
    const col = vec3(0.955, 0.94, 0.90).toVar();
    const g = abs(fract(h.div(0.065).add(0.5)).sub(0.5)).mul(0.065);
    const rule = rev(0.0035, 0.0012, g).mul(0.32).mul(rev(2.2, 0.5, abs(h)));
    col.assign(mix(col, vec3(0.50, 0.64, 0.80), rule));
    const v = h.sub(H0).div(H1 - H0).toVar();
    If(v.greaterThan(0).and(v.lessThan(1)), () => { const k = texture(tex, vec2(u, v)); col.assign(mix(col, k.rgb, k.a.mul(smoothstep(0.0, 0.16, v)))); });
    col.mulAssign(rev(3.0, 0.3, abs(h)).mul(0.10).add(0.90));
    return sRGBTransferEOTF(col);
  })();
  m.opacityNode = opacity; m.userData = { name: 'notebook', opacity, ink: true };
  const fake = { uniforms: { uOpacity: { value: 1 } }, opacity: 1 }; /* (what VR Portal's update reads its fade from) */
  let painted = false;
  return {
    material: m, tex,
    // the boat and the gulls, carried by the scene's sphere: shown with it, hidden otherwise
    attach(sphere, on) {
      ink.attach(sphere, on);
      const A = ink.actors;
      if (A && !painted) { painted = true; A.frames.concat([A.boat.material.map]).forEach((t) => { t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; }); } /* (painted colours, shown as painted, as in VR Portal) */
    },
    // each picture while in view: the fade, and the boat and gulls moved by the clock
    update(o, ms) { opacity.value = o; fake.opacity = o; ink.update(fake, ms); },
    get actors() { return ink.actors; },
  };
}
