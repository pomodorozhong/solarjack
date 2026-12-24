import * as THREE from 'three'
import type {Col, Kit, SceneDef, Vec} from '../kit.ts'
import {chestOf} from '../dealer.ts'
import {celShade} from '../shading.ts'
import {drape, loft, ribbon, tube, type Front, type Hem, type Ring} from '../shapes.ts'
import {edgeOf} from '../table.ts'
import {base, orb, PI} from './props.ts'

// The palette: honeyed light, lilac shade, teal solar glass and a lot of green.
const GREENS = ['#2f7d4f', '#58a544', '#a3cc4c']
const [WOOD, WOOD_DARK] = ['#b57c48', '#8a5a38']
const STRAW = '#f0cf86'
const [CREAM, CLAY, TEAL, GLASS, BRASS, MARIGOLD] = ['#efe6d2', '#c9603c', '#2b7f86', '#2f6ea8', '#d2a04a', '#f6a92c']

/** Where the sun stands: right of the dealer, clear of the title box. `turn` and `up` are angles from the player's eye. */
const SUN = {turn: 0.5, up: 0.145}

/** A place on a circle round the player: `turn` to the right of the dealer, `up` above eye height, both in radians. */
const around = (turn: number, up: number, far: number): Vec => [Math.sin(turn) * far, 1.4 + Math.tan(up) * far, 1.31 - Math.cos(turn) * far]

export const rooftopGarden: SceneDef = {
  ...base,
  name: 'Rooftop Garden',
  mood: 'Golden hour above the city. Warm, hopeful, the Solarpunk postcard.',
  sky: ['#6f86cf', '#ffd49a', '#e9b7a6'],
  fog: ['#f7a868', 0.015],
  hemi: ['#b9aef2', '#b08a80', 0.95],
  // On the same side as the drawn sun, but a little higher, so that floors and the felt still catch it.
  key: {color: '#ffb35c', power: 2.7, pos: [5.6, 4, -8], area: 8},
  exposure: 1.08,
  floor: 0.2,
  outline: ['#2a1c2e', 0.011],
  table: {
    shape: 'half', felt: '#1f7a63', rim: '#c08a52', leg: '#8a5a38', line: '#ffe2a0', trim: BRASS,
    chips: [CLAY, TEAL, MARIGOLD, '#f2ead8', '#5b4a7a'], chipMark: '#fff3d6', shoe: '#8f5f3a', tray: '#8f5f3a',
    words: ['GOLDEN HOUR', 'PAYS 3 TO 2'],
    paint: c => paintFelt(c),
  },
  dealer: {
    head: 'human', hat: 'none', skin: '#c88a62', cloth: '#f3e8d0', accent: MARIGOLD, hair: '#6b3440', eye: '#2f5a3a',
    // Her curls and her neckerchief are made below.
    expression: 'warm', outfit: 'vest', neck: 'none', shirt: '#fff6e2', metal: BRASS, hairStyle: 'short', fringe: false,
  },
  cardBack: '#d9652e',
  cardArt: c => paintBack(c),
  build: k => {
    paintSky(k)
    const [sx, sy, sz] = around(SUN.turn, SUN.up, 58)
    orb(k, '#ffe2a0', 2.6, 3.1, sx, sy, sz)
    const leaf = new THREE.OctahedronGeometry(1, 0)
    k.batch(() => {
      roof(k)
      city(k)
      pergola(k, leaf)
      garden(k, leaf)
      greenhouse(k, leaf)
    })
    dressTable(k, leaf)
    dressDealer(k, leaf)
    sunOnDealer(k)
    skyTraffic(k)
    // The globe hanging over the table, lit early.
    k.point('#ffd79a', 1.5, 0.1, 2.2, -0.45, 6)
    // Pollen in the low sun, and a few petals off the climbers.
    k.particles(70, '#ffe9b8', 0.03, [0, 1.7, -2], [9, 2.6, 6], [0.05, 0.02, 0.02], {sway: 0.12, add: true, opacity: 0.7})
    k.particles(26, '#ff9a5a', 0.07, [0, 1.8, -3], [9, 3.4, 4], [-0.16, -0.14, 0.08], {sway: 0.3, sprite: 'petal'})
  },
}

// --- Paint -------------------------------------------------------------------

type Pen = CanvasRenderingContext2D

const paintBack = (c: Pen) => {
  // Half a sun with its rays, over two leaves on one stem.
  c.save()
  c.translate(0, 20)
  c.beginPath()
  c.arc(0, 0, 88, PI, PI * 2)
  c.fill()
  for (let i = 0; i < 9; i++) {
    c.save()
    c.rotate(((i + 0.5) / 9 - 0.5) * PI)
    c.beginPath()
    for (const [x, y] of [[-10, -106], [0, i % 2 ? -140 : -170], [10, -106]]) c.lineTo(x, y)
    c.fill()
    c.restore()
  }
  c.restore()
  for (const side of [-1, 1]) {
    c.beginPath()
    c.moveTo(0, 175)
    c.quadraticCurveTo(side * 30, 55, side * 135, 60)
    c.quadraticCurveTo(side * 125, 165, 0, 175)
    c.fill()
  }
  c.fillRect(-5, 160, 10, 70)
}

const paintFelt = (c: Pen) => {
  // Sunbeams fan out from the dealer in two close greens, and leaves follow the player's edge.
  for (let i = 0; i < 24; i += 2) {
    c.beginPath()
    c.moveTo(0, -1000)
    c.arc(0, -1000, 2400, (i / 24) * PI, ((i + 1) / 24) * PI)
    c.fillStyle = '#2a8a6a'
    c.fill()
  }
  c.fillStyle = '#8cc46a'
  for (let i = 0; i < 40; i++) {
    const a = PI * (0.06 + (i / 39) * 0.88)
    c.save()
    c.translate(Math.cos(a) * 1262, -900 + Math.sin(a) * 1262)
    c.rotate(a + PI / 2 + (i % 2 ? 0.7 : -0.7))
    c.beginPath()
    c.ellipse(0, 0, 30, 11, 0, 0, PI * 2)
    c.fill()
    c.restore()
  }
}

/** A printed sky: flat steps of colour, the sun's rings and rays, and flat-bottomed clouds. Covers what the player can see. */
const paintSky = (k: Kit) => {
  const [wide, low, high] = [2.1, -0.5, 1.15]
  const canvas = document.createElement('canvas')
  canvas.width = 4096
  canvas.height = 1600
  const c = canvas.getContext('2d')!
  const X = (turn: number) => ((turn + wide) / (wide * 2)) * 4096
  const Y = (up: number) => ((high - up) / (high - low)) * 1600
  const unit = 4096 / (wide * 2)

  const steps: [number, string][] = [
    [1.15, '#3f5fc0'], [0.72, '#5a6cc6'], [0.54, '#8478c6'], [0.41, '#b581b4'], [0.31, '#dd8b96'],
    [0.22, '#f39a72'], [0.14, '#ffae58'], [0.07, '#ffc35e'], [0, '#f79f5e'],
  ]
  steps.forEach(([up, color], i) => {
    c.fillStyle = color
    c.beginPath()
    c.moveTo(0, 1600)
    // Each edge rolls a little, like the layers of a screen print.
    for (let x = 0; x <= 4096; x += 32) c.lineTo(x, Y(up) + (i ? Math.sin(x / 420 + i * 1.9) * 16 : 0))
    c.lineTo(4096, 1600)
    c.fill()
  })

  const [x, y] = [X(SUN.turn), Y(SUN.up)]
  for (let i = 0; i < 22; i++) {
    c.beginPath()
    c.moveTo(x, y)
    c.arc(x, y, unit * 1.25, ((i - 0.22) / 22) * PI * 2, ((i + 0.22) / 22) * PI * 2)
    c.fillStyle = 'rgba(255,236,184,0.17)'
    c.fill()
  }
  for (const [r, a] of [[0.34, 0.16], [0.22, 0.24], [0.13, 0.4]]) {
    c.beginPath()
    c.arc(x, y, unit * r, 0, PI * 2)
    c.fillStyle = `rgba(255,240,196,${a})`
    c.fill()
  }

  const puffs = [[-1.5, 0.3], [-0.9, 0.55], [-0.2, 0.85], [0.55, 0.65], [1.15, 0.42], [1.65, 0.24]]
  const cloud = (turn: number, up: number, size: number) => {
    const s = size * unit
    const body = (dx: number, dy: number) => {
      c.beginPath()
      for (const [px, r] of puffs) {
        c.moveTo((px + dx + r) * s, dy * s)
        c.arc((px + dx) * s, dy * s, r * s, 0, PI * 2)
      }
    }
    const away = turn < SUN.turn ? -1 : 1
    c.save()
    c.translate(X(turn), Y(up))
    c.beginPath()
    c.rect(-3 * s, -2 * s, 6 * s, 2 * s)
    c.clip()
    // Lit along the edge that faces the sun, with two flat shades sliding away from it.
    body(0, 0)
    c.clip()
    c.fillStyle = '#ffe6ae'
    c.fill()
    body(away * 0.13, 0.12)
    c.fillStyle = '#f5a08c'
    c.fill()
    body(away * 0.3, 0.36)
    c.fillStyle = '#c884ae'
    c.fill()
    c.restore()
  }
  for (const [turn, up, size] of [[-1.35, 0.2, 0.1], [-0.92, 0.34, 0.075], [-0.62, 0.17, 0.085], [-0.2, 0.42, 0.09], [0.2, 0.3, 0.05], [0.86, 0.36, 0.1], [1.12, 0.17, 0.085], [1.6, 0.28, 0.1]]) cloud(turn, up, size)

  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  const [across, rows, far] = [48, 20, 66]
  const positions: number[] = []
  const uv: number[] = []
  const index: number[] = []
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= across; i++) {
      const turn = (i / across - 0.5) * wide * 2
      const up = low + (j / rows) * (high - low)
      positions.push(Math.sin(turn) * Math.cos(up) * far, 1.4 + Math.sin(up) * far, 1.31 - Math.cos(turn) * Math.cos(up) * far)
      uv.push(i / across, j / rows)
      if (i === across || j === rows) continue
      const a = j * (across + 1) + i
      index.push(a, a + 1, a + across + 1, a + 1, a + across + 2, a + across + 1)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geometry.setIndex(index)
  const sky = k.add(geometry, new THREE.MeshBasicMaterial({map, fog: false, depthWrite: false, side: THREE.DoubleSide}), 0, 0, 0, {outline: false, cast: false})
  sky.renderOrder = -0.5
}

