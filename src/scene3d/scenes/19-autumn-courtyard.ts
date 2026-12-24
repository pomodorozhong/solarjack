import * as THREE from 'three'
import type {Col, Kit, Opt, SceneDef, Vec} from '../kit.ts'
import {chestOf} from '../dealer.ts'
import {celShade} from '../shading.ts'
import {contrast, loft, tube} from '../shapes.ts'
import {PI, base, ground} from './props.ts'

/** The sun stands to the right behind the dealer. Its disc hangs lower than the light, which would otherwise never clear the wall. */
const SUN = {turn: 0.58, light: 0.42, disc: 0.148}
/** The garden lies a step below the stone terrace the table stands on. */
const LOW = -0.06
/** Inner faces of the garden walls. */
const WALL = {side: 8.4, back: -8, front: 5, high: 2.1}
/** The round doorway in the back wall. */
const GATE = {x: -3.25, y: 1.36, r: 1.3}
const POND = {x: 4.7, z: -3, r: 2}

const RED: Col = '#cf3a2a'
const EMBER: Col = '#e8662c'
const GOLD: Col = '#efab3a'
const WINE: Col = '#9c2440'
const FALLEN: Col[] = [RED, EMBER, GOLD, WINE, '#cc8a42']

// --- Maple leaves ------------------------------------------------------------

const corner = ([a, r]: number[]): [number, number] => [Math.cos((a * PI) / 180) * r, Math.sin((a * PI) / 180) * r]

/** The outline of a Japanese maple's leaf with its tip up: seven slim lobes, longest in the middle, on a stem. */
const LOBES = [
  [-94, 0.7], [-86, 0.7], [-68, 0.16], [-42, 0.52], [-20, 0.42], [2, 0.86], [23, 0.52], [45, 1.02], [67, 0.56],
  [90, 1.18], [113, 0.56], [135, 1.02], [157, 0.52], [178, 0.86], [200, 0.42], [222, 0.52], [248, 0.16],
].map(corner)
/** A plain pointed leaf for bushes. */
const OVAL = [[-90, 0.5], [0, 0.42], [90, 0.8], [180, 0.42]].map(corner)

/** A leaf as flat triangles: a thin closed shape, so that ink can run round it. Its tip points to -z. */
const cut = (outline: [number, number][]): Vec[] =>
  outline.flatMap(([x, y], i) => {
    const [nx, ny] = outline[(i + 1) % outline.length]
    // The tips curl down a little.
    const a: Vec = [x, -0.13 * (x * x + y * y), -y]
    const b: Vec = [nx, -0.13 * (nx * nx + ny * ny), -ny]
    return [[0, 0.06, 0], a, b, [0, -0.05, 0], b, a] as Vec[]
  })
const LEAF = cut(LOBES)
const SPRIG = cut(OVAL)

/** The outline of a leaf moved outwards by the same amount all the way round. The limit keeps sharp tips from growing spikes. */
const widen = (outline: [number, number][], by: number) =>
  outline.map(([x, y], i): [number, number] => {
    const [ax, ay] = outline[(i + outline.length - 1) % outline.length]
    const [bx, by2] = outline[(i + 1) % outline.length]
    const before = new THREE.Vector2(y - ay, ax - x).normalize()
    const after = new THREE.Vector2(by2 - y, x - bx).normalize()
    const push = before.clone().add(after).normalize()
    push.multiplyScalar(by / Math.max(0.45, push.dot(before)))
    return [x + push.x, y + push.y]
  })

/**
 * The ink of a leaf: a flat dark leaf just behind it, `by` wider all round. It shows to whoever
 * sees the leaf's upper side, or its underside with `under`. The usual shell needs a solid
 * with some thickness. On a leaf as thin as paper it slides off to one side and comes out as black thorns.
 */
const backing = (outline: [number, number][], by: number, under = false): Vec[] => {
  const rim = widen(outline, by).map(([x, y]): Vec => [x, (under ? 0.025 : -0.025) - 0.13 * (x * x + y * y), -y])
  const fan = rim.flatMap((a, i) => [[0, under ? 0.08 : -0.07, 0], a, rim[(i + 1) % rim.length]] as Vec[])
  return under ? fan.reverse() : fan
}

const triangles = (points: number[]) => {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  geometry.computeVertexNormals()
  return geometry
}

const leafShape = (size: number) => triangles(LEAF.flat().map(v => v * size))

/** Flat ink, in the colour of every other line. */
const inkOf = (k: Kit) => k.glow(k.def.outline[0], 1)

/**
 * One maple leaf with an even line round it, `line` metres wide. Turn the mesh it returns as you like.
 * The ink is seen from the leaf's upper side, or from its underside with `under`.
 */
const inkedLeaf = (k: Kit, size: number, c: Col | THREE.Material, at: Vec, line: number, o: Opt = {}, under = false) => {
  const leaf = k.add(leafShape(size), c, ...at, {cast: false, ...o, outline: false})
  k.add(triangles(backing(LOBES, line / size, under).flat().map(v => v * size)), inkOf(k), 0, 0, 0, {parent: leaf, outline: false, cast: false})
  return leaf
}

/** The same leaf on a canvas, with a stem. */
const drawLeaf = (c: CanvasRenderingContext2D, x: number, y: number, size: number, turn: number) => {
  c.save()
  c.translate(x, y)
  c.rotate(turn)
  c.beginPath()
  for (const [px, py] of LOBES) c.lineTo(px * size, -py * size)
  c.closePath()
  c.fill()
  c.restore()
}

/** Leaves let some of the low sun through, so they are never quite dark. */
const leafy = (k: Kit, c: Col, power = 0.2) => k.mat(c, {emissive: c, power})

/**
 * A flattened tier of foliage. Each leaf takes its light from where it sits on the tier, not from the way
 * it hangs, so every leaf is one flat tone and the bands meet along leaf edges.
 */
const tier = (k: Kit, c: Col, at: Vec, r: Vec, count: number, size: number, o: {cast?: boolean; line?: number} = {}) => {
  const points: number[] = []
  const lit: number[] = []
  const dark: number[] = []
  const line = (o.line ?? 0.012) / size
  // From below, or at the far edge of a tier, the player sees the undersides.
  const behind = [...backing(LOBES, line), ...backing(LOBES, line, true)]
  const spread = new THREE.Vector3(...r)
  const core = new THREE.IcosahedronGeometry(1, 1).attributes.position
  const v = new THREE.Vector3()
  for (let i = 0; i < core.count; i++) {
    v.fromBufferAttribute(core, i)
    points.push(...v.clone().multiply(spread).multiplyScalar(0.78).toArray())
    lit.push(...v.toArray())
  }
  // Only the solid middle throws a shadow. Leaf by leaf it would come out as ragged specks of light.
  const middle = triangles(points.splice(0))
  middle.setAttribute('normal', new THREE.Float32BufferAttribute(lit.splice(0), 3))
  k.add(middle, leafy(k, c), ...at, {outline: false, receive: false, cast: o.cast})
  const basis = new THREE.Matrix4()
  for (let i = 0; i < count; i++) {
    const y = 1 - ((i + 0.5) / count) * 1.75
    const a = i * 2.39996 + k.rand() * 0.6
    const out = new THREE.Vector3(Math.cos(a) * Math.sqrt(1 - y * y), y, Math.sin(a) * Math.sqrt(1 - y * y))
    const tip = out.clone().multiplyScalar(0.75).add(new THREE.Vector3((k.rand() - 0.5) * 0.9, -0.55 - k.rand() * 0.3, (k.rand() - 0.5) * 0.9)).normalize()
    const face = out.clone().addScaledVector(tip, -out.dot(tip)).normalize()
    basis.makeBasis(new THREE.Vector3().crossVectors(tip, face), face, tip.clone().negate())
    basis.setPosition(out.clone().multiply(spread).multiplyScalar(0.92))
    const s = size * (0.75 + k.rand() * 0.5)
    const light = out.clone().add(v.set(k.rand() - 0.5, k.rand() - 0.5, k.rand() - 0.5).multiplyScalar(0.5)).normalize()
    for (const p of behind) dark.push(...v.set(...p).multiplyScalar(s).applyMatrix4(basis).toArray())
    for (const p of LEAF) {
      points.push(...v.set(...p).multiplyScalar(s).applyMatrix4(basis).toArray())
      lit.push(...light.toArray())
    }
  }
  const geometry = triangles(points)
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(lit, 3))
  k.add(geometry, leafy(k, c), ...at, {outline: false, receive: false, cast: false})
  k.add(triangles(dark), inkOf(k), ...at, {outline: false, cast: false})
}

/**
 * A clipped bush: a dark heart under leaves of two lighter greens, with one line round the whole of it.
 * That line is the bush once more in ink, a little bigger, drawn before the bush and after everything else.
 * It keeps no depth, so the bush always paints over it and only its edge is left to see.
 */
