// Smooth shapes the set is made of: bodies lofted through rings, tapering
// tubes, cloth laid over a body, and mouldings swept round a table top.

import * as THREE from 'three'
import type {Col, Vec} from './kit.ts'

const build = (positions: number[], index: number[]): THREE.BufferGeometry => {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return geometry
}

/** A colour moved towards white (amount above 0) or black (below 0). */
export const tint = (c: Col, amount: number): string =>
  `#${new THREE.Color(c).lerp(new THREE.Color(amount > 0 ? '#ffffff' : '#000000'), Math.abs(amount)).getHexString()}`

/** The same colour, clearly set off from itself: darker, or lighter when it is already dark. */
export const contrast = (c: Col, amount = 0.3): string => {
  const {r, g, b} = new THREE.Color(c)
  return tint(c, r * 0.3 + g * 0.6 + b * 0.1 < 0.06 ? amount * 0.2 : -amount)
}

/** One level of a body: height, half width, half depth, and how far it sits forward. */
export type Ring = [y: number, w: number, d: number, z?: number]

/** Rings in between the given ones, on a smooth curve through them. */
const smoothRings = (rings: Ring[], steps: number): [number, number, number, number][] => {
  const at = (i: number) => {
    const [y, w, d, z = 0] = rings[Math.min(rings.length - 1, Math.max(0, i))]
    return [y, w, d, z]
  }
  const out: [number, number, number, number][] = []
  for (let i = 0; i < rings.length - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
    for (let s = 0; s < steps; s++) {
      const t = s / steps
      out.push(b.map((p1, n) => {
        const [p0, p2, p3] = [a[n], c[n], d[n]]
        return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3)
      }) as [number, number, number, number])
    }
  }
  out.push(at(rings.length - 1) as [number, number, number, number])
  return out
}

/** A closed body through a stack of rings, lowest first. `power` 2 is round; 4 is nearly a box. */
export const loft = (rings: Ring[], o: {power?: number; seg?: number; steps?: number; open?: boolean} = {}): THREE.BufferGeometry => {
  const {power = 2.4, seg = 28, steps = 4, open = false} = o
  const rows = smoothRings(rings, steps)
  const positions: number[] = []
  const index: number[] = []
  const round = (v: number) => Math.sign(v) * Math.abs(v) ** (2 / power)
  for (const [y, w, d, z] of rows) {
    for (let j = 0; j < seg; j++) {
      const a = (j / seg) * Math.PI * 2
      positions.push(Math.max(0, w) * round(Math.cos(a)), y, z + Math.max(0, d) * round(Math.sin(a)))
    }
  }
  for (let i = 0; i < rows.length - 1; i++) {
    for (let j = 0; j < seg; j++) {
      const [a, b] = [i * seg + j, i * seg + ((j + 1) % seg)]
      index.push(a, a + seg, b, a + seg, b + seg, b)
    }
  }
  if (!open) {
    for (const [row, up] of [[0, false], [rows.length - 1, true]] as const) {
      const middle = positions.length / 3
      positions.push(0, rows[row][0], rows[row][3])
      for (let j = 0; j < seg; j++) {
        const [a, b] = [row * seg + j, row * seg + ((j + 1) % seg)]
        index.push(middle, up ? b : a, up ? a : b)
      }
    }
  }
  return build(positions, index)
}

/** The front of a lofted body: how far forward it is at a point, for laying things on it. */
export type Front = (x: number, y: number) => number

export const frontOf = (rings: Ring[], power = 2.4): Front => {
  const rows = smoothRings(rings, 6)
  return (x, y) => {
    let i = 0
    while (i < rows.length - 2 && rows[i + 1][0] < y) i++
    const [low, high] = [rows[i], rows[i + 1]]
    const t = Math.min(1, Math.max(0, (y - low[0]) / (high[0] - low[0] || 1)))
    const [, w, d, z] = low.map((value, n) => value + (high[n] - value) * t)
    return z + d * Math.max(0, 1 - Math.min(1, Math.abs(x) / w) ** power) ** (1 / power)
  }
}

/** One level of a piece of cloth: height, left edge, right edge. */
export type Hem = [y: number, left: number, right: number]

