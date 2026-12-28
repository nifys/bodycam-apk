/* ===== 01-audio: полностью синтезированный звук (WebAudio) ===== */
const AUDIO = (() => {
  let ctx = null, master, sfxBus, ambBus, echoIn, noiseBuf, ready = false;
  let windGain, droneGain, eventT = 6;
  const V = { x: 0, y: 0, z: 0 };

  function init() {
    if (ready) { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = S.volMaster;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18; comp.ratio.value = 6; comp.attack.value = .003; comp.release.value = .25;
      master.connect(comp); comp.connect(ctx.destination);
      sfxBus = ctx.createGain(); sfxBus.gain.value = S.volSfx; sfxBus.connect(master);
      ambBus = ctx.createGain(); ambBus.gain.value = S.volAmb; ambBus.connect(master);
      // эхо-шина (промульсия двора)
      echoIn = ctx.createGain(); echoIn.gain.value = 1;
      const dly = ctx.createDelay(1); dly.delayTime.value = .13;
      const fb = ctx.createGain(); fb.gain.value = .32;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1300;
      echoIn.connect(dly); dly.connect(lp); lp.connect(fb); fb.connect(dly); lp.connect(sfxBus);
      // белый шум 2с
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      // ветер
      const wind = ctx.createBufferSource(); wind.buffer = noiseBuf; wind.loop = true;
      const wf = ctx.createBiquadFilter(); wf.type = 'lowpass'; wf.frequency.value = 380; wf.Q.value = .6;
      windGain = ctx.createGain(); windGain.gain.value = .05;
      const lfo = ctx.createOscillator(); lfo.frequency.value = .07;
      const lfoG = ctx.createGain(); lfoG.gain.value = 130;
      lfo.connect(lfoG); lfoG.connect(wf.frequency); lfo.start();
      wind.connect(wf); wf.connect(windGain); windGain.connect(ambBus); wind.start();
      // дрон (меню)
      droneGain = ctx.createGain(); droneGain.gain.value = .05;
      const df = ctx.createBiquadFilter(); df.type = 'lowpass'; df.frequency.value = 260;
      [54, 54.7, 108.3].forEach((f, i) => {
        const o = ctx.createOscillator(); o.type = i === 2 ? 'sine' : 'sawtooth'; o.frequency.value = f;
        const g = ctx.createGain(); g.gain.value = i === 2 ? .3 : .5;
        o.connect(g); g.connect(df); o.start();
      });
      df.connect(droneGain); droneGain.connect(ambBus);
      ready = true;
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    } catch (e) { console.warn('audio', e); }
  }

  function panner(pos) {
    const p = ctx.createPanner();
    p.panningModel = 'equalpower'; p.distanceModel = 'inverse';
    p.refDistance = 4; p.maxDistance = 160; p.rolloffFactor = 1.35;
    if (p.positionX) { p.positionX.value = pos.x; p.positionY.value = pos.y; p.positionZ.value = pos.z; }
    else p.setPosition(pos.x, pos.y, pos.z);
    p.connect(sfxBus);
    return p;
  }
  function out(pos, echoAmt) {
    const node = pos ? panner(pos) : sfxBus;
    if (echoAmt) {
      const s = ctx.createGain(); s.gain.value = echoAmt;
      const tap = ctx.createGain(); tap.gain.value = 1;
      tap.connect(node); tap.connect(s); s.connect(echoIn);
      return tap;
    }
    return node;
  }
  function noise(t0, dur, type, f0, f1, q, peak, dest, attack = .001) {
    const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.playbackRate.value = rand(.9, 1.1);
    const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t0);
    f.frequency.exponentialRampToValueAtTime(Math.max(f1, 20), t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(peak, t0 + attack);
    g.gain.exponentialRampToValueAtTime(.0008, t0 + dur);
    src.connect(f); f.connect(g); g.connect(dest);
    src.start(t0, rand(0, 1)); src.stop(t0 + dur + .05);
  }
  function tone(t0, dur, type, f0, f1, peak, dest, attack = .002) {
    const o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t0);
    o.frequency.exponentialRampToValueAtTime(Math.max(f1, 15), t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(peak, t0 + attack);
    g.gain.exponentialRampToValueAtTime(.0008, t0 + dur);
    o.connect(g); g.connect(dest);
    o.start(t0); o.stop(t0 + dur + .05);
  }
  const now = () => ctx.currentTime;

  const SHOTS = {
    ak:      { bp: [1900, 420], dur: .16, g: .55, th: [150, 48, .1, .42], tail: .22, echo: .5 },
    smg:     { bp: [2300, 620], dur: .11, g: .44, th: [170, 68, .07, .3], tail: .14, echo: .4 },
    pistol:  { bp: [2700, 750], dur: .1, g: .48, th: [180, 75, .06, .34], tail: .13, echo: .42 },
    shotgun: { bp: [1300, 190], dur: .3, g: .75, th: [110, 34, .2, .6], tail: .34, echo: .7 },
    enemy:   { bp: [1600, 380], dur: .15, g: .5, th: [140, 45, .1, .36], tail: .2, echo: .5 }
  };

  const api = {
    get ready() { return ready; },
    init,
    setVolumes() { if (!ready) return; master.gain.value = S.volMaster; sfxBus.gain.value = S.volSfx; ambBus.gain.value = S.volAmb; },
    menuMode(on) { if (!ready) return; droneGain.gain.setTargetAtTime(on ? .05 : .016, now(), .8); },
    listener(pos, fwd) {
      if (!ready) return; const l = ctx.listener;
      if (l.positionX) {
        l.positionX.value = pos.x; l.positionY.value = pos.y; l.positionZ.value = pos.z;
        l.forwardX.value = fwd.x; l.forwardY.value = fwd.y; l.forwardZ.value = fwd.z;
        l.upX.value = 0; l.upY.value = 1; l.upZ.value = 0;
      } else { l.setPosition(pos.x, pos.y, pos.z); l.setOrientation(fwd.x, fwd.y, fwd.z, 0, 1, 0); }
    },
    shot(kind, pos) {
      if (!ready) return; const r = SHOTS[kind] || SHOTS.ak, t = now(), dest = out(pos, r.echo);
      noise(t, r.dur, 'bandpass', r.bp[0], r.bp[1], 1.1, r.g, dest);
      tone(t, r.th[2], 'triangle', r.th[0], r.th[1], r.th[3], dest);
      noise(t + .02, r.tail, 'lowpass', 900, 240, .7, r.g * .3, dest, .01);
    },
    dry() { if (!ready) return; tone(now(), .035, 'square', 950, 700, .12, sfxBus); },
    step(run, crouch) {
      if (!ready) return; const t = now(), g = crouch ? .05 : run ? .17 : .11;
      noise(t, .07, 'lowpass', rand(420, 620), 180, .8, g, sfxBus);
      tone(t, .045, 'sine', rand(80, 105), 55, g * .5, sfxBus);
    },
    reload(dur) {
      if (!ready) return; const t = now();
      [[.12, 1500], [.45, 1100], [.78, 1800]].forEach(([p, f]) => {
        noise(t + dur * p, .035, 'highpass', f, f * .7, 1, .2, sfxBus);
      });
      tone(t + dur * .9, .07, 'triangle', 620, 300, .16, sfxBus);
    },
    swap() { if (!ready) return; const t = now(); noise(t, .04, 'highpass', 1400, 900, 1, .14, sfxBus); noise(t + .09, .04, 'highpass', 1900, 1200, 1, .12, sfxBus); },
    hit(kill, hs) {
      if (!ready) return; const t = now();
      tone(t, .035, 'square', hs ? 2400 : 1750, hs ? 2000 : 1500, .17, sfxBus);
      if (kill) { tone(t + .05, .05, 'square', 1150, 900, .17, sfxBus); tone(t + .1, .06, 'square', 850, 650, .14, sfxBus); }
    },
    hurt() { if (!ready) return; const t = now(); noise(t, .13, 'lowpass', 340, 120, .8, .42, sfxBus); tone(t, .16, 'sine', 130, 55, .3, sfxBus); },
    heartbeat() { if (!ready) return; const t = now(); tone(t, .09, 'sine', 58, 40, .5, sfxBus); tone(t + .17, .08, 'sine', 52, 38, .38, sfxBus); },
    explosion(pos) {
      if (!ready) return; const t = now(), dest = out(pos, .85);
      noise(t, 1.15, 'lowpass', 850, 55, .7, .95, dest, .004);
      tone(t, .75, 'sine', 85, 26, .85, dest, .004);
      noise(t, .2, 'bandpass', 3000, 900, 1, .3, dest);
    },
    bounce(pos) { if (!ready) return; tone(now(), .05, 'triangle', rand(280, 360), 140, .14, pos ? panner(pos) : sfxBus); },
    pickup(kind) {
      if (!ready) return; const t = now(), a = kind === 'med' ? 520 : 660;
      tone(t, .07, 'sine', a, a * 1.2, .15, sfxBus); tone(t + .08, .09, 'sine', a * 1.33, a * 1.6, .15, sfxBus);
    },
    click() { if (!ready) return; tone(now(), .035, 'square', 760, 620, .09, sfxBus); },
    hover() { if (!ready) return; tone(now(), .02, 'sine', 1250, 1100, .04, sfxBus); },
    waveStart() {
      if (!ready) return; const t = now();
      tone(t, .45, 'sawtooth', 220, 108, .2, sfxBus); noise(t, .5, 'lowpass', 600, 150, .8, .14, sfxBus, .1);
      tone(t + .4, .3, 'sine', 440, 440, .1, sfxBus);
    },
    waveClear() {
      if (!ready) return; const t = now();
      [523, 659, 784].forEach((f, i) => tone(t + i * .12, .3, 'sine', f, f, .12, sfxBus));
    },
    death() {
      if (!ready) return; const t = now();
      tone(t, 1.3, 'sawtooth', 200, 36, .3, sfxBus); noise(t, 1.1, 'lowpass', 420, 60, .8, .3, sfxBus, .05);
    },
    spawnCue(pos) { if (!ready) return; const t = now(), d = panner(pos); noise(t, .07, 'highpass', 2100, 1500, 1, .1, d); tone(t + .06, .05, 'square', 1400, 1200, .06, d); },
    alert() { if (!ready) return; tone(now(), .08, 'square', 1050, 950, .07, sfxBus); },
    update(dt) {
      if (!ready) return;
      eventT -= dt;
      if (eventT <= 0) {
        eventT = rand(9, 22);
        const t = now(), kind = Math.random();
        if (kind < .5) { // далёкий скрежет металла
          tone(t, rand(.5, .9), 'sawtooth', rand(160, 260), rand(60, 90), .035, ambBus, .15);
        } else { // глухой рокот
          noise(t, rand(.8, 1.6), 'lowpass', 140, 50, .7, .06, ambBus, .3);
        }
      }
    }
  };
  return api;
})();
