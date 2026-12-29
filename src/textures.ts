import * as THREE from 'three'

const SIZE = 1024

type RGB = [number, number, number]

export interface TextureSet {
  map: THREE.CanvasTexture
  normalMap: THREE.CanvasTexture
  roughnessMap: THREE.CanvasTexture
  bumpMap: THREE.CanvasTexture
}

export interface TextureLibrary {
  concrete: TextureSet
  stuccoTeal: TextureSet
  stuccoOchre: TextureSet
  stuccoSlate: TextureSet
  corrugated: TextureSet
  hazard: TextureSet
  chrome: TextureSet
  rubber: TextureSet
  wood: TextureSet
  fur: TextureSet
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v
}
function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t
}
function smooth(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0))
  return t * t * (3 - 2 * t)
}
function fract(x: number): number {
  return x - Math.floor(x)
}
function hash2(ix: number, iy: number, seed: number): number {
  let n = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(seed + 1, 1442695041)
  n = Math.imul(n ^ (n >>> 13), 1274126177)
  n ^= n >>> 16
  return (n >>> 0) / 4294967295
}
/** Tileable value noise. fx and fy are integer lattice periods. */
function vnoise(u: number, v: number, fx: number, fy: number, seed: number): number {
  const x = u * fx
  const y = v * fy
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const tx = x - xi
  const ty = y - yi
  const sx = tx * tx * (3 - 2 * tx)
  const sy = ty * ty * (3 - 2 * ty)
  const x0 = ((xi % fx) + fx) % fx
  const y0 = ((yi % fy) + fy) % fy
  const x1 = (x0 + 1) % fx
  const y1 = (y0 + 1) % fy
  const a = hash2(x0, y0, seed)
  const b = hash2(x1, y0, seed)
  const c = hash2(x0, y1, seed)
  const d = hash2(x1, y1, seed)
  return mix(mix(a, b, sx), mix(c, d, sx), sy)
}
function fbm(u: number, v: number, fx: number, fy: number, oct: number, seed: number): number {
  let amp = 0.5
  let sum = 0
  let norm = 0
  let px = fx
  let py = fy
  for (let o = 0; o < oct; o++) {
    sum += amp * vnoise(u, v, px, py, seed + o * 17)
    norm += amp
    amp *= 0.5
    px *= 2
    py *= 2
  }
  return sum / norm
}
function mixRGB(a: RGB, b: RGB, t: number): RGB {
  return [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]
}

let anisotropy = 8

function makeTexture(canvas: HTMLCanvasElement, srgb: boolean): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.flipY = false
  tex.anisotropy = anisotropy
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.magFilter = THREE.LinearFilter
  tex.generateMipmaps = true
  tex.needsUpdate = true
  return tex
}

interface Buffers {
  color: Uint8ClampedArray
  height: Float32Array
  rough: Float32Array
}

function newBuffers(): Buffers {
  return {
    color: new Uint8ClampedArray(SIZE * SIZE * 4),
    height: new Float32Array(SIZE * SIZE),
    rough: new Float32Array(SIZE * SIZE),
  }
}

