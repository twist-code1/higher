import * as THREE from 'three'
import {
  BIOME_BOUNDS,
  BIOME_NAMES,
  JUMP_METRICS,
  biomeIndexForAltitude,
  sampleBiome,
  type BiomeState,
  type QualityPreset,
} from './config'
import {
  createACUnit,
  createAwning,
  createCrane,
  createDumpster,
  createFlowerBox,
  createIBeam,
  createLantern,
  createManhole,
  createMonolith,
  createNeonSign,
  createOilDrum,
  createRailing,
  createScaffoldFrame,
  createShippingContainer,
  createStreetLamp,
  createSummitSet,
  createTrashCanLoose,
  createTrafficCone,
  createCrate,
  createWaterTower,
  createWindTurbine,
  boxMesh,
  tileCylinderUV,
  tubeBetween,
  type MaterialBank,
} from './props'
import {
  CloudSea,
  MoteSystem,
  RippleSystem,
  StreakSystem,
  SteamSystem,
  createCable,
  createGodRayMaterial,
  createSkyDome,
  type GodRayMaterial,
  type SkyDome,
} from './shaders'

export type PlatformKind =
  | 'plaza'
  | 'concrete'
  | 'balcony'
  | 'garage'
  | 'container'
  | 'scaffold'
  | 'pipe'
  | 'crane-beam'
  | 'tin-roof'
  | 'bridge-plank'
  | 'narrow-beam'
  | 'grate'
  | 'marble'
  | 'summit'

export interface PlatformSpec {
  index: number
  topCenter: THREE.Vector3
  width: number
  depth: number
  thickness: number
  yaw: number
  slope: number
  kind: PlatformKind
  biome: number
  quaternion: THREE.Quaternion
  colliderCenter: THREE.Vector3
  shape: 'box' | 'cylinder'
  cylinderRadius: number
  cylinderHalfLength: number
  sway: number
}

export type LooseKind = 'oil-drum' | 'trash-can' | 'cone' | 'crate'

export interface LoosePropVisual {
  mesh: THREE.Object3D
  kind: LooseKind
  radius: number
  halfHeight: number
  startY: number
  startPosition: THREE.Vector3
}

export interface SpawnPoint {
  level: number
  position: THREE.Vector3
  yaw: number
  name: string
  platformIndex: number
}

interface LightFixture {
  position: THREE.Vector3
  color: THREE.Color
  intensity: number
  distance: number
  kind: 'sodium' | 'beacon' | 'neon' | 'lantern' | 'summit'
  phase: number
  level: number
}

export interface ValidationReport {
  platforms: number
  worstGap: number
  worstRise: number
  worstGapPair: [number, number]
  worstRisePair: [number, number]
  maxGapAllowed: number
  maxRiseAllowed: number
  maxHopHeight: number
  maxHorizontalReach: number
}

export interface UpdateContext {
  time: number
  dt: number
  biome: BiomeState
  playerPos: THREE.Vector3
  cameraPos: THREE.Vector3
  camera: THREE.PerspectiveCamera
  windX: number
  windZ: number
  pixelRatio: number
  altitude: number
}

const TOWER_X = 0
const TOWER_Z = -18
const X_AXIS = new THREE.Vector3(1, 0, 0)
const Y_AXIS = new THREE.Vector3(0, 1, 0)
const DT_ANGLE = 0.385
const THETA0 = 0.55
const SPIRAL_COUNT = 107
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

function meshAt(geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat)
  m.position.set(x, y, z)
  m.castShadow = true
  m.receiveShadow = true
  return m
}

function towerRadiusAt(y: number): number {
  if (y <= 36) return THREE.MathUtils.lerp(6.45, 6.05, Math.max(0, y) / 36)
  if (y <= 90) return THREE.MathUtils.lerp(6.05, 5.65, (y - 36) / 54)
  if (y <= 145) return THREE.MathUtils.lerp(5.65, 5.15, (y - 90) / 55)
  if (y <= 210) return THREE.MathUtils.lerp(5.15, 4.55, (y - 145) / 65)
  return THREE.MathUtils.lerp(4.55, 2.6, Math.min(1, (y - 210) / 12))
}

export class Level {
  platforms: PlatformSpec[] = []
  platformGroups: THREE.Group[] = []
  props: LoosePropVisual[] = []
  checkpoints: SpawnPoint[] = []
  startSpawn!: SpawnPoint
  checkpointPlatforms: number[] = []
  validation!: ValidationReport
  summitTarget = new THREE.Vector3()
  fixtures: LightFixture[] = []
  lightPool: THREE.PointLight[] = []
  lanterns: { material: THREE.MeshBasicMaterial; level: number; anchor: THREE.Object3D }[] = []
  cables: { material: THREE.ShaderMaterial }[] = []
  godRays: GodRayMaterial[] = []
  neonSigns: { material: THREE.MeshBasicMaterial; base: number; phase: number }[] = []
  turbines: { rotor: THREE.Object3D; speed: number }[] = []
  swayBodies: { group: THREE.Object3D; base: THREE.Vector3; phase: number }[] = []
  ripplePoints: { x: number; y: number; z: number; size: number; phase: number }[] = []
  steamOrigins: { x: number; y: number; z: number }[] = []
  checkpointsMode = false
  activeCheckpointLevel = 0
  rainEnabled = true

  sky!: SkyDome
  clouds!: CloudSea
  rain!: StreakSystem
  windStreaks!: StreakSystem
  ripples!: RippleSystem
  steam!: SteamSystem
  motes!: MoteSystem

  private scene: THREE.Scene
  private mats: MaterialBank
  private preset: QualityPreset
  private root = new THREE.Group()
  private warmConcrete: THREE.MeshStandardMaterial
  private rng = mulberry32(20261229)

  constructor(scene: THREE.Scene, mats: MaterialBank, preset: QualityPreset) {
    this.scene = scene
    this.mats = mats
    this.preset = preset
    this.warmConcrete = mats.concrete.clone()
    this.warmConcrete.color.set(0xffe2c2)
    this.warmConcrete.envMapIntensity = 1.15
    this.root.name = 'Level'
    scene.add(this.root)

    this.generatePlatforms()
    this.buildCourtyardDressing()
    this.buildTower()
    this.buildSetPieces()
    this.buildScenery()
    this.setupLights()
    this.setupEffects()
  }

  /* ------------------------------------------------------------------ */
  /* Platforms and exact jump validation                                 */
  /* ------------------------------------------------------------------ */
  private addPlatform(o: {
    x: number
    z: number
    topY: number
    width: number
    depth: number
    thickness: number
    yaw: number
    kind: PlatformKind
    slope?: number
    sway?: number
  }): PlatformSpec {
    const index = this.platforms.length
    const slope = o.slope ?? 0
    const topCenter = new THREE.Vector3(o.x, o.topY, o.z)
    const qYaw = new THREE.Quaternion().setFromAxisAngle(Y_AXIS, o.yaw)
    let quaternion: THREE.Quaternion
    let colliderCenter = topCenter.clone()
    let shape: 'box' | 'cylinder' = 'box'
    let cylinderRadius = 0
    let cylinderHalfLength = 0
    if (o.kind === 'pipe') {
      cylinderRadius = o.width / 2
      cylinderHalfLength = o.depth / 2
      shape = 'cylinder'
      quaternion = qYaw.clone().multiply(new THREE.Quaternion().setFromAxisAngle(X_AXIS, Math.PI / 2))
      colliderCenter = topCenter.clone().add(new THREE.Vector3(0, -cylinderRadius, 0))
    } else {
      const qTilt = slope !== 0 ? new THREE.Quaternion().setFromAxisAngle(X_AXIS, -slope) : new THREE.Quaternion()
      quaternion = qYaw.clone().multiply(qTilt)
      colliderCenter = topCenter.clone().add(new THREE.Vector3(0, -o.thickness / 2, 0).applyQuaternion(quaternion))
    }
    const spec: PlatformSpec = {
      index,
      topCenter,
      width: o.width,
      depth: o.depth,
      thickness: o.thickness,
      yaw: o.yaw,
      slope,
      kind: o.kind,
      biome: biomeIndexForAltitude(o.topY),
      quaternion,
      colliderCenter,
      shape,
      cylinderRadius,
      cylinderHalfLength,
      sway: o.sway ?? 0,
    }
    this.platforms.push(spec)
    const group = this.buildPlatformVisual(spec)
    this.root.add(group)
    this.platformGroups.push(group)
    this.collectWetPoints(spec)
    return spec
  }

  private localToWorld(spec: PlatformSpec, lx: number, ly: number, lz: number): THREE.Vector3 {
    return new THREE.Vector3(lx, ly, lz).applyAxisAngle(Y_AXIS, spec.yaw).add(spec.topCenter)
  }

  private collectWetPoints(spec: PlatformSpec): void {
    const wetKinds: PlatformKind[] = ['plaza', 'concrete', 'balcony', 'garage', 'container', 'scaffold', 'grate', 'marble', 'narrow-beam']
    if (!wetKinds.includes(spec.kind) || spec.slope !== 0) return
    const count = spec.kind === 'plaza' ? 7 : spec.kind === 'narrow-beam' ? 1 : 2
    for (let i = 0; i < count; i++) {
      const lx = (this.rng() - 0.5) * (spec.width - 0.9)
      const lz = (this.rng() - 0.5) * (spec.depth - 0.9)
      const p = this.localToWorld(spec, lx, 0.022, lz)
      this.ripplePoints.push({ x: p.x, y: p.y, z: p.z, size: 0.55 + this.rng() * 0.85, phase: this.rng() })
    }
  }

