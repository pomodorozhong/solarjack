import * as THREE from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import type {Col, Kit, Opt, SceneDef, Vec} from '../kit.ts'
import {loft, tube} from '../shapes.ts'
import {base, orb, PI} from './props.ts'

// The low sun stands ahead and to the left, so its light comes in through the
// left windows, crosses the table towards the player, and ends on the berths.
// Everything inside is warm where the sun reaches and violet where it does not.

const WOOD = '#a8683f'
const DARK = '#6a3d30'
const PALE = '#cf935a'
const BRASS = '#e0ab4c'
const CREAM = '#e6d3bc'
const PLUM = '#8c4a74'
const LINEN = '#f4e8d8'
const INDIGO = '#5c5ba6'
const ROSE = '#c4586a'
const NAVY = '#465a98'
const LEATHER = '#9a5630'
/** The painted fields inside the wooden panels. */
const GREEN = '#5c8c6e'
/** The floor right beside what stands on it, where no light reaches. */
const NOOK = '#43202c'

/** Half the width of the carriage, and the inner face of its walls. */
const HALF = 2.5
const FACE = 2.44
/** Window posts stand this far apart, the first beside the player. */
const BAY = 2.2
const POSTS = [3.1, 0.9, -1.3, -3.5, -5.7, -7.9]
const END = -8.1
const [SILL, HEAD, ROOF] = [1, 2.6, 3.25]
/** The aisle side of the berths on the right. */
const BERTH = 1.6
/** How fast the land goes by, in metres a second. */
const SPEED = 7

/** A cushion: a softly rounded block with far fewer corners than `rbox`. */
const pad = (k: Kit, w: number, h: number, d: number, c: Col, x: number, y: number, z: number, o?: Opt) =>
  k.add(new RoundedBoxGeometry(w, h, d, 2, Math.min(w, h, d) * 0.3), c, x, y, z, o)

/**
 * Hanging cloth in folds, running along z and facing +x. Each row is a height and the two
 * ends of the cloth there, lowest first, so a narrow row in the middle gathers it.
 */
const cloth = (rows: [y: number, from: number, to: number][], folds: number, deep: number) => {
  const across = folds * 6
  const ring = (across + 1) * 2
  const positions: number[] = []
  const index: number[] = []
  for (const [y, from, to] of rows) {
    for (let i = 0; i <= across; i++) positions.push(0.02 + deep * (0.5 - 0.5 * Math.cos((i / across) * folds * PI * 2)), y, from + ((to - from) * i) / across)
    for (let i = across; i >= 0; i--) positions.push(0, y, from + ((to - from) * i) / across)
  }
  for (let r = 0; r < rows.length - 1; r++) {
    for (let i = 0; i < ring; i++) {
      const [a, b] = [r * ring + i, r * ring + ((i + 1) % ring)]
      index.push(a, a + ring, b, a + ring, b + ring, b)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return geometry
}

/** The railway's emblem, a wheel with wings, about four `r` wide. */
const wingedWheel = (c: CanvasRenderingContext2D, r: number) => {
  c.lineWidth = r * 0.16
  c.beginPath()
  c.arc(0, 0, r, 0, PI * 2)
  c.stroke()
  c.lineWidth = r * 0.09
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * PI * 2
    c.beginPath()
    c.moveTo(Math.cos(a) * r * 0.25, Math.sin(a) * r * 0.25)
    c.lineTo(Math.cos(a) * r * 0.95, Math.sin(a) * r * 0.95)
    c.stroke()
  }
  c.beginPath()
  c.arc(0, 0, r * 0.28, 0, PI * 2)
  c.fill()
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const y = r * (-0.55 + i * 0.42)
      c.beginPath()
      c.moveTo(side * r * 1.16, y)
      c.quadraticCurveTo(side * r * 1.6, y - r * 0.12, side * r * (2.15 - i * 0.26), y - r * 0.42)
      c.quadraticCurveTo(side * r * (1.9 - i * 0.2), y + r * 0.22, side * r * 1.12, y + r * 0.26)
      c.fill()
    }
  }
}

/** A flat painted panel: number plates and signs. */
const plate = (k: Kit, text: string, w: number, h: number, ink: string, paper: string, x: number, y: number, z: number, o: Opt = {}) => {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = Math.round((512 * h) / w)
  const c = canvas.getContext('2d')!
  c.fillStyle = paper
  c.fillRect(0, 0, canvas.width, canvas.height)
  c.strokeStyle = c.fillStyle = ink
  c.lineWidth = 12
  c.strokeRect(18, 18, canvas.width - 36, canvas.height - 36)
  c.font = `800 ${Math.round(canvas.height * 0.58)}px Georgia, serif`
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillText(text, canvas.width / 2, canvas.height * 0.53, canvas.width - 70)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  return k.add(new THREE.PlaneGeometry(w, h), k.mat('#ffffff', {map}), x, y, z, {outline: false, cast: false, ...o})
}

const suitcase = (k: Kit, x: number, y: number, z: number, [w, h, d]: Vec, c: Col, ry = 0, parent?: THREE.Object3D) => {
  const g = new THREE.Group()
  g.position.set(x, y + h / 2, z)
  g.rotation.y = ry
  ;(parent ?? k.root).add(g)
  const o = {parent: g, line: 0.6}
  const quiet = {...o, cast: false, line: 0.4}
  k.add(new RoundedBoxGeometry(w, h, d, 2, 0.035), c, 0, 0, 0, o)
  for (const s of [-1, 1]) {
    k.box(w * 0.09, h + 0.016, d + 0.016, DARK, s * w * 0.28, 0, 0, quiet)
    k.box(w * 0.07, 0.035, 0.012, BRASS, s * w * 0.28, h * 0.12, d / 2 + 0.012, {...quiet, outline: false})
  }
  k.add(new THREE.TorusGeometry(0.05, 0.011, 6, 12, PI), DARK, 0, h / 2, 0, quiet)
}

/** Shade on the floor round something that stands there. It reaches further to the right and towards the player, away from the sun. */
const nook = (k: Kit, x: number, z: number, wide: number, deep: number, ry = 0) => {
  k.box(wide + 0.07, 0.006, deep + 0.05, NOOK, x + 0.035, 0.003, z + 0.02, {ry, outline: false, cast: false, receive: false})
}

// --- The carriage ------------------------------------------------------------

