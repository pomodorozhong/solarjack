import * as THREE from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import type {Col, Kit, Opt, SceneDef, Vec} from '../kit.ts'
import {drape, frontOf, tube} from '../shapes.ts'
import {PI, base, orb} from './props.ts'

const WHITE = '#e6eaf1'
const STEEL = '#aab4c4'
const SLATE = '#5d6c84'
const ORANGE = '#ff7a3a'
const LAMP = '#c4ecff'
const GREENS = ['#2f9a58', '#5cc46c', '#1f7a4c']

/** The window: a ring standing in the end wall, cut off at the bottom by a sill. */
const RING = {y: 2.2, r: 3.5, z: -5.1, sill: 0.34}
/** Inside faces of the side walls, and the middles of the bays between their ribs. */
const WALL = 4.85
const BAYS = [-4.05, -2.15, -0.25, 1.65]

/** A picture painted in code. Units inside `draw` are whatever the caller scales to. */
const painting = (w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) => {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d')!)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 16
  return map
}

/** A box with its edges cut off. Lighter to draw than `k.rbox`, for the many small fittings. */
const slab = (k: Kit, w: number, h: number, d: number, c: Col | THREE.Material, x: number, y: number, z: number, o?: Opt) =>
  k.add(new RoundedBoxGeometry(w, h, d, 1, Math.min(w, h, d) * 0.2), c, x, y, z, o)

// --- The garden ------------------------------------------------------------

// A pointed leaf standing on its stem, and a fruit, one unit in size. Shared, so each outline is worked out once.
const leafShape = new THREE.LatheGeometry([[0.001, 0], [0.26, 0.14], [0.5, 0.42], [0.34, 0.72], [0.001, 1]].map(([x, y]) => new THREE.Vector2(x, y)), 6)
const fruitShape = new THREE.SphereGeometry(1, 12, 8)

const fruit = (k: Kit, r: number, c: Col, x: number, y: number, z: number) => k.add(fruitShape, c, x, y, z, {line: 0.5}).scale.setScalar(r)

const leaf = (k: Kit, at: Vec, length: number, width: number, tilt: number, turn: number, c: Col, o: Opt = {}) => {
  const mesh = k.add(leafShape, c, ...at, {line: 0.5, ...o})
  mesh.scale.set(width, length, width * 0.24)
  mesh.rotation.set(tilt, turn, 0, 'YXZ')
}

const lettuce = (k: Kit, x: number, y: number, z: number, s: number) => {
  for (let ring = 0; ring < 3; ring++) {
    for (let i = 0; i < 5; i++) {
      leaf(k, [x, y, z], (0.3 - ring * 0.04) * s, 0.2 * s, 1.15 - ring * 0.42, (i / 5) * PI * 2 + ring * 0.6, ring === 2 ? '#a4e07a' : GREENS[1 - ring])
    }
  }
}

/** A staked vine with fruit in bunches. */
const tomato = (k: Kit, x: number, y: number, z: number, h: number, c: Col) => {
  k.cyl(0.012, 0.012, h, STEEL, x, y + h / 2, z, {line: 0.3, seg: 6})
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4 + z
    const up = 0.12 + (i / 11) * (h - 0.14)
    leaf(k, [x, y + up, z], 0.3 - (i / 11) * 0.08, 0.16, 1.05, a, GREENS[i % 2])
    if (i % 2) fruit(k, 0.052, c, x + Math.sin(a + 1) * 0.12, y + up - 0.04, z + Math.cos(a + 1) * 0.12)
  }
}

/** Long arching leaves on a stalk, like a young banana. */
const palm = (k: Kit, x: number, y: number, z: number, h: number) => {
  k.add(tube([[x, y, z], [x + 0.02, y + h * 0.3, z], [x, y + h * 0.55, z]], [0.05, 0.04, 0.03], 8), '#7fa85a', 0, 0, 0, {line: 0.6})
  for (let i = 0; i < 9; i++) leaf(k, [x, y + h * (0.36 + i * 0.022), z], h * (0.62 - i * 0.02), h * 0.2, 1.15 - i * 0.12, i * 2.4, GREENS[i % 3], {line: 0.7})
}

/** A clipped dwarf tree with oranges in it. */
const orangeTree = (k: Kit, x: number, y: number, z: number, h: number) => {
  k.cyl(0.035, 0.05, h * 0.5, '#7a644e', x, y + h * 0.25, z, {seg: 8, line: 0.6})
  const crown: Vec[] = [[0, 0.72, 0], [0.16, 0.56, 0.1], [-0.17, 0.58, 0.05], [0.03, 0.55, -0.18]]
  crown.forEach(([dx, dy, dz], i) => k.ball(h * (0.25 - i * 0.012), GREENS[i % 2], x + dx * h, y + dy * h, z + dz * h))
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4
    fruit(k, 0.04, '#ff9a3a', x + Math.cos(a) * h * 0.31, y + h * (0.5 + (i % 4) * 0.09), z + Math.sin(a) * h * 0.29)
  }
}

/** A stem that hangs over an edge, towards the room. */
const trailer = (k: Kit, x: number, y: number, z: number, drop: number, way: number) => {
  k.add(tube([[x, y, z], [x + way * 0.1, y + 0.03, z], [x + way * 0.14, y - drop * 0.5, z + 0.03], [x + way * 0.12, y - drop, z]], [0.01, 0.01, 0.009, 0.006], 6), GREENS[2], 0, 0, 0, {line: 0.3})
  const count = Math.round(drop / 0.07)
  for (let i = 0; i < count; i++) leaf(k, [x + way * 0.14, y - 0.02 - i * 0.07, z + 0.02], 0.13, 0.1, 2.1, way * (PI / 2) + (i % 2 ? 0.9 : -0.9), GREENS[i % 2], {line: 0.4})
}

// --- The station -----------------------------------------------------------

const stencil = (text: string, small: string) =>
  painting(256, 128, c => {
    c.fillStyle = WHITE
    c.fillRect(0, 0, 256, 128)
    c.fillStyle = ORANGE
    c.fillRect(0, 0, 18, 128)
    c.fillStyle = '#3a4a64'
    c.textBaseline = 'middle'
    c.font = '800 76px system-ui, sans-serif'
    c.fillText(text, 36, 48)
    c.font = '700 24px system-ui, sans-serif'
    c.fillText(small, 38, 104)
  })

