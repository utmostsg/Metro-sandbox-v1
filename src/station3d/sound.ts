import type { Phase } from './fsm'
/** All effects are synthesised here; no samples and no operator chimes. */
export class StationSound {
  private ctx: AudioContext; private master: GainNode; private roll: GainNode; private tone: BiquadFilterNode; private hum: GainNode; private motor: OscillatorNode; private motorGain: GainNode; private noise: AudioBuffer; private last: Phase = 'wait'
  constructor() {
    const c = this.ctx = new AudioContext(); this.master = c.createGain(); this.master.gain.value = 0; this.master.connect(c.destination)
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = this.noise.getChannelData(0); let b = 0
    for (let i = 0; i < d.length; i++) { b = 0.97 * b + 0.03 * (Math.random() * 2 - 1); d[i] = b * 6 }
    const loop = (type: BiquadFilterType, f: number) => { const s = c.createBufferSource(), q = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; s.loop = true; q.type = type; q.frequency.value = f; g.gain.value = 0; s.connect(q).connect(g).connect(this.master); s.start(); return [q, g] as const }
    this.hum = loop('lowpass', 220)[1]; this.hum.gain.value = 0.1;[this.tone, this.roll] = loop('bandpass', 180)
    this.motor = c.createOscillator(); this.motor.type = 'triangle'; this.motorGain = c.createGain(); this.motorGain.gain.value = 0; this.motor.connect(this.motorGain).connect(this.master); this.motor.start()
  }
  resume() { void this.ctx.resume() }
  suspend() { void this.ctx.suspend() }
  close() { void this.ctx.close() }
  level(v: number) { this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05) }
  private burst(type: BiquadFilterType, f: number, gain: number, len: number, at = 0) {
    const c = this.ctx, t = c.currentTime + at, s = c.createBufferSource(), q = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; q.type = type; q.frequency.value = f
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.04); g.gain.exponentialRampToValueAtTime(0.001, t + len); s.connect(q).connect(g).connect(this.master); s.start(t); s.stop(t + len)
  }
  private ping(f: number, at: number) { const c = this.ctx, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.09, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + 0.35); o.connect(g).connect(this.master); o.start(t); o.stop(t + 0.4) }
  update(phase: Phase, speed: number, near: number) {
    const t = this.ctx.currentTime
    this.roll.gain.setTargetAtTime(speed > 0 ? 0.12 + 0.75 * near * Math.min(1, speed + 0.25) : 0, t, 0.12); this.tone.frequency.setTargetAtTime(130 + 420 * speed, t, 0.1)
    this.motor.frequency.setTargetAtTime(70 + 260 * speed, t, 0.1); this.motorGain.gain.setTargetAtTime(speed > 0.02 ? 0.035 * near : 0, t, 0.15)
    if (phase === this.last) return; this.last = phase
    if (phase === 'open') { this.burst('highpass', 1800, 0.5, 0.9); this.burst('bandpass', 520, 0.6, 1.4, 0.1); this.ping(587, 0); this.ping(784, 0.16) }
    if (phase === 'close') { this.ping(659, 0); this.ping(659, 0.25); this.ping(659, 0.5); this.burst('bandpass', 480, 0.6, 1.4, 0.1); this.burst('lowpass', 300, 1.2, 0.18, 1.42) }
  }
}
