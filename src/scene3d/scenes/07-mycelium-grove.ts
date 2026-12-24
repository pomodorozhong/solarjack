import * as THREE from 'three'
import type {Col, Kit, SceneDef, Vec} from '../kit.ts'
import {TOP} from '../layout.ts'
import {loft, sweep, tube, type Ring} from '../shapes.ts'
import {edgeOf} from '../table.ts'
import {PI, base, ground} from './props.ts'

// The idea: the whole grove is one organism. Threads run from the feet of the giant mushrooms to the
// table, which is itself a mushroom, and light travels along them to where the game is played.

const BONE = '#e6d8c4'
const STEM = '#b7a3cc'
const RASPBERRY = '#c23a6e'
const MOSS = '#2f6a58'

/** A kind of mushroom: its cap, the light under it, the paler light of its spots. `lip` and `blush` are the bands where that light shows through the edge of a big cap. */
type Kind = {cap: THREE.Material; lip: THREE.Material; blush: THREE.Material; gill: THREE.Material; rib: Col; spot: THREE.Material}

/** Radial strips under a cap, facing down and rising towards the stem. */
const gillStrips = (inner: number, outer: number, rise: number, count: number, width: number): THREE.BufferGeometry => {
  const positions: number[] = []
  const normals: number[] = []
  for (let i = 0; i < count; i++) {
    const a = (i / count) * PI * 2
    const half = (PI / count) * width
    const at = (r: number, turn: number) => [Math.cos(a + turn) * r, (rise * (outer - r)) / (outer - inner), Math.sin(a + turn) * r]
    const [a0, a1, b0, b1] = [at(inner, -half), at(inner, half), at(outer, -half), at(outer, half)]
    positions.push(...a0, ...b0, ...b1, ...a0, ...b1, ...a1)
    for (let n = 0; n < 6; n++) normals.push(0, -1, 0)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  return geometry
}

/** Spots are many and small, so they are drawn with few faces. */
const dab = (fine = true) => new THREE.SphereGeometry(1, fine ? 14 : 8, fine ? 8 : 4)

/** A cap with a rolled lip. Its lip is at y = 0 and its side is a quarter of an ellipse, so spots can sit on it. */
const capShape = (r: number, high: number, seg = 32): THREE.BufferGeometry => {
  const rings: Ring[] = [[0.03 * r, 0.86 * r, 0.86 * r], [-0.045 * r, 0.94 * r, 0.94 * r], [0, r, r]]
  for (const p of [0.25, 0.55, 0.85, 1.15, 1.4, 1.56]) rings.push([Math.sin(p) * high, Math.cos(p) * r, Math.cos(p) * r])
  return loft(rings, {power: 2, seg, steps: seg > 24 ? 3 : seg > 14 ? 2 : 1, open: true})
}

/** The part of a shape whose rows start between two heights. It shares the shape's corners, so no seam shows. */
const slice = (shape: THREE.BufferGeometry, from: number, to: number): THREE.BufferGeometry => {
  const {position, normal} = shape.attributes
  const index = shape.index!.array
  const kept: number[] = []
  for (let i = 0; i < index.length; i += 3) {
    const corners = [index[i], index[i + 1], index[i + 2]]
    const low = Math.min(...corners.map(n => position.getY(n)))
    if (low >= from && low < to) kept.push(...corners)
  }
  const part = new THREE.BufferGeometry()
  part.setAttribute('position', position)
  part.setAttribute('normal', normal)
  part.setIndex(kept)
  return part
}

type CapOpt = {parent?: THREE.Object3D; line?: number; cast?: boolean; spots?: number; ribs?: number}

const cap = (k: Kit, kind: Kind, x: number, y: number, z: number, r: number, high: number, o: CapOpt = {}) => {
  const {parent, line = 1, cast = true, spots = 9, ribs = 28} = o
  const plain = {parent, outline: false, cast: false}
  const shape = capShape(r, high, r > 0.3 ? 36 : r > 0.1 ? 20 : 14)
  if (r < 0.9) k.add(shape, kind.cap, x, y, z, {parent, line, cast})
  else {
    // The hero caps carry three flat tones: a bright lip, a blush above it, and the dark crown.
    const bare = {parent, outline: false, cast}
    k.add(slice(shape, high * 0.44, high * 2), kind.cap, x, y, z, bare).add(k.outline(shape, line))
    k.add(slice(shape, high * 0.16, high * 0.44), kind.blush, x, y, z, bare)
    k.add(slice(shape, -high, high * 0.16), kind.lip, x, y, z, bare)
  }
  k.add(gillStrips(r * 0.08, r * 0.89, r * 0.16, ribs, 1.01), kind.gill, x, y + r * 0.02, z, plain)
  k.add(gillStrips(r * 0.12, r * 0.9, r * 0.15, ribs, 0.42), k.mat(kind.rib), x, y + r * 0.005, z, {...plain, receive: false})
  for (let i = 0; i < spots; i++) {
    // Turning by the golden angle spreads them without rows.
    const a = i * 2.4 + x
    const p = 0.28 + ((i * 0.37) % 1) * 1.05
    const size = r * (0.06 + ((i * 0.61) % 1) * 0.075)
    const out = new THREE.Vector3((Math.cos(p) / r) * Math.cos(a), Math.sin(p) / high, (Math.cos(p) / r) * Math.sin(a)).normalize()
    const spot = k.add(dab(r > 0.3), kind.spot, x + Math.cos(p) * r * Math.cos(a), y + Math.sin(p) * high, z + Math.cos(p) * r * Math.sin(a), plain)
    spot.scale.set(size, size * 0.28, size)
    spot.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), out)
  }
}

