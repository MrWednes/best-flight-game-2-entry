// Emberline — generated WebAudio: engine, wind, scoop spray, drop, steam.
// No audio files; everything is oscillators and filtered noise.
'use strict';
window.EMB = window.EMB || {};

EMB.Audio = (function () {
  let ctx = null, master = null, engineOsc = null, engineGain = null;
  let windGain = null, muted = false;

  function noiseBuffer() {
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }
  let sharedNoise = null;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.55;
    master.connect(ctx.destination);
    sharedNoise = noiseBuffer();

    // Engine: low sawtooth + sub sine through a lowpass, pitch follows speed.
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 62;
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.value = 31;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 420;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engineOsc.connect(lp); sub.connect(lp); lp.connect(engineGain);
    engineGain.connect(master);
    engineOsc.start(); sub.start();
    engineOsc._sub = sub;

    // Wind: looping noise, bandpass, gain follows airspeed.
    const wind = ctx.createBufferSource();
    wind.buffer = sharedNoise; wind.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = 0.6;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    wind.connect(bp); bp.connect(windGain); windGain.connect(master);
    wind.start();
    return true;
  }

  function burst(dur, filterType, freq, gain, sweepTo) {
    if (!ctx) return;
    const src = ctx.createBufferSource();
    src.buffer = sharedNoise;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = ctx.createBiquadFilter();
    f.type = filterType; f.frequency.value = freq;
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, ctx.currentTime + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(); src.stop(ctx.currentTime + dur + 0.05);
  }

  function tone(freq, dur, type, gain, when, slideTo) {
    if (!ctx) return;
    const t = ctx.currentTime + (when || 0);
    const o = ctx.createOscillator();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain || 0.15, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.05);
  }

  return {
    unlock: ensure,
    setMuted(m) { muted = m; if (master) master.gain.value = m ? 0 : 0.55; },
    isMuted() { return muted; },
    engine(speedNorm, flying) {
      if (!ctx) return;
      const t = ctx.currentTime;
      const f = 52 + speedNorm * 55;
      engineOsc.frequency.setTargetAtTime(f, t, 0.1);
      engineOsc._sub.frequency.setTargetAtTime(f / 2, t, 0.1);
      engineGain.gain.setTargetAtTime(flying ? 0.055 : 0, t, 0.2);
      windGain.gain.setTargetAtTime(flying ? 0.02 + speedNorm * 0.05 : 0, t, 0.2);
    },
    scoop() { burst(0.35, 'highpass', 900, 0.10); },
    drop() { burst(0.9, 'bandpass', 500, 0.20, 160); },
    splash(big) { burst(big ? 1.1 : 0.6, 'lowpass', 900, big ? 0.30 : 0.18, 240); },
    steam() { burst(1.2, 'highpass', 2400, 0.12, 3600); },
    thud() { tone(58, 0.35, 'sine', 0.35, 0, 34); burst(0.25, 'lowpass', 300, 0.2); },
    chime(step) { tone(660 * Math.pow(1.122, step || 0), 0.35, 'triangle', 0.14); },
    alarm() { tone(880, 0.16, 'square', 0.05); tone(880, 0.16, 'square', 0.05, 0.22); },
    fanfare() {
      [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.55, 'triangle', 0.16, i * 0.13));
    },
    fail() { tone(392, 0.7, 'triangle', 0.16, 0, 196); },
  };
})();
