// Emberline — mission and aircraft data.
// Every mission is the same loop with different pressure: skim the lake to
// fill the tank, dive on the fire line, drop the water, keep the town alive
// while the wind pushes the flames toward it.
'use strict';
window.EMB = window.EMB || {};

// Palette keys: skyTop/skyBot gradient, sun disc colour, haze for distance
// fog, grass/forest/rock terrain bands, water, and night (0 day .. 1 night)
// which dims terrain and lights the town windows and the fire glow.
EMB.PALETTES = {
  morning: { skyTop: '#3d7ac8', skyBot: '#cfe8f7', sun: '#fff3c4', haze: '#bcd9ea',
             grass: '#5d9c46', meadow: '#79b356', forest: '#2f6b33', rock: '#8a7f6d',
             water: '#2e7fc4', sand: '#d9c48f', night: 0 },
  noon:    { skyTop: '#2f6fd0', skyBot: '#d8f0fb', sun: '#fffbe0', haze: '#c4e2f2',
             grass: '#55a047', meadow: '#74ba58', forest: '#2a6630', rock: '#93856f',
             water: '#1f86d8', sand: '#e2cd97', night: 0 },
  canyon:  { skyTop: '#4a86c9', skyBot: '#f2ddba', sun: '#ffe9b0', haze: '#e3cf9f',
             grass: '#7d9a4a', meadow: '#9aa856', forest: '#476b35', rock: '#b06a42',
             water: '#3a8fc0', sand: '#e0bd85', night: 0.05 },
  dusk:    { skyTop: '#35477e', skyBot: '#f7a95c', sun: '#ffb347', haze: '#d99a6c',
             grass: '#4c7a3e', meadow: '#628c48', forest: '#274d2a', rock: '#7a675a',
             water: '#35648f', sand: '#c8a878', night: 0.35 },
  night:   { skyTop: '#0a1226', skyBot: '#27355c', sun: '#e8eefc', haze: '#2a3757',
             grass: '#23402c', meadow: '#2c4d34', forest: '#162e20', rock: '#3d4450',
             water: '#173d63', sand: '#5d5a48', night: 1 },
  storm:   { skyTop: '#46586b', skyBot: '#9fb2bd', sun: '#dfe6ea', haze: '#93a7b2',
             grass: '#4a7d42', meadow: '#5d8f4e', forest: '#2c5a30', rock: '#6f6a60',
             water: '#2c6d96', sand: '#b8a67e', night: 0.15 },
  autumn:  { skyTop: '#4d84c4', skyBot: '#f3e2c2', sun: '#ffe6a8', haze: '#dec9a4',
             grass: '#8a9a44', meadow: '#b39a4a', forest: '#7a5a28', rock: '#8a7460',
             water: '#3483b8', sand: '#dcc08a', night: 0.05 },
  dawn:    { skyTop: '#5a6fae', skyBot: '#f9c489', sun: '#ffd9a0', haze: '#e0b490',
             grass: '#527f42', meadow: '#6c9a50', forest: '#2c5a30', rock: '#7f7264',
             water: '#3d7cae', sand: '#d4ba8c', night: 0.2 },
};

