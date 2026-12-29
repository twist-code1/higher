import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { TextureLibrary, TextureSet } from './textures'

export type Hdr = [number, number, number]

function hdr(r: number, g: number, b: number): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(r, g, b) })
}

function std(color: THREE.ColorRepresentation, roughness: number, metalness = 0, extra: Partial<THREE.MeshStandardMaterialParameters> = {}): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra })
}

function textured(
  set: TextureSet,
  color: THREE.ColorRepresentation = 0xffffff,
  opts: Partial<THREE.MeshStandardMaterialParameters> = {},
  normal = 0.85,
  bump = 0.4,
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    map: set.map,
    normalMap: set.normalMap,
    roughnessMap: set.roughnessMap,
    bumpMap: set.bumpMap,
    normalScale: new THREE.Vector2(normal, normal),
    bumpScale: bump,
    roughness: 1,
    metalness: 0,
    color,
    ...opts,
  })
}

export interface MaterialBank {
  concrete: THREE.MeshStandardMaterial
  concreteDark: THREE.MeshStandardMaterial
  concreteTrim: THREE.MeshStandardMaterial
  stuccoTeal: THREE.MeshStandardMaterial
  stuccoOchre: THREE.MeshStandardMaterial
  stuccoSlate: THREE.MeshStandardMaterial
  corrugated: THREE.MeshStandardMaterial
  corrugatedTeal: THREE.MeshStandardMaterial
  hazard: THREE.MeshStandardMaterial
  chrome: THREE.MeshStandardMaterial
  rubber: THREE.MeshStandardMaterial
  wood: THREE.MeshStandardMaterial
  fur: THREE.MeshStandardMaterial
  furLight: THREE.MeshStandardMaterial
  furDark: THREE.MeshStandardMaterial
  furTailLight: THREE.MeshStandardMaterial
  furTailDark: THREE.MeshStandardMaterial
  furMask: THREE.MeshStandardMaterial
  steelDark: THREE.MeshStandardMaterial
  steelMid: THREE.MeshStandardMaterial
  steelRust: THREE.MeshStandardMaterial
  ironBlack: THREE.MeshStandardMaterial
  glass: THREE.MeshStandardMaterial
  brass: THREE.MeshStandardMaterial
  gold: THREE.MeshStandardMaterial
  goldDark: THREE.MeshStandardMaterial
  drumRed: THREE.MeshStandardMaterial
  drumBlue: THREE.MeshStandardMaterial
  drumRust: THREE.MeshStandardMaterial
  tin: THREE.MeshStandardMaterial
  dumpsterGreen: THREE.MeshStandardMaterial
  safetyOrange: THREE.MeshStandardMaterial
  coneWhite: THREE.MeshStandardMaterial
  fabricRed: THREE.MeshStandardMaterial
  fabricCream: THREE.MeshStandardMaterial
  fabricTeal: THREE.MeshStandardMaterial
  plush: THREE.MeshStandardMaterial
  lampFabric: THREE.MeshStandardMaterial
  ceramic: THREE.MeshStandardMaterial
  soil: THREE.MeshStandardMaterial
  leaf: THREE.MeshStandardMaterial
  leafDark: THREE.MeshStandardMaterial
  flowerPink: THREE.MeshStandardMaterial
  flowerYellow: THREE.MeshStandardMaterial
  eyeWhite: THREE.MeshStandardMaterial
  eyeDark: THREE.MeshStandardMaterial
  nose: THREE.MeshStandardMaterial
  lampAmber: THREE.MeshBasicMaterial
  neonAmber: THREE.MeshBasicMaterial
  neonCrimson: THREE.MeshBasicMaterial
  neonCyan: THREE.MeshBasicMaterial
  beaconRed: THREE.MeshBasicMaterial
  windowWarm: THREE.MeshBasicMaterial
  windowCool: THREE.MeshBasicMaterial
  windowDim: THREE.MeshBasicMaterial
  bulbWarm: THREE.MeshBasicMaterial
  headlightWhite: THREE.MeshBasicMaterial
  lanternGlow: THREE.MeshBasicMaterial
  spark: THREE.MeshBasicMaterial
}