function finishSet(buf: Buffers, normalStrength: number): TextureSet {
  const n = SIZE * SIZE
  const mapCanvas = document.createElement('canvas')
  mapCanvas.width = mapCanvas.height = SIZE
  const mapCtx = mapCanvas.getContext('2d')!
  const mapData = new ImageData(new Uint8ClampedArray(buf.color), SIZE, SIZE)
  mapCtx.putImageData(mapData, 0, 0)

  const normalCanvas = document.createElement('canvas')
  normalCanvas.width = normalCanvas.height = SIZE
  const nCtx = normalCanvas.getContext('2d')!
  const nImg = nCtx.createImageData(SIZE, SIZE)
  const nd = nImg.data

  const roughCanvas = document.createElement('canvas')
  roughCanvas.width = roughCanvas.height = SIZE
  const rCtx = roughCanvas.getContext('2d')!
  const rImg = rCtx.createImageData(SIZE, SIZE)
  const rd = rImg.data

  const bumpCanvas = document.createElement('canvas')
  bumpCanvas.width = bumpCanvas.height = SIZE
  const bCtx = bumpCanvas.getContext('2d')!
  const bImg = bCtx.createImageData(SIZE, SIZE)
  const bd = bImg.data

  const h = buf.height
  const r = buf.rough
  for (let y = 0; y < SIZE; y++) {
    const yUp = y === 0 ? SIZE - 1 : y - 1
    const yDn = y === SIZE - 1 ? 0 : y + 1
    for (let x = 0; x < SIZE; x++) {
      const xL = x === 0 ? SIZE - 1 : x - 1
      const xR = x === SIZE - 1 ? 0 : x + 1
      const i = y * SIZE + x
      const dx = (h[y * SIZE + xR] - h[y * SIZE + xL]) * normalStrength
      const dy = (h[yDn * SIZE + x] - h[yUp * SIZE + x]) * normalStrength
      const nx = -dx
      const ny = -dy
      const nz = 1
      const len = Math.hypot(nx, ny, nz)
      const o = i * 4
      nd[o] = Math.round((nx / len * 0.5 + 0.5) * 255)
      nd[o + 1] = Math.round((ny / len * 0.5 + 0.5) * 255)
      nd[o + 2] = Math.round((nz / len * 0.5 + 0.5) * 255)
      nd[o + 3] = 255
      const rv = Math.round(clamp01(r[i]) * 255)
      rd[o] = rv
      rd[o + 1] = rv
      rd[o + 2] = rv
      rd[o + 3] = 255
      const bv = Math.round(clamp01(h[i]) * 255)
      bd[o] = bv
      bd[o + 1] = bv
      bd[o + 2] = bv
      bd[o + 3] = 255
    }
  }
  nCtx.putImageData(nImg, 0, 0)
  rCtx.putImageData(rImg, 0, 0)
  bCtx.putImageData(bImg, 0, 0)
  void n
  return {
    map: makeTexture(mapCanvas, true),
    normalMap: makeTexture(normalCanvas, false),
    roughnessMap: makeTexture(roughCanvas, false),
    bumpMap: makeTexture(bumpCanvas, false),
  }
}

function setPx(buf: Buffers, i: number, c: RGB, height: number, rough: number): void {
  const o = i * 4
  buf.color[o] = Math.round(clamp01(c[0] / 255) * 255)
  buf.color[o + 1] = Math.round(clamp01(c[1] / 255) * 255)
  buf.color[o + 2] = Math.round(clamp01(c[2] / 255) * 255)
  buf.color[o + 3] = 255
  buf.height[i] = height
  buf.rough[i] = rough
}

