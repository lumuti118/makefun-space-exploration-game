// WebAudio synth: thrust hum, scan ping, discovery chime, alarm.
// One job: every sound, generated — no audio files. Safe when muted or headless.
export function createAudio() {
  const api = {
    ctx: null,
    muted: false,
    thrustNodes: null,
    ensure() {
      if (this.ctx) return true;
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        this.ctx = new AC();
      } catch {
        return false;
      }
      return true;
    },
    resume() {
      if (this.ensure() && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    },
    setMuted(m) {
      this.muted = m;
      if (m) this.stopThrust();
    },
    blip(freq, dur, type, vol, when = 0) {
      if (this.muted || !this.ensure()) return;
      try {
        const t = this.ctx.currentTime + when;
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.type = type || 'sine';
        o.frequency.setValueAtTime(freq, t);
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(vol || 0.12, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g).connect(this.ctx.destination);
        o.start(t);
        o.stop(t + dur + 0.05);
      } catch { /* headless: stay silent */ }
    },
    ping() {
      this.blip(880, 0.5, 'sine', 0.14);
      this.blip(1320, 0.4, 'sine', 0.08, 0.08);
    },
    chime() {
      this.blip(523, 0.4, 'triangle', 0.16);
      this.blip(659, 0.4, 'triangle', 0.16, 0.1);
      this.blip(784, 0.7, 'triangle', 0.16, 0.2);
    },
    alarm() {
      this.blip(220, 0.18, 'square', 0.07);
      this.blip(180, 0.18, 'square', 0.07, 0.2);
    },
    thud() {
      this.blip(90, 0.25, 'sawtooth', 0.16);
    },
    laser() {
      // Throttled: at most one laser blip per 0.05s so a held trigger
      // does not stack into noise.
      const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
      if (this._laserAt && now - this._laserAt < 50) return;
      this._laserAt = now;
      this.blip(1200, 0.08, 'square', 0.08);
      this.blip(600, 0.06, 'square', 0.06, 0.02);
    },
    explosion() {
      this.blip(70, 0.4, 'sawtooth', 0.18);
      this.blip(50, 0.3, 'sawtooth', 0.12, 0.05);
    },
    startThrust() {
      if (this.muted || !this.ensure() || this.thrustNodes) return;
      try {
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        const f = this.ctx.createBiquadFilter();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(55, this.ctx.currentTime);
        f.type = 'lowpass';
        f.frequency.setValueAtTime(320, this.ctx.currentTime);
        g.gain.setValueAtTime(0.05, this.ctx.currentTime);
        o.connect(f).connect(g).connect(this.ctx.destination);
        o.start();
        this.thrustNodes = { o, g };
      } catch { /* silent */ }
    },
    stopThrust() {
      if (!this.thrustNodes) return;
      try {
        this.thrustNodes.g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
        const { o } = this.thrustNodes;
        setTimeout(() => { try { o.stop(); } catch { /* already stopped */ } }, 200);
      } catch { /* silent */ }
      this.thrustNodes = null;
    },
  };
  return api;
}
