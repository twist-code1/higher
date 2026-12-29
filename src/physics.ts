import RAPIER from '@dimforge/rapier3d-compat'
import * as THREE from 'three'
import { PHYSICS } from './config'
import type { Level, LooseKind, LoosePropVisual, SpawnPoint } from './level'

export type GameEvent =
  | { type: 'jump'; charge: number }
  | { type: 'land'; impact: number; hard: boolean }
  | { type: 'wipeout'; reason: string }
  | { type: 'recover' }
  | { type: 'bounce'; impact: number }
  | { type: 'bump'; speed: number }
  | { type: 'propHit'; kind: LooseKind; speed: number }
  | { type: 'propCrash'; kind: LooseKind }
  | { type: 'reset'; drops: number; auto: boolean }
  | { type: 'checkpoint'; level: number }
  | { type: 'summit' }
  | { type: 'gust'; strength: number }

interface PropBody {
  visual: LoosePropVisual
  body: RAPIER.RigidBody
  kind: LooseKind
  radius: number
  halfHeight: number
  active: boolean
  counted: boolean
  startY: number
  cooldown: number
  pushCooldown: number
}

const GROUND_TOP = -0.02

function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function clamp(v: number, a: number, b: number): number {
  return v < a ? a : v > b ? b : v
}

interface GroundHit {
  hit: boolean
  y: number
  normalY: number
}

export class Physics {
  world: RAPIER.World
  props: PropBody[] = []
  events: GameEvent[] = []

  // Player state. `position` is the wheel contact point on the ground.
  position = new THREE.Vector3()
  yaw = Math.PI
  along = 0
  lateral = 0
  vy = 0
  grounded = true
  roll = 0
  rollVel = 0
  leanPitch = 0
  steer = 0
  throttle = 0
  travel = 0
  airTime = 0
  edgeVertigo = 0
  speed = 0
  wheelSpeed = 0

  wipeout = false
  wipeoutTime = 0
  wipeVel = new THREE.Vector3()
  wipeRoll = 0
  wipePitch = 0
  wipeRollVel = 0
  wipePitchVel = 0
  wipeSettle = 0

  charging = false
  charge = 0
  jumpHeldDuration = 0
  jumpBuffer = 0
  coyote = 0
  bufferCharge = 0

  rHold = 0
  drops = 0
  peakSpeed = 0
  maxAltitude = 0
  groundY = 0
  summitReached = false
  checkpointLevel = 0
  windX = 0
  windZ = 0
  windStrength = 0
  gustActive = false
  gustStrength = 0

  private level: Level
  private eventQueue: RAPIER.EventQueue
  private fixedBody: RAPIER.RigidBody
  private playerBody: RAPIER.RigidBody
  private playerCollider: RAPIER.Collider
  private propHandles = new Set<number>()
  private keys = new Set<string>()
  private spacePressQueued = false
  private spaceReleaseQueued = false

  private time = 0
  private accumulator = 0
  private currentSpawn: SpawnPoint
  private spawnByLevel = new Map<number, SpawnPoint>()
  private killY = -20
  private checkpointReached = [true, false, false, false]
  private rPrevHeld = false
  private rResetFired = false
  private respawnedThisStep = false
  private landedThisStep = false
  private landingImpact = 0
  private landedOnSummit = false

  private windTime = 0
  private windEnvTarget = 0.3
  private windEnv = 0.3
  private gustTimer = 5
  private gustDuration = 0
  private gustProgress = 0
  private gustAngle = 0
  private gustRng = mulberry32(99117)

  private tmpDir = new THREE.Vector3()
  private tmpRight = new THREE.Vector3()

  constructor(level: Level) {
    this.level = level
    this.world = new RAPIER.World({ x: 0, y: -PHYSICS.gravity, z: 0 })
    this.world.timestep = PHYSICS.fixedStep
    this.eventQueue = new RAPIER.EventQueue(true)
    this.fixedBody = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed())
    this.addStaticColliders()

