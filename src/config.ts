import * as THREE from 'three'

export type QualityName = 'ULTRA' | 'HIGH' | 'BALANCED'

export interface QualityPreset {
  name: QualityName
  shadowSize: number
  pixelRatioCap: number
  gtao: boolean
  gtaoScale: number
  particleDensity: number
  lightPool: number
}

export const QUALITY_PRESETS: Record<QualityName, QualityPreset> = {
  ULTRA: {
    name: 'ULTRA',
    shadowSize: 4096,
    pixelRatioCap: 2,
    gtao: true,
    gtaoScale: 1,
    particleDensity: 1,
    lightPool: 10,
  },
  HIGH: {
    name: 'HIGH',
    shadowSize: 2048,
    pixelRatioCap: 1.5,
    gtao: true,
    gtaoScale: 0.65,
    particleDensity: 0.65,
    lightPool: 8,
  },
  BALANCED: {
    name: 'BALANCED',
    shadowSize: 1024,
    pixelRatioCap: 1,
    gtao: false,
    gtaoScale: 0.5,
    particleDensity: 0.35,
    lightPool: 6,
  },
}

export const PHYSICS = {
  gravity: 24,
  fixedStep: 1 / 60,
  maxFrameDt: 0.05,
  wheelRadius: 0.55,
  hopImpulseMin: 7.9,
  hopImpulseMax: 11.4,
  hopChargeTime: 0.55,
  baseMaxSpeed: 7.6,
  sprintMaxSpeed: 10.6,
  reverseMaxSpeed: 2.7,
  accel: 5.6,
  sprintAccel: 8.6,
  brake: 9.5,
  rollingFriction: 1.25,
  steerRate: 1.95,
  steerResponse: 7.5,
  coyoteTime: 0.12,
  jumpBufferTime: 0.12,
  criticalLean: 0.62,
  criticalPitch: 0.95,
  autoBalance: 23,
  balanceDamp: 6.4,
  groundProbeUp: 0.4,
  groundProbeDown: 1.65,
  wipeoutBounce: 0.3,
  resetHoldTime: 0.85,
  recoverTapTime: 0.35,
} as const

export const JUMP_METRICS = (() => {
  const g = PHYSICS.gravity
  const v = PHYSICS.hopImpulseMax
  const maxHopHeight = (v * v) / (2 * g)
  const maxAirtime = (2 * v) / g
  const maxHorizontalReach = PHYSICS.sprintMaxSpeed * maxAirtime
  return {
    maxHopHeight,
    maxAirtime,
    maxHorizontalReach,
    safeHopHeight: maxHopHeight * 0.75,
    safeHorizontalGap: maxHorizontalReach * 0.75,
    safeFraction: 0.75,
  }
})()

export const BIOME_BOUNDS = [0, 35, 90, 145] as const
export const BIOME_NAMES = ['COURTYARD', 'SCAFFOLD', 'CLOUDLINE', 'DAWN'] as const
export const BIOME_SUBTITLES = [
  'Rainy Courtyard',
  'Rust & Neon Scaffold',
  'Above the Cloudline',
  'Golden Dawn Summit',
] as const
export const SUMMIT_ALTITUDE = 200

export function biomeIndexForAltitude(alt: number): number {
  if (alt >= 145) return 3
  if (alt >= 90) return 2
  if (alt >= 35) return 1
  return 0
}

export interface BiomeState {
  fogColor: THREE.Color
  fogDensity: number
  skyTop: THREE.Color
  skyHorizon: THREE.Color
  skyBottom: THREE.Color
  sunDir: THREE.Vector3
  sunColor: THREE.Color
  sunIntensity: number
  hemiSky: THREE.Color
  hemiGround: THREE.Color
  hemiIntensity: number
  exposure: number
  bloomThreshold: number
  bloomStrength: number
  wind: number
  rain: number
  clouds: number
  shafts: number
  pollen: number
  envIntensity: number
}

type StopColorKey =
  | 'fogColor'
  | 'skyTop'
  | 'skyHorizon'
  | 'skyBottom'
  | 'sunColor'
  | 'hemiSky'
  | 'hemiGround'

interface BiomeStop {
  alt: number
  colors: Record<StopColorKey, string>
  sunDir: [number, number, number]
  numbers: Record<
    | 'fogDensity'
    | 'sunIntensity'
    | 'hemiIntensity'
    | 'exposure'
    | 'bloomThreshold'
    | 'bloomStrength'
    | 'wind'
    | 'rain'
    | 'clouds'
    | 'shafts'
    | 'pollen'
    | 'envIntensity',
    number
  >
}