/** A mushroom taller than a person: a leaning stem with a flared foot and toes, a skirt, a gilled cap and hanging threads. */
const giant = (k: Kit, kind: Kind, x: number, z: number, h: number, r: number, o: {high?: number; lean?: number; far?: boolean; drops?: number; aglow?: Col} = {}) => {
  const {high = r * 0.72, lean = 0.05, far = false, drops = 9, aglow} = o
  const w = 0.07 * h ** 0.8 + 0.05 * r
  const top = h - high
  const line = far ? 1.6 : 2.4
  const cast = !far
  const path: Vec[] = [[x + lean * h, 0.02, z], [x + lean * h * 0.8, 0.1 * h, z], [x + lean * h * 0.1, 0.45 * h, z], [x, top + r * 0.1, z]]
  const stem = tube(path, [w * 2.1, w * 1.3, w * 0.9, w * 0.8], 18, 6)
  // Light from the gills falls on the stem and skirt in flat steps: full close under the cap, half below, then none.
  const under = (c: Col, power: number) => (aglow === undefined ? k.mat(c) : k.mat(c, {emissive: aglow, power}))
  if (aglow === undefined) k.add(stem, STEM, 0, 0, 0, {line, cast})
  else {
    const bare = {outline: false, cast}
    k.add(slice(stem, top - r * 0.62, h), under(STEM, 0.5), 0, 0, 0, bare).add(k.outline(stem, line))
    k.add(slice(stem, top - r * 1.05, top - r * 0.62), under(STEM, 0.24), 0, 0, 0, bare)
    k.add(slice(stem, -h, top - r * 1.05), STEM, 0, 0, 0, bare)
  }
  cap(k, kind, x, top, z, r, high, {line, cast, spots: far ? 7 : 13, ribs: far ? 22 : 40})
  if (far) return
  const foot = lean * h
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * PI * 2 + x
    const reach = w * (2.6 + k.rand() * 1.2)
    const at = (s: number, y: number): Vec => [x + foot + Math.cos(a + (s - 1) * 0.12) * reach * s, y, z + Math.sin(a + (s - 1) * 0.12) * reach * s]
    k.add(tube([at(0.4, w), at(0.75, w * 0.35), at(1.2, 0.01)], [w * 0.55, w * 0.36, w * 0.1], 8, 4), STEM, 0, 0, 0, {line: 1.4, cast: false})
  }
  // The skirt left behind when the cap opened, with a frilled edge.
  const ringY = top - r * 0.2
  k.add(loft([[ringY - w * 0.9, w * 2, w * 2], [ringY - w * 0.35, w * 1.35, w * 1.35], [ringY, w * 0.85, w * 0.85]], {power: 2, seg: 24, steps: 3}), under(BONE, 0.5), x, 0, z, {line: 1.4, cast: false})
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * PI * 2
    k.ball(w * 0.42, under(BONE, 0.5), x + Math.cos(a) * w * 1.72, ringY - w * 0.98, z + Math.sin(a) * w * 1.72, {line: 1, cast: false})
  }
  // Streaks that break up the length of the stem.
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4
    const y = h * (0.12 + ((i * 0.37) % 1) * 0.42)
    const bend = x + foot * Math.max(0, 1 - y / (h * 0.5)) ** 1.6
    const streak = k.ball(1, '#8d78ab', bend + Math.cos(a) * w * 0.98, y, z + Math.sin(a) * w * 0.98, {outline: false, cast: false})
    streak.scale.set(w * 0.14, h * 0.05, w * 0.14)
  }
  for (let i = 0; i < drops; i++) {
    const a = i * 2.4 + z
    const long = r * (0.16 + ((i * 0.61) % 1) * 0.42)
    const [dx, dz] = [x + Math.cos(a) * r * 0.92, z + Math.sin(a) * r * 0.92]
    k.cyl(0.006, 0.006, long, kind.gill, dx, top - long / 2, dz, {seg: 5, outline: false, cast: false})
    k.add(dab(), kind.spot, dx, top - long, dz, {outline: false, cast: false}).scale.setScalar(0.028)
  }
}

/** A mushroom between ankle and chest height. */
const sprout = (k: Kit, kind: Kind, x: number, z: number, h: number, o: {parent?: THREE.Object3D; y?: number; lean?: number; fat?: number; line?: number} = {}) => {
  const {parent, y = 0, lean = 0, fat = 1, line = Math.min(1, 0.35 + h * 0.8)} = o
  const r = h * 0.38 * fat
  // On the ground the shadows of the smallest are lost among the ferns.
  const cast = h > 0.32 || y > 0
  const w = h * 0.075 * (0.6 + fat * 0.4)
  const high = r * (0.95 - fat * 0.2)
  const top = y + h - high
  k.add(tube([[x + lean, y, z], [x + lean * 0.3, y + h * 0.4, z], [x, top + r * 0.1, z]], [w * 1.6, w, w * 0.85], h > 0.4 ? 10 : 8, h > 0.4 ? 4 : 3), BONE, 0, 0, 0, {parent, line, cast})
  cap(k, kind, x, top, z, r, high, {parent, line, cast, spots: h > 0.12 ? 6 : 3, ribs: 16})
}

/** One arching frond with leaflets either side, seen from both faces, and the rib they grow from. */
const frondShape = (): {leaves: THREE.BufferGeometry; rib: THREE.BufferGeometry} => {
  const positions: number[] = []
  const rib: number[] = []
  const at = (t: number): Vec => [t * 0.8, Math.sin(t * 2.2) * 0.72, 0]
  const count = 8
  for (let i = 1; i <= count; i++) {
    const [a, mid, b] = [at((i - 0.75) / count), at((i - 0.3) / count), at((i + 0.1) / count)]
    const wide = Math.sin((i / (count + 1)) * PI) ** 0.7 * 0.19
    for (const side of [-1, 1]) {
      // A broad leaflet: from the rib out to its shoulders, then to a tip that points along the frond.
      const low: Vec = [mid[0] - 0.012, mid[1] - 0.004, side * wide * 0.55]
      const high: Vec = [b[0] + 0.03, b[1] - 0.01, side * wide * 0.5]
      const tip: Vec = [b[0] + 0.05, b[1] - 0.03, side * wide]
      for (const [p, q, r] of [[a, b, high], [a, high, low], [low, high, tip]]) positions.push(...p, ...q, ...r, ...q, ...p, ...r)
    }
  }
  for (let i = 0; i < 8; i++) {
    const [a, b] = [at(i / 8), at((i + 1) / 8)]
    const [a0, a1, b0, b1] = [a, a, b, b].map(([x, y], n): Vec => [x, y + 0.004, (n % 2 ? 0.014 : -0.014) * (1 - (n < 2 ? i : i + 1) / 10)])
    // Its underside hangs lower, so that the rib shows from below as well.
    const [c0, c1, d0, d1] = [a0, a1, b0, b1].map(([x, y, z]): Vec => [x, y - 0.008, z])
    rib.push(...a0, ...a1, ...b1, ...a0, ...b1, ...b0, ...c0, ...d1, ...c1, ...c0, ...d0, ...d1)
  }
  // Both faces are lit as if they looked up, or half the leaflets would go dark at random.
  const shape = (points: number[]) => {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(points.map((_, i) => [0.2, 0.98, 0][i % 3]), 3))
    return geometry
  }
  return {leaves: shape(positions), rib: shape(rib)}
}

const fern = (k: Kit, x: number, z: number, s: number, c: Col) => {
  const {leaves, rib} = frondShape()
  for (let i = 0; i < 7; i++) {
    const o = {ry: (i / 7) * PI * 2 + x * 3, outline: false, cast: false}
    const size = s * (0.8 + k.rand() * 0.4)
    k.add(leaves, i % 2 ? c : '#2f7a66', x, 0.02, z, o).scale.setScalar(size)
    k.add(rib, '#22504e', x, 0.02, z, o).scale.setScalar(size)
  }
}

