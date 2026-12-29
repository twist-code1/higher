import * as THREE from 'three'

const NOISE_GLSL = /* glsl */ `
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float fbm(vec2 p) {
  float value = 0.0;
  float amp = 0.5;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 5; i++) {
    value += amp * vnoise(p);
    p = rot * p * 2.03 + 17.1;
    amp *= 0.5;
  }
  return value;
}
`

/* ------------------------------------------------------------------ */
/* Dynamic sky dome                                                    */
/* ------------------------------------------------------------------ */
export interface SkyDome {
  mesh: THREE.Mesh
  uniforms: {
    uTopColor: THREE.IUniform<THREE.Color>
    uHorizonColor: THREE.IUniform<THREE.Color>
    uBottomColor: THREE.IUniform<THREE.Color>
    uSunDir: THREE.IUniform<THREE.Vector3>
    uSunColor: THREE.IUniform<THREE.Color>
    uCloudCover: THREE.IUniform<number>
    uTime: THREE.IUniform<number>
    uSunPower: THREE.IUniform<number>
  }
}

export function createSkyDome(radius = 600): SkyDome {
  const uniforms = {
    uTopColor: { value: new THREE.Color('#060b1a') },
    uHorizonColor: { value: new THREE.Color('#1f3048') },
    uBottomColor: { value: new THREE.Color('#06090f') },
    uSunDir: { value: new THREE.Vector3(0, 0.3, 1).normalize() },
    uSunColor: { value: new THREE.Color('#ffd18c') },
    uCloudCover: { value: 0.4 },
    uTime: { value: 0 },
    uSunPower: { value: 1 },
  }
  const material = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    fog: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 clip = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = clip.xyww;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying vec3 vDir;
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uBottomColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uCloudCover;
      uniform float uTime;
      uniform float uSunPower;
      ${NOISE_GLSL}
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;

        // Three-stop vertical gradient: top, horizon, and a dim nadir.
        float upT = smoothstep(0.0, 0.78, h);
        upT = pow(upT, 0.72);
        vec3 col = mix(uHorizonColor, uTopColor, upT);
        float downT = smoothstep(0.0, -0.42, h);
        col = mix(col, uBottomColor, downT);

        // Warm horizon band opposite the zenith.
        float horizonBand = exp(-abs(h) * 7.5);
        col += uSunColor * horizonBand * 0.11 * (0.35 + uSunPower * 0.55);

        // Sun glow, haze and disc.
        float s = max(dot(d, normalize(uSunDir)), 0.0);
        float disc = smoothstep(0.99942, 0.99977, s);
        float inner = pow(s, 680.0);
        float glow = pow(s, 46.0) * 0.55 + pow(s, 7.0) * 0.2;
        vec3 sunTint = uSunColor * (0.45 + uSunPower * 0.85);
        col += sunTint * glow * (0.25 + uSunPower * 0.35);
        col += sunTint * inner * 0.9;
        col += (uSunColor * 1.6 + vec3(0.28, 0.2, 0.1)) * disc * uSunPower;

        // Cloud deck on the dome. It is most visible close to the horizon.
        if (h > -0.02) {
          vec2 uv = d.xz / (max(h, 0.0) + 0.17);
          uv = uv * 1.15 + uTime * vec2(0.0022, 0.0009);
          float cover = fbm(uv * 1.25 + vec2(3.1, 1.7));
          float detail = fbm(uv * 3.8 - vec2(1.3, 4.2) + uTime * 0.004);
          float wisp = smoothstep(1.05 - uCloudCover * 0.8, 1.25 - uCloudCover * 0.5, cover + detail * 0.3);
          float mask = wisp * smoothstep(-0.02, 0.07, h) * (1.0 - smoothstep(0.62, 0.95, h) * 0.55);
          vec3 cloudDark = mix(uTopColor, uBottomColor, 0.35) * 0.82;
          vec3 cloudLit = mix(uHorizonColor, uSunColor, 0.35 + 0.35 * uSunPower) * 0.88;
          float lit = smoothstep(0.3, 0.85, detail + cover * 0.45) * (0.3 + 0.45 * pow(s, 3.0)) + smoothstep(0.5, 0.1, h) * 0.22;
          vec3 cloudCol = mix(cloudDark, cloudLit, clamp(lit, 0.0, 1.0));
          col = mix(col, cloudCol, clamp(mask * 0.82, 0.0, 0.9));
        }

        // A few restrained stars in the darker upper sky.
        vec2 sp = floor(d.xz / (abs(d.y) + 0.22) * 150.0);
        float star = step(0.9965, hash21(sp)) * smoothstep(0.15, 0.55, h) * (1.0 - uCloudCover);
        col += vec3(0.55, 0.64, 0.85) * star * 0.55;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 28), material)
  mesh.frustumCulled = false
  mesh.renderOrder = -1000
  mesh.name = 'SkyDome'
  return { mesh, uniforms }
}