// --- Plants ------------------------------------------------------------------

const UP = new THREE.Vector3(0, 1, 0)
type Leaf = THREE.BufferGeometry

/** A small ball with fewer sides than the kit's, for things there are hundreds of. */
const bead = (k: Kit, r: number, c: Col | THREE.Material, x: number, y: number, z: number, o: object = {}) =>
  k.add(new THREE.SphereGeometry(r, 10, 7), c, x, y, z, o)

/** One folded leaf, growing from a point in a direction. */
const blade = (k: Kit, leaf: Leaf, at: Vec, way: THREE.Vector3, length: number, c: Col, o: object = {}, wide = 0.27) => {
  const dir = way.clone().normalize()
  const mesh = k.add(leaf, c, at[0] + dir.x * length * 0.45, at[1] + dir.y * length * 0.45, at[2] + dir.z * length * 0.45, {line: 0.35, cast: false, ...o})
  mesh.quaternion.setFromUnitVectors(UP, dir)
  mesh.rotateY(k.rand() * 3)
  mesh.scale.set(length * wide, length * 0.5, length * 0.09)
}

/** A bush: a dark heart with leaves standing out all over it, paler towards the top. */
const bush = (k: Kit, leaf: Leaf, x: number, y: number, z: number, r: number, count: number, tall = 1, greens = GREENS) => {
  k.ball(r * 0.82, greens[0], x, y, z, {line: 0.7}).scale.y = tall
  for (let i = 0; i < count; i++) {
    const h = 1 - ((i + 0.5) / count) * 1.7
    const a = i * 2.4
    const s = Math.sqrt(1 - h * h)
    const way = new THREE.Vector3(Math.cos(a) * s, h + 0.35, Math.sin(a) * s)
    blade(k, leaf, [x + Math.cos(a) * s * r * 0.68, y + h * r * 0.68 * tall, z + Math.sin(a) * s * r * 0.68], way, r * (0.5 + k.rand() * 0.25), greens[h > 0.45 ? 2 : h > -0.2 ? 1 : 0])
  }
}

const flower = (k: Kit, x: number, y: number, z: number, r: number, petals: Col | THREE.Material, heart: Col = '#7a4326') => {
  // Turned a little up and towards the table.
  const g = new THREE.Group()
  g.position.set(x, y, z)
  g.rotation.set(-0.3, Math.atan2(-x, 1.3 - z) * 0.7, 0)
  k.root.add(g)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * PI * 2
    bead(k, 1, petals, Math.cos(a) * r * 0.66, Math.sin(a) * r * 0.66, 0, {parent: g, line: 0.3, cast: false, rz: a}).scale.set(r * 0.42, r * 0.24, r * 0.1)
  }
  bead(k, r * 0.36, heart, 0, 0, r * 0.08, {parent: g, line: 0.3, cast: false}).scale.z = 0.5
}

const tallFlowers = (k: Kit, leaf: Leaf, x: number, y: number, z: number, count: number, spread: number, height: number, petals: Col | THREE.Material, r = 0.12) => {
  for (let i = 0; i < count; i++) {
    const fx = x + (count > 1 ? i / (count - 1) - 0.5 : 0) * spread
    const fz = z + (k.rand() - 0.5) * 0.16
    const h = height * (0.75 + k.rand() * 0.35)
    k.limb([fx, y, fz], [fx, y + h, fz], 0.012, GREENS[1], {line: 0.4})
    for (let n = 0; n < 4; n++) blade(k, leaf, [fx, y + h * (0.2 + n * 0.17), fz], new THREE.Vector3(n % 2 ? 1 : -1, 0.6, k.rand() - 0.5), 0.2, GREENS[1 + (n % 2)])
    flower(k, fx, y + h, fz + 0.03, r, petals)
  }
}

const lavender = (k: Kit, x: number, y: number, z: number, count: number, spread: number) => {
  for (let i = 0; i < count; i++) {
    const [dx, dz] = [(k.rand() - 0.5) * spread, (k.rand() - 0.5) * 0.24]
    const h = 0.3 + k.rand() * 0.2
    const top: Vec = [x + dx * 1.12, y + h, z + dz * 1.5]
    k.limb([x + dx, y, z + dz], top, 0.006, GREENS[1], {outline: false, cast: false})
    bead(k, 0.03, i % 3 ? '#8a6cc8' : '#a98be0', top[0], top[1], top[2], {line: 0.35, cast: false}).scale.y = 2.6
  }
}

const tomatoes = (k: Kit, leaf: Leaf, x: number, y: number, z: number) => {
  for (const [dx, dz] of [[-0.2, -0.14], [0.2, -0.14], [0, 0.18]]) k.limb([x + dx, y, z + dz], [x - dx * 0.08, y + 1.25, z - dz * 0.08], 0.013, WOOD, {line: 0.5})
  for (let i = 0; i < 34; i++) {
    const h = 0.1 + (i / 34) * 1.05
    const a = i * 2.4
    const r = 0.2 * (1.15 - h * 0.75)
    blade(k, leaf, [x + Math.cos(a) * r * 0.6, y + h, z + Math.sin(a) * r * 0.6], new THREE.Vector3(Math.cos(a), 0.15, Math.sin(a)), 0.22, GREENS[i % 3])
    if (i % 4 === 1) bead(k, 0.048, i % 8 === 1 ? '#e2492f' : '#f08a34', x + Math.cos(a) * r * 1.3, y + h - 0.06, z + Math.sin(a) * r * 1.3, {line: 0.4, cast: false})
  }
}

const pot = (k: Kit, x: number, z: number, r: number, h: number, c: Col, band: Col = CREAM) => {
  k.cyl(r, r * 0.74, h, c, x, h / 2 + 0.03, z, {seg: 18})
  k.cyl(r * 1.1, r * 1.1, h * 0.16, c, x, h + 0.02, z, {seg: 18, line: 0.7})
  k.cyl(r * 0.95, r * 0.91, h * 0.12, band, x, h * 0.58, z, {seg: 18, outline: false, cast: false})
  k.cyl(r * 0.98, r * 0.98, 0.01, '#5a3a30', x, h * 1.1 + 0.025, z, {seg: 18, outline: false, cast: false})
}

/** Leaves strung along a line, for vines on posts and beams. */
const vine = (k: Kit, leaf: Leaf, points: Vec[], count: number, size: number, bloom: Col | null) => {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)))
  k.add(tube(points, points.map(() => 0.012), 6, 8), GREENS[0], 0, 0, 0, {line: 0.5, cast: false})
  for (let i = 0; i < count; i++) {
    const p = curve.getPoint((i + 0.5) / count)
    const way = new THREE.Vector3(k.rand() - 0.5, k.rand() - 0.65, k.rand() * 0.9 - 0.25)
    blade(k, leaf, [p.x, p.y, p.z], way, size * (0.8 + k.rand() * 0.5), GREENS[Math.floor(k.rand() * 3)], {}, 0.34)
    if (bloom && i % 9 === 4) k.cone(0.045, 0.1, bloom, p.x + way.x * 0.1, p.y - 0.05, p.z + 0.07, {rx: -1.1, line: 0.4, cast: false, seg: 8})
  }
}

// --- The roof ------------------------------------------------------------------