export function createMaterials(lib: TextureLibrary): MaterialBank {
  return {
    concrete: textured(lib.concrete, 0xffffff, { metalness: 0.02, envMapIntensity: 1.05 }, 0.95, 0.38),
    concreteDark: textured(lib.concrete, 0x8794a1, { metalness: 0.02, envMapIntensity: 1.0 }, 0.95, 0.38),
    concreteTrim: textured(lib.concrete, 0x8f9aa8, { metalness: 0.02, envMapIntensity: 1.0 }, 0.95, 0.4),
    stuccoTeal: textured(lib.stuccoTeal, 0xffffff, {}, 0.8, 0.35),
    stuccoOchre: textured(lib.stuccoOchre, 0xffffff, {}, 0.8, 0.35),
    stuccoSlate: textured(lib.stuccoSlate, 0xffffff, {}, 0.8, 0.35),
    corrugated: textured(lib.corrugated, 0xffffff, { metalness: 0.35, envMapIntensity: 0.9 }, 1.0, 0.5),
    corrugatedTeal: textured(lib.corrugated, 0x8fb6bd, { metalness: 0.3, envMapIntensity: 0.9 }, 1.0, 0.5),
    hazard: textured(lib.hazard, 0xffffff, { metalness: 0.15 }, 0.75, 0.35),
    chrome: textured(lib.chrome, 0xffffff, { metalness: 1, envMapIntensity: 1.5 }, 0.55, 0.2),
    rubber: textured(lib.rubber, 0xffffff, { metalness: 0, envMapIntensity: 0.35 }, 1.25, 0.45),
    wood: textured(lib.wood, 0xffffff, { envMapIntensity: 0.6 }, 0.9, 0.45),
    fur: textured(lib.fur, 0xb4a99a, { envMapIntensity: 0.55 }, 0.9, 0.4),
    furLight: textured(lib.fur, 0xfff0d8, { envMapIntensity: 0.55 }, 0.85, 0.35),
    furDark: textured(lib.fur, 0x4f4c4d, { envMapIntensity: 0.45 }, 0.9, 0.36),
    furTailLight: textured(lib.fur, 0xe8dcc9, { envMapIntensity: 0.55 }, 0.9, 0.4),
    furTailDark: textured(lib.fur, 0x3d3d44, { envMapIntensity: 0.45 }, 0.9, 0.38),
    furMask: textured(lib.fur, 0x1d1e24, { envMapIntensity: 0.35 }, 0.85, 0.3),
    steelDark: std(0x222932, 0.48, 0.82, { envMapIntensity: 0.9 }),
    steelMid: std(0x4c5866, 0.5, 0.8, { envMapIntensity: 0.9 }),
    steelRust: std(0x7a4a2e, 0.82, 0.35),
    ironBlack: std(0x12151a, 0.58, 0.72),
    glass: std(0x0a1622, 0.08, 0.75, { envMapIntensity: 1.5 }),
    brass: std(0xa8793a, 0.32, 0.9, { envMapIntensity: 1.2 }),
    gold: std(0xffc24d, 0.19, 1.0, { envMapIntensity: 2.0, emissive: 0x2b1800, emissiveIntensity: 0.28 }),
    goldDark: std(0x9a671c, 0.3, 1.0, { envMapIntensity: 1.5 }),
    drumRed: std(0xa53f2a, 0.55, 0.55, { envMapIntensity: 0.9 }),
    drumBlue: std(0x285776, 0.52, 0.55, { envMapIntensity: 0.9 }),
    drumRust: std(0x8a5a38, 0.82, 0.35),
    tin: std(0x9aa3a8, 0.46, 0.82, { envMapIntensity: 1.0 }),
    dumpsterGreen: std(0x25463b, 0.62, 0.35),
    safetyOrange: std(0xf05a20, 0.62, 0.0),
    coneWhite: std(0xf1eadc, 0.5, 0.0, { emissive: 0x332f26, emissiveIntensity: 0.3 }),
    fabricRed: std(0x98322d, 0.92, 0.0),
    fabricCream: std(0xd8c7a7, 0.92, 0.0),
    fabricTeal: std(0x277079, 0.92, 0.0),
    plush: std(0x7d2433, 0.97, 0.0, { envMapIntensity: 0.35 }),
    lampFabric: std(0xf0d7ab, 0.9, 0.0, { emissive: 0xffa64c, emissiveIntensity: 0.65, side: THREE.DoubleSide }),
    ceramic: std(0xd9d0c0, 0.35, 0.0),
    soil: std(0x2e241c, 0.95, 0.0),
    leaf: std(0x3d6d3c, 0.88, 0.0),
    leafDark: std(0x264a31, 0.9, 0.0),
    flowerPink: std(0xdd6e8f, 0.72, 0.0),
    flowerYellow: std(0xe6b84a, 0.72, 0.0),
    eyeWhite: std(0xebe1c9, 0.32, 0.0),
    eyeDark: std(0x040405, 0.22, 0.05),
    nose: std(0x0b0a0c, 0.1, 0.25, { envMapIntensity: 1.2 }),
    lampAmber: hdr(5.2, 2.25, 0.58),
    neonAmber: hdr(5.0, 2.1, 0.45),
    neonCrimson: hdr(5.4, 0.38, 0.2),
    neonCyan: hdr(0.45, 2.6, 3.4),
    beaconRed: hdr(7.0, 0.24, 0.12),
    windowWarm: hdr(2.6, 1.15, 0.36),
    windowCool: hdr(0.62, 1.25, 2.15),
    windowDim: hdr(0.2, 0.3, 0.46),
    bulbWarm: hdr(5.6, 3.1, 1.1),
    headlightWhite: hdr(4.2, 3.6, 2.6),
    lanternGlow: hdr(4.2, 1.9, 0.55),
    spark: hdr(6.5, 3.0, 0.7),
  }
}

/* ------------------------------------------------------------------ */
/* Geometry helpers                                                    */
/* ------------------------------------------------------------------ */
export function tileBoxUV(geo: THREE.BufferGeometry, tile = 2.4): THREE.BufferGeometry {
  const pos = geo.attributes.position
  const nor = geo.attributes.normal
  const uv = geo.attributes.uv
  for (let i = 0; i < pos.count; i++) {
    const nx = Math.abs(nor.getX(i))
    const ny = Math.abs(nor.getY(i))
    const nz = Math.abs(nor.getZ(i))
    if (nx >= ny && nx >= nz) uv.setXY(i, pos.getZ(i) / tile, pos.getY(i) / tile)
    else if (ny >= nx && ny >= nz) uv.setXY(i, pos.getX(i) / tile, pos.getZ(i) / tile)
    else uv.setXY(i, pos.getX(i) / tile, pos.getY(i) / tile)
  }
  uv.needsUpdate = true
  return geo
}

export function tileCylinderUV(geo: THREE.BufferGeometry, repeatU = 2, repeatV = 1): THREE.BufferGeometry {
  const uv = geo.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * repeatU, uv.getY(i) * repeatV)
  uv.needsUpdate = true
  return geo
}

export function boxMesh(
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  tile = 2.4,
  cast = true,
  receive = true,
): THREE.Mesh {
  const geo = new THREE.BoxGeometry(w, h, d)
  if (tile > 0) tileBoxUV(geo, tile)
  const m = new THREE.Mesh(geo, mat)
  m.position.set(x, y, z)
  m.castShadow = cast
  m.receiveShadow = receive
  return m
}

export function meshOf(geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0, cast = true, receive = true): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat)
  m.position.set(x, y, z)
  m.castShadow = cast
  m.receiveShadow = receive
  return m
}

export function tubeBetween(a: THREE.Vector3, b: THREE.Vector3, radius: number, mat: THREE.Material, radial = 7): THREE.Mesh {
  const dir = new THREE.Vector3().subVectors(b, a)
  const len = dir.length()
  const geo = new THREE.CylinderGeometry(radius, radius, len, radial, 1)
  const m = new THREE.Mesh(geo, mat)
  m.position.copy(a).add(b).multiplyScalar(0.5)
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize())
  m.castShadow = true
  m.receiveShadow = true
  return m
}

function V(x: number, y: number, z: number): THREE.Vector3 {
  return new THREE.Vector3(x, y, z)
}