/** A young fern still rolled up. */
const fiddlehead = (k: Kit, x: number, z: number, h: number, turn: number) => {
  const points: Vec[] = [[0, 0, 0], [0.03 * h, 0.45 * h, 0], [0, 0.8 * h, 0]]
  for (let i = 0; i < 8; i++) {
    const a = PI - i * 0.85
    const r = 0.17 * h * (1 - i * 0.1)
    points.push([0.17 * h + Math.cos(a) * r, 0.84 * h + Math.sin(a) * r, 0])
  }
  k.add(tube(points, points.map((_, i) => h * 0.032 * (1 - i * 0.05)), 7, 3), '#4b9a78', x, 0, z, {ry: turn, line: 0.6})
}

/** A shelf of fungus growing out of a trunk, facing `turn`. */
const bracket = (k: Kit, kind: Kind, x: number, y: number, z: number, r: number, parent?: THREE.Object3D) => {
  k.add(loft([[-0.05 * r, 0.9 * r, 0.7 * r], [0, r, 0.8 * r], [0.16 * r, 0.8 * r, 0.62 * r], [0.26 * r, 0.3 * r, 0.24 * r]], {power: 2, seg: 20, steps: 2}), kind.cap, x, y, z, {parent, line: 0.7, cast: false}).scale.y = 1.7
  k.add(gillStrips(0.05 * r, 0.86 * r, 0.001, 14, 1.01), kind.gill, x, y - 0.09 * r, z, {parent, outline: false, cast: false}).scale.z = 0.78
}

/** A crooked line over the ground from one place to another. */
const wander = (k: Kit, from: [number, number], to: [number, number], loose: number): Vec[] => {
  const steps = Math.max(3, Math.round(Math.hypot(to[0] - from[0], to[1] - from[1]) * 1.6))
  return Array.from({length: steps + 1}, (_, i) => {
    const t = i / steps
    const off = Math.sin(t * PI) ** 0.5 * loose
    return [from[0] + (to[0] - from[0]) * t + (k.rand() - 0.5) * off, 0.016, from[1] + (to[1] - from[1]) * t + (k.rand() - 0.5) * off]
  })
}

/** A thread of mycelium that splits as it goes. */
const thread = (k: Kit, c: THREE.Material, path: Vec[], r: number, depth = 2) => {
  k.add(tube(path, path.map((_, i) => r * (1 - (0.6 * i) / path.length)), 5, 3), c, 0, 0, 0, {outline: false, cast: false})
  if (!depth) return
  for (let i = 1; i < path.length - 1; i++) {
    const [x, , z] = path[i]
    const heading = Math.atan2(path[i + 1][2] - z, path[i + 1][0] - x) + (i % 2 ? 1 : -1) * (0.5 + k.rand() * 0.6)
    const reach = (0.5 + k.rand() * 0.9) * (depth === 2 ? 1 : 0.55)
    thread(k, c, wander(k, [x, z], [x + Math.cos(heading) * reach, z + Math.sin(heading) * reach], 0.28), r * 0.6, depth - 1)
  }
}

/** A mushroom for the card backs. */
const cardArt = (c: CanvasRenderingContext2D) => {
  c.lineWidth = 9
  c.beginPath()
  c.moveTo(-135, 20)
  c.bezierCurveTo(-130, -170, 130, -170, 135, 20)
  c.quadraticCurveTo(0, 58, -135, 20)
  c.fill()
  c.beginPath()
  c.moveTo(-26, 52)
  c.quadraticCurveTo(-18, 120, -44, 178)
  c.quadraticCurveTo(0, 196, 44, 178)
  c.quadraticCurveTo(18, 120, 26, 52)
  c.fill()
  // Threads spreading from the foot, and spores above the cap.
  for (const s of [-1, 1]) {
    for (const [x, y] of [[150, 215], [105, 255], [40, 262]]) {
      c.beginPath()
      c.moveTo(s * 30, 180)
      c.quadraticCurveTo(s * x * 0.7, 190, s * x, y)
      c.stroke()
    }
    for (const [x, y, r] of [[150, -120, 9], [95, -185, 12], [30, -225, 8], [160, -210, 6]]) (c.beginPath(), c.arc(s * x, y, r, 0, PI * 2), c.fill())
  }
  c.globalCompositeOperation = 'destination-out'
  for (const [x, y, r] of [[-62, -38, 21], [10, -78, 25], [70, -26, 18], [2, -8, 13]]) (c.beginPath(), c.arc(x, y, r, 0, PI * 2), c.fill())
  c.globalCompositeOperation = 'source-over'
}

/** Growth rings and mycelium on the felt, fainter than the printed lines. */
const paintFelt = (c: CanvasRenderingContext2D) => {
  c.lineCap = 'round'
  c.strokeStyle = '#56306c'
  for (let i = 0; i < 9; i++) {
    c.lineWidth = i % 3 ? 5 : 14
    c.beginPath()
    for (let n = 0; n <= 90; n++) {
      const a = (n / 90) * PI * 2
      const r = 170 + i * 118 + Math.sin(a * 5 + i) * 13 + Math.sin(a * 3 - i * 2) * 11
      c.lineTo(Math.cos(a) * r, -405 + Math.sin(a) * r * 0.82)
    }
    c.stroke()
  }
  c.strokeStyle = '#8a4a92'
  const grow = (x: number, y: number, a: number, long: number, width: number, seed: number) => {
    if (width < 1.4) return
    const [nx, ny] = [x + Math.cos(a) * long, y + Math.sin(a) * long]
    c.lineWidth = width
    c.beginPath()
    c.moveTo(x, y)
    c.quadraticCurveTo((x + nx) / 2 + Math.sin(seed) * 24, (y + ny) / 2 + Math.cos(seed) * 24, nx, ny)
    c.stroke()
    grow(nx, ny, a + 0.32 + Math.sin(seed * 3) * 0.2, long * 0.82, width * 0.7, seed + 1.3)
    grow(nx, ny, a - 0.36 + Math.sin(seed * 5) * 0.2, long * 0.78, width * 0.66, seed + 2.7)
  }
  // In from the rail at the sides, away from the cards.
  for (const [x, y, a] of [[-1080, -250, 0.15], [-930, 180, -0.35], [1080, -120, 3.0], [900, 230, -2.7], [-700, -1000, 1.2], [700, -1050, 1.9]]) grow(x, y, a, 150, 8, x * 0.01)
}