const screen = (kind: number) =>
  painting(384, 256, c => {
    c.fillStyle = '#0c2233'
    c.fillRect(0, 0, 384, 256)
    c.strokeStyle = c.fillStyle = '#6fe0ff'
    c.lineWidth = 5
    c.font = '700 26px system-ui, sans-serif'
    c.fillText(kind ? 'WATER LOOP' : 'CROP CYCLE 214', 22, 40)
    c.fillRect(22, 54, 340, 3)
    if (kind) {
      for (let i = 0; i < 7; i++) {
        const h = 40 + Math.abs(Math.sin(i * 1.7)) * 100
        c.fillStyle = i === 4 ? '#ff9a5a' : '#58d08a'
        c.fillRect(30 + i * 48, 232 - h, 30, h)
      }
    } else {
      c.beginPath()
      for (let i = 0; i <= 20; i++) c.lineTo(24 + i * 11, 160 - Math.sin(i * 0.6) * 34 - i * 2)
      c.stroke()
      c.strokeStyle = '#58d08a'
      c.beginPath()
      c.arc(308, 150, 42, 0, PI * 1.5)
      c.stroke()
      c.fillStyle = '#58d08a'
      for (let i = 0; i < 6; i++) c.fillRect(26 + i * 36, 206, 24, i < 4 ? 24 : 6)
    }
  })

/** The deck, painted in metres: plates, bolts, a walkway round the table and its markings. */
const deck = (k: Kit) => {
  const map = painting(2048, 2166, c => {
    const scale = 2048 / 10.4
    c.setTransform(scale, 0, 0, scale, 1024, 5.3 * scale)
    c.fillStyle = '#c3cbd9'
    c.fillRect(-6, -6, 12, 12)
    const seam = '#7f8ca3'
    for (let row = -5; row < 6; row++) {
      for (let column = -4; column < 4; column++) {
        const [x, z] = [column * 1.3, row]
        if (k.rand() < 0.3) {
          c.fillStyle = k.rand() < 0.5 ? '#b5bfd0' : '#ced5e1'
          c.fillRect(x, z, 1.3, 1)
        }
        c.strokeStyle = seam
        c.lineWidth = 0.022
        c.strokeRect(x, z, 1.3, 1)
        c.fillStyle = seam
        for (const [bx, bz] of [[0.09, 0.09], [1.21, 0.09], [0.09, 0.91], [1.21, 0.91]]) {
          c.beginPath()
          c.arc(x + bx, z + bz, 0.02, 0, PI * 2)
          c.fill()
        }
      }
    }
    // A darker round pad under the table, so its white base stands out.
    c.fillStyle = '#7d8ba4'
    c.beginPath()
    c.ellipse(0, -0.5, 2.25, 1.95, 0, 0, PI * 2)
    c.fill()
    c.strokeStyle = ORANGE
    c.lineWidth = 0.07
    c.stroke()
    c.strokeStyle = '#93a1b8'
    c.lineWidth = 0.02
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * PI * 2
      c.beginPath()
      c.moveTo(Math.cos(a) * 1.0, -0.5 + Math.sin(a) * 0.85)
      c.lineTo(Math.cos(a) * 2.2, -0.5 + Math.sin(a) * 1.9)
      c.stroke()
    }
    for (const side of [-1, 1]) {
      // Guide lines beside the planters, with arrows along the aisle.
      c.fillStyle = ORANGE
      c.fillRect(side * 3.12 - 0.03, -5, 0.06, 7)
      c.fillStyle = '#56657f'
      for (const z of [-3.6, -2.9]) {
        c.beginPath()
        for (const [x, d] of [[-0.16, 0.2], [0, 0], [0.16, 0.2], [0.16, 0.34], [0, 0.14], [-0.16, 0.34]]) c.lineTo(side * 2.6 + x, z + d)
        c.fill()
      }
      // A maintenance hatch with warning stripes.
      c.save()
      c.translate(side * 2.62, 0.35)
      c.fillStyle = '#8f9cb3'
      c.fillRect(-0.36, -0.46, 0.72, 0.92)
      c.strokeStyle = '#4b5972'
      c.lineWidth = 0.03
      c.strokeRect(-0.36, -0.46, 0.72, 0.92)
      c.fillStyle = '#4b5972'
      for (let i = 0; i < 6; i++) c.fillRect(-0.24, -0.3 + i * 0.12, 0.48, 0.05)
      c.restore()
    }
  })
  k.add(new THREE.PlaneGeometry(10.4, 11), k.mat('#ffffff', {map}), 0, 0, 0.2, {rx: -PI / 2, outline: false, cast: false})
}

