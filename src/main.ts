import './style.css'
import * as THREE from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import {
  MILESTONES,
  PHYSICS,
  biomeIndexForAltitude,
  sampleBiome,
  type QualityName,
} from './config'
import { RenderPipeline } from './renderer'
import { generateTextureLibrary } from './textures'
import { createMaterials } from './props'
import { Level, type SpawnPoint } from './level'
import { Physics, type GameEvent } from './physics'
import { RaccoonUnicycle } from './models/raccoonUnicycle'
import { CameraRig } from './camera'
import { GameAudio, type AudioFrameState } from './audio'

type GameState = 'loading' | 'title' | 'playing' | 'paused' | 'summit'
type GameMode = 'purist' | 'checkpoints'

declare global {
  interface Window {
    __debugTeleport?: (biomeIndex: number) => void
    __higher?: {
      state: () => GameState
      teleport: (biomeIndex: number) => void
      validation: () => unknown
    }
  }
}

const app = document.querySelector<HTMLDivElement>('#app')!
app.innerHTML = `
  <div id="loading-screen" class="screen">
    <div class="loader-inner">
      <div class="loader-kicker">A RACCOON. A UNICYCLE.</div>
      <div class="loader-title">HIGHER</div>
      <div class="loader-line"><span id="loader-label">Waking the renderer</span><span id="loader-count">0%</span></div>
      <div class="loader-bar"><i id="loader-fill"></i></div>
      <div class="loader-note">Zero excuses. Some assembly required.</div>
    </div>
  </div>

  <div id="title-screen" class="overlay hidden">
    <div class="title-wrap">
      <img class="title-mark" src="./logo.svg" alt="" draggable="false" />
      <div class="title-kicker">Only up. But worse.</div>
      <h1 class="title-logo">HIGHER</h1>
      <p class="title-sub">A Raccoon. A Unicycle. Zero Excuses.</p>
      <div class="title-actions">
        <button id="btn-climb" class="btn btn-primary" type="button">CLIMB</button>
      </div>
      <div class="title-options">
        <div class="opt-group">
          <span class="opt-label">MODE</span>
          <div class="pill-toggle">
            <button type="button" data-mode="purist" class="active">PURIST</button>
            <button type="button" data-mode="checkpoints">CHECKPOINTS</button>
          </div>
        </div>
        <div class="opt-group">
          <span class="opt-label">QUALITY</span>
          <div class="seg">
            <button type="button" data-quality="ULTRA" class="active">ULTRA</button>
            <button type="button" data-quality="HIGH">HIGH</button>
            <button type="button" data-quality="BALANCED">BALANCED</button>
          </div>
        </div>
        <div class="opt-group">
          <span class="opt-label">RAIN</span>
          <div class="pill-toggle">
            <button type="button" data-rain="on" class="active">ON</button>
            <button type="button" data-rain="off">OFF</button>
          </div>
        </div>
      </div>
      <div class="title-best">PERSONAL BEST <b id="title-best">—</b></div>
      <div class="title-foot">
        DRAG TO LOOK · WASD RIDE · SPACE HOP · SHIFT BURST · ESC PAUSE
        <span id="debug-badge" class="debug-badge hidden">QA DEBUG · F1–F4 TELEPORT</span>
      </div>
    </div>
  </div>

  <div id="hud" class="hidden">
    <div class="hud-tl">
      <div class="stat-main"><span class="stat-label">ALT</span><span id="hud-alt">0.0</span><span class="stat-unit">m</span></div>
      <div class="stat-row"><span>BEST</span><b id="hud-best">—</b></div>
      <div class="stat-row"><span>DROPS</span><b id="hud-drops">0</b></div>
    </div>
    <div class="hud-tr">
      <div class="timer" id="hud-timer">00:00.00</div>
      <div class="hud-tr-row">
        <button id="btn-mute" class="icon-btn" type="button" title="Mute (M)" aria-label="Toggle mute"><span id="mute-icon">SOUND ON</span></button>
        <span class="hud-hint"><kbd>ESC</kbd> PAUSE</span>
      </div>
    </div>
    <aside class="progress-rail" aria-label="Altitude progress">
      <div class="rail-title">ASCENT</div>
      <div class="rail-track">
        <i class="rail-fill" id="rail-fill"></i>
        <b class="rail-dot" id="rail-dot"></b>
        <div class="rail-marker" data-biome="0" style="--at:0%"><b>COURTYARD</b><span>0 m</span></div>
        <div class="rail-marker" data-biome="1" style="--at:17%"><b>SCAFFOLD</b><span>35 m</span></div>
        <div class="rail-marker" data-biome="2" style="--at:43.7%"><b>CLOUDLINE</b><span>90 m</span></div>
        <div class="rail-marker" data-biome="3" style="--at:70.4%"><b>DAWN</b><span>145 m</span></div>
      </div>
    </aside>
    <div class="hud-bottom">
      <div class="balance" id="balance-gauge">
        <svg viewBox="0 0 252 66" aria-hidden="true">
          <path class="arc-bg" d="M 12 54 Q 126 -18 240 54" />
          <path class="arc-safe" d="M 62 36 Q 126 -18 190 36" />
          <line class="center-tick" x1="126" y1="9" x2="126" y2="21" />
          <line class="end-tick" x1="7" y1="59" x2="16" y2="50" />
          <line class="end-tick" x1="245" y1="59" x2="236" y2="50" />
          <circle id="balance-dot" cx="126" cy="18" r="5.5" />
        </svg>
        <div class="balance-label"><span>LEAN</span><span id="balance-state">EVEN</span></div>
      </div>
      <div class="hop-charge" id="hop-charge"><span>HOP</span><div class="bar"><i id="hop-fill"></i></div></div>
    </div>
    <div class="key-hints" id="key-hints">
      <span><kbd>W</kbd><kbd>S</kbd> / <kbd>↑</kbd><kbd>↓</kbd> pedal &amp; brake</span>
      <span><kbd>A</kbd><kbd>D</kbd> / <kbd>←</kbd><kbd>→</kbd> steer</span>
      <span><kbd>SPACE</kbd> hold, release to hop</span>
      <span><kbd>SHIFT</kbd> burst</span>
      <span><kbd>Q</kbd><kbd>E</kbd> balance trim</span>
      <span><kbd>R</kbd> recover · hold to reset</span>
    </div>
  </div>

  <div id="wipeout-hint" class="hidden">WIPEOUT <span>press <kbd>R</kbd> to recover · hold to reset</span></div>
  <div id="reset-ring" class="hidden">
    <svg viewBox="0 0 64 64" aria-hidden="true"><circle class="ring-bg" cx="32" cy="32" r="26" /><circle class="ring-fg" id="reset-ring-fg" cx="32" cy="32" r="26" stroke-dasharray="163.36" stroke-dashoffset="163.36" /></svg>
    <span>Hold to reset</span>
  </div>
  <div id="toast"><span id="toast-kicker"></span><b id="toast-text"></b></div>

  <div id="pause-screen" class="modal-overlay hidden">
    <div class="panel">
      <div class="eyebrow">Intermission</div>
      <h2>PAUSED</h2>
      <p class="deadpan">The tower is not going anywhere. Neither are you.</p>
      <div class="pause-stats">
        <div><span>Time</span><b id="pause-time">00:00.00</b></div>
        <div><span>Altitude</span><b id="pause-alt">0.0 m</b></div>
        <div><span>Drops</span><b id="pause-drops">0</b></div>
      </div>
      <div class="modal-actions">
        <button id="btn-resume" class="btn btn-primary" type="button">RESUME</button>
        <button id="btn-restart-pause" class="btn" type="button">RESTART RUN</button>
        <button id="btn-quit" class="btn btn-ghost" type="button">QUIT TO TITLE</button>
      </div>
      <div class="modal-options">
        <div class="opt-group">
          <span class="opt-label">MODE</span>
          <div class="pill-toggle">
            <button type="button" data-mode="purist" class="active">PURIST</button>
            <button type="button" data-mode="checkpoints">CHECKPOINTS</button>
          </div>
        </div>
        <div class="opt-group">
          <span class="opt-label">RAIN</span>
          <div class="pill-toggle">
            <button type="button" data-rain="on" class="active">ON</button>
            <button type="button" data-rain="off">OFF</button>
          </div>
        </div>
        <span class="hud-hint">Purist: no checkpoints. Checkpoints: lanterns at 35 m, 90 m and 145 m.</span>
      </div>
      <div class="modal-foot">WASD / ARROWS ride · SPACE hold + release to hop · SHIFT burst · Q E trim · R recover, hold reset · M mute · L lock cursor</div>
    </div>
  </div>

  <div id="summit-screen" class="modal-overlay hidden">
    <div class="panel summit-panel">
      <div class="eyebrow">205 metres. One chair. One lamp. One golden trash can.</div>
      <h2>SUMMIT</h2>
      <p class="deadpan">The raccoon sits. The trash can gleams. Nothing is explained.</p>
      <div class="summit-stats">
        <div><span>Total time</span><b id="summit-time">00:00.00</b></div>
        <div><span>Drops</span><b id="summit-drops">0</b></div>
        <div><span>Peak speed</span><b id="summit-speed">0.0 m/s</b></div>
        <div><span>Props knocked off</span><b id="summit-props">0</b></div>
      </div>
      <div class="modal-actions">
        <button id="btn-summit-continue" class="btn btn-primary" type="button">KEEP WANDERING</button>
        <button id="btn-summit-again" class="btn" type="button">CLIMB AGAIN</button>
        <button id="btn-summit-title" class="btn btn-ghost" type="button">TITLE</button>
      </div>
      <div class="modal-foot">The floor is real. The chair is real. The golden trash can is, against all advice, also real.</div>
    </div>
  </div>

  <div id="fatal" class="hidden">
    <div class="fatal-inner">
      <div class="eyebrow">The unicycle fell over</div>
      <h2>HIGHER could not start.</h2>
      <p>WebGL2 and a reasonably modern desktop browser are required. Details:</p>
      <code id="fatal-text"></code>
    </div>
  </div>
`

