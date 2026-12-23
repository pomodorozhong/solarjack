// Building blocks for the cel-shaded scenes: banded toon materials, ink
// outlines, lights with shadows, a sky, and a few effects. One Kit holds
// everything a scene creates, so switching scenes can throw it all away.

import * as THREE from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mulberry32} from '../lib/blackjack/cards.ts'

export type Col = number | string
export type Vec = [number, number, number]

export type Opt = {
  /** Draw an ink outline. On by default for toon materials. */
  outline?: boolean
  cast?: boolean
  receive?: boolean
  rx?: number
  ry?: number
  rz?: number
  /** Sides of a cylinder or cone. */
  seg?: number
  parent?: THREE.Object3D
}

export type TableDef = {shape: 'half' | 'round' | 'rect'; felt: Col; rim: Col; leg: Col; line: Col}

export type DealerDef = {
  head: 'human' | 'robot' | 'mask' | 'lantern' | 'diver'
  hat: 'none' | 'top' | 'visor' | 'straw' | 'hood' | 'leaf' | 'cap' | 'halo'
  skin: Col
  cloth: Col
  accent: Col
  hair: Col
  /** Eye colour. Robots, masks and lanterns glow in it. */
  eye: Col
}

export type SceneDef = {
  name: string
  mood: string
  /** Sky colours: top, horizon, bottom. */
  sky: [Col, Col, Col]
  /** Fog colour and density. */
  fog: [Col, number]
  /** Sky light, ground bounce light, strength. */
  hemi: [Col, Col, number]
  /** The main light, which casts the shadows. A spot is a lamp near the table; otherwise it is a sun. */
  key: {color: Col; power: number; pos: Vec; spot?: boolean}
  exposure: number
  /** Glow strength, radius and brightness threshold. */
  bloom: [number, number, number]
  /** Number of shading bands, and how dark the darkest one is (0 to 1). */
  steps: number
  floor: number
  /** Outline colour and thickness in metres. */
  outline: [Col, number]
  table: TableDef
  dealer: DealerDef
  cardBack: Col
  build: (k: Kit) => void
}

type Tick = (time: number, delta: number) => void

export class Kit {
  readonly root = new THREE.Group()
  readonly def: SceneDef
  /** Repeatable random numbers, so a scene looks the same every visit. */
  readonly rand: () => number
  readonly gradient: THREE.DataTexture
  readonly ink: THREE.MeshBasicMaterial
  readonly keyLight: THREE.DirectionalLight | THREE.SpotLight
  private readonly ticks: Tick[] = []
  private readonly mats = new Map<string, THREE.MeshToonMaterial>()