const STOPS: BiomeStop[] = [
  {
    alt: 0,
    colors: {
      fogColor: '#0e1723',
      skyTop: '#060b1a',
      skyHorizon: '#1f3048',
      skyBottom: '#06090f',
      sunColor: '#a9c1f2',
      hemiSky: '#314767',
      hemiGround: '#0b0f16',
    },
    sunDir: [-0.38, 0.32, 0.62],
    numbers: {
      fogDensity: 0.0105,
      sunIntensity: 1.5,
      hemiIntensity: 1.25,
      exposure: 1.06,
      bloomThreshold: 0.85,
      bloomStrength: 0.48,
      wind: 0.3,
      rain: 1,
      clouds: 0,
      shafts: 0.75,
      pollen: 0,
      envIntensity: 0.8,
    },
  },
  {
    alt: 35,
    colors: {
      fogColor: '#1b2532',
      skyTop: '#0b1524',
      skyHorizon: '#343744',
      skyBottom: '#080b12',
      sunColor: '#d8ad88',
      hemiSky: '#6a7d9e',
      hemiGround: '#1d1a1f',
    },
    sunDir: [-0.08, 0.42, -0.1],
    numbers: {
      fogDensity: 0.0075,
      sunIntensity: 1.85,
      hemiIntensity: 1.55,
      exposure: 1.12,
      bloomThreshold: 0.85,
      bloomStrength: 0.5,
      wind: 0.55,
      rain: 0.85,
      clouds: 0.0,
      shafts: 0.85,
      pollen: 0,
      envIntensity: 0.85,
    },
  },
  {
    alt: 62,
    colors: {
      fogColor: '#1a1d22',
      skyTop: '#1a2836',
      skyHorizon: '#574a43',
      skyBottom: '#0c1015',
      sunColor: '#e9b07c',
      hemiSky: '#7b8298',
      hemiGround: '#241d1a',
    },
    sunDir: [0.18, 0.42, -0.48],
    numbers: {
      fogDensity: 0.0062,
      sunIntensity: 2.0,
      hemiIntensity: 1.45,
      exposure: 1.1,
      bloomThreshold: 0.86,
      bloomStrength: 0.52,
      wind: 0.7,
      rain: 0.45,
      clouds: 0.12,
      shafts: 0.9,
      pollen: 0,
      envIntensity: 0.9,
    },
  },
  {
    alt: 90,
    colors: {
      fogColor: '#355066',
      skyTop: '#0b2b5c',
      skyHorizon: '#c7bba8',
      skyBottom: '#1a2c44',
      sunColor: '#ffe2bc',
      hemiSky: '#8ab2dd',
      hemiGround: '#3b506a',
    },
    sunDir: [0.28, 0.4, -0.6],
    numbers: {
      fogDensity: 0.0026,
      sunIntensity: 2.35,
      hemiIntensity: 1.25,
      exposure: 1.04,
      bloomThreshold: 0.9,
      bloomStrength: 0.42,
      wind: 0.85,
      rain: 0.05,
      clouds: 0.75,
      shafts: 0.55,
      pollen: 0,
      envIntensity: 0.95,
    },
  },
  {
    alt: 120,
    colors: {
      fogColor: '#587994',
      skyTop: '#103a78',
      skyHorizon: '#e7c8aa',
      skyBottom: '#243854',
      sunColor: '#ffe5c2',
      hemiSky: '#8fb8e0',
      hemiGround: '#3d5068',
    },
    sunDir: [0.33, 0.36, -0.62],
    numbers: {
      fogDensity: 0.0022,
      sunIntensity: 2.6,
      hemiIntensity: 1.2,
      exposure: 1.04,
      bloomThreshold: 0.9,
      bloomStrength: 0.42,
      wind: 0.8,
      rain: 0,
      clouds: 0.85,
      shafts: 0.65,
      pollen: 0.05,
      envIntensity: 1.0,
    },
  },
  {
    alt: 145,
    colors: {
      fogColor: '#b7825f',
      skyTop: '#2f4b7a',
      skyHorizon: '#ffd19a',
      skyBottom: '#513c44',
      sunColor: '#ffd08a',
      hemiSky: '#ffc88e',
      hemiGround: '#614233',
    },
    sunDir: [0.36, 0.28, -0.64],
    numbers: {
      fogDensity: 0.0018,
      sunIntensity: 2.9,
      hemiIntensity: 1.05,
      exposure: 1.05,
      bloomThreshold: 0.92,
      bloomStrength: 0.4,
      wind: 0.45,
      rain: 0,
      clouds: 0.6,
      shafts: 0.9,
      pollen: 0.35,
      envIntensity: 1.0,
    },
  },
  {
    alt: 175,
    colors: {
      fogColor: '#e0a36c',
      skyTop: '#42679c',
      skyHorizon: '#ffdb9e',
      skyBottom: '#6a4437',
      sunColor: '#ffd18c',
      hemiSky: '#ffd5a0',
      hemiGround: '#73473a',
    },
    sunDir: [0.42, 0.26, -0.62],
    numbers: {
      fogDensity: 0.0015,
      sunIntensity: 3.2,
      hemiIntensity: 1.1,
      exposure: 1.06,
      bloomThreshold: 0.92,
      bloomStrength: 0.38,
      wind: 0.28,
      rain: 0,
      clouds: 0.35,
      shafts: 1.0,
      pollen: 0.9,
      envIntensity: 1.05,
    },
  },
  {
    alt: 205,
    colors: {
      fogColor: '#efbb86',
      skyTop: '#4d76aa',
      skyHorizon: '#ffe4b3',
      skyBottom: '#7b4c3b',
      sunColor: '#ffd99c',
      hemiSky: '#ffdcb0',
      hemiGround: '#7c4e3e',
    },
    sunDir: [0.44, 0.27, -0.6],
    numbers: {
      fogDensity: 0.0013,
      sunIntensity: 3.3,
      hemiIntensity: 1.12,
      exposure: 1.07,
      bloomThreshold: 0.93,
      bloomStrength: 0.36,
      wind: 0.2,
      rain: 0,
      clouds: 0.28,
      shafts: 1.05,
      pollen: 1.0,
      envIntensity: 1.08,
    },
  },
]

