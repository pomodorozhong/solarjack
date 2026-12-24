import * as THREE from 'three'
import type {Col, Kit, Opt, SceneDef, Vec} from '../kit.ts'
import {contrast, drape, frontOf, loft, sheet, sweep, tube, type Hem, type Ring} from '../shapes.ts'
import {faceOf} from '../dealer.ts'
import {edgeOf} from '../table.ts'
import {PI, base} from './props.ts'

type P = [number, number]
type Pen = CanvasRenderingContext2D
/** One piece of coloured glass, in metres on the wall it hangs in. */
type Pane = {points: P[]; color: string}
/** A window: its opening, its glass, and the colour of the beam it throws. */
type Glass = {edge: P[]; panes: Pane[]; beam: string}

const STONE = '#6d6890'
const PALE = '#8f89b4'
const DARK = '#3b3658'
const OAK = '#5b3524'
const GOLD = '#d0a040'

// Where the hall ends, where its arcades and outer walls stand, and where the piers are. The third pair
// stands behind the player: any nearer, and a full turn of the head shows its foot without its shaft.
const END = -7.7
const NAVE = 4.4
const AISLE = 7
const PIERS = [-5.2, -1.9, 2.3, 5.2]

const RUBY = ['#c4142e', '#e2352c', '#8c0c2c', '#ee6230']
const AMBER = ['#e58a10', '#f4b424', '#c65c0c', '#ffd050']
const GREEN = ['#129a4c', '#0a6c40', '#58c048', '#0f9080']
const VIOLET = ['#6c2cc8', '#9a48e0', '#42209c', '#c85ad8']
const BLUE = ['#1440c8', '#2468e8', '#0e2a88', '#38a4ec']

// --- Shapes ------------------------------------------------------------------

/** The two sides of a pointed arch, from the right foot over the tip to the left foot. */
const arch = (half: number, spring: number, rise: number, count = 9): P[] => {
  // Each side is part of a circle whose middle lies on the springing line.
  const c = (rise * rise - half * half) / (2 * half)
  const end = Math.atan2(rise, c)
  const right = Array.from({length: count + 1}, (_, i): P => {
    const a = (end * i) / count
    return [Math.cos(a) * (half + c) - c, spring + Math.sin(a) * (half + c)]
  })
  return [...right, ...right.slice(0, -1).reverse().map(([x, y]): P => [-x, y])]
}

const lancet = (x: number, w: number, sill: number, spring: number, rise: number): P[] =>
  ([[-w / 2, sill], [w / 2, sill], ...arch(w / 2, spring, rise)] as P[]).map(([px, y]) => [px + x, y])

const ring = (x: number, y: number, r: number, count = 24, turn = 0): P[] =>
  Array.from({length: count}, (_, i) => [x + Math.cos((i / count) * PI * 2 + turn) * r, y + Math.sin((i / count) * PI * 2 + turn) * r])

const flat = (points: P[]) => new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)))

const slab = (points: P[], depth: number, holes: P[][] = []) => {
  const shape = flat(points)
  for (const hole of holes) shape.holes.push(flat(hole))
  return new THREE.ExtrudeGeometry(shape, {depth, bevelEnabled: false})
}

/** A strip that follows a pointed arch: ribs, hoods over doors, and the vault itself. */
const archBand = (half: number, spring: number, rise: number, thick: number, depth: number, count = 9) =>
  slab([...arch(half + thick, spring, rise + thick * 1.15, count), ...arch(half, spring, rise, count).reverse()], depth)

// --- Glass -------------------------------------------------------------------

/** The suits of the game, drawn as a few big pieces of glass. */
const emblems: Record<string, (x: number, y: number, r: number) => Pane[]> = {
  sun: (x, y, r) => [
    ...Array.from({length: 8}, (_, i): Pane => {
      const at = (a: number, d: number): P => [x + Math.cos(a) * d * r, y + Math.sin(a) * d * r]
      const a = (i / 8) * PI * 2
      return {points: [at(a - 0.36, 0.5), at(a, 1), at(a + 0.36, 0.5)], color: i % 2 ? '#ffb020' : '#fff0a0'}
    }),
    {points: ring(x, y, r * 0.5, 6), color: '#fff4b8'},
  ],
  flame: (x, y, r) => {
    const tongue = (s: number, color: string): Pane => ({
      points: ([[0, -0.85], [0.55, -0.55], [0.62, 0], [0.3, 0.35], [0.12, 1], [-0.22, 0.5], [-0.6, 0.1], [-0.55, -0.55]] as P[]).map(([px, py]) => [x + px * s * r, y + (py * s - (1 - s) * 0.6) * r]),
      color,
    })
    return [tongue(1, '#ff7a1c'), tongue(0.55, '#ffe27a')]
  },
  leaf: (x, y, r) => [
    ...[-1, 1].flatMap((s): Pane[] => [
      {points: ([[0, -0.3], [0.45, -0.25], [0.95, 0.4], [0.9, 0.85]] as P[]).map(([px, py]) => [x + s * px * r, y + py * r]), color: '#a8e858'},
      {points: ([[0, -0.3], [0.9, 0.85], [0.35, 0.7], [0.03, 0.25]] as P[]).map(([px, py]) => [x + s * px * r, y + py * r]), color: '#e6f59a'},
    ]),
    {points: [[x - 0.09 * r, y - r], [x + 0.09 * r, y - r], [x + 0.05 * r, y - 0.25 * r], [x - 0.05 * r, y - 0.25 * r]], color: '#f4d060'},
  ],
  wind: (x, y, r) =>
    Array.from({length: 4}, (_, i): Pane => {
      const a = (i / 4) * PI * 2
      const turn = ([px, py]: P): P => [x + (px * Math.cos(a) - py * Math.sin(a)) * r, y + (px * Math.sin(a) + py * Math.cos(a)) * r]
      return {points: ([[0, 0], [-0.35, 0.5], [-0.05, 0.98], [0.5, 0.85], [0.45, 0.4]] as P[]).map(turn), color: i % 2 ? '#f0c4ff' : '#8fd8ff'}
    }),
  wave: (x, y, r) =>
    [0.55, 0, -0.55].map((row, i): Pane => ({
      points: ([[-0.85, -0.25], [-0.5, 0.25], [-0.1, 0.35], [0, 0], [0.35, 0.28], [0.75, 0.3], [0.85, -0.25]] as P[]).map(([px, py]) => [x + px * r * (i === 1 ? 1 : 0.8), y + (row + py) * r]),
      color: ['#c8f4ff', '#58c8f4', '#e8fbff'][i],
    })),
}

/** A tall window: diamonds of one colour, a border of small panes, and roundels with an emblem. */
const lancetGlass = (k: Kit, edge: P[], hues: string[], spot: string, trim: [string, string], emblem: string): Glass => {
  const xs = edge.map(p => p[0])
  const ys = edge.map(p => p[1])
  const [left, right, low, high] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const [w, middle] = [right - left, (left + right) / 2]
  const panes: Pane[] = []
  const [dx, dy] = [w / 4, w / 2.6]
  for (let row = 0; row * dy * 0.5 < high - low + dy; row++) {
    for (let i = -1; i < 5; i++) {
      const x = left + (i + (row % 2 ? 1 : 0.5)) * dx
      const y = low + row * dy * 0.5
      panes.push({points: [[x - dx / 2, y], [x, y - dy / 2], [x + dx / 2, y], [x, y + dy / 2]], color: hues[Math.floor(k.rand() * hues.length)]})
    }
  }
  const strip = w * 0.11
  for (let y = low, i = 0; y < high; y += w * 0.2, i++) {
    for (const x of [left, right - strip]) panes.push({points: [[x, y], [x + strip, y], [x + strip, y + w * 0.2], [x, y + w * 0.2]], color: trim[i % 2]})
  }
  for (let y = low + w * 0.62; y < high - w * 0.45; y += w * 1.12) {
    const r = w * 0.36
    ring(0, 0, 1, 12).forEach(([ax, ay], i, all) => {
      const [bx, by] = all[(i + 1) % 12]
      panes.push({points: [[middle + ax * r * 0.76, y + ay * r * 0.76], [middle + ax * r, y + ay * r], [middle + bx * r, y + by * r], [middle + bx * r * 0.76, y + by * r * 0.76]], color: trim[i % 2]})
    })
    panes.push({points: ring(middle, y, r * 0.76, 20), color: spot}, ...emblems[emblem](middle, y, r * 0.64))
  }
  return {edge, panes, beam: hues[1]}
}

