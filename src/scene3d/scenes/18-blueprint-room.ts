import * as THREE from 'three'
import type {Kit, SceneDef, Vec} from '../kit.ts'
import {chestOf} from '../dealer.ts'
import {NEAR, RAIL, TOP} from '../layout.ts'
import {loft} from '../shapes.ts'
import {edgeOf} from '../table.ts'
import {PI, base} from './props.ts'

// The palette: one blue in a few steps, and one white.
const PAPER = '#1c4c9a'
const SOLID = '#2f69bf'
const DEEP = '#1f55a8'
const PALE = '#86b0ea'
// Between the two, for bigger pale things: far enough from the white line for it to show.
const MID = '#5a90dc'
const WHITE = '#dbe8fd'

// The room, in metres. Its walls are drawing sheets, so everything on them is painted to scale.
const HALF = 5.2
const BACK = -6
const FRONT = 3.4
const HIGH = 4.7

type Pen = CanvasRenderingContext2D
type Point = [number, number]

const ink = (alpha: number) => `rgba(226,238,255,${alpha})`
const FONT = 'Consolas, "Courier New", monospace'

// --- Drafting, on a canvas. One unit is a centimetre, and y grows downwards. ---

const path = (c: Pen, points: Point[], width = 1.4, alpha = 0.9, close = false) => {
  c.strokeStyle = ink(alpha)
  c.lineWidth = width
  c.beginPath()
  for (const [x, y] of points) c.lineTo(x, y)
  if (close) c.closePath()
  c.stroke()
}

const ring = (c: Pen, x: number, y: number, r: number, width = 1.4, alpha = 0.9, from = 0, to = PI * 2) => {
  c.strokeStyle = ink(alpha)
  c.lineWidth = width
  c.beginPath()
  c.arc(x, y, r, from, to)
  c.stroke()
}

/** Long dash, short dash: the line of a centre. Even dashes: an edge hidden behind something. */
const CENTRE = [14, 4, 3, 4]
const HIDDEN = [7, 5]
const dashed = (c: Pen, pattern: number[], draw: () => void) => {
  c.save()
  c.setLineDash(pattern)
  draw()
  c.restore()
}

const cross = (c: Pen, x: number, y: number, r: number, alpha = 0.6) =>
  dashed(c, CENTRE, () => {
    path(c, [[x - r, y], [x + r, y]], 0.9, alpha)
    path(c, [[x, y - r], [x, y + r]], 0.9, alpha)
  })

const text = (c: Pen, words: string, x: number, y: number, size: number, o: {align?: CanvasTextAlign; alpha?: number; bold?: boolean; turn?: number} = {}) => {
  c.save()
  c.translate(x, y)
  c.rotate(o.turn ?? 0)
  c.fillStyle = ink(o.alpha ?? 0.95)
  c.font = `${o.bold ? 700 : 400} ${size}px ${FONT}`
  c.textAlign = o.align ?? 'left'
  c.textBaseline = 'middle'
  c.fillText(words, 0, 0)
  c.restore()
}

/** A measured distance: a thin line with an arrowhead at each end and its figure in a gap in the middle. */
const measure = (c: Pen, [x1, y1]: Point, [x2, y2]: Point, words: string, size = 11, alpha = 0.85) => {
  const length = Math.hypot(x2 - x1, y2 - y1)
  const gap = words.length * size * 0.3 + size * 0.4
  c.save()
  c.translate((x1 + x2) / 2, (y1 + y2) / 2)
  c.rotate(Math.atan2(y2 - y1, x2 - x1))
  for (const side of [-1, 1]) {
    path(c, [[side * gap, 0], [side * length * 0.5, 0]], 0.9, alpha)
    path(c, [[side * length * 0.5, -size * 0.55], [side * length * 0.5, size * 0.55]], 0.9, alpha)
    c.fillStyle = ink(alpha)
    c.beginPath()
    for (const [x, y] of [[0, 0], [-size * 0.8, size * 0.24], [-size * 0.8, -size * 0.24]]) c.lineTo(side * (length * 0.5 + x), y)
    c.fill()
  }
  text(c, words, 0, 0, size, {align: 'center', alpha})
  c.restore()
}

/** A numbered balloon with a line to the part it names. The numbers match the parts list on the title block. */
const balloon = (c: Pen, number: string, [x, y]: Point, [toX, toY]: Point, r = 9) => {
  const away = Math.hypot(toX - x, toY - y)
  path(c, [[x + ((toX - x) / away) * r, y + ((toY - y) / away) * r], [toX, toY]], 0.9, 0.85)
  ring(c, x, y, r, 1.3)
  c.fillStyle = ink(0.9)
  c.beginPath()
  c.arc(toX, toY, 1.8, 0, PI * 2)
  c.fill()
  text(c, number, x, y + r * 0.08, r * 1.25, {align: 'center', bold: true})
}

/** Slanted lines across a cut face. */
const hatch = (c: Pen, x: number, y: number, w: number, h: number, step = 5) => {
  c.save()
  c.beginPath()
  c.rect(x, y, w, h)
  c.clip()
  for (let i = -h; i < w; i += step) path(c, [[x + i, y + h], [x + i + h, y]], 0.7, 0.55)
  c.restore()
  path(c, [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], 1.4, 0.9, true)
}

/** The border of a sheet, ruled into numbered and lettered zones. The floor's has no names: from the seat they are too flat to read. */
const border = (c: Pen, x: number, y: number, w: number, h: number, names = true) => {
  path(c, [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], 1.2, 0.75, true)
  path(c, [[x + 12, y + 12], [x + w - 12, y + 12], [x + w - 12, y + h - 12], [x + 12, y + h - 12]], 2.6, 0.9, true)
  const across = Math.round(w / 65)
  for (let i = 0; i < across; i++) {
    const at = x + ((i + 0.5) / across) * w
    for (const line of [y, y + h - 12]) {
      if (i) path(c, [[x + (i / across) * w, line], [x + (i / across) * w, line + 12]], 1, 0.75)
      if (names) text(c, `${i + 1}`, at, line + 6.5, 9, {align: 'center', alpha: 0.8})
    }
  }
  const down = Math.round(h / 65)
  for (let i = 0; i < down; i++) {
    for (const line of [x, x + w - 12]) {
      if (i) path(c, [[line, y + (i / down) * h], [line + 12, y + (i / down) * h]], 1, 0.75)
      if (names) text(c, 'ABCDEFGH'[i], line + 6, y + ((i + 0.5) / down) * h, 9, {align: 'center', alpha: 0.8})
    }
  }
}