const bush = (k: Kit, x: number, z: number, r: number, c: Col) => {
  const y = LOW + r * 0.42
  const spread = new THREE.Vector3(r, r * 0.82, r * 0.95)
  const ink = inkOf(k)
  ink.side = THREE.DoubleSide
  ink.depthWrite = false
  const line = 0.013
  const quiet = {outline: false, receive: false, cast: false}
  const heart = k.add(new THREE.SphereGeometry(1, 28, 18), leafy(k, contrast(c, 0.42)), x, y, z, {...quiet, cast: true})
  heart.scale.copy(spread).multiplyScalar(0.94)
  heart.renderOrder = 2
  const halo = k.add(new THREE.SphereGeometry(1, 40, 24), ink, x, y, z, quiet)
  halo.scale.copy(spread).multiplyScalar(0.94).addScalar(line)
  halo.renderOrder = 1
  const size = 0.15
  const wide = backing(OVAL, line / size)
  const tones = [c, `#${new THREE.Color(c).lerp(new THREE.Color('#d8b45a'), 0.45).getHexString()}`].map(tone => ({tone, points: [] as number[], lit: [] as number[]}))
  const dark: number[] = []
  const basis = new THREE.Matrix4()
  const v = new THREE.Vector3()
  const count = Math.round(230 * r)
  for (let i = 0; i < count; i++) {
    const up = 1 - ((i + 0.5) / count) * 1.5
    const a = i * 2.39996 + k.rand() * 0.5
    const out = new THREE.Vector3(Math.cos(a) * Math.sqrt(1 - up * up), up, Math.sin(a) * Math.sqrt(1 - up * up))
    const tip = out.clone().multiplyScalar(0.25).add(v.set((k.rand() - 0.5) * 1.1, -0.8, (k.rand() - 0.5) * 1.1)).normalize()
    const face = out.clone().addScaledVector(tip, -out.dot(tip)).normalize()
    basis.makeBasis(new THREE.Vector3().crossVectors(tip, face), face, tip.clone().negate())
    basis.setPosition(out.clone().multiply(spread).multiplyScalar(0.97))
    const s = size * (0.8 + k.rand() * 0.4)
    const {points, lit} = tones[up + (k.rand() - 0.5) * 0.5 > 0.45 ? 1 : 0]
    for (const p of SPRIG) {
      points.push(...v.set(...p).multiplyScalar(s).applyMatrix4(basis).toArray())
      lit.push(...out.toArray())
    }
    for (const p of wide) dark.push(...v.set(...p).multiplyScalar(s).applyMatrix4(basis).addScaledVector(out, line).toArray())
  }
  for (const {tone, points, lit} of tones) {
    const geometry = triangles(points)
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(lit, 3))
    k.add(geometry, leafy(k, tone), x, y, z, quiet).renderOrder = 2
  }
  k.add(triangles(dark), ink, x, y, z, quiet).renderOrder = 1
}

/** A maple: a bent trunk that forks, and wide tiers of leaves with sky between them. */
const maple = (k: Kit, x: number, z: number, h: number, leaves: Col[], o: {turn?: number; cast?: boolean; tiers?: number; size?: number} = {}) => {
  const {turn = k.rand() * 6, cast = true, tiers = 7, size = 0.052 * h} = o
  const bark = '#6a4650'
  const at = (a: number, r: number, y: number): Vec => [x + Math.cos(a + turn) * r * h, LOW + y * h, z + Math.sin(a + turn) * r * h]
  k.add(tube([at(0, 0.02, -0.02), at(1, 0.03, 0.12), at(3, 0.04, 0.28), at(0.5, 0.03, 0.42), at(0.3, 0.05, 0.72)], [0.055 * h, 0.036 * h, 0.03 * h, 0.024 * h, 0.01 * h], 9, 4), bark, 0, 0, 0, {cast})
  for (let i = 0; i < 4; i++) k.add(tube([at(i * 1.6, 0.01, 0.07), at(i * 1.6, 0.05, 0.02), at(i * 1.6 + 0.2, 0.1, -0.02)], [0.028 * h, 0.022 * h, 0.01 * h], 7, 3), bark, 0, 0, 0, {cast: false})
  for (let i = 0; i < tiers; i++) {
    const a = i * 2.4
    const up = 0.48 + (i / tiers) * 0.4
    const reach = 0.3 - (i / tiers) * 0.17 + k.rand() * 0.03
    k.add(tube([at(3, 0.03, up - 0.2), at(a, reach * 0.5, up - 0.08), at(a, reach, up - 0.01)], [0.02 * h, 0.013 * h, 0.006 * h], 7, 4), bark, 0, 0, 0, {cast: false, line: 0.7})
    const wide = 0.2 + k.rand() * 0.05
    tier(k, leaves[i % leaves.length], at(a, reach, up), [wide * h, 0.075 * h, wide * h * 0.92], 50, size, {cast})
  }
}

/** Leaves lying about. They are thin, so only the near ones get a line. */
const litter = (k: Kit, count: number, place: () => [x: number, z: number, y?: number], size = 0.1) => {
  for (let i = 0; i < count; i++) {
    const [x, z, y = LOW] = place()
    const near = Math.hypot(x, z - 1.3) < 4.2
    const big = size * (0.7 + k.rand() * 0.6)
    const c = leafy(k, FALLEN[Math.floor(k.rand() * FALLEN.length)], 0.12)
    const at: Vec = [x, y + 0.026 + k.rand() * 0.014, z]
    const turn = {ry: k.rand() * 6.3, rx: (k.rand() - 0.5) * 0.25, cast: false}
    if (near) inkedLeaf(k, big, c, at, 0.0055, turn)
    else k.add(leafShape(big), c, ...at, {...turn, outline: false})
  }
}

// --- The garden's walls --------------------------------------------------------

/** A plastered wall on a stone foot, with timber posts and a tiled coping. It faces +z of its own group. */
const wall = (k: Kit, length: number, x: number, z: number, ry: number, o: {gate?: number; windows?: number[]; high?: number} = {}) => {
  const parent = new THREE.Group()
  parent.position.set(x, LOW, z)
  parent.rotation.y = ry
  k.root.add(parent)
  const on = {parent}
  const quiet = {parent, cast: false}
  const {gate, windows = [], high = WALL.high} = o
  const clear = (at: number, gap: number) => gate === undefined || Math.abs(at - gate) > GATE.r + gap

  const face = new THREE.Shape([[-length / 2, 0], [length / 2, 0], [length / 2, high], [-length / 2, high]].map(([a, b]) => new THREE.Vector2(a, b)))
  if (gate !== undefined) face.holes.push(new THREE.Path().absarc(gate, GATE.y, GATE.r, 0, PI * 2, true))
  k.add(new THREE.ExtrudeGeometry(face, {depth: 0.3, bevelEnabled: false, curveSegments: 40}), '#e6d6d4', 0, 0, -0.3, on)
  // Stones along the foot.
  for (let at = -length / 2, i = 0; at < length / 2; i++) {
    const w = 0.45 + k.rand() * 0.4
    if (clear(at + w / 2, w / 2 + 0.05)) k.box(w - 0.03, 0.26 + k.rand() * 0.08, 0.16, i % 3 ? '#85788a' : '#998a98', at + w / 2, 0.14, 0.04, {...quiet, line: 0.6})
    at += w
  }
  // The eaves keep a strip of plaster in the shade.
  k.box(length, 0.2, 0.012, '#c3aab6', 0, high - 0.2, 0.002, {...quiet, outline: false})
  const bays = Math.round(length / 2.7)
  for (let i = 0; i <= bays; i++) {
    const at = (i / bays - 0.5) * (length - 0.2)
    if (clear(at, 0.2)) k.box(0.15, high, 0.08, '#6b4048', at, high / 2, 0.03, {...quiet, line: 0.8})
  }
  k.box(length, 0.13, 0.1, '#6b4048', 0, high - 0.08, 0.04, {...quiet, line: 0.8})

  for (const at of windows) {
    // A lattice window: a frame, a lighter evening beyond it, and crossed laths.
    k.box(1.3, 0.84, 0.03, '#a8688a', at, 1.28, 0.005, {...quiet, outline: false})
    for (const y of [0.84, 1.72]) k.rbox(1.46, 0.09, 0.12, '#6b4048', at, y, 0.05, quiet)
    for (const s of [-0.69, 0.69]) k.rbox(0.09, 0.9, 0.12, '#6b4048', at + s, 1.28, 0.05, quiet)
    for (const lean of [-1, 1]) {
      // Each lath runs from one side of the frame to another, whichever it meets first.
      const steep = 0.5
      for (let i = -4; i <= 4; i++) {
        const middle = i * 0.2
        const ends = [(-0.67 - middle) / steep, (0.67 - middle) / steep]
        const [from, to] = [Math.max(-0.42, ends[0]), Math.min(0.42, ends[1])]
        if (to - from < 0.1) continue
        const y = (from + to) / 2
        k.box(0.026, (to - from) * Math.hypot(1, steep), 0.02, '#7e4d50', at + lean * (middle + y * steep), 1.28 + y, 0.045 + lean * 0.011, {...quiet, line: 0.4, rz: -lean * Math.atan(steep)})
      }
    }
  }

  // The coping: a slope to each side, a roll of tiles every hand's width, and a ridge.
  const slate = '#574a72'
  const slope = 0.5
  for (const side of [-1, 1]) k.box(length + 0.1, 0.05, 0.52, contrast(slate, 0.25), 0, high + 0.11, -0.15 + side * 0.2, {...on, rx: side * slope})
  const rolls = Math.floor(length / 0.3)
  for (let i = 0; i <= rolls; i++) {
    const at = (i / rolls - 0.5) * length
    k.cyl(0.062, 0.062, 0.52, slate, at, high + 0.15, 0.06, {...quiet, rx: PI / 2 + slope, seg: 8, line: 0.7})
    k.cyl(0.076, 0.076, 0.03, '#7a6a94', at, high + 0.027, 0.29, {...quiet, rx: PI / 2 + slope, seg: 12, line: 0.6})
  }
  k.rbox(length + 0.16, 0.13, 0.2, slate, 0, high + 0.29, -0.15, on)
  k.cyl(0.07, 0.07, length + 0.2, '#7a6a94', 0, high + 0.37, -0.15, {...on, rz: PI / 2, seg: 10})
  for (const s of [-1, 1]) k.ball(0.13, slate, (s * length) / 2, high + 0.38, -0.15, on)

  if (gate !== undefined) {
    // A ring of cut stones, each with flat faces, so that each is one tone.
    const stones = 26
    // Ink behind the stones fills the joints.
    k.add(new THREE.RingGeometry(GATE.r - 0.045, GATE.r + 0.165, 78), inkOf(k), gate, GATE.y, 0.05, {...quiet, outline: false})
    for (let i = 0; i < stones; i++) {
      const [a, b] = [((i + 0.03) / stones) * PI * 2, ((i + 0.97) / stones) * PI * 2]
      const stone = new THREE.Shape()
      stone.absarc(0, 0, GATE.r + 0.17, a, b, false)
      stone.absarc(0, 0, GATE.r - 0.05, b, a, true)
      k.add(new THREE.ExtrudeGeometry(stone, {depth: 0.12, bevelEnabled: false, curveSegments: 3}), ['#a99aae', '#b8a8b6', '#9c8ca4'][(i * 2) % 3], gate, GATE.y, -0.04, {...quiet, line: 0.5})
    }
    k.add(new THREE.TorusGeometry(GATE.r + 0.2, 0.03, 8, 56), '#6b4048', gate, GATE.y, 0.03, {...quiet, line: 0.6})
    // A name board over the gate, with a leaf for its crest.
    k.rbox(0.95, 0.24, 0.07, '#7a2f2c', gate, high - 0.1, 0.12, {...quiet, line: 0.8})
    const crest = k.add(leafShape(0.1), GOLD, gate, high - 0.1, 0.17, {...quiet, line: 0.3})
    crest.rotation.set(PI / 2, 0, 0)
  }
}

