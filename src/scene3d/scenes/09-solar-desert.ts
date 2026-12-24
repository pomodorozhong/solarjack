import * as THREE from 'three'
import type {Col, Kit, SceneDef, Vec} from '../kit.ts'
import {loft, ribbon, tube, type Ring} from '../shapes.ts'
import {base, PI} from './props.ts'

// The idea: a noon poster. Flat bands of cobalt sky, ochre sand, terracotta rock,
// two tones only, and pure white kept for the mirrors and the tower they feed.

const SAND = '#dc9a48'
const SAND_DARK = '#9c5433'
const CLAY = '#d2592c'
const CREAM = '#f6e3bd'
const COBALT = '#1f4fb4'
const NIGHT = '#16245a'
const BRASS = '#e5a52c'
const STEEL = '#76828e'
const IRON = '#39363c'
const WOOD = '#8a5230'
const CACTUS = '#3f8d57'

/** The sun stands high behind the player's right shoulder. */
const SUN: Vec = [3.6, 10, 3.4]
const KEY = 2.45
const SKY_FILL = 0.72
const FLOOR = 0.16
/** Beyond this, in metres from the table, the sun's shadow map ends and shadows are laid by hand. */
const AREA = 9

const EYE = {x: 0, z: 1.31}
const farOff = (x: number, z: number) => Math.hypot(x - EYE.x, z - EYE.z)
/** A heavier line for distant things, so that lines look equally strong near and far. */
const lineAt = (x: number, z: number) => Math.max(1, farOff(x, z) / 6)

/** A flat picture painted in code. */
const picture = (w: number, h: number, paint: (c: CanvasRenderingContext2D) => void) => {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  paint(canvas.getContext('2d')!)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 16
  return map
}

const shape = (c: CanvasRenderingContext2D, color: string, points: number[][]) => {
  c.fillStyle = color
  c.beginPath()
  for (const [x, y] of points) c.lineTo(x, y)
  c.closePath()
  c.fill()
}

const mesh = (positions: number[], index: number[]) => {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return geometry
}

// --- Sky and ground ----------------------------------------------------------------

/** The sky in flat steps, darkest overhead. */
const bandedSky = (k: Kit) => {
  const map = picture(8, 1024, c => {
    // Heights are in degrees above the horizon.
    const bands: [number, string][] = [[90, '#0b37a0'], [31, '#1147b4'], [20, '#1a5cc8'], [12, '#2f78d8'], [6.5, '#5599e4'], [2.8, '#8fbfe9']]
    for (const [top, color] of bands) {
      c.fillStyle = color
      c.fillRect(0, 512 - (top / 90) * 512, 8, 1024)
    }
  })
  const dome = k.add(new THREE.SphereGeometry(69, 32, 48), new THREE.MeshBasicMaterial({map, side: THREE.BackSide, fog: false, depthWrite: false}), 0, 0, 0, {outline: false, cast: false})
  dome.renderOrder = -1
}

/**
 * Sand with wind ripples. Every ripple is a flat shape of its own, not part of a repeated picture: from the
 * seat a picture's rows are squeezed into straight streaks, like floorboards. These wind, lie at a slant to
 * the view, and come in patches with bare sand between.
 */
const sandGround = (k: Kit) => {
  k.add(new THREE.PlaneGeometry(140, 140), SAND, 0, 0, 0, {rx: -PI / 2, outline: false, cast: false})
  // One ripple: a winding stroke, thin at both ends. `shift` moves it sideways for its sunlit edge.
  const ripple = (long: number, thick: number, bend: number, phase: number, shift: number) => {
    const steps = 20
    const positions: number[] = []
    const index: number[] = []
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const middle = Math.sin(t * PI * 1.7 + phase) * bend + shift
      const half = thick * Math.sin(t * PI) ** 0.8
      for (const side of [-1, 1]) positions.push(middle + side * half, 0, (0.5 - t) * long)
      if (i < steps) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
    }
    return mesh(positions, index)
  }
  const flat = {outline: false, cast: false}
  for (const [turn, r, count, s] of [
    [-1.5, 5, 4, 0.9], [-1.16, 6.6, 5, 1.1], [-1.0, 3.9, 3, 0.7], [-0.72, 8.2, 5, 1.2], [-0.6, 5.4, 3, 0.8], [-0.36, 7.4, 4, 1], [-0.2, 11, 4, 1.4],
    [0.12, 7.6, 3, 0.9], [0.33, 6, 4, 0.9], [0.5, 9.4, 5, 1.3], [0.78, 5.6, 4, 0.9], [0.98, 7.6, 3, 1], [1.1, 4.2, 4, 0.75], [1.36, 6.2, 5, 1.1], [1.6, 4.6, 3, 0.9],
  ]) {
    const [x, z] = [EYE.x + Math.sin(turn) * r, EYE.z - Math.cos(turn) * r]
    const ry = -turn - 0.55 + (k.rand() - 0.5) * 0.3
    for (let i = 0; i < count; i++) {
      // Longest in the middle of the patch.
      const across = (i - (count - 1) / 2) * 0.46 * s
      const long = (2 - Math.abs(across) * 0.9) * s * (0.8 + k.rand() * 0.35)
      const along = (k.rand() - 0.5) * 0.7 * s
      const [px, pz] = [x + Math.cos(ry) * across + Math.sin(ry) * along, z - Math.sin(ry) * across + Math.cos(ry) * along]
      const phase = i * 0.25 + turn * 5
      k.add(ripple(long, 0.045 * s, 0.17 * s, phase, 0), '#bd7936', px, 0.007, pz, {...flat, ry})
      k.add(ripple(long * 0.86, 0.026 * s, 0.17 * s, phase, 0.07 * s), '#eebb6c', px, 0.009, pz, {...flat, ry})
    }
  }
}

/** A dune whose crest winds towards the table: sunlit on the right, its steep side dark on the left. */
const dune = (k: Kit, x: number, z: number, w: number, long: number, h: number, bend: number) => {
  const turn = Math.atan2(EYE.x - x, EYE.z - z)
  const o = {ry: turn, cast: false, receive: false, line: lineAt(x, z) * 0.8}
  const steps = 22
  const side = (reach: number, right: boolean) => {
    const positions: number[] = []
    const index: number[] = []
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const swell = Math.sin(t * PI) ** 0.75
      const crest = Math.sin(t * 5 + bend) * w * 0.13 * swell
      const along = (0.5 - t) * long
      const foot = reach * swell + crest * 0.4
      for (const [mix, rise] of [[0, 1], [0.5, right ? 0.62 : 0.45], [1, 0]]) {
        positions.push(crest + (foot - crest) * mix, h * swell * rise - 0.05, along)
      }
    }
    for (let i = 0; i < steps; i++) {
      for (const j of [0, 1]) {
        const a = i * 3 + j
        index.push(...(right ? [a, a + 1, a + 3, a + 1, a + 4, a + 3] : [a, a + 3, a + 1, a + 1, a + 3, a + 4]))
      }
    }
    return mesh(positions, index)
  }
  k.add(side(w * 0.55, true), '#e8ab56', x, 0, z, o)
  k.add(side(-w * 0.42, false), SAND_DARK, x, 0, z, o)
}

/** A flat-topped rock: a skirt of rubble, then cliffs in coloured layers. */
const mesa = (k: Kit, x: number, z: number, w: number, h: number, turn: number) => {
  const o = {ry: turn, cast: false, receive: false, line: lineAt(x, z)}
  const layer = (from: number, to: number, a: number, b: number, c: Col) => {
    const rings: Ring[] = [[from * h, a * w, a * w * 0.7], [to * h, b * w, b * w * 0.7]]
    const geometry = loft(rings, {power: 3.2, seg: 26, steps: 1})
    // Break the cliffs into buttresses.
    const {position} = geometry.attributes
    for (let i = 0; i < position.count; i++) {
      const cut = 1 + (i % 26 % 3 === 0 ? -0.07 : 0.03) * (i < 52 ? 1 : 0)
      position.setX(i, position.getX(i) * cut)
      position.setZ(i, position.getZ(i) * cut)
    }
    geometry.computeVertexNormals()
    k.add(geometry, c, x, 0, z, o)
  }
  layer(-0.02, 0.32, 0.78, 0.53, '#c56a35')
  layer(0.3, 0.55, 0.5, 0.485, '#a8432a')
  layer(0.55, 0.64, 0.51, 0.51, '#e39a58')
  layer(0.64, 0.92, 0.475, 0.455, '#b84c2c')
  layer(0.92, 1, 0.48, 0.47, '#d97a42')
}

