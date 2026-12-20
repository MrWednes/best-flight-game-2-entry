// Emberline — software-3D renderer on Canvas 2D.
// Chase camera behind the plane; terrain is a projected heightfield grid,
// scenery is painter-sorted billboards and low-poly boxes. No libraries.
'use strict';
window.EMB = window.EMB || {};

EMB.Render = (function () {
  const L = EMB.LAYOUT;
  let cam = null; // per-frame camera, set by drawScene, read by project()

  // ---- colour helpers -----------------------------------------------------
  function rgb(col) {
    if (col.charAt(0) !== '#') {
      const m = col.match(/\d+/g);
      return [Number(m[0]), Number(m[1]), Number(m[2])];
    }
    const n = parseInt(col.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function mix(a, b, t) {
    const A = rgb(a), B = rgb(b);
    return 'rgb(' + Math.round(A[0] + (B[0] - A[0]) * t) + ','
      + Math.round(A[1] + (B[1] - A[1]) * t) + ','
      + Math.round(A[2] + (B[2] - A[2]) * t) + ')';
  }
  function shade(hex, f) {
    const A = rgb(hex);
    return 'rgb(' + Math.min(255, Math.round(A[0] * f)) + ','
      + Math.min(255, Math.round(A[1] * f)) + ','
      + Math.min(255, Math.round(A[2] * f)) + ')';
  }

  // ---- camera -------------------------------------------------------------
  function setupCamera(G, W, H) {
    const p = G.plane;
    const sinH = Math.sin(p.heading), cosH = Math.cos(p.heading);
    cam = {
      x: p.x - sinH * 48, z: p.z - cosH * 48, y: p.y + 17,
      sinH, cosH, focal: H * 0.98,
      cx: W / 2, cy: H * 0.44 + p.pitchVis * H * 0.055,
    };
    return cam;
  }

  function project(x, y, z) {
    const dx = x - cam.x, dz = z - cam.z;
    const depth = dx * cam.sinH + dz * cam.cosH;
    if (depth < 5) return null;
    const lat = dx * cam.cosH - dz * cam.sinH;
    return {
      x: cam.cx + (lat / depth) * cam.focal,
      y: cam.cy - ((y - cam.y) / depth) * cam.focal,
      depth, scale: cam.focal / depth,
    };
  }

  // ---- sky ----------------------------------------------------------------
  function drawSky(ctx, W, H, G) {
    const pal = G.palette;
    const grad = ctx.createLinearGradient(0, 0, 0, H * 0.72);
    grad.addColorStop(0, pal.skyTop);
    grad.addColorStop(1, pal.skyBot);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Sun (or moon) at a fixed azimuth; it slides as you turn.
    const sunAz = 0.7, rel = Math.atan2(Math.sin(sunAz - G.plane.heading),
      Math.cos(sunAz - G.plane.heading));
    if (Math.abs(rel) < 1.25) {
      const sx = W / 2 + Math.tan(rel) * cam.focal;
      const sy = H * (pal.night > 0.6 ? 0.16 : 0.2) + G.plane.pitchVis * H * 0.05;
      const r = H * 0.045;
      const glow = ctx.createRadialGradient(sx, sy, r * 0.4, sx, sy, r * 4.2);
      glow.addColorStop(0, pal.night > 0.6 ? 'rgba(220,230,255,0.5)' : 'rgba(255,236,170,0.75)');
      glow.addColorStop(1, 'rgba(255,236,170,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(sx - r * 4.2, sy - r * 4.2, r * 8.4, r * 8.4);
      ctx.fillStyle = pal.sun;
      ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill();
    }

    // Stars fade in with night.
    if (pal.night > 0.25) {
      ctx.fillStyle = 'rgba(255,255,255,' + (0.75 * pal.night) + ')';
      for (let i = 0; i < 110; i++) {
        const sx = EMB.World.hash2(i, 61, 5) * W;
        const sy = EMB.World.hash2(i, 67, 5) * H * 0.42;
        const tw = 0.6 + 0.4 * Math.sin(G.time * 2 + i);
        ctx.globalAlpha = tw * pal.night;
        ctx.fillRect(sx, sy, 1.6, 1.6);
      }
      ctx.globalAlpha = 1;
    }

    // Distant ridge silhouette, parallaxing with heading.
    ctx.fillStyle = mix(pal.haze, pal.skyTop, 0.35);
    ctx.beginPath();
    ctx.moveTo(0, H * 0.62);
    for (let sx = 0; sx <= W; sx += 32) {
      const a = G.plane.heading + (sx / W - 0.5) * 1.5;
      const hgt = 0.05 + EMB.World.noise(Math.cos(a) * 900, Math.sin(a) * 900, 420, 99) * 0.10;
      ctx.lineTo(sx, H * (0.62 - hgt) + G.plane.pitchVis * H * 0.05);
    }
    ctx.lineTo(W, H * 0.62);
    ctx.closePath();
    ctx.fill();

    // Clouds: soft billboards drifting with the wind.
    ctx.fillStyle = pal.night > 0.6 ? 'rgba(40,50,80,0.55)' : 'rgba(255,255,255,0.82)';
    for (let i = 0; i < 26; i++) {
      const seedA = EMB.World.hash2(i, 71, 3), seedB = EMB.World.hash2(i, 73, 3);
      const cxp = ((seedA * 3600 + G.time * G.windVec.x * 2.2) % 3600) - 1800;
      const czp = seedB * 3200 - 1400;
      const pt = project(cxp, 330 + seedB * 90, czp);
      if (!pt || pt.depth > 2400) continue;
      const w = 190 * pt.scale, h = 34 * pt.scale;
      if (w < 8) continue;
      ctx.beginPath();
      ctx.ellipse(pt.x, pt.y, w, h, 0, 0, Math.PI * 2);
      ctx.ellipse(pt.x - w * 0.45, pt.y + h * 0.35, w * 0.62, h * 0.8, 0, 0, Math.PI * 2);
      ctx.ellipse(pt.x + w * 0.5, pt.y + h * 0.3, w * 0.66, h * 0.85, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // ---- terrain ------------------------------------------------------------
  function cellColour(G, x, z, h) {
    const pal = G.palette, seed = G.mission.seed;
    if (EMB.World.inLake(x, z)) {
      const sparkle = EMB.World.hash2(Math.floor(x / 26), Math.floor(z / 26) + Math.floor(G.time * 1.5), seed);
      return sparkle > 0.86 ? mix(pal.water, '#ffffff', 0.35) : pal.water;
    }
    if (EMB.World.lakeShore(x, z) < 1.06) return pal.sand;
    // Runway asphalt with a centreline.
    if (Math.abs(x - L.runway.x) < L.runway.wid / 2 && Math.abs(z - L.runway.z) < L.runway.len / 2) {
      return Math.abs(x - L.runway.x) < 2.2 ? '#cfd4d8' : '#3c4148';
    }
    // Town streets.
    const td = Math.hypot(x - L.town.x, z - L.town.z);
    if (td < L.town.r) {
      const street = Math.abs(((x % 74) + 74) % 74) < 7 || Math.abs(((z % 74) + 74) % 74) < 7;
      if (street) return '#565b60';
      return mix(pal.meadow, pal.sand, 0.35);
    }
    // Scorched earth around live fires.
    for (const f of G.fires) {
      if (f.hp <= 0) continue;
      const d = Math.hypot(x - f.x, z - f.z);
      if (d < 62) return '#241d18';
      if (d < 104) return '#4a3421';
    }
    const n = EMB.World.noise(x, z, 300, seed + 31);
    let base;
    if (h > 120) base = pal.rock;
    else if (n > 0.58) base = pal.forest;
    else if (n > 0.44) base = pal.grass;
    else base = pal.meadow;
    // Checker mowing stripes so speed over ground is readable.
    const stripe = (Math.floor(x / 46) + Math.floor(z / 46)) % 2 === 0;
    return stripe ? base : shade(base, 0.94);
  }

  function drawTerrain(ctx, W, H, G) {
    const pal = G.palette, seed = G.mission.seed;
    const rows = [];
    for (let i = 0; i < 34; i++) rows.push(16 * Math.pow(1.175, i));
    const cols = 30;
    // Precompute grid points row by row, far rows first for painter order.
    const grid = rows.map((d) => {
      const half = d * 1.25 + 30;
      const pts = [];
      for (let c = 0; c <= cols; c++) {
        const lat = -half + (2 * half * c) / cols;
        const wx = cam.x + cam.sinH * d + cam.cosH * lat;
        const wz = cam.z + cam.cosH * d - cam.sinH * lat;
        let wy = EMB.World.terrainHeight(wx, wz, seed);
        if (EMB.World.inLake(wx, wz)) wy = L.lake.level;
        pts.push({ wx, wz, wy, pt: project(wx, wy, wz) });
      }
      return pts;
    });

    for (let r = rows.length - 2; r >= 0; r--) {
      const fog = Math.min(0.8, Math.pow(rows[r] / 1950, 1.4));
      for (let c = 0; c < cols; c++) {
        const a = grid[r][c], b = grid[r][c + 1];
        const a2 = grid[r + 1][c], b2 = grid[r + 1][c + 1];
        if (!a.pt || !b.pt || !a2.pt || !b2.pt) continue;
        const mx = (a.wx + b2.wx) / 2, mz = (a.wz + b2.wz) / 2;
        const mh = (a.wy + b.wy + a2.wy + b2.wy) / 4;
        let col = cellColour(G, mx, mz, mh);
        const slope = Math.max(0.72, Math.min(1.12, 1 + (a.wy - a2.wy) / 90));
        col = shade(col.charAt(0) === '#' ? col : pal.grass, slope);
        if (fog > 0.03) col = mix(col.charAt(0) === '#' ? col : pal.grass, pal.haze, fog);
        if (pal.night > 0) col = shade(col.charAt(0) === '#' ? col : pal.grass, 1 - pal.night * 0.45);
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(a.pt.x, a.pt.y);
        ctx.lineTo(b.pt.x, b.pt.y);
        ctx.lineTo(b2.pt.x, b2.pt.y);
        ctx.lineTo(a2.pt.x, a2.pt.y);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  // ---- scenery objects ----------------------------------------------------
  function drawTree(ctx, G, t, pt) {
    const pal = G.palette;
    const hgt = Math.min(195, 30 * t.s * pt.scale);
    if (hgt < 3) return;
    const w = hgt * 0.42;
    ctx.fillStyle = '#4a3826';
    ctx.fillRect(pt.x - w * 0.06, pt.y - hgt * 0.18, w * 0.12, hgt * 0.18);
    const base = t.tint > 0.8 && pal.night < 0.5 ? '#b5762e' : pal.forest;
    for (let i = 0; i < 3; i++) {
      const yy = pt.y - hgt * (0.12 + i * 0.27);
      const ww = w * (1 - i * 0.26);
      ctx.fillStyle = shade(base, (0.82 + i * 0.14) * (1 - pal.night * 0.4));
      ctx.beginPath();
      ctx.moveTo(pt.x - ww / 2, yy);
      ctx.lineTo(pt.x + ww / 2, yy);
      ctx.lineTo(pt.x, yy - hgt * 0.42);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawHouse(ctx, G, hs, pt) {
    const pal = G.palette;
    const w = hs.w * pt.scale, h = hs.h * pt.scale;
    if (w < 2) return;
    const wall = shade('#e8e0d0', 1 - pal.night * 0.55);
    ctx.fillStyle = wall;
    ctx.fillRect(pt.x - w / 2, pt.y - h, w, h);
    ctx.fillStyle = shade(hs.roof, 1 - pal.night * 0.35);
    ctx.beginPath();
    ctx.moveTo(pt.x - w * 0.62, pt.y - h);
    ctx.lineTo(pt.x + w * 0.62, pt.y - h);
    ctx.lineTo(pt.x, pt.y - h - w * 0.42);
    ctx.closePath();
    ctx.fill();
    if (hs.tower) { // church spire
      ctx.beginPath();
      ctx.moveTo(pt.x - w * 0.2, pt.y - h - w * 0.3);
      ctx.lineTo(pt.x + w * 0.2, pt.y - h - w * 0.3);
      ctx.lineTo(pt.x, pt.y - h - w * 1.5);
      ctx.closePath(); ctx.fill();
    }
    // Windows; lit ones glow after dark.
    const cols = Math.max(1, Math.floor(w / 9)), rowsN = Math.max(1, Math.floor(h / 12));
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rowsN; j++) {
        const lit = EMB.World.hash2(i * 7 + Math.floor(hs.x), j * 13 + Math.floor(hs.z), 3) < hs.lit;
        ctx.fillStyle = lit && pal.night > 0.2 ? '#ffd97a' : 'rgba(40,50,66,0.75)';
        ctx.fillRect(pt.x - w / 2 + 3 + i * (w - 6) / cols,
          pt.y - h + 4 + j * (h - 8) / rowsN, Math.max(1.5, w / cols * 0.45), Math.max(2, h / rowsN * 0.45));
      }
    }
  }

  function drawTank(ctx, G, tk, pt) {
    const w = tk.r * 2 * pt.scale, h = tk.h * pt.scale;
    if (w < 3) return;
    ctx.fillStyle = shade('#c8ccd2', 1 - G.palette.night * 0.45);
    ctx.fillRect(pt.x - w / 2, pt.y - h, w, h);
    ctx.fillStyle = '#d84a35';
    ctx.fillRect(pt.x - w / 2, pt.y - h * 0.72, w, h * 0.16);
    ctx.fillStyle = shade('#e2e6ea', 1 - G.palette.night * 0.4);
    ctx.beginPath();
    ctx.ellipse(pt.x, pt.y - h, w / 2, w * 0.14, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawFire(ctx, G, f, pt) {
    if (f.hp <= 0) {
      // Smouldering scar with a wisp of steam-grey smoke.
      if (pt.depth < 700) {
        ctx.fillStyle = 'rgba(30,24,20,0.85)';
        ctx.beginPath();
        ctx.ellipse(pt.x, pt.y, 52 * pt.scale, 13 * pt.scale, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }
    const strength = Math.min(1.25, f.hp / f.maxHp);
    const baseW = Math.min(320, 104 * pt.scale * (0.55 + strength * 0.6));
    const flameH = Math.min(205, 62 * pt.scale * (0.5 + strength * 0.75));
    if (baseW < 4) return;

    // Glow, strongest at night.
    if (pt.depth < 1100) {
      const glowR = Math.min(255, baseW * 1.55);
      const glow = ctx.createRadialGradient(pt.x, pt.y - flameH * 0.4, 4, pt.x, pt.y - flameH * 0.4, glowR);
      glow.addColorStop(0, 'rgba(255,140,40,' + (0.20 + G.palette.night * 0.16) + ')');
      glow.addColorStop(1, 'rgba(255,90,20,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(pt.x - glowR, pt.y - flameH * 0.4 - glowR, glowR * 2, glowR * 2);
    }
    // Charred base.
    ctx.fillStyle = 'rgba(26,20,16,0.72)';
    ctx.beginPath();
    ctx.ellipse(pt.x, pt.y, baseW * 0.52, baseW * 0.10, 0, 0, Math.PI * 2);
    ctx.fill();
    // Flame tongues, leaning downwind.
    const lean = G.windVec.x * 0.012 * flameH;
    const tongues = 11;
    for (let i = 0; i < tongues; i++) {
      const t = i / (tongues - 1) - 0.5;
      const flick = 0.72 + 0.28 * Math.sin(G.time * 10 + f.phase + i * 1.7)
        + 0.14 * Math.sin(G.time * 23 + i * 3.1);
      const fh = flameH * flick * (1 - Math.abs(t) * 0.85);
      const fx = pt.x + t * baseW;
      const fw = baseW * 0.125;
      const cols = ['#e64a12', '#f5821f', '#ffc21f'];
      for (let layer = 0; layer < 3; layer++) {
        const shrink = 1 - layer * 0.3;
        ctx.fillStyle = cols[layer];
        ctx.beginPath();
        ctx.moveTo(fx - fw * shrink, pt.y);
        ctx.quadraticCurveTo(fx - fw * 0.4 * shrink + lean * 0.4, pt.y - fh * shrink * 0.6,
          fx + lean * shrink, pt.y - fh * shrink);
        ctx.quadraticCurveTo(fx + fw * 0.4 * shrink + lean * 0.4, pt.y - fh * shrink * 0.6,
          fx + fw * shrink, pt.y);
        ctx.closePath();
        ctx.fill();
      }
    }
    // Smoke column drifting downwind.
    for (let i = 0; i < 5; i++) {
      const rise = ((G.time * 0.14 + f.smoke + i / 5) % 1);
      const sx = pt.x + G.windVec.x * rise * 130 * pt.scale + Math.sin(G.time + i * 2 + f.phase) * 6 * pt.scale;
      const sy = pt.y - flameH - rise * 190 * pt.scale;
      const r = Math.min(29, (10 + rise * 30) * pt.scale);
      ctx.fillStyle = 'rgba(52,50,54,' + (0.15 * (1 - rise)) + ')';
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawObjects(ctx, W, H, G) {
    const items = [];
    for (const t of G.scenery.trees) {
      const pt = project(t.x, t.y, t.z);
      if (pt && pt.depth > 72 && pt.depth < 1500 && pt.x > -80 && pt.x < W + 80) items.push({ d: pt.depth, kind: 'tree', o: t, pt });
    }
    for (const hs of G.scenery.houses) {
      const pt = project(hs.x, hs.y, hs.z);
      if (pt && pt.depth < 1700 && pt.x > -120 && pt.x < W + 120) items.push({ d: pt.depth, kind: 'house', o: hs, pt });
    }
    for (const tk of G.scenery.tanks) {
      const pt = project(tk.x, tk.y, tk.z);
      if (pt && pt.depth < 1500) items.push({ d: pt.depth, kind: 'tank', o: tk, pt });
    }
    for (const f of G.fires) {
      const pt = project(f.x, f.y, f.z);
      if (pt && pt.depth < 1900) items.push({ d: pt.depth, kind: 'fire', o: f, pt });
    }
    items.sort((a, b) => b.d - a.d);
    for (const it of items) {
      if (it.kind === 'tree') drawTree(ctx, G, it.o, it.pt);
      else if (it.kind === 'house') drawHouse(ctx, G, it.o, it.pt);
      else if (it.kind === 'tank') drawTank(ctx, G, it.o, it.pt);
      else drawFire(ctx, G, it.o, it.pt);
    }
  }

  // ---- markers, particles, plane ------------------------------------------
  function drawMarkers(ctx, G) {
    // Objective beacon pillar (blue = lake, orange = fire).
    if (G.objective) {
      const o = G.objective;
      const base = project(o.x, o.y, o.z);
      const top = project(o.x, o.y + 210, o.z);
      if (base && top) {
        const col = o.kind === 'lake' ? '80,180,255' : '255,150,50';
        const grad = ctx.createLinearGradient(0, top.y, 0, base.y);
        grad.addColorStop(0, 'rgba(' + col + ',0)');
        grad.addColorStop(1, 'rgba(' + col + ',0.26)');
        ctx.fillStyle = grad;
        const w = Math.min(26, Math.max(3, 9 * base.scale));
        ctx.fillRect(base.x - w / 2, top.y, w, base.y - top.y);
        // Pulsing diamond at the top.
        const r = 11 + Math.sin(G.time * 4) * 2.5;
        ctx.fillStyle = 'rgba(' + col + ',0.95)';
        ctx.beginPath();
        ctx.moveTo(top.x, top.y - r);
        ctx.lineTo(top.x + r * 0.7, top.y);
        ctx.lineTo(top.x, top.y + r);
        ctx.lineTo(top.x - r * 0.7, top.y);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.9)';
        ctx.lineWidth = 1.6; ctx.stroke();
      }
    }
    // Predicted drop-landing reticle on the ground.
    if (G.reticle && G.plane.water > 1) {
      const r = G.reticle;
      const gy = EMB.World.terrainHeight(r.x, r.z, G.mission.seed);
      const pt = project(r.x, Math.max(gy, EMB.World.inLake(r.x, r.z) ? L.lake.level : gy), r.z);
      if (pt) {
        const onTarget = G.fires.some((f) => f.hp > 0 && Math.hypot(f.x - r.x, f.z - r.z) < 95);
        const rx = Math.min(102, Math.max(8, 40 * pt.scale)), ry = rx * 0.3;
        ctx.strokeStyle = onTarget ? '#7dff6a' : 'rgba(255,255,255,0.85)';
        ctx.lineWidth = onTarget ? 3.4 : 2.2;
        ctx.setLineDash([7, 6]);
        ctx.beginPath();
        ctx.ellipse(pt.x, pt.y, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.moveTo(pt.x - rx * 0.35, pt.y); ctx.lineTo(pt.x + rx * 0.35, pt.y);
        ctx.moveTo(pt.x, pt.y - ry * 0.8); ctx.lineTo(pt.x, pt.y + ry * 0.8);
        ctx.stroke();
      }
    }
  }

  function drawParticles(ctx, G) {
    for (const p of G.particles) {
      const pt = project(p.x, p.y, p.z);
      if (!pt || pt.depth > 1200) continue;
      const a = Math.max(0, Math.min(1, p.life / p.maxLife));
      const cap = p.kind === 'steam' ? 23 : p.kind === 'ember' ? 4.5 : 6.5;
      const size = Math.min(cap, Math.max(1.2, p.size * pt.scale));
      if (p.kind === 'water') ctx.fillStyle = 'rgba(120,200,255,' + (0.85 * a) + ')';
      else if (p.kind === 'spray') ctx.fillStyle = 'rgba(235,248,255,' + (0.8 * a) + ')';
      else if (p.kind === 'steam') ctx.fillStyle = 'rgba(240,244,246,' + (0.4 * a) + ')';
      else if (p.kind === 'ember') ctx.fillStyle = 'rgba(255,' + (150 + Math.floor(80 * a)) + ',40,' + a + ')';
      else ctx.fillStyle = 'rgba(90,86,84,' + (0.35 * a) + ')';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, size, 0, Math.PI * 2);
      ctx.fill();
    }
    // Falling water sheets: a curtain of streaks under the drop point.
    for (const s of G.falling) {
      const pt = project(s.x, s.y, s.z);
      if (!pt) continue;
      const w = Math.min(185, 46 * pt.scale), h = Math.min(235, 60 * pt.scale);
      ctx.strokeStyle = 'rgba(150,215,255,0.75)';
      ctx.lineWidth = Math.max(1.4, 2.6 * pt.scale);
      for (let i = 0; i < 11; i++) {
        const off = (i / 10 - 0.5) * w;
        const sway = Math.sin(G.time * 9 + i * 2.4) * 3 * pt.scale;
        ctx.beginPath();
        ctx.moveTo(pt.x + off, pt.y - h * 0.35);
        ctx.lineTo(pt.x + off + sway, pt.y + h * 0.65);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(190,230,255,0.35)';
      ctx.beginPath();
      ctx.ellipse(pt.x, pt.y + h * 0.2, w * 0.55, h * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // The amphibious scooper, seen from behind and above.
  function drawPlane(ctx, W, H, G) {
    const p = G.plane, type = G.planeType;
    const s = H / 720;
    const bob = Math.sin(G.time * 2.1) * 3 * s + (G.turbulence || 0) * Math.sin(G.time * 31) * 4 * s;
    const cx = W / 2, cy = H * 0.70 + bob;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(p.bank * 0.85);
    ctx.scale(s, s * (1 - Math.abs(p.pitchVis) * 0.08));

    // Shadow-side floats (pontoons) with struts.
    for (const side of [-1, 1]) {
      ctx.strokeStyle = '#5a6068';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(side * 16, 6); ctx.lineTo(side * 44, 34);
      ctx.moveTo(side * 10, -26); ctx.lineTo(side * 44, 26);
      ctx.stroke();
      ctx.fillStyle = shade(type.accent, 0.92);
      ctx.beginPath();
      ctx.ellipse(side * 47, 38, 11, 44, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      ctx.ellipse(side * 43, 30, 4, 30, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Main wing (high-wing layout) with accent tips.
    ctx.fillStyle = type.wing;
    ctx.beginPath();
    ctx.moveTo(-138, -16); ctx.lineTo(-30, -30); ctx.lineTo(30, -30); ctx.lineTo(138, -16);
    ctx.lineTo(132, 2); ctx.lineTo(28, -8); ctx.lineTo(-28, -8); ctx.lineTo(-132, 2);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = type.accent;
    ctx.fillRect(-138, -16, 26, 15);
    ctx.fillRect(112, -16, 26, 15);
    // Navigation lights.
    ctx.fillStyle = '#ff4444';
    ctx.beginPath(); ctx.arc(-136, -8, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#44ff77';
    ctx.beginPath(); ctx.arc(136, -8, 4, 0, Math.PI * 2); ctx.fill();

    // Fuselage, nose up-screen, tail toward the camera.
    const fus = ctx.createLinearGradient(-26, 0, 26, 0);
    fus.addColorStop(0, shade(type.body, 0.82));
    fus.addColorStop(0.5, type.body);
    fus.addColorStop(1, shade(type.body, 0.78));
    ctx.fillStyle = fus;
    ctx.beginPath();
    ctx.ellipse(0, -6, 27, 76, 0, 0, Math.PI * 2);
    ctx.fill();
    // Water tank stripe showing the fill level.
    const fill = Math.max(0, Math.min(1, p.water / type.tank));
    ctx.fillStyle = 'rgba(40,130,200,0.9)';
    ctx.beginPath();
    ctx.ellipse(0, 34 - fill * 26, 17, 12 + fill * 22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = type.accent;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, 8, 19, 40, 0, 0, Math.PI * 2);
    ctx.stroke();
    // Cockpit glass.
    ctx.fillStyle = G.palette.night > 0.5 ? '#9fd0ff' : '#bfe6f7';
    ctx.beginPath();
    ctx.ellipse(0, -48, 16, 22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.beginPath();
    ctx.ellipse(-6, -56, 6, 12, -0.3, 0, Math.PI * 2);
    ctx.fill();
    // Propeller disc at the nose.
    ctx.fillStyle = 'rgba(30,32,38,0.28)';
    ctx.beginPath();
    ctx.ellipse(0, -84, 52, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = type.accent;
    ctx.beginPath(); ctx.arc(0, -82, 7, 0, Math.PI * 2); ctx.fill();

    // Tailplane and fin, closest to camera.
    ctx.fillStyle = type.wing;
    ctx.beginPath();
    ctx.moveTo(-52, 62); ctx.lineTo(0, 50); ctx.lineTo(52, 62);
    ctx.lineTo(48, 74); ctx.lineTo(-48, 74);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = type.accent;
    ctx.beginPath();
    ctx.moveTo(0, 40); ctx.lineTo(9, 78); ctx.lineTo(-9, 78);
    ctx.closePath(); ctx.fill();

    ctx.restore();

    // Water streaming from the belly right after a drop.
    if (G.dropStream > 0) {
      ctx.strokeStyle = 'rgba(150,215,255,0.85)';
      ctx.lineWidth = 5 * s;
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(cx + i * 9 * s, cy + 40 * s);
        ctx.quadraticCurveTo(cx + i * 16 * s, cy + 95 * s,
          cx + i * 22 * s + Math.sin(G.time * 12 + i) * 4 * s, cy + 150 * s);
        ctx.stroke();
      }
    }
    // Scoop spray rooster-tail while skimming the lake.
    if (G.scooping) {
      ctx.fillStyle = 'rgba(235,248,255,0.85)';
      for (let i = 0; i < 26; i++) {
        const a = EMB.World.hash2(i, Math.floor(G.time * 14), 7);
        const side = i % 2 === 0 ? -1 : 1;
        const px = cx + side * (44 + a * 90) * s;
        const py = cy + (46 - a * 66) * s;
        ctx.beginPath();
        ctx.arc(px, py, (2 + a * 4.5) * s, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawScene(ctx, W, H, G) {
    setupCamera(G, W, H);
    drawSky(ctx, W, H, G);
    drawTerrain(ctx, W, H, G);
    drawMarkers(ctx, G);
    drawObjects(ctx, W, H, G);
    drawParticles(ctx, G);
    if (G.screen !== 'menu') drawPlane(ctx, W, H, G);
    // Boost speed lines at the edges.
    if (G.boosting) {
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2 + G.time * 0.7;
        const r1 = H * 0.52, r2 = H * 0.66;
        ctx.beginPath();
        ctx.moveTo(W / 2 + Math.cos(a) * r1 * 1.5, H / 2 + Math.sin(a) * r1);
        ctx.lineTo(W / 2 + Math.cos(a) * r2 * 1.5, H / 2 + Math.sin(a) * r2);
        ctx.stroke();
      }
    }
  }

  return { drawScene, project, mix, shade };
})();