/** A piece of cloth lying on the front of a body. Hems go from the bottom up. */
export const drape = (front: Front, hems: Hem[], lift: number, thick = 0.016): THREE.BufferGeometry => {
  const cols = 8
  const steps = 5
  const rows: Hem[] = []
  for (let i = 0; i < hems.length - 1; i++) {
    for (let s = 0; s < steps; s++) rows.push(hems[i].map((v, n) => v + (hems[i + 1][n] - v) * (s / steps)) as Hem)
  }
  rows.push(hems[hems.length - 1])
  const point = (r: number, c: number, back: boolean): Vec => {
    const [y, left, right] = rows[r]
    // Never quite a point, so that every corner still knows which way it faces.
    const wide = Math.max(right - left, 0.002)
    const x = left + (wide * c) / cols
    return [x, y, front(x, y) + lift - (back ? thick : 0)]
  }
  const positions: number[] = []
  const index: number[] = []
  // Each side has corners of its own, which keeps the edges of the cloth sharp.
  const sheet = (across: number, along: number, at: (i: number, j: number) => Vec) => {
    const start = positions.length / 3
    for (let i = 0; i <= along; i++) for (let j = 0; j <= across; j++) positions.push(...at(i, j))
    for (let i = 0; i < along; i++) {
      for (let j = 0; j < across; j++) {
        const a = start + i * (across + 1) + j
        const up = a + across + 1
        index.push(a, a + 1, up, a + 1, up + 1, up)
      }
    }
  }
  const last = rows.length - 1
  sheet(cols, last, (i, j) => point(i, j, false))
  sheet(cols, last, (i, j) => point(i, cols - j, true))
  sheet(1, last, (i, j) => point(i, 0, j === 0))
  sheet(1, last, (i, j) => point(i, cols, j === 1))
  sheet(cols, 1, (i, j) => point(0, j, i === 0))
  sheet(cols, 1, (i, j) => point(last, j, i === 1))
  return build(positions, index)
}

/** A round-ended tube through some points, with its own thickness at each: arms, fingers, locks of hair. `open` cuts the far end off square, for a sleeve. */
export const tube = (points: Vec[], radii: number[], seg = 12, steps = 5, open = false): THREE.BufferGeometry => {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), false, 'centripetal')
  const spans = points.length - 1
  const rings: {at: THREE.Vector3; along: THREE.Vector3; r: number}[] = []
  for (let i = 0; i <= spans * steps; i++) {
    const t = i / (spans * steps)
    const from = Math.min(spans - 1, Math.floor(t * spans))
    const mix = t * spans - from
    const ease = mix * mix * (3 - 2 * mix)
    rings.push({at: curve.getPoint(t), along: curve.getTangent(t), r: radii[from] + (radii[from + 1] - radii[from]) * ease})
  }
  const cap = (end: (typeof rings)[number], way: number) =>
    [0.4, 0.8, 1.2, 1.5].map(a => ({at: end.at.clone().addScaledVector(end.along, way * Math.sin(a) * end.r), along: end.along, r: Math.cos(a) * end.r}))
  const all = [...cap(rings[0], -1).reverse(), ...rings, ...(open ? [] : cap(rings[rings.length - 1], 1))]

  const positions: number[] = []
  const index: number[] = []
  const side = new THREE.Vector3(0.31, 0.17, 0.93)
  for (const {at, along, r} of all) {
    // Carry the last ring's sideways direction along, so the tube does not twist.
    side.addScaledVector(along, -side.dot(along)).normalize()
    const other = new THREE.Vector3().crossVectors(along, side)
    for (let j = 0; j < seg; j++) {
      const a = (j / seg) * Math.PI * 2
      const p = at.clone().addScaledVector(side, Math.cos(a) * r).addScaledVector(other, Math.sin(a) * r)
      positions.push(p.x, p.y, p.z)
    }
  }
  for (let i = 0; i < all.length - 1; i++) {
    for (let j = 0; j < seg; j++) {
      const [a, b] = [i * seg + j, i * seg + ((j + 1) % seg)]
      index.push(a, b, a + seg, b, b + seg, a + seg)
    }
  }
  return build(positions, index)
}

/**
 * A flat strip through some points, with half its width at each: a scarf's end, a wave of hair. `out` is the
 * way its broad side faces, the same everywhere or worked out at each point. The far end is cut off square
 * unless `round`.
 */
