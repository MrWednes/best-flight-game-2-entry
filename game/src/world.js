// Emberline — deterministic terrain and scenery.
// The valley is a heightfield: hills around a flat town bench, a lake basin
// to the west and a runway strip. Same seed, same valley, every load.
'use strict';
window.EMB = window.EMB || {};

EMB.World = (function () {
  const L = EMB.LAYOUT;

  // Small integer hash -> [0,1). Stable across runs and machines.
  function hash2(x, z, seed) {
    let h = (x * 374761393 + z * 668265263 + seed * 974634211) | 0;
    h = (h ^ (h >> 13)) | 0;
    h = Math.imul(h, 1274126177);
    return ((h ^ (h >> 16)) >>> 0) / 4294967296;
  }

  // Smooth value noise over a coarse lattice.
  function noise(x, z, scale, seed) {
    const gx = x / scale, gz = z / scale;
    const ix = Math.floor(gx), iz = Math.floor(gz);
    const fx = gx - ix, fz = gz - iz;
    const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
    const a = hash2(ix, iz, seed), b = hash2(ix + 1, iz, seed);
    const c = hash2(ix, iz + 1, seed), d = hash2(ix + 1, iz + 1, seed);
    return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
  }

  function smoothstep(a, b, v) {
    const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
    return t * t * (3 - 2 * t);
  }

  // Ellipse distance: <1 inside.
  function ellipse(x, z, e) {
    const dx = (x - e.x) / e.rx, dz = (z - e.z) / e.rz;
    return Math.sqrt(dx * dx + dz * dz);
  }

  function terrainHeight(x, z, seed) {
    // Rolling hills, higher toward the valley rim.
    const rim = Math.min(1, Math.hypot(x, z - 120) / 1250);
    let h = 8
      + noise(x, z, 520, seed) * 46
      + noise(x, z, 210, seed + 7) * 22
      + noise(x, z, 84, seed + 13) * 7
      + rim * rim * 150;

    // Lake basin: carve down below the water level.
    const ld = ellipse(x, z, L.lake);
    if (ld < 1.35) {
      const t = smoothstep(1.35, 0.82, ld);
      h = h * (1 - t) + (-7) * t;
    }
    // Town bench: flat building ground.
    const td = Math.hypot(x - L.town.x, z - L.town.z);
    if (td < L.town.r * 1.5) {
      const t = smoothstep(L.town.r * 1.5, L.town.r * 0.75, td);
      h = h * (1 - t) + 10 * t;
    }
    // Runway strip east of town.
    const rx = Math.abs(x - L.runway.x), rz = Math.abs(z - L.runway.z);
    if (rx < 90 && rz < L.runway.len * 0.75) {
      const t = smoothstep(90, 40, rx) * smoothstep(L.runway.len * 0.75, L.runway.len * 0.5, rz);
      h = h * (1 - t) + 10 * t;
    }
    // Fire band clearing: gentler ground so the fire line reads clearly.
    if (z > 60 && z < 500 && Math.abs(x) < 460) {
      const t = smoothstep(60, 170, z) * smoothstep(500, 400, z)
        * smoothstep(460, 330, Math.abs(x));
      h = h * (1 - t * 0.55) + 16 * (t * 0.55);
    }
    return h;
  }

  function inLake(x, z) { return ellipse(x, z, L.lake) < 0.94; }
  function lakeShore(x, z) { return ellipse(x, z, L.lake); }

  // Seeded scenery for one mission: pine forest, town houses, depot tanks.
  function buildScenery(mission) {
    const seed = mission.seed;
    const trees = [];
    let guard = 0;
    while (trees.length < 850 && guard++ < 6000) {
      const x = (hash2(guard, 3, seed) * 2 - 1) * 1350;
      const z = (hash2(guard, 5, seed) * 2 - 1) * 1250 + 120;
      if (inLake(x, z)) continue;
      if (Math.hypot(x - L.town.x, z - L.town.z) < L.town.r * 0.95) continue;
      if (Math.abs(x - L.runway.x) < 46 && Math.abs(z - L.runway.z) < L.runway.len * 0.6) continue;
      // Forest density follows the noise so clearings and woods alternate.
      if (noise(x, z, 380, seed + 31) < 0.38) continue;
      trees.push({
        x, z,
        y: terrainHeight(x, z, seed),
        s: 0.75 + hash2(guard, 9, seed) * 0.9,
        tint: hash2(guard, 11, seed),
      });
    }

    const houses = [];
    const roofCols = ['#a34a38', '#7a5a44', '#5d6b7a', '#8c4a52', '#6b7a4a'];
    for (let i = 0; i < 64; i++) {
      const a = hash2(i, 21, seed) * Math.PI * 2;
      const r = Math.sqrt(hash2(i, 23, seed)) * L.town.r * 0.82;
      const x = L.town.x + Math.cos(a) * r;
      const z = L.town.z + Math.sin(a) * r * 0.8;
      houses.push({
        x, z, y: 10,
        w: 16 + hash2(i, 27, seed) * 16,
        d: 14 + hash2(i, 29, seed) * 14,
        h: 10 + hash2(i, 31, seed) * 20,
        roof: roofCols[i % roofCols.length],
        lit: hash2(i, 33, seed),
      });
    }
    // Church tower + water tower as town landmarks.
    houses.push({ x: L.town.x - 30, z: L.town.z + 20, y: 10, w: 18, d: 18, h: 52, roof: '#4a5568', lit: 0.9, tower: true });
    houses.push({ x: L.town.x + 95, z: L.town.z - 55, y: 10, w: 22, d: 22, h: 40, roof: '#8c6a4a', lit: 0.4, tank: true });

    // Fuel depot tanks south-east of the fire band (the Tank Farm mission).
    const tanks = [];
    for (let i = 0; i < 6; i++) {
      tanks.push({
        x: 430 + (i % 3) * 62, z: 250 + Math.floor(i / 3) * 66,
        y: terrainHeight(430 + (i % 3) * 62, 250 + Math.floor(i / 3) * 66, seed),
        r: 24, h: 20,
      });
    }
    // Ground crews: fire trucks holding the highway south of town.
    const trucks = [];
    for (let i = 0; i < 5; i++) {
      const x = 60 + (i % 2 === 0 ? -16 : 16);
      const z = 430 + i * 34;
      trucks.push({ x, z, y: terrainHeight(x, z, seed), phase: i * 1.37 });
    }
    // Rock outcrops on the slopes.
    const rocks = [];
    for (let i = 0; i < 90; i++) {
      const x = (hash2(i, 101, seed) * 2 - 1) * 1250;
      const z = (hash2(i, 103, seed) * 2 - 1) * 1150 + 120;
      if (inLake(x, z) || Math.hypot(x - L.town.x, z - L.town.z) < L.town.r) continue;
      const y = terrainHeight(x, z, seed);
      if (y < 42) continue;
      rocks.push({ x, z, y, s: 7 + hash2(i, 107, seed) * 15, tint: hash2(i, 109, seed) });
    }
    return { trees, houses, tanks, trucks, rocks };
  }

  // Starting fire clusters strung along the band, two fronts if asked.
  function buildFires(mission) {
    const fires = [];
    const B = L.fireBand;
    for (let i = 0; i < mission.fires; i++) {
      const t = mission.fires === 1 ? 0.5 : i / (mission.fires - 1);
      let x = -B.xSpread + t * B.xSpread * 2;
      x += (hash2(i, 41, mission.seed) - 0.5) * 90;
      let z = B.zMin + hash2(i, 43, mission.seed) * (B.zMax - B.zMin);
      if (mission.twoFronts && i % 2 === 1) { x = x * 0.55 + 190; z += 130; }
      fires.push({
        x, z,
        y: terrainHeight(x, z, mission.seed),
        hp: mission.fireHp * (0.8 + hash2(i, 47, mission.seed) * 0.45),
        maxHp: mission.fireHp,
        phase: hash2(i, 49, mission.seed) * Math.PI * 2,
        smoke: hash2(i, 51, mission.seed),
      });
    }
    return fires;
  }

  return { hash2, noise, terrainHeight, inLake, lakeShore, buildScenery, buildFires };
})();
