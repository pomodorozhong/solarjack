// Building blocks for the cel-shaded scenes: banded toon materials, ink
// outlines, lights with shadows, a sky, and a few effects. One Kit holds
// everything a scene creates, so switching scenes can throw it all away.

import * as THREE from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mulberry32} from '../lib/blackjack/cards.ts'
import {canMerge, inkShell, joinFor, joinPieces, materialKey, placeIn, type Piece} from './merge.ts'
import {celShade, inkShade, speckShade, spriteMap, STEPPED, type Sprite} from './shading.ts'

export type Col = number | string
export type Vec = [number, number, number]

export type Opt = {
  /** Draw an ink outline. On by default for toon materials. */
  outline?: boolean
  /** Outline weight as a multiple of the scene's own. 1 by default; 0.3 to 0.5 suits small parts. */
  line?: number
  cast?: boolean
  receive?: boolean
  rx?: number
  ry?: number
  rz?: number
  /** Sides of a cylinder or cone. */
  seg?: number
  parent?: THREE.Object3D
}

export type TableDef = {
  shape: 'half' | 'round' | 'rect'
  felt: Col
  /** The padded rail round the edge, and the rest the dealer's cards lean on. */
  rim: Col
  /** The frame under the top, and the legs. */
  leg: Col
  /** Everything printed on the felt, and the inlay beside the rail. */
  line: Col
  /** Feet, collar and mouldings. A shade of `leg` by default. */
  trim?: Col
  /** Five chip colours. The player's stacks use the first three. */
  chips?: Col[]
  /** The stripes on the chips and the ring on their faces. */
  chipMark?: Col
  /** The card shoe and the discard tray. */
  shoe?: Col
  /** The tray that holds the dealer's chips. The colour of `leg` by default. */
  tray?: Col
  /** Round studs along the rail, in this colour. None by default. */
  studs?: Col
  /** The words left and right of the betting circle. */
  words?: [string, string]
  /**
   * Paints on the felt, under the printed lines. One unit is a millimetre, with 0,0 at x = 0, z = 0 and
   * y growing towards the player. The felt reaches at least x -1000 to 1000 and y -900 to 400.
   */
  paint?: (c: CanvasRenderingContext2D) => void
}

export type Expression = 'warm' | 'grin' | 'calm' | 'stern' | 'sly' | 'weary'