let state: GameState = 'loading'
let pipeline: RenderPipeline
let level: Level
let physics: Physics
let model: RaccoonUnicycle
let cameraRig: CameraRig
let audio: GameAudio
let canvas: HTMLCanvasElement

let selectedMode: GameMode = 'purist'
let qualityName: QualityName = 'ULTRA'
let rainEnabled = true
let debugMode = false
let debugSpawns: SpawnPoint[] = []
let runTime = 0
let worldTime = 0
let propsKnocked = 0
let nextMilestone = 0
let hintFaded = false
let toastTimer = 0
let pointerWasLocked = false
let lastFrame = 0
let fatalShown = false
let bestAlt = 0
let bestTime = 0

const pressedKeys = new Set<string>()
const Y_AXIS = new THREE.Vector3(0, 1, 0)
const GAME_KEYS = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'ShiftLeft',
  'ShiftRight',
  'Space',
  'KeyQ',
  'KeyE',
  'KeyR',
])

function $(id: string): HTMLElement {
  return document.getElementById(id) as HTMLElement
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()))
}

function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

function writeStorage(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value)
  } catch {
    // Storage can be disabled in private windows; the game still works.
  }
}

function clamp(v: number, a: number, b: number): number {
  return v < a ? a : v > b ? b : v
}

