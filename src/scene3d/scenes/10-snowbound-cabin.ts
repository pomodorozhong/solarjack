import * as THREE from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import type {Col, Kit, Opt, SceneDef, Vec} from '../kit.ts'
import {RAIL, TOP} from '../layout.ts'
import {sleeveOf} from '../dealer.ts'
import {frontOf, loft, ribbon, tube, type Ring} from '../shapes.ts'
import {edgeOf} from '../table.ts'
import {PI, base} from './props.ts'

// Fire against ice: honey logs and an ember-lit hearth on the right, a blue storm at the window on the left.
const LOGS = ['#b98048', '#a9713c', '#9c6635']
const BOARDS = ['#8f6238', '#83582f', '#9b6c40']
const STONES = ['#8d8880', '#7b7770', '#9c948a', '#6d6b69']
const DARK = '#4a2f1c'
const IRON = '#37363c'
const CREAM = '#efe3c8'
const PINE = '#2f5d4a'
const EMBER = '#b8402c'
const ICE = '#5f8cb4'
const INK = '#1c1216'

// The room, wall face to wall face, and the storm window in its back wall.
const [SIDE, BACK, ROOF] = [4.5, -3.85, 3.05]
const PANE = {left: -2.75, right: 1.25, low: 1.08, high: 2.52}

const plain = {outline: false, cast: false}

/** A group standing in the room, so a piece of furniture can be built round its own middle. */
const spot = (k: Kit, x: number, y: number, z: number, ry = 0) => {
  const g = new THREE.Group()
  g.position.set(x, y, z)
  g.rotation.y = ry
  k.root.add(g)
  return g
}

/** A block with one bevel on each edge: a chipped stone or a sawn timber, at a fifth of the triangles of `rbox`. */
const block = (k: Kit, w: number, h: number, d: number, c: Col, x: number, y: number, z: number, o: Opt = {}) =>
  k.add(new RoundedBoxGeometry(w, h, d, 1, Math.min(w, h, d) * 0.16), c, x, y, z, o)

/** A rivet, a nail head, a berry: too small to need a smooth ball. */
const bead = (k: Kit, r: number, c: Col, x: number, y: number, z: number, o: Opt = {}) =>
  k.add(new THREE.SphereGeometry(r, 10, 7), c, x, y, z, o)

/** A picture painted on a canvas, `per` pixels to the metre with 0,0 in the middle. */
const painting = (w: number, h: number, per: number, paint: (c: CanvasRenderingContext2D) => void) => {
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(w * per)
  canvas.height = Math.round(h * per)
  const c = canvas.getContext('2d')!
  c.translate(canvas.width / 2, canvas.height / 2)
  c.scale(per, per)
  paint(c)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  return map
}

/** A six-armed snowflake, drawn with the pen already set. */
const flake = (c: CanvasRenderingContext2D, x: number, y: number, r: number) => {
  c.save()
  c.translate(x, y)
  c.beginPath()
  for (let i = 0; i < 6; i++) {
    c.rotate(PI / 3)
    c.moveTo(0, 0)
    c.lineTo(0, -r)
    for (const [at, reach] of [[0.42, 0.26], [0.68, 0.2]]) {
      c.moveTo(-r * reach, -r * (at + reach * 0.7))
      c.lineTo(0, -r * at)
      c.lineTo(r * reach, -r * (at + reach * 0.7))
    }
  }
  c.stroke()
  c.restore()
}

// --- The room ------------------------------------------------------------------

const room = (k: Kit) => {
  // Floorboards over a dark bed, which shows as the gaps between them.
  k.box(SIDE * 2 + 0.6, 0.04, 8, '#2e1d13', 0, -0.05, -0.6, plain)
  for (let i = 0; i < 32; i++) {
    const x = -SIDE + 0.14 + i * 0.29
    let z = -4.1 - k.rand() * 1.4
    while (z < 3) {
      const length = 1.7 + k.rand() * 1.5
      k.box(0.276, 0.04, length - 0.014, BOARDS[Math.floor(k.rand() * 3)], x, -0.02, z + length / 2, plain)
      for (const s of [-0.07, 0.07]) k.cyl(0.008, 0.008, 0.002, '#2e1d13', x + s, 0.001, z + 0.05, {...plain, seg: 6})
      z += length
    }
  }

  // Log walls with pale chinking between the logs.
  const log = (length: number, x: number, y: number, z: number, along: 'x' | 'z', i: number) => {
    k.cyl(0.155, 0.155, length, LOGS[i % 3], x, y, z, {...(along === 'x' ? {rz: PI / 2} : {rx: PI / 2}), seg: 14, line: 0.7})
    // A few splits in the wood, and now and then a knot.
    for (let n = 0; n < length * 0.7; n++) {
      const at = (k.rand() - 0.5) * (length - 0.6)
      const up = (k.rand() - 0.3) * 0.14
      const out = Math.sqrt(0.155 ** 2 - up ** 2) + 0.001
      const long = 0.12 + k.rand() * 0.35
      if (along === 'x') k.box(long, 0.007, 0.004, DARK, x + at, y + up, z + out, plain)
      else k.box(0.004, 0.007, long, DARK, x - Math.sign(x) * out, y + up, z + at, plain)
    }
  }
  for (const s of [-1, 1]) k.box(0.1, ROOF, 8, '#c9b48c', s * (SIDE + 0.12), ROOF / 2, -0.6, plain)
  const wallZ = BACK - 0.155
  const {left, right, low, high} = PANE
  k.box(left + SIDE + 0.3, ROOF, 0.1, '#c9b48c', (left - SIDE - 0.3) / 2, ROOF / 2, wallZ + 0.03, plain)
  k.box(SIDE + 0.3 - right, ROOF, 0.1, '#c9b48c', (right + SIDE + 0.3) / 2, ROOF / 2, wallZ + 0.03, plain)
  k.box(right - left, low, 0.1, '#c9b48c', (left + right) / 2, low / 2, wallZ + 0.03, plain)
  k.box(right - left, ROOF - high, 0.1, '#c9b48c', (left + right) / 2, (ROOF + high) / 2, wallZ + 0.03, plain)
  for (let i = 0; i < 10; i++) {
    const y = 0.15 + i * 0.318
    if (y > low - 0.1 && y < high + 0.1) {
      // They stop short of the opening, so their ends stay hidden behind the frame.
      log(left + SIDE, (left - SIDE - 0.4) / 2, y, wallZ, 'x', i)
      log(SIDE - right, (right + SIDE + 0.4) / 2, y, wallZ, 'x', i)
    } else log(SIDE * 2 + 0.4, 0, y, wallZ, 'x', i)
    for (const s of [-1, 1]) log(8, s * (SIDE + 0.155), y, -0.6, 'z', i + 1)
  }
  for (const s of [-1, 1]) k.cyl(0.13, 0.13, ROOF, LOGS[2], s * (SIDE - 0.04), ROOF / 2, BACK + 0.04, {seg: 12})

  // Skirting boards close the joint between the lowest log and the floor.
  for (const s of [-1, 1]) block(k, 0.09, 0.09, 6.6, DARK, s * (SIDE - 0.03), 0.057, -0.6, {line: 0.6})
  block(k, SIDE * 2, 0.09, 0.09, DARK, 0, 0.057, BACK + 0.03, {line: 0.6})

  // A low plank ceiling on heavy round beams.
  for (let i = 0; i < 26; i++) k.box(0.345, 0.05, 8, BOARDS[(i * 2) % 3], -SIDE + 0.17 + i * 0.36, ROOF + 0.03, -0.6, plain)
  k.box(SIDE * 2 + 0.6, 0.04, 8, '#2e1d13', 0, ROOF + 0.08, -0.6, plain)
  for (let i = 0; i < 5; i++) {
    const z = -3.1 + i * 1.15
    k.cyl(0.13, 0.13, SIDE * 2 + 0.1, LOGS[2], 0, ROOF - 0.12, z, {rz: PI / 2, seg: 12, cast: false})
    for (const x of [-2.6, 2.6]) k.cyl(0.137, 0.137, 0.07, IRON, x, ROOF - 0.12, z, {rz: PI / 2, seg: 16, line: 0.5, cast: false})
  }
}

// --- The storm outside -----------------------------------------------------------

