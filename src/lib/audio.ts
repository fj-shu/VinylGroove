// Tiny generative "record" player: each track seed becomes a looping melody, with vinyl crackle on top.
import { rng } from "./records";

const SCALES = [
  [0, 2, 3, 5, 7, 9, 10],
  [0, 2, 4, 7, 9],
  [0, 3, 5, 6, 7, 10],
  [0, 2, 4, 5, 7, 9, 11],
];

export class VinylAudio {
  ctx: AudioContext | null = null;
  master: GainNode | null = null;
  crackle: AudioBufferSourceNode | null = null;
  timer: number | null = null;
  seed = 0;
  step = 0;
  nextTime = 0;
  private oscillators = new Set<OscillatorNode>();

  private ensure() {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.25;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") this.ctx.resume();
    return this.ctx;
  }

  private startCrackle() {
    const ctx = this.ensure();
    if (this.crackle) return;
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++)
      d[i] =
        Math.random() < 0.0008 ? (Math.random() * 2 - 1) * 0.8 : (Math.random() * 2 - 1) * 0.015;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.connect(this.master!);
    src.start();
    this.crackle = src;
  }

  play(seed: number) {
    const ctx = this.ensure();
    this.master!.gain.value = 0.25;
    this.startCrackle();
    if (this.seed === seed && this.timer) return;
    this.seed = seed;
    this.step = 0;
    this.nextTime = ctx.currentTime + 0.05;
    if (!this.timer) this.timer = window.setInterval(() => this.schedule(), 50);
  }

  private schedule() {
    const ctx = this.ctx!;
    const r = rng(this.seed);
    const scale = SCALES[Math.floor(r() * SCALES.length)]!;
    const root = 196 * Math.pow(2, Math.floor(r() * 7) / 12);
    const bpm = 70 + Math.floor(r() * 50);
    const pattern = Array.from({ length: 16 }, () =>
      r() > 0.35 ? scale[Math.floor(r() * scale.length)]! + (r() > 0.8 ? 12 : 0) : null,
    );
    const bass = Array.from({ length: 4 }, () => scale[(Math.floor(r() * 3) * 2) % scale.length]!);
    const wave: OscillatorType = (["triangle", "sine", "square"] as const)[Math.floor(r() * 3)]!;
    const dur = 60 / bpm / 2;
    while (this.nextTime < ctx.currentTime + 0.2) {
      const n = pattern[this.step % 16];
      if (n != null) this.note(root * Math.pow(2, n / 12), this.nextTime, dur * 0.9, wave, 0.18);
      if (this.step % 4 === 0)
        this.note(
          (root / 2) * Math.pow(2, bass[((this.step / 4) % 4) | 0]! / 12),
          this.nextTime,
          dur * 3.5,
          "sine",
          0.3,
        );
      this.step++;
      this.nextTime += dur;
    }
  }

  private note(freq: number, t: number, d: number, type: OscillatorType, vol: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = 1800;
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t + d);
    o.connect(f).connect(g).connect(this.master!);
    this.oscillators.add(o);
    o.onended = () => {
      this.oscillators.delete(o);
      o.disconnect();
      f.disconnect();
      g.disconnect();
    };
    o.start(t);
    o.stop(t + d + 0.05);
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.seed = 0;
    if (this.master) this.master.gain.value = 0;
    for (const oscillator of this.oscillators) oscillator.stop();
    this.oscillators.clear();
    this.crackle?.stop();
    this.crackle = null;
  }

  dispose() {
    this.stop();
    const ctx = this.ctx;
    this.ctx = null;
    this.master = null;
    if (ctx && ctx.state !== "closed") void ctx.close().catch(() => {});
  }
}
