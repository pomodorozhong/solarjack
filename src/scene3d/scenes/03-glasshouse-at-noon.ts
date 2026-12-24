import * as THREE from 'three'
import type {Col, Kit, SceneDef, Vec} from '../kit.ts'
import {chestOf, faceOf} from '../dealer.ts'
import {drape, loft, ribbon, tube, type Hem} from '../shapes.ts'
import {PI, base} from './props.ts'

// A botanical print come to life: white ironwork on blue, layered deep greens, terracotta, thin green ink.
const IRON = '#f3f5ec'
const GREENS = ['#2f8058', '#3f9f58', '#6cb948', '#a9d75c'] as const
const CLAY = '#c8643a'
const CLAY_DARK = '#94442a'
const BRICK = '#b56a4c'
const MORTAR = '#7d4330'
const STONE = '#d9cdb0'
const SOIL = '#4b3427'
const TEAK = '#a9713e'
const BRASS = '#d9a441'
const PINK = '#ee5f7d'
const WET = '#eefbdc'

// The house: a barrel vault on low brick walls.
const HALF = 4.4
const SPRING = 0.9
const END = -9
const BAY = 2.2
/** The first rib. Set so that rib shadows fall in front of the table and behind the dealer, never on the cards. */
const RIB = 2.78

/** How wide a leaf is along its length, from stem (0) to tip (1), as a share of its full width. */
type Outline = (t: number, i: number) => number
const oval: Outline = t => Math.sin(PI * Math.min(1, t * 0.92 + 0.06)) ** 0.7
const sword: Outline = t => Math.min(1, t * 6 + 0.25) * (1 - t) ** 0.6
// Wind and age split a banana leaf along its veins: a few narrow slits, each of its own depth.
const SLITS = [0.24, 0.41, 0.52, 0.7, 0.83]
const torn: Outline = (t, i) => Math.sin(PI * (t * 0.94 + 0.04)) ** 0.45 * (i % 3 === 2 && i < 15 ? [0.72, 0.5, 0.8, 0.58, 0.7][(i - 2) / 3] : 1)
/** Where the rows of a torn leaf lie: a slit takes three rows close together. */
const tornAt = (i: number) => (i === 0 ? 0 : i > 15 ? 1 : SLITS[Math.floor((i - 1) / 3)] + (((i - 1) % 3) - 1) * 0.016)
const feathered: Outline = (t, i) => (1 - t) ** 0.75 * Math.min(1, t * 5 + 0.3) * (i % 2 ? 1 : 0.4)

type Blade = {edge?: number; at?: (i: number) => number}

/** The line a leaf grows along: how far along it each row is, where, and which way it heads there. */
const spineOf = (long: number, up: number, bend: number, steps: number, at: (i: number) => number) => {
  let [y, z] = [0, 0]
  return Array.from({length: steps + 1}, (_, i) => {
    const t = at(i)
    const a = up - bend * t ** 1.2
    const row = {t, y, z, sin: Math.sin(a), cos: Math.cos(a)}
    const step = i < steps ? (at(i + 1) - t) * long : 0
    y += row.sin * step
    z += row.cos * step
    return row
  })
}

/**
 * A leaf growing from 0,0,0 along +z. It leaves at `up` above level and bends down by `bend` on the way.
 * It is folded along its rib, so its two halves catch the light differently and band cleanly.
 *
 * A broad leaf needs a real edge, `edge` thick. Ink is drawn slightly nearer than it is, so on a blade that
 * thins out to nothing it comes through and covers a wide strip along the margin.
 */