/** A sheet of blueprint paper, `w` by `h` centimetres: fibres, a faint grid and the creases it was folded along. */
const paper = (k: Kit, w: number, h: number, pixels: number, draw: (c: Pen) => void, o: {grid?: number; tone?: string; fold?: number} = {}) => {
  const canvas = document.createElement('canvas')
  canvas.width = pixels
  canvas.height = Math.round((pixels * h) / w)
  const c = canvas.getContext('2d')!
  c.scale(pixels / w, pixels / w)
  c.lineJoin = c.lineCap = 'round'
  c.fillStyle = o.tone ?? PAPER
  c.fillRect(0, 0, w, h)
  for (let i = 0; i < 1400; i++) {
    const [x, y, a] = [k.rand() * w, k.rand() * h, k.rand() * PI]
    c.strokeStyle = i % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(0,14,60,0.09)'
    c.lineWidth = w / 1600
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(x + (Math.cos(a) * w) / 200, y + (Math.sin(a) * w) / 200)
    c.stroke()
  }
  const step = o.grid ?? 10
  const lines = (length: number, line: (at: number) => Point[]) => {
    for (let i = 0; (i + 0.5) * step < length; i++) path(c, line((i + 0.5) * step), i % 5 === 2 ? step * 0.07 : step * 0.045, i % 5 === 2 ? 0.27 : 0.13)
  }
  lines(w, at => [[at, 0], [at, h]])
  lines(h, at => [[0, at], [w, at]])
  if (o.fold) {
    const crease = (x: number, y: number, dx: number, dy: number) => {
      for (const [shift, tone] of [[0, 'rgba(255,255,255,0.13)'], [1.3, 'rgba(0,14,60,0.22)']] as const) {
        c.fillStyle = tone
        c.fillRect(x + (dy ? shift : 0), y + (dx ? shift : 0), dx || 1.3, dy || 1.3)
      }
    }
    for (let x = o.fold; x < w - 5; x += o.fold) crease(x, 0, 0, h)
    for (let y = o.fold * 0.75; y < h - 5; y += o.fold * 0.75) crease(0, y, w, 0)
  }
  draw(c)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 16
  return k.mat('#ffffff', {map})
}

// --- What is drawn on the sheets ---------------------------------------------

/** The table from above and from the front, one over the other, as a general arrangement is laid out. */
const arrangement = (c: Pen, x: number, plan: number, floor: number) => {
  const s = 0.68
  const r = 145 * s
  // From above.
  ring(c, x, plan, r, 2.4, 0.95, 0, PI)
  ring(c, x, plan, r - 13 * s, 1.2, 0.8, 0, PI)
  path(c, [[x - r, plan], [x - r, plan - 14], [x + r, plan - 14], [x + r, plan]], 2.4, 0.95)
  dashed(c, HIDDEN, () => ring(c, x, plan + 24, 41 * s, 1.1, 0.75))
  ring(c, x, plan + 42, 7 * s, 1.2)
  for (const side of [-1, 1]) path(c, [[x + side * 13 - 8, plan + 53], [x + side * 13 + 8, plan + 53], [x + side * 13 + 8, plan + 76], [x + side * 13 - 8, plan + 76]], 1.2, 0.9, true)
  path(c, [[x + 42, plan - 4], [x + 60, plan + 2], [x + 52, plan + 26], [x + 34, plan + 20]], 1.2, 0.9, true)
  for (let i = 0; i < 5; i++) ring(c, x - 64 + i * 8, plan + 4, 3.6, 1)
  // From the front, straight below.
  const top = floor - 80 * s
  path(c, [[x - r, top], [x + r, top], [x + r, top + 6], [x + r - 4, top + 16], [x - r + 4, top + 16], [x - r, top + 6]], 2.4, 0.95, true)
  path(c, [[x - 24, top + 16], [x - 9, top + 27], [x - 9, floor - 14], [x - 34, floor - 5], [x - 34, floor], [x + 34, floor], [x + 34, floor - 5], [x + 9, floor - 14], [x + 9, top + 27], [x + 24, top + 16]], 1.8, 0.95)
  path(c, [[x - r - 26, floor], [x + r + 26, floor]], 2, 0.9)
  dashed(c, CENTRE, () => {
    path(c, [[x, plan - 26], [x, floor + 12]], 0.9, 0.7)
    for (const side of [-1, 1]) path(c, [[x + side * r, plan + 4], [x + side * r, top - 4]], 0.7, 0.45)
  })
  measure(c, [x - r, floor + 14], [x + r, floor + 14], '2900', 11)
  measure(c, [x - r - 15, floor], [x - r - 15, top], '800', 10)
}

/** Everything in an exploded view is a box, seen from a corner. Faces are filled, so what is in front hides what is behind. */
const cornerBox = (c: Pen, ox: number, oy: number, s: number, [x, y, z]: Vec, [w, h, d]: Vec) => {
  const at = (px: number, py: number, pz: number): Point => [ox + (px - pz) * 0.866 * s, oy + ((px + pz) * 0.5 - py) * s]
  const faces: [Point[], string][] = [
    [[at(x, y + h, z), at(x + w, y + h, z), at(x + w, y + h, z + d), at(x, y + h, z + d)], '#2c5fae'],
    [[at(x, y, z + d), at(x + w, y, z + d), at(x + w, y + h, z + d), at(x, y + h, z + d)], '#1d4c98'],
    [[at(x + w, y, z), at(x + w, y, z + d), at(x + w, y + h, z + d), at(x + w, y + h, z)], '#173f84'],
  ]
  for (const [points, fill] of faces) {
    c.fillStyle = fill
    c.beginPath()
    for (const [px, py] of points) c.lineTo(px, py)
    c.fill()
    path(c, points, 1.5, 0.95, true)
  }
  return at
}

const explodedShoe = (c: Pen, x: number, y: number, s: number) => {
  // Drawn from the back of the row to the front.
  const parts: [Vec, Vec][] = [
    [[-50, 0, -20], [3, 30, 42]],
    [[-24, 0, -20], [23, 30, 3]],
    ...Array.from({length: 5}, (_, i): [Vec, Vec] => [[-24, 6 + i * 7, -10], [22, 2.5, 30]]),
    [[-24, 0, 36], [23, 7, 3]],
    [[24, 0, -20], [3, 30, 42]],
  ]
  let at = cornerBox(c, x, y, s, [0, 0, 0], [0, 0, 0])
  dashed(c, CENTRE, () => path(c, [at(-72, 12, 2), at(50, 12, 2)], 0.9, 0.7))
  for (const [from, size] of parts) at = cornerBox(c, x, y, s, from, size)
  return at
}

const windowBars = (at: number, count: number, size: number) => Array.from({length: count + 1}, (_, i) => at + (i / count) * size)

/** The bottom right corner of any real drawing, here a wall high. */
const titleBlock = (c: Pen, x: number, y: number, w: number, h: number) => {
  path(c, [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], 3.2, 0.95, true)
  const row = (from: number, cells: [number, string, string][], height: number, size: number) => {
    path(c, [[x, from], [x + w, from]], 1.8, 0.9)
    let at = x
    for (const [part, label, value] of cells) {
      if (at > x) path(c, [[at, from], [at, from + height]], 1.4, 0.85)
      text(c, label, at + 5, from + 8, 7.5, {alpha: 0.75})
      text(c, value, at + 6, from + height * 0.64, size, {bold: true})
      at += part * w
    }
  }
  // The parts list. Its numbers are the balloons in the room.
  const list = [['1', 'DEALER, AUTOMATIC', '1'], ['2', 'SHOE, SIX DECKS', '1'], ['3', 'CHIP, FIVE VALUES', '500'], ['4', 'TABLE, HALF ROUND', '1'], ['5', 'GEAR TRAIN 24:14:10', '1']]
  const line = 15
  ;[['ITEM', 'PART', 'QTY'], ...list].forEach(([item, part, count], i) => {
    const at = y + (i + 0.5) * line
    if (i) path(c, [[x, y + i * line], [x + w, y + i * line]], i === 1 ? 1.8 : 0.9, 0.8)
    text(c, item, x + 14, at + 0.5, i ? 11 : 8, {align: 'center', bold: i > 0})
    text(c, part, x + 36, at + 0.5, i ? 11 : 8)
    text(c, count, x + w - 18, at + 0.5, i ? 11 : 8, {align: 'center'})
  })
  const from = y + 6 * line
  for (const at of [x + 28, x + w - 36]) path(c, [[at, y], [at, from]], 1.1, 0.8)
  const each = (h - 6 * line) / 3.4
  row(from, [[1, 'PROJECT', 'SOLARJACK']], each * 1.4, 34)
  row(from + each * 1.4, [[1, 'TITLE', 'BLUEPRINT ROOM']], each, 23)
  row(from + each * 2.4, [[0.3, 'SCALE', '1:1'], [0.42, 'SHEET', '18 OF 20'], [0.28, 'REV', 'C']], each, 21)
}