/* ------------------------------------------------------------------ */
/* Street lamp                                                         */
/* ------------------------------------------------------------------ */
export function createStreetLamp(mats: MaterialBank, height = 5.2): THREE.Group {
  const g = new THREE.Group()
  g.name = 'StreetLamp'
  const base = meshOf(new THREE.CylinderGeometry(0.2, 0.28, 0.55, 10), mats.ironBlack, 0, 0.275, 0)
  g.add(base)
  const pole = meshOf(new THREE.CylinderGeometry(0.065, 0.09, height - 0.55, 10), mats.ironBlack, 0, 0.55 + (height - 0.55) / 2, 0)
  g.add(pole)
  for (const y of [0.62, height * 0.52, height - 0.45]) {
    g.add(meshOf(new THREE.TorusGeometry(0.105, 0.022, 6, 12), mats.brass, 0, y, 0).rotateX(Math.PI / 2))
  }
  const armCurve = new THREE.CatmullRomCurve3([
    V(0, height - 0.45, 0),
    V(0, height + 0.05, 0.1),
    V(0, height + 0.25, 0.55),
    V(0, height + 0.18, 1.12),
    V(0, height + 0.02, 1.38),
  ])
  const arm = meshOf(new THREE.TubeGeometry(armCurve, 16, 0.06, 7, false), mats.ironBlack)
  g.add(arm)
  const shade = meshOf(new THREE.ConeGeometry(0.42, 0.3, 14, 1, true), mats.steelDark, 0, height + 0.02, 1.38)
  g.add(shade)
  const bulb = meshOf(new THREE.SphereGeometry(0.21, 14, 10), mats.lampAmber, 0, height - 0.12, 1.38, false, false)
  g.add(bulb)
  const cap = meshOf(new THREE.SphereGeometry(0.06, 8, 6), mats.brass, 0, height + 0.19, 1.38, false, false)
  g.add(cap)
  g.userData.lampHead = bulb
  return g
}

/* ------------------------------------------------------------------ */
/* Construction crane                                                  */
/* ------------------------------------------------------------------ */
export function createCrane(mats: MaterialBank, height = 34, jibLength = 17): THREE.Group {
  const g = new THREE.Group()
  g.name = 'ConstructionCrane'
  const half = 0.75
  const corners: [number, number][] = [
    [-half, -half],
    [half, -half],
    [half, half],
    [-half, half],
  ]
  for (const [x, z] of corners) g.add(boxMesh(0.13, height, 0.13, mats.steelRust, x, height / 2, z, 0))
  const levels = Math.floor(height / 2.8)
  for (let i = 1; i <= levels; i++) {
    const y = (i / (levels + 1)) * height
    for (let c = 0; c < 4; c++) {
      const a = corners[c]
      const b = corners[(c + 1) % 4]
      g.add(tubeBetween(V(a[0], y, a[1]), V(b[0], y, b[1]), 0.045, mats.steelRust, 6))
      if (i % 2 === 0) {
        const y0 = ((i - 1) / (levels + 1)) * height
        const flip = c % 2 === 0
        g.add(tubeBetween(V(flip ? a[0] : b[0], y0, flip ? a[1] : b[1]), V(flip ? b[0] : a[0], y, flip ? b[1] : a[1]), 0.038, mats.steelRust, 6))
      }
    }
  }
  const slewY = height
  g.add(boxMesh(2.3, 0.26, 2.3, mats.steelMid, 0, slewY + 0.1, 0, 0))
  g.add(meshOf(new THREE.CylinderGeometry(0.85, 0.95, 0.5, 16), mats.steelDark, 0, slewY + 0.45, 0))
  // Operator cab
  const cab = new THREE.Group()
  cab.position.set(0.2, slewY + 0.95, 1.35)
  cab.add(boxMesh(1.15, 1.3, 1.1, mats.steelMid, 0, 0, 0, 0))
  const glass = boxMesh(0.98, 0.78, 0.05, mats.glass, 0, 0.12, 0.57, 0, false, false)
  cab.add(glass)
  cab.add(boxMesh(0.05, 0.7, 0.85, mats.glass, 0.6, 0.12, 0, 0, false, false))
  g.add(cab)

  const jibY = slewY + 0.85
  const topY = slewY + 2.65
  const step = jibLength / 10
  for (let s = -1; s <= 1; s += 2) {
    g.add(tubeBetween(V(0, jibY, s * 0.48), V(jibLength, jibY, s * 0.48), 0.065, mats.steelRust))
  }
  g.add(tubeBetween(V(0.4, topY, 0), V(jibLength - 0.5, topY, 0), 0.06, mats.steelRust))
  for (let i = 0; i < 10; i++) {
    const x0 = i * step
    const x1 = (i + 1) * step
    g.add(tubeBetween(V(x1, jibY, i % 2 === 0 ? 0.48 : -0.48), V(x1, topY, 0), 0.032, mats.steelRust, 5))
    g.add(tubeBetween(V(x0, jibY, i % 2 === 0 ? -0.48 : 0.48), V(x1, jibY, i % 2 === 0 ? 0.48 : -0.48), 0.035, mats.steelRust, 5))
  }
  // Counter jib and counterweights
  g.add(boxMesh(6.0, 0.24, 1.85, mats.steelMid, -3.1, jibY, 0, 0))
  g.add(boxMesh(1.35, 1.55, 1.75, mats.concreteDark, -5.25, jibY - 0.88, 0, 1.6))
  g.add(boxMesh(1.2, 1.25, 1.7, mats.concreteDark, -3.85, jibY - 0.72, 0, 1.6))
  // A-frame and tie bars
  g.add(tubeBetween(V(0, slewY + 0.6, 0), V(0, topY + 1.3, 0), 0.085, mats.steelRust))
  g.add(tubeBetween(V(0, topY + 1.2, 0), V(jibLength * 0.55, topY, 0), 0.028, mats.steelDark, 5))
  g.add(tubeBetween(V(0, topY + 1.2, 0), V(jibLength * 0.92, topY, 0), 0.028, mats.steelDark, 5))
  g.add(tubeBetween(V(0, topY + 1.2, 0), V(-5.0, jibY + 0.3, 0), 0.032, mats.steelDark, 5))
  // Trolley, cable and hook block
  const trolleyX = jibLength * 0.62
  g.add(boxMesh(0.85, 0.22, 1.25, mats.steelDark, trolleyX, jibY - 0.17, 0, 0))
  const cableLen = 10.5
  const hookY = jibY - cableLen
  g.add(tubeBetween(V(trolleyX - 0.14, jibY - 0.25, 0), V(trolleyX - 0.14, hookY, 0), 0.026, mats.ironBlack, 5))
  g.add(tubeBetween(V(trolleyX + 0.14, jibY - 0.25, 0), V(trolleyX + 0.14, hookY, 0), 0.026, mats.ironBlack, 5))
  g.add(boxMesh(0.5, 0.55, 0.4, mats.hazard, trolleyX, hookY - 0.15, 0, 1.0))
  const hook = meshOf(new THREE.TorusGeometry(0.22, 0.055, 7, 16, Math.PI * 1.35), mats.steelDark, trolleyX, hookY - 0.58, 0)
  hook.rotation.z = Math.PI
  g.add(hook)
  // Beacon at the peak
  const beacon = meshOf(new THREE.SphereGeometry(0.17, 12, 8), mats.beaconRed, 0, topY + 1.48, 0, false, false)
  g.add(beacon)
  g.add(meshOf(new THREE.CylinderGeometry(0.11, 0.14, 0.2, 8), mats.ironBlack, 0, topY + 1.31, 0))
  g.userData.beacon = beacon
  g.userData.trolleyX = trolleyX
  g.userData.hookY = hookY
  g.userData.topY = topY
  g.userData.beaconY = topY + 1.48
  g.userData.jibY = jibY
  return g
}