const storm = (k: Kit) => {
  // Dusk over a pine forest, in flat bands that fade with distance.
  const wide = 20
  const tall = 8
  const map = painting(wide, tall, 100, c => {
    const bands = ['#1d2c4c', '#253860', '#304872', '#3d5884', '#4d6a96']
    bands.forEach((band, i) => {
      c.fillStyle = band
      c.beginPath()
      c.moveTo(-wide / 2, tall / 2)
      for (let x = -wide / 2; x <= wide / 2; x += 0.25) c.lineTo(x, -4 + i * 0.95 + Math.sin(x * 0.7 + i * 2) * 0.16 + Math.sin(x * 1.9 + i) * 0.07)
      c.lineTo(wide / 2, tall / 2)
      c.fill()
    })
    const rows: [string, number, number, number][] = [['#3a5480', 0.9, 1.9, 0.62], ['#2a4068', 1.4, 2.7, 0.95], ['#1b2b4a', 2.2, 3.7, 1.55]]
    for (const [tone, ground, high, step] of rows) {
      c.fillStyle = tone
      for (let x = -wide / 2; x < wide / 2; x += step * (0.7 + k.rand() * 0.6)) {
        const h = high * (0.65 + k.rand() * 0.5)
        c.beginPath()
        c.moveTo(x, ground - h)
        for (const side of [1, -1]) {
          const tiers = side > 0 ? [1, 2, 3, 4] : [4, 3, 2, 1]
          for (const t of tiers) {
            const out: [number, number] = [x + side * h * 0.075 * t, ground - h + h * 0.24 * t]
            const nook: [number, number] = [x + side * h * 0.04 * t, ground - h + h * 0.23 * t]
            for (const [px, py] of side > 0 ? [out, nook] : [nook, out]) c.lineTo(px, py)
          }
        }
        c.fill()
      }
      c.fillRect(-wide / 2, ground - 0.1, wide, 4)
    }
  })
  k.add(new THREE.PlaneGeometry(wide, tall), new THREE.MeshBasicMaterial({map, fog: false}), -0.5, 1.7, -9.5, plain)

  // Snow has drifted up against the glass: a shaded bank with a paler crest behind.
  const bank = (c: Col, z: number, lift: number, swing: number) => {
    const shape = new THREE.Shape()
    shape.moveTo(PANE.left - 0.4, 0)
    for (let i = 0; i <= 48; i++) {
      const x = PANE.left - 0.4 + (i / 48) * 4.8
      shape.lineTo(x, 1.2 + lift + 0.17 * Math.sin(x * 1.25 + swing) + 0.05 * Math.sin(x * 3.1 + swing))
    }
    shape.lineTo(PANE.right + 0.4, 0)
    k.add(new THREE.ShapeGeometry(shape), k.glow(c, 1, {fog: false}), 0, 0, z, plain)
  }
  bank('#c3d4ee', -4.62, 0.12, 2.5)
  bank('#8ea9d2', -4.5, 0.04, 2.7)

  const middle = (PANE.left + PANE.right) / 2
  // Three depths of driven snow: haze, flakes, and streaks close to the glass.
  k.particles(480, '#b9cbe8', 0.055, [middle, 1.9, -7.2], [9, 4, 3], [-3.4, -1.3, 0], {fog: false})
  k.particles(340, '#e6eefc', 0.055, [middle, 1.9, -5.4], [7, 3.2, 1.2], [-4.6, -1.7, 0], {sway: 0.7, fog: false})
  k.particles(260, '#ffffff', 0.36, [middle, 1.9, -4.9], [6, 3, 0.5], [-6.5, -2.3, 0], {fog: false, sprite: 'streak', opacity: 0.8})
  k.particles(26, '#9fb6da', 2.4, [middle, 1.8, -6], [11, 2.6, 1.4], [-3.8, -0.3, 0], {fog: false, sprite: 'puff', opacity: 0.3})
}

const window10 = (k: Kit) => {
  const {left, right, low, high} = PANE
  const middle = (left + right) / 2
  const [w, h] = [right - left, high - low]
  const z = BACK + 0.02
  for (const x of [left - 0.03, right + 0.03]) k.rbox(0.16, h + 0.3, 0.2, DARK, x, (low + high) / 2, z)
  k.rbox(w + 0.36, 0.17, 0.22, DARK, middle, high + 0.05, z)
  k.rbox(w + 0.5, 0.09, 0.42, LOGS[1], middle, low - 0.04, z + 0.1)
  for (const x of [left + 1, left + 2, left + 3]) k.rbox(0.07, h, 0.07, DARK, x, (low + high) / 2, z - 0.1, {line: 0.7, cast: false})
  k.rbox(w, 0.07, 0.07, DARK, middle, 1.62, z - 0.1, {line: 0.7, cast: false})
  // Icicles along the eaves.
  for (let i = 0; i < 17; i++) {
    const long = 0.1 + k.rand() * 0.22
    k.cone(0.022 + long * 0.05, long, k.glow('#cfe2f8', 0.95, {fog: false}), left + 0.12 + i * 0.235 + k.rand() * 0.08, high - long / 2, z - 0.3, {rx: PI, seg: 6, ...plain})
  }
  // Frost creeping in from the corners of each pane.
  const map = painting(w, h, 256, c => {
    c.lineCap = 'round'
    const bar = low + h / 2 - 1.62
    for (let i = 0; i < 4; i++) {
      for (const [top, bottom] of [[-h / 2, bar], [bar, h / 2]]) {
        for (const [x, sx] of [[-w / 2 + i * (w / 4), 1], [-w / 2 + (i + 1) * (w / 4), -1]]) {
          for (const [y, sy] of [[top, 1], [bottom, -1]]) {
            const r = (sy < 0 ? 0.25 : 0.16) * (0.8 + k.rand() * 0.5)
            c.save()
            c.translate(x, y)
            c.scale(sx, sy)
            c.fillStyle = 'rgba(214,230,250,0.55)'
            c.beginPath()
            c.moveTo(0, 0)
            for (let n = 0; n <= 14; n++) {
              const a = (n / 14) * (PI / 2)
              const reach = r * (n % 2 ? 0.62 : 1) * (0.8 + k.rand() * 0.35)
              c.lineTo(Math.cos(a) * reach, Math.sin(a) * reach)
            }
            c.fill()
            c.strokeStyle = 'rgba(244,250,255,0.9)'
            c.lineWidth = 0.007
            c.beginPath()
            for (const a of [0.3, 0.78, 1.26]) {
              const [dx, dy] = [Math.cos(a), Math.sin(a)]
              c.moveTo(0, 0)
              c.lineTo(dx * r, dy * r)
              for (const t of [0.4, 0.62, 0.82]) for (const turn of [-0.7, 0.7]) {
                c.moveTo(dx * r * t, dy * r * t)
                c.lineTo(dx * r * t + Math.cos(a + turn) * r * 0.2, dy * r * t + Math.sin(a + turn) * r * 0.2)
              }
            }
            c.stroke()
            c.restore()
          }
        }
      }
    }
  })
  k.add(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({map, transparent: true, depthWrite: false, fog: false}), middle, (low + high) / 2, z - 0.12, plain)

  // Short woollen curtains, gathered at each side in soft folds.
  k.limb([left - 0.35, high + 0.1, z + 0.2], [right + 0.35, high + 0.1, z + 0.2], 0.018, IRON, {line: 0.6})
  for (const [from, way] of [[left - 0.26, 1], [right + 0.26, -1]]) {
    for (let i = 0; i < 5; i++) {
      const x = from + way * i * 0.095
      const fold: Vec[] = [[x, high + 0.07, z + 0.2], [x - way * i * 0.012, 1.95, z + 0.21], [x - way * i * 0.02, low + 0.12, z + 0.2]]
      k.add(tube(fold, [0.036, 0.055, 0.06], 10, 4), EMBER, 0, 0, 0, {line: 0.6})
      for (const y of [low + 0.2, low + 0.27]) k.cyl(0.063, 0.063, 0.025, CREAM, x - way * i * 0.019, y, z + 0.2, {...plain, seg: 14})
    }
  }

  // On the sill: a candle lantern against the dark, a potted fir and a stack of books.
  const sill = low + 0.005
  const [lx, lz] = [-2.02, z + 0.17]
  for (const y of [0.02, 0.27]) k.cyl(0.075, 0.085, 0.03, IRON, lx, sill + y, lz, {seg: 12, line: 0.6})
  k.cone(0.075, 0.07, IRON, lx, sill + 0.32, lz, {seg: 12, line: 0.6})
  k.add(new THREE.TorusGeometry(0.035, 0.007, 6, 16), IRON, lx, sill + 0.385, lz, {line: 0.5})
  k.cyl(0.055, 0.055, 0.22, k.glow('#d9822e', 0.85), lx, sill + 0.145, lz, {...plain, seg: 10})
  k.add(loft([[0.05, 0.016, 0.016], [0.09, 0.024, 0.024], [0.13, 0.013, 0.013], [0.17, 0.002, 0.002]], {power: 2, seg: 10}), k.glow('#ffd58a', 2.4), lx, sill + 0.02, lz + 0.045, plain)
  for (let i = 0; i < 4; i++) k.cyl(0.006, 0.006, 0.24, IRON, lx + Math.cos(i * PI / 2 + 0.6) * 0.066, sill + 0.145, lz + Math.sin(i * PI / 2 + 0.6) * 0.066, {seg: 6, line: 0.4})
  k.cyl(0.075, 0.055, 0.12, EMBER, 0.78, sill + 0.06, lz, {seg: 14, line: 0.6})
  for (let i = 0; i < 4; i++) k.cone(0.115 - i * 0.024, 0.13, i % 2 ? '#3f7a5c' : PINE, 0.78, sill + 0.18 + i * 0.075, lz, {seg: 9, line: 0.5})
  ;[[0.3, EMBER], [0.26, ICE], [0.28, CREAM]].forEach(([wide, c], i) => k.rbox(wide as number, 0.045, 0.19, c, -1.5, sill + 0.025 + i * 0.047, lz, {ry: i * 0.14 - 0.1, line: 0.5}))
}

