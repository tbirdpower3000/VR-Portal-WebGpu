// The Wall (Settings > Layout), for the drawing thread: the tiles set out as VR Portal's Wall sets them (its 17-wall.js),
// a wide wall curving round you, in panels, each a slab of glass with its name above:
//   CONTINUE   the tile last opened, shown again (pick it to open that again), the time and the date beneath it, and
//              this version's own two tiles (Try-out, Self-test), which VR Portal's wall has no place for
//   GAMES      the games, two across and four down
//   TOOLS      the tools, likewise
//   the bar    the home's own (Surroundings, Recenter, Second screen, Webcam, Settings), side by side under the middle
// VR Portal's Wall cannot run here as it is: it needs VR Portal's home of tiles in rows with their headings, which this
// version draws its own way. Its sizes are kept to the VR Portal test room's rules: the tiles at 85% of their size in
// the rows, a degree and a half between panels, so the wall is 72 degrees across and no tile's middle is more than 30 to
// the side; the whole of it 2 degrees below level, so no tile is more than 15 up nor 40 down.
// Switching back to the rows puts every tile back where it was. Kept as VR Portal keeps it: vrHomeLayout ('rows'/'wall').
// makeTileWall(THREE, tiles, scene, fontOf) -> { set(on), on, setRecent(i), tick(now), group, state }

const D = Math.PI / 180;