/* ------------------------------------------------------------------ */
/* AC unit, flower box, railings                                       */
/* ------------------------------------------------------------------ */
export function createACUnit(mats: MaterialBank): THREE.Group {
  const g = new THREE.Group()
  g.name = 'ACUnit'
  g.add(boxMesh(0.95, 0.62, 0.48, mats.concreteTrim, 0, 0, 0, 0))
  g.add(boxMesh(0.86, 0.5, 0.04, mats.steelDark, 0, 0, 0.25, 0, false, false))
  const grille = meshOf(new THREE.TorusGeometry(0.19, 0.018, 5, 20), mats.steelMid, -0.16, 0, 0.275, false, false)
  g.add(grille)
  for (let i = 0; i < 4; i++) {
    const fan = boxMesh(0.34, 0.025, 0.02, mats.steelMid, -0.16, 0, 0.282, 0, false, false)
    fan.rotation.z = (i * Math.PI) / 4
    g.add(fan)
  }
  for (let i = 0; i < 4; i++) g.add(boxMesh(0.36, 0.016, 0.02, mats.steelDark, 0.27, -0.18 + i * 0.11, 0.275, 0, false, false))
  const pipe = meshOf(new THREE.CylinderGeometry(0.025, 0.025, 0.65, 6), mats.steelRust, 0.4, -0.45, -0.1)
  g.add(pipe)
  return g
}

export function createFlowerBox(mats: MaterialBank): THREE.Group {
  const g = new THREE.Group()
  g.name = 'FlowerBox'
  g.add(boxMesh(1.15, 0.26, 0.32, mats.wood, 0, 0, 0, 0.8))
  for (let i = 0; i < 5; i++) {
    const x = -0.44 + i * 0.22
    const leaf = meshOf(new THREE.IcosahedronGeometry(0.13 + (i % 2) * 0.035, 1), i % 2 ? mats.leaf : mats.leafDark, x, 0.2 + (i % 3) * 0.025, 0.02)
    g.add(leaf)
    const flower = meshOf(new THREE.SphereGeometry(0.045, 7, 6), i % 2 ? mats.flowerPink : mats.flowerYellow, x + 0.03, 0.31 + (i % 2) * 0.04, 0.09, false, false)
    g.add(flower)
  }
  return g
}

export function createRailing(mats: MaterialBank, length: number, posts = 4, height = 0.82): THREE.Group {
  const g = new THREE.Group()
  g.name = 'Railing'
  for (let i = 0; i < posts; i++) {
    const x = posts === 1 ? 0 : -length / 2 + (i / (posts - 1)) * length
    g.add(boxMesh(0.055, height, 0.055, mats.steelDark, x, height / 2, 0, 0))
  }
  g.add(boxMesh(length + 0.06, 0.055, 0.07, mats.steelMid, 0, height, 0, 0))
  g.add(boxMesh(length, 0.04, 0.04, mats.steelDark, 0, height * 0.52, 0, 0))
  return g
}

/* ------------------------------------------------------------------ */
/* Shipping container                                                  */
/* ------------------------------------------------------------------ */
export function createShippingContainer(
  mats: MaterialBank,
  width: number,
  length: number,
  height: number,
  bodyMat: THREE.Material = mats.corrugatedTeal,
): THREE.Group {
  const g = new THREE.Group()
  g.name = 'ShippingContainer'
  g.add(boxMesh(width, height, length, bodyMat, 0, height / 2, 0, 1.5))
  // Vertical corrugation ribs on the long sides.
  const ribs = Math.max(5, Math.floor(length / 0.55))
  for (let i = 0; i < ribs; i++) {
    const z = -length / 2 + 0.3 + (i / (ribs - 1)) * (length - 0.6)
    for (const side of [-1, 1]) {
      g.add(boxMesh(0.05, height * 0.82, 0.11, bodyMat, side * (width / 2 + 0.04), height / 2, z, 0))
    }
  }
  // Corner posts and top/bottom rails.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      g.add(boxMesh(0.14, height + 0.06, 0.14, mats.steelDark, sx * (width / 2), height / 2, sz * (length / 2), 0))
      g.add(boxMesh(0.2, 0.16, 0.2, mats.steelRust, sx * (width / 2), height - 0.02, sz * (length / 2), 0))
    }
    g.add(boxMesh(0.12, 0.14, length + 0.08, mats.steelDark, sx * (width / 2), height - 0.06, 0, 0))
    g.add(boxMesh(0.12, 0.14, length + 0.08, mats.steelDark, sx * (width / 2), 0.08, 0, 0))
  }
  // Doors at the +Z end.
  const doorW = width / 2 - 0.08
  for (const side of [-1, 1]) {
    g.add(boxMesh(doorW, height - 0.3, 0.08, bodyMat, side * (doorW / 2 + 0.03), height / 2, length / 2 + 0.05, 1.2))
    for (const bx of [-0.22, 0.18]) {
      g.add(meshOf(new THREE.CylinderGeometry(0.026, 0.026, height - 0.45, 6), mats.steelMid, side * (doorW / 2 + 0.03) + bx, height / 2, length / 2 + 0.13, false, false))
    }
  }
  return g
}