  private generatePlatforms(): void {
    // Courtyard approach: plaza, garage roof, balcony, two concrete slabs.
    this.addPlatform({ x: 0, z: 16, topY: 0, width: 9.5, depth: 9.0, thickness: 1.0, yaw: 0, kind: 'plaza' })
    this.addPlatform({ x: -1.0, z: 8.8, topY: 1.78, width: 5.2, depth: 4.4, thickness: 0.34, yaw: 0.08, kind: 'garage' })
    this.addPlatform({ x: 0.6, z: 4.6, topY: 3.56, width: 4.6, depth: 3.8, thickness: 0.34, yaw: -0.12, kind: 'balcony' })
    this.addPlatform({ x: 3.0, z: 1.2, topY: 5.34, width: 4.2, depth: 3.6, thickness: 0.34, yaw: -0.45, kind: 'concrete' })
    this.addPlatform({ x: 5.4, z: -2.6, topY: 7.12, width: 4.0, depth: 3.6, thickness: 0.34, yaw: -0.85, kind: 'concrete' })

    let theta = THETA0
    let radius = 11.4
    let prevY = 7.12
    for (let i = 0; i < SPIRAL_COUNT; i++) {
      theta = THETA0 + i * DT_ANGLE + 0.05 * Math.sin(i * 0.9)
      radius = THREE.MathUtils.clamp(11.35 + 1.05 * Math.sin(i * 0.51 + 0.3) + 0.45 * Math.sin(i * 1.27 + 1.1), 10.0, 12.6)
      const altGuess = prevY + 1.86
      const biome = biomeIndexForAltitude(altGuess)
      let kind: PlatformKind = 'concrete'
      let rise = 1.86 + 0.022 * Math.sin(i * 1.7)
      let w = 3.85 + 0.24 * Math.sin(i * 0.9 + 0.4)
      let d = 3.55 + 0.22 * Math.sin(i * 1.31 + 1.0)
      let t = 0.32
      let slope: number | undefined
      let sway = 0

      if (i === 20) {
        kind = 'pipe'
        rise = 1.42
        w = 3.0
        d = 4.6
        t = 3.0
      } else if (i === 21) {
        kind = 'concrete'
        rise = 1.52
        w = 4.1
        d = 3.9
      } else if (i === 29) {
        kind = 'crane-beam'
        rise = 1.78
        w = 1.65
        d = 5.6
        t = 0.34
        sway = 0.045
      } else if (i >= 34 && i <= 39) {
        kind = 'tin-roof'
        rise = 1.62
        w = 3.85
        d = 4.05
        t = 0.22
        slope = 0.13
      } else if (i >= 59 && i <= 62) {
        kind = 'bridge-plank'
        rise = 1.82
        w = 2.15
        d = 2.7
        t = 0.16
      } else if (biome === 2 && i % 9 === 7) {
        kind = 'narrow-beam'
        rise = 1.78
        w = 1.5
        d = 5.4
        t = 0.32
      } else if (biome === 0) {
        if (i % 7 === 3) {
          kind = 'balcony'
          w = 4.35
          d = 3.75
        } else if (i % 7 === 5) {
          kind = 'garage'
          w = 4.25
          d = 3.85
        } else {
          kind = 'concrete'
        }
      } else if (biome === 1) {
        if (i % 5 === 0) {
          kind = 'container'
          w = 4.25
          d = 4.35
        } else if (i % 5 === 2) {
          kind = 'scaffold'
          w = 3.85
          d = 3.6
          t = 0.18
        } else {
          kind = 'concrete'
        }
      } else if (biome === 2) {
        if (i % 6 === 0) {
          kind = 'grate'
          w = 3.9
          d = 3.5
          t = 0.22
        } else {
          kind = 'concrete'
        }
      } else {
        if (i % 5 === 2) {
          kind = 'grate'
          w = 3.85
          d = 3.5
          t = 0.22
        } else {
          kind = 'marble'
          w = 3.75
          d = 3.55
        }
      }

      const x = TOWER_X + Math.sin(theta) * radius
      const z = TOWER_Z + Math.cos(theta) * radius
      const yaw = theta + Math.PI / 2
      const topY = prevY + rise
      this.addPlatform({ x, z, topY, width: w, depth: d, thickness: t, yaw, kind, slope, sway })
      prevY = topY
    }

    // The absurd payoff deck crowning the spire.
    const thetaSum = THETA0 + SPIRAL_COUNT * DT_ANGLE + 0.05 * Math.sin(SPIRAL_COUNT * 0.9)
    const summitY = prevY + 1.72
    const summit = this.addPlatform({
      x: TOWER_X + Math.sin(thetaSum) * 12.3,
      z: TOWER_Z + Math.cos(thetaSum) * 12.3,
      topY: summitY,
      width: 12.0,
      depth: 10.5,
      thickness: 0.8,
      yaw: thetaSum + Math.PI / 2,
      kind: 'summit',
    })
    this.summitTarget.copy(this.localToWorld(summit, 1.95, 0, 0.2))

    const biomes: PlatformKind[] = ['concrete', 'balcony', 'garage', 'container', 'scaffold', 'grate', 'marble', 'narrow-beam']
    this.startSpawn = {
      level: 0,
      position: new THREE.Vector3(0, 0.03, 15.1),
      yaw: Math.PI,
      name: 'Rainy Courtyard',
      platformIndex: 0,
    }
    this.checkpoints = [this.startSpawn]
    for (let lvl = 1; lvl <= 3; lvl++) {
      const threshold = BIOME_BOUNDS[lvl]
      let found = -1
      for (let i = 5; i < this.platforms.length - 1; i++) {
        const s = this.platforms[i]
        if (s.topCenter.y >= threshold && biomes.includes(s.kind) && s.kind !== 'narrow-beam' && s.kind !== 'container' && s.kind !== 'scaffold') {
          found = i
          break
        }
      }
      if (found < 0) found = 5
      this.checkpointPlatforms[lvl] = found
      const s = this.platforms[found]
      const spawnPos = this.localToWorld(s, 0, 0.04, -s.depth * 0.2)
      this.checkpoints.push({
        level: lvl,
        position: spawnPos,
        yaw: s.yaw,
        name: BIOME_NAMES[lvl],
        platformIndex: found,
      })
      const lantern = createLantern(this.mats)
      lantern.position.set(s.width / 2 - 0.52, 0, -s.depth / 2 + 0.48)
      this.platformGroups[found].add(lantern)
      this.lanterns.push({
        material: lantern.userData.glowMaterial as THREE.MeshBasicMaterial,
        level: lvl,
        anchor: lantern.userData.lampHead as THREE.Object3D,
      })
    }

    this.scatterLooseProps()
    this.validation = this.validateReach()
    console.info(
      `[HIGHER] Level verified: ${this.validation.platforms} platforms, worst gap ${this.validation.worstGap.toFixed(2)}m ` +
        `(limit ${this.validation.maxGapAllowed.toFixed(2)}m), worst rise ${this.validation.worstRise.toFixed(2)}m ` +
        `(limit ${this.validation.maxRiseAllowed.toFixed(2)}m), summit at ${summitY.toFixed(1)}m.`,
    )
  }

  private validateReach(): ValidationReport {
    const maxGapAllowed = JUMP_METRICS.safeHorizontalGap
    const maxRiseAllowed = JUMP_METRICS.safeHopHeight
    let worstGap = -Infinity
    let worstRise = -Infinity
    let worstGapPair: [number, number] = [0, 1]
    let worstRisePair: [number, number] = [0, 1]
    const problems: string[] = []
    for (let i = 0; i < this.platforms.length - 1; i++) {
      const a = this.platforms[i]
      const b = this.platforms[i + 1]
      const dx = b.topCenter.x - a.topCenter.x
      const dz = b.topCenter.z - a.topCenter.z
      const dist = Math.hypot(dx, dz)
      const nx = dist > 0.0001 ? dx / dist : 0
      const nz = dist > 0.0001 ? dz / dist : 1
      const support = (s: PlatformSpec) => {
        const ax = Math.cos(s.yaw)
        const az = -Math.sin(s.yaw)
        const bx = Math.sin(s.yaw)
        const bz = Math.cos(s.yaw)
        return Math.abs(nx * ax + nz * az) * (s.width / 2) + Math.abs(nx * bx + nz * bz) * (s.depth / 2)
      }
      const gap = dist - support(a) - support(b)
      // Ramp roofs take off high and land low; pipes curve away from the centre.
      const edgeDelta = (s: PlatformSpec) => (s.kind === 'tin-roof' ? Math.tan(s.slope) * s.depth * 0.5 : 0)
      const pipePenalty = (s: PlatformSpec) => (s.kind === 'pipe' ? 0.22 : 0)
      const rise = b.topCenter.y - a.topCenter.y - edgeDelta(a) - edgeDelta(b) + pipePenalty(a) + pipePenalty(b)
      if (gap > worstGap) {
        worstGap = gap
        worstGapPair = [a.index, b.index]
      }
      if (rise > worstRise) {
        worstRise = rise
        worstRisePair = [a.index, b.index]
      }
      if (gap > maxGapAllowed) problems.push(`gap ${a.index}->${b.index} = ${gap.toFixed(2)}m`)
      if (rise > maxRiseAllowed) problems.push(`rise ${a.index}->${b.index} = ${rise.toFixed(2)}m`)
    }
    if (problems.length > 0) {
      throw new Error(`HIGHER level failed 75% jump-reach validation:\n${problems.join('\n')}`)
    }
    return {
      platforms: this.platforms.length,
      worstGap,
      worstRise,
      worstGapPair,
      worstRisePair,
      maxGapAllowed,
      maxRiseAllowed,
      maxHopHeight: JUMP_METRICS.maxHopHeight,
      maxHorizontalReach: JUMP_METRICS.maxHorizontalReach,
    }
  }