export const myceliumGrove: SceneDef = {
  ...base,
  name: 'Mycelium Grove',
  mood: 'A night forest of giant glowing mushrooms. Dreamy, strange, alive.',
  sky: ['#0d0a2a', '#33246e', '#1a1840'],
  fog: ['#33246e', 0.045],
  hemi: ['#8f90e6', '#2f5a5c', 1.05],
  // A lamp just under the cap of the giant on the player's left.
  key: {color: '#c4f3ff', power: 32, pos: [-3.3, 4.2, 1], spot: true, step: true},
  bloom: [0.45, 0.45, 1],
  floor: 0.24,
  outline: ['#120726', 0.012],
  table: {
    shape: 'round', felt: '#3a1d50', rim: RASPBERRY, leg: '#cdbba8', trim: '#9c8494', line: '#a8f0dc',
    chips: ['#2f9a90', '#8a5ac8', '#e2d3b4', RASPBERRY, '#2c1a44'], chipMark: '#f4ead6',
    shoe: '#5b4038', tray: '#5b4038', paint: paintFelt,
  },
  dealer: {
    head: 'mask', hat: 'none', outfit: 'robe', expression: 'calm', skin: '#f0e4d0', cloth: '#6b4aa6',
    accent: '#d2487c', hair: '#111', eye: '#7ff5d0', shirt: '#f0e4d0', metal: '#ffc46a',
  },
  cardBack: '#1c6a70',
  cardArt,
  build: k => {
    // Narrow enough to pass the trunk it hangs beside, where the cone's edge would draw a pale hill.
    if (k.keyLight instanceof THREE.SpotLight) k.keyLight.angle = 0.92
    // The light under each kind of cap, which breathes slowly in its own time.
    const breath: {material: THREE.MeshBasicMaterial; full: THREE.Color; phase: number}[] = []
    const lit = (c: Col, power: number, phase: number) => {
      const material = k.glow(c, power)
      breath.push({material, full: material.color.clone(), phase})
      return material
    }
    const skin = (c: Col, emissive: Col, power: number, gain = 1) => ({
      cap: k.mat(c, {emissive, power}),
      blush: k.mat(c, {emissive, power: power * (1 + 0.8 * gain)}),
      lip: k.mat(c, {emissive, power: power * (1 + 2 * gain)}),
    })
    const teal: Kind = {...skin('#1f8f9c', '#0b5f70', 0.55), gill: lit('#2fe6cf', 1.15, 0), rib: '#137f86', spot: lit('#b8fff0', 1.25, 0)}
    const pink: Kind = {...skin('#b03a94', '#7a1468', 0.5, 1.3), gill: lit('#ff58c8', 1.15, 2), rib: '#a22a86', spot: lit('#ffd0f2', 1.25, 2)}
    const violet: Kind = {...skin('#8450c8', '#3c1a8c', 0.5, 2), gill: lit('#8f7bff', 1.2, 4), rib: '#4a38b0', spot: lit('#dcd4ff', 1.2, 4)}
    const amber: Kind = {...skin('#e08a3c', '#a8480c', 0.6), gill: lit('#ffb04a', 1.5, 1), rib: '#c06a20', spot: lit('#fff0c0', 1.4, 1)}
    const kinds = [teal, pink, violet]
    const web = lit('#3fd8c4', 0.9, 0.6)
    const webPink = lit('#e45ac0', 0.9, 2.6)

    const routes: Vec[][] = []
    k.batch(() => {
      ground(k, '#2c6258')

      // Whole mushrooms either side of the dealer, then the canopy giants whose caps show when the player looks up.
      giant(k, teal, -3.25, -5.1, 2.35, 1.12)
      giant(k, pink, 3.7, -5.4, 2.85, 1.3, {lean: -0.05})
      giant(k, violet, -5.3, -2.9, 2.6, 1.05, {high: 1.0, lean: -0.04})
      giant(k, teal, 5.6, -2.7, 2.35, 1.0, {high: 0.95})
      giant(k, violet, -5.6, -9.4, 3.7, 1.5, {lean: 0.03})
      giant(k, violet, 6.9, -8.6, 3.3, 1.45, {high: 1.3})
      giant(k, teal, -4.4, 0.35, 5.2, 2.3, {lean: -0.05, drops: 16})
      giant(k, pink, 5.4, 0.1, 5.4, 2.2, {lean: 0.05, drops: 16})
      giant(k, violet, 0.2, -14, 10.3, 4.2, {high: 2.6, lean: 0, drops: 22, aglow: '#6a48e0'})
      for (const [x, z, h, r, n] of [[-9.5, -13, 5, 2, 1], [2.9, -12, 2.7, 1.1, 0], [-2.7, -12.5, 3, 1.2, 1], [10, -14, 5.4, 2.1, 0], [-11, -6, 4, 1.7, 0], [11.5, -6, 4.2, 1.7, 1], [5.4, -17, 6, 2.2, 1], [-6.6, -18, 6.4, 2.4, 0], [-10.5, -0.5, 3.6, 1.5, 1], [10.5, -0.2, 3.6, 1.5, 2]]) {
        giant(k, kinds[n], x, z, h, r, {far: true})
      }

      const bark = k.mat('#54438c', {emissive: '#2b2168', power: 0.3})
      // Old trees between them, with roots, shelves of fungus and boughs that meet overhead.
      for (const [x, z, w] of [[-8.2, -10.5, 0.7], [8.8, -11, 0.75], [-4.4, -13.5, 0.6], [4.6, -14.5, 0.65], [-8.4, -4.6, 0.65], [8.6, -4.2, 0.6], [-7.6, 0.8, 0.7], [7.9, 1, 0.65], [-13, -16, 0.9], [13, -17, 0.9], [-1.9, -19, 0.7], [2.4, -20, 0.8], [-14, -4, 0.8], [14, -5, 0.8]]) {
        const o = {cast: false, line: 1.8}
        const side = x < 0 ? 1 : -1
        k.add(tube([[x, 0, z], [x + side * 0.1, 1.2, z], [x - side * 0.2, 5, z], [x + side * 0.3, 11, z], [x, 16, z]], [w * 1.7, w, w * 0.8, w * 0.75, w * 0.6], 12, 4), bark, 0, 0, 0, o)
        k.add(tube([[x, 5.6, z], [x + side * 1.5, 8, z + 0.6], [x + side * 3.6, 9, z + 1.6]], [w * 0.5, w * 0.3, w * 0.08], 8, 4), bark, 0, 0, 0, o)
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * PI * 2 + z
          k.add(tube([[x + Math.cos(a) * w, 0.8 * w, z + Math.sin(a) * w], [x + Math.cos(a) * w * 1.9, 0.25 * w, z + Math.sin(a) * w * 1.9], [x + Math.cos(a + 0.2) * w * 3, 0, z + Math.sin(a + 0.2) * w * 3]], [w * 0.4, w * 0.24, w * 0.06], 7, 3), bark, 0, 0, 0, o)
        }
        // Turn the shelves towards the seat. Trees far off are too faint to carry any.
        if (z < -12) continue
        const turn = Math.atan2(1.3 - z, -x)
        for (let i = 0; i < 3; i++) {
          const a = turn + ((i % 2) - 0.5) * 0.9
          bracket(k, kinds[(i + Math.round(w * 20)) % 3], x + Math.cos(a) * w * 0.85, 1.1 + i * 0.6, z + Math.sin(a) * w * 0.85, 0.5 - i * 0.07)
        }
      }
      // Foliage high up, and banks of earth that hide where the ground ends.
      for (let i = 0; i < 22; i++) {
        const a = PI * (-0.08 + (i / 21) * 1.16)
        const bank = k.ball(1, '#2b2a5e', Math.cos(a) * 21, -0.4, -Math.sin(a) * 21, {outline: false, cast: false})
        bank.scale.set(4, 2.2 + (i % 3) * 0.7, 3)
        const leaves = k.ball(1, '#241c50', Math.cos(a) * 14, 12 + (i % 4) * 0.9, -Math.sin(a) * 15, {cast: false, line: 2})
        leaves.scale.set(3, 1.5, 2.4)
      }

      // The floor: moss in patches and mounds, stones, ferns and curled shoots.
      for (let i = 0; i < 46; i++) {
        const a = k.rand() * PI * 2
        const far = 1.5 + k.rand() * 7
        const patch = k.add(new THREE.CircleGeometry(0.35 + k.rand() * 0.75, 11), i % 3 ? '#387a68' : '#22504e', Math.cos(a) * far, 0.004 + i * 0.0001, -2 + Math.sin(a) * far, {rx: -PI / 2, rz: k.rand() * 3, outline: false, cast: false})
        patch.scale.y = 0.5 + k.rand() * 0.4
      }
      const clear = (x: number, z: number, room = 1.75) => Math.hypot(x / 1.1, z + 0.6) > room
      for (let i = 0; i < 64; i++) {
        const x = (k.rand() - 0.5) * 13
        const z = 0.9 - k.rand() * 8
        if (!clear(x, z)) continue
        const r = 0.12 + k.rand() * 0.3
        if (i % 3) k.add(dab(), i % 2 ? MOSS : '#3d8064', x, 0, z).scale.set(r * 1.3, r * 0.55, r)
        else {
          // Stones lie flat and half sunk, with moss on top and a smaller one beside them.
          k.add(new THREE.DodecahedronGeometry(r * 0.46, 0), '#5d5688', x, r * 0.08, z, {ry: i, line: 0.8}).scale.set(1.25, 0.72, 1)
          for (const [dx, y, dz, size] of [[0.05, 0.27, -0.06, 0.38], [-0.24, 0.2, 0.12, 0.25]]) {
            k.add(dab(), '#3d8064', x + dx * r, y * r, z + dz * r, {ry: i, line: 0.5, cast: false}).scale.set(size * r, size * r * 0.42, size * r * 0.8)
          }
          k.add(new THREE.DodecahedronGeometry(r * 0.22, 0), '#5d5688', x - r * 0.6, r * 0.05, z - r * 0.25, {ry: i * 2, line: 0.6}).scale.y = 0.75
        }
      }
      for (const [x, z, s] of [[-2.35, -0.35, 0.62], [2.3, -1.9, 0.6], [-2.2, -2.5, 0.75], [-3.7, -2, 0.8], [3.3, 0.35, 0.7], [4.2, -3.4, 0.9], [-1.75, -4.1, 0.8], [1.9, -4.3, 0.8], [-6.4, -5.2, 1], [6.2, -5.4, 1], [-3.1, 0.9, 0.7], [2.1, 0.95, 0.5]]) fern(k, x, z, s, s > 0.7 ? '#3f8f74' : '#4fa888')
      for (let i = 0; i < 26; i++) {
        const side = i % 2 ? 1 : -1
        const [x, z] = [side * (1.9 + k.rand() * 3.2), 0.6 - k.rand() * 5.6]
        if (clear(x, z)) fiddlehead(k, x, z, 0.35 + k.rand() * 0.55, side > 0 ? PI + k.rand() : k.rand())
      }
      // Mushrooms at every height between the giants and the moss, clear of the dealer's outline.
      for (let i = 0; i < 38; i++) {
        const side = i % 2 ? 1 : -1
        const z = 0.3 - k.rand() * 8.5
        const x = side * (1.75 + k.rand() * 4.6)
        if (clear(x, z, 1.95)) sprout(k, kinds[Math.floor(k.rand() * 3)], x, z, 0.18 + k.rand() ** 2 * 1.05, {lean: (k.rand() - 0.5) * 0.12, fat: 0.7 + k.rand() * 0.6})
      }

      // Threads from the giants' feet to the table, and stray ones in between.
      const feet: [number, number][] = [[-3.1, -4.7], [3.5, -5], [-5.1, -2.7], [5.3, -2.5], [-4.3, 0.2], [5.1, 0.1]]
      feet.forEach(([x, z], i) => {
        const a = Math.atan2(z + 0.4, x)
        const route = wander(k, [x, z], [Math.cos(a) * 0.5, -0.4 + Math.sin(a) * 0.5], 0.55)
        routes.push(route)
        thread(k, i % 2 ? webPink : web, route, 0.02)
      })
      for (const [x, z, to, tz, n] of [[-3.1, -5, -8, -7, 0], [3.7, -5.4, 8, -8, 1], [-3, -5.4, 2.5, -8, 0], [-5.3, -2.9, -8, 0.6, 0], [5.6, -2.7, 8, 0.8, 1], [3.7, -5.5, 0.4, -9, 1]]) thread(k, n ? webPink : web, wander(k, [x, z], [to, tz], 0.8), 0.018, 1)

      log(k, amber, teal)
      stump(k, amber, violet)
    })

    // Clumps that nod in the draught, each in its own time.
    const clumps: [number, number, Kind, number][] = [[-2.15, -2.9, pink, 1.05], [2.15, -3.1, teal, 1.15], [-4.1, -3.6, violet, 1], [2.75, -1.35, pink, 0.62], [4.5, -1.7, violet, 0.9], [-3.05, -1.0, teal, 0.75]]
    clumps.forEach(([x, z, kind, s], i) => {
      const g = new THREE.Group()
      g.position.set(x, 0, z)
      k.root.add(g)
      k.batch(() => {
        for (const [dx, dz, h] of [[0, 0, 0.95], [-0.24, 0.12, 0.62], [0.26, 0.08, 0.5], [0.08, 0.26, 0.3], [-0.12, -0.22, 0.72]]) sprout(k, kind, dx * s, dz * s, h * s, {parent: g, lean: -dx * 0.4 * s})
      }, g)
      k.tick(time => {
        g.rotation.z = Math.sin(time * 0.9 + i * 1.9) * 0.035
        g.rotation.x = Math.sin(time * 0.7 + i) * 0.025
      })
    })

    dressTable(k, teal, amber)
    dressDealer(k, amber, teal)

    // Lamps under the caps, out from their stems on the side towards the table. They fall in flat pools, or
    // the big caps would fade like airbrush. The last one is small and close to the cards, so it stays smooth.
    const lamps = [
      k.point('#4fe8d4', 5, -3.1, 1.15, -4.3, 2.6, {step: true}),
      k.point('#ff6acb', 5, 3.45, 1.5, -4.5, 3, {step: true}),
      k.point('#8f7cff', 4, -5.0, 1.25, -2.2, 2, {step: true}),
      k.point('#ff7ed0', 1.05, 4, 3.6, -0.3, 10),
      k.point('#ffb45a', 0.3, 0.7, 1.06, 0.06, 1.6),
    ]
    // The pink giant's lamp reaches the table and the dealer, where a pool's edge would cut across the cards.
    // Without decay it is nearly even that far out, and the bands alone shape it.
    lamps[3].decay = 0
    const powers = lamps.map(lamp => lamp.intensity)
    const swell = (time: number, phase: number) => 0.92 + Math.sin(time * 0.8 + phase) * 0.12
    // Light running along the threads to the table, as if the grove were passing word of the game.
    const beads = routes.flatMap((route, i) => {
      const curve = new THREE.CatmullRomCurve3(route.map(([x, , z]) => new THREE.Vector3(x, 0.03, z)))
      return [0, 0.5].map(start => ({curve, start: start + i * 0.13, mesh: k.ball(0.035, i % 2 ? pink.spot : teal.spot, 0, 0.03, 0, {outline: false, cast: false})}))
    })
    k.tick(time => {
      for (const {material, full, phase} of breath) material.color.copy(full).multiplyScalar(swell(time, phase))
      lamps.forEach((lamp, i) => (lamp.intensity = powers[i] * swell(time, [0, 2, 4, 2, 1][i])))
      for (const {curve, start, mesh} of beads) curve.getPoint((start + time * 0.07) % 1, mesh.position)
    })

    // Spores: a slow drift everywhere, a fall of them under the two nearest caps, and mist among the trunks.
    k.particles(170, '#b8fff0', 0.05, [0, 2, -5.6], [17, 4.4, 8], [0, 0.1, 0], {sway: 0.25, add: true})
    k.particles(90, '#ff9ae4', 0.045, [0, 2, -5.6], [17, 4.4, 8], [0, 0.07, 0], {sway: 0.3, add: true})
    k.particles(60, '#5ff5e0', 0.035, [-3.25, 0.85, -5.1], [1.9, 1.7, 1.9], [0, -0.16, 0], {sway: 0.1, add: true})
    k.particles(60, '#ff7ad6', 0.035, [3.7, 1, -5.4], [2.2, 2, 2.2], [0, -0.16, 0], {sway: 0.1, add: true})
    k.particles(80, '#7a68d8', 6, [0, 0.4, -12.5], [30, 0.9, 7], [0.12, 0, 0], {opacity: 0.075, sprite: 'puff'})
  },
}

