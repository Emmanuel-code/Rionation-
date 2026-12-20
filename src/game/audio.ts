import type { WeaponId } from './types';

class GameAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private muted = false;
  private musicEnabled = true;
  private musicTimer: number | null = null;
  private step = 0;
  private biomeIndex = 0;
  private intensity = 0.25;
  private playingMusic = false;
  private timeScale = 1;

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.master) {
      this.master.gain.value = muted ? 0 : 0.78;
    }
    this.syncMusicLoop();
  }

  setMusicEnabled(enabled: boolean) {
    this.musicEnabled = enabled;
    this.syncMusicLoop();
  }

  setContext(biomeIndex: number, intensity: number, playing: boolean) {
    this.biomeIndex = biomeIndex;
    this.intensity = intensity;
    this.playingMusic = playing;
    this.syncMusicLoop();
  }

  setTimeScale(scale: number) {
    this.timeScale = Math.max(0.35, Math.min(1.2, scale));
  }

  suspend() {
    if (this.ctx && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    }
    this.stopLoop();
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.syncMusicLoop();
  }

  unlock() {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.78;
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 5;
      this.compressor.attack.value = 0.003;
      this.compressor.release.value = 0.16;
      this.master.connect(this.compressor);
      this.compressor.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.syncMusicLoop();
  }

  private stopLoop() {
    if (this.musicTimer !== null) {
      window.clearTimeout(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private syncMusicLoop() {
    const shouldPlay = Boolean(this.ctx && !this.muted && this.musicEnabled && this.playingMusic);
    if (shouldPlay && this.musicTimer === null) {
      this.startLoop();
    } else if (!shouldPlay && this.musicTimer !== null) {
      this.stopLoop();
    }
  }

  private startLoop() {
    if (this.musicTimer !== null) return;
    const scales = [
      [220.0, 261.63, 329.63, 392.0], // Frontier tactical A minor
      [196.0, 233.08, 293.66, 349.23], // Scrapyard gritty G minor
      [185.0, 220.0, 277.18, 329.63], // Citadel dark F# minor
    ];
    const scheduleNext = () => {
      if (!this.ctx || this.muted || !this.musicEnabled || !this.playingMusic) {
        this.musicTimer = null;
        return;
      }
      const baseMs = this.intensity >= 0.72 ? 155 : this.intensity >= 0.45 ? 195 : 235;
      const interval = Math.round(baseMs / (this.timeScale < 0.7 ? 0.52 : 1));
      this.musicTimer = window.setTimeout(() => {
        if (this.ctx && !this.muted && this.musicEnabled && this.playingMusic) {
          const sc = scales[this.biomeIndex % scales.length];
          const melody = [0, 2, 1, 3, 2, 0, 1, 2];
          const bass = [0, 0, 2, 2, 1, 1, 3, 2];
          const hot = this.intensity >= 0.7;
          // Driving bass line
          if (hot || this.step % 2 === 0) {
            this.tone(
              sc[bass[this.step % 8]] / 2,
              hot ? 0.14 : 0.24,
              hot ? 'sawtooth' : 'triangle',
              hot ? 0.042 : 0.045
            );
          }
          // Tactical synth lead intensifies in firefights
          if (this.intensity > 0.2 || this.step % 2 === 0) {
            this.tone(
              sc[melody[this.step % 8]] * (hot && this.step % 8 === 7 ? 2 : 1),
              hot ? 0.11 : 0.16,
              hot ? 'square' : 'sine',
              0.02 + this.intensity * 0.022
            );
          }
          // Subtle warm bass pad on downbeat for cinematic depth
          if (this.step % 4 === 0) {
            this.tone(sc[bass[this.step % 8]] * 0.5, 0.42, 'sine', 0.022);
            this.tone(sc[(bass[this.step % 8] + 2) % 4] * 0.5, 0.36, 'triangle', 0.014);
          }
          // Kick / snare / hi-hat escalation
          if (this.step % 4 === 0 || (hot && this.step % 8 === 6)) {
            this.tone(hot ? 110 : 86, 0.11, 'sine', hot ? 0.08 : 0.06, 32);
          } else if (this.step % 4 === 2 && this.intensity > 0.3) {
            this.noiseBurst(hot ? 0.065 : 0.045, hot ? 0.042 : 0.022, hot ? 2200 : 2600);
          } else if (hot) {
            this.noiseBurst(0.022, 0.015, 5200);
          }
          this.step++;
          scheduleNext();
        } else {
          this.musicTimer = null;
        }
      }, interval);
    };
    scheduleNext();
  }

  dispose() {
    if (this.musicTimer !== null) {
      window.clearTimeout(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
      this.master = null;
      this.compressor = null;
    }
  }

  private tone(
    freq: number,
    dur: number,
    type: OscillatorType,
    vol: number,
    slideTo?: number,
    delay = 0
  ) {
    if (!this.ctx || !this.master || this.muted) return;
    try {
      const pitch = this.timeScale < 0.7 ? 0.62 : 1;
      const t = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(25, freq * pitch), t);
      if (slideTo) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(25, slideTo * pitch), t + dur / pitch);
      }
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur / pitch);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(t);
      osc.stop(t + dur / pitch + 0.02);
    } catch {
      // ignore audio glitch
    }
  }

  private noiseBurst(dur: number, vol: number, filterFreq = 1800, delay = 0) {
    if (!this.ctx || !this.master || this.muted) return;
    try {
      const pitch = this.timeScale < 0.7 ? 0.55 : 1;
      const t = this.ctx.currentTime + delay;
      const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(filterFreq * pitch, t);
      filter.Q.setValueAtTime(0.9, t);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      src.start(t);
    } catch {
      // ignore audio glitch
    }
  }

  shoot(weapon: WeaponId) {
    switch (weapon) {
      case 'pistol':
        this.tone(420, 0.09, 'square', 0.055, 105);
        this.tone(135, 0.06, 'sine', 0.05, 58);
        this.noiseBurst(0.055, 0.048, 2400);
        break;
      case 'spread':
        this.tone(360, 0.14, 'sawtooth', 0.068, 92);
        this.tone(720, 0.08, 'square', 0.036, 210);
        this.tone(110, 0.11, 'sine', 0.075, 45);
        this.noiseBurst(0.11, 0.085, 1500);
        break;
      case 'shotgun':
        this.tone(155, 0.22, 'sawtooth', 0.095, 40);
        this.tone(92, 0.18, 'sine', 0.11, 32);
        this.noiseBurst(0.19, 0.13, 950);
        break;
      case 'smg':
        this.tone(610 + Math.random() * 80, 0.052, 'square', 0.036, 170);
        this.tone(175, 0.035, 'triangle', 0.03, 90);
        this.noiseBurst(0.038, 0.034, 3400);
        break;
      case 'rail':
        this.tone(1320, 0.24, 'sawtooth', 0.075, 190);
        this.tone(640, 0.26, 'sine', 0.068, 85);
        this.tone(105, 0.2, 'sine', 0.09, 36);
        this.noiseBurst(0.085, 0.045, 4200);
        break;
      case 'grenade':
        this.tone(180, 0.22, 'triangle', 0.095, 52);
        this.tone(95, 0.16, 'sine', 0.09, 38);
        this.noiseBurst(0.11, 0.068, 700);
        break;
      case 'flamer':
        this.noiseBurst(0.09, 0.045, 1200 + Math.random() * 700);
        this.tone(120 + Math.random() * 40, 0.08, 'sawtooth', 0.02, 70);
        break;
    }
  }

  hitConfirm(isCrit = false, isKill = false) {
    if (isKill) {
      this.tone(1950, 0.055, 'triangle', 0.055, 1200);
      this.tone(145, 0.09, 'sine', 0.065, 52);
      this.noiseBurst(0.04, 0.045, 3600);
    } else if (isCrit) {
      this.tone(2200, 0.05, 'sine', 0.052, 2850);
      this.tone(1480, 0.045, 'triangle', 0.038, 1920, 0.02);
    } else {
      this.tone(1620, 0.032, 'triangle', 0.035, 980);
    }
  }

  perfectReload() {
    this.noiseBurst(0.035, 0.06, 3200);
    this.tone(587.33, 0.08, 'triangle', 0.075);
    this.tone(880, 0.12, 'triangle', 0.08, undefined, 0.055);
    this.tone(1318.5, 0.16, 'sine', 0.065, undefined, 0.11);
  }

  reloadFail() {
    this.noiseBurst(0.04, 0.045, 1100);
    this.tone(210, 0.08, 'square', 0.045, 130);
  }

  evadeRoll() {
    this.noiseBurst(0.14, 0.075, 1450);
    this.tone(290, 0.12, 'triangle', 0.042, 130);
  }

  comboMilestone(combo: number) {
    const base = combo >= 15 ? 784 : combo >= 10 ? 659.25 : 523.25;
    this.tone(base, 0.09, 'triangle', 0.055);
    this.tone(base * 1.5, 0.16, 'sine', 0.055, undefined, 0.06);
  }

  bossIntro() {
    this.tone(92, 0.95, 'sawtooth', 0.11, 32);
    this.tone(62, 1.05, 'sine', 0.12, 26);
    this.noiseBurst(0.48, 0.085, 520, 0.05);
  }

  explosion() {
    this.tone(110, 0.42, 'sawtooth', 0.13, 28);
    this.noiseBurst(0.38, 0.18, 480);
  }

  lockdownAlarm() {
    this.tone(620, 0.18, 'sawtooth', 0.075, 420);
    this.tone(620, 0.18, 'sawtooth', 0.075, 420, 0.22);
    this.tone(820, 0.24, 'square', 0.06, 320, 0.44);
  }

  sectorClear() {
    this.tone(523.25, 0.12, 'triangle', 0.075);
    this.tone(659.25, 0.12, 'triangle', 0.075, undefined, 0.1);
    this.tone(783.99, 0.16, 'triangle', 0.08, undefined, 0.2);
    this.tone(1046.5, 0.28, 'sine', 0.085, undefined, 0.32);
  }

  coreBoom() {
    this.tone(90, 0.65, 'sawtooth', 0.16, 22);
    this.noiseBurst(0.62, 0.24, 380);
    this.tone(240, 0.35, 'square', 0.08, 42, 0.08);
  }

  jump(doubleJump = false) {
    if (doubleJump) {
      this.tone(520, 0.15, 'square', 0.048, 980);
    } else {
      this.tone(360, 0.14, 'square', 0.045, 720);
    }
  }

  reload() {
    this.noiseBurst(0.045, 0.055, 2400);
    this.tone(420, 0.06, 'triangle', 0.045, 620, 0.05);
    this.tone(680, 0.07, 'square', 0.035, 920, 0.24);
  }

  coverThud() {
    this.noiseBurst(0.05, 0.06, 850);
    this.tone(240 + Math.random() * 80, 0.06, 'triangle', 0.05, 95);
  }

  zoom() {
    this.tone(540, 0.06, 'sine', 0.035, 760);
  }

  spring() {
    this.tone(260, 0.28, 'square', 0.065, 1180);
  }

  coin() {
    this.tone(880, 0.09, 'sine', 0.065);
    this.tone(1320, 0.13, 'sine', 0.055, undefined, 0.05);
  }

  stomp() {
    this.tone(240, 0.15, 'square', 0.075, 68);
    this.noiseBurst(0.06, 0.05, 1200);
  }

  kill() {
    this.tone(280, 0.12, 'sawtooth', 0.055, 520);
    this.noiseBurst(0.09, 0.06, 1500);
  }

  ricochet() {
    this.tone(1420 + Math.random() * 250, 0.09, 'triangle', 0.055, 680);
  }

  armorPing() {
    this.tone(1680 + Math.random() * 180, 0.08, 'sine', 0.055, 920);
    this.tone(2450, 0.05, 'triangle', 0.03, 1800);
  }

  critSnap() {
    this.tone(920, 0.07, 'triangle', 0.06, 1520);
    this.noiseBurst(0.04, 0.045, 3400);
  }

  dryClick() {
    this.noiseBurst(0.022, 0.045, 3800);
    this.tone(740, 0.025, 'square', 0.028, 380);
  }

  shellBounce() {
    this.tone(2100 + Math.random() * 350, 0.032, 'sine', 0.018, 1650);
  }

  bossWarning() {
    this.tone(165, 0.28, 'sawtooth', 0.08, 110);
    this.tone(165, 0.28, 'sawtooth', 0.08, 110, 0.34);
    this.noiseBurst(0.18, 0.055, 680, 0.04);
  }

  pickupWeapon() {
    this.tone(440, 0.08, 'triangle', 0.07);
    this.tone(660, 0.08, 'triangle', 0.07, undefined, 0.06);
    this.tone(880, 0.16, 'triangle', 0.075, undefined, 0.12);
  }

  crateHit() {
    this.tone(520, 0.11, 'square', 0.055, 860);
  }

  hurt() {
    this.tone(185, 0.24, 'sawtooth', 0.085, 62);
    this.noiseBurst(0.14, 0.07, 650);
  }

  checkpoint() {
    [523, 659, 784].forEach((f, i) => this.tone(f, 0.18, 'triangle', 0.07, undefined, i * 0.08));
  }

  key() {
    this.tone(988, 0.12, 'triangle', 0.075);
    this.tone(1480, 0.22, 'triangle', 0.075, undefined, 0.09);
  }

  gate() {
    this.tone(196, 0.36, 'triangle', 0.085, 392);
  }

  bossRoar() {
    this.tone(135, 0.45, 'sawtooth', 0.095, 48);
    this.noiseBurst(0.32, 0.08, 420);
  }

  victory() {
    [523, 659, 784, 1046, 1318].forEach((f, i) =>
      this.tone(f, 0.28, 'triangle', 0.08, undefined, i * 0.11)
    );
  }

  gameOver() {
    [392, 330, 262, 196].forEach((f, i) =>
      this.tone(f, 0.26, 'triangle', 0.075, undefined, i * 0.13)
    );
  }
}

export const audio = new GameAudio();