// --- Things in the garden --------------------------------------------------------

/** A stone lantern: foot, post, table, a fire box with paper panes, a wide roof and a jewel on top. */
const stoneLantern = (k: Kit, x: number, z: number, s = 1) => {
  const parent = new THREE.Group()
  parent.position.set(x, LOW, z)
  parent.rotation.y = -Math.atan2(x, 1.3 - z) + PI / 6
  parent.scale.setScalar(s)
  k.root.add(parent)
  const o = {parent, seg: 6}
  const [stone, dark] = ['#a295a4', '#81748a']
  k.cyl(0.3, 0.34, 0.12, dark, 0, 0.06, 0, o)
  k.cyl(0.2, 0.26, 0.1, stone, 0, 0.17, 0, o)
  k.cyl(0.115, 0.14, 0.62, stone, 0, 0.52, 0, {parent, seg: 12})
  k.cyl(0.15, 0.15, 0.06, dark, 0, 0.55, 0, {parent, seg: 12, cast: false, line: 0.6})
  k.cyl(0.3, 0.17, 0.12, stone, 0, 0.88, 0, o)
  k.cyl(0.3, 0.3, 0.05, dark, 0, 0.965, 0, {...o, line: 0.7})
  k.cyl(0.165, 0.165, 0.28, k.glow('#ffb45a', 1.35), 0, 1.13, 0, {...o, outline: false, cast: false})
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * PI * 2
    k.box(0.055, 0.3, 0.055, stone, Math.sin(a) * 0.175, 1.13, Math.cos(a) * 0.175, {parent, ry: a, line: 0.6})
    // One bar across every pane.
    k.box(0.17, 0.02, 0.02, dark, Math.sin(a + PI / 6) * 0.152, 1.15, Math.cos(a + PI / 6) * 0.152, {parent, ry: a + PI / 6, line: 0.3, cast: false})
  }
  k.cyl(0.24, 0.44, 0.07, dark, 0, 1.3, 0, o)
  k.cyl(0.07, 0.42, 0.2, stone, 0, 1.43, 0, o)
  for (let i = 0; i < 6; i++) k.cyl(0.025, 0.045, 0.07, stone, Math.sin((i / 6) * PI * 2) * 0.43, 1.35, Math.cos((i / 6) * PI * 2) * 0.43, {parent, seg: 8, line: 0.6, cast: false})
  k.add(loft([[1.52, 0.06, 0.06], [1.56, 0.085, 0.085], [1.62, 0.07, 0.07], [1.7, 0.008, 0.008]], {power: 2, seg: 14}), dark, 0, 0, 0, {parent, line: 0.7})
  // The light hangs a little in front, so it falls on the ground and not on its own stone.
  const lean = new THREE.Vector2(-x, 1.3 - z).normalize().multiplyScalar(0.5)
  k.point('#ff9a48', 1.5, x + lean.x, 0.75, z + lean.y, 2.6)
}

const boulder = (k: Kit, x: number, z: number, r: number, c: Col = '#80727e', y = LOW) => {
  const mesh = k.add(new THREE.DodecahedronGeometry(r, 0), c, x, y + r * 0.35, z, {ry: k.rand() * 3, rx: k.rand()})
  mesh.scale.y = 0.75
}

const mound = (k: Kit, x: number, z: number, w: number, d: number, h: number, c: Col) =>
  k.ball(1, c, x, LOW - 0.01, z, {cast: false, line: 0.8}).scale.set(w, h, d)

/** A koi seen from above: body, tail, side fins and patches. It swims towards -z. */
const koi = (k: Kit, parent: THREE.Object3D, body: Col, patch: Col) => {
  const o = {parent, cast: false, receive: false, line: 0.4}
  const flat = {...o, outline: false}
  k.batch(() => {
    k.ball(1, body, 0, 0, 0, o).scale.set(0.062, 0.022, 0.2)
    k.add(triangles([0, 0.004, 0.15, -0.1, 0.004, 0.36, 0, 0.004, 0.29, 0, 0.004, 0.15, 0, 0.004, 0.29, 0.1, 0.004, 0.36]), body, 0, 0, 0, flat)
    for (const s of [-1, 1]) k.ball(1, body, s * 0.075, -0.004, -0.06, {...flat, ry: s * -0.7}).scale.set(0.055, 0.008, 0.026)
    k.ball(1, patch, 0.008, 0.008, -0.1, flat).scale.set(0.046, 0.018, 0.055)
    k.ball(1, patch, -0.012, 0.01, 0.045, flat).scale.set(0.04, 0.0155, 0.06)
  }, parent as THREE.Group)
}

