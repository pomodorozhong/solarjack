import * as THREE from 'three'
import type {Col, Kit, Opt, SceneDef, Vec} from '../kit.ts'
import {CHEST, faceOf, sleeveOf} from '../dealer.ts'
import {drape, loft, ribbon, tube} from '../shapes.ts'
import {PI, base, ground} from './props.ts'

// The idea: a dark, warm shelter looking out on pale wet green. Rain clouds in the batik manner
// (nested curling outlines) are the scene's own pattern, on the felt, the cards and the cushions.

const TEAK = '#84593e'
const DARK_TEAK = '#5a3d2e'
const TILE = '#9c604c'
const CANE = '#d3b06c'
const INDIGO = '#2f5068'
const RUST = '#c65a38'
const MOSS = '#66743c'
const GLAZE = '#4f8f86'
const LEAVES: Col[] = ['#4b9460', '#6cae5e', '#3f7f5a', '#93bd62']

/** The player's eye. Everything outside is seen from here only, so rain can simply face it. */
const EYE = {x: 0, z: 1.31}
/** Water level in the paddies, below the raised deck. */
const POND = -0.55
/** The lower edge of the roof: half its width, its far and near ends, and its height. */
const EAVE = {x: 5.2, far: -4.8, near: 3.8, y: 2.55}
/** The ridge: half its length, and its height. */
const RIDGE = {x: 1.5, z: -0.5, y: 4.4}
/** Distance between roof tiles, and so between the strings of water that run off them. */
const PITCH = 0.26

// --- Rain-cloud batik --------------------------------------------------------

/** One curling rain cloud, drawn as nested outlines that go from the first colour to the last. */
const cloud = (c: CanvasRenderingContext2D, x: number, y: number, size: number, colors: string[], flip = 1) => {
  c.save()
  c.translate(x, y)
  c.scale(size * flip, size)
  colors.forEach((color, i) => {
    const s = 1 - i / (colors.length + 0.6)
    c.save()
    c.translate(0, (1 - s) * 0.12)
    c.scale(s, s)
    c.beginPath()
    c.moveTo(-1.05, 0.34)
    c.bezierCurveTo(-1.35, 0.3, -1.3, -0.14, -0.94, -0.12)
    c.bezierCurveTo(-0.98, -0.52, -0.5, -0.62, -0.4, -0.34)
    c.bezierCurveTo(-0.32, -0.86, 0.36, -0.86, 0.38, -0.36)
    c.bezierCurveTo(0.6, -0.6, 1.0, -0.4, 0.88, -0.08)
    c.bezierCurveTo(1.3, -0.12, 1.34, 0.3, 1.02, 0.34)
    c.bezierCurveTo(0.6, 0.46, 0.5, 0.28, 0.3, 0.36)
    c.bezierCurveTo(0, 0.5, -0.3, 0.28, -0.5, 0.36)
    c.bezierCurveTo(-0.7, 0.44, -0.9, 0.38, -1.05, 0.34)
    c.fillStyle = color
    c.fill()
    c.restore()
  })
  c.restore()
}

// --- Leaves ------------------------------------------------------------------

type Leaf = {
  /** Length and half width. */
  long: number
  wide: number
  /** Angle above level at the stem and at the tip. */
  rise: number
  fall: number
  /** How far the edges stand above the middle (or hang below it), as a share of the half width. */
  fold: number
  rows: number
  /** Half width along the leaf, from 0 to 1. */
  shape: (t: number, row: number) => number
}

/** A leaf along +z, folded at its rib. It is a closed, very thin body, so that its ink line works from both sides. */
const leaf = ({long, wide, rise, fall, fold, rows, shape}: Leaf): THREE.BufferGeometry => {
  const points: [Vec, Vec, Vec, Vec][] = []
  let [y, z] = [0, 0]
  for (let i = 0; i <= rows; i++) {
    const t = i / rows
    const angle = rise + (fall - rise) * t
    const w = Math.max(0.004, wide * shape(t, i))
    const lift = w * fold
    points.push([[-w, y + lift, z], [0, y + 0.006, z], [w, y + lift, z], [0, y - 0.012, z]])
    y += (Math.sin(angle) * long) / rows
    z += (Math.cos(angle) * long) / rows
  }
  const positions: number[] = []
  const index: number[] = []
  // Each half of each side has corners of its own, which keeps a crisp change of tone along the rib.
  for (const [a, b] of [[0, 1], [1, 2], [2, 3], [3, 0]]) {
    const start = positions.length / 3
    for (const row of points) positions.push(...row[a], ...row[b])
    for (let i = 0; i < rows; i++) {
      const at = start + i * 2
      index.push(at, at + 2, at + 1, at + 1, at + 2, at + 3)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return geometry
}

const banana = (long: number, rise: number, fall: number): THREE.BufferGeometry =>
  leaf({long, wide: long * 0.17, rise, fall, fold: 0.35, rows: 14, shape: (t, i) => (t < 0.12 ? 0.08 : Math.sin(Math.min(1, (t - 0.1) / 0.9) ** 0.7 * PI) ** 0.55) * (i % 4 === 3 ? 0.7 : 1)})

const frond = (long: number, rise: number, fall: number): THREE.BufferGeometry =>
  leaf({long, wide: long * 0.2, rise, fall, fold: -0.55, rows: 18, shape: (t, i) => (i % 2 ? 1 : 0.32) * Math.sin(Math.min(1, t * 0.86 + 0.14) * PI) ** 0.6})

const earLeaf = (long: number, rise: number, fall: number): THREE.BufferGeometry =>
  leaf({long, wide: long * 0.42, rise, fall, fold: 0.18, rows: 9, shape: t => (t < 0.04 ? 0.5 : Math.cos(t * PI * 0.5) ** 0.75)})

/** A clump of banana plants with broad arching leaves. */
const bananaClump = (k: Kit, x: number, y: number, z: number, h: number, o: Opt = {}, stems = 2) => {
  for (let s = 0; s < stems; s++) {
    const sx = x + (s - (stems - 1) / 2) * 0.55 * h
    const sz = z + (s % 2 ? 0.3 : 0)
    const tall = h * (s % 2 ? 0.38 : 0.52)
    k.add(tube([[sx, y - 0.1, sz], [sx + 0.03, y + tall * 0.5, sz], [sx, y + tall, sz]], [0.1 * h ** 0.5, 0.08 * h ** 0.5, 0.05 * h ** 0.5], 9, 3), '#7f9a5c', 0, 0, 0, {...o, line: 0.8})
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * PI * 2 + s + k.rand() * 0.4
      const long = h * (0.62 + k.rand() * 0.2)
      const blade = k.add(banana(long, 1.15 - (i % 3) * 0.28, -0.75 - k.rand() * 0.4), LEAVES[(i + s) % 3 === 0 ? 1 : (i + s) % 3 === 1 ? 0 : 2], sx, y + tall - 0.04, sz, {...o, line: 0.5})
      blade.rotation.y = a
    }
  }
}

/** Broad heart-shaped leaves on bent stalks. */
const elephantEars = (k: Kit, x: number, y: number, z: number, h: number, count: number, o: Opt = {}) => {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * PI * 2 + k.rand() * 0.5
    const reach = h * (0.22 + (i % 3) * 0.13)
    const tall = h * (0.95 - (i % 3) * 0.24)
    const tip: Vec = [x + Math.sin(a) * reach, y + tall, z + Math.cos(a) * reach]
    k.add(tube([[x, y, z], [x + Math.sin(a) * reach * 0.35, y + tall * 0.65, z + Math.cos(a) * reach * 0.35], tip], [0.014, 0.012, 0.008], 6, 3), '#7f9a5c', 0, 0, 0, {...o, outline: false})
    const blade = k.add(earLeaf(h * (0.46 + k.rand() * 0.12), -0.15, -0.95), LEAVES[[0, 1, 2, 3][i % 4]], tip[0], tip[1], tip[2], {...o, line: 0.55})
    blade.rotation.y = a
  }
}

/** A coconut palm: a leaning trunk and fronds that hang under their own weight in the rain. */
const palm = (k: Kit, x: number, z: number, h: number, lean: number) => {
  const o = {cast: false, line: 0.6}
  k.add(tube([[x, POND - 0.1, z], [x + lean * 0.3, h * 0.5, z], [x + lean, h, z]], [0.17, 0.12, 0.09], 8, 4), '#7c7a5e', 0, 0, 0, o)
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * PI * 2 + k.rand() * 0.3
    const blade = k.add(frond(1.9 + k.rand() * 0.5, 0.75 - (i % 3) * 0.3, -1.25), LEAVES[i % 3], x + lean, h, z, o)
    blade.rotation.y = a
  }
  for (let i = 0; i < 3; i++) k.add(new THREE.IcosahedronGeometry(0.12, 1), '#8a7a4a', x + lean + Math.cos(i * 2.1) * 0.15, h - 0.12, z + Math.sin(i * 2.1) * 0.15, o)
}

// --- Rain --------------------------------------------------------------------

type Streak = {x: number; y: number; z: number; long: number; wide: number; /** The same width nearly all along: a thread, not a drop. */ even?: boolean}