/** The great wheel. Its middle is plain and dark, because the dealer's head stands in front of it. */
const roseGlass = (x: number, y: number, r: number, quiet: number): Glass => {
  const panes: Pane[] = [{points: ring(x, y, r, 48), color: '#0e2a88'}]
  const at = (a: number, d: number): P => [x + Math.cos(a) * d * r, y + Math.sin(a) * d * r]
  const step = (PI * 2) / 16
  for (let i = 0; i < 16; i++) {
    const a = i * step + PI / 2
    const hue = [RUBY, AMBER, GREEN, VIOLET][i % 4]
    // A petal with a pale heart, a round light at its tip, and blue between.
    panes.push({points: [at(a - step / 2, quiet), at(a + step / 2, quiet), at(a + step * 0.46, 0.76), at(a, 0.88), at(a - step * 0.46, 0.76)], color: hue[1]})
    panes.push({points: [at(a, quiet + 0.03), at(a + step * 0.24, 0.68), at(a, 0.8), at(a - step * 0.24, 0.68)], color: hue[3]})
    const [cx, cy] = at(a + step / 2, 0.9)
    panes.push({points: ring(cx, cy, r * 0.075, 12), color: i % 2 ? '#ffd050' : '#ee4a3c'})
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * PI * 2
    panes.push({points: [at(a, 0.16), at(a, quiet), at(a + PI / 6, quiet), at(a + PI / 6, 0.16)], color: i % 2 ? '#0c1f66' : '#102a80'})
  }
  panes.push({points: ring(x, y, r * 0.16, 12), color: '#17389c'})
  return {edge: ring(x, y, r, 48), panes, beam: BLUE[1]}
}

/** A small round window of eight petals. */
const roundel = (x: number, y: number, r: number, hues: string[], heart: string): Glass => {
  const panes: Pane[] = [{points: ring(x, y, r, 28), color: hues[2]}]
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * PI * 2
    panes.push({points: ring(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.25, 10), color: hues[i % 2 ? 1 : 3]})
  }
  panes.push({points: ring(x, y, r * 0.34, 8, PI / 8), color: heart})
  return {edge: ring(x, y, r, 28), panes, beam: hues[1]}
}

/** Paints windows with their lead. `to` says where a point on the wall comes out on the canvas. */
const paintGlass = (c: Pen, glass: Glass, to: (p: P) => P, lead: number) => {
  const trace = (points: P[]) => {
    c.beginPath()
    for (const p of points) c.lineTo(...to(p))
    c.closePath()
  }
  c.save()
  trace(glass.edge)
  c.clip()
  c.strokeStyle = '#05030a'
  c.lineWidth = lead
  c.lineJoin = 'round'
  for (const {points, color} of glass.panes) {
    trace(points)
    c.fillStyle = color
    c.fill()
    c.stroke()
  }
  c.restore()
}

/** The outline round a cloud of points, for the shadow of a box. */
const hull = (points: THREE.Vector2[]): THREE.Vector2[] => {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y)
  const half = (list: THREE.Vector2[]) => {
    const out: THREE.Vector2[] = []
    for (const p of list) {
      while (out.length > 1 && out[out.length - 1].clone().sub(out[out.length - 2]).cross(p.clone().sub(out[out.length - 1])) <= 0) out.pop()
      out.push(p)
    }
    return out.slice(0, -1)
  }
  return [...half(sorted), ...half(sorted.reverse())]
}

const picture = (w: number, h: number, paint: (c: Pen) => void) => {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  paint(canvas.getContext('2d')!)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 16
  return map
}

/** The lit pane itself, flat in the x-y plane where its edge says. */
const glassMesh = (k: Kit, glass: Glass, power: number, place: Opt & {at: Vec}) => {
  const xs = glass.edge.map(p => p[0])
  const ys = glass.edge.map(p => p[1])
  const [left, low] = [Math.min(...xs), Math.min(...ys)]
  const [w, h] = [Math.max(...xs) - left, Math.max(...ys) - low]
  const scale = Math.min(300, 1400 / Math.max(w, h))
  const map = picture(Math.round(w * scale), Math.round(h * scale), c => paintGlass(c, glass, ([x, y]) => [(x - left) * scale, (h - y + low) * scale], 0.034 * scale))
  const geometry = new THREE.ShapeGeometry(flat(glass.edge))
  const {position, uv} = geometry.attributes
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (position.getX(i) - left) / w, (position.getY(i) - low) / h)
  const material = new THREE.MeshBasicMaterial({map, color: new THREE.Color(power, power, power), fog: false})
  k.add(geometry, material, ...place.at, {...place, outline: false, cast: false})
}

// --- Stone, wood and candles ---------------------------------------------------

/** Coursed stone. One tile of the picture is 2.4 m wide and 1.6 m high. */
const masonry = () => {
  const map = picture(768, 512, c => {
    c.fillStyle = STONE
    c.fillRect(0, 0, 768, 512)
    for (let row = 0; row < 4; row++) {
      for (let i = 0; i < 4; i++) {
        const x = i * 192 + (row % 2 ? 96 : 0)
        c.fillStyle = ['#6d6890', '#655f87', '#75709a', '#69638c', '#5f5980'][(row * 3 + i * 2) % 5]
        for (const wrap of [0, -768]) c.fillRect(x + wrap + 3, row * 128 + 3, 186, 122)
      }
    }
    c.fillStyle = '#2b2743'
    for (let row = 0; row < 4; row++) {
      c.fillRect(0, row * 128 - 3, 768, 6)
      for (let i = 0; i < 4; i++) c.fillRect(i * 192 + (row % 2 ? 96 : 0) - 3, row * 128, 6, 128)
    }
  })
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.repeat.set(1 / 2.4, 1 / 1.6)
  return map
}

/** The pavement: pale octagons with dark diamonds at the corners, 0.9 m to a tile. */
const pavement = () => {
  const map = picture(512, 512, c => {
    const tile = (points: P[], color: string) => {
      c.beginPath()
      for (const p of points) c.lineTo(...p)
      c.closePath()
      c.fillStyle = color
      c.fill()
      c.stroke()
    }
    c.fillStyle = '#686480'
    c.fillRect(0, 0, 512, 512)
    c.strokeStyle = '#14101f'
    c.lineWidth = 5
    for (const [x, y, color] of [[0, 0, '#69648a'], [256, 0, '#59547a'], [0, 256, '#59547a'], [256, 256, '#69648a']] as const) {
      tile([[x, y], [x + 256, y], [x + 256, y + 256], [x, y + 256]], color)
      tile([[x + 128, y + 66], [x + 190, y + 128], [x + 128, y + 190], [x + 66, y + 128]], color === '#69648a' ? '#4b466b' : '#726b94')
    }
    for (const x of [0, 256, 512]) for (const y of [0, 256, 512]) tile([[x, y - 46], [x + 46, y], [x, y + 46], [x - 46, y]], '#28244a')
  })
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  return map
}