/** A fallen trunk on the player's right, with shelves of fungus and a snail crossing it. */
const log = (k: Kit, amber: Kind, teal: Kind) => {
  const g = new THREE.Group()
  g.position.set(3.15, 0.3, -0.75)
  g.rotation.y = -0.95
  k.root.add(g)
  const o = {parent: g}
  k.batch(() => {
    k.add(tube([[-1.15, 0, 0], [-0.3, 0.02, 0.03], [0.6, 0, -0.02], [1.2, 0.03, 0]], [0.32, 0.29, 0.3, 0.27], 14, 4), '#5d4260', 0, 0, 0, o)
    for (const x of [-1.42, 1.42]) {
      k.cyl(0.25, 0.25, 0.02, BONE, x, 0.01, 0, {...o, rz: PI / 2, line: 0.6, cast: false})
      for (const r of [0.08, 0.15, 0.21]) k.add(new THREE.TorusGeometry(r, 0.008, 5, 22), '#9c7a78', x * 1.009, 0.01, 0, {...o, ry: PI / 2, outline: false, cast: false})
    }
    for (let i = 0; i < 11; i++) {
      const a = 0.5 + i * 0.48
      k.add(tube([[-1.05 + (i % 3) * 0.15, Math.sin(a) * 0.3, Math.cos(a) * 0.3], [0.1, Math.sin(a + 0.1) * 0.29, Math.cos(a + 0.1) * 0.29], [1.05 - (i % 4) * 0.12, Math.sin(a) * 0.29, Math.cos(a) * 0.29]], [0.008, 0.016, 0.008], 6, 4), '#3d2a48', 0, 0, 0, {...o, outline: false, cast: false})
    }
    for (const [x, s] of [[-0.75, 0.3], [0.1, 0.24], [0.85, 0.27]]) k.ball(s, MOSS, x, 0.2, 0, {...o, line: 0.7, cast: false}).scale.set(1.3, 0.5, 0.8)
    for (const [x, y, r] of [[-0.35, 0.1, 0.17], [-0.08, 0.0, 0.14], [0.45, 0.12, 0.16], [0.65, -0.04, 0.12]]) {
      bracket(k, amber, x, y, -0.29, r, g)
      bracket(k, amber, -x, y, 0.29, r, g)
    }
    for (const [x, h] of [[-0.95, 0.3], [-0.8, 0.2], [0.95, 0.26]]) sprout(k, teal, x, 0.05, h, {parent: g, y: 0.27})
    // The snail.
    k.add(tube([[0.12, 0.35, 0], [0.26, 0.345, 0], [0.4, 0.36, 0], [0.44, 0.44, 0]], [0.012, 0.036, 0.034, 0.028], 10, 4), '#e3c9b0', 0, 0, 0, {...o, line: 0.5})
    for (let i = 0; i < 9; i++) k.ball(0.082 - i * 0.006, i % 2 ? '#c8803c' : '#eab062', 0.27 + Math.cos(i * 0.9) * 0.045, 0.44 + Math.sin(i * 0.9) * 0.045, i * 0.007, {...o, outline: i < 5, line: 0.5, cast: i < 2}).scale.z = 0.72
    for (const z of [-0.02, 0.02]) {
      k.add(tube([[0.445, 0.45, z * 0.6], [0.475, 0.525, z * 1.6]], [0.006, 0.005], 6, 3), '#e3c9b0', 0, 0, 0, {...o, line: 0.3})
      k.ball(0.011, amber.spot, 0.476, 0.53, z * 1.65, {...o, outline: false, cast: false})
    }
  }, g)
}

