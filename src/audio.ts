import type { GameEvent } from './physics'

export interface AudioFrameState {
  altitude: number
  rain: number
  wind: number
  clouds: number
  speed: number
  wheelSpeed: number
  grounded: boolean
  wipeout: boolean
  charging: boolean
  charge: number
  gustStrength: number
}

function clamp(v: number, a: number, b: number): number {
  return v < a ? a : v > b ? b : v
}

function smooth(a: number, b: number, x: number): number {
  const t = clamp((x - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}

/**
 * Fully procedural soundscape. No audio files: every bed, squeak, clang and
 * raccoon chitter is synthesized with the Web Audio API.
 */
export class GameAudio {
  muted = false
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private sfxBus: GainNode | null = null
  private noiseBuf: AudioBuffer | null = null

  private rainGain: GainNode | null = null
  private tireGain: GainNode | null = null
  private windGain: GainNode | null = null
  private windWhistleGain: GainNode | null = null
  private windFilter: BiquadFilterNode | null = null
  private windWhistleFilter: BiquadFilterNode | null = null
  private humGain: GainNode | null = null
  private padGain: GainNode | null = null
  private chargeGain: GainNode | null = null
  private chargeOsc: OscillatorNode | null = null

  private pedalPhase = 0
  private lastSqueak = 0
  private updateTimer = 0
  private squeakCounter = 0

  get isUnlocked(): boolean {
    return this.ctx !== null
  }

  /** Call from a click or keydown handler. Safe to call more than once. */
  async unlock(): Promise<void> {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') await this.ctx.resume()
      return
    }
    const Ctor = window.AudioContext ?? (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return
    try {
      const ctx = new Ctor()
      this.ctx = ctx
      this.buildGraph(ctx)
      if (ctx.state === 'suspended') await ctx.resume()
    } catch {
      this.ctx = null
    }
  }

  private makeNoise(ctx: AudioContext): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * 2.2)
    const buf = ctx.createBuffer(1, len, ctx.sampleRate)
    const data = buf.getChannelData(0)
    let brown = 0
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1
      brown = (brown + 0.02 * white) / 1.02
      data[i] = white * 0.55 + brown * 2.4
    }
    return buf
  }

  private loopNoise(ctx: AudioContext, buf: AudioBuffer): AudioBufferSourceNode {
    const src = ctx.createBufferSource()
    src.buffer = buf
    src.loop = true
    src.start()
    return src
  }

  private buildGraph(ctx: AudioContext): void {
    const master = ctx.createGain()
    master.gain.value = this.muted ? 0 : 0.82
    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -16
    comp.knee.value = 20
    comp.ratio.value = 5
    comp.attack.value = 0.008
    comp.release.value = 0.25
    master.connect(comp)
    comp.connect(ctx.destination)
    this.master = master

    const sfx = ctx.createGain()
    sfx.gain.value = 0.9
    sfx.connect(master)
    this.sfxBus = sfx

    const buf = this.makeNoise(ctx)
    this.noiseBuf = buf

    // Rain hiss
    const rainFilter = ctx.createBiquadFilter()
    rainFilter.type = 'bandpass'
    rainFilter.frequency.value = 1700
    rainFilter.Q.value = 0.45
    const rainGain = ctx.createGain()
    rainGain.gain.value = 0
    this.loopNoise(ctx, buf).connect(rainFilter).connect(rainGain).connect(master)
    this.rainGain = rainGain

    // Wet tire rolling hiss
    const tireFilter = ctx.createBiquadFilter()
    tireFilter.type = 'bandpass'
    tireFilter.frequency.value = 2300
    tireFilter.Q.value = 0.7
    const tireGain = ctx.createGain()
    tireGain.gain.value = 0
    this.loopNoise(ctx, buf).connect(tireFilter).connect(tireGain).connect(sfx)
    this.tireGain = tireGain

    // Whistling wind bed
    const windFilter = ctx.createBiquadFilter()
    windFilter.type = 'bandpass'
    windFilter.frequency.value = 420
    windFilter.Q.value = 1.1
    const windGain = ctx.createGain()
    windGain.gain.value = 0
    this.loopNoise(ctx, buf).connect(windFilter).connect(windGain).connect(master)
    this.windFilter = windFilter
    this.windGain = windGain

    const windWhistleFilter = ctx.createBiquadFilter()
    windWhistleFilter.type = 'bandpass'
    windWhistleFilter.frequency.value = 980
    windWhistleFilter.Q.value = 5.5
    const windWhistleGain = ctx.createGain()
    windWhistleGain.gain.value = 0
    this.loopNoise(ctx, buf).connect(windWhistleFilter).connect(windWhistleGain).connect(master)
    this.windWhistleFilter = windWhistleFilter
    this.windWhistleGain = windWhistleGain

    // Low urban sub-hum
    const humGain = ctx.createGain()
    humGain.gain.value = 0
    const humFilter = ctx.createBiquadFilter()
    humFilter.type = 'lowpass'
    humFilter.frequency.value = 160
    humFilter.Q.value = 0.6
    const humOscA = ctx.createOscillator()
    humOscA.type = 'sine'
    humOscA.frequency.value = 55
    const humOscB = ctx.createOscillator()
    humOscB.type = 'triangle'
    humOscB.frequency.value = 82.6
    const humAGain = ctx.createGain()
    humAGain.gain.value = 0.65
    const humBGain = ctx.createGain()
    humBGain.gain.value = 0.2
    humOscA.connect(humAGain).connect(humFilter)
    humOscB.connect(humBGain).connect(humFilter)
    humFilter.connect(humGain).connect(master)
    humOscA.start()
    humOscB.start()
    this.humGain = humGain

    // Warm golden atmospheric pad at the summit
    const padGain = ctx.createGain()
    padGain.gain.value = 0
    const padFilter = ctx.createBiquadFilter()
    padFilter.type = 'lowpass'
    padFilter.frequency.value = 1150
    padFilter.Q.value = 0.5
    const chord = [146.83, 220.0, 293.66, 369.99, 440.0]
    chord.forEach((freq, i) => {
      const osc = ctx.createOscillator()
      osc.type = i % 2 === 0 ? 'triangle' : 'sine'
      osc.frequency.value = freq
      osc.detune.value = i % 2 === 0 ? -5 : 6
      const g = ctx.createGain()
      g.gain.value = 0.22 / (1 + i * 0.25)
      const lfo = ctx.createOscillator()
      lfo.frequency.value = 0.07 + i * 0.023
      const lfoGain = ctx.createGain()
      lfoGain.gain.value = 0.07
      lfo.connect(lfoGain).connect(g.gain)
      lfo.start()
      osc.connect(g).connect(padFilter)
      osc.start()
    })
    padFilter.connect(padGain).connect(master)
    this.padGain = padGain

    // Keep a soft spring oscillators ready for jump charge feedback.
    const chargeOsc = ctx.createOscillator()
    chargeOsc.type = 'sawtooth'
    chargeOsc.frequency.value = 150
    const chargeFilter = ctx.createBiquadFilter()
    chargeFilter.type = 'bandpass'
    chargeFilter.frequency.value = 420
    chargeFilter.Q.value = 2.5
    const chargeGain = ctx.createGain()
    chargeGain.gain.value = 0
    chargeOsc.connect(chargeFilter).connect(chargeGain).connect(sfx)
    chargeOsc.start()
    this.chargeOsc = chargeOsc
    this.chargeGain = chargeGain
  }

  setMuted(muted: boolean): void {
    this.muted = muted
    if (this.ctx && this.master) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.82, this.ctx.currentTime, 0.04)
    }
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted)
    return this.muted
  }

  /** Updates the evolving ambient bed and continuous ride sounds. */
  update(dt: number, state: AudioFrameState): void {
    const ctx = this.ctx
    if (!ctx || !this.rainGain || !this.tireGain || !this.windGain || !this.humGain || !this.padGain) return
    const t = ctx.currentTime
    this.updateTimer += dt
    if (this.updateTimer >= 0.07) {
      this.updateTimer = 0
      const alt = state.altitude
      const rain = clamp(state.rain, 0, 1)
      const wind = clamp(state.wind, 0, 1.3)
      const summit = smooth(118, 178, alt)
      const low = 1 - smooth(25, 95, alt)
      const speedAbs = Math.abs(state.wheelSpeed)
      const windSpeed = clamp(speedAbs / 11, 0, 1.2)

      this.rainGain.gain.setTargetAtTime(0.11 * rain, t, 0.3)
      this.humGain.gain.setTargetAtTime(0.12 * low + 0.012, t, 0.5)
      const windBase = 0.024 + wind * 0.095 + windSpeed * 0.035 + state.gustStrength * 0.17
      this.windGain.gain.setTargetAtTime(windBase, t, 0.22)
      this.windFilter?.frequency.setTargetAtTime(300 + alt * 1.3 + state.gustStrength * 480 + windSpeed * 180, t, 0.25)
      const whistle = clamp((alt - 25) / 110, 0, 1) * wind * 0.055 + state.gustStrength * 0.03
      this.windWhistleGain?.gain.setTargetAtTime(whistle, t, 0.3)
      this.windWhistleFilter?.frequency.setTargetAtTime(820 + alt * 2.2 + Math.sin(t * 0.8) * 120 + state.gustStrength * 500, t, 0.3)
      this.padGain.gain.setTargetAtTime(0.012 + summit * 0.12, t, 0.8)
      this.tireGain.gain.setTargetAtTime(state.grounded && !state.wipeout ? clamp(speedAbs / 10, 0, 1) * 0.075 : 0.008, t, 0.08)

      if (this.chargeOsc && this.chargeGain) {
        const charging = state.charging && !state.wipeout
        this.chargeGain.gain.setTargetAtTime(charging ? 0.016 + state.charge * 0.022 : 0, t, 0.025)
        this.chargeOsc.frequency.setTargetAtTime(140 + state.charge * 240, t, 0.03)
      }
    }

    // Rhythmic squeaky pedal, one click each time the wheel turns a little further.
    if (state.grounded && !state.wipeout && Math.abs(state.wheelSpeed) > 0.35) {
      this.pedalPhase += Math.abs(state.wheelSpeed) * dt * 0.52
      if (this.pedalPhase >= 1) {
        this.pedalPhase -= 1
        if (t - this.lastSqueak > 0.16) {
          this.lastSqueak = t
          this.squeakCounter++
          const base = 1050 + (this.squeakCounter % 3) * 110 + Math.min(420, Math.abs(state.wheelSpeed) * 34)
          this.pedalSqueak(base, 0.027 + Math.min(0.03, Math.abs(state.wheelSpeed) * 0.003))
        }
      }
    } else {
      this.pedalPhase = Math.min(this.pedalPhase, 0.55)
    }
  }

  /* ------------------------------------------------------------------ */
  /* SFX primitives                                                      */
  /* ------------------------------------------------------------------ */
  private tone(type: OscillatorType, freq: number, dur: number, gain: number, slideTo?: number, delay = 0): void {
    const ctx = this.ctx
    if (!ctx || !this.sfxBus) return
    const t = ctx.currentTime + delay
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(Math.max(20, freq), t)
    if (slideTo !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + Math.min(0.012, dur * 0.2))
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    osc.connect(g).connect(this.sfxBus)
    osc.start(t)
    osc.stop(t + dur + 0.04)
  }

  private noise(dur: number, gain: number, freq: number, q: number, type: BiquadFilterType = 'bandpass', delay = 0): void {
    const ctx = this.ctx
    if (!ctx || !this.sfxBus || !this.noiseBuf) return
    const t = ctx.currentTime + delay
    const src = ctx.createBufferSource()
    src.buffer = this.noiseBuf
    src.loop = true
    const filter = ctx.createBiquadFilter()
    filter.type = type
    filter.frequency.value = freq
    filter.Q.value = q
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + 0.008)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    src.connect(filter).connect(g).connect(this.sfxBus)
    src.start(t, Math.random() * 1.2)
    src.stop(t + dur + 0.03)
  }

  private pedalSqueak(freq: number, gain: number): void {
    const ctx = this.ctx
    if (!ctx || !this.sfxBus) return
    const t = ctx.currentTime
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    const filter = ctx.createBiquadFilter()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(freq, t)
    osc.frequency.exponentialRampToValueAtTime(freq * 1.42, t + 0.045)
    osc.frequency.exponentialRampToValueAtTime(freq * 1.2, t + 0.09)
    filter.type = 'bandpass'
    filter.frequency.value = freq * 1.2
    filter.Q.value = 3.5
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + 0.012)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.095)
    osc.connect(filter).connect(g).connect(this.sfxBus)
    osc.start(t)
    osc.stop(t + 0.12)
  }

  private playSpring(charge: number): void {
    const c = clamp(charge, 0, 1)
    this.tone('triangle', 170 + c * 70, 0.18, 0.1 + c * 0.07, 560 + c * 280)
    this.tone('sawtooth', 125, 0.11, 0.035 + c * 0.03, 410 + c * 190)
    this.noise(0.06, 0.045 + c * 0.02, 1900, 1.2, 'bandpass')
    this.tone('sine', 90, 0.22, 0.1 + c * 0.08, 52, 0.05)
  }

  private playThud(strength: number): void {
    const s = clamp(strength, 0, 1)
    this.tone('sine', 78, 0.2, 0.12 + s * 0.22, 42)
    this.noise(0.11, 0.05 + s * 0.08, 240, 0.9, 'lowpass')
  }

  private playClang(volume: number, decay = 0.35, delay = 0): void {
    const v = clamp(volume, 0.02, 0.6)
    const partials = [1, 1.48, 2.12, 2.79, 3.58]
    partials.forEach((p, i) => {
      this.tone(i % 2 === 0 ? 'triangle' : 'square', 210 * p, decay * (1 - i * 0.1), v / (1 + i * 1.15), 195 * p, delay + i * 0.004)
    })
    this.noise(decay * 0.55, v * 0.45, 3200, 0.8, 'bandpass', delay)
    this.noise(decay * 0.8, v * 0.25, 880, 0.5, 'bandpass', delay + 0.015)
  }

  private playCrash(kind: string): void {
    const heavy = kind === 'oil-drum'
    this.playClang(heavy ? 0.34 : 0.24, heavy ? 0.55 : 0.4, 0)
    this.playClang(heavy ? 0.17 : 0.11, 0.32, 0.38 + Math.random() * 0.16)
    this.playClang(heavy ? 0.08 : 0.05, 0.28, 0.85 + Math.random() * 0.3)
    this.noise(0.5, 0.03, 900, 0.5, 'bandpass', 0.35)
  }

  private playWipeout(): void {
    this.tone('sine', 360, 0.16, 0.13, 980)
    this.tone('sine', 980, 0.2, 0.1, 240, 0.14)
    this.tone('triangle', 150, 0.22, 0.1, 72, 0.24)
    this.noise(0.26, 0.1, 680, 1.0, 'bandpass', 0.24)
  }

  /** Short rubbery raccoon chitter. */
  chitter(count = 3): void {
    if (!this.ctx) return
    for (let i = 0; i < count; i++) {
      const f = 1650 + (i % 3) * 260 + Math.random() * 180
      this.tone('sine', f, 0.055, 0.042, f * 1.45, i * 0.085 + 0.01)
      this.tone('triangle', f * 0.72, 0.045, 0.018, f * 1.1, i * 0.085 + 0.018)
    }
  }

  private playSummit(): void {
    const ctx = this.ctx
    if (!ctx) return
    const notes = [293.66, 369.99, 440.0, 587.33, 739.99]
    notes.forEach((f, i) => {
      this.tone('sine', f, 0.7, 0.065, undefined, i * 0.13)
      this.tone('triangle', f / 2, 0.9, 0.035, undefined, i * 0.13 + 0.02)
    })
    this.chitter(4)
    if (this.noiseBuf) this.noise(1.3, 0.028, 2400, 0.4, 'bandpass', 0.05)
  }

  on(event: GameEvent): void {
    if (!this.ctx) return
    switch (event.type) {
      case 'jump':
        this.playSpring(event.charge)
        break
      case 'land': {
        const s = clamp(event.impact / 15, 0, 1)
        if (event.impact > 2.0) this.playThud(s)
        if (event.hard) this.playClang(0.11, 0.22)
        break
      }
      case 'wipeout':
        this.playWipeout()
        break
      case 'recover':
        this.chitter(2)
        break
      case 'bounce':
        this.playThud(clamp(event.impact / 14, 0.15, 1))
        if (event.impact > 2.5) this.playClang(clamp(event.impact / 26, 0.06, 0.26), 0.24)
        break
      case 'bump':
        this.playThud(clamp(event.speed / 14, 0.12, 0.55))
        break
      case 'propHit':
        this.playClang(clamp(event.speed / 13, 0.09, 0.36), event.kind === 'crate' ? 0.16 : 0.3)
        if (event.kind === 'crate') this.playThud(0.22)
        break
      case 'propCrash':
        this.playCrash(event.kind)
        break
      case 'gust':
        this.noise(1.2, 0.045 + event.strength * 0.035, 520, 0.8, 'bandpass')
        break
      case 'reset':
        this.tone('sine', 240, 0.32, 0.07, 95)
        this.noise(0.28, 0.035, 380, 0.6, 'lowpass')
        break
      case 'checkpoint':
        this.chitter(3)
        this.tone('sine', 660, 0.3, 0.045)
        this.tone('sine', 880, 0.4, 0.04, undefined, 0.09)
        break
      case 'summit':
        this.playSummit()
        break
    }
  }
}