const buildShell = (k: Kit) => {
  const flat = {outline: false, cast: false}
  const long = POSTS[0] - END
  const middle = (POSTS[0] + END) / 2

  k.box(HALF * 2, 0.1, long, DARK, 0, -0.07, middle, flat)
  for (let i = 0; i < 16; i++) k.box(0.3, 0.02, long, i % 3 === 1 ? '#96603f' : i % 3 ? '#a87048' : '#9f683f', (i - 7.5) * 0.312, -0.01, middle, flat)
  // The runner, with a gold line along each side.
  k.box(1.5, 0.012, long, '#7c3658', 0, 0.006, middle, flat)
  for (const s of [-1, 1]) {
    k.box(0.05, 0.014, long, BRASS, s * 0.66, 0.007, middle, flat)
    k.box(0.09, 0.014, long, '#a34a68', s * 0.56, 0.007, middle, flat)
  }

  // The roof, with sloping sides, ribs over the posts and a raised strip down the middle.
  k.box(HALF * 2 + 0.2, 0.1, long, CREAM, 0, ROOF + 0.05, middle, {outline: false})
  k.box(1.5, 0.05, long, '#d9bfa6', 0, ROOF - 0.02, middle, flat)
  for (const s of [-1, 1]) {
    k.box(0.55, 0.05, long, CREAM, s * (FACE - 0.17), ROOF - 0.13, middle, {...flat, rz: s * -0.62})
    k.box(0.05, 0.06, long, PALE, s * 0.77, ROOF - 0.03, middle, {cast: false, line: 0.6})
    k.box(0.07, 0.07, long, PALE, s * (FACE - 0.03), HEAD + 0.3, middle, {cast: false, line: 0.7})
  }
  for (const z of POSTS) {
    k.box(4.1, 0.07, 0.16, WOOD, 0, ROOF - 0.035, z, {cast: false, line: 0.7})
    for (const s of [-1, 1]) k.box(0.62, 0.07, 0.16, WOOD, s * (FACE - 0.19), ROOF - 0.15, z, {cast: false, line: 0.7, rz: s * -0.62})
  }

  for (const s of [-1, 1]) {
    k.box(0.12, SILL, long, WOOD, s * HALF, SILL / 2, middle, {outline: false})
    k.box(0.12, ROOF - HEAD, long, WOOD, s * HALF, (ROOF + HEAD) / 2, middle, {outline: false})
    // Skirting, a brass kick strip, a rail at hip height and the window sill.
    k.box(0.05, 0.14, long, DARK, s * (FACE - 0.02), 0.085, middle, {cast: false, line: 0.6})
    k.box(0.03, 0.03, long, BRASS, s * (FACE - 0.03), 0.17, middle, {cast: false, line: 0.4})
    k.box(0.12, 0.06, long, PALE, s * (FACE - 0.03), SILL, middle, {line: 0.8})
    k.box(0.05, 0.05, long, PALE, s * (FACE - 0.01), HEAD + 0.02, middle, {cast: false, line: 0.7})
    for (const z of POSTS) {
      k.box(0.14, HEAD - SILL, 0.34, WOOD, s * HALF, (HEAD + SILL) / 2, z, {line: 0.8})
      k.box(0.03, HEAD - SILL - 0.3, 0.17, PALE, s * (FACE - 0.035), (HEAD + SILL) / 2, z, {cast: false, line: 0.6})
      k.box(0.05, SILL - 0.2, 0.22, PALE, s * (FACE - 0.01), SILL / 2 + 0.07, z, {cast: false, line: 0.6})
    }
    for (let i = 0; i < POSTS.length - 1; i++) {
      const z = POSTS[i] - BAY / 2
      // Raised panels below the window: a frame, and a lighter field inside it.
      for (const at of [-0.47, 0.47]) {
        k.box(0.03, 0.62, 0.84, DARK, s * (FACE - 0.005), 0.56, z + at, {cast: false, line: 0.6})
        k.box(0.03, 0.5, 0.72, PALE, s * (FACE - 0.02), 0.56, z + at, {cast: false, line: 0.5})
        k.box(0.03, 0.36, 0.58, GREEN, s * (FACE - 0.032), 0.56, z + at, {cast: false, line: 0.5})
      }
      // The window's own frame, with a bar across near the top.
      const wide = BAY - 0.34
      k.box(0.05, 0.05, wide, DARK, s * HALF, 2.22, z, {line: 0.6})
      // The sliding pane's edge stands off centre. On the left its shadow splits the light on the table into bars.
      k.box(0.08, HEAD - SILL, 0.09, DARK, s * HALF, (HEAD + SILL) / 2, z + 0.28, {line: 0.5})
      for (const at of [-1, 1]) k.box(0.06, HEAD - SILL, 0.05, DARK, s * HALF, (HEAD + SILL) / 2, z + at * (wide / 2 - 0.02), {line: 0.5, cast: false})
    }
  }

  // The far end: panelling, a door with a frosted pane, a clock and the car's number.
  k.box(HALF * 2, ROOF, 0.12, WOOD, 0, ROOF / 2, END, {outline: false})
  k.box(HALF * 2, ROOF, 0.12, DARK, 0, ROOF / 2, POSTS[0], {outline: false})
  k.box(1.02, 2.3, 0.08, DARK, 0, 1.15, END + 0.08, {line: 0.8})
  k.box(0.84, 2.16, 0.08, PALE, 0, 1.1, END + 0.11, {cast: false, line: 0.7})
  k.box(0.5, 0.9, 0.04, '#b8785a', 0, 1.6, END + 0.15, flat)
  for (const s of [-1, 1]) {
    k.box(0.9, 0.8, 0.05, DARK, s * 1.3, 0.6, END + 0.08, {cast: false, line: 0.6})
    k.box(0.78, 0.68, 0.05, PALE, s * 1.3, 0.6, END + 0.09, {cast: false, line: 0.5})
    k.box(0.9, 1.4, 0.05, DARK, s * 1.3, 1.85, END + 0.08, {cast: false, line: 0.6})
    k.box(0.78, 1.28, 0.05, WOOD, s * 1.3, 1.85, END + 0.09, {cast: false, line: 0.5})
  }
  k.cyl(0.2, 0.2, 0.05, BRASS, -1.3, 2.1, END + 0.14, {rx: PI / 2, seg: 24, cast: false})
  k.cyl(0.165, 0.165, 0.055, LINEN, -1.3, 2.1, END + 0.142, {...flat, rx: PI / 2, seg: 24})
  k.box(0.018, 0.12, 0.01, '#2a1c2a', -1.3, 2.14, END + 0.175, flat)
  k.box(0.09, 0.018, 0.01, '#2a1c2a', -1.26, 2.1, END + 0.175, flat)

  // Milk-glass lamps in brass cups, in two rows so that none hangs over the dealer's cap.
  for (const z of [1.2, -2.4, -4.6, -6.8]) {
    for (const s of [-1, 1]) {
      // The light each one throws on the ceiling, in two flat rings.
      k.cyl(0.34, 0.34, 0.008, '#f3dcbc', s * 1.15, ROOF - 0.002, z, {...flat, seg: 32, receive: false})
      k.cyl(0.2, 0.2, 0.008, k.mat('#ffe6bc', {emissive: '#ffb060', power: 0.3}), s * 1.15, ROOF - 0.006, z, {...flat, seg: 28, receive: false})
      k.cyl(0.07, 0.1, 0.06, BRASS, s * 1.15, ROOF - 0.05, z, {seg: 14, cast: false, line: 0.6})
      k.cyl(0.02, 0.02, 0.1, BRASS, s * 1.15, ROOF - 0.11, z, {seg: 8, cast: false, line: 0.4})
      k.add(new THREE.SphereGeometry(0.095, 14, 10), k.glow('#ffd9a0', 1.5), s * 1.15, ROOF - 0.22, z, flat)
      k.add(new THREE.TorusGeometry(0.097, 0.012, 6, 18), BRASS, s * 1.15, ROOF - 0.2, z, {rx: PI / 2, cast: false, line: 0.35})
    }
  }
}