// --- The hearth --------------------------------------------------------------------

const hearth = (k: Kit) => {
  // It stands across the corner, so the fire can be seen from the seat.
  const g = spot(k, 2.95, 0, -2.85, -0.62)
  const o = {parent: g}
  const small = {...o, line: 0.5}
  const slab = 0.3
  const [half, wide, arch] = [0.56, 1.08, 1.08]
  k.batch(() => {
    // Mortar behind the stones: two piers and the breast above, with an open mouth between them.
    const mortar = '#4b4744'
    for (const s of [-1, 1]) k.box(wide - half, arch + 0.2, 0.75, mortar, s * (wide + half) / 2, (arch + 0.2) / 2, -0.4, o)
    k.box(wide * 2, 0.45, 0.75, mortar, 0, arch + 0.325, -0.4, o)
    k.box(1.7, ROOF - 1.6, 0.75, mortar, 0, (ROOF + 1.6) / 2, -0.4, o)
    k.box(half * 2, 1.4, 0.06, '#2b1c18', 0, 0.7, -0.72, {...o, ...plain})
    // Sooty bricks at the back of the fire.
    for (let r = 0; r < 6; r++) for (let i = 0; i < 5; i++) k.box(0.21, 0.11, 0.03, r + i & 1 ? '#6a3a2a' : '#5a3026', -0.46 + i * 0.23 + (r % 2 ? 0.08 : 0), slab + 0.08 + r * 0.125, -0.69, {...o, ...plain})

    const course = (from: number, to: number, y: number, h: number) => {
      let x = from
      while (x < to - 0.02) {
        let w = 0.2 + k.rand() * 0.24
        if (to - x - w < 0.16) w = to - x
        block(k, w - 0.022, h - 0.022, 0.16, STONES[Math.floor(k.rand() * 4)], x + w / 2, y + h / 2, -0.02 + k.rand() * 0.045, {...o, line: 0.7, cast: false})
        x += w
      }
    }
    for (let y = slab, i = 0; y < arch - 0.05; y += 0.195, i++) {
      course(-wide, -half + (i % 2) * 0.03, y, 0.195)
      course(half - (i % 2) * 0.03, wide, y, 0.195)
    }
    // Wedge stones make a shallow arch over the mouth.
    for (let i = 0; i < 9; i++) {
      const a = ((i - 4) / 4) * 0.62
      block(k, 0.142, i === 4 ? 0.32 : 0.27, 0.19, STONES[(i * 3) % 4], Math.sin(a) * 1.02, 0.28 + Math.cos(a) * 0.98, 0.02, {...o, rz: -a, line: 0.7, cast: false})
    }
    for (const s of [-1, 1]) {
      course(s < 0 ? -wide : 0.72, s < 0 ? -0.72 : wide, arch, 0.2)
      course(s < 0 ? -wide : 0.5, s < 0 ? -0.5 : wide, arch + 0.2, 0.14)
    }
    // The mantel: half a log on two brackets.
    k.rbox(wide * 2 + 0.3, 0.13, 0.42, LOGS[1], 0, 1.5, 0.1, o)
    k.rbox(wide * 2 + 0.34, 0.035, 0.46, DARK, 0, 1.58, 0.1, {...o, line: 0.6})
    for (const x of [-0.92, 0.92]) k.rbox(0.13, 0.17, 0.26, DARK, x, 1.36, 0.14, {...o, line: 0.7})
    for (let y = 1.62, i = 0; y < ROOF - 0.05; y += 0.24, i++) course(-0.86 - (i % 2) * 0.04, 0.86 + (i % 2) * 0.04, y, 0.24)
    // A raised hearth of three flagstones.
    ;[[-0.86, 0.7], [0, 1.0], [0.86, 0.7]].forEach(([x, w], i) => k.rbox(w, slab, 1.12, STONES[(i + 1) % 4], x, slab / 2 + 0.012, -0.08, o))

    // Logs on iron dogs over a bed of embers.
    for (const x of [-0.32, 0.32]) {
      k.rbox(0.035, 0.05, 0.42, IRON, x, slab + 0.08, -0.32, small)
      k.rbox(0.035, 0.24, 0.035, IRON, x, slab + 0.13, -0.1, small)
      k.ball(0.032, IRON, x, slab + 0.27, -0.1, small)
    }
    for (let i = 0; i < 22; i++) k.add(new THREE.DodecahedronGeometry(0.035 + k.rand() * 0.03, 0), k.glow(i % 3 ? '#ff5a1c' : '#ffa03c', i % 3 ? 1.5 : 1.9), (k.rand() - 0.5) * 0.7, slab + 0.03, -0.32 + (k.rand() - 0.5) * 0.3, {...o, ...plain})
    for (const [x, y, z, rz, ry] of [[0, 0.14, -0.2, 0.03, 0.1], [0.02, 0.14, -0.42, -0.04, -0.08], [-0.02, 0.26, -0.3, 0.16, 0.25]]) {
      k.cyl(0.062, 0.07, 0.84, '#5c3822', x, slab + y, z, {...o, rz: PI / 2 + rz, ry, seg: 9, line: 0.7})
      for (const s of [-1, 1]) k.cyl(0.05, 0.05, 0.012, '#d9a868', x + s * 0.425 * Math.cos(ry), slab + y + s * 0.425 * rz, z - s * 0.425 * Math.sin(ry), {...o, ...plain, rz: PI / 2 + rz, ry, seg: 9})
    }

    // A kettle on a swinging arm.
    k.limb([-0.5, slab + 0.62, -0.12], [0.2, slab + 0.62, -0.12], 0.012, IRON, small)
    k.add(loft([[0, 0.07, 0.07], [0.03, 0.1, 0.1], [0.09, 0.098, 0.098], [0.13, 0.055, 0.055], [0.145, 0.03, 0.03]], {power: 2, seg: 18}), IRON, 0.18, slab + 0.36, -0.12, small)
    k.limb([0.25, slab + 0.42, -0.12], [0.33, slab + 0.49, -0.12], 0.013, IRON, small)
    k.add(new THREE.TorusGeometry(0.075, 0.007, 6, 16, PI), IRON, 0.18, slab + 0.5, -0.12, small)

    // Along the mantel: a clock, candles, a carved bird and jars.
    const shelf = 1.598
    k.add(loft([[0, 0.13, 0.06], [0.04, 0.12, 0.055], [0.2, 0.12, 0.055], [0.29, 0.06, 0.055], [0.31, 0.01, 0.05]], {power: 5, seg: 24}), DARK, 0, shelf, 0.12, small)
    k.cyl(0.08, 0.08, 0.02, CREAM, 0, shelf + 0.155, 0.176, {...small, rx: PI / 2, seg: 22})
    k.box(0.008, 0.055, 0.004, INK, 0, shelf + 0.178, 0.19, {...o, ...plain})
    k.box(0.042, 0.008, 0.004, INK, 0.018, shelf + 0.155, 0.19, {...o, ...plain})
    for (const [x, h] of [[-0.82, 0.17], [-0.7, 0.11], [0.84, 0.14]]) {
      k.cyl(0.045, 0.05, 0.018, IRON, x, shelf + 0.012, 0.16, {...small, seg: 14})
      k.cyl(0.026, 0.028, h, CREAM, x, shelf + h / 2 + 0.02, 0.16, {...small, seg: 12})
      k.add(loft([[0, 0.008, 0.008], [0.02, 0.013, 0.013], [0.055, 0.002, 0.002]], {power: 2, seg: 8}), k.glow('#ffc766', 2.6), x, shelf + h + 0.028, 0.16, {...o, ...plain})
    }
    for (const [x, c, h] of [[0.33, ICE, 0.16], [0.47, PINE, 0.12]] as [number, Col, number][]) {
      k.cyl(0.052, 0.058, h, c, x, shelf + h / 2, 0.14, {...small, seg: 16})
      k.cyl(0.04, 0.046, 0.03, '#c79a5c', x, shelf + h + 0.012, 0.14, {...small, seg: 14})
    }
    k.add(loft([[0, 0.02, 0.03], [0.05, 0.045, 0.075], [0.1, 0.03, 0.05, 0.02]], {power: 2, seg: 14}), LOGS[0], -0.42, shelf, 0.14, {...small, ry: -0.9})
    k.ball(0.034, LOGS[0], -0.45, shelf + 0.12, 0.165, small)
    k.cone(0.012, 0.04, '#d8a040', -0.49, shelf + 0.12, 0.195, {...o, ...plain, rz: PI / 2, seg: 6})
    // Crossed skis over it, bent up at the tips.
    for (const s of [-1, 1]) {
      const ski = new THREE.Group()
      ski.position.set(0, 2.32, 0.15 + s * 0.022)
      ski.rotation.z = s * 0.95
      g.add(ski)
      k.rbox(0.075, 1.35, 0.02, s < 0 ? EMBER : ICE, 0, 0, 0, {parent: ski, line: 0.6})
      k.rbox(0.075, 0.18, 0.02, s < 0 ? EMBER : ICE, 0, 0.74, 0.035, {parent: ski, rx: 0.42, line: 0.6})
      k.rbox(0.085, 0.2, 0.05, DARK, 0, -0.06, 0.015, {parent: ski, line: 0.5})
      k.box(0.078, 0.03, 0.022, CREAM, 0, 0.45, 0.001, {parent: ski, ...plain})
    }

    // Socks and mittens drying under the mantel.
    const sock = (x: number, c: Col, toe: Col, way: number) => {
      const z = 0.335
      k.add(tube([[0, 0, 0], [0, -0.12, 0], [0.01 * way, -0.19, 0], [0.085 * way, -0.225, 0.01]], [0.038, 0.036, 0.042, 0.03], 12, 4), c, x, 1.43, z, small)
      k.cyl(0.044, 0.042, 0.05, CREAM, x, 1.42, z, {...small, seg: 16})
      k.ball(0.033, toe, x + 0.086 * way, 1.206, z + 0.012, {...o, ...plain})
      k.cyl(0.04, 0.04, 0.02, CREAM, x, 1.34, z, {...o, ...plain, seg: 14})
    }
    sock(-0.74, EMBER, CREAM, 1)
    sock(-0.55, PINE, EMBER, 1)
    sock(0.62, ICE, CREAM, -1)
    for (const x of [0.78, 0.92]) {
      k.ball(1, EMBER, x, 1.31, 0.34, small).scale.set(0.045, 0.072, 0.026)
      k.limb([x - 0.03, 1.29, 0.34], [x - 0.06, 1.33, 0.34], 0.015, EMBER, small)
      k.cyl(0.036, 0.038, 0.05, CREAM, x, 1.395, 0.34, {...small, seg: 14})
    }

    // Fire irons in a stand.
    k.cyl(0.11, 0.12, 0.03, IRON, 1.32, 0.03, 0.42, {...small, seg: 16})
    for (let i = 0; i < 3; i++) {
      const x = 1.27 + i * 0.055
      k.limb([x, 0.05, 0.42], [x, 0.72 + (i % 2) * 0.05, 0.4], 0.009, IRON, small)
      k.ball(0.02, '#c9964a', x, 0.76 + (i % 2) * 0.05, 0.4, small)
    }
  })

  // The flames: flat tongues in three tones, each licking to its own beat.
  const tongue = (bend: number) => {
    const shape = new THREE.Shape()
    shape.moveTo(0, 0)
    shape.bezierCurveTo(0.62, 0.02, 0.6, 0.42, 0.3 + bend * 0.4, 0.66)
    shape.quadraticCurveTo(0.12 + bend, 0.82, bend, 1)
    shape.quadraticCurveTo(-0.04 + bend * 0.6, 0.74, -0.3, 0.56)
    shape.bezierCurveTo(-0.62, 0.34, -0.55, 0.02, 0, 0)
    return new THREE.ShapeGeometry(shape, 10)
  }
  const flames: {mesh: THREE.Mesh; w: number; h: number}[] = []
  for (const [c, power, z, list] of [
    ['#e8431a', 1.25, -0.36, [[-0.25, 0.32, 0.52, -0.2], [0.0, 0.46, 0.74, 0.18], [0.27, 0.3, 0.56, 0.2]]],
    ['#ff8a24', 1.35, -0.33, [[-0.22, 0.22, 0.38, -0.15], [-0.02, 0.33, 0.56, 0.15], [0.24, 0.22, 0.42, 0.2]]],
    ['#ffdc7a', 1.4, -0.3, [[-0.18, 0.13, 0.26, 0.15], [0.01, 0.2, 0.38, -0.12], [0.22, 0.12, 0.29, 0.1]]],
  ] as [Col, number, number, number[][]][]) {
    const glow = k.glow(c, power)
    glow.side = THREE.DoubleSide
    for (const [x, w, h, bend] of list) flames.push({mesh: k.add(tongue(bend), glow, x, slab + 0.1, z, {...o, ...plain}), w, h})
  }

  // Two flat pools of firelight on the boards in front, brighter nearer the fire.
  for (const [r, z, opacity] of [[1.25, 0.9, 0.1], [0.8, 0.75, 0.13]]) {
    const pool = k.cyl(r, r, 0.001, k.glow('#ff9a3c', 1, {opacity}), 0, 0.004 + opacity * 0.01, z, {...o, ...plain, seg: 40})
    ;(pool.material as THREE.MeshBasicMaterial).blending = THREE.AdditiveBlending
  }

  // High enough that the ring where its light drops a tone on the floor falls past the walls and the wood stack.
  const mouth = new THREE.Vector3(0, 1.3, 0.85).applyEuler(g.rotation).add(g.position)
  const fire = k.point('#ff9a4a', 5, mouth.x, mouth.y, mouth.z, 9)
  const inside = new THREE.Vector3(0, 0.75, -0.15).applyEuler(g.rotation).add(g.position)
  const coals = k.point('#ff7a30', 0.9, inside.x, inside.y, inside.z, 1.6)
  const power = k.keyLight.intensity
  k.tick(time => {
    const flicker = Math.sin(time * 7) * 0.5 + Math.sin(time * 17) * 0.3
    fire.intensity = 5 + flicker * 0.5
    coals.intensity = 0.9 + flicker * 0.15
    k.keyLight.intensity = power * (1 + flicker * 0.035)
    flames.forEach(({mesh, w, h}, i) => {
      mesh.scale.set(w * (1 + Math.sin(time * 8 + i * 2.1) * 0.1), h * (1 + Math.sin(time * 6.3 + i * 1.7) * 0.16 + Math.sin(time * 14 + i) * 0.06), 1)
      mesh.rotation.z = Math.sin(time * 4.4 + i * 1.3) * 0.09
    })
  })
  k.particles(26, '#ffb060', 0.028, [mouth.x + 0.25, 0.75, mouth.z - 0.4], [0.7, 1.1, 0.5], [-0.06, 0.45, 0.04], {sway: 0.25, add: true})
}