    this.playerBody = this.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, 1, 15))
    this.playerCollider = this.world.createCollider(RAPIER.ColliderDesc.ball(0.5).setFriction(0.25), this.playerBody)

    for (const cp of level.checkpoints) this.spawnByLevel.set(cp.level, cp)
    this.spawnByLevel.set(0, level.startSpawn)
    this.currentSpawn = level.startSpawn
    this.createPropBodies()
    this.teleportTo(level.startSpawn)
  }

  private addStaticColliders(): void {
    const ground = RAPIER.ColliderDesc.cuboid(80, 0.5, 100).setTranslation(0, GROUND_TOP - 0.5, -12).setFriction(0.9)
    this.world.createCollider(ground, this.fixedBody)
    for (const spec of this.level.platforms) {
      let desc: RAPIER.ColliderDesc
      if (spec.shape === 'cylinder') {
        desc = RAPIER.ColliderDesc.cylinder(spec.cylinderHalfLength, spec.cylinderRadius)
      } else {
        desc = RAPIER.ColliderDesc.cuboid(spec.width / 2, spec.thickness / 2, spec.depth / 2)
      }
      desc
        .setTranslation(spec.colliderCenter.x, spec.colliderCenter.y, spec.colliderCenter.z)
        .setRotation({ x: spec.quaternion.x, y: spec.quaternion.y, z: spec.quaternion.z, w: spec.quaternion.w })
        .setFriction(0.86)
        .setRestitution(0.02)
      this.world.createCollider(desc, this.fixedBody)
    }
  }

  private createPropBodies(): void {
    for (const visual of this.level.props) {
      const p = visual.mesh.position
      const q = visual.mesh.quaternion
      const rbDesc = RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(p.x, p.y, p.z)
        .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w })
        .setLinearDamping(0.08)
        .setAngularDamping(0.28)
        .setCcdEnabled(true)
      const body = this.world.createRigidBody(rbDesc)
      let cd: RAPIER.ColliderDesc
      if (visual.kind === 'crate') {
        cd = RAPIER.ColliderDesc.cuboid(0.36, 0.36, 0.36).setDensity(72)
      } else {
        cd = RAPIER.ColliderDesc.cylinder(visual.halfHeight, visual.radius).setDensity(visual.kind === 'cone' ? 42 : 88)
      }
      cd.setFriction(0.62).setRestitution(visual.kind === 'crate' ? 0.12 : 0.28)
      const collider = this.world.createCollider(cd, body)
      this.propHandles.add(collider.handle)
      this.props.push({
        visual,
        body,
        kind: visual.kind,
        radius: visual.radius,
        halfHeight: visual.halfHeight,
        active: true,
        counted: false,
        startY: visual.startY,
        cooldown: 0,
        pushCooldown: 0,
      })
    }
  }

  private teleportTo(spawn: SpawnPoint): void {
    this.position.copy(spawn.position)
    this.yaw = spawn.yaw
    this.along = 0
    this.lateral = 0
    this.vy = 0
    this.grounded = true
    this.roll = 0
    this.rollVel = 0
    this.leanPitch = 0
    this.steer = 0
    this.throttle = 0
    this.airTime = 0
    this.edgeVertigo = 0
    this.wipeout = false
    this.wipeoutTime = 0
    this.wipeSettle = 0
    this.wipeVel.set(0, 0, 0)
    this.charging = false
    this.charge = 0
    this.jumpBuffer = 0
    this.jumpHeldDuration = 0
    this.coyote = PHYSICS.coyoteTime
    this.rHold = 0
    this.rResetFired = false
    this.wheelSpeed = 0
    this.groundY = spawn.position.y
    const cy = spawn.position.y + 0.55
    this.playerBody.setTranslation({ x: spawn.position.x, y: cy, z: spawn.position.z }, true)
    this.playerBody.setNextKinematicTranslation({ x: spawn.position.x, y: cy, z: spawn.position.z })
  }

  keyDown(code: string): void {
    if (this.keys.has(code)) return
    this.keys.add(code)
    if (code === 'Space') {
      this.spacePressQueued = true
    }
  }

  keyUp(code: string): void {
    if (!this.keys.has(code)) return
    this.keys.delete(code)
    if (code === 'Space') this.spaceReleaseQueued = true
  }

  clearKeys(): void {
    this.keys.clear()
    this.spacePressQueued = false
    this.spaceReleaseQueued = false
    this.rHold = 0
    this.rPrevHeld = false
  }

  setWindEnvironment(biomeWind: number): void {
    this.windEnvTarget = biomeWind
  }

  /** Uses a checkpoint as the active respawn and updates the fall limit. */
  setRespawn(level: number, spawn: SpawnPoint): void {
    this.spawnByLevel.set(level, spawn)
    this.currentSpawn = spawn
    this.checkpointLevel = level
    this.killY = spawn.position.y - (level === 0 ? 20 : 22)
  }

  /** Resets counters for a new run. Does not move the player. */
  resetRun(): void {
    this.drops = 0
    this.peakSpeed = 0
    this.maxAltitude = this.position.y
    this.summitReached = false
    this.checkpointReached = [true, false, false, false]
    this.checkpointLevel = 0
    this.currentSpawn = this.level.startSpawn
    this.killY = this.currentSpawn.position.y - 20
    this.clearKeys()
    this.respawnedThisStep = false
  }

  /** Full restart: back to the courtyard, fresh counters. */
  restartRun(): void {
    this.resetRun()
    this.teleportTo(this.level.startSpawn)
    this.emit({ type: 'reset', drops: 0, auto: false })
  }

  drainEvents(): GameEvent[] {
    if (this.events.length === 0) return []
    const out = this.events
    this.events = []
    return out
  }

  private emit(e: GameEvent): void {
    this.events.push(e)
  }

  /** Clamped frame delta with a fixed 1/60 s accumulator. */
  step(frameDt: number): number {
    const dt = Math.min(PHYSICS.maxFrameDt, Math.max(0, frameDt))
    this.accumulator += dt
    let steps = 0
    while (this.accumulator >= PHYSICS.fixedStep && steps < 6) {
      this.fixedUpdate(PHYSICS.fixedStep)
      this.accumulator -= PHYSICS.fixedStep
      steps++
    }
    if (steps === 6) this.accumulator = 0
    return steps
  }

  private fixedUpdate(dt: number): void {
    this.time += dt
    this.respawnedThisStep = false
    this.landedThisStep = false
    this.landingImpact = 0
    this.landedOnSummit = false
    this.updateWind(dt)
    this.handleJumpInput(dt)
    this.handleResetKey(dt)
    if (this.respawnedThisStep) {
      this.updateKinematic()
      this.stepWorldAndProps(dt)
      return
    }

    if (this.wipeout) {
      this.updateWipeout(dt)
    } else {
      this.updateRide(dt)
    }

    if (this.landedThisStep) this.handleLanding(this.landingImpact, this.landedOnSummit)
    this.processCheckpointsAndSummit()

    if (!this.grounded && !this.charging) this.coyote = Math.max(0, this.coyote - dt)
    if (this.jumpBuffer > 0) this.jumpBuffer = Math.max(0, this.jumpBuffer - dt)
    if (this.jumpBuffer <= 0) this.bufferCharge = 0

    this.updateKinematic()
    this.stepWorldAndProps(dt)
  }

  /* ------------------------------------------------------------------ */
  /* Input, jump buffering, reset hold                                   */
  /* ------------------------------------------------------------------ */
  private handleJumpInput(dt: number): void {
    const press = this.spacePressQueued
    const release = this.spaceReleaseQueued
    this.spacePressQueued = false
    this.spaceReleaseQueued = false
    const spaceHeld = this.keys.has('Space')
    if (press) {
      this.jumpBuffer = PHYSICS.jumpBufferTime
      this.jumpHeldDuration = 0
      this.bufferCharge = 0
      if (!this.wipeout && spaceHeld && this.grounded) {
        this.charging = true
        this.charge = 0
      }
    }
    if (spaceHeld) this.jumpHeldDuration += dt
    if (spaceHeld && this.charging && !this.wipeout) {
      this.charge = Math.min(1, this.jumpHeldDuration / PHYSICS.hopChargeTime)
      if (!this.grounded && this.coyote <= 0) {
        this.charging = false
        this.charge = 0
      }
    }
    if (release) {
      const chargeNow = Math.min(1, Math.max(this.charge, this.jumpHeldDuration / PHYSICS.hopChargeTime))
      if (this.charging && !this.wipeout && (this.grounded || this.coyote > 0)) {
        this.doJump(chargeNow)
      } else {
        this.charging = false
        this.charge = 0
        if (this.jumpBuffer > 0 && !this.wipeout) this.bufferCharge = chargeNow
      }
    }
  }

  private doJump(charge: number): void {
    const c = clamp(charge, 0, 1)
    this.vy = THREE.MathUtils.lerp(PHYSICS.hopImpulseMin, PHYSICS.hopImpulseMax, c)
    this.grounded = false
    this.coyote = 0
    this.jumpBuffer = 0
    this.jumpHeldDuration = 0
    this.bufferCharge = 0
    this.charging = false
    this.charge = 0
    this.airTime = 0
    this.along += c * 0.38
    this.leanPitch += 0.04 + c * 0.06
    this.rollVel += Math.sin(this.travel * 0.5) * (0.25 + c * 0.25)
    this.emit({ type: 'jump', charge: c })
  }

  private handleLanding(impact: number, onSummit: boolean): void {
    this.grounded = true
    this.vy = 0
    this.coyote = PHYSICS.coyoteTime
    this.airTime = 0
    const hard = impact > 10
    const kick = clamp(impact, 0, 20) * 0.022
    this.rollVel += kick * Math.sin(this.travel * 0.31 + 1.2)
    if (hard) this.rollVel += (Math.sin(this.travel * 0.77) > 0 ? 1 : -1) * 1.15
    if (onSummit && !this.summitReached) {
      this.summitReached = true
      this.emit({ type: 'summit' })
    }
    this.emit({ type: 'land', impact, hard })
    // Jump buffered shortly before touching down.
    if (this.jumpBuffer > 0 && !this.wipeout) {
      const spaceHeld = this.keys.has('Space')
      if (spaceHeld) {
        this.charging = true
        this.charge = clamp(this.jumpHeldDuration / PHYSICS.hopChargeTime, 0, 1)
      } else {
        const c = clamp(Math.max(this.bufferCharge, this.jumpHeldDuration / PHYSICS.hopChargeTime), 0, 1)
        if (this.jumpHeldDuration > 0.02) this.doJump(c)
        else this.jumpBuffer = 0
      }
    }
  }

  private handleResetKey(dt: number): void {
    const held = this.keys.has('KeyR')
    if (held) {
      if (!this.rPrevHeld) {
        this.rHold = 0
        this.rResetFired = false
      }
      this.rHold += dt
      if (this.rHold >= PHYSICS.resetHoldTime && !this.rResetFired) {
        this.rResetFired = true
        this.performRespawn(false)
        this.rResetFired = true
        return
      }
    } else if (this.rPrevHeld) {
      if (!this.rResetFired && this.rHold > 0.02 && this.rHold < PHYSICS.recoverTapTime && this.wipeout && (this.grounded || this.wipeoutTime > 0.2)) {
        this.recover()
      }
      this.rHold = 0
      this.rResetFired = false
    }
    this.rPrevHeld = held
  }

  private performRespawn(auto: boolean, countDrop = true): void {
    const spawn = this.spawnByLevel.get(this.checkpointLevel) ?? this.level.startSpawn
    if (countDrop) this.drops++
    for (let i = 0; i <= this.checkpointLevel; i++) this.checkpointReached[i] = true
    this.emit({ type: 'reset', drops: this.drops, auto })
    this.teleportTo(spawn)
    this.respawnedThisStep = true
  }

  private recover(): void {
    if (!this.wipeout) return
    this.wipeout = false
    this.wipeoutTime = 0
    this.wipeSettle = 0
    this.roll = 0
    this.rollVel = 0
    this.leanPitch = 0
    this.vy = 0
    this.along *= 0.15
    this.lateral = 0
    this.wipeVel.set(0, 0, 0)
    this.emit({ type: 'recover' })
  }

  /* ------------------------------------------------------------------ */
  /* Wind and collision queries                                          */
  /* ------------------------------------------------------------------ */
  private updateWind(dt: number): void {
    this.windTime += dt
    this.windEnv += (this.windEnvTarget - this.windEnv) * Math.min(1, dt * 1.5)
    const env = this.windEnv
    let angle = this.windTime * 0.13 + Math.sin(this.windTime * 0.37) * 0.7
    let strength = env * (0.95 + 0.4 * Math.sin(this.windTime * 0.53 + 1.2) + 0.2 * Math.sin(this.windTime * 1.31))
    if (this.gustActive) {
      this.gustProgress += dt / Math.max(0.1, this.gustDuration)
      if (this.gustProgress >= 1) {
        this.gustActive = false
        this.gustStrength = 0
        this.gustTimer = 4 + this.gustRng() * 5
      } else {
        const envelope = Math.sin(Math.PI * this.gustProgress)
        this.gustStrength = this.gustPeak * envelope
        strength += this.gustStrength
        angle = angle * (1 - 0.55 * envelope) + this.gustAngle * (0.55 * envelope)
      }
    } else {
      this.gustTimer -= dt
      if (this.gustTimer <= 0) {
        if (env > 0.38) {
          this.gustActive = true
          this.gustDuration = 1.4 + this.gustRng() * 1.1
          this.gustProgress = 0
          this.gustAngle = angle + (this.gustRng() - 0.5) * 1.8
          this.gustPeak = (0.8 + this.gustRng() * 0.6) * (0.52 + env * 0.75)
          const side = this.windX * this.tmpRight.x + this.windZ * this.tmpRight.z >= 0 ? 1 : -1
          this.rollVel += side * this.gustPeak * 0.95
          this.emit({ type: 'gust', strength: this.gustPeak })
        }
        this.gustTimer = 5 + this.gustRng() * 6
      }
    }
    this.windStrength = strength
    this.windX = Math.cos(angle) * strength
    this.windZ = Math.sin(angle) * strength
  }

  private gustPeak = 0

  private groundProbe(x: number, z: number, fromY: number, dist: number): GroundHit {
    const ray = new RAPIER.Ray({ x, y: fromY, z }, { x: 0, y: -1, z: 0 })
    const hit = this.world.castRayAndGetNormal(
      ray,
      dist,
      true,
      undefined,
      undefined,
      this.playerCollider,
      undefined,
      (c) => !this.propHandles.has(c.handle),
    )
    if (!hit) return { hit: false, y: 0, normalY: 0 }
    return { hit: true, y: fromY - hit.timeOfImpact, normalY: hit.normal.y }
  }

  private wallBlocked(dirX: number, dirZ: number, dist: number): boolean {
    for (const h of [0.32, 0.92]) {
      const ray = new RAPIER.Ray({ x: this.position.x, y: this.position.y + h, z: this.position.z }, { x: dirX, y: 0, z: dirZ })
      const hit = this.world.castRayAndGetNormal(
        ray,
        dist,
        true,
        undefined,
        undefined,
        this.playerCollider,
        undefined,
        (c) => !this.propHandles.has(c.handle),
      )
      if (hit && Math.abs(hit.normal.y) < 0.55 && hit.timeOfImpact < dist - 0.002) return true
    }
    return false
  }

  /* ------------------------------------------------------------------ */
  /* Responsive, slightly ridiculous unicycle riding                    */
  /* ------------------------------------------------------------------ */
  private updateRide(dt: number): void {
    const keys = this.keys
    const fwd = keys.has('KeyW') || keys.has('ArrowUp')
    const back = keys.has('KeyS') || keys.has('ArrowDown')
    const left = keys.has('KeyA') || keys.has('ArrowLeft')
    const right = keys.has('KeyD') || keys.has('ArrowRight')
    const steerInput = (left ? 1 : 0) - (right ? 1 : 0)
    this.steer += (steerInput - this.steer) * Math.min(1, dt * PHYSICS.steerResponse)
    this.throttle = (fwd ? 1 : 0) - (back ? 1 : 0)
    const sprint = (keys.has('ShiftLeft') || keys.has('ShiftRight')) && fwd && this.grounded
    const absSpeed = Math.abs(this.along)
    const speedNorm = Math.min(1.25, absSpeed / PHYSICS.baseMaxSpeed)

    const yawFactor = (0.34 + 0.66 * Math.min(1, absSpeed / 5)) * (this.grounded ? 1 : 0.55)
    this.yaw += this.steer * PHYSICS.steerRate * dt * yawFactor

    this.tmpDir.set(Math.sin(this.yaw), 0, Math.cos(this.yaw))
    this.tmpRight.set(-Math.cos(this.yaw), 0, Math.sin(this.yaw))

    if (this.grounded) {
      const maxSpeed = sprint ? PHYSICS.sprintMaxSpeed : PHYSICS.baseMaxSpeed
      if (fwd) {
        const acc = sprint ? PHYSICS.sprintAccel : PHYSICS.accel
        if (this.along < maxSpeed) this.along = Math.min(maxSpeed, this.along + acc * dt)
        else this.along = Math.max(maxSpeed, this.along - 3.8 * dt)
      } else if (back) {
        if (this.along > 0.25) this.along = Math.max(0, this.along - PHYSICS.brake * dt)
        else this.along = Math.max(-PHYSICS.reverseMaxSpeed, this.along - PHYSICS.accel * 0.62 * dt)
      } else {
        const drag = PHYSICS.rollingFriction * dt * (0.65 + 0.35 * Math.min(1, absSpeed / 4))
        if (absSpeed <= drag) this.along = 0
        else this.along -= Math.sign(this.along) * drag
      }
      // Wet tyre slip: a little sideways drift when steering hard at speed.
      this.lateral += -this.steer * this.along * 0.11 * dt
      this.lateral *= Math.exp(-4.3 * dt)
    } else {
      this.along *= Math.exp(-0.16 * dt)
      this.lateral *= Math.exp(-2.2 * dt)
    }

    // Balance: a soft spring toward the turn bank, kicked by pedalling and wind.
    const bankTarget = this.steer * (0.1 + 0.22 * speedNorm) * (this.grounded ? 1 : 0.4)
    let assist = PHYSICS.autoBalance
    if (!this.grounded) assist *= 0.5
    if (sprint) assist *= 0.68
    if (absSpeed < 1.2) assist *= 1.15
    if (this.gustStrength > 0.25) assist *= 0.8
    if (this.windEnv > 0.65) assist *= 0.9
    let rollAcc = assist * (bankTarget - this.roll) - PHYSICS.balanceDamp * (0.8 + 0.2 * (assist / PHYSICS.autoBalance)) * this.rollVel
    if (keys.has('KeyQ')) this.rollVel += 2.8 * dt
    if (keys.has('KeyE')) this.rollVel -= 2.8 * dt
    if (this.grounded) {
      const effort = (fwd || back ? 1 : 0.25) * (sprint ? 2.2 : 1.15)
      this.rollVel += Math.sin(this.travel * 1.55 + this.time * 2.3) * (0.32 + 0.75 * Math.min(1, absSpeed / PHYSICS.baseMaxSpeed)) * effort * dt * 2.0
    }
    const windRight = this.windX * this.tmpRight.x + this.windZ * this.tmpRight.z
    this.rollVel += windRight * (0.55 + 0.95 * this.windEnv) * (0.55 + 0.5 * Math.min(1, absSpeed / 6)) * dt
    this.rollVel += rollAcc * dt
    this.rollVel = clamp(this.rollVel, -5.2, 5.2)
    this.roll += this.rollVel * dt

    const pitchTarget = this.grounded
      ? (fwd ? 0.1 + (sprint ? 0.13 : 0) : back ? -0.07 : 0.02) + Math.min(1, absSpeed / PHYSICS.baseMaxSpeed) * 0.1 + (this.charging ? this.charge * 0.18 : 0)
      : clamp(this.along / 14, -0.22, 0.22) + 0.04
    this.leanPitch += (pitchTarget - this.leanPitch) * Math.min(1, dt * 5.2)

    if (Math.abs(this.roll) > PHYSICS.criticalLean) {
      this.startWipeout('balance')
      return
    }

    const vx = this.tmpDir.x * this.along + this.tmpRight.x * this.lateral
    const vz = this.tmpDir.z * this.along + this.tmpRight.z * this.lateral
    const horizSpeed = Math.hypot(vx, vz)
    const stepX = vx * dt
    const stepZ = vz * dt
    this.speed = horizSpeed

    if (horizSpeed > 0.02) {
      const mdx = stepX / (horizSpeed * dt)
      const mdz = stepZ / (horizSpeed * dt)
      if (this.wallBlocked(mdx, mdz, horizSpeed * dt + 0.42)) {
        this.rollVel += (mdx * this.tmpRight.x + mdz * this.tmpRight.z) * 0.8
        if (horizSpeed > 1.0) this.emit({ type: 'bump', speed: horizSpeed })
        if (horizSpeed > 5.5) {
          this.startWipeout('wall')
          return
        }
        this.along *= 0.18
        this.lateral *= 0.2
      } else if (this.grounded) {
        const nx = this.position.x + stepX
        const nz = this.position.z + stepZ
        const g = this.groundProbe(nx, nz, this.position.y + 1.0, 2.5)
        if (g.hit && g.normalY > 0.5) {
          if (g.y <= this.position.y + 0.46 && g.y >= this.position.y - 0.54) {
            this.position.x = nx
            this.position.z = nz
            this.position.y = g.y
            this.groundY = g.y
            this.vy = 0
          } else if (g.y > this.position.y + 0.46) {
            this.along *= 0.25
            this.lateral *= 0.2
          } else {
            this.position.x = nx
            this.position.z = nz
            this.grounded = false
            this.coyote = PHYSICS.coyoteTime
            this.airTime = 0
            this.vy = 0
            this.leanPitch += 0.03
          }
        } else {
          this.position.x = nx
          this.position.z = nz
          this.grounded = false
          this.coyote = PHYSICS.coyoteTime
          this.airTime = 0
          this.vy = 0
        }
      } else {
        this.position.x += stepX
        this.position.z += stepZ
      }
    }

    if (!this.grounded) {
      const prevY = this.position.y
      this.vy -= PHYSICS.gravity * dt
      this.airTime += dt
      this.position.y += this.vy * dt
      const g = this.groundProbe(this.position.x, this.position.z, this.position.y + 1.0, 2.05)
      if (this.vy <= 0 && g.hit && g.normalY > 0.55 && prevY >= g.y - 0.08 && this.position.y <= g.y + 0.08) {
        const impact = -this.vy
        this.position.y = g.y
        this.groundY = g.y
        this.vy = 0
        this.grounded = true
        this.landedThisStep = true
        this.landingImpact = impact
        this.landedOnSummit = g.y > 190 && Math.hypot(this.position.x - this.level.summitTarget.x, this.position.z - this.level.summitTarget.z) < 3.0
      }
    }

    this.travel += this.along * dt
    this.wheelSpeed = this.grounded ? this.along : this.along * 0.8 + (this.vy < 0 ? clamp(-this.vy * 0.12, 0, 3.2) : 0)

    const totalSpeed = Math.hypot(vx, vz, this.vy)
    if (totalSpeed > this.peakSpeed) this.peakSpeed = totalSpeed
    if (this.position.y > this.maxAltitude) this.maxAltitude = this.position.y

    if (this.position.y < this.killY) {
      this.performRespawn(true)
      return
    }

    // Vertigo rises near platform edges, widening the camera's downward tilt.
    let edgeTarget = 0
    if (this.grounded) {
      const fx = this.groundProbe(this.position.x + this.tmpDir.x * 2.25, this.position.z + this.tmpDir.z * 2.25, this.position.y + 0.65, 1.45)
      const rx = this.groundProbe(this.position.x + this.tmpRight.x * 2.1, this.position.z + this.tmpRight.z * 2.1, this.position.y + 0.65, 1.45)
      const lx = this.groundProbe(this.position.x - this.tmpRight.x * 2.1, this.position.z - this.tmpRight.z * 2.1, this.position.y + 0.65, 1.45)
      const off = (p: GroundHit) => !p.hit || Math.abs(p.y - this.position.y) > 0.7
      if (off(fx) || off(rx) || off(lx)) edgeTarget = 1
    } else {
      edgeTarget = 0.65
    }
    this.edgeVertigo += (edgeTarget - this.edgeVertigo) * Math.min(1, dt * 3.0)
  }

  /* ------------------------------------------------------------------ */
  /* Comedic wipeout tumble                                              */
  /* ------------------------------------------------------------------ */
  private startWipeout(reason: string): void {
    if (this.wipeout) return
    this.wipeout = true
    this.wipeoutTime = 0
    this.wipeSettle = 0
    const side = Math.abs(this.roll) > 0.02 ? Math.sign(this.roll) : Math.sin(this.travel * 0.7) >= 0 ? 1 : -1
    this.wipeRoll = this.roll
    this.wipePitch = this.leanPitch
    this.wipeRollVel = side * (4.8 + Math.abs(this.rollVel) * 0.8)
    this.wipePitchVel = reason === 'wall' ? 6.4 : 3.2 + Math.abs(this.along) * 0.26
    const dir = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw))
    const right = new THREE.Vector3(-Math.cos(this.yaw), 0, Math.sin(this.yaw))
    this.wipeVel.set(
      dir.x * this.along * 0.55 - right.x * side * 3.3 + this.windX * 0.3,
      3.4 + (reason === 'wall' ? 0.4 : 0),
      dir.z * this.along * 0.55 - right.z * side * 3.3 + this.windZ * 0.3,
    )
    if (reason === 'wall') {
      this.wipeVel.x -= dir.x * 2.2
      this.wipeVel.z -= dir.z * 2.2
    }
    this.grounded = false
    this.vy = 0
    this.coyote = 0
    this.charging = false
    this.charge = 0
    this.jumpBuffer = 0
    this.emit({ type: 'wipeout', reason })
  }

  private updateWipeout(dt: number): void {
    this.wipeoutTime += dt
    this.airTime += dt
    const hv = Math.hypot(this.wipeVel.x, this.wipeVel.z)
    if (hv > 0.02) {
      const mdx = this.wipeVel.x / hv
      const mdz = this.wipeVel.z / hv
      if (this.wallBlocked(mdx, mdz, hv * dt + 0.44)) {
        this.wipeVel.x *= -0.35
        this.wipeVel.z *= -0.35
        this.wipeRollVel *= -0.6
        this.wipePitchVel *= 0.55
        this.emit({ type: 'bounce', impact: hv * 0.5 })
      } else {
        this.position.x += this.wipeVel.x * dt
        this.position.z += this.wipeVel.z * dt
      }
    }
    const prevY = this.position.y
    this.vy -= PHYSICS.gravity * dt
    this.position.y += this.vy * dt
    let groundedNow = false
    if (this.vy <= 0) {
      const g = this.groundProbe(this.position.x, this.position.z, this.position.y + 1.0, 2.06)
      if (g.hit && g.normalY > 0.5 && prevY >= g.y - 0.08 && this.position.y <= g.y + 0.08) {
        const impact = -this.vy
        this.position.y = g.y
        this.groundY = g.y
        this.wipeVel.x *= 0.72
        this.wipeVel.z *= 0.72
        this.wipeRollVel *= 0.68
        this.wipePitchVel *= 0.68
        if (impact > 1.0) this.emit({ type: 'bounce', impact })
        if (impact > 2.0) {
          this.vy = impact * PHYSICS.wipeoutBounce
        } else {
          this.vy = 0
          groundedNow = true
        }
      }
    }
    this.grounded = groundedNow
    if (groundedNow) {
      const damp = Math.exp(-2.4 * dt)
      this.wipeVel.x *= damp
      this.wipeVel.z *= damp
    }
    this.wipeRoll += this.wipeRollVel * dt
    this.wipePitch += this.wipePitchVel * dt
    this.roll = this.wipeRoll
    this.leanPitch = this.wipePitch
    this.wheelSpeed = this.wipeRollVel * 0.5 + (this.vy < 0 ? Math.min(4, -this.vy * 0.16) : 0)
    this.speed = Math.hypot(this.wipeVel.x, this.wipeVel.z, this.vy)
    if (this.speed > this.peakSpeed) this.peakSpeed = this.speed
    if (this.position.y > this.maxAltitude) this.maxAltitude = this.position.y
    this.edgeVertigo += (0.55 - this.edgeVertigo) * Math.min(1, dt * 3)

    if (this.position.y < this.killY || (groundedNow && this.position.y < 0.0)) {
      this.performRespawn(true)
      return
    }
    if (groundedNow && Math.abs(hv) < 1.6) this.wipeSettle += dt
    else this.wipeSettle = Math.max(0, this.wipeSettle - dt * 0.5)
    if (this.grounded && (this.wipeSettle > 0.45 || this.wipeoutTime > 3.8)) {
      this.recover()
    }
  }

  /* ------------------------------------------------------------------ */
  /* Rapier sync, props, checkpoints and summit                          */
  /* ------------------------------------------------------------------ */
  private updateKinematic(): void {
    this.playerBody.setNextKinematicTranslation({ x: this.position.x, y: this.position.y + 0.55, z: this.position.z })
  }

  private stepWorldAndProps(dt: number): void {
    this.world.step(this.eventQueue)
    this.eventQueue.drainCollisionEvents(() => {})
    this.eventQueue.drainContactForceEvents(() => {})

    const rightX = -Math.cos(this.yaw)
    const rightZ = Math.sin(this.yaw)
    let pvx = 0
    let pvz = 0
    if (this.wipeout) {
      pvx = this.wipeVel.x
      pvz = this.wipeVel.z
    } else {
      pvx = Math.sin(this.yaw) * this.along + rightX * this.lateral
      pvz = Math.cos(this.yaw) * this.along + rightZ * this.lateral
    }
    const pSpeed = Math.hypot(pvx, pvz)
    const px = this.position.x
    const py = this.position.y + 0.68
    const pz = this.position.z

    for (const prop of this.props) {
      if (!prop.active) continue
      if (prop.cooldown > 0) prop.cooldown -= dt
      if (prop.pushCooldown > 0) prop.pushCooldown -= dt
      const t = prop.body.translation()
      const r = prop.body.rotation()
      prop.visual.mesh.position.set(t.x, t.y, t.z)
      prop.visual.mesh.quaternion.set(r.x, r.y, r.z, r.w)

      const dx = t.x - px
      const dz = t.z - pz
      const dy = t.y - py
      const hd = Math.hypot(dx, dz)
      if (prop.pushCooldown <= 0 && hd < prop.radius + 0.64 && Math.abs(dy) < prop.halfHeight + 0.95 && pSpeed > 0.65) {
        const toward = (dx * pvx + dz * pvz) / Math.max(0.001, pSpeed)
        let nx: number
        let nz: number
        if (toward > 0.08) {
          nx = pvx / pSpeed
          nz = pvz / pSpeed
        } else {
          const inv = 1 / Math.max(0.001, hd)
          nx = dx * inv
          nz = dz * inv
        }
        const massFactor = prop.kind === 'crate' ? 0.9 : prop.kind === 'cone' ? 0.5 : prop.kind === 'trash-can' ? 1.15 : 1.0
        const impulse = (1.35 + pSpeed * 1.15) * massFactor
        prop.body.wakeUp()
        prop.body.applyImpulse({ x: nx * impulse, y: 0.34 + impulse * 0.26, z: nz * impulse }, true)
        prop.body.applyTorqueImpulse(
          { x: (this.gustRng() - 0.5) * impulse * 0.55, y: (this.gustRng() - 0.5) * impulse * 0.2, z: (this.gustRng() - 0.5) * impulse * 0.55 },
          true,
        )
        prop.pushCooldown = 0.26
        if (prop.cooldown <= 0) {
          this.emit({ type: 'propHit', kind: prop.kind, speed: pSpeed })
          prop.cooldown = 0.38
        }
        if (!this.wipeout) {
          this.along *= prop.kind === 'crate' ? 0.88 : 0.95
          this.rollVel += (this.gustRng() - 0.5) * 0.35
        }
      }

      if (!prop.counted && t.y < prop.startY - 3.2) {
        prop.counted = true
        this.emit({ type: 'propCrash', kind: prop.kind })
      }
      if (t.y < -42 || t.y < prop.startY - 280) {
        prop.active = false
        prop.body.setEnabled(false)
        prop.visual.mesh.visible = false
      }
    }
  }

  private processCheckpointsAndSummit(): void {
    if (!this.grounded || this.wipeout) return
    for (let lvl = 1; lvl <= 3; lvl++) {
      if (this.checkpointReached[lvl]) continue
      const cp = this.spawnByLevel.get(lvl)
      if (cp && this.position.y >= cp.position.y - 0.3) {
        this.checkpointReached[lvl] = true
        this.emit({ type: 'checkpoint', level: lvl })
      }
    }
    if (!this.summitReached && this.position.y > 190) {
      const dx = this.position.x - this.level.summitTarget.x
      const dz = this.position.z - this.level.summitTarget.z
      if (Math.hypot(dx, dz) < 2.5) {
        this.summitReached = true
        this.emit({ type: 'summit' })
      }
    }
  }

  /** QA-only teleport. Exposed through window.__debugTeleport with ?debug=1. */
  debugTeleport(spawn: SpawnPoint, levelForCheckpoints: number): void {
    this.teleportTo(spawn)
    const upto = Math.min(3, Math.max(0, levelForCheckpoints))
    for (let i = 0; i <= upto; i++) this.checkpointReached[i] = true
    this.summitReached = false
    this.airTime = 0
    this.edgeVertigo = 0
    this.gustActive = false
    this.gustStrength = 0
    this.respawnedThisStep = true
    this.landedThisStep = false
    this.rPrevHeld = false
    this.rHold = 0
    this.rResetFired = false
  }
}