/* ------------------------------------------------------------------ */
/* Rain-slicked poured brutalist concrete                              */
/* ------------------------------------------------------------------ */
function generateConcrete(): TextureSet {
  const b = newBuffers()
  for (let y = 0; y < SIZE; y++) {
    const v = y / SIZE
    for (let x = 0; x < SIZE; x++) {
      const u = x / SIZE
      const i = y * SIZE + x
      const cloud = fbm(u, v, 4, 4, 4, 101)
      const grain = fbm(u, v, 28, 28, 3, 133)
      const streakField = fbm(u, v, 44, 2, 2, 151)
      const streak = smooth(0.54, 0.78, streakField)
      const grime = smooth(0.52, 0.76, fbm(u, v, 6, 6, 3, 177))
      const puddleField = fbm(u, v, 3, 3, 3, 197) + 0.035 * (cloud - 0.5)
      const puddle = smooth(0.545, 0.61, puddleField)
      const crackField = Math.abs(fbm(u, v, 5, 5, 3, 223) - 0.5)
      const crack = smooth(0.014, 0.002, crackField) * 0.75

      // Formwork panels: 4 across, 3 down. Tie holes sit at panel centres.
      const pu = fract(u * 4)
      const pv = fract(v * 3)
      const seam = Math.max(smooth(0.012, 0.0, pu) + smooth(0.988, 1.0, pu), smooth(0.016, 0.0, pv) + smooth(0.984, 1.0, pv))
      const tieDx = (pu - 0.5) / 4
      const tieDy = (pv - 0.5) / 3
      const tieDist = Math.hypot(tieDx, tieDy)
      const hole = smooth(0.019, 0.009, tieDist)
      const holeRim = smooth(0.032, 0.021, tieDist) - hole

      let base: RGB = [88, 99, 111]
      const bright = (cloud - 0.5) * 34 + (grain - 0.5) * 22 + (grime - 0.5) * 16
      base = [base[0] + bright, base[1] + bright * 1.02, base[2] + bright * 1.08]
      base = mixRGB(base, [38, 48, 62], streak * 0.55)
      base = mixRGB(base, [34, 35, 39], Math.min(1, hole * 0.9 + holeRim * 0.35 + seam * 0.65 + crack * 0.75))
      base = mixRGB(base, [17, 27, 41], puddle * 0.93)

      let height = 0.55 + (cloud - 0.5) * 0.2 + (grain - 0.5) * 0.1 - hole * 0.18 - seam * 0.12 + streak * 0.03 - crack * 0.08
      height = mix(height, 0.205 + (grain - 0.5) * 0.008, puddle)

      let rough = 0.82 + (grain - 0.5) * 0.13 + (cloud - 0.5) * 0.1 - streak * 0.1
      rough = mix(rough, 0.075 + (grain - 0.5) * 0.035, puddle)
      rough = mix(rough, 0.92, Math.min(1, hole + seam * 0.7))
      setPx(b, i, base, height, clamp01(rough))
    }
  }
  return finishSet(b, 7.5)
}

/* ------------------------------------------------------------------ */
/* Weathered painted stucco (three Soviet balcony panel colours)       */
/* ------------------------------------------------------------------ */
function generateStucco(baseColor: RGB, seed: number): TextureSet {
  const b = newBuffers()
  for (let y = 0; y < SIZE; y++) {
    const v = y / SIZE
    for (let x = 0; x < SIZE; x++) {
      const u = x / SIZE
      const i = y * SIZE + x
      const cloud = fbm(u, v, 4, 4, 3, seed)
      const peelField = fbm(u, v, 6, 6, 4, seed + 19)
      const grain = fbm(u, v, 42, 42, 2, seed + 41)
      const streakField = fbm(u, v, 36, 3, 2, seed + 67)
      const streak = smooth(0.56, 0.8, streakField)
      const edge = Math.abs(fbm(u, v, 6, 6, 4, seed + 19) - 0.575)
      const peel = smooth(0.57, 0.63, peelField)
      const peelEdge = smooth(0.03, 0.0, edge) * 0.6
      const crack = smooth(0.01, 0.002, Math.abs(fbm(u, v, 7, 7, 2, seed + 83) - 0.5)) * 0.5

      const paintTone = 0.86 + (cloud - 0.5) * 0.26 + (grain - 0.5) * 0.1
      let c: RGB = [baseColor[0] * paintTone, baseColor[1] * paintTone, baseColor[2] * paintTone]
      c = mixRGB(c, [35, 36, 40], streak * 0.35 + crack)
      c = mixRGB(c, [142, 132, 118], clamp01(peel * 0.92 + peelEdge * 0.55))
      c = mixRGB(c, [96, 88, 80], peel * 0.18)

      const height = 0.52 + (cloud - 0.5) * 0.22 + (grain - 0.5) * 0.14 - peel * 0.1 + peelEdge * 0.06 + streak * 0.03
      const rough = clamp01(0.8 + (grain - 0.5) * 0.14 + peel * 0.1 - streak * 0.12)
      setPx(b, i, c, height, rough)
    }
  }
  return finishSet(b, 5.5)
}