const roof = (k: Kit) => {
  // Pale pavers with turf growing in the joints.
  k.box(12.6, 0.5, 11, '#6fa04c', 0, -0.25, -0.2, {outline: false, cast: false})
  const stone = ['#e2dccb', '#d5d3c8', '#c9ccc4', '#dcd2c4']
  for (let row = 0; row < 11; row++) {
    for (let i = -7; i <= 7; i++) {
      const x = i * 0.94 + (row % 2) * 0.47
      if (Math.abs(x) > 6) continue
      k.box(0.87, 0.04, 0.87, stone[Math.floor(k.rand() * 4)], x, 0.01, -4.9 + row * 0.94, {outline: false, cast: false})
    }
  }
  // A woven rug under the table.
  const rings: [number, number, string][] = [[2.05, 0.036, TEAL], [1.9, 0.04, CREAM], [1.8, 0.044, '#3d959a'], [1.35, 0.048, MARIGOLD], [1.29, 0.052, TEAL]]
  for (const [r, y, c] of rings) k.cyl(r, r, 0.012, c, 0, y, -0.35, {seg: 56, cast: false, outline: r > 2, line: 0.7})
  for (let i = 0; i < 44; i++) {
    const a = (i / 44) * PI * 2
    k.box(0.085, 0.004, 0.085, i % 2 ? CREAM : MARIGOLD, Math.cos(a) * 1.58, 0.054, -0.35 + Math.sin(a) * 1.58, {ry: -a + PI / 4, outline: false, cast: false})
  }

  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * PI * 2
    const long = i % 2 ? 0.5 : 0.34
    k.box(long, 0.004, 0.07, i % 2 ? '#3d959a' : CREAM, Math.cos(a) * (0.6 + long / 2), 0.0595, -0.35 + Math.sin(a) * (0.6 + long / 2), {ry: -a, outline: false, cast: false})
  }

  // An open railing, so the city below shows through it.
  const rail = (a: [number, number], b: [number, number]) => {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1])
    const ry = Math.atan2(-(b[1] - a[1]), b[0] - a[0])
    const [x, z] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
    k.box(length + 0.3, 0.26, 0.3, CREAM, x, 0.13, z, {ry})
    k.box(length + 0.34, 0.05, 0.36, CLAY, x, 0.28, z, {ry, line: 0.7})
    k.box(length + 0.16, 0.07, 0.15, WOOD, x, 1.02, z, {ry})
    for (let i = 0; i < 2; i++) k.box(length, 0.024, 0.024, '#5b6f78', x, 0.52 + i * 0.24, z, {ry, outline: false})
    const posts = Math.round(length / 1.45)
    for (let i = 0; i <= posts; i++) k.box(0.07, 0.74, 0.07, WOOD_DARK, a[0] + ((b[0] - a[0]) * i) / posts, 0.65, a[1] + ((b[1] - a[1]) * i) / posts, {ry, line: 0.8})
  }
  rail([-6.1, -5.3], [6.1, -5.3])
  rail([-6.1, -5.3], [-6.1, 4.6])
  rail([6.1, -5.3], [6.1, 4.6])
}

// --- The city ------------------------------------------------------------------

const city = (k: Kit) => {
  const far = {cast: false, receive: false, line: 2}
  const plain = {cast: false, receive: false, outline: false}
  const walls = ['#f0c49a', '#d98f6c', '#c58ba6', '#f0dcb8']
  const lit = k.glow('#ffd58a', 1.5)

  /** Terraces stepping back as they rise, each with its own garden, standing on the street far below. */
  const terraces = (turn: number, up: number, d: number, w: number, tiers: number, c: Col) => {
    const [x, top, z] = around(turn, up, d)
    const g = new THREE.Group()
    g.position.set(x, 0, z)
    g.rotation.y = -turn
    k.root.add(g)
    const o = {...far, parent: g}
    const p = {...plain, parent: g}
    let high = top
    for (let i = 0; i < tiers; i++) {
      const wide = w * (0.5 + (i / Math.max(1, tiers - 1)) * 0.5)
      const low = i === tiers - 1 ? -22 : high - 2.4 - k.rand() * 1.6
      const shift = (i % 2 ? 1 : -1) * (w - wide) * 0.25
      k.box(wide, high - low, wide, c, shift, (high + low) / 2, 0, o)
      k.box(wide * 1.06, 0.22, wide * 1.06, CREAM, shift, high, 0, p)
      const count = Math.max(3, Math.round(wide / 0.55))
      for (let n = 0; n < count; n++) bead(k, 0.34 + k.rand() * 0.24, GREENS[n % 2], shift + ((n + 0.5) / count - 0.5) * wide, high + 0.16, wide / 2 - 0.05, p)
      // Bands of windows, a few of them lit already.
      for (let y = high - 0.85; y > Math.max(low, -9) + 0.3; y -= 0.95) {
        k.box(wide * 0.84, 0.4, 0.08, '#5f7f9a', shift, y, wide / 2 + 0.02, p)
        const at = Math.floor(k.rand() * 5) - 2
        if (k.rand() < 0.55) k.box(wide * 0.14, 0.4, 0.1, lit, shift + at * wide * 0.16, y, wide / 2 + 0.03, p)
      }
      high = low
    }
  }

  /** A round tower under a glass dome. */
  const dome = (turn: number, up: number, d: number, r: number, c: Col) => {
    const [x, top, z] = around(turn, up, d)
    k.cyl(r, r, top + 22, c, x, (top - 22) / 2, z, {...far, seg: 24})
    for (let y = top - 0.8; y > -8; y -= 1.3) {
      k.cyl(r * 1.02, r * 1.02, 0.42, '#5f7f9a', x, y, z, {...plain, seg: 24})
      k.cyl(r * 1.12, r * 1.12, 0.14, CREAM, x, y - 0.42, z, {...plain, seg: 24})
    }
    k.cyl(r * 1.16, r * 1.16, 0.24, CREAM, x, top, z, {...far, seg: 24})
    k.ball(r * 0.96, '#6fb3bd', x, top + 0.1, z, far)
    for (let i = 0; i < 3; i++) k.add(new THREE.TorusGeometry(r * 0.97, 0.05, 6, 32), CREAM, x, top + 0.1, z, {...plain, ry: (i / 3) * PI})
  }

  /** A slim tower with a solar sail curving up one side. */
  const sail = (turn: number, up: number, d: number, w: number, c: Col) => {
    const [x, top, z] = around(turn, up, d)
    k.add(loft([[-22, w, w * 0.7], [top * 0.4, w, w * 0.7], [top, w * 0.42, w * 0.4]], {power: 2.4, seg: 20}), c, x, 0, z, far)
    const h = top + 9
    k.add(loft([[-8, w * 0.35, 0.12], [top - h * 0.5, w * 0.62, 0.12], [top, w * 0.5, 0.12], [top + 2.6, 0.06, 0.08]], {power: 2, seg: 20}), GLASS, x + w * 0.35, 0, z + w * 0.72, far)
    for (let y = top - 0.4; y > -7; y -= 0.9) k.box(w * 1.1, 0.07, 0.3, '#a9d5e0', x + w * 0.35, y, z + w * 0.72, plain)
  }

  // Kept low behind the dealer's head and round the sun, taller towards the sides.
  terraces(-0.78, 0.2, 34, 6, 3, walls[0])
  dome(-0.58, 0.07, 30, 2.1, walls[1])
  terraces(-0.4, 0.035, 38, 6, 3, walls[2])
  sail(-0.255, 0.13, 46, 1.9, walls[3])
  terraces(-0.12, -0.02, 34, 5.5, 2, walls[1])
  terraces(0.06, -0.045, 28, 5, 2, walls[3])
  dome(0.2, 0.02, 36, 2.2, walls[2])
  sail(0.315, 0.15, 44, 1.8, walls[0])
  terraces(0.47, -0.02, 33, 6, 3, walls[1])
  terraces(0.72, 0.13, 32, 5.6, 3, walls[0])
  dome(0.92, 0.09, 30, 2.4, walls[3])
  sail(1.08, 0.24, 36, 2, walls[2])
  terraces(1.26, 0.1, 27, 6, 3, walls[1])
  terraces(1.52, 0.18, 30, 6, 3, walls[0])
  sail(-0.95, 0.27, 38, 2.1, walls[2])
  terraces(-1.12, 0.09, 26, 5.6, 3, walls[1])
  dome(-1.32, 0.13, 28, 2.4, walls[3])
  terraces(-1.54, 0.2, 30, 6, 3, walls[2])
  // Nearer roofs, well below the railing, show how high the garden stands.
  for (let i = 0; i < 13; i++) {
    const turn = -1.5 + i * 0.25
    const [x, y, z] = around(turn, -0.16 - (i % 3) * 0.035, 15 + (i % 2) * 5)
    const g = new THREE.Group()
    g.position.set(x, y, z)
    g.rotation.y = -turn
    k.root.add(g)
    const o = {...plain, parent: g}
    k.box(3.6, 18, 3.6, walls[i % 4], 0, -9, 0, {...far, parent: g, line: 1.4})
    k.box(3.1, 0.12, 3.1, '#7fae58', 0, 0.05, 0, o)
    for (let n = 0; n < 6; n++) bead(k, 0.3 + k.rand() * 0.25, GREENS[n % 2], n * 0.5 - 1.25, 0.25, (n % 3) * 0.5 - 1, o)
    for (const dx of [-0.6, 0.6]) k.box(1, 0.08, 0.8, GLASS, dx, 0.45, 1, {...o, rx: 0.5})
  }
  // The last row is only a shape in the haze.
  for (let i = 0; i < 40; i++) {
    const turn = -1.75 + i * 0.09
    const calm = Math.abs(turn) < 0.2 || Math.abs(turn - SUN.turn) < 0.14
    const [x, y, z] = around(turn, calm ? 0.005 + k.rand() * 0.015 : 0.03 + k.rand() * 0.09, 56)
    k.box(3 + k.rand() * 2.5, y + 24, 3, '#c9705f', x, (y - 24) / 2, z, {...plain, ry: -turn})
  }
  k.cyl(64, 64, 0.1, '#e89060', 0, -14, 0, {...plain, seg: 40})
}

