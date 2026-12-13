// Templar-style plainchant soundtrack.
// If assets/hymn.mp3 exists it is looped (drop in any recording you have rights to).
// Otherwise a procedural men's-choir chant in D Dorian with parallel organum,
// a sustained ison (drone) and a large cathedral reverb is synthesized live.

const VOWELS = {
  a: [700, 1220, 2600],
  o: [450, 800, 2830],
  e: [400, 1700, 2600],
  u: [325, 700, 2530],
};
const VOWEL_SEQ = ['a', 'o', 'a', 'e', 'o', 'u', 'a', 'o'];

// [midi, beats] — original melody written in the style of 12th-c. chant
const PHRASES = [
  [[50, 1], [50, 1], [53, 1], [55, 1], [57, 2], [57, 1], [55, 1], [57, 3]],
  [[57, 1], [60, 1], [57, 1], [55, 1], [53, 1], [55, 1], [57, 3]],
  [[55, 1], [53, 1], [52, 1], [53, 1], [50, 1], [52, 1], [50, 4]],
  [[50, 1], [53, 1], [55, 2], [57, 1], [59, 1], [60, 2], [57, 1], [55, 1], [57, 3]],
  [[53, 1], [55, 1], [53, 1], [52, 1], [50, 4]],
  [[57, 1], [57, 1], [60, 1], [62, 2], [60, 1], [57, 1], [55, 1], [57, 3]],
  [[55, 1], [57, 1], [55, 1], [53, 1], [52, 1], [50, 4]],
];

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

export class Hymn {
  constructor() {
    this.ctx = null;
    this.started = false;
    this.beat = 0.62;
  }

  async start() {
    if (this.started) return;
    this.started = true;
    const ctx = (this.ctx = new (window.AudioContext || window.webkitAudioContext)());
    if (ctx.state === 'suspended') await ctx.resume();

    this.master = ctx.createGain();
    this.master.gain.value = 0.0;
    this.tone = ctx.createBiquadFilter(); // used to muffle the hall when outside
    this.tone.type = 'lowpass';
    this.tone.frequency.value = 12000;
    this.master.connect(this.tone).connect(ctx.destination);
    this.master.gain.linearRampToValueAtTime(0.9, ctx.currentTime + 4);

    // Try a real recording first.
    try {
      const res = await fetch('assets/hymn.mp3', { method: 'HEAD' });
      if (res.ok) {
        const el = new Audio('assets/hymn.mp3');
        el.loop = true;
        el.crossOrigin = 'anonymous';
        ctx.createMediaElementSource(el).connect(this.master);
        await el.play();
        this.mode = 'recording';
        return;
      }
    } catch (_) { /* fall through to synth */ }

    this.mode = 'synth';
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this._impulse(6.5, 2.2);
    const wet = ctx.createGain(); wet.gain.value = 0.75;
    const dry = ctx.createGain(); dry.gain.value = 0.35;
    this.bus = ctx.createGain();
    this.bus.connect(dry).connect(this.master);
    this.bus.connect(this.reverb); this.reverb.connect(wet).connect(this.master);

    this._ison();
    this.nextTime = ctx.currentTime + 1.5;
    this.phrase = 0;
    this.noteIdx = 0;
    this.vowelIdx = 0;
    this._timer = setInterval(() => this._schedule(), 120);
  }

  /** 0 = inside hall, 1 = fully outside: quieter + muffled, like hearing it through the door. */
  setOutside(amount) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.tone.frequency.setTargetAtTime(12000 - amount * 10800, t, 0.4);
    this._outsideGain = 1 - amount * 0.6;
    this._applyGain();
  }

  duck(on) {
    this._duck = on ? 0.35 : 1;
    this._applyGain();
  }

  _applyGain() {
    if (!this.ctx) return;
    const g = 0.9 * (this._outsideGain ?? 1) * (this._duck ?? 1);
    this.master.gain.setTargetAtTime(g, this.ctx.currentTime, 0.3);
  }

  _impulse(seconds, decay) {
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
  }

  _voice(freq, start, dur, vowel, gain, detuneCents) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = freq;
    osc.detune.value = detuneCents;
    // gentle vibrato
    const lfo = ctx.createOscillator(); lfo.frequency.value = 4.8 + Math.random();
    const lfoG = ctx.createGain(); lfoG.gain.value = freq * 0.006;
    lfo.connect(lfoG).connect(osc.frequency);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0, start);
    env.gain.linearRampToValueAtTime(gain, start + 0.12);
    env.gain.setValueAtTime(gain, start + dur - 0.1);
    env.gain.linearRampToValueAtTime(0, start + dur + 0.25);

    const out = ctx.createGain(); out.gain.value = 1;
    VOWELS[vowel].forEach((f, i) => {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = 9 + i * 3;
      const g = ctx.createGain(); g.gain.value = [1, 0.5, 0.18][i];
      osc.connect(bp).connect(g).connect(env);
    });
    env.connect(out).connect(this.bus);
    osc.start(start); lfo.start(start);
    osc.stop(start + dur + 0.4); lfo.stop(start + dur + 0.4);
  }

  _ison() {
    // continuous drone on D2 + A2, slowly breathing
    const ctx = this.ctx;
    [[38, 0.05], [45, 0.03]].forEach(([m, g]) => {
      const osc = ctx.createOscillator(); osc.type = 'sawtooth'; osc.frequency.value = mtof(m);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 600;
      const gn = ctx.createGain(); gn.gain.value = g;
      const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
      const lg = ctx.createGain(); lg.gain.value = g * 0.4;
      lfo.connect(lg).connect(gn.gain);
      osc.connect(lp).connect(gn).connect(this.bus);
      osc.start(); lfo.start();
    });
  }

  _schedule() {
    const ctx = this.ctx;
    while (this.nextTime < ctx.currentTime + 0.6) {
      const phrase = PHRASES[this.phrase];
      const [midi, beats] = phrase[this.noteIdx];
      const dur = beats * this.beat;
      const vowel = VOWEL_SEQ[this.vowelIdx++ % VOWEL_SEQ.length];
      // three-voice unison melody (choir) + organum a fourth below
      for (const d of [-7, 0, 6]) this._voice(mtof(midi), this.nextTime, dur, vowel, 0.05, d);
      for (const d of [-4, 5]) this._voice(mtof(midi - 5), this.nextTime, dur, vowel, 0.035, d);
      this.nextTime += dur;
      this.noteIdx++;
      if (this.noteIdx >= phrase.length) {
        this.noteIdx = 0;
        this.phrase = (this.phrase + 1) % PHRASES.length;
        this.nextTime += 1.4; // breath between phrases
      }
    }
  }
}