/** Streaks facing the eye, falling together and starting again `height` metres up. One draw, however many. */
const falling = (k: Kit, streaks: Streak[], height: number, speed: number, lean: number, color: Col, opacity: number) => {
  const positions: number[] = []
  const index: number[] = []
  for (const {x, y, z, long, wide, even} of streaks) {
    const away = Math.atan2(x - EYE.x, z - EYE.z)
    const [sx, sz] = [Math.cos(away) * wide, -Math.sin(away) * wide]
    // Twice, one above the other, so that starting again cannot be seen.
    for (const up of [0, height]) {
      const at = positions.length / 3
      const spot = (dy: number, side: number) => positions.push(x + lean * (y + up + dy) + sx * side, y + up + dy, z + sz * side)
      spot(0, 0)
      spot(long * 0.18, 1)
      spot(long, 0)
      spot(long * 0.18, -1)
      if (even) {
        spot(long * 0.85, 0.7)
        spot(long * 0.85, -0.7)
        index.push(at, at + 1, at + 3, at + 3, at + 1, at + 4, at + 3, at + 4, at + 5, at + 5, at + 4, at + 2)
      } else index.push(at, at + 1, at + 2, at, at + 2, at + 3)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(index)
  const material = k.glow(color, 1, {opacity})
  material.side = THREE.DoubleSide
  const mesh = k.add(geometry, material, 0, 0, 0)
  mesh.frustumCulled = false
  k.tick(time => {
    const drop = (time * speed) % height
    mesh.position.set(-drop * lean, -drop, 0)
  })
  return mesh
}

/** Rain in a ring round the terrace. It starts beyond the eaves, so none falls inside. */
const rainRing = (k: Kit, count: number, near: number, far: number, wide: number, speed: number, opacity: number) => {
  const height = 7
  const streaks = Array.from({length: count}, (): Streak => {
    const a = (k.rand() - 0.5) * PI * 1.3
    const r = near + k.rand() * (far - near)
    return {x: Math.sin(a) * r, y: POND + k.rand() * height, z: -0.5 - Math.cos(a) * r, long: 0.45 + k.rand() * 0.5, wide}
  })
  falling(k, streaks, height, speed, 0.07, '#f2faf5', opacity)
}

/** Many copies of one small shape that pop up, grow and fade, each in its own time. */
const popping = (k: Kit, geometry: THREE.BufferGeometry, places: Vec[], beat: number, strength: number, size: (t: number, i: number) => Vec) => {
  const material = new THREE.MeshBasicMaterial({color: '#ffffff', transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide})
  const mesh = new THREE.InstancedMesh(geometry, material, places.length)
  mesh.frustumCulled = false
  k.root.add(mesh)
  const matrix = new THREE.Matrix4()
  const color = new THREE.Color()
  const still = new THREE.Quaternion()
  const at = new THREE.Vector3()
  const scale = new THREE.Vector3()
  // Every other frame is enough for something this small and short-lived.
  let odd = false
  k.tick(time => {
    odd = !odd
    if (!odd) return
    places.forEach((place, i) => {
      const t = (time / beat + i * 0.618) % 1
      matrix.compose(at.set(...place), still, scale.set(...size(t, i)))
      mesh.setMatrixAt(i, matrix)
      mesh.setColorAt(i, color.setScalar(strength * (1 - t)))
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  })
}

// --- The terrace -------------------------------------------------------------

const roof = (k: Kit) => {
  const mid = (EAVE.far + EAVE.near) / 2
  const quiet = {cast: false}
  const far = RIDGE.z - EAVE.far
  /** A point on the roof's underside: `t` from the eave (0) to the ridge (1), `s` along the eave. */
  const front = (s: number, t: number): Vec => [s, EAVE.y + (RIDGE.y - EAVE.y) * t, EAVE.far + far * t]
  const side = (s: number, t: number, way: number): Vec => [way * (EAVE.x - (EAVE.x - RIDGE.x) * t), EAVE.y + (RIDGE.y - EAVE.y) * t, s]

  // Light thrown up from the deck and the table keeps the middle of the roof, which no lantern reaches, from going black.
  const bounced = (c: Col) => k.mat(c, {emissive: c, power: 0.2})

  // The undersides of the tiles.
  const face = (points: Vec[]) => {
    const shape = new THREE.BufferGeometry()
    shape.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3))
    shape.setIndex(points.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2])
    shape.computeVertexNormals()
    k.add(shape, bounced('#5e3d31'), 0, 0.1, 0, {outline: false, cast: false})
  }
  // Rows of tiles seen from below, one course above the other, in two close tones.
  const course = 11
  const curved = new THREE.CylinderGeometry(0.082, 0.082, 1, 8, 1, true).rotateX(PI / 2)
  const tiles = (count: number, spot: (n: number, t: number) => Vec, inside: (n: number, t: number) => boolean) => {
    for (let n = 0; n < count; n++) {
      for (let i = 0; i < course; i++) {
        if (!inside(n, (i + 0.6) / course)) continue
        const [p, q] = [new THREE.Vector3(...spot(n, i / course)), new THREE.Vector3(...spot(n, (i + 1) / course))]
        const tile = k.add(curved, bounced((n * 5 + i * 3) % 7 < 3 ? '#7d4a3a' : '#8d5644'), 0, 0, 0, {outline: false, cast: false})
        tile.position.copy(p).add(q).multiplyScalar(0.5)
        tile.position.y += 0.16
        tile.lookAt(q.setY(q.y + 0.16))
        tile.scale.z = p.distanceTo(new THREE.Vector3(...spot(n, (i + 1) / course)))
      }
    }
  }
  const across = Math.floor((EAVE.x * 2) / PITCH) + 1
  tiles(across, (n, t) => front(-EAVE.x + n * PITCH, t), (n, t) => Math.abs(-EAVE.x + n * PITCH) < EAVE.x - (EAVE.x - RIDGE.x) * t)
  const reachOf = (z: number) => (z < RIDGE.z ? (z - EAVE.far) / far : (EAVE.near - z) / (EAVE.near - RIDGE.z))
  for (const way of [-1, 1]) tiles(27, (n, t) => side(EAVE.far + n * PITCH, t, way), (n, t) => reachOf(EAVE.far + n * PITCH) > t)
  const [a, b, c, d]: Vec[] = [[-EAVE.x, EAVE.y, EAVE.far], [EAVE.x, EAVE.y, EAVE.far], [EAVE.x, EAVE.y, EAVE.near], [-EAVE.x, EAVE.y, EAVE.near]]
  const [left, right]: Vec[] = [[-RIDGE.x, RIDGE.y, RIDGE.z], [RIDGE.x, RIDGE.y, RIDGE.z]]
  face([a, b, right, left])
  face([b, c, right])
  face([d, a, left])
  face([c, d, left, right])

  const pole = (from: Vec, to: Vec, w: number, h: number, color: Col, line = 0.8) => {
    const [p, q] = [new THREE.Vector3(...from), new THREE.Vector3(...to)]
    const beam = k.box(w, h, p.distanceTo(q), bounced(color), 0, 0, 0, {...quiet, line})
    beam.position.copy(p).add(q).multiplyScalar(0.5)
    beam.lookAt(q)
  }
  // Rafters from eave to ridge, thin battens across them for the tiles to hang on, and the hips.
  for (let i = -8; i <= 8; i++) {
    const x = i * 0.6
    pole(front(x, 0), front(x, Math.min(1, (EAVE.x - Math.abs(x)) / (EAVE.x - RIDGE.x))), 0.07, 0.13, TEAK)
  }
  for (const way of [-1, 1]) {
    for (let z = EAVE.far + 0.5; z < 2; z += 0.6) {
      const t = reachOf(z)
      pole(side(z, 0, way), side(z, t, way), 0.07, 0.13, TEAK)
    }
    pole([way * EAVE.x, EAVE.y, EAVE.far], [way * RIDGE.x, RIDGE.y, RIDGE.z], 0.1, 0.15, '#96694a')
  }
  for (let i = 1; i < 11; i++) {
    const t = i / 11
    const half = EAVE.x - (EAVE.x - RIDGE.x) * t
    const [, y, z] = front(0, t)
    k.box(half * 2, 0.03, 0.045, CANE, 0, y + 0.07, z, {...quiet, outline: false})
    for (const way of [-1, 1]) k.box(0.045, 0.03, (EAVE.near - RIDGE.z) * (1 - t) + far * (1 - t), CANE, way * half, y + 0.07, (z + EAVE.near - (EAVE.near - RIDGE.z) * t) / 2, {...quiet, outline: false})
  }
  k.box(RIDGE.x * 2 + 0.3, 0.2, 0.14, DARK_TEAK, 0, RIDGE.y - 0.03, RIDGE.z, quiet)

  // The edge: a board, then the round tile ends with a pointed drip tile between each two.
  const drip = new THREE.Shape([[-0.1, 0.05], [-0.1, -0.02], [-0.045, -0.06], [0, -0.115], [0.045, -0.06], [0.1, -0.02], [0.1, 0.05]].map(([x, y]) => new THREE.Vector2(x, y)))
  const tongue = new THREE.ExtrudeGeometry(drip, {depth: 0.03, bevelEnabled: false}).translate(0, 0, -0.015)
  const cap = new THREE.CylinderGeometry(0.082, 0.082, 0.05, 14).rotateX(PI / 2)
  const boss = new THREE.CylinderGeometry(0.045, 0.045, 0.02, 10).rotateX(PI / 2)
  const barrel = new THREE.CylinderGeometry(0.082, 0.082, 0.5, 10, 1, true).rotateX(PI / 2)
  const edge = (x: number, z: number, ry: number) => {
    const g = new THREE.Group()
    g.position.set(x, EAVE.y + 0.03, z)
    g.rotation.y = ry
    k.root.add(g)
    const o = {...quiet, parent: g, line: 0.6}
    k.add(cap, TILE, 0, 0.03, -0.14, o)
    k.add(boss, '#cf8058', 0, 0.03, -0.105, {...o, outline: false})
    k.add(barrel, TILE, 0, 0.12, 0.1, {...o, rx: -0.4, outline: false})
    k.add(tongue, '#8f4a38', PITCH / 2, 0.01, -0.13, o)
  }
  for (let x = -EAVE.x; x <= EAVE.x; x += PITCH) edge(x, EAVE.far, 0)
  for (const way of [-1, 1]) for (let z = EAVE.far + PITCH; z < 2; z += PITCH) edge(way * EAVE.x, z, way * -PI / 2)
  k.box(EAVE.x * 2, 0.12, 0.05, DARK_TEAK, 0, EAVE.y + 0.05, EAVE.far + 0.03, quiet)
  for (const way of [-1, 1]) k.box(0.05, 0.12, EAVE.near - EAVE.far, DARK_TEAK, way * (EAVE.x - 0.03), EAVE.y + 0.05, mid, quiet)
}

const deck = (k: Kit) => {
  const flat = {outline: false, cast: false}
  // Dark joists show in the gaps between the boards.
  k.box(9.4, 0.3, 8.2, '#33241c', 0, -0.18, -0.55, flat)
  const boards: Col[] = ['#7f5138', '#734836', '#89593b']
  for (let i = 0; i < 31; i++) {
    const x = -4.5 + i * 0.3
    const cut = -3 + ((i * 1.7) % 4.5)
    k.box(0.285, 0.04, cut + 4.65 - 0.008, boards[i % 3], x, -0.01, (cut - 4.65) / 2, flat)
    k.box(0.285, 0.04, 3.4 - cut - 0.008, boards[(i * 2 + 1) % 3], x, -0.01, (3.4 + cut) / 2, flat)
    for (const z of [cut - 0.06, cut + 0.06]) for (const dx of [-0.08, 0.08]) k.cyl(0.009, 0.009, 0.004, '#33241c', x + dx, 0.012, z, {...flat, seg: 6})
  }
  // The outer step, beyond the eaves, is wet and pale.
  for (let i = 0; i < 4; i++) {
    k.box(9.9, 0.06, 0.3, i % 2 ? '#8d9b92' : '#a3b1a6', 0, -0.07, -4.85 - i * 0.32, {...flat})
    for (const way of [-1, 1]) k.box(0.3, 0.06, 7.4, i % 2 ? '#8d9b92' : '#a3b1a6', way * (4.87 + i * 0.32), -0.07, -1, flat)
  }
  for (const x of [-5.6, -3, 0, 3, 5.6]) k.cyl(0.09, 0.09, 0.7, DARK_TEAK, x, -0.4, -5.6, {cast: false, seg: 8})

  // A woven mat under the table, with an indigo border.
  k.box(4.1, 0.012, 3.1, INDIGO, 0, 0.018, -0.45, {line: 0.5, cast: false})
  k.box(3.8, 0.012, 2.8, '#c2a066', 0, 0.022, -0.45, flat)
  for (let i = 0; i < 18; i++) k.box(3.8, 0.004, 0.035, '#a5834f', 0, 0.03, -1.78 + i * 0.156, flat)
  for (let i = 0; i < 25; i++) for (const z of [-1.93, 1.03]) k.box(0.05, 0.004, 0.05, CANE, -1.92 + i * 0.16, 0.026, z, {...flat, ry: PI / 4})

  // Posts on stone feet, with brackets under the beams.
  for (const x of [-4.2, 4.2]) {
    for (const z of [-4.3, -0.7, 2.9]) {
      k.rbox(0.42, 0.16, 0.42, '#87918a', x, 0.09, z)
      k.cyl(0.115, 0.14, 2.75, TEAK, x, 1.5, z, {seg: 14})
      for (const y of [0.42, 2.2]) k.cyl(0.15, 0.15, 0.07, DARK_TEAK, x, y, z, {seg: 14, line: 0.7})
      for (const way of [-1, 1]) if (Math.abs(z + way) < 4.6) k.limb([x, 2.25, z + way * 0.08], [x, 2.72, z + way * 0.5], 0.04, DARK_TEAK, {line: 0.7})
      k.limb([x, 2.25, z], [x - Math.sign(x) * 0.5, 2.72, z], 0.04, DARK_TEAK, {line: 0.7})
    }
    k.rbox(0.15, 0.2, 8.2, TEAK, x, 2.84, -0.6)
  }
  k.rbox(9, 0.2, 0.15, TEAK, 0, 2.84, -4.3)

  // A low balustrade with crossed lattice. Low, so the paddies show above it.
  const rails = (from: Vec, to: Vec) => {
    const [p, q] = [new THREE.Vector3(...from), new THREE.Vector3(...to)]
    const count = Math.round(p.distanceTo(q) / 0.8)
    const o = {line: 0.7}
    k.limb([from[0], 0.6, from[2]], [to[0], 0.6, to[2]], 0.042, TEAK, o)
    k.limb([from[0], 0.14, from[2]], [to[0], 0.14, to[2]], 0.026, TEAK, o)
    for (let i = 0; i < count; i++) {
      const [m, n] = [p.clone().lerp(q, i / count), p.clone().lerp(q, (i + 1) / count)]
      if (i) k.cyl(0.03, 0.03, 0.58, DARK_TEAK, m.x, 0.32, m.z, {...o, seg: 8})
      k.limb([m.x, 0.17, m.z], [n.x, 0.56, n.z], 0.014, CANE, {line: 0.5, cast: false})
      k.limb([m.x, 0.56, m.z], [n.x, 0.17, n.z], 0.014, CANE, {line: 0.5, cast: false})
    }
  }
  rails([-4.2, 0, -4.3], [4.2, 0, -4.3])
  rails([-4.2, 0, -4.3], [-4.2, 0, -0.7])
  rails([4.2, 0, -4.3], [4.2, 0, -0.7])
  rails([4.2, 0, -0.7], [4.2, 0, 2.9])
}

/** Under a grey sky things darken the floor right beneath them. One flat shape holds all those patches. */
const contactShade = (k: Kit) => {
  const round = (v: number, power: number) => Math.sign(v) * Math.abs(v) ** (2 / power)
  // Drawn upright and laid down afterwards, so depth is up.
  const patch = (x: number, z: number, rx: number, rz: number, power = 2) =>
    new THREE.Shape(
      Array.from({length: 40}, (_, i) => {
        const a = (i / 40) * PI * 2
        return new THREE.Vector2(x + round(Math.cos(a), power) * rx, -z + round(Math.sin(a), power) * rz)
      }),
    )
  const posts = [-4.2, 4.2].flatMap(x => [-4.3, -0.7, 2.9].map(z => patch(x, z, 0.32, 0.32, 4)))
  const shapes = [patch(0, -0.4, 1.2, 0.8, 14), patch(-1.75, -3.8, 0.33, 0.3), patch(1.85, -3.8, 0.3, 0.27), patch(3.42, -2.55, 0.34, 1.02, 5), patch(-3.0, -2.72, 0.62, 0.2), patch(-3.62, -0.02, 0.32, 0.29), ...posts]
  k.add(new THREE.ShapeGeometry(shapes), k.glow('#1c1712', 1, {opacity: 0.42}), 0, 0.034, 0, {rx: -PI / 2})
}

const jar = (k: Kit, x: number, y: number, z: number, s: number, color: Col, o: Opt = {}) => {
  const up = new THREE.Matrix4().makeScale(s, s, s)
  k.add(loft([[0.02, 0.17, 0.17], [0.16, 0.25, 0.25], [0.34, 0.29, 0.29], [0.5, 0.2, 0.2], [0.55, 0.19, 0.19], [0.59, 0.225, 0.225]], {power: 2, seg: 24, steps: 3}).applyMatrix4(up), color, x, y, z, o)
  k.add(new THREE.TorusGeometry(0.283 * s, 0.014 * s, 6, 28), CANE, x, y + 0.36 * s, z, {rx: PI / 2, outline: false, cast: false})
  k.add(new THREE.CircleGeometry(0.19 * s, 18), '#3a3a30', x, y + 0.594 * s, z, {rx: -PI / 2, outline: false, cast: false})
}

/** Things people have left on the terrace. */
const belongings = (k: Kit) => {
  // Glazed jars of elephant ears by the balustrade.
  jar(k, -1.75, 0, -3.8, 0.85, GLAZE)
  elephantEars(k, -1.75, 0.45, -3.8, 0.85, 8)
  jar(k, 1.85, 0, -3.8, 0.75, RUST)
  elephantEars(k, 1.85, 0.4, -3.8, 0.75, 7)

  // An oiled-paper umbrella left open to dry, leaning on its rim.
  const shade = new THREE.Group()
  shade.position.set(-3.0, 0.52, -3.0)
  shade.rotation.set(1.12, 0.35, 0.2, 'YXZ')
  k.root.add(shade)
  const parts = {parent: shade}
  const panels = 16
  for (let i = 0; i < panels; i++) {
    const wedge = new THREE.ConeGeometry(0.72, 0.26, 2, 1, true, (i / panels) * PI * 2, (PI * 2) / panels)
    k.add(wedge, i % 4 === 0 ? '#e8d4a4' : RUST, 0, 0, 0, {...parts, outline: false})
    const a = (i / panels) * PI * 2
    k.limb([0, 0.135, 0], [Math.sin(a) * 0.72, -0.125, Math.cos(a) * 0.72], 0.007, DARK_TEAK, {...parts, outline: false, cast: false})
  }
  // The ink line comes from a closed cone just inside the paper.
  k.cone(0.715, 0.255, '#a8482e', 0, -0.006, 0, {...parts, seg: panels})
  k.add(new THREE.TorusGeometry(0.42, 0.012, 6, 32), '#e8d4a4', 0, -0.012, 0, {...parts, rx: PI / 2, outline: false, cast: false})
  k.cyl(0.03, 0.045, 0.09, DARK_TEAK, 0, 0.16, 0, {...parts, seg: 10, line: 0.6})
  k.cyl(0.014, 0.014, 0.9, CANE, 0, -0.4, 0, {...parts, seg: 8, line: 0.6})

  // A bench with batik cushions, and the house cat asleep on it.
  const bench = new THREE.Group()
  bench.position.set(3.42, 0, -2.55)
  k.root.add(bench)
  const b = {parent: bench}
  for (let i = 0; i < 4; i++) k.rbox(0.13, 0.04, 1.9, TEAK, -0.21 + i * 0.14, 0.42, 0, {...b, line: 0.6})
  for (const z of [-0.8, 0.8]) {
    for (const x of [-0.2, 0.2]) k.rbox(0.07, 0.4, 0.07, DARK_TEAK, x, 0.21, z, b)
    k.rbox(0.45, 0.06, 0.05, DARK_TEAK, 0, 0.36, z, b)
  }
  k.rbox(0.46, 0.11, 0.62, INDIGO, 0, 0.5, -0.45, b)
  k.rbox(0.46, 0.11, 0.55, '#e0cda0', 0, 0.5, 0.5, b)
  for (const z of [-0.6, -0.45, -0.3]) k.box(0.462, 0.012, 0.02, '#9fc0c4', 0, 0.55, z, {...b, outline: false, cast: false})
  const fur = '#d98f4e'
  k.ball(1, fur, 0.02, 0.6, -0.45, b).scale.set(0.17, 0.095, 0.21)
  // Its head rests on the near edge of the cushion, turned to the room.
  const cat = new THREE.Group()
  cat.position.set(-0.13, 0.635, -0.33)
  cat.rotation.set(0.1, -0.85, 0.12, 'YXZ')
  bench.add(cat)
  const c = {parent: cat, line: 0.4, cast: false}
  k.ball(1, fur, 0, 0, 0, {parent: cat, line: 0.6}).scale.set(0.095, 0.08, 0.08)
  for (const s of [-1, 1]) {
    k.cone(0.034, 0.075, fur, s * 0.055, 0.082, 0, {...c, seg: 4, rz: s * -0.25})
    k.add(tube([[s * 0.058, 0.016, 0.064], [s * 0.04, 0.007, 0.075], [s * 0.022, 0.014, 0.079]], [0.004, 0.005, 0.004], 5, 3), '#2a1c14', 0, 0, 0, {...c, outline: false})
    k.ball(0.023, '#f6e8d2', s * 0.017, -0.022, 0.07, {...c, outline: false})
  }
  k.ball(0.01, '#b0604c', 0, -0.004, 0.088, {...c, outline: false})
  k.add(tube([[0.12, 0.56, -0.62], [-0.08, 0.55, -0.68], [-0.17, 0.55, -0.5], [-0.17, 0.555, -0.36]], [0.03, 0.03, 0.028, 0.02], 8), '#f0dcc0', 0, 0, 0, {...b, line: 0.5})
  for (let i = 0; i < 3; i++) k.box(0.13, 0.012, 0.022, '#9c5a2c', 0.03, 0.694 - Math.abs(i - 1) * 0.008, -0.58 + i * 0.07, {...b, outline: false, cast: false})
  // A water jar with a wooden lid beside the left post.
  jar(k, -3.62, 0, -0.02, 0.9, '#8a6048')
  k.cyl(0.2, 0.2, 0.035, '#b07d50', -3.62, 0.555, -0.02, {line: 0.6})
  k.cyl(0.04, 0.028, 0.045, DARK_TEAK, -3.62, 0.59, -0.02, {line: 0.5, seg: 12})
  // Sandals taken off at the edge of the mat.
  for (const x of [-3.35, -3.15]) {
    k.rbox(0.11, 0.03, 0.27, CANE, x, 0.03, -1.3, {ry: 0.2, line: 0.5})
    k.limb([x - 0.04, 0.05, -1.3], [x + 0.04, 0.05, -1.3], 0.012, RUST, {outline: false, cast: false})
  }
}

/** A paper lantern: a lit body with bamboo hoops, dark caps and a tassel. */
const paperLantern = (k: Kit, x: number, y: number, z: number, top: number, s = 1) => {
  const lit = k.glow('#ffab52', 1.45)
  const flat = {outline: false, cast: false}
  const body = loft([[-0.19, 0.09, 0.09], [-0.13, 0.155, 0.155], [0, 0.19, 0.19], [0.13, 0.155, 0.155], [0.19, 0.09, 0.09]], {power: 2, seg: 24})
  k.add(body, lit, x, y, z, flat).scale.setScalar(s)
  k.ball(0.095 * s, k.glow('#fff0c8', 1.7), x, y - 0.02, z + 0.1 * s, flat)
  for (const [dy, r] of [[-0.13, 0.157], [-0.068, 0.18], [0, 0.191], [0.068, 0.18], [0.13, 0.157]]) k.add(new THREE.TorusGeometry(r * s, 0.0055, 5, 28), '#8a4a24', x, y + dy * s, z, {...flat, rx: PI / 2})
  for (const way of [-1, 1]) k.cyl(0.1 * s, 0.1 * s, 0.05 * s, DARK_TEAK, x, y + way * 0.2 * s, z, {cast: false, seg: 16, line: 0.7})
  k.cyl(0.008, 0.008, top - y - 0.2 * s, '#2a2420', x, (top + y + 0.2 * s) / 2, z, {...flat, seg: 5})
  k.cyl(0.012, 0.026, 0.17 * s, RUST, x, y - 0.31 * s, z, {cast: false, seg: 8, line: 0.5})
}

// --- Beyond the eaves ----------------------------------------------------------

/** A roof of tile courses sloping down towards +z, with its eave at the origin. */
const tiledSlope = (k: Kit, g: THREE.Object3D, wide: number, deep: number, high: number, o: Opt, narrow = 0) => {
  const angle = Math.atan2(high, deep)
  const long = Math.hypot(high, deep)
  const courses = Math.round(wide / 0.34)
  const slab = new THREE.BufferGeometry()
  const [w, n] = [wide / 2, wide / 2 - narrow]
  slab.setAttribute('position', new THREE.Float32BufferAttribute([-w, 0, 0, w, 0, 0, n, high, -deep, -n, high, -deep], 3))
  slab.setIndex([0, 1, 2, 0, 2, 3])
  slab.computeVertexNormals()
  k.add(slab, '#8a4636', 0, 0, 0, {...o, parent: g, outline: false})
  for (let i = 0; i <= courses; i++) {
    const x = (i / courses - 0.5) * wide
    // At a hip the outer courses stop short.
    const run = narrow ? Math.min(1, (w - Math.abs(x)) / narrow) : 1
    if (run < 0.08) continue
    const l = long * run
    k.add(new THREE.CylinderGeometry(0.085, 0.085, l, 7), i % 5 === 2 ? '#c06c4a' : '#b0563c', x, (Math.sin(angle) * l) / 2 + 0.03, (-Math.cos(angle) * l) / 2, {...o, parent: g, rx: angle - PI / 2, line: 0.6})
  }
  // The drip edge: each course ends in a small round tile.
  k.box(wide + 0.1, 0.1, 0.08, '#6c3a2c', 0, -0.07, -0.02, {...o, parent: g})
}

const pavilion = (k: Kit) => {
  // An open pavilion on stilts across the water, with someone's lamp lit inside.
  const g = new THREE.Group()
  g.position.set(9.4, 0, -14.5)
  g.rotation.y = -0.42
  k.root.add(g)
  const o = {cast: false, parent: g}
  k.box(4.6, 0.18, 3.4, '#8a6048', 0, 0, 0, o)
  for (const x of [-2, 0, 2]) for (const z of [-1.4, 1.4]) {
    k.cyl(0.09, 0.09, 2.2, '#6b4636', x, 1, z, {...o, seg: 8})
    k.cyl(0.08, 0.08, 0.7, '#4c4038', x, -0.35, z, {...o, seg: 8})
  }
  k.box(4.4, 0.9, 0.06, '#c9b48a', 0, 0.5, -1.4, o)
  k.box(4.4, 0.08, 0.08, '#6b4636', 0, 0.6, 1.45, o)
  for (let i = 0; i < 9; i++) k.box(0.05, 0.5, 0.05, '#6b4636', -2 + i * 0.5, 0.35, 1.45, {...o, outline: false})
  k.box(0.34, 0.46, 0.34, k.glow('#ffb45c', 1.9), 0.9, 1.55, 0.6, {...o, outline: false})
  k.box(0.42, 0.06, 0.42, '#4c3428', 0.9, 1.82, 0.6, o)
  // Four slopes: a wide front and back, and two hipped ends.
  for (let i = 0; i < 4; i++) {
    const s = new THREE.Group()
    const end = i % 2
    s.rotation.y = (i * PI) / 2
    s.position.set(end ? (i === 1 ? 2.9 : -2.9) : 0, 2.1, end ? 0 : i === 0 ? 2.3 : -2.3)
    g.add(s)
    tiledSlope(k, s, end ? 4.6 : 5.8, 2.3, 1.55, {cast: false}, 2.3)
  }
  k.box(1.4, 0.2, 0.2, '#6c3a2c', 0, 3.72, 0, o)
  for (const x of [-0.75, 0.75]) k.cone(0.13, 0.4, '#6c3a2c', x, 3.95, 0, {...o, seg: 6})
  // The pavilion standing on its head in the water, and its lamp drawn out into a stripe.
  const flat = {outline: false, cast: false, rx: -PI / 2}
  k.add(new THREE.PlaneGeometry(5.6, 3.6), '#6f7f72', 9, POND + 0.006, -11.2, flat)
  for (let i = 0; i < 6; i++) k.box(0.5 - i * 0.05, 0.004, 0.16, k.glow('#e8a45c', 0.95), 9.2 + (i % 2) * 0.12, POND + 0.012, -12.4 + i * 0.42, {outline: false, cast: false})
}

/** The rest of the house, to the right: a lower wing whose roof slopes down towards the terrace. */
const wing = (k: Kit) => {
  const g = new THREE.Group()
  g.position.set(8.3, 0, -2.4)
  g.rotation.y = -PI / 2
  k.root.add(g)
  const o = {cast: false, parent: g}
  // In here x runs along the wing and +z points at the terrace.
  k.box(9, 2.5, 0.2, '#d8c9a4', 0, 0.75, -1, o)
  k.box(9, 0.6, 0.3, '#7d877e', 0, -0.25, -0.96, o)
  for (let i = 0; i < 6; i++) k.box(0.16, 2.6, 0.16, '#6b4636', -4.4 + i * 1.76, 0.7, -0.84, o)
  k.box(9, 0.12, 0.14, '#6b4636', 0, 1.62, -0.84, o)
  for (const i of [0, 1, 2, 3, 4]) {
    const x = -3.52 + i * 1.76
    if (i === 2) {
      k.box(0.95, 1.65, 0.08, '#8a6048', x, 0.75, -0.86, o)
      for (const dx of [-0.24, 0.24]) k.box(0.36, 1.35, 0.05, '#5f3a28', x + dx, 0.75, -0.8, {...o, line: 0.6})
      continue
    }
    // Shuttered windows; two of them are lit.
    k.box(0.8, 0.8, 0.06, i % 3 === 1 ? k.glow('#ffb25e', 1.15) : '#4a5148', x, 0.85, -0.87, {...o, outline: false})
    for (let bar = 0; bar < 4; bar++) k.box(0.04, 0.8, 0.05, '#6b4636', x - 0.3 + bar * 0.2, 0.85, -0.82, {...o, outline: false})
    k.box(0.96, 0.08, 0.12, '#6b4636', x, 0.42, -0.82, o)
    k.box(0.96, 0.08, 0.12, '#6b4636', x, 1.29, -0.82, o)
    for (const s of [-1, 1]) k.box(0.34, 0.82, 0.05, GLAZE, x + s * 0.6, 0.85, -0.78, {...o, ry: s * -0.5, line: 0.7})
  }
  const slope = new THREE.Group()
  slope.position.set(0, 1.95, 0)
  g.add(slope)
  tiledSlope(k, slope, 9.6, 3.2, 1.85, {cast: false})
  k.box(9.8, 0.24, 0.26, '#6c3a2c', 0, 3.86, -3.2, o)
  // Clay pots waiting under the eave, on a stone path.
  k.box(10, 0.3, 1.5, '#8f9a90', 0, -0.42, -0.1, o)
  jar(k, 7.6, -0.27, -4.9, 0.9, GLAZE, {cast: false})
  jar(k, 7.75, -0.27, -0.9, 0.75, '#8a6048', {cast: false})
}

/** A spirit house on a post, with a candle in it, at the end of the stepping stones. */
const shrine = (k: Kit) => {
  const g = new THREE.Group()
  g.position.set(-8.6, POND, -2.3)
  g.rotation.y = 1.15
  k.root.add(g)
  const o = {cast: false, parent: g}
  k.cyl(0.85, 1.05, 0.34, '#87918a', 0, 0.12, 0, {...o, seg: 9})
  k.cyl(0.6, 0.7, 0.2, '#9aa49a', 0, 0.38, 0, {...o, seg: 9})
  k.cyl(0.12, 0.16, 1, TEAK, 0, 0.95, 0, {...o, seg: 10})
  k.box(1.1, 0.12, 0.95, TEAK, 0, 1.5, 0, o)
  k.box(0.7, 0.72, 0.5, '#d9b45a', 0, 1.92, -0.08, o)
  k.box(0.36, 0.5, 0.04, '#4a2a20', 0, 1.86, 0.18, {...o, line: 0.6})
  k.box(0.1, 0.16, 0.05, k.glow('#ffd08a', 2.4), 0, 1.74, 0.23, {...o, outline: false})
  for (const x of [-0.45, 0.45]) k.cyl(0.035, 0.035, 0.75, RUST, x, 1.92, 0.36, {...o, seg: 8, line: 0.7})
  for (const [y, s] of [[2.32, 1], [2.72, 0.62]]) {
    for (const way of [0, PI]) {
      const s2 = new THREE.Group()
      s2.position.set(0, y, (way ? -1 : 1) * 0.62 * s)
      s2.rotation.y = way
      g.add(s2)
      tiledSlope(k, s2, 1.5 * s, 0.62 * s, 0.48 * s, {cast: false})
    }
  }
  k.cone(0.07, 0.5, '#d9b45a', 0, 3.2, 0, {...o, seg: 8})
  // Offerings.
  for (let i = 0; i < 5; i++) k.ball(0.055, i % 2 ? '#f0a03c' : '#e8e0c8', -0.3 + i * 0.15, 1.6, 0.42, {...o, line: 0.5})
  // Stepping stones back to the terrace.
  for (let i = 0; i < 5; i++) k.cyl(0.36, 0.4, 0.16, i % 2 ? '#87918a' : '#9aa49a', -5.0 - i * 0.6 - 0.9, POND + 0.05, -0.6 - i * 0.28, {cast: false, seg: 8})
}

const paddies = (k: Kit) => {
  const flat = {outline: false, cast: false}
  // Grassy banks curve round the terrace and divide the flooded fields.
  const bank = (r: number, from: number, to: number, w: number, color: Col) => {
    const steps = 26
    const points: Vec[] = Array.from({length: steps + 1}, (_, i) => {
      const a = from + ((to - from) * i) / steps
      const bend = r + Math.sin(a * 5 + r) * 0.7
      return [Math.sin(a) * bend, POND + 0.02, -0.5 - Math.cos(a) * bend]
    })
    const band = tube(points, points.map(() => w), 6, 1)
    k.add(band.scale(1, 0.55, 1).translate(0, POND * 0.45, 0), color, 0, 0, 0, {cast: false})
  }
  bank(9.6, -1.75, 0.55, 0.26, '#6a9a58')
  bank(13.5, -1.75, 1.7, 0.3, '#6a9a58')
  bank(18.5, -1.75, 1.7, 0.36, '#5b8a56')
  bank(25, -1.75, 1.7, 0.5, '#5b8a56')
  for (const a of [-1.35, -0.75, -0.2, 0.32, 1.25]) {
    const at = (r: number): Vec => [Math.sin(a) * r, POND + 0.02, -0.5 - Math.cos(a) * r]
    k.limb(at(13.5), at(25), 0.22, '#6a9a58', {cast: false})
  }
  // Rice in rows, each tuft three blades.
  const blade = new THREE.ConeGeometry(0.035, 0.55, 3, 1, true)
  for (const [near, far, gap] of [[10.3, 12.9, 0.62], [14.2, 17.8, 0.85], [19.4, 23.5, 1.2]]) {
    for (let r = near; r <= far; r += gap) {
      for (let a = -1.6; a < 1.6; a += gap / r) {
        // Open water is left behind the dealer and before the pavilion.
        if (Math.abs(a - 0.02) < 0.16 || (a > 0.5 && a < 0.85 && r < 18)) continue
        const [x, z] = [Math.sin(a) * r + (k.rand() - 0.5) * 0.12, -0.5 - Math.cos(a) * r]
        for (let n = 0; n < 3; n++) k.add(blade, n === 1 ? '#a2c25e' : '#7fae58', x + (n - 1) * 0.09, POND + 0.22, z, {...flat, rz: (1 - n) * 0.35})
      }
    }
  }
  // Lotus on the near pond.
  const pad = new THREE.CircleGeometry(1, 14, 0.25, PI * 2 - 0.5).rotateX(-PI / 2)
  const bud = new THREE.SphereGeometry(1, 8, 6)
  for (let i = 0; i < 46; i++) {
    const a = (k.rand() - 0.5) * 3.3
    const r = 7.3 + k.rand() * 1.9
    const s = 0.2 + k.rand() * 0.26
    if (a > 0.55 && r > 8) continue
    const [x, z] = [Math.sin(a) * r, -0.5 - Math.cos(a) * r]
    k.add(pad, i % 3 ? '#5f9c68' : '#7fb06a', x, POND + 0.02 + (i % 3) * 0.006, z, {...flat, ry: k.rand() * 6}).scale.setScalar(s)
    if (i % 6 !== 0) continue
    k.cyl(0.014, 0.014, 0.5, '#7f9a5c', x, POND + 0.25, z, {...flat, seg: 5})
    for (let n = 0; n < 7; n++) {
      const petal = k.add(bud, n % 2 ? '#e8a0a8' : '#f4cfcc', x + Math.sin(n * 0.9) * 0.05, POND + 0.56, z + Math.cos(n * 0.9) * 0.05, {cast: false, line: 0.4})
      petal.scale.set(0.035, 0.1, 0.035)
      petal.rotation.set(Math.cos(n * 0.9) * 0.55, 0, -Math.sin(n * 0.9) * 0.55)
    }
  }
}

/** Hills as flat layers, each paler than the one before it, with wooded tops. */
const hills = (k: Kit) => {
  const layers: [r: number, base: number, swing: number, color: Col][] = [[34, 3.1, 1.5, '#8fa99b'], [44, 6.2, 2.4, '#a1b8aa'], [56, 10, 3.6, '#b0c4b6']]
  layers.forEach(([r, height, swing, color], layer) => {
    const steps = 220
    const positions: number[] = []
    const index: number[] = []
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps - 0.5) * PI * 1.5
      const wave = Math.sin(a * 3.1 + layer * 2.2) * 0.6 + Math.sin(a * 7.3 + layer) * 0.4
      const woods = Math.abs(Math.sin(a * (46 - layer * 9))) * (0.42 - layer * 0.08)
      const [x, z] = [Math.sin(a) * r, -Math.cos(a) * r]
      positions.push(x, POND - 1, z, x, height + wave * swing + woods, z)
      if (i < steps) index.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3)
    }
    const shape = new THREE.BufferGeometry()
    shape.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    shape.setIndex(index)
    const material = k.glow(color, 1, {fog: false})
    material.side = THREE.DoubleSide
    k.add(shape, material, 0, 0, 0)
  })
}