// windDir is the compass heading the wind blows TOWARD (degrees, 0 = north =
// +z). Fires creep downwind, so a wind toward the town is the real enemy.
// fires: starting fire clusters; spread: intensity regrowth per second;
// reignite: seconds between possible new spot fires downwind.
EMB.MISSIONS = [
  { name: 'First Smoke', place: 'Pine Hollow', diff: 1, palette: 'morning',
    desc: 'A training fire in the pines. Learn the loop: drop, skim, drop again.',
    time: 300, fires: 3, fireHp: 60, spread: 0.10, reignite: 26,
    windDir: 20, windSpeed: 4, seed: 11, forgiving: true },
  { name: 'Canyon Line', place: 'Redwall Canyon', diff: 2, palette: 'canyon',
    desc: 'Flames run up the canyon walls. The lake is small and the turns are tight.',
    time: 270, fires: 4, fireHp: 80, spread: 0.16, reignite: 22,
    windDir: 35, windSpeed: 6, seed: 23 },
  { name: 'Protect the Town', place: 'Ember Falls', diff: 2, palette: 'noon',
    desc: 'The fire line is marching straight at Ember Falls. Hold it at the river road.',
    time: 270, fires: 4, fireHp: 90, spread: 0.18, reignite: 20,
    windDir: 5, windSpeed: 7, seed: 37 },
  { name: 'Tank Farm', place: 'Kerosene Flats', diff: 3, palette: 'dusk',
    desc: 'Brush fire around the fuel depot. Every spot fire counts double here.',
    time: 250, fires: 5, fireHp: 100, spread: 0.22, reignite: 17,
    windDir: 330, windSpeed: 8, seed: 41 },
  { name: 'Night Fire', place: 'Blackpine Ridge', diff: 3, palette: 'night',
    desc: 'After dark the flames are easy to see and the lake is not. Trust the beacon.',
    time: 260, fires: 5, fireHp: 105, spread: 0.22, reignite: 18,
    windDir: 15, windSpeed: 6, seed: 53 },
  { name: 'Big Wind Day', place: 'Sirocco Valley', diff: 4, palette: 'storm',
    desc: 'A hot wind shoves the fire sideways and bends every water drop with it.',
    time: 240, fires: 5, fireHp: 110, spread: 0.28, reignite: 15,
    windDir: 60, windSpeed: 14, seed: 67 },
  { name: 'Autumn Burn', place: 'Maplewood', diff: 3, palette: 'autumn',
    desc: 'Dry leaves, fast fire. The orchard town sits right behind the tree line.',
    time: 250, fires: 6, fireHp: 105, spread: 0.26, reignite: 16,
    windDir: 350, windSpeed: 8, seed: 71 },
  { name: 'Two Fronts', place: 'Split Creek', diff: 4, palette: 'dawn',
    desc: 'Lightning split the fire in two. Triage: which front reaches town first?',
    time: 250, fires: 7, fireHp: 115, spread: 0.28, reignite: 14,
    windDir: 25, windSpeed: 9, seed: 83, twoFronts: true },
  { name: 'The Long Night', place: 'Ember Falls', diff: 5, palette: 'night',
    desc: 'The big one came back at midnight, bigger. The town is counting on you.',
    time: 280, fires: 7, fireHp: 140, spread: 0.32, reignite: 12,
    windDir: 10, windSpeed: 10, seed: 97 },
  { name: 'Emberline', place: 'The Whole Valley', diff: 5, palette: 'dusk',
    desc: 'Every crew is grounded but you. One plane, one lake, one line of fire.',
    time: 300, fires: 8, fireHp: 160, spread: 0.36, reignite: 11,
    windDir: 30, windSpeed: 12, seed: 113 },
];

// tank: water capacity; power: suppression per full tank on a bullseye;
// scoop: fill rate per second while skimming; turn: rad/s at full bank.
EMB.PLANES = [
  { name: 'Sparrow', role: 'Light scooper', tank: 60, power: 46, scoop: 34,
    speed: 92, turn: 0.85, unlockStars: 0,
    body: '#e8e4da', accent: '#d84a35', wing: '#c93b2a' },
  { name: 'Pelican', role: 'Twin-float workhorse', tank: 110, power: 78, scoop: 40,
    speed: 84, turn: 0.72, unlockStars: 6,
    body: '#f2ede0', accent: '#1f7a8c', wing: '#17616f' },
  { name: 'Albatross', role: 'Heavy water bomber', tank: 180, power: 122, scoop: 46,
    speed: 76, turn: 0.60, unlockStars: 15,
    body: '#e6e9ee', accent: '#e08a1e', wing: '#b96f14' },
];

// World layout shared by every mission (positions in metres, +z north).
// The plane starts south of the fire line, tank part-full, town beyond the
// flames and the lake off the left wing — the whole loop is visible at once.
EMB.LAYOUT = {
  start: { x: 30, y: 86, z: -330, heading: 0 },
  lake: { x: -470, z: 40, rx: 300, rz: 210, level: 3 },
  town: { x: 60, z: 640, r: 190 },
  runway: { x: 330, z: 520, len: 260, wid: 34 },
  fireBand: { zMin: 150, zMax: 380, xSpread: 300 },
  bounds: 1500,
};
