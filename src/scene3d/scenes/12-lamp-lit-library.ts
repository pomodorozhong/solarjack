import * as THREE from 'three'
import type {Col, Kit, Opt, SceneDef, Vec} from '../kit.ts'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {chestOf} from '../dealer.ts'
import {drape, loft, tube} from '../shapes.ts'
import {PI, base} from './props.ts'

// Walnut, brass and lamplight on one side; moonlight on the other. Everything is one of these.
const WOOD = '#6e3f26'
const DARK = '#472618'
const TRIM = '#8a5632'
const BRASS = '#d6a044'
const GLASS = '#1f7a4c'
const PAGE = '#ecdfbd'
const BOOKS: Col[] = ['#a03c36', '#35588f', '#3b7a52', '#c48c3c', '#6d416e', '#7c4d32', '#d8c49a', '#2f7480']

/** A box with its edges just taken off. There are hundreds here, so it is far lighter than the kit's rounded one. */
const block = (k: Kit, w: number, h: number, d: number, c: Col | THREE.Material, x: number, y: number, z: number, o?: Opt) =>
  k.add(new RoundedBoxGeometry(w, h, d, 1, Math.min(w, h, d) * 0.2), c, x, y, z, o)

/** A knob, stud or bead: a ball with only as many sides as show at its size. */
const bead = (k: Kit, r: number, c: Col, x: number, y: number, z: number, o?: Opt) =>
  k.add(new THREE.SphereGeometry(r, 10, 7), c, x, y, z, o)

type Paint = (c: CanvasRenderingContext2D) => void

/** A picture painted in metres: 0,0 is its top left corner. */
const picture = (w: number, h: number, scale: number, paint: Paint): THREE.CanvasTexture => {
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(w * scale)
  canvas.height = Math.round(h * scale)
  const c = canvas.getContext('2d')!
  c.scale(scale, scale)
  paint(c)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 16
  return map
}

/** A group standing on a spot, for furniture that is built facing +z and then turned. */
const place = (k: Kit, x: number, y: number, z: number, ry = 0): THREE.Group => {
  const g = new THREE.Group()
  g.position.set(x, y, z)
  g.rotation.y = ry
  k.root.add(g)
  return g
}

/** One book standing on a shelf, its spine to the room, with gilt bands or a paper label. */
const spine = (k: Kit, g: THREE.Group, x: number, y: number, z: number, w: number, h: number, c: Col, look: number, rz = 0) => {
  const o = {parent: g, cast: false, rz}
  k.box(w, h, 0.2, c, x, y + h / 2, z, {...o, line: 0.55})
  const flat = {...o, outline: false}
  const at = (up: number): [number, number, number] => [x - Math.sin(rz) * (up - h / 2), y + h / 2 + Math.cos(rz) * (up - h / 2), z + 0.1]
  if (look === 0) for (const up of [0.16, 0.24, 0.8]) k.box(w * 0.96, 0.011, 0.008, BRASS, ...at(up * h), flat)
  else if (look === 1) k.box(w * 0.72, h * 0.24, 0.008, PAGE, ...at(h * 0.7), flat)
  else if (look === 2) for (const up of [0.12, 0.88]) k.box(w * 0.96, 0.018, 0.008, DARK, ...at(up * h), flat)
}

/** Fills one shelf with sets of matching volumes, a few strays leaning over, piles, and gaps. */
const fillRow = (k: Kit, g: THREE.Group, width: number, y: number, room: number) => {
  const end = width / 2 - 0.05
  let at = -end
  while (at < end - 0.09) {
    const c = BOOKS[Math.floor(k.rand() * BOOKS.length)]
    const pick = k.rand()
    if (pick < 0.09 && at < end - 0.34) {
      // A pile lying flat.
      let top = y
      for (let i = 0; i < 3; i++) {
        const h = 0.04 + k.rand() * 0.025
        k.box(0.27 - i * 0.02, h, 0.2, BOOKS[(BOOKS.indexOf(c) + i * 3) % BOOKS.length], at + 0.15, top + h / 2, 0.03, {parent: g, cast: false, line: 0.55})
        top += h + 0.004
      }
      at += 0.32
      continue
    }
    const w = 0.042 + k.rand() * 0.045
    const h = room * (0.66 + k.rand() * 0.24)
    const look = Math.floor(k.rand() * 4)
    const count = 2 + Math.floor(k.rand() * 5)
    for (let i = 0; i < count && at + w < end; i++) {
      spine(k, g, at + w / 2, y, 0.03, w, h, c, look)
      at += w + 0.004
    }
    if (pick > 0.8 && at + 0.16 < end) {
      // The last one has slipped against its neighbours.
      spine(k, g, at + 0.075, y, 0.03, 0.05, h * 0.92, BOOKS[(BOOKS.indexOf(c) + 2) % BOOKS.length], 3, 0.24)
      at += 0.19
    }
  }
}

/** A bay of shelves with a back, uprights and a moulding. `floors` are the heights of its boards. */
const bookcase = (k: Kit, g: THREE.Group, width: number, floors: number[], top: number) => {
  const o = {parent: g, cast: false}
  const low = floors[0]
  k.box(width, top - low, 0.03, DARK, 0, (top + low) / 2, -0.16, {...o, outline: false})
  for (const s of [-1, 1]) k.box(0.07, top - low, 0.36, WOOD, s * (width / 2 + 0.01), (top + low) / 2, 0, {...o, line: 0.8})
  floors.forEach((y, i) => {
    k.box(width, 0.045, 0.34, WOOD, 0, y, 0, {...o, line: 0.8})
    fillRow(k, g, width - 0.05, y + 0.024, (floors[i + 1] ?? top) - y - 0.05)
  })
}

/** Cupboards under a bay: two panelled doors to the metre, each with a brass knob. */
const cupboards = (k: Kit, g: THREE.Group, width: number, h: number) => {
  const o = {parent: g, cast: false}
  k.box(width, h, 0.4, WOOD, 0, h / 2 + 0.02, 0, o)
  k.box(width, 0.09, 0.44, DARK, 0, 0.06, 0, {...o, line: 0.7})
  const doors = Math.round(width / 0.6)
  for (let i = 0; i < doors; i++) {
    const x = ((i + 0.5) / doors - 0.5) * width
    block(k, width / doors - 0.07, h - 0.17, 0.03, TRIM, x, h / 2 + 0.07, 0.2, {...o, line: 0.6})
    block(k, width / doors - 0.2, h - 0.29, 0.03, WOOD, x, h / 2 + 0.07, 0.212, {...o, line: 0.45})
    bead(k, 0.018, BRASS, x + (i % 2 ? -1 : 1) * (width / doors / 2 - 0.07), h / 2 + 0.1, 0.235, {...o, line: 0.4})
  }
}

/** A glass shade like half an egg, open below, with the lit lining that shows from the seat. */
const shade = (k: Kit, r: number, h: number, x: number, y: number, z: number, glass: THREE.Material, lining: THREE.Material) => {
  const curve = (grow: number) => [[0.22, 1], [0.42, 0.93], [0.68, 0.7], [0.87, 0.4], [1, 0]].map(([a, b]) => new THREE.Vector2(a * r * grow, b * h * grow))
  k.add(new THREE.LatheGeometry(curve(1).reverse(), 32), glass, x, y, z, {cast: false})
  k.add(new THREE.LatheGeometry(curve(0.95).reverse(), 32), lining, x, y, z, {outline: false, cast: false})
  k.add(new THREE.TorusGeometry(r, 0.011, 8, 36), BRASS, x, y, z, {rx: PI / 2, cast: false, line: 0.5})
}

/** An open book: two swelling blocks of pages in a leather cover, with lines of print and a ribbon. */
const openBook = (k: Kit, g: THREE.Group, cover: Col) => {
  const o = {parent: g, cast: false}
  block(k, 0.38, 0.012, 0.27, cover, 0, 0.007, 0, {parent: g, line: 0.6})
  for (const s of [-1, 1]) {
    const page = k.add(drape(x => 0.012 + 0.022 * Math.sin(Math.min(1, Math.abs(x) / 0.175) * PI * 0.85), [[-0.12, 0.002, 0.176], [0.12, 0.002, 0.176]].map(([y, a, b]) => s > 0 ? [y, a, b] : [y, -b, -a]) as [number, number, number][], 0.002, 0.012), PAGE, 0, 0.004, 0, {...o, rx: -PI / 2, line: 0.4})
    page.castShadow = false
    for (let i = 0; i < 7; i++) k.box(i === 6 ? 0.07 : 0.115, 0.001, 0.005, '#7d6a55', s * (i === 6 ? 0.07 : 0.09), 0.0435, -0.085 + i * 0.026, {...o, outline: false})
  }
  k.box(0.012, 0.003, 0.3, '#a03c36', 0.012, 0.024, 0.02, {...o, outline: false})
}

