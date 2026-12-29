import * as THREE from 'three'
import type { Physics } from './physics'

function clamp(v: number, a: number, b: number): number {
  return v < a ? a : v > b ? b : v
}

/**
 * Spring-damped third-person chase camera with free orbit, fall FOV,
 * edge vertigo, handheld breathing, impact shake and a title flyaround.
 */
export class CameraRig {
  camera: THREE.PerspectiveCamera
  orbitYaw = 0
  orbitPitch = 0

  private dom: HTMLElement | null = null
  private dragging = false
  private lastX = 0
  private lastY = 0
  private lastDragTime = -10
  private timeNow = 0

  private smoothTarget = new THREE.Vector3(0, 2, 15)
  private smoothPos = new THREE.Vector3(0, 6, 23)
  private smoothLook = new THREE.Vector3(0, 2, 0)
  private fov = 56
  private shake = 0
  private shakeTime = 0
  private rollSpring = 0
  private initialised = false

  constructor(camera: THREE.PerspectiveCamera) {
    this.camera = camera
    this.camera.fov = 56
    this.camera.updateProjectionMatrix()
  }

  attach(dom: HTMLElement): void {
    this.dom = dom
    dom.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return
      this.dragging = true
      this.lastX = e.clientX
      this.lastY = e.clientY
      dom.setPointerCapture?.(e.pointerId)
      dom.classList.add('dragging')
    })
    dom.addEventListener('pointermove', (e) => {
      const locked = document.pointerLockElement === dom
      if (!this.dragging && !locked) return
      let dx = 0
      let dy = 0
      if (locked) {
        dx = e.movementX
        dy = e.movementY
      } else {
        dx = e.clientX - this.lastX
        dy = e.clientY - this.lastY
        this.lastX = e.clientX
        this.lastY = e.clientY
      }
      this.orbitYaw -= dx * 0.0042
      this.orbitPitch = clamp(this.orbitPitch + dy * 0.0028, -0.26, 0.72)
      this.lastDragTime = this.timeNow
    })
    const release = (e: PointerEvent) => {
      if (!this.dragging) return
      this.dragging = false
      dom.releasePointerCapture?.(e.pointerId)
      dom.classList.remove('dragging')
    }
    dom.addEventListener('pointerup', release)
    dom.addEventListener('pointercancel', release)
    dom.addEventListener('contextmenu', (e) => e.preventDefault())
  }

  addShake(amount: number): void {
    this.shake = Math.min(1.6, Math.max(this.shake, amount))
  }

  /** Instantly places the camera behind the rider (used after title, respawn, teleport). */
  snap(physics: Physics): void {
    const p = physics.position
    this.smoothTarget.set(p.x, p.y + 2.05, p.z)
    this.smoothLook.copy(this.smoothTarget)
    this.computeChaseDesired(physics, 0, this.smoothPos)
    this.smoothPos.add(new THREE.Vector3(0, 0, 0))
    this.camera.position.copy(this.smoothPos)
    this.smoothLook.set(p.x, p.y + 1.9, p.z)
    this.camera.lookAt(this.smoothLook)
    this.orbitYaw = 0
    this.orbitPitch = 0
    this.fov = 56
    this.camera.fov = 56
    this.camera.updateProjectionMatrix()
    this.initialised = true
  }

  private computeChaseDesired(physics: Physics, vertigo: number, out: THREE.Vector3): void {
    // Camera follows the unicycle heading; orbitYaw is the mouse offset.
    const baseYaw = physics.yaw + this.orbitYaw
    const fx = Math.sin(baseYaw)
    const fz = Math.cos(baseYaw)
    const elevation = clamp(0.285 + this.orbitPitch + vertigo * 0.15, 0.06, 0.98)
    const dist = 9.0 + vertigo * 1.0 + (physics.along > 9 ? 0.4 : 0)
    const horizontal = Math.cos(elevation) * dist
    out.set(
      this.smoothTarget.x - fx * horizontal,
      this.smoothTarget.y + Math.sin(elevation) * dist,
      this.smoothTarget.z - fz * horizontal,
    )
  }

  /** Sweeping cinematic orbit for the title screen, looking up into the fog. */
  updateTitle(time: number): void {
    this.timeNow = time
    const a = Math.sin(time * 0.06) * 0.72
    const cam = this.camera
    cam.position.set(
      Math.sin(a) * 11.5 + Math.sin(time * 0.21) * 0.25,
      4.65 + 1.25 * Math.sin(time * 0.11) + this.shake * 0.1,
      21.6 + Math.cos(a) * 2.0,
    )
    const look = new THREE.Vector3(Math.sin(a) * 1.3, 10.6 + 2.3 * Math.sin(time * 0.07), -7.0)
    cam.lookAt(look)
    if (Math.abs(cam.fov - 58) > 0.01) {
      cam.fov = 58
      cam.updateProjectionMatrix()
    }
    this.shake *= Math.exp(-1.5 * 0.016)
  }

  /** Smooth third-person chase. */
  updatePlaying(time: number, dt: number, physics: Physics, sprinting: boolean): void {
    this.timeNow = time
    const p = physics.position
    const step = Math.min(0.05, Math.max(0.001, dt))
    const vel = physics.edgeVertigo

    // Target point above the saddle, with a hint of lean.
    const desiredTarget = new THREE.Vector3(p.x, p.y + 2.05, p.z)
    const kTarget = 1 - Math.exp(-step * 11)
    this.smoothTarget.lerp(desiredTarget, kTarget)

    // Slowly recentre the free orbit after the mouse is released and the rider moves.
    if (!this.dragging && document.pointerLockElement !== this.dom && time - this.lastDragTime > 2.2) {
      const moving = physics.grounded && Math.abs(physics.along) > 1.0
      if (moving) {
        this.orbitYaw += (0 - this.orbitYaw) * Math.min(1, step * 1.9)
        this.orbitPitch += (0 - this.orbitPitch) * Math.min(1, step * 1.4)
      }
    }

    const desiredPos = new THREE.Vector3()
    this.computeChaseDesired(physics, vel, desiredPos)
    // Never let the camera dip below the rider's platform.
    desiredPos.y = Math.max(desiredPos.y, p.y + 1.35)
    if (!this.initialised) {
      this.smoothPos.copy(desiredPos)
      this.initialised = true
    } else {
      // Spring position for weighty chase cam, slightly stiffer vertically.
      const kPos = 1 - Math.exp(-step * 6.8)
      this.smoothPos.x += (desiredPos.x - this.smoothPos.x) * kPos
      this.smoothPos.z += (desiredPos.z - this.smoothPos.z) * kPos
      this.smoothPos.y += (desiredPos.y - this.smoothPos.y) * (1 - Math.exp(-step * 8.5))
    }

    // Handheld breathing plus impact shake.
    this.shakeTime += step
    const breath = time * 1.05
    const bx = Math.sin(breath * 0.83) * 0.028 + Math.sin(breath * 1.9) * 0.012
    const by = Math.sin(breath * 1.17 + 1.2) * 0.032
    const shakeEnv = this.shake
    this.shake *= Math.exp(-step * 5.6)
    const sx = (Math.sin(time * 73.1) + Math.sin(time * 41.7) * 0.6) * shakeEnv * 0.12
    const sy = (Math.cos(time * 67.3) + Math.sin(time * 39.1) * 0.5) * shakeEnv * 0.1
    const sz = Math.sin(time * 79.9 + 0.7) * shakeEnv * 0.06

    this.camera.position.set(this.smoothPos.x + bx + sx, this.smoothPos.y + by + sy, this.smoothPos.z + sz)

    // Look target: additional downward tilt near edges, vertigo, and handheld sway.
    const lookY = this.smoothTarget.y + 0.25 - vel * 1.55 - (physics.wipeout ? 0.25 : 0)
    const desiredLook = new THREE.Vector3(
      this.smoothTarget.x + Math.sin(breath * 0.71) * 0.05 + sx * 0.3,
      lookY + Math.sin(breath * 0.94 + 0.4) * 0.035,
      this.smoothTarget.z,
    )
    this.smoothLook.lerp(desiredLook, 1 - Math.exp(-step * 10))
    this.camera.lookAt(this.smoothLook)

    // Subtle dutch roll from leaning and vertigo.
    const targetRoll = physics.roll * 0.12 + (physics.wipeout ? Math.sin(physics.wipeoutTime * 8) * 0.02 : 0)
    this.rollSpring += (targetRoll - this.rollSpring) * Math.min(1, step * 5)
    this.camera.rotateZ(-this.rollSpring)

    // Dynamic FOV: widen during freefall, sprint rushes and wipeouts.
    const fallSpeed = Math.max(0, -physics.vy)
    let fovTarget = 56
    if (!physics.grounded) fovTarget += clamp((fallSpeed - 4) * 0.95, 0, 19)
    if (sprinting && Math.abs(physics.along) > 7.8 && physics.grounded) fovTarget += 3.5
    if (physics.wipeout) fovTarget += 5 + clamp(physics.speed * 0.35, 0, 6)
    fovTarget += vel * 2.0
    this.fov += (fovTarget - this.fov) * (1 - Math.exp(-step * 4.2))
    if (Math.abs(this.camera.fov - this.fov) > 0.015) {
      this.camera.fov = this.fov
      this.camera.updateProjectionMatrix()
    }
  }
}
