import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { MaterialBank } from '../props'

export interface RaccoonState {
  dt: number
  wheelSpeed: number
  speedRatio: number
  grounded: boolean
  airTime: number
  crouch: number
  leanRoll: number
  leanPitch: number
  steer: number
  wipeout: boolean
  wipeoutTime: number
  windX: number
  windZ: number
  charging: boolean
}

const HUB_Y = 0.55
const SADDLE_Y = 1.6
const TAIL_SEG_LEN = 0.22
const TAIL_COUNT = 8

const UP = new THREE.Vector3(0, 1, 0)
const _a = new THREE.Vector3()
const _b = new THREE.Vector3()
const _c = new THREE.Vector3()
const _d = new THREE.Vector3()
const _q = new THREE.Quaternion()

function meshOf(geo: THREE.BufferGeometry, mat: THREE.Material, cast = true, receive = true): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat)
  m.castShadow = cast
  m.receiveShadow = receive
  return m
}

export class RaccoonUnicycle {
  root = new THREE.Group()
  raccoon = new THREE.Group()
  head = new THREE.Group()
  wheelSpin = new THREE.Group()
  crankGroup = new THREE.Group()
  tailGroup = new THREE.Group()
  private mats: MaterialBank
  private leather: THREE.MeshStandardMaterial
  private armL!: THREE.Group
  private armR!: THREE.Group
  private elbowL!: THREE.Group
  private elbowR!: THREE.Group
  private earL!: THREE.Group
  private earR!: THREE.Group
  private upperLegL: THREE.Mesh
  private upperLegR: THREE.Mesh
  private lowerLegL: THREE.Mesh
  private lowerLegR: THREE.Mesh
  private footL: THREE.Mesh
  private footR: THREE.Mesh
  private eyelidL: THREE.Mesh
  private eyelidR: THREE.Mesh
  private blink = 0
  private blinkClock = 0
  private wheelAngle = 22
  private time = 0
  private tailPos: THREE.Vector3[] = []
  private tailVel: THREE.Vector3[] = []
  private tailRest: THREE.Vector3[] = []
  private tailSegments: THREE.Mesh[] = []

  constructor(scene: THREE.Scene, mats: MaterialBank) {
    this.mats = mats
    this.leather = new THREE.MeshStandardMaterial({ color: 0x4d2d1c, roughness: 0.72, metalness: 0.02 })
    this.root.name = 'RaccoonUnicycle'
    this.root.rotation.order = 'YXZ'

    this.buildBike()
    this.buildRaccoon()
    this.footL = meshOf(new THREE.SphereGeometry(1, 10, 8), mats.furDark)
    this.footR = meshOf(new THREE.SphereGeometry(1, 10, 8), mats.furDark)
    this.upperLegL = meshOf(new THREE.CylinderGeometry(0.095, 0.082, 1, 10), mats.fur)
    this.upperLegR = meshOf(new THREE.CylinderGeometry(0.095, 0.082, 1, 10), mats.fur)
    this.lowerLegL = meshOf(new THREE.CylinderGeometry(0.078, 0.068, 1, 10), mats.fur)
    this.lowerLegR = meshOf(new THREE.CylinderGeometry(0.078, 0.068, 1, 10), mats.fur)
    this.raccoon.add(this.footL, this.footR, this.upperLegL, this.upperLegR, this.lowerLegL, this.lowerLegR)
    this.eyelidL = (this.head.userData.eyelidL as THREE.Mesh) ?? meshOf(new THREE.SphereGeometry(1, 10, 8), mats.fur)
    this.eyelidR = (this.head.userData.eyelidR as THREE.Mesh) ?? meshOf(new THREE.SphereGeometry(1, 10, 8), mats.fur)

    this.buildTail()
    scene.add(this.root)
    this.root.add(this.raccoon)
    scene.add(this.tailGroup)
  }