/** A floor candlestick: foot, knops, drip tray, and a thick candle with runs of wax. Returns the wick's place. */
const candlestick = (k: Kit, x: number, z: number, h: number, wax = 0.3): Vec => {
  const small = {cast: false, line: 0.5}
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * PI * 2 + 0.5
    k.limb([x, 0.16, z], [x + Math.cos(a) * 0.19, 0.035, z + Math.sin(a) * 0.19], 0.022, GOLD, {line: 0.6})
    k.ball(0.036, GOLD, x + Math.cos(a) * 0.2, 0.045, z + Math.sin(a) * 0.2, small)
  }
  k.cyl(0.02, 0.028, h - 0.14, GOLD, x, 0.14 + (h - 0.14) / 2, z, {seg: 12, line: 0.7})
  for (const [at, r] of [[0.22, 0.052], [0.55, 0.045], [0.9, 0.04]]) k.ball(r, GOLD, x, h * at, z, small).scale.y = 0.62
  k.cyl(0.105, 0.045, 0.055, GOLD, x, h, z, {seg: 18, line: 0.7})
  const cream = '#efe3c4'
  k.cyl(0.046, 0.05, wax, cream, x, h + 0.02 + wax / 2, z, {seg: 14, line: 0.6})
  for (const [a, drop] of [[0.9, 0.13], [2.1, 0.08], [3.9, 0.11], [5.4, 0.06]]) {
    k.limb([x + Math.cos(a) * 0.045, h + wax, z + Math.sin(a) * 0.045], [x + Math.cos(a) * 0.05, h + wax - drop, z + Math.sin(a) * 0.05], 0.011, cream, {outline: false, cast: false})
  }
  return [x, h + wax + 0.03, z]
}