const STOP_COLORS = STOPS.map((s) => ({
  fogColor: new THREE.Color(s.colors.fogColor),
  skyTop: new THREE.Color(s.colors.skyTop),
  skyHorizon: new THREE.Color(s.colors.skyHorizon),
  skyBottom: new THREE.Color(s.colors.skyBottom),
  sunColor: new THREE.Color(s.colors.sunColor),
  hemiSky: new THREE.Color(s.colors.hemiSky),
  hemiGround: new THREE.Color(s.colors.hemiGround),
}))
const STOP_SUN = STOPS.map((s) => new THREE.Vector3(...s.sunDir).normalize())
const COLOR_KEYS: StopColorKey[] = [
  'fogColor',
  'skyTop',
  'skyHorizon',
  'skyBottom',
  'sunColor',
  'hemiSky',
  'hemiGround',
]

function smooth(t: number): number {
  return t * t * (3 - 2 * t)
}

/** Smoothly interpolates every atmosphere parameter for a player altitude. */
export function sampleBiome(altitude: number): BiomeState {
  const alt = Math.max(0, Math.min(STOPS[STOPS.length - 1].alt, altitude))
  let i = 0
  while (i < STOPS.length - 2 && alt > STOPS[i + 1].alt) i++
  const a = STOPS[i]
  const b = STOPS[i + 1]
  const t = smooth(Math.max(0, Math.min(1, (alt - a.alt) / (b.alt - a.alt))))
  const colors = {} as Record<StopColorKey, THREE.Color>
  for (const key of COLOR_KEYS) {
    colors[key] = STOP_COLORS[i][key].clone().lerp(STOP_COLORS[i + 1][key], t)
  }
  const sunDir = STOP_SUN[i].clone().lerp(STOP_SUN[i + 1], t).normalize()
  const n = (key: keyof BiomeStop['numbers']) =>
    a.numbers[key] + (b.numbers[key] - a.numbers[key]) * t
  return {
    ...colors,
    sunDir,
    fogDensity: n('fogDensity'),
    sunIntensity: n('sunIntensity'),
    hemiIntensity: n('hemiIntensity'),
    exposure: n('exposure'),
    bloomThreshold: n('bloomThreshold'),
    bloomStrength: n('bloomStrength'),
    wind: n('wind'),
    rain: n('rain'),
    clouds: n('clouds'),
    shafts: n('shafts'),
    pollen: n('pollen'),
    envIntensity: n('envIntensity'),
  }
}

export const MILESTONES: { alt: number; line: string }[] = [
  { alt: 35, line: 'The city stops pretending to care.' },
  { alt: 90, line: 'The rain gives up before you do.' },
  { alt: 145, line: 'Sunlight. Suspicious.' },
  { alt: 175, line: 'Almost respectable.' },
  { alt: 200, line: 'A chair. A lamp. A golden trash can. Obviously.' },
]