// --- Garden --------------------------------------------------------------------

const pergola = (k: Kit, leaf: Leaf) => {
  const [w, back, front] = [3.05, -2.7, 1.5]
  for (const x of [-w, w]) {
    for (const z of [back, front]) {
      k.rbox(0.15, 2.7, 0.15, WOOD, x, 1.38, z)
      k.rbox(0.24, 0.16, 0.24, WOOD_DARK, x, 0.12, z, {line: 0.7})
    }
    k.rbox(0.13, 0.18, front - back + 0.7, WOOD, x, 2.8, (front + back) / 2)
    k.limb([x, 2.15, back + 0.06], [x, 2.72, back + 0.62], 0.04, WOOD_DARK, {line: 0.7})
    k.limb([x * 0.98, 2.15, back], [x * 0.8, 2.72, back], 0.04, WOOD_DARK, {line: 0.7})
  }
  k.rbox(w * 2 + 0.7, 0.18, 0.13, WOOD, 0, 2.78, back)
  // Rafters, with solar glass resting on them. The evening shines through the panes.
  const pane = k.mat('#3f86bf', {emissive: '#2f6ea8', power: 0.45})
  for (let i = 0; i < 9; i++) {
    const x = -w + 0.05 + (i * (w * 2 - 0.1)) / 8
    k.rbox(0.07, 0.13, front - back + 0.8, WOOD_DARK, x, 2.95, (front + back) / 2, {line: 0.8, cast: false})
    if (i === 8) continue
    for (let n = 0; n < 4; n++) {
      if ((i * 3 + n) % 7 === 3) continue
      const [px, pz] = [x + 0.375, back + 0.45 + n * 1.02]
      k.box(0.64, 0.025, 0.94, pane, px, 3.03, pz, {cast: false, line: 0.6})
      for (const dx of [-0.16, 0, 0.16]) k.box(0.012, 0.01, 0.92, '#bfe3ec', px + dx, 3.012, pz, {outline: false, cast: false})
      for (const dz of [-0.23, 0, 0.23]) k.box(0.62, 0.01, 0.012, '#bfe3ec', px, 3.012, pz + dz, {outline: false, cast: false})
    }
  }

  // Climbers up both posts and along the beams.
  for (const side of [-1, 1]) {
    const x = side * w
    vine(k, leaf, [[x, 0.1, back + 0.1], [x + 0.1, 0.8, back + 0.08], [x - 0.09, 1.5, back + 0.1], [x + 0.08, 2.2, back + 0.08], [x - side * 0.1, 2.75, back + 0.1], [x - side * 0.8, 2.72, back + 0.1], [x - side * 1.5, 2.8, back + 0.08]], 130, 0.19, '#ff8a3c')
    vine(k, leaf, [[x, 2.72, back + 0.3], [x, 2.62, -1.2], [x, 2.74, 0], [x, 2.7, 1.3]], 90, 0.18, '#ff8a3c')
    for (let i = 0; i < 4; i++) {
      const [vx, drop] = [x - side * (0.45 + i * 0.42), (i % 2) * 0.2]
      vine(k, leaf, [[vx, 2.72, back + 0.08], [vx - side * 0.02, 2.5 - drop * 0.6, back + 0.12], [vx, 2.32 - drop, back + 0.1]], 16, 0.13, null)
    }
  }

  // Bulbs on a real cable, in two swags that part above the dealer.
  const bulb = k.glow('#ffd488', 2.6)
  const string = (a: Vec, b: Vec, count: number, sag: number) => {
    const at = (t: number): Vec => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * PI) * sag, a[2] + (b[2] - a[2]) * t]
    k.add(tube([0, 0.2, 0.4, 0.6, 0.8, 1].map(at), Array(6).fill(0.007), 6, 4), '#3a2a30', 0, 0, 0, {outline: false, cast: false})
    for (let i = 1; i < count; i++) {
      const [x, y, z] = at(i / count)
      k.cyl(0.017, 0.021, 0.045, '#3a2a30', x, y - 0.02, z, {outline: false, cast: false, seg: 10})
      bead(k, 0.036, bulb, x, y - 0.066, z, {outline: false, cast: false})
    }
  }
  string([-w, 2.6, back + 0.15], [0, 2.7, back + 0.15], 8, 0.42)
  string([0, 2.7, back + 0.15], [w, 2.6, back + 0.15], 8, 0.42)
  string([-w, 2.65, back + 0.2], [-w, 2.65, front], 8, 0.3)
  string([w, 2.65, back + 0.2], [w, 2.65, front], 8, 0.3)

  // The globe over the table.
  k.limb([0, 2.95, -0.75], [0, 2.52, -0.75], 0.006, '#3a2a30', {outline: false, cast: false})
  k.cyl(0.05, 0.1, 0.07, BRASS, 0, 2.5, -0.75, {line: 0.6, cast: false})
  k.ball(0.115, k.glow('#ffd79a', 1.5), 0, 2.4, -0.75, {outline: false, cast: false})
  k.add(new THREE.TorusGeometry(0.118, 0.007, 8, 28), BRASS, 0, 2.4, -0.75, {rx: PI / 2, line: 0.4, cast: false})

  // Hanging baskets.
  for (const x of [-1.95, 1.3]) {
    for (const dx of [-0.13, 0.13]) k.limb([x, 2.72, back], [x + dx, 2.32, back], 0.005, '#3a2a30', {outline: false, cast: false})
    k.add(new THREE.SphereGeometry(0.17, 18, 10, 0, PI * 2, PI / 2, PI / 2), CLAY, x, 2.33, back, {line: 0.7, cast: false})
    bush(k, leaf, x, 2.36, back, 0.18, 44, 0.7)
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * PI * 2 + 0.6
      const [vx, vz] = [x + Math.cos(a) * 0.16, back + Math.sin(a) * 0.16]
      vine(k, leaf, [[vx, 2.34, vz], [vx + Math.cos(a) * 0.05, 2.15, vz], [vx + Math.cos(a) * 0.03, 1.98 - (i % 3) * 0.08, vz]], 13, 0.09, null)
    }
  }
}

/** A planter box of boards. */
const planter = (k: Kit, x: number, z: number, w: number, d: number, h: number) => {
  const boards = Math.round(h / 0.15)
  k.box(w - 0.04, h - 0.03, d - 0.04, '#5a3a30', x, h / 2 + 0.03, z, {outline: false})
  for (let i = 0; i < boards; i++) k.box(w, h / boards - 0.012, d, i % 2 ? WOOD : '#a87040', x, 0.03 + ((i + 0.5) * h) / boards, z, {line: 0.6})
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(0.07, h + 0.05, 0.07, WOOD_DARK, x + (sx * w) / 2, 0.03 + h / 2, z + (sz * d) / 2, {line: 0.7})
  k.box(w - 0.08, 0.02, d - 0.08, '#4a3230', x, h + 0.035, z, {outline: false, cast: false})
}

/** Solar cells: deep blue, a little lit from within so that they stay blue in the shade. */
const cells = (k: Kit) => k.mat('#2f74b8', {emissive: '#1f4f94', power: 0.35})
const CELL_LINE = '#bfe3f2'