export function makeTileWall(THREE, tiles, scene, fontOf) {
  const R = tiles.R, S = 0.85, STEP = tiles.STEP * S, ROW = tiles.ROW * S, GAP = 1.5 * D, TOP = -2 * D, NR = 4;
  const at = (yaw, pitch, r) => new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch) * r, Math.sin(pitch) * r, -Math.cos(yaw) * Math.cos(pitch) * r);
  const LEFT = -(5 * STEP + 2 * GAP) / 2, C = { cont: LEFT + STEP / 2 };
  C.games = [C.cont + STEP + GAP, C.cont + 2 * STEP + GAP]; C.tools = [C.games[1] + STEP + GAP, C.games[1] + 2 * STEP + GAP];
  C.bar = [-2, -1, 0, 1, 2].map((k) => k * STEP);
  const rowsY = Array.from({ length: NR }, (_, r) => TOP + ((NR - 1) / 2 - r) * ROW), HEAD_Y = rowsY[0] + ROW / 2 + 2.6 * D, BAR_Y = rowsY[NR - 1] - ROW / 2 - 5.2 * D - ROW / 2;
  const W = { on: false, recent: -1, moved: 0, places: [] };
  const group = new THREE.Group(); group.visible = false; scene.add(group);
  const font = (w, px) => (fontOf ? fontOf(w, px) : w + ' ' + px + 'px system-ui, sans-serif');
  // a plane with a picture drawn on it (2D canvas, as VR Portal draws its slabs and headings)
  const plane = (wRad, hRad, r, pw, ph, order) => { const c = new OffscreenCanvas(pw, ph), tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2 * r * Math.tan(wRad / 2), 2 * r * Math.tan(hRad / 2)), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
    m.renderOrder = order; m.userData = { c, x: c.getContext('2d'), tex }; group.add(m); return m; };
  // a slab of glass behind a panel (drawn before the tiles), and its name above
  const slab = (yaw0, yaw1, label, bar) => {
    const wide = yaw1 - yaw0 + STEP + 1.4 * D, tall = bar ? ROW + 1.6 * D : ROW * NR + 2.4 * D, mid = (yaw0 + yaw1) / 2, cy = bar ? BAR_Y : (rowsY[0] + rowsY[NR - 1]) / 2;
    const m = plane(wide, tall, R + 0.06, Math.round((120 * wide) / D / 10), Math.round((120 * tall) / D / 10), -2); m.position.copy(at(mid, cy, R + 0.06)); m.lookAt(0, 0, 0);
    const { c, x } = m.userData, w = c.width, h = c.height, rr = 34; x.clearRect(0, 0, w, h); x.beginPath(); x.moveTo(rr, 2); x.arcTo(w - 2, 2, w - 2, h - 2, rr); x.arcTo(w - 2, h - 2, 2, h - 2, rr); x.arcTo(2, h - 2, 2, 2, rr); x.arcTo(2, 2, w - 2, 2, rr); x.closePath();
    x.fillStyle = 'rgba(8,12,22,0.42)'; x.fill(); x.lineWidth = 3; x.strokeStyle = 'rgba(233,238,245,0.45)'; x.stroke(); m.userData.tex.needsUpdate = true;
    if (label) { const PX = 27, hw = Math.max(wide, 18 * D), hd = plane(hw, 4.4 * D, R, Math.round((PX * hw) / D), Math.round(PX * 4.4), -1); /* (the same points to the degree across and down; at least 18 degrees wide, for CONTINUE) */
      const shift = label === 'Continue' ? (hw - wide) / 2 : 0; hd.position.copy(at(mid + shift, HEAD_Y, R)); hd.lookAt(0, 0, 0); /* (Continue's name reaches towards the middle, not out past the wall's edge) */
      const u = hd.userData; u.x.clearRect(0, 0, u.c.width, u.c.height); u.x.fillStyle = 'rgba(233,238,245,0.85)'; u.x.font = font(700, 86); u.x.textAlign = 'center'; u.x.textBaseline = 'middle'; u.x.fillText(label.toUpperCase(), u.c.width / 2, u.c.height / 2 + 4); u.tex.needsUpdate = true; } /* (86 points at 27 to the degree: capitals 2.3 degrees tall) */
  };
  slab(C.cont, C.cont, 'Continue'); slab(C.games[0], C.games[1], 'Games'); slab(C.tools[0], C.tools[1], 'Tools'); slab(C.bar[0], C.bar[C.bar.length - 1], '', true);
  // the Continue tile: the tile last opened, shown again; aimed at as that tile (tiles.extra)
  const cont = new THREE.Mesh(tiles.group.children[0].geometry, tiles.group.children[0].material); cont.position.copy(at(C.cont, rowsY[0], R)); cont.lookAt(0, 0, 0); cont.scale.setScalar(S); cont.userData = { i: 0 }; group.add(cont);
  // the time and the date beneath it, drawn once a minute while the wall is up
  const clock = plane(STEP, ROW * 0.8, R, 510, 300, -1); clock.position.copy(at(C.cont, rowsY[1], R)); clock.lookAt(0, 0, 0);
  const paintClock = () => { const u = clock.userData, d = new Date(), t = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }), day = d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
    if (u.last === t + day) return; u.last = t + day; W.clock = t + ' ' + day; const x = u.x; x.clearRect(0, 0, u.c.width, u.c.height); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#e9eef5';
    x.font = font(600, 120); x.fillText(t, u.c.width / 2, 110); x.globalAlpha = 0.8; x.font = font(500, 76); x.fillText(day, u.c.width / 2, 230); x.globalAlpha = 1; u.tex.needsUpdate = true; };
  let clockAt = 0;
  const groupOf = (app) => { if (app.group) return app.group; if (/^(Try-out|Self-test)$/.test(app.name)) return 'mine'; return app.kind === 'window' ? 'tools' : app.kind === 'page' ? 'games' : 'home'; };
  const api = {
    group, state: W,
    get on() { return W.on; },
    set(on) {
      on = !!on; W.on = on; group.visible = on && tiles.group.visible; W.moved++;
      const kids = tiles.group.children;
      if (!on) { kids.forEach((m, i) => tiles.home(i)); tiles.extra = null; return false; }
      const seen = { games: 0, tools: 0, home: 0, mine: 0 };
      W.places = kids.map((m, i) => { const g = groupOf(m.userData.app), n = seen[g] == null ? (seen[g] = 1) - 1 : seen[g]++;
        if (g === 'home') return n < C.bar.length ? [i, C.bar[n], BAR_Y] : [i, null];
        if (g === 'mine') return n < 2 ? [i, C.cont, rowsY[2 + n]] : [i, null];
        if (!C[g] || n >= NR * 2) return [i, null];
        return [i, C[g][n % 2], rowsY[Math.floor(n / 2)]]; });
      W.places.forEach(([i, yaw, pitch]) => { if (yaw == null) kids[i].visible = false; else tiles.put(i, yaw, pitch, S); });
      if (W.recent < 0) api.setRecent(kids.findIndex((m) => groupOf(m.userData.app) === 'games'));
      tiles.extra = { mesh: cont }; clockAt = -1e9; return true; /* (the clock drawn at once) */
    },
    // the tile last opened, shown again in Continue
    setRecent(i) { if (i == null || i < 0) return; W.recent = i; const m = tiles.group.children[i]; cont.material = m.material; cont.userData.i = i; },
    // each picture: the clock (once a minute), and the wall shown only while the tiles are
    tick(now) { group.visible = W.on && tiles.group.visible; if (W.on && now - clockAt > 15000) { clockAt = now; paintClock(); } },
    stats() { return { on: W.on, recent: W.recent >= 0 ? tiles.group.children[W.recent].userData.name : '', moved: W.moved, hidden: W.places.filter((p) => p[1] == null).length, clock: W.clock || '' }; },
  };
  return api;
}
