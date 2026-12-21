// Emberline — game state, flight model, fire simulation.
// The loop in one breath: skim the lake to fill the tank, dive on the fire
// line, drop the water where the reticle turns green, repeat before the
// wind walks the flames into town.
'use strict';
window.EMB = window.EMB || {};

(function () {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const L = EMB.LAYOUT;
  let W = 1280, H = 720;

  function resize() {
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = W; canvas.height = H;
  }
  window.addEventListener('resize', resize);
  resize();

  // ---- saved progress -------------------------------------------------------
  const progress = (function () {
    try {
      const raw = localStorage.getItem('emberline-progress-v1');
      if (raw) {
        const p = JSON.parse(raw);
        if (Array.isArray(p.stars) && p.stars.length === EMB.MISSIONS.length) return p;
      }
    } catch (e) { /* private mode etc: play without saving */ }
    return { stars: EMB.MISSIONS.map(() => 0), best: EMB.MISSIONS.map(() => 0) };
  })();
  function saveProgress() {
    try { localStorage.setItem('emberline-progress-v1', JSON.stringify(progress)); } catch (e) { /* ignore */ }
  }

  // ---- state ----------------------------------------------------------------
  const G = {
    screen: 'menu', // menu | fly | done
    paused: false,
    time: 0,
    missionIdx: 0, planeIdx: 0,
    mission: EMB.MISSIONS[0], palette: EMB.PALETTES.morning,
    planeType: EMB.PLANES[0],
    plane: null, scenery: null, fires: [],
    particles: [], falling: [],
    windVec: { x: 0, z: 0 },
    timer: 0, elapsed: 0, score: 0, drops: 0, hits: 0, combo: 0,
    townHp: 100, fireTotal: 1, fireLeft: 1,
    prompt: '', flash: '', flashT: 0, flashColour: '#ffd23e', warning: '',
    objective: null, reticle: null,
    wingman: null, retardant: [], wingDrops: 0, retardantDrops: 0,
    scooping: false, boosting: false, dropStream: 0, turbulence: 0,
    result: null, shotMode: 0,
  };
  window.__game = G;

  function setupWorld(missionIdx) {
    G.missionIdx = missionIdx;
    G.mission = EMB.MISSIONS[missionIdx];
    G.palette = EMB.PALETTES[G.mission.palette];
    G.scenery = EMB.World.buildScenery(G.mission);
    G.fires = EMB.World.buildFires(G.mission);
    G.fireTotal = G.fires.reduce((a, f) => a + f.hp, 0);
    G.fireLeft = G.fireTotal;
    const wr = G.mission.windDir * Math.PI / 180;
    G.windVec = {
      x: Math.sin(wr) * G.mission.windSpeed,
      z: Math.cos(wr) * G.mission.windSpeed,
    };
    G.planeType = EMB.PLANES[G.planeIdx];
    G.plane = {
      x: L.start.x, y: L.start.y, z: L.start.z,
      heading: L.start.heading, bank: 0, pitchVis: 0, vy: 0,
      speed: G.planeType.speed,
      water: G.planeType.tank * 0.65, hull: 100,
    };
    G.particles = []; G.falling = [];
    G.retardant = []; G.wingDrops = 0; G.retardantDrops = 0;
    // Wingman "Juniper" flies her own scoop-drop circuit on the fire line.
    G.wingman = {
      x: L.lake.x + 120, y: 74, z: L.lake.z - 190, heading: 0.9, bank: 0,
      speed: 82, state: 'toFire', dropT: 7, dropStream: 0,
    };
    G.timer = G.mission.time; G.elapsed = 0; G.score = 0;
    G.drops = 0; G.hits = 0; G.combo = 0; G.townHp = 100;
    G.flash = ''; G.flashT = 0; G.warning = '';
    G.scooping = false; G.boosting = false; G.dropStream = 0; G.turbulence = 0;
    G.result = null; G.paused = false;
    G.reigniteT = G.mission.reignite;
    G.hurtT = 0; G.scoopSndT = 0; G.alarmT = 0;
    updateObjective();
  }

  function startMission() {
    setupWorld(G.missionIdx);
    G.screen = 'fly';
    EMB.Audio.unlock();
    flash('MISSION ' + (G.missionIdx + 1) + ' — ' + G.mission.name.toUpperCase(), '#ffffff');
  }

  function flash(msg, colour) {
    G.flash = msg; G.flashColour = colour || '#ffd23e'; G.flashT = 1.9;
  }

  // ---- input ------------------------------------------------------------------
  const keys = {};
  const mouse = { down: false, x: 0, y: 0 };
  window.addEventListener('keydown', (e) => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    keys[e.code] = true;
    EMB.Audio.unlock();
    if (e.code === 'KeyM') EMB.Audio.setMuted(!EMB.Audio.isMuted());
    if (G.screen === 'menu') {
      if (e.code === 'Enter' || e.code === 'Space') startMission();
      if (e.code === 'ArrowRight') selectMission(Math.min(9, G.missionIdx + 1));
      if (e.code === 'ArrowLeft') selectMission(Math.max(0, G.missionIdx - 1));
      if (e.code === 'ArrowDown') selectPlane(Math.min(2, G.planeIdx + 1));
      if (e.code === 'ArrowUp') selectPlane(Math.max(0, G.planeIdx - 1));
    } else if (G.screen === 'fly') {
      if (e.code === 'KeyP' || e.code === 'Escape') G.paused = !G.paused;
      if (e.code === 'KeyR') startMission();
      if (e.code === 'KeyQ') { G.screen = 'menu'; setupWorld(G.missionIdx); }
      if ((e.code === 'Space' || e.code === 'KeyF') && !G.paused) dropWater();
      if (e.code === 'KeyX' && !G.paused) dropRetardant();
    } else if (G.screen === 'done') {
      if (e.code === 'KeyR') startMission();
      if (e.code === 'Enter') nextAfterResult();
      if (e.code === 'Escape' || e.code === 'KeyQ') { G.screen = 'menu'; setupWorld(G.missionIdx); }
    }
  });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });
  canvas.addEventListener('mousedown', (e) => {
    EMB.Audio.unlock();
    mouse.down = true; mouse.x = e.clientX; mouse.y = e.clientY;
    handleClick(e.clientX, e.clientY);
  });
  window.addEventListener('mouseup', () => { mouse.down = false; });
  canvas.addEventListener('mousemove', (e) => { mouse.x = e.clientX; mouse.y = e.clientY; });
  canvas.addEventListener('touchstart', (e) => {
    const t = e.touches[0];
    mouse.down = true; mouse.x = t.clientX; mouse.y = t.clientY;
    handleClick(t.clientX, t.clientY);
  }, { passive: true });
  canvas.addEventListener('touchmove', (e) => {
    const t = e.touches[0]; mouse.x = t.clientX; mouse.y = t.clientY;
  }, { passive: true });
  canvas.addEventListener('touchend', () => { mouse.down = false; });

  function inRect(x, y, r) { return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h; }
  function missionUnlocked(i) { return i === 0 || progress.stars[i - 1] > 0; }
  function planeUnlocked(i) {
    return progress.stars.reduce((a, b) => a + b, 0) >= EMB.PLANES[i].unlockStars;
  }
  function selectMission(i) {
    if (!missionUnlocked(i)) { flash('Finish the previous mission to unlock', '#ffb37a'); return; }
    setupWorld(i);
  }
  function selectPlane(i) {
    if (!planeUnlocked(i)) {
      flash(EMB.PLANES[i].name + ' unlocks at ' + EMB.PLANES[i].unlockStars + '★', '#ffb37a');
      return;
    }
    G.planeIdx = i;
    setupWorld(G.missionIdx);
  }
  function handleClick(x, y) {
    if (G.screen === 'menu') {
      const lay = EMB.UI.menuLayout(W, H);
      lay.cards.forEach((c, i) => { if (inRect(x, y, c)) selectMission(i); });
      lay.planes.forEach((c, i) => { if (inRect(x, y, c)) selectPlane(i); });
      if (inRect(x, y, lay.start)) startMission();
    } else if (G.screen === 'done') {
      const lay = EMB.UI.resultsLayout(W, H);
      if (inRect(x, y, lay.next)) nextAfterResult();
      if (inRect(x, y, lay.retry)) startMission();
    }
  }
  function nextAfterResult() {
    if (G.result && G.result.won && G.missionIdx < EMB.MISSIONS.length - 1) {
      G.missionIdx += 1;
    }
    G.screen = 'menu';
    setupWorld(G.missionIdx);
  }

  // ---- core loop actions -------------------------------------------------------
  function dropWater() {
    const p = G.plane;
    if (p.water < 4) {
      flash('TANK EMPTY — SKIM THE LAKE', '#a8dcff');
      return;
    }
    const amount = p.water;
    p.water = 0;
    G.drops += 1;
    G.dropStream = 0.8;
    G.falling.push({
      x: p.x, y: p.y - 4, z: p.z,
      vx: Math.sin(p.heading) * p.speed * 0.92,
      vy: p.vy - 6,
      vz: Math.cos(p.heading) * p.speed * 0.92,
      amount,
    });
    EMB.Audio.drop();
  }

  // Retardant: spend 30 tank units to paint a red firebreak strip. Fires it
  // coats regrow at half rate, and spot fires cannot ignite across the line.
  function dropRetardant() {
    const p = G.plane;
    if (p.water < 30) {
      flash('RETARDANT NEEDS 30 IN THE TANK', '#ffb37a');
      return;
    }
    p.water -= 30;
    G.retardantDrops += 1;
    G.dropStream = 0.8;
    G.falling.push({
      kind: 'retardant',
      x: p.x, y: p.y - 4, z: p.z,
      vx: Math.sin(p.heading) * p.speed * 0.92,
      vy: p.vy - 6,
      vz: Math.cos(p.heading) * p.speed * 0.92,
      amount: 30, heading: p.heading,
    });
    EMB.Audio.drop();
    flash('RETARDANT AWAY — LINE GOING DOWN', '#ff9a70');
  }

  function nearRetardant(x, z, dist) {
    for (const s of G.retardant) {
      const dx = s.x2 - s.x1, dz = s.z2 - s.z1;
      const t = Math.max(0, Math.min(1,
        ((x - s.x1) * dx + (z - s.z1) * dz) / (dx * dx + dz * dz || 1)));
      if (Math.hypot(x - (s.x1 + dx * t), z - (s.z1 + dz * t)) < dist) return true;
    }
    return false;
  }

  // Where a drop released right now would land (same physics as the sheet).
  function predictLanding() {
    const p = G.plane;
    let x = p.x, y = p.y - 4, z = p.z;
    let vx = Math.sin(p.heading) * p.speed * 0.92;
    let vy = p.vy - 6;
    let vz = Math.cos(p.heading) * p.speed * 0.92;
    for (let i = 0; i < 240; i++) {
      const dt = 1 / 60;
      vy -= 58 * dt;
      vx += G.windVec.x * 0.55 * dt;
      vz += G.windVec.z * 0.55 * dt;
      x += vx * dt; y += vy * dt; z += vz * dt;
      const gy = EMB.World.inLake(x, z) ? L.lake.level
        : EMB.World.terrainHeight(x, z, G.mission.seed);
      if (y <= gy) break;
    }
    return { x, z };
  }

  function landSheet(s) {
    const gy = EMB.World.inLake(s.x, s.z) ? L.lake.level
      : EMB.World.terrainHeight(s.x, s.z, G.mission.seed);
    if (s.kind === 'retardant') {
      const hx = Math.sin(s.heading || 0), hz = Math.cos(s.heading || 0);
      G.retardant.push({
        x1: s.x - hx * 95, z1: s.z - hz * 95,
        x2: s.x + hx * 95, z2: s.z + hz * 95,
      });
      let coated = 0;
      for (const f of G.fires) {
        if (f.hp > 0 && nearRetardant(f.x, f.z, 85)) {
          f.coated = 26;
          f.hp = Math.max(0, f.hp - 9);
          coated += 1;
        }
      }
      G.score += 120 + coated * 60;
      spawnParticles('spray', s.x, gy + 8, s.z, 30, 60, 26);
      flash(coated ? 'FIREBREAK SET — ' + coated + ' CLUSTER' + (coated > 1 ? 'S' : '') + ' COATED'
        : 'FIREBREAK SET', '#ff9a70');
      EMB.Audio.splash(true);
      updateFireTotals();
      return;
    }
    spawnParticles('water', s.x, gy + 6, s.z, 42, 46, 30);
    spawnParticles('spray', s.x, gy + 10, s.z, 26, 34, 42);
    let totalDamage = 0, bestDist = 1e9;
    for (const f of G.fires) {
      if (f.hp <= 0) continue;
      const d = Math.hypot(f.x - s.x, f.z - s.z);
      bestDist = Math.min(bestDist, d);
      if (d < 150) {
        const dmg = (s.power || G.planeType.power) * (s.amount / (s.tank || G.planeType.tank))
          * Math.max(0, 1 - d / 150);
        f.hp -= dmg;
        totalDamage += dmg;
        spawnParticles('steam', f.x, f.y + 26, f.z, 30, 40, 36);
        if (f.hp <= 0) {
          f.hp = 0;
          G.score += 300;
          flash('FIRE OUT! +300', '#b8f0a8');
          EMB.Audio.chime(4);
        }
      }
    }
    if (totalDamage > 7) {
      if (!s.wingman) { G.hits += 1; G.combo += 1; }
      const pts = Math.round(totalDamage * 4) + G.combo * 25;
      G.score += pts;
      EMB.Audio.splash(totalDamage > 30);
      EMB.Audio.steam();
      if (bestDist < 48) flash('PERFECT DROP! +' + pts, '#7dff6a');
      else if (G.flashT <= 0) flash('ON TARGET +' + pts, '#ffd23e');
      EMB.Audio.chime(Math.min(7, G.combo));
    } else {
      if (!s.wingman) G.combo = 0;
      EMB.Audio.splash(false);
      if (G.flashT <= 0) flash('MISSED THE FIRE LINE', '#ffb37a');
    }
    updateFireTotals();
  }

  function spawnParticles(kind, x, y, z, count, spread, up) {
    for (let i = 0; i < count; i++) {
      if (G.particles.length > 900) break;
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * spread;
      G.particles.push({
        kind,
        x: x + Math.cos(a) * r * 0.5, y: y + Math.random() * 8, z: z + Math.sin(a) * r * 0.5,
        vx: Math.cos(a) * r * 0.7, vy: up * (0.4 + Math.random() * 0.9), vz: Math.sin(a) * r * 0.7,
        life: 0, maxLife: kind === 'steam' ? 2.4 : 1.3,
        size: kind === 'steam' ? 4.5 + Math.random() * 5.5 : kind === 'ember' ? 1.5 + Math.random() * 1.6 : 2.2 + Math.random() * 2.6,
      });
    }
  }

  function updateFireTotals() {
    G.fireLeft = G.fires.reduce((a, f) => a + Math.max(0, f.hp), 0);
  }

  function updateObjective() {
    const p = G.plane;
    if (!p) return;
    const live = G.fires.filter((f) => f.hp > 0);
    if (p.water < G.planeType.tank * 0.22 && live.length) {
      G.objective = { x: L.lake.x, y: L.lake.level, z: L.lake.z, kind: 'lake' };
      G.prompt = 'Tank low — skim the lake low and steady to refill';
    } else if (live.length) {
      let best = live[0], bd = 1e18;
      for (const f of live) {
        const d = Math.hypot(f.x - p.x, f.z - p.z);
        if (d < bd) { bd = d; best = f; }
      }
      G.objective = { x: best.x, y: best.y, z: best.z, kind: 'fire' };
      G.prompt = G.reticle && G.fires.some((f) => f.hp > 0
        && Math.hypot(f.x - G.reticle.x, f.z - G.reticle.z) < 95)
        ? 'Reticle green — SPACE to drop!'
        : 'Dive on the fire line — drop when the reticle turns green';
    } else {
      G.objective = null;
      G.prompt = '';
    }
  }

  function finishMission(won, reason) {
    let grade = '—', stars = 0;
    if (won) {
      const acc = G.drops ? G.hits / G.drops : 0;
      const timeFrac = Math.max(0, G.timer / G.mission.time);
      const points = G.townHp * 0.38 + Math.max(0, G.plane.hull) * 0.22
        + acc * 22 + timeFrac * 18;
      grade = points >= 84 ? 'S' : points >= 70 ? 'A' : points >= 55 ? 'B' : 'C';
      stars = grade === 'S' || grade === 'A' ? 3 : grade === 'B' ? 2 : 1;
      G.score += Math.round(G.timer) * 5 + Math.round(G.townHp) * 10;
      progress.stars[G.missionIdx] = Math.max(progress.stars[G.missionIdx], stars);
      progress.best[G.missionIdx] = Math.max(progress.best[G.missionIdx], G.score);
      saveProgress();
      EMB.Audio.fanfare();
    } else {
      EMB.Audio.fail();
      flash(reason || 'MISSION FAILED', '#ff9a80');
    }
    G.result = { won, grade, stars, reason };
    G.screen = 'done';
  }

  // ---- simulation ---------------------------------------------------------------
  function update(dt) {
    G.time += dt;
    if (G.flashT > 0) G.flashT -= dt;
    if (G.dropStream > 0) G.dropStream -= dt;
    if (G.turbulence > 0) G.turbulence = Math.max(0, G.turbulence - dt * 1.6);

    // Particles always drift (menu demo included).
    for (const p of G.particles) {
      p.life += dt;
      p.x += (p.vx + G.windVec.x * 0.4) * dt;
      p.y += p.vy * dt;
      p.z += (p.vz + G.windVec.z * 0.4) * dt;
      p.vy -= (p.kind === 'water' || p.kind === 'spray' ? 46 : -4) * dt;
      if (p.kind === 'steam') p.size += dt * 3.6;
    }
    G.particles = G.particles.filter((p) => p.life < p.maxLife);

    if (G.screen !== 'fly' || G.paused || G.shotMode) {
      EMB.Audio.engine(0.4, G.screen === 'fly' && !G.paused);
      return;
    }

    const p = G.plane, type = G.planeType;
    G.elapsed += dt;
    G.timer -= dt;
    if (G.timer <= 0) {
      G.timer = 0;
      if (!G.mission.forgiving) { finishMission(false, 'OUT OF TIME'); return; }
    }
    if (G.hurtT > 0) G.hurtT -= dt;

    // --- controls: keyboard, or hold the mouse to steer toward it.
    let bankIn = 0, pitchIn = 0;
    if (keys.KeyA || keys.ArrowLeft) bankIn -= 1;
    if (keys.KeyD || keys.ArrowRight) bankIn += 1;
    if (keys.KeyW || keys.ArrowUp) pitchIn += 1;
    if (keys.KeyS || keys.ArrowDown) pitchIn -= 1;
    if (mouse.down && G.screen === 'fly') {
      bankIn = Math.max(-1, Math.min(1, (mouse.x / W - 0.5) * 2.6));
      pitchIn = Math.max(-1, Math.min(1, (0.52 - mouse.y / H) * 2.4));
    }
    p.bank += (bankIn - p.bank) * Math.min(1, dt * 5);
    p.pitchVis += (pitchIn - p.pitchVis) * Math.min(1, dt * 4.5);
    p.heading += p.bank * type.turn * dt;

    G.boosting = !!(keys.ShiftLeft || keys.ShiftRight);
    const targetSpeed = type.speed + (G.boosting ? 40 : 0)
      - pitchIn * 13 + (G.scooping ? -16 : 0);
    p.speed += (targetSpeed - p.speed) * Math.min(1, dt * 0.9);
    p.vy += ((pitchIn * 30) - p.vy) * Math.min(1, dt * 2.6);

    p.x += Math.sin(p.heading) * p.speed * dt;
    p.z += Math.cos(p.heading) * p.speed * dt;
    p.y += p.vy * dt;
    if (p.y > 300) { p.y = 300; p.vy = Math.min(p.vy, 0); }

    // Soft valley bounds: warn, then gently push back.
    G.warning = '';
    if (Math.abs(p.x) > L.bounds || p.z > L.bounds || p.z < -L.bounds) {
      G.warning = 'TURN BACK — LEAVING THE VALLEY';
      p.x = Math.max(-L.bounds - 120, Math.min(L.bounds + 120, p.x));
      p.z = Math.max(-L.bounds - 120, Math.min(L.bounds + 120, p.z));
    }

    // --- lake scooping: low, steady, over water.
    const overLake = EMB.World.inLake(p.x, p.z);
    G.scooping = overLake && p.y < L.lake.level + 17 && p.speed < type.speed + 26
      && p.water < type.tank;
    if (G.scooping) {
      p.water = Math.min(type.tank, p.water + type.scoop * dt);
      if (Math.random() < 0.75) {
        spawnParticles('spray',
          p.x - Math.sin(p.heading) * 14, L.lake.level + 3,
          p.z - Math.cos(p.heading) * 14, 3, 16, 30);
      }
      G.scoopSndT -= dt;
      if (G.scoopSndT <= 0) { EMB.Audio.scoop(); G.scoopSndT = 0.32; }
      if (p.water >= type.tank && G.flashT <= 0) flash('TANK FULL — BACK TO THE FIRE', '#a8dcff');
    }

    // --- terrain and water contact.
    const groundY = overLake ? L.lake.level
      : EMB.World.terrainHeight(p.x, p.z, G.mission.seed);
    if (p.y < groundY + 7) {
      const hard = p.vy < -17 || (!overLake && p.speed > type.speed + 22);
      if (G.hurtT <= 0 && (hard || !overLake)) {
        const dmg = overLake ? 5 : (hard ? 17 : 9);
        p.hull -= dmg;
        G.turbulence = 1;
        G.hurtT = 0.9;
        EMB.Audio.thud();
        flash(overLake ? 'HULL SLAP! +' + '−' + dmg : 'TERRAIN STRIKE −' + dmg + ' HULL', '#ff9a80');
        if (p.hull <= 0) {
          if (G.mission.forgiving) {
            p.hull = 55; p.y = 110; p.vy = 6;
            flash('CREW PULLED YOU OUT — FLY ON', '#ffd97a');
          } else {
            finishMission(false, 'PLANE DOWN');
            return;
          }
        }
      }
      p.y = groundY + 7;
      p.vy = Math.max(p.vy, 9);
    }
    if (p.hull < 32) G.warning = 'HULL CRITICAL';

    // --- falling water sheets.
    for (const s of G.falling) {
      s.vy -= 58 * dt;
      s.vx += G.windVec.x * 0.55 * dt;
      s.vz += G.windVec.z * 0.55 * dt;
      s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
      if (Math.random() < 0.9) spawnParticles('water', s.x, s.y, s.z, 2, 22, -6);
      const gy = EMB.World.inLake(s.x, s.z) ? L.lake.level
        : EMB.World.terrainHeight(s.x, s.z, G.mission.seed);
      if (s.y <= gy + 2) { s.landed = true; landSheet(s); }
    }
    G.falling = G.falling.filter((s) => !s.landed);

    // --- wingman circuit: lake -> fire line -> drop -> lake.
    const wm = G.wingman;
    if (wm) {
      if (wm.dropStream > 0) wm.dropStream -= dt;
      const live = G.fires.filter((f) => f.hp > 0);
      let tx, tz, ty;
      if (wm.state === 'toLake' || !live.length) {
        tx = L.lake.x + 60; tz = L.lake.z - 60; ty = 26;
        if (Math.hypot(wm.x - tx, wm.z - tz) < 130) wm.state = 'toFire';
      } else {
        let best = live[0], bd = 1e18;
        for (const f of live) {
          const d = Math.hypot(f.x - wm.x, f.z - wm.z);
          if (d < bd) { bd = d; best = f; }
        }
        tx = best.x; tz = best.z - 130; ty = 78;
        wm.dropT -= dt;
        if (bd < 175 && wm.dropT <= 0) {
          wm.dropT = 15 + Math.random() * 6;
          wm.dropStream = 0.8;
          wm.state = 'toLake';
          G.wingDrops += 1;
          G.falling.push({
            wingman: true, power: 40, tank: 60, amount: 52,
            x: wm.x, y: wm.y - 4, z: wm.z,
            vx: Math.sin(wm.heading) * wm.speed * 0.92, vy: -8,
            vz: Math.cos(wm.heading) * wm.speed * 0.92,
          });
          if (G.flashT <= 0) flash('JUNIPER: "DROPPING ON THE LINE"', '#a8dcff');
        }
      }
      const want = Math.atan2(tx - wm.x, tz - wm.z);
      let dh = want - wm.heading;
      while (dh > Math.PI) dh -= Math.PI * 2;
      while (dh < -Math.PI) dh += Math.PI * 2;
      wm.bank += (Math.max(-0.7, Math.min(0.7, dh * 1.4)) - wm.bank) * Math.min(1, dt * 3);
      wm.heading += wm.bank * 0.62 * dt;
      wm.x += Math.sin(wm.heading) * wm.speed * dt;
      wm.z += Math.cos(wm.heading) * wm.speed * dt;
      wm.y += (ty - wm.y) * Math.min(1, dt * 0.8);
    }

    // --- fire simulation: regrowth, downwind spot fires, town pressure.
    let townPressure = 0;
    for (const f of G.fires) {
      if (f.hp <= 0) continue;
      if (f.coated > 0) f.coated -= dt;
      f.hp = Math.min(f.maxHp * 1.18,
        f.hp + G.mission.spread * dt * (1 + G.mission.windSpeed / 16)
          * (f.coated > 0 ? 0.35 : 1));
      const td = Math.hypot(f.x - L.town.x, f.z - L.town.z);
      if (td < 340) townPressure += (1 - td / 340) * (f.hp / f.maxHp);
      // Embers near the plane sell the heat.
      if (Math.hypot(f.x - p.x, f.z - p.z) < 420 && Math.random() < 0.35) {
        spawnParticles('ember', f.x, f.y + 22, f.z, 1, 30, 34);
      }
    }
    if (townPressure > 0) {
      G.townHp -= townPressure * dt * 1.15;
      G.alarmT -= dt;
      if (G.townHp < 45 && G.alarmT <= 0) { EMB.Audio.alarm(); G.alarmT = 2.6; }
      if (G.townHp <= 0) {
        G.townHp = 0;
        finishMission(false, 'THE TOWN BURNED');
        return;
      }
    }
    G.reigniteT -= dt;
    if (G.reigniteT <= 0) {
      G.reigniteT = G.mission.reignite * (0.75 + Math.random() * 0.6);
      const live = G.fires.filter((f) => f.hp > 0);
      if (live.length && live.length < G.mission.fires + 4) {
        const src = live[Math.floor(Math.random() * live.length)];
        const dist = 95 + Math.random() * 85;
        const wl = Math.hypot(G.windVec.x, G.windVec.z) || 1;
        const nx = src.x + (G.windVec.x / wl) * dist + (Math.random() - 0.5) * 70;
        const nz = src.z + (G.windVec.z / wl) * dist + (Math.random() - 0.5) * 70;
        if (!EMB.World.inLake(nx, nz) && !nearRetardant(nx, nz, 70)) {
          G.fires.push({
            x: nx, z: nz, y: EMB.World.terrainHeight(nx, nz, G.mission.seed),
            hp: 34, maxHp: G.mission.fireHp, phase: Math.random() * 6.28, smoke: Math.random(),
          });
          G.fireTotal += 34;
          flash('SPOT FIRE DOWNWIND!', '#ffb37a');
        }
      }
    }
    updateFireTotals();
    if (G.fireLeft <= 1) { finishMission(true); return; }

    G.reticle = p.water > 1 ? predictLanding() : null;
    updateObjective();
    EMB.Audio.engine(Math.max(0, Math.min(1, (p.speed - 50) / 90)), true);
  }

  // ---- screenshot scenes (real game state, staged for the cover shots) -------
  function setupShot(n) {
    G.shotMode = n;
    if (n === 1) { // Dive-drop on the fire line, town behind, wingman alongside.
      G.planeIdx = 1; setupWorld(2);
      G.screen = 'fly';
      Object.assign(G.plane, { x: -16, y: 74, z: 66, heading: 0.1, bank: -0.3, pitchVis: -0.55, speed: 94, water: 74, hull: 92 });
      Object.assign(G.wingman, { x: -128, y: 88, z: 205, heading: 0.16, bank: -0.34, dropStream: 0.8, state: 'toLake' });
      G.retardant.push({ x1: -215, z1: 402, x2: 190, z2: 428 });
      G.combo = 3;
      G.falling.push({ x: 4, y: 52, z: 196, vx: 58, vy: -30, vz: 80, amount: 80 });
      G.dropStream = 0.8; G.score = 2480; G.timer = 222; G.drops = 3; G.hits = 3;
      G.prompt = 'Reticle green — SPACE to drop!';
      spawnParticles('steam', 30, 60, 230, 26, 50, 30);
      spawnParticles('water', 2, 44, 168, 30, 26, -4);
    } else if (n === 2) { // Skimming the lake, tank filling.
      G.planeIdx = 0; setupWorld(0);
      G.screen = 'fly';
      Object.assign(G.plane, { x: -455, y: 15, z: -150, heading: 0.06, bank: 0.12, pitchVis: 0.05, speed: 88, water: 34, hull: 100 });
      Object.assign(G.wingman, { x: -330, y: 42, z: -40, heading: 0.5, bank: 0.3, state: 'toFire' });
      G.scooping = true; G.score = 640; G.timer = 261;
      G.prompt = 'Tank low — skim the lake low and steady to refill';
      spawnParticles('spray', -455, 8, -168, 40, 30, 34);
    } else if (n === 3) { // Night fire.
      G.planeIdx = 2; setupWorld(4);
      G.screen = 'fly';
      Object.assign(G.plane, { x: 24, y: 82, z: 30, heading: -0.04, bank: 0.2, pitchVis: -0.4, speed: 90, water: 132, hull: 88 });
      Object.assign(G.wingman, { x: 150, y: 92, z: 96, heading: -0.2, bank: 0.36, dropStream: 0.8, state: 'toLake' });
      G.retardant.push({ x1: -190, z1: 330, x2: 210, z2: 318 });
      G.combo = 4;
      G.falling.push({ x: 18, y: 56, z: 190, vx: 55, vy: -28, vz: 78, amount: 120 });
      G.dropStream = 0.8; G.score = 3120; G.timer = 187; G.drops = 5; G.hits = 4;
      G.townHp = 81;
      G.prompt = 'Dive on the fire line — drop when the reticle turns green';
      spawnParticles('steam', -20, 62, 250, 30, 56, 30);
      spawnParticles('ember', 40, 50, 220, 24, 60, 40);
    } else if (n === 4) { // Mission map over the live valley.
      progress.stars = [3, 3, 2, 0, 0, 0, 0, 0, 0, 0];
      G.planeIdx = 1; setupWorld(2);
      G.screen = 'menu';
      Object.assign(G.plane, { x: -120, y: 96, z: -180, heading: 0.22, bank: -0.15, pitchVis: -0.2, water: 88 });
    }
    G.reticle = G.plane.water > 1 ? predictLanding() : null;
    if (n !== 4) updateObjective();
    if (n === 1) G.prompt = 'Reticle green — SPACE to drop!';
    if (n === 2) G.prompt = 'Tank low — skim the lake low and steady to refill';
  }

  // ---- boot and loop -------------------------------------------------------------
  setupWorld(0);
  const shotParam = new URLSearchParams(location.search).get('shot');
  if (shotParam) setupShot(Math.max(1, Math.min(4, parseInt(shotParam, 10) || 1)));

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    // Menu demo: the plane cruises the valley behind the mission map.
    if (G.screen === 'menu' && !G.shotMode) {
      const p = G.plane;
      p.heading += dt * 0.055;
      p.bank = -0.28;
      p.x += Math.sin(p.heading) * 46 * dt;
      p.z += Math.cos(p.heading) * 46 * dt;
      p.y = 96 + Math.sin(G.time * 0.4) * 10;
      if (Math.hypot(p.x, p.z - 160) > 780) {
        p.x = L.start.x; p.z = L.start.z; p.heading = 0.2;
      }
    }
    update(dt);
    EMB.Render.drawScene(ctx, W, H, G);
    if (G.screen === 'menu') EMB.UI.drawMenu(ctx, W, H, G, progress);
    else {
      EMB.UI.drawHUD(ctx, W, H, G);
      if (G.paused) EMB.UI.drawPause(ctx, W, H, G);
      if (G.screen === 'done') EMB.UI.drawResults(ctx, W, H, G);
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
