// Blocks (step 9, the last of VR Portal's games): a table of 8 by 8 squares below eye level to build on, one block at a
// time. Look where a block should go and pinch (or press the viewer's button); Remove takes away the block looked at.
// The head aims; the hand only gives the order. What is built is kept under VR Portal's own name for it (vrBlocks), so
// the same table is there in VR Portal and here.
// The game itself is VR Portal's own, src/vrportal/20-blocks.js, run unchanged (loaded with the other parts). What VR
// Portal's home gives it, this gives it here:
//   a pointer   its one target is an unseen patch over the table; the ring on it means "build here"
//   the room    its lights are let pass: the room keeps the same two for good (viewer.js says why: a change of the room's
//               lights made three.js work out everything afresh, 120 to 160 ms)
//   no sound    (the drawing thread has none; VR Portal's soft tones are left out)
// Its window stands to the right of the table, as in VR Portal, so it does not hide what is built.
// The table is made once, before Start, and kept. VR Portal's Blocks makes it anew at every opening and throws it away at
// every closing; with three.js's WebGPU drawing that held the view up to 250 ms at each opening, the first picture alone
// 50 to 60 ms (desktop, 5 Dec 2026), where any other window costs 3 to 25. So here closing hides it, and opening moves it
// to where you look, as VR Portal's own opening places it (R and DOWN below are its numbers), and shows it.
// makeBlocks(THREE, VRE, room, cam) -> { app(), choose(id), open(), close(), on, aim(ray, blocked), act(), update(now), warm(render), where(), stats(), state }

const FAR = 1.25, LOW = 0.42; /* (as VR Portal's Blocks opens it: 1.25 m away, 0.42 m below the eyes) */

export function makeBlocks(THREE, VRE, room, cam, pointer3d = null) {
  // (0.29.0) on a headset you point with a hand, held about as high as the table stood: there it is lower and nearer, and
  // the line itself says whether it meets the table (pointer3d: the stand-in camera along that line)
  const R = pointer3d ? 0.95 : FAR, DOWN = pointer3d ? 0.75 : LOW;
  const targets = [], made = [];
  const pointer = { add(t) { targets.push(t); return t; }, remove(t) { const i = targets.indexOf(t); if (i >= 0) targets.splice(i, 1); } };
  const mine = { add(o) { room.add(o); if (!(o.isGroup && o.children.length && o.children.every((c) => c.isLight))) made.push(o); return mine; }, remove(o) { room.remove(o); const i = made.indexOf(o); if (i >= 0) made.splice(i, 1); return mine; } }; /* (what it puts in the room, kept in sight of here: the table and its unseen patch) */
  const b = VRE.blocks({ scene: mine, camera: pointer3d || cam, pointer, sound: null });
  const S = { opened: 0, hover: false, sure: 0, sureT: 0, shown: false };
  const show = (on) => { made.forEach((o) => { o.visible = on; }); S.shown = on; if (!on) S.hover = false; };
  // the table moved to straight ahead of where you look, as VR Portal's own opening places it
  const place = () => {
    const f = new THREE.Vector3(); cam.updateMatrixWorld(); cam.getWorldDirection(f); const yaw = Math.atan2(f.x, -f.z), root = b.root, patch = made.find((o) => o !== root);
    root.position.set(Math.sin(yaw) * R, -DOWN, -Math.cos(yaw) * R); root.rotation.set(0, -yaw, 0); root.updateMatrixWorld(true);
    if (patch) { patch.position.set(root.position.x * 0.9, -DOWN + 0.3, root.position.z * 0.9); patch.lookAt(0, 0, 0); patch.updateMatrixWorld(true); }
    b.place = { yaw, R };
  };
  const api = {
    b, state: S,
    open() { if (S.shown) return; if (!b.on) b.open(); else place(); if (pointer3d) place(); show(true); S.opened++; S.sure = 0; },
    close() { show(false); },
    get on() { return S.shown; },
    app() {
      const n = b.count(), sure = S.sure && performance.now() < S.sureT;
      return { name: 'Blocks', width: 40,
        about: n + (n === 1 ? ' block' : ' blocks') + ' on the table. ' + (b.mode === 'remove' ? 'Look at a block and pinch to take it away.' : 'Look where a block should go and pinch.'),
        buttons: [{ id: 'blk:mode', label: b.mode === 'remove' ? 'Mode: Remove' : 'Mode: Place' }, { id: 'blk:colour', label: 'Colour: ' + b.colours[b.colour] },
          { id: 'blk:undo', label: 'Undo' }, { id: 'blk:clear', label: sure ? 'Sure? Again' : 'Clear the table', selected: !!sure }] };
    },
    choose(id) {
      if (id === 'blk:mode') b.setMode(b.mode === 'remove' ? 'place' : 'remove');
      else if (id === 'blk:colour') b.nextColour(1);
      else if (id === 'blk:undo') b.undo();
      else if (id === 'blk:clear') { if (S.sure && performance.now() < S.sureT) { b.clear(); S.sure = 0; } else { S.sure = 1; S.sureT = performance.now() + 3000; } } /* (as VR Portal: a second pick within three seconds clears) */
    },
    // the window's place: to the right of the table and a little down, as VR Portal puts it
    where() { const yaw = (b.place ? b.place.yaw : 0) + (42 * Math.PI) / 180; return new THREE.Quaternion().setFromEuler(new THREE.Euler((-8 * Math.PI) / 180, -yaw, 0, 'YXZ')); },
    // is the ring on the table? (its unseen patch; the window in front of it comes first)
    aim(ray, blocked) { const t = targets[0]; if (pointer3d) { const a = S.shown && !blocked ? b.find() : null; return (S.hover = !!(a && (a.place || a.hit))); } S.hover = !!(t && S.shown && !blocked && ray.intersectObject(t.object, false).length); return S.hover; },
    act() { return S.shown ? b.act() : false; },
    update(now) { if (S.shown) b.update(now); },
    // before Start: the table made, a block of each colour put on it and drawn (their materials and programs made), the
    // blocks taken away again, and the table hidden: kept for every opening after
    async warm(render) {
      if (!b.on) b.open(); show(true);
      const put = []; for (let c = 0; c < b.colours.length; c++) { if (!b.has(c, 7, 5) && b.put(c, 7, 5, c, true)) put.push(c); }
      render(); render(); put.forEach((c) => b.take(c, 7, 5, true)); render(); show(false); S.opened = 0;
    },
    stats() { return { opened: S.opened, placed: b.placed, removed: b.removed, undone: b.undone, count: b.count(), on: S.shown, mode: b.mode }; },
  };
  return api;
}