/** Rose curtains tied back at both sides of a window, on a brass rod. */
const windowCurtains = (k: Kit, s: number, z: number) => {
  const x = s * (FACE - 0.06)
  k.cyl(0.018, 0.018, BAY - 0.2, BRASS, s * (FACE - 0.11), HEAD - 0.03, z, {rx: PI / 2, seg: 8, cast: false, line: 0.45})
  for (const at of [-1, 1]) {
    const edge = z + at * (BAY / 2 - 0.1)
    // `wide` is how far the cloth reaches in from the post.
    const row = (y: number, wide: number): [number, number, number] => (at > 0 ? [y, edge - wide, edge] : [y, edge, edge + wide])
    const g = cloth([row(1.04, 0.26), row(1.2, 0.25), row(1.52, 0.15), row(1.6, 0.14), row(1.72, 0.19), row(2, 0.33), row(2.3, 0.41), row(HEAD - 0.05, 0.44)], 4, 0.075)
    k.add(g, ROSE, x, 0, 0, {line: 0.7}).scale.x = -s
    k.box(0.12, 0.05, 0.17, BRASS, x - s * 0.045, 1.56, edge - at * 0.075, {cast: false, line: 0.5})
  }
}

/** A luggage rack of brass rods on brackets. */
const rack = (k: Kit, s: number, from: number, to: number) => {
  const length = to - from
  for (const [out, r] of [[0.1, 0.012], [0.2, 0.012], [0.3, 0.012], [0.42, 0.018]]) k.cyl(r, r, length, BRASS, s * (FACE - out), HEAD + 0.09, (from + to) / 2, {rx: PI / 2, seg: 6, cast: false, line: 0.4})
  k.cyl(0.014, 0.014, length, BRASS, s * (FACE - 0.42), HEAD + 0.19, (from + to) / 2, {rx: PI / 2, seg: 6, cast: false, line: 0.4})
  for (let z = from + 0.1; z <= to; z += BAY / 2 - 0.05) {
    k.box(0.44, 0.03, 0.035, BRASS, s * (FACE - 0.21), HEAD + 0.07, z, {cast: false, line: 0.45})
    k.box(0.03, 0.14, 0.035, BRASS, s * (FACE - 0.42), HEAD + 0.13, z, {cast: false, line: 0.45})
  }
}

/** A buttoned seat for two. `way` is 1 when it faces the player. `z` is its back. */
const bench = (k: Kit, x: number, z: number, way: number) => {
  const g = new THREE.Group()
  g.position.set(x, 0, z)
  g.rotation.y = way > 0 ? 0 : PI
  k.root.add(g)
  const o = {parent: g}
  const quiet = {...o, cast: false, line: 0.5}
  nook(k, x, z + way * 0.3, 1.14, 0.56)
  k.box(1.06, 0.32, 0.5, DARK, 0, 0.16, 0.3, {...o, line: 0.8})
  pad(k, 1.02, 0.17, 0.56, PLUM, 0, 0.4, 0.33, o)
  k.box(1.1, 1.06, 0.07, WOOD, 0, 0.6, 0, {...o, line: 0.8})
  pad(k, 1.0, 0.68, 0.15, PLUM, 0, 0.79, 0.09, o)
  k.box(1.16, 0.07, 0.13, PALE, 0, 1.15, 0.01, {...o, line: 0.8})
  for (const s of [-1, 1]) {
    k.box(0.07, 0.62, 0.07, WOOD, s * 0.55, 0.31, 0.55, {...o, line: 0.7})
    pad(k, 0.09, 0.07, 0.6, PALE, s * 0.55, 0.64, 0.3, {...o, line: 0.7})
    // A white cloth where each head rests, with a coloured hem.
    k.box(0.36, 0.24, 0.02, LINEN, s * 0.25, 1.01, 0.172, quiet)
    k.box(0.36, 0.025, 0.022, ROSE, s * 0.25, 0.92, 0.174, {...quiet, outline: false})
    for (const at of [0.12, 0.37]) k.ball(0.016, BRASS, s * at, 0.74, 0.166, {...quiet, line: 0.3})
  }
}

/** A cat, asleep in a curl. */
const cat = (k: Kit, x: number, y: number, z: number) => {
  const g = new THREE.Group()
  g.position.set(x, y, z)
  k.root.add(g)
  const fur = '#e79a52'
  const o = {parent: g, line: 0.6, cast: false}
  k.ball(1, fur, 0, 0.09, 0, {...o, cast: true}).scale.set(0.21, 0.115, 0.15)
  for (const a of [-0.5, 0, 0.5]) k.add(new THREE.TorusGeometry(0.108, 0.013, 6, 14, PI * 0.7), '#b8642e', 0.05 + a * 0.13, 0.093, 0, {...o, outline: false, ry: PI / 2, rz: 0.4}).scale.set(1.25, 1.02, 1)
  k.ball(1, fur, -0.17, 0.09, 0.09, o).scale.set(0.088, 0.075, 0.08)
  for (const s of [-1, 1]) {
    k.cone(0.03, 0.055, fur, -0.17 + s * 0.048, 0.165, 0.085, {...o, seg: 6, rz: s * -0.3})
    k.box(0.03, 0.006, 0.01, '#2a1c2a', -0.17 + s * 0.034, 0.093, 0.166, {...o, outline: false, rz: s * 0.25})
  }
  k.ball(0.011, ROSE, -0.17, 0.077, 0.172, {...o, outline: false})
  k.add(tube([[0.19, 0.05, 0.05], [0.14, 0.04, 0.16], [0, 0.035, 0.18], [-0.08, 0.035, 0.175]], [0.034, 0.034, 0.03, 0.022], 8, 4), fur, 0, 0, 0, o)
}