/** A cut stump on the player's left, crowned with small lamps. */
const stump = (k: Kit, amber: Kind, violet: Kind) => {
  const [x, z] = [-2.75, 0.15]
  k.add(loft([[0.012, 0.56, 0.52], [0.12, 0.42, 0.4], [0.4, 0.34, 0.33], [0.56, 0.35, 0.34]], {power: 2.6, seg: 26}), '#5d4260', x, 0, z)
  k.cyl(0.31, 0.31, 0.02, BONE, x, 0.565, z, {seg: 24, line: 0.6, cast: false})
  for (const r of [0.09, 0.17, 0.25]) k.add(new THREE.TorusGeometry(r, 0.007, 5, 26), '#9c7a78', x, 0.576, z, {rx: PI / 2, outline: false, cast: false})
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9
    k.add(tube([[x + Math.cos(a) * 0.38, 0.26, z + Math.sin(a) * 0.36], [x + Math.cos(a) * 0.6, 0.08, z + Math.sin(a) * 0.58], [x + Math.cos(a + 0.2) * 0.95, 0, z + Math.sin(a + 0.2) * 0.9]], [0.09, 0.07, 0.02], 8, 4), '#5d4260', 0, 0, 0, {line: 0.8})
  }
  for (const [dx, dz, h] of [[0.02, -0.05, 0.42], [-0.14, 0.08, 0.27], [0.17, 0.06, 0.23], [0.1, 0.17, 0.14]]) sprout(k, amber, x + dx, z + dz, h, {y: 0.57, lean: -dx * 0.3})
  for (const [a, y, r] of [[-0.5, 0.4, 0.13], [-0.1, 0.27, 0.15], [-0.95, 0.24, 0.12]]) bracket(k, violet, x + Math.cos(a) * 0.36, y, z + Math.sin(a) * 0.36, r)
}