  private spawnLoose(kind: LooseKind, x: number, y: number, z: number, yaw: number): void {
    let mesh: THREE.Group
    let radius = 0.4
    let halfHeight = 0.4
    if (kind === 'oil-drum') {
      const variant = Math.floor(this.rng() * 3)
      mesh = createOilDrum(this.mats, variant)
      radius = 0.39
      halfHeight = 0.475
    } else if (kind === 'trash-can') {
      mesh = createTrashCanLoose(this.mats)
      radius = 0.37
      halfHeight = 0.42
    } else if (kind === 'cone') {
      mesh = createTrafficCone(this.mats)
      radius = 0.26
      halfHeight = 0.37
    } else {
      mesh = createCrate(this.mats)
      radius = 0.5
      halfHeight = 0.38
    }
    mesh.position.set(x, y + halfHeight + 0.035, z)
    mesh.rotation.y = yaw
    this.root.add(mesh)
    this.props.push({
      mesh,
      kind,
      radius,
      halfHeight,
      startY: mesh.position.y,
      startPosition: mesh.position.clone(),
    })
  }

  private scatterLooseProps(): void {
    // Start plaza clutter the player rides past immediately.
    this.spawnLoose('cone', 2.9, 0, 13.1, 0.4)
    this.spawnLoose('oil-drum', -3.35, 0, 15.0, 0.8)
    // Courtyard ground clutter.
    this.spawnLoose('oil-drum', -5.7, GROUND_TOP, 10.3, 0.2)
    this.spawnLoose('oil-drum', -6.4, GROUND_TOP, 9.45, 0.7)
    this.spawnLoose('trash-can', -6.9, GROUND_TOP, 18.6, 0.1)
    this.spawnLoose('cone', 5.55, GROUND_TOP, 18.9, 0.5)
    this.spawnLoose('cone', 6.2, GROUND_TOP, 19.6, 1.1)
    this.spawnLoose('crate', 6.9, GROUND_TOP, 10.1, 0.3)
    for (let idx = 5; idx < this.platforms.length - 1; idx++) {
      const spec = this.platforms[idx]
      const allowed: PlatformKind[] = ['concrete', 'balcony', 'garage', 'marble', 'grate', 'container']
      if (!allowed.includes(spec.kind) || spec.width < 3.3 || spec.depth < 3.3) continue
      const roll = (idx * 37 + 11) % 100
      let kind: LooseKind | null = null
      if (roll < 14) kind = 'oil-drum'
      else if (roll < 24) kind = 'trash-can'
      else if (roll < 33) kind = 'cone'
      else if (roll < 40) kind = 'crate'
      if (!kind) continue
      const lx = (this.rng() - 0.5) * spec.width * 0.42 + spec.width * 0.14
      const lz = (this.rng() - 0.5) * spec.depth * 0.38 - spec.depth * 0.04
      const pos = this.localToWorld(spec, lx, 0, lz)
      this.spawnLoose(kind, pos.x, spec.topCenter.y, pos.z, spec.yaw + this.rng() * Math.PI * 2)
    }
  }

  /* ------------------------------------------------------------------ */
  /* Multi-part platform visuals                                         */
  /* ------------------------------------------------------------------ */
  private slab(w: number, t: number, d: number, mat: THREE.Material, tile: number, slope = 0): THREE.Group {
    const pivot = new THREE.Group()
    pivot.rotation.x = -slope
    pivot.add(boxMesh(w, t, d, mat, 0, -t / 2, 0, tile))
    return pivot
  }

  private buildPlatformVisual(spec: PlatformSpec): THREE.Group {
    const g = new THREE.Group()
    g.position.copy(spec.topCenter)
    g.rotation.y = spec.yaw
    g.name = `Platform-${spec.index}-${spec.kind}`
    const mats = this.mats
    const { width: w, depth: d, thickness: t, kind, index } = spec
    const stuccoMat = index % 3 === 0 ? mats.stuccoTeal : index % 3 === 1 ? mats.stuccoOchre : mats.stuccoSlate
    const slabMat = kind === 'marble' ? this.warmConcrete : mats.concrete

    if (kind === 'plaza') {
      g.add(this.slab(w, 1.0, d, mats.concrete, 2.9))
      g.add(boxMesh(w + 0.22, 0.2, d + 0.22, mats.concreteDark, 0, -0.72, 0, 2.5))
      for (const z of [-d / 2 - 0.02, d / 2 + 0.02]) g.add(boxMesh(w + 0.16, 0.14, 0.1, mats.concreteTrim, 0, -0.25, z, 0))
      for (const x of [-w / 2 - 0.02, w / 2 + 0.02]) g.add(boxMesh(0.1, 0.14, d + 0.16, mats.concreteTrim, x, -0.25, 0, 0))
      return g
    }

    if (kind === 'concrete' || kind === 'marble') {
      g.add(this.slab(w, t, d, slabMat, 2.6))
      g.add(boxMesh(w * 0.52, 0.95, d * 0.52, mats.concreteDark, 0, -t - 0.475, 0, 2.2))
      g.add(boxMesh(w * 0.3, 0.5, d * 0.3, mats.concreteTrim, 0, -t - 1.2, 0, 2.0))
      if (kind === 'concrete') {
        g.add(boxMesh(w * 0.56, 0.11, 0.06, mats.hazard, 0, -t / 2, d / 2 + 0.022, 0.8, false, false))
        g.add(boxMesh(w * 0.2, 0.06, 0.08, mats.hazard, -w * 0.32, -0.015, -d / 2 + 0.03, 0.7, false, false))
      } else {
        for (const s of [-1, 1]) {
          g.add(boxMesh(w + 0.07, 0.09, 0.075, mats.gold, 0, -0.045, s * (d / 2 + 0.015), 0))
          g.add(boxMesh(0.075, 0.09, d + 0.07, mats.gold, s * (w / 2 + 0.015), -0.045, 0, 0))
        }
        g.add(boxMesh(w * 0.6, 0.14, d * 0.6, mats.goldDark, 0, -t - 0.07, 0, 0))
      }
      return g
    }

    if (kind === 'balcony') {
      g.add(this.slab(w, 0.14, d, mats.concrete, 2.2))
      g.add(boxMesh(w - 0.06, 0.58, d - 0.08, stuccoMat, 0, -0.43, 0, 2.3))
      g.add(boxMesh(w * 0.46, 0.85, d * 0.46, mats.concreteDark, 0, -1.14, 0, 2.1))
      const ac = createACUnit(mats)
      ac.position.set(-(w / 2 + 0.23), -0.34, -d * 0.12)
      ac.rotation.y = -Math.PI / 2
      g.add(ac)
      const flowers = createFlowerBox(mats)
      flowers.position.set(-(w / 2 - 0.16), 0.22, d * 0.13)
      flowers.rotation.y = -Math.PI / 2
      g.add(flowers)
      const outer = createRailing(mats, d - 0.16, 4, 0.82)
      outer.position.set(-w / 2 + 0.075, 0, 0)
      outer.rotation.y = Math.PI / 2
      g.add(outer)
      const front = createRailing(mats, w - 0.25, 3, 0.82)
      front.position.set(0, 0, d / 2 - 0.07)
      g.add(front)
      g.add(boxMesh(w - 0.4, 0.13, 0.05, mats.hazard, 0, -0.02, d / 2 + 0.02, 0.8, false, false))
      return g
    }

    if (kind === 'garage') {
      g.add(this.slab(w, 0.14, d, mats.concrete, 2.4))
      g.add(boxMesh(w - 0.12, 2.55, d - 0.12, stuccoMat, 0, -0.14 - 1.275, 0, 2.7))
      g.add(boxMesh(w * 0.64, 1.78, 0.09, mats.corrugated, 0, -1.26, d / 2 - 0.02, 1.2))
      g.add(boxMesh(w * 0.72, 0.12, 0.16, mats.concreteTrim, 0, -0.34, d / 2 - 0.02, 2.0))
      for (const s of [-1, 1]) g.add(boxMesh(0.11, 1.9, 0.13, mats.concreteTrim, s * w * 0.35, -1.26, d / 2 - 0.015, 2.0))
      const awningRoof = boxMesh(w * 0.82, 0.08, 0.72, mats.corrugated, 0, -0.29, d / 2 + 0.31, 1.2)
      awningRoof.rotation.x = 0.12
      g.add(awningRoof)
      g.add(boxMesh(0.2, 0.1, 0.1, mats.lampAmber, 0, -0.6, d / 2 - 0.03, 0, false, false))
      g.add(boxMesh(w * 0.5, 0.1, 0.06, mats.hazard, 0, -0.1, d / 2 + 0.04, 0.8, false, false))
      return g
    }

    if (kind === 'container') {
      const bodyMat = index % 2 === 0 ? mats.corrugatedTeal : mats.corrugated
      g.add(this.slab(w, 0.16, d, bodyMat, 1.5))
      const cw = Math.min(w - 1.35, 2.7)
      const ch = 2.45
      const cl = d - 0.25
      const box = createShippingContainer(mats, cw, cl, ch, bodyMat)
      box.position.y = -0.16 - ch
      g.add(box)
      for (const s of [-1, 1]) g.add(boxMesh(w * 0.84, 0.11, 0.065, mats.hazard, 0, -0.08, s * (d / 2 + 0.02), 0.8, false, false))
      g.add(boxMesh(0.24, 0.2, 0.24, mats.steelRust, w * 0.34, -0.1, -d * 0.33, 0))
      return g
    }

    if (kind === 'scaffold') {
      g.add(this.slab(w, 0.18, d, mats.wood, 1.55))
      for (const s of [-1, 1]) g.add(boxMesh(w * 0.86, 0.11, 0.065, mats.hazard, 0, -0.085, s * (d / 2 + 0.018), 0.8, false, false))
      const frame = createScaffoldFrame(mats, w, d, 2.8, 2.25)
      frame.position.y = -0.18
      g.add(frame)
      g.add(boxMesh(0.36, 0.14, 0.28, mats.steelRust, w * 0.22, 0.05, -d * 0.28, 0))
      return g
    }

    if (kind === 'pipe') {
      const r = w / 2
      const geo = tileCylinderUV(new THREE.CylinderGeometry(r, r, d, 24, 1, false), 4, 2)
      geo.rotateX(Math.PI / 2)
      const pipe = new THREE.Mesh(geo, mats.concrete)
      pipe.position.y = -r
      pipe.castShadow = true
      pipe.receiveShadow = true
      g.add(pipe)
      for (const s of [-1, 1]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(r + 0.045, 0.09, 8, 28), mats.concreteTrim)
        ring.position.set(0, -r, s * (d / 2 - 0.12))
        ring.castShadow = true
        ring.receiveShadow = true
        g.add(ring)
        const cap = new THREE.Mesh(new THREE.CircleGeometry(r * 0.8, 24), mats.ironBlack)
        cap.position.set(0, -r, s * (d / 2 + 0.014))
        cap.rotation.y = s > 0 ? 0 : Math.PI
        g.add(cap)
        for (const sx of [-1, 1]) g.add(boxMesh(0.42, 0.52, 0.62, mats.concreteDark, sx * r * 0.56, -r - 0.26 - 0.08, s * d * 0.28, 1.8))
      }
      for (const s of [-1, 1]) {
        const band = new THREE.Mesh(new THREE.TorusGeometry(r + 0.028, 0.028, 6, 28), mats.steelRust)
        band.position.set(0, -r, s * d * 0.22)
        g.add(band)
      }
      return g
    }