const hull = (k: Kit) => {
  const plain = {outline: false}
  const quiet = {cast: false, line: 0.6}
  // The end wall, with the window cut out of it. It casts a shadow, so the sun only comes in through the ring.
  const [low, inner] = [RING.sill - RING.y, RING.r - 0.1]
  const wall = new THREE.Shape([[-5.2, -0.1], [5.2, -0.1], [5.2, 6.4], [-5.2, 6.4]].map(([x, y]) => new THREE.Vector2(x, y)))
  const hole = new THREE.Path()
  hole.absarc(0, RING.y, inner, Math.asin(low / inner), PI - Math.asin(low / inner), false)
  wall.holes.push(hole)
  k.add(new THREE.ExtrudeGeometry(wall, {depth: 0.3, bevelEnabled: false, curveSegments: 72}), WHITE, 0, 0, RING.z - 0.3, plain)
  const ring = (r: number, tube: number, c: Col, z: number, line = 1) => k.add(new THREE.TorusGeometry(r, tube, 12, 96), c, 0, RING.y, RING.z + z, {line})
  ring(RING.r, 0.24, WHITE, 0)
  ring(RING.r + 0.03, 0.09, ORANGE, 0.22, 0.7)
  ring(RING.r - 0.25, 0.05, SLATE, 0.05, 0.6)
  for (let i = 0; i < 12; i++) {
    const a = ((i + 0.5) / 12) * PI * 2
    const [x, y] = [Math.cos(a), Math.sin(a)]
    if (RING.y + y * RING.r < 0.2) continue
    slab(k, 0.62, 0.3, 0.2, STEEL, x * (RING.r + 0.02), RING.y + y * (RING.r + 0.02), RING.z + 0.2, {rz: a, line: 0.8})
    for (const out of [-0.2, 0.24]) k.cyl(0.04, 0.04, 0.03, SLATE, x * (RING.r + out), RING.y + y * (RING.r + out), RING.z + 0.31, {rx: PI / 2, ...quiet, line: 0.4, seg: 6})
  }
  // The sill, with a rail and a row of small pots at its ends.
  k.rbox(6.1, RING.sill, 0.5, WHITE, 0, RING.sill / 2 + 0.01, RING.z + 0.12)
  slab(k, 6.1, 0.05, 0.03, ORANGE, 0, RING.sill - 0.1, RING.z + 0.38, quiet)
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const x = side * (1.25 + i * 0.42)
      k.cyl(0.13, 0.1, 0.17, i % 2 ? ORANGE : STEEL, x, RING.sill + 0.09, RING.z + 0.14, {seg: 14, line: 0.7})
      lettuce(k, x, RING.sill + 0.15, RING.z + 0.14, 0.95)
    }
  }

  // Ceiling: a flat middle with sloping shoulders, and lamps set in it.
  k.box(7.6, 0.3, 11, WHITE, 0, 6.2, 0.2, plain)
  for (const side of [-1, 1]) {
    const x = side * (WALL + 0.15)
    k.box(0.3, 6.4, 11, WHITE, x, 3.1, 0.2, plain)
    k.box(2.4, 0.2, 11, '#d3dae5', side * 4.15, 5.35, 0.2, {...plain, rz: side * -0.85})
    slab(k, 0.16, 0.08, 9, k.glow(LAMP, 1.5), side * 2.7, 6.03, -0.6, {outline: false, cast: false})
    // Ribs, a coloured band, a kick plate and a handrail tie the bays together.
    for (const z of [-5, -3.1, -1.2, 0.7, 2.6]) {
      slab(k, 0.24, 4.7, 0.26, STEEL, side * (WALL - 0.04), 2.35, z, {cast: false})
      slab(k, 0.22, 2.35, 0.26, STEEL, side * 4.05, 5.25, z, {cast: false, rz: side * 0.72})
      slab(k, 0.05, 0.34, 0.12, k.glow(LAMP, 1.5), side * (WALL - 0.17), 3.5, z, {outline: false, cast: false})
    }
    k.box(0.03, 0.16, 9.6, ORANGE, side * (WALL - 0.02), 3.32, 0.4, {...quiet, outline: false})
    // The skirting and the corner post also cover the seams, where a hair of sun would slip past the shadow.
    k.box(0.12, 0.16, 10, SLATE, side * (WALL - 0.03), 0.09, 0, quiet)
    k.box(0.3, 6, 0.16, STEEL, side * (WALL - 0.06), 3, RING.z + 0.06, {cast: false, outline: false})
    k.limb([side * 4.66, 1.72, -4.8], [side * 4.66, 1.72, 4], 0.03, ORANGE, quiet)
    for (const z of BAYS) for (const d of [-0.7, 0.7]) k.box(0.2, 0.03, 0.03, STEEL, side * 4.75, 1.72, z + d, {...quiet, line: 0.4})
  }

  // What fills each bay. The two sides carry the same kit in a different order.
  const sheet = (map: THREE.Texture, w: number, h: number, side: number, y: number, z: number, lit = false) =>
    k.add(new THREE.PlaneGeometry(w, h), lit ? new THREE.MeshBasicMaterial({map}) : k.mat('#ffffff', {map}), side * (WALL - 0.115), y, z, {ry: side * (-PI / 2), outline: false, cast: false})
  const panel = (side: number, z: number, y: number, h: number, c: Col = '#d3dae5') => slab(k, 0.09, h, 1.5, c, side * (WALL - 0.03), y, z, quiet)
  const board = (side: number, z: number, kind: number) => {
    panel(side, z, 2.5, 1.15)
    slab(k, 0.12, 0.76, 1.06, '#3a4a64', side * (WALL - 0.04), 2.52, z, quiet)
    sheet(screen(kind), 0.96, 0.64, side, 2.53, z, true)
    for (let i = 0; i < 4; i++) slab(k, 0.05, 0.06, 0.08, [ORANGE, STEEL, STEEL, '#58d08a'][i], side * (WALL - 0.09), 2.04, z - 0.3 + i * 0.2, {...quiet, line: 0.35})
  }
  const lock = (side: number, z: number, text: string) => {
    panel(side, z, 2.45, 1.4)
    const turn = {rz: PI / 2, line: 0.7, cast: false}
    k.cyl(0.52, 0.52, 0.14, STEEL, side * (WALL - 0.05), 2.38, z, {...turn, seg: 40})
    k.cyl(0.42, 0.42, 0.2, WHITE, side * (WALL - 0.05), 2.38, z, {...turn, seg: 40})
    k.add(new THREE.TorusGeometry(0.2, 0.026, 8, 28), ORANGE, side * (WALL - 0.22), 2.38, z, {ry: PI / 2, ...quiet})
    for (let i = 0; i < 3; i++) k.box(0.03, 0.4, 0.035, ORANGE, side * (WALL - 0.21), 2.38, z, {rx: (i / 3) * PI, ...quiet, line: 0.4})
    for (let i = 0; i < 8; i++) {
      const a = ((i + 0.5) / 8) * PI * 2
      k.ball(0.028, SLATE, side * (WALL - 0.13), 2.38 + Math.sin(a) * 0.47, z + Math.cos(a) * 0.47, {...quiet, line: 0.3})
    }
    sheet(stencil(text, 'GARDEN DECK'), 0.5, 0.25, side, 3.02, z - side * 0.45)
  }
  const vents = (side: number, z: number) => {
    panel(side, z, 2.5, 1.15)
    for (let i = 0; i < 6; i++) slab(k, 0.07, 0.06, 0.66, SLATE, side * (WALL - 0.09), 2.18 + i * 0.13, z - 0.3, {...quiet, line: 0.4, rz: side * 0.4})
    for (const [i, c] of [ORANGE, STEEL, '#4f8fd8'].entries()) {
      const at = z + 0.2 + i * 0.17
      k.limb([side * (WALL - 0.12), 0.9, at], [side * (WALL - 0.12), 4.1, at], 0.045, c, quiet)
      for (const y of [2.1, 2.95]) k.cyl(0.07, 0.07, 0.07, SLATE, side * (WALL - 0.12), y, at, {...quiet, line: 0.5, seg: 14})
    }
  }
  /** A shelf of trailing plants. */
  const rack = (side: number, z: number) => {
    slab(k, 0.62, 0.2, 1.55, WHITE, side * 4.5, 2.3, z)
    k.box(0.5, 0.02, 1.4, '#4a3a30', side * 4.5, 2.405, z, {outline: false, cast: false})
    for (let i = 0; i < 5; i++) {
      lettuce(k, side * 4.42, 2.4, z - 0.6 + i * 0.3, 0.9)
      trailer(k, side * 4.22, 2.41, z - 0.62 + i * 0.3, 0.35 + k.rand() * 0.45, -side)
    }
  }
  // Under the rail every bay has a lower panel, screwed on, with a slot or a socket in it.
  for (const side of [-1, 1]) {
    BAYS.forEach((z, i) => {
      const at = side * (WALL - 0.09)
      slab(k, 0.07, 0.82, 1.5, '#d3dae5', side * (WALL - 0.03), 1.2, z, quiet)
      for (const dy of [-0.33, 0.33]) for (const dz of [-0.66, 0.66]) k.cyl(0.022, 0.022, 0.03, SLATE, side * (WALL - 0.065), 1.2 + dy, z + dz, {...quiet, line: 0.3, rz: PI / 2, seg: 8})
      if (i % 2) for (let n = 0; n < 3; n++) slab(k, 0.05, 0.05, 0.6, SLATE, at, 1.08 + n * 0.12, z, {...quiet, line: 0.4})
      else {
        slab(k, 0.05, 0.3, 0.44, STEEL, at, 1.2, z + 0.2, {...quiet, line: 0.5})
        k.cyl(0.05, 0.05, 0.05, ORANGE, at, 1.2, z - 0.3, {...quiet, line: 0.5, rz: PI / 2, seg: 16})
      }
    })
  }
  const [a, b, c, d] = BAYS
  rack(-1, a)
  rack(1, a)
  board(-1, b, 0)
  lock(1, b, 'B-13')
  lock(-1, c, 'A-07')
  board(1, c, 1)
  vents(-1, d)
  vents(1, d)

  for (const side of [-1, 1]) {
    // The trough: a white tub on feet, soil, a drip line and a lamp over the crop.
    const x = side * 3.9
    const [near, far] = [0.3, -4.7]
    const [middle, long] = [(near + far) / 2, near - far]
    k.rbox(1, 0.5, long, WHITE, x, 0.36, middle)
    slab(k, 0.92, 0.12, long - 0.1, SLATE, x, 0.08, middle, {line: 0.6})
    k.rbox(1.06, 0.07, long + 0.06, STEEL, x, 0.62, middle, {line: 0.7})
    k.box(0.86, 0.02, long - 0.16, '#4a3a30', x, 0.655, middle, {outline: false, cast: false})
    k.box(0.02, 0.1, long - 0.3, ORANGE, x - side * 0.505, 0.4, middle, {outline: false, cast: false})
    for (let i = 0; i < 5; i++) {
      const z = far + 0.5 + i
      slab(k, 0.04, 0.26, 0.5, STEEL, x - side * 0.5, 0.3, z, {...quiet, line: 0.5})
      k.ball(0.026, k.glow('#58e09a', 1.6), x - side * 0.525, 0.36, z + 0.17, {outline: false, cast: false})
    }
    for (const dx of [-0.2, 0.2]) k.limb([x + dx, 0.69, far + 0.1], [x + dx, 0.69, near - 0.1], 0.014, '#30405c', {...quiet, line: 0.3})
    for (const z of [far + 0.3, -2.2, near - 0.3]) {
      k.limb([side * WALL, 2.12, z], [x, 2.02, z], 0.022, STEEL, {...quiet, line: 0.5})
      k.limb([x, 2.02, z], [x, 1.96, z], 0.022, STEEL, {...quiet, line: 0.5})
    }
    slab(k, 0.26, 0.07, long - 0.2, WHITE, x, 1.95, middle, {...quiet})
    slab(k, 0.17, 0.03, long - 0.3, k.glow(LAMP, 1.6), x, 1.91, middle, {outline: false, cast: false})

    // The crop, tall by the window and low by the player.
    palm(k, x + side * 0.1, 0.64, -4.35, 1.5)
    orangeTree(k, x - side * 0.08, 0.64, -3.45, side < 0 ? 1.05 : 1.15)
    for (const [i, dx] of [0.2, -0.18, 0.2].entries()) tomato(k, x + side * dx, 0.64, -2.7 + i * 0.36, 0.98 - i * 0.08, i === 1 ? '#ffb13a' : '#e8452f')
    for (let i = 0; i < 8; i++) lettuce(k, x + (i % 2 ? 0.22 : -0.22), 0.65, -1.62 + Math.floor(i / 2) * 0.46, 1)
    for (let i = 0; i < 9; i++) trailer(k, x - side * 0.43, 0.66, -4.45 + i * 0.3 + k.rand() * 0.14, 0.18 + k.rand() * 0.26, -side)
  }

  // Loose kit on the deck beside the player: a crate and a tank on one side, seedling trays on the other.
  k.rbox(0.72, 0.6, 0.72, WHITE, -3.75, 0.315, 1.05)
  for (const z of [0.84, 1.26]) slab(k, 0.76, 0.64, 0.07, ORANGE, -3.75, 0.325, z, {line: 0.5})
  slab(k, 0.1, 0.12, 0.2, SLATE, -3.38, 0.42, 1.05, quiet)
  k.cyl(0.2, 0.2, 0.5, '#4f8fd8', -3.8, 0.88, 1.05, {seg: 24})
  k.cyl(0.09, 0.14, 0.09, STEEL, -3.8, 1.17, 1.05, {seg: 16, line: 0.6})
  for (let i = 0; i < 2; i++) {
    slab(k, 0.8, 0.05, 0.8, STEEL, 3.8, 0.12 + i * 0.52, 1.1, {line: 0.7})
    for (const dx of [-0.36, 0.36]) for (const dz of [-0.36, 0.36]) if (!i) k.cyl(0.02, 0.02, 0.62, SLATE, 3.8 + dx, 0.33, 1.1 + dz, {seg: 8, line: 0.4})
    for (let n = 0; n < 9; n++) {
      const [px, pz] = [3.54 + (n % 3) * 0.26, 0.84 + Math.floor(n / 3) * 0.26]
      k.cyl(0.085, 0.065, 0.12, n % 2 ? WHITE : ORANGE, px, 0.21 + i * 0.52, pz, {seg: 10, line: 0.5})
      for (let l = 0; l < 3; l++) leaf(k, [px, 0.26 + i * 0.52, pz], 0.17, 0.09, 0.6, l * 2.1 + n, GREENS[(l + n) % 2])
    }
  }
}

