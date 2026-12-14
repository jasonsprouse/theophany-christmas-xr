// Multi-movement Templar-style cathedral audio engine + spatial winter courtyard ambience.
// Zero external dependencies; reads assets/audio-config.json so there are zero 404 console errors,
// and supports instant local MP3 drop-in from the user's computer via loadLocalFile(file).

const VOWELS = {
  a: [680, 1180, 2500],
  o: [440, 820, 2650],
  e: [420, 1650, 2550],
  u: [330, 720, 2450],
};
const VOWEL_SEQ = ['o', 'a', 'e', 'o', 'u', 'a', 'o', 'e'];

// Movement I: D Dorian solemn processional chant (original modal composition)
// Movement II: A Phrygian meditative nocturne chant
const MOVEMENTS = [
  {
    name: 'D Dorian Processional',
    drone: [38, 45], // D2, A2
    organumShift: -5, // parallel 4th below
    phrases: [
      [[50, 1.5], [53, 1], [55, 1], [57, 2.5], [55, 1], [53, 1], [57, 3.5]],
      [[57, 1], [60, 1.5], [62, 1.5], [60, 1], [57, 1], [55, 1.5], [57, 3.5]],
      [[55, 1], [53, 1], [52, 1.5], [53, 1], [50, 1.5], [52, 1], [50, 4.5]],
      [[50, 1], [53, 1], [55, 2], [57, 1.5], [60, 2], [57, 1], [55, 1.5], [57, 3.5]],
    ],
  },
  {
    name: 'A Phrygian Vespers',
    drone: [45, 52], // A2, E3
    organumShift: -7, // parallel 5th below
    phrases: [
      [[57, 1.5], [58, 1], [60, 1.5], [64, 2.5], [62, 1], [60, 1], [57, 3.5]],
      [[64, 1.5], [65, 1], [64, 1], [62, 1.5], [60, 1], [58, 1.5], [57, 4.0]],
      [[57, 1], [60, 1.5], [62, 1.5], [60, 1], [58, 1], [57, 4.5]],
    ],
  },
];

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

export class CathedralAudio {
  constructor() {
    this.ctx = null;
    this.started = false;
    this.muted = false;
    this.beat = 0.66;
    this._outside = 0;
    this._duck = 1;
    this._duckAmb = 1;
    this._duckTc = 0.3;
    this._energy = 0;
    this._customEl = null;
    this._synthGain = null;
    this._customGain = null;
    this.mode = 'idle';
  }

