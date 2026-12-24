'use client'

import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { QualityTier } from '@/lib/store/useSimStore'
import { withBasePath } from '@/lib/basePath'

const SUN_DIR = new THREE.Vector3(0.76, 0.34, 0.55).normalize()

const EARTH_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalWorld;
  varying vec3 vPosWorld;

  void main() {
    vUv = uv;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vPosWorld = worldPos.xyz;
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`

const EARTH_FRAGMENT = /* glsl */ `
  uniform sampler2D uDayMap;
  uniform sampler2D uNightMap;
  uniform sampler2D uSpecMap;
  uniform vec3 uSunDir;

  varying vec2 vUv;
  varying vec3 vNormalWorld;
  varying vec3 vPosWorld;

  void main() {
    vec3 N = normalize(vNormalWorld);
    vec3 L = normalize(uSunDir);
    vec3 V = normalize(cameraPosition - vPosWorld);

    float ndl = dot(N, L);
    float dayFactor = smoothstep(-0.16, 0.22, ndl);
    float diffuse = max(ndl, 0.0);

    vec3 dayTex = texture2D(uDayMap, vUv).rgb;
    vec3 nightTex = texture2D(uNightMap, vUv).rgb;
    float oceanMask = texture2D(uSpecMap, vUv).r;

    // Slight tonal refinement so Earth feels photographic on #07080a canvas
    vec3 dayLit = dayTex * (0.08 + 1.02 * pow(diffuse, 0.88));

    // Restrained ocean specular glint
    vec3 H = normalize(L + V);
    float spec = pow(max(dot(N, H), 0.0), 42.0) * oceanMask * dayFactor;
    dayLit += vec3(0.45, 0.58, 0.72) * spec * 0.42;

    // Soft twilight warmth right along the terminator
    float twilight = exp(-pow((ndl + 0.02) * 8.5, 2.0));
    vec3 twilightTint = vec3(0.28, 0.16, 0.12) * twilight * 0.22;

    // Subtle city lights + faint ambient blue-slate dark hemisphere so Earth silhouette stays legible
    float nightFactor = 1.0 - smoothstep(-0.22, 0.12, ndl);
    vec3 darkBase = dayTex * 0.045 + vec3(0.012, 0.018, 0.032);
    vec3 cityLights = nightTex * vec3(1.05, 0.84, 0.55) * 0.95 * nightFactor;

    vec3 surface = mix(darkBase + cityLights, dayLit, dayFactor) + twilightTint;

    // Delicate surface Rayleigh limb haze on sunlit side
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.4);
    float limbSun = smoothstep(-0.32, 0.45, ndl);
    vec3 rimColor = mix(vec3(0.14, 0.28, 0.48), vec3(0.34, 0.72, 1.0), limbSun);
    surface += rimColor * fresnel * (0.14 + 0.52 * limbSun);

    gl_FragColor = vec4(surface, 1.0);
  }
`

const CLOUDS_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalWorld;

  void main() {
    vUv = uv;
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const CLOUDS_FRAGMENT = /* glsl */ `
  uniform sampler2D uCloudMap;
  uniform vec3 uSunDir;

  varying vec2 vUv;
  varying vec3 vNormalWorld;

  void main() {
    vec3 N = normalize(vNormalWorld);
    float ndl = dot(N, normalize(uSunDir));
    float lit = smoothstep(-0.22, 0.35, ndl);

    float lum = texture2D(uCloudMap, vUv).r;
    float alpha = smoothstep(0.24, 0.86, lum) * 0.36 * (0.14 + 0.86 * lit);
    vec3 col = mix(vec3(0.08, 0.12, 0.18), vec3(0.92, 0.96, 1.0), lit);

    gl_FragColor = vec4(col, alpha);
  }
`

const ATMO_VERTEX = /* glsl */ `
  varying vec3 vNormalWorld;
  varying vec3 vPosWorld;

  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vPosWorld = worldPos.xyz;
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`

const ATMO_FRAGMENT = /* glsl */ `
  uniform vec3 uSunDir;
  varying vec3 vNormalWorld;
  varying vec3 vPosWorld;

  void main() {
    vec3 N = normalize(vNormalWorld);
    vec3 V = normalize(cameraPosition - vPosWorld);
    float ndv = max(dot(N, V), 0.0);
    // BackSide shell: intensity peaks softly near the horizon rim
    float rim = pow(clamp(0.66 - ndv, 0.0, 1.0) / 0.66, 2.8);
    float sun = smoothstep(-0.45, 0.45, dot(N, normalize(uSunDir)));
    vec3 color = mix(vec3(0.16, 0.36, 0.64), vec3(0.36, 0.76, 1.0), sun);
    float alpha = rim * (0.12 + 0.48 * sun);
    gl_FragColor = vec4(color, alpha);
  }