/** Books lying in a pile, each a little askew: cover, page block, and a spine to the player. */
const pile = (k: Kit, g: THREE.Group, books: [w: number, h: number, d: number, c: Col, turn: number][]) => {
  let y = 0
  for (const [w, h, d, c, ry] of books) {
    const b = new THREE.Group()
    b.position.y = y
    b.rotation.y = ry
    g.add(b)
    const o = {parent: b}
    k.box(w - 0.02, h - 0.012, d - 0.014, PAGE, 0, h / 2, -0.008, {...o, outline: false})
    for (const at of [0.005, h - 0.005]) k.box(w, 0.01, d, c, 0, at, 0, {...o, line: 0.45})
    k.box(w, h, 0.014, c, 0, h / 2, d / 2 - 0.002, {...o, line: 0.45})
    for (const s of [-1, 1]) k.box(0.012, h * 0.98, 0.004, BRASS, s * w * 0.34, h / 2, d / 2 + 0.006, {...o, outline: false, cast: false})
    y += h + 0.003
  }
  return y
}

// The night outside: a moon in rings of flat blue, roofs, a bare branch, all behind leaded glass.
const night: Paint = c => {
  c.fillStyle = '#111d40'
  c.fillRect(0, 0, 4, 4)
  const [mx, my] = [3.12, 2.02]
  for (const [r, fill] of [[2.5, '#152750'], [1.6, '#1c3465'], [0.95, '#26457f'], [0.5, '#365d9c'], [0.27, '#f1ecd2']] as const) {
    c.fillStyle = fill
    c.beginPath()
    c.arc(mx, my, r, 0, PI * 2)
    c.fill()
  }
  c.fillStyle = '#d5d3c0'
  for (const [x, y, r] of [[-0.08, -0.06, 0.06], [0.09, 0.05, 0.08], [-0.05, 0.12, 0.035]]) {
    c.beginPath()
    c.arc(mx + x, my + y, r, 0, PI * 2)
    c.fill()
  }
  c.fillStyle = '#c9d8f4'
  for (let i = 0; i < 60; i++) {
    const [x, y] = [(i * 0.6180339 * 4) % 4, (i * 0.7548776 * 2.6) % 2.6]
    if (Math.hypot(x - mx, y - my) > 0.6) c.fillRect(x, y, i % 5 ? 0.014 : 0.026, i % 5 ? 0.014 : 0.026)
  }
  // Two rows of roofs, the nearer one darker.
  for (const [fill, line, step] of [['#1a2b57', 2.95, 0.37], ['#0c1430', 3.2, 0.53]] as const) {
    c.fillStyle = fill
    for (let i = 0; i < 12; i++) {
      const x = i * step - 0.1
      const y = line - ((i * 7) % 5) * 0.06
      c.fillRect(x, y, step + 0.01, 2)
      c.beginPath()
      c.moveTo(x - 0.03, y)
      c.lineTo(x + step / 2, y - 0.16 - ((i * 3) % 4) * 0.05)
      c.lineTo(x + step + 0.03, y)
      c.fill()
      if (i % 2) c.fillRect(x + step * 0.7, y - 0.22, 0.06, 0.3)
    }
  }
  c.fillStyle = '#f0b050'
  for (const [x, y] of [[0.46, 3.3], [0.98, 3.36], [3.0, 3.26]]) c.fillRect(x, y, 0.06, 0.09)
  // The branch.
  c.strokeStyle = '#0a1028'
  c.lineCap = 'round'
  const branch = (x: number, y: number, a: number, length: number, w: number) => {
    const [tx, ty] = [x + Math.cos(a) * length, y + Math.sin(a) * length]
    c.lineWidth = w
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(tx, ty)
    c.stroke()
    if (w < 0.012) return
    branch(tx, ty, a - 0.35, length * 0.78, w * 0.66)
    branch(tx, ty, a + 0.5, length * 0.62, w * 0.55)
  }
  branch(-0.05, 2.6, -0.9, 0.62, 0.07)
  // Lead between the diamond panes.
  c.strokeStyle = 'rgba(8,13,34,0.5)'
  c.lineWidth = 0.011
  c.beginPath()
  for (let i = -20; i < 24; i++) {
    c.moveTo(i * 0.22, 0)
    c.lineTo(i * 0.22 + 2.4, 4)
    c.moveTo(i * 0.22, 0)
    c.lineTo(i * 0.22 - 2.4, 4)
  }
  c.stroke()
}

/** Basket-weave parquet: squares of four planks, turned by turns. */
const parquet: Paint = c => {
  const tones = ['#7a4a2c', '#6c4026', '#84532f', '#744528']
  c.fillStyle = '#331a10'
  c.fillRect(0, 0, 11, 8)
  for (let i = 0; i < 22; i++) for (let j = 0; j < 16; j++) for (let n = 0; n < 4; n++) {
    c.fillStyle = tones[(i * 5 + j * 3 + n * 7 + i * j) % 4]
    const [x, y, at] = [i * 0.5, j * 0.5, n * 0.125]
    if ((i + j) % 2) c.fillRect(x + 0.006, y + at + 0.006, 0.488, 0.113)
    else c.fillRect(x + at + 0.006, y + 0.006, 0.113, 0.488)
  }
}

const RUG = [4.5, 3.5] as const
const rug: Paint = c => {
  const [w, h] = RUG
  const inset = (at: number, fill: string) => {
    c.fillStyle = fill
    c.fillRect(at, at, w - at * 2, h - at * 2)
  }
  inset(0, '#c8a060')
  inset(0.05, '#24315a')
  inset(0.4, '#c8a060')
  inset(0.44, '#7c2a30')
  const diamond = (x: number, y: number, r: number, fill: string) => {
    c.fillStyle = fill
    c.beginPath()
    for (const [a, b] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) c.lineTo(x + a * r, y + b * r)
    c.fill()
  }
  const motif = (x: number, y: number) => {
    diamond(x, y, 0.115, '#c8a060')
    diamond(x, y, 0.075, '#7c2a30')
    diamond(x, y, 0.035, '#ecdfbd')
  }
  for (let i = 0; i < 15; i++) for (const y of [0.225, h - 0.225]) motif(0.225 + (i / 14) * (w - 0.45), y)
  for (let i = 1; i < 11; i++) for (const x of [0.225, w - 0.225]) motif(x, 0.225 + (i / 11) * (h - 0.45))
  for (let i = 0; i < 9; i++) for (let j = 0; j < 6; j++) diamond(0.75 + i * 0.375 + (j % 2) * 0.19, 0.75 + j * 0.4, 0.05, j % 2 ? '#24315a' : '#c8a060')
}

const world: Paint = c => {
  c.fillStyle = '#2f7f92'
  c.fillRect(0, 0, 4, 2)
  c.strokeStyle = '#5fa5ac'
  c.lineWidth = 0.012
  c.beginPath()
  for (let i = 1; i < 12; i++) (c.moveTo(i / 3, 0), c.lineTo(i / 3, 2))
  for (let i = 1; i < 6; i++) (c.moveTo(0, i / 3), c.lineTo(4, i / 3))
  c.stroke()
  // Old-map continents, twice round so that one always faces the room.
  c.fillStyle = '#dcb768'
  c.strokeStyle = '#5a3a22'
  c.lineWidth = 0.02
  const lands = [
    [[0.3, 0.45], [0.55, 0.35], [0.85, 0.42], [0.8, 0.62], [0.66, 0.72], [0.6, 0.9], [0.45, 0.8], [0.4, 0.62]],
    [[0.62, 1], [0.8, 0.98], [0.95, 1.12], [0.85, 1.3], [0.76, 1.6], [0.68, 1.4], [0.6, 1.15]],
    [[1.15, 0.8], [1.35, 0.72], [1.6, 0.8], [1.62, 1], [1.5, 1.2], [1.42, 1.42], [1.32, 1.2], [1.28, 1.02], [1.12, 0.95]],
    [[1.2, 0.6], [1.3, 0.4], [1.75, 0.3], [2.05, 0.42], [1.98, 0.7], [1.75, 0.85], [1.6, 0.7]],
  ]
  for (const shift of [0, 2]) for (const land of lands) {
    c.beginPath()
    for (const [x, y] of land) c.lineTo(x + shift, y)
    c.closePath()
    c.fill()
    c.stroke()
  }
}

