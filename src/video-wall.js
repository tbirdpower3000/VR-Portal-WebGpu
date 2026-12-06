// The wall of videos (Video's tile), for the drawing thread: as VR Portal's (its 12-video.js, openWall). Three shelves:
// Up next (what the choosing rule would play, best first), Watch again (what has been watched, latest first) and
// Following (videos of followed channels, newest first), six to a page. A card is the video's picture, its name and its
// maker; pick it and it plays on the screen. The pictures are YouTube's own small ones (i.ytimg.com); if one cannot be
// had, the card is a plain panel with a play mark. The rebuild's windows carry words and buttons only, so this is a
// picture of its own, drawn as VR Portal draws its wall (the same places, in the same points), standing in front of you,
// solid (a part see-through background came out far fainter than its colour), at the windows' distance.
// makeVideoWall(THREE, scene, REC, store, fontOf) -> { open(headQ), close(), on, aim(ray), pick() -> { play: id } | 'close' | null, redraw(), state }

const PW = 1200, PH = 1020, MW = 1.5, MH = (MW * PH) / PW, R = 1.25, /* (1.5 m wide at the windows' own distance, 800 of its points to the metre: its words' capitals 2.4 degrees tall, and nothing to pick more than 30 degrees to the side, 15 up or 40 down: the VR test room's rules, which VR Portal's 2 m wall of six cards did not keep) */ FIRST = 'aqz-KE-bpKQ';
const vidId = (text) => { const t = String(text || '').trim(), m = /(?:[?&]v=|youtu\.be\/|\/embed\/|\/shorts\/|\/live\/)([\w-]{11})/.exec(t); return m ? m[1] : /^[\w-]{11}$/.test(t) ? t : ''; };