`

interface EarthGlobeProps {
  showStars: boolean
  qualityTier: QualityTier
  reducedMotion: boolean
}

export function EarthGlobe({ showStars, qualityTier, reducedMotion }: EarthGlobeProps) {
  const { gl } = useThree()
  const earthRef = useRef<THREE.Mesh>(null)
  const cloudsRef = useRef<THREE.Mesh>(null)

  // Load 2K textures locally with proper cleanup on unmount
  const textures = useMemo(() => {
    const loader = new THREE.TextureLoader()
    const maxAniso = Math.min(4, gl.capabilities.getMaxAnisotropy())

    const setup = (url: string, srgb: boolean) => {
      const tex = loader.load(url)
      tex.wrapS = THREE.RepeatWrapping
      tex.wrapT = THREE.ClampToEdgeWrapping
      tex.anisotropy = maxAniso
      tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
      return tex
    }

    return {
      day: setup(withBasePath('/textures/earth-day-2k.jpg'), true),
      night: setup(withBasePath('/textures/earth-night-2k.jpg'), true),
      spec: setup(withBasePath('/textures/earth-specular-2048.jpg'), false),
      clouds: setup(withBasePath('/textures/earth-clouds-2k.jpg'), false),
    }
  }, [gl])

  useEffect(() => {
    return () => {
      textures.day.dispose()
      textures.night.dispose()
      textures.spec.dispose()
      textures.clouds.dispose()
    }
  }, [textures])

  const segments = qualityTier === 'lite' ? 40 : 64
  const earthGeo = useMemo(() => new THREE.SphereGeometry(1, segments, Math.round(segments * 0.75)), [segments])
  const cloudGeo = useMemo(() => new THREE.SphereGeometry(1.006, 48, 36), [])
  const atmoGeo = useMemo(() => new THREE.SphereGeometry(1.034, 48, 36), [])

  useEffect(() => {
    return () => {
      earthGeo.dispose()
    }
  }, [earthGeo])

  useEffect(() => {
    return () => {
      cloudGeo.dispose()
      atmoGeo.dispose()
    }
  }, [cloudGeo, atmoGeo])

  const earthMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uDayMap: { value: textures.day },
          uNightMap: { value: textures.night },
          uSpecMap: { value: textures.spec },
          uSunDir: { value: SUN_DIR },
        },
        vertexShader: EARTH_VERTEX,
        fragmentShader: EARTH_FRAGMENT,
      }),
    [textures]
  )

  const cloudsMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uCloudMap: { value: textures.clouds },
          uSunDir: { value: SUN_DIR },
        },
        vertexShader: CLOUDS_VERTEX,
        fragmentShader: CLOUDS_FRAGMENT,
        transparent: true,
        depthWrite: false,
      }),
    [textures]
  )

  const atmoMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uSunDir: { value: SUN_DIR },
        },
        vertexShader: ATMO_VERTEX,
        fragmentShader: ATMO_FRAGMENT,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.BackSide,
      }),
    []
  )

  useEffect(() => {
    return () => {
      earthMat.dispose()
      cloudsMat.dispose()
      atmoMat.dispose()
    }
  }, [earthMat, cloudsMat, atmoMat])

  // Restrained procedural starfield (deterministic PRNG for consistent visual polish)
  const starCount = qualityTier === 'high' ? 1100 : qualityTier === 'balanced' ? 650 : 350
  const { starGeo, starMat } = useMemo(() => {
    const positions = new Float32Array(starCount * 3)
    const colors = new Float32Array(starCount * 3)
    let seed = 42197
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0
      return seed / 4294967296
    }

    for (let i = 0; i < starCount; i++) {
      const u = rand()
      const v = rand()
      const theta = 2 * Math.PI * u
      const phi = Math.acos(2 * v - 1)
      const rad = 110 + rand() * 90

      positions[i * 3] = rad * Math.sin(phi) * Math.cos(theta)
      positions[i * 3 + 1] = rad * Math.sin(phi) * Math.sin(theta)
      positions[i * 3 + 2] = rad * Math.cos(phi)

      // Restrained astronomical star luminance (mostly faint, very few brighter stars)
      const mag = Math.pow(rand(), 3.2)
      const lum = 0.22 + mag * 0.65
      const tint = rand()
      if (tint < 0.18) {
        colors[i * 3] = lum * 0.86
        colors[i * 3 + 1] = lum * 0.93
        colors[i * 3 + 2] = lum
      } else if (tint > 0.86) {
        colors[i * 3] = lum
        colors[i * 3 + 1] = lum * 0.94
        colors[i * 3 + 2] = lum * 0.85
      } else {
        colors[i * 3] = lum
        colors[i * 3 + 1] = lum
        colors[i * 3 + 2] = lum
      }
    }

    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))

    const mat = new THREE.PointsMaterial({
      size: 1.35,
      sizeAttenuation: false,
      vertexColors: true,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    })
    return { starGeo: geo, starMat: mat }
  }, [starCount])

  useEffect(() => {
    return () => {
      starGeo.dispose()
      starMat.dispose()
    }
  }, [starGeo, starMat])

  // Slow independent axial rotation (paused under reduced motion)
  useFrame((_, delta) => {
    if (reducedMotion) return
    const dt = Math.min(delta, 0.05)
    if (earthRef.current) {
      earthRef.current.rotation.y += dt * 0.012
    }
    if (cloudsRef.current) {
      cloudsRef.current.rotation.y += dt * 0.016
    }
  })

  return (
    <group>
      {/* Tilt globe slightly so continents & terminator read dramatically while keeping radius = 1 exact */}
      <group rotation={[0.18, 2.35, -0.14]}>
        <mesh ref={earthRef} geometry={earthGeo} material={earthMat} renderOrder={1} />
        {qualityTier !== 'lite' && (
          <mesh ref={cloudsRef} geometry={cloudGeo} material={cloudsMat} renderOrder={2} />
        )}
      </group>
      <mesh geometry={atmoGeo} material={atmoMat} renderOrder={3} />
      {showStars && <points geometry={starGeo} material={starMat} renderOrder={0} />}
    </group>
  )
}