/** The glass of the banker's lamp, unrolled: its lower front edge on the left, its near end at the top. */
const bankersGlass: Paint = c => {
  for (const [at, fill] of [[0, '#125235'], [0.14, '#1f7a4c'], [0.44, '#38a066'], [0.7, '#1f7a4c']] as const) {
    c.fillStyle = fill
    c.fillRect(at, 0, 1 - at, 1)
  }
  // One gleam along the shoulder, broken near its end.
  c.strokeStyle = '#d8f6d4'
  c.lineCap = 'round'
  c.lineWidth = 0.028
  c.beginPath()
  for (const [a, b] of [[0.1, 0.72], [0.8, 0.85]]) (c.moveTo(0.36, a), c.lineTo(0.36, b))
  c.stroke()
}

/** The desk's leather: a gilt-tooled border, corner sprays, and the pools the lamps throw. */
const leather: Paint = c => {
  c.fillStyle = '#2c6a4c'
  c.beginPath()
  c.ellipse(0, -330, 960, 640, 0, 0, PI * 2)
  c.fill()
  c.fillStyle = '#4b8a58'
  c.beginPath()
  c.ellipse(985, -190, 215, 190, 0, 0, PI * 2)
  c.fill()
  c.strokeStyle = c.fillStyle = '#c99a48'
  const [x0, y0, x1, y1] = [-1130, -960, 1130, 345]
  for (const [inset, width] of [[0, 9], [26, 3], [70, 3]]) {
    c.lineWidth = width
    c.strokeRect(x0 + inset, y0 + inset, x1 - x0 - inset * 2, y1 - y0 - inset * 2)
  }
  // Beads between the border lines.
  for (let x = x0 + 80; x < x1 - 60; x += 44) for (const y of [y0 + 48, y1 - 48]) (c.beginPath(), c.arc(x, y, 6.5, 0, PI * 2), c.fill())
  for (let y = y0 + 90; y < y1 - 60; y += 44) for (const x of [x0 + 48, x1 - 48]) (c.beginPath(), c.arc(x, y, 6.5, 0, PI * 2), c.fill())
  for (const [x, y, a] of [[x0 + 84, y0 + 84, 0], [x1 - 84, y0 + 84, PI / 2], [x1 - 84, y1 - 84, PI], [x0 + 84, y1 - 84, -PI / 2]]) {
    c.save()
    c.translate(x, y)
    c.rotate(a + PI / 4)
    for (const [turn, length] of [[0, 150], [-0.5, 110], [0.5, 110]]) {
      c.save()
      c.rotate(turn)
      c.beginPath()
      c.moveTo(0, 0)
      c.quadraticCurveTo(length * 0.5, -26, length, 0)
      c.quadraticCurveTo(length * 0.5, 26, 0, 0)
      c.fill()
      c.restore()
    }
    c.restore()
  }
}

const buildShell = (k: Kit) => {
  k.add(new THREE.PlaneGeometry(11, 8), k.mat('#ffffff', {map: picture(11, 8, 180, parquet)}), 0, 0, -1.5, {rx: -PI / 2, outline: false, cast: false})
  k.add(new THREE.PlaneGeometry(...RUG), k.mat('#ffffff', {map: picture(...RUG, 300, rug)}), 0, 0.024, -0.45, {rx: -PI / 2, outline: false, cast: false})
  k.box(RUG[0] + 0.02, 0.02, RUG[1] + 0.02, '#24315a', 0, 0.012, -0.45, {cast: false, line: 0.6})
  const fringe = {outline: false, cast: false}
  for (const s of [-1, 1]) for (let i = 0; i < 44; i++) k.box(0.09, 0.008, 0.03, PAGE, s * (RUG[0] / 2 + 0.05), 0.008, -2.16 + i * 0.08, fringe)

  // The ceiling: dark coffers.
  k.box(11, 0.1, 8, DARK, 0, 5, -1.5, {cast: false, outline: false})
  for (let i = 0; i < 6; i++) k.box(11, 0.2, 0.16, WOOD, 0, 4.86, -4.4 + i * 1.2, {cast: false})
  for (let i = 0; i < 9; i++) k.box(0.16, 0.16, 8, WOOD, -4.8 + i * 1.2, 4.88, -1.5, {cast: false})

  // The end wall, with its arched window cut through it.
  const wall = new THREE.Shape([[-2, 0], [2, 0], [2, 4.95], [-2, 4.95]].map(([x, y]) => new THREE.Vector2(x, y)))
  const hole = new THREE.Path()
  hole.moveTo(-1.7, 0.95)
  hole.lineTo(1.7, 0.95)
  hole.lineTo(1.7, 2.75)
  hole.absarc(0, 2.75, 1.7, 0, PI, false)
  wall.holes.push(hole)
  k.add(new THREE.ExtrudeGeometry(wall, {depth: 0.3, bevelEnabled: false, curveSegments: 28}), '#54424a', 0, 0, -4.95, {cast: false})
  const pane = new THREE.MeshBasicMaterial({map: picture(4, 4, 320, night), fog: false})
  k.add(new THREE.PlaneGeometry(4, 4), pane, 0, 2.6, -4.94, {outline: false, cast: false})
  const lead = {cast: false, line: 0.5}
  for (const x of [-0.85, 0, 0.85]) k.box(0.06, x ? 3.25 : 3.5, 0.07, DARK, x, x ? 2.56 : 2.7, -4.8, lead)
  for (const y of [1.75, 2.75]) k.box(3.4, 0.055, 0.06, DARK, 0, y, -4.8, lead)
  k.add(new THREE.TorusGeometry(0.85, 0.03, 8, 32, PI), DARK, 0, 2.75, -4.8, lead)
  for (const a of [PI / 4, PI * 0.75]) k.box(0.9, 0.05, 0.05, DARK, Math.cos(a) * 1.27, 2.75 + Math.sin(a) * 1.27, -4.8, {...lead, rz: a})
  k.add(new THREE.TorusGeometry(1.74, 0.07, 8, 40, PI), TRIM, 0, 2.75, -4.64, {cast: false})
  for (const s of [-1, 1]) k.box(0.13, 1.85, 0.1, TRIM, s * 1.74, 1.85, -4.64, {cast: false})
  block(k, 3.8, 0.08, 0.42, TRIM, 0, 0.95, -4.56, {cast: false})
  // Panelling below the sill.
  k.box(3.7, 0.86, 0.1, WOOD, 0, 0.46, -4.6, {cast: false})
  for (let i = 0; i < 5; i++) block(k, 0.6, 0.6, 0.04, TRIM, (i - 2) * 0.72, 0.5, -4.55, {cast: false, line: 0.6})
  // The pediment over it.
  block(k, 4.1, 0.12, 0.3, TRIM, 0, 4.62, -4.55, {cast: false})
}