/* ------------------------------------------------------------------ */
/* Layered sea of clouds                                               */
/* ------------------------------------------------------------------ */
export class CloudSea {
  group = new THREE.Group()
  private materials: THREE.ShaderMaterial[] = []

  constructor(cloudColorWarm = new THREE.Color('#ffd3a0'), cloudColorCool = new THREE.Color('#263d5d')) {
    this.group.name = 'CloudSea'
    const layers = [
      { y: 48, offset: 0.0, scale: 2.1, opacity: 0.55, thr: 0.43, drift: 0.0045 },
      { y: 53, offset: 3.7, scale: 2.7, opacity: 0.8, thr: 0.4, drift: 0.003 },
      { y: 58, offset: 8.2, scale: 3.3, opacity: 0.88, thr: 0.41, drift: -0.0025 },
      { y: 63, offset: 13.4, scale: 4.1, opacity: 0.72, thr: 0.46, drift: 0.0018 },
    ]
    layers.forEach((layer, i) => {
      const uniforms = {
        uTime: { value: 0 },
        uOffset: { value: layer.offset },
        uWarmColor: { value: cloudColorWarm.clone() },
        uCoolColor: { value: cloudColorCool.clone() },
        uOpacity: { value: layer.opacity },
        uThreshold: { value: layer.thr },
        uDrift: { value: layer.drift },
      }
      const mat = new THREE.ShaderMaterial({
        uniforms,
        transparent: true,
        depthWrite: false,
        depthTest: true,
        side: THREE.DoubleSide,
        fog: false,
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
          uniform float uTime;
          uniform float uOffset;
          uniform vec3 uWarmColor;
          uniform vec3 uCoolColor;
          uniform float uOpacity;
          uniform float uThreshold;
          uniform float uDrift;
          ${NOISE_GLSL}
          void main() {
            vec2 p = vUv * 5.4 + uOffset;
            vec2 flow = vec2(uTime * uDrift, uTime * uDrift * 0.45);
            float n = fbm(p + flow) * 0.74;
            n += fbm(p * 2.15 - flow * 1.6 + vec2(5.2, 1.3)) * 0.26;
            float billow = smoothstep(uThreshold, uThreshold + 0.26, n);
            float wisps = smoothstep(uThreshold + 0.06, uThreshold + 0.34, fbm(p * 0.55 + flow * 0.3 + 11.0));

            vec2 edge = min(vUv, 1.0 - vUv);
            float fade = smoothstep(0.0, 0.23, min(edge.x, edge.y));
            float radial = 1.0 - smoothstep(0.34, 0.5, length(vUv - 0.5));

            float lit = smoothstep(0.4, 0.76, n) * 0.86 + wisps * 0.2;
            vec3 top = mix(uCoolColor * 0.74, uWarmColor, clamp(lit, 0.0, 1.0));
            top += uWarmColor * pow(clamp(n, 0.0, 1.0), 3.0) * 0.26;
            vec3 bottom = mix(uCoolColor * 0.62, uCoolColor * 1.18, clamp(n, 0.0, 1.0));
            vec3 col = gl_FrontFacing ? top : bottom;
            float alpha = billow * (0.58 + 0.42 * wisps) * uOpacity * fade * radial;
            if (alpha < 0.006) discard;
            gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.96));
          }
        `,
      })
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(820, 820, 1, 1), mat)
      mesh.rotation.x = -Math.PI / 2
      mesh.position.set(0, layer.y, -18)
      mesh.renderOrder = -30 + i
      mesh.frustumCulled = false
      this.group.add(mesh)
      this.materials.push(mat)
    })
  }

  update(time: number, warm: THREE.Color, cool: THREE.Color, visibility: number): void {
    for (let i = 0; i < this.materials.length; i++) {
      const u = this.materials[i].uniforms
      u.uTime.value = time
      ;(u.uWarmColor.value as THREE.Color).copy(warm)
      ;(u.uCoolColor.value as THREE.Color).copy(cool)
      const base = [0.62, 0.86, 0.94, 0.78][i]
      u.uOpacity.value = base * Math.max(0.02, visibility) * 1.25
    }
    this.group.visible = visibility > 0.015
  }
}

/* ------------------------------------------------------------------ */
/* Volumetric god-ray shafts                                           */
/* ------------------------------------------------------------------ */
export interface GodRayMaterial extends THREE.ShaderMaterial {
  uniforms: {
    uTime: THREE.IUniform<number>
    uColor: THREE.IUniform<THREE.Color>
    uIntensity: THREE.IUniform<number>
    uOpacity: THREE.IUniform<number>
  }
}

export function createGodRayMaterial(color: THREE.ColorRepresentation, intensity = 1): GodRayMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(color) },
      uIntensity: { value: intensity },
      uOpacity: { value: 1 },
    },
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    fog: false,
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
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uIntensity;
      uniform float uOpacity;
      ${NOISE_GLSL}
      void main() {
        float edge = smoothstep(0.0, 0.3, vUv.x) * smoothstep(1.0, 0.7, vUv.x);
        float along = smoothstep(0.0, 0.72, vUv.y) * (0.3 + 0.7 * vUv.y);
        float rays = 0.62 + 0.38 * sin(vUv.x * 34.0 + sin(vUv.x * 9.0 + uTime * 0.17) * 2.0);
        rays *= 0.75 + 0.25 * vnoise(vec2(vUv.x * 9.0 + uTime * 0.05, vUv.y * 2.0 - uTime * 0.08));
        float dust = 0.75 + 0.25 * vnoise(vec2(vUv.x * 22.0, vUv.y * 14.0 + uTime * 0.2));
        float alpha = edge * along * rays * dust * uIntensity * uOpacity;
        gl_FragColor = vec4(uColor * (1.05 + 0.45 * along), alpha * 0.34);
      }
    `,
  }) as GodRayMaterial
}

/* ------------------------------------------------------------------ */
/* Rain streaks / high-altitude wind streaks                           */
/* ------------------------------------------------------------------ */
export class StreakSystem {
  mesh: THREE.Mesh
  geometry: THREE.InstancedBufferGeometry
  material: THREE.ShaderMaterial
  private maxDrops: number