// --- The solar field ---------------------------------------------------------------

/** Where the sun sits in a mirror that has caught it: the middle of one facet. */
const HOT = {x: -0.3, y: 0.37}

/** What a mirror shows, facet by facet: sky, a strip of desert, and glare, or most of the sun. */
const mirrorPicture = (blaze: boolean) =>
  picture(1024, 640, c => {
    c.fillStyle = '#2b3138'
    c.fillRect(0, 0, 1024, 640)
    const [cols, rows] = [4, 2]
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        const [w, h] = [1024 / cols, 640 / rows]
        c.save()
        c.beginPath()
        c.rect(i * w + 9, j * h + 9, w - 18, h - 18)
        c.clip()
        // No two facets are bent quite alike, so the picture jumps from one to the next.
        c.translate(((i * 37 + j * 53) % 40) - 20, ((i * 29 + j * 41) % 36) - 18)
        c.fillStyle = '#2f7fe0'
        c.fillRect(-60, -60, 1200, 800)
        shape(c, '#79b8f2', [[-60, 330], [1200, 270], [1200, 800], [-60, 800]])
        shape(c, '#e2a050', [[-60, 560], [300, 520], [640, 565], [1200, 505], [1200, 800], [-60, 800]])
        if (blaze) {
          // Only the facets round the sun are full of it. One more catches its edge.
          if (j === 0 && (i === 1 || i === 2)) shape(c, '#ffffff', [[i === 1 ? 330 : -60, -60], [1200, -60], [1200, 800], [i === 1 ? 210 : -60, 800]])
          else if (j && i === 1) shape(c, '#ffffff', [[-60, -60], [560, -60], [330, 800], [-60, 800]])
          else shape(c, '#ffffff', [[210, -60], [250, -60], [0, 800], [-40, 800]])
        } else {
          shape(c, '#ffffff', [[610, -60], [760, -60], [420, 800], [270, 800]])
          shape(c, '#ffffff', [[810, -60], [850, -60], [510, 800], [470, 800]])
        }
        c.restore()
      }
    }
  })

type Mirrors = {calm: THREE.Material; blaze: THREE.Material; sun: THREE.Material; shade: THREE.Material}

/** One sun-tracking mirror on its post. Returns where its face is, for the glints. */
const heliostat = (k: Kit, m: Mirrors, x: number, z: number, s: number, blaze: boolean, lean = 0.5, off = 0) => {
  const heading = Math.atan2(EYE.x - x, EYE.z - z) * 0.8 + off
  const g = new THREE.Group()
  g.position.set(x, 0, z)
  g.rotation.y = heading
  g.scale.setScalar(s)
  k.root.add(g)
  const near = farOff(x, z) < 14
  const shadowed = Math.hypot(x, z + 0.5) < AREA - 1
  const o = {parent: g, line: lineAt(x, z) * 0.75, cast: shadowed}
  k.cyl(0.07, 0.09, 1.3, STEEL, 0, 0.65, -0.12, {...o, seg: 10})
  k.cyl(0.3, 0.36, 0.14, '#b9a48a', 0, 0.06, -0.12, {...o, seg: 12})
  const head = new THREE.Group()
  head.position.set(0, 1.4, 0)
  head.rotation.x = -lean
  g.add(head)
  const h = {...o, parent: head}
  k.box(2.5, 1.56, 0.07, IRON, 0, 0, 0, h)
  k.add(new THREE.PlaneGeometry(2.42, 1.48), blaze ? m.blaze : m.calm, 0, 0, 0.042, {parent: head, outline: false, cast: false, receive: false})
  if (blaze) {
    // The sun in the glass, brighter than anything lit, so that it flares.
    const burst = {parent: head, outline: false, cast: false, receive: false}
    k.add(new THREE.CircleGeometry(0.17, 28), m.sun, HOT.x, HOT.y, 0.05, burst)
    k.add(star(0.62, 0.12), m.sun, HOT.x, HOT.y, 0.052, burst)
  }
  if (near) {
    // The gearbox and the tube the mirror turns on, with ribs behind and clips at the edge.
    k.cyl(0.055, 0.055, 2.3, STEEL, 0, 0, -0.1, {...h, rz: PI / 2, seg: 10})
    k.rbox(0.26, 0.26, 0.24, BRASS, 0, 0, -0.14, h)
    for (const at of [-0.9, -0.3, 0.3, 0.9]) k.box(0.06, 1.4, 0.05, STEEL, at, 0, -0.05, {...h, cast: false})
    for (const cx of [-0.6, 0, 0.6]) for (const cy of [-0.77, 0.77]) k.box(0.09, 0.07, 0.11, BRASS, cx, cy, 0.01, {...h, cast: false, line: 0.6})
    k.rbox(0.16, 0.24, 0.1, CLAY, 0.02, 0.62, 0, {...o, cast: false})
  }
  if (!shadowed) {
    const spread = 1.35 * s
    k.add(new THREE.PlaneGeometry(2.4 * s, 1.0 * s), m.shade, x - (SUN[0] / SUN[1]) * spread, 0.02, z - (SUN[2] / SUN[1]) * spread, {rx: -PI / 2, rz: heading, outline: false, cast: false, receive: false})
  }
  const at = blaze ? [HOT.x, HOT.y] : [0.7, 0.45]
  return new THREE.Vector3(at[0], at[1], 0.1).applyEuler(head.rotation).add(head.position).multiplyScalar(s).applyEuler(g.rotation).add(g.position)
}

/** A four-pointed star, flat, with thin points. */
const star = (r: number, waist = 0.09) => {
  const outline = new THREE.Shape()
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * PI * 2 + PI / 2
    const reach = i % 2 ? r * waist : i % 4 ? r * 0.72 : r
    if (i) outline.lineTo(Math.cos(a) * reach, Math.sin(a) * reach)
    else outline.moveTo(Math.cos(a) * reach, Math.sin(a) * reach)
  }
  return new THREE.ShapeGeometry(outline)
}

const TOWER = {x: 12.8, z: -38, top: 7.6}

/** The tower every mirror aims at, with its white-hot receiver. */
const tower = (k: Kit) => {
  const {x, z, top} = TOWER
  const o = {cast: false, receive: false, line: lineAt(x, z) * 0.9}
  k.cyl(0.85, 1.35, top - 1.6, '#e8d3ae', x, (top - 1.6) / 2, z, {...o, seg: 16})
  for (const y of [1.4, 3.2, 5]) k.cyl(1.3 - y * 0.055, 1.36 - y * 0.055, 0.7, CLAY, x, y, z, {...o, seg: 16, outline: false})
  k.cyl(1.75, 1.15, 0.5, IRON, x, top - 1.6, z, {...o, seg: 16})
  k.cyl(1.05, 1.05, 1.7, k.glow('#fff1c4', 1.8), x, top - 0.5, z, {seg: 16, outline: false, cast: false})
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * PI * 2 + 0.2
    k.cyl(0.05, 0.05, 1.7, IRON, x + Math.cos(a) * 1.12, top - 0.5, z + Math.sin(a) * 1.12, {...o, seg: 5, outline: false})
  }
  k.cyl(1.0, 1.55, 0.5, IRON, x, top + 0.6, z, {...o, seg: 16})
  k.cyl(0.05, 0.08, 1.4, IRON, x, top + 1.4, z, {...o, seg: 6})
  // The ladder, the turbine hall at the foot, and its cooling pipes.
  for (const s of [-0.22, 0.22]) k.limb([x - 0.7 + s, 0, z + 1.3], [x - 0.5 + s, top - 1.8, z + 0.98], 0.05, IRON, {...o, outline: false})
  k.box(7, 1.7, 3, '#cf8b4e', x + 5, 0.85, z + 1, o)
  k.box(7.4, 0.3, 3.3, CLAY, x + 5, 1.8, z + 1, o)
  for (let i = 0; i < 4; i++) k.box(0.9, 0.7, 0.1, NIGHT, x + 2.7 + i * 1.5, 0.95, z + 2.56, {...o, outline: false})
}