/** One section of beds: two storeys between the posts at `near` and `near - BAY`. */
const berth = (k: Kit, near: number, open: boolean, number: string) => {
  const far = near - BAY
  const z = (near + far) / 2
  const deep = FACE - BERTH
  const x = BERTH + deep / 2
  const inner = BAY - 0.1
  const thin = {cast: false, line: 0.5}
  // Drawers under the lower bed.
  nook(k, x, z, deep, BAY - 0.1)
  k.box(deep, 0.38, BAY, WOOD, x, 0.19, z, {line: 0.8})
  for (const at of [-0.5, 0.5]) {
    k.box(0.03, 0.24, 0.92, PALE, BERTH - 0.01, 0.2, z + at, thin)
    k.box(0.03, 0.025, 0.2, BRASS, BERTH - 0.035, 0.24, z + at, {...thin, line: 0.35})
  }
  for (const at of [near - 0.04, far + 0.04]) k.box(0.09, HEAD + 0.24, 0.09, DARK, BERTH + 0.02, (HEAD + 0.24) / 2, at, {line: 0.8})
  k.box(0.1, 0.2, BAY, WOOD, BERTH, HEAD + 0.28, z, {line: 0.8})
  k.box(0.04, 0.04, BAY, BRASS, BERTH - 0.05, HEAD + 0.2, z, {...thin, line: 0.4})
  k.cyl(0.016, 0.016, inner, BRASS, BERTH - 0.05, HEAD + 0.1, z, {...thin, rx: PI / 2, seg: 8})

  if (!open) {
    // Someone's slippers, set out for the night.
    for (const at of [-0.09, 0.09]) k.ball(1, ROSE, BERTH - 0.18, 0.05, near - 0.55 + at, {line: 0.5}).scale.set(0.12, 0.04, 0.05)
    return
  }
  // The lower bed, made up: mattress, turned-down sheet, blanket and pillow.
  pad(k, deep - 0.04, 0.17, inner, LINEN, x, 0.46, z, {line: 0.7})
  pad(k, deep, 0.13, inner * 0.62, PLUM, x - 0.01, 0.53, z - inner * 0.18, {line: 0.7})
  pad(k, deep + 0.01, 0.135, 0.16, LINEN, x - 0.01, 0.533, z + inner * 0.16, {cast: false, line: 0.6})
  pad(k, 0.6, 0.17, 0.36, LINEN, x, 0.63, near - 0.32, {rx: 0.28, line: 0.7})
  k.box(deep, 0.66, 0.05, WOOD, x, 0.33, near - 0.03, {line: 0.8})
  k.box(deep + 0.04, 0.05, 0.09, PALE, x, 0.68, near - 0.03, {line: 0.7})
  k.box(deep - 0.2, 0.36, 0.03, PALE, x, 0.36, near + 0.005, thin)
  // The upper bunk, let down on brass arms, with its blanket hanging over the edge.
  const up = 1.74
  k.box(deep, 0.09, BAY - 0.06, PALE, x, up, z, {line: 0.8})
  pad(k, deep - 0.05, 0.15, inner, LINEN, x, up + 0.12, z, {line: 0.7})
  pad(k, deep + 0.05, 0.1, inner * 0.6, ROSE, x - 0.02, up + 0.18, z - inner * 0.19, {line: 0.7})
  k.box(0.03, 0.27, inner * 0.6, ROSE, BERTH - 0.025, up + 0.07, z - inner * 0.19, {line: 0.6})
  k.box(0.034, 0.04, inner * 0.6, LINEN, BERTH - 0.027, up - 0.01, z - inner * 0.19, {cast: false, outline: false})
  pad(k, 0.6, 0.17, 0.36, LINEN, x, up + 0.29, near - 0.3, {rx: 0.24, line: 0.7})
  k.cyl(0.016, 0.016, deep, BRASS, x, up + 0.42, near - 0.04, {...thin, rz: PI / 2, seg: 8})
  for (const at of [0.06, deep - 0.06]) k.cyl(0.014, 0.014, 0.4, BRASS, BERTH + at, up + 0.22, near - 0.04, {...thin, seg: 8})
  plate(k, number, 0.36, 0.1, '#3a2440', '#e8bd62', x, up, near - 0.02)
  // The ladder to the upper bunk.
  for (const at of [-0.17, 0.17]) k.limb([BERTH - 0.24, 0.03, near - 0.5 + at], [BERTH - 0.05, up + 0.3, near - 0.5 + at], 0.02, BRASS, {line: 0.6})
  for (let i = 0; i < 6; i++) {
    const t = (i + 0.7) / 6.6
    k.box(0.06, 0.025, 0.34, PALE, BERTH - 0.24 + t * 0.19, 0.03 + t * (up + 0.27), near - 0.5, {line: 0.5})
  }
  // A reading lamp on the window post, under the upper bunk.
  k.cyl(0.03, 0.03, 0.05, BRASS, FACE - 0.09, 1.42, near - 0.1, {...thin, rz: PI / 2, seg: 10})
  k.cone(0.075, 0.1, k.mat('#ffd9a0', {emissive: '#ff9a40', power: 0.9}), FACE - 0.16, 1.45, near - 0.12, {...thin, seg: 14})
}

/** The curtain of one berth, drawn across it or gathered at its far post. */
const berthCurtain = (k: Kit, parent: THREE.Object3D, near: number, open: boolean, number: string) => {
  const far = near - BAY
  const hang = (rows: [number, number, number][], folds: number) => {
    k.add(cloth(rows, folds, 0.09), INDIGO, BERTH - 0.01, 0, 0, {parent, line: 0.45}).scale.x = -1
    // A gold band near the hem.
    const hem = rows.slice(0, 2).map(([y, from, to], i): [number, number, number] => [i ? y + 0.05 : y + 0.06, from - 0.004, to + 0.004])
    hem[1][0] = hem[0][0] + 0.07
    k.add(cloth(hem, folds, 0.096), BRASS, BERTH - 0.014, 0, 0, {parent, cast: false, outline: false}).scale.x = -1
  }
  if (open) return hang([[0.42, far + 0.08, far + 0.46], [1.0, far + 0.08, far + 0.4], [1.25, far + 0.08, far + 0.34], [1.6, far + 0.08, far + 0.5], [HEAD + 0.09, far + 0.06, far + 0.66]], 3)
  hang([[0.42, far + 0.08, near - 0.08], [1.1, far + 0.06, near - 0.06], [HEAD + 0.09, far + 0.06, near - 0.06]], 11)
  plate(k, number, 0.3, 0.3, '#3a2440', '#e8bd62', BERTH - 0.125, 1.95, (near + far) / 2, {parent, ry: -PI / 2})
}

/** All the berth curtains. They swing a little along the carriage as the train rocks. */
const berthCurtains = (k: Kit) => {
  const drapes = new THREE.Group()
  k.root.add(drapes)
  k.batch(() => {
    berthCurtain(k, drapes, -1.3, true, 'BERTH 7')
    berthCurtain(k, drapes, -3.5, false, '8')
    berthCurtain(k, drapes, -5.7, false, '9')
  }, drapes)
  // Leaning the whole group, not turning it, keeps every hook on its rail.
  drapes.matrixAutoUpdate = false
  const hooks = HEAD + 0.09
  k.tick(time => {
    const lean = 0.009 * Math.sin(time * 1.9) + 0.006 * Math.sin(time * 3.1 + 1)
    drapes.matrix.set(1, 0, 0, 0, 0, 1, 0, 0, 0, lean, 1, -lean * hooks, 0, 0, 0, 1)
    drapes.matrixWorldNeedsUpdate = true
  })
}

// --- The land outside ----------------------------------------------------------

/** Where the sun shows in the sky: degrees left of straight ahead, and above the horizon. */
const SUN = {left: 35, up: 5}

