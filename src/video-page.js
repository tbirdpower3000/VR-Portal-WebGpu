// Video, the page's side: two YouTube players, one over each eye, laid over the view and moved at every picture to where
// the drawing thread says the screen falls in that eye (src/video.js chooses what plays and works out where). YouTube
// plays only as a page of its own in a frame, so it cannot be drawn into the 3D picture; VR Portal's home does the same
// (its 12-video.js), and this does what it does with the players:
//   - each kept to its own eye's half; three picture sizes (standard, high, top); the second kept with the first, by
//     running it a quarter faster or slower until they agree, and by a jump when more than 0.6 s apart;
//   - the sound from the first only (two would echo); both start silent (a phone lets a video start by itself only so);
//   - Sharpen: a small sharpening filter the browser runs over each player as it draws it (the video's own pixels cannot
//     be read: it is another site's);
//   - Edge: on an iPhone held sideways YouTube's player leaves an empty strip at its left as wide as the screen's margin,
//     though it is nowhere near the margin; so each player is made that much wider and slid that much to the left, and
//     the strip falls outside the screen. Edge adds to it, in the player's own points, until the strip is gone.
// A pasted playlist's videos are read from a small player out of sight (no key needed) for the wall's cards.
// makeVideoPage({ layer, onState, onEvent }) -> { open(o), close(), load(id), place(spots), ctl(name), set(o), readList(id), on }

const QUAL = [[480, 270], [854, 480], [1280, 720]], SHARP = 'vidSharp';

function withYT() {
  if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
  return new Promise((res, rej) => {
    const was = window.onYouTubeIframeAPIReady; window.onYouTubeIframeAPIReady = () => { if (was) try { was(); } catch (e) {} res(window.YT); };
    if (!document.getElementById('ytApi')) { const s = document.createElement('script'); s.id = 'ytApi'; s.src = 'https://www.youtube.com/iframe_api'; s.onerror = () => rej(new Error('YouTube could not be reached')); document.head.appendChild(s); }
    setTimeout(() => rej(new Error('YouTube did not answer')), 20000);
  });
}