const buildShelves = (k: Kit) => {
  const low = [0.62, 1.02, 1.42, 1.82]
  const high = [2.5, 2.9, 3.3, 3.7, 4.1]
  // Bays: middle, turn and width. Two flank the window and two line each side wall.
  const bays: [number, number, number, number][] = [
    [-3.2, -4.62, 0, 2.4],
    [3.2, -4.62, 0, 2.4],
    ...[-1, 1].flatMap(s => [-2.92, 0.2].map((z): [number, number, number, number] => [s * 4.72, z, -s * PI / 2, 2.9])),
  ]
  const names = ['HISTORY', 'POETRY', 'BOTANY', 'VOYAGES', 'STARS & TIDES', 'NATURE']
  bays.forEach(([x, z, ry, width], i) => {
    const g = place(k, x, 0, z, ry)
    cupboards(k, g, width, 0.56)
    bookcase(k, g, width, low, 2.24)
    bookcase(k, g, width, high, 4.52)
    block(k, width + 0.14, 0.14, 0.46, TRIM, 0, 4.58, 0, {parent: g, cast: false})
    block(k, width + 0.1, 0.13, 0.05, TRIM, 0, 2.2, 0.2, {parent: g, cast: false, line: 0.7})
    // The name of the section, in gilt on a dark plate.
    const [w, h] = [0.86, 0.115]
    const plate = picture(w, h, 400, c => {
      c.fillStyle = '#2a1712'
      c.fillRect(0, 0, w, h)
      c.strokeStyle = c.fillStyle = '#e4b45c'
      c.lineWidth = 0.007
      c.strokeRect(0.01, 0.01, w - 0.02, h - 0.02)
      c.font = '700 0.078px Georgia, serif'
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillText(names[i], w / 2, h / 2 + 0.004)
    })
    k.add(new THREE.PlaneGeometry(w, h), k.mat('#ffffff', {map: plate}), 0, 2.2, 0.232, {parent: g, outline: false, cast: false})
  })
  // Pilasters between the bays, with a base and a capital.
  const o = {cast: false}
  for (const s of [-1, 1]) {
    for (const [x, z] of [[1.93, -4.55], [4.55, -4.5], [4.66, -1.36], [4.66, 1.74]]) {
      block(k, 0.22, 4.7, 0.3, WOOD, s * x, 2.35, z, o)
      for (const y of [0.12, 2.18]) block(k, 0.29, 0.16, 0.37, TRIM, s * x, y, z, {...o, line: 0.7})
    }
  }

  // The gallery: a walk along the upper shelves, broken by the window, with a brass-topped balustrade.
  const [inner, front] = [3.92, -3.92]
  for (const s of [-1, 1]) {
    k.box(3, 0.1, 0.95, WOOD, s * 3.4, 2.38, -4.4, o)
    k.box(1, 0.1, 6, WOOD, s * 4.42, 2.38, -0.92, o)
    block(k, inner - 1.86, 0.15, 0.06, TRIM, s * (inner + 1.86) / 2, 2.37, front, {...o, line: 0.8})
    block(k, 0.06, 0.15, 6, TRIM, s * inner, 2.37, front + 3, {...o, line: 0.8})
    const rail = (a: Vec, b: Vec) => {
      const [dx, dz] = [b[0] - a[0], b[2] - a[2]]
      const length = Math.hypot(dx, dz)
      const [mx, mz] = [(a[0] + b[0]) / 2, (a[2] + b[2]) / 2]
      const ry = Math.atan2(-dz, dx)
      block(k, length, 0.05, 0.075, BRASS, mx, 3.13, mz, {...o, ry, line: 0.7})
      k.box(length, 0.03, 0.05, WOOD, mx, 2.52, mz, {...o, ry, line: 0.6})
      const count = Math.round(length / 0.17)
      for (let i = 1; i < count; i++) {
        const [x, z] = [a[0] + (dx * i) / count, a[2] + (dz * i) / count]
        k.cyl(0.014, 0.014, 0.6, DARK, x, 2.82, z, {...o, seg: 6, line: 0.5})
        bead(k, 0.03, DARK, x, 2.76, z, {...o, line: 0.5}).scale.y = 1.7
      }
    }
    rail([s * 1.9, 0, front], [s * inner, 0, front])
    rail([s * inner, 0, front], [s * inner, 0, 2])
    rail([s * 1.9, 0, -4.4], [s * 1.9, 0, front])
    for (const x of [1.9, inner]) {
      block(k, 0.11, 0.8, 0.11, WOOD, s * x, 2.82, front, o)
      k.ball(0.065, BRASS, s * x, 3.28, front, {...o, line: 0.7})
    }
    // Brackets holding it up.
    for (const z of [-1.36, 1.74]) k.add(loft([[2.0, 0.03, 0.05], [2.32, 0.05, 0.3]], {power: 6, seg: 16}), TRIM, s * 4.3, 0, z, {...o, ry: PI / 2, line: 0.7})
  }
}

/** A brass arm on a pilaster with a small amber globe. */
const sconce = (k: Kit, x: number, z: number, dx: number, dz: number) => {
  const o = {cast: false, line: 0.5}
  k.cyl(0.06, 0.06, 0.02, BRASS, x, 1.62, z, {...o, rx: dz ? PI / 2 : 0, rz: dx ? PI / 2 : 0})
  k.add(tube([[x, 1.62, z], [x + dx * 0.12, 1.56, z + dz * 0.12], [x + dx * 0.2, 1.68, z + dz * 0.2]], [0.013, 0.013, 0.013], 8), BRASS, 0, 0, 0, o)
  k.cyl(0.05, 0.025, 0.035, BRASS, x + dx * 0.2, 1.7, z + dz * 0.2, o)
  k.ball(0.075, k.glow('#ffb45a', 1.7), x + dx * 0.2, 1.785, z + dz * 0.2, {outline: false, cast: false})
  k.add(new THREE.TorusGeometry(0.04, 0.008, 6, 18), BRASS, x + dx * 0.2, 1.855, z + dz * 0.2, {...o, rx: PI / 2})
}

const buildClock = (k: Kit, x: number, z: number) => {
  const g = place(k, x, 0, z, 0.22)
  const o = {parent: g}
  block(k, 0.52, 0.5, 0.36, WOOD, 0, 0.27, 0, o)
  block(k, 0.36, 0.32, 0.03, TRIM, 0, 0.29, 0.18, {...o, line: 0.6, cast: false})
  block(k, 0.56, 0.06, 0.4, TRIM, 0, 0.54, 0, {...o, line: 0.7})
  // The trunk, with a glazed door to show the pendulum.
  block(k, 0.38, 0.95, 0.26, WOOD, 0, 1.03, 0, o)
  block(k, 0.25, 0.78, 0.02, TRIM, 0, 1.03, 0.13, {...o, line: 0.6, cast: false})
  k.box(0.19, 0.7, 0.012, '#160d12', 0, 1.03, 0.142, {...o, outline: false, cast: false})
  block(k, 0.56, 0.06, 0.4, TRIM, 0, 1.52, 0, {...o, line: 0.7})
  block(k, 0.48, 0.5, 0.32, WOOD, 0, 1.78, 0, o)
  const arch = new THREE.Shape()
  arch.absarc(0, 0, 0.27, 0, PI, false)
  k.add(new THREE.ExtrudeGeometry(arch, {depth: 0.36, bevelEnabled: false, curveSegments: 20}), TRIM, 0, 2.03, -0.18, {...o, line: 0.7})
  k.cyl(0.05, 0.05, 0.02, BRASS, 0, 2.13, 0.185, {...o, rx: PI / 2, line: 0.4, cast: false})
  for (const s of [-1, 1]) k.cyl(0.022, 0.022, 0.44, BRASS, s * 0.225, 1.78, 0.165, {...o, seg: 10, line: 0.5, cast: false})
  const face = {...o, rx: PI / 2, cast: false}
  k.cyl(0.19, 0.19, 0.02, BRASS, 0, 1.79, 0.165, {...face, seg: 32, line: 0.5})
  k.cyl(0.168, 0.168, 0.02, k.mat('#f2e4bd', {emissive: '#ffcf80', power: 0.25}), 0, 1.79, 0.17, {...face, seg: 32, outline: false})
  const hand = {...o, outline: false, cast: false}
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * PI * 2
    k.box(0.01, i % 3 ? 0.02 : 0.036, 0.004, '#2a1712', Math.sin(a) * 0.14, 1.79 + Math.cos(a) * 0.14, 0.181, {...hand, rz: -a})
  }
  // Ten to midnight.
  for (const [a, length, w] of [[-0.09, 0.09, 0.016], [-PI / 3, 0.13, 0.011]]) {
    k.box(w, length, 0.005, '#2a1712', Math.sin(a) * length * 0.42, 1.79 + Math.cos(a) * length * 0.42, 0.184, {...hand, rz: -a})
  }
  const swing = new THREE.Group()
  swing.position.set(0, 1.36, 0.153)
  g.add(swing)
  k.batch(() => {
    k.box(0.01, 0.5, 0.004, BRASS, 0, -0.25, 0, {parent: swing, outline: false, cast: false})
    k.cyl(0.052, 0.052, 0.012, BRASS, 0, -0.5, 0.002, {parent: swing, rx: PI / 2, line: 0.3, cast: false})
  }, swing)
  k.tick(time => (swing.rotation.z = Math.sin(time * PI) * 0.075))
}