/** The sunset, painted on the inside of a wide drum. It covers 100 degrees to either side. */
const paintSky = (k: Kit) => {
  const [r, low, high] = [62, -5, 40]
  const canvas = document.createElement('canvas')
  canvas.width = 4096
  canvas.height = 1024
  const c = canvas.getContext('2d')!
  const across = (left: number) => ((100 + left) / 200) * 4096
  const y = (up: number) => ((high - 1.4 - Math.tan((up * PI) / 180) * r) / (high - low)) * 1024
  const fade = c.createLinearGradient(0, y(30), 0, y(0))
  for (const [at, color] of [[0, '#4d4690'], [0.3, '#7a549c'], [0.52, '#c0608e'], [0.72, '#f07a5c'], [0.9, '#ff9a48'], [1, '#ffb558']] as const) fade.addColorStop(at, color)
  c.fillStyle = fade
  c.fillRect(0, 0, 4096, 1024)
  // Two flat rings of light round the sun.
  const [sx, sy] = [across(SUN.left), y(SUN.up)]
  for (const [size, alpha] of [[430, 0.1], [270, 0.16], [160, 0.3]]) {
    c.fillStyle = `rgba(255,200,96,${alpha})`
    c.beginPath()
    c.arc(sx, sy, size, 0, PI * 2)
    c.fill()
  }
  // Long flat clouds, violet above and lit gold from below.
  for (let i = 0; i < 26; i++) {
    const up = 2.6 + k.rand() * 21
    const at = across(-98 + k.rand() * 196)
    const wide = 150 + k.rand() * 330
    if (Math.hypot((at - sx) / wide, (y(up) - sy) / 90) < 1.15) continue
    const puffs = Array.from({length: 7}, (_, n) => [at + (n / 6 - 0.5) * wide * 1.5, (14 + k.rand() * 26) * (1 - Math.abs(n / 3 - 1) * 0.7)])
    for (const [shift, color] of [[9, up < 12 ? '#ffd592' : '#ffab84'], [0, up < 8 ? '#e2756e' : up < 15 ? '#b0608e' : '#80589f']] as const) {
      c.fillStyle = color
      c.beginPath()
      for (const [px, tall] of puffs) {
        c.moveTo(px + wide * 0.2, y(up) + shift)
        c.ellipse(px, y(up) + shift, wide * 0.2, tall, 0, 0, PI * 2)
      }
      c.fill()
    }
  }
  // Two lines of far hills, and haze down to where the fields begin.
  for (const [height, wave, color] of [[2.6, 0.0036, '#c86a78'], [1.5, 0.0061, '#96527c']] as const) {
    c.fillStyle = color
    c.beginPath()
    c.moveTo(0, 1024)
    for (let x = 0; x <= 4096; x += 16) c.lineTo(x, y(height * (0.62 + 0.3 * Math.sin(x * wave + height) + 0.16 * Math.sin(x * wave * 2.7))))
    c.lineTo(4096, 1024)
    c.fill()
  }
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  const drum = new THREE.CylinderGeometry(r, r, high - low, 60, 1, true, PI - (100 / 180) * PI, (200 / 180) * PI)
  k.add(drum, new THREE.MeshBasicMaterial({map, side: THREE.BackSide, fog: false}), 0, (high + low) / 2, 1.3, {outline: false, cast: false})
  const [a, b] = [(SUN.left * PI) / 180, (SUN.up * PI) / 180]
  orb(k, '#ffd884', 1.35, 3.5, -Math.sin(a) * 58, 1.4 + Math.tan(b) * 58, 1.3 - Math.cos(a) * 58)
}

/** Fields under the windows. Their picture slides by, so one plane is enough for the whole plain. */
const fields = (k: Kit) => {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1024
  const c = canvas.getContext('2d')!
  c.fillStyle = '#d9944a'
  c.fillRect(0, 0, 1024, 1024)
  // 1024 across is 124 m; along the track it is 42 m, and the picture repeats.
  const block = (x: number, y: number, w: number, h: number, color: string, row: string) => {
    c.fillStyle = color
    c.fillRect(x, y, w, h)
    c.fillStyle = row
    for (let at = x + 6; at < x + w - 3; at += 14) c.fillRect(at, y, 5, h)
  }
  for (const s of [0, 1]) {
    const at = (x: number, w: number) => (s ? 512 + x : 512 - x - w)
    block(at(84, 120), 0, 120, 560, '#e6ac58', '#c27e3c')
    block(at(84, 120), 560, 120, 464, '#a08a4a', '#7e6e42')
    block(at(210, 150), 0, 150, 380, '#8f8450', '#75703e')
    block(at(210, 150), 400, 150, 624, '#f0bc66', '#cf8f46')
    block(at(366, 146), 160, 146, 700, '#c87e4c', '#a8643e')
    c.fillStyle = '#7a5a3e'
    c.fillRect(at(0, 34), 0, 34, 1024)
    c.fillStyle = '#b87c48'
    c.fillRect(at(40, 14), 0, 14, 1024)
  }
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.repeat.set(1, 3)
  map.anisotropy = 8
  k.add(new THREE.PlaneGeometry(124, 126), k.mat('#ffffff', {map}), 0, -1.2, 0, {rx: -PI / 2, outline: false, cast: false, receive: false})
  return map
}

const LOOP = 42
/** How far along the loop the journey begins: with the sun clear in the window beside the dealer. */
const START = 3

/**
 * A poplar with its foot at `y`, about five `size` tall: leafy lumps that climb to a point, each a
 * little out of line. The low sun is behind it, so lit leaves show past the edge on the sun's side.
 */
const poplar = (k: Kit, x: number, y: number, z: number, size: number, o: Opt) => {
  const shade = k.mat('#8c8440', {emissive: '#6a4a24', power: 0.35})
  const lit = k.mat('#e8a844', {emissive: '#d8742c', power: 0.45})
  k.cyl(0.07 * size, 0.12 * size, 1.4 * size, '#5a3440', x, y + 0.7 * size, z, {...o, seg: 6})
  for (const [i, [up, r, tall, side]] of [[1.45, 0.42, 0.55, 0.08], [2.1, 0.5, 0.68, -0.11], [2.8, 0.45, 0.66, 0.1], [3.45, 0.35, 0.6, -0.07], [4.1, 0.22, 0.6, 0.03]].entries()) {
    const leaf = (c: THREE.Material, dx: number, dz: number, by: number) =>
      k.add(new THREE.SphereGeometry(r * by * size, 10, 8), c, x + dx * size, y + up * size, z + dz * size, {...o, ry: i}).scale.y = tall / r
    leaf(shade, side * 0.5, side, 1)
    leaf(lit, side * 0.5 - 0.13, side - 0.13, 0.9)
  }
}