// --- Solid parts -------------------------------------------------------------

const MODULE = 0.09
const gearShape = (teeth: number): THREE.BufferGeometry => {
  const r = (teeth * MODULE) / 2
  const shape = new THREE.Shape()
  // Each tooth: up the flank, along the tip, down, along the root. Slightly thin, so meshing teeth clear each other.
  for (let i = 0; i < teeth; i++) {
    for (const [turn, out] of [[-0.29, -1.15], [-0.13, 0.9], [0.13, 0.9], [0.29, -1.15]]) {
      const a = ((i + turn) / teeth) * PI * 2
      const at = r + out * MODULE
      if (i || turn > -0.29) shape.lineTo(Math.cos(a) * at, Math.sin(a) * at)
      else shape.moveTo(Math.cos(a) * at, Math.sin(a) * at)
    }
  }
  shape.closePath()
  // Windows between the spokes. A small wheel is solid.
  const [inner, outer] = [0.13 + r * 0.08, r - MODULE * 2.5]
  const spokes = teeth > 20 ? 6 : teeth > 12 ? 5 : 0
  for (let i = 0; i < spokes; i++) {
    const hole = new THREE.Path()
    const a = (i / spokes) * PI * 2
    const [near, far] = [0.05 / inner, 0.05 / outer]
    const end = (PI * 2) / spokes
    hole.absarc(0, 0, outer, a + far, a + end - far, false)
    hole.absarc(0, 0, inner, a + end - near, a + near, true)
    hole.closePath()
    shape.holes.push(hole)
  }
  return new THREE.ExtrudeGeometry(shape, {depth: 0.14, bevelEnabled: false, curveSegments: 10}).translate(0, 0, -0.07)
}

/**
 * Adds a flat cut-out, with an outline that leaves out the face towards the player. That face never shows
 * in an outline, but among the narrow gaps of a gear some of its triangles turn over and leave stray hairs.
 */
const cutOut = (k: Kit, geometry: THREE.BufferGeometry, parent: THREE.Object3D, weight: number) => {
  const line = k.outline(geometry, weight)
  const {normal, position} = geometry.attributes
  const index: number[] = []
  for (let i = 0; i < position.count; i += 3) if (normal.getZ(i) < 0.9) index.push(i, i + 1, i + 2)
  line.geometry = line.geometry.clone().setIndex(index)
  k.add(geometry, SOLID, 0, 0, 0, {parent, outline: false}).add(line)
}

const setSquare = (w: number, h: number, thick: number): THREE.BufferGeometry => {
  const shape = new THREE.Shape([[0, 0], [w, 0], [0, h]].map(([x, y]) => new THREE.Vector2(x, y)))
  const [a, b] = [Math.min(w, h) * 0.17, 0.42]
  shape.holes.push(new THREE.Path([[a, a], [a, a + h * b], [a + w * b, a]].map(([x, y]) => new THREE.Vector2(x, y))))
  return new THREE.ExtrudeGeometry(shape, {depth: thick, bevelEnabled: false})
}