  constructor(def: SceneDef, seed: number) {
    this.def = def
    this.rand = mulberry32(seed)

    const bands = new Uint8Array(def.steps)
    for (let i = 0; i < def.steps; i++) {
      bands[i] = Math.round(255 * (def.floor + ((1 - def.floor) * i) / Math.max(1, def.steps - 1)))
    }
    this.gradient = new THREE.DataTexture(bands, def.steps, 1, THREE.RedFormat)
    this.gradient.minFilter = this.gradient.magFilter = THREE.NearestFilter
    this.gradient.needsUpdate = true

    // Outlines are the object drawn again, slightly fatter, inside out.
    const thickness = def.outline[1]
    this.ink = new THREE.MeshBasicMaterial({color: def.outline[0], side: THREE.BackSide})
    this.ink.onBeforeCompile = shader => {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\ntransformed += normalize(normal) * ${thickness.toFixed(4)};`,
      )
    }

    this.root.add(new THREE.HemisphereLight(def.hemi[0], def.hemi[1], def.hemi[2]))

    const target = new THREE.Object3D()
    target.position.set(0, 0.8, -0.5)
    this.root.add(target)
    if (def.key.spot) {
      const spot = new THREE.SpotLight(def.key.color, def.key.power, 14, 1.0, 0.55, 1.6)
      spot.shadow.camera.near = 0.3
      spot.shadow.camera.far = 14
      this.keyLight = spot
    } else {
      const sun = new THREE.DirectionalLight(def.key.color, def.key.power)
      const camera = sun.shadow.camera
      camera.left = camera.bottom = -7
      camera.right = camera.top = 7
      camera.near = 0.5
      camera.far = 40
      this.keyLight = sun
    }
    const key = this.keyLight
    const [x, y, z] = def.key.pos
    if (def.key.spot) key.position.set(x, y, z)
    else key.position.set(x, y, z).normalize().multiplyScalar(16).add(target.position)
    key.target = target
    key.castShadow = true
    key.shadow.mapSize.set(2048, 2048)
    key.shadow.bias = -0.0006
    key.shadow.normalBias = 0.03
    key.shadow.radius = 2.5
    this.root.add(key)

    this.sky()
  }

  private sky() {
    const [top, horizon, bottom] = this.def.sky
    const canvas = document.createElement('canvas')
    canvas.width = 4
    canvas.height = 256
    const context = canvas.getContext('2d')!
    const fill = context.createLinearGradient(0, 0, 0, 256)
    fill.addColorStop(0, new THREE.Color(top).getStyle())
    fill.addColorStop(0.5, new THREE.Color(horizon).getStyle())
    fill.addColorStop(1, new THREE.Color(bottom).getStyle())
    context.fillStyle = fill
    context.fillRect(0, 0, 4, 256)
    const map = new THREE.CanvasTexture(canvas)
    map.colorSpace = THREE.SRGBColorSpace
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(70, 24, 16),
      new THREE.MeshBasicMaterial({map, side: THREE.BackSide, fog: false, depthWrite: false}),
    )
    dome.renderOrder = -1
    this.root.add(dome)
  }

  /** A banded, shadow-catching material. */
  mat(color: Col, o: {emissive?: Col; power?: number; map?: THREE.Texture; opacity?: number} = {}): THREE.MeshToonMaterial {
    const key = `${color}|${o.emissive ?? ''}|${o.power ?? ''}|${o.opacity ?? ''}`
    if (!o.map) {
      const cached = this.mats.get(key)
      if (cached) return cached
    }
    const material = new THREE.MeshToonMaterial({color, gradientMap: this.gradient, map: o.map ?? null})
    if (o.emissive !== undefined) {
      material.emissive.set(o.emissive)
      material.emissiveIntensity = o.power ?? 1
    }
    if (o.opacity !== undefined) {
      material.transparent = true
      material.opacity = o.opacity
      material.depthWrite = false
    }
    if (!o.map) this.mats.set(key, material)
    return material
  }

  /** A material that gives off light and blooms. It ignores the lights in the scene. */
  glow(color: Col, power = 2.5, o: {fog?: boolean; opacity?: number} = {}): THREE.MeshBasicMaterial {
    const material = new THREE.MeshBasicMaterial({color: new THREE.Color(color).multiplyScalar(power), fog: o.fog ?? true})
    if (o.opacity !== undefined) {
      material.transparent = true
      material.opacity = o.opacity
      material.depthWrite = false
    }
    return material
  }

  private resolve(c: Col | THREE.Material): THREE.Material {
    return typeof c === 'object' ? c : this.mat(c)
  }

  add(geometry: THREE.BufferGeometry, c: Col | THREE.Material, x: number, y: number, z: number, o: Opt = {}): THREE.Mesh {
    const material = this.resolve(c)
    const lit = material instanceof THREE.MeshToonMaterial && !material.transparent
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(x, y, z)
    mesh.rotation.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0)
    mesh.castShadow = o.cast ?? lit
    mesh.receiveShadow = o.receive ?? lit
    if (o.outline ?? lit) mesh.add(new THREE.Mesh(geometry, this.ink))
    ;(o.parent ?? this.root).add(mesh)
    return mesh
  }

  box(w: number, h: number, d: number, c: Col | THREE.Material, x: number, y: number, z: number, o?: Opt) {
    return this.add(new THREE.BoxGeometry(w, h, d), c, x, y, z, o)
  }

  /** A box with rounded edges, which takes an outline more cleanly than a sharp one. */
  rbox(w: number, h: number, d: number, c: Col | THREE.Material, x: number, y: number, z: number, o?: Opt) {
    return this.add(new RoundedBoxGeometry(w, h, d, 3, Math.min(w, h, d) * 0.22), c, x, y, z, o)
  }

  cyl(top: number, bottom: number, h: number, c: Col | THREE.Material, x: number, y: number, z: number, o?: Opt) {
    return this.add(new THREE.CylinderGeometry(top, bottom, h, o?.seg ?? 20), c, x, y, z, o)
  }

  ball(r: number, c: Col | THREE.Material, x: number, y: number, z: number, o?: Opt) {
    return this.add(new THREE.SphereGeometry(r, 20, 14), c, x, y, z, o)
  }

  cone(r: number, h: number, c: Col | THREE.Material, x: number, y: number, z: number, o?: Opt) {
    return this.add(new THREE.ConeGeometry(r, h, o?.seg ?? 14), c, x, y, z, o)
  }

  /** A rounded rod from one point to another. */
  limb(a: Vec, b: Vec, r: number, c: Col | THREE.Material, o?: Opt) {
    const from = new THREE.Vector3(...a)
    const to = new THREE.Vector3(...b)
    const length = from.distanceTo(to)
    const mid = from.clone().add(to).multiplyScalar(0.5)
    const mesh = this.add(new THREE.CapsuleGeometry(r, length, 4, 10), c, mid.x, mid.y, mid.z, o)
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.sub(from).normalize())
    return mesh
  }

  /** A small lamp. It lights nearby surfaces but casts no shadows. */
  point(color: Col, power: number, x: number, y: number, z: number, distance = 8): THREE.PointLight {
    const light = new THREE.PointLight(color, power, distance, 1.8)
    light.position.set(x, y, z)
    this.root.add(light)
    return light
  }

  /** A visible beam of light, pointing down from its tip. */
  shaft(x: number, y: number, z: number, r: number, h: number, color: Col, opacity = 0.12, o: Opt = {}) {
    const material = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
    return this.add(new THREE.ConeGeometry(r, h, 20, 1, true), material, x, y - h / 2, z, {...o, outline: false, cast: false})
  }

  /** Drifting specks inside a box: dust, rain, snow, sparks, bubbles. */
  particles(
    count: number,
    color: Col,
    size: number,
    center: Vec,
    box: Vec,
    velocity: Vec,
    o: {sway?: number; add?: boolean; opacity?: number; fog?: boolean} = {},
  ): THREE.Points {
    const positions = new Float32Array(count * 3)
    for (let i = 0; i < count * 3; i++) positions[i] = center[i % 3] + (this.rand() - 0.5) * box[i % 3]
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    const material = new THREE.PointsMaterial({
      color,
      size,
      transparent: true,
      opacity: o.opacity ?? 0.9,
      depthWrite: false,
      blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending,
      fog: o.fog ?? true,
    })
    const points = new THREE.Points(geometry, material)
    this.root.add(points)
    const moving = velocity.some(v => v !== 0) || o.sway
    if (moving) {
      this.tick((time, delta) => {
        for (let i = 0; i < count; i++) {
          for (let axis = 0; axis < 3; axis++) {
            const at = i * 3 + axis
            let value = positions[at] + velocity[axis] * delta
            if (o.sway && axis !== 1) value += Math.sin(time * 1.3 + i * 1.7 + axis) * o.sway * delta
            const low = center[axis] - box[axis] / 2
            if (value < low) value += box[axis]
            else if (value > low + box[axis]) value -= box[axis]
            positions[at] = value
          }
        }
        geometry.attributes.position.needsUpdate = true
      })
    }
    return points
  }

  /** Runs every frame while this scene is showing. */
  tick(fn: Tick) {
    this.ticks.push(fn)
  }

  update(time: number, delta: number) {
    for (const fn of this.ticks) fn(time, delta)
  }

  dispose() {
    const seen = new Set<{dispose: () => void}>()
    this.root.traverse(object => {
      const item = object as THREE.Mesh
      if (item.geometry) seen.add(item.geometry)
      const materials = Array.isArray(item.material) ? item.material : item.material ? [item.material] : []
      for (const material of materials) {
        seen.add(material)
        const map = (material as THREE.MeshToonMaterial).map
        if (map) seen.add(map)
      }
      const shadow = (object as THREE.DirectionalLight).shadow
      if (shadow?.map) seen.add(shadow.map)
    })
    seen.add(this.gradient)
    for (const item of seen) item.dispose()
    this.root.removeFromParent()
    this.ticks.length = 0
  }
}