/** Turns the shared round table into a mushroom: spots on the rail, gills under it, roots at its foot. */
const dressTable = (k: Kit, teal: Kind, amber: Kind) => {
  const table = k.table!
  const o = {parent: table, cast: false}
  const edge = edgeOf('round')
  k.batch(() => {
    // The gills stand on a plain band that covers the blocks on the table's frame. They slope back at the top to stay under the rail's ink.
    k.add(sweep(edge, [[-0.03, 0.645], [-0.018, 0.65], [-0.018, 0.733]], {hard: true}), '#a58ca8', 0, 0, 0, {...o, outline: false})
    // Its sloping top is ink, so it joins the rail's own line and does not show as a sliver above it.
    k.add(sweep(edge, [[-0.018, 0.733], [-0.031, 0.753]], {hard: true}), k.glow(k.def.outline[0], 1), 0, 0, 0, {...o, outline: false})
    const fin = new THREE.Shape(
      [[-0.05, 0.744], [-0.012, 0.72], [-0.004, 0.69], [-0.02, 0.645], [-0.16, 0.585], [-0.45, 0.53], [-0.72, 0.5], [-0.72, 0.6], [-0.2, 0.632], [-0.06, 0.632], [-0.06, 0.744]].map(([out, y]) => new THREE.Vector2(out, y)),
    )
    const blade = new THREE.ExtrudeGeometry(fin, {depth: 0.011, bevelEnabled: false}).translate(0, 0, -0.0055)
    edge.forEach((p, i) => {
      const next = edge[(i + 1) % edge.length]
      for (const t of [0, 1 / 3, 2 / 3]) {
        const [x, z] = [p.x + (next.x - p.x) * t, p.z + (next.z - p.z) * t]
        k.add(blade, '#c9b2c6', x, 0, z, {...o, ry: -Math.atan2(p.nz + (next.nz - p.nz) * t, p.nx + (next.nx - p.nx) * t), line: 0.22})
      }
      // Spots of three sizes, now on the crown of the rail and now on its shoulder.
      const size = [0.032, 0.019, 0, 0.026, 0.013][(i * 3 + 1) % 5]
      if (!size) return
      const out = -0.065 + [0.012, -0.018, 0, 0.034, 0.03][i % 5]
      const y = TOP + 0.03 - Math.max(0, out + 0.05) ** 2 * 9
      const spot = k.add(dab(), '#f3e6d2', p.x + p.nx * out, y, p.z + p.nz * out, {...o, line: 0.35})
      spot.scale.set(size, size * 0.3, size * 1.25)
      spot.rotation.set(0, -Math.atan2(p.nz, p.nx), -Math.max(0, out + 0.05) * 11)
    })
    // The skirt on the stem, and roots running into the ground.
    const z = -0.405
    k.add(loft([[0.33, 0.235, 0.235], [0.38, 0.17, 0.17], [0.44, 0.105, 0.105]], {power: 2, seg: 28}), BONE, 0, 0, z, {...o, line: 0.7})
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * PI * 2 + 0.2
      const reach = 0.72 + (i % 3) * 0.16
      const at = (r: number, y: number, turn: number): Vec => [Math.cos(a + turn) * r, y, z + Math.sin(a + turn) * r]
      k.add(tube([at(0.16, 0.2, 0), at(0.36, 0.1, 0.05), at(reach * 0.7, 0.03, 0.2), at(reach, 0.004, 0.1)], [0.05, 0.055, 0.036, 0.012], 9, 5), '#cdbba8', 0, 0, 0, {...o, line: 0.8, cast: true})
    }
    // Little lamps growing on the rail at the far corners.
    for (const [i, list] of [[2, [[0, 0.17], [1, 0.11], [-1, 0.13], [-2, 0.08]]], [37, [[0, 0.16], [1, 0.1], [-1, 0.12], [2, 0.08]]]] as [number, [number, number][]][]) {
      for (const [step, h] of list) {
        const p = edge[(i + step + 72) % 72]
        sprout(k, teal, p.x - p.nx * 0.05, p.z - p.nz * 0.05, h, {parent: table, y: TOP + 0.02, line: 0.4, lean: -p.nx * 0.01})
      }
    }
    // A clump of moss with amber caps for a table lamp.
    const [x, mz] = [0.7, 0.02]
    k.cyl(0.085, 0.07, 0.03, '#5b4038', x, TOP + 0.016, mz, {...o, line: 0.5, cast: true})
    for (const [dx, dz, r] of [[0, 0, 0.066], [0.04, 0.03, 0.036], [-0.042, 0.02, 0.038], [0.01, -0.04, 0.04]]) k.ball(r, '#4a9a6a', x + dx, TOP + 0.03, mz + dz, {...o, line: 0.35}).scale.y = 0.55
    for (const [dx, dz, h] of [[0, -0.01, 0.15], [-0.045, 0.02, 0.1], [0.046, 0.015, 0.085], [0.012, 0.05, 0.06]]) sprout(k, amber, x + dx, mz + dz, h, {parent: table, y: TOP + 0.045, line: 0.4, fat: 0.9})
  }, table)
}