/** A dish of solar petals on a stalk, turned to the light like the flower it copies. */
const sunCatcher = (k: Kit, x: number, z: number, h: number, r: number) => {
  k.cyl(0.05, 0.075, h, '#e9e2d2', x, h / 2, z, {seg: 14})
  k.cyl(0.2, 0.24, 0.08, BRASS, x, 0.07, z, {seg: 20, line: 0.7})
  const g = new THREE.Group()
  g.position.set(x, h, z)
  g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0.74, 0.42, 0.42).normalize())
  k.root.add(g)
  const o = {parent: g}
  k.cyl(0.1, 0.06, 0.16, '#e9e2d2', 0, 0, -0.1, {...o, rx: PI / 2, seg: 18, line: 0.7})
  const petal = (scale: number) => {
    const corners = [[0.09, 0.2], [0.28, 0.72], [0.17, 0.97], [-0.17, 0.97], [-0.28, 0.72], [-0.09, 0.2]]
    const shape = new THREE.Shape(corners.map(([px, py]) => new THREE.Vector2(px * scale * r, (0.58 + (py - 0.58) * scale) * r)))
    return new THREE.ExtrudeGeometry(shape, {depth: 0.02, bevelEnabled: false})
  }
  for (let i = 0; i < 10; i++) {
    const rz = (i / 10) * PI * 2
    k.add(petal(1), BRASS, 0, 0, 0, {...o, rz, line: 0.7})
    k.add(petal(0.88), cells(k), 0, 0, 0.008, {...o, rz, outline: false, cast: false})
    const s = new THREE.Group()
    s.rotation.z = rz
    g.add(s)
    const fine = {parent: s, outline: false, cast: false}
    for (const [y, w] of [[0.4, 0.26], [0.55, 0.36], [0.7, 0.44], [0.84, 0.36]]) k.box(w * r, 0.01, 0.004, CELL_LINE, 0, y * r, 0.031, fine)
    k.box(0.01, 0.68 * r, 0.004, CELL_LINE, 0, 0.6 * r, 0.031, fine)
  }
  k.cyl(0.2 * r, 0.24 * r, 0.06, MARIGOLD, 0, 0, 0.03, {...o, rx: PI / 2, seg: 24, line: 0.7})
}

const garden = (k: Kit, leaf: Leaf) => {
  // Along the back: a different plant in every place, low behind the dealer.
  planter(k, -1.7, -4.75, 2, 0.5, 0.45)
  // The low sun shines through their petals.
  tallFlowers(k, leaf, -2.0, 0.45, -4.75, 4, 1.05, 0.85, k.mat(MARIGOLD, {emissive: '#f08a10', power: 0.45}), 0.17)
  bush(k, leaf, -1.05, 0.62, -4.7, 0.27, 50)
  planter(k, 1.75, -4.75, 2, 0.5, 0.45)
  lavender(k, 1.35, 0.45, -4.7, 30, 1)
  bush(k, leaf, 2.35, 0.68, -4.75, 0.3, 54, 1.05)
  bush(k, leaf, 0.2, 0.35, -4.8, 0.32, 50, 0.8)

  // A lemon tree in the right window, and an olive in the left.
  const tree = (x: number, z: number, h: number, r: number, greens: string[], fruit: Col | null) => {
    pot(k, x, z, 0.27, 0.42, CLAY)
    k.add(tube([[x, 0.42, z], [x + 0.04, h * 0.5, z], [x, h, z]], [0.05, 0.036, 0.03], 9), WOOD_DARK, 0, 0, 0, {line: 0.7})
    for (const [dx, dy, dz, s] of [[0, 0.1, 0, 1], [-0.24, -0.05, 0.05, 0.75], [0.25, -0.02, 0.02, 0.78]]) bush(k, leaf, x + dx, h + dy, z + dz, r * s, 60, 0.9, greens)
    if (!fruit) return
    for (let i = 0; i < 11; i++) {
      const a = i * 2.4
      bead(k, 0.052, fruit, x + Math.cos(a) * r * 1.35, h - 0.1 + (i % 4) * 0.12, z + Math.abs(Math.sin(a)) * r + 0.05, {line: 0.4, cast: false}).scale.y = 1.25
    }
  }
  tree(3.55, -4.2, 1.3, 0.36, GREENS, '#ffd23c')
  tree(-3.95, -4.55, 1.2, 0.34, ['#4f7f6a', '#7fa884', '#b4cfa0'], null)

  sunCatcher(k, -2.75, -3.9, 1.52, 0.66)
  sunCatcher(k, -4.55, -3.4, 2.3, 0.72)

  // The kitchen garden down the left side.
  planter(k, -4.9, -1.9, 1.1, 2, 0.5)
  for (const z of [-2.5, -1.85, -1.25]) tomatoes(k, leaf, -4.85, 0.5, z)
  planter(k, -4.7, 0.5, 1.2, 1.8, 0.4)
  for (let i = 0; i < 6; i++) {
    // Cabbages and lettuces in rows.
    const [x, z] = [-4.95 + (i % 2) * 0.5, -0.05 + Math.floor(i / 2) * 0.52]
    for (let n = 0; n < 16; n++) {
      const a = n * 2.4
      const out = 0.35 + (n / 16) * 0.9
      blade(k, leaf, [x, 0.45, z], new THREE.Vector3(Math.cos(a) * out, 1, Math.sin(a) * out), 0.26, i % 2 ? ['#8f6cae', '#b48fc4'][n % 2] : GREENS[1 + (n % 2)], {}, 0.55)
    }
  }
  // Tools left out: a watering can, a crate of the day's picking, a coiled hose.
  const can = {line: 0.7}
  k.cyl(0.14, 0.16, 0.26, TEAL, -2.75, 0.17, -1.35, {...can, seg: 20})
  k.limb([-2.62, 0.14, -1.33], [-2.34, 0.36, -1.28], 0.022, TEAL, can)
  k.cone(0.06, 0.07, BRASS, -2.32, 0.38, -1.275, {rz: 2, seg: 14, line: 0.5})
  k.add(new THREE.TorusGeometry(0.12, 0.014, 8, 22, PI), TEAL, -2.79, 0.29, -1.35, {rz: 0.5, line: 0.5})
  const [bx, bz] = [-3.3, -0.35]
  // A lining, so that no thread of sun falls through between the boards.
  k.box(0.57, 0.2, 0.37, WOOD_DARK, bx, 0.14, bz, {outline: false})
  for (const y of [0.09, 0.2]) {
    for (const dz of [-0.2, 0.2]) k.box(0.62, 0.085, 0.022, WOOD, bx, y, bz + dz, {line: 0.6})
    for (const dx of [-0.3, 0.3]) k.box(0.022, 0.085, 0.4, WOOD, bx + dx, y, bz, {line: 0.6})
  }
  for (let i = 0; i < 15; i++) bead(k, 0.07, ['#e2492f', MARIGOLD, '#8f6cae', '#ffd23c'][i % 4], bx - 0.22 + (i % 5) * 0.11, 0.21 + (i % 2) * 0.03, bz - 0.12 + Math.floor(i / 5) * 0.12, {line: 0.4, cast: false})
  for (let i = 0; i < 4; i++) k.add(new THREE.TorusGeometry(0.24 - (i % 2) * 0.035, 0.02, 8, 30), '#4f9a6a', -3.55, 0.06 + i * 0.035, 0.75, {rx: PI / 2, line: 0.5})

  // A rain barrel on a stand.
  for (const dx of [-0.3, 0.3]) for (const dz of [-0.3, 0.3]) k.box(0.09, 0.8, 0.09, WOOD_DARK, -5.35 + dx, 0.43, -4.45 + dz, {line: 0.7})
  k.add(loft([[0.86, 0.36, 0.36], [1.25, 0.43, 0.43], [1.66, 0.36, 0.36]], {power: 2, seg: 24}), WOOD, -5.35, 0, -4.45)
  for (const y of [0.98, 1.54]) k.cyl(0.405, 0.405, 0.05, '#5b6f78', -5.35, y, -4.45, {seg: 24, line: 0.5, cast: false})

  // Turf between the stones, and leaves the evening has brought down.
  for (let i = 0; i < 60; i++) {
    const [x, z] = [(Math.floor(k.rand() * 12) - 5.5) * 0.94 + 0.23, -4.4 + k.rand() * 5.6]
    if (Math.hypot(x, z + 0.35) < 2.15) continue
    for (let n = 0; n < 4; n++) blade(k, leaf, [x + (n - 1.5) * 0.03, 0, z], new THREE.Vector3((n - 1.5) * 0.3, 1, k.rand() - 0.5), 0.13, GREENS[1 + (n % 2)], {outline: false}, 0.16)
    if (i % 3 === 0) bead(k, 0.05, i % 2 ? '#ff9a5a' : '#ffd23c', x + 0.3, 0.036, z + 0.2, {outline: false, cast: false}).scale.set(1, 0.12, 0.55)
  }
}