  constructor(qualityDensity: number, maxDrops: number, style: 'rain' | 'wind') {
    this.maxDrops = Math.max(32, Math.floor(maxDrops * qualityDensity))
    const quad = new THREE.InstancedBufferGeometry()
    quad.setAttribute('position', new THREE.Float32BufferAttribute([
      -1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0,
    ], 3))
    quad.setIndex([0, 1, 2, 0, 2, 3])
    const bases = new Float32Array(this.maxDrops * 3)
    const params = new Float32Array(this.maxDrops * 4)
    let seed = style === 'rain' ? 90210 : 7331
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0
      return seed / 4294967296
    }
    for (let i = 0; i < this.maxDrops; i++) {
      bases[i * 3] = rnd()
      bases[i * 3 + 1] = rnd()
      bases[i * 3 + 2] = rnd()
      params[i * 4] = style === 'rain' ? 0.72 + rnd() * 0.7 : 1.1 + rnd() * 0.8
      params[i * 4 + 1] = style === 'rain' ? 0.55 + rnd() * 0.9 : 2.2 + rnd() * 2.4
      params[i * 4 + 2] = style === 'rain' ? 0.012 + rnd() * 0.012 : 0.018 + rnd() * 0.014
      params[i * 4 + 3] = rnd() * 6.283
    }
    quad.setAttribute('aBase', new THREE.InstancedBufferAttribute(bases, 3))
    quad.setAttribute('aParams', new THREE.InstancedBufferAttribute(params, 4))
    quad.instanceCount = this.maxDrops
    this.geometry = quad

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uCenter: { value: new THREE.Vector3() },
        uWind: { value: new THREE.Vector2(0.4, 0.2) },
        uStyle: { value: style === 'rain' ? 0 : 1 },
        uColor: { value: new THREE.Color(style === 'rain' ? '#a9c4e8' : '#d6e8ff') },
        uOpacity: { value: style === 'rain' ? 0.5 : 0.6 },
        uSlant: { value: style === 'rain' ? 0.3 : 1.25 },
      },
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.NormalBlending,
      side: THREE.DoubleSide,
      fog: false,
      vertexShader: /* glsl */ `
        attribute vec3 aBase;
        attribute vec4 aParams;
        uniform float uTime;
        uniform vec3 uCenter;
        uniform vec2 uWind;
        uniform float uStyle;
        uniform float uSlant;
        varying vec2 vQuad;
        varying float vFade;
        void main() {
          float box = mix(38.0, 52.0, uStyle);
          float height = mix(28.0, 24.0, uStyle);
          vec2 rel = mod(aBase.xz * box - uCenter.xz + 0.5 * box, box) - 0.5 * box;
          float fall = fract(aBase.y - uTime * aParams.x);
          vec3 head = vec3(uCenter.x + rel.x, uCenter.y + height * (0.5 - fall), uCenter.z + rel.y);
          vec3 dirDrop = normalize(vec3(uWind.x * uSlant, -1.0, uWind.y * uSlant));
          vec3 toCam = normalize(cameraPosition - head);
          vec3 side = normalize(cross(dirDrop, toCam));
          float len = aParams.y * mix(1.0, 1.7, uStyle);
          float width = aParams.z * mix(1.0, 1.25, uStyle);
          vec3 worldPos = head + side * position.x * width - dirDrop * position.y * len;
          vQuad = vec2(position.x, position.y);
          float dist = distance(cameraPosition, head);
          vFade = smoothstep(0.6, 2.2, dist) * (1.0 - smoothstep(box * 0.34, box * 0.5, dist));
          gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        varying vec2 vQuad;
        varying float vFade;
        uniform vec3 uColor;
        uniform float uOpacity;
        void main() {
          float across = 1.0 - abs(vQuad.x);
          across = smoothstep(0.0, 0.85, across);
          float along = smoothstep(0.0, 0.15, vQuad.y) * smoothstep(1.0, 0.25, vQuad.y);
          float alpha = across * along * vFade * uOpacity;
          if (alpha < 0.008) discard;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
    })
    this.mesh = new THREE.Mesh(quad, this.material)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 8
    this.mesh.name = style === 'rain' ? 'RainStreaks' : 'WindStreaks'
  }

  update(time: number, center: THREE.Vector3, windX: number, windZ: number, amount: number, opacity: number): void {
    const m = this.material.uniforms
    m.uTime.value = time
    ;(m.uCenter.value as THREE.Vector3).copy(center)
    ;(m.uWind.value as THREE.Vector2).set(windX, windZ)
    m.uOpacity.value = opacity
    const count = Math.floor(this.maxDrops * Math.max(0, Math.min(1, amount)))
    this.geometry.instanceCount = count
    this.mesh.visible = count > 1
  }
}

/* ------------------------------------------------------------------ */
/* Puddle ripple ring decals                                           */
/* ------------------------------------------------------------------ */
export class RippleSystem {
  mesh: THREE.Mesh
  material: THREE.ShaderMaterial
  geometry: THREE.InstancedBufferGeometry

  constructor() {
    const quad = new THREE.InstancedBufferGeometry()
    quad.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3))
    quad.setIndex([0, 1, 2, 0, 2, 3])
    this.geometry = quad
    this.material = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uOpacity: { value: 1 } },
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      fog: false,
      vertexShader: /* glsl */ `
        attribute vec3 aCenter;
        attribute vec2 aSizePhase;
        varying vec2 vUv;
        varying float vPhase;
        void main() {
          vec3 wp = aCenter + vec3(position.x * aSizePhase.x, 0.0, position.y * aSizePhase.x);
          vUv = vec2(position.x + 0.5, position.y) * 2.0 - 1.0;
          vPhase = aSizePhase.y;
          gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        varying vec2 vUv;
        varying float vPhase;
        uniform float uTime;
        uniform float uOpacity;
        void main() {
          float r = length(vUv);
          float t = fract(uTime * 0.55 + vPhase);
          float radius = 0.12 + t * 0.8;
          float ring = smoothstep(0.075, 0.0, abs(r - radius));
          float t2 = fract(uTime * 0.55 + vPhase + 0.46);
          float ring2 = smoothstep(0.05, 0.0, abs(r - (0.1 + t2 * 0.72))) * 0.55;
          float fade = (1.0 - t) * (1.0 - t) * 0.85 + (1.0 - t2) * (1.0 - t2) * 0.35;
          float a = (ring + ring2) * fade * smoothstep(1.0, 0.86, r) * uOpacity;
          if (a < 0.005) discard;
          gl_FragColor = vec4(vec3(0.55, 0.72, 0.95), a * 0.72);
        }
      `,
    })
    this.mesh = new THREE.Mesh(quad, this.material)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 3
    this.mesh.name = 'PuddleRipples'
  }

  setPoints(points: { x: number; y: number; z: number; size: number; phase: number }[], qualityDensity: number): void {
    const count = Math.max(4, Math.floor(points.length * Math.min(1, qualityDensity + 0.25)))
    const centers = new Float32Array(count * 3)
    const sizePhase = new Float32Array(count * 2)
    for (let i = 0; i < count; i++) {
      const p = points[i % points.length]
      centers[i * 3] = p.x
      centers[i * 3 + 1] = p.y
      centers[i * 3 + 2] = p.z
      sizePhase[i * 2] = p.size
      sizePhase[i * 2 + 1] = p.phase
    }
    this.geometry.setAttribute('aCenter', new THREE.InstancedBufferAttribute(centers, 3))
    this.geometry.setAttribute('aSizePhase', new THREE.InstancedBufferAttribute(sizePhase, 2))
    this.geometry.instanceCount = count
  }

  update(time: number, opacity: number): void {
    this.material.uniforms.uTime.value = time
    this.material.uniforms.uOpacity.value = opacity
    this.mesh.visible = opacity > 0.01
  }
}

/* ------------------------------------------------------------------ */
/* Steam vents                                                         */
/* ------------------------------------------------------------------ */
export class SteamSystem {
  points: THREE.Points
  material: THREE.ShaderMaterial

  constructor(origins: { x: number; y: number; z: number }[], qualityDensity: number) {
    const perVent = Math.max(4, Math.floor(14 * qualityDensity))
    const count = origins.length * perVent
    const aOrigin = new Float32Array(count * 3)
    const aSeed = new Float32Array(count * 4)
    let seed = 1234567
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0
      return seed / 4294967296
    }
    let idx = 0
    for (const o of origins) {
      for (let j = 0; j < perVent; j++) {
        aOrigin[idx * 3] = o.x + (rnd() - 0.5) * 0.45
        aOrigin[idx * 3 + 1] = o.y
        aOrigin[idx * 3 + 2] = o.z + (rnd() - 0.5) * 0.45
        aSeed[idx * 4] = j / perVent + rnd() * 0.04
        aSeed[idx * 4 + 1] = 0.11 + rnd() * 0.07
        aSeed[idx * 4 + 2] = 1.0 + rnd() * 1.4
        aSeed[idx * 4 + 3] = 2.8 + rnd() * 2.6
        idx++
      }
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(aOrigin, 3))
    geo.setAttribute('aSeed', new THREE.BufferAttribute(aSeed, 4))
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uWind: { value: new THREE.Vector2(0.3, 0.1) },
      },
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.NormalBlending,
      vertexShader: /* glsl */ `
        attribute vec4 aSeed;
        uniform float uTime;
        uniform float uPixelRatio;
        uniform vec2 uWind;
        varying float vAlpha;
        void main() {
          float t = fract(aSeed.x + uTime * aSeed.y);
          vec3 p = position;
          float sway = t * t;
          p.x += sin(aSeed.x * 31.0 + uTime * 0.6 + t * 2.4) * 0.42 * t + uWind.x * t * 1.6;
          p.z += cos(aSeed.x * 27.0 + uTime * 0.5 + t * 2.1) * 0.42 * t + uWind.y * t * 1.6;
          p.y += t * aSeed.w;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = aSeed.z * (0.6 + t * 2.6) * uPixelRatio * (260.0 / max(1.0, -mv.z));
          vAlpha = smoothstep(0.0, 0.16, t) * pow(1.0 - t, 1.5);
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        varying float vAlpha;
        void main() {
          vec2 c = gl_PointCoord - 0.5;
          float d = length(c) * 2.0;
          float a = smoothstep(1.0, 0.15, d) * vAlpha * 0.2;
          if (a < 0.004) discard;
          gl_FragColor = vec4(vec3(0.58, 0.66, 0.76), a);
        }
      `,
    })
    this.points = new THREE.Points(geo, this.material)
    this.points.frustumCulled = false
    this.points.renderOrder = 6
    this.points.name = 'SteamVents'
  }

  update(time: number, windX: number, windZ: number, pixelRatio: number): void {
    this.material.uniforms.uTime.value = time
    this.material.uniforms.uPixelRatio.value = pixelRatio
    ;(this.material.uniforms.uWind.value as THREE.Vector2).set(windX, windZ)
  }
}

/* ------------------------------------------------------------------ */
/* Golden pollen / dust motes                                          */
/* ------------------------------------------------------------------ */
export class MoteSystem {
  points: THREE.Points
  material: THREE.ShaderMaterial
  maxCount: number

  constructor(qualityDensity: number) {
    this.maxCount = Math.max(24, Math.floor(360 * qualityDensity))
    const origins = new Float32Array(this.maxCount * 4)
    let seed = 555111
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0
      return seed / 4294967296
    }
    for (let i = 0; i < this.maxCount; i++) {
      origins[i * 4] = rnd()
      origins[i * 4 + 1] = rnd()
      origins[i * 4 + 2] = rnd()
      origins[i * 4 + 3] = rnd()
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.maxCount * 3), 3))
    geo.setAttribute('aSeed', new THREE.BufferAttribute(origins, 4))
    geo.setDrawRange(0, this.maxCount)
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uCenter: { value: new THREE.Vector3() },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uOpacity: { value: 1 },
      },
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec4 aSeed;
        uniform float uTime;
        uniform vec3 uCenter;
        uniform float uPixelRatio;
        varying float vAlpha;
        varying float vWarm;
        void main() {
          vec3 box = vec3(30.0, 18.0, 30.0);
          vec3 drift = vec3(
            sin(uTime * 0.11 + aSeed.w * 40.0) * 1.6 + uTime * 0.16 * (0.4 + aSeed.x),
            sin(uTime * 0.17 + aSeed.x * 30.0) * 1.1 + cos(uTime * 0.07 + aSeed.z * 24.0) * 0.9,
            cos(uTime * 0.09 + aSeed.y * 31.0) * 1.6 + uTime * 0.06
          );
          vec3 p = aSeed.xyz * box + drift;
          p = mod(p - uCenter + 0.5 * box, box) - 0.5 * box + uCenter;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float size = mix(0.035, 0.12, fract(aSeed.w * 13.7));
          gl_PointSize = max(1.4, size * uPixelRatio * (520.0 / max(1.0, -mv.z)));
          float twinkle = 0.55 + 0.45 * sin(uTime * 1.7 + aSeed.w * 60.0);
          float dist = length(p - uCenter);
          vAlpha = twinkle * smoothstep(15.0, 4.0, dist) * smoothstep(0.7, 2.2, dist);
          vWarm = aSeed.y;
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        varying float vAlpha;
        varying float vWarm;
        uniform float uOpacity;
        void main() {
          vec2 c = gl_PointCoord - 0.5;
          float d = length(c) * 2.0;
          float a = smoothstep(1.0, 0.0, d);
          a = a * a * vAlpha * uOpacity;
          if (a < 0.004) discard;
          vec3 col = mix(vec3(1.0, 0.64, 0.26), vec3(1.0, 0.88, 0.58), vWarm) * 2.1;
          gl_FragColor = vec4(col, a * 0.85);
        }
      `,
    })
    this.points = new THREE.Points(geo, this.material)
    this.points.frustumCulled = false
    this.points.renderOrder = 7
    this.points.name = 'DawnMotes'
  }

  update(time: number, center: THREE.Vector3, pixelRatio: number, amount: number): void {
    const u = this.material.uniforms
    u.uTime.value = time
    ;(u.uCenter.value as THREE.Vector3).copy(center)
    u.uPixelRatio.value = pixelRatio
    u.uOpacity.value = amount
    const count = Math.floor(this.maxCount * Math.max(0, Math.min(1, amount)))
    this.points.geometry.setDrawRange(0, count)
    this.points.visible = count > 2
  }
}