// --- Outside ---------------------------------------------------------------

const space = (k: Kit) => {
  const far = {outline: false, cast: false, receive: false}
  // Far behind the planet, so none of them shows in front of it.
  k.particles(900, '#ffffff', 0.75, [0, 20, -160], [330, 210, 20], [0, 0, 0], {fog: false})
  k.particles(110, '#bcd8ff', 1.7, [0, 20, -160], [330, 210, 20], [0, 0, 0], {fog: false})
  orb(k, '#fff6e6', 3, 1.9, -16.5, 16.2, -70)

  // The planet is so near that only the top of it fits the window. It is painted, not lit: the day side,
  // then a night side laid over it.
  const R = 60
  const at: Vec = [13, -53, -64]
  const land = ['#3f9a6a', '#58b070', '#c9b37a']
  const map = painting(2048, 2048, c => {
    c.fillStyle = '#2468cc'
    c.fillRect(0, 0, 2048, 2048)
    const blob = (x: number, y: number, r: number, stretch: number, color: Col) => {
      c.fillStyle = color as string
      c.beginPath()
      const turn = k.rand() * 6
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * PI * 2
        const reach = r * (0.62 + 0.22 * Math.sin(a * 3 + turn) + 0.12 * Math.sin(a * 7 + turn * 2) + k.rand() * 0.12)
        c.lineTo(x + Math.cos(a) * reach * stretch, y + Math.sin(a) * reach)
      }
      c.fill()
    }
    for (let i = 0; i < 34; i++) blob(k.rand() * 2048, 500 + k.rand() * 1048, 90 + k.rand() * 130, 1.5, '#3080e0')
    for (let i = 0; i < 15; i++) {
      const [x, y, r] = [(i + k.rand() * 0.7) * 137, 620 + k.rand() * 800, 60 + k.rand() * 90]
      blob(x, y, r + 16, 1.2, '#5fb4ee')
      blob(x, y, r, 1.2, land[0])
      blob(x + r * 0.1, y - r * 0.1, r * 0.62, 1.2, land[1 + (i % 2)])
    }
    // Clouds: long streaks in bands and a few cyclones, each with a flat blue shadow.
    c.lineCap = 'round'
    const strokes: (() => void)[] = []
    for (let i = 0; i < 44; i++) {
      const [x, y] = [k.rand() * 2048, 480 + k.rand() * 1088]
      for (let n = 0; n < 4; n++) {
        const [dx, dy, w, long, bend] = [(k.rand() - 0.5) * 90, (n - 1.5) * 19, 7 + k.rand() * 13, 18 + k.rand() * 62, (k.rand() - 0.5) * 40]
        strokes.push(() => {
          c.lineWidth = w
          c.beginPath()
          c.moveTo(x + dx - long, y + dy)
          c.quadraticCurveTo(x + dx, y + dy + bend, x + dx + long, y + dy)
          c.stroke()
        })
      }
    }
    for (let i = 0; i < 7; i++) {
      const [x, y, s] = [150 + i * 290, 700 + k.rand() * 640, 0.7 + k.rand() * 0.6]
      for (let arm = 0; arm < 3; arm++) {
        strokes.push(() => {
          for (let n = 0; n < 22; n++) {
            const a = arm * 2.1 + n * 0.17
            c.lineWidth = (26 - n) * s
            c.beginPath()
            c.arc(x, y, (14 + n * 4.6) * s, a, a + 0.2)
            c.stroke()
          }
        })
      }
    }
    for (const [color, dx, dy] of [['#1d58b4', 7, 10], ['#f2f7ff', 0, 0]] as const) {
      c.save()
      c.translate(dx, dy)
      c.strokeStyle = color
      for (const stroke of strokes) stroke()
      c.restore()
    }
  })
  map.wrapS = THREE.RepeatWrapping
  map.repeat.set(2, 1)
  // Its axis points at the window, so the ground slides past sideways and the poles stay out of sight.
  const axis = new THREE.Group()
  axis.position.set(...at)
  axis.rotation.x = 1.92
  k.root.add(axis)
  const planet = k.add(new THREE.SphereGeometry(R, 128, 96), new THREE.MeshBasicMaterial({map, fog: false}), 0, 0, 0, {...far, parent: axis})
  k.tick((_, delta) => (planet.rotation.y += delta * 0.004))
  // Air: two flat rims, shifted towards the sun so they thin out on the night side.
  for (const [size, color, opacity] of [[1.045, '#3f8cff', 0.35], [1.018, '#a8deff', 0.95]] as const) {
    const air = k.add(new THREE.SphereGeometry(R * size, 96, 40), k.glow(color, 0.9, {fog: false, opacity}), at[0] - 0.7, at[1] + 0.2, at[2], far)
    ;(air.material as THREE.MeshBasicMaterial).side = THREE.BackSide
  }
  const night = new THREE.Group()
  night.position.set(...at)
  night.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0.12, 0.1).normalize())
  k.root.add(night)
  for (const [size, spread, opacity] of [[1.002, 1.53, 0.45], [1.004, 1.45, 0.88]]) {
    k.add(new THREE.SphereGeometry(R * size, 128, 40, 0, PI * 2, 0, spread), k.glow('#071236', 1, {fog: false, opacity}), 0, 0, 0, {...far, parent: night})
  }
  k.batch(() => {
    // Cities, in clusters.
    const city = k.glow('#ffc878', 1.5, {fog: false})
    for (let i = 0; i < 110; i++) {
      const [polar, around] = [0.8 + k.rand() * 0.6, k.rand() * PI * 2]
      for (let n = 0; n < 7; n++) {
        const [p, a] = [polar + (k.rand() - 0.5) * 0.07, around + (k.rand() - 0.5) * 0.08]
        const r = R * 1.006
        k.add(new THREE.OctahedronGeometry(0.1 + k.rand() * 0.14), city, Math.sin(p) * Math.cos(a) * r, Math.cos(p) * r, Math.sin(p) * Math.sin(a) * r, {...far, parent: night})
      }
    }
  }, night)

  // The far rim of the station, a wheel turning slowly in the upper right of the window.
  const tilt = new THREE.Group()
  tilt.position.set(7.4, 5.35, -26)
  tilt.scale.setScalar(0.52)
  tilt.rotation.set(-0.5, -0.75, 0.2, 'ZYX')
  const wheel = new THREE.Group()
  tilt.add(wheel)
  k.root.add(tilt)
  const part = {parent: wheel, cast: false, receive: false, line: 3.4}
  const bare = {...part, outline: false}
  k.batch(() => {
    const r = 7.6
    k.add(new THREE.TorusGeometry(r, 0.62, 12, 72), WHITE, 0, 0, 0, part)
    k.add(new THREE.TorusGeometry(r, 0.3, 8, 72), ORANGE, 0, 0, 0.42, bare)
    k.cyl(1.25, 1.25, 1.9, WHITE, 0, 0, 0, {...part, rx: PI / 2, seg: 24})
    k.cyl(0.7, 0.9, 1.4, STEEL, 0, 0, 1.4, {...part, rx: PI / 2, seg: 20})
    k.cyl(0.42, 0.42, 0.2, k.glow(LAMP, 1.6, {fog: false}), 0, 0, 2.15, {...bare, rx: PI / 2})
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * PI * 2
      const [x, y] = [Math.cos(a), Math.sin(a)]
      slab(k, 1.5, 0.95, 1.5, i % 3 ? STEEL : WHITE, x * r, y * r, 0, {...part, rz: a, line: 2.2})
      for (const d of [-0.05, 0.05]) k.box(0.34, 0.42, 0.1, k.glow('#ffd27a', 1.7, {fog: false}), Math.cos(a + 0.17 + d) * (r - 0.32), Math.sin(a + 0.17 + d) * (r - 0.32), 0.62, {...bare, rz: a + 0.17})
      if (i % 6 === 0) k.limb([x, y, 0], [x * (r - 0.6), y * (r - 0.6), 0], 0.3, STEEL, part)
      if (i % 3 === 1) k.box(1.9, 1.5, 0.1, k.mat('#3f74d8', {emissive: '#1a3f9a', power: 0.4}), x * (r + 1.75), y * (r + 1.75), 0, {...part, rz: a, line: 1.6})
    }
  }, wheel)
  k.tick((_, delta) => (wheel.rotation.z += delta * 0.06))

  // A shuttle on its way across, lamp blinking.
  const shuttle = new THREE.Group()
  k.root.add(shuttle)
  k.batch(() => {
    const o = {parent: shuttle, cast: false, receive: false, line: 1.6}
    k.add(tube([[-0.8, 0, 0], [0.2, 0, 0], [0.95, -0.05, 0]], [0.26, 0.3, 0.1], 12), WHITE, 0, 0, 0, o)
    slab(k, 0.7, 0.07, 1.5, STEEL, -0.35, -0.1, 0, o)
    slab(k, 0.36, 0.55, 0.08, ORANGE, -0.7, 0.36, 0, o)
    k.cyl(0.12, 0.2, 0.3, SLATE, -1.05, 0, 0, {...o, rz: -PI / 2, seg: 12})
    k.ball(0.15, k.glow('#8fd8ff', 2), -1.24, 0, 0, {...o, outline: false})
  }, shuttle)
  const beacon = k.ball(0.09, k.glow('#ff5a3a', 4, {fog: false}), -0.1, 0.36, 0, {...far, parent: shuttle})
  k.tick(time => {
    const way = ((time + 26) % 90) / 90
    shuttle.position.set(-18 + way * 34, 3.5 + way * 3, -27)
    shuttle.rotation.set(0.25, 0.3, 0.09)
    beacon.visible = time % 1.4 < 0.25
  })
}