  async start() {
    if (this.started) return;
    this.started = true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;

    const ctx = (this.ctx = new AC());
    if (ctx.state === 'suspended') await ctx.resume();

    // Master chain with analyser for audio-reactive visuals
    this.master = ctx.createGain();
    this.master.gain.value = 0.0001;
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 128;
    this.analyser.smoothingTimeConstant = 0.84;
    this.freqData = new Uint8Array(this.analyser.frequencyBinCount);

    // Glue compressor: chant + water + wind + voice + drone show share one gentle dynamics stage (no clipping, no pumping)
    this.comp = ctx.createDynamicsCompressor();
    this.comp.threshold.value = -16; this.comp.knee.value = 14; this.comp.ratio.value = 3.2;
    this.comp.attack.value = 0.012; this.comp.release.value = 0.28;
    this.master.connect(this.comp);
    this.comp.connect(this.analyser);
    this.analyser.connect(ctx.destination);
    this.master.gain.linearRampToValueAtTime(0.92, ctx.currentTime + 3.2);

    // Indoor music bus (muffles smoothly as visitor walks out through the open doors)
    this.hallFilter = ctx.createBiquadFilter();
    this.hallFilter.type = 'lowpass';
    this.hallFilter.frequency.value = 11000;
    this.hallGain = ctx.createGain();
    this.hallGain.gain.value = 1.0;
    this.hallFilter.connect(this.hallGain).connect(this.master);

    // Cathedral stereo reverb
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this._makeImpulse(6.8, 2.35);
    const wet = ctx.createGain(); wet.gain.value = 0.78; this.hallWet = wet;
    const dry = ctx.createGain(); dry.gain.value = 0.32;
    this.choirBus = ctx.createGain();
    this.choirBus.connect(dry).connect(this.hallFilter);
    this.choirBus.connect(this.reverb);
    this.reverb.connect(wet).connect(this.hallFilter);

    // Separate gain nodes for procedural synth vs optional custom MP3
    this._synthGain = ctx.createGain();
    this._synthGain.gain.value = 1.0;
    this._synthGain.connect(this.choirBus);

    this._customGain = ctx.createGain();
    this._customGain.gain.value = 0.0;
    this._customGain.connect(this.hallFilter);

    // Studio Docent Vocal Bus: crisp dry narration + subtle cathedral stone reverb tail
    this.docentBus = ctx.createGain();
    this.docentBus.gain.value = 0.55;
    // Short stone-room / open-air reverb shared by narration, chimes and the drone swarm (the 6.8 s cathedral
    // reverb is for the chant only, so its tail never leaks unfiltered into the courtyard mix).
    this.roomReverb = ctx.createConvolver();
    this.roomReverb.buffer = this._makeImpulse(1.9, 3.2);
    const roomWet = ctx.createGain(); roomWet.gain.value = 0.55;
    this.roomReverb.connect(roomWet).connect(this.master);
    this.docentSend = ctx.createGain(); this.docentSend.gain.value = 0.26;
    const docentDry = ctx.createGain(); docentDry.gain.value = 0.94;

    this.docentBus.connect(docentDry).connect(this.master);
    this.docentBus.connect(this.docentSend).connect(this.roomReverb);

    this._docentSource = null;
    this._docentCache = new Map();

    // Build outdoor fountain water + winter wind procedural layers (silent indoors)
    this._setupCourtyardAmbience();

    // Check audio-config.json (exists in repo -> zero 404s!)
    let customPath = null;
    try {
      const cfgRes = await fetch('assets/audio-config.json');
      if (cfgRes.ok) {
        const cfg = await cfgRes.json();
        if (cfg && cfg.customHymn) customPath = cfg.customHymn;
      }
    } catch (_) { /* default to synth */ }

    if (customPath) {
      try {
        await this._playCustomUrl(customPath);
        return;
      } catch (_) { /* fall back cleanly to synth */ }
    }

    this._startChoirSynth();
    // Welcoming deep bronze cathedral bell on entry
    this.ringBell(1.0, 0.24);
  }

  _startChoirSynth() {
    if (this.mode === 'synth') return;
    this.mode = 'synth';
    this.movementIdx = 0;
    this.phraseIdx = 0;
    this.noteIdx = 0;
    this.vowelIdx = 0;
    this._startDrone();
    this.nextTime = this.ctx.currentTime + 1.2;
    this._timer = setInterval(() => this._schedule(), 140);
  }

  async _playCustomUrl(url) {
    if (!this.ctx) await this.start();
    const ctx = this.ctx;
    if (this._customEl) { this._customEl.pause(); this._customEl = null; }
    const el = new Audio(url);
    el.loop = true;
    el.crossOrigin = 'anonymous';
    const src = ctx.createMediaElementSource(el);
    src.connect(this._customGain);
    await el.play();
    this._customEl = el;
    this.mode = 'custom';
    // Crossfade smoothly from synth to user's recording
    const t = ctx.currentTime;
    this._synthGain.gain.setTargetAtTime(0.0, t, 0.6);
    this._customGain.gain.setTargetAtTime(0.95, t, 0.6);
  }

  /** Instant browser-local MP3/WAV drop-in (never leaves user's machine). */
  async loadLocalFile(file) {
    const url = URL.createObjectURL(file);
    await this._playCustomUrl(url);
    return file.name;
  }

