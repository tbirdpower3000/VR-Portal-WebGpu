// Sharp letters (step 3), for the drawing thread. Words drawn into a picture go soft when the picture is enlarged and
// shimmer when it is shrunk; words drawn from a distance field stay sharp at any size and distance. So:
//   1. each letter is drawn once, large, into a sheet (the browser's own letter drawing, in VR Portal's typeface, Inter);
//   2. the Rust part turns the sheet into a distance field (how far each pixel is from a letter's edge);
//   3. a line of words is a row of small flat squares, one per letter, each showing its letter's part of the sheet;
//      the graphics chip cuts each at the edge, with a soft rim exactly one screen pixel wide, whatever the size.
// makeFont(THREE, core) -> font      textMesh(THREE, font, words, { em, color, maxWidth, align, weight }) -> a mesh
// A mesh's size: mesh.userData.width and .height, in metres; its origin is the top left of its first line, or its
// middle when align is 'center'.

const INTER = 'https://tbirdpower3000.github.io/VR-Portal/fonts/'; // (VR Portal's own copy of Inter, SIL Open Font Licence)
const CHARS = (() => { let s = ''; for (let c = 32; c < 127; c++) s += String.fromCharCode(c); return s + '’‘“”…°·–—×'; })();
const PX = 56, SPREAD = 8; // (each letter drawn 56 pixels to the em; the field reaches 8 pixels each side of the edge)

async function loadFace() {
  try {
    const fonts = self.fonts || (self.document && self.document.fonts); /* (a headset's view runs on the page) */
    if (typeof FontFace === 'undefined' || !fonts) return 'the phone\'s own (no font loading in this thread)';
    const faces = [500, 600].map((w) => new FontFace('Inter', 'url(' + INTER + 'inter-latin-' + w + '.woff2) format("woff2")', { weight: String(w) }));
    for (const f of await Promise.all(faces.map((f) => f.load()))) fonts.add(f);
    return 'Inter';
  } catch (e) { return 'the phone\'s own (Inter did not load)'; }
}

export async function makeFont(THREE, core, weight = 600) {
  const t0 = performance.now(), face = await loadFace(), stack = '"Inter", system-ui, -apple-system, "Segoe UI", sans-serif';
  const probe = new OffscreenCanvas(8, 8).getContext('2d'); probe.font = weight + ' ' + PX + 'px ' + stack;
  // where each letter goes on the sheet: rows, 1024 pixels across
  const W = 1024, cells = []; let x = 0, y = 0, rowH = 0;
  for (const ch of CHARS) {
    const m = probe.measureText(ch), l = Math.ceil(m.actualBoundingBoxLeft || 0), r = Math.ceil(m.actualBoundingBoxRight || m.width), a = Math.ceil(m.actualBoundingBoxAscent || PX * 0.75), d = Math.ceil(m.actualBoundingBoxDescent || 0);
    const w = Math.max(1, l + r) + 2 * SPREAD, h = Math.max(1, a + d) + 2 * SPREAD;
    if (x + w > W) { x = 0; y += rowH; rowH = 0; }
    cells.push({ ch, x, y, w, h, l, a, adv: m.width }); x += w; rowH = Math.max(rowH, h);
  }
  const H = 1 << Math.ceil(Math.log2(y + rowH)); // (a power of two tall)
  const c = new OffscreenCanvas(W, H), g = c.getContext('2d');
  g.fillStyle = '#fff'; g.font = probe.font; g.textBaseline = 'alphabetic';
  for (const k of cells) if (k.ch !== ' ') g.fillText(k.ch, k.x + SPREAD + k.l, k.y + SPREAD + k.a);
  const px = g.getImageData(0, 0, W, H).data, drawMs = performance.now() - t0;
  // the distance field, by the Rust part (or, without it, the sheet as it is: soft but readable)
  const t1 = performance.now(); let field;
  if (core && core.sdf_alloc) {
    const ip = core.sdf_alloc(W, H), inp = new Uint8Array(core.memory.buffer, ip, W * H);
    for (let i = 0; i < W * H; i++) inp[i] = px[i * 4 + 3];
    const op = core.sdf_make(W, H, SPREAD); field = new Uint8Array(core.memory.buffer, op, W * H).slice();
  } else { field = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) field[i] = px[i * 4 + 3]; }
  const sdfMs = performance.now() - t1;
  const tex = new THREE.DataTexture(field, W, H, THREE.RedFormat, THREE.UnsignedByteType);
  tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
  const glyphs = new Map();
  for (const k of cells) glyphs.set(k.ch, { u0: k.x / W, v0: k.y / H, u1: (k.x + k.w) / W, v1: (k.y + k.h) / H, w: k.w / PX, h: k.h / PX, ox: -(k.l + SPREAD) / PX, oy: (k.a + SPREAD) / PX, adv: k.adv / PX });
  const asc = probe.measureText('H').actualBoundingBoxAscent / PX || 0.73;
  return { THREE, tex, glyphs, face, sdf: !!(core && core.sdf_alloc), size: [W, H], drawMs, sdfMs, ms: performance.now() - t0, capHeight: asc, materials: new Map() };
}