// --- Things adrift ---------------------------------------------------------

/** Something loose in the air: it bobs about its place and turns over slowly. */
const adrift = (k: Kit, at: Vec, turn: Vec, make: (o: Opt) => void) => {
  const g = new THREE.Group()
  g.position.set(...at)
  k.root.add(g)
  k.batch(() => make({parent: g, line: 0.6}), g)
  const [px, py, pz] = [k.rand() * 6, k.rand() * 6, k.rand() * 6]
  k.tick((time, delta) => {
    g.position.set(at[0] + Math.sin(time * 0.23 + px) * 0.09, at[1] + Math.sin(time * 0.31 + py) * 0.07, at[2] + Math.sin(time * 0.19 + pz) * 0.08)
    g.rotation.x += turn[0] * delta
    g.rotation.y += turn[1] * delta
    g.rotation.z += turn[2] * delta
  })
  return g
}

const floating = (k: Kit) => {
  // Water let go in free fall gathers into wobbling balls.
  const water = k.mat('#7fd0ff', {emissive: '#1c6fb0', power: 0.45})
  const drops: [Vec, number][] = [[[1.42, 1.44, -2.3], 0.095], [[1.6, 1.58, -2.4], 0.05], [[1.26, 1.34, -2.25], 0.034], [[-1.42, 1.34, -2.2], 0.075], [[-1.24, 1.42, -2.25], 0.036]]
  drops.forEach(([at, r], i) => {
    const g = adrift(k, at, [0, 0, 0], o => {
      k.ball(r, water, 0, 0, 0, {...o, cast: false})
      k.ball(r * 0.24, k.glow('#ffffff', 1), -r * 0.42, r * 0.42, r * 0.72, {...o, outline: false, cast: false})
    })
    k.tick(time => {
      const wobble = Math.sin(time * 1.7 + i) * 0.09
      g.scale.set(1 + wobble, 1 - wobble, 1 + wobble * 0.5)
    })
  })
  // A trowel, a seedling that has left its pot, an orange and a few leaves.
  adrift(k, [-1.3, 1.62, -2.3], [0.05, 0.12, 0.16], o => {
    k.limb([0, -0.17, 0], [0, -0.04, 0], 0.02, ORANGE, o)
    k.limb([0, -0.03, 0], [0, 0.03, 0], 0.009, STEEL, {...o, line: 0.4})
    leaf(k, [0, 0.02, 0], 0.17, 0.1, 0, 0, '#d3dae5', o)
  }).rotation.z = 0.9
  adrift(k, [2.32, 2.12, -2.2], [0.08, 0.2, -0.1], o => {
    k.ball(0.06, '#5a4436', 0, 0, 0, o)
    for (let i = 0; i < 4; i++) leaf(k, [0, 0.03, 0], 0.17, 0.09, 0.55, i * 1.57, GREENS[i % 2], o)
  })
  adrift(k, [-1.78, 1.8, -2.6], [0.1, 0.1, 0.06], o => {
    k.ball(0.065, '#ff9a3a', 0, 0, 0, o)
    leaf(k, [0, 0.06, 0], 0.09, 0.05, 0.8, 0, GREENS[1], o)
  })
  for (const [i, at] of ([[-1.5, 2.1, -2.9], [1.0, 1.95, -2.7], [-1.9, 1.42, -1.9], [2.7, 1.8, -2.6]] as Vec[]).entries()) {
    adrift(k, at, [0.3, 0.2, 0.25], o => leaf(k, [0, -0.06, 0], 0.13, 0.075, 0, 0, GREENS[i % 2], o)).rotation.set(i, i * 2, 0.5)
  }
  k.particles(26, '#58c070', 0.055, [0, 2, -2.6], [7, 2.4, 3], [0.015, 0.012, 0], {sway: 0.05, sprite: 'petal'})
  k.particles(36, '#ffffff', 0.022, [0, 2, -1], [8, 3.5, 7], [0.01, 0.01, 0], {sway: 0.03, opacity: 0.6})
}