const buildGlobe = (k: Kit, x: number, z: number) => {
  const g = place(k, x, 0, z, 0.5)
  const o = {parent: g}
  // Three splayed legs, a turned post, a horizon ring on four arms.
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * PI * 2 + 0.5
    const at = (r: number, y: number): Vec => [Math.cos(a) * r, y, Math.sin(a) * r]
    k.add(tube([at(0.03, 0.3), at(0.17, 0.2), at(0.3, 0.045)], [0.035, 0.03, 0.026], 10), WOOD, 0, 0, 0, o)
    bead(k, 0.036, BRASS, ...at(0.31, 0.045), {...o, line: 0.6})
  }
  k.add(loft([[0.2, 0.05, 0.05], [0.3, 0.075, 0.075], [0.38, 0.035, 0.035], [0.5, 0.055, 0.055], [0.62, 0.03, 0.03]], {power: 2, seg: 18}), WOOD, 0, 0, 0, o)
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * PI * 2 + 0.6
    const at = (r: number, y: number): Vec => [Math.cos(a) * r, y, Math.sin(a) * r]
    k.add(tube([at(0.03, 0.6), at(0.27, 0.68), at(0.4, 0.98)], [0.02, 0.018, 0.018], 8), TRIM, 0, 0, 0, {...o, line: 0.7})
  }
  const ring = k.add(new THREE.TorusGeometry(0.415, 0.032, 8, 40), TRIM, 0, 1.0, 0, {...o, rx: PI / 2})
  ring.scale.z = 0.7
  const tilt = new THREE.Group()
  tilt.position.y = 1.02
  tilt.rotation.z = 0.41
  g.add(tilt)
  k.add(new THREE.SphereGeometry(0.335, 36, 24), k.mat('#ffffff', {map: picture(4, 2, 256, world)}), 0, 0, 0, {parent: tilt, ry: -1.2, line: 0.8})
  k.add(new THREE.TorusGeometry(0.365, 0.013, 8, 44), BRASS, 0, 0, 0, {parent: tilt, line: 0.6})
  for (const s of [-1, 1]) k.ball(0.024, BRASS, 0, s * 0.37, 0, {parent: tilt, line: 0.6})
}

/** The card catalogue: twenty little drawers, with a plaster scholar and some returns on top. */
const buildCatalogue = (k: Kit, x: number, z: number) => {
  const g = place(k, x, 0, z, PI / 2)
  const o = {parent: g}
  const small = {...o, cast: false, line: 0.5}
  block(k, 1.5, 0.86, 0.44, WOOD, 0, 0.6, 0, o)
  block(k, 1.6, 0.06, 0.52, TRIM, 0, 1.05, 0, o)
  for (const s of [-1, 1]) for (const d of [-0.16, 0.16]) k.cyl(0.035, 0.025, 0.17, TRIM, s * 0.68, 0.1, d, {...o, seg: 10})
  for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) {
    const [dx, y] = [(i - 2) * 0.285, 0.29 + j * 0.205]
    // One drawer was left open.
    const out = i === 3 && j === 2 ? 0.16 : 0
    block(k, 0.26, 0.18, 0.03 + out, TRIM, dx, y, 0.225 + out / 2, small)
    k.box(0.12, 0.05, 0.008, PAGE, dx, y + 0.035, 0.242 + out, {...small, line: 0.3})
    bead(k, 0.016, BRASS, dx, y - 0.035, 0.25 + out, {...small, line: 0.35})
    if (out) k.box(0.2, 0.03, out - 0.03, PAGE, dx, y + 0.095, 0.24 + out / 2, {...small, line: 0.3})
  }
  const books = place(k, 0, 0, 0)
  g.add(books)
  books.position.set(-0.45, 1.082, 0.02)
  pile(k, books, [[0.4, 0.07, 0.28, BOOKS[1], 0.1], [0.36, 0.055, 0.26, BOOKS[3], -0.12], [0.33, 0.06, 0.24, BOOKS[0], 0.2]])
  // The bust.
  const bust = new THREE.Group()
  bust.position.set(0.38, 1.08, 0)
  bust.rotation.y = -0.3
  g.add(bust)
  const b = {parent: bust, line: 0.7}
  const plaster = '#d9d2c4'
  block(k, 0.22, 0.06, 0.2, DARK, 0, 0.03, 0, b)
  k.add(loft([[0.06, 0.06, 0.06], [0.13, 0.05, 0.05], [0.17, 0.15, 0.09], [0.24, 0.17, 0.1], [0.3, 0.07, 0.065], [0.38, 0.055, 0.06]], {power: 2.2}), plaster, 0, 0, 0, b)
  k.add(loft([[0.35, 0.04, 0.05, 0.02], [0.41, 0.078, 0.09, 0.006], [0.5, 0.09, 0.1], [0.57, 0.07, 0.08], [0.6, 0.02, 0.02]], {power: 2.1}), plaster, 0, 0, 0, b)
  // A strong brow over hollow eyes, a long nose and a full beard, all bold enough to read across the room.
  const hollow = {...b, outline: false, cast: false}
  for (const s of [-1, 1]) {
    k.ball(1, '#6f6a80', s * 0.036, 0.488, 0.088, hollow).scale.set(0.021, 0.015, 0.012)
    k.add(tube([[s * 0.012, 0.506, 0.103], [s * 0.04, 0.514, 0.098], [s * 0.072, 0.502, 0.07]], [0.011, 0.012, 0.007], 8), plaster, 0, 0, 0, {...b, line: 0.3})
  }
  k.add(tube([[0, 0.505, 0.1], [0, 0.468, 0.12], [0, 0.45, 0.122]], [0.01, 0.013, 0.019], 8), plaster, 0, 0, 0, {...b, line: 0.35})
  k.add(loft([[0.27, 0.012, 0.012, 0.105], [0.32, 0.045, 0.035, 0.085], [0.38, 0.07, 0.05, 0.06], [0.42, 0.076, 0.045, 0.045]], {power: 2.2, seg: 18}), plaster, 0, 0, 0, {...b, line: 0.45})
  k.add(tube([[-0.042, 0.408, 0.092], [0, 0.424, 0.112], [0.042, 0.408, 0.092]], [0.008, 0.013, 0.008], 8), plaster, 0, 0, 0, {...b, line: 0.35})
  for (let i = 0; i < 9; i++) bead(k, 0.036, plaster, Math.cos(i * 0.7) * 0.082, 0.55 + (i % 2) * 0.02, Math.sin(i * 0.7) * 0.085, {...b, line: 0.4})
}