export type DealerDef = {
  head: 'human' | 'robot' | 'mask' | 'lantern' | 'diver'
  hat: 'none' | 'top' | 'visor' | 'straw' | 'hood' | 'leaf' | 'cap' | 'halo'
  skin: Col
  cloth: Col
  accent: Col
  hair: Col
  /** Eye colour. Robots, masks and lanterns glow in it. */
  eye: Col
  /** What the face looks like at rest. 'warm' by default. */
  expression?: Expression
  /** 'vest': an open jacket over a waistcoat. 'coat': a uniform buttoned across. 'robe': crossed over, with wide sleeves. */
  outfit?: 'vest' | 'coat' | 'robe'
  /** What is worn at the throat. A bow tie by default, or nothing with a coat or a robe. */
  neck?: 'bow' | 'tie' | 'scarf' | 'none'
  /** The jacket's shirt, cuffs and collar. Off-white by default. */
  shirt?: Col
  /** Gloves in this colour. */
  gloves?: Col
  /** Buttons, epaulettes and buckles. */
  metal?: Col
  /** The dealer's head itself when it is a robot's, a lantern's frame or a diver's helmet. */
  shell?: Col
  /** Human heads only. A bun needs the hat to be 'none'. */
  hairStyle?: 'short' | 'bob' | 'curly' | 'bun'
  /** Human heads only. */
  facialHair?: 'beard' | 'moustache'
  /** False leaves out the hair over the forehead, for a scene that builds a hat of its own. The temples stay. */
  fringe?: boolean
  /** How tall the flame inside a lantern head burns. 1 by default, low enough for a beard to hide it; 1.9 reaches the mouth. */
  flame?: number
  /** The mouth of a human or a mask. */
  mouth?: Col
  /** The bow tie, tie or scarf. The colour of `accent` by default. */
  tie?: Col
  /** The border round a hood's opening and along its shoulder cape. A shade of `cloth` by default. */
  hem?: Col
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
  /**
   * The main light, which casts the shadows. A spot is a lamp near the table; otherwise it is a sun.
   * `area` is how far a sun's shadows reach from the table, in metres (7 by default). Nothing beyond it
   * casts or catches a shadow. A lamp's shadows always fill its cone, so it ignores this.
   *
   * `step`, for a spot, makes its light fall in flat zones with crisp edges in place of a fade: as bright
   * everywhere as it is at the middle of the table, then one dimmer ring, then nothing. `reach` is how many
   * metres from the lamp the ring ends, 2.6 times as far as the table by default. The bright part is the
   * inner 55% of the reach and the inner three quarters of the cone.
   */
  key: {color: Col; power: number; pos: Vec; spot?: boolean; area?: number; step?: boolean; reach?: number}
  exposure: number
  /**
   * Glow strength, radius and brightness threshold. The threshold never acts below 1, which is as
   * bright as a lit surface can get, so only things that give off light bloom.
   */
  bloom: [number, number, number]
  /** Number of shading bands, and how dark the darkest one is (0 to 1). */
  steps: number
  floor: number
  /** Outline colour and thickness in metres. */
  outline: [Col, number]
  table: TableDef
  dealer: DealerDef
  cardBack: Col
  /**
   * Paints the emblem on the card backs in place of the usual sun. 0,0 is the middle of the card, which
   * reaches 200 either way across and 300 up and down. Fill and stroke start out in the pale line colour.
   */
  cardArt?: (c: CanvasRenderingContext2D) => void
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
  /** The dealer's moving parts, for a scene to hang its own details on. Set by buildDealer. */
  dealer?: {body: THREE.Group; head: THREE.Group; arms: THREE.Group; eyes: THREE.Group}
  /** Everything that makes up the table, for a scene to hang its own details on. Set by buildTable. */
  table?: THREE.Group
  private readonly ticks: Tick[] = []
  private readonly mats = new Map<string, THREE.MeshToonMaterial>()
  private readonly shells = new Map<THREE.BufferGeometry, Map<number, THREE.BufferGeometry>>()
  /** The flat ink under things that stand on a surface. Made when the first one is. */
  private contact: THREE.MeshBasicMaterial | null = null
  /** What the batch being built has added so far. */
  private batching: {parent: THREE.Object3D; meshes: THREE.Mesh[]} | null = null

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
    this.ink = new THREE.MeshBasicMaterial({color: def.outline[0], side: THREE.BackSide})
    this.ink.onBeforeCompile = inkShade(def.outline[1])

    this.root.add(new THREE.HemisphereLight(def.hemi[0], def.hemi[1], def.hemi[2]))

    const area = def.key.area ?? 7
    // Stand the sun far enough back that everything inside the area is in front of it.
    const reach = Math.max(16, area * 1.5)
    const target = new THREE.Object3D()
    target.position.set(0, 0.8, -0.5)
    this.root.add(target)
    if (def.key.spot) {
      const spot = new THREE.SpotLight(def.key.color, def.key.power, 14, 1.0, 0.55, 1.6)
      spot.shadow.camera.near = 0.3
      spot.shadow.camera.far = 14
      if (def.key.step) {
        const table = new THREE.Vector3(...def.key.pos).distanceTo(target.position)
        spot.intensity /= table ** spot.decay
        spot.decay = STEPPED
        spot.distance = def.key.reach ?? table * 2.6
        // Three ends a lamp's shadows where its reach ends; say so here for the sums below.
        spot.shadow.camera.far = spot.distance
      }
      this.keyLight = spot
    } else {
      const sun = new THREE.DirectionalLight(def.key.color, def.key.power)
      const camera = sun.shadow.camera
      camera.left = camera.bottom = -area
      camera.right = camera.top = area
      camera.near = 0.5
      camera.far = reach * 2.5
      this.keyLight = sun
    }
    const key = this.keyLight
    const [x, y, z] = def.key.pos
    if (def.key.spot) key.position.set(x, y, z)
    else key.position.set(x, y, z).normalize().multiplyScalar(reach).add(target.position)
    key.target = target
    key.castShadow = true
    // A cast shadow is as dark as the darkest band, so there is only one shadow tone.
    key.shadow.intensity = 1 - def.floor
    // A bigger area needs a bigger map to keep its edges clean.
    const detail = !def.key.spot && area > 9 ? 4096 : 2048
    key.shadow.mapSize.set(detail, detail)
    // How far the shadow stands off its caster, in metres on the table. Any more than the map's own
    // coarseness calls for, and the shadow of a stack of chips comes loose from the stack. The map
    // measures depth from 0 to 1, evenly for a sun but not for a lamp.
    const {near, far} = key.shadow.camera
    const away = key.position.distanceTo(target.position)
    const texel = (2 * (key instanceof THREE.SpotLight ? Math.tan(key.angle) * away : area)) / detail
    key.shadow.normalBias = texel
    key.shadow.bias = -0.003 * (key instanceof THREE.SpotLight ? (near * far) / (away * away * (far - near)) : 1 / (far - near))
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
    material.onBeforeCompile = celShade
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
    if (o.outline ?? lit) mesh.add(this.outline(geometry, o.line))
    ;(o.parent ?? this.root).add(mesh)
    this.batching?.meshes.push(mesh)
    return mesh
  }

  /** The ink outline of a shape. `add` does this for you; use it for a mesh made by hand, as a child of that mesh. */
  outline(geometry: THREE.BufferGeometry, line = 1): THREE.Mesh {
    let shells = this.shells.get(geometry)
    if (!shells) this.shells.set(geometry, (shells = new Map()))
    let shell = shells.get(line)
    if (!shell) shells.set(line, (shell = inkShell(geometry, line)))
    return new THREE.Mesh(shell, this.ink)
  }

  /**
   * The ink line round the bottom of something that stands on a surface, where its own outline is hidden
   * underneath: a thin dark plate on the surface, one line width bigger than what stands on it. A flat
   * shape would look half as thick as the other lines, because the seat looks along the surface.
   * `size` is a radius, or a width and a depth. `y` is the height of the surface. `line` is the weight, as
   * for any outline. Inside a batch it costs no draw call of its own.
   */
  foot(size: number | [width: number, depth: number], x: number, y: number, z: number, o: Pick<Opt, 'line' | 'ry' | 'seg' | 'parent'> = {}): THREE.Mesh {
    const line = this.def.outline[1] * (o.line ?? 1)
    // At least high enough to clear what is printed on the felt, 2 mm up.
    const h = Math.max(0.003, line * 0.7)
    const plate = typeof size === 'number'
      ? new THREE.CylinderGeometry(size + line, size + line, h, o.seg ?? 28)
      : new THREE.BoxGeometry(size[0] + line * 2, h, size[1] + line * 2)
    this.contact ??= this.glow(this.def.outline[0], 1)
    return this.add(plate, this.contact, x, y + h / 2, z, {ry: o.ry, parent: o.parent, outline: false, cast: false, receive: false})
  }

  /**
   * Everything added while `make` runs is fixed scenery. It is merged into a few big meshes, one per
   * material, so a thousand planks cost a handful of draw calls. Do not keep or animate anything added
   * in here. To batch the parts of something that moves, pass the moving group as `parent`.
   *
   * A batch inside a batch joins the outer one if both have the same parent, and stands alone if not.
   */
  batch(make: () => void, parent: THREE.Object3D = this.root): void {
    const outer = this.batching
    if (outer?.parent === parent) return make()
    const meshes: THREE.Mesh[] = []
    this.batching = {parent, meshes}
    try {
      make()
    } finally {
      this.batching = outer
    }

    type Pile = {pieces: Piece[]; material: THREE.Material; cast: boolean; receive: boolean; order: number}
    const piles = new Map<string, Pile>()
    const ink: Piece[] = []
    const merged = new Set<THREE.Object3D>()
    // Work out every place before moving anything, because pieces may sit inside one another.
    for (const mesh of meshes) {
      const matrix = canMerge(mesh) ? placeIn(mesh, parent) : null
      if (!matrix) continue
      merged.add(mesh)
      const material = mesh.material as THREE.Material
      const key = `${materialKey(material)}|${mesh.castShadow}|${mesh.receiveShadow}|${mesh.renderOrder}`
      let pile = piles.get(key)
      if (!pile) piles.set(key, (pile = {pieces: [], material, cast: mesh.castShadow, receive: mesh.receiveShadow, order: mesh.renderOrder}))
      pile.pieces.push({geometry: mesh.geometry, matrix})
      for (const child of mesh.children) {
        if ((child as THREE.Mesh).material !== this.ink) continue
        merged.add(child)
        ink.push({geometry: (child as THREE.Mesh).geometry, matrix: placeIn(child, parent)!})
      }
    }
    // Lights and see-through parts hung on a merged piece stay, moved up to the parent.
    for (const mesh of merged) {
      for (const child of [...mesh.children]) {
        if (merged.has(child)) continue
        const matrix = placeIn(child, parent)!
        parent.add(child)
        matrix.decompose(child.position, child.quaternion, child.scale)
      }
    }
    for (const mesh of merged) {
      mesh.removeFromParent()
      this.shells.delete((mesh as THREE.Mesh).geometry)
    }

    for (const {pieces, material, cast, receive, order} of piles.values()) {
      const mesh = new THREE.Mesh(joinFor(pieces, material), material)
      mesh.castShadow = cast
      mesh.receiveShadow = receive
      mesh.renderOrder = order
      parent.add(mesh)
    }
    if (ink.length) parent.add(new THREE.Mesh(joinPieces(ink, ['position', 'ink']), this.ink))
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

  /**
   * A small lamp. It lights nearby surfaces but casts no shadows, and its light fades with distance.
   *
   * With `step` it falls in flat zones with crisp edges, for a lamp the player can see: a bright pool, one
   * dimmer ring from 55% of `distance`, and nothing past `distance`. The pool is `power` strong all over
   * (3.1 alone makes white full) and the ring 0.4 of that, whatever the size. The light's `decay` is what
   * marks it as stepped, so do not set it afterwards. Leave `step` off for a fill
   * light near the dealer, or the ring's edge will cut across the figure.
   */
  point(color: Col, power: number, x: number, y: number, z: number, distance = 8, o: {step?: boolean} = {}): THREE.PointLight {
    const light = new THREE.PointLight(color, power, distance, o.step ? STEPPED : 1.8)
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

  /**
   * Drifting specks inside a box: dust, rain, snow, sparks, bubbles. Those within about a metre of the
   * eye fade out. `sprite` picks their shape; a streak leans the way it falls, and its size is its length.
   */
  particles(
    count: number,
    color: Col,
    size: number,
    center: Vec,
    box: Vec,
    velocity: Vec,
    o: {sway?: number; add?: boolean; opacity?: number; fog?: boolean; sprite?: Sprite} = {},
  ): THREE.Points {
    const positions = new Float32Array(count * 3)
    for (let i = 0; i < count * 3; i++) positions[i] = center[i % 3] + (this.rand() - 0.5) * box[i % 3]
    const sprite = o.sprite ?? 'dot'
    const petal = sprite === 'petal'
    const lean = sprite === 'streak' ? Math.atan2(velocity[0], -velocity[1]) : 0
    const turns = new Float32Array(count).fill(lean)
    if (petal) for (let i = 0; i < count; i++) turns[i] = this.rand() * Math.PI * 2
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geometry.setAttribute('turn', new THREE.BufferAttribute(turns, 1))
    const material = new THREE.PointsMaterial({
      color,
      size,
      map: spriteMap(sprite),
      transparent: true,
      opacity: o.opacity ?? 0.9,
      depthWrite: false,
      blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending,
      fog: o.fog ?? true,
    })
    material.onBeforeCompile = speckShade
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
          if (petal) turns[i] += (i % 2 ? 1.4 : -1.1) * delta
        }
        if (petal) geometry.attributes.turn.needsUpdate = true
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
    // Outlines of things already taken away, such as cards from an earlier hand.
    for (const shells of this.shells.values()) for (const shell of shells.values()) seen.add(shell)
    this.shells.clear()
    seen.add(this.gradient)
    seen.add(this.ink)
    for (const item of seen) item.dispose()
    this.root.removeFromParent()
    this.ticks.length = 0
  }
}