// --- The dealer and the table ----------------------------------------------

const dressDealer = (k: Kit) => {
  const {body, head} = k.dealer!
  // The front of the dealer's coat, a little simplified, for laying the apron on.
  const front = frontOf([[0.4, 0.2, 0.135], [0.75, 0.188, 0.126], [0.95, 0.196, 0.13], [1.15, 0.236, 0.15, 0.006], [1.28, 0.25, 0.142, 0.002], [1.37, 0.198, 0.112, -0.004]], 3.4)
  const o = {parent: body, cast: false, line: 0.5}
  k.batch(() => {
    // A gardener's apron over the suit, with a pocket of tools.
    const green = '#2f9a58'
    k.add(drape(front, [[0.72, -0.17, 0.17], [0.98, -0.165, 0.165], [1.04, -0.125, 0.125], [1.24, -0.095, 0.095]], 0.034, 0.012), green, 0, 0, 0, o)
    for (const side of [-1, 1]) k.add(drape(front, [[1.22, side * 0.088 - 0.014, side * 0.088 + 0.014], [1.37, side * 0.1 - 0.014, side * 0.1 + 0.014]], 0.03, 0.012), green, 0, 0, 0, {...o, line: 0.4})
    k.add(drape(front, [[0.93, -0.105, 0.105], [1.035, -0.1, 0.1]], 0.046, 0.01), '#1f7a4c', 0, 0, 0, {...o, line: 0.4})
    const z = front(0, 1.05) + 0.04
    // The front of the suit between the straps, closed with a zip.
    k.add(drape(front, [[1.2, -0.07, 0.07], [1.41, -0.082, 0.082]], 0.026, 0.012), '#cdd5e2', 0, 0, 0, {...o, line: 0.35})
    k.add(drape(front, [[1.2, -0.006, 0.006], [1.41, -0.006, 0.006]], 0.03, 0.005), SLATE, 0, 0, 0, {...o, outline: false})
    k.rbox(0.018, 0.034, 0.01, ORANGE, 0, 1.325, front(0, 1.325) + 0.034, {...o, line: 0.3})
    k.limb([-0.06, 1.02, z], [-0.065, 1.1, z + 0.004], 0.011, ORANGE, {...o, line: 0.35})
    k.limb([0.055, 1.02, z], [0.055, 1.07, z], 0.008, STEEL, {...o, line: 0.35})
    for (const turn of [-0.6, 0.6]) {
      const sprig = k.add(leafShape, '#a4e07a', 0.055, 1.065, z, {...o, line: 0.3})
      sprig.scale.set(0.034, 0.07, 0.012)
      sprig.rotation.z = turn
    }
    // The badge on the bib: the station's ring with a leaf in it.
    const badge = front(0, 1.16) + 0.036
    k.cyl(0.043, 0.043, 0.008, '#22406e', 0, 1.158, badge, {...o, rx: PI / 2, seg: 28, line: 0.35})
    k.add(new THREE.TorusGeometry(0.033, 0.005, 6, 28), ORANGE, 0, 1.158, badge + 0.005, {...o, outline: false})
    const mark = k.add(leafShape, '#a4e07a', 0, 1.133, badge + 0.004, {...o, outline: false})
    mark.scale.set(0.03, 0.05, 0.008)
    // The suit: a locking ring for a helmet, and a life-support pack that shows past the shoulders.
    k.add(new THREE.TorusGeometry(0.118, 0.026, 10, 36), STEEL, 0, 1.42, 0.006, {...o, rx: PI / 2 + 0.1, line: 0.6})
    k.add(new THREE.TorusGeometry(0.122, 0.011, 8, 36), ORANGE, 0, 1.446, 0.004, {...o, rx: PI / 2 + 0.1, line: 0.3})
    k.rbox(0.5, 0.62, 0.17, '#cdd5e2', 0, 1.2, -0.215, {...o, line: 0.9})
    for (const side of [-1, 1]) {
      k.add(new THREE.CapsuleGeometry(0.062, 0.34, 6, 16), ORANGE, side * 0.2, 1.36, -0.22, {...o, line: 0.8})
      k.cyl(0.028, 0.034, 0.05, SLATE, side * 0.2, 1.61, -0.22, {...o, seg: 12})
      k.add(tube([[side * 0.2, 1.63, -0.21], [side * 0.17, 1.62, -0.1], [side * 0.12, 1.45, 0.02]], [0.014, 0.014, 0.014], 8), SLATE, 0, 0, 0, {...o, line: 0.4})
    }
  }, body)

  // The head is a seedling's greenhouse. The robot's own aerial, inside the glass, is its grow lamp.
  const h = {parent: head, cast: false, line: 0.5}
  const dome: Vec = [0, 0.158, 0]
  k.batch(() => {
    k.cyl(0.128, 0.134, 0.03, ORANGE, 0, 0.15, 0, {...h, seg: 32})
    k.cyl(0.112, 0.112, 0.012, '#5a4436', 0, 0.168, 0, {...h, seg: 24, outline: false})
    k.add(tube([[-0.02, 0.165, 0.01], [-0.026, 0.2, 0.01], [-0.02, 0.225, 0.01]], [0.007, 0.006, 0.005], 8), '#5cc46c', 0, 0, 0, {...h, line: 0.3})
    for (const [turn, size, c] of [[1.0, 0.09, '#5cc46c'], [-0.95, 0.08, '#8fdc74'], [0.1, 0.05, '#a4e07a']] as const) {
      const blade = k.add(leafShape, c, -0.02, 0.218, 0.012, {...h, line: 0.35})
      blade.scale.set(size * 0.6, size, size * 0.2)
      blade.rotation.z = turn
    }
    for (const side of [-1, 1]) {
      k.add(new THREE.TorusGeometry(0.036, 0.008, 8, 24), ORANGE, side * 0.178, 0.02, 0, {...h, ry: PI / 2, line: 0.35})
      k.rbox(0.03, 0.012, 0.02, ORANGE, side * 0.1, -0.128, 0.115, {...h, line: 0.3})
    }
    // The edge of the glass, drawn as a line, and a gleam on it.
    k.add(new THREE.TorusGeometry(0.125, 0.0035, 6, 48, PI), '#eaf8ff', ...dome, {...h, outline: false})
    k.add(new THREE.TorusGeometry(0.104, 0.005, 6, 16, 0.6), '#ffffff', 0, 0.158, 0.03, {...h, rz: 2.1, outline: false})
  }, head)
  k.add(new THREE.SphereGeometry(0.125, 32, 14, 0, PI * 2, 0, PI / 2), k.glow('#9fe4ff', 0.9, {opacity: 0.16}), ...dome, {parent: head})
}