const pond = (k: Kit) => {
  const {x, z, r} = POND
  const water = LOW + 0.03
  const flat = {outline: false, cast: false, rx: -PI / 2}
  k.batch(() => {
    k.cyl(r + 0.12, r + 0.12, 0.03, '#574a5e', x, LOW + 0.005, z, {seg: 40, cast: false})
    k.add(new THREE.CircleGeometry(r, 44), '#3f6480', x, water, z, flat)
    // The evening sky lies on the far half of the water, as one flat tone with a rippled edge.
    const sky = new THREE.Shape()
    const half = Math.acos(0.1 / r)
    const wide = Math.sin(half) * r * 0.985
    for (let i = 0; i <= 24; i++) {
      const a = PI / 2 - half + (i / 24) * half * 2
      sky.lineTo(Math.cos(a) * r * 0.985, Math.sin(a) * r * 0.985)
    }
    for (let i = 1; i < 30; i++) sky.lineTo((i / 15 - 1) * wide, 0.1 + Math.sin(i * 1.3) * 0.05 + (i % 2) * 0.06)
    k.add(new THREE.ShapeGeometry(sky), '#8a6f9e', x, water + 0.003, z, flat)
    // Streaks of light where the ripples catch it.
    for (let i = 0; i < 9; i++) {
      const [px, pz, w] = [x - 0.9 + k.rand() * 1.9, z - 1.3 + k.rand() * 1.1, 0.25 + k.rand() * 0.35]
      k.add(new THREE.CircleGeometry(1, 14), k.glow('#ffc08a', 1), px, water + 0.009, pz, flat).scale.set(w, 0.022, 1)
    }
    // Rocks round the edge, big and small, with a gap where the player looks in.
    for (let i = 0; i < 19; i++) {
      const a = (i / 19) * PI * 2 + k.rand() * 0.12
      const size = i % 3 === 0 ? 0.3 : 0.17 + k.rand() * 0.07
      boulder(k, x + Math.cos(a) * (r + 0.12), z + Math.sin(a) * (r + 0.12), size, i % 2 ? '#80727e' : '#948592')
    }
    // Lily pads, notched like the real thing, and one late flower.
    for (const [a, d, s] of [[2.5, 1.35, 0.2], [2.85, 1.05, 0.14], [2.1, 1.55, 0.15], [0.7, 1.5, 0.19], [1.0, 1.2, 0.13]]) {
      k.add(new THREE.CylinderGeometry(s, s, 0.014, 18, 1, false, a, PI * 1.82), '#7d8c4a', x + Math.cos(a) * d, water + 0.016, z + Math.sin(a) * d, {cast: false, line: 0.5})
    }
    for (let i = 0; i < 6; i++) k.cone(0.03, 0.1, '#f2c6cc', x + Math.cos(2.5) * 1.35 + Math.cos(i) * 0.035, water + 0.06, z + Math.sin(2.5) * 1.35 + Math.sin(i) * 0.035, {seg: 5, rx: Math.sin(i) * 0.5, rz: -Math.cos(i) * 0.5, line: 0.3, cast: false})
    litter(k, 16, () => {
      const a = k.rand() * 6.3
      const d = Math.sqrt(k.rand()) * 1.7
      return [x + Math.cos(a) * d, z + Math.sin(a) * d, water]
    }, 0.09)
  })

  // Four koi, each on its own slow round.
  const fish = [['#f4ece0', '#e0532a'], ['#ee7a30', '#f7e6d0'], ['#f4ece0', '#c9402c'], ['#f0b04a', '#e0632a']] as const
  fish.forEach(([body, patch], i) => {
    const swim = new THREE.Group()
    k.root.add(swim)
    koi(k, swim, body, patch)
    const reach = 0.62 + i * 0.26
    const way = i % 2 ? -1 : 1
    k.tick(time => {
      const a = i * 1.7 + time * way * (0.2 - i * 0.02)
      swim.position.set(x + Math.cos(a) * reach, water + 0.018, z + 0.15 + Math.sin(a) * reach * 0.8)
      swim.rotation.y = (way > 0 ? PI : 0) - a + Math.sin(time * 2.2 + i) * 0.12
    })
  })
}

/** A red arched bridge over the back of the pond. */
const bridge = (k: Kit) => {
  const parent = new THREE.Group()
  parent.position.set(POND.x + 0.1, LOW, POND.z - 0.75)
  parent.rotation.y = 0.1
  k.root.add(parent)
  const o = {parent}
  const half = 2.05
  const rise = (t: number) => 0.1 + 0.62 * (1 - t * t)
  const line = (lift: number, n = 6): Vec[] => Array.from({length: n + 1}, (_, i) => [((i / n) * 2 - 1) * half, rise((i / n) * 2 - 1) + lift, 0])
  for (let i = 0; i < 25; i++) {
    const t = ((i + 0.5) / 25) * 2 - 1
    k.box(0.148, 0.04, 0.86, i % 2 ? '#9a6048' : '#8a5344', t * half, rise(t), 0, {...o, rz: Math.atan((-1.24 * t) / half), line: 0.5, cast: false})
  }
  for (const side of [-0.44, 0.44]) {
    k.add(tube(line(-0.07), Array(7).fill(0.055), 8, 4), '#8f2a26', 0, 0, side, o)
    k.add(tube(line(0.5), Array(7).fill(0.034), 8, 4), '#c23a2c', 0, 0, side, o)
    k.add(tube(line(0.27), Array(7).fill(0.02), 8, 4), '#c23a2c', 0, 0, side, {...o, line: 0.7})
    for (let i = 0; i <= 6; i++) {
      const t = (i / 6) * 2 - 1
      const end = i === 0 || i === 6
      k.cyl(0.036, 0.036, 0.62, '#c23a2c', t * half, rise(t) + 0.24, side, {...o, seg: 8, line: 0.8})
      if (end || i === 3) k.add(loft([[0, 0.045, 0.045], [0.05, 0.05, 0.05], [0.13, 0.006, 0.006]], {power: 2, seg: 10}), GOLD, t * half, rise(t) + 0.55, side, {...o, line: 0.6, cast: false})
    }
  }
}

/** Where someone was sweeping leaves and stopped to rest: a bench, a broom, a basket and a heap. */
const bench = (k: Kit) => {
  const parent = new THREE.Group()
  parent.position.set(-4.7, LOW, -1.9)
  parent.rotation.y = 0.85
  k.root.add(parent)
  const o = {parent}
  const [wood, dark] = ['#a8674a', '#6b4048']
  for (let i = 0; i < 4; i++) k.rbox(1.7, 0.045, 0.1, wood, 0, 0.44, -0.18 + i * 0.12, {...o, line: 0.7})
  for (let i = 0; i < 3; i++) k.rbox(1.7, 0.085, 0.035, wood, 0, 0.62 + i * 0.125, -0.27 - i * 0.02, {...o, line: 0.7})
  for (const s of [-0.72, 0.72]) {
    k.rbox(0.07, 0.42, 0.07, dark, s, 0.21, 0.18, o)
    k.rbox(0.07, 0.94, 0.07, dark, s, 0.47, -0.31, {...o, rx: -0.06})
    k.rbox(0.07, 0.06, 0.52, dark, s, 0.4, -0.05, o)
    k.rbox(0.08, 0.05, 0.5, wood, s, 0.68, -0.04, {...o, line: 0.8})
    k.rbox(0.05, 0.26, 0.05, dark, s, 0.55, 0.17, o)
  }
  // A folded blanket on the seat.
  k.rbox(0.42, 0.06, 0.32, '#5a5a9a', -0.42, 0.5, 0, {...o, line: 0.7})
  k.rbox(0.42, 0.05, 0.31, '#7a78b4', -0.42, 0.55, 0, {...o, line: 0.7})
  // The broom, leaning on the arm.
  k.limb([1.02, 0.42, 0.3], [0.78, 1.5, -0.34], 0.018, '#c79a5a', {...o, line: 0.6})
  k.add(loft([[0, 0.15, 0.07], [0.2, 0.1, 0.06], [0.42, 0.032, 0.032]], {power: 2.4, seg: 12}), '#b8823e', 1.09, 0.02, 0.44, {...o, rz: 0.12, rx: -0.3, line: 0.8})
  k.cyl(0.05, 0.055, 0.05, WINE, 1.04, 0.36, 0.335, {...o, rx: -0.3, line: 0.5})
  // The basket.
  k.cyl(0.27, 0.2, 0.36, '#b98a50', -1.25, 0.2, 0.3, {...o, seg: 16})
  for (const [y, r] of [[0.1, 0.225], [0.2, 0.248], [0.3, 0.267]]) k.add(new THREE.TorusGeometry(r, 0.014, 6, 24), '#8a5f38', -1.25, y, 0.3, {...o, rx: PI / 2, line: 0.4, cast: false})
  k.add(new THREE.TorusGeometry(0.275, 0.026, 8, 24), '#8a5f38', -1.25, 0.38, 0.3, {...o, rx: PI / 2, line: 0.7})
  const world = (x: number, z: number): [number, number] => {
    const p = new THREE.Vector3(x, 0, z).applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.85)
    return [p.x - 4.7, p.z - 1.9]
  }
  const [bx, bz] = world(-1.25, 0.3)
  tier(k, EMBER, [bx, LOW + 0.37, bz], [0.24, 0.1, 0.24], 26, 0.09, {line: 0.007})
  const [hx, hz] = world(0.9, 1.0)
  tier(k, RED, [hx, LOW + 0.06, hz], [0.62, 0.24, 0.52], 64, 0.12, {line: 0.008})
  tier(k, GOLD, [hx + 0.3, LOW + 0.05, hz + 0.16], [0.4, 0.17, 0.34], 40, 0.11, {line: 0.008})
}

/**
 * A paving material whose shadows have smooth edges. The sun is so low that one cell of the shadow map is
 * drawn out to 2 cm on the ground, and right in front of the seat the usual edge shows every step. So where
 * an edge falls, look at a wider patch of the map, which rounds the steps off. The rest costs nothing extra.
 */