const buildRoom = (k: Kit) => {
  const wire = k.glow(WHITE, 0.95)
  const still = {outline: false, cast: false}
  const deep = FRONT - BACK
  const wall = (w: number, h: number, material: THREE.Material, x: number, y: number, z: number, o: object) =>
    k.add(new THREE.PlaneGeometry(w, h), material, x, y, z, {...still, receive: true, ...o})

  // The floor carries the setting-out of the table that stands on it.
  const floor = paper(k, HALF * 200, deep * 100, 3072, c => {
    const [x, y] = [HALF * 100, (-0.35 - BACK) * 100]
    // Daylight from the window, one flat patch for each pane, where the sun's slant carries it.
    c.fillStyle = 'rgba(150,195,255,0.3)'
    const [sunX, sunY, sunZ] = SUN
    const lit = (z: number, high: number): Point => [(-sunX / sunY) * high * 100, (z - (sunZ / sunY) * high - BACK) * 100]
    const [columns, rows] = [windowBars(FRONT - (WINDOW.from + WINDOW.wide) / 100, 6, WINDOW.wide / 100), windowBars(WINDOW.low, 5, WINDOW.high - WINDOW.low)]
    for (let i = 0; i < 6; i++) {
      for (let j = 0; j < 5; j++) {
        const [a, b, low, high] = [columns[i] + 0.06, columns[i + 1] - 0.06, rows[j] + 0.04, rows[j + 1] - 0.04]
        c.beginPath()
        for (const [z, y] of [[a, low], [b, low], [b, high], [a, high]]) c.lineTo(...lit(z, y))
        c.fill()
      }
    }
    dashed(c, CENTRE, () => {
      path(c, [[x, 20], [x, deep * 100 - 20]], 1.6, 0.55)
      path(c, [[20, y], [HALF * 200 - 20, y]], 1.6, 0.55)
    })
    dashed(c, HIDDEN, () => ring(c, x, (NEAR - 1.45 - BACK) * 100, 152, 1.8, 0.8, 0, PI))
    for (const r of [215, 222]) ring(c, x, y, r, r === 215 ? 2 : 1, 0.6)
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * PI * 2
      const out = i % 6 ? 230 : 240
      path(c, [[x + Math.cos(a) * 222, y + Math.sin(a) * 222], [x + Math.cos(a) * out, y + Math.sin(a) * out]], 1.2, 0.6)
      if (i % 6 === 0) text(c, `${i * 5}`, x + Math.cos(a) * 252, y + Math.sin(a) * 252, 12, {align: 'center', alpha: 0.7, turn: a + PI / 2})
    }
    border(c, 45, 45, HALF * 200 - 90, deep * 100 - 90, false)
  }, {grid: 25, fold: 260})
  wall(HALF * 2, deep, floor, 0, 0, (BACK + FRONT) / 2, {rx: -PI / 2})

  // The far wall: the gear train's setting-out on the left, the table's drawings on the right.
  // Behind the dealer it stays empty.
  const far = paper(k, HALF * 200, HIGH * 100, 2048, c => {
    const up = (y: number) => (HIGH - y) * 100
    border(c, 20, up(4.45), HALF * 200 - 40, 410)
    for (const {x, y, teeth} of GEARS) {
      const at: Point = [(x + HALF) * 100, up(y)]
      cross(c, ...at, teeth * MODULE * 50 + 26)
      dashed(c, CENTRE, () => ring(c, ...at, (teeth * MODULE * 100) / 2 + 12, 0.9, 0.6))
    }
    arrangement(c, HALF * 100 + 346, up(2.62), up(0.72))
    text(c, 'PLAN AND FRONT', HALF * 100 + 346, up(3.02), 13, {align: 'center', bold: true})
    balloon(c, '4', [HALF * 100 + 442, up(1.72)], [HALF * 100 + 413, up(1.95)])
    text(c, 'SECTION A-A', 700, up(3.86), 14, {bold: true})
    hatch(c, 700, up(3.7), 150, 22)
    text(c, 'GEAR TRAIN', 60, up(3.86), 14, {bold: true})
    path(c, [[60, up(3.76)], [150, up(3.76)]], 1.4)
    // Its line to the gears stands in the room, with the other notes.
    const [bx, by] = GEAR_NOTE
    ring(c, (bx + HALF) * 100, up(by), 13, 1.8)
    text(c, '5', (bx + HALF) * 100, up(by) + 1, 17, {align: 'center', bold: true})
    text(c, 'MODULE 9  RATIO 24:14:10', 60, up(3.64), 11)
  }, {fold: 260})
  wall(HALF * 2, HIGH, far, 0, HIGH / 2, BACK, {})

  // The left wall: a window, which is where the light comes from, and the shoe taken apart.
  const left = paper(k, deep * 100, HIGH * 100, 2048, c => {
    border(c, 20, 25, deep * 100 - 40, 410)
    const at = explodedShoe(c, 755, 262, 1.75)
    text(c, 'CARD SHOE, EXPLODED', 755, 76, 15, {align: 'center', bold: true})
    balloon(c, '2A', [648, 128], at(-24, 36, -8), 10)
    balloon(c, '2B', [868, 170], at(26, 26, -16), 10)
    balloon(c, '2C', [670, 330], at(-14, 4, 39), 10)
    measure(c, [620, 392], [890, 392], '380', 12)
    measure(c, [WINDOW.from, 372], [WINDOW.from + WINDOW.wide, 372], '3600', 13)
  }, {fold: 235})
  wall(deep, HIGH, left, -HALF, HIGH / 2, (BACK + FRONT) / 2, {ry: PI / 2})

  // The right wall: the title block, and a chip cut in half beside it.
  const right = paper(k, deep * 100, HIGH * 100, 2048, c => {
    border(c, 20, 25, deep * 100 - 40, 410)
    titleBlock(c, 195, 128, 290, 250)
    // Small and low enough to be seen whole when the player looks as far right as he can.
    const [cx, cy] = [608, 270]
    text(c, 'CHIP, SECTION B-B', cx, cy - 42, 9.5, {align: 'center', bold: true})
    ring(c, cx, cy, 31, 2)
    ring(c, cx, cy, 20.5, 1.1)
    ring(c, cx, cy, 16, 1.1)
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * PI * 2 + 0.26
      const [x, y] = [Math.cos(a), Math.sin(a)]
      for (const side of [-5, 5]) path(c, [[cx + x * 21 - y * side, cy + y * 21 + x * side], [cx + x * 30.5 - y * side, cy + y * 30.5 + x * side]], 1.1)
    }
    cross(c, cx, cy, 36)
    hatch(c, cx - 31, cy + 42, 62, 14, 4)
    measure(c, [cx - 31, cy + 69], [cx + 31, cy + 69], '94', 10)
  }, {fold: 235})
  wall(deep, HIGH, right, HALF, HIGH / 2, (BACK + FRONT) / 2, {ry: -PI / 2})

  const ceiling = paper(k, HALF * 200, deep * 100, 1024, c => dashed(c, CENTRE, () => {
    path(c, [[HALF * 100, 0], [HALF * 100, deep * 100]], 2, 0.6)
    path(c, [[0, deep * 50], [HALF * 200, deep * 50]], 2, 0.6)
  }), {grid: 50})
  wall(HALF * 2, deep, ceiling, 0, HIGH, (BACK + FRONT) / 2, {rx: PI / 2})

  k.batch(() => {
    // The edges of the room, ruled like the edges of any other solid, with a skirting and a cornice.
    const middle = (BACK + FRONT) / 2
    for (const y of [0.07, HIGH - 0.07]) {
      k.box(HALF * 2, 0.14, 0.06, DEEP, 0, y, BACK + 0.03, {cast: false, line: 1.6})
      for (const side of [-1, 1]) k.box(0.06, 0.14, deep, DEEP, side * (HALF - 0.03), y, middle, {cast: false, line: 1.6})
    }
    for (const side of [-1, 1]) {
      // Steel columns in the corners and halfway along: two flanges and a web.
      // The right one stands clear of the title block.
      for (const z of [BACK + 0.2, side < 0 ? -2.45 : -0.75]) {
        for (const dx of [0.03, 0.27]) k.box(0.05, HIGH, 0.26, SOLID, side * (HALF - dx), HIGH / 2, z, {line: 1.5, cast: false})
        k.box(0.2, HIGH, 0.05, DEEP, side * (HALF - 0.15), HIGH / 2, z, {line: 1.2, cast: false})
        k.box(0.36, 0.08, 0.34, SOLID, side * (HALF - 0.17), 0.05, z, {line: 1.5, cast: false})
      }
    }

    // Roof trusses.
    for (const z of [-4.6, -2.45, -0.3]) {
      const [low, high, n] = [3.72, 4.5, 10]
      for (const y of [low, high]) k.box(HALF * 2 - 0.5, 0.1, 0.1, SOLID, 0, y, z, {line: 1.4, cast: false})
      for (let i = 0; i <= n; i++) {
        const x = ((i / n) * 2 - 1) * (HALF - 0.4)
        const next = (((i + 1) / n) * 2 - 1) * (HALF - 0.4)
        k.box(0.06, high - low, 0.06, SOLID, x, (low + high) / 2, z, {line: 1.2, cast: false})
        if (i < n) k.limb([x, i % 2 ? low : high, z], [next, i % 2 ? high : low, z], 0.028, SOLID, {line: 1.2, cast: false})
        k.box(0.2, 0.17, 0.02, DEEP, x, i % 2 ? low : high, z + 0.06, {line: 1, cast: false})
      }
    }

    // The window. Its panes are the brightest flat thing in the room.
    const from = FRONT - WINDOW.from / 100
    const [wide, low, tall] = [WINDOW.wide / 100, WINDOW.low, WINDOW.high - WINDOW.low]
    const x = -HALF + 0.03
    k.box(0.02, tall, wide, k.glow('#a9cbf7', 0.98), x, low + tall / 2, from - wide / 2, still)
    for (const z of windowBars(from - wide, 6, wide)) k.box(0.09, tall + 0.1, 0.05, SOLID, x + 0.03, low + tall / 2, z, {line: 1, cast: false})
    for (const y of windowBars(low, 5, tall)) k.box(0.08, 0.05, wide + 0.1, SOLID, x + 0.03, y, from - wide / 2, {line: 1, cast: false})
    k.box(0.26, 0.07, wide + 0.3, SOLID, x + 0.1, low - 0.06, from - wide / 2, {line: 1.4, cast: false})

    // Rules on the wall beside the title block: a tee square and two set squares on pegs.
    const hang = {ry: -PI / 2, line: 1, cast: false}
    k.box(0.02, 1.5, 0.09, SOLID, HALF - 0.05, 2.35, 1.75, {line: 1, cast: false})
    k.box(0.03, 0.09, 0.5, PALE, HALF - 0.06, 3.12, 1.75, {line: 1, cast: false})
    k.add(setSquare(0.62, 1.0, 0.02), SOLID, HALF - 0.05, 1.75, 2.1, hang)
  })
  return wire
}

/** Where the window is, along the left wall's sheet in centimetres, and its heights in metres. */
const WINDOW = {from: 205, wide: 360, low: 1.2, high: 3.55}

/** Which way the daylight comes from. */
const SUN: Vec = [-6.5, 5.2, 4.2]

/** The gears' balloon on the far wall, by x and height. */
const GEAR_NOTE = [-3.7, 3.2]

const GEARS = [
  {x: -3.75, y: 1.6, teeth: 24},
  {x: -2.3, y: 2.506, teeth: 14},
  {x: -2.62, y: 0.569, teeth: 10},
]