  /* ------------------------------------------------------------------ */
  /* Unicycle                                                            */
  /* ------------------------------------------------------------------ */
  private buildBike(): void {
    const mats = this.mats
    // Wheel
    this.wheelSpin.position.set(0, HUB_Y, 0)
    const tire = meshOf(new THREE.TorusGeometry(0.44, 0.105, 12, 36), mats.rubber)
    tire.rotation.y = Math.PI / 2
    this.wheelSpin.add(tire)
    const rim = meshOf(new THREE.TorusGeometry(0.36, 0.034, 8, 36), mats.chrome)
    rim.rotation.y = Math.PI / 2
    this.wheelSpin.add(rim)
    const hub = meshOf(new THREE.CylinderGeometry(0.072, 0.072, 0.24, 12), mats.chrome)
    hub.rotation.z = Math.PI / 2
    this.wheelSpin.add(hub)
    for (const side of [-1, 1]) {
      const flange = meshOf(new THREE.CylinderGeometry(0.105, 0.105, 0.025, 14), mats.chrome)
      flange.rotation.z = Math.PI / 2
      flange.position.x = side * 0.1
      this.wheelSpin.add(flange)
    }
    const spokeGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.72, 5)
    for (let i = 0; i < 12; i++) {
      const spoke = meshOf(spokeGeo, mats.chrome, false, false)
      spoke.rotation.x = (i / 12) * Math.PI
      this.wheelSpin.add(spoke)
    }
    // Knobby tread blocks
    const treadGeo = new THREE.BoxGeometry(0.135, 0.035, 0.085)
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2
      const block = meshOf(treadGeo, mats.rubber, false, true)
      block.position.set(0, Math.cos(a) * 0.545, Math.sin(a) * 0.545)
      block.rotation.x = -a
      this.wheelSpin.add(block)
    }
    this.root.add(this.wheelSpin)

    // Curved fork blades rising from the hub to the crown.
    for (const side of [-1, 1]) {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.115, HUB_Y, 0),
        new THREE.Vector3(side * 0.155, HUB_Y + 0.22, 0.02),
        new THREE.Vector3(side * 0.145, HUB_Y + 0.45, 0.0),
        new THREE.Vector3(side * 0.085, 1.19, 0.0),
        new THREE.Vector3(side * 0.045, 1.25, 0.0),
      ])
      const fork = meshOf(new THREE.TubeGeometry(curve, 18, 0.03, 7, false), mats.chrome)
      this.root.add(fork)
    }
    const crown = meshOf(new RoundedBoxGeometry(0.25, 0.085, 0.12, 2, 0.035), mats.chrome)
    crown.position.set(0, 1.255, 0)
    this.root.add(crown)
    const seatPost = meshOf(new THREE.CylinderGeometry(0.036, 0.042, 0.42, 10), mats.chrome)
    seatPost.position.set(0, 1.45, 0)
    this.root.add(seatPost)
    for (const y of [1.28, 1.62]) {
      const clamp = meshOf(new THREE.TorusGeometry(0.055, 0.018, 6, 14), mats.steelDark)
      clamp.rotation.x = Math.PI / 2
      clamp.position.y = y
      this.root.add(clamp)
    }
    // Worn leather saddle
    const saddle = meshOf(new RoundedBoxGeometry(0.33, 0.095, 0.55, 3, 0.045), this.leather)
    saddle.position.set(0, 1.665, -0.035)
    this.root.add(saddle)
    const saddleNose = meshOf(new THREE.SphereGeometry(0.1, 12, 8), this.leather)
    saddleNose.scale.set(1.05, 0.48, 1.45)
    saddleNose.position.set(0, 1.67, 0.26)
    this.root.add(saddleNose)
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const rivet = meshOf(new THREE.SphereGeometry(0.018, 6, 5), mats.brass, false, false)
        rivet.position.set(side * 0.165, 1.68, -0.22 + i * 0.21)
        this.root.add(rivet)
      }
    }

    // Cranks and pedals. They rotate with the wheel (1 : 0.9).
    this.crankGroup.position.set(0, HUB_Y, 0)
    const armGeo = new THREE.BoxGeometry(0.034, 0.27, 0.045)
    const armL = meshOf(armGeo, mats.chrome)
    armL.position.set(-0.2, 0.135, 0)
    this.crankGroup.add(armL)
    const armR = meshOf(armGeo, mats.chrome)
    armR.position.set(0.2, -0.135, 0)
    this.crankGroup.add(armR)
    const pedalGeo = new RoundedBoxGeometry(0.16, 0.045, 0.13, 2, 0.015)
    const pedalL = meshOf(pedalGeo, mats.rubber)
    pedalL.position.set(-0.29, 0.27, 0)
    this.crankGroup.add(pedalL)
    const pedalR = meshOf(pedalGeo, mats.rubber)
    pedalR.position.set(0.29, -0.27, 0)
    this.crankGroup.add(pedalR)
    for (const [x, y] of [[-0.29, 0.27], [0.29, -0.27], [-0.21, 0.27], [0.21, -0.27]]) {
      const spindle = meshOf(new THREE.CylinderGeometry(0.018, 0.018, 0.09, 6), mats.steelDark, false, false)
      spindle.rotation.z = Math.PI / 2
      spindle.position.set(x, y, 0)
      this.crankGroup.add(spindle)
    }
    this.root.add(this.crankGroup)
  }

  /* ------------------------------------------------------------------ */
  /* Raccoon                                                             */
  /* ------------------------------------------------------------------ */
  private buildRaccoon(): void {
    const mats = this.mats
    const r = this.raccoon
    r.name = 'Raccoon'
    r.position.set(0, SADDLE_Y, 0)

    // Chunky pear-shaped torso.
    const torso = meshOf(new THREE.SphereGeometry(1, 26, 20), mats.fur)
    torso.scale.set(0.41, 0.5, 0.36)
    torso.position.set(0, 0.42, 0)
    r.add(torso)
    const belly = meshOf(new THREE.SphereGeometry(1, 22, 16), mats.furLight)
    belly.scale.set(0.285, 0.36, 0.2)
    belly.position.set(0, 0.37, 0.225)
    r.add(belly)
    for (const side of [-1, 1]) {
      const haunch = meshOf(new THREE.SphereGeometry(1, 16, 12), mats.fur)
      haunch.scale.set(0.21, 0.2, 0.26)
      haunch.position.set(side * 0.22, 0.06, 0.0)
      r.add(haunch)
      // Shoulder fluff
      const shoulder = meshOf(new THREE.SphereGeometry(1, 12, 10), mats.fur)
      shoulder.scale.set(0.17, 0.17, 0.17)
      shoulder.position.set(side * 0.33, 0.68, 0.04)
      r.add(shoulder)
    }
    // Little pale chest bib.
    const bib = meshOf(new THREE.SphereGeometry(1, 14, 10), mats.furLight)
    bib.scale.set(0.19, 0.17, 0.11)
    bib.position.set(0, 0.68, 0.29)
    r.add(bib)

    // Head
    const head = this.head
    head.position.set(0, 0.99, 0.08)
    head.name = 'RaccoonHead'
    r.add(head)
    const skull = meshOf(new THREE.SphereGeometry(1, 24, 18), mats.fur)
    skull.scale.set(0.35, 0.32, 0.31)
    head.add(skull)
    // Cheek fluff
    for (const side of [-1, 1]) {
      const cheek = meshOf(new THREE.SphereGeometry(1, 14, 10), mats.fur)
      cheek.scale.set(0.15, 0.13, 0.14)
      cheek.position.set(side * 0.26, -0.05, 0.0)
      head.add(cheek)
      const cheekLight = meshOf(new THREE.SphereGeometry(1, 12, 8), mats.furLight)
      cheekLight.scale.set(0.105, 0.075, 0.085)
      cheekLight.position.set(side * 0.2, -0.105, 0.17)
      head.add(cheekLight)
    }
    // Snout, glossy nose and mouth
    const snout = meshOf(new THREE.SphereGeometry(1, 18, 14), mats.furLight)
    snout.scale.set(0.17, 0.125, 0.19)
    snout.position.set(0, -0.075, 0.3)
    head.add(snout)
    const nose = meshOf(new THREE.SphereGeometry(1, 14, 10), mats.nose)
    nose.scale.set(0.08, 0.062, 0.07)
    nose.position.set(0, -0.028, 0.472)
    head.add(nose)
    const mouth = meshOf(new THREE.SphereGeometry(1, 8, 6), mats.eyeDark, false, false)
    mouth.scale.set(0.065, 0.012, 0.025)
    mouth.position.set(0, -0.145, 0.43)
    head.add(mouth)
    // Whiskers
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const whisker = meshOf(new THREE.CylinderGeometry(0.0045, 0.002, 0.27, 4), mats.furLight, false, false)
        whisker.position.set(side * 0.235, -0.09 - i * 0.03, 0.37)
        whisker.rotation.z = side * (Math.PI / 2 - 0.25 + i * 0.1)
        whisker.rotation.y = side * (-0.25 + i * 0.12)
        head.add(whisker)
      }
    }
    // Bandit mask
    for (const side of [-1, 1]) {
      const patch = meshOf(new THREE.SphereGeometry(1, 16, 10), mats.furMask)
      patch.scale.set(0.165, 0.105, 0.06)
      patch.position.set(side * 0.138, 0.034, 0.265)
      patch.rotation.z = side * 0.24
      patch.rotation.y = side * -0.25
      head.add(patch)
    }
    const bridge = meshOf(new THREE.SphereGeometry(1, 10, 8), mats.furMask)
    bridge.scale.set(0.12, 0.035, 0.04)
    bridge.position.set(0, 0.086, 0.305)
    head.add(bridge)
    // Deadpan half-lidded eyes
    for (const side of [-1, 1]) {
      const eye = meshOf(new THREE.SphereGeometry(1, 14, 10), mats.eyeWhite, false, false)
      eye.scale.set(0.06, 0.056, 0.04)
      eye.position.set(side * 0.135, 0.04, 0.325)
      head.add(eye)
      const pupil = meshOf(new THREE.SphereGeometry(1, 10, 8), mats.eyeDark, false, false)
      pupil.scale.set(0.03, 0.036, 0.02)
      pupil.position.set(side * 0.135, 0.032, 0.36)
      head.add(pupil)
      const glint = meshOf(new THREE.SphereGeometry(0.008, 6, 5), mats.bulbWarm, false, false)
      glint.position.set(side * 0.135 + 0.012, 0.052, 0.378)
      head.add(glint)
      const lid = meshOf(new THREE.SphereGeometry(1, 14, 8), mats.fur)
      lid.scale.set(0.064, 0.032, 0.043)
      lid.position.set(side * 0.135, 0.071, 0.33)
      lid.rotation.z = side * -0.12
      head.add(lid)
      if (side < 0) head.userData.eyelidL = lid
      else head.userData.eyelidR = lid
      const brow = meshOf(new THREE.BoxGeometry(0.11, 0.018, 0.02), mats.furMask, false, false)
      brow.position.set(side * 0.14, 0.125, 0.315)
      brow.rotation.z = side * -0.2
      head.add(brow)
    }
    // Rounded ears with dark tips
    for (const side of [-1, 1]) {
      const ear = new THREE.Group()
      ear.position.set(side * 0.245, 0.25, 0.0)
      const outer = meshOf(new THREE.SphereGeometry(1, 14, 10), mats.fur)
      outer.scale.set(0.125, 0.145, 0.075)
      ear.add(outer)
      const inner = meshOf(new THREE.SphereGeometry(1, 12, 8), mats.furLight)
      inner.scale.set(0.078, 0.095, 0.035)
      inner.position.set(0, -0.005, 0.052)
      ear.add(inner)
      const tip = meshOf(new THREE.SphereGeometry(1, 12, 8), mats.furMask)
      tip.scale.set(0.085, 0.075, 0.065)
      tip.position.set(0, 0.085, 0.0)
      ear.add(tip)
      ear.rotation.z = side * -0.22
      head.add(ear)
      if (side < 0) this.earL = ear
      else this.earR = ear
    }

    // Arms
    const armGeo = new RoundedBoxGeometry(0.155, 0.34, 0.16, 3, 0.075)
    const forearmGeo = new RoundedBoxGeometry(0.135, 0.31, 0.14, 3, 0.065)
    const buildArm = (side: number) => {
      const shoulder = new THREE.Group()
      shoulder.position.set(side * 0.38, 0.66, 0.06)
      const upper = meshOf(armGeo, mats.fur)
      upper.position.y = -0.16
      shoulder.add(upper)
      const elbow = new THREE.Group()
      elbow.position.y = -0.33
      const forearm = meshOf(forearmGeo, mats.fur)
      forearm.position.y = -0.14
      elbow.add(forearm)
      const paw = meshOf(new THREE.SphereGeometry(1, 12, 9), mats.furDark)
      paw.scale.set(0.092, 0.1, 0.1)
      paw.position.y = -0.32
      elbow.add(paw)
      shoulder.add(elbow)
      r.add(shoulder)
      return { shoulder, elbow }
    }
    const left = buildArm(-1)
    const right = buildArm(1)
    this.armL = left.shoulder
    this.elbowL = left.elbow
    this.armR = right.shoulder
    this.elbowR = right.elbow
  }

  /* ------------------------------------------------------------------ */
  /* Spring-physics striped tail                                         */
  /* ------------------------------------------------------------------ */
  private buildTail(): void {
    this.tailGroup.name = 'RaccoonTail'
    const geo = new THREE.SphereGeometry(1, 14, 10)
    for (let i = 0; i < TAIL_COUNT; i++) {
      this.tailPos.push(new THREE.Vector3())
      this.tailVel.push(new THREE.Vector3())
      this.tailRest.push(new THREE.Vector3())
    }
    for (let i = 0; i < TAIL_COUNT - 1; i++) {
      const t = i / (TAIL_COUNT - 2)
      const mat = i % 2 === 0 ? this.mats.furTailLight : this.mats.furTailDark
      const seg = meshOf(geo, mat)
      const radius = THREE.MathUtils.lerp(0.145, 0.095, t)
      seg.scale.set(radius, radius, TAIL_SEG_LEN * 0.76)
      seg.castShadow = true
      this.tailSegments.push(seg)
      this.tailGroup.add(seg)
    }
  }

  private tailLocalRest(i: number, out: THREE.Vector3): THREE.Vector3 {
    const s = i * TAIL_SEG_LEN
    return out.set(0.2 + Math.sin(i * 0.42) * 0.34, s * 0.6 - i * i * 0.018 + 0.06, -s * 0.74)
  }

  resetTail(): void {
    this.root.updateMatrixWorld(true)
    const base = this.raccoon.localToWorld(_a.set(0, 0.08, -0.3).clone())
    const q = this.root.quaternion
    for (let i = 0; i < TAIL_COUNT; i++) {
      this.tailLocalRest(i, _b)
      const p = this.tailRest[i].copy(_b).applyQuaternion(q).add(base)
      this.tailPos[i].copy(p)
      this.tailVel[i].set(0, 0, 0)
    }
    this.placeTailSegments()
  }

  private placeTailSegments(): void {
    for (let i = 0; i < this.tailSegments.length; i++) {
      const a = this.tailPos[i]
      const b = this.tailPos[i + 1]
      const seg = this.tailSegments[i]
      seg.position.copy(a).add(b).multiplyScalar(0.5)
      _b.subVectors(b, a).normalize()
      seg.quaternion.setFromUnitVectors(_c.set(0, 0, 1), _b)
      const t = i / (TAIL_COUNT - 2)
      const rad = THREE.MathUtils.lerp(0.158, 0.092, t)
      seg.scale.set(rad, rad, TAIL_SEG_LEN * 0.78)
    }
  }

  private updateTail(dt: number, windX: number, windZ: number, wipeout: boolean): void {
    const target = _a.copy(_b.set(0, 0.08, -0.3))
    // Recompute in world space after root matrices were refreshed.
    target.copy(_b.set(0, 0.08, -0.3))
    this.raccoon.localToWorld(target)
    if (!Number.isFinite(this.tailPos[0].x) || this.tailPos[0].distanceTo(target) > 3.0) {
      this.resetTail()
      return
    }
    const step = Math.min(0.033, Math.max(0.001, dt))
    const q = _q.copy(this.root.quaternion)
    this.tailPos[0].copy(target)
    this.tailVel[0].set(0, 0, 0)

    const spring = wipeout ? 9 : 15
    const damping = 5.4
    for (let i = 1; i < TAIL_COUNT; i++) {
      this.tailLocalRest(i, _b).applyQuaternion(q).add(target)
      this.tailRest[i].copy(_b)
      const p = this.tailPos[i]
      const v = this.tailVel[i]
      const wobble = Math.sin(this.time * 7.5 + i * 0.9) * 0.9
      v.x += ((_b.x - p.x) * spring + windX * (1.6 + i * 0.34) + wobble) * step
      v.y += ((_b.y - p.y) * spring - 2.4 + Math.sin(this.time * 9.0 + i) * 0.5) * step
      v.z += ((_b.z - p.z) * spring + windZ * (1.6 + i * 0.34)) * step
      v.multiplyScalar(Math.exp(-damping * step))
      p.addScaledVector(v, step)
    }
    // Distance constraints from base to tip.
    for (let iter = 0; iter < 3; iter++) {
      for (let i = 1; i < TAIL_COUNT; i++) {
        const a = this.tailPos[i - 1]
        const b = this.tailPos[i]
        _b.subVectors(b, a)
        const len = _b.length() || 0.0001
        const diff = (len - TAIL_SEG_LEN) / len
        if (i === 1) {
          b.addScaledVector(_b, -diff)
        } else {
          a.addScaledVector(_b, diff * 0.35)
          b.addScaledVector(_b, -diff * 0.65)
        }
      }
      this.tailPos[0].copy(target)
    }
    // Render rounded striped segments.
    this.placeTailSegments()
  }

  /* ------------------------------------------------------------------ */
  /* Per-frame animation                                                 */
  /* ------------------------------------------------------------------ */
  private poseCylinder(mesh: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3): void {
    _d.subVectors(b, a)
    const len = _d.length()
    mesh.position.copy(a).add(b).multiplyScalar(0.5)
    mesh.quaternion.setFromUnitVectors(UP, _d.normalize())
    mesh.scale.set(1, Math.max(0.02, len), 1)
  }

  private poseLeg(side: number, hip: THREE.Vector3, target: THREE.Vector3, upper: THREE.Mesh, lower: THREE.Mesh, foot: THREE.Mesh): void {
    const l1 = 0.66
    const l2 = 0.7
    const d = _a.subVectors(target, hip)
    let dist = d.length()
    const maxDist = l1 + l2 - 0.012
    const minDist = Math.abs(l1 - l2) + 0.06
    if (dist < 0.0001) d.set(0, -0.5, 0.1)
    if (dist > maxDist) {
      d.multiplyScalar(maxDist / dist)
      dist = maxDist
    } else if (dist < minDist) {
      d.multiplyScalar(minDist / dist)
      dist = minDist
    }
    d.normalize()
    const cosA = THREE.MathUtils.clamp((l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist), -1, 1)
    const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA))
    // Bend the knee forward (+Z) in the plane spanned by the leg and forward.
    const forward = _c.set(0.06 * side, 0, 1)
    const perp = _b.copy(forward).addScaledVector(d, -forward.dot(d))
    if (perp.lengthSq() < 0.0001) perp.set(0, 0, 1)
    perp.normalize()
    const knee = new THREE.Vector3().copy(hip).addScaledVector(d, cosA * l1).addScaledVector(perp, sinA * l1)
    const ankle = new THREE.Vector3().copy(hip).addScaledVector(d, dist)
    this.poseCylinder(upper, hip, knee)
    this.poseCylinder(lower, knee, ankle)
    foot.position.copy(ankle)
    foot.scale.set(0.105, 0.062, 0.125)
    foot.rotation.x = 0.0
  }

  update(state: RaccoonState): void {
    const dt = Math.min(0.05, Math.max(0, state.dt))
    this.time += dt

    // Wheel and cranks
    this.wheelAngle += (state.wheelSpeed / 0.55) * dt
    this.wheelSpin.rotation.x = this.wheelAngle
    const crankAngle = this.wheelAngle * 0.9
    this.crankGroup.rotation.x = crankAngle

    const flail = state.wipeout ? 1 : Math.min(1, state.airTime * 3.5)
    const wobble = Math.sin(this.time * 5.6 + this.wheelAngle * 1.3) * (0.35 + 0.65 * Math.min(1, Math.abs(state.speedRatio)))
    const breathing = Math.sin(this.time * 1.8) * 0.012

    // Squat/compression while charging a hop.
    const crouch = state.crouch
    this.raccoon.position.y = SADDLE_Y - 0.09 * crouch - Math.abs(Math.sin(crankAngle)) * 0.016 * Math.min(1, Math.abs(state.speedRatio))
    const leanRoll = state.leanRoll + (state.wipeout ? Math.sin(state.wipeoutTime * 17) * 0.35 : 0)
    const leanPitch = state.leanPitch + (state.wipeout ? Math.cos(state.wipeoutTime * 13) * 0.3 : 0)
    this.raccoon.rotation.z = leanRoll * 0.78 + wobble * 0.035 + (state.grounded ? 0 : Math.sin(this.time * 11) * 0.07 * flail)
    this.raccoon.rotation.x = leanPitch * 0.6 + Math.min(0.3, Math.abs(state.speedRatio) * 0.09) + crouch * 0.3 + breathing + (state.wipeout ? Math.sin(state.wipeoutTime * 21) * 0.2 : 0)
    this.raccoon.rotation.y = state.steer * -0.12 + (state.wipeout ? Math.sin(state.wipeoutTime * 9) * 0.25 : 0)

    // Head counter-balances the torso, ears twitch, deadpan eyes blink slowly.
    this.head.rotation.z = -this.raccoon.rotation.z * 0.5 + Math.sin(this.time * 0.9) * 0.025 + (state.wipeout ? Math.sin(state.wipeoutTime * 14) * 0.3 : 0)
    this.head.rotation.x = -this.raccoon.rotation.x * 0.35 - crouch * 0.08 + Math.sin(this.time * 1.4) * 0.015
    const twitch = Math.sin(this.time * 3.1 + Math.sin(this.time * 0.7) * 4) > 0.94 ? 0.18 : 0
    this.earL.rotation.z = 0.22 + twitch + Math.sin(this.time * 6.0) * 0.025
    this.earR.rotation.z = -0.22 - twitch * 0.6 + Math.sin(this.time * 5.4 + 1) * 0.025
    this.blinkClock += dt
    const blinkPhase = this.blinkClock % 4.6
    const targetBlink = blinkPhase > 4.46 ? 1 : 0
    this.blink += (targetBlink - this.blink) * Math.min(1, dt * 28)
    const lidScale = 0.032 + this.blink * 0.04
    this.eyelidL.scale.y = lidScale
    this.eyelidR.scale.y = lidScale
    if (this.blink > 0.6) {
      this.eyelidL.position.y = 0.071 - (this.blink - 0.6) * 0.07
      this.eyelidR.position.y = 0.071 - (this.blink - 0.6) * 0.07
    } else {
      this.eyelidL.position.y = 0.071
      this.eyelidR.position.y = 0.071
    }

    // Asymmetric counterweight arms.
    const t = this.time
    const speedFactor = Math.min(1.25, Math.abs(state.speedRatio))
    let lz = -0.92 + leanRoll * 0.9
    let rz = 0.92 + leanRoll * 0.9
    let lx = 0.12 + Math.sin(t * 3.4) * 0.14 * speedFactor
    let rx = 0.12 - Math.sin(t * 3.1 + 1.3) * 0.14 * speedFactor
    let lzExtra = Math.sin(t * 6.2) * 0.1
    let rzExtra = Math.sin(t * 5.5 + 1.7) * 0.1
    let elbowLz = -0.32
    let elbowRz = 0.32
    let elbowLx = -0.25
    let elbowRx = -0.25
    if (!state.grounded && !state.wipeout) {
      lz += Math.sin(t * 12.5) * 0.55 * flail - 0.25
      rz += Math.sin(t * 11.7 + 2.0) * 0.55 * flail + 0.25
      lx += Math.cos(t * 13.1) * 0.5 * flail
      rx += Math.cos(t * 12.2 + 1.2) * 0.5 * flail
      elbowLx = -0.55 - Math.sin(t * 14) * 0.35 * flail
      elbowRx = -0.55 - Math.sin(t * 13.2 + 1.8) * 0.35 * flail
    }
    if (crouch > 0.01) {
      lx -= crouch * 0.35
      rx -= crouch * 0.35
      lz -= crouch * 0.22
      rz += crouch * 0.22
    }
    if (state.wipeout) {
      lz = -2.0 + Math.sin(t * 22) * 0.5
      rz = 2.0 + Math.sin(t * 20 + 1) * 0.5
      lx = Math.sin(t * 17) * 0.9
      rx = Math.cos(t * 19) * 0.9
      elbowLx = -0.9 + Math.sin(t * 25) * 0.5
      elbowRx = -0.9 + Math.sin(t * 23 + 1) * 0.5
    }
    this.armL.rotation.set(lx, 0.0, lz + lzExtra)
    this.armR.rotation.set(rx, 0.0, rz + rzExtra)
    this.elbowL.rotation.set(elbowLx, 0.0, elbowLz)
    this.elbowR.rotation.set(elbowRx, 0.0, elbowRz)

    // Legs follow the pedals with a two-bone IK solve.
    this.root.updateMatrixWorld(true)
    this.raccoon.updateWorldMatrix(true, true)
    const crankCos = Math.cos(crankAngle)
    const crankSin = Math.sin(crankAngle)
    const pedalLocal = (side: number) => {
      const px = side * 0.29
      const py = HUB_Y + side * 0.27 * crankCos + 0.055
      const pz = side * 0.27 * crankSin
      const world = _a.set(px, py, pz).clone()
      this.root.localToWorld(world)
      return this.raccoon.worldToLocal(world)
    }
    const targetL = pedalLocal(-1)
    const targetR = pedalLocal(1)
    this.poseLeg(-1, _c.set(-0.19, 0.0, 0.07).clone(), targetL, this.upperLegL, this.lowerLegL, this.footL)
    this.poseLeg(1, _c.set(0.19, 0.0, 0.07).clone(), targetR, this.upperLegR, this.lowerLegR, this.footR)

    this.updateTail(dt, state.windX, state.windZ, state.wipeout)
  }
}