// --- The dealer's and the table's own things -------------------------------------

/** The robe's cloth: moss green with small rain clouds printed on it. It repeats. */
const batik = (): THREE.CanvasTexture => {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const c = canvas.getContext('2d')!
  c.fillStyle = MOSS
  c.fillRect(0, 0, 512, 512)
  const tones = ['#a3aa62', '#55632f', '#a3aa62']
  cloud(c, 135, 120, 78, tones)
  cloud(c, 385, 375, 78, tones, -1)
  c.strokeStyle = '#a3aa62'
  c.lineWidth = 9
  c.lineCap = 'round'
  c.beginPath()
  for (const [x, y] of [[85, 190], [135, 205], [185, 190], [335, 445], [385, 460], [435, 445]]) (c.moveTo(x + 4, y), c.lineTo(x - 4, y + 30))
  c.stroke()
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.anisotropy = 4
  return map
}

/** Lays a repeating picture over a shape flat towards the seat, so that the clouds keep their form on a sleeve. */
const printed = (geometry: THREE.BufferGeometry, size: number, shift = 0): THREE.BufferGeometry => {
  const {position} = geometry.attributes
  const uv = new Float32Array(position.count * 2)
  for (let i = 0; i < position.count; i++) {
    uv[i * 2] = position.getX(i) / size + shift
    uv[i * 2 + 1] = (position.getY(i) * 0.98 - position.getZ(i) * 0.17) / size
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  return geometry
}

/** The rain cape's form from the neck to the hem: height, half width and half depth. */
const CAPE: Vec[] = [[1.455, 0.118, 0.114], [1.425, 0.175, 0.14], [1.38, 0.262, 0.16], [1.325, 0.342, 0.176], [1.255, 0.398, 0.188], [1.18, 0.424, 0.196]]

/** A point on the cape: `a` turns from the front towards +x, `t` runs from the neck (0) to the hem (1). */
const onCape = (a: number, t: number, lift: number): Vec => {
  const at = Math.max(0, t) * (CAPE.length - 1)
  const i = Math.min(CAPE.length - 2, Math.floor(at))
  const [y, w, d] = CAPE[i].map((v, n) => v + (CAPE[i + 1][n] - v) * (at - i))
  const [s, c] = [Math.sin(a), Math.cos(a)]
  const x = Math.sign(s) * Math.abs(s) ** 0.8 * w
  // It hangs lower at the sides, over the arms.
  const sag = 0.05 * Math.min(1, Math.abs(x) / 0.38) ** 2 * Math.min(1, Math.max(0, (1.42 - y) / 0.16))
  return [x + s * lift, y - sag + lift * 0.4, Math.sign(c) * Math.abs(c) ** 0.8 * d + c * lift]
}

/** One tier of palm fibre: a thin sheet round the shoulders whose hem is cut into hanging points. `short` lifts the hem over the arms. */
const tier = (k: Kit, parent: THREE.Object3D, from: number, to: number, teeth: number, gap: number, lift: number, colors: Col[], short = 0) => {
  const rows = 7
  // Evenly spaced round the shoulders, by length and not by angle, so that the strands in front are no wider than the rest.
  const walk = [0]
  const angle = (i: number) => gap + (i / 400) * (PI * 2 - gap * 2)
  for (let i = 1; i <= 400; i++) {
    const [p, q] = [onCape(angle(i - 1), 0.6, 0), onCape(angle(i), 0.6, 0)]
    walk.push(walk[i - 1] + Math.hypot(q[0] - p[0], q[2] - p[2]))
  }
  const turns = Array.from({length: teeth * 2 + 1}, (_, c) => angle(Math.max(0, walk.findIndex(far => far >= (walk[400] * c) / (teeth * 2) - 1e-9))))
  const turn = (c: number) => turns[c]
  // At the sides the points are seen edge on, where long ones would run together into black.
  const hems = Array.from({length: teeth * 2 + 1}, (_, c) => to - short * Math.abs(Math.sin(turn(c))) ** 4 + (c % 2 ? (0.13 + ((c * 7) % 5) * 0.016) * (1 - 0.65 * Math.abs(Math.sin(turn(c))) ** 6) : 0))
  const at = (r: number, c: number, out: number): Vec => {
    const down = r / rows
    return onCape(turn(c), from + (hems[c] - from) * down, lift * (0.35 + 0.65 * down) + out)
  }
  const sheet = (parts: [from: number, to: number][], closed: boolean, out = 0) => {
    const positions: number[] = []
    const index: number[] = []
    // Each side has corners of its own, which keeps the edges sharp for the ink.
    const face = (n: number, m: number, p: (i: number, j: number) => Vec) => {
      const start = positions.length / 3
      for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) positions.push(...p(i, j))
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < m; j++) {
          const a = start + i * (m + 1) + j
          index.push(a, a + m + 1, a + 1, a + 1, a + m + 1, a + m + 2)
        }
      }
    }
    for (const [first, last] of parts) face(rows, last - first, (i, j) => at(i, first + j, out))
    if (closed) {
      const last = teeth * 2
      const back = -0.004
      face(rows, last, (i, j) => at(i, last - j, back))
      face(1, last, (i, j) => at(rows, j, i ? back : 0))
      if (gap) {
        face(rows, 1, (i, j) => at(i, 0, j ? 0 : back))
        face(rows, 1, (i, j) => at(i, last, j ? back : 0))
      }
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geometry.setIndex(index)
    geometry.computeVertexNormals()
    return geometry
  }
  k.add(sheet([[0, teeth * 2]], true), colors[0], 0, 0, 0, {parent, line: 0.3})
  // Some strands are darker or paler than the rest. They have no ink, or the cape would turn black.
  for (const tone of [1, 2]) {
    const some = Array.from({length: teeth}, (_, i) => i).filter(i => (i * 7 + tone * 2) % 5 < 1 + (tone % 2))
    k.add(sheet(some.map(i => [i * 2, i * 2 + 2]), false, 0.0022), colors[tone], 0, 0, 0, {parent, outline: false, cast: false})
  }
}

