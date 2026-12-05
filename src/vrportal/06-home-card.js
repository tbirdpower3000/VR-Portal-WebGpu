  // ---------- one tile's picture: an excerpt, word for word, of VR Portal's 06-home.js (lines 12 to 75, at commit 8f216fa) ----------
  // card(app) draws a tile's picture in the style in use; outlineTex() the outline of the tile aimed at. VR Portal keeps
  // them inside VRE.home; here they are taken out alone, unchanged, and handed on as VRE.card, VRE.outlineTex and
  // VRE.outlineReset (the outline is kept once made: a new style needs a new one). Only these four lines are not VR Portal's.
  {
    const card = (app) => {
      // a tile carries only what can be read at a glance: its sign, and its name in letters over two degrees tall
      const c = document.createElement('canvas'); c.width = 600; c.height = 420;
      const x = c.getContext('2d'), rr = (a, b, w, h, r) => { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); };
      // Glass, as far as a phone can afford it (2.31.0; after Apple's and Google's guidance for things that float in a
      // room: see-through before solid, round before square, a light rim and a soft shadow for depth). The room is not
      // blurred behind it: that would be a second pass over the camera's picture at every frame. It is tinted, lit from
      // above and rimmed, and the words carry their own faint shadow so they stand clear of a bright room.
      // (the colours, corners, rim and shadow come from the style in use: see VRE.styles)
      const T = VRE.style.tile, IN = T.inset || 16, CW = 600 - IN * 2, CH = 420 - IN * 2 - 6, RAD = T.rad, tint = VRE.styleTint(app);
      const BOX = { a: IN, b: IN, w: CW, h: CH, r: RAD, rr }, TL = VRE.tileLayers; /* (2.65.0: the tile's ground in more layers: 27-tile.js) */
      if (TL) TL.contact(x, T, BOX);
      x.save(); x.shadowColor = T.shadow[0]; x.shadowBlur = T.shadow[1]; x.shadowOffsetY = T.shadow[2]; rr(IN, IN, CW, CH, RAD); x.fillStyle = T.shadow[3]; x.fill(); x.restore();
      const body = T.body(app), g = x.createLinearGradient(0, IN, 0, IN + CH);
      g.addColorStop(0, body[0]); g.addColorStop(1, body[1]);
      rr(IN, IN, CW, CH, RAD); x.fillStyle = g; x.fill();
      if (T.sheen) { x.save(); x.clip(); const sheen = x.createLinearGradient(0, IN, 0, IN + CH * 0.5); sheen.addColorStop(0, 'rgba(255,255,255,' + T.sheen + ')'); sheen.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = sheen; x.fillRect(IN, IN, CW, CH * 0.5); x.restore(); }
      if (TL) TL.under(x, app, T, BOX, T.layout === 'big' ? IN + CH * 0.40 : 108);
      { const rc = T.rimApp ? [tint, tint, tint] : T.rim, rim = x.createLinearGradient(0, IN, 0, IN + CH); rim.addColorStop(0, rc[0]); rim.addColorStop(0.5, rc[1]); rim.addColorStop(1, rc[2]);
        x.save(); if (T.glow) { x.shadowColor = tint; x.shadowBlur = T.glow; } rr(IN + 2, IN + 2, CW - 4, CH - 4, Math.max(2, RAD - 2)); x.lineWidth = T.rimW; x.strokeStyle = rim; x.stroke(); x.restore(); }
      if (TL) TL.over(x, T, BOX);
      if (T.layout === 'big') { // the sign leads, large; the name follows, one size and one weight for every tile
        const key = VRE.icons ? VRE.icons.keyOf(app) : '', cy = IN + CH * 0.40;
        if (T.badge && VRE.badge) VRE.badge.draw(x, app, 300, cy, 160, T.badge); /* (2.62.0: the sign in layers, with a halo and its own shadow: 26-badge.js) */ else if (!key || !VRE.icons.draw(x, key, 300, cy, T.iconSize || 1.4, T.icon(app), T.iconW)) { x.fillStyle = T.glyph; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = (/[\u0000-\u00ff]/.test(app.icon[0]) ? '700 120px ' : '120px ') + 'system-ui, sans-serif'; x.fillText(app.icon, 300, cy + 6); } // (an app with no drawing of ours keeps its own sign)
        const FACE2 = VRE.type ? VRE.type.stack : 'system-ui, sans-serif', AW2 = CW - 44, nm = T.short ? T.short(app.name) : app.name;
        x.font = T.nameWeight + ' ' + T.nameSize + 'px ' + FACE2;
        const wd2 = x.measureText(nm).width, px2 = wd2 > AW2 ? Math.max(44, Math.floor((T.nameSize * AW2) / wd2)) : T.nameSize; // (only a name too long even when shortened is set smaller)
        c.fit = px2; c.icon = key; c.label = nm; c.face = T.nameWeight + ' ' + FACE2; x.font = T.nameWeight + ' ' + px2 + 'px ' + FACE2; if (VRE.type) VRE.type.track(x, -0.01);
        x.fillStyle = T.text; x.textAlign = 'center'; x.textBaseline = 'middle'; x.shadowColor = T.textShadow; x.shadowBlur = 6; x.shadowOffsetY = 2;
        x.fillText(nm, 300, IN + CH * 0.81); x.shadowColor = 'transparent'; if (VRE.type) VRE.type.track(x, 0);
        return VRE.sharp(new THREE.CanvasTexture(c));
      }
      if (T.badge && VRE.badge) VRE.badge.draw(x, app, 300 + (T.nameShift || 0), 108, T.badge.size || 156, T.badge); /* (2.62.0: the sign as a badge in layers, standing off the tile: 26-badge.js) */
      else {
        x.fillStyle = T.disc(app); x.beginPath(); x.arc(300, 116, 72, 0, 7); x.fill();
        if (T.discHi) { const hi = x.createRadialGradient(276, 88, 6, 300, 116, 72); hi.addColorStop(0, 'rgba(255,255,255,' + T.discHi + ')'); hi.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = hi; x.fill(); }
        if (T.discRing || T.discApp) { x.save(); if (T.discApp && T.glow) { x.shadowColor = tint; x.shadowBlur = T.glow * 0.7; } x.lineWidth = T.discApp || 3; x.strokeStyle = T.discApp ? tint : T.discRing; x.stroke(); x.restore(); }
        x.fillStyle = T.glyph; x.textAlign = 'center'; x.textBaseline = 'middle';
        x.font = (/[\u0000-ÿ]/.test(app.icon[0]) ? '700 84px ' : '84px ') + 'system-ui, sans-serif'; x.fillText(app.icon, 300, 122);
      }
      x.fillStyle = T.text; x.textAlign = 'center'; x.textBaseline = 'middle';
      /* the name, in a size that fits: never squeezed sideways (a long single word is set smaller, down to 60) */
      const FACE = VRE.type ? VRE.type.stack : 'system-ui, sans-serif', AW = CW - 56 - (T.nameShift || 0) * 2, NX = 300 + (T.nameShift || 0) /* (2.70.0: a page with a margin writes its name to the right of it) */, WT = VRE.type && VRE.type.hand && VRE.type.hand.on ? '400 ' : '600 '; /* (2.68.0: the hand face's one weight) */ /* (names in semibold: the heaviest weight filled in and ran together through the lenses) */
      x.font = WT + '84px ' + FACE;
      const words = app.name.split(' '); let l1 = '', l2 = '';
      words.forEach((wd) => { if (!l2 && x.measureText((l1 + ' ' + wd).trim()).width < AW) l1 = (l1 + ' ' + wd).trim(); else l2 = (l2 + ' ' + wd).trim(); });
      const widest = Math.max(x.measureText(l1).width, x.measureText(l2).width), px = Math.max(60, Math.min(84, Math.floor((84 * AW) / Math.max(1, widest))));
      c.fit = px; c.face = WT + FACE; x.font = WT + px + 'px ' + FACE;
      x.shadowColor = T.textShadow; x.shadowBlur = 8; x.shadowOffsetY = 2;
      x.fillText(l1, NX, l2 ? 252 : 292, AW + 30); if (l2) x.fillText(l2, NX, 252 + px * 1.06, AW + 30);
      x.shadowColor = 'transparent';
      return VRE.sharp(new THREE.CanvasTexture(c));
    };
    // what you are aiming at wears an outline (after Google's guidance for glasses: an outline says "this one" more
    // plainly than a change of size, and the name on the tile does not move). One picture, shared by every tile.
    let rimTex = null;
    const outlineTex = () => {
      if (rimTex) return rimTex;
      const c = document.createElement('canvas'); c.width = 600; c.height = 420;
      const x = c.getContext('2d'), IN = VRE.style.tile.inset || 16, CW = 600 - IN * 2, CH = 420 - IN * 2 - 6, RAD = VRE.style.tile.rad, OL = VRE.style.tile.outline;
      x.beginPath(); x.moveTo(IN + RAD, IN); x.arcTo(IN + CW, IN, IN + CW, IN + CH, RAD); x.arcTo(IN + CW, IN + CH, IN, IN + CH, RAD); x.arcTo(IN, IN + CH, IN, IN, RAD); x.arcTo(IN, IN, IN + CW, IN, RAD); x.closePath();
      x.shadowColor = OL[1]; x.shadowBlur = 12; x.lineWidth = 9; x.strokeStyle = OL[0]; x.stroke();
      return (rimTex = VRE.sharp(new THREE.CanvasTexture(c)));
    };
    VRE.card = card; VRE.outlineTex = outlineTex; VRE.outlineReset = () => { rimTex = null; };
  }