const buildGears = (k: Kit) => {
  const z = BACK + 0.55
  const wheels = GEARS.map(({x, y, teeth}) => {
    const wheel = new THREE.Group()
    wheel.position.set(x, y, z)
    k.root.add(wheel)
    const r = (teeth * MODULE) / 2
    k.batch(() => {
      cutOut(k, gearShape(teeth), wheel, 1.7)
      k.cyl(0.1 + r * 0.08, 0.1 + r * 0.08, 0.1, PALE, 0, 0, 0.1, {parent: wheel, rx: PI / 2, line: 1.4, cast: false})
      k.cyl(0.05, 0.05, 0.12, DEEP, 0, 0, 0.13, {parent: wheel, rx: PI / 2, seg: 6, line: 1.2, cast: false})
    }, wheel)
    return wheel
  })
  k.batch(() => {
    for (const {x, y} of GEARS) k.cyl(0.05, 0.05, 0.5, DEEP, x, y, z - 0.25, {rx: PI / 2, cast: false})
  })
  // The teeth stay in step because each wheel starts where the first one's teeth leave a gap for it.
  const [first] = GEARS
  const starts = GEARS.map(({x, y, teeth}, i) => {
    if (!i) return 0
    const toward = Math.atan2(y - first.y, x - first.x)
    const tooth = (toward * first.teeth) / (PI * 2)
    return toward + PI - ((0.5 - tooth) * PI * 2) / teeth
  })
  k.tick(time => {
    wheels.forEach((wheel, i) => (wheel.rotation.z = starts[i] + time * 0.16 * (i ? -first.teeth / GEARS[i].teeth : 1)))
  })
}

/** A chip as big as a millstone, taken apart along its axis. The layers drift open and shut. */
const buildChip = (k: Kit, wire: THREE.Material) => {
  const [x, z] = [3.8, -3.7]
  const stage = new THREE.Group()
  stage.position.set(x, 0.36, z)
  // Tipped towards the player, to show the faces.
  stage.rotation.set(0.42, -0.5, 0, 'YXZ')
  k.root.add(stage)
  const disc = (r: number, hole: number, h: number) => {
    const shape = new THREE.Shape()
    shape.absarc(0, 0, r, 0, PI * 2)
    if (hole) shape.holes.push(new THREE.Path().absarc(0, 0, hole, 0, PI * 2, true) as THREE.Path)
    return new THREE.ExtrudeGeometry(shape, {depth: h, bevelEnabled: false, curveSegments: 28}).translate(0, 0, -h / 2).rotateX(-PI / 2)
  }
  const R = 0.56
  const layers: ((o: {parent: THREE.Object3D; line: number}) => void)[] = [
    o => {
      k.add(disc(R, 0, 0.1), DEEP, 0, 0, 0, o)
      k.add(disc(R * 0.62, 0, 0.05), SOLID, 0, 0.07, 0, o)
    },
    o => {
      k.add(disc(R, R * 0.66, 0.16), SOLID, 0, 0, 0, o)
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * PI * 2 + 0.3
        k.box(0.2, 0.17, 0.12, WHITE, Math.cos(a) * (R - 0.055), 0, Math.sin(a) * (R - 0.055), {...o, ry: PI / 2 - a, line: 0.8})
      }
    },
    o => {
      k.cyl(R * 0.6, R * 0.6, 0.09, MID, 0, 0, 0, {...o, seg: 6})
      k.cyl(0.07, 0.07, 0.2, DEEP, 0, 0.05, 0, {...o, seg: 12})
    },
    o => {
      k.add(disc(R * 0.62, 0, 0.05), SOLID, 0, 0, 0, o)
      // The sun of the solar suit on the face.
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * PI * 2
        k.box(0.12, 0.02, 0.04, WHITE, Math.cos(a) * 0.25, 0.035, Math.sin(a) * 0.25, {...o, ry: -a, line: 0.5, cast: false})
      }
      k.cyl(0.13, 0.13, 0.04, WHITE, 0, 0.035, 0, {...o, seg: 6, line: 0.7, cast: false})
    },
  ]
  const groups = layers.map(make => {
    const layer = new THREE.Group()
    stage.add(layer)
    k.batch(() => make({parent: layer, line: 1.4}), layer)
    return layer
  })
  k.batch(() => {
    k.cyl(0.62, 0.7, 0.16, DEEP, x, 0.1, z, {line: 1.5, seg: 36})
    k.cyl(0.5, 0.55, 0.1, SOLID, x, 0.23, z, {line: 1.3, seg: 36})
    k.ball(0.2, SOLID, x, 0.34, z, {line: 1.2})
  })
  k.batch(() => {
    for (let i = 0; i < 17; i++) k.box(0.014, i % 2 ? 0.03 : 0.1, 0.014, wire, 0, 0.1 + i * 0.13, 0, {parent: stage, outline: false, cast: false})
  }, stage)
  k.tick(time => {
    const open = 0.5 - Math.cos(time * 0.45) * 0.5
    groups.forEach((layer, i) => {
      layer.position.y = 0.32 + i * (0.25 + open * 0.23)
      layer.rotation.y = i * 0.2 + time * 0.12
    })
  })
}