/** A buttoned wing chair with a rug over one arm and a book left open on the seat. */
const buildChair = (k: Kit, x: number, z: number, ry: number) => {
  const g = place(k, x, 0, z, ry)
  const hide = '#7e302c'
  const deep = '#5f2224'
  const o = {parent: g}
  const quiet = {...o, cast: false, line: 0.5}
  for (const s of [-1, 1]) for (const d of [-0.28, 0.28]) k.cyl(0.035, 0.022, 0.17, DARK, s * 0.33, 0.1, d, {...o, seg: 10})
  block(k, 0.84, 0.2, 0.78, deep, 0, 0.27, 0, o)
  block(k, 0.62, 0.16, 0.66, hide, 0, 0.44, 0.06, o)
  k.add(loft([[0.3, 0.38, 0.09], [0.8, 0.4, 0.1], [1.08, 0.36, 0.095], [1.2, 0.22, 0.07]], {power: 3.2}), hide, 0, 0, -0.3, {...o, rx: -0.13})
  for (const s of [-1, 1]) {
    block(k, 0.16, 0.36, 0.72, hide, s * 0.38, 0.5, 0.03, o)
    k.cyl(0.095, 0.095, 0.74, hide, s * 0.39, 0.68, 0.04, {...o, rx: PI / 2, seg: 18})
    k.cyl(0.06, 0.06, 0.02, deep, s * 0.39, 0.68, 0.415, {...quiet, rx: PI / 2})
    k.add(loft([[0.66, 0.045, 0.2], [0.9, 0.05, 0.17], [1.1, 0.04, 0.08]], {power: 3}), hide, s * 0.37, 0, -0.2, {...o, rz: s * -0.06})
    for (let i = 0; i < 6; i++) bead(k, 0.012, BRASS, s * 0.38, 0.36 + i * 0.05, 0.394, {...quiet, line: 0.3})
  }
  for (const [bx, by] of [[-0.18, 0.72], [0, 0.72], [0.18, 0.72], [-0.09, 0.88], [0.09, 0.88], [-0.18, 1.03], [0, 1.03], [0.18, 1.03]]) bead(k, 0.019, deep, bx, by, -0.205 - (by - 0.72) * 0.14, {...quiet, line: 0.4})
  const book = new THREE.Group()
  book.position.set(0.02, 0.525, 0.1)
  book.rotation.y = 0.35
  g.add(book)
  openBook(k, book, '#35588f')
  // The throw, in stripes.
  for (let i = 0; i < 5; i++) block(k, 0.235, 0.03, 0.062, i % 2 ? PAGE : '#35588f', -0.39, 0.775, -0.12 + i * 0.062, {...quiet, line: 0.4})
  for (let i = 0; i < 5; i++) block(k, 0.03, 0.3, 0.062, i % 2 ? PAGE : '#35588f', -0.497, 0.63, -0.12 + i * 0.062, {...quiet, line: 0.4})
}

const buildTrolley = (k: Kit, x: number, z: number, ry: number) => {
  const g = place(k, x, 0, z, ry)
  const o = {parent: g}
  for (const s of [-1, 1]) {
    block(k, 0.05, 0.92, 0.4, TRIM, s * 0.5, 0.58, 0, o)
    for (const d of [-0.15, 0.15]) k.cyl(0.055, 0.055, 0.03, '#2a2024', s * 0.5, 0.06, d, {...o, rx: PI / 2, seg: 14, line: 0.6})
  }
  for (const y of [0.24, 0.66]) {
    k.box(0.98, 0.035, 0.36, WOOD, 0, y, 0, o)
    fillRow(k, g, 0.98, y + 0.018, 0.36)
  }
  k.cyl(0.018, 0.018, 1.1, BRASS, 0, 1.08, 0, {...o, rz: PI / 2, seg: 10, line: 0.6})
}

/** The library cat, a shape against the moonlit glass. Only its tail moves. */
const buildCat = (k: Kit, x: number, y: number, z: number) => {
  const g = place(k, x, y, z, -0.55)
  const fur = '#2c2638'
  const o = {parent: g, cast: false, line: 0.7}
  k.add(loft([[0, 0.13, 0.16], [0.09, 0.14, 0.16, -0.01], [0.22, 0.095, 0.105, 0.03], [0.32, 0.055, 0.065, 0.05]], {power: 2.1}), fur, 0, 0, 0, o)
  for (const s of [-1, 1]) k.add(tube([[s * 0.045, 0.2, 0.09], [s * 0.04, 0.03, 0.14], [s * 0.04, 0.018, 0.175]], [0.03, 0.024, 0.026], 8), fur, 0, 0, 0, {...o, line: 0.4})
  k.ball(0.085, fur, 0, 0.385, 0.08, o).scale.set(1.08, 0.92, 0.95)
  for (const s of [-1, 1]) {
    k.cone(0.036, 0.075, fur, s * 0.052, 0.475, 0.065, {...o, rz: s * -0.25, seg: 5, line: 0.6})
    k.ball(0.015, k.glow('#ffd76a', 1.25), s * 0.034, 0.395, 0.155, {parent: g, outline: false, cast: false})
  }
  const tail = new THREE.Group()
  tail.position.set(0.1, 0.03, -0.02)
  g.add(tail)
  k.batch(() => k.add(tube([[0, 0, 0], [0.16, 0, 0.1], [0.2, -0.14, 0.2], [0.17, -0.34, 0.22], [0.23, -0.42, 0.22]], [0.032, 0.03, 0.028, 0.028, 0.024], 10), fur, 0, 0, 0, {parent: tail, cast: false, line: 0.7}), tail)
  k.tick(time => (tail.rotation.z = Math.sin(time * 0.9) * 0.16 + Math.sin(time * 2.3) * 0.05))
}

/** Lamps over the desk: two green glass shades on one brass bar. */
const buildPendants = (k: Kit) => {
  const glass = k.mat(GLASS, {emissive: '#2fbf6a', power: 0.22})
  const lining = k.glow('#ffd58a', 1.12)
  lining.side = THREE.BackSide
  const z = -0.85
  for (const x of [-0.8, 0.8]) {
    shade(k, 0.23, 0.18, x, 1.86, z, glass, lining)
    k.ball(0.055, k.glow('#ffe2a0', 2.4), x, 1.91, z, {outline: false, cast: false})
    k.cyl(0.03, 0.055, 0.06, BRASS, x, 2.06, z, {cast: false, line: 0.6})
    k.cyl(0.011, 0.011, 0.42, BRASS, x, 2.27, z, {cast: false, seg: 8, line: 0.5})
    k.ball(0.028, BRASS, x, 2.48, z, {cast: false, line: 0.6})
    k.cyl(0.008, 0.008, 2.4, BRASS, x * 0.55, 3.7, z, {cast: false, seg: 6, line: 0.5})
  }
  k.cyl(0.018, 0.018, 1.7, BRASS, 0, 2.48, z, {cast: false, rz: PI / 2, seg: 10, line: 0.6})
}