/* ------------------------------------------------------------------ */
/* Rusted corrugated iron                                              */
/* ------------------------------------------------------------------ */
function generateCorrugated(): TextureSet {
  const b = newBuffers()
  for (let y = 0; y < SIZE; y++) {
    const v = y / SIZE
    for (let x = 0; x < SIZE; x++) {
      const u = x / SIZE
      const i = y * SIZE + x
      const ridge = Math.sin(u * Math.PI * 2 * 18)
      const dent = fbm(u, v, 4, 4, 3, 301)
      const rustField = fbm(u, v, 5, 9, 4, 331)
      const grain = fbm(u, v, 40, 40, 2, 347)
      const paintField = fbm(u, v, 3, 6, 3, 359)
      const rust = smooth(0.47, 0.63, rustField + (grain - 0.5) * 0.16)
      const paint = smooth(0.5, 0.64, paintField) * (1 - rust * 0.85)
      const streak = smooth(0.55, 0.8, fbm(u, v, 48, 3, 2, 373))
      const band = smooth(0.025, 0.0, Math.abs(fract(v * 4) - 0.5)) * 0.25

      let steel: RGB = [86, 96, 101]
      const tone = 0.78 + ridge * 0.11 + (grain - 0.5) * 0.22 + (dent - 0.5) * 0.25
      steel = [steel[0] * tone, steel[1] * tone, steel[2] * tone]
      let c = mixRGB(steel, [46, 84, 86], paint * 0.92)
      const rustColor = mixRGB([78, 40, 24], [168, 86, 38], clamp01(fbm(u, v, 14, 14, 2, 389) * 0.9 + grain * 0.2))
      c = mixRGB(c, rustColor, rust)
      c = mixRGB(c, [26, 19, 16], streak * 0.4 * (0.35 + rust * 0.65))

      const height = 0.5 + ridge * 0.3 + (dent - 0.5) * 0.16 - rust * 0.08 - paint * 0.02 + band
      const rough = clamp01(0.43 + rust * 0.42 + (grain - 0.5) * 0.15 + streak * 0.18 - paint * 0.08)
      setPx(b, i, c, height, rough)
    }
  }
  return finishSet(b, 9)
}

/* ------------------------------------------------------------------ */
/* Cracked yellow/black hazard stripes                                 */
/* ------------------------------------------------------------------ */
function generateHazard(): TextureSet {
  const b = newBuffers()
  for (let y = 0; y < SIZE; y++) {
    const v = y / SIZE
    for (let x = 0; x < SIZE; x++) {
      const u = x / SIZE
      const i = y * SIZE + x
      const diag = (u + v) * 4
      const stripe = fract(diag) < 0.5 ? 1 : 0
      const chipField = fbm(u, v, 8, 8, 4, 401)
      const grain = fbm(u, v, 44, 44, 2, 419)
      const scratch = smooth(0.62, 0.82, fbm(u, v, 3, 36, 2, 431))
      const chip = smooth(0.58, 0.65, chipField + (grain - 0.5) * 0.22)
      const rust = smooth(0.6, 0.72, fbm(u, v, 7, 7, 3, 443)) * chip

      const yellow: RGB = [232, 176, 40]
      const black: RGB = [27, 28, 29]
      let c: RGB = stripe ? [yellow[0] * (0.85 + grain * 0.22), yellow[1] * (0.85 + grain * 0.22), yellow[2] * (0.85 + grain * 0.22)] : [black[0] + grain * 12, black[1] + grain * 12, black[2] + grain * 12]
      c = mixRGB(c, [89, 92, 94], chip * 0.92)
      c = mixRGB(c, [128, 66, 32], rust * 0.8)
      c = mixRGB(c, [242, 206, 128], scratch * (stripe ? 0.4 : 0.18))

      let height = 0.55 + (stripe ? 0.045 : 0.02) + (grain - 0.5) * 0.08 - chip * 0.16 - scratch * 0.07
      let rough = clamp01(0.54 + (grain - 0.5) * 0.18 + chip * 0.24 + scratch * 0.12)
      setPx(b, i, c, height, rough)
    }
  }
  return finishSet(b, 6.5)
}