/* ------------------------------------------------------------------ */
/* Scaffolding frame                                                   */
/* ------------------------------------------------------------------ */
export function createScaffoldFrame(mats: MaterialBank, width: number, depth: number, height: number, extend = 2.2): THREE.Group {
  const g = new THREE.Group()
  g.name = 'ScaffoldFrame'
  const hw = width / 2 - 0.12
  const hd = depth / 2 - 0.12
  const tube = 0.036
  const corners: [number, number][] = [
    [-hw, -hd],
    [hw, -hd],
    [hw, hd],
    [-hw, hd],
  ]
  for (const [x, z] of corners) {
    g.add(tubeBetween(V(x, -height, z), V(x, extend, z), tube * 1.15, mats.steelMid, 7))
    g.add(boxMesh(0.16, 0.05, 0.16, mats.steelDark, x, -height, z, 0))
  }
  const levels = Math.max(1, Math.round((height + extend) / 1.9))
  for (let i = 0; i <= levels; i++) {
    const y = -height + (i / levels) * (height + extend)
    for (let c = 0; c < 4; c++) {
      const a = corners[c]
      const b = corners[(c + 1) % 4]
      g.add(tubeBetween(V(a[0], y, a[1]), V(b[0], y, b[1]), tube, mats.steelMid, 6))
    }
    if (i < levels) {
      const y1 = -height + ((i + 1) / levels) * (height + extend)
      for (let c = 0; c < 4; c++) {
        const a = corners[c]
        const b = corners[(c + 1) % 4]
        const flip = (i + c) % 2 === 0
        g.add(tubeBetween(V(flip ? a[0] : b[0], y, flip ? a[1] : b[1]), V(flip ? b[0] : a[0], y1, flip ? b[1] : a[1]), tube * 0.85, mats.steelRust, 6))
      }
    }
  }
  // Toe boards and upper guard rails above the deck.
  for (const [a, b] of [
    [corners[0], corners[1]],
    [corners[1], corners[2]],
  ]) {
    const mx = (a[0] + b[0]) / 2
    const mz = (a[1] + b[1]) / 2
    const alongX = Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1])
    const len = Math.hypot(b[0] - a[0], b[1] - a[1])
    g.add(boxMesh(alongX ? len : 0.045, 0.16, alongX ? 0.045 : len, mats.steelRust, mx, 0.1, mz, 0))
    g.add(boxMesh(alongX ? len : 0.045, 0.045, alongX ? 0.045 : len, mats.steelMid, mx, 0.92, mz, 0))
  }
  return g
}

/* ------------------------------------------------------------------ */
/* Steel I-beam                                                        */
/* ------------------------------------------------------------------ */
export function createIBeam(mats: MaterialBank, length: number, height = 0.34, width = 0.24, hazardEnds = true): THREE.Group {
  const g = new THREE.Group()
  g.name = 'IBeam'
  g.add(boxMesh(width, 0.045, length, mats.steelDark, 0, height / 2, 0, 0))
  g.add(boxMesh(width, 0.045, length, mats.steelDark, 0, -height / 2, 0, 0))
  g.add(boxMesh(0.055, height, length, mats.steelRust, 0, 0, 0, 0))
  if (hazardEnds) {
    g.add(boxMesh(width + 0.02, height + 0.015, 0.55, mats.hazard, 0, 0, length / 2 - 0.3, 0.8))
    g.add(boxMesh(width + 0.02, height + 0.015, 0.55, mats.hazard, 0, 0, -length / 2 + 0.3, 0.8))
  }
  return g
}

/* ------------------------------------------------------------------ */
/* Courtyard props                                                     */
/* ------------------------------------------------------------------ */
export function createDumpster(mats: MaterialBank): THREE.Group {
  const g = new THREE.Group()
  g.name = 'Dumpster'
  const body = boxMesh(2.2, 1.15, 1.25, mats.dumpsterGreen, 0, 0.88, 0, 0)
  body.rotation.x = -0.08
  g.add(body)
  const lid = boxMesh(2.3, 0.1, 1.36, mats.dumpsterGreen, 0, 1.49, -0.05, 0)
  lid.rotation.x = -0.17
  g.add(lid)
  for (const sx of [-0.95, 0.95]) {
    for (const sz of [-0.48, 0.48]) {
      const wheel = meshOf(new THREE.CylinderGeometry(0.14, 0.14, 0.09, 10), mats.rubber, sx, 0.16, sz)
      wheel.rotation.z = Math.PI / 2
      g.add(wheel)
    }
  }
  for (const x of [-0.72, 0, 0.72]) g.add(boxMesh(0.07, 1.0, 1.31, mats.steelDark, x, 0.88, 0, 0))
  g.add(boxMesh(2.0, 0.08, 0.08, mats.steelDark, 0, 1.28, 0.68, 0))
  return g
}

export function createManhole(mats: MaterialBank): THREE.Group {
  const g = new THREE.Group()
  g.name = 'Manhole'
  g.add(meshOf(new THREE.CylinderGeometry(0.62, 0.62, 0.035, 24), mats.steelDark, 0, 0.02, 0, false, true))
  g.add(meshOf(new THREE.TorusGeometry(0.5, 0.025, 6, 24), mats.steelMid, 0, 0.045, 0, false, true).rotateX(Math.PI / 2))
  g.add(meshOf(new THREE.TorusGeometry(0.3, 0.022, 6, 20), mats.steelMid, 0, 0.045, 0, false, true).rotateX(Math.PI / 2))
  g.add(boxMesh(0.85, 0.025, 0.05, mats.steelMid, 0, 0.052, 0, 0, false, true))
  return g
}

export function createAwning(mats: MaterialBank, width: number, depth = 1.35, mat: THREE.Material = mats.fabricRed): THREE.Group {
  const g = new THREE.Group()
  g.name = 'Awning'
  const stripes = 7
  for (let i = 0; i < stripes; i++) {
    const x = -width / 2 + (i + 0.5) * (width / stripes)
    const stripe = boxMesh(width / stripes - 0.015, 0.045, depth, i % 2 === 0 ? mat : mats.fabricCream, x, 0, depth / 2, 0)
    stripe.rotation.x = 0.2
    g.add(stripe)
  }
  g.add(tubeBetween(V(-width / 2, -0.45, 0), V(-width / 2, -0.14, depth), 0.035, mats.ironBlack, 6))
  g.add(tubeBetween(V(width / 2, -0.45, 0), V(width / 2, -0.14, depth), 0.035, mats.ironBlack, 6))
  g.add(tubeBetween(V(-width / 2, -0.14, depth), V(width / 2, -0.14, depth), 0.035, mats.ironBlack, 6))
  return g
}

export function createWaterTower(mats: MaterialBank, scale = 1): THREE.Group {
  const g = new THREE.Group()
  g.name = 'WaterTower'
  const legH = 4.2
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    g.add(tubeBetween(V(x, 0, z), V(x * 0.82, legH, z * 0.82), 0.09, mats.steelRust, 7))
  }
  for (let i = 0; i < 2; i++) {
    const y = 1.4 + i * 1.5
    g.add(tubeBetween(V(-1 + i * 0.06, y, -1 + i * 0.06), V(1 - i * 0.06, y, -1 + i * 0.06), 0.04, mats.steelDark, 5))
    g.add(tubeBetween(V(1 - i * 0.06, y, 1 - i * 0.06), V(-1 + i * 0.06, y, 1 - i * 0.06), 0.04, mats.steelDark, 5))
  }
  const tank = meshOf(tileCylinderUV(new THREE.CylinderGeometry(1.65, 1.65, 4.0, 18), 5, 2), mats.wood, 0, legH + 2.0, 0)
  g.add(tank)
  for (const y of [legH + 0.35, legH + 1.45, legH + 2.55, legH + 3.62]) {
    g.add(meshOf(new THREE.TorusGeometry(1.67, 0.055, 6, 24), mats.steelDark, 0, y, 0).rotateX(Math.PI / 2))
  }
  const roof = meshOf(new THREE.ConeGeometry(1.95, 1.25, 18), mats.corrugated, 0, legH + 4.6, 0)
  g.add(roof)
  g.add(meshOf(new THREE.SphereGeometry(0.13, 8, 6), mats.steelDark, 0, legH + 5.28, 0))
  g.scale.setScalar(scale)
  return g
}