const dressDealer = (k: Kit) => {
  const {body, head, arms} = k.dealer!
  // The printed cloth lies just over the plain robe.
  const cloth = k.mat('#ffffff', {map: batik()})
  const over = {outline: false, cast: false}
  k.batch(() => {
    k.add(printed(loft(CHEST.map(([y, w, d, z = 0]) => [y, w + 0.0025, d + 0.0025, z]), {power: 2.5}), 0.3), cloth, 0, 0, 0, {...over, parent: body})
  }, body)
  k.batch(() => {
    const {path, radii} = sleeveOf(k.def.dealer)
    for (const side of [-1, 1]) k.add(printed(tube(path.map(([x, y, z]) => [x * side, y, z]), radii.map(r => r + 0.0025), 16, 6, true), 0.3, side * 0.18), cloth, 0, 0, 0, {...over, parent: arms})
  }, arms)

  // A rain cape of palm fibre: three tiers that hang one over the other, open below the breast.
  k.batch(() => {
    const straw: Col[] = ['#c3a05a', '#a5834a', '#d6b974']
    tier(k, body, 0.5, 0.9, 56, 0.27, 0.012, ['#ad8b4e', '#927340', '#c3a05a'], 0.12)
    tier(k, body, 0.24, 0.6, 52, 0.17, 0.02, straw)
    tier(k, body, 0, 0.29, 44, 0.2, 0.028, ['#d0b06a', '#b3914f', '#e0c684'])
    const o = {parent: body, line: 0.45}
    k.add(new THREE.TorusGeometry(0.115, 0.026, 8, 28), '#a5834a', 0, 1.452, 0.004, {...o, rx: PI / 2 + 0.12, line: 0.5}).scale.set(1.15, 1, 1)
  }, body)

  // A long white beard: locks that start along the cheeks and run together in a point below the chin.
  k.batch(() => {
    const o = {parent: head, cast: false}
    const face = faceOf()
    const out = (at: THREE.Vector3) => new THREE.Vector3(at.x, 0, at.z + 0.04).normalize()
    k.add(loft([[-0.29, 0.008, 0.008, 0.142], [-0.24, 0.034, 0.024, 0.122], [-0.18, 0.08, 0.05, 0.085], [-0.125, 0.112, 0.06, 0.06]], {power: 2.2}), '#a3a298', 0, 0, 0, {...o, line: 0.4})
    // What grows on the cheeks, in one piece: its upper edge curves from the temples to just under the lip.
    const cheek: [y: number, inner: number, outer: number][] = [[-0.175, -0.002, 0.075], [-0.15, -0.002, 0.103], [-0.134, 0.002, 0.117], [-0.126, 0.03, 0.123], [-0.108, 0.064, 0.133], [-0.08, 0.092, 0.143], [-0.045, 0.114, 0.15], [0.0, 0.132, 0.156], [0.05, 0.143, 0.158]]
    const near = (x: number, y: number) => face(x, Math.max(y, -0.12))
    for (const way of [-1, 1]) k.add(drape(near, cheek.map(([y, l, r]) => way > 0 ? [y, l, r] : [y, -r, -l]), 0.009, 0.012), '#c6c5ba', 0, 0, 0, {...o, line: 0.35})
    // The locks start as points inside it, so that only their ends stand apart.
    const locks: [points: [number, number][], widths: number[], lift: number][] = [
      [[[0.138, -0.03], [0.128, -0.09], [0.1, -0.155], [0.064, -0.212]], [0.003, 0.02, 0.026, 0.004], 0.012],
      [[[0.108, -0.085], [0.098, -0.135], [0.072, -0.195], [0.042, -0.252]], [0.003, 0.022, 0.026, 0.004], 0.022],
      [[[0.072, -0.125], [0.064, -0.165], [0.044, -0.225], [0.02, -0.28]], [0.003, 0.021, 0.024, 0.004], 0.032],
      [[[0.032, -0.142], [0.032, -0.185], [0.02, -0.245], [0.006, -0.3]], [0.003, 0.019, 0.02, 0.004], 0.041],
    ]
    const lock = (points: [number, number][], widths: number[], lift: number, c: Col) =>
      k.add(ribbon(points.map(([x, y], i) => [x, y, face(x, Math.max(y, -0.1)) + lift * [0.1, 0.85, 1, 1][i] + Math.max(0, -0.2 - y) * 0.14]), widths, out, {thick: 0.006, round: true}), c, 0, 0, 0, {...o, line: 0.42})
    locks.forEach(([points, widths, lift], i) => {
      for (const side of [-1, 1]) lock(points.map(([x, y]) => [x * side, y]), widths, lift, i % 2 ? '#dedccf' : '#c6c5ba')
    })
    lock([[0, -0.15], [0, -0.205], [0.004, -0.27], [0, -0.325]], [0.003, 0.017, 0.017, 0.004], 0.049, '#c6c5ba')
  }, head)
}