// --- Along the walls ---------------------------------------------------------------

const furniture = (k: Kit) => {
  // A wing chair by the window with a blanket over its arm.
  const chair = {parent: spot(k, -3.35, 0, -2.75, 0.75)}
  const wool = '#3c6d74'
  k.rbox(0.82, 0.24, 0.78, wool, 0, 0.34, 0, chair)
  k.rbox(0.66, 0.15, 0.68, '#4d8288', 0, 0.51, 0.06, chair)
  k.rbox(0.82, 0.85, 0.2, wool, 0, 0.84, -0.34, {...chair, rx: -0.14})
  for (const s of [-1, 1]) {
    k.rbox(0.17, 0.42, 0.8, wool, s * 0.42, 0.5, 0.02, chair)
    k.cyl(0.1, 0.1, 0.8, wool, s * 0.42, 0.72, 0.02, {...chair, rx: PI / 2, seg: 16})
    k.cyl(0.065, 0.065, 0.014, '#c9964a', s * 0.42, 0.72, 0.425, {...chair, rx: PI / 2, seg: 16, line: 0.4})
    k.rbox(0.13, 0.55, 0.3, wool, s * 0.38, 1.0, -0.22, {...chair, rx: -0.14})
    for (const z of [-0.3, 0.32]) k.cyl(0.035, 0.024, 0.2, DARK, s * 0.34, 0.112, z, {...chair, seg: 8, line: 0.7})
    for (const y of [0.8, 1.02]) bead(k, 0.018, '#c9964a', s * 0.16, y, -0.235 - (y - 0.84) * 0.14, {...chair, line: 0.3, cast: false})
  }
  k.rbox(0.36, 0.3, 0.13, CREAM, -0.08, 0.74, -0.16, {...chair, rx: -0.3, rz: 0.12})
  for (const [y, h, c] of [[0.62, 0.52, EMBER]] as [number, number, Col][]) k.rbox(0.235, h, 0.42, c, 0.42, y - 0.02, 0.1, chair)
  for (const z of [-0.02, 0.22]) k.rbox(0.243, 0.526, 0.045, CREAM, 0.42, 0.6, z, {...chair, ...plain})
  for (const y of [0.45, 0.62]) k.rbox(0.243, 0.04, 0.426, PINE, 0.42, y, 0.1, {...chair, ...plain})

  // Snowshoes on the wall over it.
  for (const [x, rz] of [[-3.72, 0.28], [-3.4, -0.28]]) {
    const o = {parent: spot(k, x, 1.95, BACK + 0.06)}
    o.parent.rotation.z = rz
    const hoop = k.add(new THREE.TorusGeometry(0.15, 0.016, 8, 32), '#d8a860', 0, 0.1, 0, {...o, line: 0.6})
    hoop.scale.set(1, 1.75, 1)
    k.limb([0, -0.15, 0], [0, -0.42, 0], 0.017, '#d8a860', {...o, line: 0.6})
    for (const y of [-0.02, 0.2]) k.rbox(0.27, 0.025, 0.018, DARK, 0, y, 0, {...o, line: 0.5})
    for (let i = -3; i <= 3; i++) for (const s of [-1, 1]) {
      const reach = Math.sqrt(1 - (i / 4) ** 2) * 0.17
      k.box(0.004, reach * 1.7, 0.004, CREAM, i * 0.034, 0.1, 0, {...o, ...plain, rz: s * 0.5})
    }
  }

  // The door on the left: planks, iron straps, barred for the night, snow blown in under it.
  const door = {parent: spot(k, -SIDE + 0.02, 0, -0.95, PI / 2)}
  for (const x of [-0.6, 0.6]) block(k, 0.15, 2.18, 0.12, DARK, x, 1.105, 0.085, door)
  block(k, 1.42, 0.16, 0.14, DARK, 0, 2.26, 0.095, door)
  for (let i = 0; i < 5; i++) block(k, 0.205, 2.12, 0.07, ['#6f8f7c', '#66857a', '#7a9a86'][i % 3], -0.42 + i * 0.21, 1.08, 0.01, {...door, line: 0.6})
  for (const y of [0.4, 1.8]) {
    block(k, 0.86, 0.065, 0.025, IRON, -0.08, y, 0.055, {...door, line: 0.5})
    for (let i = 0; i < 4; i++) bead(k, 0.016, '#6a6870', -0.42 + i * 0.22, y, 0.072, {...door, line: 0.3})
  }
  block(k, 1.34, 0.13, 0.08, LOGS[0], 0, 1.12, 0.13, door)
  for (const x of [-0.56, 0.56]) block(k, 0.06, 0.24, 0.16, IRON, x, 1.1, 0.12, {...door, line: 0.6})
  k.add(new THREE.TorusGeometry(0.055, 0.012, 8, 20), IRON, 0.36, 0.9, 0.07, {...door, line: 0.5})
  for (const [x, z, w, d, h] of [[-0.12, 0.12, 0.56, 0.2, 0.2], [0.3, 0.14, 0.34, 0.2, 0.13], [-0.42, 0.24, 0.26, 0.17, 0.11], [0.12, 0.36, 0.13, 0.08, 0.05], [0.46, 0.42, 0.07, 0.05, 0.035]]) {
    k.add(loft([[0.012, w, d], [h * 0.45, w * 0.86, d * 0.8], [h * 0.85, w * 0.5, d * 0.42], [h, w * 0.12, d * 0.1]], {power: 2, seg: 28}), '#eaf1fb', x, 0, z, {...door, line: 0.7})
  }

  // A striped woollen mat to stamp the snow off on, fringed at both ends.
  k.box(1.1, 0.014, 0.56, ICE, 0.04, 0.008, 0.98, {...door, line: 0.5, cast: false})
  for (const [x, w, c] of [[-0.43, 0.07, CREAM], [-0.31, 0.05, EMBER], [0.31, 0.05, EMBER], [0.43, 0.07, CREAM], [0, 0.12, CREAM], [0, 0.05, EMBER]] as [number, number, Col][]) {
    k.box(w, 0.002, 0.56, c, 0.04 + x, w === 0.05 && !x ? 0.0185 : 0.0165, 0.98, {...door, ...plain})
  }
  for (const s of [-1, 1]) for (let i = 0; i < 12; i++) k.box(0.055, 0.008, 0.018, CREAM, 0.04 + s * 0.578, 0.006, 0.733 + i * 0.045, {...door, ...plain})

  // Pegs with a parka, a scarf and a hat; boots under them.
  const pegs = {parent: spot(k, -SIDE + 0.04, 0, -2.25, PI / 2)}
  k.rbox(0.95, 0.12, 0.05, DARK, 0, 1.82, 0.02, pegs)
  for (let i = 0; i < 3; i++) k.limb([-0.32 + i * 0.32, 1.82, 0.05], [-0.32 + i * 0.32, 1.86, 0.13], 0.016, LOGS[0], {...pegs, line: 0.6})
  k.add(loft([[0.95, 0.24, 0.1], [1.2, 0.22, 0.1], [1.55, 0.19, 0.09], [1.74, 0.1, 0.07], [1.8, 0.03, 0.04]], {power: 2.6, seg: 24}), '#b8862e', -0.3, 0, 0.12, pegs)
  for (const s of [-1, 1]) k.add(tube([[-0.3 + s * 0.16, 1.62, 0.13], [-0.3 + s * 0.25, 1.35, 0.15], [-0.3 + s * 0.24, 1.08, 0.16]], [0.055, 0.065, 0.055]), '#b8862e', 0, 0, 0, pegs)
  k.add(loft([[1.6, 0.16, 0.1], [1.68, 0.17, 0.12], [1.76, 0.1, 0.08]], {power: 2, seg: 20}), CREAM, -0.3, 0, 0.14, {...pegs, line: 0.7})
  k.box(0.012, 0.62, 0.01, DARK, -0.3, 1.27, 0.222, {...pegs, ...plain})
  k.add(tube([[0.0, 1.05, 0.12], [0.02, 1.5, 0.12], [0.03, 1.86, 0.13], [0.07, 1.5, 0.15], [0.09, 1.2, 0.14]], [0.045, 0.04, 0.03, 0.04, 0.045]), ICE, 0, 0, 0, {...pegs, line: 0.7})
  k.add(loft([[1.68, 0.12, 0.1], [1.74, 0.13, 0.11], [1.85, 0.11, 0.1], [1.92, 0.03, 0.03]], {power: 2, seg: 20}), EMBER, 0.34, 0, 0.13, {...pegs, line: 0.7})
  for (const [x, z, ry] of [[-0.35, 0.3, 0.1], [-0.13, 0.32, -0.15], [0.25, 0.26, 0.3], [0.45, 0.34, 0.1]]) {
    const boot = new THREE.Group()
    boot.position.set(x, 0, z)
    boot.rotation.y = ry
    pegs.parent.add(boot)
    const c = x < 0 ? '#7a4a2a' : '#4a4c58'
    k.cyl(0.068, 0.062, 0.24, c, 0, 0.18, -0.04, {parent: boot, seg: 14, line: 0.7})
    k.add(loft([[0.03, 0.06, 0.13, 0.03], [0.07, 0.06, 0.125, 0.03], [0.12, 0.05, 0.09, 0]], {power: 2.4, seg: 18}), c, 0, 0, 0, {parent: boot, line: 0.7})
    k.rbox(0.125, 0.03, 0.27, INK, 0, 0.027, 0.03, {parent: boot, line: 0.4})
    k.add(new THREE.TorusGeometry(0.066, 0.02, 8, 18), CREAM, 0, 0.3, -0.04, {parent: boot, rx: PI / 2, line: 0.5})
  }

  // Books and tins on the left of the door, a barrel and a shovel below.
  const nook = {parent: spot(k, -SIDE + 0.03, 0, 0.45, PI / 2)}
  for (const y of [1.25, 1.75]) {
    block(k, 1.15, 0.05, 0.28, LOGS[1], 0, y, 0.14, nook)
    for (const x of [-0.45, 0.45]) block(k, 0.05, 0.16, 0.2, DARK, x, y - 0.1, 0.1, {...nook, line: 0.6})
    for (let x = -0.52; x < 0.42; ) {
      const w = 0.05 + k.rand() * 0.05
      const h = 0.2 + k.rand() * 0.12
      const c = [EMBER, PINE, ICE, CREAM, '#b8862e'][Math.floor(k.rand() * 5)]
      if (k.rand() < 0.75) {
        k.box(w, h, 0.19, c, x + w / 2, y + 0.026 + h / 2, 0.14, {...nook, line: 0.5})
        const trim = c === CREAM || c === '#b8862e' ? DARK : '#c9964a'
        for (const at of [0.2, 0.8]) k.box(w + 0.002, 0.012, 0.192, trim, x + w / 2, y + 0.026 + h * at, 0.14, {...nook, ...plain})
        k.box(w * 0.62, h * 0.2, 0.004, c === CREAM ? EMBER : CREAM, x + w / 2, y + 0.026 + h * 0.56, 0.236, {...nook, ...plain})
      } else k.cyl(w * 0.7, w * 0.75, h * 0.6, c, x + w / 2 + 0.02, y + 0.026 + h * 0.3, 0.14, {...nook, line: 0.5, seg: 14})
      x += w + (k.rand() < 0.2 ? 0.1 : 0.03)
    }
  }
  k.add(loft([[0.03, 0.22, 0.22], [0.35, 0.27, 0.27], [0.7, 0.22, 0.22]], {power: 2, seg: 28}), LOGS[0], 0.22, 0, 0.36, nook)
  for (const [y, r] of [[0.14, 0.25], [0.56, 0.25]]) k.cyl(r + 0.004, r + 0.004, 0.045, IRON, 0.22, y, 0.36, {...nook, seg: 28, line: 0.5})
  k.limb([-0.35, 0.3, 0.3], [-0.3, 1.1, 0.08], 0.018, LOGS[0], {...nook, line: 0.6})
  k.rbox(0.28, 0.32, 0.025, IRON, -0.36, 0.18, 0.33, {...nook, rx: -0.25, line: 0.6})

  // Split firewood stacked along the right-hand wall, enough to see out the storm.
  const pile = {parent: spot(k, SIDE - 0.36, 0, -0.35, -PI / 2)}
  for (const x of [-1.02, 1.02]) block(k, 0.08, 1.25, 0.5, DARK, x, 0.64, 0, pile)
  block(k, 2.12, 0.07, 0.5, DARK, 0, 0.05, 0, pile)
  for (let r = 0; r < 7; r++) {
    const count = 13 - (r % 2)
    for (let i = 0; i < count; i++) {
      const x = (i - (count - 1) / 2) * 0.152
      const y = 0.16 + r * 0.137
      const size = 0.068 + k.rand() * 0.008
      const out = k.rand() * 0.05
      k.cyl(size, size, 0.5, r + i & 1 ? '#6d4527' : '#7d5231', x, y, out, {...pile, rx: PI / 2, seg: 9, line: 0.6, cast: false})
      k.cyl(size * 0.82, size * 0.82, 0.006, ['#e0b878', '#d3a562', '#e8c88e'][(r * 5 + i * 3) % 3], x, y, out + 0.252, {...pile, ...plain, rx: PI / 2, seg: 9})
      k.add(new THREE.TorusGeometry(size * 0.42, 0.004, 4, 10), '#a8743c', x, y, out + 0.256, {...pile, ...plain})
    }
  }
  // Copper pans and a string of onions over the stack.
  k.limb([-0.95, 1.95, 0.22 - 0.5], [0.95, 1.95, 0.22 - 0.5], 0.016, IRON, {...pile, line: 0.6})
  for (const [x, r] of [[-0.7, 0.17], [-0.28, 0.14], [0.08, 0.11]]) {
    k.cyl(r, r * 0.92, 0.07, '#c8743a', x, 1.62 - r, -0.24, {...pile, rx: PI / 2, seg: 26, line: 0.7})
    k.cyl(r * 0.82, r * 0.82, 0.004, '#e09a58', x, 1.62 - r, -0.203, {...pile, ...plain, rx: PI / 2, seg: 26})
    k.rbox(0.03, 0.33, 0.018, IRON, x, 1.78, -0.25, {...pile, line: 0.5})
  }
  for (let i = 0; i < 9; i++) bead(k, 0.047, i % 3 ? '#c98a3e' : '#a8482e', 0.55 + (i % 2 ? 0.035 : -0.035), 1.84 - i * 0.055, -0.24, {...pile, line: 0.5})
  k.rbox(1.3, 0.05, 0.3, LOGS[1], 0.1, 2.28, -0.2, pile)
  for (const [x, r, h, c] of [[-0.4, 0.08, 0.2, ICE], [-0.18, 0.07, 0.15, CREAM], [0.08, 0.09, 0.24, EMBER], [0.32, 0.07, 0.16, PINE], [0.52, 0.08, 0.2, '#b8862e']] as [number, number, number, Col][]) {
    k.cyl(r, r, h, c, x, 2.31 + h / 2, -0.2, {...pile, seg: 18, line: 0.6})
    k.cyl(r * 0.86, r * 0.9, 0.035, '#c9964a', x, 2.32 + h, -0.2, {...pile, seg: 18, line: 0.5})
  }

  // Herbs drying from the beams, seen with the head tipped back.
  for (const [x, z, c] of [[-1.65, -1.95, '#7f9a58'], [-1.35, -1.95, '#a07a9a'], [1.35, -1.95, '#7f9a58'], [-2.1, -1.95, '#c8a04a'], [1.7, -1.95, '#c8a04a']] as [number, number, Col][]) {
    k.cyl(0.008, 0.008, 0.16, CREAM, x, ROOF - 0.3, z, {...plain, seg: 5})
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * PI * 2
      k.limb([x, ROOF - 0.36, z], [x + Math.cos(a) * 0.08, ROOF - 0.6 - (i % 3) * 0.03, z + Math.sin(a) * 0.08], 0.02, c, {line: 0.5, cast: false})
    }
    k.cyl(0.03, 0.03, 0.03, EMBER, x, ROOF - 0.4, z, {seg: 10, line: 0.5, cast: false})
  }
}