// --- Plants and small things ---------------------------------------------------------

/** A cactus limb: a tube pinched into ribs, which the two tones turn into stripes. */
const ribbed = (points: Vec[], radii: number[]) => {
  const seg = 18
  const geometry = tube(points, radii, seg, 5)
  const {position} = geometry.attributes
  for (let ring = 0; ring < position.count; ring += seg) {
    const middle = new THREE.Vector3()
    for (let j = 0; j < seg; j++) middle.add(new THREE.Vector3().fromBufferAttribute(position, ring + j))
    middle.divideScalar(seg)
    for (let j = 0; j < seg; j += 2) {
      const p = new THREE.Vector3().fromBufferAttribute(position, ring + j).lerp(middle, 0.2)
      position.setXYZ(ring + j, p.x, p.y, p.z)
    }
  }
  geometry.computeVertexNormals()
  return geometry
}

const saguaro = (k: Kit, x: number, z: number, h: number, arms: [side: number, at: number, up: number][]) => {
  const o = {line: lineAt(x, z), cast: Math.hypot(x, z) < AREA}
  const r = h * 0.075
  k.add(ribbed([[0, 0, 0], [0.01 * h, h * 0.5, 0], [0, h, 0]], [r * 0.88, r * 1.1, r * 0.86]), CACTUS, x, 0, z, o)
  const bloom = (bx: number, by: number) => {
    for (let i = 0; i < 4; i++) k.ball(0.05, '#f06a8a', x + bx + Math.cos(i * 1.6) * r * 0.55, by, z + Math.sin(i * 1.6) * r * 0.55, {...o, line: o.line * 0.5, cast: false})
  }
  bloom(0, h + r * 0.62)
  for (const [side, at, up] of arms) {
    const [out, low] = [side * h * 0.2, at * h]
    k.add(ribbed([[0, low, 0], [out * 0.75, low + h * 0.01, 0], [out, low + h * 0.09, 0], [out, low + up * h, 0]], [r * 0.6, r * 0.66, r * 0.7, r * 0.6]), CACTUS, x, 0, z, o)
    bloom(out, low + up * h + r * 0.45)
  }
}

/** A round cactus, ribbed like a melon, with a flower on top. */
const barrel = (k: Kit, x: number, y: number, z: number, r: number, o: {parent?: THREE.Object3D; line?: number} = {}) => {
  const geometry = new THREE.SphereGeometry(r, 24, 12)
  const {position} = geometry.attributes
  for (let i = 0; i < position.count; i++) {
    const pinch = (i % 25) % 2 ? 0.87 : 1
    position.setXYZ(i, position.getX(i) * pinch, position.getY(i) * 0.9, position.getZ(i) * pinch)
  }
  geometry.computeVertexNormals()
  k.add(geometry, CACTUS, x, y + r * 0.75, z, o)
  for (let i = 0; i < 5; i++) k.ball(r * 0.2, '#f06a8a', x + Math.cos(i * 1.257) * r * 0.24, y + r * 1.66, z + Math.sin(i * 1.257) * r * 0.24, {...o, line: 0.35, cast: false})
  k.ball(r * 0.15, BRASS, x, y + r * 1.74, z, {...o, outline: false, cast: false})
}

/** Stiff leaves standing out from one root. */
const agave = (k: Kit, x: number, z: number, s: number) => {
  for (let i = 0; i < 13; i++) {
    const a = i * 2.4
    const out = 0.2 + (i / 13) * 0.42
    const [dx, dz] = [Math.cos(a), Math.sin(a)]
    k.add(tube([[0, 0.02, 0], [dx * out * 0.5 * s, (0.5 - out * 0.35) * s, dz * out * 0.5 * s], [dx * out * s, (0.78 - out * 0.85) * s, dz * out * s]], [0.05 * s, 0.055 * s, 0.006], 6, 3), '#6fae8e', x, 0, z, {line: 0.8, cast: i % 2 === 0})
  }
}

const scrub = (k: Kit, x: number, z: number, s: number) => {
  const [y, far] = [0, Math.hypot(x, z) > AREA]
  for (let i = 0; i < 9; i++) {
    const a = i * 0.7 + k.rand()
    const h = (0.3 + k.rand() * 0.25) * s
    k.cone(0.022 * s * (far ? 1.8 : 1), h, '#c9a24a', x + Math.cos(a) * 0.09 * s, y + h * 0.48, z + Math.sin(a) * 0.09 * s, {seg: 5, rx: Math.sin(a) * 0.5, rz: -Math.cos(a) * 0.5, outline: !far, line: 0.45, cast: false})
  }
}

/** A few boulders leaning together. */
const boulders = (k: Kit, x: number, z: number, s: number) => {
  const o = {line: lineAt(x, z), cast: Math.hypot(x, z) < AREA}
  for (const [dx, dz, r, c] of [[0, 0, 0.42, '#b5603a'], [0.5, 0.16, 0.27, '#cc7a48'], [-0.4, 0.22, 0.2, '#cc7a48'], [0.16, 0.42, 0.13, '#b5603a']] as const) {
    k.add(new THREE.DodecahedronGeometry(r * s, 0), c, x + dx * s, r * s * 0.55, z + dz * s, {...o, ry: k.rand() * 3, rx: k.rand()}).scale.y = 0.8
  }
}

// --- The camp at the sides -------------------------------------------------------------

/** An adobe control hut, on the player's left. */
const hut = (k: Kit, x: number, z: number, turn: number) => {
  const g = new THREE.Group()
  g.position.set(x, 0, z)
  g.rotation.y = turn
  k.root.add(g)
  const o = {parent: g, line: 1.4, cast: false}
  const thin = {...o, line: 0.8}
  const wall = '#e0a066'
  k.rbox(3.6, 2.3, 2.6, wall, 0, 1.15, 0, o)
  k.rbox(3.8, 0.24, 2.8, '#c8713c', 0, 2.36, 0, o)
  k.rbox(3.7, 0.3, 2.7, '#b5603a', 0, 0.15, 0, o)
  for (let i = 0; i < 6; i++) k.cyl(0.07, 0.07, 0.4, WOOD, -1.45 + i * 0.58, 2.06, 1.38, {...thin, rx: PI / 2, seg: 10})
  // A deep blue door with planks and a lintel, two steps, and a shuttered window.
  k.box(0.98, 1.74, 0.08, NIGHT, -0.75, 0.95, 1.31, thin)
  for (let i = 0; i < 4; i++) k.box(0.2, 1.6, 0.06, COBALT, -1.08 + i * 0.22, 0.94, 1.36, {...o, line: 0.4})
  k.rbox(1.25, 0.16, 0.16, WOOD, -0.75, 1.86, 1.34, thin)
  k.ball(0.04, BRASS, -0.42, 0.95, 1.43, {...o, line: 0.4})
  k.rbox(1.3, 0.12, 0.5, '#b9a48a', -0.75, 0.07, 1.55, thin)
  k.box(0.8, 0.66, 0.06, NIGHT, 0.85, 1.3, 1.3, thin)
  for (const s of [-1, 1]) k.box(0.3, 0.72, 0.06, COBALT, 0.85 + s * 0.57, 1.3, 1.34, thin)
  for (let i = 0; i < 3; i++) k.box(0.76, 0.04, 0.03, CREAM, 0.85, 1.12 + i * 0.18, 1.34, {...o, outline: false})
  k.rbox(1.0, 0.1, 0.2, WOOD, 0.85, 0.92, 1.36, thin)
  // Hot panels on the roof, and a dish.
  for (const px of [-0.95, 0.35]) {
    k.box(1.15, 0.05, 0.8, NIGHT, px, 2.86, 0.4, {...thin, rx: 0.5})
    for (let i = 0; i < 3; i++) k.box(0.02, 0.055, 0.78, '#6f9be0', px - 0.29 + i * 0.29, 2.864, 0.4, {...o, rx: 0.5, outline: false})
    k.box(1.0, 0.36, 0.05, IRON, px, 2.66, 0.12, thin)
  }
  k.cyl(0.03, 0.03, 1.2, IRON, 1.5, 3.0, -0.4, {...thin, seg: 6})
  k.cone(0.26, 0.16, CREAM, 1.5, 3.55, -0.3, {...thin, rx: 2.2, seg: 16})
  k.cyl(0.05, 0.05, 0.12, CLAY, 1.5, 3.62, -0.2, {...thin, rx: 2.2, seg: 10})
  // Pots by the door.
  for (const [px, s] of [[0.15, 1], [0.5, 0.7]]) {
    k.add(loft([[0.02, 0.1, 0.1], [0.16, 0.2, 0.2], [0.34, 0.17, 0.17], [0.42, 0.09, 0.09], [0.48, 0.12, 0.12]], {power: 2, seg: 18}), CLAY, px, 0, 1.6, thin).scale.setScalar(s * 1.2)
  }
}

