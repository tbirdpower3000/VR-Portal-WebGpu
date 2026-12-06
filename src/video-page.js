// Video, the page's side: two YouTube players, one over each eye, laid over the view and moved at every picture to where
// the drawing thread says the screen falls in that eye (src/video.js). YouTube plays only as a page of its own in a frame,
// so it cannot be drawn into the 3D picture; VR Portal's home does the same (its 12-video.js). What plays is VR Portal's
// own saved link (vrHomeVideo, pasted on its start page): a video, or a playlist; with none, a free film (Big Buck Bunny,
// from the Blender Foundation), as VR Portal does. The players start without sound (a phone will not let a page start
// sound by itself); Sound on asks for it. The second player is kept within a third of a second of the first.
// makeVideoPage({ layer, link, onState }) -> { open(half), close(), place(spots), ctl(name), resize(half), on }
//   layer: an element over the canvas, the canvas's own size and turn; onState(state): what the window says, now and then

const FIRST = 'aqz-KE-bpKQ'; // (VR Portal's own first video: Big Buck Bunny, a free film)
const PW = 854, PH = 480;    // (each player's own size in points: VR Portal's "high"; it is scaled onto the screen)
export const vidId = (text) => { const t = String(text || '').trim(), m = /(?:[?&]v=|youtu\.be\/|\/embed\/|\/shorts\/|\/live\/)([\w-]{11})/.exec(t); return m ? m[1] : /^[\w-]{11}$/.test(t) ? t : ''; }; /* (VR Portal's, word for word in effect) */
export const vidList = (text) => { const m = /[?&]list=([\w-]{10,})/.exec(String(text || '')); return m ? m[1] : ''; };

function withYT() {
  if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
  return new Promise((res, rej) => {
    const was = window.onYouTubeIframeAPIReady; window.onYouTubeIframeAPIReady = () => { if (was) try { was(); } catch (e) {} res(window.YT); };
    if (!document.getElementById('ytApi')) { const s = document.createElement('script'); s.id = 'ytApi'; s.src = 'https://www.youtube.com/iframe_api'; s.onerror = () => rej(new Error('YouTube could not be reached')); document.head.appendChild(s); }
    setTimeout(() => rej(new Error('YouTube did not answer')), 20000);
  });
}

export function makeVideoPage(o) {
  const V = { on: false, players: [], holds: [], ready: 0, playing: false, sound: false, title: '', err: '', half: 0.56, timer: 0, opened: 0 };
  const tell = () => { const a = V.players[0]; let t = 0, d = 0; try { if (a && a.getCurrentTime) { t = a.getCurrentTime() || 0; d = a.getDuration() || 0; } } catch (e) {}
    o.onState({ ready: V.ready, playing: V.playing, sound: V.sound, title: V.title, err: V.err, t, d, link: !!(vidId(o.link()) || vidList(o.link())) }); };
  const api = {
    get on() { return V.on; }, state: V,
    async open(half) {
      if (V.on) return; V.on = true; V.opened++; V.err = ''; V.ready = 0; V.playing = false; V.sound = false; V.title = ''; if (half) V.half = half;
      const link = o.link(), list = vidList(link), id = vidId(link) || (list ? '' : FIRST);
      for (let i = 0; i < 2; i++) { const eye = document.createElement('div'), hold = document.createElement('div'), slot = document.createElement('div');
        eye.style.cssText = 'position:absolute;top:0;bottom:0;width:50%;overflow:hidden;left:' + (i ? '50%' : '0'); /* (each player kept to its own eye's half) */
        hold.style.cssText = 'position:absolute;left:0;top:0;width:' + PW + 'px;height:' + PH + 'px;transform-origin:50% 50%;visibility:hidden;background:#000;border-radius:6px;overflow:hidden;pointer-events:none;will-change:transform';
        hold.appendChild(slot); eye.appendChild(hold); o.layer.appendChild(eye); V.holds.push({ eye, hold, slot }); }
      tell();
      let YT; try { YT = await withYT(); } catch (e) { V.err = 'The video could not start: ' + e.message + '.'; tell(); return; }
      if (!V.on) return;
      V.holds.forEach((H, i) => {
        const pv = { autoplay: 1, mute: 1, playsinline: 1, controls: 0, rel: 0, modestbranding: 1, iv_load_policy: 3, disablekb: 1 }; if (list) { pv.listType = 'playlist'; pv.list = list; }
        const p = new YT.Player(H.slot, { width: PW, height: PH, videoId: id || undefined, playerVars: pv, events: {
          onReady: () => { V.ready++; try { p.mute(); p.playVideo(); } catch (e) {} if (i === 0) { try { const d = p.getVideoData && p.getVideoData(); V.title = (d && d.title) || ''; } catch (e) {} } tell(); },
          onStateChange: (e) => { if (i === 0) { V.playing = e.data === 1; try { const d = p.getVideoData && p.getVideoData(); if (d && d.title) V.title = d.title; } catch (x) {} tell(); } },
          onError: (e) => { V.err = 'YouTube would not play this video (' + e.data + ').'; tell(); } } });
        V.players.push(p);
      });
      // the second player kept with the first, and the window told how far through it is
      V.timer = setInterval(() => { const [a, b] = V.players; try { if (a && b && a.getCurrentTime && b.getCurrentTime && Math.abs(a.getCurrentTime() - b.getCurrentTime()) > 0.33) b.seekTo(a.getCurrentTime(), true); } catch (e) {} tell(); }, 1000);
    },
    close() { if (!V.on) return; V.on = false; clearInterval(V.timer); V.players.forEach((p) => { try { p.destroy(); } catch (e) {} }); V.holds.forEach((H) => H.eye.remove()); V.players = []; V.holds = []; V.ready = 0; V.playing = false; },
    resize(half) { V.half = half; },
    // where each eye's player goes: its middle, its width in the canvas's points, its tilt (from the drawing thread)
    place(spots) {
      if (!V.on || !spots) return;
      V.holds.forEach((H, i) => { const s = spots[i], show = !!(s && s.show) && V.ready > i, vis = show ? 'visible' : 'hidden';
        if (H.hold.style.visibility !== vis) H.hold.style.visibility = vis;
        if (show) H.hold.style.transform = 'translate(' + (s.x - (i ? H.eye.offsetWidth : 0) - PW / 2).toFixed(1) + 'px,' + (s.y - PH / 2).toFixed(1) + 'px) rotate(' + s.roll + 'rad) scale(' + (s.w / PW).toFixed(4) + ')'; });
    },
    ctl(name) {
      const a = V.players[0]; if (!a || !a.playVideo) return;
      const all = (f) => V.players.forEach((p) => { try { f(p); } catch (e) {} });
      if (name === 'play') { if (V.playing) all((p) => p.pauseVideo()); else all((p) => p.playVideo()); }
      else if (name === 'back') { const t = Math.max(0, a.getCurrentTime() - 10); all((p) => p.seekTo(t, true)); }
      else if (name === 'fwd') { const t = a.getCurrentTime() + 10; all((p) => p.seekTo(t, true)); }
      else if (name === 'sound') { V.sound = !V.sound; if (V.sound) { try { a.unMute(); a.setVolume(100); a.playVideo(); } catch (e) {} } else { try { a.mute(); } catch (e) {} } } /* (the sound from the first player only: two would echo) */
      else if (name === 'next') { if (vidList(o.link())) all((p) => p.nextVideo()); else all((p) => p.seekTo(0, true)); }
      tell();
    },
  };
  return api;
}