/** A husky asleep by the fire, breathing. */
const dog = (k: Kit) => {
  const g = spot(k, 2.75, 0.02, -1.15, -0.5)
  const o = {parent: g, line: 0.7}
  const [grey, pale] = ['#6f7684', '#ece6da']
  k.batch(() => {
    k.cyl(0.52, 0.54, 0.05, '#8a4a3a', 0, 0.01, 0, {...o, seg: 32})
    k.add(new THREE.TorusGeometry(0.47, 0.055, 10, 36), '#a85a44', 0, 0.06, 0, {...o, rx: PI / 2})
    k.add(tube([[0.24, 0.16, 0.14], [0.27, 0.18, -0.08], [0.08, 0.19, -0.23], [-0.16, 0.18, -0.17], [-0.24, 0.16, 0.02]], [0.12, 0.15, 0.16, 0.15, 0.11], 18, 6), grey, 0, 0, 0, o)
    k.add(tube([[0.26, 0.13, 0.12], [0.16, 0.12, 0.29], [-0.04, 0.11, 0.33], [-0.16, 0.12, 0.3]], [0.055, 0.085, 0.08, 0.03], 14, 6), grey, 0, 0, 0, o)
    k.ball(0.045, pale, -0.18, 0.12, 0.295, o)
    k.ball(1, grey, -0.17, 0.2, 0.13, o).scale.set(0.11, 0.095, 0.115)
    k.ball(1, pale, -0.15, 0.165, 0.2, o).scale.set(0.075, 0.055, 0.1)
    k.ball(0.02, INK, -0.145, 0.185, 0.3, {...o, ...plain})
    for (const s of [-1, 1]) {
      k.cone(0.042, 0.11, grey, -0.17 + s * 0.07, 0.31, 0.09, {...o, seg: 7, rz: s * -0.2})
      k.add(tube([[-0.165 + s * 0.035, 0.232, 0.218], [-0.165 + s * 0.055, 0.224, 0.215], [-0.165 + s * 0.075, 0.23, 0.2]], [0.004, 0.006, 0.004], 6), INK, 0, 0, 0, {...o, ...plain})
      k.ball(0.009, '#a9adb6', -0.165 + s * 0.042, 0.268, 0.2, {...o, ...plain})
    }
  }, g)
  k.tick(time => (g.scale.y = 1 + Math.sin(time * 1.7) * 0.025))
}