const dressTable = (k: Kit) => {
  const o = {parent: k.table!, line: 0.5}
  const quiet = {...o, cast: false}
  // The round table's middle line, along the crown of its rail.
  const rail = (a: number): Vec => [Math.cos(a) * 1.095, 0.83, -0.405 + Math.sin(a) * 0.89]
  // A hook over the rail, cut in one piece from its side view.
  const hook = [[-0.083, -0.014], [-0.083, 0.014], [0.092, 0.014], [0.092, -0.078], [0.064, -0.078], [0.064, -0.014]]
  const clamp = new THREE.ExtrudeGeometry(new THREE.Shape(hook.map(([out, y]) => new THREE.Vector2(out, y))), {depth: 0.085, bevelEnabled: false})
  clamp.translate(0, 0, -0.0425).rotateY(-PI / 2)
  k.batch(() => {
    // Latches where the padded rail comes apart in sections, each with a small lamp.
    for (const a of [0.62, PI - 0.62, 1.2, PI - 1.2, -0.35, PI + 0.35]) {
      const [x, y, z] = rail(a)
      const ry = Math.atan2(Math.cos(a) / 1.095, Math.sin(a) / 0.89)
      k.add(clamp, WHITE, x, y, z, {...quiet, ry})
      k.rbox(0.038, 0.016, 0.07, SLATE, x, y + 0.02, z, {...quiet, ry, line: 0.35})
      const [ox, oz] = [Math.sin(ry), Math.cos(ry)]
      k.ball(0.012, k.glow('#5ad8ff', 1.8), x + ox * 0.094, 0.795, z + oz * 0.094, {...quiet, outline: false})
    }
    // A band of light round the frame.
    const glow = k.add(new THREE.TorusGeometry(1, 0.006, 6, 80), k.glow('#5ad8ff', 1.3), 0, 0.652, -0.405, {...quiet, outline: false, rx: PI / 2})
    glow.scale.set(1.122, 0.917, 1)
    // The column: ribs, a ring of light, and a flange bolted to the deck.
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * PI * 2
      const [x, z] = [Math.cos(a), Math.sin(a)]
      k.rbox(0.035, 0.3, 0.05, STEEL, x * 0.115, 0.36, -0.405 + z * 0.115, {...quiet, ry: PI / 2 - a})
      k.cyl(0.024, 0.024, 0.04, SLATE, x * 0.35, 0.115, -0.405 + z * 0.35, {...quiet, seg: 6})
    }
    k.cyl(0.46, 0.49, 0.05, STEEL, 0, 0.037, -0.405, {...o, seg: 40})
    k.add(new THREE.TorusGeometry(0.15, 0.016, 8, 36), k.glow('#5ad8ff', 1.7), 0, 0.36, -0.405, {...quiet, outline: false, rx: PI / 2})

    // The player's drink, in a pouch with a straw, held down by a magnet.
    const [x, z] = [0.72, 0.03]
    k.cyl(0.05, 0.055, 0.014, SLATE, x, 0.81, z, {...o, seg: 24})
    k.cyl(0.04, 0.042, 0.1, WHITE, x, 0.865, z, {...o, seg: 24})
    k.cyl(0.0425, 0.0425, 0.035, ORANGE, x, 0.862, z, {...quiet, seg: 24, outline: false})
    k.cyl(0.028, 0.04, 0.022, STEEL, x, 0.926, z, {...o, seg: 20})
    k.add(tube([[x, 0.93, z], [x, 0.965, z], [x - 0.028, 0.985, z + 0.012]], [0.007, 0.007, 0.007], 8), ORANGE, 0, 0, 0, {...quiet, line: 0.35})
  }, k.table!)
}