/** Everything that rushes past. It repeats every LOOP metres, so it can jump back unseen. */
const land = (k: Kit) => {
  const far = new THREE.Group()
  const near = new THREE.Group()
  k.root.add(far, near)
  const low = -1.2
  const trees = Array.from({length: 13}, (_, i) => ({s: i % 2 ? 1 : -1, x: 13 + k.rand() * 19, z: (i / 13) * LOOP, size: 0.85 + k.rand() * 0.6, tall: i % 3 === 0}))
  k.batch(() => {
    const o = {parent: far, cast: false, receive: false, line: 1.8}
    for (const start of [14, 14 - LOOP]) {
      for (const {s, x, z, size, tall} of trees) {
        const at = start - z
        if (tall) {
          poplar(k, s * x, low, at, size * 1.35, o)
          continue
        }
        k.cyl(0.16 * size, 0.26 * size, 3 * size, '#5a3440', s * x, low + 1.5 * size, at, {...o, seg: 6})
        const leaf = (r: number, dx: number, dy: number, dz: number, c: Col, stretch = 1) => {
          k.add(new THREE.SphereGeometry(r * size, 12, 9), c, s * x + dx * size, low + dy * size, at + dz * size, o).scale.y = stretch
        }
        leaf(1.35, 0, 3.3, 0, '#8f7a3a', 0.85)
        leaf(1.0, 0.3, 2.9, 1.2, '#7a7a3e', 0.85)
        leaf(0.95, -0.3, 2.8, -1.2, '#b0803c', 0.85)
        leaf(0.8, 0, 4.2, 0.3, '#b0803c', 0.85)
      }
      // Straw bales, a fence, and a farmhouse with a solar roof on each side.
      for (const [s, x, z] of [[-1, 11, 5], [-1, 12.6, 6.6], [-1, 10.5, 25], [1, 11, 13], [1, 12.4, 15], [1, 10.8, 34]]) {
        k.cyl(0.75, 0.75, 1.2, '#f0c06a', s * x, low + 0.75, start - z, {...o, seg: 14, rx: PI / 2, ry: 0.4 * s})
      }
      for (let i = 0; i < 21; i++) for (const s of [-1, 1]) k.box(0.12, 1.2, 0.12, '#6e4440', s * 9.6, low + 0.6, start - i * 2, {...o, line: 1})
      for (const s of [-1, 1]) {
        const [x, z] = [s * 27, start - (s < 0 ? 17 : 30)]
        k.box(5, 3, 7, '#f0d2b0', x, low + 1.5, z, o)
        k.add(new THREE.CylinderGeometry(3.3, 3.3, 7.4, 3), '#a8485a', x, low + 4.2, z, {...o, rx: PI / 2, ry: 0}).rotation.set(PI / 2, PI, 0)
        for (const at of [-2, 0, 2]) k.box(0.1, 1, 0.9, k.glow('#ffc060', 1.15), x - s * 2.53, low + 1.6, z + at, {parent: far, outline: false, cast: false})
      }
    }
    for (const s of [-1, 1]) for (const y of [0.55, 1.0]) k.box(0.05, 0.06, LOOP * 2, '#6e4440', s * 9.6, low + y, 14 - LOOP, {...o, outline: false})
  }, far)

  // Close to the track: telegraph poles, whose shadows are the bars that sweep the table, and a poplar
  // in three gaps of every four. They stay low enough to show their tips, and leave the sun in the window.
  k.batch(() => {
    const o = {parent: near, line: 1.2}
    for (let i = 0; i < 8; i++) {
      const z = 14 - (i * LOOP) / 4
      k.box(0.24, 8.4, 0.24, '#6a4238', -6.2, low + 4.2, z, o)
      for (const y of [6.4, 7.2]) k.box(1.7, 0.13, 0.13, '#6a4238', -6.2, low + y, z, {...o, cast: false})
      const p = z - LOOP / 8
      if (i % 4 !== 2) poplar(k, -7.4, low, p, 0.95 + (i % 4) * 0.04, {...o, line: 0.8})
      k.box(0.2, 8.4, 0.2, '#6a4238', 8, low + 4.2, p, {...o, cast: false})
      k.box(1.7, 0.13, 0.13, '#6a4238', 8, low + 6.4, p, {...o, cast: false})
    }
    for (const x of [-6.9, -5.5, 7.3, 8.7]) k.box(0.025, 0.025, LOOP * 2, '#4a2c38', x, low + 6.55, 14 - LOOP, {parent: near, outline: false, cast: false})
  }, near)

  // Wind turbines on the skyline turn slowly.
  const wheels: THREE.Group[] = []
  for (const [x, z, h] of [[-37, -30, 11], [-29, -44, 9], [42, -22, 11], [33, -40, 9]]) {
    const wheel = new THREE.Group()
    wheel.position.set(x, low + h, z + 0.4)
    wheel.rotation.z = x
    k.root.add(wheel)
    k.batch(() => k.cyl(0.14, 0.26, h, '#f0cdb4', x, low + h / 2, z, {seg: 8, cast: false, receive: false, line: 2}))
    k.batch(() => {
      const o = {parent: wheel, cast: false, receive: false, line: 2}
      k.ball(0.34, '#f0cdb4', 0, 0, 0, o)
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * PI * 2
        k.box(0.28, 4, 0.08, '#f0cdb4', -Math.sin(a) * 2.1, Math.cos(a) * 2.1, 0, {...o, rz: a})
      }
    }, wheel)
    wheels.push(wheel)
  }

  const ground = fields(k)
  k.tick((time, delta) => {
    far.position.z = near.position.z = (START + time * SPEED) % LOOP
    ground.offset.y = ((START + time * SPEED) / LOOP) % 1
    for (const wheel of wheels) wheel.rotation.z += delta * 0.7
  })
}

// --- Things on the table and on the conductor ------------------------------------

const dressTable = (k: Kit) => {
  const table = k.table!
  const o = {parent: table, line: 0.5}
  const quiet = {...o, cast: false, line: 0.35}
  const top = 0.802
  k.batch(() => {
    // Brass caps on the corners of the rail, and foot plates bolted to the floor.
    for (const sx of [-1, 1]) {
      for (const [cz, sz] of [[0.37, 1], [-0.99, -1]]) {
        const path = Array.from({length: 5}, (_, i): Vec => {
          const a = 0.1 + (i / 4) * (PI / 2 - 0.2)
          return [sx * (1.16 + Math.cos(a) * 0.115), 0, cz + sz * Math.sin(a) * 0.115]
        })
        k.add(tube(path, path.map(() => 0.079), 14, 3).scale(1, 0.72, 1), BRASS, 0, 0.787, 0, {...o, cast: false})
      }
      for (const z of [-0.95, 0.33]) {
        k.box(0.26, 0.016, 0.26, BRASS, sx * 1.12, 0.024, z, o)
        for (const a of [-1, 1]) for (const b of [-1, 1]) k.cyl(0.014, 0.014, 0.014, DARK, sx * 1.12 + a * 0.1, 0.036, z + b * 0.1, {...quiet, seg: 6})
      }
    }
    // The rail's shadow ends in saw teeth along the narrow top of the brass strip below it. This keeps that top in plain shade.
    k.box(2.32, 0.002, 0.034, k.glow('#a8581c', 1), 0, 0.6412, 0.506, {parent: table, outline: false, cast: false})
    // The lamp every dining car has: brass foot, pleated shade, a fringe of beads.
    const [lx, lz] = [1.08, -0.24]
    k.add(loft([[top, 0.082, 0.082], [top + 0.014, 0.08, 0.08], [top + 0.03, 0.035, 0.035], [top + 0.06, 0.014, 0.014], [top + 0.1, 0.022, 0.022], [top + 0.13, 0.011, 0.011], [top + 0.24, 0.011, 0.011]], {power: 2, seg: 18, steps: 2}), BRASS, lx, 0, lz, o)
    k.foot(0.082, lx, 0.8, lz, o)
    const shade = k.mat('#ffc08a', {emissive: '#ff9c48', power: 1.05})
    k.add(new THREE.CylinderGeometry(0.06, 0.125, 0.135, 20, 1), shade, lx, top + 0.285, lz, o)
    k.cyl(0.063, 0.063, 0.012, BRASS, lx, top + 0.355, lz, {...quiet, seg: 18})
    k.add(new THREE.TorusGeometry(0.125, 0.007, 6, 24), BRASS, lx, top + 0.218, lz, {...quiet, rx: PI / 2})
    k.ball(0.014, BRASS, lx, top + 0.375, lz, quiet)
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * PI * 2
      k.add(new THREE.SphereGeometry(0.008, 6, 5), BRASS, lx + Math.cos(a) * 0.123, top + 0.203, lz + Math.sin(a) * 0.123, {...quiet, outline: false})
    }
    // Tea in a glass, in a railway glass-holder.
    const [gx, gz] = [-1.03, -0.06]
    k.foot(0.062, gx, 0.8, gz, o)
    k.cyl(0.062, 0.062, 0.008, BRASS, gx, top + 0.005, gz, o)
    k.cyl(0.039, 0.035, 0.066, BRASS, gx, top + 0.042, gz, {...o, seg: 18})
    k.cyl(0.036, 0.036, 0.05, '#d9783a', gx, top + 0.09, gz, {...o, seg: 18})
    k.cyl(0.037, 0.037, 0.016, '#f6e4cc', gx, top + 0.121, gz, {...quiet, seg: 18})
    k.cyl(0.031, 0.031, 0.002, '#a84e24', gx, top + 0.1295, gz, {...quiet, outline: false, seg: 18})
    k.add(new THREE.TorusGeometry(0.026, 0.006, 6, 14), BRASS, gx + 0.058, top + 0.05, gz, quiet)
    k.limb([gx - 0.01, top + 0.1, gz], [gx + 0.034, top + 0.18, gz - 0.02], 0.0035, '#f6e4cc', quiet)
    k.box(0.03, 0.014, 0.022, LINEN, gx - 0.045, top + 0.016, gz + 0.03, {...quiet, ry: 0.4})
  }, table)
  ticket(k, table, 0.66, top, 0.1)
  punch(k, table, 0.86, top, 0.1)
}