const greenhouse = (k: Kit, leaf: Leaf) => {
  // Its long side faces the table; in its own space x runs along the ridge and +z is towards the player.
  const g = new THREE.Group()
  g.position.set(4.75, 0.03, -1.6)
  g.rotation.y = -PI / 2
  k.root.add(g)
  const [w, d, h, peak] = [3, 1.7, 1.55, 2.25]
  const frame = '#f1ead8'
  const o = {parent: g, line: 0.7}
  const fine = {parent: g, outline: false, cast: false}
  k.box(w + 0.1, 0.4, d + 0.1, '#d98a62', 0, 0.2, 0, o)
  for (let i = 0; i < 9; i++) for (let row = 0; row < 2; row++) k.box(0.3, 0.13, 0.02, row === i % 2 ? '#c97850' : '#e39c74', -1.36 + i * 0.34, 0.12 + row * 0.17, d / 2 + 0.05, fine)
  for (let i = 0; i <= 5; i++) {
    const x = -w / 2 + (i / 5) * w
    for (const s of [-1, 1]) {
      k.box(0.055, h - 0.4, 0.055, frame, x, (h + 0.4) / 2, (s * d) / 2, o)
      k.limb([x, h, (s * d) / 2], [x, peak, 0], 0.026, frame, o)
    }
  }
  for (const s of [-1, 1]) {
    for (const y of [0.98, h]) k.box(w, 0.055, 0.055, frame, 0, y, (s * d) / 2, o)
    k.box(0.055, 0.055, d, frame, (s * w) / 2, h, 0, o)
    k.box(0.055, peak - 0.4, 0.055, frame, (s * w) / 2, (peak + 0.4) / 2, 0, o)
  }
  k.box(w + 0.12, 0.07, 0.07, TEAL, 0, peak + 0.02, 0, o)
  // Glass: pale panes to see through, and solar cells on every other bay of the roof.
  const glass = k.mat('#bfe6e4', {opacity: 0.26})
  k.add(new THREE.PlaneGeometry(w, h - 0.4), glass, 0, (h + 0.4) / 2, d / 2, {parent: g})
  const slope = Math.atan2(peak - h, d / 2)
  const run = Math.hypot(peak - h, d / 2)
  const pitched = new THREE.Group()
  pitched.position.set(0, (h + peak) / 2, d / 4)
  pitched.rotation.x = slope
  g.add(pitched)
  k.add(new THREE.PlaneGeometry(w, run), glass, 0, 0, 0, {parent: pitched, rx: -PI / 2})
  for (let i = 0; i < 5; i += 2) {
    const x = -w / 2 + ((i + 0.5) / 5) * w
    k.box(0.53, 0.03, run * 0.92, cells(k), x, 0.04, 0, {parent: pitched, line: 0.7})
    for (let n = 1; n < 6; n++) k.box(0.52, 0.004, 0.012, CELL_LINE, x, 0.057, (n / 6 - 0.5) * run * 0.92, {...fine, parent: pitched})
    for (const dx of [-0.13, 0, 0.13]) k.box(0.012, 0.004, run * 0.9, CELL_LINE, x + dx, 0.057, 0, {...fine, parent: pitched})
  }
  // The sky caught in the panes, in slanting streaks: a broad one and a narrow one on some of the bays.
  const streaks: number[] = []
  for (const [bay, low, high] of [[0, 0.45, 0.92], [1, 1.02, 1.5], [2, 0.45, 0.92], [3, 1.02, 1.5], [4, 0.45, 0.92], [4, 1.02, 1.5]]) {
    const from = -w / 2 + (bay / 5) * w + 0.06
    for (const [at, wide] of [[0, 0.13], [0.18, 0.05]]) {
      const [a, b, lean] = [from + at, from + at + wide, 0.24]
      streaks.push(a, low, 0, b, low, 0, b + lean, high, 0, a, low, 0, b + lean, high, 0, a + lean, high, 0)
    }
  }
  const shine = new THREE.BufferGeometry()
  shine.setAttribute('position', new THREE.Float32BufferAttribute(streaks, 3))
  k.add(shine, k.glow('#fff1d8', 1, {opacity: 0.42}), 0, 0, d / 2 + 0.004, {...fine, receive: false})
  // Staging inside, crowded with seedlings under warm lamps.
  k.box(w - 0.2, 0.04, 0.5, WOOD, 0, 0.86, 0.1, o)
  k.box(w - 0.2, 0.04, 0.3, WOOD, 0, 1.3, -0.35, o)
  g.updateMatrixWorld(true)
  for (let i = 0; i < 8; i++) {
    const [x, y, z] = g.localToWorld(new THREE.Vector3(-1.22 + i * 0.35, 0.88, 0.14)).toArray()
    k.cyl(0.085, 0.065, 0.13, i % 2 ? CLAY : TEAL, x, y + 0.065, z, {line: 0.5, seg: 14, cast: false})
    bush(k, leaf, x, y + 0.24, z, 0.13, 22, 1 + (i % 3) * 0.25)
    if (i % 2) bead(k, 0.035, '#ff7a5a', x - 0.1, y + 0.33, z, {line: 0.4, cast: false})
    const [ux, uy, uz] = g.localToWorld(new THREE.Vector3(-1.2 + i * 0.34, 1.32, -0.35)).toArray()
    k.cyl(0.06, 0.05, 0.09, i % 2 ? CREAM : CLAY, ux, uy + 0.045, uz, {line: 0.5, seg: 14, cast: false})
    bush(k, leaf, ux, uy + 0.15, uz, 0.09, 14)
  }
  for (let i = 0; i < 3; i++) bead(k, 0.05, k.glow('#ffd488', 2.2), -0.9 + i * 0.9, 1.75, 0, fine)

  // Pots along its foot.
  pot(k, 3.35, -2.35, 0.16, 0.26, TEAL)
  lavender(k, 3.35, 0.28, -2.35, 12, 0.2)
  pot(k, 3.4, 0.35, 0.2, 0.3, CLAY)
  bush(k, leaf, 3.4, 0.55, 0.35, 0.25, 50)
  for (let i = 0; i < 4; i++) flower(k, 3.2 + (i % 2) * 0.24, 0.62 + i * 0.05, 0.32 + (i % 3) * 0.14, 0.07, '#ff9a5a', '#ffe08a')

  // The garden's cat, asleep on a cushion.
  const [cx, cz] = [2.75, -0.85]
  const fur = '#f0a050'
  k.cyl(0.3, 0.32, 0.1, '#8a6cc8', cx, 0.09, cz, {seg: 28})
  k.ball(0.2, fur, cx, 0.2, cz, {line: 0.7}).scale.set(1.15, 0.62, 0.9)
  k.ball(0.1, fur, cx - 0.17, 0.23, cz + 0.12, {line: 0.6}).scale.y = 0.85
  for (const s of [-1, 1]) {
    k.cone(0.035, 0.07, fur, cx - 0.17 + s * 0.055, 0.32, cz + 0.11, {seg: 6, line: 0.5})
    k.box(0.03, 0.006, 0.006, '#3a2420', cx - 0.17 + s * 0.04, 0.235, cz + 0.218, {outline: false, cast: false})
  }
  k.add(tube([[cx + 0.2, 0.17, cz + 0.02], [cx + 0.14, 0.15, cz + 0.17], [cx - 0.04, 0.15, cz + 0.22]], [0.035, 0.035, 0.028], 10), fur, 0, 0, 0, {line: 0.6})
}

// --- Table and dealer -------------------------------------------------------------

const dressTable = (k: Kit, leaf: Leaf) => {
  const o = {parent: k.table, line: 0.5, cast: false}
  const plain = {parent: k.table, outline: false, cast: false}
  k.batch(() => {
    // Solar tiles let into the rail, and slats round the frame, both placed by distance along the edge.
    const edge = edgeOf('half')
    let run = 0
    let tile = 0
    const stops: number[] = []
    edge.forEach((p, i) => {
      const next = edge[(i + 1) % edge.length]
      const length = Math.hypot(next.x - p.x, next.z - p.z)
      const along = (at: number, out: number): [number, number, number] => {
        const t = (at - run) / length
        return [p.x + (next.x - p.x) * t + p.nx * out, p.z + (next.z - p.z) * t + p.nz * out, Math.atan2(p.nx, p.nz)]
      }
      stops.push(run)
      for (; tile * 0.36 + 0.18 < run + length; tile++) {
        const [x, z, ry] = along(tile * 0.36 + 0.18, -0.065)
        // The brass is its own border; an ink line would hang over the curve of the rail.
        k.box(0.2, 0.012, 0.062, BRASS, x, 0.829, z, {...plain, ry})
        k.box(0.186, 0.012, 0.048, cells(k), x, 0.8305, z, {...plain, ry})
        for (const at of [-0.0465, 0, 0.0465]) k.box(0.004, 0.013, 0.048, CELL_LINE, x + Math.cos(ry) * at, 0.8305, z - Math.sin(ry) * at, {...plain, ry})
      }
      run += length
    })
    /** A place on the frame, facing straight out from the curve there and not from the nearest corner. */
    const onFrame = (at: number, out: number): [number, number, number] => {
      let i = stops.length - 1
      while (stops[i] > at) i--
      const [p, next] = [edge[i], edge[(i + 1) % edge.length]]
      const t = (at - stops[i]) / ((stops[i + 1] ?? run) - stops[i])
      const [nx, nz] = [p.nx + (next.nx - p.nx) * t, p.nz + (next.nz - p.nz) * t]
      return [p.x + (next.x - p.x) * t + nx * out, p.z + (next.z - p.z) * t + nz * out, Math.atan2(nx, nz)]
    }
    // A brass block over each of the table's own, and equal slats filling the space from one to the next.
    const [block, gap] = [0.056, 0.007]
    for (let from = 0; from < run; from += 0.36) {
      const to = Math.min(run, from + 0.36)
      const [bx, bz, turn] = onFrame(from, -0.028)
      k.box(block, 0.11, 0.026, BRASS, bx, 0.697, bz, {...o, ry: turn, line: 0.35})
      const room = to - from - block
      const count = Math.round(room / 0.1)
      const wide = (room - gap * (count + 1)) / count
      for (let n = 0; n < count; n++) {
        const [x, z, ry] = onFrame(from + block / 2 + gap + wide / 2 + n * (wide + gap), -0.034)
        k.box(wide, 0.112, 0.014, n % 2 ? '#c08a52' : '#a87246', x, 0.702, z, {...o, ry, line: 0.3})
      }
    }
    // A pot of mint and a glass of iced tea, at the player's right and clear of each other.
    const [px, pz] = [0.93, -0.13]
    k.foot(0.046, px, 0.8, pz, o)
    k.cyl(0.062, 0.046, 0.085, CLAY, px, 0.845, pz, {...o, cast: true, seg: 20})
    k.cyl(0.068, 0.068, 0.02, CLAY, px, 0.887, pz, {...o, seg: 20})
    for (let i = 0; i < 30; i++) {
      const a = i * 2.4
      const out = 0.25 + (i / 30) * 0.9
      blade(k, leaf, [px + Math.cos(a) * 0.03 * out, 0.89 + (i % 3) * 0.016, pz + Math.sin(a) * 0.03 * out], new THREE.Vector3(Math.cos(a) * out, 1, Math.sin(a) * out), 0.085, GREENS[i % 3], o, 0.4)
    }
    const [tx, tz] = [0.65, 0.12]
    k.foot(0.05, tx, 0.8, tz, o)
    k.cyl(0.05, 0.05, 0.006, WOOD_DARK, tx, 0.806, tz, {...o, seg: 20})
    k.cyl(0.034, 0.029, 0.085, k.mat('#e8923c', {emissive: '#c8641c', power: 0.3}), tx, 0.853, tz, {...o, cast: true, seg: 20})
    k.cyl(0.036, 0.034, 0.022, '#e8f4ee', tx, 0.905, tz, {...o, seg: 20})
    k.cyl(0.028, 0.028, 0.002, '#ffd23c', tx, 0.917, tz, {...plain, seg: 20})
    k.limb([tx - 0.005, 0.86, tz], [tx + 0.025, 0.97, tz - 0.015], 0.0045, TEAL, {...o, line: 0.3})
    blade(k, leaf, [tx - 0.015, 0.91, tz + 0.01], new THREE.Vector3(-0.5, 1, 0.3), 0.05, GREENS[2], o, 0.4)
  }, k.table)
}