export function makeVideoWall(THREE, scene, REC, store, fontOf) {
  const W = { on: false, tab: 'next', page: 0, hover: '', opened: 0, thumbs: 0, thumbsBad: 0 };
  const cv = new OffscreenCanvas(PW, PH), x = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(MW, MH), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false }));
  mesh.renderOrder = 30; mesh.visible = false; scene.add(mesh); /* (drawn after the tiles and the scene: in front of them, as Paint's sheet) */
  const thumbs = {};
  const thumb = (id) => { let t = thumbs[id];
    if (!t) { t = thumbs[id] = { bmp: null, bad: false };
      fetch('https://i.ytimg.com/vi/' + id + '/mqdefault.jpg', { mode: 'cors' }).then((r) => (r.ok ? r.blob() : Promise.reject(new Error(r.status)))).then((b) => createImageBitmap(b)).then((bmp) => { t.bmp = bmp; W.thumbs++; if (W.on) api.redraw(); }, () => { t.bad = true; W.thumbsBad++; }); }
    return t; };
  // the shelves, as VR Portal makes them
  const shelf = (tab) => {
    const now = Date.now(), T = REC.T, seen = (v) => T.seen.indexOf(v.id) >= 0, ok = T.pool.filter((v) => !v.bad);
    let list = tab === 'again' ? ok.filter(seen).sort((a, b) => String(b.last || '').localeCompare(String(a.last || '')))
      : tab === 'follow' ? ok.filter((v) => T.ch[v.ch] && T.ch[v.ch].follow).sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')))
      : REC.fresh().map((v) => [REC.score(v, now), v]).sort((a, b) => b[0] - a[0]).map((r) => r[1]);
    if (tab === 'next') { const pasted = vidId(store.get('vrHomeVideo', ''));
      if (pasted && !list.some((v) => v.id === pasted)) list = [T.pool.find((v) => v.id === pasted) || { id: pasted, title: 'The video you pasted' }].concat(list);
      if (!list.length && !ok.length) list = [{ id: FIRST, title: 'Big Buck Bunny (a free film, to try the screen)', chName: 'Blender Foundation' }]; }
    return list;
  };
  const PER = 4, pages = () => Math.max(1, Math.ceil(shelf(W.tab).length / PER));
  // the places on it, in its own points (VR Portal's, on a canvas of 1600 by 1020)
  const SPOTS = [{ id: 'tab-next', x: 24, y: 12, w: 247, h: 86, label: 'Up next' }, { id: 'tab-again', x: 289, y: 12, w: 396, h: 86, label: 'Watch again' }, { id: 'tab-follow', x: 703, y: 12, w: 302, h: 86, label: 'Following' },
    { id: 'prev', x: 471, y: 914, w: 157, h: 86, label: 'Back' }, { id: 'next', x: 646, y: 914, w: 165, h: 86, label: 'More' }, { id: 'close', x: 994, y: 914, w: 182, h: 86, label: 'Close' }] /* (each name no wider than 88% of its place, measured; 18 points, a degree, between places: the VR test room's rules) */
    .concat([0, 1, 2, 3].map((i) => ({ id: 'card' + i, x: 24 + (i % 2) * 585, y: 116 + Math.floor(i / 2) * 398, w: 567, h: 380 }))); /* (two to a row, four to a page; Back, More and Close along the foot) */
  const font = (wt, px) => (fontOf ? fontOf(wt, px) : wt + ' ' + px + 'px system-ui, sans-serif');
  const lines = (text, max, n) => { const words = String(text || '').split(/\s+/), out = []; let cur = ''; words.forEach((wd) => { const t = cur ? cur + ' ' + wd : wd; if (x.measureText(t).width > max && cur) { out.push(cur); cur = wd; } else cur = t; }); if (cur) out.push(cur); return out.slice(0, n); };
  const round = (X, Y, w, h, r) => { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r); x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath(); };
  const INK = '#e9eef5';
  // its words' size: capitals 2.4 degrees tall (the VR test room's rule is 2.3; capitals are 0.727 of the size as set):
  // at 800 of its points to the metre and 1.25 m away, 58 points
  const F = 58, fits = [];
  const api = {
    state: W,
    get on() { return W.on; },
    open(headQ) {
      const f = new THREE.Vector3(0, 0, -1).applyQuaternion(headQ), yaw = Math.atan2(f.x, -f.z), pitch = Math.max((-16 * Math.PI) / 180, Math.min((-11 * Math.PI) / 180, Math.asin(Math.max(-1, Math.min(1, f.y))) - (11 * Math.PI) / 180)); /* (its middle 11 degrees below where you look, between 16 and 11 down: its shelf names then no more than 15 up, its foot no more than 40 down: the VR test room's neck rule) */
      W.pitchDeg = (pitch * 180) / Math.PI;
      mesh.position.set(Math.sin(yaw) * Math.cos(pitch) * R, Math.sin(pitch) * R, -Math.cos(yaw) * Math.cos(pitch) * R); mesh.lookAt(0, 0, 0); mesh.updateMatrixWorld(true);
      W.on = true; W.opened++; W.hover = ''; mesh.visible = true; api.redraw();
    },
    close() { W.on = false; mesh.visible = false; W.hover = ''; },
    // which place the ring is on (the plane hit, in its own points)
    aim(ray, blocked) {
      let h = ''; if (W.on && !blocked) { const hit = ray.intersectObject(mesh, false)[0]; if (hit && hit.uv) { const px = hit.uv.x * PW, py = (1 - hit.uv.y) * PH; const s = SPOTS.find((s) => px >= s.x && px <= s.x + s.w && py >= s.y && py <= s.y + s.h); h = s ? s.id : 'wall'; } }
      if (h !== W.hover) { W.hover = h; if (W.on) api.redraw(); } return !!h;
    },
    pick() {
      const h = W.hover; if (!h || h === 'wall') return null;
      if (h === 'close') return 'close';
      if (h.startsWith('tab-')) { W.tab = h.slice(4); W.page = 0; api.redraw(); return null; }
      if (h === 'prev') { W.page = (W.page - 1 + pages()) % pages(); api.redraw(); return null; }
      if (h === 'next') { W.page = (W.page + 1) % pages(); api.redraw(); return null; }
      const v = shelf(W.tab)[W.page * PER + +h.slice(4)]; return v ? { play: v.id } : null;
    },
    redraw() {
      fits.length = 0; x.clearRect(0, 0, PW, PH); round(0, 0, PW, PH, 36); x.fillStyle = '#0e1420'; x.fill(); x.lineWidth = 4; x.strokeStyle = 'rgba(233,238,245,0.35)'; x.stroke();
      const list = shelf(W.tab), n = list.length;
      SPOTS.forEach((s) => {
        const hot = W.hover === s.id;
        if (!s.id.startsWith('card')) { round(s.x, s.y, s.w, s.h, 20); x.fillStyle = hot ? 'rgba(255,216,138,0.32)' : 'rgba(233,238,245,0.12)'; x.fill();
          x.fillStyle = INK; x.font = font(600, F); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(s.label, s.x + s.w / 2, s.y + s.h / 2 + 2); fits.push([s.label, +(x.measureText(s.label).width / s.w).toFixed(2)]);
          if (s.id === 'tab-' + W.tab) { x.fillStyle = 'rgba(255,216,138,0.9)'; x.fillRect(s.x + 18, s.y + s.h - 9, s.w - 36, 6); }
          return; }
        const v = list[W.page * PER + +s.id.slice(4)]; if (!v) return;
        const t = thumb(v.id), pw = 420, ph = Math.round((pw * 9) / 16), px = s.x + (s.w - pw) / 2, py = s.y + 4; /* (a picture a little smaller than VR Portal's, so two lines of larger words fit under it) */
        if (hot) { round(s.x - 4, s.y - 4, s.w + 8, s.h + 8, 18); x.fillStyle = 'rgba(255,216,138,0.28)'; x.fill(); }
        if (t.bmp) x.drawImage(t.bmp, px, py, pw, ph);
        else { x.fillStyle = 'rgba(127,200,255,0.16)'; x.fillRect(px, py, pw, ph); x.fillStyle = INK; x.beginPath(); x.moveTo(px + pw / 2 - 30, py + ph / 2 - 40); x.lineTo(px + pw / 2 + 44, py + ph / 2); x.lineTo(px + pw / 2 - 30, py + ph / 2 + 40); x.closePath(); x.fill(); } /* (a play mark, drawn: the letters have no such sign) */
        if (REC.T.seen.indexOf(v.id) >= 0) { x.fillStyle = 'rgba(8,13,26,0.78)'; x.fillRect(px, py + ph - 64, 250, 64); x.fillStyle = INK; x.font = font(600, F); x.textAlign = 'left'; x.textBaseline = 'middle'; x.fillText('Watched', px + 12, py + ph - 32); }
        x.fillStyle = INK; x.font = font(600, F); x.textAlign = 'left'; x.textBaseline = 'top';
        const tl = lines(v.title || 'A video (named when it plays)', s.w - 16, 2); tl.forEach((ln, k) => x.fillText(ln, s.x + 8, py + ph + 6 + k * (F + 6)));
        if (v.chName && tl.length < 2) { x.fillStyle = 'rgba(233,238,245,0.66)'; x.font = font(500, F); x.fillText(lines(v.chName, s.w - 16, 1)[0] || '', s.x + 8, py + ph + 6 + F + 6); }
      });
      x.fillStyle = 'rgba(233,238,245,0.7)'; x.font = font(500, F); x.textAlign = 'right'; x.textBaseline = 'middle'; x.textAlign = 'left'; x.fillText(n ? 'Page ' + (W.page + 1) + ' of ' + pages() : '', 30, 957); /* (below the cards, clear of the shelves' names) */
      if (!n) { x.fillStyle = INK; x.font = font(500, F); x.textAlign = 'left'; x.textBaseline = 'top'; (W.tab === 'again' ? ['Nothing watched yet.'] : W.tab === 'follow' ? ['No channels followed yet.', 'Pick More like this while a video plays.'] : ['Nothing is lined up.', 'Add a YouTube key on VR Portal' + String.fromCharCode(8217) + 's start page.']).forEach((l, k) => x.fillText(l, 60, 160 + k * 64)); }
      tex.needsUpdate = true;
    },
    // measured, as the windows measure themselves: its smallest capitals in degrees, its widest words against their place
    measure() { const capDeg = (2 * Math.atan((F * 0.727) / (PW / MW) / 2 / R) * 180) / Math.PI; const deg = (pts) => (2 * Math.atan(pts / (PW / MW) / 2 / R) * 180) / Math.PI; let gap = 1e9; /* (the least room between any two places, side by side or one above the other) */
      SPOTS.forEach((a, i) => SPOTS.forEach((b, j) => { if (j <= i) return; const dx = Math.max(a.x, b.x) - Math.min(a.x + a.w, b.x + b.w), dy = Math.max(a.y, b.y) - Math.min(a.y + a.h, b.y + b.h); if (dx < 0 && dy >= 0) gap = Math.min(gap, dy); else if (dy < 0 && dx >= 0) gap = Math.min(gap, dx); }));
      const at = (py) => +((W.pitchDeg || 0) - deg(py - PH / 2)).toFixed(1), side = Math.max(...SPOTS.map((s) => Math.abs(deg(s.x + s.w / 2 - PW / 2))));
      return { highest: at(Math.min(...SPOTS.map((s) => s.y + s.h / 2))), lowest: at(Math.max(...SPOTS.map((s) => s.y + s.h / 2))), side: +side.toFixed(1), caps: +capDeg.toFixed(2), gap: +deg(gap).toFixed(2), smallest: +deg(Math.min(...SPOTS.map((s) => Math.min(s.w, s.h)))).toFixed(1), fit: Math.max(0, ...fits.map((f) => f[1])), fits: fits.filter((f) => f[1] > 0.8), wide: +((2 * Math.atan(MW / 2 / R) * 180) / Math.PI).toFixed(1) }; },
    stats() { return { measure: api.measure(), opened: W.opened, on: W.on, tab: W.tab, cards: shelf(W.tab).length, thumbs: W.thumbs, thumbsBad: W.thumbsBad }; },
  };
  return api;
}