/* ------------------------------------------------------------------ */
/* Brushed chrome                                                      */
/* ------------------------------------------------------------------ */
function generateChrome(): TextureSet {
  const b = newBuffers()
  for (let y = 0; y < SIZE; y++) {
    const v = y / SIZE
    for (let x = 0; x < SIZE; x++) {
      const u = x / SIZE
      const i = y * SIZE + x
      const brush = fbm(u, v, 2, 96, 2, 501)
      const fine = fbm(u, v, 6, 160, 2, 517)
      const cloud = fbm(u, v, 3, 3, 2, 531)
      const scratch = smooth(0.66, 0.84, fbm(u, v, 2, 28, 2, 547))
      const tone = 0.82 + (brush - 0.5) * 0.3 + (fine - 0.5) * 0.12 + (cloud - 0.5) * 0.16 + scratch * 0.14
      const c: RGB = [168 * tone, 176 * tone, 184 * tone]
      const height = 0.5 + (brush - 0.5) * 0.16 + (fine - 0.5) * 0.08 + scratch * 0.03
      const rough = clamp01(0.14 + (brush - 0.5) * 0.12 + (fine - 0.5) * 0.08 + scratch * 0.1 + (cloud - 0.5) * 0.06)
      setPx(b, i, c, height, rough)
    }
  }
  return finishSet(b, 3.5)
}

/* ------------------------------------------------------------------ */
/* Treaded rubber tire                                                 */
/* ------------------------------------------------------------------ */
function generateRubber(): TextureSet {
  const b = newBuffers()
  for (let y = 0; y < SIZE; y++) {
    const v = y / SIZE
    for (let x = 0; x < SIZE; x++) {
      const u = x / SIZE
      const i = y * SIZE + x
      const cellsU = 12
      const cellsV = 20
      const cu = fract(u * cellsU)
      const cv = fract(v * cellsV + 0.5 * Math.abs(cu - 0.5) * 1.7)
      const lu = smooth(0.14, 0.27, Math.min(cu, 1 - cu)) * smooth(0.18, 0.3, Math.min(cv, 1 - cv))
      const lug = Math.min(1, lu * 1.15)
      const grain = fbm(u, v, 48, 48, 2, 601)
      const dust = smooth(0.55, 0.8, fbm(u, v, 7, 7, 3, 613))
      const base = 23 + lug * 18 + grain * 8
      const c: RGB = [base + dust * 5, base + dust * 4, base + dust * 2]
      const height = 0.25 + lug * 0.55 + (grain - 0.5) * 0.06
      const rough = clamp01(0.76 + (grain - 0.5) * 0.12 + dust * 0.09 - lug * 0.05)
      setPx(b, i, c, height, rough)
    }
  }
  return finishSet(b, 9)
}

/* ------------------------------------------------------------------ */
/* Weathered wood planks                                               */
/* ------------------------------------------------------------------ */
function generateWood(): TextureSet {
  const b = newBuffers()
  const plankTones = [0.88, 1.0, 0.82, 1.08, 0.93]
  for (let y = 0; y < SIZE; y++) {
    const v = y / SIZE
    for (let x = 0; x < SIZE; x++) {
      const u = x / SIZE
      const i = y * SIZE + x
      const planks = 5
      const pu = fract(u * planks)
      const plankIndex = Math.floor(u * planks) % planks
      const gap = smooth(0.035, 0.075, Math.min(pu, 1 - pu))
      const wobble = fbm(u, v, 5, 3, 2, 701 + plankIndex * 11)
      const grain = Math.sin((pu * 16 + wobble * 2.6 + plankIndex * 0.37) * Math.PI * 2)
      const fine = fbm(u, v, 64, 5, 2, 731 + plankIndex * 13)
      const knotField = fbm(u, v, 9, 5, 2, 757)
      const knot = smooth(0.7, 0.84, knotField)
      const weather = smooth(0.45, 0.75, fbm(u, v, 4, 4, 3, 773))
      const tone = plankTones[plankIndex] * (0.85 + grain * 0.09 + (fine - 0.5) * 0.24) * (0.45 + gap * 0.55)
      let c: RGB = [116 * tone, 88 * tone, 61 * tone]
      c = mixRGB(c, [122, 120, 113], weather * 0.36 + knot * 0.1)
      c = mixRGB(c, [22, 16, 12], (1 - gap) * 0.75 + knot * 0.35)
      const height = 0.25 + gap * 0.34 + grain * 0.06 + (fine - 0.5) * 0.12 - knot * 0.08
      const rough = clamp01(0.78 + (fine - 0.5) * 0.16 + weather * 0.06 - gap * 0.08)
      setPx(b, i, c, height, rough)
    }
  }
  return finishSet(b, 6.5)
}