/** The draughtsman's board by the window, with a drawing on it. */
const buildBoard = (k: Kit, wire: THREE.Material) => {
  const desk = new THREE.Group()
  desk.position.set(-3.25, 0, -1.25)
  desk.rotation.y = 0.95
  k.root.add(desk)
  const board = new THREE.Group()
  board.position.set(0, 1.0, 0)
  board.rotation.x = 0.95
  desk.add(board)
  const sheet = paper(k, 130, 88, 1024, c => {
    border(c, 4, 4, 122, 80)
    const [x, y] = [46, 44]
    c.lineWidth = 1.4
    c.strokeStyle = ink(0.95)
    c.beginPath()
    c.roundRect(x - 20, y - 28, 40, 56, 4)
    c.stroke()
    ring(c, x, y, 8, 1.2)
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * PI * 2
      path(c, [[x + Math.cos(a) * 10, y + Math.sin(a) * 10], [x + Math.cos(a) * 14, y + Math.sin(a) * 14]], 1.1)
    }
    text(c, 'A', x - 13, y - 20, 10, {align: 'center', bold: true})
    text(c, 'A', x + 13, y + 20, 10, {align: 'center', bold: true, turn: PI})
    cross(c, x, y, 25)
    measure(c, [x + 27, y - 28], [x + 27, y + 28], '310', 5)
    for (let i = 0; i < 6; i++) path(c, [[84, 22 + i * 5], [84 + [26, 22, 28, 16, 24, 12][i], 22 + i * 5]], 0.8, 0.7)
    path(c, [[80, 60], [114, 60], [114, 72], [80, 72]], 1, 0.9, true)
    text(c, 'CARD', 84, 66, 7, {bold: true})
  }, {grid: 5, tone: '#2459ab'})

  k.batch(() => {
    const o = {parent: desk, line: 1}
    for (const side of [-1, 1]) {
      k.limb([side * 0.55, 0.06, -0.4], [side * 0.5, 0.98, 0.02], 0.028, SOLID, o)
      k.limb([side * 0.55, 0.06, 0.4], [side * 0.5, 0.98, 0.02], 0.028, SOLID, o)
      k.limb([side * 0.55, 0.4, -0.26], [side * 0.55, 0.4, 0.26], 0.018, DEEP, o)
      k.cyl(0.05, 0.05, 0.05, PALE, side * 0.53, 0.97, 0.02, {...o, rz: PI / 2})
    }
    k.limb([-0.55, 0.4, 0], [0.55, 0.4, 0], 0.02, DEEP, o)
    // A stool, and rolled sheets in a bin.
    k.cyl(0.2, 0.2, 0.06, PALE, 0.25, 0.66, 0.85, o)
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * PI * 2 + 0.4
      k.limb([0.25 + Math.cos(a) * 0.12, 0.62, 0.85 + Math.sin(a) * 0.12], [0.25 + Math.cos(a) * 0.24, 0.04, 0.85 + Math.sin(a) * 0.24], 0.018, SOLID, o)
    }
    k.add(new THREE.TorusGeometry(0.19, 0.012, 8, 24), SOLID, 0.25, 0.26, 0.85, {...o, rx: PI / 2, line: 0.7})
    k.cyl(0.19, 0.16, 0.5, DEEP, -1.15, 0.27, 0.1, o)
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * PI * 2
      const [px, pz, h] = [-1.15 + Math.cos(a) * 0.09, 0.1 + Math.sin(a) * 0.09, 0.85 + (i % 3) * 0.12]
      k.cyl(0.038, 0.038, h, i % 2 ? WHITE : PALE, px, h / 2 + 0.1, pz, {...o, rz: Math.cos(a) * -0.1, rx: Math.sin(a) * 0.1, line: 0.8, seg: 14})
    }
    // The lamp clamped to the board's corner, on two arms.
    k.limb([0.66, 0.9, -0.2], [0.86, 1.62, -0.35], 0.016, SOLID, {...o, line: 0.8})
    k.limb([0.86, 1.62, -0.35], [0.42, 1.98, 0.02], 0.016, SOLID, {...o, line: 0.8})
    k.ball(0.035, PALE, 0.86, 1.62, -0.35, {...o, line: 0.8})
    k.add(new THREE.CylinderGeometry(0.05, 0.16, 0.2, 24), SOLID, 0.38, 1.93, 0.05, {...o, rz: -0.3})
    k.ball(0.06, k.glow('#ffffff', 1.25), 0.35, 1.84, 0.06, {...o, outline: false, cast: false})
  }, desk)
  k.batch(() => {
    const o = {parent: board, line: 1}
    k.rbox(1.45, 0.045, 1.02, SOLID, 0, 0, 0, o)
    k.add(new THREE.PlaneGeometry(1.3, 0.88).rotateX(-PI / 2), sheet, 0, 0.026, -0.01, {...o, outline: false, cast: false, receive: true})
    k.rbox(1.45, 0.05, 0.06, DEEP, 0, 0.03, 0.5, o)
    // The sliding rule, a set square standing on it, and a pair of compasses.
    k.box(1.4, 0.014, 0.06, PALE, 0, 0.04, 0.3, {...o, line: 0.7})
    k.add(setSquare(0.3, 0.42, 0.01).rotateX(-PI / 2), PALE, 0.2, 0.035, 0.26, {...o, line: 0.6})
    const [px, pz] = [-0.32, -0.12]
    k.limb([px, 0.4, pz], [px - 0.09, 0.04, pz], 0.011, WHITE, {...o, line: 0.5})
    k.limb([px, 0.4, pz], [px + 0.13, 0.04, pz + 0.02], 0.011, WHITE, {...o, line: 0.5})
    k.cyl(0.024, 0.024, 0.03, SOLID, px, 0.41, pz, {...o, rx: PI / 2, line: 0.5})
    k.cyl(0.008, 0.008, 0.07, SOLID, px, 0.46, pz, {...o, line: 0.4})
    k.box(0.12, 0.008, 0.008, wire, px + 0.02, 0.2, pz, {...o, outline: false, cast: false})
  }, board)
}

/** A plan chest under the title block, with the day's drawings on top. */
const buildChest = (k: Kit) => {
  const chest = new THREE.Group()
  chest.position.set(4.3, 0, -0.2)
  chest.rotation.y = -PI / 2 + 0.12
  k.root.add(chest)
  k.batch(() => {
    const o = {parent: chest, line: 1.1}
    const small = {...o, line: 0.7, cast: false}
    k.rbox(1.6, 0.1, 0.86, DEEP, 0, 0.07, 0, o)
    k.box(1.54, 0.72, 0.8, SOLID, 0, 0.48, 0, o)
    k.rbox(1.64, 0.05, 0.9, PALE, 0, 0.865, 0, o)
    for (let i = 0; i < 6; i++) {
      const y = 0.18 + i * 0.118
      k.box(1.44, 0.1, 0.02, DEEP, 0, y, 0.405, {...small, line: 0.6})
      for (const side of [-1, 1]) k.add(new THREE.TorusGeometry(0.034, 0.008, 8, 14, PI), WHITE, side * 0.42, y + 0.004, 0.42, {...small, rz: PI, line: 0.4})
      k.box(0.16, 0.045, 0.012, WHITE, 0, y, 0.42, {...small, line: 0.4})
    }
    for (let i = 0; i < 4; i++) k.box(0.74, 0.008, 0.52, i % 2 ? PALE : WHITE, -0.28 + i * 0.01, 0.898 + i * 0.012, 0.05, {...small, ry: 0.05 - i * 0.05, line: 0.4})
    for (const [x, z, y] of [[0.36, -0.12, 0.945], [0.36, 0.0, 0.945], [0.36, -0.06, 1.045]]) {
      k.cyl(0.055, 0.055, 0.78, y > 1 ? WHITE : PALE, x, y, z, {...o, rz: PI / 2, ry: 0.25, line: 0.8})
      k.cyl(0.03, 0.03, 0.79, DEEP, x, y, z, {...o, rz: PI / 2, ry: 0.25, outline: false, cast: false})
    }
    // Solids to draw from: the cone, the ball and the cube every student starts with, on one small stand.
    k.rbox(0.62, 0.04, 0.22, DEEP, -0.4, 0.96, -0.24, small)
    k.cone(0.085, 0.24, PALE, -0.6, 1.1, -0.24, {...o, line: 0.7, seg: 24})
    k.ball(0.085, SOLID, -0.4, 1.065, -0.24, {...o, line: 0.7})
    k.box(0.14, 0.14, 0.14, PALE, -0.2, 1.05, -0.24, {...o, ry: 0.5, line: 0.7})
  }, chest)
}

/** Scale marks along the rail, like the edge of a ruler, and drawing tools within the player's reach. */
const dressTable = (k: Kit) => {
  const edge = edgeOf('half')
  const marks: number[] = []
  let run = 0
  let count = 0
  edge.forEach((p, i) => {
    const next = edge[(i + 1) % edge.length]
    const length = Math.hypot(next.x - p.x, next.z - p.z)
    for (; count * 0.025 < run + length; count++) {
      const s = (count * 0.025 - run) / length
      const [x, z] = [p.x + (next.x - p.x) * s, p.z + (next.z - p.z) * s]
      // The dealer's side is a plain edge.
      if (p.nz < -0.5) continue
      const long = count % 10 === 0 ? 0.052 : count % 2 ? 0.014 : 0.026
      const half = count % 10 === 0 ? 0.0022 : 0.0013
      const at = (out: number, side: number) => {
        // Follow the padding, which falls away on both sides of its middle.
        const across = Math.min(0.99, Math.abs(out + RAIL / 2) / (RAIL / 2))
        const y = TOP - 0.014 + 0.044 * (1 - across ** 2.5) ** 0.4 + 0.0016
        return [x + p.nx * out - p.nz * side * half, y, z + p.nz * out + p.nx * side * half]
      }
      const steps = 4
      for (let j = 0; j < steps; j++) {
        const [a, b] = [-0.098 + (long * j) / steps, -0.098 + (long * (j + 1)) / steps]
        const [p1, p2, p3, p4] = [at(a, -1), at(a, 1), at(b, 1), at(b, -1)]
        marks.push(...p1, ...p2, ...p3, ...p1, ...p3, ...p4)
      }
    }
    run += length
  })
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(marks, 3))
  geometry.computeVertexNormals()
  const line = k.glow(WHITE, 0.95)
  line.side = THREE.DoubleSide
  k.batch(() => {
    k.add(geometry, line, 0, 0, 0, {parent: k.table, outline: false, cast: false})
    const o = {parent: k.table, line: 0.5}
    // A set square, a pencil and a rubber, clear of the rail and of the widest hand.
    k.add(setSquare(0.17, 0.25, 0.006).rotateX(-PI / 2), MID, 0.555, TOP + 0.005, 0.055, {...o, ry: -0.25})
    const pencil = new THREE.Group()
    pencil.position.set(0.85, TOP + 0.012, -0.03)
    pencil.rotation.set(0, 0.5, PI / 2)
    k.table!.add(pencil)
    const p = {parent: pencil, line: 0.45, seg: 6}
    k.cyl(0.0095, 0.0095, 0.2, SOLID, 0, 0, 0, p)
    k.cyl(0.0095, 0.0025, 0.03, WHITE, 0, -0.115, 0, p)
    k.cyl(0.01, 0.01, 0.02, WHITE, 0, 0.11, 0, p)
    k.rbox(0.07, 0.022, 0.035, PALE, 0.95, TOP + 0.013, -0.2, {...o, ry: 0.5})
    k.foot([0.066, 0.031], 0.95, TOP, -0.2, {...o, ry: 0.5})
  }, k.table)
}