/* ------------------------------------------------------------------ */
/* Cloudline set dressing                                              */
/* ------------------------------------------------------------------ */
export function createMonolith(mats: MaterialBank, width: number, depth: number, height: number): THREE.Group {
  const g = new THREE.Group()
  g.name = 'Monolith'
  g.add(boxMesh(width, height, depth, mats.concrete, 0, height / 2, 0, 3.2))
  g.add(boxMesh(width * 0.42, height + 3, depth * 1.1, mats.concreteDark, 0, height / 2 + 1.5, 0, 3.2))
  for (let i = 0; i < 3; i++) {
    const z = -depth / 2 - 0.2 + i * 0.25
    g.add(boxMesh(width * 0.07, height, 0.35, mats.concreteTrim, -width * 0.32 + i * width * 0.03, height / 2, z + i * 0.28, 2.4))
  }
  // A row of dim slit windows near the crown.
  for (let i = 0; i < 3; i++) {
    g.add(boxMesh(0.22, 2.2, 0.06, i === 1 ? mats.windowWarm : mats.windowDim, -width * 0.24 + i * width * 0.24, height * 0.74, depth / 2 + 0.04, 0, false, false))
  }
  g.add(boxMesh(width * 1.12, 0.45, depth * 1.12, mats.concreteTrim, 0, height, 0, 2.4))
  return g
}

export function createWindTurbine(mats: MaterialBank, towerHeight = 30, bladeLength = 11): THREE.Group {
  const g = new THREE.Group()
  g.name = 'WindTurbine'
  const tower = meshOf(new THREE.CylinderGeometry(0.55, 1.25, towerHeight, 14), mats.concreteDark, 0, towerHeight / 2, 0)
  g.add(tower)
  g.add(meshOf(new THREE.CylinderGeometry(1.55, 1.8, 1.0, 14), mats.concreteTrim, 0, 0.5, 0))
  for (let i = 1; i <= 3; i++) {
    g.add(meshOf(new THREE.TorusGeometry(1.25 - i * 0.15, 0.05, 5, 16), mats.steelDark, 0, i * towerHeight * 0.24, 0).rotateX(Math.PI / 2))
  }
  const nacelle = boxMesh(1.3, 1.25, 2.8, mats.concreteTrim, 0, towerHeight + 0.25, -0.25, 0)
  g.add(nacelle)
  g.add(boxMesh(1.0, 0.16, 0.16, mats.beaconRed, 0, towerHeight + 1.0, -0.9, 0, false, false))
  const rotor = new THREE.Group()
  rotor.position.set(0, towerHeight + 0.25, 1.25)
  const hub = meshOf(new THREE.ConeGeometry(0.52, 0.95, 14), mats.concreteTrim, 0, 0, 0.25)
  hub.rotation.x = Math.PI / 2
  rotor.add(hub)
  for (let i = 0; i < 3; i++) {
    const blade = new THREE.Group()
    blade.rotation.z = (i / 3) * Math.PI * 2
    const b = boxMesh(0.72, bladeLength, 0.12, mats.concreteTrim, 0, bladeLength / 2 + 0.45, 0, 0)
    b.scale.x = 0.8
    blade.add(b)
    const tip = boxMesh(0.5, 1.2, 0.14, mats.hazard, 0, bladeLength + 0.1, 0, 0.9)
    blade.add(tip)
    rotor.add(blade)
  }
  g.add(rotor)
  g.userData.rotor = rotor
  return g
}

/* ------------------------------------------------------------------ */
/* Neon signs                                                          */
/* ------------------------------------------------------------------ */
export function createNeonSign(text: string, colorCss: string, width = 3.2, height = 0.85, hdr = 3.0): THREE.Group {
  const g = new THREE.Group()
  g.name = `NeonSign:${text}`
  const canvas = document.createElement('canvas')
  canvas.width = 768
  canvas.height = 192
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, 768, 192)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = '900 128px "Arial Narrow", "Helvetica Neue", Arial, sans-serif'
  ctx.lineJoin = 'round'
  ctx.shadowColor = colorCss
  ctx.shadowBlur = 34
  ctx.strokeStyle = colorCss
  ctx.lineWidth = 9
  for (let i = 0; i < 3; i++) ctx.strokeText(text, 384, 102)
  ctx.shadowBlur = 12
  ctx.fillStyle = '#fff6e6'
  ctx.fillText(text, 384, 102)
  ctx.shadowBlur = 0
  ctx.globalAlpha = 0.25
  ctx.fillStyle = colorCss
  ctx.fillText(text, 384, 102)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    color: new THREE.Color().setRGB(hdr, hdr, hdr),
    side: THREE.DoubleSide,
  })
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat)
  plane.position.z = 0.05
  plane.renderOrder = 2
  g.add(plane)
  g.add(boxMesh(width + 0.22, height + 0.2, 0.07, new THREE.MeshStandardMaterial({ color: 0x0e1116, roughness: 0.65, metalness: 0.6 }), 0, 0, -0.015, 0))
  // Thin support frame behind the sign.
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x1c2229, roughness: 0.6, metalness: 0.6 })
  g.add(boxMesh(width + 0.3, 0.05, 0.05, frameMat, 0, height / 2 + 0.1, 0.02, 0))
  g.add(boxMesh(width + 0.3, 0.05, 0.05, frameMat, 0, -height / 2 - 0.1, 0.02, 0))
  g.userData.material = mat
  return g
}