/** The conductor's ticket punch: pliers with crossed handles and a short jaw that has a slot for the ticket. */
const punch = (k: Kit, table: THREE.Group, x: number, y: number, z: number) => {
  const g = new THREE.Group()
  g.position.set(x, y, z)
  g.rotation.y = 0.5
  table.add(g)
  k.batch(() => {
    const o = {parent: g, line: 0.3}
    const steel = '#9c94a8'
    for (const s of [-1, 1]) {
      // One half: from the jaw, across the pivot, and out into a bowed handle. One half lies over the other.
      const h = s > 0 ? 0.017 : 0.01
      k.add(tube([[s * 0.009, h, -0.05], [s * 0.01, h, -0.024], [s * -0.004, h, 0.004], [s * -0.027, h, 0.03], [s * -0.041, h, 0.07], [s * -0.036, h, 0.13]], [0.008, 0.009, 0.009, 0.0075, 0.0075, 0.0065], 14, 5), steel, 0, 0, 0, o)
      k.box(0.015, 0.022, 0.05, steel, s * 0.0085, 0.013, -0.062, {...o, ry: s * 0.06})
    }
    k.cyl(0.0125, 0.0125, 0.03, BRASS, 0, 0.015, -0.002, {...o, seg: 14})
  }, g)
}

/** The player's ticket, folded once and punched. */
const ticket = (k: Kit, table: THREE.Group, x: number, y: number, z: number) => {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 512
  const c = canvas.getContext('2d')!
  c.fillStyle = '#f7e6c4'
  c.fillRect(0, 0, 256, 512)
  c.fillStyle = '#b8405a'
  c.fillRect(0, 0, 256, 96)
  c.fillRect(0, 420, 256, 14)
  c.fillStyle = '#fff4dc'
  c.textAlign = 'center'
  c.font = '800 58px Georgia, serif'
  c.fillText('SLEEPER', 128, 68, 230)
  c.fillStyle = '#3a2440'
  c.font = '800 120px Georgia, serif'
  c.fillText('7', 128, 330)
  c.font = '700 40px Georgia, serif'
  c.fillText('ONE NIGHT', 128, 400, 220)
  c.strokeStyle = c.fillStyle = '#3a2440'
  c.save()
  c.translate(128, 170)
  wingedWheel(c, 40)
  c.restore()
  for (const [px, py] of [[36, 470], [210, 130]]) {
    c.beginPath()
    c.arc(px, py, 14, 0, PI * 2)
    c.fill()
  }
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  const g = new THREE.Group()
  g.position.set(x, y, z)
  g.rotation.y = -0.22
  table.add(g)
  k.box(0.108, 0.003, 0.208, '#5a3440', 0, 0.002, 0, {parent: g, outline: false, cast: false})
  k.add(new THREE.PlaneGeometry(0.1, 0.2).rotateX(-PI / 2), k.mat('#ffffff', {map}), 0, 0.0045, 0, {parent: g, outline: false, cast: false})
}

const dressDealer = (k: Kit) => {
  const {head, body, arms} = k.dealer!
  k.batch(() => {
    const o = {parent: head, line: 0.7}
    const small = {...o, line: 0.35, cast: false}
    // A conductor's cap: gold band, a crown that widens to a flat top, and a short dark peak.
    const lean = {rx: -0.02}
    k.add(loft([[0.078, 0.176, 0.182], [0.13, 0.18, 0.187], [0.17, 0.198, 0.206, 0.002], [0.215, 0.216, 0.224, 0.002], [0.236, 0.206, 0.213], [0.246, 0.12, 0.125]], {power: 2, seg: 36}), NAVY, 0, 0, 0, {...o, ...lean})
    k.add(loft([[0.08, 0.181, 0.188], [0.132, 0.185, 0.193]], {power: 2, seg: 36}), BRASS, 0, 0, 0, {...small, ...lean})
    k.add(loft([[0.102, 0.183, 0.19], [0.117, 0.186, 0.193]], {power: 2, seg: 36}), '#8e3048', 0, 0, 0, {...small, ...lean, outline: false})
    k.add(loft([[0.21, 0.218, 0.226, 0.002], [0.222, 0.219, 0.227, 0.002]], {power: 2, seg: 36}), '#8e3048', 0, 0, 0, {...small, ...lean, outline: false})
    const peak = new THREE.Shape()
    peak.absellipse(0, 0, 0.158, 0.172, PI * 0.12, PI * 0.88, false, 0)
    peak.quadraticCurveTo(-0.16, 0.268, 0, 0.274)
    peak.quadraticCurveTo(0.16, 0.268, Math.cos(PI * 0.12) * 0.158, Math.sin(PI * 0.12) * 0.172)
    const cut = new THREE.ExtrudeGeometry(peak, {depth: 0.014, bevelEnabled: false, curveSegments: 14}).rotateX(PI / 2)
    k.add(cut, '#2e2848', 0, 0.118, 0.006, {...o, rx: 0.11, line: 0.5})
    // The badge: a wheel with wings.
    k.cyl(0.026, 0.026, 0.014, BRASS, 0, 0.176, 0.212, {...small, rx: PI / 2 - 0.25, seg: 18})
    k.cyl(0.015, 0.015, 0.017, '#8e3048', 0, 0.176, 0.213, {...small, outline: false, rx: PI / 2 - 0.25, seg: 14})
    for (const s of [-1, 1]) for (let i = 0; i < 2; i++) k.ball(1, BRASS, s * (0.047 - i * 0.006), 0.184 - i * 0.015, 0.207, {...small, rz: s * 0.28}).scale.set(0.025 - i * 0.005, 0.0075, 0.006)
  }, head)
  k.batch(() => {
    const o = {parent: body, line: 0.35, cast: false}
    // A watch chain across the coat, a whistle on a cord, and a ribbon for long service.
    k.add(tube([[0.09, 1.07, 0.166], [0.13, 1.035, 0.164], [0.17, 1.045, 0.15], [0.19, 1.08, 0.138]], [0.0055, 0.0055, 0.0055, 0.0055], 6, 5), BRASS, 0, 0, 0, o)
    k.add(tube([[-0.2, 1.38, 0.03], [-0.2, 1.3, 0.12], [-0.17, 1.2, 0.143], [-0.11, 1.17, 0.162], [-0.055, 1.22, 0.166]], [0.008, 0.008, 0.008, 0.008, 0.008], 6, 5), BRASS, 0, 0, 0, o)
    for (const [i, c] of ['#8e3048', LINEN, BRASS].entries()) k.box(0.02, 0.024, 0.008, c, 0.155 + i * 0.02, 1.2, 0.136 - i * 0.007, {...o, ry: 0.35, outline: i === 1})
  }, body)
  // Gold rings round the cuffs.
  k.batch(() => {
    const down = new THREE.Vector3(0, -0.12, 1).normalize()
    for (const s of [-1, 1]) {
      for (const [y, z] of [[0.885, 0.64], [0.888, 0.612]]) {
        k.cyl(0.06, 0.06, 0.012, BRASS, s * 0.441, y, z, {parent: arms, line: 0.25, cast: false, seg: 20}).quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), down)
      }
    }
  }, arms)
}