export const ribbon = (points: Vec[], widths: number[], out: Vec | ((at: THREE.Vector3) => THREE.Vector3), o: {thick?: number; steps?: number; round?: boolean} = {}): THREE.BufferGeometry => {
  const {thick = 0.007, steps = 6, round = false} = o
  const seg = 16
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), false, 'centripetal')
  const spans = points.length - 1
  const facing = typeof out === 'function' ? out : () => new THREE.Vector3(...out)
  const rings: {at: THREE.Vector3; along: THREE.Vector3; w: number; d: number}[] = []
  for (let i = 0; i <= spans * steps; i++) {
    const t = i / (spans * steps)
    const from = Math.min(spans - 1, Math.floor(t * spans))
    const mix = t * spans - from
    const ease = mix * mix * (3 - 2 * mix)
    rings.push({at: curve.getPoint(t), along: curve.getTangent(t), w: widths[from] + (widths[from + 1] - widths[from]) * ease, d: thick})
  }
  const cap = (end: (typeof rings)[number], way: number) =>
    [0.4, 0.8, 1.2, 1.5].map(a => ({at: end.at.clone().addScaledVector(end.along, way * Math.sin(a) * end.w * 0.6), along: end.along, w: Math.cos(a) * end.w, d: Math.cos(a) * end.d}))
  const all = [...cap(rings[0], -1).reverse(), ...rings, ...(round ? cap(rings[rings.length - 1], 1) : [])]
  const positions: number[] = []
  const index: number[] = []
  // Nearly a flat box in section, with its long edges rounded off.
  const soft = (v: number) => Math.sign(v) * Math.abs(v) ** 0.7
  for (const {at, along, w, d} of all) {
    const across = new THREE.Vector3().crossVectors(facing(at), along).normalize()
    const up = new THREE.Vector3().crossVectors(along, across)
    for (let j = 0; j < seg; j++) {
      const a = (j / seg) * Math.PI * 2
      const p = at.clone().addScaledVector(across, soft(Math.cos(a)) * w).addScaledVector(up, soft(Math.sin(a)) * d)
      positions.push(p.x, p.y, p.z)
    }
  }
  for (let i = 0; i < all.length - 1; i++) {
    for (let j = 0; j < seg; j++) {
      const [a, b] = [i * seg + j, i * seg + ((j + 1) % seg)]
      index.push(a, b, a + seg, b, b + seg, a + seg)
    }
  }
  if (!round) {
    // The cut end has corners of its own, which keeps its edge sharp.
    const last = (all.length - 1) * seg * 3
    const start = positions.length / 3
    positions.push(...positions.slice(last, last + seg * 3), ...all[all.length - 1].at.toArray())
    for (let j = 0; j < seg; j++) index.push(start + seg, start + j, start + ((j + 1) % seg))
  }
  return build(positions, index)
}

/** A point on the edge of a table top, and the way out from it. */
export type Edge = {x: number; z: number; nx: number; nz: number}

/** A closed edge made of arcs, joined by straight lines. Angles run from +x towards +z. */
export const arcs = (list: [cx: number, cz: number, r: number, from: number, to: number, count: number][]): Edge[] =>
  list.flatMap(([cx, cz, r, from, to, count]) =>
    Array.from({length: count + 1}, (_, i) => {
      const a = from + ((to - from) * i) / count
      return {x: cx + Math.cos(a) * r, z: cz + Math.sin(a) * r, nx: Math.cos(a), nz: Math.sin(a)}
    }),
  )

export const oval = (cz: number, rx: number, rz: number, count = 72): Edge[] =>
  Array.from({length: count}, (_, i) => {
    const a = (i / count) * Math.PI * 2
    const out = new THREE.Vector2(Math.cos(a) / rx, Math.sin(a) / rz).normalize()
    return {x: Math.cos(a) * rx, z: cz + Math.sin(a) * rz, nx: out.x, nz: out.y}
  })

/** How far out from the edge, and how high. */
export type Step = [out: number, y: number]

/**
 * A moulding run round a table edge. The profile goes up the outside and inwards over the top.
 * `closed` joins its end to its start, for a rail; `hard` keeps its corners sharp.
 */
export const sweep = (edge: Edge[], profile: Step[], o: {closed?: boolean; hard?: boolean} = {}): THREE.BufferGeometry => {
  const positions: number[] = []
  const index: number[] = []
  const row = ([out, y]: Step) => {
    const start = positions.length / 3
    for (const p of edge) positions.push(p.x + p.nx * out, y, p.z + p.nz * out)
    return start
  }
  const join = (low: number, high: number) => {
    for (let j = 0; j < edge.length; j++) {
      const next = (j + 1) % edge.length
      index.push(low + j, high + j, low + next, high + j, high + next, low + next)
    }
  }
  const steps = o.closed ? [...profile, profile[0]] : profile
  if (o.hard) for (let i = 0; i < steps.length - 1; i++) join(row(steps[i]), row(steps[i + 1]))
  else {
    const rows = profile.map(row)
    for (let i = 0; i < steps.length - 1; i++) join(rows[i], rows[(i + 1) % rows.length])
  }
  return build(positions, index)
}

/** A flat top that reaches `out` past the edge (or stops short of it), or an underside that faces the floor. */
export const sheet = (edge: Edge[], out: number, y: number, under = false): THREE.BufferGeometry => {
  const middle = edge.reduce((sum, p) => sum + p.z, 0) / edge.length
  const positions = [0, y, middle]
  for (const p of edge) positions.push(p.x + p.nx * out, y, p.z + p.nz * out)
  const index: number[] = []
  for (let i = 0; i < edge.length; i++) {
    const [a, b] = [1 + i, 1 + ((i + 1) % edge.length)]
    index.push(0, under ? a : b, under ? b : a)
  }
  return build(positions, index)
}