/* ------------------------------------------------------------------ */
/* Summit set                                                          */
/* ------------------------------------------------------------------ */
export function createArmchair(mats: MaterialBank): THREE.Group {
  const g = new THREE.Group()
  g.name = 'PlushArmchair'
  const cushion = (w: number, h: number, d: number, r: number, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 4, r), mats.plush)
    m.position.set(x, y, z)
    m.castShadow = true
    m.receiveShadow = true
    return m
  }
  g.add(cushion(1.22, 0.3, 1.04, 0.1, 0, 0.52, 0.02))
  g.add(cushion(1.14, 0.16, 0.96, 0.075, 0, 0.72, 0.08))
  const back = cushion(1.24, 1.16, 0.32, 0.13, 0, 1.2, -0.44)
  back.rotation.x = -0.13
  g.add(back)
  for (const side of [-1, 1]) {
    g.add(cushion(0.28, 0.56, 1.06, 0.12, side * 0.7, 0.78, 0.0))
    const roll = meshOf(new THREE.CylinderGeometry(0.17, 0.17, 1.05, 16), mats.plush, side * 0.7, 1.05, 0.0)
    roll.rotation.x = Math.PI / 2
    g.add(roll)
    for (const z of [-0.36, 0.36]) {
      g.add(meshOf(new THREE.CylinderGeometry(0.045, 0.035, 0.25, 8), mats.wood, side * 0.5, 0.125, z))
    }
  }
  // Tufted buttons on the backrest.
  for (let ix = -1; ix <= 1; ix++) {
    for (let iy = 0; iy < 3; iy++) {
      const y = 0.96 + iy * 0.3
      const z = -0.26 - (y - 0.9) * 0.13
      g.add(meshOf(new THREE.SphereGeometry(0.036, 8, 6), mats.goldDark, ix * 0.34, y, z, false, false))
    }
  }
  g.add(boxMesh(1.16, 0.22, 0.92, mats.wood, 0, 0.31, 0.0, 0.9))
  return g
}

export function createGoldenTrashCan(mats: MaterialBank): THREE.Group {
  const g = new THREE.Group()
  g.name = 'GoldenTrashCan'
  const body = meshOf(new THREE.CylinderGeometry(0.35, 0.27, 0.74, 28, 1, true), mats.gold, 0, 0.4, 0)
  ;(body.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide
  g.add(body)
  g.add(meshOf(new THREE.CylinderGeometry(0.27, 0.27, 0.035, 28), mats.goldDark, 0, 0.035, 0))
  g.add(meshOf(new THREE.CylinderGeometry(0.35, 0.35, 0.035, 28), mats.goldDark, 0, 0.76, 0, false, true))
  for (const y of [0.05, 0.26, 0.48, 0.73]) {
    g.add(meshOf(new THREE.TorusGeometry(y > 0.6 ? 0.352 : 0.29 + y * 0.09, 0.022, 8, 32), mats.gold, 0, y, 0).rotateX(Math.PI / 2))
  }
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2
    const rib = boxMesh(0.028, 0.66, 0.035, mats.gold, Math.sin(a) * 0.31, 0.4, Math.cos(a) * 0.31, 0)
    rib.rotation.y = a
    rib.rotation.z = Math.sin(a) * -0.035
    rib.castShadow = false
    g.add(rib)
  }
  const lid = new THREE.Group()
  lid.position.set(0.08, 0.83, 0.0)
  lid.rotation.z = 0.16
  lid.add(meshOf(new THREE.CylinderGeometry(0.39, 0.36, 0.08, 28), mats.gold, 0, 0, 0))
  lid.add(meshOf(new THREE.TorusGeometry(0.385, 0.028, 8, 30), mats.goldDark, 0, 0.02, 0).rotateX(Math.PI / 2))
  lid.add(meshOf(new THREE.SphereGeometry(0.075, 12, 8), mats.gold, 0, 0.095, 0))
  lid.add(meshOf(new THREE.CylinderGeometry(0.035, 0.045, 0.08, 8), mats.goldDark, 0, 0.05, 0))
  g.add(lid)
  for (const side of [-1, 1]) {
    const handle = meshOf(new THREE.TorusGeometry(0.13, 0.032, 8, 18, Math.PI), mats.gold, side * 0.35, 0.58, 0)
    handle.rotation.y = Math.PI / 2
    handle.rotation.z = side * 0.2
    g.add(handle)
  }
  return g
}

export function createFloorLamp(mats: MaterialBank): THREE.Group {
  const g = new THREE.Group()
  g.name = 'VintageFloorLamp'
  g.add(meshOf(new THREE.CylinderGeometry(0.26, 0.31, 0.055, 24), mats.brass, 0, 0.03, 0))
  g.add(meshOf(new THREE.CylinderGeometry(0.17, 0.23, 0.07, 18), mats.brass, 0, 0.09, 0))
  g.add(meshOf(new THREE.CylinderGeometry(0.026, 0.034, 1.86, 12), mats.brass, 0, 1.02, 0))
  for (const y of [0.55, 1.15, 1.68]) {
    g.add(meshOf(new THREE.SphereGeometry(0.052, 10, 8), mats.brass, 0, y, 0))
  }
  const shade = meshOf(new THREE.CylinderGeometry(0.24, 0.47, 0.5, 24, 1, true), mats.lampFabric, 0, 2.14, 0, false, false)
  g.add(shade)
  g.add(meshOf(new THREE.TorusGeometry(0.24, 0.015, 6, 24), mats.brass, 0, 2.39, 0).rotateX(Math.PI / 2))
  g.add(meshOf(new THREE.TorusGeometry(0.47, 0.018, 6, 28), mats.brass, 0, 1.89, 0).rotateX(Math.PI / 2))
  const bulb = meshOf(new THREE.SphereGeometry(0.135, 14, 10), mats.bulbWarm, 0, 2.02, 0, false, false)
  g.add(bulb)
  // Short hanging fringe beads around the shade rim.
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2
    const bead = meshOf(new THREE.SphereGeometry(0.022, 5, 4), mats.brass, Math.sin(a) * 0.475, 1.84, Math.cos(a) * 0.475, false, false)
    g.add(bead)
  }
  g.userData.lampHead = bulb
  return g
}

export function createSummitSet(mats: MaterialBank): THREE.Group {
  const g = new THREE.Group()
  g.name = 'SummitSet'
  const chair = createArmchair(mats)
  chair.position.set(-2.25, 0, -1.9)
  chair.rotation.y = 0.42
  g.add(chair)
  const lamp = createFloorLamp(mats)
  lamp.position.set(-0.62, 0, -2.55)
  g.add(lamp)
  const can = createGoldenTrashCan(mats)
  can.position.set(1.75, 0, -2.0)
  can.rotation.y = 0.5
  g.add(can)
  // A small brass side table for the deadpan little scene.
  const table = new THREE.Group()
  table.position.set(-1.22, 0, -1.25)
  table.add(meshOf(new THREE.CylinderGeometry(0.36, 0.36, 0.04, 20), mats.brass, 0, 0.58, 0))
  table.add(meshOf(new THREE.CylinderGeometry(0.03, 0.04, 0.58, 8), mats.brass, 0, 0.29, 0))
  table.add(meshOf(new THREE.CylinderGeometry(0.22, 0.26, 0.035, 16), mats.brass, 0, 0.02, 0))
  table.add(meshOf(new THREE.CylinderGeometry(0.075, 0.06, 0.13, 12), mats.ceramic, 0.1, 0.67, 0.05))
  g.add(table)
  g.userData.lampHead = lamp.userData.lampHead
  g.userData.goldCan = can
  return g
}