export const sunsetSleeperCar: SceneDef = {
  ...base,
  name: 'Sunset Sleeper Car',
  mood: 'A train crossing the plains at dusk. Bars of orange light sweep the table.',
  sky: ['#3f3f86', '#ffb070', '#c86a78'],
  fog: ['#e08a68', 0.011],
  hemi: ['#a08ce0', '#8a5a78', 1.2],
  // Ten degrees up and 45 to the left: low enough to reach right across the carriage.
  key: {color: '#ffb05c', power: 3.8, pos: [-7, 1.75, -7], area: 8.8},
  exposure: 1.12,
  bloom: [0.4, 0.5, 1],
  floor: 0.15,
  outline: ['#26142a', 0.011],
  table: {
    shape: 'rect', felt: '#b2665e', rim: '#a8683f', leg: '#7a4836', line: '#ffd58a',
    trim: BRASS, studs: BRASS, tray: '#6a3d30', shoe: '#5a3448',
    chips: ['#d8503c', '#4a62b0', '#e8b04a', '#f0e2cc', '#5a3468'],
    words: ['NIGHT TRAIN', 'PAYS 3 TO 2'],
    paint: c => {
      // A railway line runs round the edge of the cloth.
      const [w, near, far, r] = [1130, 335, -960, 130]
      c.strokeStyle = '#84404e'
      const loop = (out: number) => {
        c.beginPath()
        c.roundRect(-w - out, far - out, (w + out) * 2, near - far + out * 2, r + out)
        c.stroke()
      }
      c.lineCap = 'butt'
      c.lineWidth = 62
      c.setLineDash([13, 34])
      loop(0)
      c.setLineDash([])
      c.strokeStyle = '#e8b080'
      c.lineWidth = 6
      loop(19)
      loop(-19)
    },
  },
  dealer: {
    head: 'human', hat: 'none', outfit: 'coat', expression: 'warm', facialHair: 'moustache', fringe: false,
    skin: '#d99a72', cloth: NAVY, accent: '#8e3048', hair: '#e2d6cc', eye: '#3a2430', gloves: '#f6ecdc', metal: BRASS,
  },
  cardBack: '#9a2f4c',
  cardArt: c => wingedWheel(c, 72),
  build: k => {
    k.batch(() => {
      buildShell(k)
      for (let i = 0; i < POSTS.length - 1; i++) {
        const z = POSTS[i] - BAY / 2
        windowCurtains(k, -1, z)
        if (i < 2) windowCurtains(k, 1, z)
      }
      rack(k, -1, END + 0.3, 2)
      rack(k, 1, -1.2, 2)
      const shelf = HEAD + 0.105
      suitcase(k, -2.2, shelf, -2.1, [0.6, 0.24, 0.36], LEATHER, PI / 2)
      suitcase(k, -2.2, shelf, -2.95, [0.66, 0.27, 0.36], '#5a7a8a', PI / 2)
      k.cyl(0.17, 0.17, 0.22, ROSE, -2.2, shelf + 0.11, -4.1, {seg: 20, line: 0.6})
      k.cyl(0.18, 0.18, 0.05, LINEN, -2.2, shelf + 0.21, -4.1, {seg: 20, line: 0.5})
      suitcase(k, -2.2, shelf, -4.9, [0.7, 0.25, 0.36], PLUM, PI / 2)
      suitcase(k, -2.2, shelf, -6.4, [0.7, 0.26, 0.36], LEATHER, PI / 2)
      suitcase(k, 2.2, shelf, -0.6, [0.66, 0.25, 0.36], LEATHER, -PI / 2)
      suitcase(k, 2.2, shelf, 0.25, [0.6, 0.22, 0.36], '#5a7a8a', -PI / 2)

      for (const z of [-3.55, -5.75]) {
        bench(k, -1.86, z, 1)
        bench(k, -1.86, z - 0.1, -1)
      }
      cat(k, -1.62, 0.49, -3.15)
      berth(k, -1.3, true, 'BERTH 7')
      berth(k, -3.5, false, '8')
      berth(k, -5.7, false, '9')

      // Luggage waiting by the wall on the left.
      nook(k, -2.1, 0.1, 0.5, 0.95)
      nook(k, -2.18, -0.85, 0.24, 0.62, -0.1)
      suitcase(k, -2.1, 0.002, 0.1, [0.95, 0.42, 0.5], '#5a7a8a', PI / 2)
      suitcase(k, -2.12, 0.432, 0.14, [0.68, 0.24, 0.42], LEATHER, PI / 2 + 0.12)
      suitcase(k, -2.18, 0.002, -0.85, [0.62, 0.5, 0.24], PLUM, PI / 2 - 0.1)
      // A window seat on the right, with cushions, a blanket and a book left open.
      nook(k, 2.12, -0.2, 0.6, 2)
      k.box(0.6, 0.38, 2, WOOD, 2.12, 0.19, -0.2, {line: 0.8})
      for (const at of [-0.5, 0.5]) k.box(0.03, 0.22, 0.84, PALE, 1.81, 0.2, -0.2 + at, {cast: false, line: 0.5})
      pad(k, 0.64, 0.14, 1.98, PLUM, 2.11, 0.45, -0.2, {line: 0.8})
      pad(k, 0.14, 0.38, 0.42, INDIGO, 2.3, 0.7, -0.8, {rz: -0.25, line: 0.8})
      pad(k, 0.14, 0.36, 0.4, ROSE, 2.28, 0.69, -0.38, {rz: -0.3, ry: 0.15, line: 0.8})
      for (let i = 0; i < 3; i++) pad(k, 0.44, 0.07, 0.5, [INDIGO, LINEN, INDIGO][i], 2.08, 0.56 + i * 0.065, 0.42, {line: 0.6})
      for (const s of [-1, 1]) k.box(0.2, 0.02, 0.15, LINEN, 2.02, 0.545, -0.02 + s * 0.075, {rx: s * -0.14, line: 0.5, cast: false})
    })
    berthCurtains(k)
    dressTable(k)
    dressDealer(k)
    paintSky(k)
    land(k)

    // The lamp on the table and the one in the open berth light pools with crisp edges. The ceiling lamps
    // share a weak fill, and their pools are painted on the ceiling.
    k.point('#ffbe80', 2.2, 1.08, 1.1, -0.24, 1, {step: true})
    k.point('#ffcf9a', 0.9, 0, 2.2, -4.6, 7)
    k.point('#ffb870', 2, 2.1, 1.35, -1.6, 1, {step: true})
    // What the ceiling lamps over the table give the dealer's face.
    k.point('#ffd2a6', 0.75, 0.35, 1.95, -0.62, 2.4)
    k.particles(70, '#ffdca0', 0.022, [-0.6, 1.7, -2], [3.4, 1.8, 5], [0.03, -0.012, 0.06], {sway: 0.05, add: true, opacity: 0.6})
  },
}