export function makeVideoPage(o) {
  const V = { relaid: 0, on: false, players: [], eyes: [], ready: 0, playing: false, sound: false, title: '', err: '', timer: 0, sync: 0, q: 1, sharp: false, edge: 0, notch: 0, id: '', list: '', jumps: 0, opened: 0 };
  const P = () => QUAL[V.q];
  const tell = () => { const a = V.players[0]; let t = 0, d = 0, id = V.id; try { if (a && a.getCurrentTime) { t = a.getCurrentTime() || 0; d = a.getDuration() || 0; const vd = a.getVideoData && a.getVideoData(); if (vd && vd.video_id) id = vd.video_id; } } catch (e) {}
    o.onState({ ready: V.ready, playing: V.playing, sound: V.sound, title: V.title, err: V.err, t, d }); };
  // the screen's margin an iPhone keeps clear on its left, which YouTube's player copies inside its frame
  const notch = () => { if (typeof window.__notch === 'number') return window.__notch; if (!V.probe) { V.probe = document.createElement('div'); V.probe.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;padding-left:env(safe-area-inset-left)'; document.body.appendChild(V.probe); } return Math.max(0, Math.round(parseFloat(getComputedStyle(V.probe).paddingLeft) || 0)); };
  const fitFrames = () => { V.notch = notch(); const n = V.notch + (V.edge || 0), [w, h] = P();
    V.players.forEach((p) => { try { const f = p.getIframe && p.getIframe(); if (!f) return; f.style.display = 'block'; f.style.maxWidth = 'none'; f.style.width = w + n + 'px'; f.style.height = h + 'px'; f.style.marginLeft = -n + 'px'; } catch (e) {} }); };
  const sharpen = () => { if (!document.getElementById(SHARP)) { const d = document.createElement('div'); d.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden'; d.innerHTML = '<svg width="0" height="0"><filter id="' + SHARP + '" x="0" y="0" width="100%" height="100%"><feConvolveMatrix order="3" preserveAlpha="true" kernelMatrix="0 -0.5 0 -0.5 3 -0.5 0 -0.5 0"/></filter></svg>'; document.body.appendChild(d); }
    V.eyes.forEach((E) => { E.hold.style.filter = V.sharp ? 'url(#' + SHARP + ') contrast(1.04) saturate(1.06)' : ''; }); };
  const make = (YT, at) => {
    V.eyes.forEach((E, i) => {
      const pv = { autoplay: 1, mute: 1, playsinline: 1, controls: 0, rel: 0, modestbranding: 1, iv_load_policy: 3, disablekb: 1, fs: 0 }; if (V.list) { pv.listType = 'playlist'; pv.list = V.list; } if (at) pv.start = Math.floor(at);
      const [w, h] = P();
      const p = new YT.Player(E.slot, { width: w, height: h, videoId: V.id || undefined, playerVars: pv, events: {
        onReady: () => { V.ready++; if (V.ready === 2) setTimeout(api.relayer, 300); /* (once both are showing: see relayer) */ try { p.mute(); p.playVideo(); } catch (e) {} fitFrames(); if (i === 0) { try { const d = p.getVideoData && p.getVideoData(); V.title = (d && d.title) || ''; } catch (e) {} } tell(); },
        onStateChange: (e) => { if (i !== 0) return; V.playing = e.data === 1; try { const d = p.getVideoData && p.getVideoData(); if (d && d.title) V.title = d.title; } catch (x) {}
          if (e.data === 0) o.onEvent({ ended: true, frac: 1 }); /* (played to its end: what plays next is chosen in the drawing thread) */ tell(); },
        onError: (e) => { V.err = 'YouTube would not play this video (' + e.data + ').'; tell(); } } });
      V.players.push(p);
    });
    // the second player kept with the first (as VR Portal's): a quarter faster or slower until they agree; a jump past 0.6 s
    clearInterval(V.sync); V.sync = setInterval(() => { const [a, b] = V.players; if (!a || !b || !a.getCurrentTime || !b.getCurrentTime || V.ready < 2) return;
      try { const st = a.getPlayerState(), sB = b.getPlayerState(), rate = (r) => { if (b.getPlaybackRate && b.getPlaybackRate() !== r) b.setPlaybackRate(r); };
        if (st === 1) { if (sB !== 1) b.playVideo(); const d = a.getCurrentTime() - b.getCurrentTime(); if (Math.abs(d) > 0.6) { b.seekTo(a.getCurrentTime() + 0.05, true); rate(1); V.jumps++; } else if (Math.abs(d) > 0.06) rate(d > 0 ? 1.25 : 0.75); else rate(1); }
        else if (st === 2 && sB === 1) b.pauseVideo(); } catch (e) {} }, 250);
    clearInterval(V.timer); V.timer = setInterval(tell, 1000);
  };
  const build = async (at) => {
    for (let i = 0; i < 2; i++) { const eye = document.createElement('div'), hold = document.createElement('div'), slot = document.createElement('div'), [w, h] = P();
      eye.style.cssText = 'position:absolute;top:0;bottom:0;width:50%;overflow:hidden;left:' + (i ? '50%' : '0'); /* (each player kept to its own eye's half) */
      hold.style.cssText = 'position:absolute;left:0;top:0;width:' + w + 'px;height:' + h + 'px;transform-origin:50% 50%;visibility:hidden;background:#000;border-radius:6px;overflow:hidden;pointer-events:none;will-change:transform';
      hold.appendChild(slot); eye.appendChild(hold); o.layer.appendChild(eye); V.eyes.push({ eye, hold, slot }); }
    sharpen(); tell();
    let YT; try { YT = await withYT(); } catch (e) { V.err = 'The video could not start: ' + e.message + '.'; tell(); return; }
    if (V.on) make(YT, at);
  };
  const unbuild = () => { clearInterval(V.timer); clearInterval(V.sync); V.players.forEach((p) => { try { p.destroy(); } catch (e) {} }); V.eyes.forEach((E) => E.eye.remove()); V.players = []; V.eyes = []; V.ready = 0; V.playing = false; };
  const api = {
    get on() { return V.on; }, state: V,
    // o: { id, list, at (seconds), half, q, sharp, edge }
    open(a) { if (V.on) return; V.on = true; V.opened++; V.err = ''; V.title = ''; V.sound = false; V.id = a.id || ''; V.list = a.list || ''; V.q = a.q == null ? 1 : a.q; V.sharp = !!a.sharp; V.edge = a.edge || 0; build(a.at || 0); },
    close() { if (!V.on) return; V.on = false; unbuild(); },
    load(id) { V.id = id; V.title = ''; V.players.forEach((p) => { try { p.loadVideoById(id); } catch (e) {} }); tell(); },
    // a change of picture size, sharpening or edge (a new picture size makes the players again, where the video was)
    set(a) {
      if (a.sharp != null) { V.sharp = !!a.sharp; sharpen(); }
      if (a.edge != null) { V.edge = a.edge; fitFrames(); }
      if (a.q != null && a.q !== V.q && V.on) { let t = 0; try { t = V.players[0].getCurrentTime() || 0; const vd = V.players[0].getVideoData(); if (vd && vd.video_id) V.id = vd.video_id; } catch (e) {} unbuild(); V.q = a.q; V.list = ''; build(t); }
    },
    // where each eye's player goes: its middle, its width in the canvas's points, its tilt (from the drawing thread)
    place(spots) {
      if (!V.on || !spots) return; const [w, h] = P(); V.spots = spots;
      if (performance.now() - (V.snapAt || 0) > 2000) { V.snapAt = performance.now(); api.snap(); } /* (where they are, kept for the report every 2 s: not at every picture) */
      V.eyes.forEach((E, i) => { const s = spots[i], show = !!(s && s.show) && V.ready > i, vis = show ? 'visible' : 'hidden';
        if (E.hold.style.visibility !== vis) E.hold.style.visibility = vis;
        if (show) E.hold.style.transform = 'translate(' + (s.x - (i ? E.eye.offsetWidth : 0) - w / 2).toFixed(1) + 'px,' + (s.y - h / 2).toFixed(1) + 'px) rotate(' + s.roll + 'rad) scale(' + (s.w / w).toFixed(4) + ')'; });
    },
    ctl(name) {
      const a = V.players[0]; if (!a || !a.playVideo) return;
      const all = (f) => V.players.forEach((p) => { try { f(p); } catch (e) {} });
      if (name === 'play') { if (V.playing) all((p) => p.pauseVideo()); else all((p) => p.playVideo()); }
      else if (name === 'back') { const t = Math.max(0, a.getCurrentTime() - 10); all((p) => p.seekTo(t, true)); }
      else if (name === 'fwd') { const t = a.getCurrentTime() + 10; all((p) => p.seekTo(t, true)); }
      else if (name === 'sound') { V.sound = !V.sound; if (V.sound) { try { a.unMute(); a.setVolume(100); a.playVideo(); } catch (e) {} } else { try { a.mute(); } catch (e) {} } } /* (the sound from the first player only: two would echo) */
      else if (name === 'next') all((p) => p.nextVideo());
      else if (name === 'prev') all((p) => p.previousVideo());
      else if (name === 'restart') all((p) => p.seekTo(0, true));
      tell();
    },
    // a pasted playlist's videos, read from a small player out of sight, cued and not played (VR Portal's fetchList)
    readList(listId) {
      if (!listId || V.listBusy) return; V.listBusy = true;
      const box = document.createElement('div'); box.style.cssText = 'position:fixed;left:-4000px;top:0;width:200px;height:113px;overflow:hidden;visibility:hidden;pointer-events:none';
      const slot = document.createElement('div'); box.appendChild(slot); document.body.appendChild(box);
      let pl = null, tries = 0; const end = (ids) => { V.listBusy = false; try { if (pl && pl.destroy) pl.destroy(); } catch (e) {} box.remove(); if (ids) o.onEvent({ list: listId, ids }); };
      withYT().then((YT) => { pl = new YT.Player(slot, { width: 200, height: 113, playerVars: { listType: 'playlist', list: listId, playsinline: 1, mute: 1, autoplay: 0 }, events: {
        onReady() { const poll = setInterval(() => { let ids = null; try { ids = pl.getPlaylist && pl.getPlaylist(); } catch (e) {} if (ids && ids.length) { clearInterval(poll); end(ids.slice()); } else if (++tries > 24) { clearInterval(poll); end(null); } }, 300); },
        onError() { end(null); } } }); }, () => end(null));
    },
    // The players' layers set up afresh: hidden for half a second and shown again. On a desktop (6 Dec 2026) the view came
    // out at half its pictures a second, in about half the runs, from the moment the two players appeared (75 a second, or
    // 38); measured: hiding them for one picture did not bring it back (45), hiding them for half a second did, every time
    // (75, four runs of four), and it stayed. So it is done once, just after both appear, and again whenever the view is
    // found running well under its best while a video plays (the page watches, from its report).
    relayer() { if (!V.on || V.hiding) return; V.relaid++; V.hiding = true; o.layer.style.display = 'none'; setTimeout(() => { o.layer.style.display = ''; V.hiding = false; }, 500); },
    // For the report: where each eye's player was asked to go (x, y, width, in the canvas's points) and where the page
    // really drew it and its video frame, the layer's and the screen's sizes, the iPhone's margin and Edge. On the phone
    // (6 Dec 2026) the picture stood small and to the left of where the screen is; this says which step goes wrong.
    snap() { try { const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.width), Math.round(b.height)]; };
      V.snapshot = { asked: (V.spots || []).map((s) => (s && s.show ? [Math.round(s.x), Math.round(s.y), Math.round(s.w), +(s.roll || 0).toFixed(2)] : null)), drawn: V.eyes.map((E) => r(E.hold)), frames: V.eyes.map((E) => r(E.hold.querySelector('iframe') || E.hold.firstChild)),
        layer: r(o.layer), screen: [innerWidth, innerHeight, +(devicePixelRatio || 1).toFixed(2)], notch: V.notch, edge: V.edge, q: V.q }; } catch (e) {} },
    stats() { return { jumps: V.jumps, notch: V.notch, relaid: V.relaid, snapshot: V.snapshot || null }; },
  };
  return api;
}