const paving = (k: Kit, c: Col): THREE.Material => {
  const {gradientMap} = k.mat(c)
  const material = new THREE.MeshToonMaterial({color: c, gradientMap})
  material.onBeforeCompile = shader => {
    celShade(shader)
    const cutoff = 'float edge = clamp( fwidth( shadow ), 0.02, 0.5 );'
    const parts = shader.fragmentShader.split(cutoff)
    if (parts.length !== 2) throw new Error('the shadow edge in shading.ts has moved')
    shader.fragmentShader = parts.join(`if ( shadow > 0.0 && shadow < 1.0 ) {
			vec2 at = shadowCoord.xy * shadowMapSize - 0.5;
			vec2 cell = floor( at );
			float open = 0.0;
			float all = 0.0;
			for ( int x = -2; x <= 3; x ++ ) for ( int y = -2; y <= 3; y ++ ) {
				vec2 near = max( vec2( 0.0 ), 1.0 - abs( cell + vec2( x, y ) - at ) / 3.0 );
				open += near.x * near.y * texture2DCompare( shadowMap, ( cell + vec2( x, y ) + 0.5 ) / shadowMapSize, shadowCoord.z );
				all += near.x * near.y;
			}
			shadow = open / all;
		}
		${cutoff}`)
  }
  return material
}

/** The terrace: rings of cut stone round one great slab under the table, with the raked gravel following its curve. */
const terrace = (k: Kit) => {
  const [cx, cz] = [0, -0.4]
  const tones = ['#a08f98', '#91818f', '#ae9c9f'].map(c => paving(k, c))
  const flat = {rx: -PI / 2, cast: false}
  k.add(new THREE.CylinderGeometry(3.3, 3.3, 0.05, 72), '#5c4a58', cx, LOW + 0.015, cz, {cast: false})
  k.cyl(0.92, 0.92, 0.05, tones[2], cx, -0.025, cz, {seg: 48, line: 0.6, cast: false})
  let r = 0.95
  for (const [wide, count] of [[0.72, 11], [0.76, 17], [0.8, 23]]) {
    for (let i = 0; i < count; i++) {
      const gap = 0.018 / r
      const [a, b] = [(i / count) * PI * 2 + gap + r, ((i + 1) / count) * PI * 2 - gap + r]
      const shape = new THREE.Shape()
      shape.absarc(0, 0, r + wide - 0.03, a, b, false)
      shape.absarc(0, 0, r, b, a, true)
      k.add(new THREE.ExtrudeGeometry(shape, {depth: 0.05, bevelEnabled: false, curveSegments: 5}), tones[Math.floor(k.rand() * 3)], cx, -0.05 - k.rand() * 0.008, cz, {...flat, line: 0.45})
    }
    r += wide
  }
  const sand = paving(k, '#a5806f')
  for (let i = 0; i < 8; i++) {
    const at = 3.62 + i * 0.42
    k.add(new THREE.RingGeometry(at, at + 0.09, 90), sand, cx, LOW + 0.004, cz, {...flat, outline: false})
  }
}

/** The sky beyond the walls: the sun in its ring of haze, long clouds, hills and a far pagoda. */
const beyond = (k: Kit) => {
  const flat = {outline: false, cast: false}
  // The seat sees only the lowest part of the sky, so gold turns to rose and violet within that.
  const canvas = document.createElement('canvas')
  canvas.width = 4
  canvas.height = 512
  const c = canvas.getContext('2d')!
  const fade = c.createLinearGradient(0, 0, 0, 512)
  for (const [at, color] of [[0, '#2a2260'], [0.27, '#5a4496'], [0.35, '#a45a9a'], [0.41, '#e87872'], [0.46, '#ffa860'], [0.5, '#ffc87c'], [1, '#ffc87c']] as const) fade.addColorStop(at, color)
  c.fillStyle = fade
  c.fillRect(0, 0, 4, 512)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  const sky = k.add(new THREE.SphereGeometry(68, 24, 24), new THREE.MeshBasicMaterial({map, side: THREE.BackSide, fog: false, depthWrite: false}), 0, 0, 0, flat)
  sky.renderOrder = -1
  /** A point in the distance: how far right of straight ahead, how high (in radians), and how far. */
  const far = (turn: number, up: number, d: number): Vec => [Math.sin(turn) * Math.cos(up) * d, 1.4 + Math.sin(up) * d, 1.3 - Math.cos(turn) * Math.cos(up) * d]
  k.ball(2.55, k.glow('#ffdf9e', 1.12, {fog: false}), ...far(SUN.turn, SUN.disc, 56), flat)
  k.ball(4.1, k.glow('#ffd08a', 1, {fog: false}), ...far(SUN.turn, SUN.disc, 61), flat)
  k.ball(6.6, k.glow('#ffb872', 1, {fog: false}), ...far(SUN.turn, SUN.disc, 64.5), flat).scale.z = 0.3
  const clouds: [number, number, number, Col][] = [
    [-0.62, 0.2, 10, '#c86a80'], [-0.3, 0.16, 7, '#e08a78'], [0.27, 0.19, 7, '#d87a7c'], [0.78, 0.13, 6, '#d87a7c'], [0.62, 0.235, 9, '#a85c86'],
    [-1.15, 0.17, 9, '#d87a7c'], [1.25, 0.2, 10, '#c86a80'], [-0.05, 0.3, 11, '#8e5490'], [-0.9, 0.34, 10, '#7a4c90'], [0.95, 0.36, 10, '#7a4c90'],
  ]
  for (const [turn, up, w, c] of clouds) {
    for (const [dx, dy, s] of [[0, 0, 1], [0.05, 0.012, 0.6], [-0.06, -0.01, 0.55]]) {
      k.ball(1, k.glow(c, 1, {fog: false}), ...far(turn + dx, up + dy, 57.5), {...flat, ry: -turn}).scale.set(w * s, 0.42, 0.3)
    }
  }
  for (const [turn, d, w, h, c] of [[-0.75, 44, 15, 5.6, '#6e4a7c'], [-0.3, 48, 16, 4.6, '#7e5484'], [0.12, 46, 15, 5, '#6e4a7c'], [0.5, 50, 14, 3.4, '#7e5484'], [0.95, 44, 14, 5.8, '#6e4a7c'], [1.5, 42, 18, 5.4, '#7e5484'], [-1.45, 42, 18, 5.6, '#7e5484']] as const) {
    k.ball(1, k.glow(c, 1), Math.sin(turn) * d, 0, -Math.cos(turn) * d, {...flat, ry: -turn}).scale.set(w, h, 4)
  }
  // The pagoda is a silhouette against the haze round the sun.
  const [px, , pz] = far(0.47, 0, 31)
  const shade = k.glow('#5a3560', 1)
  for (let i = 0; i < 5; i++) {
    const w = 1.5 - i * 0.2
    const y = 1.9 + i * 1.02
    k.cyl(w * 0.62, w * 0.62, 1.1, shade, px, y, pz, {...flat, seg: 8})
    k.cyl(w * 0.45, w * 1.25, 0.4, shade, px, y + 0.62, pz, {...flat, seg: 8})
  }
  k.cone(0.16, 1.5, shade, px, 7.8, pz, flat)
}

/** The country outside the gate: dry grass, a lane winding off, and woods along the skyline. */
const country = (k: Kit) => {
  const flat = {outline: false, cast: false}
  const field = (points: [number, number][], c: Col, up: number) =>
    k.add(new THREE.ShapeGeometry(new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, -z)))), c, 0, LOW + up, 0, {...flat, receive: false, rx: -PI / 2})
  field([[-34, -8.4], [4, -8.4], [4, -40], [-34, -40]], '#a88a50', 0.004)
  // Mown strips further out, each with its own bent edge.
  field([[-34, -17.5], [-15, -16.4], [-9.5, -17.4], [-6, -16.6], [4, -17.6], [4, -40], [-34, -40]], '#94743f', 0.008)
  field([[-34, -23], [-14, -22], [-10, -23.5], [-6.5, -22.5], [4, -24], [4, -40], [-34, -40]], '#a87a52', 0.012)
  const lane = new THREE.CatmullRomCurve3([[-3.25, -8.2], [-3.0, -10], [-4.0, -12], [-6.0, -14.2], [-6.4, -17], [-7.6, -20], [-10.5, -25], [-10.8, -32]].map(([x, z]) => new THREE.Vector3(x, 0, z))).getPoints(48)
  const side = (s: number) => lane.map((p, i): [number, number] => {
    const along = lane[Math.min(48, i + 1)].clone().sub(lane[Math.max(0, i - 1)]).normalize()
    const half = 0.62 + Math.sin(i * 0.8) * 0.06
    return [p.x - along.z * half * s, p.z + along.x * half * s]
  })
  field([...side(1), ...side(-1).reverse()], '#d9b89a', 0.02)
  for (const [x, z, r] of [[-5.0, -10.6, 0.26], [-5.4, -11, 0.16], [-7.6, -15.4, 0.34], [-5.0, -18.6, 0.3]]) boulder(k, x, z, r)
  // Woods: round crowns of every size, in three depths, so the skyline is never a straight line.
  for (const [count, d, c, low, high] of [[15, 33, '#a0608a', 1.6, 3.2], [13, 28, '#7a4468', 0.7, 1.6], [11, 24, '#b06a48', 0.3, 0.9]] as const) {
    const tone = k.glow(c, 1)
    for (let i = 0; i < count; i++) {
      const turn = -0.72 + (i / (count - 1)) * 0.72
      const r = low + k.rand() * (high - low) * (i % 2 ? 1 : 0.35)
      k.add(new THREE.IcosahedronGeometry(1, 2), tone, Math.sin(turn) * d, LOW + r * 0.55, 1.3 - Math.cos(turn) * d, flat).scale.set(r * 1.15, r, r)
    }
  }
}

