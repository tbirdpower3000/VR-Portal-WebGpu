// ---------- VR Portal's Video: what plays next (its 12-video.js lines 25-151), an excerpt, word for word ----------
// The choosing of the next video from the owner's YouTube key and what has been watched (the profile, vrHomeTaste),
// kept on the phone. Only these three header lines are not VR Portal's. Run with new Function('VRE', this + 'return REC'):
    const REC = (() => {
      const key = () => String(VRE.store.get('vrHomeYtKey', '') || '').trim();
      const T = Object.assign({ ch: {}, words: {}, seen: [], pool: [], fetched: {} }, VRE.store.get('vrHomeTaste', {}));
      let gen = 0; // (counts each forgetting: an answer from YouTube that arrives after the profile was cleared or replaced is dropped)
      const st = { calls: 0, err: '', cur: null }, session = {}; // (session: what has played in this visit, so nothing comes round twice)
      const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
      const save = () => {
        T.seen = T.seen.slice(-400); T.pool = T.pool.filter((v) => !v.bad).slice(-250);
        const w = Object.keys(T.words); if (w.length > 300) w.sort((a, b) => Math.abs(T.words[a]) - Math.abs(T.words[b])).slice(0, w.length - 300).forEach((k) => delete T.words[k]);
        VRE.store.set('vrHomeTaste', T);
      };
      const api = async (path, q) => {
        st.calls++;
        const r = await fetch('https://www.googleapis.com/youtube/v3/' + path + '?' + new URLSearchParams(Object.assign({ key: key() }, q)));
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error((j.error && j.error.message) || 'YouTube answered ' + r.status);
        return j;
      };
      const wordsOf = (title) => [...new Set(String(title || '').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 3))].slice(0, 12);
      const chOf = (id, name) => { const c = (T.ch[id] = T.ch[id] || { name: name || '', w: 0, follow: false }); if (name && !c.name) c.name = name; return c; };
      const add = (v) => { if (v.id && !T.pool.some((p) => p.id === v.id)) T.pool.push(v); };
      const fresh = () => T.pool.filter((v) => !v.bad && T.seen.indexOf(v.id) < 0);
      function score(v, now) {
        const c = T.ch[v.ch] || { w: 0, follow: false }, age = (now - (Date.parse(v.at || '') || 0)) / 864e5;
        let s = (c.follow ? 2 : 0) + c.w + (age >= 0 && age < 30 ? 1 - age / 30 : 0);
        wordsOf(v.title).forEach((w) => (s += (T.words[w] || 0) * 0.5));
        if (v.ord != null) s += 3 - Math.min(2.5, v.ord * 0.02); // (from the playlist the owner pasted: in its own order, and ahead of what was merely found)
        return s;
      }
      function pick(now, chance) {
        let list = fresh().map((v) => [score(v, now), v]).sort((a, b) => b[0] - a[0]);
        // nothing new is lined up (always so without a key, once the profile's own links are used up): then something
        // from the profile that went down well before and has not played in this visit
        if (!list.length) list = T.pool.filter((v) => !v.bad && !session[v.id]).map((v) => [score(v, now), v]).filter((r) => r[0] >= 0).sort((a, b) => b[0] - a[0]);
        if (!list.length) return null;
        const top = list.slice(0, 3);
        return (chance < 1 / 7 && top.length > 1 ? top[1 + Math.floor(chance * 7 * (top.length - 1))] : top[0])[1];
      }
      async function fill(seedId) {
        const now = Date.now(), g = gen, stale = () => g !== gen;
        try {
          let seed = null;
          if (seedId) {
            const known = T.pool.find((v) => v.id === seedId);
            if (known) seed = known;
            else {
              const j = await api('videos', { part: 'snippet', id: seedId }), s = j.items && j.items[0] && j.items[0].snippet;
              if (stale()) return st;
              if (s) { seed = { id: seedId, ch: s.channelId, chName: s.channelTitle, title: s.title, at: s.publishedAt }; add(seed); }
            }
            if (seed) chOf(seed.ch, seed.chName).follow = true; // the creator of a video the owner chose is followed
          }
          const follows = Object.keys(T.ch).filter((id) => T.ch[id].follow).sort((a, b) => T.ch[b].w - T.ch[a].w).slice(0, 6);
          for (const id of follows) {
            if (now - (T.fetched[id] || 0) < 6 * 36e5 || !/^UC/.test(id)) continue;
            const j = await api('playlistItems', { part: 'snippet', playlistId: 'UU' + id.slice(2), maxResults: 25 }); // (a channel's uploads list has the channel's own id with UU for UC)
            if (stale()) return st;
            (j.items || []).forEach((it) => { const s = it.snippet || {}; add({ id: s.resourceId && s.resourceId.videoId, ch: id, chName: s.channelTitle, title: s.title, at: s.publishedAt }); });
            T.fetched[id] = now;
          }
          if (seed && (now - (T.fetched.search || 0) > 12 * 36e5 || fresh().length < 8)) {
            const q = wordsOf(seed.title).slice(0, 4).join(' ') || seed.chName || '';
            if (q) {
              const j = await api('search', { part: 'snippet', type: 'video', videoEmbeddable: 'true', maxResults: 15, q });
              if (stale()) return st;
              (j.items || []).forEach((it) => { const s = it.snippet || {}; chOf(s.channelId, s.channelTitle); add({ id: it.id && it.id.videoId, ch: s.channelId, chName: s.channelTitle, title: s.title, at: s.publishedAt }); });
              T.fetched.search = now;
            }
          }
          st.err = '';
        } catch (e) { st.err = String((e && e.message) || e).slice(0, 120); }
        if (!stale()) save();
        return st;
      }
      function began(v) { st.cur = v; session[v.id] = true; add(v); v.last = new Date().toISOString().slice(0, 10); if (T.seen.indexOf(v.id) < 0) T.seen.push(v.id); save(); }
      // what the player itself says about the video now playing (its name, who made it): all there is to go on without a key
      function meta(title, author) {
        const v = st.cur; if (!v || (v.title && v.ch)) return false;
        if (!v.title && title) v.title = title;
        if (!v.ch && author) { v.ch = 'name:' + author; v.chName = author; chOf(v.ch, author); }
        save(); return true;
      }
      // ---- the profile as a text file: what has been watched, what is followed, what is lined up; plain, and editable ----
      function toText() {
        const now = Date.now(), L = ['VR Portal video profile', '# Saved ' + new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC. A plain text file: you may read and edit it.',
          '# To line up more videos, add YouTube links at the end, one to a line, and load the file again.', '#', '# channel | points | follow or - | name | id'];
        Object.keys(T.ch).sort((a, b) => (T.ch[b].follow - T.ch[a].follow) || T.ch[b].w - T.ch[a].w).forEach((id) => { const c = T.ch[id]; L.push(['channel', (+c.w.toFixed(1)), c.follow ? 'follow' : '-', (c.name || '').replace(/\|/g, '/'), id].join(' | ')); });
        L.push('#', '# What would play next, as things stand:');
        fresh().map((v) => [score(v, now), v]).sort((a, b) => b[0] - a[0]).slice(0, 8).forEach((r, i) => L.push('#   ' + (i + 1) + '. ' + (r[1].title || r[1].id) + (r[1].chName ? ' (' + r[1].chName + ')' : '') + '  [' + r[0].toFixed(1) + ' points]'));
        L.push('#', '# video | seen or new | id | channel id | date | title');
        T.pool.filter((v) => !v.bad).forEach((v) => L.push(['video', T.seen.indexOf(v.id) >= 0 ? 'seen' : 'new', v.id, v.ch || '', (v.last || v.at || '').slice(0, 10), (v.title || '').replace(/\n/g, ' ')].join(' | ')));
        L.push('#', '# word | points | word (words from the names of videos, and how they have gone down)');
        Object.keys(T.words).sort((a, b) => Math.abs(T.words[b]) - Math.abs(T.words[a])).slice(0, 60).forEach((w) => L.push(['word', +T.words[w].toFixed(1), w].join(' | ')));
        L.push('#', '# Add YouTube links below, one to a line:');
        return L.join('\n') + '\n';
      }
      function fromText(text) {
        const got = { channels: 0, videos: 0, words: 0, links: 0 };
        forget();
        String(text || '').split(/\r?\n/).forEach((line) => {
          const t = line.trim(); if (!t || t[0] === '#' || /^VR Portal video profile/i.test(t)) return;
          const p = t.split('|').map((x) => x.trim());
          if (p[0] === 'channel' && p.length >= 5 && p[4]) { T.ch[p[4]] = { name: p[3], w: clamp(+p[1] || 0, -6, 6), follow: p[2] === 'follow' }; got.channels++; }
          else if (p[0] === 'video' && p.length >= 6 && /^[\w-]{11}$/.test(p[2])) { add({ id: p[2], ch: p[3], chName: (T.ch[p[3]] || {}).name || '', at: p[4], last: p[4], title: p.slice(5).join(' | ') }); if (p[1] === 'seen') T.seen.push(p[2]); got.videos++; }
          else if (p[0] === 'word' && p.length >= 3 && p[2]) { T.words[p[2].toLowerCase()] = clamp(+p[1] || 0, -3, 3); got.words++; }
          else { const id = vidId(t); if (id && !T.pool.some((v) => v.id === id)) { add({ id, ch: '', title: '', at: '' }); got.links++; } }
        });
        save();
        return got;
      }
      // how the last one went: 'end' (it played out), 'skip' (Next), 'more', 'less', 'bad' (it would not play); frac: how much of it was watched
      function went(how, frac) {
        const v = st.cur; if (!v || !v.ch) return 0;
        if (how === 'bad') { v.bad = true; save(); return 0; }
        const c = chOf(v.ch, v.chName), d = how === 'more' ? 2 : how === 'less' ? -3 : frac >= 0.7 ? 1 : frac < 0.3 ? -1 : 0;
        c.w = clamp(c.w + d, -6, 6);
        if (how === 'more') c.follow = true; if (how === 'less') c.follow = false;
        wordsOf(v.title).forEach((w) => (T.words[w] = clamp((T.words[w] || 0) + d * 0.3, -3, 3)));
        save();
        return d;
      }
      function forget() { gen++; T.ch = {}; T.words = {}; T.seen = []; T.pool = []; T.fetched = {}; st.cur = null; Object.keys(session).forEach((k) => delete session[k]); save(); }
      const summary = () => { const f = Object.keys(T.ch).filter((id) => T.ch[id].follow).map((id) => T.ch[id].name || id); return (f.length ? 'Following: ' + f.slice(0, 8).join(', ') + '. ' : '') + fresh().length + ' videos lined up.'; };
      // the videos of a playlist, in its order (ids are all the player gives; names come as each is played)
      function addList(listId, ids) { let n = 0; (ids || []).slice(0, 200).forEach((id, i) => { if (!/^[\w-]{11}$/.test(id)) return; const had = T.pool.find((v) => v.id === id); if (had) { had.ord = i; had.list = listId; } else { T.pool.push({ id, ch: '', title: '', at: '', ord: i, list: listId }); n++; } }); T.fetched['list:' + listId] = Date.now(); save(); return n; }
      return { on: () => !!key(), T, st, fill, pick, began, went, meta, score, fresh, forget, summary, wordsOf, toText, fromText, addList };
    })();