/** The water tank beside it. */
const tank = (k: Kit, x: number, z: number) => {
  const o = {line: 1.5, cast: false}
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    k.limb([x + sx * 0.72, 0, z + sz * 0.72], [x + sx * 0.55, 2.3, z + sz * 0.55], 0.055, WOOD, o)
    k.cyl(0.14, 0.18, 0.1, '#b9a48a', x + sx * 0.72, 0.05, z + sz * 0.72, {...o, seg: 10})
  }
  for (const s of [-1, 1]) {
    k.limb([x - 0.68, 0.45, z + s * 0.68], [x + 0.6, 1.9, z + s * 0.6], 0.03, WOOD, {...o, line: 1})
    k.limb([x + 0.68, 0.45, z + s * 0.68], [x - 0.6, 1.9, z + s * 0.6], 0.03, WOOD, {...o, line: 1})
  }
  k.cyl(0.98, 0.98, 0.12, WOOD, x, 2.32, z, {...o, seg: 24})
  k.cyl(0.85, 0.85, 1.4, CREAM, x, 3.08, z, {...o, seg: 24})
  k.cyl(0.862, 0.862, 0.36, COBALT, x, 3.1, z, {...o, outline: false, seg: 24})
  for (const y of [2.55, 3.62]) k.cyl(0.875, 0.875, 0.06, IRON, x, y, z, {...o, outline: false, seg: 24})
  k.cone(1.0, 0.5, CLAY, x, 4.02, z, {...o, seg: 24})
  k.limb([x + 0.5, 2.3, z + 0.7], [x + 0.5, 0.5, z + 0.9], 0.04, STEEL, o)
  k.rbox(0.5, 0.4, 0.4, STEEL, x + 0.5, 0.2, z + 1.0, o)
}

/** The cart that washes the mirrors, on the player's right. */
const cart = (k: Kit, x: number, z: number, turn: number) => {
  const g = new THREE.Group()
  g.position.set(x, 0, z)
  g.rotation.y = turn
  k.root.add(g)
  const o = {parent: g, line: 1.1}
  const thin = {...o, line: 0.6, cast: false}
  k.rbox(2.5, 0.16, 1.2, IRON, 0, 0.5, 0, o)
  k.rbox(0.95, 1.0, 1.15, CLAY, 0.74, 1.05, 0, o)
  k.rbox(1.1, 0.12, 1.3, CREAM, 0.74, 1.78, 0, o)
  for (const px of [0.3, 1.18]) for (const pz of [-0.5, 0.5]) k.cyl(0.03, 0.03, 0.3, IRON, px, 1.62, pz, {...thin, seg: 6})
  k.rbox(0.7, 0.34, 0.04, NIGHT, 0.74, 1.3, 0.58, thin)
  k.rbox(0.5, 0.05, 0.03, CREAM, 0.74, 0.86, 0.585, thin)
  k.cyl(0.46, 0.46, 1.25, CREAM, -0.52, 1.06, 0, {...o, rz: PI / 2, seg: 22})
  for (const px of [-1.0, -0.52, -0.04]) k.cyl(0.475, 0.475, 0.07, COBALT, px, 1.06, 0, {...thin, rz: PI / 2, seg: 22, outline: false})
  k.cyl(0.13, 0.13, 0.12, BRASS, -0.52, 1.55, 0, {...thin, seg: 14})
  for (const px of [-0.8, 0.78]) {
    for (const pz of [-0.62, 0.62]) {
      k.cyl(0.36, 0.36, 0.2, '#2a2224', px, 0.38, pz, {...o, rx: PI / 2, seg: 22})
      k.cyl(0.18, 0.18, 0.22, BRASS, px, 0.38, pz, {...thin, rx: PI / 2, seg: 14})
      k.cyl(0.05, 0.05, 0.24, IRON, px, 0.38, pz, {...thin, rx: PI / 2, seg: 8, outline: false})
    }
  }
  // The arm, folded forward so that its long brush lies over the tank.
  k.limb([-1.2, 0.58, 0], [-1.2, 1.84, 0], 0.05, STEEL, o)
  k.limb([-1.2, 1.84, 0], [0.12, 1.84, 0], 0.035, STEEL, thin)
  k.ball(0.085, BRASS, -1.2, 1.84, 0, thin)
  k.limb([0.08, 1.45, 0], [0.08, 1.84, 0], 0.035, STEEL, thin)
  k.cyl(0.16, 0.16, 1.05, COBALT, -0.52, 1.84, 0, {...o, rz: PI / 2, seg: 16})
  for (let i = 0; i < 4; i++) k.cyl(0.175, 0.175, 0.09, '#79b8f2', -0.93 + i * 0.273, 1.84, 0, {...thin, rz: PI / 2, seg: 16, outline: false})
}

const crate = (k: Kit, x: number, y: number, z: number, s: number, turn: number) => {
  const g = new THREE.Group()
  g.position.set(x, y, z)
  g.rotation.y = turn
  g.scale.setScalar(s)
  k.root.add(g)
  const o = {parent: g, line: 0.8}
  // Planks round a dark inside, held by a post at each corner.
  k.box(0.76, 0.54, 0.56, '#6e4022', 0, 0.3, 0, o)
  for (const sy of [0.105, 0.3, 0.495]) k.box(0.81, 0.165, 0.61, '#d09a58', 0, sy, 0, {...o, line: 0.4, cast: false})
  for (const sx of [-0.375, 0.375]) for (const sz of [-0.275, 0.275]) k.box(0.1, 0.62, 0.1, '#a8683a', sx, 0.31, sz, {...o, line: 0.5, cast: false})
  for (const sz of [-0.2, 0, 0.2]) k.box(0.84, 0.03, 0.18, '#d09a58', 0, 0.6, sz, {...o, line: 0.4, cast: false})
}

// --- The shade sails ---------------------------------------------------------------------

type Corners = [near: Vec, right: Vec, far: Vec, left: Vec]

/**
 * A sail stretched between four corners: near left, near right, far right, far left. Its edges
 * curve inwards, as cloth under tension does, and it ripples slowly in the wind.
 */