const dressTable = (k: Kit) => {
  const table = k.table!
  const o = {parent: table, line: 0.45, cast: false}
  k.batch(() => {
    // Cane lashings round the rail.
    const loops = (x: number, z: number, ry: number) => {
      for (let i = 0; i < 5; i++) {
        const loop = k.add(new THREE.TorusGeometry(1, 0.1, 5, 18), CANE, x + Math.cos(ry) * (i - 2) * 0.021, 0.786, z - Math.sin(ry) * (i - 2) * 0.021, {...o, line: 0.3})
        loop.rotation.y = ry + PI / 2
        loop.scale.set(0.068, 0.047, 0.1)
      }
    }
    for (const x of [-0.98, -0.42, 0.42, 0.98]) loops(x, 0.485, 0)
    for (const x of [-0.98, 0.98]) loops(x, -1.105, 0)
    for (const x of [-1.275, 1.275]) for (const z of [-0.75, 0.15]) loops(x, z, PI / 2)
    // A row of cane lozenges let into the apron.
    for (const x of [-0.9, -0.54, -0.18, 0.18, 0.54, 0.9]) {
      k.box(0.062, 0.062, 0.012, CANE, x, 0.7, 0.51, {...o, rz: PI / 4})
      k.box(0.03, 0.03, 0.016, INDIGO, x, 0.7, 0.511, {...o, rz: PI / 4, outline: false})
    }
    // Grain in the near rail, so that its long side is not one plain sheet of colour.
    const soft = (v: number) => Math.sign(v) * Math.abs(v) ** 0.8
    for (const [x, long, a] of [[-0.8, 0.26, 0.62], [-0.62, 0.2, 0.36], [-0.66, 0.12, 0.95], [-0.2, 0.36, 0.42], [0.06, 0.3, 0.7], [0.2, 0.2, 0.3], [0.63, 0.24, 0.52], [0.76, 0.26, 0.86], [0.82, 0.14, 0.28]] as const) {
      const at = (dx: number, da: number): Vec => [x + dx * long, 0.787 + soft(Math.sin(a + da)) * 0.044, 0.486 + soft(Math.cos(a + da)) * 0.065]
      k.add(tube([at(-0.5, 0), at(-0.1, 0.07), at(0.5, 0.02)], [0.0004, 0.0016, 0.0004], 6, 5), '#5f3a28', 0, 0, 0, {...o, outline: false})
    }
    // Tea in a celadon pot, on a cane coaster.
    k.foot(0.1, 0.75, 0.8, -0.02, {parent: table, line: 0.45})
    k.foot(0.0225, 0.62, 0.8, 0.12, {parent: table, line: 0.45})
    k.cyl(0.1, 0.1, 0.01, CANE, 0.75, 0.808, -0.02, {...o, seg: 20})
    k.add(loft([[0.815, 0.045, 0.045], [0.84, 0.072, 0.072], [0.875, 0.076, 0.076], [0.905, 0.045, 0.045], [0.912, 0.04, 0.04]], {power: 2, seg: 22}), GLAZE, 0.75, 0, -0.02, {...o, cast: true})
    k.cyl(0.038, 0.044, 0.012, '#7fbcae', 0.75, 0.916, -0.02, {...o, seg: 16})
    k.ball(0.012, RUST, 0.75, 0.931, -0.02, o)
    k.add(tube([[0.69, 0.855, 0.0], [0.655, 0.875, 0.012], [0.64, 0.905, 0.018]], [0.016, 0.011, 0.009], 8), GLAZE, 0, 0, 0, o)
    k.add(new THREE.TorusGeometry(0.055, 0.007, 6, 18, PI), CANE, 0.75, 0.91, -0.02, {...o, ry: -0.3})
    k.cyl(0.034, 0.022, 0.045, '#7fbcae', 0.62, 0.826, 0.12, {...o, cast: true, seg: 18})
    k.cyl(0.028, 0.028, 0.003, '#8a5a24', 0.62, 0.8495, 0.12, {...o, seg: 16, outline: false})
  }, table)
}