/* ------------------------------------------------------------------ */
/* Checkpoint lantern                                                  */
/* ------------------------------------------------------------------ */
export function createLantern(mats: MaterialBank): THREE.Group {
  const g = new THREE.Group()
  g.name = 'CheckpointLantern'
  g.add(boxMesh(0.34, 0.14, 0.34, mats.concreteTrim, 0, 0.07, 0, 0))
  g.add(meshOf(new THREE.CylinderGeometry(0.045, 0.065, 2.25, 9), mats.ironBlack, 0, 1.2, 0))
  const armCurve = new THREE.CatmullRomCurve3([V(0, 2.3, 0), V(0, 2.52, 0.05), V(0, 2.58, 0.3), V(0, 2.44, 0.48)])
  g.add(meshOf(new THREE.TubeGeometry(armCurve, 12, 0.032, 6, false), mats.ironBlack))
  const cage = new THREE.Group()
  cage.position.set(0, 2.08, 0.48)
  const glowMat = mats.lanternGlow.clone()
  glowMat.color.setRGB(0.16, 0.13, 0.1)
  const glow = meshOf(new THREE.SphereGeometry(0.145, 14, 10), glowMat, 0, 0, 0, false, false)
  cage.add(glow)
  cage.add(meshOf(new THREE.ConeGeometry(0.2, 0.16, 8), mats.ironBlack, 0, 0.24, 0))
  cage.add(meshOf(new THREE.CylinderGeometry(0.16, 0.18, 0.06, 8), mats.ironBlack, 0, -0.22, 0))
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2
    cage.add(boxMesh(0.022, 0.38, 0.022, mats.ironBlack, Math.sin(a) * 0.155, 0, Math.cos(a) * 0.155, 0, false, false))
  }
  g.add(cage)
  g.userData.glowMaterial = glowMat
  g.userData.lampHead = glow
  return g
}

/* ------------------------------------------------------------------ */
/* Loose rigid-body clutter                                            */
/* ------------------------------------------------------------------ */
export function createOilDrum(mats: MaterialBank, variant = 0): THREE.Group {
  const g = new THREE.Group()
  g.name = 'OilDrum'
  const bodyMat = variant % 3 === 0 ? mats.drumRed : variant % 3 === 1 ? mats.drumBlue : mats.drumRust
  const body = meshOf(tileCylinderUV(new THREE.CylinderGeometry(0.36, 0.36, 0.95, 20, 1, false), 2, 1), bodyMat, 0, 0, 0)
  g.add(body)
  for (const y of [-0.45, 0.45]) g.add(meshOf(new THREE.TorusGeometry(0.362, 0.024, 7, 22), mats.steelDark, 0, y, 0).rotateX(Math.PI / 2))
  for (const y of [-0.17, 0.17]) g.add(meshOf(new THREE.TorusGeometry(0.366, 0.015, 6, 22), mats.steelDark, 0, y, 0).rotateX(Math.PI / 2))
  g.add(meshOf(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 10), mats.chrome, 0.15, 0.48, 0.1, false, false))
  return g
}

export function createTrashCanLoose(mats: MaterialBank): THREE.Group {
  const g = new THREE.Group()
  g.name = 'TrashCan'
  g.add(meshOf(tileCylinderUV(new THREE.CylinderGeometry(0.34, 0.27, 0.74, 18, 1, true), 2, 1), mats.tin, 0, -0.025, 0))
  g.add(meshOf(new THREE.CylinderGeometry(0.275, 0.275, 0.03, 18), mats.tin, 0, -0.385, 0))
  for (const y of [-0.28, -0.02, 0.22]) g.add(meshOf(new THREE.TorusGeometry(0.305 + y * 0.085, 0.019, 6, 20), mats.steelMid, 0, y, 0).rotateX(Math.PI / 2))
  const lid = new THREE.Group()
  lid.position.set(0, 0.35, 0)
  lid.rotation.z = 0.11
  lid.add(meshOf(new THREE.CylinderGeometry(0.37, 0.36, 0.055, 20), mats.tin, 0, 0, 0))
  lid.add(meshOf(new THREE.TorusGeometry(0.13, 0.025, 6, 14, Math.PI), mats.steelDark, 0, 0.035, 0))
  g.add(lid)
  for (const side of [-1, 1]) {
    const handle = meshOf(new THREE.TorusGeometry(0.1, 0.022, 6, 14, Math.PI), mats.steelDark, side * 0.33, 0.02, 0)
    handle.rotation.y = Math.PI / 2
    g.add(handle)
  }
  return g
}

export function createTrafficCone(mats: MaterialBank): THREE.Group {
  const g = new THREE.Group()
  g.name = 'TrafficCone'
  g.add(boxMesh(0.48, 0.055, 0.48, mats.safetyOrange, 0, -0.322, 0, 0))
  g.add(meshOf(new THREE.ConeGeometry(0.2, 0.66, 16), mats.safetyOrange, 0, 0.0, 0))
  for (const y of [-0.02, 0.11]) {
    const band = meshOf(new THREE.CylinderGeometry(0.2 - (y + 0.33) * 0.26, 0.2 - (y + 0.275) * 0.26, 0.085, 16, 1, true), mats.coneWhite, 0, y, 0)
    g.add(band)
  }
  return g
}

export function createCrate(mats: MaterialBank): THREE.Group {
  const g = new THREE.Group()
  g.name = 'WoodenCrate'
  g.add(boxMesh(0.72, 0.72, 0.72, mats.wood, 0, 0, 0, 0.9))
  const edge = 0.075
  for (const x of [-0.33, 0.33]) {
    for (const z of [-0.33, 0.33]) g.add(boxMesh(edge, 0.76, edge, mats.wood, x, 0, z, 0.7))
  }
  for (const y of [-0.33, 0.33]) {
    for (const s of [-1, 1]) {
      g.add(boxMesh(0.76, edge, edge, mats.wood, 0, y, s * 0.35, 0.7))
      g.add(boxMesh(edge, edge, 0.76, mats.wood, s * 0.35, y, 0, 0.7))
    }
  }
  for (const s of [-1, 1]) {
    const brace = boxMesh(0.86, 0.055, 0.035, mats.wood, 0, 0, s * 0.375, 0.7)
    brace.rotation.z = s * 0.82
    g.add(brace)
  }
  return g
}