/** The peak of an eyeshade: a thin sheet that bends round the brow, highest in the middle. Its inner edge ends inside the head. */
const eyeshade = (): THREE.BufferGeometry => {
  const [across, rows] = [28, 5]
  const point = (i: number, j: number, under: boolean): Vec => {
    const t = (i / across) * 2 - 1
    const a = t * PI * 0.38
    // The brow is nearly square, the front edge round. They meet inside the head's front corners, steeply:
    // a tip that skims the side of the head breaks its ink line into crumbs.
    const out = (j / rows) * Math.sqrt(Math.max(0, 1 - t * t))
    const brow = [0.138 * Math.sign(t) * Math.abs(Math.sin(a)) ** 0.6, 0.122 * Math.cos(a) ** 0.6]
    const x = brow[0] + (0.195 * Math.sin(a) - brow[0]) * out
    const z = brow[1] + (0.33 * Math.cos(a) - brow[1]) * out
    return [x, -0.055 * out - 0.022 * t * t - (under ? 0.007 : 0), z]
  }
  const positions: number[] = []
  const index: number[] = []
  // The top, the underside and the front edge each have corners of their own, which keeps the edge sharp.
  const patch = (rowCount: number, at: (i: number, j: number) => Vec) => {
    const start = positions.length / 3
    for (let j = 0; j <= rowCount; j++) for (let i = 0; i <= across; i++) positions.push(...at(i, j))
    for (let j = 0; j < rowCount; j++) {
      for (let i = 0; i < across; i++) {
        const a = start + j * (across + 1) + i
        const b = a + across + 1
        index.push(a, b, a + 1, b, b + 1, a + 1)
      }
    }
  }
  patch(rows, (i, j) => point(i, j, false))
  patch(rows, (i, j) => point(i, rows - j, true))
  patch(1, (i, j) => point(i, rows, j === 1))
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return geometry
}

/** The dealer is item 1: a draughtsman's eyeshade, a pencil behind the ear, and the marks of a drawing on every joint. */
const dressDealer = (k: Kit, wire: THREE.Material) => {
  const {head, body, arms} = k.dealer!
  const thin = {outline: false, cast: false}
  const mark = (parent: THREE.Object3D, x: number, y: number, z: number, r: number, ry = 0) => {
    k.add(new THREE.TorusGeometry(r, 0.0032, 6, 28), wire, x, y, z, {...thin, parent, ry})
    k.box(r * 3, 0.0045, 0.0045, wire, x, y, z, {...thin, parent, ry})
    k.box(0.0045, r * 3, 0.0045, wire, x, y, z, {...thin, parent, ry})
  }
  k.batch(() => {
    const o = {parent: head, line: 0.6}
    k.add(loft([[0.11, 0.161, 0.146], [0.132, 0.161, 0.146]], {power: 6, seg: 48, steps: 1}), DEEP, 0, 0, 0, {...o, cast: false})
    // High enough to pass over the corners of the screen's frame.
    k.add(eyeshade(), MID, 0, 0.132, 0, {...o, cast: false})
    // The pencil leans out from behind the ear, so that its point shows beside the head.
    const pencil = new THREE.Group()
    pencil.position.set(-0.2, 0.085, 0.0)
    pencil.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-0.5, 0.5, 0.6).normalize())
    head.add(pencil)
    const p = {parent: pencil, line: 0.4, seg: 6, cast: false}
    k.cyl(0.0105, 0.0105, 0.15, WHITE, 0, 0, 0, p)
    k.cyl(0.003, 0.0105, 0.034, SOLID, 0, 0.092, 0, p)
  }, head)
  k.batch(() => {
    // The breast lamp stands on a stem in front of the lapel, which would otherwise cut it in half.
    const lamp = {parent: body, rx: PI / 2, cast: false}
    const chest = chestOf(k.def.dealer)(-0.17, 1.2)
    k.cyl(0.028, 0.028, 0.05, DEEP, -0.17, 1.2, chest + 0.018, {...lamp, line: 0.45})
    k.cyl(0.017, 0.017, 0.006, wire, -0.17, 1.2, chest + 0.045, {...lamp, outline: false})
    // The centre line runs down the waistcoat between its buttons, and a tag gives the part number.
    for (let i = 0; i < 9; i++) k.box(0.0045, i % 2 ? 0.008 : 0.026, 0.004, wire, -0.05, 1.07 - i * 0.026, 0.142, {...thin, parent: body})
    for (let i = 0; i < 9; i++) k.box(0.0045, i % 2 ? 0.008 : 0.026, 0.004, wire, 0.05, 1.07 - i * 0.026, 0.142, {...thin, parent: body})
  }, body)
  k.batch(() => {
    for (const side of [-1, 1]) {
      mark(arms, side * 0.275, 1.305, 0.084, 0.034, side * 0.2)
      // In front of the elbow, and high enough for the forearm to leave the whole ring in view.
      mark(arms, side * 0.45, 1.014, 0.405, 0.023, side * -0.18)
    }
  }, arms)
}