export const monsoonTerrace: SceneDef = {
  ...base,
  name: 'Monsoon Terrace',
  mood: 'Under a tiled roof while the rain comes down in sheets. Grey, lush, soothing.',
  sky: ['#8fa39d', '#c3d1c6', '#a9bcb0'],
  fog: ['#adc0b4', 0.03],
  hemi: ['#c2d6d0', '#8f6c52', 0.95],
  // The lantern over the table's left side. It is the only light that throws shadows: an overcast sky has none.
  key: {color: '#ffd9ae', power: 6, pos: [-1.35, 2.3, -0.1], spot: true, step: true, reach: 8},
  exposure: 1.05,
  bloom: [0.4, 0.5, 1],
  floor: 0.34,
  outline: ['#16262a', 0.011],
  table: {
    shape: 'rect',
    felt: '#376a70',
    rim: '#825437',
    leg: '#7a5138',
    line: '#f0d79a',
    trim: '#b98a4e',
    shoe: '#7a4630',
    tray: '#6a3e2a',
    chips: ['#c65a38', '#3b6f9a', '#5a9a68', '#ecdcb4', '#2c3a40'],
    words: ['RAIN OR', 'SHINE 3:2'],
    paint: c => {
      const tones = ['#2b5a63', '#4b828a', '#32636c', '#5f979b', '#3a7078']
      for (const s of [-1, 1]) {
        cloud(c, s * 890, 290, 270, tones, s)
        cloud(c, s * 1130, 20, 150, tones, -s)
        cloud(c, s * 480, 385, 120, tones, -s)
      }
      cloud(c, 0, -900, 330, tones)
      cloud(c, 1010, -760, 260, tones, -1)
    },
  },
  dealer: {
    head: 'human',
    hat: 'straw',
    skin: '#c08a5e',
    cloth: MOSS,
    accent: '#e6d3a4',
    hair: '#bdbcb2',
    eye: '#2a1c14',
    outfit: 'robe',
    expression: 'warm',
    facialHair: 'moustache',
    mouth: '#8a5040',
    shirt: '#f4ead2',
  },
  cardBack: INDIGO,
  cardArt: c => {
    const pale = c.fillStyle as string
    cloud(c, 0, -80, 135, [pale, INDIGO, pale, INDIGO, pale])
    cloud(c, 0, 215, 80, [pale, INDIGO, pale])
    c.lineWidth = 9
    c.lineCap = 'round'
    c.beginPath()
    for (const [x, y] of [[-100, 20], [-50, 55], [0, 15], [50, 55], [100, 20]]) (c.moveTo(x + 8, y), c.lineTo(x - 8, y + 60))
    c.stroke()
  },
  build: k => {
    // Light from the whole grey sky, strongest from above. It has no shadow of its own.
    const day = new THREE.DirectionalLight('#dcebe4', 1.2)
    day.position.set(-4.5, 7, 6)
    k.root.add(day)

    ground(k, '#9fb6aa', POND)
    k.batch(() => {
      hills(k)
      paddies(k)
      pavilion(k)
      wing(k)
      shrine(k)
      // Palms, low enough for their crowns to show under the eave.
      for (const [x, z, h, lean] of [[-8.8, -13, 3.3, 0.9], [-5, -17.5, 3.9, -0.6], [-13.5, -8.5, 3.4, 0.7], [5, -19, 4, 0.5], [17, -17, 4.2, -0.9], [-14, -2.5, 3.2, 0.8]] as const) palm(k, x, z, h, lean)
      const out = {cast: false}
      // Banks of earth and leaves close round the terrace, left clear in the middle.
      for (const [x, z, h] of [[-8.2, -7.2, 3], [-6.9, 0.8, 2.6], [7.3, -7.6, 2.8]] as const) {
        k.ball(1, '#6f8a58', x, POND, z, out).scale.set(1.3, 0.28, 1)
        bananaClump(k, x, POND + 0.1, z, h, out)
      }
      for (const [x, z, h] of [[-6.5, -4.6, 1.15], [-7, -0.9, 0.9], [-3.6, -7.3, 0.8], [3.4, -7.4, 0.85], [6.6, -4.4, 1.1], [6.7, -0.6, 1], [-6.7, -7, 1]] as const) {
        k.ball(1, '#6f8a58', x, POND, z, out).scale.set(0.6, 0.2, 0.5)
        elephantEars(k, x, POND, z, h, 9, out)
      }
      roof(k)
      deck(k)
      contactShade(k)
      belongings(k)
      paperLantern(k, -2.45, 2.0, -3.9, 2.8)
      paperLantern(k, 2.45, 2.0, -3.9, 2.8)
      paperLantern(k, -1.35, 2.35, -0.1, 4.2, 0.85)
      paperLantern(k, 3.7, 2.0, -0.4, 2.8)

      // A rain chain of small cups leads the water into a jar.
      for (let i = 0; i < 11; i++) k.cyl(0.055, 0.025, 0.09, '#b98a4e', 3.35, 2.4 - i * 0.17, -5.0, {cast: false, seg: 10, line: 0.6})
      jar(k, 3.35, -0.04, -5.0, 0.95, GLAZE, {cast: false})
    })
    // Each lantern lights a pool with a clear edge, which leaves the corners between them in shade.
    // The pools stop short of the dealer and the table.
    for (const x of [-2.45, 2.45]) k.point('#ffae5c', 2, x, 1.5, -3.2, 2.5, {step: true})
    k.point('#ffae5c', 2, 3.65, 1.6, -0.4, 2.2, {step: true})

    // Banana leaves reach in at both sides of the view and nod as the rain hits them.
    for (const [x, z, h, turn] of [[-5.7, -5.9, 2.7, 0], [5.6, -6.1, 2.5, 2]] as const) {
      const clump = new THREE.Group()
      clump.position.set(x, POND, z)
      k.root.add(clump)
      k.batch(() => bananaClump(k, 0, 0, 0, h, {parent: clump, cast: false}), clump)
      k.tick(time => {
        clump.rotation.z = Math.sin(time * 0.9 + turn) * 0.018
        clump.rotation.x = Math.sin(time * 2.3 + turn) * 0.01
      })
    }

    dressDealer(k)
    dressTable(k)

    // Rain: three rings, slower and finer with distance.
    rainRing(k, 420, 7.1, 10, 0.008, 9.5, 0.55)
    rainRing(k, 1000, 10, 16, 0.014, 9, 0.5)
    rainRing(k, 1600, 16, 27, 0.02, 8.4, 0.42)

    // Water running off the drip tiles in strings.
    const strings: Streak[] = []
    const height = 3.4
    const string = (x: number, z: number) => {
      const heavy = k.rand()
      for (let y = 0; y < height; y += 0.55 + k.rand() * 0.3 + (heavy < 0.3 ? 0.5 : 0)) strings.push({x: x + (k.rand() - 0.5) * 0.02, y: POND - 0.2 + y, z, long: 0.7 + k.rand() * 0.6, wide: 0.0055, even: true})
    }
    const landings: Vec[] = []
    for (let x = -EAVE.x + PITCH / 2; x <= EAVE.x; x += PITCH) {
      string(x, EAVE.far - 0.17)
      landings.push([x, -0.035, EAVE.far - 0.17])
    }
    for (const way of [-1, 1]) {
      for (let z = EAVE.far + PITCH / 2; z < 1.4; z += PITCH) {
        string(way * (EAVE.x + 0.17), z)
        landings.push([way * (EAVE.x + 0.17), -0.035, z])
      }
    }
    falling(k, strings, height, 5.2, 0, '#e3eee8', 0.55)

    // Where it lands: little crowns on the outer step, rings on the water.
    const crown: number[] = []
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * PI * 2
      const [s, c] = [Math.sin(a), Math.cos(a)]
      crown.push(s * 0.2 - c * 0.1, 0, c * 0.2 + s * 0.1, s * 0.2 + c * 0.1, 0, c * 0.2 - s * 0.1, s, 1, c)
    }
    const splash = new THREE.BufferGeometry()
    splash.setAttribute('position', new THREE.Float32BufferAttribute(crown, 3))
    popping(k, splash, landings, 0.55, 0.75, (t, i) => [0.03 + t * 0.06, 0.09 * Math.sin(Math.min(1, t * 1.3) * PI) + 0.004, 0.03 + t * 0.06 + (i % 3) * 0.004])
    const rings: Vec[] = Array.from({length: 150}, () => {
      const a = (k.rand() - 0.5) * 3.2
      const r = 7 + k.rand() * 10
      return [Math.sin(a) * r, POND + 0.03, -0.5 - Math.cos(a) * r]
    })
    popping(k, new THREE.RingGeometry(0.72, 1, 20).rotateX(-PI / 2), rings, 1.5, 0.32, (t, i) => {
      const s = 0.08 + t * (0.3 + (i % 5) * 0.05)
      return [s, 1, s]
    })

    // Steam from the tea, and mist lying on the fields.
    k.particles(9, '#fff6e4', 0.1, [0.63, 0.94, 0.1], [0.05, 0.2, 0.04], [0.004, 0.05, 0], {sway: 0.02, opacity: 0.3, sprite: 'puff'})
    k.particles(34, '#dbe8df', 5, [0, 0.3, -20], [46, 1.4, 10], [0.12, 0, 0], {opacity: 0.22, sprite: 'puff', fog: false})
  },
}