const sail = (k: Kit, corners: Corners, stripes: [string, string], sag: number, phase: number) => {
  const n = 18
  const [a, b, c, d] = corners.map(p => new THREE.Vector3(...p))
  const place = (u: number, v: number) => {
    const pull = 0.1
    const uu = u + pull * 4 * v * (1 - v) * (1 - 2 * u)
    const vv = v + pull * 4 * u * (1 - u) * (1 - 2 * v)
    const p = a.clone().lerp(b, uu).lerp(d.clone().lerp(c, uu), vv)
    p.y -= sag * 16 * u * (1 - u) * v * (1 - v)
    return p
  }
  const map = picture(512, 512, p => {
    const count = 8
    for (let i = 0; i < count; i++) {
      p.fillStyle = stripes[i % 2]
      p.fillRect((i / count) * 512, 0, 512 / count + 1, 512)
    }
    // The hem and its stitching.
    p.strokeStyle = '#8f3a1f'
    p.lineWidth = 20
    p.strokeRect(0, 0, 512, 512)
  })

  // `sides` closes the cloth into a thin slab, which is what gives it a clean outline.
  const cloth = (drop: number, sides: boolean) => {
    const at: number[] = []
    const uv: number[] = []
    const index: number[] = []
    const spots: [number, number][] = []
    const put = (u: number, v: number, low: number) => {
      const p = place(u, v)
      at.push(p.x, p.y - low, p.z)
      uv.push(u, v)
      spots.push([u, v])
    }
    const sheet = (low: number, up: boolean) => {
      const start = spots.length
      for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) put(i / n, j / n, low)
      for (let j = 0; j < n; j++) {
        for (let i = 0; i < n; i++) {
          const q = start + j * (n + 1) + i
          const r = q + n + 1
          index.push(...(up ? [q, q + 1, r, q + 1, r + 1, r] : [q, r, q + 1, q + 1, r, r + 1]))
        }
      }
    }
    if (sides) {
      sheet(0, true)
      sheet(drop, false)
      const edges: ((t: number) => [number, number])[] = [t => [t, 0], t => [1, t], t => [1 - t, 1], t => [0, 1 - t]]
      for (const edge of edges) {
        const start = spots.length
        for (let i = 0; i <= n; i++) for (const low of [0, drop]) put(...edge(i / n), low)
        for (let i = 0; i < n; i++) {
          const q = start + i * 2
          index.push(q, q + 1, q + 2, q + 1, q + 3, q + 2)
        }
      }
    } else sheet(drop, false)
    const geometry = mesh(at, index)
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    return {geometry, spots, still: Float32Array.from(at)}
  }
  const top = cloth(0.02, true)
  const under = cloth(0.026, false)
  k.add(top.geometry, k.mat('#ffffff', {map}), 0, 0, 0, {line: 1.3}).frustumCulled = false
  // Sun comes through the cloth, so its underside is lit from within, a little.
  const lit = k.mat('#ffffff', {map, emissive: '#ffd9a0', power: 0.42})
  lit.emissiveMap = map
  k.add(under.geometry, lit, 0, 0, 0, {outline: false, cast: false, receive: false})
  k.tick(time => {
    for (const {geometry, spots, still} of [top, under]) {
      const {position} = geometry.attributes
      spots.forEach(([u, v], i) => {
        // The corners are tied down. Everything between them may move.
        const free = Math.min(1, 4 * (u * (1 - u) + v * (1 - v)))
        position.setY(i, still[i * 3 + 1] + free * 0.035 * (Math.sin(time * 2.1 + u * 7 + phase) + Math.sin(time * 3.3 + v * 9)))
      })
      position.needsUpdate = true
    }
  })
}

/** A mast with a cap and a sand-filled foot, and the ropes that hold a sail's corner to it. */
const mast = (k: Kit, x: number, z: number, h: number, corner: Vec, peg: [number, number]) => {
  k.cyl(0.05, 0.065, h, WOOD, x, h / 2, z, {seg: 12})
  k.ball(0.075, BRASS, x, h + 0.03, z, {line: 0.7})
  for (const y of [0.5, h - 0.35]) k.cyl(0.075, 0.075, 0.12, CREAM, x, y, z, {seg: 12, line: 0.5})
  k.cyl(0.2, 0.28, 0.16, '#b5603a', x, 0.09, z, {seg: 14})
  const rope = {line: 0.35, cast: false}
  k.limb([x, h - 0.12, z], corner, 0.012, CREAM, rope)
  k.add(new THREE.TorusGeometry(0.05, 0.014, 8, 16), BRASS, ...corner, {line: 0.4, cast: false})
  k.limb([x, h - 0.12, z], [peg[0], 0.05, peg[1]], 0.011, CREAM, rope)
  k.limb([peg[0], 0.16, peg[1]], [peg[0], -0.1, peg[1]], 0.024, IRON, {line: 0.5})
}

// --- The table and the dealer ---------------------------------------------------------------

/** The table top is a solar panel: dark cells with clipped corners, joined by thin wires. */
const cells = (c: CanvasRenderingContext2D) => {
  const size = 156
  c.fillStyle = '#e8d9b8'
  for (let x = -8; x < 8; x++) {
    for (let y = -7; y < 4; y++) {
      const [px, py] = [x * size, y * size + 30]
      const [e, cut] = [size - 3, 20]
      shape(c, (x + y) % 2 ? '#22469c' : '#1d3f92', [[px + cut, py + 3], [px + e - cut, py + 3], [px + e, py + 3 + cut], [px + e, py + e - cut], [px + e - cut, py + e], [px + cut, py + e], [px + 3, py + e - cut], [px + 3, py + 3 + cut]])
      c.fillStyle = '#3b63bb'
      for (const at of [0.32, 0.68]) c.fillRect(px + size * at, py + 4, 3, size - 6)
    }
  }
}

/** A woven rug under the table: a border of teeth round rows of diamonds. */
const rug = (k: Kit) => {
  const [w, d] = [4.6, 4.5]
  const map = picture(2048, 2000, c => {
    c.scale(2, 2)
    c.fillStyle = '#b8431f'
    c.fillRect(0, 0, 1024, 1000)
    c.fillStyle = NIGHT
    c.fillRect(36, 36, 952, 928)
    c.fillStyle = CREAM
    c.fillRect(62, 62, 900, 876)
    c.fillStyle = '#b8431f'
    c.fillRect(112, 112, 800, 776)
    for (let i = 0; i < 18; i++) {
      for (const y of [62, 938]) shape(c, NIGHT, [[62 + i * 50, y], [112 + i * 50, y], [87 + i * 50, y < 500 ? 104 : 896]])
      if (i < 17) for (const x of [62, 962]) shape(c, NIGHT, [[x, 70 + i * 51], [x, 121 + i * 51], [x < 500 ? 104 : 920, 95 + i * 51]])
    }
    const diamond = (x: number, y: number, r: number, color: string) => shape(c, color, [[x, y - r], [x + r, y], [x, y + r], [x - r, y]])
    for (let i = 0; i < 5; i++) {
      for (let j = 0; j < 5; j++) {
        const [x, y] = [192 + i * 160, 190 + j * 155]
        diamond(x, y, 74, NIGHT)
        diamond(x, y, 54, '#e5a52c')
        diamond(x, y, 32, '#b8431f')
        diamond(x, y, 14, CREAM)
      }
    }
  })
  const at = -0.75
  k.box(w, 0.02, d, NIGHT, 0, 0.012, at, {cast: false})
  k.add(new THREE.PlaneGeometry(w, d), k.mat('#ffffff', {map}), 0, 0.026, at, {rx: -PI / 2, outline: false, cast: false})
  for (let i = 0; i < 44; i++) {
    for (const s of [-1, 1]) k.box(0.13, 0.012, 0.03, CREAM, s * (w / 2 + 0.05), 0.014, at - d / 2 + 0.06 + i * 0.102, {ry: (k.rand() - 0.5) * 0.5, line: 0.3, cast: false})
  }
}