export const orbitalGarden: SceneDef = {
  ...base,
  name: 'Orbital Garden',
  mood: 'A ring station above a blue planet. Sterile, weightless, vast outside.',
  sky: ['#000004', '#02030e', '#050918'],
  fog: ['#03050e', 0.004],
  exposure: 1.06,
  hemi: ['#a3bbff', '#5a6a8a', 0.9],
  key: {color: '#fff4e4', power: 2.3, pos: [-4, 4.2, -9], area: 8.5},
  bloom: [0.4, 0.45, 1],
  floor: 0.12,
  outline: ['#0a0e18', 0.01],
  table: {
    shape: 'round', felt: '#3d5a80', rim: ORANGE, leg: '#d3dae5', line: '#d6ecff', trim: SLATE,
    shoe: '#dfe5ee', tray: SLATE, chips: ['#ff7a3a', '#2f9a58', '#2f6fd0', '#e8edf5', '#22304a'], chipMark: '#f6f8fc',
    // An orbit chart: rings round the dealer's place, with a few bodies on them.
    paint: c => {
      c.strokeStyle = '#4e6f99'
      c.fillStyle = '#6f93bf'
      for (let i = 0; i < 6; i++) {
        const r = 330 + i * 190
        c.lineWidth = i % 2 ? 3 : 7
        c.beginPath()
        c.ellipse(0, -500, r * 1.2, r, 0, 0, PI * 2)
        c.stroke()
        for (const a of [0.35 + i * 1.9, 2.6 + i * 1.3]) {
          c.beginPath()
          c.arc(Math.cos(a) * r * 1.2, -500 + Math.sin(a) * r, 13 + (i % 3) * 7, 0, PI * 2)
          c.fill()
        }
      }
      c.lineWidth = 3
      for (let i = 0; i < 48; i++) {
        const a = (i / 48) * PI * 2
        c.beginPath()
        c.moveTo(Math.cos(a) * 940, -405 + Math.sin(a) * 745)
        c.lineTo(Math.cos(a) * (i % 4 ? 965 : 985), -405 + Math.sin(a) * (i % 4 ? 768 : 786))
        c.stroke()
      }
    },
  },
  dealer: {
    head: 'robot', hat: 'none', outfit: 'coat', neck: 'none', expression: 'warm',
    skin: '#d8dce6', cloth: '#eef1f6', accent: ORANGE, hair: '#888888', eye: '#5ad8ff', shirt: '#cdd5e2', gloves: '#3aa864', metal: '#aab4c4',
  },
  cardBack: '#22406e',
  // A planet inside the station's ring, with a leaf above.
  cardArt: c => {
    c.beginPath()
    c.arc(0, 20, 74, 0, PI * 2)
    c.fill()
    c.lineWidth = 16
    c.beginPath()
    c.ellipse(0, 20, 150, 48, -0.35, -0.35, PI + 0.35)
    c.stroke()
    for (const side of [-1, 1]) {
      c.beginPath()
      c.moveTo(0, -70)
      c.quadraticCurveTo(side * 12, -170, side * 92, -178)
      c.quadraticCurveTo(side * 92, -92, 0, -70)
      c.fill()
    }
    c.lineWidth = 6
    c.beginPath()
    c.arc(0, 0, 220, 0, PI * 2)
    c.stroke()
  },
  build: k => {
    k.batch(() => {
      deck(k)
      hull(k)
    })
    // Lamps: one under each grow bar, and the ceiling's light on the side of things the sun does not reach.
    for (const side of [-1, 1]) k.point('#e4f4ff', 1.6, side * 3.6, 1.8, -2.4, 4)
    k.point('#cfe2ff', 15, 0, 4.8, 2.6, 16)
    space(k)
    floating(k)
    dressDealer(k)
    dressTable(k)
  },
}