/** What is on the desk and what holds it up: a banker's lamp, books, ink, keys, and drawers either side of the knees. */
const buildDesk = (k: Kit) => {
  const table = k.table!
  const o: Opt = {parent: table}
  const at = (x: number, z: number, ry = 0) => {
    const g = new THREE.Group()
    g.position.set(x, 0.803, z)
    g.rotation.y = ry
    table.add(g)
    return g
  }

  for (const s of [-1, 1]) {
    // A pedestal of drawers on a plinth. Its front faces the player, its side the room.
    block(k, 0.5, 0.5, 1.1, WOOD, s * 0.86, 0.36, -0.31, o)
    block(k, 0.54, 0.12, 1.14, DARK, s * 0.86, 0.083, -0.31, {...o, line: 0.6})
    for (let i = 0; i < 3; i++) {
      const y = 0.22 + i * 0.145
      block(k, 0.42, 0.125, 0.03, TRIM, s * 0.86, y, 0.245, {...o, line: 0.6, cast: false})
      k.add(new THREE.TorusGeometry(0.03, 0.007, 6, 16, PI), BRASS, s * 0.86, y + 0.005, 0.27, {...o, rz: PI, line: 0.4, cast: false})
    }
    for (const z of [-0.58, -0.04]) block(k, 0.03, 0.36, 0.44, TRIM, s * 1.115, 0.37, z, {...o, line: 0.6, cast: false})
  }

  // The lamp, clear of the shoe.
  const lamp = at(1.0, -0.2, -0.32)
  const l = {parent: lamp, line: 0.6}
  k.add(loft([[0, 0.105, 0.085], [0.014, 0.105, 0.085], [0.024, 0.07, 0.055], [0.045, 0.022, 0.022]], {power: 2, seg: 28, steps: 3}), BRASS, 0, 0.004, 0, l)
  k.foot(0.105, 0, -0.003, 0, l).scale.z = 0.82
  k.cyl(0.011, 0.014, 0.28, BRASS, 0, 0.18, 0, {...l, seg: 10})
  for (const y of [0.09, 0.27]) k.ball(0.022, BRASS, 0, y, 0, {...l, line: 0.5, cast: false})
  const yoke = k.add(new THREE.TorusGeometry(0.075, 0.007, 8, 24, PI), BRASS, 0, 0.385, 0, {...l, rz: PI, line: 0.4, cast: false})
  yoke.scale.x = 1.7
  // The shade is a trough of glass, open below, its front edge a little lower than its back one.
  // Angles run round the lamp's length, from the player's side upwards.
  const [from, span] = [-0.35, PI * 1.06]
  const bend = (r: number, length: number) => new THREE.CylinderGeometry(r, r, length, 32, 1, true, from, span)
  const glass = k.mat('#ffffff', {map: picture(1, 1, 256, bankersGlass), emissive: '#1f9a58', power: 0.14})
  k.add(bend(0.078, 0.36), glass, 0, 0.375, 0, {...l, line: 0.5, cast: false}).rotation.set(0, 0, PI / 2)
  // The glass is one sheet, so give it a second face to look at from below.
  const lit = k.glow('#ffe0a0', 1.15)
  lit.side = THREE.BackSide
  k.add(bend(0.073, 0.35), lit, 0, 0.375, 0, {...l, outline: false, cast: false}).rotation.set(0, 0, PI / 2)
  const rim = (x: number, a: number): Vec => [x, 0.375 + Math.sin(a) * 0.079, Math.cos(a) * 0.079]
  const brass = {...l, line: 0.35, cast: false}
  for (const a of [from, from + span]) k.limb(rim(-0.18, a), rim(0.18, a), 0.0045, BRASS, brass)
  for (const s of [-1, 1]) {
    // The ends are glass too, bound in brass.
    k.add(new THREE.CylinderGeometry(0.077, 0.077, 0.006, 32, 1, false, from, span), '#17603d', s * 0.177, 0.375, 0, {...l, outline: false, cast: false}).rotation.set(0, 0, PI / 2)
    const bow = Array.from({length: 9}, (_, i) => rim(s * 0.18, from + (span * i) / 8))
    k.add(tube(bow, bow.map(() => 0.0045), 8, 3), BRASS, 0, 0, 0, brass)
  }
  for (const s of [-1, 1]) k.cyl(0.02, 0.02, 0.014, BRASS, s * 0.185, 0.375, 0, {...l, rz: PI / 2, line: 0.4, cast: false})
  k.cyl(0.022, 0.022, 0.24, k.glow('#fff0c0', 1.8), 0, 0.365, 0, {parent: lamp, rz: PI / 2, outline: false, cast: false})
  k.cyl(0.002, 0.002, 0.12, BRASS, 0.09, 0.29, 0.05, {...l, outline: false, cast: false})
  bead(k, 0.009, BRASS, 0.09, 0.23, 0.05, {...l, line: 0.3, cast: false})

  openBook(k, at(0.86, 0.17, -0.2), '#a03c36')

  // Inkwell and quill.
  const ink = at(0.62, -0.03)
  k.add(loft([[0, 0.036, 0.036], [0.03, 0.038, 0.038], [0.045, 0.02, 0.02], [0.058, 0.022, 0.022]], {power: 3, seg: 20}), '#35588f', 0, 0, 0, {parent: ink, line: 0.5})
  k.foot(0.036, 0, -0.003, 0, {parent: ink, line: 0.5})
  k.cyl(0.023, 0.023, 0.01, BRASS, 0, 0.06, 0, {parent: ink, line: 0.4, cast: false})
  k.add(tube([[0, 0.03, 0], [0.03, 0.12, -0.01], [0.075, 0.23, -0.02]], [0.0025, 0.0035, 0.002], 6), PAGE, 0, 0, 0, {parent: ink, line: 0.3, cast: false})
  k.add(drape(() => 0, [[0.07, -0.002, 0.002], [0.12, -0.02, 0.018], [0.2, -0.024, 0.02], [0.27, -0.002, 0.002]], 0.001, 0.004), PAGE, 0, 0, -0.012, {parent: ink, rz: -0.33, line: 0.4, cast: false})

  // Returns waiting to be shelved, the librarian's magnifier on top.
  const books = at(-1.0, -0.02, 0.35)
  const top = pile(k, books, [[0.31, 0.05, 0.22, BOOKS[4], 0], [0.28, 0.04, 0.2, BOOKS[3], 0.16], [0.26, 0.045, 0.18, BOOKS[1], -0.1]])
  k.add(new THREE.TorusGeometry(0.045, 0.007, 8, 28), BRASS, -0.03, top + 0.008, 0, {parent: books, rx: PI / 2, line: 0.4, cast: false})
  k.cyl(0.042, 0.042, 0.004, '#a9cdd6', -0.03, top + 0.006, 0, {parent: books, outline: false, cast: false})
  k.limb([0.02, top + 0.009, 0.01], [0.1, top + 0.01, 0.03], 0.008, DARK, {parent: books, line: 0.4, cast: false})

  // Catalogue cards, and the keys to lock up with.
  const cards: [number, number, number][] = [[-0.98, 0.27, 0.3], [-0.9, 0.31, -0.2]]
  cards.forEach(([x, z, ry], i) => {
    const g = at(x, z, ry)
    k.box(0.14, 0.003, 0.09, PAGE, 0, 0.002 + i * 0.004, 0, {parent: g, line: 0.35, cast: false})
    for (let n = 0; n < 4; n++) k.box(n ? 0.105 : 0.07, 0.001, 0.004, n ? '#7d6a55' : '#a03c36', n ? 0 : -0.018, 0.0045 + i * 0.004, -0.03 + n * 0.018, {parent: g, outline: false, cast: false})
  })
  const keys = at(0.57, 0.25, 0.1)
  k.add(new THREE.TorusGeometry(0.035, 0.0045, 8, 26), BRASS, 0, 0.007, 0, {parent: keys, rx: PI / 2, line: 0.4, cast: false})
  for (const a of [0.2, 0.85, 1.5]) {
    const key = new THREE.Group()
    key.position.set(Math.cos(a) * 0.035, 0.007, Math.sin(a) * 0.035)
    key.rotation.y = -a
    keys.add(key)
    const m = {parent: key, line: 0.35, cast: false}
    k.add(new THREE.TorusGeometry(0.013, 0.004, 6, 16), BRASS, 0.012, 0, 0, {...m, rx: PI / 2})
    k.box(0.06, 0.007, 0.007, BRASS, 0.055, 0, 0, m)
    k.box(0.015, 0.007, 0.022, BRASS, 0.075, 0, 0.012, m)
  }
}

/** Round spectacles on a chain, a pencil through the bun, and patch pockets. */
const dressDealer = (k: Kit) => {
  const {body, head} = k.dealer!
  k.batch(() => {
    const o = {parent: head, line: 0.3, cast: false}
    for (const s of [-1, 1]) {
      k.add(new THREE.TorusGeometry(0.043, 0.0048, 8, 30), BRASS, s * 0.063, 0.004, 0.163, {...o, ry: s * 0.24})
      k.add(tube([[s * 0.104, 0.012, 0.152], [s * 0.158, 0.012, 0.07], [s * 0.176, 0.006, -0.01]], [0.004, 0.004, 0.004], 6), BRASS, 0, 0, 0, o)
      // The chain hangs from each arm to the shoulder.
      k.add(tube([[s * 0.172, -0.002, 0.02], [s * 0.178, -0.12, 0.035], [s * 0.128, -0.262, 0.035]], [0.0032, 0.0032, 0.0032], 6), BRASS, 0, 0, 0, o)
    }
    k.add(tube([[-0.022, 0.012, 0.173], [0, 0.02, 0.178], [0.022, 0.012, 0.173]], [0.0042, 0.0042, 0.0042], 6), BRASS, 0, 0, 0, o)
    k.limb([-0.115, 0.255, -0.03], [0.1, 0.2, -0.05], 0.0075, '#e0a63a', o)
    k.cone(0.0085, 0.024, PAGE, -0.13, 0.259, -0.029, {...o, rz: 1.32, seg: 8})
    k.ball(0.0095, '#c8605a', 0.108, 0.198, -0.051, o)
  }, head)
  k.batch(() => {
    const o = {parent: body, line: 0.35, cast: false}
    // Patch pockets with a ribbed top, clear of the lapels.
    const chest = chestOf(k.def.dealer)
    for (const s of [-1, 1]) {
      const edges = (inner: number, outer: number): [number, number] => (s > 0 ? [inner, outer] : [-outer, -inner])
      const patch = (low: number, high: number, inner: number, outer: number, lift: number, c: Col) =>
        k.add(drape(chest, [[low, ...edges(inner, outer)], [high, ...edges(inner, outer)]], lift, 0.004), c, 0, 0, 0, o)
      patch(0.86, 0.975, 0.142, 0.185, 0.01, '#a86f2c')
      patch(0.965, 0.988, 0.14, 0.188, 0.0165, '#7d4f22')
    }
  }, body)
}

