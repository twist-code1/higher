import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { QUALITY_PRESETS, sampleBiome, type BiomeState, type QualityName, type QualityPreset } from './config'
import { createSkyDome } from './shaders'

const CinematicShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTime: { value: 0 },
    uResolution: { value: new THREE.Vector2(1, 1) },
    uAberration: { value: 0.4 },
    uGrain: { value: 0.022 },
    uVignette: { value: 0.8 },
    uWarmth: { value: 0.3 },
    uCool: { value: 0.25 },
    uFade: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    precision highp float;
    varying vec2 vUv;
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform vec2 uResolution;
    uniform float uAberration;
    uniform float uGrain;
    uniform float uVignette;
    uniform float uWarmth;
    uniform float uCool;
    uniform float uFade;

    float hash21(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }

    void main() {
      vec2 uv = vUv;
      vec2 centered = uv - 0.5;
      float r2 = dot(centered, centered);

      // Micro chromatic aberration, stronger toward the frame edge.
      vec2 fringe = centered * r2 * uAberration * 0.011;
      vec3 col;
      col.r = texture2D(tDiffuse, uv + fringe).r;
      col.g = texture2D(tDiffuse, uv).g;
      col.b = texture2D(tDiffuse, uv - fringe).b;

      // Subtle warm/cool cinematic grade. Highlights lean amber, shadows lean indigo.
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      vec3 warm = col * vec3(1.045, 1.008, 0.955);
      vec3 cool = col * vec3(0.95, 0.99, 1.06);
      vec3 graded = mix(col, mix(cool, warm, smoothstep(0.06, 0.62, luma)), uWarmth);
      graded = mix(graded, graded * vec3(0.88, 0.96, 1.12), uCool * (1.0 - smoothstep(0.0, 0.42, luma)));
      graded = mix(vec3(dot(graded, vec3(0.2126, 0.7152, 0.0722))), graded, 1.045);

      // Tasteful radial vignette.
      float edge = length(centered * vec2(1.0, 0.94)) * 1.34;
      float vig = smoothstep(1.0, 0.36, edge);
      graded *= mix(1.0, vig, uVignette);

      // Fine film grain, slightly stronger in the shadows.
      float grain = hash21(uv * uResolution + fract(uTime * 7.13) * 193.0) - 0.5;
      graded += grain * uGrain * (0.32 + 0.68 * (1.0 - clamp(luma, 0.0, 1.0)));

      graded *= 1.0 - uFade;
      gl_FragColor = vec4(max(graded, 0.0), 1.0);
    }
  `,
}

const ENV_ALTS = [6, 35, 62, 88, 118, 147, 176, 202]

export interface FramePostState {
  time: number
  aberration: number
  grain: number
  vignette: number
  warmth: number
  cool: number
  fade: number
}

export class RenderPipeline {
  renderer: THREE.WebGLRenderer
  composer: EffectComposer
  scene: THREE.Scene
  camera: THREE.PerspectiveCamera
  preset: QualityPreset
  sun: THREE.DirectionalLight
  hemi: THREE.HemisphereLight
  fill: THREE.PointLight
  gtaoPass: GTAOPass
  bloomPass: UnrealBloomPass
  cinematicPass: ShaderPass
  outputPass: OutputPass
  envMaps: THREE.Texture[] = []
  private envIndex = 0
  private envFade = 1
  private width = 1
  private height = 1
  private tmpTarget = new THREE.Vector3()

  constructor(scene: THREE.Scene, camera: THREE.PerspectiveCamera, quality: QualityName) {
    this.scene = scene
    this.camera = camera
    this.preset = QUALITY_PRESETS[quality]

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
      stencil: false,
    })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.preset.pixelRatioCap))
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFShadowMap
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.0
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.setClearColor(0x0b111a, 1)
    this.renderer = renderer

    // Primary sun / moon key light. It follows the player every frame.
    const sun = new THREE.DirectionalLight(0xbfd4ff, 1.4)
    sun.castShadow = true
    sun.shadow.mapSize.set(this.preset.shadowSize, this.preset.shadowSize)
    sun.shadow.camera.near = 0.5
    sun.shadow.camera.far = 95
    sun.shadow.camera.left = -17
    sun.shadow.camera.right = 17
    sun.shadow.camera.top = 17
    sun.shadow.camera.bottom = -17
    sun.shadow.bias = -0.00032
    sun.shadow.normalBias = 0.024
    sun.shadow.radius = 1.6
    scene.add(sun)
    scene.add(sun.target)
    this.sun = sun

    const hemi = new THREE.HemisphereLight(0x364a68, 0x0b0f16, 1.0)
    scene.add(hemi)
    this.hemi = hemi

    // Soft camera-side fill so the hero and the nearest ledge stay readable at night.
    const fill = new THREE.PointLight(0x9fb7d8, 24, 20, 2)
    fill.castShadow = false
    scene.add(fill)
    this.fill = fill

    const rt = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      depthBuffer: true,
      samples: 4,
    })
    const composer = new EffectComposer(renderer, rt)
    composer.setPixelRatio(renderer.getPixelRatio())
    const renderPass = new RenderPass(scene, camera)
    composer.addPass(renderPass)

    const gtao = new GTAOPass(scene, camera, 1, 1)
    gtao.output = GTAOPass.OUTPUT.Default
    gtao.blendIntensity = 0.8
    gtao.updateGtaoMaterial({
      radius: 0.75,
      distanceExponent: 1.15,
      thickness: 1.15,
      distanceFallOff: 1.0,
      scale: 1.05,
      samples: 16,
      screenSpaceRadius: false,
    })
    gtao.updatePdMaterial({
      lumaPhi: 10,
      depthPhi: 2,
      normalPhi: 3,
      radius: 5,
      radiusExponent: 1.5,
      rings: 2,
      samples: 12,
    })
    gtao.enabled = this.preset.gtao
    composer.addPass(gtao)
    this.gtaoPass = gtao

    const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.48, 0.58, 0.85)
    composer.addPass(bloom)
    this.bloomPass = bloom

    const cinematic = new ShaderPass(CinematicShader)
    composer.addPass(cinematic)
    this.cinematicPass = cinematic

    const output = new OutputPass()
    composer.addPass(output)
    this.outputPass = output
    this.composer = composer

    this.generateEnvironmentMaps()
    scene.environment = this.envMaps[this.envIndex]
    scene.environmentIntensity = 0.9
    scene.fog = new THREE.FogExp2(0x0e1723, 0.012)
  }

  private generateEnvironmentMaps(): void {
    const pmrem = new THREE.PMREMGenerator(this.renderer)
    const envScene = new THREE.Scene()
    const sky = createSkyDome(80)
    envScene.add(sky.mesh)
    // A dim ground disc keeps the lower hemisphere from becoming pure black.
    const ground = new THREE.Mesh(
      new THREE.SphereGeometry(78, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x121720, side: THREE.BackSide }),
    )
    envScene.add(ground)
    for (const alt of ENV_ALTS) {
      const s = sampleBiome(alt)
      sky.uniforms.uTopColor.value.copy(s.skyTop)
      sky.uniforms.uHorizonColor.value.copy(s.skyHorizon)
      sky.uniforms.uBottomColor.value.copy(s.skyBottom)
      sky.uniforms.uSunColor.value.copy(s.sunColor)
      sky.uniforms.uSunDir.value.copy(s.sunDir)
      sky.uniforms.uCloudCover.value = s.clouds
      sky.uniforms.uTime.value = alt * 0.1
      sky.uniforms.uSunPower.value = alt > 150 ? 1.3 : alt > 80 ? 0.85 : 0.25
      ground.material.color.copy(s.hemiGround).lerp(s.fogColor, 0.35)
      const target = pmrem.fromScene(envScene, 0.035, 0.1, 120)
      this.envMaps.push(target.texture)
    }
    pmrem.dispose()
    sky.mesh.geometry.dispose()
    ;(sky.mesh.material as THREE.Material).dispose()
    ground.geometry.dispose()
    ground.material.dispose()
  }

  setQuality(name: QualityName): void {
    const preset = QUALITY_PRESETS[name]
    this.preset = preset
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, preset.pixelRatioCap))
    this.composer.setPixelRatio(this.renderer.getPixelRatio())

    this.sun.shadow.mapSize.set(preset.shadowSize, preset.shadowSize)
    if (this.sun.shadow.map) {
      this.sun.shadow.map.dispose()
      this.sun.shadow.map = null
    }
    this.sun.shadow.needsUpdate = true
    this.gtaoPass.enabled = preset.gtao
    this.resize(this.width, this.height)
  }

  resize(width: number, height: number): void {
    this.width = Math.max(1, width)
    this.height = Math.max(1, height)
    this.renderer.setSize(this.width, this.height, false)
    this.renderer.domElement.style.width = '100%'
    this.renderer.domElement.style.height = '100%'
    this.composer.setPixelRatio(this.renderer.getPixelRatio())
    this.composer.setSize(this.width, this.height)
    const pr = this.renderer.getPixelRatio()
    const scale = this.preset.gtaoScale
    if (scale < 0.999) {
      this.gtaoPass.setSize(
        Math.max(64, Math.round(this.width * pr * scale)),
        Math.max(64, Math.round(this.height * pr * scale)),
      )
    }
    const res = this.cinematicPass.uniforms.uResolution.value as THREE.Vector2
    res.set(this.width * pr, this.height * pr)
  }

  /** Applies altitude atmosphere, shadow tracking, environment cross-fade and post settings. */
  updateFrame(
    state: BiomeState,
    targetPos: THREE.Vector3,
    delta: number,
    post: FramePostState,
    envAnchor: number,
  ): void {
    // Shadow frustum tracks the player. Snap target to shadow texels to avoid crawl.
    const target = this.tmpTarget.copy(targetPos)
    const texel = 34 / this.preset.shadowSize
    target.x = Math.round(target.x / texel) * texel
    target.z = Math.round(target.z / texel) * texel
    this.sun.target.position.copy(target)
    this.sun.position.copy(target).addScaledVector(state.sunDir, 45)
    this.sun.target.updateMatrixWorld()
    this.sun.color.copy(state.sunColor)
    this.sun.intensity = state.sunIntensity
    this.hemi.color.copy(state.hemiSky)
    this.hemi.groundColor.copy(state.hemiGround)
    this.hemi.intensity = state.hemiIntensity
    this.hemi.position.copy(targetPos)

    this.fill.position.copy(this.camera.position).lerp(targetPos, 0.5)
    this.fill.position.y = Math.max(targetPos.y + 1.6, this.camera.position.y)
    this.fill.color.copy(state.hemiSky).lerp(state.sunColor, 0.35)
    this.fill.intensity = 24

    this.renderer.toneMappingExposure = state.exposure

    const fog = this.scene.fog as THREE.FogExp2
    fog.color.copy(state.fogColor)
    fog.density = state.fogDensity
    this.renderer.setClearColor(state.fogColor, 1)

    this.bloomPass.threshold = state.bloomThreshold
    this.bloomPass.strength = state.bloomStrength

    // Nearest pre-baked PMREM environment, with a short intensity dip on swap.
    let nearest = 0
    let best = Infinity
    for (let i = 0; i < ENV_ALTS.length; i++) {
      const d = Math.abs(ENV_ALTS[i] - envAnchor)
      if (d < best) {
        best = d
        nearest = i
      }
    }
    if (nearest !== this.envIndex) {
      this.envIndex = nearest
      this.scene.environment = this.envMaps[this.envIndex]
      this.envFade = 0
    }
    this.envFade = Math.min(1, this.envFade + delta * 2.4)
    const smoothFade = this.envFade * this.envFade * (3 - 2 * this.envFade)
    this.scene.environmentIntensity = state.envIntensity * (0.35 + 0.65 * smoothFade)

    const u = this.cinematicPass.uniforms
    u.uTime.value = post.time
    u.uAberration.value = post.aberration
    u.uGrain.value = post.grain
    u.uVignette.value = post.vignette
    u.uWarmth.value = post.warmth
    u.uCool.value = post.cool
    u.uFade.value = post.fade
  }

  render(delta: number): void {
    this.composer.render(delta)
  }
}