/* ------------------------------------------------------------------ */
/* Swaying catenary cables                                             */
/* ------------------------------------------------------------------ */
export interface CableHandle {
  mesh: THREE.Mesh
  material: THREE.ShaderMaterial
}

export function createCable(
  start: THREE.Vector3,
  end: THREE.Vector3,
  sag: number,
  radius = 0.035,
  color: THREE.ColorRepresentation = '#101216',
): CableHandle {
  const dx = end.x - start.x
  const dz = end.z - start.z
  const len = Math.hypot(dx, dz)
  const curve = new THREE.LineCurve3(new THREE.Vector3(-len / 2, 0, 0), new THREE.Vector3(len / 2, 0, 0))
  const geo = new THREE.TubeGeometry(curve, 28, radius, 5, false)
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uWind: { value: 0.4 },
      uSag: { value: sag },
      uPhase: { value: Math.abs(dx * 0.37 + dz * 0.73 + start.y * 0.19) },
      uColor: { value: new THREE.Color(color) },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uWind;
      uniform float uSag;
      uniform float uPhase;
      void main() {
        float t = uv.x;
        float bend = sin(t * 3.14159265);
        vec3 p = position;
        float gust = 0.55 + uWind * 0.9;
        p.y -= uSag * 4.0 * t * (1.0 - t);
        p.y += bend * (sin(uTime * 1.7 + uPhase) * 0.16 * gust + sin(uTime * 3.1 + uPhase * 1.9 + t * 5.0) * 0.05 * gust);
        p.z += bend * (sin(uTime * 1.25 + uPhase * 1.6) * 0.52 + 0.22) * gust * (0.3 + 0.7 * sin(t * 3.14159));
        p.x += bend * sin(uTime * 0.8 + uPhase) * 0.06 * uWind;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform vec3 uColor;
      void main() {
        gl_FragColor = vec4(uColor, 1.0);
      }
    `,
  })
  const mesh = new THREE.Mesh(geo, material)
  mesh.position.set((start.x + end.x) / 2, (start.y + end.y) / 2, (start.z + end.z) / 2)
  mesh.rotation.y = Math.atan2(-dz, dx)
  mesh.frustumCulled = false
  mesh.name = 'SwayingCable'
  return { mesh, material }
}
