// The wall of videos (Video's tile), for the drawing thread: as VR Portal's (its 12-video.js, openWall). Three shelves:
// Up next (what the choosing rule would play, best first), Watch again (what has been watched, latest first) and
// Following (videos of followed channels, newest first), six to a page. A card is the video's picture, its name and its
// maker; pick it and it plays on the screen. The pictures are YouTube's own small ones (i.ytimg.com); if one cannot be
// had, the card is a plain panel with a play mark. The rebuild's windows carry words and buttons only, so this is a
// picture of its own, drawn as VR Portal draws its wall (the same places, in the same points), standing in front of you,
// solid (a part see-through background came out far fainter than its colour), at the windows' distance.
// makeVideoWall(THREE, scene, REC, store, fontOf) -> { open(headQ), close(), on, aim(ray), pick() -> { play: id } | 'close' | null, redraw(), state }

const PW = 1600, PH = 1020, MW = 2.0, MH = (MW * PH) / PW, R = 1.25, /* (at the windows' own distance: its smallest words, 42 of its points, are then 2.4 degrees tall, over the 2.3 that reads easily) */ FIRST = 'aqz-KE-bpKQ';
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
  const PER = 6, pages = () => Math.max(1, Math.ceil(shelf(W.tab).length / PER));
  // the places on it, in its own points (VR Portal's, on a canvas of 1600 by 1020)
  const SPOTS = [{ id: 'tab-next', x: 30, y: 20, w: 300, h: 78, label: 'Up next' }, { id: 'tab-again', x: 345, y: 20, w: 360, h: 78, label: 'Watch again' }, { id: 'tab-follow', x: 720, y: 20, w: 300, h: 78, label: 'Following' },
    { id: 'prev', x: 1100, y: 20, w: 150, h: 78, label: 'Back' }, { id: 'next', x: 1260, y: 20, w: 150, h: 78, label: 'More' }, { id: 'close', x: 1420, y: 20, w: 150, h: 78, label: 'Close' }]
    .concat([0, 1, 2, 3, 4, 5].map((i) => ({ id: 'card' + i, x: 30 + (i % 3) * 515, y: 118 + Math.floor(i / 3) * 400, w: 495, h: 384 })));
  const font = (wt, px) => (fontOf ? fontOf(wt, px) : wt + ' ' + px + 'px system-ui, sans-serif');
  const lines = (text, max, n) => { const words = String(text || '').split(/\s+/), out = []; let cur = ''; words.forEach((wd) => { const t = cur ? cur + ' ' + wd : wd; if (x.measureText(t).width > max && cur) { out.push(cur); cur = wd; } else cur = t; }); if (cur) out.push(cur); return out.slice(0, n); };
  const round = (X, Y, w, h, r) => { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r); x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath(); };
  const INK = '#e9eef5';
  const api = {
    state: W,
    get on() { return W.on; },
    open(headQ) {
      const f = new THREE.Vector3(0, 0, -1).applyQuaternion(headQ), yaw = Math.atan2(f.x, -f.z), pitch = Math.max(-0.35, Math.min(0.3, Math.asin(Math.max(-1, Math.min(1, f.y)))));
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
      x.clearRect(0, 0, PW, PH); round(0, 0, PW, PH, 36); x.fillStyle = '#0e1420'; x.fill(); x.lineWidth = 4; x.strokeStyle = 'rgba(233,238,245,0.35)'; x.stroke();
      const list = shelf(W.tab), n = list.length;
      SPOTS.forEach((s) => {
        const hot = W.hover === s.id;
        if (!s.id.startsWith('card')) { round(s.x, s.y, s.w, s.h, 20); x.fillStyle = hot ? 'rgba(255,216,138,0.32)' : 'rgba(233,238,245,0.12)'; x.fill();
          x.fillStyle = INK; x.font = font(600, 44); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(s.label, s.x + s.w / 2, s.y + s.h / 2 + 2);
          if (s.id === 'tab-' + W.tab) { x.fillStyle = 'rgba(255,216,138,0.9)'; x.fillRect(s.x + 18, s.y + s.h - 9, s.w - 36, 6); }
          return; }
        const v = list[W.page * PER + +s.id.slice(4)]; if (!v) return;
        const t = thumb(v.id), px = s.x + 8, py = s.y + 8, pw = s.w - 16, ph = Math.round((pw * 9) / 16);
        if (hot) { round(s.x - 4, s.y - 4, s.w + 8, s.h + 8, 18); x.fillStyle = 'rgba(255,216,138,0.28)'; x.fill(); }
        if (t.bmp) x.drawImage(t.bmp, px, py, pw, ph);
        else { x.fillStyle = 'rgba(127,200,255,0.16)'; x.fillRect(px, py, pw, ph); x.fillStyle = INK; x.beginPath(); x.moveTo(px + pw / 2 - 30, py + ph / 2 - 40); x.lineTo(px + pw / 2 + 44, py + ph / 2); x.lineTo(px + pw / 2 - 30, py + ph / 2 + 40); x.closePath(); x.fill(); } /* (a play mark, drawn: the letters have no such sign) */
        if (REC.T.seen.indexOf(v.id) >= 0) { x.fillStyle = 'rgba(8,13,26,0.78)'; x.fillRect(px, py + ph - 44, 170, 44); x.fillStyle = INK; x.font = font(600, 42); x.textAlign = 'left'; x.textBaseline = 'middle'; x.fillText('Watched', px + 12, py + ph - 22); }
        x.fillStyle = INK; x.font = font(600, 44); x.textAlign = 'left'; x.textBaseline = 'top';
        const tl = lines(v.title || 'A video (named when it plays)', pw - 8, 2); tl.forEach((ln, k) => x.fillText(ln, px + 4, py + ph + 6 + k * 48));
        if (v.chName && tl.length < 2) { x.fillStyle = 'rgba(233,238,245,0.66)'; x.font = font(500, 42); x.fillText(lines(v.chName, pw - 8, 1)[0] || '', px + 4, py + ph + 6 + 50); }
      });
      x.fillStyle = 'rgba(233,238,245,0.7)'; x.font = font(500, 42); x.textAlign = 'right'; x.textBaseline = 'middle'; x.fillText(n ? 'Page ' + (W.page + 1) + ' of ' + pages() : '', 1570, 965); /* (below the cards, clear of the shelves' names) */
      if (!n) { x.fillStyle = INK; x.font = font(500, 48); x.textAlign = 'left'; x.textBaseline = 'top'; (W.tab === 'again' ? ['Nothing watched yet.'] : W.tab === 'follow' ? ['No channels followed yet.', 'Pick More like this while a video plays.'] : ['Nothing is lined up.', 'Add a YouTube key on VR Portal' + String.fromCharCode(8217) + 's start page.']).forEach((l, k) => x.fillText(l, 60, 160 + k * 64)); }
      tex.needsUpdate = true;
    },
    stats() { return { opened: W.opened, on: W.on, tab: W.tab, cards: shelf(W.tab).length, thumbs: W.thumbs, thumbsBad: W.thumbsBad }; },
  };
  return api;
}