export const stainedGlassNave: SceneDef = {
  ...base,
  name: 'Stained Glass Nave',
  mood: 'A dark hall cut by shafts of coloured light. Solemn and ceremonial.',
  sky: ['#0a0812', '#140f20', '#1c1628'],
  fog: ['#120e22', 0.028],
  hemi: ['#6a68b0', '#2c2140', 0.7],
  // A lamp hung in the nave above and behind the player: it lights the table and the dealer's face and
  // is spent before it reaches the far wall, so the glass owns the dark. Its light falls in flat zones:
  // the bright one ends just past the table and the dealer, the dim one just short of the wall.
  key: {color: '#ffe6bc', power: 24.5, pos: [1.2, 4.4, 2], spot: true, step: true, reach: 9.5},
  bloom: [0.32, 0.45, 1],
  floor: 0.13,
  // Heavy and black, like the lead between the panes.
  outline: ['#06040c', 0.014],
  table: {
    shape: 'half', felt: '#33276a', rim: '#94743a', leg: '#857fa8', trim: GOLD, line: '#f0d080', tray: OAK, shoe: '#3a2448',
    chips: ['#c4202e', '#2456c8', '#1c8c4c', '#e09a20', '#7434b8'], chipMark: '#f4e6c0',
    // Gold tracery round the curve of the felt, with a drop of coloured glass in every arch.
    paint: c => {
      const [cy, count] = [-900, 21]
      const hues = ['#c4202e', '#e09a20', '#1c9c54', '#2c66dc', '#8a40cc']
      c.lineJoin = c.lineCap = 'round'
      for (let i = 0; i < count; i++) {
        c.save()
        c.translate(0, cy)
        c.rotate(((i + 0.5) / count - 0.5) * 2.7)
        c.translate(0, 1300)
        c.strokeStyle = '#c99b3c'
        c.lineWidth = 5
        c.beginPath()
        c.moveTo(-86, 0)
        c.quadraticCurveTo(-82, -66, 0, -104)
        c.quadraticCurveTo(82, -66, 86, 0)
        c.stroke()
        c.fillStyle = hues[i % 5]
        c.beginPath()
        c.moveTo(0, -74)
        c.quadraticCurveTo(34, -42, 0, -14)
        c.quadraticCurveTo(-34, -42, 0, -74)
        c.fill()
        c.lineWidth = 3
        c.stroke()
        c.restore()
      }
    },
  },
  dealer: {
    head: 'human', hat: 'hood', outfit: 'robe', expression: 'calm', facialHair: 'moustache',
    mouth: '#8a5040', hem: GOLD,
    skin: '#d9a884', cloth: '#ece2ca', accent: '#6a2a9c', hair: '#a19cab', eye: '#3a2a6a', shirt: '#f6eeda', metal: GOLD,
  },
  cardBack: '#4a2488',
  // The rose window, as it stands behind the dealer.
  cardArt: c => {
    for (let i = 0; i < 12; i++) {
      c.save()
      c.rotate((i / 12) * PI * 2)
      c.beginPath()
      c.moveTo(0, -62)
      c.quadraticCurveTo(40, -112, 0, -150)
      c.quadraticCurveTo(-40, -112, 0, -62)
      c.lineWidth = 9
      c.stroke()
      c.restore()
    }
    for (const r of [166, 52]) {
      c.beginPath()
      c.arc(0, 0, r, 0, PI * 2)
      c.stroke()
    }
    c.beginPath()
    c.arc(0, 0, 24, 0, PI * 2)
    c.fill()
  },
  build: k => {
    // A narrower cone than usual, or the edge of the lamp's light would show on the aisle walls.
    if (k.keyLight instanceof THREE.SpotLight) k.keyLight.angle = 0.76
    // --- The windows, and the light that comes through them ---
    // Seen from the seat the wheel stands exactly behind the dealer's head, like a halo.
    const rose = roseGlass(0, 2.26, 1.65, 0.56)
    const inner = (x: number) => lancet(x, 1, 0.95, 4.55, 1.05)
    const outer = (x: number) => lancet(x, 1, 0.95, 2.75, 0.95)
    const far: Glass[] = [
      rose,
      lancetGlass(k, inner(-2.38), AMBER, '#a01428', ['#e2352c', '#1440c8'], 'sun'),
      lancetGlass(k, inner(2.38), GREEN, '#0e2a88', ['#ffd050', '#1440c8'], 'leaf'),
      lancetGlass(k, outer(-3.64), RUBY, '#4a0c3c', ['#ffc040', '#6c2cc8'], 'flame'),
      lancetGlass(k, outer(3.64), VIOLET, '#1a1468', ['#38a4ec', '#ee4a8c'], 'wind'),
      roundel(-3.55, 4.75, 0.42, VIOLET, '#ffd050'),
      roundel(3.55, 4.75, 0.42, RUBY, '#ffd050'),
      roundel(-0.88, 5.6, 0.55, RUBY, '#ffe27a'),
      roundel(0.88, 5.6, 0.55, BLUE, '#ffe27a'),
    ]

    // The sun outside throws the same windows across the hall. Its picture is painted by looking at the
    // wall from where it stands, so every patch of colour lies at the end of its own beam.
    const sun = new THREE.SpotLight('#ffffff', 4, 0, 0.35, 0.04, 0)
    sun.position.set(0, 14, -19)
    sun.target.position.set(0, 0, -2.9)
    k.root.add(sun, sun.target)
    // It has no shadow map. The picture is black where the dealer and the cards are, and the choir stalls are
    // blacked out of it below, which leaves both them and the floor behind them in shadow.
    const eye = new THREE.PerspectiveCamera((sun.angle * 360) / PI, 1, 1, 40)
    eye.position.copy(sun.position)
    eye.lookAt(sun.target.position)
    eye.updateMatrixWorld()
    const SIZE = 2048
    sun.map = picture(SIZE, SIZE, c => {
      c.fillStyle = '#000000'
      c.fillRect(0, 0, SIZE, SIZE)
      const to = ([x, y]: P): P => {
        const p = new THREE.Vector3(x, y, END).project(eye)
        return [((p.x + 1) / 2) * SIZE, ((1 - p.y) / 2) * SIZE]
      }
      for (const glass of far) paintGlass(c, glass, to, 4)
      const block = (xs: P, top: number, zs: P) => {
        const corners = xs.flatMap(x => [0, top].flatMap(y => zs.map(z => new THREE.Vector3(x, y, z).project(eye))))
        const at = corners.map(p => new THREE.Vector2(((p.x + 1) / 2) * SIZE, ((1 - p.y) / 2) * SIZE))
        c.beginPath()
        for (const p of hull(at)) c.lineTo(p.x, p.y)
        c.fill()
      }
      c.fillStyle = '#000000'
      for (const s of [-1, 1]) {
        block([s * 2.66, s * 3.12], 0.95, [-6.17, -2.6])
        block([s * 3.1, s * 3.86], 1.42, [-6.17, -2.6])
        for (const z of [-6.09, -2.71]) block([s * 3.56, s * 3.74], 1.6, [z - 0.09, z + 0.09])
      }
    })

    // The beams: each window's outline drawn out along the light, fading as it goes.
    const air = new THREE.MeshBasicMaterial({vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false})
    const beam = ({edge, beam: hue}: Glass, strength: number, floor: number) => {
      const positions: number[] = []
      const colors: number[] = []
      const index: number[] = []
      const color = new THREE.Color(hue).multiplyScalar(strength)
      const rows = 6
      for (let row = 0; row <= rows; row++) {
        for (const [x, y] of edge) {
          const from = new THREE.Vector3(x, y, END + 0.02)
          const along = from.clone().sub(sun.position)
          from.addScaledVector(along, ((row / rows) * (y - floor)) / -along.y)
          positions.push(from.x, from.y, from.z)
          const fade = (1 - row / rows) ** 1.3
          colors.push(color.r * fade, color.g * fade, color.b * fade)
        }
      }
      const n = edge.length
      for (let row = 0; row < rows; row++) {
        for (let i = 0; i < n; i++) {
          const [a, b] = [row * n + i, row * n + ((i + 1) % n)]
          index.push(a, b, a + n, b, b + n, a + n)
        }
      }
      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
      geometry.setIndex(index)
      geometry.computeVertexNormals()
      k.add(geometry, air, 0, 0, 0, {outline: false, cast: false})
    }

    const wall = k.mat('#ffffff', {map: masonry()})
    const still = {cast: false}
    const plain = {cast: false, outline: false}
    const wicks: Vec[] = []

    k.batch(() => {
      far.forEach((glass, i) => beam(glass, i === 0 ? 0.07 : 0.13, i > 6 ? 0.8 : 0))

      // --- The end wall ---
      const depth = 0.3
      k.add(slab([[-AISLE, 0], [AISLE, 0], [AISLE, 9], [-AISLE, 9]], 0.02, far.map(glass => glass.edge)), wall, 0, 0, END, plain)
      far.forEach((glass, i) => glassMesh(k, glass, i === 0 ? 1.2 : 1.3, {at: [0, 0, END - depth + 0.05]}))
      const frame = (hole: P[], rim: P[], z = END - depth) => k.add(slab(rim, depth + 0.1, [hole]), PALE, 0, 0, z, still)
      for (const s of [-1, 1]) {
        frame(inner(s * 2.38), lancet(s * 2.38, 1.22, 0.84, 4.55, 1.2))
        frame(outer(s * 3.64), lancet(s * 3.64, 1.22, 0.84, 2.75, 1.1))
        frame(ring(s * 3.55, 4.75, 0.42, 28), ring(s * 3.55, 4.75, 0.53, 28))
        frame(ring(s * 0.88, 5.6, 0.55, 28), ring(s * 0.88, 5.6, 0.67, 28))
      }
      frame(ring(0, 2.26, 1.65, 48), ring(0, 2.26, 1.82, 48))
      // Stone tracery in the wheel.
      const spoke = {cast: false, line: 0.6}
      k.add(new THREE.TorusGeometry(0.93, 0.045, 8, 48), PALE, 0, 2.26, END - 0.1, spoke)
      for (let i = 0; i < 16; i++) {
        const a = ((i + 0.5) / 16) * PI * 2 + PI / 2
        k.limb([Math.cos(a) * 0.95, 2.26 + Math.sin(a) * 0.95, END - 0.1], [Math.cos(a) * 1.36, 2.26 + Math.sin(a) * 1.36, END - 0.1], 0.028, PALE, spoke)
      }
      // A blind arcade under the windows, a ledge over it, and two steps up to it.
      for (let i = 0; i < 13; i++) {
        const x = (i - 6) * 0.62
        k.add(archBand(0.23, 0.45, 0.3, 0.05, 0.08, 5), PALE, x, 0, END, {...still, line: 0.6})
        k.cyl(0.035, 0.035, 0.5, PALE, x - 0.31, 0.25, END + 0.05, {...still, seg: 8, line: 0.6})
      }
      k.rbox(8.3, 0.09, 0.2, PALE, 0, 0.8, END + 0.08, still)
      k.box(8.2, 0.14, 1.5, STONE, 0, 0.07, END + 0.75)
      k.box(8.2, 0.14, 0.9, STONE, 0, 0.21, END + 0.45)

      // --- Floor, side walls and roof ---
      const paving = new THREE.PlaneGeometry(AISLE * 2, 14)
      const {uv} = paving.attributes
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * AISLE * 2) / 1.75, (uv.getY(i) * 14) / 1.75)
      k.add(paving, k.mat('#ffffff', {map: pavement()}), 0, 0, END + 7, {rx: -PI / 2, ...plain})
      const side = lancet(0, 1.7, 1.25, 3.3, 1.5)
      for (const s of [-1, 1]) {
        const turned = {ry: -s * PI / 2}
        const spots = s < 0 ? [-5.6, -1.25, 3.1] : [-1.25, 3.1]
        // Along a wall, x on its drawing is a distance from z = 0, running left to right for the viewer.
        const along = (z: number) => (s < 0 ? -z : z)
        const holes = spots.map(z => side.map(([x, y]): P => [x + along(z), y]))
        const [a, b] = [along(END), along(6.3)].sort((m, n) => m - n)
        k.add(slab([[a, 0], [b, 0], [b, 6], [a, 6]], 0.02, holes), wall, s * AISLE, 0, 0, {...turned, ...plain})
        spots.forEach((z, i) => {
          const [hues, back, trim, sign] = s < 0
            ? ([[BLUE, '#0a1c5c', ['#e8fbff', '#0f9080'], 'wave'], [GREEN, '#0e2a88', ['#ffd050', '#c4142e'], 'leaf'], [AMBER, '#a01428', ['#e2352c', '#1440c8'], 'sun']] as const)[i]
            : ([[RUBY, '#4a0c3c', ['#ffc040', '#2468e8'], 'flame'], [VIOLET, '#1a1468', ['#38a4ec', '#ffd050'], 'wind']] as const)[i]
          const x = s * (AISLE + 0.25)
          glassMesh(k, lancetGlass(k, side, [...hues], back, [...trim], sign), 0.95, {at: [x, 0, z], ...turned})
          k.add(slab(lancet(0, 1.98, 1.1, 3.3, 1.7), 0.4, [side]), PALE, s * (AISLE + 0.28), 0, z, {...turned, ...still})
          k.rbox(0.22, 0.1, 2.3, PALE, s * (AISLE - 0.08), 1.05, z, still)
        })
        // Dado, ledge and flat timbered ceiling of the aisle.
        k.rbox(0.12, 0.09, 13.5, PALE, s * (AISLE - 0.06), 0.85, -1, still)
        k.box(0.1, 0.22, 13.5, DARK, s * (AISLE - 0.05), 0.11, -1, still)
        k.box(AISLE - NAVE, 0.1, 13.8, '#4a3458', s * ((AISLE + NAVE) / 2), 5.35, -1, plain)
        for (let i = 0; i < 9; i++) k.rbox(AISLE - NAVE, 0.18, 0.16, OAK, s * ((AISLE + NAVE) / 2), 5.2, END + 0.8 + i * 1.5, still)

        // The arcade: pointed arches from pier to pier, carrying the wall under the vault.
        const under: P[] = []
        const feet = [END, ...PIERS, 6.3]
        for (let i = 0; i < feet.length - 1; i++) {
          const [from, to] = [feet[i] + (i ? 0.3 : 0), Math.min(feet[i + 1] - 0.3, 6.3)]
          const half = (to - from) / 2
          under.push(...arch(half, 3.35, Math.max(1.35, half * 1.02), 8).reverse().map(([x, y]): P => [x + from + half, y]))
        }
        k.add(slab([...under, [6.3, 5.7], [END, 5.7]], 0.44), wall, s * NAVE + 0.22, 0, 0, {ry: -PI / 2, ...still})
        k.rbox(0.16, 0.1, 13.6, PALE, s * (NAVE - 0.24), 5.25, -0.8, still)

        for (const z of PIERS) {
          // A clustered pier: a core and eight shafts, on a stepped foot, under a leafy capital.
          const x = s * NAVE
          k.cyl(0.55, 0.6, 0.16, PALE, x, 0.09, z, {seg: 8, ry: PI / 8})
          k.cyl(0.46, 0.5, 0.16, PALE, x, 0.25, z, {seg: 8, ry: PI / 8, cast: false})
          k.cyl(0.27, 0.27, 2.7, STONE, x, 1.65, z, {seg: 16})
          for (let i = 0; i < 8; i++) {
            const a = ((i + 0.5) / 8) * PI * 2
            const [dx, dz] = [Math.cos(a) * 0.3, Math.sin(a) * 0.3]
            k.cyl(0.075, 0.075, 2.6, i % 2 ? STONE : PALE, x + dx, 1.63, z + dz, {seg: 10, line: 0.7})
            k.ball(0.105, PALE, x + dx, 0.37, z + dz, {...still, line: 0.6}).scale.y = 0.5
            const leaf = k.ball(0.1, GOLD, x + dx * 1.18, 3.07, z + dz * 1.18, {...still, line: 0.6})
            leaf.scale.set(0.8, 1.3, 0.8)
          }
          k.cyl(0.5, 0.33, 0.24, PALE, x, 3.12, z, {seg: 16, cast: false})
          k.cyl(0.36, 0.36, 0.06, PALE, x, 2.92, z, {seg: 20, cast: false, line: 0.7})
          k.rbox(1, 0.12, 1, PALE, x, 3.3, z, still)
          // A slim shaft runs on up to the vault.
          k.cyl(0.08, 0.08, 2, PALE, x - s * 0.27, 4.3, z, {...still, seg: 10})
          k.cone(0.16, 0.3, GOLD, x - s * 0.3, 5.2, z, {...still, seg: 8, rx: PI, line: 0.7})
        }
      }
      // The vault, night blue, with stone ribs.
      const [spring, rise] = [5.3, 2.7]
      k.add(archBand(NAVE, spring, rise, 0.2, 14, 14), '#3b46b0', 0, 0, END, plain)
      // Gilded stars on the vault, one to a cell, each lying flat against the curve.
      const sky = arch(NAVE - 0.03, spring, rise - 0.03, 9)
      for (let i = 0; i < sky.length - 1; i++) {
        const [[ax, ay], [bx, by]] = [sky[i], sky[i + 1]]
        for (let n = 0; n < 11; n++) {
          const star = new THREE.CircleGeometry(n % 2 ? 0.05 : 0.075, 5)
          k.add(star.rotateX(PI / 2).rotateZ(Math.atan2(by - ay, bx - ax) + PI), k.glow('#f4c860', 0.8), (ax + bx) / 2, (ay + by) / 2, -7.3 + n * 0.62 + (i % 2) * 0.31, plain)
        }
      }
      for (const z of [END, ...PIERS]) k.add(archBand(NAVE - 0.18, spring, rise - 0.18, 0.2, 0.26, 14), PALE, 0, 0, z - (z === END ? 0 : 0.13), still)
      const high = arch(NAVE - 0.1, spring, rise - 0.12, 10)
      const bays = [-7.6, ...PIERS]
      for (let i = 0; i < bays.length - 1; i++) {
        for (const way of [-1, 1]) {
          const path = high.map(([x, y], n) => new THREE.Vector3(x * way, y, bays[i] + ((bays[i + 1] - bays[i]) * n) / (high.length - 1)))
          k.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path), 40, 0.07, 8), PALE, 0, 0, 0, {...still, line: 0.8})
        }
        k.ball(0.2, GOLD, 0, spring + rise - 0.2, (bays[i] + bays[i + 1]) / 2, still).scale.y = 0.6
      }

      // --- Choir stalls on both sides ---
      for (const s of [-1, 1]) {
        const [from, to] = [-6.05, -2.75]
        const [long, z] = [to - from, (from + to) / 2]
        k.rbox(0.09, 1.25, long, OAK, s * 3.72, 0.64, z)
        k.rbox(0.2, 0.08, long + 0.1, '#7a4a30', s * 3.7, 1.28, z)
        k.rbox(0.5, 0.08, long, '#7a4a30', s * 3.45, 0.5, z)
        k.rbox(0.07, 0.78, long, OAK, s * 2.86, 0.4, z)
        k.rbox(0.34, 0.06, long + 0.08, '#7a4a30', s * 2.9, 0.83, z, {rz: s * 0.16})
        for (let i = 0; i < 6; i++) {
          const pz = from + ((i + 0.5) / 6) * long
          k.add(archBand(0.18, 0.4, 0.22, 0.035, 0.05, 5), '#8a5838', s * 2.83, 0.02, pz, {ry: -s * PI / 2, ...still, line: 0.5})
          k.rbox(0.05, 0.34, 0.04, '#8a5838', s * 2.81, 0.25, pz - long / 12, {...still, line: 0.5})
          // Books left open on the desk.
          if (i % 2) for (const half of [-1, 1]) k.box(0.2, 0.02, 0.13, '#eadfc2', s * 2.9, 0.875, pz + half * 0.066, {rz: s * 0.16, rx: half * -0.12, line: 0.5, cast: false})
        }
        for (const end of [from - 0.04, to + 0.04]) {
          // Shaped ends, each topped with a carved bud.
          k.add(slab([[-0.52, 0], [0.42, 0], [0.42, 0.74], [0.2, 0.8], [0.02, 0.62], [-0.2, 0.7], [-0.3, 1.28], [-0.52, 1.36]], 0.09), OAK, s * 3.24, 0.014, end - 0.045, {ry: s > 0 ? PI : 0}).position.z += s > 0 ? 0.09 : 0
          k.add(archBand(0.12, 0.55, 0.24, 0.035, 0.06, 5), '#8a5838', s * 3.58, 0.12, end - 0.045 + 0.05, {...still, line: 0.5})
          k.add(archBand(0.15, 0.28, 0.2, 0.035, 0.06, 5), '#8a5838', s * 3.08, 0.12, end - 0.045 + 0.05, {...still, line: 0.5})
          k.ball(0.045, GOLD, s * 3.58, 0.66, end + 0.045, {...still, line: 0.5}).scale.z = 0.5
          k.ball(0.085, GOLD, s * 3.65, 1.46, end, {line: 0.7}).scale.set(0.8, 1.25, 0.8)
          k.ball(0.06, GOLD, s * 2.92, 0.84, end, {line: 0.6, cast: false})
        }
      }

      // --- Right aisle: the organ ---
      const organ = new THREE.Group()
      organ.position.set(AISLE - 0.45, 0, -5.45)
      organ.rotation.y = -PI / 2 + 0.25
      k.root.add(organ)
      const on = {parent: organ}
      k.rbox(2.6, 1.5, 0.7, OAK, 0, 0.76, 0, on)
      k.rbox(2.8, 0.12, 0.84, '#7a4a30', 0, 1.55, 0, on)
      k.rbox(1.3, 0.07, 0.34, '#efe3c4', 0, 0.88, 0.45, {...on, line: 0.7})
      for (let i = 0; i < 9; i++) k.box(0.05, 0.03, 0.17, '#1a1424', -0.52 + i * 0.13, 0.925, 0.39, {...on, ...plain})
      k.rbox(1.44, 0.06, 0.4, OAK, 0, 0.8, 0.46, {...on, ...still})
      for (const x of [-0.95, 0, 0.95]) k.add(archBand(0.26, 1.18, 0.2, 0.04, 0.05, 5), GOLD, x, 0, 0.33, {...on, ...still, line: 0.5})
      for (let i = 0; i < 13; i++) {
        const n = Math.abs(i - 6)
        const h = 2.5 - n * 0.2 + (n === 6 ? 0.5 : 0)
        const x = (i - 6) * 0.195
        k.cyl(0.08, 0.08, h, i % 2 ? '#b9b4cc' : '#cfae62', x, 1.75 + h / 2, 0.14 - n * 0.02, {...on, seg: 14, line: 0.7})
        k.cone(0.08, 0.16, '#b98f3e', x, 1.68, 0.14 - n * 0.02, {...on, seg: 12, rx: PI, line: 0.5, cast: false})
        k.box(0.08, 0.05, 0.02, '#120d1c', x, 1.92, 0.215 - n * 0.02, {...on, ...plain})
      }
      k.add(archBand(1.3, 3.1, 1.75, 0.13, 0.4, 8), OAK, 0, 0, -0.15, on)
      for (const x of [-1.37, 1.37]) {
        k.rbox(0.15, 1.6, 0.42, OAK, x, 2.36, 0.05, on)
        k.ball(0.11, GOLD, x, 1.72, 0.27, {...on, ...still, line: 0.6})
      }

      // --- Left aisle: votive candles in coloured glasses, on three steps ---
      const rack = new THREE.Group()
      rack.position.set(-AISLE + 0.75, 0, -1.35)
      rack.rotation.y = PI / 2
      k.root.add(rack)
      const of = {parent: rack}
      for (let row = 0; row < 3; row++) {
        const [y, z] = [0.62 + row * 0.2, 0.32 - row * 0.24]
        k.rbox(1.9, 0.045, 0.2, '#4a4358', 0, y, z, {...of, line: 0.6})
        for (const x of [-0.86, 0.86]) k.rbox(0.045, y, 0.045, '#4a4358', x, y / 2, z, {...of, line: 0.6})
        for (let i = 0; i < 8; i++) {
          const x = (i - 3.5) * 0.22
          const hue = ['#e2352c', '#f4b424', '#2468e8', '#129a4c', '#9a48e0'][(i * 2 + row) % 5]
          const lit = (i * 3 + row) % 4 !== 0
          k.cyl(0.052, 0.042, 0.11, lit ? k.glow(hue, 1.3) : hue, x, y + 0.08, z, {...of, cast: false, outline: false, seg: 12})
          k.add(new THREE.TorusGeometry(0.052, 0.008, 6, 14), GOLD, x, y + 0.135, z, {...of, ...plain, rx: PI / 2})
          if (lit) k.cone(0.016, 0.06, k.glow('#ffd890', 2.6), x, y + 0.16, z, {...of, ...plain, seg: 6})
        }
      }

      // --- Right aisle, nearer: a stone font ---
      k.cyl(0.62, 0.68, 0.14, PALE, 5.75, 0.08, -1.3, {seg: 8})
      k.cyl(0.22, 0.32, 0.6, STONE, 5.75, 0.45, -1.3, {seg: 8})
      k.cyl(0.58, 0.3, 0.32, PALE, 5.75, 0.9, -1.3, {seg: 8})
      k.cyl(0.6, 0.6, 0.07, GOLD, 5.75, 1.08, -1.3, {seg: 8, line: 0.7, cast: false})
      k.cyl(0.5, 0.5, 0.012, '#2c66b8', 5.75, 1.125, -1.3, {seg: 8, ...plain})

      // Beyond it: a banner of the sun on the wall, over a bench with a candle beside it.
      const nook = new THREE.Group()
      nook.position.set(AISLE - 0.03, 0, 0.18)
      nook.rotation.y = -PI / 2
      k.root.add(nook)
      const by = {parent: nook}
      const cloth = (points: P[], c: Col, z: number, depth: number, o: Opt = {}) => k.add(slab(points, depth), c, 0, 0, z, {...by, ...plain, ...o})
      cloth([[-0.38, 1.2], [0, 0.96], [0.38, 1.2], [0.38, 2.86], [-0.38, 2.86]], GOLD, 0.05, 0.02, {outline: true, line: 0.7})
      cloth([[-0.33, 1.23], [0, 1.03], [0.33, 1.23], [0.33, 2.82], [-0.33, 2.82]], '#7a2440', 0.071, 0.004)
      cloth(ring(0, 1.98, 0.28, 28), GOLD, 0.076, 0.004)
      cloth(ring(0, 1.98, 0.25, 28), '#2a2a72', 0.081, 0.004)
      emblems.sun(0, 1.98, 0.21).forEach(({points, color}, i) => cloth(points, color, 0.086 + (i === 8 ? 0.004 : 0), 0.004))
      for (const y of [1.52, 2.44]) cloth([[-0.33, y - 0.015], [0.33, y - 0.015], [0.33, y + 0.015], [-0.33, y + 0.015]], GOLD, 0.076, 0.004)
      k.limb([-0.46, 2.9, 0.08], [0.46, 2.9, 0.08], 0.022, GOLD, {...by, ...still, line: 0.6})
      for (const x of [-0.48, 0.48]) k.ball(0.045, GOLD, x, 2.9, 0.08, {...by, ...still, line: 0.6})
      k.ball(0.04, GOLD, 0, 0.93, 0.06, {...by, ...still, line: 0.6})
      k.rbox(1.3, 0.08, 0.42, '#7a4a30', 0.1, 0.5, 0.3, {...by, line: 0.8})
      for (const x of [-0.42, 0.62]) k.add(slab([[-0.16, 0.014], [0.16, 0.014], [0.11, 0.24], [0.16, 0.46], [-0.16, 0.46], [-0.11, 0.24]], 0.07), OAK, x - 0.035, 0, 0.3, {...by, ry: PI / 2, line: 0.8})

      // --- Lamps hung in the arches ---
      for (const s of [-1, 1]) {
        const [x, y, z] = [s * NAVE, 2.62, -3.55]
        k.cyl(0.012, 0.012, 2.1, '#4a3a2c', x, y + 1.25, z, {...plain, seg: 6})
        k.cyl(0.15, 0.09, 0.2, k.glow('#ffb454', 1.5), x, y, z, {...plain, seg: 6})
        k.cyl(0.17, 0.17, 0.035, GOLD, x, y + 0.11, z, {...still, seg: 6, line: 0.5})
        k.cone(0.17, 0.16, GOLD, x, y + 0.21, z, {...still, seg: 6, line: 0.5})
        k.cone(0.09, 0.12, GOLD, x, y - 0.17, z, {...still, seg: 6, rx: PI, line: 0.5})
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * PI * 2
          k.limb([x + Math.sin(a) * 0.15, y + 0.1, z + Math.cos(a) * 0.15], [x + Math.sin(a) * 0.09, y - 0.11, z + Math.cos(a) * 0.09], 0.009, GOLD, plain)
        }
      }

      // --- Candles ---
      for (const s of [-1, 1]) {
        wicks.push(candlestick(k, s * 1.98, -1.95, 1.0, 0.34))
        wicks.push(candlestick(k, s * 2.35, -3.1, 1.05, 0.26))
        wicks.push(candlestick(k, s * 2.05, -6.3, 1.2, 0.3))
      }
      wicks.push(candlestick(k, AISLE - 0.5, -0.66, 1.05, 0.3))
    })

    // Flames stay out of the batch, because they never keep still.
    const flames = wicks.map(([x, y, z], i) => {
      const flame = k.add(new THREE.SphereGeometry(0.03, 10, 8).scale(1, 2.1, 1), k.glow('#ffc060', 3), x, y + 0.035, z, plain)
      return {flame, lamp: i % 3 === 0 ? k.point('#ffb050', 2.5, x, y + 0.1, z, 1.5, {step: true}) : null}
    })
    k.tick(time => {
      flames.forEach(({flame, lamp}, i) => {
        const beat = Math.sin(time * 9 + i * 2.1) * 0.5 + Math.sin(time * 14.3 + i * 4.7) * 0.5
        flame.scale.set(1 - beat * 0.08, 1 + beat * 0.16, 1)
        flame.rotation.z = Math.sin(time * 3.1 + i) * 0.1
        if (lamp) lamp.intensity = 2.5 + beat * 0.2
      })
    })
    // Colour from the glass catches the dealer's sleeves and hood from behind, warm on one side, cool on the other.
    k.point('#ff5a30', 5, -1.5, 2.3, -3.1, 5)
    k.point('#4a6cff', 6, 1.5, 2.3, -3.1, 5)
    // The organ and the aisles would drown in the dark without a little of their own windows' light.
    k.point('#b07aff', 5, 5.3, 2.6, -3.4, 6)
    k.point('#4a8cff', 5, -5.3, 2.6, -3.4, 6)

    k.point('#6a78ff', 9, 0, 4.6, -4.2, 7)

    dressTable(k)
    dressDealer(k)

    k.particles(170, '#ffe8c0', 0.022, [0, 2.6, -4], [9, 5, 7], [0.01, -0.02, 0.012], {sway: 0.05, add: true, opacity: 0.7})
  },
}