const rug = (k: Kit) => {
  // Braided wool, wound outwards ring by ring.
  const r = 1.85
  const map = painting(r * 2, r * 2, 400, c => {
    const tones = ['#c9a878', '#a8553a', '#c9a878', '#b98f5e', '#54687a', '#c9a878', '#b98f5e', '#c9a878', '#a8553a', '#8a4a34', '#c9a878', '#b98f5e', '#c9a878', '#54687a', '#c9a878', '#a8553a', '#8a4a34']
    const w = r / tones.length
    for (let i = tones.length - 1; i >= 0; i--) {
      const out = (i + 1) * w
      c.fillStyle = tones[i]
      c.beginPath()
      c.arc(0, 0, out, 0, PI * 2)
      c.fill()
      c.strokeStyle = 'rgba(38,22,20,0.8)'
      c.lineWidth = 0.011
      c.stroke()
      // The plait: short slanted stitches, alternating from ring to ring.
      c.lineWidth = 0.007
      c.strokeStyle = 'rgba(38,22,20,0.38)'
      const count = Math.max(8, Math.round((out * PI * 2) / 0.065))
      c.beginPath()
      for (let n = 0; n < count; n++) {
        const a = (n / count) * PI * 2
        const b = a + ((i % 2 ? 1 : -1) * 0.06) / out
        c.moveTo(Math.cos(a) * out, Math.sin(a) * out)
        c.lineTo(Math.cos(b) * (out - w), Math.sin(b) * (out - w))
      }
      c.stroke()
    }
  })
  k.cyl(r + 0.015, r + 0.015, 0.012, INK, 0, 0.007, -0.3, {...plain, seg: 96})
  k.add(new THREE.CircleGeometry(r, 96), k.mat('#ffffff', {map}), 0, 0.0145, -0.3, {...plain, rx: -PI / 2, receive: true})
}

// --- The table and the dealer --------------------------------------------------------