/** Geese going south, a long way off. */
const geese = (k: Kit) => {
  const flock = new THREE.Group()
  k.root.add(flock)
  const ink = k.glow('#4a2c58', 1, {fog: false})
  ink.side = THREE.DoubleSide
  const wings: THREE.Mesh[] = []
  for (let i = 0; i < 7; i++) {
    const row = Math.ceil(i / 2)
    const s = 0.5
    const bird = k.add(triangles([0, 0, 0, -s, 0.24, 0, -s * 0.35, 0.02, 0, 0, 0, 0, s * 0.35, 0.02, 0, s, 0.24, 0, -0.06, 0.03, 0, 0, -0.07, 0, 0.12, 0.03, 0]), ink, -row * 1.25, (i % 2 ? 0.5 : -0.62) * row, 0, {parent: flock, outline: false, cast: false})
    wings.push(bird)
  }
  k.tick(time => {
    // They cross the gap beside the sun, and are out of sight for a while before the next flock.
    const at = 13 + ((time * 0.3 + 4) % 34)
    flock.position.set(at, 10.2 + Math.sin(time * 0.2) * 0.2, -40)
    wings.forEach((bird, i) => (bird.scale.y = 0.6 + Math.sin(time * 4 + i * 0.8) * 0.8))
  })
}

/** The near maple on the right. One bough reaches over the table, and a paper lantern hangs from it. */
const bough = (k: Kit) => {
  const bark = '#6a4650'
  k.batch(() => {
    k.add(tube([[4.0, LOW - 0.05, 0.1], [3.72, 0.7, 0.02], [3.85, 1.6, -0.1], [3.5, 2.5, -0.35], [2.7, 2.72, -0.8]], [0.3, 0.2, 0.17, 0.14, 0.085], 11, 5), bark, 0, 0, 0)
    k.add(tube([[2.8, 2.7, -0.75], [2.0, 2.55, -1.15], [1.35, 2.42, -1.3], [0.62, 2.4, -1.35]], [0.08, 0.05, 0.032, 0.014], 9, 5), bark, 0, 0, 0, {line: 0.8})
    k.add(tube([[3.8, 1.5, -0.08], [4.1, 2.4, 0.3], [4.5, 3.2, 0.2]], [0.14, 0.1, 0.05], 9, 5), bark, 0, 0, 0)
    for (let i = 0; i < 5; i++) k.add(tube([[4, 0.12, 0.1], [4 + Math.cos(i * 1.26) * 0.34, LOW + 0.05, 0.1 + Math.sin(i * 1.26) * 0.34], [4 + Math.cos(i * 1.26) * 0.62, LOW - 0.02, 0.1 + Math.sin(i * 1.26) * 0.62]], [0.14, 0.1, 0.03], 8, 3), bark, 0, 0, 0, {cast: false})
    for (const [x, y, z, r, c] of [[3.3, 3.05, -0.7, 0.95, RED], [4.5, 3.4, 0.3, 1.1, EMBER], [2.3, 3.0, -1.4, 0.8, WINE], [4.2, 2.95, -1.4, 0.8, RED], [3.6, 3.7, -0.4, 0.8, GOLD]] as const) {
      tier(k, c, [x, y, z], [r, 0.3, r * 0.85], 120, 0.19, {line: 0.009})
    }
    // Sprays of single leaves hang into the view, thin enough to see the sky through.
    const spray = (from: Vec, to: Vec, count: number, colors: Col[], size: number) => {
      const mid: Vec = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2 + 0.07, (from[2] + to[2]) / 2]
      const curve = new THREE.CatmullRomCurve3([from, mid, to].map(p => new THREE.Vector3(...p)))
      k.add(tube([from, mid, to], [0.014, 0.009, 0.004], 6, 4), bark, 0, 0, 0, {line: 0.4, cast: false})
      for (let i = 0; i < count; i++) {
        const p = curve.getPoint(0.18 + (i / (count - 1)) * 0.82)
        const side = i % 2 ? 1 : -1
        const leaf = inkedLeaf(k, size * (0.8 + k.rand() * 0.45), leafy(k, colors[i % colors.length], 0.3), [p.x + side * size * 0.55, p.y - size * 0.7, p.z + (k.rand() - 0.5) * 0.05], 0.005, {receive: false}, true)
        // Hanging, face to the player, tip down and outwards.
        leaf.rotation.set(PI / 2 - 0.25 + (k.rand() - 0.5) * 0.7, (k.rand() - 0.5) * 0.5, PI + side * (0.45 + k.rand() * 0.4), 'XYZ')
      }
    }
    spray([1.35, 2.42, -1.3], [1.18, 2.02, -1.22], 7, [RED, EMBER], 0.08)
    spray([1.75, 2.5, -1.22], [1.62, 1.92, -1.1], 9, [RED, WINE, EMBER], 0.085)
    spray([2.15, 2.58, -1.08], [2.2, 1.86, -0.95], 11, [EMBER, RED, GOLD], 0.09)
    spray([2.4, 2.6, -1.0], [2.62, 1.98, -1.1], 9, [WINE, RED], 0.09)
    spray([0.66, 2.4, -1.35], [0.42, 2.1, -1.5], 5, [EMBER, GOLD], 0.07)
  })

  const lamp = new THREE.Group()
  lamp.position.set(0.92, 2.42, -1.3)
  k.root.add(lamp)
  k.batch(() => {
    const o = {parent: lamp, cast: false}
    k.cyl(0.006, 0.006, 0.36, '#4a2c40', 0, -0.18, 0, {...o, seg: 6, outline: false})
    k.cyl(0.062, 0.075, 0.035, '#6b2f34', 0, -0.36, 0, {...o, line: 0.6})
    k.add(loft([[-0.62, 0.07, 0.07], [-0.585, 0.112, 0.112], [-0.49, 0.138, 0.138], [-0.41, 0.112, 0.112], [-0.375, 0.07, 0.07]], {power: 2, seg: 24}), k.glow('#ffb868', 1.25), 0, 0, 0, {...o, outline: true, line: 0.7})
    for (const [y, r] of [[-0.585, 0.113], [-0.54, 0.13], [-0.49, 0.139], [-0.44, 0.13], [-0.405, 0.111]]) k.add(new THREE.TorusGeometry(r, 0.0035, 6, 32), k.glow('#c8602c', 1), 0, y, 0, {...o, rx: PI / 2, outline: false})
    k.cyl(0.075, 0.062, 0.035, '#6b2f34', 0, -0.635, 0, {...o, line: 0.6})
    k.cyl(0.005, 0.005, 0.06, '#4a2c40', 0, -0.68, 0, {...o, seg: 6, outline: false})
    k.cyl(0.01, 0.022, 0.1, RED, 0, -0.74, 0, {...o, seg: 8, line: 0.4})
    const crest = k.add(leafShape(0.062), k.glow('#a8341e', 1), 0, -0.5, 0.139, {...o, outline: false})
    crest.rotation.x = PI / 2
  }, lamp)
  const light = k.point('#ffb27a', 3.4, 0, -0.5, 0.2, 4.5)
  lamp.add(light)
  k.tick(time => {
    lamp.rotation.z = Math.sin(time * 0.9) * 0.05
    lamp.rotation.x = Math.sin(time * 0.7 + 1) * 0.03
    light.intensity = 3.4 + Math.sin(time * 5.3) * 0.12 + Math.sin(time * 11.7) * 0.08
  })
}