    if (kind === 'crane-beam' || kind === 'narrow-beam') {
      const beam = createIBeam(mats, d, t, w, true)
      beam.position.y = -t / 2
      g.add(beam)
      for (const s of [-1, 1]) g.add(meshAt(new THREE.TorusGeometry(0.12, 0.032, 6, 12), mats.steelDark, 0, -t / 2, s * d * 0.3))
      if (spec.sway > 0) {
        this.swayBodies.push({ group: g, base: spec.topCenter.clone(), phase: index * 0.73 })
      }
      return g
    }

    if (kind === 'tin-roof') {
      const pivot = new THREE.Group()
      pivot.rotation.x = -spec.slope
      pivot.add(boxMesh(w, t, d, mats.corrugatedTeal, 1.25, 0, -t / 2, 0))
      for (const x of [-w * 0.32, 0, w * 0.32]) pivot.add(boxMesh(0.085, 0.13, d + 0.16, mats.wood, x, -t - 0.065, 0, 1.8))
      const gutter = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, w + 0.1, 8), mats.steelDark)
      gutter.rotation.z = Math.PI / 2
      gutter.position.set(0, 0.03, -d / 2 - 0.06)
      gutter.castShadow = true
      pivot.add(gutter)
      const flashing = boxMesh(w + 0.06, 0.07, 0.22, mats.steelRust, 0, 0.02, d / 2 - 0.1, 0)
      pivot.add(flashing)
      const vent = boxMesh(0.45, 0.26, 0.45, mats.steelDark, w * 0.24, -t / 2 + 0.13, -d * 0.16, 0)
      pivot.add(vent)
      g.add(pivot)
      g.add(boxMesh(w * 0.72, 0.24, d * 0.72, mats.concreteDark, 0, -0.42, 0, 2.0))
      return g
    }

    if (kind === 'bridge-plank') {
      g.add(this.slab(w, 0.15, d, mats.wood, 1.15))
      for (let i = 0; i < 4; i++) {
        const z = -d / 2 + (i + 0.5) * (d / 4)
        g.add(boxMesh(w - 0.08, 0.018, 0.035, mats.ironBlack, 0, 0.0, z, 0, false, false))
      }
      for (const z of [-d * 0.29, d * 0.29]) g.add(boxMesh(w + 0.12, 0.1, 0.11, mats.ironBlack, 0, -0.19, z, 0))
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const x = sx * (w / 2 - 0.11)
          const z = sz * (d / 2 - 0.16)
          g.add(boxMesh(0.085, 1.08, 0.085, mats.ironBlack, x, 0.4, z, 0))
          g.add(boxMesh(0.13, 0.06, 0.13, mats.steelRust, x, 0.96, z, 0))
        }
      }
      return g
    }

    if (kind === 'grate') {
      g.add(boxMesh(w - 0.16, t - 0.06, d - 0.16, mats.steelDark, 0, -0.05 - (t - 0.06) / 2, 0, 1.8))
      const bars = Math.max(5, Math.floor((w - 0.3) / 0.21))
      for (let i = 0; i < bars; i++) {
        const x = -w / 2 + 0.2 + (i / (bars - 1)) * (w - 0.4)
        g.add(boxMesh(0.052, 0.045, d - 0.24, mats.steelMid, x, -0.0225, 0, 0))
      }
      for (let i = 0; i < 4; i++) {
        const z = -d / 2 + 0.3 + (i / 3) * (d - 0.6)
        g.add(boxMesh(w - 0.26, 0.04, 0.075, mats.steelDark, 0, -0.018, z, 0))
      }
      for (const s of [-1, 1]) {
        g.add(boxMesh(0.15, t + 0.035, d, mats.steelDark, s * (w / 2 - 0.075), -t / 2, 0, 2.0))
        g.add(boxMesh(w, t + 0.035, 0.15, mats.steelDark, 0, -t / 2, s * (d / 2 - 0.075), 2.0))
        g.add(boxMesh(w * 0.36, 0.1, 0.06, mats.hazard, 0, -t / 2, s * (d / 2 + 0.012), 0.8, false, false))
      }
      g.add(boxMesh(w * 0.46, 0.8, d * 0.46, mats.concreteDark, 0, -t - 0.4, 0, 2.0))
      return g
    }

    if (kind === 'summit') {
      g.add(this.slab(w, t, d, this.warmConcrete, 3.0))
      g.add(boxMesh(w * 0.9, 0.55, d * 0.9, mats.concreteDark, 0, -t - 0.275, 0, 3.0))
      g.add(boxMesh(w * 0.55, 0.75, d * 0.55, mats.concreteTrim, 0, -t - 0.9, 0, 2.8))
      for (const s of [-1, 1]) {
        g.add(boxMesh(w + 0.08, 0.11, 0.1, mats.gold, 0, -0.06, s * (d / 2 + 0.02), 0))
        g.add(boxMesh(0.1, 0.11, d + 0.08, mats.gold, s * (w / 2 + 0.02), -0.06, 0, 0))
      }
      // Outer parapet with a gold cap.
      g.add(boxMesh(0.22, 0.56, d - 0.4, mats.concreteTrim, -w / 2 + 0.24, 0.28, 0, 2.4))
      g.add(boxMesh(0.28, 0.08, d - 0.36, mats.gold, -w / 2 + 0.24, 0.59, 0, 0))
      for (const z of [-d / 2 + 1.0, d / 2 - 1.0]) {
        g.add(boxMesh(0.22, 0.56, 0.22, mats.concreteTrim, -w / 2 + 0.24, 0.84, z, 2.4))
        g.add(meshAt(new THREE.SphereGeometry(0.16, 12, 10), mats.gold, -w / 2 + 0.24, 1.22, z))
      }
      // Short inner parapet, leaving the landing side open.
      g.add(boxMesh(w * 0.36, 0.48, 0.2, mats.concreteTrim, w / 2 - w * 0.18, 0.24, d / 2 - 0.2, 2.4))
      g.add(boxMesh(w * 0.36, 0.07, 0.25, mats.gold, w / 2 - w * 0.18, 0.5, d / 2 - 0.2, 0))
      const set = createSummitSet(mats)
      set.position.set(0.2, 0, 2.25)
      g.add(set)
      return g
    }

    g.add(this.slab(w, t, d, slabMat, 2.6))
    return g
  }

  /* ------------------------------------------------------------------ */
  /* Cinematic courtyard dressing                                        */
  /* ------------------------------------------------------------------ */
  private addGodRay(
    origin: THREE.Vector3,
    downDir: THREE.Vector3,
    width: number,
    height: number,
    color: THREE.ColorRepresentation,
    intensity: number,
    crossed = false,
  ): GodRayMaterial {
    const mat = createGodRayMaterial(color, intensity)
    this.godRays.push(mat)
    const dir = downDir.clone().normalize()
    const align = new THREE.Quaternion().setFromUnitVectors(Y_AXIS, dir.clone().negate())
    const angles = crossed ? [0, Math.PI / 2] : [0]
    for (const ang of angles) {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat)
      mesh.position.copy(origin).addScaledVector(dir, height / 2)
      mesh.quaternion.copy(align).multiply(new THREE.Quaternion().setFromAxisAngle(Y_AXIS, ang))
      mesh.renderOrder = 5
      mesh.frustumCulled = false
      this.root.add(mesh)
    }
    return mat
  }

  private addNeonSign(
    text: string,
    css: string,
    hdr: number,
    width: number,
    height: number,
    pos: THREE.Vector3,
    yaw: number,
    lightColor: number,
    lightIntensity = 16,
    lightDistance = 10,
  ): void {
    const sign = createNeonSign(text, css, width, height, hdr)
    sign.position.copy(pos)
    sign.rotation.y = yaw
    this.root.add(sign)
    const mat = sign.userData.material as THREE.MeshBasicMaterial
    this.neonSigns.push({ material: mat, base: hdr, phase: pos.x * 0.3 + pos.y * 0.17 })
    this.fixtures.push({
      position: pos.clone().add(new THREE.Vector3(0, -0.2, 0)),
      color: new THREE.Color(lightColor),
      intensity: lightIntensity,
      distance: lightDistance,
      kind: 'neon',
      phase: pos.y * 0.7 + pos.x,
      level: -1,
    })
    const down = new THREE.Vector3(0.1, -1, 0.4).applyAxisAngle(Y_AXIS, yaw).normalize()
    this.addGodRay(pos.clone(), down, width * 0.72, 4.2, css, 0.55, false)
  }

  private addLampAt(x: number, y: number, z: number, yaw: number, height = 5.2, withRay = true): THREE.Group {
    const lamp = createStreetLamp(this.mats, height)
    lamp.position.set(x, y, z)
    lamp.rotation.y = yaw
    this.root.add(lamp)
    lamp.updateWorldMatrix(true, true)
    const head = new THREE.Vector3()
    ;(lamp.userData.lampHead as THREE.Object3D).getWorldPosition(head)
    this.fixtures.push({
      position: head.clone(),
      color: new THREE.Color(0xffa64a),
      intensity: 58,
      distance: 17,
      kind: 'sodium',
      phase: x * 0.31 + z * 0.23,
      level: -1,
    })
    if (withRay) {
      const down = new THREE.Vector3(0.2, -1, 0.3).applyAxisAngle(Y_AXIS, yaw).normalize()
      this.addGodRay(head.clone().add(new THREE.Vector3(0, 0.15, 0)), down, 2.2, height + 0.5, 0xffb55e, 0.95, true)
    }
    return lamp
  }

  private addBuilding(x: number, z: number, w: number, h: number, d: number, wallMat: THREE.Material, seed: number): THREE.Group {
    const g = new THREE.Group()
    g.position.set(x, 0, z)
    g.name = 'CourtyardBuilding'
    const rnd = mulberry32(seed)
    const body = boxMesh(w, h, d, wallMat, 0, h / 2, 0, 3.1)
    body.castShadow = true
    body.receiveShadow = true
    g.add(body)
    g.add(boxMesh(w + 0.5, 0.38, d + 0.5, this.mats.concreteTrim, 0, h + 0.18, 0, 2.6))
    g.add(boxMesh(w + 0.12, 0.25, d + 0.12, this.mats.concreteDark, 0, 2.75, 0, 2.6))
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) g.add(boxMesh(0.24, h, 0.24, this.mats.concreteTrim, sx * (w / 2 - 0.06), h / 2, sz * (d / 2 - 0.06), 2.6))
    }
    const windowMat = () => {
      const r = rnd()
      if (r < 0.24) return this.mats.windowWarm
      if (r < 0.32) return this.mats.windowCool
      if (r < 0.62) return this.mats.windowDim
      return this.mats.glass
    }
    const rows = Math.max(1, Math.floor((h - 2.2) / 2.75))
    const colsFront = Math.max(1, Math.floor((w - 1.4) / 1.95))
    const colsSide = Math.max(1, Math.floor((d - 1.4) / 1.95))
    for (let r = 0; r < rows; r++) {
      const y = 1.95 + r * 2.75 + 0.78
      for (let c = 0; c < colsFront; c++) {
        const lx = (c - (colsFront - 1) / 2) * 1.95
        for (const sz of [-1, 1]) {
          if (sz < 0 && r === 0) continue
          const m = windowMat()
          g.add(boxMesh(0.92, 1.32, 0.07, m, lx, y, sz * (d / 2 + 0.035), 0, false, false))
          g.add(boxMesh(1.08, 0.09, 0.2, this.mats.concreteTrim, lx, y - 0.72, sz * (d / 2 + 0.06), 0, false, true))
        }
      }
      for (let c = 0; c < colsSide; c++) {
        const lz = (c - (colsSide - 1) / 2) * 1.95
        for (const sx of [-1, 1]) {
          const m = windowMat()
          g.add(boxMesh(0.07, 1.32, 0.92, m, sx * (w / 2 + 0.035), y, lz, 0, false, false))
          g.add(boxMesh(0.2, 0.09, 1.08, this.mats.concreteTrim, sx * (w / 2 + 0.06), y - 0.72, lz, 0, false, true))
        }
      }
    }
    this.root.add(g)
    return g
  }

  private buildCourtyardDressing(): void {
    const mats = this.mats
    const groundMat = mats.concrete.clone()
    groundMat.color.set(0x7d8998)
    groundMat.envMapIntensity = 1.2
    const ground = boxMesh(150, 0.5, 180, groundMat, 0, GROUND_TOP - 0.25, -12, 6.2)
    ground.receiveShadow = true
    this.root.add(ground)
    // Faded road strip and lane dashes in front of the plaza.
    const asphaltMat = mats.concreteDark.clone()
    asphaltMat.color.set(0x566170)
    const road = boxMesh(60, 0.02, 7.4, asphaltMat, 0, GROUND_TOP - 0.006, 8.8, 5.0)
    road.receiveShadow = true
    this.root.add(road)
    for (let i = -6; i <= 6; i++) {
      this.root.add(boxMesh(1.5, 0.012, 0.14, mats.stuccoOchre, i * 4.2, GROUND_TOP + 0.01, 8.8, 0, false, true))
    }

    // Neighbouring blocks enclose the courtyard without blocking the climb.
    this.addBuilding(14.0, 4.0, 8.0, 8.6, 14.0, mats.stuccoOchre, 101)
    this.addBuilding(-13.6, 2.0, 8.6, 13.2, 17.0, mats.stuccoSlate, 202)
    this.addBuilding(-13.0, -13.5, 10.0, 20.5, 11.0, mats.stuccoTeal, 303)
    this.addBuilding(15.6, -11.5, 9.0, 15.5, 12.0, mats.stuccoSlate, 404)
    this.addBuilding(0.0, 28.2, 25.0, 9.5, 6.5, mats.stuccoOchre, 505)

    // Rooftop garage with water tower, facing the plaza.
    const garage = new THREE.Group()
    garage.position.set(7.7, 0, 13.0)
    garage.name = 'CourtyardGarage'
    garage.add(boxMesh(4.2, 3.1, 5.6, mats.stuccoTeal, 0, 1.55, 0, 2.7))
    garage.add(boxMesh(4.55, 0.25, 5.95, mats.concreteTrim, 0, 3.22, 0, 2.4))
    garage.add(boxMesh(0.1, 2.15, 3.25, mats.corrugated, -2.11, 1.18, 0, 1.2))
    for (const s of [-1, 1]) garage.add(boxMesh(0.18, 2.4, 0.18, mats.concreteTrim, -2.13, 1.2, s * 1.72, 2.2))
    garage.add(boxMesh(0.2, 0.3, 3.8, mats.concreteTrim, -2.13, 2.45, 0, 2.2))
    garage.add(boxMesh(0.12, 0.12, 0.26, mats.lampAmber, -2.2, 2.75, 0, 0, false, false))
    const tank = createWaterTower(mats, 0.56)
    tank.position.set(0.2, 3.34, 0.2)
    garage.add(tank)
    this.root.add(garage)

    // Diner frontage on the ochre block.
    const dinerAwning = createAwning(mats, 6.2, 1.4, mats.fabricRed)
    dinerAwning.position.set(9.97, 3.2, 5.4)
    dinerAwning.rotation.y = -Math.PI / 2
    this.root.add(dinerAwning)
    this.addNeonSign('NOODLES', '#ff6a3d', 3.3, 4.4, 1.05, new THREE.Vector3(9.92, 4.75, 5.4), -Math.PI / 2, 0xff6a3d, 18, 11)
    this.addNeonSign('OPEN LATE', '#ffc15a', 2.8, 3.4, 0.66, new THREE.Vector3(9.92, 5.72, 5.4), -Math.PI / 2, 0xffb04a, 10, 9)
    // Hardware store on the slate block.
    const hardwareAwning = createAwning(mats, 5.8, 1.35, mats.fabricTeal)
    hardwareAwning.position.set(-9.27, 3.25, 3.2)
    hardwareAwning.rotation.y = Math.PI / 2
    this.root.add(hardwareAwning)
    this.addNeonSign('HARDWARE', '#74e6ff', 2.8, 4.2, 0.82, new THREE.Vector3(-9.22, 4.55, 3.2), Math.PI / 2, 0x58cfff, 14, 10)
    this.addNeonSign('HOT COFFEE', '#ffc15a', 2.5, 3.0, 0.6, new THREE.Vector3(-9.22, 5.42, 8.1), Math.PI / 2, 0xffb04a, 8, 8)

    // Street lamps: sodium pools, long diagonal shafts, flickering emitters.
    this.addLampAt(-6.0, GROUND_TOP, 11.8, Math.PI / 2, 5.4)
    this.addLampAt(5.95, GROUND_TOP, 20.2, -Math.PI / 2, 5.4)
    this.addLampAt(-3.6, GROUND_TOP, 23.2, 0.25, 5.6)
    this.addLampAt(5.2, GROUND_TOP, 5.6, 0.2, 5.1)
    this.addLampAt(-7.6, GROUND_TOP, 0.3, -0.5, 5.2)
    this.addLampAt(11.3, GROUND_TOP, 13.6, -Math.PI / 2, 5.3, false)

    const dumpsterA = createDumpster(mats)
    dumpsterA.position.set(-6.9, GROUND_TOP, 15.5)
    dumpsterA.rotation.y = 0.12
    this.root.add(dumpsterA)
    const dumpsterB = createDumpster(mats)
    dumpsterB.position.set(8.6, GROUND_TOP, 17.2)
    dumpsterB.rotation.y = 1.42
    this.root.add(dumpsterB)

    // Steaming manholes and puddle ripples on the wet courtyard.
    for (const [mx, mz] of [[-4.6, 10.6], [5.4, 7.1], [-2.5, 22.6]] as [number, number][]) {
      const m = createManhole(mats)
      m.position.set(mx, GROUND_TOP + 0.012, mz)
      this.root.add(m)
      this.steamOrigins.push({ x: mx, y: GROUND_TOP + 0.06, z: mz })
    }
    this.ripplePoints = this.ripplePoints.filter((p) => p.size > 0)
    for (let i = 0; i < 26; i++) {
      const gx = (this.rng() - 0.5) * 17
      const gz = 3 + this.rng() * 22
      if (Math.abs(gx) < 5.2 && gz > 11.2 && gz < 20.8) continue
      this.ripplePoints.push({ x: gx, y: GROUND_TOP + 0.016, z: gz, size: 0.7 + this.rng() * 1.2, phase: this.rng() })
    }
  }

  /* ------------------------------------------------------------------ */
  /* The brutalist megastructure                                         */
  /* ------------------------------------------------------------------ */
  private buildTower(): void {
    const mats = this.mats
    const tower = new THREE.Group()
    tower.name = 'Megastructure'
    tower.position.set(TOWER_X, 0, TOWER_Z)
    const segments: [number, number, number, number][] = [
      [-4, 36, 6.45, 6.05],
      [36, 90, 6.05, 5.65],
      [90, 145, 5.65, 5.15],
      [145, 210, 5.15, 4.55],
      [210, 222, 4.55, 2.2],
      [222, 236, 2.2, 0.35],
    ]
    segments.forEach(([y0, y1, rBot, rTop], si) => {
      const h = y1 - y0
      const geo = new THREE.CylinderGeometry(rTop, rBot, h, 16, Math.max(2, Math.round(h / 8)), false)
      tileCylinderUV(geo, 9, Math.max(2, Math.round(h / 5.5)))
      const mesh = meshAt(geo, mats.concrete, 0, (y0 + y1) / 2, 0)
      tower.add(mesh)
      const rMid = (rBot + rTop) / 2
      if (si < 4) {
        const ribs = 7
        for (let j = 0; j < ribs; j++) {
          const a = (j / ribs) * Math.PI * 2 + si * 0.37
          const rib = boxMesh(0.62, h - 0.6, 0.62, mats.concreteDark, Math.sin(a) * (rMid + 0.12), (y0 + y1) / 2, Math.cos(a) * (rMid + 0.12), 2.8)
          rib.rotation.y = a
          tower.add(rib)
        }
      }
      // Setback collars between tiers.
      const collarGeo = tileCylinderUV(new THREE.CylinderGeometry(rBot + 0.32, rBot + 0.32, 0.55, 16), 12, 1)
      const collar = meshAt(collarGeo, mats.concreteTrim, 0, y0 + 0.12, 0)
      tower.add(collar)
    })
    for (const y of [8, 21, 48, 63, 77, 102, 117, 131, 158, 174, 191, 207]) {
      const r = towerRadiusAt(y) + 0.14
      const ringGeo = tileCylinderUV(new THREE.CylinderGeometry(r, r, 0.28, 16, 1, true), 10, 1)
      const ring = meshAt(ringGeo, mats.concreteTrim, 0, y, 0)
      tower.add(ring)
    }
    // Gold collar and finial where the spire meets the sunrise.
    const goldRing = meshAt(new THREE.CylinderGeometry(towerRadiusAt(214) + 0.2, towerRadiusAt(214) + 0.2, 0.35, 16, 1, true), mats.gold, 0, 214, 0)
    goldRing.castShadow = false
    tower.add(goldRing)
    tower.add(meshAt(new THREE.SphereGeometry(0.75, 18, 12), mats.gold, 0, 236.7, 0))
    tower.add(meshAt(new THREE.CylinderGeometry(0.06, 0.1, 3.4, 8), mats.gold, 0, 239.2, 0))

    // Lit and unlit windows scattered up the concrete face.
    const windowGeo = new THREE.BoxGeometry(0.62, 1.08, 0.12)
    const batches: { mat: THREE.Material; transforms: THREE.Matrix4[] }[] = [
      { mat: mats.windowWarm, transforms: [] },
      { mat: mats.windowCool, transforms: [] },
      { mat: mats.windowDim, transforms: [] },
    ]
    const dummy = new THREE.Object3D()
    for (let row = 0; row < 27; row++) {
      const y = 4.6 + row * 5.6
      if (y > 158) break
      const r = towerRadiusAt(y) + 0.085
      for (let slot = 0; slot < 8; slot++) {
        const rr = Math.abs(Math.sin(row * 12.9898 + slot * 78.233 + 1.7) * 43758.5453) % 1
        if (rr > 0.51) continue
        const a = (slot / 8) * Math.PI * 2 + row * 0.33
        dummy.position.set(Math.sin(a) * r, y, Math.cos(a) * r)
        dummy.rotation.set(0, a, 0)
        dummy.scale.set(0.78 + ((rr * 97) % 1) * 0.42, 0.8 + ((rr * 53) % 1) * 0.5, 1)
        dummy.updateMatrix()
        const batch = rr < 0.27 ? batches[0] : rr < 0.37 ? batches[1] : batches[2]
        batch.transforms.push(dummy.matrix.clone())
      }
    }
    for (const batch of batches) {
      const inst = new THREE.InstancedMesh(windowGeo, batch.mat, batch.transforms.length)
      batch.transforms.forEach((m, i) => inst.setMatrixAt(i, m))
      inst.instanceMatrix.needsUpdate = true
      inst.castShadow = false
      inst.receiveShadow = false
      tower.add(inst)
    }
    // Vertical neon accents attached to the facade.
    const accents: [number, number, number, THREE.Material][] = [
      [0.38, 43, 13, mats.neonCrimson],
      [1.18, 65, 10, mats.neonAmber],
      [2.05, 99, 12, mats.neonCyan],
      [3.12, 104, 8, mats.neonAmber],
    ]
    for (const [a, y, len, mat] of accents) {
      const r = towerRadiusAt(y + len / 2) + 0.35
      const strip = boxMesh(0.09, len, 0.07, mat, Math.sin(a) * r, y + len / 2, Math.cos(a) * r, 0, false, false)
      strip.rotation.y = a
      tower.add(strip)
    }
    this.root.add(tower)
  }

  /* ------------------------------------------------------------------ */
  /* Set pieces: crane beam, scaffold spiral, sign trail, cable bridge   */
  /* ------------------------------------------------------------------ */
  private buildSetPieces(): void {
    const mats = this.mats
    const root = this.root
    const beamSpec = this.platforms.find((p) => p.kind === 'crane-beam')
    const summitSpec = this.platforms[this.platforms.length - 1]

    if (beamSpec) {
      // Main tower crane. Its jib reaches out over the dangling I-beam.
      const baseSpec = this.platforms[5 + 22] ?? this.platforms[Math.max(5, beamSpec.index - 10)]
      const basePt = this.localToWorld(baseSpec, -(baseSpec.width / 2 + 2.1), 0, -baseSpec.depth * 0.2)
      const baseY = baseSpec.topCenter.y - 1.2
      const dx = beamSpec.topCenter.x - basePt.x
      const dz = beamSpec.topCenter.z - basePt.z
      const dist = Math.hypot(dx, dz)
      const jibLength = Math.max(18, dist / 0.62)
      const craneH = beamSpec.topCenter.y + 14.2 - baseY
      const crane = createCrane(mats, craneH, jibLength)
      crane.position.set(basePt.x, baseY, basePt.z)
      crane.rotation.y = Math.atan2(-dz, dx)
      root.add(crane)
      // Concrete outrigger pad and steel struts tying the mast to the tower.
      root.add(boxMesh(3.2, 12.5, 3.2, mats.concreteDark, basePt.x, baseY - 6.25, basePt.z, 2.8))
      root.add(boxMesh(4.0, 0.4, 4.0, mats.concreteTrim, basePt.x, baseY - 0.2, basePt.z, 2.6))
      const radial = new THREE.Vector3(basePt.x - TOWER_X, 0, basePt.z - TOWER_Z).normalize()
      for (const yy of [baseY - 3.2, baseY - 8.0]) {
        const attach = new THREE.Vector3(TOWER_X + radial.x * (towerRadiusAt(yy) - 0.4), yy, TOWER_Z + radial.z * (towerRadiusAt(yy) - 0.4))
        root.add(tubeBetween(new THREE.Vector3(basePt.x, yy, basePt.z), attach, 0.16, mats.steelDark, 8))
        root.add(tubeBetween(new THREE.Vector3(basePt.x, yy - 3.6, basePt.z), attach, 0.1, mats.steelRust, 6))
      }
      const hook = new THREE.Vector3(basePt.x + dx, baseY + (crane.userData.hookY as number), basePt.z + dz)
      const tangent = new THREE.Vector3(Math.sin(beamSpec.yaw), 0, Math.cos(beamSpec.yaw))
      for (const s of [-1, 1]) {
        const end = beamSpec.topCenter.clone().addScaledVector(tangent, s * beamSpec.depth * 0.38)
        end.y += 0.08
        root.add(tubeBetween(hook, end, 0.03, mats.ironBlack, 6))
      }
      this.fixtures.push({
        position: new THREE.Vector3(basePt.x, baseY + (crane.userData.beaconY as number), basePt.z),
        color: new THREE.Color(0xff361c),
        intensity: 20,
        distance: 22,
        kind: 'beacon',
        phase: 1.3,
        level: -1,
      })
    }

    // Second, more distant crane for scaffold skyline depth.
    const b2x = TOWER_X + Math.sin(1.45) * 19.5
    const b2z = TOWER_Z + Math.cos(1.45) * 19.5
    const b2y = 32
    const crane2 = createCrane(mats, 31, 19)
    crane2.position.set(b2x, b2y, b2z)
    crane2.rotation.y = 0.7
    root.add(crane2)
    root.add(boxMesh(3.2, 18, 3.2, mats.concreteDark, b2x, b2y - 9.2, b2z, 2.8))
    root.add(boxMesh(4.0, 0.4, 4.0, mats.concreteTrim, b2x, b2y - 0.2, b2z, 2.6))
    this.fixtures.push({
      position: new THREE.Vector3(b2x, b2y + (crane2.userData.beaconY as number), b2z),
      color: new THREE.Color(0xff361c),
      intensity: 16,
      distance: 20,
      kind: 'beacon',
      phase: 3.1,
      level: -1,
    })

    // Scaffolding clusters bolted to the tower through the rust biome.
    const clusters: [number, number, boolean][] = [
      [0.15, 51, false],
      [1.02, 62, true],
      [1.86, 73, false],
      [2.66, 84, true],
      [3.45, 57, false],
      [4.35, 70, false],
      [5.15, 81, true],
    ]
    for (const [theta, topY, tarp] of clusters) {
      const frame = createScaffoldFrame(mats, 2.3, 2.7, 10.5, 3.2)
      const r = towerRadiusAt(topY) + 1.12
      frame.position.set(TOWER_X + Math.sin(theta) * r, topY, TOWER_Z + Math.cos(theta) * r)
      frame.rotation.y = theta
      frame.add(boxMesh(2.2, 0.12, 2.6, mats.wood, 0, -0.06, 0, 1.3))
      if (tarp) frame.add(boxMesh(2.15, 3.5, 0.035, mats.fabricTeal, 0, -1.9, 1.2, 0))
      root.add(frame)
    }

    // Faded neon sign trail climbing the tower.
    const towerSign = (spiralIndex: number, dy: number, text: string, css: string, hdr: number, w: number, h: number, color: number, inten: number) => {
      const s = this.platforms[5 + spiralIndex]
      if (!s) return
      const th = s.yaw - Math.PI / 2
      const r = towerRadiusAt(s.topCenter.y + dy) + 0.62
      const pos = new THREE.Vector3(TOWER_X + Math.sin(th) * r, s.topCenter.y + dy, TOWER_Z + Math.cos(th) * r)
      this.addNeonSign(text, css, hdr, w, h, pos, th, color, inten, 12)
    }
    towerSign(25, 3.3, 'ASCEND', '#ff6a3d', 3.2, 3.6, 0.92, 0xff6a3d, 16)
    towerSign(31, 3.4, 'CAUTION: UP', '#ffc15a', 2.8, 4.2, 0.86, 0xffb04a, 14)
    towerSign(43, 4.0, 'NO VACANCY', '#ffc15a', 2.5, 4.0, 0.82, 0xffb04a, 12)
    towerSign(47, 3.7, 'LAST FLOOR', '#ff6a3d', 2.4, 3.8, 0.82, 0xff6a3d, 12)

    // Rope railings on the windswept cable bridge.
    const bridgeIndices = this.platforms.filter((p) => p.kind === 'bridge-plank').map((p) => p.index)
    for (let i = 0; i < bridgeIndices.length - 1; i++) {
      const a = this.platforms[bridgeIndices[i]]
      const b = this.platforms[bridgeIndices[i + 1]]
      for (const s of [-1, 1]) {
        const start = this.localToWorld(a, s * (a.width / 2 - 0.11), 0.96, a.depth / 2 - 0.16)
        const end = this.localToWorld(b, s * (b.width / 2 - 0.11), 0.96, -b.depth / 2 + 0.16)
        const cable = createCable(start, end, 0.2, 0.03, '#1a1511')
        root.add(cable.mesh)
        this.cables.push({ material: cable.material })
      }
      // A lower side rope and diagonal plank ties keep the bridge readable from afar.
      for (const s of [-1, 1]) {
        const start = this.localToWorld(a, s * (a.width / 2 - 0.11), 0.18, a.depth / 2 - 0.16)
        const end = this.localToWorld(b, s * (b.width / 2 - 0.11), 0.18, -b.depth / 2 + 0.16)
        const cable = createCable(start, end, 0.12, 0.026, '#221a14')
        root.add(cable.mesh)
        this.cables.push({ material: cable.material })
      }
    }

    // Summit lamp and trash-can glow anchors.
    const lampWorld = this.localToWorld(summitSpec, 0.2 - 0.62, 2.05, 2.25 - 2.55)
    this.fixtures.push({
      position: lampWorld,
      color: new THREE.Color(0xffc37a),
      intensity: 38,
      distance: 15,
      kind: 'summit',
      phase: 0.4,
      level: -1,
    })
    const canWorld = this.localToWorld(summitSpec, 1.95, 1.0, 0.25)
    this.fixtures.push({
      position: canWorld,
      color: new THREE.Color(0xffb347),
      intensity: 9,
      distance: 7,
      kind: 'summit',
      phase: 1.9,
      level: -1,
    })
  }

  /* ------------------------------------------------------------------ */
  /* Cloudline monoliths, wind turbines, sky cables, dawn shafts         */
  /* ------------------------------------------------------------------ */
  private buildScenery(): void {
    const mats = this.mats
    const root = this.root
    const specs: { theta: number; radius: number; top: number; base: number; w: number; d: number }[] = [
      { theta: 0.85, radius: 27, top: 172, base: 57, w: 9, d: 8 },
      { theta: 2.15, radius: 33, top: 188, base: 58, w: 11, d: 9 },
      { theta: 3.15, radius: 26, top: 160, base: 62, w: 8, d: 9 },
      { theta: 4.25, radius: 35, top: 180, base: 58, w: 10, d: 9 },
      { theta: 5.35, radius: 29, top: 166, base: 60, w: 9, d: 8 },
      { theta: 1.6, radius: 44, top: 152, base: 55, w: 12, d: 10 },
      { theta: 3.9, radius: 46, top: 196, base: 62, w: 10, d: 10 },
    ]
    const monos: { x: number; z: number; top: number }[] = []
    for (const s of specs) {
      const x = TOWER_X + Math.sin(s.theta) * s.radius
      const z = TOWER_Z + Math.cos(s.theta) * s.radius
      const m = createMonolith(mats, s.w, s.d, s.top - s.base)
      m.position.set(x, s.base, z)
      m.rotation.y = s.theta * 0.7
      root.add(m)
      monos.push({ x, z, top: s.top })
    }

    const addTurbine = (mi: number, dx: number, dz: number, h: number, blade: number, yaw: number, speed: number) => {
      const m = monos[mi]
      const t = createWindTurbine(mats, h, blade)
      t.position.set(m.x + dx, m.top, m.z + dz)
      t.rotation.y = yaw
      root.add(t)
      this.turbines.push({ rotor: t.userData.rotor as THREE.Object3D, speed })
      this.fixtures.push({
        position: new THREE.Vector3(m.x + dx, m.top + h + 1.0, m.z + dz),
        color: new THREE.Color(0xff3a20),
        intensity: 16,
        distance: 22,
        kind: 'beacon',
        phase: speed * 6.3,
        level: -1,
      })
    }
    addTurbine(0, 1.2, 0.6, 19, 7.2, 0.85 + Math.PI, 0.55)
    addTurbine(1, -1.8, 1.0, 17, 6.8, 2.15 + Math.PI, 0.72)
    addTurbine(3, 1.5, -0.8, 21, 8.0, 4.25 + Math.PI, 0.44)
    addTurbine(5, -1.0, 1.2, 23, 8.8, 1.6 + Math.PI, 0.62)

    // Long swaying catenary cables between the monolith towers.
    const skyCables: [number, number, number][] = [
      [0, 1, 170.5],
      [1, 3, 176.5],
      [3, 6, 178.5],
      [6, 1, 185.0],
      [4, 2, 159.0],
      [2, 0, 160.5],
      [0, 5, 151.0],
      [3, 4, 165.5],
    ]
    for (const [ia, ib, y] of skyCables) {
      const a = monos[ia]
      const b = monos[ib]
      const cable = createCable(new THREE.Vector3(a.x, y, a.z), new THREE.Vector3(b.x, y, b.z), 2.2, 0.06, '#0d1015')
      root.add(cable.mesh)
      this.cables.push({ material: cable.material })
    }

    // Colossal dawn shafts streaming diagonally through the clouds.
    const summit = this.platforms[this.platforms.length - 1].topCenter
    const sun = sampleBiome(180).sunDir
    const down = new THREE.Vector3(-sun.x * 0.52, -1, -sun.z * 0.42).normalize()
    const shafts: [number, number, number, number, number, boolean][] = [
      [-9, 63, -14, 9, 92, true],
      [10, 58, -19, 12, 86, true],
      [-2, 71, -4, 7, 100, false],
      [21, 55, -5, 10, 84, true],
      [-22, 54, -6, 11, 84, true],
      [5, 66, 9, 8, 96, false],
    ]
    const shaftColors = ['#ffd8a0', '#ffe8c0', '#ffc489']
    shafts.forEach(([ox, oy, oz, w, h, crossed], i) => {
      const origin = new THREE.Vector3(summit.x + ox, summit.y + oy, summit.z + oz)
      this.addGodRay(origin, down, w, h, shaftColors[i % shaftColors.length], 0.9, crossed)
    })
  }

  /* ------------------------------------------------------------------ */
  /* Light pool and atmospheric systems                                  */
  /* ------------------------------------------------------------------ */
  private setupLights(): void {
    this.root.updateMatrixWorld(true)
    this.lightPool = []
    for (let i = 0; i < this.preset.lightPool; i++) {
      const light = new THREE.PointLight(0xffa64a, 0, 14, 2)
      light.castShadow = false
      this.scene.add(light)
      this.lightPool.push(light)
    }
    for (const lantern of this.lanterns) {
      const pos = new THREE.Vector3()
      lantern.anchor.getWorldPosition(pos)
      this.fixtures.push({
        position: pos.clone(),
        color: new THREE.Color(0xffb45c),
        intensity: 30,
        distance: 13,
        kind: 'lantern',
        phase: lantern.level * 1.7,
        level: lantern.level,
      })
    }
    this.updateLanternGlow()
  }

  private setupEffects(): void {
    this.sky = createSkyDome(600)
    this.scene.add(this.sky.mesh)
    this.clouds = new CloudSea()
    this.scene.add(this.clouds.group)
    this.rain = new StreakSystem(this.preset.particleDensity, 2600, 'rain')
    this.scene.add(this.rain.mesh)
    this.windStreaks = new StreakSystem(this.preset.particleDensity, 520, 'wind')
    this.scene.add(this.windStreaks.mesh)
    this.ripples = new RippleSystem()
    this.ripples.setPoints(this.ripplePoints, this.preset.particleDensity)
    this.scene.add(this.ripples.mesh)
    this.steam = new SteamSystem(this.steamOrigins, this.preset.particleDensity)
    this.scene.add(this.steam.points)
    this.motes = new MoteSystem(this.preset.particleDensity)
    this.scene.add(this.motes.points)
  }

  setRainEnabled(enabled: boolean): void {
    this.rainEnabled = enabled
  }

  setCheckpointsMode(enabled: boolean): void {
    this.checkpointsMode = enabled
    if (!enabled) this.activeCheckpointLevel = 0
    this.updateLanternGlow()
  }

  activateCheckpoint(level: number): void {
    if (!this.checkpointsMode || level <= this.activeCheckpointLevel) return
    this.activeCheckpointLevel = Math.min(3, level)
    this.updateLanternGlow()
  }

  resetCheckpointProgress(): void {
    this.activeCheckpointLevel = 0
    this.updateLanternGlow()
  }

  private updateLanternGlow(): void {
    for (const l of this.lanterns) {
      const lit = this.checkpointsMode && l.level <= this.activeCheckpointLevel
      if (lit) l.material.color.setRGB(4.6, 2.05, 0.58)
      else l.material.color.setRGB(0.13, 0.11, 0.09)
    }
  }

  update(ctx: UpdateContext): void {
    const { time, dt, biome, playerPos } = ctx
    const mats = this.mats
    const sky = this.sky.uniforms
    sky.uTopColor.value.copy(biome.skyTop)
    sky.uHorizonColor.value.copy(biome.skyHorizon)
    sky.uBottomColor.value.copy(biome.skyBottom)
    sky.uSunDir.value.copy(biome.sunDir)
    sky.uSunColor.value.copy(biome.sunColor)
    sky.uCloudCover.value = THREE.MathUtils.clamp(0.12 + biome.clouds, 0, 1)
    sky.uTime.value = time
    sky.uSunPower.value = THREE.MathUtils.clamp((biome.sunIntensity - 1.2) / 1.85, 0.16, 1.15)
    this.sky.mesh.position.copy(ctx.cameraPos)

    const warm = biome.sunColor.clone().lerp(new THREE.Color(0xffb27a), 0.34)
    const cool = biome.skyTop.clone().lerp(biome.fogColor, 0.12)
    this.clouds.update(time, warm, cool, biome.clouds)

    const wx = ctx.windX * 1.7
    const wz = ctx.windZ * 1.7
    const streakCenter = _tmp.set(playerPos.x, playerPos.y + 2.0, playerPos.z)
    const rainAmount = this.rainEnabled ? biome.rain : 0
    this.rain.update(time, streakCenter, wx, wz, rainAmount, 0.6)
    const windAmount = THREE.MathUtils.clamp(biome.clouds * (1 - biome.rain) * 0.62, 0, 1)
    this.windStreaks.update(time, streakCenter, wx * 1.2, wz * 1.2, windAmount, 0.62)
    const rippleAmount = this.rainEnabled ? THREE.MathUtils.clamp(0.22 + biome.rain * 0.78, 0.2, 1) : 0
    this.ripples.update(time, rippleAmount)
    this.steam.update(time, ctx.windX, ctx.windZ, ctx.pixelRatio)
    this.motes.update(time, playerPos, ctx.pixelRatio, biome.pollen)

    for (const mat of this.godRays) {
      mat.uniforms.uTime.value = time
      mat.uniforms.uOpacity.value = biome.shafts
    }
    for (const c of this.cables) {
      c.material.uniforms.uTime.value = time
      c.material.uniforms.uWind.value = biome.wind
    }
    for (const s of this.swayBodies) {
      const gust = 0.35 + biome.wind * 0.9
      s.group.position.y = s.base.y + Math.sin(time * 0.85 + s.phase) * 0.055 * gust
      s.group.rotation.z = Math.sin(time * 0.65 + s.phase * 0.7) * 0.008 * gust
    }
    for (const t of this.turbines) {
      t.rotor.rotation.z -= t.speed * dt * (0.45 + biome.wind * 0.85)
    }
    // Beacons pulse together; neon signs flicker individually.
    const pulse = 0.28 + 0.72 * Math.pow(0.5 + 0.5 * Math.sin(time * 2.25), 3)
    mats.beaconRed.color.setRGB(7.0 * pulse, 0.25 * pulse, 0.12 * pulse)
    for (const s of this.neonSigns) {
      let k = 0.8 + 0.16 * Math.sin(time * 11 + s.phase * 0.43) + 0.04 * Math.sin(time * 37 + s.phase)
      const dip = Math.sin(Math.floor(time * 9 + s.phase * 2.0) * 91.7 + s.phase * 3.1)
      if (dip > 0.93) k *= 0.55
      const v = s.base * k
      s.material.color.setRGB(v, v, v)
    }

    // Pool the nearest fixtures into real PointLights.
    const target = _target.set(playerPos.x, playerPos.y + 1.3, playerPos.z)
    const candidates: { f: LightFixture; d2: number; strength: number }[] = []
    for (const f of this.fixtures) {
      let strength = f.intensity
      if (f.kind === 'lantern') {
        if (!(this.checkpointsMode && f.level <= this.activeCheckpointLevel)) continue
        strength *= 0.9 + 0.1 * Math.sin(time * 5.1 + f.phase)
      } else if (f.kind === 'sodium') {
        let k = 0.84 + 0.11 * Math.sin(time * 8.1 + f.phase) + 0.05 * Math.sin(time * 23.3 + f.phase * 3)
        const t = time * 11 + f.phase * 5
        if (Math.sin(Math.floor(t) * 12.9898 + f.phase) > 0.93) k *= 0.42 + 0.2 * Math.abs(Math.sin(time * 47))
        strength *= k
      } else if (f.kind === 'beacon') {
        strength *= 0.14 + Math.pow(0.5 + 0.5 * Math.sin(time * 2.25 + f.phase), 3)
      } else if (f.kind === 'neon') {
        const dip = Math.sin(Math.floor(time * 9 + f.phase) * 91.7)
        strength *= (0.78 + 0.2 * Math.sin(time * 12 + f.phase)) * (dip > 0.93 ? 0.4 : 1)
      } else {
        strength *= 0.95 + 0.05 * Math.sin(time * 1.7 + f.phase)
      }
      const d2 = f.position.distanceToSquared(target)
      if (d2 > 45 * 45) continue
      candidates.push({ f, d2, strength })
    }
    candidates.sort((a, b) => a.d2 - b.d2)
    const n = Math.min(this.lightPool.length, candidates.length, this.preset.lightPool)
    for (let i = 0; i < this.lightPool.length; i++) {
      const light = this.lightPool[i]
      if (i < n) {
        const c = candidates[i]
        light.visible = true
        light.position.copy(c.f.position)
        light.color.copy(c.f.color)
        light.intensity = c.strength
        light.distance = c.f.distance
        light.decay = 2
      } else {
        light.visible = false
        light.intensity = 0
      }
    }
  }
}

const _tmp = new THREE.Vector3()
const _target = new THREE.Vector3()