/** Makes an altar of the table: blind arches with lit glass round its front, and stone steps under it. */
const dressTable = (k: Kit) => {
  const parent = k.table!
  const o = {parent, cast: false}
  const hues = [RUBY[1], AMBER[1], GREEN[0], BLUE[1], VIOLET[1]]
  k.batch(() => {
    k.cyl(0.74, 0.76, 0.06, PALE, 0, 0.04, -0.35, {parent, seg: 8, ry: PI / 8})
    k.cyl(0.61, 0.63, 0.07, '#6f6994', 0, 0.1, -0.35, {parent, seg: 8, ry: PI / 8})
    // A stone frieze hangs over the plain front, deep enough for whole windows below the rail.
    const edge = edgeOf(k.def.table.shape)
    const [face, foot] = [-0.006, 0.555]
    k.add(sweep(edge, [[-0.06, foot], [face, foot], [face, 0.765]], {hard: true}), '#6f6994', 0, 0, 0, {parent, line: 0.6})
    // An underside, or the lamp would shine through between the frieze and the table.
    k.add(sheet(edge, -0.03, foot, true), '#6f6994', 0, 0, 0, {parent, outline: false})
    k.add(sweep(edge, [[-0.05, foot - 0.022], [0.01, foot - 0.022], [0.01, foot + 0.004], [-0.05, foot + 0.004]], {closed: true, hard: true}), GOLD, 0, 0, 0, {...o, line: 0.6})
    // Its front is a curve of 1.45 m round (0, -0.9). Each window is a flat stack: a dark line, a gold frame,
    // another dark line, and the glass. The lines are drawn as plates, so they are the same weight all round.
    const ink = k.glow(k.ink.color.getStyle(), 1)
    // One dark line where the rail meets the frieze. The rail's own outline is mostly buried there.
    k.add(sweep(edge, [[face + 0.002, 0.7465], [face + 0.002, 0.78]]), ink, 0, 0, 0, {...o, outline: false})
    const pointed = (grow: number) => lancet(0, 0.092 + grow * 2, 0.6 - grow, 0.648, 0.062 + grow * 1.3)
    const COUNT = 29
    for (let i = 0; i < COUNT; i++) {
      const a = PI * (0.5 + (i - (COUNT - 1) / 2) / COUNT)
      const [nx, nz] = [Math.cos(a), Math.sin(a)]
      const hue = hues[(i * 2) % 5]
      const plate = (points: P[], c: Col | THREE.Material, out: number) =>
        k.add(new THREE.ShapeGeometry(flat(points)), c, nx * (1.45 + face + out), 0, nz * (1.45 + face + out) - 0.9, {...o, ry: PI / 2 - a, outline: false})
      plate(pointed(0.018), ink, 0.002)
      plate(pointed(0.013), GOLD, 0.0035)
      plate(pointed(0.004), ink, 0.005)
      plate(pointed(0), k.mat(hue, {emissive: hue, power: 0.35}), 0.0065)
    }
    // A votive light by the shoe.
    k.cyl(0.036, 0.03, 0.07, k.glow('#e2242c', 1.25), 0.7, 0.838, 0.0, {...o, outline: false, seg: 16})
    k.foot(0.05, 0.7, 0.8, 0, {parent, line: 0.4})
    k.cyl(0.046, 0.05, 0.012, GOLD, 0.7, 0.809, 0, {...o, line: 0.4})
    k.add(new THREE.TorusGeometry(0.037, 0.005, 8, 20), GOLD, 0.7, 0.874, 0, {...o, rx: PI / 2, line: 0.3})
    k.cone(0.011, 0.042, k.glow('#ffd890', 2.6), 0.7, 0.89, 0, {...o, outline: false, seg: 8})
  }, parent)
}