/** Leaves letting go one at a time: they swing from side to side as they sink. None come down over the table. */
const falling = (k: Kit, count: number) => {
  const mesh = new THREE.InstancedMesh(leafShape(1), k.mat('#ffffff', {emissive: '#ff7a3a', power: 0.1}), count)
  mesh.frustumCulled = false
  k.root.add(mesh)
  const drops = Array.from({length: count}, (_, i) => {
    const side = k.rand() < 0.5 ? -1 : 1
    const back = k.rand() < 0.6
    mesh.setColorAt(i, new THREE.Color(FALLEN[i % 4]))
    return {
      x: back ? (k.rand() - 0.5) * 11 : side * (2.4 + k.rand() * 4.5),
      z: back ? -2.9 - k.rand() * 4.6 : -2.5 + k.rand() * 3,
      from: k.rand() * 4.2, speed: 0.2 + k.rand() * 0.16, size: 0.05 + k.rand() * 0.035, phase: k.rand() * 6.3,
    }
  })
  const at = new THREE.Object3D()
  k.tick(time => {
    drops.forEach((d, i) => {
      const swing = time * 1.1 + d.phase
      at.position.set(d.x + Math.sin(swing) * 0.32, 4.2 - ((d.from + time * d.speed) % 4.25), d.z + Math.cos(swing * 0.7) * 0.18)
      at.rotation.set(0.7 + Math.sin(swing * 1.3) * 0.7, swing * 0.5, Math.cos(swing) * 0.8)
      at.scale.setScalar(d.size)
      at.updateMatrix()
      mesh.setMatrixAt(i, at.matrix)
    })
    mesh.instanceMatrix.needsUpdate = true
  })
}

// --- On the set --------------------------------------------------------------------

/** The dealer wears a fox's mask for the season, ears through the brim, with the garden's leaves on hat and robe. */
const foxDealer = (k: Kit) => {
  const {head, body} = k.dealer!
  /** A leaf lying flat on whatever faces the way `out` points, its tip turned by `turn` from straight up. */
  const leaf = (parent: THREE.Object3D, size: number, c: Col, at: Vec, out: THREE.Vector3, turn: number) => {
    const mesh = inkedLeaf(k, size, leafy(k, c, 0.15), at, 0.003, {parent})
    const up = new THREE.Vector3(0, 1, 0).addScaledVector(out, -out.y).normalize().applyAxisAngle(out, turn)
    mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(up, out), out, up.clone().negate()))
    mesh.scale.y = 0.4
  }
  k.batch(() => {
    const o = {parent: head, line: 0.5, cast: false}
    const flat = {...o, outline: false}
    const [white, ink] = ['#f6efe4', '#33202c']
    // Ears.
    for (const s of [-1, 1]) {
      const ear = (w: number, h: number, c: Col, lift: number, opt: object) =>
        (k.add(loft([[0, w, 0.026], [h * 0.45, w * 0.72, 0.022], [h, 0.004, 0.004]], {power: 2, seg: 16}), c, s * 0.135, 0.128, 0.09 + lift, {...opt, rz: s * -0.2, rx: -0.12}))
      ear(0.055, 0.16, white, 0, o)
      ear(0.031, 0.105, RED, 0.018, flat)
    }
    // The muzzle over the mask's own nose and mouth, the nose, and a small closed smile.
    k.add(loft([[-0.13, 0.03, 0.03], [-0.105, 0.055, 0.056], [-0.07, 0.055, 0.074], [-0.035, 0.036, 0.062], [0.03, 0.016, 0.03]], {power: 2, seg: 22}), white, 0, 0, 0.158, {...o, line: 0.3})
    // A painted flame up the forehead.
    k.ball(1, RED, 0, 0.05, 0.186, flat).scale.set(0.007, 0.03, 0.006)
    k.ball(1, ink, 0, -0.052, 0.223, flat).scale.set(0.02, 0.013, 0.012)
    k.add(tube([[0, -0.064, 0.228], [0, -0.084, 0.226]], [0.003, 0.003], 6, 2), ink, 0, 0, 0, flat)
    for (const s of [-1, 1]) {
      k.add(tube([[0, -0.084, 0.227], [s * 0.02, -0.095, 0.22], [s * 0.043, -0.084, 0.201]], [0.0032, 0.0038, 0.002], 6, 4), ink, 0, 0, 0, flat)
      for (let i = 0; i < 3; i++) k.ball(0.0042, RED, s * (0.034 + (i % 2) * 0.01), -0.062 - i * 0.01, 0.212 - (i % 2) * 0.005, flat)
    }
    // A sprig that caught on the hat.
    // `a` is how far round the brim from the front, `r` how far out.
    for (const [a, r, size, c, turn] of [[-0.5, 0.3, 0.054, RED, 0.5], [-0.9, 0.305, 0.044, GOLD, -0.7], [0.66, 0.3, 0.046, EMBER, -0.9]] as const) {
      const y = 0.13 - (r - 0.245) * 0.479
      leaf(head, size, c, [Math.sin(a) * r, y + 0.009, Math.cos(a) * r], new THREE.Vector3(Math.sin(a) * 0.43, 0.9, Math.cos(a) * 0.43).normalize(), turn)
    }
  }, head)
  k.batch(() => {
    // Leaves stitched across the robe, a cord, and a carved leaf hanging from the sash.
    const front = chestOf(k.def.dealer)
    for (const [x, y, size, c, turn] of [[-0.15, 1.235, 0.038, GOLD, 0.5], [-0.12, 1.12, 0.03, EMBER, -0.7], [0.158, 1.105, 0.034, GOLD, -0.5]] as const) {
      const slope = (dx: number, dy: number) => (front(x - dx, y - dy) - front(x + dx, y + dy)) / 0.02
      leaf(body, size, c, [x, y, front(x, y) + 0.012], new THREE.Vector3(slope(0.01, 0), slope(0, 0.01), 1).normalize(), turn)
    }
    const o = {parent: body, line: 0.35, cast: false}
    k.add(tube([[-0.1, 0.92, 0.14], [0, 0.905, 0.158], [0.1, 0.92, 0.14]], [0.007, 0.007, 0.007], 8), GOLD, 0, 0, 0, o)
    k.ball(0.016, GOLD, 0.02, 0.908, 0.162, o)
  }, body)
}

/** A tea set and a few leaves that have come down on the table. */
const tableTop = (k: Kit) => {
  const parent = k.table!
  k.batch(() => {
    const o = {parent, line: 0.5}
    const iron = '#4c5a72'
    const pot = new THREE.Group()
    pot.position.set(0.72, 0.803, -0.1)
    pot.rotation.y = 0.5
    parent.add(pot)
    const p = {parent: pot, line: 0.5}
    k.foot(0.092, 0, -0.003, 0, p)
    k.cyl(0.092, 0.092, 0.012, '#b0673c', 0, 0.006, 0, {...p, seg: 28})
    k.add(loft([[0.014, 0.045, 0.045], [0.03, 0.068, 0.068], [0.06, 0.08, 0.08], [0.09, 0.066, 0.066], [0.108, 0.038, 0.038]], {power: 2}), iron, 0, 0, 0, p)
    k.add(loft([[0.104, 0.042, 0.042], [0.114, 0.036, 0.036], [0.12, 0.012, 0.012]], {power: 2, seg: 20}), contrast(iron, 0.3), 0, 0, 0, {...p, line: 0.35, cast: false})
    k.ball(0.011, GOLD, 0, 0.13, 0, {...p, line: 0.3, cast: false})
    k.add(tube([[-0.066, 0.055, 0], [-0.1, 0.075, 0], [-0.118, 0.105, 0]], [0.018, 0.012, 0.009], 10), iron, 0, 0, 0, p)
    k.add(new THREE.TorusGeometry(0.066, 0.006, 8, 24, PI), '#b0673c', 0, 0.1, 0, {...p, line: 0.4}).scale.y = 1.25
    for (const [x, z] of [[0.6, 0.06], [0.73, 0.11]]) {
      k.add(loft([[0.803, 0.017, 0.017], [0.812, 0.025, 0.025], [0.835, 0.033, 0.033], [0.852, 0.035, 0.035]], {power: 2, seg: 20}), '#e8d9c4', x, 0, z, o)
      k.foot(0.018, x, 0.8, z, o)
      k.cyl(0.0295, 0.0295, 0.002, '#7d8c3e', x, 0.8528, z, {...o, outline: false, cast: false})
    }
    for (const [x, y, z, size, c, ry] of [
      [-0.42, 0.804, -0.02, 0.042, RED, 0.6], [0.5, 0.804, -0.13, 0.036, EMBER, 2.4], [-0.5, 0.804, 0.24, 0.04, GOLD, 4],
      [0.62, 0.835, 0.34, 0.052, RED, 1.2], [-0.84, 0.835, 0.12, 0.048, EMBER, 5.1], [0.98, 0.835, -0.08, 0.046, GOLD, 3.3],
    ] as const) inkedLeaf(k, size, leafy(k, c, 0.12), [x, y + 0.01, z], 0.0032, {parent, ry})
  }, parent)
}