  /** Ring a synthesized bronze cathedral bell with natural inharmonic partials. */
  ringBell(pitch = 1.0, volume = 0.22) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime + 0.05;
    const baseFreq = 146.83 * pitch; // D3 fundamental
    const partials = [
      [0.5, 0.55, 7.5],
      [1.0, 1.0, 6.2],
      [1.183, 0.72, 4.8], // minor third hum partial characteristic of church bells
      [1.506, 0.45, 3.6],
      [2.0, 0.35, 2.8],
      [2.514, 0.18, 2.0],
    ];
    for (const [ratio, amp, decay] of partials) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = baseFreq * ratio;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(volume * amp * 0.28, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + decay);
      osc.connect(g).connect(this.choirBus);
      osc.start(now);
      osc.stop(now + decay + 0.1);
    }
  }

  _setupCourtyardAmbience() {
    const ctx = this.ctx;
    const len = ctx.sampleRate * 4;
    const noiseBuf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = noiseBuf.getChannelData(c);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.950 * b2 + white * 0.048;
        d[i] = (b0 + b1 + b2 + white * 0.08) * 0.55;
      }
    }

    // 1. Flowing courtyard fountain water
    const waterSrc = ctx.createBufferSource();
    waterSrc.buffer = noiseBuf; waterSrc.loop = true;
    const waterBP = ctx.createBiquadFilter();
    waterBP.type = 'bandpass'; waterBP.frequency.value = 1150; waterBP.Q.value = 0.7;
    const waterHigh = ctx.createBiquadFilter();
    waterHigh.type = 'highpass'; waterHigh.frequency.value = 420;
    this.fountainGain = ctx.createGain();
    this.fountainGain.gain.value = 0.0;
    // distance-aware air absorption (far = duller) and stereo placement toward the basin
    this.waterAir = ctx.createBiquadFilter(); this.waterAir.type = 'lowpass'; this.waterAir.frequency.value = 2200;
    this.fountainPan = ctx.createStereoPanner();
    waterSrc.connect(waterBP).connect(waterHigh).connect(this.waterAir).connect(this.fountainGain).connect(this.fountainPan).connect(this.master);
    waterSrc.start();

    // 2. Soft winter night breeze
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = noiseBuf; windSrc.loop = true;
    const windLP = ctx.createBiquadFilter();
    windLP.type = 'bandpass'; windLP.frequency.value = 320; windLP.Q.value = 2.4;
    const windLFO = ctx.createOscillator(); windLFO.frequency.value = 0.11;
    const windMod = ctx.createGain(); windMod.gain.value = 130;
    windLFO.connect(windMod).connect(windLP.frequency);
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0.0;
    windSrc.connect(windLP).connect(this.windGain).connect(this.master);
    windSrc.start(); windLFO.start();
    this._setupShowAudio();
  }

  /** Update spatial mix from player position, doorway openness (0..1), and distance to fountain. */
  updateSpatial(outsideFactor, doorOpen, distToFountain, pan = 0, showLaunched = false) {
    if (!this.ctx || !this.outBus) return;
    const t = this.ctx.currentTime;
    this._outside = outsideFactor;
    // Indoor chant stays lush inside, then gently warms/muffles outside
    const cutoff = 11000 - outsideFactor * (9200 - doorOpen * 1600);
    this.hallFilter.frequency.setTargetAtTime(Math.max(950, cutoff), t, 0.35);
    const hallVol = 1.6 * (1.0 - outsideFactor * 0.45) * this._duck;
    this.hallGain.gain.setTargetAtTime(hallVol, t, this._duckTc);
    // Outdoors the chant is distant: less cathedral wash, slightly drier
    this.hallWet.gain.setTargetAtTime(0.78 * (1 - 0.55 * outsideFactor), t, 0.5);
    this.docentSend.gain.setTargetAtTime(0.26 * (1 - 0.35 * outsideFactor), t, 0.5);

    // Fountain water swells naturally as doors open and you walk closer to the basin
    const prox = Math.max(0, 1 - distToFountain / 28);
    const doorLeak = Math.max(outsideFactor, doorOpen * 0.45);
    this.fountainGain.gain.setTargetAtTime(prox * prox * doorLeak * 0.6 * this._duckAmb, t, this._duckTc);
    this.waterAir.frequency.setTargetAtTime(1800 + prox * prox * 7500, t, 0.4);
    // pan fades to centre when standing at the basin (sound surrounds you)
    this.fountainPan.pan.setTargetAtTime(pan * Math.min(1, distToFountain / 7), t, 0.15);

    // Drone swarm hum + show chimes are outdoor sources that leak through the open doors like the water
    this.outBus.gain.setTargetAtTime(doorLeak * this._duckAmb, t, this._duckTc);
    this._swarmBase = showLaunched ? 1 : 0;
    this.swarmGain.gain.setTargetAtTime(this._swarmBase * (0.012 + 0.03 * prox) , t, 1.4);

    // Crisp winter breeze outside
    this.windGain.gain.setTargetAtTime(outsideFactor * 0.22 * this._duckAmb, t, 0.45);
  }

  /** Play a pre-recorded studio docent clip through Web Audio (reliable in WebXR + subtle cathedral reverb). */
  async playDocentClip(url, onEnd) {
    if (!this.ctx || this.muted) return false;
    try {
      this.stopDocentClip();
      if (this.ctx.state === 'suspended') await this.ctx.resume();
      let buf = this._docentCache.get(url);
      if (!buf) {
        const res = await fetch(url);
        if (!res.ok) return false;
        const arr = await res.arrayBuffer();
        buf = await this.ctx.decodeAudioData(arr);
        this._docentCache.set(url, buf);
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.connect(this.docentBus);
      this._docentSource = src;
      this.duck(true);
      src.onended = () => {
        if (this._docentSource === src) {
          this._docentSource = null;
          this.duck(false);
          onEnd && onEnd();
        }
      };
      src.start();
      return true;
    } catch (_) {
      return false;
    }
  }

  stopDocentClip() {
    if (this._docentSource) {
      const s = this._docentSource;
      this._docentSource = null;
      try { s.onended = null; s.stop(); s.disconnect(); } catch (_) {}
      this.duck(false);
    }
  }

  duck(on) {
    // Music ducks hard (-8 dB) but ambience only lightly (-2.5 dB); fast attack, slow musical release.
    this._duck = on ? 0.4 : 1.0;
    this._duckAmb = on ? 0.75 : 1.0;
    this._duckTc = on ? 0.12 : 0.9;
  }

  toggleMute() {
    if (!this.ctx) return false;
    this.muted = !this.muted;
    if (this.muted) this.ctx.suspend();
    else this.ctx.resume();
    return this.muted;
  }

  /** Drone-show sound bed: a soft D-rooted swarm hum plus a short-reverb outdoor bus for act chimes. */
  _setupShowAudio() {
    const ctx = this.ctx;
    this.outBus = ctx.createGain(); this.outBus.gain.value = 0;
    const outDry = ctx.createGain(); outDry.gain.value = 0.9;
    const outSend = ctx.createGain(); outSend.gain.value = 0.6;
    this.outBus.connect(outDry).connect(this.master);
    this.outBus.connect(outSend).connect(this.roomReverb);

    this.swarmGain = ctx.createGain(); this.swarmGain.gain.value = 0;
    const swarmLP = ctx.createBiquadFilter(); swarmLP.type = 'lowpass'; swarmLP.frequency.value = 780; swarmLP.Q.value = 0.5;
    const trem = ctx.createOscillator(); trem.frequency.value = 0.35;
    const tremG = ctx.createGain(); tremG.gain.value = 0.25;
    const swarmMix = ctx.createGain(); swarmMix.gain.value = 1;
    trem.connect(tremG).connect(swarmMix.gain);
    // D3 root, fifth, octave, ninth: sits inside the chant's D Dorian drone so nothing beats against it
    [[146.83, 0.5], [220.0, 0.32], [293.66, 0.26], [329.63, 0.1]].forEach(([f, a], i) => {
      for (const d of [-6, 5]) {
        const o = ctx.createOscillator(); o.type = i === 0 ? 'triangle' : 'sine';
        o.frequency.value = f; o.detune.value = d + i * 1.3;
        const g = ctx.createGain(); g.gain.value = a * 0.5;
        o.connect(g).connect(swarmMix); o.start();
      }
    });
    trem.start();
    swarmMix.connect(swarmLP).connect(this.swarmGain).connect(this.outBus);
  }

  /** Soft D-pentatonic bell arpeggio on every drone act change (keyed to the chant, drifts with the act index). */
  actChime(idx = 0) {
    if (!this.ctx || this.muted || !this.outBus) return;
    const ctx = this.ctx;
    const scale = [293.66, 349.23, 392.0, 440.0, 523.25, 587.33]; // D4 F4 G4 A4 C5 D5 (D Dorian)
    const now = ctx.currentTime + 0.05;
    for (let n = 0; n < 3; n++) {
      const f = scale[(idx * 2 + n * 2) % scale.length];
      const at = now + n * 0.22;
      for (const [ratio, amp, dec] of [[1, 1, 2.6], [2.76, 0.25, 1.2]]) {
        const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f * ratio;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, at);
        g.gain.exponentialRampToValueAtTime(0.05 * amp, at + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, at + dec);
        o.connect(g).connect(this.outBus);
        o.start(at); o.stop(at + dec + 0.1);
      }
    }
  }

  /** Peak sample of the final mix (debug / QA). */
  getPeak() {
    if (!this.analyser) return 0;
    if (!this._td) this._td = new Float32Array(this.analyser.fftSize);
    this.analyser.getFloatTimeDomainData(this._td);
    let p = 0; for (const v of this._td) p = Math.max(p, Math.abs(v));
    return p;
  }

  getEnergy() {
    if (!this.analyser || this.muted) return 0;
    this.analyser.getByteFrequencyData(this.freqData);
    let sum = 0;
    for (let i = 1; i < 18; i++) sum += this.freqData[i];
    const target = Math.min(1, (sum / (17 * 255)) * 1.9);
    this._energy += (target - this._energy) * 0.18;
    return this._energy;
  }

  _makeImpulse(seconds, decay) {
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) {
        // Soft stereo pre-delay + smooth exponential cathedral decay
        const pre = i < ctx.sampleRate * 0.03 ? (i / (ctx.sampleRate * 0.03)) : 1;
        d[i] = (Math.random() * 2 - 1) * pre * Math.pow(1 - i / len, decay);
      }
    }
    return buf;
  }

  _startDrone() {
    const ctx = this.ctx;
    this._droneOscs = [];
    const mov = MOVEMENTS[this.movementIdx];
    mov.drone.forEach((midi, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.value = mtof(midi);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 340;
      const gn = ctx.createGain(); gn.gain.value = idx === 0 ? 0.048 : 0.036;
      const lfo = ctx.createOscillator(); lfo.frequency.value = 0.06 + idx * 0.03;
      const lg = ctx.createGain(); lg.gain.value = 0.014;
      lfo.connect(lg).connect(gn.gain);
      osc.connect(lp).connect(gn).connect(this._synthGain);
      osc.start(); lfo.start();
      this._droneOscs.push({ osc, lfo });
    });
  }

  _retuneDrone(mov) {
    if (!this._droneOscs) return;
    const t = this.ctx.currentTime;
    mov.drone.forEach((midi, idx) => {
      if (this._droneOscs[idx]) this._droneOscs[idx].osc.frequency.setTargetAtTime(mtof(midi), t, 1.4);
    });
  }

  _voice(freq, start, dur, vowel, gain, detuneCents) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = freq;
    osc.detune.value = detuneCents;

    // Soften raw sawtooth buzz into warm vocal glottal tone
    const glottal = ctx.createBiquadFilter();
    glottal.type = 'lowpass';
    glottal.frequency.value = 2100;
    osc.connect(glottal);

    const lfo = ctx.createOscillator();
    lfo.frequency.value = 4.6 + Math.random() * 0.9;
    const lfoG = ctx.createGain();
    lfoG.gain.value = freq * 0.0055;
    lfo.connect(lfoG).connect(osc.frequency);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(gain, start + 0.16);
    env.gain.setValueAtTime(gain * 0.92, start + Math.max(0.2, dur - 0.14));
    env.gain.linearRampToValueAtTime(0.0001, start + dur + 0.32);

    VOWELS[vowel].forEach((f, i) => {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = 7.5 + i * 2.5;
      const g = ctx.createGain(); g.gain.value = [1.0, 0.48, 0.14][i];
      glottal.connect(bp).connect(g).connect(env);
    });
    env.connect(this._synthGain);
    osc.start(start); lfo.start(start);
    osc.stop(start + dur + 0.45); lfo.stop(start + dur + 0.45);
  }

  _schedule() {
    if (!this.ctx || this.mode !== 'synth') return;
    const ctx = this.ctx;
    while (this.nextTime < ctx.currentTime + 0.7) {
      const mov = MOVEMENTS[this.movementIdx];
      const phrase = mov.phrases[this.phraseIdx];
      const [midi, beats] = phrase[this.noteIdx];
      const dur = beats * this.beat;
      const vowel = VOWEL_SEQ[this.vowelIdx++ % VOWEL_SEQ.length];

      // 3-voice tenor unison + 2-voice baritone parallel organum
      for (const d of [-8, 0, 7]) this._voice(mtof(midi), this.nextTime, dur, vowel, 0.052, d);
      for (const d of [-5, 5]) this._voice(mtof(midi + mov.organumShift), this.nextTime, dur, vowel, 0.036, d);

      this.nextTime += dur;
      this.noteIdx++;
      if (this.noteIdx >= phrase.length) {
        this.noteIdx = 0;
        this.phraseIdx++;
        this.nextTime += 1.6; // liturgical breath between phrases
        if (this.phraseIdx >= mov.phrases.length) {
          this.phraseIdx = 0;
          this.movementIdx = (this.movementIdx + 1) % MOVEMENTS.length;
          this._retuneDrone(MOVEMENTS[this.movementIdx]);
          this.nextTime += 1.8;
        }
      }
    }
  }
}