const dressTable = (k: Kit) => {
  const o = {parent: k.table!}
  const small = {...o, line: 0.5}
  k.batch(() => {
    const edge = edgeOf('round')
    // Iron straps clamp the lengths of the wooden rail together.
    const girth = new THREE.Shape(Array.from({length: 28}, (_, i) => {
      const a = (i / 28) * PI * 2
      const soft = (v: number) => Math.sign(v) * Math.abs(v) ** 0.8
      return new THREE.Vector2(soft(Math.cos(a)) * (RAIL / 2 + 0.004), soft(Math.sin(a)) * 0.048)
    }))
    const strap = new THREE.ExtrudeGeometry(girth, {depth: 0.05, bevelEnabled: false}).translate(0, 0, -0.025)
    for (let i = 3; i < edge.length; i += 6) {
      const p = edge[i]
      const ry = Math.atan2(-p.nz, p.nx)
      const at = (out: number): [number, number] => [p.x + p.nx * out, p.z + p.nz * out]
      const [x, z] = at(-RAIL / 2)
      k.add(strap.clone(), IRON, x, TOP - 0.014, z, {...o, ry, line: 0.6, cast: false})
      for (const out of [-0.03, -0.1]) {
        const [bx, bz] = at(out)
        bead(k, 0.0095, '#8a8890', bx, TOP + 0.03, bz, {...small, line: 0.35, cast: false})
      }
    }
    // Grain in the wood between them.
    for (let i = 0; i < edge.length; i += 6) {
      for (let n = 0; n < 4; n++) {
        const out = -0.022 - n * 0.026
        const y = TOP + 0.0275 - (n === 0 ? 0.009 : n === 3 ? 0.007 : 0)
        const from = i - 1 + (n % 2) + (k.rand() < 0.5 ? 0 : 1) + edge.length
        const line = Array.from({length: 2 + (n % 2)}, (_, s): Vec => {
          const p = edge[(from + s) % edge.length]
          return [p.x + p.nx * (out + (s % 2) * 0.004), y, p.z + p.nz * (out + (s % 2) * 0.004)]
        })
        k.add(tube(line, line.map(() => 0.0022), 5, 3), DARK, 0, 0, 0, {...o, ...plain})
      }
    }

    // The base is an old barrel.
    const z = -0.405
    const staves: Ring[] = [[0.045, 0.46, 0.46], [0.2, 0.52, 0.52], [0.34, 0.54, 0.54], [0.48, 0.52, 0.52], [0.625, 0.46, 0.46]]
    k.add(loft(staves, {power: 2, seg: 44}), LOGS[1], 0, 0, z, o)
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * PI * 2
      k.add(tube(staves.map(([y, r]): Vec => [Math.cos(a) * (r + 0.001), y, Math.sin(a) * (r + 0.001)]), staves.map(() => 0.004), 5, 3), INK, 0, 0, z, {...o, ...plain})
    }
    for (const [y, r] of [[0.13, 0.503], [0.235, 0.532], [0.445, 0.532], [0.55, 0.503]]) k.cyl(r, r, 0.042, IRON, 0, y, z, {...small, seg: 44, cast: false})

    // An enamel mug of something hot and a plate of gingerbread within reach.
    const [mx, mz] = [0.7, -0.08]
    k.foot(0.041, mx, TOP, mz, small)
    k.add(loft([[0.003, 0.04, 0.04], [0.012, 0.043, 0.043], [0.085, 0.045, 0.045], [0.094, 0.047, 0.047]], {power: 2, seg: 24, steps: 3}), CREAM, mx, TOP, mz, small)
    k.add(new THREE.TorusGeometry(0.046, 0.0042, 6, 28), '#2f5f8a', mx, TOP + 0.095, mz, {...o, ...plain, rx: PI / 2})
    k.cyl(0.041, 0.041, 0.002, '#5a2f1c', mx, TOP + 0.0955, mz, {...o, ...plain, seg: 24})
    k.add(new THREE.TorusGeometry(0.027, 0.0065, 8, 18, PI * 1.2), CREAM, mx + 0.045, TOP + 0.05, mz + 0.012, {...small, rz: -PI * 0.6, ry: -0.2})
    for (const [x, y] of [[-0.012, 0.045], [0.018, 0.045]]) k.ball(0.011, k.glow('#fff4e4', 0.85), mx + x, TOP + 0.098, mz + y - 0.045, {...o, ...plain})
    const [px, pz] = [0.67, 0.12]
    k.foot(0.062, px, TOP, pz, small)
    k.cyl(0.082, 0.062, 0.013, '#a9c4d8', px, TOP + 0.011, pz, {...small, seg: 28})
    k.cyl(0.062, 0.062, 0.002, CREAM, px, TOP + 0.018, pz, {...o, ...plain, seg: 26})
    for (const [x, zz, ry, y] of [[-0.024, 0.008, 0.4, 0.024], [0.03, -0.012, -0.5, 0.024], [0.004, 0.0, 1.2, 0.037]]) {
      const star = new THREE.Shape(Array.from({length: 12}, (_, i) => {
        const a = (i / 12) * PI * 2
        const r = i % 2 ? 0.021 : 0.037
        return new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r)
      }))
      const cookie = new THREE.ExtrudeGeometry(star, {depth: 0.01, bevelEnabled: false}).rotateX(-PI / 2)
      k.add(cookie, '#a8602c', px + x, TOP + y - 0.005, pz + zz, {...small, ry, line: 0.35})
      k.add(new THREE.TorusGeometry(0.016, 0.0022, 5, 14), '#fbf4e6', px + x, TOP + y + 0.0055, pz + zz, {...o, ...plain, rx: PI / 2})
    }
  }, k.table!)
  // Steam: small puffs that gather at the rim and thin out to nothing a hand's breadth above it.
  const rim = TOP + 0.095
  const steam = k.particles(26, '#e4e8f2', 0.05, [0.7, rim + 0.07, -0.08], [0.045, 0.14, 0.03], [0, 0.05, 0], {sway: 0.012, sprite: 'puff', opacity: 0.4}).material as THREE.PointsMaterial
  const speck = steam.onBeforeCompile
  steam.onBeforeCompile = (shader, renderer) => {
    speck.call(steam, shader, renderer)
    const from = 'if ( vNear <= 0.0 )'
    if (!shader.vertexShader.includes(from)) throw new Error(`the speck shader no longer contains: ${from}`)
    const [low, top] = [rim.toFixed(3), (rim + 0.13).toFixed(3)]
    shader.vertexShader = shader.vertexShader.replace(from, `vNear *= smoothstep( ${low}, ${low} + 0.02, position.y ) * ( 1.0 - smoothstep( ${low} + 0.03, ${top}, position.y ) );\n\t${from}`)
  }
}