const dressDealer = (k: Kit, leaf: Leaf) => {
  const {body, head} = k.dealer!
  k.batch(() => {
    // A gardener's apron: bib, straps, and a pocket with today's cuttings in it.
    const front = chestOf(k.def.dealer)
    const o = {parent: body, cast: false, line: 0.5}
    const lay = (hems: Hem[], c: Col, lift: number, line = 0.5) => k.add(drape(front, hems, lift, 0.004), c, 0, 0, 0, {...o, line, outline: line > 0})
    const dark = '#1f626a'
    // The shirt closes over the waistcoat's opening. No line of its own: the lapels and the collar draw its edges.
    lay([[1.18, -0.08, 0.08], [1.34, -0.08, 0.08]], '#fff6e2', 0.0205, 0)
    lay([[0.76, -0.172, 0.172], [0.98, -0.165, 0.165], [1.06, -0.142, 0.142], [1.235, -0.112, 0.112]], TEAL, 0.03)
    lay([[1.215, -0.114, 0.114], [1.24, -0.112, 0.112]], dark, 0.034, 0.3)
    const strap: Hem[] = [[1.2, 0.078, 0.108], [1.32, 0.082, 0.112], [1.405, 0.074, 0.1]]
    lay(strap, dark, 0.034)
    lay(strap.map(([y, a, b]) => [y, -b, -a]), dark, 0.034)
    for (const s of [-1, 1]) k.ball(0.014, BRASS, s * 0.094, 1.215, front(s * 0.094, 1.215) + 0.038, {...o, line: 0.35}).scale.z = 0.6
    lay([[0.9, -0.09, 0.09], [1.02, -0.095, 0.095]], '#38949a', 0.042)
    lay([[1.01, -0.097, 0.097], [1.03, -0.097, 0.097]], CREAM, 0.046, 0.3)
    const z = front(0, 1.03) + 0.024
    k.limb([0.055, 1.02, z + 0.002], [0.062, 1.09, z + 0.01], 0.011, '#d9763c', {...o, line: 0.4})
    for (let i = 0; i < 6; i++) blade(k, leaf, [-0.045, 1.012, z + 0.005], new THREE.Vector3((i - 2.5) * 0.28, 1, 0.12), 0.085 + (i % 2) * 0.02, GREENS[1 + (i % 2)], o, 0.24)
    // The sun stitched on the bib.
    const [bx, by] = [-0.045, 1.145]
    const bz = front(bx, by) + 0.032
    k.cyl(0.024, 0.024, 0.006, MARIGOLD, bx, by, bz, {...o, rx: PI / 2, seg: 20, line: 0.3})
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * PI * 2
      k.box(0.014, 0.006, 0.004, MARIGOLD, bx + Math.cos(a) * 0.036, by + Math.sin(a) * 0.036, bz + 0.002, {...o, rz: a, outline: false})
    }
    neckerchief(k, body, front)
  }, body)

  k.batch(() => {
    curls(k, head)
    // A broad sun hat with a soft brim and a low round crown, unlike the pointed straw hats elsewhere.
    const hat = new THREE.Group()
    hat.position.y = -0.008
    hat.rotation.x = -0.07
    head.add(hat)
    const o = {parent: hat, line: 0.8}
    k.add(loft([[0.066, 0.335, 0.315], [0.072, 0.35, 0.33], [0.082, 0.345, 0.325], [0.108, 0.25, 0.245], [0.118, 0.17, 0.176]], {power: 2, seg: 44}), STRAW, 0, 0, 0, o)
    k.add(loft([[0.1, 0.18, 0.186], [0.165, 0.174, 0.18], [0.218, 0.142, 0.146], [0.242, 0.08, 0.084], [0.248, 0.02, 0.02]], {power: 2.2, seg: 36}), STRAW, 0, 0, 0, o)
    k.add(loft([[0.118, 0.187, 0.193], [0.155, 0.183, 0.189]], {power: 2.2, seg: 36}), TEAL, 0, 0, 0, {...o, line: 0.45, cast: false})
    for (const [y, r] of [[0.0965, 0.3], [0.109, 0.255]]) k.add(new THREE.TorusGeometry(r, 0.0035, 6, 48), '#cf9f52', 0, y, 0, {parent: hat, rx: PI / 2, outline: false, cast: false})
    // A marigold and leaves tucked in the band.
    const sprig = new THREE.Group()
    sprig.position.set(0.125, 0.145, 0.15)
    sprig.rotation.y = 0.7
    hat.add(sprig)
    const p = {parent: sprig, cast: false, line: 0.35}
    for (const [x, y] of [[-1, 0.5], [0.9, 0.9], [1, -0.2]]) blade(k, leaf, [0, 0, 0], new THREE.Vector3(x, y, 0), 0.1, GREENS[1], p, 0.36)
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * PI * 2
      bead(k, 1, '#ff8a3c', Math.cos(a) * 0.028, Math.sin(a) * 0.028, 0.014, {...p, rz: a}).scale.set(0.02, 0.013, 0.007)
    }
    k.ball(0.017, '#ffd23c', 0, 0, 0.018, p)
  }, head)
}

/** A marigold-yellow square rolled round the neck and knotted at the front, with two short corners hanging from the knot. */
const neckerchief = (k: Kit, body: THREE.Object3D, front: Front) => {
  const [yellow, fold] = ['#ffc22e', '#cf8a1c']
  const o = {parent: body, cast: false, line: 0.5}
  k.add(new THREE.TorusGeometry(0.094, 0.03, 12, 32), yellow, 0, 1.44, 0.016, {...o, rx: PI / 2 + 0.2, line: 0.6})
  const [y, z] = [1.385, front(0, 1.385) + 0.046]
  for (const [side, long] of [[-1, 0.105], [1, 0.12]]) {
    const at = (t: number, lift: number): Vec => {
      const [x, down] = [side * (0.006 + t * 0.052), y - t * long]
      return [x, down, Math.max(front(x, down) + 0.045, z - t * 0.03) + lift]
    }
    k.add(ribbon([0, 0.35, 0.7, 1].map(t => at(t, 0)), [0.01, 0.026, 0.024, 0.003], [side * 0.2, 0.05, 1], {thick: 0.006, round: true}), yellow, 0, 0, 0, o)
    k.add(ribbon([0.12, 0.4, 0.72].map(t => at(t, 0.0065)), [0.001, 0.0024, 0.001], [side * 0.2, 0.05, 1], {thick: 0.002, round: true}), fold, 0, 0, 0, {...o, outline: false})
  }
  k.ball(1, yellow, 0, y, z + 0.006, o).scale.set(0.022, 0.019, 0.015)
}