const leaf = (long: number, wide: number, up: number, bend: number, outline: Outline = oval, steps = 8, fold = 0.35, o: Blade = {}): THREE.BufferGeometry => {
  const {edge = 0, at = (i: number) => i / steps} = o
  const rows = spineOf(long, up, bend, steps, at).map(({t, y, z, sin, cos}, i): Vec[] => {
    // Never quite a point, so that every corner still knows which way it faces.
    const w = Math.max(0.002, outline(t, i) * wide)
    const lift = fold * w
    const thick = 0.003
    const low = lift - edge
    const under = Math.max(thick, edge - thick)
    return [[-w, y + cos * lift, z - sin * lift], [0, y + cos * thick, z - sin * thick], [w, y + cos * lift, z - sin * lift], [w, y + cos * low, z - sin * low], [0, y - cos * under, z + sin * under], [-w, y + cos * low, z - sin * low]]
  })
  const positions: number[] = []
  const index: number[] = []
  // Strips with corners of their own: two halves above, two below, and the edges if there are any.
  for (const [a, b] of edge ? [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0]] : [[0, 1], [1, 2], [3, 4], [4, 5]]) {
    const start = positions.length / 3
    for (const row of rows) positions.push(...row[a], ...row[b])
    for (let i = 0; i < steps; i++) {
      const n = start + i * 2
      index.push(n, n + 2, n + 1, n + 1, n + 2, n + 3)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return geometry
}

/** A wet gleam on the upper side of such a leaf: a slim streak halfway out to one `side`, from `from` to `to` along it. */
const gleam = (long: number, wide: number, up: number, bend: number, steps: number, fold: number, side: number, from: number, to: number, at = (i: number) => i / steps): THREE.BufferGeometry => {
  const rows = spineOf(long, up, bend, steps, at)
  const positions: number[] = []
  const index: number[] = []
  const count = 12
  for (let i = 0; i <= count; i++) {
    const t = from + ((to - from) * i) / count
    // The leaf is flat between its rows, so follow it there.
    const n = Math.min(steps - 1, Math.max(0, rows.findIndex(row => row.t > t) - 1))
    const [a, b] = [rows[n], rows[n + 1]]
    const mix = (t - a.t) / (b.t - a.t)
    const on = (key: 'y' | 'z' | 'sin' | 'cos') => a[key] + (b[key] - a[key]) * mix
    const half = 0.09 * Math.sin(PI * (0.04 + (0.92 * i) / count)) ** 0.7
    for (const across of [0.45 - half, 0.45 + half]) {
      const w = across * wide
      const lift = fold * w + 0.004
      positions.push(side * w, on('y') + on('cos') * lift, on('z') - on('sin') * lift)
    }
    const at0 = i * 2
    if (i < count) index.push(...(side > 0 ? [at0, at0 + 2, at0 + 1, at0 + 1, at0 + 2, at0 + 3] : [at0, at0 + 1, at0 + 2, at0 + 1, at0 + 3, at0 + 2]))
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return geometry
}

/** A group to build a tilted or moving thing in. */
const nest = (k: Kit, x: number, y: number, z: number, parent: THREE.Object3D = k.root) => {
  const g = new THREE.Group()
  g.position.set(x, y, z)
  g.rotation.order = 'YXZ'
  parent.add(g)
  return g
}

// Leaves and petals are thin enough for the sun to shine through, so even their shaded side keeps some light.
const lively = (k: Kit, c: Col, power = 0.16) => k.mat(c, {emissive: c, power})
const green = (k: Kit, i: number) => lively(k, GREENS[i % 4])

/** The narrow leaves at the far end are thinner than their ink would be, so they go without. */
const inked = (z: number) => z > -6

// --- Plants ----------------------------------------------------------------

const banana = (k: Kit, x: number, y: number, z: number, h: number, count = 8, turn = 0, size = 1, wet = false) => {
  k.add(tube([[0, 0, 0], [0.03, h * 0.5, 0], [0, h, 0]], [0.12, 0.095, 0.06], 10), '#8f9a4a', x, y, z)
  for (let i = 0; i < 3; i++) k.add(leaf(h * 0.5, 0.09, 1.45, 0.25, sword, 5), '#a9834a', x, y + 0.02, z, {ry: turn + i * 2.1, line: 0.6})
  for (let i = 0; i < count; i++) {
    const yaw = turn + i * 2.4
    const long = (1.25 + k.rand() * 0.5) * size
    const [up, bend] = [1.35 - i * 0.075, 1.2 + i * 0.12]
    k.add(leaf(long, 0.23 * size, up, bend, torn, 16, 0.3, {edge: 0.012, at: tornAt}), green(k, i % 3 === 0 ? 1 : i % 3 === 1 ? 2 : 0), x, y + h * 0.94, z, {ry: yaw, line: 0.5})
    if (wet) for (const [side, from, to] of [[1, 0.25, 0.5], [-1, 0.54, 0.66]]) k.add(gleam(long, 0.23 * size, up, bend, 16, 0.3, side, from, to, tornAt), WET, x, y + h * 0.94, z, {ry: yaw, outline: false, cast: false})
    // The pale rib down the middle.
    k.add(leaf(long * 0.95, 0.014, up, bend, sword, 12, -0.6), GREENS[3], x + Math.sin(yaw) * -0.004, y + h * 0.94 + 0.008, z + Math.cos(yaw) * -0.004, {ry: yaw, outline: false, cast: false})
  }
}

/** A palm with round, pleated fans on long stalks. */
const fanPalm = (k: Kit, x: number, y: number, z: number, h: number, count = 9, turn = 0, size = 1) => {
  k.cyl(0.075, 0.11, h, '#8a6644', x, y + h / 2, z, {seg: 10})
  for (let i = 0; i < h / 0.14; i++) k.cyl(0.1, 0.085, 0.05, '#6e4e33', x, y + 0.07 + i * 0.14, z, {seg: 10, line: 0.4, cast: false})
  for (let i = 0; i < count; i++) {
    const yaw = turn + i * 2.4
    const rise = 1.25 - (i / count) * 1.15
    const reach = (0.5 + (i % 3) * 0.12) * size
    const g = nest(k, x, y + h, z)
    g.rotation.set(-rise, yaw, 0)
    k.cyl(0.011, 0.016, reach, GREENS[2], 0, 0, reach / 2, {parent: g, rx: PI / 2, seg: 6, line: 0.4})
    for (let n = 0; n < 11; n++) {
      const a = (n / 10 - 0.5) * 4.1
      k.add(leaf((0.56 - Math.abs(a) * 0.07) * size, 0.052 * size, 0.1, 0.75, sword, 4, 0.55), green(k, i % 3), 0, 0, reach, {parent: g, ry: a, line: 0.5})
    }
  }
}

/** A palm with arching feathers. */
const featherPalm = (k: Kit, x: number, y: number, z: number, h: number, count = 7, turn = 0, size = 1) => {
  for (let s = 0; s < 3; s++) k.add(tube([[s * 0.09 - 0.09, 0, (s % 2) * 0.08], [s * 0.07 - 0.07, h * 0.6, 0], [s * 0.05 - 0.05, h, 0]], [0.045, 0.035, 0.025], 8), '#7f9a48', x, y, z, {line: 0.7})
  for (let i = 0; i < count; i++) {
    const long = (1.15 + k.rand() * 0.35) * size
    const g = nest(k, x, y + h * (0.92 + (i % 3) * 0.04), z)
    g.rotation.set(0, turn + i * 2.4, 0)
    const [up, bend] = [1.3 - i * 0.08, 1.5]
    let [ay, az] = [0, 0]
    const spine: Vec[] = [[0, 0, 0]]
    for (let n = 1; n <= 11; n++) {
      const a = up - bend * (n / 11) ** 1.2
      ay += (Math.sin(a) * long) / 11
      az += (Math.cos(a) * long) / 11
      spine.push([0, ay, az])
      if (n < 2) continue
      const span = Math.sin(PI * (0.12 + (n / 11) * 0.76)) * 0.42 * size
      for (const side of [-1, 1]) k.add(leaf(span, 0.027 * size, a * 0.35 + 0.1, 0.9, sword, 3, 0.3), green(k, i + 1), 0, ay, az, {parent: g, ry: side * 1.05, line: 0.45, outline: inked(z)})
    }
    k.add(tube(spine.filter((_, n) => n % 2 === 0 || n === 11), [0.014, 0.013, 0.012, 0.011, 0.009, 0.007, 0.005], 6, 2), GREENS[3], 0, 0, 0, {parent: g, line: 0.4})
  }
}

const fern = (k: Kit, x: number, y: number, z: number, s: number, count = 10, tone = 2) => {
  for (let i = 0; i < count; i++) {
    const [up, bend] = i % 2 ? [1.25, 1.7] : [0.85, 1.5]
    k.add(leaf(s * (0.8 + k.rand() * 0.4), s * 0.13, up, bend, feathered, 16, 0.2), green(k, tone + (i % 3 === 0 ? 1 : 0)), x, y, z, {ry: (i / count) * PI * 2 + k.rand() * 0.4, line: 0.55, outline: inked(z)})
  }
}

/** A heart-shaped leaf with deep cuts, lying in its own xy plane with the stem at 0,0. */
const cutLeaf = (s: number): THREE.BufferGeometry => {
  const shape = new THREE.Shape()
  const count = 30
  for (let i = 0; i <= count; i++) {
    const a = (i / count) * PI * 2
    const heart = 0.62 + 0.38 * Math.abs(Math.sin(a / 2)) ** 1.4
    const cut = i % 4 === 2 && i > 5 && i < 25 ? 0.52 : 1
    const [px, py] = [Math.sin(a) * heart * cut * 0.52 * s, (Math.cos(a) * -0.55 * heart * (cut * 0.5 + 0.5) - 0.0) * -s * -1]
    if (i === 0) shape.moveTo(0, 0.12 * s)
    else if (i < count) shape.lineTo(px, -py * -1)
  }
  shape.closePath()
  return new THREE.ExtrudeGeometry(shape, {depth: 0.006, bevelEnabled: false})
}

const monstera = (k: Kit, x: number, y: number, z: number, s: number, count = 8, face = 0) => {
  for (let i = 0; i < count; i++) {
    const a = face + (i / (count - 1) - 0.5) * 3
    const high = s * (0.55 + (i % 3) * 0.35)
    const out = s * (0.35 + (i % 2) * 0.3)
    const tip: Vec = [x + Math.sin(a) * out, y + high, z + Math.cos(a) * out]
    k.add(tube([[x, y, z], [x + Math.sin(a) * out * 0.4, y + high * 0.7, z + Math.cos(a) * out * 0.4], tip], [0.016, 0.013, 0.01], 6, 3), GREENS[2], 0, 0, 0, {line: 0.4})
    const g = nest(k, ...tip)
    g.rotation.set(-0.75 - (i % 3) * 0.2, a, (k.rand() - 0.5) * 0.6)
    k.add(cutLeaf(s * 0.72), green(k, i % 2), 0, 0, 0, {parent: g, line: 0.7})
    k.box(0.012, s * 0.5, 0.004, GREENS[3], 0, -s * 0.02, 0.0085, {parent: g, outline: false, cast: false})
  }
}

/** An open flower facing out along `ry`, tipped up by `up`. */
const flower = (k: Kit, x: number, y: number, z: number, s: number, c: Col, ry: number, up = 0.5, parent?: THREE.Object3D) => {
  const g = nest(k, x, y, z, parent)
  g.rotation.set(-up, ry, 0)
  for (let i = 0; i < 5; i++) {
    const petal = nest(k, 0, 0, 0, g)
    petal.rotation.set(0, 0, (i / 5) * PI * 2, 'ZXY')
    k.add(leaf(s, s * 0.42, 0.5, 0.9, oval, 4, 0.15, {edge: s < 0.06 ? 0.0035 : 0}), lively(k, c, 0.25), 0, 0, 0, {parent: petal, rx: -PI / 2 + 0.1, ry: 0, line: 0.35, cast: false})
  }
  k.add(new THREE.SphereGeometry(s * 0.26, 10, 8), '#ffc93d', 0, 0, s * 0.25, {parent: g, line: 0.3, cast: false})
}

/** Spiky rosettes with a bright heart. */
const bromeliad = (k: Kit, x: number, y: number, z: number, s: number, heart: Col) => {
  for (let i = 0; i < 13; i++) k.add(leaf(s * (i < 6 ? 0.62 : 0.95), s * 0.1, i < 6 ? 1.25 : 0.8, i < 6 ? 0.6 : 1.1, sword, 5), i < 6 ? lively(k, heart, 0.25) : green(k, 1 + (i % 2)), x, y, z, {ry: i * 2.4, line: 0.5})
}

const pot = (k: Kit, x: number, y: number, z: number, s: number, parent?: THREE.Object3D) => {
  const o = {parent, line: 0.6}
  k.cyl(0.1 * s, 0.075 * s, 0.15 * s, CLAY, x, y + 0.075 * s, z, {...o, seg: 18})
  k.cyl(0.115 * s, 0.112 * s, 0.045 * s, CLAY, x, y + 0.16 * s, z, {...o, seg: 18})
  k.cyl(0.098 * s, 0.098 * s, 0.01, SOIL, x, y + 0.182 * s, z, {parent, seg: 16, outline: false, cast: false})
}

const seedling = (k: Kit, x: number, y: number, z: number, s: number, parent?: THREE.Object3D, tone = 2) => {
  k.cyl(0.006 * s, 0.008 * s, 0.14 * s, GREENS[2], x, y + 0.07 * s, z, {parent, seg: 6, line: 0.3})
  for (let i = 0; i < 5; i++) k.add(leaf(0.15 * s, 0.042 * s, 0.9 - (i % 2) * 0.4, 1, oval, 8, 0.35, {edge: 0.004 * s}), green(k, tone + (i % 2)), x, y + (0.07 + i * 0.018) * s, z, {parent, ry: i * 2.4, line: 0.4})
}

// --- The house -------------------------------------------------------------

/** A point on the vault: `a` runs from 0 at the right-hand wall to PI at the left. */
const onVault = (a: number, r = HALF): [number, number] => [Math.cos(a) * r, SPRING + Math.sin(a) * r]

const house = (k: Kit) => {
  const long = RIB + 0.4 - END
  const midZ = (RIB + 0.4 + END) / 2
  for (let i = 0; RIB - i * BAY > END + 0.5; i++) {
    const z = RIB - i * BAY
    k.add(new THREE.TorusGeometry(HALF, 0.075, 8, 48, PI), IRON, 0, SPRING, z)
    // Each rib carries a broad flange on its far side. Behind the dealer it throws a clear band of shade across the sunlit path.
    k.add(new THREE.TorusGeometry(HALF + 0.05, 0.045, 6, 48, PI), IRON, 0, SPRING, z - 0.13, {line: 0.7, cast: i > 1}).scale.z = 4
    for (const side of [-1, 1]) {
      k.rbox(0.2, 0.16, 0.24, IRON, side * HALF, SPRING + 0.08, z, {line: 0.7})
      // A scrolled bracket on each foot of a rib.
      k.add(new THREE.TorusGeometry(0.13, 0.022, 8, 20, PI * 1.6), IRON, side * (HALF - 0.2), SPRING + 0.36, z, {rz: side > 0 ? 0.2 : PI + 1, line: 0.6, cast: false})
    }
    // Thin glazing bars between the ribs. They throw no shadow, which would scribble over the table.
    for (let n = 1; n < 4; n++) k.add(new THREE.TorusGeometry(HALF + 0.03, 0.017, 5, 40, PI), IRON, 0, SPRING, z - (n * BAY) / 4, {outline: false, cast: false})
  }
  for (const a of [0.26, 0.52, 0.8, 1.12, PI - 1.12, PI - 0.8, PI - 0.52, PI - 0.26]) {
    const [x, y] = onVault(a)
    const main = Math.abs(a - PI / 2) > 0.7 && Math.abs(a - PI / 2) < 0.8
    k.box(main ? 0.09 : 0.045, main ? 0.09 : 0.045, long, IRON, x, y, midZ, {rz: a, line: 0.6, cast: main})
  }
  // The ridge, with a pierced crest hanging under it.
  k.rbox(0.16, 0.12, long, IRON, 0, SPRING + HALF, midZ)
  for (let i = 0; i < 30; i++) k.add(new THREE.TorusGeometry(0.11, 0.014, 6, 14), IRON, 0, SPRING + HALF - 0.17, 2.4 - i * 0.38, {ry: PI / 2, line: 0.4, cast: false})

  // Low brick walls under the glass.
  for (const side of [-1, 1]) {
    // The sun only grazes them, so they catch no shadows: a grazing shadow has a ragged edge.
    const quiet = {cast: false, receive: false}
    k.box(0.24, 0.82, long, BRICK, side * HALF, 0.41, midZ, {...quiet, line: 0.7})
    k.rbox(0.34, 0.09, long, STONE, side * HALF, 0.86, midZ, {...quiet, line: 0.7})
    for (let row = 0; row < 5; row++) k.box(0.25, 0.012, long, MORTAR, side * HALF, 0.17 + row * 0.13, midZ, {...quiet, outline: false})
    for (let i = 0; i < 38; i++) for (let row = 0; row < 6; row++) k.box(0.25, 0.12, 0.012, MORTAR, side * HALF, 0.11 + row * 0.13, RIB - i * 0.32 - (row % 2) * 0.16, {...quiet, outline: false})
  }

  // Two roof lights stand open, propped on brass stays.
  for (const [a, z] of [[1.0, -2.72], [PI - 1.0, -4.9], [PI - 0.95, -0.55]] as const) {
    const [x, y] = onVault(a, HALF + 0.05)
    const g = nest(k, x, y, z)
    g.rotation.set(0, 0, a - PI / 2 + (a < PI / 2 ? 0.55 : -0.55))
    for (const s of [-1, 1]) {
      k.box(1.1, 0.05, 0.05, IRON, 0, 0, s * 0.48, {parent: g, line: 0.5, cast: false})
      k.box(0.05, 0.05, 1, IRON, s * 0.53, 0, 0, {parent: g, line: 0.5, cast: false})
    }
    k.box(0.03, 0.03, 0.96, IRON, 0, 0, 0, {parent: g, outline: false, cast: false})
  }

  // The far wall: a rising sun in ironwork, which stands behind the dealer's head like a halo.
  const z = END
  const bar = (x0: number, y0: number, x1: number, y1: number, w: number, line = 0.5) => {
    const length = Math.hypot(x1 - x0, y1 - y0)
    k.box(w, length, w, IRON, (x0 + x1) / 2, (y0 + y1) / 2, z, {rz: Math.atan2(x0 - x1, y1 - y0), line, cast: false})
  }
  const middle = 2.4
  k.add(new THREE.TorusGeometry(HALF, 0.11, 8, 60, PI), IRON, 0, SPRING, z)
  for (const [r, w] of [[0.82, 0.04], [1.62, 0.06]]) k.add(new THREE.TorusGeometry(r, w, 8, 48, PI), IRON, 0, middle, z, {line: 0.6, cast: false})
  for (let i = 0; i <= 12; i++) {
    const a = (i / 12) * PI
    const [dx, dy] = [Math.cos(a), Math.sin(a)]
    // Where a ray from the middle of the sun meets the vault.
    const b = dy * (middle - SPRING)
    const far = -b + Math.sqrt(b * b - (middle - SPRING) ** 2 + HALF * HALF)
    bar(dx * 0.82, middle + dy * 0.82, dx * far, middle + dy * far, i % 2 ? 0.035 : 0.06)
  }
  bar(-4.13, middle, 4.13, middle, 0.13, 0.7)
  for (let i = -4; i <= 4; i++) if (Math.abs(i) > 1) bar(i * 0.86, 0.8, i * 0.86, middle, 0.06)
  bar(-4.3, 1.6, 4.3, 1.6, 0.04)
  for (const side of [-1, 1]) {
    k.box(3.1, 0.82, 0.24, BRICK, side * 2.85, 0.41, z, {line: 0.7})
    k.rbox(3.1, 0.09, 0.34, STONE, side * 2.85, 0.86, z, {line: 0.7})
    // The same courses as the side walls, on the face towards the table.
    const course = {outline: false, cast: false}
    for (let row = 0; row < 5; row++) k.box(3.1, 0.012, 0.25, MORTAR, side * 2.85, 0.17 + row * 0.13, z, course)
    for (let i = 0; i < 9; i++) for (let row = 0; row < 6; row++) k.box(0.012, 0.12, 0.25, MORTAR, side * (1.5 + i * 0.32 + (row % 2) * 0.16), 0.11 + row * 0.13, z, course)
    // Double doors with a kicking panel.
    for (const x of [0.08, 0.64, 1.2]) bar(side * x, 0, side * x, middle, x > 1 ? 0.12 : 0.05)
    k.box(1.1, 0.7, 0.06, '#4f9a7a', side * 0.64, 0.36, z, {line: 0.6, cast: false})
    k.ball(0.04, BRASS, side * 0.16, 1.1, z + 0.06, {line: 0.4, cast: false})
  }

  // Reflections: slanting strips that follow the curve of the glass.
  const glint = new THREE.MeshBasicMaterial({color: '#ffffff', transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide})
  for (let i = 0; i < 26; i++) {
    const bay = i % 13
    const from = i < 13 ? 0.32 + (i % 3) * 0.2 : PI - 0.32 - (i % 3) * 0.2
    const way = i < 13 ? 1 : -1
    const start = 1.9 - bay * 0.78
    for (const [shift, wide] of [[0, 0.17], [0.25, 0.06]]) {
      const positions: number[] = []
      const index: number[] = []
      for (let n = 0; n <= 5; n++) {
        const [x, y] = onVault(from + way * n * 0.055, HALF + 0.02)
        const at = start + shift - n * 0.05
        positions.push(x, y, at, x, y, at + wide)
        if (n < 5) index.push(n * 2, n * 2 + 1, n * 2 + 2, n * 2 + 1, n * 2 + 3, n * 2 + 2)
      }
      const strip = new THREE.BufferGeometry()
      strip.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
      strip.setIndex(index)
      strip.computeVertexNormals()
      k.add(strip, glint, 0, 0, 0)
    }
  }
  // Condensation on the panes beside the player, some of it running.
  const wet = new THREE.MeshBasicMaterial({color: '#ffffff', transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false})
  for (let i = 0; i < 200; i++) {
    const side = i % 2 ? 1 : -1
    const a = 0.06 + k.rand() ** 1.5 * 0.5
    const [x, y] = onVault(side > 0 ? a : PI - a, HALF - 0.03)
    const drop = k.add(new THREE.CircleGeometry(0.005 + k.rand() * 0.007, 7), wet, x, y, 1.4 - k.rand() * 5.4, {ry: side * -PI / 2})
    if (i % 3) drop.scale.y = 8 + k.rand() * 22
  }
}

const floor = (k: Kit) => {
  k.box(HALF * 2, 0.04, 12.4, '#8f8468', 0, -0.022, -2.8, {outline: false, cast: false})
  const stones = ['#d6c8a6', '#cbbc98', '#dfd3b6']
  for (let row = 0; row < 20; row++) {
    for (let n = 0; n < 12; n++) {
      const x = -4.14 + n * 0.72 + (row % 2) * 0.36
      // Under the beds nobody sees them.
      if (Math.abs(x) > 2.62 && row > 9) continue
      k.box(0.7, 0.03, 0.58, stones[Math.floor(k.rand() * 3)], x, 0.001, 3.1 - row * 0.6, {outline: false, cast: false})
    }
  }
  // Fallen leaves and petals, and moss in the joints.
  for (let i = 0; i < 34; i++) {
    const [x, z] = [(k.rand() - 0.5) * 3.7, -0.2 - k.rand() * 7]
    const petal = i % 3 === 0
    k.add(leaf(petal ? 0.06 : 0.13, petal ? 0.024 : 0.036, 0.2, 0.4, oval, 4), petal ? PINK : i % 3 === 1 ? '#c79a3f' : GREENS[2], x, 0.02, z, {ry: k.rand() * 6, line: 0.35, cast: false})
    const joint = 2.8 - Math.round(k.rand() * 14) * 0.6
    const [mx, spread] = [(k.rand() - 0.5) * 3.6, 0.02 + k.rand() * 0.03]
    // A few small tufts of different sizes, straggling along the joint.
    for (let n = 0; n < 5; n++) {
      const s = 0.008 + ((n * 7 + i) % 5) * 0.0035
      k.add(new THREE.SphereGeometry(1, 7, 4), n % 2 ? '#8fae55' : '#6f9145', mx + (n - 2) * spread, 0.012, joint + ((n * 3 + i) % 4 - 1.5) * 0.005, {ry: n, outline: false, cast: false}).scale.set(s * 1.5, s * 0.7, s)
    }
  }
  // Iron gratings over the heating pipes, along both beds.
  for (const side of [-1, 1]) {
    k.box(0.3, 0.02, 12, '#1f3a30', side * 2.1, 0.012, -2.8, {outline: false, cast: false})
    for (const x of [-0.15, 0.15]) k.box(0.035, 0.03, 12, '#5d8a78', side * 2.1 + x, 0.02, -2.8, {outline: false, cast: false})
    for (let i = 0; i < 60; i++) k.box(0.27, 0.025, 0.045, '#5d8a78', side * 2.1, 0.02, 3 - i * 0.2, {ry: i % 2 ? 0.5 : -0.5, outline: false, cast: false})
  }
}

const planting = (k: Kit) => {
  const bed = (side: number, near: number, far: number) => {
    const [z, long] = [(near + far) / 2, near - far]
    const x = side * 3.36
    k.box(1.8, 0.4, long, BRICK, x, 0.2, z, {line: 0.8})
    for (const y of [0.13, 0.26]) k.box(1.812, 0.014, long + 0.01, MORTAR, x, y, z, {outline: false, cast: false})
    for (let i = 0; i < long / 0.32; i++) for (let row = 0; row < 3; row++) k.box(1.812, 0.12, 0.012, MORTAR, x, 0.066 + row * 0.13, near - 0.1 - i * 0.32 - (row % 2) * 0.16, {outline: false, cast: false})
    k.rbox(0.2, 0.08, long + 0.08, STONE, side * 2.5, 0.43, z, {line: 0.8})
    for (const end of [near, far]) k.rbox(1.8, 0.08, 0.2, STONE, x, 0.43, end + (end === near ? -0.06 : 0.06), {line: 0.8})
    k.box(1.6, 0.03, long - 0.2, SOIL, side * 3.42, 0.43, z, {outline: false, cast: false})
  }
  bed(-1, -1.95, -8.7)
  bed(1, -1.95, -8.7)
  const top = 0.44

  // Tall things stand back from the path so that the glass still shows between them.
  banana(k, -3.55, top, -3.05, 1.5, 9, 0.6, 1, true)
  featherPalm(k, -3.3, top, -4.9, 1.7, 8, 0.4, 1.15)
  banana(k, -3.4, top, -7.1, 1.9, 8, 1.4, 1.15)
  fanPalm(k, 3.5, top, -2.85, 0.72, 11, 0.2, 1.05)
  banana(k, 3.4, top, -5.2, 1.75, 9, 2, 1.1, true)
  featherPalm(k, 3.3, top, -7.2, 2, 8, 1, 1.2)
  monstera(k, -3, top, -3.85, 0.62, 8, 0.7)
  monstera(k, 3, top, -4.05, 0.6, 8, -0.7)
  monstera(k, 2.95, top, -6.3, 0.62, 7, -0.6)
  for (const [x, z, s, tone] of [[-2.85, -2.35, 0.55, 2], [-2.8, -5.8, 0.75, 2], [-2.9, -8, 0.7, 1], [2.85, -2.35, 0.5, 2], [2.8, -5.0, 0.65, 2], [2.85, -8, 0.8, 1], [-3.9, -3.7, 0.8, 1], [3.95, -4, 0.8, 1]]) fern(k, x, top, z, s, 11, tone)
  for (const [x, z, s, c] of [[-2.78, -3.15, 0.36, '#f2574a'], [2.76, -3.2, 0.38, PINK], [2.8, -3.6, 0.28, '#ffb52e'], [-2.75, -4.75, 0.36, '#ffb52e'], [-2.8, -6.7, 0.42, PINK], [2.78, -5.75, 0.38, '#f2574a'], [2.75, -7.2, 0.42, '#ffb52e']] as const) bromeliad(k, x, top, z, s, c)
  // A hibiscus on each side, with its flowers held among its leaves.
  for (const [x, z] of [[-3.05, -5.5], [2.95, -6.9], [3.2, -3.6], [-3.55, -3.4]]) {
    for (let i = 0; i < 16; i++) {
      const a = i * 2.4
      const [r, y] = [0.14 + (i % 4) * 0.07, top + 0.35 + (i / 16) * 0.75]
      k.add(leaf(0.26, 0.085, 0.5, 0.9, oval, 5), green(k, i % 3), x + Math.sin(a) * r, y, z + Math.cos(a) * r, {ry: a, line: 0.5})
      if (i % 5 === 1) flower(k, x + (k.rand() - 0.5) * 0.44 - Math.sign(x) * 0.12, y + 0.08, z + 0.3, 0.1 + k.rand() * 0.045, PINK, -Math.sign(x) * 0.5)
    }
    k.cyl(0.02, 0.035, 0.9, '#7a5a3c', x, top + 0.45, z, {seg: 7, line: 0.6})
  }

  // Creepers up the ribs.
  for (const [rib, side, reach] of [[1, -1, 0.85], [2, 1, 1.15], [2, -1, 0.7], [3, -1, 1.2], [3, 1, 0.8], [4, 1, 1.2], [4, -1, 0.9], [1, 1, 0.6]]) {
    const z = RIB - rib * BAY
    for (let i = 0; i < reach * 40; i++) {
      const a = 0.03 + (i / (reach * 40)) * reach
      const [x, y] = onVault(side > 0 ? a : PI - a, HALF - 0.09)
      k.add(leaf(0.17 + k.rand() * 0.1, 0.075, 0.3, 1.1, oval, 4), green(k, i), x, y, z, {ry: side * -PI / 2 + (k.rand() - 0.5) * 3, rz: (k.rand() - 0.5) * 0.8, line: 0.5, cast: i % 2 === 0})
      if (i % 11 === 6) flower(k, x - side * 0.1, y, z + 0.1, 0.085, '#fff3df', -side * 0.7, 0)
    }
  }
}

/** The lily tank on the player's left. */
const lilies = (k: Kit) => {
  const [x, z, w, d] = [-3.33, 0.15, 1.86, 3.9]
  for (const s of [-1, 1]) {
    k.box(0.2, 0.42, d, STONE, x + (s * (w - 0.2)) / 2, 0.21, z, {line: 0.8})
    k.box(w, 0.42, 0.2, STONE, x, 0.21, z + (s * (d - 0.2)) / 2, {line: 0.8})
    k.rbox(0.3, 0.08, d + 0.1, '#e6dcc4', x + (s * (w - 0.2)) / 2, 0.45, z, {line: 0.8})
    k.rbox(w + 0.1, 0.08, 0.3, '#e6dcc4', x, 0.45, z + (s * (d - 0.2)) / 2, {line: 0.8})
  }
  // Carved panels along the side that faces the table.
  for (let i = 0; i < 5; i++) k.rbox(0.03, 0.24, 0.62, '#c3b592', x + w / 2 + 0.005, 0.2, z - 1.52 + i * 0.76, {line: 0.5, cast: false})
  k.box(w - 0.3, 0.02, d - 0.3, '#2b8791', x, 0.36, z, {outline: false, cast: false})
  const pads: [number, number, number][] = [[-2.92, 0.95, 0.36], [-3.55, 0.45, 0.46], [-2.85, 0.05, 0.3], [-3.5, -0.55, 0.42], [-2.9, -0.75, 0.33], [-3.35, -1.32, 0.33], [-3.75, 1.4, 0.32]]
  pads.forEach(([px, pz, r], i) => {
    k.add(new THREE.TorusGeometry(r + 0.05, 0.007, 4, 30), '#a8e0da', px, 0.373, pz, {rx: PI / 2, outline: false, cast: false})
    k.cyl(r, r * 0.95, 0.07, i % 2 ? GREENS[2] : '#74b548', px, 0.4, pz, {seg: 28, line: 0.7})
    k.cyl(r * 0.92, r * 0.92, 0.01, i % 2 ? GREENS[3] : '#a9d765', px, 0.433, pz, {seg: 28, outline: false, cast: false})
    // Veins, and the red edge of a giant water lily.
    for (let n = 0; n < 9; n++) k.box(0.01, 0.004, r * 0.8, GREENS[2], px + Math.sin((n / 9) * PI * 2) * r * 0.45, 0.44, pz + Math.cos((n / 9) * PI * 2) * r * 0.45, {ry: (n / 9) * PI * 2, outline: false, cast: false})
    k.add(new THREE.TorusGeometry(r * 0.965, 0.014, 6, 30), '#b8505a', px, 0.435, pz, {rx: PI / 2, outline: false, cast: false})
  })
  for (const [px, pz, s] of [[-3.05, 0.45, 0.2], [-3.1, -0.38, 0.17], [-3.7, -1, 0.19], [-3.3, 1.45, 0.17]]) {
    k.cyl(0.012, 0.012, 0.14, GREENS[2], px, 0.42, pz, {seg: 6, line: 0.4})
    for (let ring = 0; ring < 3; ring++) for (let i = 0; i < 8; i++) k.add(leaf(s * (1 - ring * 0.12), s * 0.26, 0.45 + ring * 0.42, -0.35, oval, 4, 0.4), lively(k, ring === 1 ? '#ff9db2' : ring ? '#ffd3da' : PINK, 0.45), px, 0.48, pz, {ry: (i / 8) * PI * 2 + ring * 0.4, line: 0.4, cast: ring === 0})
    k.ball(s * 0.2, '#ffc93d', px, 0.53, pz, {line: 0.3, cast: false})
  }
  // Papyrus at the back.
  for (let i = 0; i < 13; i++) {
    const [px, pz] = [-4.02 + (i % 3) * 0.1, 1.5 - i * 0.24]
    const h = 1.15 + (i % 4) * 0.24
    // Each stem leans its own way.
    const [tx, tz] = [px + 0.05 + k.rand() * 0.34, pz + (k.rand() - 0.5) * 0.4]
    k.add(tube([[px, 0.36, pz], [px, 0.36 + h * 0.55, pz], [tx, 0.36 + h, tz]], [0.013, 0.01, 0.007], 6, 4), GREENS[2], 0, 0, 0, {line: 0.45})
    for (let n = 0; n < 14; n++) k.add(leaf(0.3, 0.011, 1.1 - (n % 3) * 0.4, 1, sword, 3), green(k, 1 + (n % 3)), tx, 0.36 + h, tz, {ry: n * 2.4, line: 0.4, cast: n % 2 === 0})
  }
}

/** The potting bench on the player's right. */
const bench = (k: Kit) => {
  const [x, z, top] = [3.12, 0.05, 0.86]
  for (let i = 0; i < 6; i++) k.rbox(0.15, 0.045, 3.3, i % 2 ? '#b98049' : '#ad7441', x - 0.4 + i * 0.16, top - 0.02, z, {line: 0.6})
  for (let i = 0; i < 4; i++) k.rbox(0.18, 0.035, 3.1, '#9a6538', x - 0.3 + i * 0.2, 0.28, z, {line: 0.5})
  k.rbox(0.05, 0.11, 3.24, IRON, x - 0.42, top - 0.1, z, {line: 0.6})
  for (const lz of [-1.5, 0, 1.5]) {
    for (const lx of [-0.42, 0.42]) k.rbox(0.07, top - 0.05, 0.07, IRON, x + lx, top / 2, z + lz, {line: 0.6})
    for (const s of lz ? [Math.sign(-lz)] : [-1, 1]) k.add(new THREE.TorusGeometry(0.2, 0.02, 6, 14, PI / 2), IRON, x - 0.42, top - 0.36, z + lz + s * 0.22, {ry: PI / 2, rz: s > 0 ? PI / 2 : 0, line: 0.5, cast: false}).rotation.set(0, PI / 2, s > 0 ? 0 : PI / 2)
  }
  // A back board with a rack of tools and a row of pots.
  for (let i = 0; i < 9; i++) if (i !== 4) {
    const pz = z + 1.4 - i * 0.36
    const s = 1 + (i % 3) * 0.25
    pot(k, x + 0.24, top, pz, s)
    if (i % 3 === 0) fern(k, x + 0.24, top + 0.18 * s, pz, 0.34, 9, 2)
    else if (i % 3 === 1) seedling(k, x + 0.24, top + 0.18 * s, pz, 1.9, undefined, 1)
    else bromeliad(k, x + 0.24, top + 0.18 * s, pz, 0.26, i % 2 ? '#ffb52e' : '#f2574a')
  }
  // A seed tray, stacked pots, a trowel and a ball of twine.
  k.rbox(0.34, 0.06, 0.52, '#7d5230', x - 0.24, top + 0.035, z - 0.62, {line: 0.6})
  k.box(0.3, 0.02, 0.48, SOIL, x - 0.24, top + 0.062, z - 0.62, {outline: false, cast: false})
  for (let i = 0; i < 12; i++) for (const s of [-1, 1]) k.add(leaf(0.05, 0.016, 0.7, 0.5, oval, 3), GREENS[3], x - 0.34 + (i % 3) * 0.1, top + 0.072, z - 0.8 + Math.floor(i / 3) * 0.12, {ry: s * PI / 2, line: 0.3, cast: false})
  for (let i = 0; i < 4; i++) k.cyl(0.095, 0.09, 0.04, i % 2 ? CLAY : '#b85932', x - 0.22, top + 0.02 + i * 0.045, z + 1.25, {seg: 18, line: 0.6})
  k.cyl(0.085, 0.07, 0.1, CLAY, x - 0.22, top + 0.22, z + 1.25, {seg: 18, line: 0.6})
  k.ball(0.07, '#d8b67a', x - 0.3, top + 0.07, z - 1.15, {line: 0.6})
  for (let i = 0; i < 3; i++) k.add(new THREE.TorusGeometry(0.071, 0.006, 5, 20), '#a8834a', x - 0.3, top + 0.07, z - 1.15, {ry: i * 1.1, rx: 0.4, outline: false, cast: false})
  k.limb([x - 0.2, top + 0.03, z + 0.96], [x - 0.32, top + 0.03, z + 0.82], 0.017, '#a8432f', {line: 0.5})
  k.add(leaf(0.18, 0.045, 0, 0, sword, 5), '#b9c4c0', x - 0.33, top + 0.03, z + 0.81, {ry: PI + 0.7, line: 0.5})
  // Big pots and a sack underneath.
  for (const [pz, s] of [[-1.15, 2.1], [-0.6, 1.7], [0.75, 2.2]]) pot(k, x, 0.3, z + pz, s * 0.9)
  k.add(loft([[0.3, 0.17, 0.2], [0.34, 0.2, 0.24], [0.5, 0.19, 0.22], [0.6, 0.12, 0.13], [0.645, 0.05, 0.055], [0.7, 0.09, 0.1]], {power: 2.8}), '#d6bf94', x, 0, z + 0.2, {line: 0.7})
  for (const y of [0.4, 0.45]) k.add(loft([[y, 0.203, 0.243], [y + 0.022, 0.203, 0.243]], {power: 2.8, steps: 1}), '#4f8f72', x, 0, z + 0.2, {outline: false, cast: false})
  k.add(new THREE.TorusGeometry(0.056, 0.012, 6, 18), CLAY_DARK, x, 0.648, z + 0.2, {rx: PI / 2, line: 0.4, cast: false})

  // The watering can in front of the bench.
  const can = nest(k, x - 0.24, top, z + 0.25)
  can.rotation.y = 2.5
  const o = {parent: can, line: 0.7}
  k.cyl(0.115, 0.13, 0.22, '#3f8f8a', 0, 0.115, 0, {...o, seg: 22})
  for (const y of [0.03, 0.2]) k.cyl(0.133 - y * 0.06, 0.135 - y * 0.06, 0.02, BRASS, 0, y, 0, {...o, seg: 22, line: 0.4, cast: false})
  k.add(tube([[0, 0.06, 0.11], [0, 0.17, 0.24], [0, 0.29, 0.34]], [0.03, 0.02, 0.016], 10), '#3f8f8a', 0, 0, 0, o)
  k.cyl(0.055, 0.02, 0.05, BRASS, 0, 0.31, 0.36, {...o, rx: 0.8, seg: 16})
  k.add(new THREE.TorusGeometry(0.11, 0.013, 8, 24, PI * 1.1), BRASS, 0, 0.2, -0.05, {...o, ry: PI / 2, rz: 0.3, line: 0.4})

  // A narrow border behind the bench, up against the glass.
  k.box(0.62, 0.4, 3.9, BRICK, 3.98, 0.2, 0.1, {line: 0.8})
  k.box(0.6, 0.02, 3.88, SOIL, 3.98, 0.41, 0.1, {outline: false, cast: false})
  fanPalm(k, 3.95, 0.4, 0.75, 1, 8, 1, 0.85)
  for (const [pz, s] of [[1.6, 0.75], [-0.35, 0.8], [-1.2, 0.8]]) fern(k, 3.95, 0.7, pz, s, 11, 1)
  banana(k, 4, 0.4, -1.3, 1.2, 7, 4.2, 0.8)
}

/** The park outside: lawn, clipped hedges, and trees that pale with distance. */
const park = (k: Kit) => {
  const far = {outline: false, cast: false}
  k.add(new THREE.CircleGeometry(66, 48), '#8cc864', 0, -0.05, -4, {rx: -PI / 2, ...far})
  // Mown stripes.
  for (let i = 0; i < 14; i++) k.add(new THREE.PlaneGeometry(1.6, 70), '#a0d572', (i < 7 ? -1 : 1) * (6.4 + (i % 7) * 3.2), -0.04, -10, {rx: -PI / 2, ...far})
  k.box(2.4, 0.02, 40, '#e2d8ba', 0, -0.03, -29, far)
  for (const side of [-1, 1]) {
    k.rbox(1, 0.95, 26, '#4c9a55', side * 9.4, 0.47, -6, {cast: false, line: 0.8})
    k.rbox(8, 0.95, 1, '#4c9a55', side * 6.2, 0.47, -16, {cast: false, line: 0.8})
    for (let i = 0; i < 5; i++) {
      k.ball(0.85, '#5cab5c', side * 9.4, 1.35, 3 - i * 4.6, {cast: false, line: 0.8})
      const h = 5 + (i % 3) * 1.2
      // Cypresses, then round trees behind them.
      k.add(loft([[0.2, 0.3, 0.3], [h * 0.25, 0.75, 0.75], [h * 0.6, 0.6, 0.6], [h, 0.04, 0.04]], {power: 2, seg: 14}), '#3f8a66', side * (13 + (i % 2) * 1.5), 0, 1.5 - i * 5.2, {cast: false})
    }
  }
  for (let i = 0; i < 34; i++) {
    const a = (i / 33 - 0.5) * 3.5
    const r = 27 + (i % 3) * 5
    const s = 2.4 + k.rand() * 1.8
    k.add(new THREE.SphereGeometry(s, 16, 10), i % 3 === 0 ? '#6fb784' : i % 3 === 1 ? '#80c48a' : '#92cf9b', Math.sin(a) * r, s * 0.55, -4 - Math.cos(a) * r, far)
  }
  // Flat white clouds with a blue-grey underside.
  const [white, shade] = [k.glow('#ffffff', 1, {fog: false}), k.glow('#c9e4f2', 1, {fog: false})]
  for (const [a, y, s] of [[-0.95, 15, 1.2], [-0.42, 11.5, 0.8], [0.46, 13.5, 1], [0.98, 11, 1.3], [-1.5, 12, 1.3], [1.55, 17, 1.1], [0.12, 25, 1.4], [-0.6, 27, 1.1]]) {
    for (const [dx, dy, r] of [[-3.4, 0, 1.2], [-1.6, 0.8, 1.9], [0.6, 1.3, 2.3], [2.6, 0.5, 1.6], [4.1, -0.1, 1]]) {
      const [cx, cz] = [Math.sin(a) * 55 + Math.cos(a) * dx * s, -Math.cos(a) * 55 + Math.sin(a) * dx * s]
      k.add(new THREE.SphereGeometry(r * s, 16, 10), white, cx, y + dy * s, cz, far).scale.y = 0.72
      k.add(new THREE.SphereGeometry(r * s, 16, 10), shade, cx * 1.02, y + dy * s - 0.45 * s, cz * 1.02, far).scale.y = 0.72
    }
  }
}

const basket = (k: Kit, x: number, y: number, z: number, i: number) => {
  // It hangs from the vault, and swings about that point.
  const roof = SPRING + Math.sqrt(HALF * HALF - x * x)
  const g = nest(k, x, roof, z)
  const drop = y - roof
  k.batch(() => {
    const o = {parent: g}
    for (let n = 0; n < 3; n++) {
      const a = (n / 3) * PI * 2
      k.limb([0, drop + 0.55, 0], [Math.sin(a) * 0.24, drop, Math.cos(a) * 0.24], 0.004, '#6d7f70', {...o, outline: false, cast: false})
    }
    k.limb([0, 0, 0], [0, drop + 0.55, 0], 0.006, '#6d7f70', {...o, outline: false, cast: false})
    k.add(new THREE.SphereGeometry(0.25, 20, 8, 0, PI * 2, PI / 2, PI / 2), CLAY, 0, drop, 0, o)
    k.cyl(0.265, 0.26, 0.045, CLAY_DARK, 0, drop, 0, {...o, seg: 24, line: 0.6})
    for (let n = 0; n < 16; n++) {
      const a = n * 2.4
      const hang = n % 2 === 0
      k.add(leaf(hang ? 0.62 + (n % 3) * 0.12 : 0.36, hang ? 0.06 : 0.075, hang ? 0.5 : 1.2, hang ? 2.3 : 1.3, hang ? feathered : oval, hang ? 13 : 6), green(k, n % 4), Math.sin(a) * 0.12, drop + 0.02, Math.cos(a) * 0.12, {...o, ry: a, line: 0.5})
    }
    for (let n = 0; n < 6; n++) flower(k, Math.sin(n * 1.05) * 0.27, drop + 0.1 + (n % 2) * 0.1, Math.cos(n * 1.05) * 0.27, 0.085, n % 2 ? '#fff3df' : PINK, n * 1.05, 0.3, g)
  }, g)
  k.tick(time => g.rotation.set(Math.sin(time * 0.7 + i) * 0.02, 0, Math.sin(time * 0.9 + i * 2) * 0.03))
}

/** A butterfly. Its wings beat about its body; `fly` moves it. */
const butterfly = (k: Kit, s: number, c: Col, parent: THREE.Object3D, beat: (time: number) => number) => {
  const g = nest(k, 0, 0, 0, parent)
  const shape = (inset: number) => {
    const wing = new THREE.Shape()
    wing.moveTo(0, 0.1)
    wing.bezierCurveTo(0.3, 0.75, 1.05 - inset, 0.95 - inset, 1 - inset, 0.5)
    wing.bezierCurveTo(0.95 - inset, 0.15, 0.6, 0.05, 0.5, 0.02)
    wing.bezierCurveTo(0.95 - inset, -0.15, 0.7 - inset, -0.8 + inset, 0.35, -0.65 + inset)
    wing.bezierCurveTo(0.15, -0.5, 0.05, -0.2, 0, -0.05)
    return wing
  }
  const both = {outline: false, cast: false, rx: PI / 2}
  for (const side of [-1, 1]) {
    const wing = nest(k, 0, 0, 0, g)
    k.batch(() => {
      k.add(new THREE.ExtrudeGeometry(shape(0), {depth: 0.02, bevelEnabled: false}), '#20303a', 0, 0, 0, {...both, parent: wing}).scale.set(side * s, s, s)
      k.add(new THREE.ExtrudeGeometry(shape(0.16), {depth: 0.08, bevelEnabled: false}), c, 0, 0.03 * s, 0, {...both, parent: wing}).scale.set(side * s, s, s)
    }, wing)
    k.tick(time => (wing.rotation.z = side * beat(time)))
  }
  k.add(new THREE.CapsuleGeometry(0.07 * s, 0.75 * s, 3, 8), '#20303a', 0, 0, 0, {...both, parent: g})
  return g
}

// --- The table and the dealer ----------------------------------------------

/** Dark hair, combed back from a parting under the wreath and wound into a knot on top. */
const pinnedHair = (k: Kit, head: THREE.Object3D) => {
  const [dark, light] = [k.def.dealer.hair, '#6b4640']
  const face = faceOf()
  const o = {parent: head, cast: false}
  const out = (at: THREE.Vector3) => at.clone().setY(at.y * 0.5).normalize()
  for (const side of [-1, 1]) {
    // Two waves over the brow and back above the ear, with one lighter strand riding on them.
    const wave = (points: [number, number][], widths: number[], c: Col, lift: number, line: number) =>
      k.add(ribbon(points.map(([x, y]): Vec => [side * x, y, face(x, y) + lift]), widths, out, {thick: 0.007, round: true}), c, 0, 0, 0, {...o, line, outline: line > 0})
    wave([[0.012 - side * 0.03, 0.125], [0.06, 0.112], [0.11, 0.082], [0.148, 0.04]], [0.014, 0.022, 0.024, 0.008], dark, 0.012, 0.45)
    wave([[0.05, 0.106], [0.095, 0.083], [0.128, 0.054]], [0.002, 0.0045, 0.002], light, 0.0195, 0)
    // A loose lock in front of each ear, tapering to a wisp.
    k.add(tube([[side * 0.147, 0.06, 0.066], [side * 0.156, 0.005, 0.074], [side * 0.149, -0.045, 0.084], [side * 0.134, -0.082, 0.092]], [0.013, 0.0135, 0.0095, 0.0025], 10, 5), dark, 0, 0, 0, {...o, line: 0.4})
  }
  // The knot: a round bun with strands wrapped over it, held by a pencil.
  const bun = nest(k, -0.012, 0.236, -0.03, head)
  bun.rotation.z = 0.12
  const b = {parent: bun, cast: false}
  k.ball(1, dark, 0, 0, 0, {parent: bun, line: 0.7}).scale.set(0.074, 0.062, 0.07)
  for (const [turn, c, wide] of [[-0.62, light, 0.0028], [-0.1, light, 0.0042], [0.5, light, 0.0028]] as const) {
    // Each strand runs over the ball from low on one side to high on the other.
    const strand = [-0.9, -0.45, 0, 0.45, 0.9].map((a): Vec => {
      const up = turn + a * 0.35
      return [Math.sin(a) * Math.cos(up) * 0.0755, Math.sin(up) * 0.0635, Math.cos(a) * Math.cos(up) * 0.0715]
    })
    k.add(tube(strand, [0.0006, wide * 0.8, wide, wide * 0.8, 0.0006], 6, 3), c, 0, 0, 0, {...b, outline: false})
  }
  k.limb([-0.112, 0.052, 0.02], [0.1, -0.02, 0], 0.0062, '#f0b33a', {...b, line: 0.4})
  k.limb([-0.123, 0.0558, 0.021], [-0.115, 0.053, 0.0203], 0.0066, PINK, {...b, line: 0.4})
}

const gardener = (k: Kit) => {
  const {body, head} = k.dealer!
  k.batch(() => {
    const front = chestOf(k.def.dealer)
    const o = {parent: body, cast: false, line: 0.5}
    const lay = (hems: Hem[], c: Col, lift: number, thick = 0.012) => k.add(drape(front, hems, lift, thick), c, 0, 0, 0, o)
    const canvas = '#e3c283'
    // A canvas apron with leather straps, brass buckles and a full pocket.
    lay([[0.76, -0.185, 0.185], [1.0, -0.17, 0.17], [1.08, -0.135, 0.135], [1.235, -0.112, 0.112]], canvas, 0.032)
    lay([[1.212, -0.112, 0.112], [1.24, -0.112, 0.112]], '#c79d57', 0.036)
    for (const s of [-1, 1]) {
      const strap = (inner: number, outer: number): [number, number] => (s > 0 ? [inner, outer] : [-outer, -inner])
      lay([[1.215, ...strap(0.056, 0.1)], [1.3, ...strap(0.05, 0.11)], [1.395, ...strap(0.055, 0.1)]], '#8a4f2c', 0.038)
      k.rbox(0.056, 0.036, 0.012, BRASS, s * 0.078, 1.222, front(0.078, 1.222) + 0.045, {...o, line: 0.35})
    }
    // Secateurs and a sprig sticking out of the pocket, short enough to stay clear of the scarf.
    const z = front(0, 1.1) + 0.038
    for (const s of [-1, 1]) k.add(tube([[-0.05 + s * 0.004, 1.085, z], [-0.05 + s * 0.02, 1.115, z + 0.002], [-0.05 + s * 0.021, 1.145, z + 0.004], [-0.05 + s * 0.014, 1.168, z + 0.004]], [0.007, 0.0085, 0.008, 0.007], 8, 3), '#d8432f', 0, 0, 0, {...o, line: 0.35})
    for (const [i, tone] of [[-1, 1], [1, 1], [0, 2]]) k.add(leaf(0.088 - Math.abs(i) * 0.012, 0.0165, 1.45, 0.2, oval, 6, 0.3, {edge: 0.003}), green(k, tone), 0.022 + i * 0.012, 1.08, z - Math.abs(i) * 0.005, {...o, rz: -i * 0.42, line: 0.35})
    lay([[0.97, -0.1, 0.1], [1.105, -0.1, 0.1]], '#d3ad68', 0.05, 0.016)
    lay([[1.088, -0.1, 0.1], [1.11, -0.1, 0.1]], '#a9813f', 0.053, 0.016)
    // A seed packet in the breast pocket: a coloured picture, a pale label, and the pocket's edge across its foot.
    lay([[1.165, 0.17, 0.212], [1.232, 0.174, 0.214]], '#f4ecd2', 0.016, 0.005)
    lay([[1.2, 0.1755, 0.21], [1.226, 0.177, 0.2105]], '#f0b33a', 0.022, 0.003)
    lay([[1.15, 0.162, 0.216], [1.176, 0.163, 0.217]], '#234a6b', 0.023, 0.004)
  }, body)
  k.batch(() => {
    pinnedHair(k, head)
    // Round brass spectacles.
    const o = {parent: head, cast: false, line: 0.25}
    for (const s of [-1, 1]) {
      k.add(new THREE.TorusGeometry(0.044, 0.0048, 8, 28), BRASS, s * 0.062, 0.002, 0.172, {...o, ry: s * 0.25})
      k.limb([s * 0.104, 0.008, 0.16], [s * 0.166, 0.004, 0.01], 0.004, BRASS, o)
    }
    k.add(tube([[-0.02, 0.01, 0.182], [0, 0.018, 0.188], [0.02, 0.01, 0.182]], [0.004, 0.004, 0.004], 6, 3), BRASS, 0, 0, 0, o)
    // Two blossoms tucked into the wreath.
    flower(k, -0.125, 0.125, 0.135, 0.05, PINK, -0.6, 0.2, head)
    flower(k, -0.07, 0.137, 0.17, 0.036, '#fff3df', -0.3, 0.2, head)
  }, head)
  // A butterfly has settled on the wreath.
  const guest = butterfly(k, 0.075, '#2f8fe0', head, time => 0.85 + Math.sin(time * 1.6) * 0.45)
  guest.position.set(0.1, 0.2, 0.11)
  guest.rotation.set(0.75, 0.5, 0)
}

const dressTable = (k: Kit) => {
  const table = k.table!
  k.batch(() => {
    const o = {parent: table}
    // Cast-iron scrolls between the legs and the frame.
    for (const z of [-0.95, 0.33]) for (const s of [-1, 1]) {
      // A quarter bow with a ring held in its corner.
      const bow = Array.from({length: 6}, (_, i): Vec => [s * (0.74 + Math.sin((i / 5) * PI / 2) * 0.33), 0.27 + Math.cos((i / 5) * PI / 2) * 0.34, z])
      k.add(tube(bow, bow.map(() => 0.015), 8, 3), IRON, 0, 0, 0, {...o, line: 0.5, cast: false})
      k.add(new THREE.TorusGeometry(0.06, 0.012, 8, 24), IRON, s * 0.985, 0.525, z, {...o, line: 0.5, cast: false})
    }
    // A slatted shelf across the stretchers. The frame hides whatever stands on it, so it stays clear.
    for (let i = 0; i < 7; i++) k.rbox(2.26, 0.024, 0.115, i % 2 ? '#d39a5c' : '#b5793f', 0, 0.25, 0.2 - i * 0.165, {...o, line: 0.5})
    // Grain in the teak along the player's side.
    for (let i = 0; i < 34; i++) {
      // The rail is rounded, so find its height at this distance from the edge.
      const across = -0.5 + k.rand() * 1.4
      const high = 0.786 + (1 - Math.abs(across) ** 2.5) ** 0.4 * 0.044
      k.box(0.1 + k.rand() * 0.34, 0.003, 0.003, '#94602f', (k.rand() - 0.5) * 2, high, 0.485 + across * 0.065, {...o, outline: false, cast: false})
    }
    // On the top: a seedling in its pot, a brass mister, plant labels and a fallen petal or two.
    const top = 0.803
    for (const [r, x, z] of [[0.054, 1.0, 0.02], [0.05, 0.86, 0.19], [0.12, -1.06, -0.24]]) k.foot(r, x, 0.8, z, {parent: table, line: 0.5})
    pot(k, 1.0, top, 0.02, 0.72, table)
    seedling(k, 1.0, top + 0.13, 0.02, 1.15, table, 2)
    // It has just been sprayed.
    for (const i of [1, 2, 3, 4]) k.add(gleam(0.15 * 1.15, 0.042 * 1.15, 0.9 - (i % 2) * 0.4, 1, 8, 0.35, i % 2 ? -1 : 1, 0.3, 0.62), WET, 1.0, top + 0.13 + (0.07 + i * 0.018) * 1.15, 0.02, {...o, ry: i * 2.4, outline: false, cast: false})
    k.cyl(0.044, 0.05, 0.1, BRASS, 0.86, top + 0.05, 0.19, {...o, seg: 20, line: 0.5})
    k.cyl(0.02, 0.044, 0.03, BRASS, 0.86, top + 0.115, 0.19, {...o, seg: 20, line: 0.5})
    k.cyl(0.016, 0.016, 0.045, '#a8762a', 0.86, top + 0.15, 0.19, {...o, seg: 14, line: 0.4})
    k.limb([0.86, top + 0.165, 0.19], [0.81, top + 0.172, 0.21], 0.009, BRASS, {...o, line: 0.4})
    k.limb([0.88, top + 0.16, 0.18], [0.905, top + 0.11, 0.165], 0.006, BRASS, {...o, line: 0.35})
    for (const [x, z, a] of [[0.7, 0.03, 0.5], [0.69, 0.075, 0.2]]) k.rbox(0.13, 0.004, 0.026, '#f4ecd2', x, top + 0.004, z, {...o, ry: a, line: 0.35, cast: false})
    for (const [x, z, a] of [[-0.98, 0.16, 1], [-0.92, 0.25, 2.8], [0.6, 0.29, 4]]) k.add(leaf(0.05, 0.02, 0.25, 0.5, oval, 4), PINK, x, top + 0.003, z, {...o, ry: a, line: 0.3, cast: false})
    // A bell jar's base and the orchid inside it.
    k.cyl(0.115, 0.12, 0.024, TEAK, -1.06, top + 0.012, -0.24, {...o, seg: 26, line: 0.5})
    k.ball(0.05, '#5b7d3a', -1.06, top + 0.03, -0.24, {...o, line: 0.4}).scale.y = 0.5
    k.add(tube([[-1.06, top + 0.04, -0.24], [-1.075, top + 0.13, -0.24], [-1.045, top + 0.2, -0.22]], [0.005, 0.004, 0.003], 6), GREENS[2], 0, 0, 0, {...o, line: 0.3})
    for (let i = 0; i < 4; i++) k.add(leaf(0.09, 0.02, 0.9, 1.2, oval, 4), green(k, 1 + (i % 2)), -1.06, top + 0.045, -0.24, {...o, ry: i * 1.6 + 0.4, line: 0.35})
    flower(k, -1.045, top + 0.195, -0.21, 0.034, '#fff3df', 0.5, 0.1, table)
    flower(k, -1.075, top + 0.145, -0.225, 0.03, PINK, 0.3, 0.1, table)
    k.cyl(0.009, 0.013, 0.014, BRASS, -1.06, top + 0.275, -0.24, {...o, seg: 14, line: 0.35})
    k.ball(0.0135, BRASS, -1.06, top + 0.291, -0.24, {...o, line: 0.4})
  }, table)
  // The jar itself: clear glass, so it is drawn by its lines. The seat never moves, so its outline can be a wire that faces the seat.
  const at: Vec = [-1.06, 0.803, -0.24]
  const profile = new THREE.CatmullRomCurve3([[0.1, 0.028], [0.1, 0.1], [0.099, 0.165], [0.086, 0.215], [0.054, 0.252], [0.006, 0.268]].map(([r, y]) => new THREE.Vector3(r, y, 0))).getPoints(20)
  k.add(new THREE.LatheGeometry(profile.map(({x, y}) => new THREE.Vector2(x, y)), 32), k.mat('#dff6f4', {opacity: 0.1}), ...at, {parent: table, cast: false})
  k.batch(() => {
    const glass = nest(k, ...at, table)
    glass.rotation.y = 0.5
    const o = {parent: glass, outline: false, cast: false, receive: false}
    const ink = k.glow(k.def.outline[0], 1)
    const wire = (points: Vec[], r: number, c: Col | THREE.Material) => k.add(tube(points, points.map((_, i) => (i && i < points.length - 1 ? r : r * 0.4)), 6, 2), c, 0, 0, 0, o)
    for (const s of [-1, 1]) wire(profile.filter((_, i) => i % 2 === 0).map(({x, y}): Vec => [s * x, y, 0]), 0.0022, ink)
    const white = k.glow('#f6fffb', 1)
    k.add(new THREE.TorusGeometry(0.1, 0.0035, 6, 40), white, 0, 0.028, 0, {...o, rx: PI / 2})
    // One long gleam down the lit side and a short one across from it.
    const on = (turn: number, from: number, to: number) => profile.slice(from, to).map(({x, y}): Vec => [Math.sin(turn) * x * 1.01, y, Math.cos(turn) * x * 1.01])
    wire(on(-0.95, 4, 16), 0.0036, white)
    wire(on(1.05, 9, 14), 0.0026, white)
  }, table)
}

/** A pressed fern, printed on the felt or on a card. */
const frond = (c: CanvasRenderingContext2D, x: number, y: number, turn: number, long: number) => {
  c.save()
  c.translate(x, y)
  c.rotate(turn)
  c.lineWidth = long * 0.014
  c.beginPath()
  c.moveTo(0, 0)
  c.quadraticCurveTo(long * 0.12, -long * 0.5, 0, -long)
  c.stroke()
  for (let i = 1; i < 15; i++) {
    const t = i / 15
    const reach = long * 0.3 * Math.sin(PI * (0.14 + t * 0.84)) ** 0.8
    for (const side of [-1, 1]) {
      c.save()
      c.translate(2 * t * (1 - t) * long * 0.12, -long * t)
      c.rotate(side * 1.05)
      c.beginPath()
      c.moveTo(0, 0)
      c.quadraticCurveTo(long * 0.035, -reach * 0.5, 0, -reach)
      c.quadraticCurveTo(-long * 0.035, -reach * 0.5, 0, 0)
      c.fill()
      c.restore()
    }
  }
  c.restore()
}

export const glasshouseAtNoon: SceneDef = {
  ...base,
  name: 'Glasshouse at Noon',
  mood: 'Bright, humid and green. Clean daylight through white ribs.',
  sky: ['#1f7fd0', '#7cc6ee', '#b9e2d8'],
  fog: ['#c4e6e4', 0.013],
  hemi: ['#dff1ff', '#8fb878', 0.62],
  key: {color: '#fff6dc', power: 2.8, pos: [3, 9, 4], area: 9},
  exposure: 1.22,
  bloom: [0.2, 0.4, 1.1],
  floor: 0.28,
  outline: ['#173a2c', 0.009],
  table: {
    shape: 'rect',
    felt: '#2c7a58',
    rim: TEAK,
    leg: IRON,
    trim: '#7fb39a',
    line: '#f1ecce',
    studs: BRASS,
    shoe: '#7a4526',
    tray: '#8a5a30',
    chips: ['#d9542f', '#2f7fc4', '#f0b33a', '#ee7f96', '#1f4a3a'],
    chipMark: '#fbf4de',
    paint: c => {
      // Pressed ferns, a shade off the felt, growing in from the corners and clear of the cards.
      c.strokeStyle = c.fillStyle = '#3c9168'
      for (const side of [-1, 1]) {
        frond(c, side * 1190, 420, side * -0.95, 620)
        frond(c, side * 1200, 150, side * -0.5, 520)
        frond(c, side * 980, 440, side * -1.35, 520)
        frond(c, side * 1190, -980, side * -2.2, 560)
      }
    },
  },
  dealer: {
    head: 'human',
    hat: 'leaf',
    // The scene pins it up itself: a shared bun leaves no room for the wreath.
    hairStyle: 'short',
    fringe: false,
    expression: 'warm',
    outfit: 'vest',
    neck: 'scarf',
    skin: '#d99e76',
    cloth: '#2f5f86',
    shirt: '#f4ead0',
    accent: '#d0552f',
    tie: '#86b84a',
    metal: BRASS,
    hair: '#3a2526',
    eye: '#2d6b45',
  },
  cardBack: '#1f6e52',
  cardArt: c => {
    for (const [turn, long] of [[0, 330], [-0.62, 270], [0.62, 270], [-1.2, 190], [1.2, 190]]) frond(c, 0, 170, turn, long)
    c.lineWidth = 8
    c.beginPath()
    c.arc(0, 170, 26, 0, PI * 2)
    c.fill()
  },
  build: k => {
    k.batch(() => {
      park(k)
      house(k)
      floor(k)
      planting(k)
      lilies(k)
      bench(k)
    })
    gardener(k)
    dressTable(k)
    basket(k, -1.75, 2.95, -3.5, 0)
    basket(k, 1.9, 3.1, -3.0, 1)
    basket(k, 1.55, 3.3, -6.2, 2)
    basket(k, -1.6, 3.35, -6.6, 3)

    // Sunlight in the damp air: flat beams that lean the way the shadows fall.
    k.batch(() => {
      const air = new THREE.MeshBasicMaterial({color: '#fff6d0', transparent: true, opacity: 0.055, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide})
      for (const [x, z, w] of [[-1.2, -4.6, 0.7], [-2.2, -5.1, 0.35], [2.9, -4.9, 0.6], [4.1, -5.4, 0.4]]) {
        const beam = k.add(new THREE.PlaneGeometry(w, 7), air, x, 2.4, z)
        beam.rotation.z = -0.32
      }
    })
    // Mist over the beds and the tank, drips from the glass, and pollen in the light.
    for (const side of [-1, 1]) k.particles(14, '#f4fffa', 1.7, [side * 3, 0.85, -6], [1.6, 0.6, 4.4], [0, 0.03, 0.05], {sway: 0.12, opacity: 0.08, sprite: 'puff'})
    k.particles(12, '#f0fdff', 0.22, [0, 2.8, -4.6], [6.4, 5, 5], [0, -4.5, 0], {sprite: 'streak', opacity: 0.75})
    k.particles(40, '#fff2b0', 0.022, [0, 1.9, -2.6], [6, 2.2, 5], [0.04, 0.02, 0.02], {sway: 0.15, opacity: 0.8})
    // A ring spreading on the water now and then.
    const ripple = k.add(new THREE.TorusGeometry(0.2, 0.006, 4, 32), '#d5f4ee', -3.15, 0.374, 0.78, {rx: PI / 2, outline: false, cast: false})
    k.tick(time => ripple.scale.setScalar(0.3 + (time % 3.4) * 0.4))

    const flights: [Vec, Vec, number, Col, number][] = [
      [[-1.75, 1.75, -2.5], [0.45, 0.22, 0.6], 0.6, '#2f8fe0', 0.12],
      [[1.7, 1.95, -2.7], [0.4, 0.28, 0.7], 0.5, '#ffb52e', 0.1],
      [[2.35, 1.35, -0.4], [0.3, 0.2, 0.7], 0.45, '#f2734a', 0.09],
      [[-2.6, 1.15, -0.1], [0.45, 0.2, 0.8], 0.55, '#ffb52e', 0.1],
    ]
    flights.forEach(([at, reach, speed, c, size], i) => {
      const g = butterfly(k, size, c, k.root, time => 0.35 + Math.sin(time * 13 + i) * 0.75)
      const path = (t: number, axis: number) => at[axis] + Math.sin(t * speed * [1, 1.7, 0.8][axis] + i * 2 + axis) * reach[axis]
      k.tick(time => {
        g.position.set(path(time, 0), path(time, 1) + Math.sin(time * 13 + i) * 0.012, path(time, 2))
        g.rotation.set(0.35, Math.atan2(path(time + 0.1, 0) - path(time, 0), path(time + 0.1, 2) - path(time, 2)) + PI, 0)
      })
    })
  },
}