/** Maple boughs in muted lacquer colours round the edge of the felt, thinning out towards the cards. */
const paintFelt = (c: CanvasRenderingContext2D) => {
  c.lineCap = 'round'
  for (const s of [-1, 1]) {
    c.strokeStyle = '#82597c'
    c.lineWidth = 13
    c.beginPath()
    c.moveTo(s * 1080, -120)
    c.bezierCurveTo(s * 960, 90, s * 760, 240, s * 420, 330)
    c.stroke()
    c.lineWidth = 7
    c.beginPath()
    c.moveTo(s * 960, 60)
    c.quadraticCurveTo(s * 840, -60, s * 880, -240)
    c.moveTo(s * 760, 215)
    c.quadraticCurveTo(s * 640, 130, s * 560, 160)
    c.stroke()
    const leaves: [number, number, number, number, string][] = [
      [965, -70, 74, 0.6, '#c4524a'], [850, 60, 66, -0.5, '#cc8a42'], [905, -215, 58, 0.2, '#a53f66'], [845, 185, 76, 2.4, '#c4524a'],
      [720, 250, 60, 2.9, '#a53f66'], [625, 215, 50, -1.0, '#cc8a42'], [500, 275, 40, 2.2, '#c4524a'],
      [530, 150, 40, -1.4, '#a53f66'], [900, -400, 44, 1.5, '#c4524a'], [780, -760, 50, 2, '#a53f66'], [560, -1010, 44, 0.8, '#c4524a'],
    ]
    for (const [x, y, size, turn, color] of leaves) {
      c.fillStyle = c.strokeStyle = color
      drawLeaf(c, s * x, y, size, s * turn)
    }
  }
}

export const autumnCourtyard: SceneDef = {
  ...base,
  name: 'Autumn Courtyard',
  mood: 'Dusk in a walled garden as the maples drop their leaves. Wistful and still.',
  sky: ['#33296a', '#f0945c', '#c97860'],
  fog: ['#b8708a', 0.013],
  hemi: ['#a898ee', '#b07868', 1.45],
  key: {
    color: '#ffa766', power: 2.2, area: 9,
    pos: [Math.sin(SUN.turn) * Math.cos(SUN.light) * 10, Math.sin(SUN.light) * 10, -Math.cos(SUN.turn) * Math.cos(SUN.light) * 10],
  },
  exposure: 1.1,
  bloom: [0.4, 0.55, 1],
  floor: 0.26,
  outline: ['#2a1530', 0.011],
  table: {
    shape: 'round', felt: '#4b3560', rim: '#a24a30', leg: '#7a3a34', line: '#f0c987', trim: '#c08a45', studs: '#e0ad5a',
    chips: ['#d9552c', '#4a5aa8', '#7f8c44', '#efe2c8', '#7c2c50'], chipMark: '#f6e9cf', shoe: '#7a3a34', tray: '#8a4434', paint: paintFelt,
  },
  dealer: {
    head: 'mask', hat: 'straw', skin: '#f6efe4', cloth: '#4d5a9c', accent: '#d9652e', hair: '#2a1a24', eye: '#a8642c',
    expression: 'weary', outfit: 'robe', neck: 'scarf', shirt: '#f0e2cc', gloves: '#e9c9a8',
  },
  cardBack: '#a5353a',
  cardArt: c => {
    drawLeaf(c, 0, 20, 135, 0)
    for (const [x, y, turn] of [[-130, -225, -0.6], [130, 225, 2.5]]) drawLeaf(c, x, y, 42, turn)
    c.lineWidth = 6
    c.beginPath()
    c.arc(0, 0, 178, 0, PI * 2)
    c.stroke()
  },
  build: k => {
    // Turn the shadow map about the sun's line. Lined up with the horizon, its cells run almost along the
    // edge of the table's shadow in front of the seat, and the edge comes out in long steps.
    k.keyLight.shadow.camera.up.set(Math.cos(SUN.turn) * 0.7, 1, Math.sin(SUN.turn) * 0.7).normalize()

    ground(k, paving(k, '#b99a88'), LOW)
    k.batch(() => {
      terrace(k)
      const {side, back, front} = WALL
      const deep = front - back
      // The wall steps up round the gate.
      const [left, right] = [GATE.x - 1.78, GATE.x + 1.78]
      wall(k, side + left, (left - side) / 2, back, 0)
      wall(k, right - left, GATE.x, back + 0.06, 0, {gate: 0, high: 2.95})
      wall(k, side - right, (side + right) / 2, back, 0, {windows: [-1.21]})
      wall(k, deep, -side, (front + back) / 2, PI / 2, {windows: [2.2, -2.6]})
      wall(k, deep, side, (front + back) / 2, -PI / 2, {windows: [-2.6, 2.4]})

      // Stepping stones from the terrace to the gate.
      for (let i = 0; i < 6; i++) {
        const t = i / 5
        k.cyl(0.36, 0.38, 0.06, i % 2 ? '#a08f98' : '#ae9c9f', -1.45 + (GATE.x + 1.45) * t + (i % 2 ? 0.14 : -0.12), LOW + 0.02, -3.75 - t * 4, {seg: 8, ry: i, line: 0.6, cast: false}).scale.set(1 + (i % 3) * 0.12, 1, 0.8)
      }

      maple(k, -5.1, -5.3, 4.9, [RED, EMBER, RED, WINE], {turn: 0.4, tiers: 8})
      maple(k, 7, -6.3, 4.6, [EMBER, GOLD, RED], {turn: 2})
      maple(k, -7, -0.6, 4.4, [GOLD, EMBER, GOLD], {turn: 1})
      // One tree stands outside, framed by the gate, and two look over the walls.
      maple(k, -5.1, -13.2, 3.5, [GOLD, '#f4c65a'], {cast: false, tiers: 6, size: 0.24})
      for (const [x, z, r] of [[-3.6, -12, 0.6], [-6.6, -12.6, 0.8], [-4.4, -15.5, 0.9]]) bush(k, x, z, r, '#8a7a4c')
      maple(k, 11.2, -3, 5, [RED, WINE], {cast: false, size: 0.34})
      maple(k, -11.4, -5.6, 5.4, [WINE, RED], {cast: false, size: 0.36})

      stoneLantern(k, -3.05, -3.7)
      stoneLantern(k, 2.45, -4.6)
      stoneLantern(k, -6.3, -3.1, 0.8)

      // Moss at the feet of the trees and walls, with clipped bushes and a few stones.
      for (const [x, z, w, d] of [[-5.1, -5.2, 1.5, 1.0], [7, -6.2, 1.4, 1.1], [-7, -0.6, 1.2, 1.4], [4, 0.1, 1.05, 0.95], [0.6, -7.6, 1.7, 0.55], [7.8, 0.6, 0.6, 1.8], [-7.9, 2.6, 0.6, 1.5]]) mound(k, x, z, w, d, 0.1, '#7d7f45')
      for (const [x, z, r, c] of [[-0.9, -7.45, 0.42, '#7a8048'], [1.9, -7.4, 0.55, '#6c7448'], [3.1, -7.5, 0.42, '#8a8a4c'], [-6.9, -7.2, 0.55, '#6c7448'], [7.7, -1.6, 0.5, '#6c7448'], [7.75, -0.5, 0.42, '#7a8048'], [-7.8, -3, 0.5, '#6c7448'], [-7.7, 1.2, 0.45, '#7a8048'], [7.7, 1.7, 0.5, '#8a8a4c']] as const) bush(k, x, z, r, c)
      for (const [x, z, r] of [[0.7, -7.35, 0.3], [4.3, -7.3, 0.36], [-4.2, -5, 0.26], [6.2, -5.7, 0.3], [-7.5, -1.7, 0.32], [4.9, 0.5, 0.2]]) boulder(k, x, z, r)

      bridge(k)
      bench(k)
      beyond(k)
      country(k)

      // Leaves drift against the walls, lie thick under the trees, and are strewn thinly over the stone.
      litter(k, 120, () => [(k.rand() - 0.5) * 16, -7.75 + k.rand() ** 2 * 1.6], 0.12)
      litter(k, 60, () => [(k.rand() < 0.5 ? -1 : 1) * (8.1 - k.rand() ** 2 * 1.4), -7 + k.rand() * 10], 0.12)
      for (const [x, z] of [[-5.1, -5.2], [6.6, -5.9], [-6.6, -0.6], [3.7, 0], [3, -1]]) {
        litter(k, 55, () => {
          const a = k.rand() * 6.3
          const r = Math.sqrt(k.rand()) * 2
          const [px, pz] = [x + Math.cos(a) * r, z + Math.sin(a) * r]
          // Not on the water.
          return Math.hypot(px - POND.x, pz - POND.z) < POND.r + 0.3 ? [x + r * 0.3, z + 0.4] : [px, pz]
        }, 0.11)
      }
      litter(k, 85, () => {
        const a = k.rand() * 6.3
        const r = 1.25 + k.rand() * 3.3
        const [px, pz] = [Math.cos(a) * r, Math.sin(a) * r - 0.4]
        return [px, pz, r < 3.25 ? 0 : LOW]
      }, 0.09)
    })
    pond(k)
    bough(k)
    geese(k)
    falling(k, 64)
    foxDealer(k)
    tableTop(k)
  },
}