function setLoader(label: string, pct: number): void {
  const p = clamp(Math.round(pct), 0, 100)
  const labelEl = document.getElementById('loader-label')
  const countEl = document.getElementById('loader-count')
  const fillEl = document.getElementById('loader-fill')
  if (labelEl) labelEl.textContent = label
  if (countEl) countEl.textContent = `${p}%`
  if (fillEl) fillEl.style.width = `${p}%`
}

function showFatal(error: unknown): void {
  if (fatalShown) return
  fatalShown = true
  console.error('[HIGHER] Fatal:', error)
  const el = document.getElementById('fatal')
  const text = document.getElementById('fatal-text')
  if (text) text.textContent = error instanceof Error ? `${error.message}\n${error.stack ?? ''}` : String(error)
  if (el) el.classList.remove('hidden')
  document.getElementById('loading-screen')?.classList.add('hidden')
}

function formatTime(t: number): string {
  const total = Math.max(0, t)
  const minutes = Math.floor(total / 60)
  const seconds = Math.floor(total % 60)
  const cs = Math.floor((total * 100) % 100)
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${String(cs).padStart(2, '0')}`
}

function loadBest(): void {
  bestAlt = 0
  bestTime = 0
  try {
    const raw = readStorage('higher.best.v1')
    if (!raw) return
    const d = JSON.parse(raw) as { alt?: number; time?: number }
    if (typeof d.alt === 'number' && Number.isFinite(d.alt)) bestAlt = Math.max(0, d.alt)
    if (typeof d.time === 'number' && Number.isFinite(d.time)) bestTime = Math.max(0, d.time)
  } catch {
    bestAlt = 0
    bestTime = 0
  }
}

function saveBest(): void {
  const peak = Math.max(bestAlt, physics.maxAltitude)
  if (peak > bestAlt + 0.05) {
    bestAlt = peak
    if (runTime > 0) bestTime = runTime
    writeStorage('higher.best.v1', JSON.stringify({ alt: bestAlt, time: bestTime }))
  }
  updateTitleBest()
}

function updateTitleBest(): void {
  const el = document.getElementById('title-best')
  if (!el) return
  el.textContent = bestAlt > 0.5 ? `${bestAlt.toFixed(1)} m${bestTime > 0 ? ` · ${formatTime(bestTime)}` : ''}` : '—'
}

function showToast(kicker: string, text: string, ms = 3200): void {
  const toast = document.getElementById('toast')
  if (!toast) return
  const k = document.getElementById('toast-kicker')
  const t = document.getElementById('toast-text')
  if (k) k.textContent = kicker
  if (t) t.textContent = text
  toast.classList.add('show')
  window.clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => toast.classList.remove('show'), ms)
}

function refreshModeUI(): void {
  document.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mode === selectedMode)
  })
}

function refreshQualityUI(): void {
  document.querySelectorAll<HTMLButtonElement>('[data-quality]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.quality === qualityName)
  })
}

function refreshRainUI(): void {
  document.querySelectorAll<HTMLButtonElement>('[data-rain]').forEach((btn) => {
    btn.classList.toggle('active', (btn.dataset.rain === 'on') === rainEnabled)
  })
}

function updateMuteUI(): void {
  const icon = document.getElementById('mute-icon')
  const btn = document.getElementById('btn-mute')
  if (icon) icon.textContent = audio.muted ? 'MUTED' : 'SOUND ON'
  if (btn) btn.classList.toggle('muted', audio.muted)
}

function toggleMute(): void {
  if (!audio) return
  audio.setMuted(!audio.muted)
  updateMuteUI()
}

function syncModel(dt: number, idle: boolean, windX: number, windZ: number): void {
  model.root.position.copy(physics.position)
  model.root.rotation.set(idle ? 0 : physics.leanPitch, physics.yaw, idle ? 0 : physics.roll, 'YXZ')
  model.update({
    dt,
    wheelSpeed: idle ? 0 : physics.wheelSpeed,
    speedRatio: idle ? 0 : clamp(physics.along / PHYSICS.baseMaxSpeed, -1.2, 1.4),
    grounded: idle ? true : physics.grounded && !physics.wipeout,
    airTime: idle ? 0 : physics.airTime,
    crouch: idle ? 0 : physics.charging ? physics.charge * 0.9 : physics.wipeout ? 0.4 : 0,
    leanRoll: idle ? Math.sin(worldTime * 0.8) * 0.025 : physics.roll,
    leanPitch: idle ? 0 : physics.leanPitch,
    steer: idle ? 0 : physics.steer,
    wipeout: idle ? false : physics.wipeout,
    wipeoutTime: idle ? 0 : physics.wipeoutTime,
    windX: idle ? 0.3 : windX,
    windZ: idle ? 0.2 : windZ,
    charging: idle ? false : physics.charging,
  })
}

function buildDebugSpawns(): SpawnPoint[] {
  const summit = level.platforms[level.platforms.length - 1]
  const pos = new THREE.Vector3(0, 0.06, -summit.depth * 0.33).applyAxisAngle(Y_AXIS, summit.yaw).add(summit.topCenter)
  return [
    level.startSpawn,
    level.checkpoints[1],
    level.checkpoints[2],
    { level: 3, position: pos, yaw: summit.yaw, name: 'Golden Dawn Summit', platformIndex: summit.index },
  ]
}

function showTitleUI(): void {
  $('title-screen').classList.remove('hidden')
  $('hud').classList.add('hidden')
  $('pause-screen').classList.add('hidden')
  $('summit-screen').classList.add('hidden')
}

function applyMode(mode: GameMode, midRun: boolean): void {
  selectedMode = mode
  writeStorage('higher.mode', mode)
  refreshModeUI()
  level.setCheckpointsMode(mode === 'checkpoints')
  if (mode === 'purist') {
    level.resetCheckpointProgress()
    physics.setRespawn(0, level.startSpawn)
  } else {
    let highest = 0
    for (let lvl = 1; lvl <= 3; lvl++) {
      const cp = level.checkpoints[lvl]
      if (cp && physics.position.y >= cp.position.y - 2.0) {
        highest = lvl
        level.activateCheckpoint(lvl)
      }
    }
    physics.setRespawn(highest, highest === 0 ? level.startSpawn : level.checkpoints[highest])
  }
  if (midRun) {
    showToast(
      'MODE CHANGED',
      mode === 'purist' ? 'Purist. No safety lanterns.' : 'Checkpoints armed at 35 m, 90 m and 145 m.',
      3000,
    )
  }
}

function applyRain(enabled: boolean, midRun: boolean): void {
  rainEnabled = enabled
  writeStorage('higher.rain', enabled ? 'on' : 'off')
  refreshRainUI()
  level.setRainEnabled(enabled)
  if (midRun) showToast('RAIN ' + (enabled ? 'ON' : 'OFF'), enabled ? 'The sky is back.' : 'No rain. The puddles stay still.', 2200)
}

function applyQuality(q: QualityName): void {
  qualityName = q
  writeStorage('higher.quality', q)
  refreshQualityUI()
  pipeline.setQuality(q)
  pipeline.resize(window.innerWidth, window.innerHeight)
}

function beginClimb(): void {
  void audio.unlock()
  $('title-screen').classList.add('hidden')
  $('pause-screen').classList.add('hidden')
  $('summit-screen').classList.add('hidden')
  $('hud').classList.remove('hidden')
  state = 'playing'
  physics.clearKeys()
  pressedKeys.clear()
  level.resetCheckpointProgress()
  level.setCheckpointsMode(selectedMode === 'checkpoints')
  physics.restartRun()
  physics.setRespawn(0, level.startSpawn)
  physics.drainEvents()
  physics.maxAltitude = physics.position.y
  runTime = 0
  propsKnocked = 0
  nextMilestone = 0
  hintFaded = false
  $('key-hints').classList.remove('fade')
  $('wipeout-hint').classList.add('hidden')
  $('reset-ring').classList.add('hidden')
  cameraRig.snap(physics)
  model.resetTail()
  lastFrame = performance.now()
  updateHud()
  showToast(
    selectedMode === 'purist' ? 'PURIST' : 'CHECKPOINTS',
    selectedMode === 'purist' ? 'Zero checkpoints. Full Only Up dread.' : 'Glowing lanterns at 35 m, 90 m and 145 m.',
    3400,
  )
}

function goTitle(): void {
  saveBest()
  state = 'title'
  physics.clearKeys()
  pressedKeys.clear()
  if (document.pointerLockElement === canvas) document.exitPointerLock?.()
  $('pause-screen').classList.add('hidden')
  $('summit-screen').classList.add('hidden')
  $('wipeout-hint').classList.add('hidden')
  $('reset-ring').classList.add('hidden')
  level.resetCheckpointProgress()
  level.setCheckpointsMode(selectedMode === 'checkpoints')
  physics.restartRun()
  physics.setRespawn(0, level.startSpawn)
  physics.drainEvents()
  physics.maxAltitude = level.startSpawn.position.y
  cameraRig.orbitYaw = 0
  cameraRig.orbitPitch = 0
  cameraRig.updateTitle(worldTime)
  showTitleUI()
  updateTitleBest()
}

function pauseGame(): void {
  if (state !== 'playing') return
  state = 'paused'
  physics.clearKeys()
  pressedKeys.clear()
  $('pause-time').textContent = formatTime(runTime)
  $('pause-alt').textContent = `${Math.max(0, physics.position.y).toFixed(1)} m`
  $('pause-drops').textContent = String(physics.drops)
  $('pause-screen').classList.remove('hidden')
  $('wipeout-hint').classList.add('hidden')
  $('reset-ring').classList.add('hidden')
  if (document.pointerLockElement === canvas) document.exitPointerLock?.()
  saveBest()
}

function resumeGame(): void {
  if (state !== 'paused') return
  $('pause-screen').classList.add('hidden')
  state = 'playing'
  lastFrame = performance.now()
  void audio.unlock()
}

function enterSummit(): void {
  if (state === 'summit') return
  state = 'summit'
  physics.clearKeys()
  pressedKeys.clear()
  // Settle the rider beside the golden trash can for the victory tableau.
  physics.along = 0
  physics.lateral = 0
  physics.wheelSpeed = 0
  physics.charging = false
  physics.charge = 0
  saveBest()
  $('summit-time').textContent = formatTime(runTime)
  $('summit-drops').textContent = String(physics.drops)
  $('summit-speed').textContent = `${physics.peakSpeed.toFixed(1)} m/s`
  $('summit-props').textContent = String(propsKnocked)
  $('hud').classList.add('hidden')
  $('wipeout-hint').classList.add('hidden')
  $('reset-ring').classList.add('hidden')
  $('summit-screen').classList.remove('hidden')
}

function continueFromSummit(): void {
  if (state !== 'summit') return
  $('summit-screen').classList.add('hidden')
  $('hud').classList.remove('hidden')
  state = 'playing'
  lastFrame = performance.now()
  showToast('KEEP WANDERING', 'The chair will wait. It is very patient.', 3000)
}

/* ------------------------------------------------------------------ */
/* Events and HUD                                                      */
/* ------------------------------------------------------------------ */
function handleGameEvent(ev: GameEvent): void {
  audio.on(ev)
  switch (ev.type) {
    case 'jump':
      cameraRig.addShake(0.05 + ev.charge * 0.14)
      break
    case 'land':
      if (ev.impact > 3) cameraRig.addShake(clamp(ev.impact * 0.016, 0.03, 0.32))
      if (ev.hard) cameraRig.addShake(0.2)
      break
    case 'wipeout':
      cameraRig.addShake(0.7)
      break
    case 'bounce':
      cameraRig.addShake(clamp(ev.impact * 0.035, 0.05, 0.52))
      break
    case 'bump':
      cameraRig.addShake(clamp(ev.speed * 0.028, 0.04, 0.26))
      break
    case 'gust':
      // The camera only nudges a little; the balance gauge does the shouting.
      if (ev.strength > 0.7) cameraRig.addShake(0.06)
      break
    case 'propCrash':
      propsKnocked++
      break
    case 'reset':
      cameraRig.snap(physics)
      model.resetTail()
      showToast('RESET', ev.auto ? 'Gravity remains undefeated.' : 'Back to the ladder. Metaphorically.', 2800)
      break
    case 'checkpoint':
      if (selectedMode === 'checkpoints') {
        physics.setRespawn(ev.level, level.checkpoints[ev.level])
        level.activateCheckpoint(ev.level)
        const cp = level.checkpoints[ev.level]
        showToast('CHECKPOINT', `${cp.name} · ${cp.position.y.toFixed(0)} m · lantern lit`, 2800)
      }
      break
    case 'summit':
      enterSummit()
      break
    default:
      break
  }
}

function updateHud(): void {
  const alt = Math.max(0, physics.position.y)
  $('hud-alt').textContent = alt.toFixed(1)
  $('hud-best').textContent = `${Math.max(bestAlt, physics.maxAltitude).toFixed(1)} m`
  $('hud-drops').textContent = String(physics.drops)
  $('hud-timer').textContent = formatTime(runTime)

  const pct = clamp(alt / 208, 0, 1) * 100
  $('rail-fill').style.height = `${pct}%`
  $('rail-dot').style.bottom = `${pct}%`
  const biome = biomeIndexForAltitude(alt)
  document.querySelectorAll<HTMLElement>('.rail-marker').forEach((m) => m.classList.toggle('active', Number(m.dataset.biome) === biome))

  // Balance arc indicator.
  const r = clamp(physics.roll / PHYSICS.criticalLean, -1, 1)
  const t = 0.5 + r * 0.44
  const u = 1 - t
  const x = u * u * 12 + 2 * u * t * 126 + t * t * 240
  const y = u * u * 54 + 2 * u * t * -18 + t * t * 54
  const dot = document.getElementById('balance-dot')
  if (dot) {
    dot.setAttribute('cx', x.toFixed(1))
    dot.setAttribute('cy', y.toFixed(1))
  }
  const gauge = $('balance-gauge')
  const absR = Math.abs(r)
  const danger = physics.wipeout || absR > 0.8
  gauge.classList.toggle('danger', danger)
  gauge.classList.toggle('warn', !danger && absR > 0.55)
  const stateEl = $('balance-state')
  if (physics.wipeout) stateEl.textContent = 'WIPEOUT'
  else if (absR < 0.16) stateEl.textContent = 'EVEN'
  else if (danger) stateEl.textContent = physics.roll > 0 ? 'TIPPING LEFT' : 'TIPPING RIGHT'
  else stateEl.textContent = physics.roll > 0 ? 'LEFT' : 'RIGHT'

  const chargeEl = $('hop-charge')
  const showCharge = physics.charging && !physics.wipeout
  chargeEl.classList.toggle('visible', showCharge)
  $('hop-fill').style.width = `${showCharge ? clamp(physics.charge, 0, 1) * 100 : 0}%`

  const wipeHint = $('wipeout-hint')
  wipeHint.classList.toggle('hidden', !physics.wipeout)

  const ring = $('reset-ring')
  const ringActive = physics.rHold > 0.03
  ring.classList.toggle('hidden', !ringActive)
  if (ringActive) {
    const prog = clamp(physics.rHold / PHYSICS.resetHoldTime, 0, 1)
    $('reset-ring-fg').setAttribute('stroke-dashoffset', String(163.36 * (1 - prog)))
  }

  if (!hintFaded && (Math.abs(physics.along) > 0.8 || physics.position.y > 0.65)) {
    hintFaded = true
    $('key-hints').classList.add('fade')
  }
}

/* ------------------------------------------------------------------ */
/* UI bindings, input and debug hooks                                  */
/* ------------------------------------------------------------------ */
function bindUI(): void {
  $('btn-climb').addEventListener('click', () => {
    void audio.unlock()
    beginClimb()
  })
  $('btn-mute').addEventListener('click', (e) => {
    e.stopPropagation()
    toggleMute()
  })
  $('btn-resume').addEventListener('click', resumeGame)
  $('btn-restart-pause').addEventListener('click', () => {
    $('pause-screen').classList.add('hidden')
    beginClimb()
  })
  $('btn-quit').addEventListener('click', goTitle)
  $('btn-summit-continue').addEventListener('click', continueFromSummit)
  $('btn-summit-again').addEventListener('click', () => {
    $('summit-screen').classList.add('hidden')
    beginClimb()
  })
  $('btn-summit-title').addEventListener('click', goTitle)
  document.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.mode === 'checkpoints' ? 'checkpoints' : 'purist'
      applyMode(mode, state === 'paused' || state === 'playing')
    })
  })
  document.querySelectorAll<HTMLButtonElement>('[data-quality]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const q = btn.dataset.quality
      if (q === 'ULTRA' || q === 'HIGH' || q === 'BALANCED') applyQuality(q)
    })
  })
  document.querySelectorAll<HTMLButtonElement>('[data-rain]').forEach((btn) => {
    btn.addEventListener('click', () => {
      applyRain(btn.dataset.rain !== 'off', state === 'paused' || state === 'playing')
    })
  })
  window.addEventListener('pointerdown', () => void audio.unlock(), { passive: true })
  window.addEventListener('resize', () => pipeline.resize(window.innerWidth, window.innerHeight))
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state === 'playing') pauseGame()
  })
  document.addEventListener('pointerlockchange', () => {
    const locked = document.pointerLockElement === canvas
    if (!locked && pointerWasLocked && state === 'playing') pauseGame()
    pointerWasLocked = locked
  })
  updateMuteUI()
}

function bindInput(): void {
  window.addEventListener('keydown', (e) => {
    if (e.repeat) {
      if (state === 'playing' && (e.code === 'Space' || e.code.startsWith('Arrow'))) e.preventDefault()
      return
    }
    void audio.unlock()
    const code = e.code
    if (debugMode && (code === 'F1' || code === 'F2' || code === 'F3' || code === 'F4')) {
      e.preventDefault()
      teleportDebug(Number(code.slice(1)) - 1)
      return
    }
    if (code === 'KeyM') {
      toggleMute()
      return
    }
    if (state === 'title') {
      if (code === 'Enter') {
        e.preventDefault()
        beginClimb()
      }
      return
    }
    if (code === 'Escape') {
      if (state === 'playing') {
        e.preventDefault()
        pauseGame()
      } else if (state === 'paused') {
        e.preventDefault()
        resumeGame()
      } else if (state === 'summit') {
        e.preventDefault()
        continueFromSummit()
      }
      return
    }
    if (state === 'summit' || state === 'paused') return
    if (state === 'playing') {
      if (code === 'KeyL') {
        if (document.pointerLockElement !== canvas) void canvas.requestPointerLock?.()
        return
      }
      if (GAME_KEYS.has(code)) {
        e.preventDefault()
        physics.keyDown(code)
        pressedKeys.add(code)
      }
    }
  })
  window.addEventListener('keyup', (e) => {
    pressedKeys.delete(e.code)
    if (physics) physics.keyUp(e.code)
  })
  window.addEventListener('blur', () => {
    pressedKeys.clear()
    if (physics) physics.clearKeys()
  })
}

function setupDebug(): void {
  if (!debugMode) return
  window.__debugTeleport = (biomeIndex: number) => teleportDebug(biomeIndex)
  window.__higher = {
    state: () => state,
    teleport: (biomeIndex: number) => teleportDebug(biomeIndex),
    validation: () => level.validation,
  }
  ;(window as unknown as Record<string, unknown>).__higherDebug = { model, physics, level, cameraRig, pipeline, THREE }
}

function teleportDebug(biomeIndex: number): void {
  if (!debugMode || state === 'loading') return
  const idx = clamp(Math.floor(biomeIndex), 0, 3)
  if (state === 'title' || state === 'paused' || state === 'summit') {
    if (state === 'title') {
      beginClimb()
    } else {
      $('pause-screen').classList.add('hidden')
      $('summit-screen').classList.add('hidden')
      $('hud').classList.remove('hidden')
      state = 'playing'
      physics.clearKeys()
      pressedKeys.clear()
      $('wipeout-hint').classList.add('hidden')
      $('reset-ring').classList.add('hidden')
    }
  }
  const spawn = debugSpawns[idx]
  if (idx === 0) physics.setRespawn(0, level.startSpawn)
  else if (idx === 1) physics.setRespawn(1, level.checkpoints[1])
  else if (idx === 2) physics.setRespawn(2, level.checkpoints[2])
  else physics.setRespawn(3, spawn)
  physics.debugTeleport(spawn, Math.min(3, idx))
  level.setCheckpointsMode(selectedMode === 'checkpoints')
  if (selectedMode === 'checkpoints') {
    for (let l = 1; l <= Math.min(3, idx); l++) level.activateCheckpoint(l)
  }
  cameraRig.orbitYaw = 0
  cameraRig.orbitPitch = 0
  cameraRig.snap(physics)
  syncModel(0, false, physics.windX, physics.windZ)
  model.resetTail()
  nextMilestone = MILESTONES.findIndex((m) => m.alt > physics.position.y + 0.35)
  if (nextMilestone < 0) nextMilestone = MILESTONES.length
  hintFaded = true
  $('key-hints').classList.add('fade')
  lastFrame = performance.now()
  updateHud()
  const names = ['COURTYARD', 'SCAFFOLD', 'CLOUDLINE', 'DAWN SUMMIT']
  showToast(`QA TELEPORT · F${idx + 1}`, `${names[idx]} · ${physics.position.y.toFixed(1)} m`, 2600)
}

/* ------------------------------------------------------------------ */
/* Frame updates                                                       */
/* ------------------------------------------------------------------ */
function audioState(): AudioFrameState {
  const alt = Math.max(0, physics.position.y)
  const b = sampleBiome(alt)
  return {
    altitude: alt,
    rain: rainEnabled ? b.rain : 0,
    wind: b.wind,
    clouds: b.clouds,
    speed: physics.speed,
    wheelSpeed: physics.wheelSpeed,
    grounded: physics.grounded,
    wipeout: physics.wipeout,
    charging: physics.charging,
    charge: physics.charge,
    gustStrength: physics.gustStrength,
  }
}

function titleAudioState(): AudioFrameState {
  return {
    altitude: 0,
    rain: rainEnabled ? 1 : 0,
    wind: 0.3,
    clouds: 0,
    speed: 0,
    wheelSpeed: 0,
    grounded: true,
    wipeout: false,
    charging: false,
    charge: 0,
    gustStrength: 0,
  }
}

function updateTitleFrame(dt: number): void {
  syncModel(dt, true, 0.28, 0.18)
  cameraRig.updateTitle(worldTime)
  const biome = sampleBiome(0)
  level.update({
    time: worldTime,
    dt,
    biome,
    playerPos: physics.position,
    cameraPos: cameraRig.camera.position,
    camera: cameraRig.camera,
    windX: Math.cos(worldTime * 0.25) * 0.28,
    windZ: Math.sin(worldTime * 0.2) * 0.18,
    pixelRatio: pipeline.renderer.getPixelRatio(),
    altitude: 0,
  })
  if (audio.isUnlocked) audio.update(dt, titleAudioState())
  pipeline.updateFrame(
    biome,
    physics.position,
    dt,
    { time: worldTime, aberration: 0.28, grain: 0.021, vignette: 0.85, warmth: 0.2, cool: 0.42, fade: 0 },
    0,
  )
  pipeline.render(dt)
}

function updatePlayingFrame(dt: number): void {
  runTime += dt
  physics.step(dt)
  for (const ev of physics.drainEvents()) handleGameEvent(ev)

  const alt = Math.max(0, physics.position.y)
  const biome = sampleBiome(alt)
  physics.setWindEnvironment(biome.wind)
  syncModel(dt, false, physics.windX, physics.windZ)
  const sprinting =
    (pressedKeys.has('ShiftLeft') || pressedKeys.has('ShiftRight')) &&
    (pressedKeys.has('KeyW') || pressedKeys.has('ArrowUp'))
  cameraRig.updatePlaying(worldTime, dt, physics, sprinting)

  level.update({
    time: worldTime,
    dt,
    biome,
    playerPos: physics.position,
    cameraPos: cameraRig.camera.position,
    camera: cameraRig.camera,
    windX: physics.windX,
    windZ: physics.windZ,
    pixelRatio: pipeline.renderer.getPixelRatio(),
    altitude: alt,
  })

  const fallSpeed = Math.max(0, -physics.vy)
  const aberration = 0.3 + clamp(fallSpeed * 0.12, 0, 2.6) + (physics.wipeout ? 1.6 : 0) + (sprinting ? 0.25 : 0)
  pipeline.updateFrame(
    biome,
    physics.position,
    dt,
    {
      time: worldTime,
      aberration,
      grain: 0.022,
      vignette: 0.78,
      warmth: 0.12 + clamp((alt - 15) / 150, 0, 1) * 0.74,
      cool: 0.4 * (1 - clamp(alt / 140, 0, 1)) + 0.1,
      fade: 0,
    },
    alt,
  )
  if (audio.isUnlocked) audio.update(dt, audioState())
  updateHud()

  if (state === 'playing') {
    while (nextMilestone < MILESTONES.length && physics.position.y >= MILESTONES[nextMilestone].alt && !physics.wipeout) {
      const m = MILESTONES[nextMilestone]
      nextMilestone++
      audio.chitter(2 + (nextMilestone % 2))
      showToast(`${m.alt} METRES`, m.line, 3400)
    }
  }
  pipeline.render(dt)
}

function updateSummitFrame(dt: number): void {
  const alt = Math.max(0, physics.position.y)
  const biome = sampleBiome(alt)
  physics.setWindEnvironment(biome.wind)
  syncModel(dt, true, physics.windX * 0.4, physics.windZ * 0.4)
  cameraRig.orbitYaw += dt * 0.065
  cameraRig.updatePlaying(worldTime, dt, physics, false)
  level.update({
    time: worldTime,
    dt,
    biome,
    playerPos: physics.position,
    cameraPos: cameraRig.camera.position,
    camera: cameraRig.camera,
    windX: physics.windX * 0.4,
    windZ: physics.windZ * 0.4,
    pixelRatio: pipeline.renderer.getPixelRatio(),
    altitude: alt,
  })
  pipeline.updateFrame(
    biome,
    physics.position,
    dt,
    { time: worldTime, aberration: 0.22, grain: 0.02, vignette: 0.7, warmth: 0.92, cool: 0.06, fade: 0 },
    alt,
  )
  if (audio.isUnlocked) audio.update(dt, { ...audioState(), wipeout: false, grounded: true, speed: 0, wheelSpeed: 0 })
  pipeline.render(dt)
}

function tick(now: number): void {
  const dt = clamp((now - lastFrame) / 1000, 0.0001, 0.05)
  lastFrame = now
  worldTime += dt
  if (state === 'loading') return
  if (state === 'title') {
    updateTitleFrame(dt)
    return
  }
  if (state === 'paused') {
    pipeline.render(0)
    return
  }
  if (state === 'playing') {
    updatePlayingFrame(dt)
    return
  }
  if (state === 'summit') updateSummitFrame(dt)
}

function loop(now: number): void {
  try {
    tick(now)
  } catch (error) {
    showFatal(error)
    return
  }
  requestAnimationFrame(loop)
}

init().catch((error) => showFatal(error))



async function init(): Promise<void> {
  const params = new URLSearchParams(window.location.search)
  debugMode = params.get('debug') === '1'
  const qParam = (params.get('quality') ?? '').toUpperCase()
  if (qParam === 'HIGH' || qParam === 'BALANCED' || qParam === 'ULTRA') qualityName = qParam
  const savedQuality = readStorage('higher.quality')
  if (!params.get('quality') && (savedQuality === 'ULTRA' || savedQuality === 'HIGH' || savedQuality === 'BALANCED')) qualityName = savedQuality
  const savedMode = readStorage('higher.mode')
  if (savedMode === 'purist' || savedMode === 'checkpoints') selectedMode = savedMode
  const rainParam = (params.get('rain') ?? '').toLowerCase()
  if (rainParam === '0' || rainParam === 'off' || rainParam === 'false') rainEnabled = false
  else if (rainParam === '1' || rainParam === 'on' || rainParam === 'true') rainEnabled = true
  else rainEnabled = readStorage('higher.rain') !== 'off'
  refreshModeUI()
  refreshQualityUI()
  refreshRainUI()

  setLoader('Waking the renderer', 4)
  await nextFrame()

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(58, window.innerWidth / Math.max(1, window.innerHeight), 0.08, 1400)

  await RAPIER.init()
  setLoader('Compiling wet concrete and dawn', 9)
  await nextFrame()

  pipeline = new RenderPipeline(scene, camera, qualityName)
  canvas = pipeline.renderer.domElement
  canvas.classList.add('game-canvas')
  app.insertBefore(canvas, app.firstChild)
  pipeline.resize(window.innerWidth, window.innerHeight)
  cameraRig = new CameraRig(camera)
  cameraRig.attach(canvas)

  const lib = await generateTextureLibrary(pipeline.renderer, (label, i, total) => {
    setLoader(label, Math.round(10 + ((i + 0.5) / total) * 58))
  })
  setLoader('Raising the megastructure', 72)
  await nextFrame()

  const mats = createMaterials(lib)
  level = new Level(scene, mats, pipeline.preset)
  level.setCheckpointsMode(selectedMode === 'checkpoints')
  level.setRainEnabled(rainEnabled)
  setLoader('Balancing on one wheel', 86)
  await nextFrame()

  model = new RaccoonUnicycle(scene, mats)
  physics = new Physics(level)
  audio = new GameAudio()
  debugSpawns = buildDebugSpawns()
  loadBest()
  updateTitleBest()
  level.resetCheckpointProgress()
  level.setCheckpointsMode(selectedMode === 'checkpoints')
  physics.restartRun()
  physics.drainEvents()

  syncModel(0.016, true, 0.3, 0.2)
  cameraRig.updateTitle(0)
  model.resetTail()

  setLoader('Ready to climb. Unfortunately.', 100)
  await nextFrame()
  document.getElementById('loading-screen')?.classList.add('hidden')
  bindUI()
  bindInput()
  state = 'title'
  showTitleUI()
  if (debugMode) document.getElementById('debug-badge')?.classList.remove('hidden')
  setupDebug()
  lastFrame = performance.now()
  requestAnimationFrame(loop)
}