const dressTable = (k: Kit) => {
  const table = k.table!
  const o = {parent: table}
  const small = {...o, line: 0.45}
  k.batch(() => {
    // One strip of brass, bent over the rail.
    const side = new THREE.Shape([[-0.07, 0.834], [0.069, 0.834], [0.069, 0.762], [0.083, 0.762], [0.083, 0.836], [0.07, 0.849], [-0.07, 0.849]].map(([out, y]) => new THREE.Vector2(out, y)))
    const bent = new THREE.ExtrudeGeometry(side, {depth: 0.052, bevelEnabled: false}).translate(0, 0, -0.026).rotateY(-PI / 2)
    // Clamps hold the panel in its frame, as they would on a rack.
    const clamp = (x: number, z: number, turn: number) => {
      const g = new THREE.Group()
      g.position.set(x, 0, z)
      g.rotation.y = turn
      table.add(g)
      k.add(bent, BRASS, 0, 0, 0, {parent: g, line: 0.4, cast: false})
      k.cyl(0.013, 0.013, 0.012, IRON, 0, 0.855, 0, {parent: g, line: 0.3, seg: 6, cast: false})
    }
    for (const x of [-0.92, -0.31, 0.31, 0.92]) clamp(x, 0.485, 0)
    for (const z of [-0.75, 0.05]) for (const s of [-1, 1]) clamp(s * 1.275, z, (s * PI) / 2)

    // A brass sundial. At noon its shadow is short.
    const [sx, sz] = [0.72, 0.04]
    k.foot(0.1, sx, 0.8, sz, small)
    k.cyl(0.092, 0.1, 0.022, BRASS, sx, 0.813, sz, {...small, seg: 28})
    k.cyl(0.078, 0.078, 0.004, CREAM, sx, 0.826, sz, {...small, seg: 28, outline: false})
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * PI * 2
      k.box(i % 3 ? 0.004 : 0.008, 0.002, 0.016, NIGHT, sx + Math.sin(a) * 0.066, 0.829, sz + Math.cos(a) * 0.066, {...o, ry: a, outline: false, cast: false})
    }
    k.add(new THREE.ConeGeometry(0.05, 0.07, 4), CLAY, sx, 0.862, sz, {...small, ry: 0.4}).scale.x = 0.16

    // A canteen in a felt jacket, standing in a wooden cradle.
    const [cx, cz] = [1.03, -0.1]
    k.foot([0.13, 0.085], cx, 0.8, cz, small)
    k.rbox(0.13, 0.03, 0.085, WOOD, cx, 0.816, cz, small)
    k.cyl(0.085, 0.085, 0.05, CREAM, cx, 0.888, cz, {...o, rx: PI / 2, ry: 0, seg: 26, line: 0.6})
    k.cyl(0.062, 0.062, 0.054, CLAY, cx, 0.888, cz, {...small, rx: PI / 2, seg: 24})
    k.add(star(0.05, 0.4), CREAM, cx, 0.888, cz + 0.0285, {...o, outline: false, cast: false})
    k.cyl(0.02, 0.024, 0.03, STEEL, cx, 0.985, cz, {...small, seg: 14})
    k.cyl(0.026, 0.026, 0.024, BRASS, cx, 1.01, cz, {...small, seg: 14})
    k.add(tube([[-0.07, 0.94, 0], [-0.1, 0.99, 0.01], [-0.02, 1.0, 0.02], [0.06, 0.95, 0.04], [0.12, 0.83, 0.09], [0.04, 0.812, 0.14]], [0.007, 0.007, 0.007, 0.007, 0.007, 0.007], 8), WOOD, cx, 0, cz, {...small, cast: false})

    // A little cactus in a clay pot.
    const [px, pz] = [-1.05, -0.08]
    k.foot(0.046, px, 0.8, pz, small)
    k.cyl(0.062, 0.046, 0.075, CLAY, px, 0.842, pz, {...small, seg: 18})
    k.cyl(0.07, 0.07, 0.02, '#e8713c', px, 0.882, pz, {...small, seg: 18})
    k.cyl(0.056, 0.056, 0.004, '#5a3a24', px, 0.893, pz, {...o, seg: 16, outline: false, cast: false})
    barrel(k, px, 0.89, pz, 0.052, {parent: table, line: 0.45})
  }, table)
}

const dressDealer = (k: Kit) => {
  const {body, head, arms} = k.dealer!
  const CLOTH = '#f3b32c'
  k.batch(() => {
    // A head wrap: a soft crown, and lengths of cloth wound round it that cross at the front.
    const o = {parent: head, line: 0.6}
    k.add(loft([[0.085, 0.178, 0.184], [0.13, 0.193, 0.198], [0.19, 0.176, 0.182], [0.24, 0.122, 0.127], [0.272, 0.08, 0.084], [0.288, 0.02, 0.02]], {power: 2.1, seg: 32}), CLOTH, 0, 0, -0.008, o)
    for (const [y, r, thick, tip, roll] of [[0.092, 0.166, 0.031, 0.1, 0.13], [0.122, 0.17, 0.033, 0.02, -0.17], [0.168, 0.157, 0.031, -0.06, 0.15], [0.205, 0.125, 0.029, -0.1, -0.12]]) {
      k.add(new THREE.TorusGeometry(r, thick, 10, 40), CLOTH, 0, y, -0.006, {...o, rx: PI / 2 + tip, ry: roll, cast: false})
    }
    // Its loose end hangs behind one ear: a flat length of cloth with two folds and a fringe.
    const out: Vec = [-0.35, 0.1, 1]
    const hang = (across: number, y: number, lift = 0): Vec => {
      const t = (0.1 - y) / 0.3
      return [-0.158 - 0.05 * Math.sqrt(Math.max(0, t)) + across - lift * 0.33, y, -0.075 + t * 0.05 + across * 0.35 + lift * 0.94]
    }
    k.add(ribbon([hang(0, 0.1), hang(0, 0.02), hang(0, -0.08), hang(0, -0.185)], [0.026, 0.034, 0.042, 0.05], out, {thick: 0.009}), CLOTH, 0, 0, 0, {...o, line: 0.55})
    const FOLD = '#b0741c'
    for (const [x, top, end] of [[-0.012, 0.02, -0.165], [0.016, -0.03, -0.172]]) {
      k.add(ribbon([hang(x * 0.6, top, 0.0095), hang(x, (top + end) / 2, 0.0105), hang(x * 1.3, end, 0.0095)], [0.0014, 0.003, 0.0014], out, {thick: 0.002, round: true}), FOLD, 0, 0, 0, {parent: head, outline: false, cast: false})
    }
    for (let i = 0; i < 7; i++) {
      const x = (i - 3) * 0.0145
      k.add(tube([hang(x, -0.181), hang(x * 1.1, -0.222)], [0.006, 0.0046], 6, 2), i % 2 ? CLOTH : FOLD, 0, 0, 0, {parent: head, line: 0.3, cast: false})
    }
    // Welding goggles, pushed up while the cards are out.
    const g = {parent: head, line: 0.4, cast: false}
    k.add(new THREE.TorusGeometry(0.199, 0.012, 8, 40), IRON, 0, 0.128, 0, {...g, rx: PI / 2 + 0.05})
    for (const s of [-1, 1]) {
      k.cyl(0.047, 0.05, 0.036, BRASS, s * 0.056, 0.142, 0.2, {...g, rx: PI / 2 - 0.12, ry: s * 0.2, seg: 24, line: 0.5})
      k.cyl(0.035, 0.035, 0.039, '#123a7a', s * 0.056, 0.142, 0.201, {...g, rx: PI / 2 - 0.12, seg: 22, outline: false})
      k.box(0.009, 0.036, 0.004, '#ffffff', s * 0.056 - 0.008, 0.146, 0.222, {...g, rz: -0.6, outline: false})
    }
    k.rbox(0.03, 0.014, 0.02, BRASS, 0, 0.142, 0.21, g)
  }, head)
  k.batch(() => {
    // Skin down to the scarf, over the rim of the robe that would show as a blue thread.
    k.add(loft([[1.44, 0.082, 0.078], [1.462, 0.08, 0.076], [1.472, 0.056, 0.056]], {power: 2}), k.def.dealer.skin, 0, 0, 0, {parent: body, outline: false, cast: false})
    // The plant's badge, a small mirror in a brass sun.
    const [x, y, z] = [-0.155, 1.235, 0.142]
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * PI * 2
      k.cone(0.01, 0.024, BRASS, x + Math.cos(a) * 0.033, y + Math.sin(a) * 0.033, z, {parent: body, seg: 4, rz: a - PI / 2, line: 0.3, cast: false})
    }
    k.cyl(0.026, 0.026, 0.014, BRASS, x, y, z, {parent: body, rx: PI / 2, ry: -0.3, seg: 18, line: 0.35, cast: false})
    k.cyl(0.018, 0.018, 0.018, '#dff0ff', x, y, z, {parent: body, rx: PI / 2, ry: -0.3, seg: 16, outline: false, cast: false})
  }, body)
  k.batch(() => {
    // Leather gauntlets, pulled up over the sleeves.
    for (const s of [-1, 1]) {
      const cuff = tube([[s * 0.442, 0.917, 0.655], [s * 0.44, 0.897, 0.715], [s * 0.437, 0.86, 0.775]], [0.09, 0.083, 0.042], 18)
      k.add(cuff, '#c9803c', 0, 0, 0, {parent: arms, line: 0.6})
      const seam = k.add(new THREE.TorusGeometry(0.089, 0.009, 8, 28), '#7a4426', s * 0.441, 0.904, 0.7, {parent: arms, line: 0.35, cast: false})
      seam.lookAt(s * 0.437, 0.86, 0.85)
      // A strap at the wrist.
      const strap = k.add(new THREE.TorusGeometry(0.052, 0.01, 8, 24), '#7a4426', s * 0.437, 0.858, 0.785, {parent: arms, line: 0.35, cast: false})
      strap.lookAt(s * 0.436, 0.8, 0.9)
    }
  }, arms)
}