/* ------------------------------------------------------------------ */
/* Banded fur (tinted by material colour)                              */
/* ------------------------------------------------------------------ */
function generateFur(): TextureSet {
  const b = newBuffers()
  for (let y = 0; y < SIZE; y++) {
    const v = y / SIZE
    for (let x = 0; x < SIZE; x++) {
      const u = x / SIZE
      const i = y * SIZE + x
      const hair = fbm(u, v, 72, 5, 2, 801)
      const clump = fbm(u, v, 12, 10, 3, 823)
      const band = 0.5 + 0.5 * Math.sin(v * Math.PI * 2 * 8 + clump * 2.4)
      const tone = 0.78 + (hair - 0.5) * 0.36 + (clump - 0.5) * 0.22 + (band - 0.5) * 0.12
      const c: RGB = [168 * tone, 152 * tone, 134 * tone]
      const height = 0.45 + (hair - 0.5) * 0.42 + (clump - 0.5) * 0.16
      const rough = clamp01(0.84 + (hair - 0.5) * 0.12)
      setPx(b, i, c, height, rough)
    }
  }
  return finishSet(b, 7)
}

/** Clones a texture set so the same maps can tile a different number of times. */
export function cloneTextureSet(set: TextureSet, repeatX: number, repeatY: number): TextureSet {
  const out = {} as TextureSet
  for (const key of ['map', 'normalMap', 'roughnessMap', 'bumpMap'] as const) {
    const t = set[key].clone()
    t.wrapS = THREE.RepeatWrapping
    t.wrapT = THREE.RepeatWrapping
    t.repeat.set(repeatX, repeatY)
    t.colorSpace = set[key].colorSpace
    t.anisotropy = anisotropy
    t.needsUpdate = true
    out[key] = t
  }
  return out
}

export type TextureStep = (label: string, index: number, total: number) => void

const STEPS: { key: keyof TextureLibrary; label: string; make: () => TextureSet }[] = [
  { key: 'concrete', label: 'Pouring wet concrete', make: generateConcrete },
  { key: 'stuccoTeal', label: 'Peeling teal stucco', make: () => generateStucco([44, 108, 111], 211) },
  { key: 'stuccoOchre', label: 'Peeling ochre stucco', make: () => generateStucco([178, 133, 68], 227) },
  { key: 'stuccoSlate', label: 'Peeling slate stucco', make: () => generateStucco([92, 99, 108], 239) },
  { key: 'corrugated', label: 'Rusting corrugated iron', make: generateCorrugated },
  { key: 'hazard', label: 'Cracking hazard stripes', make: generateHazard },
  { key: 'chrome', label: 'Brushing chrome', make: generateChrome },
  { key: 'rubber', label: 'Moulding tire rubber', make: generateRubber },
  { key: 'wood', label: 'Weathering wood planks', make: generateWood },
  { key: 'fur', label: 'Combing raccoon fur', make: generateFur },
]

/** Generates the full 1024px procedural PBR texture library. Yields between sets. */
export async function generateTextureLibrary(
  renderer: THREE.WebGLRenderer,
  onStep?: TextureStep,
): Promise<TextureLibrary> {
  anisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy())
  const lib = {} as TextureLibrary
  for (let i = 0; i < STEPS.length; i++) {
    const step = STEPS[i]
    onStep?.(step.label, i, STEPS.length)
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
    lib[step.key] = step.make()
  }
  onStep?.('Waking the raccoon', STEPS.length, STEPS.length)
  return lib
}