/** The host: a hand-knitted jumper with a patterned yoke, a bobble hat and a big beard. */
const dressDealer = (k: Kit) => {
  const {body, head, arms} = k.dealer!
  const knit = '#e9dcbf'
  const shade = '#b7a37f'
  const rings: Ring[] = [[0.72, 0.222, 0.158], [0.78, 0.226, 0.16], [0.95, 0.228, 0.162], [1.15, 0.262, 0.184, 0.006], [1.28, 0.28, 0.186, 0.002], [1.37, 0.228, 0.158, -0.004], [1.43, 0.135, 0.122, -0.004]]
  // Rounder than the body inside it, so that light turns the corner of the chest in one clean curve.
  const power = 2.2
  const front = frontOf(rings, power)
  k.batch(() => {
    const o = {parent: body, cast: false}
    // It takes no cast shadow: the arm's and the beard's would cut the pattern into splinters.
    k.add(loft(rings, {power, seg: 56, steps: 8}), knit, 0, 0, 0, {...o, line: 0.8, receive: false})
    // Something lying on the chest, turned to follow its curve.
    const on = (geometry: THREE.BufferGeometry, c: Col, x: number, y: number, lift: number, rz = 0) => {
      const bend = Math.atan2(front(x - 0.01, y) - front(x + 0.01, y), 0.02)
      const g = new THREE.Group()
      g.position.set(x, y, front(x, y) + lift)
      g.rotation.y = bend
      body.add(g)
      k.add(geometry, c, 0, 0, 0, {parent: g, ...plain, receive: false, rz})
    }
    // Bands of colour right round the chest, with stars and stitches worked into them.
    const wrap = (low: number, high: number, c: Col, out: number) => {
      const at = (y: number): Ring => {
        let i = 0
        while (i < rings.length - 2 && rings[i + 1][0] < y) i++
        const [a, b] = [rings[i], rings[i + 1]]
        const t = (y - a[0]) / (b[0] - a[0])
        const mix = (n: 1 | 2 | 3) => (a[n] ?? 0) + ((b[n] ?? 0) - (a[n] ?? 0)) * t
        return [y, mix(1) + out, mix(2) + out, mix(3)]
      }
      k.add(loft([0, 0.25, 0.5, 0.75, 1].map(t => at(low + (high - low) * t)), {power, open: true, steps: 2, seg: 56}), c, 0, 0, 0, {...o, line: 0.3, receive: false})
    }
    wrap(1.13, 1.235, PINE, 0.006)
    wrap(1.255, 1.275, EMBER, 0.005)
    wrap(1.09, 1.11, EMBER, 0.004)
    wrap(0.79, 0.84, shade, 0.006)
    for (let i = -3; i <= 3; i++) {
      const x = i * 0.062
      for (const rz of [0, PI / 4]) for (const flat of [0, PI / 2]) on(new THREE.BoxGeometry(0.01, 0.052, 0.004), CREAM, x, 1.183, 0.0085, rz + flat)
    }
    for (let i = -6; i <= 6; i++) {
      const x = i * 0.034
      on(new THREE.BoxGeometry(0.013, 0.013, 0.004), PINE, x, 1.3, 0.005, PI / 4)
      on(new THREE.BoxGeometry(0.013, 0.013, 0.004), PINE, x, 1.062, 0.004, PI / 4)
    }
    // Cables down the front.
    for (const x of [-0.13, -0.045, 0.045, 0.13]) {
      for (let y = 0.87; y < 1.03; y += 0.036) for (const s of [-1, 1]) on(new THREE.BoxGeometry(0.007, 0.034, 0.005), shade, x + s * 0.008, y, 0.002, s * 0.5)
    }

    // A thick scarf wound once round the neck under the beard, its end thrown down one side.
    const wool = '#33658f'
    const s = {parent: body, cast: false, line: 0.6}
    const loop = (a: number, out = 0): Vec => {
      const near = Math.max(0, Math.cos(a))
      return [Math.sin(a) * (0.158 + out), 1.448 - near * 0.068, 0.02 + Math.cos(a) * (0.118 + near * 0.03 + out)]
    }
    const turn = (from: number, to: number, n: number): Vec[] => Array.from({length: n + 1}, (_, i) => loop(from + ((to - from) * i) / n))
    k.add(tube(turn(-PI, PI, 16), Array.from({length: 17}, () => 0.042), 26, 4), wool, 0, 0, 0, s)
    for (let i = 0; i < 12; i++) {
      const a = -PI + ((i + 0.5) / 12) * PI * 2
      k.add(tube(turn(a - 0.055, a + 0.055, 2), [0.0455, 0.0455, 0.0455], 26, 3), CREAM, 0, 0, 0, {...s, ...plain})
    }
    const hang = (y: number, lift: number, across = 0): Vec => {
      const x = 0.118 + (1.37 - y) * 0.09 + across
      return [x, y, front(x, y) + 0.021 + lift]
    }
    const out: Vec = [0.42, 0.05, 1]
    const wide = (y: number) => 0.036 + (1.37 - y) * 0.04
    k.add(ribbon([[0.105, 1.385, front(0.105, 1.385) + 0.03], hang(1.33, 0.012), hang(1.24, 0), hang(1.15, 0)], [0.03, wide(1.33), wide(1.24), wide(1.15)], out, {thick: 0.01}), wool, 0, 0, 0, {...s, line: 0.55})
    for (const y of [1.3, 1.245, 1.19]) k.add(ribbon([hang(y + 0.009, 0.003), hang(y - 0.009, 0.003)], [wide(y) + 0.001, wide(y) + 0.001], out, {thick: 0.0105}), CREAM, 0, 0, 0, {...s, ...plain})
    for (let i = 0; i < 6; i++) {
      const across = (i - 2.5) * 0.0148
      k.add(tube([hang(1.152, -across * 0.1, across), hang(1.112, -across * 0.1, across * 1.1)], [0.0066, 0.005], 6, 2), i % 2 ? CREAM : wool, 0, 0, 0, {...s, line: 0.3})
    }
  }, body)

  k.batch(() => {
    // The same bands round the sleeves, on the line the sleeves follow.
    const {path} = sleeveOf(k.def.dealer)
    for (const s of [-1, 1]) {
      const curve = new THREE.CatmullRomCurve3(path.map(([x, y, z]) => new THREE.Vector3(x * s, y, z)), false, 'centripetal')
      for (const [t, r, h, c] of [[0.365, 0.0765, 0.06, PINE], [0.41, 0.074, 0.014, EMBER], [0.32, 0.0785, 0.014, EMBER]] as [number, number, number, Col][]) {
        const at = curve.getPoint(t)
        const band = k.cyl(r, r, h, c, at.x, at.y, at.z, {parent: arms, cast: false, seg: 24, line: 0.3})
        band.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), curve.getTangent(t))
      }
    }
  }, arms)

  k.batch(() => {
    const o = {parent: head, line: 0.6}
    // The hat sits back on the head: a turned-up rib, a patterned crown and a bobble.
    const hat = new THREE.Group()
    hat.rotation.x = -0.1
    head.add(hat)
    const h = {...o, parent: hat}
    k.add(loft([[0.1, 0.184, 0.19], [0.17, 0.18, 0.186], [0.225, 0.13, 0.136], [0.25, 0.05, 0.05]], {power: 2, seg: 32}), PINE, 0, 0, 0, h)
    k.add(loft([[0.076, 0.186, 0.192], [0.084, 0.196, 0.202], [0.128, 0.197, 0.203], [0.137, 0.186, 0.192]], {power: 2, seg: 32, steps: 3}), knit, 0, 0, 0, h)
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * PI * 2
      k.box(0.004, 0.044, 0.005, shade, Math.sin(a) * 0.197, 0.106, Math.cos(a) * 0.203, {parent: hat, ...plain, ry: a})
      if (i % 2) k.box(0.017, 0.017, 0.006, CREAM, Math.sin(a) * 0.182, 0.162, Math.cos(a) * 0.188, {parent: hat, ...plain, ry: a, rz: PI / 4})
    }
    k.add(new THREE.IcosahedronGeometry(0.05, 1), knit, 0, 0.268, 0, h)
    // A full beard in heavy locks, and brows to match.
    const beard = '#a4532a'
    for (const [x, long, z] of [[-0.115, 0.17, 0.085], [0.115, 0.17, 0.085], [-0.075, 0.21, 0.118], [0.075, 0.21, 0.118], [-0.03, 0.238, 0.132], [0.03, 0.238, 0.132]]) {
      k.add(tube([[x, -0.115, z - 0.004], [x * 0.95, -0.165, z + 0.014], [x * 0.6, -long, z - 0.004]], [0.026, 0.032, 0.008], 10, 4), beard, 0, 0, 0, {...o, line: 0.4, cast: false})
    }
    for (const s of [-1, 1]) {
      k.add(tube([[s * 0.028, 0.062, 0.163], [s * 0.062, 0.073, 0.152], [s * 0.1, 0.062, 0.128]], [0.0105, 0.0135, 0.006], 10, 4), '#8a3f1e', 0, 0, 0, {...o, line: 0.3, cast: false})
      k.add(tube([[s * 0.006, -0.066, 0.17], [s * 0.045, -0.07, 0.17], [s * 0.086, -0.088, 0.142], [s * 0.104, -0.078, 0.128]], [0.014, 0.02, 0.012, 0.004], 10, 4), beard, 0, 0, 0, {...o, line: 0.4, cast: false})
      // Cheeks pinched by the cold.
      k.ball(1, '#d8765a', s * 0.098, -0.044, 0.121, {parent: head, ...plain, ry: s * 0.68}).scale.set(0.02, 0.013, 0.006)
    }
  }, head)
}

export const snowboundCabin: SceneDef = {
  ...base,
  name: 'Snowbound Cabin',
  mood: 'Firelight inside, a blizzard at the window. Safe, warm, shut in.',
  sky: ['#1b2238', '#3a4a6e', '#7284a6'],
  fog: ['#2a221c', 0.012],
  hemi: ['#93a9dc', '#6a4632', 0.8],
  // High enough that all three of the dealer's tilted cards catch it alike: lower, the edge of a tone crosses one like a crease.
  key: {color: '#ffc583', power: 16, pos: [3, 2.6, -1.35], spot: true},
  exposure: 1.12,
  bloom: [0.35, 0.5, 1],
  floor: 0.27,
  outline: [INK, 0.011],
  table: {
    shape: 'round', felt: '#2d5a70', rim: '#b57a42', leg: '#7a4f2c', line: '#f0e0bb', trim: DARK,
    chips: [EMBER, '#e6cf9c', '#3f7a5c', ICE, '#54382a'], chipMark: '#f6ecd6', shoe: '#8a5a30', tray: DARK,
    words: ['SNOWED IN', 'PAYS 3 TO 2'],
    paint: c => {
      // One big snowflake and a ring of small ones, woven a shade paler than the cloth.
      c.lineCap = 'round'
      c.strokeStyle = '#3f7288'
      c.lineWidth = 13
      flake(c, 0, -170, 520)
      c.lineWidth = 5
      c.strokeStyle = '#7fa9b8'
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * PI * 2 + 0.17
        flake(c, Math.cos(a) * 930, -405 + Math.sin(a) * 735, i % 2 ? 30 : 42)
      }
    },
  },
  dealer: {
    head: 'human', hat: 'none', skin: '#e8b48c', cloth: '#e9dcbf', accent: EMBER, hair: '#a4532a', eye: '#3c5a4a',
    expression: 'calm', outfit: 'vest', neck: 'none', shirt: '#d9c9a6', metal: '#b7a37f', facialHair: 'beard', fringe: false,
  },
  cardBack: '#2f5f8a',
  cardArt: c => {
    c.lineCap = 'round'
    c.lineWidth = 13
    flake(c, 0, 0, 150)
    c.lineWidth = 7
    for (const y of [-225, 225]) flake(c, 0, y, 46)
  },
  build: k => {
    // A narrower cone puts more of the shadow map on the table, for cleaner edges.
    const key = k.keyLight as THREE.SpotLight
    key.angle = 0.86
    k.batch(() => {
      room(k)
      window10(k)
      furniture(k)
    })
    rug(k)
    storm(k)
    hearth(k)
    dog(k)
    dressTable(k)
    dressDealer(k)

    // The snow outside glows blue through the glass: a flat cool light across the left of the room.
    const dusk = new THREE.DirectionalLight('#6f9cff', 1.15)
    dusk.position.set(2.4, 2.2, -3.4)
    dusk.target.position.set(-2, 0.4, 0)
    k.root.add(dusk, dusk.target)
    k.point('#ffb060', 0.6, -2.02, PANE.low + 0.2, BACK + 0.45, 2.2)
  },
}