export const solarDesert: SceneDef = {
  ...base,
  name: 'Solar Desert',
  mood: 'High noon under a shade sail, mirrors blazing all around. Stark and hard-edged.',
  sky: ['#0b37a0', '#8fbfe9', '#dc9a48'],
  fog: ['#a9c4dc', 0.0045],
  hemi: ['#a9c6ff', '#e8a864', SKY_FILL],
  key: {color: '#fff3dc', power: KEY, pos: SUN, area: AREA},
  exposure: 1.2,
  bloom: [0.32, 0.2, 1],
  steps: 2,
  floor: FLOOR,
  outline: ['#26120c', 0.0125],
  table: {
    shape: 'rect',
    felt: COBALT,
    rim: CLAY,
    leg: '#7a4426',
    trim: BRASS,
    line: '#ffe2a0',
    chips: ['#e5672c', '#f3b32c', '#2f8f86', '#f6e3bd', '#16245a'],
    chipMark: '#fff6e0',
    shoe: '#5a2c1c',
    tray: '#5a2c1c',
    words: ['HIGH NOON', 'PAYS 3 TO 2'],
    paint: cells,
  },
  dealer: {
    head: 'human',
    hat: 'none',
    outfit: 'robe',
    neck: 'scarf',
    expression: 'sly',
    skin: '#a8683e',
    cloth: '#2f59bd',
    accent: '#f3b32c',
    shirt: CREAM,
    gloves: '#c9803c',
    hair: '#1a1410',
    eye: '#1a1410',
    metal: BRASS,
  },
  // Night blue, so that a face-down card stands out from the orange rest it leans on.
  cardBack: NIGHT,
  // The sun over a row of dunes.
  cardArt: c => {
    for (let i = 0; i < 16; i++) {
      c.save()
      c.rotate((i / 16) * PI * 2)
      c.beginPath()
      c.moveTo(-15, -98)
      c.lineTo(0, i % 2 ? -138 : -178)
      c.lineTo(15, -98)
      c.fill()
      c.restore()
    }
    c.beginPath()
    c.arc(0, 0, 80, 0, PI * 2)
    c.fill()
    for (const y of [-235, 235]) {
      c.beginPath()
      for (const [x, up] of [[-150, 0], [-100, 40], [-50, 0], [0, 40], [50, 0], [100, 40], [150, 0]]) c.lineTo(x, y - Math.sign(y) * up)
      c.closePath()
      c.fill()
    }
  },
  build: k => {
    bandedSky(k)
    k.batch(() => sandGround(k))

    // Shadows past the shadow map's reach are drawn as flat shapes in the tone a real one would have.
    const sky = new THREE.Color('#a9c6ff').multiplyScalar(SKY_FILL)
    const sun = new THREE.Color('#fff3dc').multiplyScalar(KEY)
    const tone = (key: 'r' | 'g' | 'b') => (sun[key] * FLOOR + sky[key]) / (sun[key] + sky[key])
    const dark = new THREE.Color(SAND).multiply(new THREE.Color(tone('r'), tone('g'), tone('b')))
    const calmMap = mirrorPicture(false)
    const blazeMap = mirrorPicture(true)
    const mirrors: Mirrors = {
      shade: k.mat(`#${dark.getHexString()}`),
      calm: new THREE.MeshBasicMaterial({map: calmMap, color: new THREE.Color(1.05, 1.05, 1.05)}),
      blaze: new THREE.MeshBasicMaterial({map: blazeMap, color: new THREE.Color(1.1, 1.08, 1.04)}),
      sun: k.glow('#fff6da', 2.8),
    }
    const glints: THREE.Vector3[] = []

    k.batch(() => {
      // Rock and dunes close the horizon all the way round.
      mesa(k, -21, -46, 13, 10, 0.3)
      mesa(k, -9, -56, 7, 7.5, 0)
      mesa(k, 33, -48, 15, 8.5, -0.3)
      mesa(k, -48, -22, 17, 12, 1)
      mesa(k, -55, -2, 10, 8, 1.4)
      mesa(k, 52, -14, 18, 11, -1.2)
      mesa(k, 44, -33, 7, 10.5, -0.8)
      for (let i = 0; i < 15; i++) {
        const a = -1.75 + i * 0.25
        const r = 44 + k.rand() * 8
        dune(k, Math.sin(a) * r, -Math.cos(a) * r, 19 + k.rand() * 6, 14, 2.4 + k.rand() * 1.8, k.rand() * 6)
      }
      for (const [x, z, w, h] of [[-9, -25, 11, 1.5], [6, -27, 10, 1.3], [-23, -14, 12, 2.2], [-21, 1, 11, 2], [24, -13, 12, 2.1], [21, 0, 10, 1.9], [22, -26, 11, 1.6]]) dune(k, x, z, w, 9, h, k.rand() * 6)

      tower(k)

      // Two big mirrors frame the dealer, and rows of them run back to the tower.
      for (const [x, z, s, blaze, lean] of [
        [-3.7, -6.4, 1.05, false, 0.42], [4.4, -7, 1.05, true, 0.42],
        [-7.4, -9.6, 1.1, true, 0.5], [0.4, -10.5, 1, false, 0.5], [8.6, -9.6, 1.1, false, 0.5],
        [-12.4, -7.6, 1.15, false, 0.45], [12, -5.6, 1.15, true, 0.45], [-12, -0.4, 1.1, true, 0.4], [10.6, 0.9, 1.1, false, 0.4],
      ] as [number, number, number, boolean, number][]) {
        const at = heliostat(k, mirrors, x, z, s, blaze, lean)
        glints.push(at)
      }
      for (let row = 0; row < 4; row++) {
        const r = 15.5 + row * 4.6
        const count = 13 + row * 3
        for (let i = 0; i < count; i++) {
          const a = -1.55 + ((i + (row % 2) * 0.5) / (count - 1)) * 3.1
          const [x, z] = [Math.sin(a) * r, 1.3 - Math.cos(a) * r]
          const at = heliostat(k, mirrors, x, z, 1.15, (i * 7 + row * 5) % 3 === 0, 0.42 + (i % 3) * 0.05, (k.rand() - 0.5) * 0.3)
          if ((i + row) % 5 === 0) glints.push(at)
        }
      }

      // Shadows of what stands past the shadow map: a flat shape from the foot, away from the sun.
      const laid = (x: number, z: number, w: number, d: number, h: number, turn: number) => {
        const [dx, dz] = [(-SUN[0] / SUN[1]) * h, (-SUN[2] / SUN[1]) * h]
        const [cos, sin] = [Math.cos(turn), Math.sin(turn)]
        const foot = [[-w, -d], [w, -d], [w, d], [-w, d]].map(([a, b]) => new THREE.Vector2(x + (a * cos + b * sin) / 2, z + (b * cos - a * sin) / 2))
        const all = [...foot, ...foot.map(p => new THREE.Vector2(p.x + dx, p.y + dz))]
        // The outline round both ends, without the corners that fall inside, in order.
        const hull = all.filter(p => Array.from({length: 48}).some((_, i) => {
          const way = new THREE.Vector2(Math.cos(i * 0.131), Math.sin(i * 0.131))
          return all.every(q => q.dot(way) <= p.dot(way) + 1e-9)
        }))
        const middle = hull.reduce((sum, p) => sum.add(p), new THREE.Vector2()).divideScalar(hull.length)
        hull.sort((p, q) => Math.atan2(p.y - middle.y, p.x - middle.x) - Math.atan2(q.y - middle.y, q.x - middle.x))
        const index = hull.slice(2).flatMap((_, i) => [0, i + 2, i + 1])
        k.add(mesh(hull.flatMap(p => [p.x, 0.018, p.y]), index), mirrors.shade, 0, 0, 0, {outline: false, cast: false, receive: false})
      }
      laid(-8.2, -3.6, 3.7, 2.7, 2.4, 0.95)
      laid(-9.4, -7.4, 1.6, 1.6, 4, 0.8)
      for (const [x, z, h] of [[-14, -14, 3.6], [13, -17, 3.8], [14.5, -1.8, 3]]) laid(x, z, 0.5, 0.5, h, 0.8)
      hut(k, -8.2, -3.6, 0.95)
      tank(k, -9.4, -7.4)
      cart(k, 7.2, -2.7, -0.75)
      crate(k, -5.1, 0, -2.2, 1, 0.5)
      crate(k, -5.2, 0.58, -2.25, 0.8, 0.9)
      crate(k, -4.5, 0, -1.4, 0.85, 1.2)
      crate(k, 4.7, 0, -1.4, 0.95, -0.4)

      saguaro(k, -5.9, -5.3, 2.5, [[-1, 0.42, 0.36], [1, 0.3, 0.42]])
      saguaro(k, 7.8, -5.7, 2.9, [[-1, 0.36, 0.44], [1, 0.5, 0.3]])
      saguaro(k, -14, -14, 3.6, [[-1, 0.4, 0.36], [1, 0.34, 0.4]])
      saguaro(k, 13, -17, 3.8, [[-1, 0.4, 0.36], [1, 0.34, 0.4]])
      saguaro(k, 14.5, -1.8, 3, [[-1, 0.42, 0.36]])
      for (const [x, z, r] of [[-2.7, -4.6, 0.24], [-2.3, -4.35, 0.15], [3.7, -4.3, 0.26], [5.4, -0.4, 0.2], [-4.2, 0.2, 0.22]]) barrel(k, x, 0, z, r)
      agave(k, -3.7, -3.9, 0.85)
      agave(k, 4.1, -3, 0.7)
      agave(k, -5.9, 0.4, 0.8)
      boulders(k, 1.75, -6.6, 1)
      boulders(k, -4.8, -7.7, 1.2)
      boulders(k, 6.2, -7.6, 1.3)
      boulders(k, 4.4, 0.6, 0.8)
      boulders(k, -7.2, 0.7, 1)
      for (let i = 0; i < 26; i++) {
        const a = -1.6 + (i / 25) * 3.2
        const r = 4.6 + k.rand() * 9
        scrub(k, Math.sin(a) * r, 1 - Math.cos(a) * r, 0.8 + k.rand() * 0.5)
      }
      for (let i = 0; i < 60; i++) {
        const a = -1.6 + k.rand() * 3.2
        const r = 3 + k.rand() * 5
        const s = 0.025 + k.rand() * 0.05
        k.add(new THREE.DodecahedronGeometry(s, 0), i % 2 ? '#b5603a' : '#cc7a48', Math.sin(a) * r, s * 0.5, 1 - Math.cos(a) * r, {line: 0.5, cast: false})
      }

      rug(k)
      // The cable that takes the table's own power to the hut.
      k.add(tube([[-1.1, 0.04, -0.9], [-2.6, 0.045, -1.5], [-3.5, 0.03, -0.9], [-4.9, 0.03, -3], [-7.2, 0.03, -2.9]], [0.022, 0.022, 0.022, 0.022, 0.022], 8, 8), IRON, 0, 0, 0, {line: 0.5, cast: false})

      mast(k, 3.35, -4.4, 3.15, SHADE[2], [4.3, -4.9])
      mast(k, -4.4, -3.6, 3.0, SHADE[3], [-5.2, -4.3])
      mast(k, 3.1, 0.9, 4.2, SHADE[1], [3.9, 1.3])
      mast(k, -3.6, 1.0, 4.0, SHADE[0], [-4.4, 1.5])
    })
    sail(k, SHADE, [CLAY, CREAM], 0.28, 0)

    dressTable(k)
    dressDealer(k)
    // Sunlight thrown back up off the table fills the dealer's face, which the sail keeps in shade.
    k.point('#ffc98a', 1.1, 0.7, 1.35, -0.75, 2.6)

    // Glints: a star on each of these mirrors flares as the mirror finds the sun, one after another.
    const white = k.glow('#fff8e0', 1.9)
    const flare = star(1)
    glints.forEach((at, i) => {
      const one = k.add(flare, white, at.x, at.y, at.z, {outline: false, cast: false})
      one.lookAt(EYE.x, 1.4, EYE.z)
      const size = 0.3 + farOff(at.x, at.z) * 0.035
      k.tick(time => {
        const beat = Math.sin(time * 1.1 - i * 0.9)
        one.scale.setScalar(size * (0.35 + 0.65 * Math.max(0, beat) ** 3))
      })
    })
    // The receiver never goes out. Its star hangs on the line from the eye, in front of the tower.
    const beacon = k.add(star(2.4, 0.17), k.glow('#fff3cf', 1.6), TOWER.x * 0.96, TOWER.top - 0.4, EYE.z + (TOWER.z - EYE.z) * 0.96, {outline: false, cast: false})
    beacon.lookAt(EYE.x, 1.4, EYE.z)
    k.tick(time => beacon.scale.setScalar(1 + Math.sin(time * 2.3) * 0.07 + Math.sin(time * 5.1) * 0.04))

    // A hawk circling on the hot air.
    const hawk = new THREE.Group()
    const flight = new THREE.Group()
    k.root.add(flight)
    // Tip its circle towards the eye, so that both wings always show.
    flight.rotation.x = 1.05
    flight.add(hawk)
    k.add(tube([[0, 0, -0.5], [0, 0, -0.2], [0, 0, 0.3], [0, 0, 0.55]], [0.07, 0.13, 0.1, 0.17], 8), k.glow('#26120c', 1), 0, 0, 0, {parent: hawk, outline: false, cast: false}).scale.y = 0.5
    const wings = [-1, 1].map(s => {
      const wing = new THREE.Group()
      hawk.add(wing)
      k.add(mesh([0, 0, -0.22, s * 0.8, 0.05, -0.28, s * 1.7, 0, 0.1, s * 0.8, 0, 0.12, 0, 0, 0.3], s > 0 ? [0, 4, 1, 1, 4, 3, 1, 3, 2] : [0, 1, 4, 1, 3, 4, 1, 2, 3]), new THREE.MeshBasicMaterial({color: '#26120c', side: THREE.DoubleSide, fog: false}), 0, 0, 0, {parent: wing, outline: false, cast: false})
      return wing
    })
    k.tick(time => {
      const a = time * 0.22 + 2.4
      flight.position.set(-7.6 + Math.cos(a) * 3.4, 6.1 + Math.sin(a) * 1.1, -21)
      hawk.rotation.y = -a
      wings.forEach((wing, i) => (wing.rotation.z = (i ? 1 : -1) * (0.18 + 0.12 * Math.sin(time * 1.7))))
    })

    // Dust running low over the sand.
    k.particles(46, '#f3cd8c', 0.9, [0, 0.3, -9], [34, 0.5, 13], [1.3, 0, 0.15], {sway: 0.3, opacity: 0.3, sprite: 'puff'})
    k.particles(110, '#ffe7b8', 0.022, [0, 0.65, -5.5], [15, 1.1, 6.5], [0.35, 0.03, 0.05], {sway: 0.15, opacity: 0.8})
  },
}

/** Corners of the sail: near left, near right, far right, far left. Its shadow must stop short of the cards. */
const SHADE: Corners = [[-3.2, 3.75, 0.7], [0.8, 3.55, 0.1], [2.8, 2.5, -4.2], [-4.0, 2.5, -3.6]]
