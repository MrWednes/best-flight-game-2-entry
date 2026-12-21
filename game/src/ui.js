// Emberline — HUD, mission map menu, results.
// The HUD answers three questions at a glance: how much water, how much
// fire, which way is the wind pushing it — plus altitude/speed/heading.
'use strict';
window.EMB = window.EMB || {};

EMB.UI = (function () {
  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function panel(ctx, x, y, w, h, alpha) {
    ctx.fillStyle = 'rgba(10,16,26,' + (alpha == null ? 0.62 : alpha) + ')';
    rr(ctx, x, y, w, h, 10); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1; ctx.stroke();
  }
  function text(ctx, str, x, y, size, colour, align, weight) {
    ctx.font = (weight || 700) + ' ' + size + 'px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = align || 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillText(str, x + 1.5, y + 1.5);
    ctx.fillStyle = colour || '#ffffff';
    ctx.fillText(str, x, y);
  }
  function bar(ctx, x, y, w, h, frac, colour, back) {
    ctx.fillStyle = back || 'rgba(255,255,255,0.18)';
    rr(ctx, x, y, w, h, h / 2); ctx.fill();
    const fw = Math.max(0, Math.min(1, frac)) * w;
    if (fw > 2) {
      ctx.fillStyle = colour;
      rr(ctx, x, y, fw, h, h / 2); ctx.fill();
    }
  }
  function fmtTime(sec) {
    sec = Math.max(0, Math.ceil(sec));
    return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
  }
  function stars(ctx, x, y, n, size) {
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i < n ? '#ffc21f' : 'rgba(255,255,255,0.28)';
      ctx.font = size + 'px sans-serif';
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText('★', x + i * size * 0.95, y);
    }
  }

  // ---- HUD ------------------------------------------------------------------
  function drawCompass(ctx, W, G) {
    const w = Math.min(420, W * 0.36), x = W / 2 - w / 2, y = 14;
    panel(ctx, x, y, w, 34, 0.55);
    const hdg = ((G.plane.heading * 180 / Math.PI) % 360 + 360) % 360;
    const pxPerDeg = w / 120;
    ctx.save();
    rr(ctx, x, y, w, 34, 10); ctx.clip();
    for (let d = -70; d <= 70; d += 15) {
      const deg = ((Math.round((hdg + d) / 15) * 15) % 360 + 360) % 360;
      const off = ((deg - hdg + 540) % 360) - 180;
      const sx = W / 2 + off * pxPerDeg;
      const label = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' }[deg];
      if (label) text(ctx, label, sx, y + 17, 15, label === 'N' ? '#ffd97a' : '#dfe9f2', 'center');
      else {
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.fillRect(sx, y + 22, 1.6, 7);
      }
    }
    ctx.restore();
    ctx.fillStyle = '#ffc21f';
    ctx.beginPath();
    ctx.moveTo(W / 2 - 6, y + 2); ctx.lineTo(W / 2 + 6, y + 2); ctx.lineTo(W / 2, y + 11);
    ctx.closePath(); ctx.fill();
  }

  function drawMinimap(ctx, x, y, w, h, G) {
    panel(ctx, x, y, w, h, 0.6);
    const L = EMB.LAYOUT, range = 950;
    const mx = (wx) => x + w / 2 + (wx / range) * (w / 2);
    const my = (wz) => y + h / 2 - ((wz - 160) / range) * (h / 2);
    // Lake and town.
    ctx.fillStyle = 'rgba(70,160,230,0.9)';
    ctx.beginPath();
    ctx.ellipse(mx(L.lake.x), my(L.lake.z), L.lake.rx / range * w / 2, L.lake.rz / range * h / 2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(240,230,205,0.95)';
    ctx.beginPath();
    ctx.arc(mx(L.town.x), my(L.town.z), Math.min(14, Math.max(4, L.town.r / range * w / 2)), 0, Math.PI * 2);
    ctx.fill();
    text(ctx, 'TOWN', mx(L.town.x), my(L.town.z), 9, '#3a3428', 'center');
    text(ctx, 'LAKE', mx(L.lake.x), my(L.lake.z), 9, '#eaf6ff', 'center');
    // Fires pulse.
    for (const f of G.fires) {
      if (f.hp <= 0) continue;
      const r = 3.5 + Math.sin(G.time * 5 + f.phase) * 1.2 + (f.hp / f.maxHp) * 3;
      ctx.fillStyle = '#ff7a1f';
      ctx.beginPath(); ctx.arc(mx(f.x), my(f.z), r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffd23e';
      ctx.beginPath(); ctx.arc(mx(f.x), my(f.z), r * 0.45, 0, Math.PI * 2); ctx.fill();
    }
    // Retardant strips and ground crews on the minimap.
    ctx.strokeStyle = '#e8543a';
    ctx.lineWidth = 3;
    for (const seg of G.retardant || []) {
      ctx.beginPath();
      ctx.moveTo(mx(seg.x1), my(seg.z1));
      ctx.lineTo(mx(seg.x2), my(seg.z2));
      ctx.stroke();
    }
    ctx.fillStyle = '#ff5a4a';
    for (const tk of G.scenery.trucks || []) {
      ctx.fillRect(mx(tk.x) - 2, my(tk.z) - 2, 4, 4);
    }
    // Wingman marker.
    if (G.wingman) {
      ctx.fillStyle = '#7dd8ff';
      ctx.beginPath(); ctx.arc(mx(G.wingman.x), my(G.wingman.z), 4, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.2; ctx.stroke();
    }
    // Plane arrow.
    const px = mx(G.plane.x), py = my(G.plane.z);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(G.plane.heading);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -8); ctx.lineTo(5.5, 6); ctx.lineTo(0, 3); ctx.lineTo(-5.5, 6);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.restore();
  }

  function drawHUD(ctx, W, H, G) {
    const p = G.plane, type = G.planeType;
    const s = Math.min(1.15, H / 720);

    // Flight instruments, top-left.
    panel(ctx, 16, 14, 196 * s, 92 * s, 0.58);
    const alt = Math.max(0, Math.round(p.y));
    const spd = Math.round(p.speed * 2.45);
    const hdg = Math.round(((p.heading * 180 / Math.PI) % 360 + 360) % 360);
    text(ctx, 'ALT', 30, 36 * s, 13 * s, '#9fc6e8');
    text(ctx, alt + ' m', 78 * s, 36 * s, 21 * s, '#ffffff');
    text(ctx, 'SPD', 30, 62 * s, 13 * s, '#9fc6e8');
    text(ctx, spd + ' km/h', 78 * s, 62 * s, 21 * s, '#ffffff');
    text(ctx, 'HDG', 30, 88 * s, 13 * s, '#9fc6e8');
    text(ctx, String(hdg).padStart(3, '0') + '°', 78 * s, 88 * s, 21 * s, '#ffffff');

    drawCompass(ctx, W, G);

    // Timer and score, top-right, minimap under them.
    panel(ctx, W - 212 * s, 14, 196 * s, 62 * s, 0.58);
    text(ctx, 'TIME', W - 196 * s, 34 * s, 12 * s, '#9fc6e8');
    text(ctx, fmtTime(G.timer), W - 140 * s, 34 * s, 22 * s,
      G.timer < 30 && !G.mission.forgiving ? '#ff7a6a' : '#ffffff');
    text(ctx, 'SCORE', W - 196 * s, 60 * s, 12 * s, '#9fc6e8');
    text(ctx, String(G.score), W - 140 * s, 60 * s, 20 * s, '#ffd97a');
    drawMinimap(ctx, W - 212 * s, 86 * s, 196 * s, 132 * s, G);

    // Water tank, bottom-left: the resource the whole game turns on.
    const tw = 300 * s, tx = 16, ty = H - 96 * s;
    panel(ctx, tx, ty, tw, 80 * s, 0.62);
    text(ctx, '💧 WATER TANK', tx + 16, ty + 20 * s, 15 * s, '#a8dcff');
    text(ctx, Math.round(p.water) + ' / ' + type.tank, tx + tw - 16, ty + 20 * s, 16 * s, '#ffffff', 'right');
    bar(ctx, tx + 16, ty + 36 * s, tw - 32, 20 * s, p.water / type.tank,
      G.scooping ? '#7dd8ff' : '#2e9be6');
    text(ctx, G.scooping ? 'SCOOPING… hold her low and steady'
      : p.water > type.tank * 0.15 ? 'SPACE drop water · X retardant line (30)'
      : 'Tank low — skim the lake to refill',
      tx + 16, ty + 68 * s, 13.5 * s, G.scooping ? '#aef' : '#cfe3f2');

    // Fire / town / wind, bottom-right.
    const fw = 300 * s, fx = W - fw - 16, fy = H - 118 * s;
    panel(ctx, fx, fy, fw, 102 * s, 0.62);
    const fireFrac = G.fireTotal > 0 ? G.fireLeft / G.fireTotal : 0;
    text(ctx, '🔥 FIRE LEFT', fx + 16, fy + 18 * s, 14 * s, '#ffb37a');
    text(ctx, Math.round(fireFrac * 100) + '%', fx + fw - 16, fy + 18 * s, 16 * s, '#ffffff', 'right');
    bar(ctx, fx + 16, fy + 30 * s, fw - 32, 15 * s, fireFrac, '#f5821f');
    text(ctx, '🏠 TOWN', fx + 16, fy + 58 * s, 14 * s, '#b8e6b0');
    text(ctx, Math.round(G.townHp) + '%', fx + fw - 16, fy + 58 * s, 16 * s,
      G.townHp < 35 ? '#ff7a6a' : '#ffffff', 'right');
    bar(ctx, fx + 16, fy + 70 * s, fw - 32, 15 * s, G.townHp / 100,
      G.townHp < 35 ? '#e64a3a' : '#58b368');
    // Wind arrow: points where the wind (and fire) is heading, relative up = north.
    const wx = fx + fw - 108 * s, wy = fy + 18 * s;
    ctx.save();
    ctx.translate(wx, wy);
    ctx.rotate(G.mission.windDir * Math.PI / 180);
    ctx.fillStyle = '#ffd97a';
    ctx.beginPath();
    ctx.moveTo(0, -10 * s); ctx.lineTo(5 * s, 4 * s); ctx.lineTo(0, 1 * s); ctx.lineTo(-5 * s, 4 * s);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    text(ctx, 'WIND ' + G.mission.windSpeed, wx - 16 * s, fy + 18 * s, 12 * s, '#ffd97a', 'right');

    // Hull, bottom-centre-left.
    panel(ctx, 12, H - 132 * s, 232 * s, 24 * s, 0.45);
    text(ctx, 'HULL', 22, H - 119 * s, 12 * s, '#c8d4e2');
    bar(ctx, 70 * s, H - 125 * s, 158 * s, 11 * s, p.hull / 100,
      p.hull < 35 ? '#e64a3a' : '#9fc6e8', 'rgba(10,16,26,0.55)');

    // Combo + wingman status, under the instruments.
    if (G.combo >= 2) {
      panel(ctx, 16, 114 * s, 238 * s, 34 * s, 0.6);
      text(ctx, '🔥 COMBO ×' + G.combo, 30, 131 * s, 17 * s, '#ffd23e');
      text(ctx, '+' + G.combo * 25 + '/drop', 240 * s, 131 * s, 13 * s, '#ffe2b8', 'right');
    }
    if (G.wingman) {
      const wy = (G.combo >= 2 ? 156 : 114) * s;
      panel(ctx, 16, wy, 238 * s, 34 * s, 0.5);
      text(ctx, '✈ JUNIPER', 30, wy + 17 * s, 12.5 * s, '#a8dcff');
      text(ctx, G.wingman.state === 'toLake' ? 'refilling' : 'on the line',
        240 * s, wy + 17 * s, 12.5 * s, '#ffffff', 'right');
    }

    // Objective prompt pill, upper centre.
    if (G.prompt) {
      ctx.font = '700 ' + Math.round(19 * s) + 'px "Segoe UI", system-ui, sans-serif';
      const pw = ctx.measureText(G.prompt).width + 44;
      panel(ctx, W / 2 - pw / 2, 58 * s, pw, 38 * s, 0.66);
      text(ctx, G.prompt, W / 2, 78 * s, 19 * s, '#ffffff', 'center');
    }
    // Flash message (PERFECT DROP! etc).
    if (G.flash && G.flashT > 0) {
      const a = Math.min(1, G.flashT / 0.5);
      ctx.globalAlpha = a;
      text(ctx, G.flash, W / 2, H * 0.34, 40 * s, G.flashColour || '#ffd23e', 'center', 900);
      ctx.globalAlpha = 1;
    }
    // Stall / low warnings.
    if (G.warning) {
      text(ctx, '⚠ ' + G.warning, W / 2, H * 0.42, 22 * s, '#ff8a70', 'center', 900);
    }
  }

  // ---- menu -----------------------------------------------------------------
  function menuLayout(W, H) {
    const margin = Math.max(18, W * 0.03);
    const gridW = W - margin * 2;
    const cardW = (gridW - 4 * 12) / 5;
    const cardH = Math.min(116, H * 0.163);
    const top = H * 0.228;
    const cards = EMB.MISSIONS.map((m, i) => ({
      x: margin + (i % 5) * (cardW + 12),
      y: top + Math.floor(i / 5) * (cardH + 12),
      w: cardW, h: cardH,
    }));
    const planeY = top + 2 * (cardH + 12) + 14;
    const planeW = (gridW * 0.62 - 2 * 12) / 3;
    const planes = EMB.PLANES.map((p, i) => ({
      x: margin + i * (planeW + 12), y: planeY, w: planeW, h: Math.min(104, H * 0.145),
    }));
    const start = {
      x: margin + gridW * 0.65, y: planeY, w: gridW * 0.35, h: Math.min(104, H * 0.145),
    };
    return { cards, planes, start, margin };
  }

  function drawMenu(ctx, W, H, G, progress) {
    // Dim the live demo scene behind the panels.
    ctx.fillStyle = 'rgba(8,12,20,0.42)';
    ctx.fillRect(0, 0, W, H);
    const s = Math.min(1.1, H / 720);

    text(ctx, 'EMBERLINE', W / 2, H * 0.062, 54 * s, '#ffffff', 'center', 900);
    text(ctx, 'AERIAL FIREFIGHTING', W / 2, H * 0.062 + 40 * s, 19 * s, '#ffb37a', 'center', 800);
    text(ctx, 'Skim the lake · dive and drop · paint retardant lines · keep the town alive',
      W / 2, H * 0.062 + 68 * s, 16.5 * s, '#e6f0f8', 'center', 600);
    // Feature badges: what this version adds, readable at a glance.
    const badges = ['10 MISSIONS', '3 SCOOPERS', 'AI WINGMAN', 'RETARDANT LINES', 'GROUND CREWS', 'DAY → NIGHT'];
    ctx.font = '800 ' + Math.round(12.5 * s) + 'px "Segoe UI", system-ui, sans-serif';
    let bx = W / 2 - badges.reduce((a, b) => a + ctx.measureText(b).width + 30 * s, 0) / 2;
    for (const b of badges) {
      const bw = ctx.measureText(b).width + 22 * s;
      panel(ctx, bx, H * 0.062 + 84 * s, bw, 24 * s, 0.55);
      text(ctx, b, bx + bw / 2, H * 0.062 + 96 * s, 12.5 * s, '#ffd97a', 'center', 800);
      bx += bw + 8 * s;
    }
    const totalStars = progress.stars.reduce((a, b) => a + b, 0);
    text(ctx, '★ ' + totalStars + ' / 30', W - 26, 34 * s, 20 * s, '#ffc21f', 'right', 900);

    const lay = menuLayout(W, H);
    EMB.MISSIONS.forEach((m, i) => {
      const c = lay.cards[i];
      const unlocked = i === 0 || progress.stars[i - 1] > 0;
      const selected = i === G.missionIdx;
      panel(ctx, c.x, c.y, c.w, c.h, selected ? 0.88 : 0.72);
      if (selected) {
        ctx.strokeStyle = '#ffb347'; ctx.lineWidth = 2.6;
        rr(ctx, c.x, c.y, c.w, c.h, 10); ctx.stroke();
      }
      const pal = EMB.PALETTES[m.palette];
      ctx.fillStyle = pal.skyTop;
      rr(ctx, c.x + 8, c.y + 8, c.w - 16, 30 * s, 6); ctx.fill();
      ctx.fillStyle = pal.grass;
      ctx.fillRect(c.x + 8, c.y + 8 + 20 * s, c.w - 16, 10 * s);
      ctx.fillStyle = pal.water;
      ctx.beginPath();
      ctx.ellipse(c.x + c.w * 0.2, c.y + 8 + 25 * s, c.w * 0.15, 5.5 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(240,230,205,0.95)';
      for (let hh = 0; hh < 4; hh++) {
        ctx.fillRect(c.x + c.w * (0.8 + hh * 0.045), c.y + 8 + (22 - (hh % 2) * 5) * s, 5 * s, 7 * s);
      }
      const fx0 = 0.48 + (m.seed % 5) * 0.035;
      ctx.fillStyle = '#f5821f';
      ctx.beginPath();
      ctx.moveTo(c.x + c.w * fx0, c.y + 8 + 30 * s);
      ctx.lineTo(c.x + c.w * (fx0 + 0.07), c.y + 8 + 7 * s);
      ctx.lineTo(c.x + c.w * (fx0 + 0.14), c.y + 8 + 30 * s);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffc21f';
      ctx.beginPath();
      ctx.moveTo(c.x + c.w * (fx0 + 0.035), c.y + 8 + 30 * s);
      ctx.lineTo(c.x + c.w * (fx0 + 0.07), c.y + 8 + 16 * s);
      ctx.lineTo(c.x + c.w * (fx0 + 0.105), c.y + 8 + 30 * s);
      ctx.closePath(); ctx.fill();
      text(ctx, (i + 1) + '. ' + m.name, c.x + 10, c.y + 52 * s, 16.5 * s,
        unlocked ? '#ffffff' : '#8a97a5');
      text(ctx, m.place, c.x + 10, c.y + 72 * s, 13 * s, '#b9c9d8', 'left', 600);
      text(ctx, '🔥'.repeat(Math.min(3, m.diff)) + (m.diff > 3 ? '+' : ''),
        c.x + 10, c.y + c.h - 16 * s, 13 * s, '#ffb37a');
      if (progress.stars[i] > 0) stars(ctx, c.x + c.w - 58 * s, c.y + c.h - 16 * s, progress.stars[i], 17 * s);
      if (!unlocked) text(ctx, '🔒', c.x + c.w - 24, c.y + 52 * s, 18 * s, '#ffffff', 'center');
    });

    // Selected mission briefing line.
    const m = EMB.MISSIONS[G.missionIdx];
    text(ctx, m.desc + '   ·   Wind ' + m.windSpeed + ' toward ' + m.windDir + '°   ·   ' + fmtTime(m.time),
      W / 2, lay.planes[0].y - 16 * s, 15 * s, '#ffe2b8', 'center', 600);

    EMB.PLANES.forEach((p, i) => {
      const c = lay.planes[i];
      const unlocked = totalStars >= p.unlockStars;
      const selected = i === G.planeIdx;
      panel(ctx, c.x, c.y, c.w, c.h, selected ? 0.9 : 0.72);
      if (selected) {
        ctx.strokeStyle = '#7dd8ff'; ctx.lineWidth = 2.6;
        rr(ctx, c.x, c.y, c.w, c.h, 10); ctx.stroke();
      }
      // Mini plane glyph in the aircraft's colours.
      ctx.save();
      ctx.translate(c.x + 42 * s, c.y + c.h * 0.42);
      ctx.scale(s, s);
      ctx.fillStyle = p.wing;
      ctx.beginPath();
      ctx.moveTo(-34, 0); ctx.lineTo(0, -7); ctx.lineTo(34, 0); ctx.lineTo(30, 7); ctx.lineTo(-30, 7);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = p.body;
      ctx.beginPath(); ctx.ellipse(0, 0, 8, 24, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = p.accent;
      ctx.beginPath(); ctx.ellipse(-13, 16, 4, 13, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(13, 16, 4, 13, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      text(ctx, p.name, c.x + 86 * s, c.y + 26 * s, 19 * s, unlocked ? '#ffffff' : '#8a97a5');
      text(ctx, unlocked ? p.role : '🔒 ' + p.unlockStars + '★ to unlock',
        c.x + 86 * s, c.y + 50 * s, 13 * s, '#b9c9d8', 'left', 600);
      text(ctx, 'Tank ' + p.tank + ' · Power ' + p.power,
        c.x + 86 * s, c.y + 72 * s, 13 * s, '#a8dcff', 'left', 600);
    });

    const st = lay.start;
    const grad = ctx.createLinearGradient(st.x, st.y, st.x, st.y + st.h);
    grad.addColorStop(0, '#f5821f');
    grad.addColorStop(1, '#d84a35');
    ctx.fillStyle = grad;
    rr(ctx, st.x, st.y, st.w, st.h, 12); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.6; ctx.stroke();
    text(ctx, '▶  FLY MISSION ' + (G.missionIdx + 1), st.x + st.w / 2, st.y + st.h * 0.38, 25 * s, '#ffffff', 'center', 900);
    text(ctx, 'W/S climb · dive   A/D bank   SPACE drop water', st.x + st.w / 2, st.y + st.h * 0.66, 14.5 * s, '#fff2e0', 'center', 700);
    text(ctx, 'Shift boost · hold mouse to steer · P pause · M mute', st.x + st.w / 2, st.y + st.h * 0.84, 13.5 * s, '#ffe2c8', 'center', 600);
  }

  // ---- results / pause --------------------------------------------------------
  function resultsLayout(W, H) {
    const w = Math.min(560, W * 0.8), h = Math.min(520, H * 0.86);
    const x = W / 2 - w / 2, y = H / 2 - h / 2;
    return {
      panel: { x, y, w, h },
      next: { x: x + 36, y: y + h - 78, w: (w - 96) / 2, h: 52 },
      retry: { x: x + w / 2 + 12, y: y + h - 78, w: (w - 96) / 2, h: 52 },
    };
  }

  function drawResults(ctx, W, H, G) {
    ctx.fillStyle = 'rgba(8,12,20,0.45)';
    ctx.fillRect(0, 0, W, H);
    const lay = resultsLayout(W, H), b = lay.panel;
    const s = Math.min(1.1, H / 720);
    panel(ctx, b.x, b.y, b.w, b.h, 0.92);
    const r = G.result;
    text(ctx, r.won ? 'FIRE OUT — TOWN SAVED' : 'THE FIRE WON THIS ONE',
      W / 2, b.y + 48 * s, 30 * s, r.won ? '#b8f0a8' : '#ff9a80', 'center', 900);
    text(ctx, G.mission.name + ' · ' + G.mission.place, W / 2, b.y + 82 * s, 16 * s, '#b9c9d8', 'center', 600);
    if (r.won) {
      text(ctx, r.grade, W / 2 - 70 * s, b.y + 152 * s, 92 * s, '#ffd23e', 'center', 900);
      stars(ctx, W / 2 + 6 * s, b.y + 140 * s, r.stars, 44 * s);
      text(ctx, 'grade', W / 2 - 70 * s, b.y + 204 * s, 13 * s, '#9fc6e8', 'center', 700);
    }
    const rows = [
      ['Score', String(G.score)],
      ['Drops on target', G.hits + ' / ' + G.drops],
      ['Wingman drops · retardant lines', (G.wingDrops || 0) + ' · ' + (G.retardantDrops || 0)],
      ['Town integrity', Math.round(G.townHp) + '%'],
      ['Hull remaining', Math.round(Math.max(0, G.plane.hull)) + '%'],
      ['Time', fmtTime(G.elapsed) + (r.won ? '  (' + fmtTime(G.timer) + ' to spare)' : '')],
    ];
    rows.forEach((row, i) => {
      const y = b.y + (r.won ? 234 : 150) * s + i * 32 * s;
      text(ctx, row[0], b.x + 56, y, 17 * s, '#b9c9d8', 'left', 600);
      text(ctx, row[1], b.x + b.w - 56, y, 19 * s, '#ffffff', 'right');
    });
    const btn = (rect, label, primary) => {
      ctx.fillStyle = primary ? '#e86a1e' : 'rgba(255,255,255,0.14)';
      rr(ctx, rect.x, rect.y, rect.w, rect.h, 10); ctx.fill();
      text(ctx, label, rect.x + rect.w / 2, rect.y + rect.h / 2, 18 * s, '#ffffff', 'center', 800);
    };
    btn(lay.next, r.won && G.missionIdx < EMB.MISSIONS.length - 1 ? 'Next mission ▶' : 'Mission map', true);
    btn(lay.retry, '↻ Fly again (R)', false);
  }

  function drawPause(ctx, W, H, G) {
    ctx.fillStyle = 'rgba(8,12,20,0.5)';
    ctx.fillRect(0, 0, W, H);
    const s = Math.min(1.1, H / 720);
    text(ctx, 'PAUSED', W / 2, H * 0.36, 44 * s, '#ffffff', 'center', 900);
    const lines = [
      'W / S or ↑ / ↓ — climb and dive      A / D or ← / → — bank and turn',
      'SPACE / F — drop water      X — retardant firebreak (30 tank)',
      'Shift — boost      Hold mouse — steer      Juniper flies wingman',
      'Skim the lake low and slow to refill the tank.',
      'Drop when the ground reticle turns green over the flames.',
      'Retardant coats clusters and blocks spot fires across the line.',
      'P / Esc resume · R restart · M mute · Q quit to map',
    ];
    lines.forEach((line, i) => {
      text(ctx, line, W / 2, H * 0.46 + i * 34 * s, 17 * s, '#dfe9f2', 'center', 600);
    });
  }

  return { drawHUD, drawMenu, drawResults, drawPause, menuLayout, resultsLayout, fmtTime };
})();