/** A cloud of dark curls below the hat, from the temples round the back. */
const curls = (k: Kit, head: THREE.Object3D) => {
  const {hair} = k.def.dealer
  const rows: [y: number, out: number, r: number][] = [[0.03, 0.168, 0.036], [-0.035, 0.186, 0.044], [-0.1, 0.19, 0.047], [-0.158, 0.172, 0.043]]
  rows.forEach(([y, out, r], row) => {
    for (let i = 0; i < 7; i++) {
      // From beside the cheek to the back of the head; every other row is half a curl on.
      const a = 1.22 + (row % 2) * 0.17 + i * 0.32
      for (const side of [-1, 1]) {
        const wobble = Math.sin(i * 2.7 + row * 1.9 + side) * 0.006
        const [size, x, up, z] = [r + wobble * 0.6, side * Math.sin(a) * out, y + wobble, Math.cos(a) * out * 0.85 - 0.004]
        k.add(new THREE.SphereGeometry(size, 14, 10), hair, x, up, z, {parent: head, cast: false, line: 0.45})
        if (i > 1) continue
        // A strand winding in on itself says curl, where a plain ball would say bead.
        const strand = [0, 1, 2, 3, 4, 5, 6].map((n): Vec => {
          const [turn, far] = [side * (n * 0.85 + row * 0.7), size * (0.8 - n * 0.105)]
          return [x + Math.cos(turn) * far, up + Math.sin(turn) * far, z + Math.sqrt(size * size - far * far)]
        })
        k.add(tube(strand, [0.001, 0.0024, 0.003, 0.003, 0.003, 0.0026, 0.002], 6, 3), '#9a5650', 0, 0, 0, {parent: head, outline: false, cast: false})
      }
    }
  })
}

/**
 * The sun stands behind the dealer, so it draws a gold edge down her sunny side and leaves the other side in
 * lilac shade. A lamp would spill over the table and the plants, so this is written into her own materials.
 */
const sunOnDealer = (k: Kit) => {
  const from = 'vec3 outgoingLight = lit + totalEmissiveRadiance;'
  // The way to the drawn sun, which hangs lower than the light that throws the shadows.
  const low = [Math.sin(SUN.turn + 0.25), 0.25, -Math.cos(SUN.turn + 0.25)]
  type Shader = Parameters<typeof celShade>[0]
  const against = (shader: Shader, edge: number) => {
    celShade(shader)
    shader.uniforms.sunEdge = {value: edge}
    if (!shader.fragmentShader.includes(from)) throw new Error(`the cel shader no longer contains: ${from}`)
    shader.fragmentShader = `uniform float sunEdge;\n${shader.fragmentShader}`.replace(from, () => `
	float sunny = dot( normal, normalize( ( viewMatrix * vec4( ${low.map(v => v.toFixed(3)).join(', ')}, 0.0 ) ).xyz ) );
	float turning = 1.0 - abs( dot( normal, normalize( vViewPosition ) ) );
	vec2 soft = clamp( fwidth( vec2( sunny, turning ) ), 0.001, 0.08 );
	float gilt = smoothstep( 0.3 - soft.x, 0.3 + soft.x, sunny ) * smoothstep( 0.36 - soft.y, 0.36 + soft.y, turning );
	float dusk = dot( normal, normalize( ( viewMatrix * vec4( -0.95, -0.25, 0.15, 0.0 ) ).xyz ) );
	float duskEdge = clamp( fwidth( dusk ), 0.001, 0.08 );
	lit *= mix( vec3( 1.0 ), vec3( 0.76, 0.69, 0.86 ), smoothstep( 0.52 - duskEdge, 0.52 + duskEdge, dusk ) );
	lit = mix( lit, vec3( 1.1, 0.52, 0.1 ), gilt * sunEdge );
	${from}`)
  }
  const {body, arms} = k.dealer!
  const made = new Map<THREE.Material, THREE.Material>()
  // Eyes keep their own paint; an edge of light on something so small is only noise.
  // Only the big round shapes take the gold: on straps, leaves and eyelids it would break into crumbs.
  const gilded = [k.def.dealer.cloth, k.def.dealer.hair, STRAW].map(c => new THREE.Color(c).getHex())
  const eyes = ['#fbf7ee', '#1d1512', k.def.dealer.eye].map(c => new THREE.Color(c).getHex())
  for (const part of [body, arms]) {
    part.traverse(object => {
      const {material} = object as THREE.Mesh
      if (!(material instanceof THREE.MeshToonMaterial) || eyes.includes(material.color.getHex())) return
      let sunlit = made.get(material)
      if (!sunlit) {
        sunlit = material.clone()
        const edge = gilded.includes(material.color.getHex()) ? 1 : 0
        sunlit.onBeforeCompile = shader => against(shader, edge)
        made.set(material, sunlit)
      }
      ;(object as THREE.Mesh).material = sunlit
    })
  }
}

// --- Things that move ----------------------------------------------------------------

const skyTraffic = (k: Kit) => {
  const far = {cast: false, receive: false}
  // Wind turbines on the rooftops.
  for (const [turn, up, d, r, speed] of [[-0.4, 0.105, 37, 1.7, 0.7], [0.2, 0.12, 35, 1.5, 0.9], [0.72, 0.2, 31, 1.5, 0.6], [-1.12, 0.2, 26, 1.7, 0.8], [1.27, 0.2, 27, 1.7, 0.7]]) {
    const [x, y, z] = around(turn, up, d)
    k.limb([x, y - 4, z], [x, y, z], 0.09, '#f4eee2', {...far, line: 1.4})
    const hub = new THREE.Group()
    hub.position.set(x, y, z + 0.2)
    hub.rotation.y = -turn
    k.root.add(hub)
    k.batch(() => {
      k.ball(0.2, '#f4eee2', 0, 0, 0, {...far, parent: hub, outline: false})
      for (let i = 0; i < 3; i++) {
        const arm = new THREE.Group()
        arm.rotation.z = (i / 3) * PI * 2
        hub.add(arm)
        k.add(loft([[0, 0.09, 0.04], [r * 0.25, 0.15, 0.04], [r, 0.03, 0.02]], {power: 2, seg: 8}), '#f4eee2', 0, 0, 0, {...far, parent: arm, line: 1.4})
      }
    }, hub)
    k.tick((_, delta) => (hub.rotation.z += delta * speed))
  }

  // A slow airship with a solar back, in the left window.
  const ship = new THREE.Group()
  k.root.add(ship)
  k.batch(() => {
    const o = {...far, parent: ship, line: 1.6}
    const hull: Ring[] = [[-2.6, 0.1, 0.1], [-1.8, 0.55, 0.55], [0, 0.88, 0.88], [1.6, 0.66, 0.66], [2.4, 0.12, 0.12]]
    k.add(loft(hull, {power: 2, seg: 24}).rotateZ(-PI / 2), '#fbf0da', 0, 0, 0, o)
    for (const x of [-1.05, 0.95]) k.cyl(0.84, 0.84, 0.3, '#ee7a3c', x, 0, 0, {...o, rz: PI / 2, seg: 24, outline: false})
    k.ball(1, GLASS, 0, 0.42, 0.1, {...o, outline: false}).scale.set(1.5, 0.52, 0.62)
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * PI * 2
      k.rbox(0.8, 0.75, 0.06, TEAL, -2.2, Math.cos(a) * 0.6, Math.sin(a) * 0.6, {...o, rx: a})
    }
    k.rbox(1.1, 0.3, 0.4, WOOD, 0.1, -1.08, 0, o)
    for (let i = 0; i < 4; i++) k.box(0.16, 0.14, 0.42, k.glow('#ffd488', 1.5), -0.3 + i * 0.27, -1.05, 0.01, {parent: ship, outline: false, cast: false})
  }, ship)
  k.tick(time => {
    const [x, y, z] = around(-0.33 + Math.sin(time * 0.05) * 0.08, 0.06, 27)
    ship.position.set(x, y + Math.sin(time * 0.4) * 0.12, z)
    ship.rotation.y = 0.35
  })

  // Birds wheeling out over the city. Squashing the V of the wings makes them flap.
  const wings: Vec[] = [[-0.42, 0.2, 0.05], [-0.2, 0.24, 0], [0, 0, 0], [0.2, 0.24, 0], [0.42, 0.2, 0.05]]
  for (let i = 0; i < 7; i++) {
    const bird = k.add(tube(wings, [0.012, 0.035, 0.05, 0.035, 0.012], 6, 4), '#5b4a7a', 0, 0, 0, {...far, outline: false})
    k.tick(time => {
      const a = time * 0.13 + i * 0.32
      const [x, y, z] = around(0.24 + Math.cos(a) * 0.17, 0.2 + Math.sin(a) * 0.03 + (i % 3) * 0.018, 17 + Math.sin(a) * 3)
      bird.position.set(x, y, z)
      bird.scale.y = 0.2 + Math.abs(Math.sin(time * 3 + i * 1.3)) * 0.9
      bird.rotation.z = Math.sin(a) * 0.25
    })
  }
}