// one material for each colour, shared by every line in it
export function material(font, color) {
  const key = String(color); if (font.materials.has(key)) return font.materials.get(key);
  const THREE = font.THREE, { texture, uv, smoothstep, fwidth, float, max, color: col } = THREE.TSL;
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  const d = texture(font.tex, uv()).r, w = max(fwidth(d).mul(0.7), float(0.004)); // (half the rim: one screen pixel's change in the field)
  m.colorNode = col(new THREE.Color(color)); m.opacityNode = smoothstep(float(0.5).sub(w), float(0.5).add(w), d);
  font.materials.set(key, m); return m;
}

// words to lines no wider than maxWidth (in ems)
function wrap(font, words, maxWidth) {
  const width = (s) => { let w = 0; for (const ch of s) w += (font.glyphs.get(ch) || font.glyphs.get('?')).adv; return w; };
  const lines = [];
  for (const para of String(words).split('\n')) {
    let line = '';
    for (const word of para.split(' ')) { const tryL = line ? line + ' ' + word : word; if (maxWidth && width(tryL) > maxWidth && line) { lines.push(line); line = word; } else line = tryL; }
    lines.push(line);
  }
  return lines.map((s) => ({ s, w: width(s) }));
}

export function textMesh(THREE, font, words, o = {}) {
  const em = o.em || 0.05, lineH = o.lineHeight || 1.3, lines = wrap(font, words, o.maxWidth ? o.maxWidth / em : 0);
  const pos = [], uvs = [], idx = []; let n = 0;
  const widest = Math.max(0, ...lines.map((l) => l.w));
  lines.forEach((l, row) => {
    let x = o.align === 'center' ? -l.w / 2 : 0; const base = -(font.capHeight + row * lineH); // (in ems; y up)
    for (const ch of l.s) {
      const gph = font.glyphs.get(ch) || font.glyphs.get('?');
      if (ch !== ' ') {
        const x0 = x + gph.ox, x1 = x0 + gph.w, y1 = base + gph.oy, y0 = y1 - gph.h;
        pos.push(x0 * em, y0 * em, 0, x1 * em, y0 * em, 0, x1 * em, y1 * em, 0, x0 * em, y1 * em, 0);
        uvs.push(gph.u0, gph.v1, gph.u1, gph.v1, gph.u1, gph.v0, gph.u0, gph.v0); // (the sheet's first row is v = 0)
        idx.push(n, n + 1, n + 2, n, n + 2, n + 3); n += 4;
      }
      x += gph.adv;
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); geo.setIndex(idx);
  const nrm = new Float32Array(pos.length); for (let i = 2; i < nrm.length; i += 3) nrm[i] = 1; geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); /* (facing you: three.js asks for it once there are lights in the room, as the 3D viewer's are) */
  const mesh = new THREE.Mesh(geo, material(font, o.color || '#e9eef5'));
  const height = (font.capHeight + (lines.length - 1) * lineH) * em;
  if (o.align === 'center') geo.translate(0, height / 2, 0);
  mesh.userData = { width: widest * em, height, lines: lines.length };
  return mesh;
}