/** A point on the front of the beard: `u` runs across it from -1 to 1, `v` down it from 0 to 1. */
const beardAt = (u: number, v: number): Vec => {
  const out = Math.abs(u)
  // Five locks, each bulging a little and ending in a point of its own.
  const lock = Math.abs((((u + 1) * 2.5) % 1) * 2 - 1)
  const top = -0.132 + out ** 2 * 0.122
  const tip = -0.247 + out ** 2 * 0.085 + lock ** 1.5 * 0.018 * (1 - out ** 6)
  const y = top + (tip - top) * v
  const x = u * (0.148 - 0.052 * v ** 2)
  return [x, y, faceOf()(x, Math.max(y, -0.13)) * (1 - 0.1 * v) + 0.014 + 0.012 * Math.sin(v * PI * 0.7) + 0.012 * Math.sqrt(1 - lock * lock) * Math.min(1, v * 3)]
}

/** The beard as one closed shape, so that its outline runs round the whole of it and nowhere else. */
const beard = () => {
  const [across, down] = [50, 12]
  const positions: number[] = []
  const index: number[] = []
  for (const back of [0, 1]) {
    for (let j = 0; j <= down; j++) {
      for (let i = 0; i <= across; i++) {
        const [x, y, z] = beardAt((i / across) * 2 - 1, j / down)
        positions.push(x, y, z - back * 0.03)
      }
    }
  }
  const row = across + 1
  const half = row * (down + 1)
  const quad = (a: number, b: number, c: number, d: number) => index.push(a, b, c, a, c, d)
  for (let j = 0; j < down; j++) {
    for (let i = 0; i < across; i++) {
      const a = j * row + i
      quad(a, a + row, a + row + 1, a + 1)
      quad(half + a, half + a + 1, half + a + row + 1, half + a + row)
    }
    const [left, right] = [j * row, j * row + across]
    quad(left, half + left, half + left + row, left + row)
    quad(right, right + row, half + right + row, half + right)
  }
  for (let i = 0; i < across; i++) {
    const low = down * row + i
    quad(i, i + 1, half + i + 1, half + i)
    quad(low, half + low, half + low + 1, low + 1)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return geometry
}

/** Vestments over the robe: a stole, a jewelled clasp, gold round the sleeves, a beard, and a ruby on the hood. */
const dressDealer = (k: Kit) => {
  const {body, head, arms} = k.dealer!
  const chest: Ring[] = [[0.4, 0.2, 0.135], [0.75, 0.188, 0.126], [0.95, 0.212, 0.148], [1.15, 0.24, 0.156, 0.006], [1.22, 0.268, 0.17], [1.33, 0.25, 0.165], [1.42, 0.165, 0.14]]
  const front = frontOf(chest, 2.4)
  k.batch(() => {
    const o = {parent: body, cast: false, line: 0.4}
    const lay = (hems: Hem[], c: Col, lift: number, line = 0.4, over = front) => k.add(drape(over, hems, lift, 0.008), c, 0, 0, 0, {...o, line})
    // The stole lies over the hem of the cape and hangs from there, coming back to the body further down.
    const hanging = (x: number, y: number) =>
      Math.max(front(x, y), 0.178 * (1 - (Math.abs(x) / 0.438) ** 2.5) ** 0.4 - Math.max(0, 1.215 - y, y - 1.3) * 0.35)
    for (const s of [-1, 1]) {
      const band = (hems: Hem[]): Hem[] => (s > 0 ? hems : hems.map(([y, l, r]) => [y, -r, -l]))
      lay(band([[0.8, 0.075, 0.15], [1.1, 0.075, 0.145], [1.3, 0.07, 0.14], [1.4, 0.05, 0.11]]), '#6a2a9c', 0.026, 0.55, hanging)
      for (const [y, c] of [[0.93, '#e09a20'], [1.05, '#c4202e'], [1.17, '#1c9c54'], [1.29, '#2c66dc']] as const) {
        // A diamond of coloured glass in a gold setting.
        lay(band([[y - 0.04, 0.108, 0.112], [y, 0.082, 0.138], [y + 0.04, 0.108, 0.112]]), GOLD, 0.031, 0.25, hanging)
        lay(band([[y - 0.024, 0.109, 0.111], [y, 0.094, 0.126], [y + 0.024, 0.109, 0.111]]), c, 0.034, 0, hanging)
      }
      lay(band([[0.8, 0.073, 0.152], [0.825, 0.073, 0.152]]), GOLD, 0.031, 0.3, hanging)
    }
    // A brocade panel between the bands, with small gold lozenges.
    // Its top sinks a little and stops right under the hem of the cape.
    const tucked = (x: number, y: number) => front(x, y) - 0.003 * Math.min(1, Math.max(0, (y - 1.2) / 0.04))
    k.add(drape(tucked, [[0.95, -0.074, 0.074], [1.243, -0.074, 0.074]], 0.031, 0.005), '#d9c491', 0, 0, 0, o)
    for (let i = 0; i < 6; i++) lay([[0.968 + i * 0.042, -0.002, 0.002], [0.984 + i * 0.042, -0.014, 0.014], [1 + i * 0.042, -0.002, 0.002]], i % 2 ? '#6a2a9c' : '#a8702a', 0.035, 0)
    // The clasp, a little rose window.
    const [y, z] = [1.352, front(0, 1.352) + 0.03]
    k.cyl(0.048, 0.048, 0.016, GOLD, 0, y, z, {...o, rx: PI / 2, seg: 24})
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * PI * 2
      k.ball(0.0125, [RUBY[1], AMBER[3], BLUE[1]][i % 3], Math.cos(a) * 0.031, y + Math.sin(a) * 0.031, z + 0.008, {...o, line: 0.2})
    }
    k.ball(0.015, '#f6eeda', 0, y, z + 0.01, {...o, line: 0.2})
    // The gold hem of the cape, a little deeper than the one it covers, with a drawn line along its top.
    // Both droop at the sides as the cape does.
    const hem = (rings: Ring[]) => {
      const geometry = loft(rings, {power: 2.5, seg: 40, open: true})
      const {position} = geometry.attributes
      for (let i = 0; i < position.count; i++) {
        const y = position.getY(i)
        position.setY(i, y - 0.055 * Math.min(1, Math.abs(position.getX(i)) / 0.37) ** 2 * Math.min(1, (1.42 - y) / 0.16))
      }
      geometry.computeVertexNormals()
      return geometry
    }
    k.add(hem([[1.244, 0.438, 0.191], [1.28, 0.418, 0.188]]), GOLD, 0, 0, 0, {...o, line: 0.5})
    k.add(hem([[1.279, 0.42, 0.19], [1.286, 0.416, 0.1885]]), k.glow(k.ink.color.getStyle(), 1), 0, 0, 0, {...o, outline: false})
  }, body)
  k.batch(() => {
    // A gold edge round the opening of each sleeve.
    for (const s of [-1, 1]) {
      const edge = k.add(new THREE.TorusGeometry(0.085, 0.0065, 8, 32), GOLD, s * 0.442, 0.9, 0.713, {parent: arms, cast: false, line: 0.4, rx: 0.2})
      edge.receiveShadow = false
    }
  }, arms)
  k.batch(() => {
    const o = {parent: head, cast: false, line: 0.4}
    // One long beard in five locks: a single body with one outline, and a drawn strand between the locks.
    const hair = '#a19cab'
    k.add(beard(), hair, 0, 0, 0, {...o, line: 0.6})
    for (const u of [-0.6, -0.2, 0.2, 0.6]) {
      const strand = [0.3, 0.6, 0.86].map(v => beardAt(u, v)).map(([x, y, z]): Vec => [x, y, z + 0.0015])
      k.add(tube(strand, [0.0012, 0.0032, 0.0024], 6, 6), contrast(hair, 0.55), 0, 0, 0, {...o, outline: false})
    }
    // One ruby at the brow of the hood.
    k.ball(0.024, GOLD, 0, 0.215, 0.125, o)
    k.ball(0.016, RUBY[1], 0, 0.217, 0.142, {...o, line: 0.25})
  }, head)
}