/** Notes standing in the air beside the things they name. */
const buildNotes = (k: Kit, wire: THREE.Material) => {
  const note = (number: string, title: string, under: string, x: number, y: number, z: number, wide: number, target: Vec, left = false) => {
    const canvas = document.createElement('canvas')
    canvas.width = 640
    canvas.height = 160
    const c = canvas.getContext('2d')!
    const at = left ? 560 : 80
    const tag = 190 + Math.max(title.length * 37, under.length * 25)
    // A tag of plain paper keeps the words clear of whatever is behind them.
    c.fillStyle = '#143a7c'
    c.beginPath()
    c.roundRect(left ? 640 - 10 - tag : 10, 8, tag, 144, 72)
    c.fill()
    c.strokeStyle = ink(1)
    c.lineWidth = 4
    c.stroke()
    ring(c, at, 80, 58, 7, 1)
    text(c, number, at, 85, 84, {align: 'center', bold: true, alpha: 1})
    const [words, align] = left ? [478, 'right' as const] : [162, 'left' as const]
    text(c, title, words, 52, 66, {bold: true, alpha: 1, align})
    text(c, under, words, 116, 44, {alpha: 1, align})
    const map = new THREE.CanvasTexture(canvas)
    map.colorSpace = THREE.SRGBColorSpace
    map.anisotropy = 16
    const material = new THREE.MeshBasicMaterial({map, transparent: true, depthWrite: false, color: '#f0f0f0'})
    k.add(new THREE.PlaneGeometry(wide, wide / 4), material, x, y, z, {outline: false, cast: false})
    // The leader starts at the balloon's rim.
    const middle = new THREE.Vector3(x + (at / 640 - 0.5) * wide, y, z)
    const end = new THREE.Vector3(...target)
    const start = middle.clone().add(end.clone().sub(middle).setLength((61 / 640) * wide))
    k.batch(() => {
      k.limb([start.x, start.y, start.z], target, 0.0026, wire)
      k.ball(0.011, wire, ...target, {outline: false, cast: false})
    })
  }
  note('1', 'DEALER', 'AUTOMATIC', 0.76, 1.86, -1.5, 0.62, [0.312, 1.342, -1.495])
  note('2', 'SHOE', '6 DECKS', 1.18, 1.1, -0.62, 0.42, [0.84, 1.03, -0.58])
  note('3', 'CHIPS', '5 VALUES', -1.3, 1.03, -0.62, 0.42, [-0.95, 0.9, -0.6], true)

  // The dealer's height, measured off at his side.
  const [x, z, low, high] = [-0.6, -1.6, 0.84, 1.84]
  k.batch(() => {
    const thin = {outline: false, cast: false}
    k.box(0.006, high - low, 0.006, wire, x, (low + high) / 2, z, thin)
    for (const [y, turn] of [[low, PI], [high, 0]]) {
      k.box(0.09, 0.006, 0.006, wire, x, y, z, thin)
      k.cone(0.014, 0.06, wire, x, y - Math.cos(turn) * 0.03, z, {...thin, rx: turn, seg: 8})
    }
    // From the gears' balloon on the wall to the rim of the big wheel, which is solid all the way round.
    const [gear] = GEARS
    const rim: Vec = [gear.x - 0.08, gear.y + 0.915, BACK + 0.63]
    const from = new THREE.Vector3(GEAR_NOTE[0], GEAR_NOTE[1], BACK + 0.01)
    from.add(new THREE.Vector3(rim[0], rim[1], from.z).sub(from).setLength(0.13))
    k.limb([from.x, from.y, from.z], rim, 0.005, wire)
    k.ball(0.03, wire, ...rim, thin)
    // A broken line carries the measurement across to the top of his head.
    for (let i = 0; i < 5; i++) k.box(0.05, 0.004, 0.004, wire, x + 0.1 + i * 0.08, high, z, thin)
  })
}

export const blueprintRoom: SceneDef = {
  ...base,
  name: 'Blueprint Room',
  mood: 'The game as a technical drawing. White lines on blue, nothing but structure.',
  sky: [PAPER, PAPER, PAPER],
  fog: [PAPER, 0.008],
  hemi: ['#f4f8ff', '#9db8e6', 0.95],
  // Daylight from the tall window on the left.
  key: {color: '#ffffff', power: 2.2, pos: SUN, area: 9},
  bloom: [0.12, 0.3, 1],
  steps: 3,
  floor: 0.4,
  outline: [WHITE, 0.0085],
  table: {
    shape: 'half',
    felt: '#1a4690',
    rim: SOLID,
    leg: DEEP,
    line: WHITE,
    trim: PALE,
    chips: ['#2f69bf', '#7ba8e6', '#123472', '#4f88d8', '#a9c8f4'],
    chipMark: '#eef4ff',
    shoe: '#2f69bf',
    tray: '#1f55a8',
    words: ['BLACKJACK', 'PAYS 3 TO 2'],
    paint: c => {
      // One unit is a millimetre here, so the pen's centimetre widths are scaled up.
      for (let i = -14; i <= 14; i++) path(c, [[i * 100 + 50, -1000], [i * 100 + 50, 500]], 2, 0.12)
      for (let i = -10; i <= 5; i++) path(c, [[-1500, i * 100 + 50], [1500, i * 100 + 50]], 2, 0.12)
      c.save()
      c.setLineDash([60, 16, 12, 16])
      path(c, [[0, -1000], [0, -240]], 3, 0.7)
      path(c, [[0, -66], [0, 500]], 3, 0.7)
      path(c, [[-1400, -350], [1400, -350]], 3, 0.6)
      c.setLineDash([26, 18])
      // The foot of the pedestal, hidden under the top.
      c.strokeStyle = ink(0.6)
      c.lineWidth = 4
      c.beginPath()
      c.ellipse(0, -350, 553, 410, 0, 0, PI * 2)
      c.stroke()
      c.restore()
      measure(c, [-420, 298], [420, 298], '840', 38, 0.9)
      // How far the edge is from the centre it was struck from.
      const a = 1.13
      const [x, y] = [Math.sin(a), Math.cos(a)]
      path(c, [[x * 800, -900 + y * 800], [x * 1285, -900 + y * 1285]], 3.5, 0.85)
      c.save()
      c.translate(x * 1180, -900 + y * 1180)
      c.rotate(PI / 2 - a)
      text(c, 'R1450', -20, -44, 68, {align: 'center', alpha: 0.9})
      c.restore()
      text(c, 'Ø144', 74, -280, 46, {alpha: 0.9})
    },
  },
  dealer: {
    head: 'robot',
    hat: 'none',
    skin: SOLID,
    cloth: '#1f55a8',
    accent: '#3f7bd0',
    tie: '#173f86',
    hair: WHITE,
    eye: '#ffffff',
    expression: 'calm',
    neck: 'tie',
    shirt: WHITE,
    metal: '#eef4ff',
  },
  cardBack: '#1c4c9a',
  // The construction of a hexagon: a circle, its centre lines and the six sides. The usual rays are mixed
  // with the card's cream, which turns blue to lavender, so this lays bluer ones and the frame over them.
  cardArt: c => {
    const line = c.strokeStyle
    c.save()
    c.beginPath()
    c.roundRect(-222, -326, 444, 652, 18)
    c.fillStyle = PAPER
    c.fill()
    c.clip()
    c.fillStyle = '#3569bb'
    for (let i = 0; i < 24; i += 2) {
      c.beginPath()
      c.moveTo(0, 0)
      for (const step of [0, 1]) c.lineTo(Math.cos(((i + step) / 24) * PI * 2) * 500, Math.sin(((i + step) / 24) * PI * 2) * 500)
      c.fill()
    }
    c.restore()
    c.strokeStyle = line
    c.lineWidth = 8
    c.beginPath()
    c.roundRect(-202, -306, 404, 612, 10)
    c.stroke()
    c.beginPath()
    c.arc(0, 0, 152, 0, PI * 2)
    c.fillStyle = PAPER
    c.fill()
    c.stroke()
    c.lineWidth = 15
    c.beginPath()
    for (let i = 0; i < 6; i++) c.lineTo(Math.cos((i / 6) * PI * 2) * 112, Math.sin((i / 6) * PI * 2) * 112)
    c.closePath()
    c.stroke()
    c.lineWidth = 8
    c.setLineDash([40, 16, 10, 16])
    c.beginPath()
    c.moveTo(-180, 0)
    c.lineTo(180, 0)
    c.moveTo(0, -270)
    c.lineTo(0, 270)
    c.stroke()
    c.setLineDash([])
  },
  build: k => {
    const wire = buildRoom(k)
    buildGears(k)
    buildChip(k, wire)
    buildBoard(k, wire)
    buildChest(k)
    dressTable(k)
    dressDealer(k, wire)
    buildNotes(k, wire)
  },
}