/** Makes the masked dealer a spirit of the grove: a spotted cap, hair of pale threads, a collar of gills. */
const dressDealer = (k: Kit, amber: Kind, teal: Kind) => {
  const {body, head, arms} = k.dealer!
  k.batch(() => {
    const o = {parent: head, cast: false}
    const tilt = new THREE.Group()
    tilt.position.y = 0.102
    tilt.rotation.x = -0.1
    head.add(tilt)
    const on = {...o, parent: tilt}
    const [r, high] = [0.292, 0.185]
    k.add(capShape(r, high, 40), RASPBERRY, 0, 0, 0, {...on, line: 0.9})
    k.add(gillStrips(0.05, r * 0.9, 0.02, 40, 1.01), '#8a6a86', 0, 0.006, 0, {...on, outline: false})
    k.add(gillStrips(0.05, r * 0.91, 0.018, 40, 0.5), BONE, 0, 0.003, 0, {...on, outline: false})
    for (const [a, p, size] of [[1.5, 0.5, 0.034], [0.95, 0.3, 0.022], [2.15, 0.28, 0.026], [1.9, 0.85, 0.028], [1.1, 0.9, 0.032], [0.45, 0.6, 0.03], [2.75, 0.65, 0.032], [1.65, 0.14, 0.016], [0.6, 0.18, 0.016], [2.5, 0.12, 0.014], [4, 0.6, 0.034], [5.2, 0.6, 0.034]]) {
      const out = new THREE.Vector3((Math.cos(p) / r) * Math.cos(a), Math.sin(p) / high, (Math.cos(p) / r) * Math.sin(a)).normalize()
      const spot = k.add(dab(), '#f6ead6', Math.cos(p) * r * Math.cos(a), Math.sin(p) * high, Math.cos(p) * r * Math.sin(a), {...on, line: 0.35})
      spot.scale.set(size, size * 0.35, size)
      spot.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), out)
    }
    // Hair of pale threads, some ending in a bead of light.
    for (let i = 0; i < 15; i++) {
      const a = PI * (-0.09 + (i / 14) * 1.18)
      const [x, z] = [Math.cos(a) * 0.168, -Math.sin(a) * 0.15 - 0.005]
      const long = 0.17 + ((i * 0.37) % 1) * 0.07
      k.add(tube([[x * 0.95, 0.09, z], [x * 1.09, -0.03, z * 1.05], [x * 1.02, -long, z]], [0.02, 0.022, 0.008], 8, 4), i % 2 ? '#d9c8dc' : '#bfa9d0', 0, 0, 0, {...o, line: 0.4})
      if (i % 3 === 0) k.ball(0.011, teal.spot, x * 1.02, -long - 0.012, z, {...o, outline: false})
    }
  }, head)
  k.batch(() => {
    const o = {parent: body, cast: false}
    // The collar, pleated like the underside of a cap. Its edge dips in front, clears the shoulders and is scalloped between the pleats.
    const dip = (a: number, y: number) => (0.03 * Math.max(0, Math.sin(a)) ** 4 - 0.014 * Math.cos(a) ** 6) * Math.min(1, Math.max(0, (1.42 - y) / 0.07))
    const collar = loft([[1.355, 0.25, 0.172], [1.343, 0.262, 0.182], [1.352, 0.273, 0.191], [1.41, 0.17, 0.135], [1.47, 0.098, 0.092]], {power: 2, seg: 150, open: true})
    const spots = collar.attributes.position
    for (let i = 0; i < spots.count; i++) {
      const y = spots.getY(i)
      const a = ((i % 150) / 150) * PI * 2
      spots.setY(i, y - dip(a, y) - 0.012 * Math.abs(Math.sin(a * 15)) * Math.max(0, Math.min(1, (1.385 - y) / 0.03)))
    }
    collar.computeVertexNormals()
    k.add(collar, BONE, 0, 0, 0.004, {...o, line: 0.6})
    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * PI * 2
      const [c, s] = [Math.cos(a), Math.sin(a)]
      k.add(tube([[c * 0.103, 1.462, s * 0.097 + 0.004], [c * 0.172, 1.412 - dip(a, 1.412), s * 0.138 + 0.004], [c * 0.262, 1.36 - dip(a, 1.36), s * 0.184 + 0.004]], [0.003, 0.0045, 0.006], 6, 3), '#a98aa8', 0, 0, 0, {...o, outline: false})
    }
    k.ball(0.022, amber.spot, 0, 1.377, 0.184, {...o, outline: false})
    k.add(new THREE.TorusGeometry(0.026, 0.007, 8, 20), '#7a4a2a', 0, 1.377, 0.186, {...o, line: 0.35, rx: -0.4})
    // Caps that have taken root on one shoulder.
    for (const [x, z, h] of [[0.235, 0.0, 0.14], [0.285, 0.035, 0.09], [0.2, 0.06, 0.08]]) sprout(k, amber, x, z, h, {parent: body, y: 1.35, line: 0.4})
    // A bulb of light on a cord from the sash, and spots along its edge.
    k.add(tube([[-0.13, 1.0, 0.13], [-0.136, 0.97, 0.146], [-0.134, 0.95, 0.152]], [0.005, 0.005, 0.005], 6, 3), BONE, 0, 0, 0, {...o, line: 0.35})
    k.add(loft([[0.885, 0.01, 0.01], [0.91, 0.026, 0.026], [0.935, 0.02, 0.02], [0.95, 0.008, 0.008]], {power: 2, seg: 14}), amber.gill, -0.134, 0, 0.155, {...o, line: 0.4, outline: true})
  }, body)
  // Pleated cuffs that close the wide sleeves round the wrists.
  k.batch(() => {
    // They tip down towards the hand, so the wrist comes out of the middle.
    const way = new THREE.Vector3(0, -0.5, 0.866)
    const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way)
    for (const side of [-1, 1]) {
      const ring = (along: number, near: number, far: number, h: number, c: Col, line?: number) =>
        k.cyl(near, far, h, c, side * 0.44, 0.886 + way.y * along, 0.735 + way.z * along, {parent: arms, cast: false, seg: 24, line, outline: line !== undefined}).quaternion.copy(turn)
      ring(0.012, 0.056, 0.078, 0.06, BONE, 0.45)
      ring(0.0425, 0.044, 0.044, 0.003, '#3b2460')
    }
  }, arms)
}