export const lampLitLibrary: SceneDef = {
  ...base,
  name: 'Lamp-lit Library',
  mood: 'A reading room after closing. Hushed, dusty, scholarly.',
  sky: ['#0c1024', '#141830', '#1a1418'],
  fog: ['#141a34', 0.018],
  // The shadows are moonlight; only the lamps are warm.
  hemi: ['#6f86c8', '#5f4b60', 1.05],
  key: {color: '#ffdca0', power: 2.15, pos: [-0.75, 2.25, -0.6], spot: true},
  exposure: 1.05,
  bloom: [0.3, 0.45, 1],
  floor: 0.2,
  outline: ['#170d14', 0.011],
  table: {
    shape: 'rect', felt: '#235840', rim: '#6a2c22', leg: '#5a3220', line: '#e0b25a', trim: '#b07c36', studs: '#d6a044',
    chips: ['#a03c36', '#35588f', '#d09a3e', '#ecdfbd', '#2c2638'], chipMark: '#f1e4c4', shoe: '#4a2820', tray: '#5a3220',
    words: ['QUIET PLEASE', 'PAYS 3 TO 2'],
    paint: leather,
  },
  dealer: {
    head: 'human', hat: 'none', hairStyle: 'bun', expression: 'warm', outfit: 'vest', neck: 'bow',
    skin: '#d99f7c', cloth: '#c2853a', accent: '#8a2f3a', hair: '#b9b4c0', eye: '#3a2a22', shirt: '#efe4cc', gloves: '#f0e8d6', metal: '#5a3220',
  },
  cardBack: '#6a2430',
  // A gilt binding: an open book on a dark medallion, drawn tall because cards are seen lying down.
  cardArt: c => {
    const disc = (r: number) => (c.beginPath(), c.ellipse(0, 0, r, r * 1.3, 0, 0, PI * 2))
    c.save()
    c.fillStyle = '#3d1220'
    disc(158)
    c.fill()
    c.restore()
    c.stroke()
    for (const s of [-1, 1]) {
      c.beginPath()
      c.moveTo(s * 5, 92)
      c.quadraticCurveTo(s * 60, 48, s * 118, 78)
      c.lineTo(s * 118, -56)
      c.quadraticCurveTo(s * 60, -84, s * 5, -44)
      c.fill()
    }
    // A flame over it, for the lamp.
    c.beginPath()
    c.moveTo(0, -164)
    c.quadraticCurveTo(44, -108, 0, -78)
    c.quadraticCurveTo(-44, -108, 0, -164)
    c.fill()
    c.strokeStyle = '#3d1220'
    c.lineWidth = 9
    for (const s of [-1, 1]) for (const y of [-18, 14, 46]) (c.beginPath(), c.moveTo(s * 26, y), c.quadraticCurveTo(s * 62, y - 24, s * 98, y - 10), c.stroke())
  },
  build: k => {
    // The lamp is an even wash with a crisp edge, so the desk stays in flat tones instead of fading outwards.
    const key = k.keyLight as THREE.SpotLight
    key.decay = 0
    key.distance = 0
    key.angle = 1.17
    key.penumbra = 0.012
    key.target.position.set(0, 0.8, -1)

    k.batch(() => {
      buildShell(k)
      buildShelves(k)
      for (const s of [-1, 1]) sconce(k, s * 1.93, -4.38, 0, 1)
      sconce(k, 4.5, -1.36, -1, 0)
      buildClock(k, -2.32, -3.74)
      buildGlobe(k, -3.0, -2.65)
      buildCatalogue(k, -3.72, -0.75)
      buildChair(k, 2.75, -2.15, -0.75)
      buildTrolley(k, 3.75, -0.35, -PI / 2)
      buildCat(k, 1.28, 0.99, -4.42)
      buildPendants(k)

      // The library steps lean on the gallery's edge.
      const ladder = place(k, 3.35, 0.02, -3.2)
      ladder.rotation.x = -0.24
      for (const s of [-1, 1]) block(k, 0.05, 2.62, 0.07, TRIM, s * 0.22, 1.31, 0, {parent: ladder, line: 0.8})
      for (let i = 0; i < 8; i++) block(k, 0.42, 0.035, 0.08, WOOD, 0, 0.3 + i * 0.3, 0, {parent: ladder, line: 0.7})

      // A side table by the chair, with a cup and two books.
      const side = place(k, 3.3, 0, -1.3, 0.3)
      const o = {parent: side}
      k.cyl(0.24, 0.24, 0.035, TRIM, 0, 0.62, 0, {...o, seg: 28})
      k.add(loft([[0.05, 0.16, 0.16], [0.09, 0.05, 0.05], [0.3, 0.035, 0.035], [0.5, 0.05, 0.05], [0.6, 0.09, 0.09]], {power: 2}), WOOD, 0, 0, 0, o)
      const reading = place(k, 0, 0, 0)
      side.add(reading)
      reading.position.set(-0.05, 0.638, -0.02)
      pile(k, reading, [[0.27, 0.045, 0.19, BOOKS[2], 0.4], [0.24, 0.04, 0.17, BOOKS[6], 0.1]])
      k.cyl(0.04, 0.028, 0.05, PAGE, 0.14, 0.67, 0.1, {...o, line: 0.5})
      k.cyl(0.06, 0.05, 0.01, PAGE, 0.14, 0.643, 0.1, {...o, line: 0.4, cast: false})
    })
    k.batch(() => buildDesk(k), k.table)
    dressDealer(k)

    // Moonlight falls through the left half of the window in two slanting sheets and lies on the floor in panes.
    const moon = (points: Vec[], opacity: number) => {
      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3))
      geometry.setIndex([0, 1, 2, 0, 2, 3])
      geometry.computeVertexNormals()
      const material = new THREE.MeshBasicMaterial({color: '#7fa4f0', transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false})
      k.add(geometry, material, 0, 0, 0, {outline: false, cast: false, receive: false})
    }
    // Where a ray through the glass at x, y meets the floor.
    const land = (x: number, y: number): Vec => [x - y * 0.62, 0.034, -4.6 + y * 1.18]
    k.batch(() => {
      for (const [a, b, top] of [[-1.62, -0.9, 3.2], [-0.8, -0.06, 4]]) {
        for (const y of [1.75, top]) moon([[a, y, -4.6], [b, y, -4.6], land(b, y), land(a, y)], 0.034)
        for (const [low, high] of [[1, 1.7], [1.8, 2.7], [2.8, top]]) moon([land(a, low), land(b, low), land(b, high), land(a, high)], 0.3)
      }
    })

    // The sconces throw pools with a crisp edge from their own globes, so the clock is lit on the side that faces one.
    for (const [x, z] of [[-1.93, -4.14], [1.93, -4.14], [4.26, -1.36]]) k.point('#ffb060', 2.4, x, 1.785, z, 1.7, {step: true})
    // What the walls send back of it, faint and even.
    k.point('#ff9a50', 2, 2.6, 1.9, -2.2, 7)
    k.point('#ffb060', 1.5, -1.6, 1.9, -2.3, 4.5)
    // The moon's own fill on the left wall, and its rim on the dealer's shoulders.
    k.point('#7fa4f0', 11, -2.5, 2.5, -1.2, 8)
    k.point('#7fa4f0', 4, 0.7, 2.5, -2.9, 5)
    const bankers = k.point('#ffd890', 0.14, 0.97, 1.0, -0.1, 1.6)
    // Old wiring: the desk lamp dips now and then.
    k.tick(time => (bankers.intensity = 0.14 - (Math.sin(time * 0.8) > 0.97 ? 0.06 : 0)))

    // Dust, thick in the lamplight and thin in the moonbeam.
    k.particles(90, '#ffe2a8', 0.014, [0, 1.6, -1.2], [3, 1.6, 2.4], [0.008, -0.012, 0.006], {sway: 0.03, add: true, opacity: 0.7})
    k.particles(110, '#a9c4ff', 0.018, [-1.9, 1.7, -2.9], [2.8, 3, 2.6], [0.01, -0.014, 0.01], {sway: 0.04, add: true, opacity: 0.6})
  },
}
