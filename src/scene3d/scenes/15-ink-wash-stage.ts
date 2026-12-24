import * as THREE from 'three'
import type {Col, Kit, Opt, SceneDef, Vec} from '../kit.ts'
import {chestOf} from '../dealer.ts'
import {loft, ribbon, tube, type Ring} from '../shapes.ts'
import {PI, base} from './props.ts'

/** The five tones of ink, from undiluted to barely there. */
const INK = ['#26231f', '#55514a', '#8a8579', '#b3ac9c', '#d0c8b6']
const PAPER = '#f3e8d0'
const RED = '#bd2620'
const DEEP_RED = '#8f1d19'
/** The dealer's robe: light enough for black lines and a second tone to show on it. */
const CLOTH = '#4d4841'
/** The eye, and the level of the water round the stage. */
const EYE: Vec = [0, 1.4, 1.31]
const WATER = -0.35

type Brush = CanvasRenderingContext2D
type Dot = [number, number]

/** Repeatable wobble for the paintings, apart from the scene's own dice. */
const noise = (x: number, seed = 0) => {
  const at = (i: number) => {
    const v = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453
    return v - Math.floor(v)
  }
  const i = Math.floor(x)
  const t = x - i
  return (at(i) + (at(i + 1) - at(i)) * t * t * (3 - 2 * t)) * 2 - 1
}
const rough = (x: number, seed = 0) => noise(x, seed) * 0.6 + noise(x * 2.7, seed + 5) * 0.28 + noise(x * 7.3, seed + 9) * 0.12

/** A picture painted in code. */
const painting = (w: number, h: number, draw: (c: Brush) => void) => {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const c = canvas.getContext('2d')!
  c.lineCap = c.lineJoin = 'round'
  draw(c)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  return map
}

/**
 * One stroke of a flat brush: many bristles side by side, some of which run out of ink early.
 * `dry` is how much of the stroke breaks up; `ends` is how thin it starts and finishes.
 */
const stroke = (c: Brush, points: Dot[], width: number, color: string, seed: number, dry = 0.35, ends: Dot = [0.5, 0.15]) => {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y]) => new THREE.Vector3(x, y, 0)))
  const steps = Math.max(8, points.length * 7)
  const path = Array.from({length: steps + 1}, (_, i) => {
    const t = i / steps
    const at = curve.getPoint(t)
    const along = curve.getTangent(t)
    const press = (ends[0] + (1 - ends[0]) * Math.min(1, t * 5)) * (ends[1] + (1 - ends[1]) * Math.min(1, (1 - t) * 2.4))
    return {at, nx: -along.y, ny: along.x, w: (width / 2) * press * (1 + noise(t * 5, seed) * 0.16)}
  })
  const hairs = Math.max(3, Math.round(width / 3.2))
  c.strokeStyle = color
  c.lineWidth = Math.max(1.2, (width / hairs) * 1.35)
  for (let h = 0; h < hairs; h++) {
    const side = (h / (hairs - 1)) * 2 - 1
    const until = 1 - dry * (0.5 + 0.5 * noise(h * 1.7, seed + 3)) * (0.5 + Math.abs(side) * 0.5)
    const [gap, wide] = [0.45 + 0.4 * noise(h * 3.1, seed + 7), dry * 0.22 * Math.max(0, noise(h * 2.3, seed + 11))]
    c.beginPath()
    let down = false
    // The hairs do not all touch the paper at once.
    const since = 0.045 * Math.abs(noise(h * 1.3, seed + 15)) * Math.min(1, hairs / 12)
    path.forEach(({at, nx, ny, w}, i) => {
      const t = i / steps
      if (t < since || t > until || Math.abs(t - gap) < wide) return void (down = false)
      const x = at.x + nx * w * side
      const y = at.y + ny * w * side
      if (down) c.lineTo(x, y)
      else c.moveTo(x, y)
      down = true
    })
    c.stroke()
  }
}

/** Long pale fibres and flecks, so blank paper is never quite blank. */
const fibres = (c: Brush, w: number, h: number, count: number, seed: number) => {
  for (let i = 0; i < count; i++) {
    const [x, y] = [(noise(i * 1.31, seed) * 0.5 + 0.5) * w, (noise(i * 1.77, seed + 2) * 0.5 + 0.5) * h]
    const a = noise(i * 2.1, seed + 4) * PI
    const length = 8 + 18 * Math.abs(noise(i * 2.9, seed + 6))
    c.strokeStyle = i % 3 ? '#e0d8c4' : '#f7f2e6'
    c.lineWidth = 1.3
    c.beginPath()
    c.moveTo(x, y)
    c.quadraticCurveTo(x + Math.cos(a) * length * 0.5 + 4, y + Math.sin(a) * length * 0.5 - 3, x + Math.cos(a) * length, y + Math.sin(a) * length)
    c.stroke()
  }
}

/** A red seal: a square stamp with the game's sun cut out of it. */
const seal = (c: Brush, x: number, y: number, s: number) => {
  c.fillStyle = RED
  c.beginPath()
  for (let i = 0; i < 24; i++) {
    const side = Math.floor(i / 6)
    const t = (i % 6) / 6 - 0.5
    const [u, v] = [[t, -0.5], [0.5, t], [-t, 0.5], [-0.5, -t]][side]
    c.lineTo(x + (u + noise(i, 4) * 0.025) * s, y + (v + noise(i, 8) * 0.025) * s)
  }
  c.fill()
  c.strokeStyle = PAPER
  c.lineWidth = s * 0.07
  c.beginPath()
  c.arc(x, y, s * 0.16, 0, PI * 2)
  c.stroke()
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * PI * 2
    c.beginPath()
    c.moveTo(x + Math.cos(a) * s * 0.26, y + Math.sin(a) * s * 0.26)
    c.lineTo(x + Math.cos(a) * s * 0.37, y + Math.sin(a) * s * 0.37)
    c.stroke()
  }
}

/** A stem of bamboo as a painter does it: one push of the brush for each length, then the leaves. */
const bamboo = (c: Brush, x: number, y: number, h: number, w: number, tone: string, leaf: string, seed: number) => {
  const lean = noise(seed, 3) * 0.1
  for (let i = 0; i < 5; i++) {
    const [a, b] = [y - (h * i) / 5 - 3, y - (h * (i + 1)) / 5 + w * 0.3]
    stroke(c, [[x + (y - a) * lean, a], [x + (y - (a + b) / 2) * lean + 1, (a + b) / 2], [x + (y - b) * lean, b]], w, tone, seed + i, 0.3, [0.9, 0.8])
    if (i < 1) continue
    const way = i % 2 ? 1 : -1
    const [jx, jy] = [x + (y - a) * lean + way * w * 0.5, a]
    for (let n = 0; n < 4; n++) {
      const turn = 0.25 + n * 0.42 + noise(n + i * 4, seed) * 0.2
      const long = h * (0.17 + 0.05 * noise(n * 2 + i, seed + 1))
      const [ex, ey] = [jx + way * Math.cos(turn) * long, jy + Math.sin(turn) * long * 0.8]
      stroke(c, [[jx, jy], [(jx + ex) / 2, (jy + ey) / 2 - long * 0.07], [ex, ey]], w * 0.85, leaf, seed + n * 3 + i, 0.15, [0.25, 0])
    }
  }
}

// --- The backdrop --------------------------------------------------------------
// The player never leaves the seat, so everything far away is one long painting wrapped round
// the eye. Places in it are angles as seen from the seat: right of straight ahead, and up.

const WIDE = 3.5
const [HIGH, LOW] = [0.85, -0.15]
const PX = 4096 / WIDE

/** A mountain: where it stands, how high it is and half its width, in radians. */
type Peak = [at: number, high: number, half: number]

/** Paints a chain of mountains, and tells how high its crest is at any angle. */
const range = (c: Brush, peaks: Peak[], tones: string[], foot: number, seed: number, marks = 1) => {
  const X = (a: number) => (a / WIDE + 0.5) * 4096
  const Y = (e: number) => (HIGH - e) * PX
  const crest = (a: number) => {
    let top = 0
    for (const [at, high, half] of peaks) {
      const t = Math.abs((a - at) / half + noise(a * 3 + at * 9, seed) * 0.12)
      if (t < 1) top = Math.max(top, high * (1 - t ** 1.9) ** 0.85 * (1 + rough(a * 26, seed) * 0.13))
    }
    return top
  }
  const step = 0.0028
  // The wash thins towards the foot in flat steps with a torn edge, and ends as bare paper: mist.
  tones.forEach((tone, i) => {
    const cut = [2, 0.72, 0.46, 0.24][i]
    c.fillStyle = tone
    c.beginPath()
    c.moveTo(0, Y(foot))
    for (let a = -WIDE / 2; a <= WIDE / 2; a += step) {
      const top = crest(a)
      const torn = top * cut + rough(a * 17, seed + 20 + i) * 0.022 + rough(a * 90, seed + 30 + i) * 0.004
      c.lineTo(X(a), Y(foot + Math.max(0, Math.min(top, torn))))
    }
    c.lineTo(4096, Y(foot))
    c.fill()
  })
  c.fillStyle = PAPER
  c.beginPath()
  c.moveTo(0, 1200)
  for (let a = -WIDE / 2; a <= WIDE / 2; a += step) {
    const top = crest(a)
    c.lineTo(X(a), Y(foot + Math.max(0, Math.min(top, top * 0.1 + rough(a * 13, seed + 41) * 0.012))))
  }
  c.lineTo(4096, 1200)
  c.fill()
  const ink = marks > 1 ? INK[0] : marks ? INK[1] : INK[3]
  // The crest is drawn in one line that swells and thins.
  for (const [at, high, half] of peaks) {
    for (let part = 0; part < 4; part++) {
      const from = at - half * 0.94 + part * half * 0.48
      const line: Dot[] = Array.from({length: 13}, (_, i) => {
        const a = from + (i / 12) * half * 0.46
        return [X(a), Y(foot + crest(a))]
      })
      // Where a taller neighbour covers this peak there is nothing to outline.
      if (line.some(([, y]) => y > Y(foot + high * 0.3))) continue
      stroke(c, line, 4 + marks * 3.2, ink, seed + part, 0.3, [0.35, 0.25])
    }
    if (!marks) continue
    // Creases running down the rock, and moss dabbed along the top.
    const count = Math.round(half * 95)
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5 + noise(i * 1.9, seed) * 0.4) / count * 2 - 1
      const a = at + t * half * 0.86
      const top = crest(a)
      if (top < high * 0.3) continue
      const drop = top * (0.24 + 0.2 * noise(i * 2.3, seed + 2))
      const start = top * (0.96 - 0.3 * Math.abs(noise(i * 4.1, seed + 8)))
      const bend = t * half * 0.2
      stroke(c, [[X(a), Y(foot + start)], [X(a + bend * 0.35), Y(foot + start - drop * 0.5)], [X(a + bend), Y(foot + start - drop)]], 5 + marks * 3 * Math.abs(noise(i, seed + 6)), i % 3 ? INK[2 - Math.min(1, marks - 1)] : ink, seed + i, 0.75, [0.8, 0.1])
    }
    c.fillStyle = ink
    for (let i = 0; i < count * 1.6; i++) {
      const a = at + noise(i * 1.37, seed + 12) * half * 0.85
      const top = crest(a)
      if (top < high * 0.4) continue
      c.beginPath()
      c.ellipse(X(a), Y(foot + top * (1 - 0.12 * Math.abs(noise(i * 2.7, seed + 14)))) - 2, 3 + marks * 1.6, 2 + marks, noise(i, seed) * 0.5, 0, PI * 2)
      c.fill()
    }
  }
  return (a: number) => foot + crest(a)
}

const backdrop = () =>
  painting(4096, Math.round((HIGH - LOW) * PX), c => {
    const X = (a: number) => (a / WIDE + 0.5) * 4096
    const Y = (e: number) => (HIGH - e) * PX
    c.fillStyle = PAPER
    c.fillRect(0, 0, 4096, 1200)
    // A pale wash left by a wet brush high in the sky.
    for (const [a, e, long, wide, seed] of [[-1.0, 0.52, 0.5, 90, 1], [0.95, 0.56, 0.55, 110, 2], [0.1, 0.44, 0.35, 50, 3], [-0.35, 0.35, 0.2, 34, 4]]) {
      stroke(c, [[X(a - long), Y(e)], [X(a), Y(e + 0.035)], [X(a + long), Y(e - 0.01)]], wide, '#e3dbc9', seed, 0.7, [0.4, 0.2])
    }
    fibres(c, 4096, 1200, 2600, 1)

    // The one red sun, with the rim a loaded brush leaves.
    const [sx, sy, r] = [X(0.31), Y(0.106), 0.13 * PX]
    c.fillStyle = RED
    c.beginPath()
    for (let i = 0; i < 120; i++) {
      const a = (i / 120) * PI * 2
      const out = r * (1 + noise(i * 0.4, 3) * 0.008)
      c.lineTo(sx + Math.cos(a) * out, sy + Math.sin(a) * out)
    }
    c.fill()
    c.save()
    c.clip()
    c.strokeStyle = '#a81f1a'
    for (let i = 0; i < 6; i++) {
      c.lineWidth = 7 - i
      c.beginPath()
      c.arc(sx + 3, sy + 2, r - 3 - i * 7, 0.2 + i * 0.12, 2.6 - i * 0.2)
      c.stroke()
    }
    c.restore()

    // Farthest first. The land lies low behind the dealer and climbs to either side.
    range(c, [[-1.5, 0.2, 0.3], [-1.1, 0.27, 0.24], [-0.72, 0.21, 0.2], [-0.42, 0.13, 0.17], [-0.12, 0.055, 0.28], [0.22, 0.05, 0.36], [0.56, 0.115, 0.25], [0.86, 0.24, 0.24], [1.2, 0.27, 0.22], [1.55, 0.2, 0.25]], [INK[4], '#dbd3c2', '#e4dccb'], 0.02, 3, 0)
    const middle = range(c, [[-1.62, 0.26, 0.2], [-1.24, 0.36, 0.14], [-0.98, 0.25, 0.13], [-0.56, 0.17, 0.11], [0.62, 0.15, 0.1], [0.78, 0.29, 0.12], [1.36, 0.36, 0.15], [1.66, 0.24, 0.15]], [INK[3], '#c2bbaa', '#d3cbb9', '#e0d8c6'], 0.005, 8, 1)
    // A pagoda on the shoulder of the left-hand mountains.
    const [px, py] = [X(-0.965), Y(middle(-0.965)) + 6]
    for (let i = 0; i < 4; i++) {
      const w = 46 - i * 8
      const y = py - i * 25
      c.fillStyle = INK[1]
      c.fillRect(px - w * 0.3, y - 22, w * 0.6, 24)
      stroke(c, [[px - w * 0.75, y - 17], [px - w * 0.3, y - 24], [px, y - 27], [px + w * 0.3, y - 24], [px + w * 0.75, y - 17]], 9, INK[0], i, 0, [0.4, 0.4])
    }
    stroke(c, [[px, py - 98], [px, py - 134]], 5, INK[0], 2, 0, [1, 0.3])
    range(c, [[-1.42, 0.3, 0.14], [-0.76, 0.2, 0.15], [1.02, 0.42, 0.15], [1.24, 0.25, 0.14], [1.56, 0.29, 0.15]], [INK[2], INK[3], '#c6bfae', '#dcd4c2'], -0.008, 14, 2)
    // A waterfall: bare paper left between dark rocks.
    const fall: Dot[] = [[X(0.985), Y(0.31)], [X(0.99), Y(0.24)], [X(0.982), Y(0.15)], [X(0.99), Y(0.04)]]
    stroke(c, fall, 34, INK[1], 5, 0.2, [0.7, 0.9])
    stroke(c, fall, 25, PAPER, 6, 0, [0.8, 1])
    for (const [shift, seed] of [[-5, 1], [4, 2]]) stroke(c, fall.map(([x, y]) => [x + shift, y + 12]), 3, INK[3], seed, 0.7)
    // Far shore: a few wet flicks where the water meets the mist.
    for (let i = 0; i < 46; i++) {
      const a = noise(i * 1.7, 31) * 1.7
      const e = -0.022 - 0.02 * Math.abs(noise(i * 2.9, 32))
      const long = 0.03 + 0.05 * Math.abs(noise(i, 33))
      stroke(c, [[X(a - long), Y(e)], [X(a), Y(e + 0.0015)], [X(a + long), Y(e)]], 5, i % 3 ? INK[4] : INK[3], i, 0.5, [0.2, 0.1])
    }
    seal(c, X(0.665), Y(0.29), 44)
  })

/** Bars of mist with round ends, the way old scrolls paint them. They drift in front of the mountains. */
const mist = () =>
  painting(4096, Math.round((HIGH - LOW) * PX), c => {
    // Filled with invisible white first, so that the edges of the bars do not pick up black.
    c.fillStyle = 'rgba(255,255,255,0.004)'
    c.fillRect(0, 0, 4096, 1200)
    const X = (a: number) => (a / WIDE + 0.5) * 4096
    const Y = (e: number) => (HIGH - e) * PX
    const bar = (a: number, e: number, long: number, thick: number) => {
      const [x, y, w, h] = [X(a - long / 2), Y(e + thick / 2), long * PX, thick * PX]
      c.beginPath()
      c.roundRect(x, y, w, h, h / 2)
      c.fill()
      c.stroke()
    }
    for (const [a, e] of [[-1.25, 0.1], [-0.6, 0.055], [0.7, 0.05], [1.2, 0.11]]) {
      c.fillStyle = PAPER
      c.strokeStyle = INK[4]
      c.lineWidth = 5
      const bars: [number, number, number, number][] = [[a, e, 0.42, 0.03], [a + 0.12, e - 0.027, 0.46, 0.028], [a - 0.1, e - 0.05, 0.4, 0.026]]
      for (const b of bars) bar(...b)
      // Paint over the lines inside, which leaves one outline round the three.
      c.strokeStyle = PAPER
      c.lineWidth = 0.1
      for (const [x, y, w, h] of bars) bar(x, y, w - 0.005, h - 0.004)
    }
  })

const wrap = (map: THREE.Texture, r: number, see = false) => {
  const shape = new THREE.SphereGeometry(r, 64, 20, PI * 1.5 - WIDE / 2, WIDE, PI / 2 - HIGH, HIGH - LOW).scale(-1, 1, 1)
  const mesh = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({map, fog: false, side: THREE.DoubleSide, transparent: see, depthWrite: !see}))
  mesh.position.set(...EYE)
  return mesh
}

// --- Things in the round ---------------------------------------------------------

/** A brush mark lying on the water: a ribbon that swells, wavers and tapers off. */
const ripple = (k: Kit, points: Vec[], width: number, tone: string) => {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)))
  const seed = k.rand() * 99
  const steps = 26
  const positions: number[] = []
  const index: number[] = []
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const at = curve.getPoint(t)
    const along = curve.getTangent(t)
    const w = width * Math.sin(PI * Math.min(0.98, t * 0.94 + 0.03)) ** 0.7 * (1 + noise(t * 9, seed) * 0.35)
    for (const s of [-0.5, 0.5]) positions.push(at.x - along.z * w * s, at.y, at.z + along.x * w * s)
    if (i < steps) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
  }
  const shape = new THREE.BufferGeometry()
  shape.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  shape.setIndex(index)
  shape.computeVertexNormals()
  k.add(shape, new THREE.MeshBasicMaterial({color: tone, side: THREE.DoubleSide}), 0, 0, 0, {outline: false, cast: false})
}

/** Rings of broken strokes round something standing in the water. */
const rings = (k: Kit, x: number, z: number, rx: number, rz: number, count: number, width = 0.03) => {
  for (let n = 0; n < count; n++) {
    for (let part = 0; part < 3; part++) {
      const from = part * 2.1 + n * 1.3 + k.rand() * 0.5
      const long = 1.1 + k.rand() * 0.8
      const out = 1.12 + n * 0.3
      const points: Vec[] = Array.from({length: 7}, (_, i) => {
        const a = from + (i / 6) * long
        return [x + Math.cos(a) * rx * out, WATER + 0.012, z + Math.sin(a) * rz * out]
      })
      ripple(k, points, width * (1 - n * 0.16), INK[Math.min(4, 1 + n)])
    }
  }
}

/** A split, weathered stone with flat faces. */
const stone = (k: Kit, x: number, y: number, z: number, w: number, h: number, d: number, c: Col, o: Opt = {}) => {
  const shape = new THREE.IcosahedronGeometry(1, 1)
  const {position} = shape.attributes
  const seed = k.rand() * 50
  for (let i = 0; i < position.count; i++) {
    const [px, py, pz] = [position.getX(i), position.getY(i), position.getZ(i)]
    const s = 1 + 0.2 * noise(px * 1.9 + py * 2.7 + pz * 1.3 + 20, seed)
    // Steep sides and a flattish top read as cut rock, not as a ball.
    position.setXYZ(i, px * s * w, Math.sign(py) * Math.abs(py) ** 0.7 * s * h, pz * s * d)
  }
  shape.computeVertexNormals()
  return k.add(shape, c, x, y, z, o)
}

const gate = (k: Kit) => {
  const g = new THREE.Group()
  // Small enough for its top beam to stay clear of the scene's title, and still standing in the water.
  const size = 0.85
  g.position.set(-5.65, WATER * (1 - size), -10.9)
  g.rotation.y = 0.3
  g.scale.setScalar(size)
  k.root.add(g)
  const o = {parent: g, cast: false}
  /** A beam whose ends sweep up. */
  const beam = (w: number, h: number, d: number, y: number, rise: number, c: Col) => {
    const shape = new THREE.BoxGeometry(w, h, d, 16, 1, 1)
    const {position} = shape.attributes
    for (let i = 0; i < position.count; i++) {
      const t = position.getX(i) / (w / 2)
      position.setY(i, position.getY(i) + rise * t ** 4 + (position.getY(i) > 0 ? 0.04 * t * t : 0))
      position.setX(i, position.getX(i) * (position.getY(i) > 0 ? 1.03 : 1))
    }
    shape.computeVertexNormals()
    k.add(shape, c, 0, y, 0, {...o, line: 1.3})
  }
  for (const s of [-1, 1]) {
    k.cyl(0.13, 0.17, 3.05, RED, s * 1.27, 1.05, 0, {...o, seg: 14, rz: s * 0.035, line: 1.3})
    k.cyl(0.2, 0.22, 0.42, INK[0], s * 1.31, -0.18, 0, {...o, seg: 14, line: 1.2})
    k.cyl(0.17, 0.17, 0.08, INK[0], s * 1.22, 2.5, 0, {...o, seg: 14})
    for (const z of [-0.62, 0.62]) {
      k.cyl(0.08, 0.09, 1.1, RED, s * 1.31, 0.2, z, {...o, seg: 10})
      k.cyl(0.11, 0.11, 0.06, INK[0], s * 1.31, 0.78, z, {...o, seg: 10})
    }
    k.box(0.08, 0.12, 1.5, RED, s * 1.31, 0.5, 0, o)
    k.box(0.16, 0.1, 0.2, INK[0], s * 1.5, 2.12, 0, {...o, line: 0.7})
  }
  k.box(3.35, 0.2, 0.17, RED, 0, 2.12, 0, {...o, line: 1.2})
  beam(3.75, 0.17, 0.3, 2.62, 0.12, RED)
  beam(4.15, 0.15, 0.44, 2.79, 0.16, INK[0])
  k.box(0.3, 0.36, 0.1, INK[0], 0, 2.37, 0.06, o)
  k.box(0.2, 0.26, 0.04, PAPER, 0, 2.37, 0.12, {...o, outline: false})
  // A straw rope with folded paper hanging from it.
  k.add(tube([[-1.2, 2.02, 0.16], [-0.6, 1.83, 0.18], [0, 1.77, 0.18], [0.6, 1.83, 0.18], [1.2, 2.02, 0.16]], [0.03, 0.05, 0.065, 0.05, 0.03], 8, 5), INK[4], 0, 0, 0, o)
  for (const x of [-0.75, 0, 0.75]) {
    for (let i = 0; i < 3; i++) k.box(0.11, 0.14, 0.02, '#f7f2e6', x + (i % 2 ? 0.05 : -0.02), 1.67 - i * 0.12 + Math.abs(x) * 0.09, 0.2, {...o, line: 0.45})
  }
  for (const s of [-1, 1]) rings(k, -5.65 + s * 1.25 * size, -10.9 - s * 0.39 * size, 0.38, 0.45, 3, 0.05)
  // Its reflection, in broken strokes.
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const [x, z] = [-5.65 + s * 1.25 * size + i * 0.13, -10.2 - s * 0.39 * size + i * 0.42]
      const w = 0.28 - i * 0.03
      ripple(k, [[x - w, WATER + 0.014, z], [x, WATER + 0.014, z + 0.03], [x + w, WATER + 0.014, z]], 0.1, i % 2 ? '#d58a7c' : '#c65a4e')
    }
  }
}

/** An old plum on its rock, leaning in over the stage. It drops the red petals. */
const plum = (k: Kit) => {
  const [bx, bz] = [-4.75, -3.5]
  const limb = (points: Vec[], radii: number[], line = 1.2) => k.add(tube(points.map(([x, y, z]) => [bx + x, y, bz + z]), radii, 9, 4), INK[0], 0, 0, 0, {line, cast: false})
  limb([[0, -0.3, 0], [0.12, 0.3, 0.05], [-0.16, 0.85, 0], [0.1, 1.4, 0.1], [0.02, 1.85, 0], [0.38, 2.3, 0.05], [0.95, 2.62, 0]], [0.24, 0.19, 0.17, 0.145, 0.12, 0.095, 0.05], 1.4)
  limb([[-0.12, 0.95, 0], [-0.55, 1.3, 0.1], [-0.75, 1.85, 0.1], [-1.3, 2.2, 0.2], [-1.6, 2.7, 0.2]], [0.1, 0.085, 0.065, 0.04, 0.015])
  limb([[0.02, 1.85, 0], [-0.22, 2.35, 0], [-0.05, 2.8, 0], [-0.3, 3.4, 0]], [0.09, 0.07, 0.045, 0.015])
  limb([[0.95, 2.62, 0], [1.5, 2.55, 0.1], [2.0, 2.78, 0.1], [2.65, 2.66, 0.15]], [0.05, 0.04, 0.028, 0.01])
  // A broken stub and a few knots.
  limb([[0.12, 1.38, 0.1], [0.42, 1.52, 0.2], [0.5, 1.5, 0.22]], [0.07, 0.05, 0.045])
  k.ball(0.09, INK[0], bx - 0.17, 0.62, bz + 0.12, {cast: false})
  const twigs: [Vec, Vec][] = [
    [[1.1, 2.6, 0], [1.35, 3.05, 0.1]], [[1.5, 2.55, 0.1], [1.75, 2.2, 0.2]], [[2.0, 2.78, 0.1], [2.25, 3.1, 0.1]], [[2.25, 2.74, 0.1], [2.5, 2.42, 0.2]],
    [[0.5, 2.38, 0], [0.6, 2.95, 0.1]], [[0.75, 2.5, 0], [0.95, 2.1, 0.2]], [[-0.68, 1.6, 0.1], [-1.1, 1.62, 0.3]], [[-0.85, 1.95, 0.1], [-0.8, 2.5, 0.2]],
    [[-1.3, 2.2, 0.2], [-1.75, 2.15, 0.3]], [[-0.15, 2.5, 0], [0.2, 2.75, 0.1]], [[-0.1, 2.9, 0], [0.25, 3.3, 0.1]], [[0.4, 1.5, 0.2], [0.72, 1.78, 0.3]],
  ]
  for (const [a, b] of twigs) limb([a, [(a[0] + b[0]) / 2 + 0.05, (a[1] + b[1]) / 2 + 0.03, a[2]], b], [0.024, 0.018, 0.008], 0.6)
  const petal = new THREE.SphereGeometry(1, 7, 5)
  const flower = (x: number, y: number, z: number, r: number, c: Col) => {
    const g = new THREE.Group()
    g.position.set(bx + x, y, bz + z)
    // Turned to the seat, more or less.
    g.rotation.set((k.rand() - 0.5) * 0.9, 0.75 + (k.rand() - 0.5) * 0.9, k.rand() * 3)
    k.root.add(g)
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * PI * 2
      k.add(petal, c, Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, 0, {parent: g, outline: false, cast: false}).scale.set(r * 0.52, r * 0.52, r * 0.22)
    }
    k.add(petal, INK[0], 0, 0, r * 0.18, {parent: g, outline: false, cast: false}).scale.setScalar(r * 0.2)
  }
  const spots: Vec[] = twigs.flatMap(([a, b]): Vec[] => [0.35, 0.62, 0.85, 1].map(t => a.map((v, i) => v + (b[i] - v) * t) as Vec))
  spots.push([-1.6, 2.7, 0.2], [-0.3, 3.4, 0], [2.65, 2.66, 0.15], [1.8, 2.72, 0.1], [2.45, 2.7, 0.12], [-1.45, 2.45, 0.2])
  spots.forEach(([x, y, z], i) => {
    if (i % 5 === 3) k.ball(0.022, DEEP_RED, bx + x, y + 0.03, bz + z + 0.03, {outline: false, cast: false})
    else flower(x + (k.rand() - 0.5) * 0.08, y + (k.rand() - 0.5) * 0.08, z + 0.05, 0.052 + k.rand() * 0.026, i % 4 === 1 ? DEEP_RED : RED)
  })
  stone(k, bx - 0.1, -0.35, bz - 0.1, 1.05, 0.55, 0.7, INK[1], {cast: false, line: 1.3})
  stone(k, bx - 1.15, -0.4, bz + 0.35, 0.6, 0.38, 0.5, INK[2], {cast: false})
  stone(k, bx + 0.85, -0.42, bz + 0.1, 0.42, 0.3, 0.35, INK[1], {cast: false})
  rings(k, bx - 0.2, bz, 1.6, 0.95, 4, 0.045)
}

/** A bamboo leaf one unit long, growing up from 0,0,0: widest before the middle, and bending over to +x. */
const leafShape = () => {
  const shape = loft([[0, 0.012, 0.012], [0.14, 0.042, 0.018], [0.36, 0.07, 0.02], [0.64, 0.052, 0.016], [0.86, 0.022, 0.01], [1, 0.002, 0.002]], {power: 2, seg: 5, steps: 1})
  const {position} = shape.attributes
  for (let i = 0; i < position.count; i++) position.setX(i, position.getX(i) + 0.17 * position.getY(i) ** 2)
  shape.computeVertexNormals()
  return shape
}

/** Living bamboo: jointed stems that bow a little, with leaves in two strengths of ink. A `wet` stem grows out of the water, not out of a rock. */
const grove = (k: Kit, stems: [x: number, z: number, h: number, tone: number, wet?: boolean][]) => {
  const blade = leafShape()
  /** One leaf, its broad side to the seat as a painter would lay it. `turn` is its angle from hanging straight down, to the right. */
  const leaf = (at: THREE.Vector3, turn: number, long: number, wide: number, c: Col) => {
    const back = new THREE.Vector3(...EYE).sub(at).setY(0).normalize()
    const right = new THREE.Vector3(0, 1, 0).cross(back)
    const along = right.clone().multiplyScalar(Math.sin(turn)).addScaledVector(back, 0.3 * (k.rand() - 0.5))
    along.y = -Math.cos(turn)
    along.normalize()
    const across = along.clone().cross(back).normalize()
    // Its bend always follows its own weight.
    if (across.y > 0) across.negate()
    const mesh = k.add(blade, c, at.x, at.y, at.z, {outline: false, cast: false})
    mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(across, along, across.clone().cross(along)))
    mesh.scale.set(long * wide, long, long)
  }
  for (const [x, z, h, tone, wet] of stems) {
    const [lx, lz] = [(k.rand() - 0.65) * 0.8, (k.rand() - 0.4) * 0.5]
    const at = (t: number): Vec => [x + lx * t * t, WATER + h * t, z + lz * t * t]
    const r = 0.036 + k.rand() * 0.018
    if (wet) {
      // A tuft of grass and a ripple of its own, so the stem has a foot.
      for (let n = 0; n < 9; n++) {
        const lean = (n / 8 - 0.5) * 2.1 + (k.rand() - 0.5) * 0.25
        leaf(new THREE.Vector3(x + (n / 8 - 0.5) * 0.16, WATER - 0.02, z + 0.06 + k.rand() * 0.04), PI - lean, (0.3 + k.rand() * 0.22) * (1 - Math.abs(lean) * 0.22), 0.9, INK[n % 3 ? tone : tone + 1])
      }
      rings(k, x, z, 0.24, 0.17, 2, 0.028)
    }
    const joints = Math.round(h / 0.46)
    for (let j = 0; j < joints; j++) {
      const [a, b] = [new THREE.Vector3(...at(j / joints)), new THREE.Vector3(...at((j + 1) / joints))]
      const slim = 1 - (j / joints) * 0.55
      const up = b.clone().sub(a)
      const mid = a.clone().add(b).multiplyScalar(0.5)
      const piece = k.cyl(r * slim * 0.92, r * slim, up.length() - 0.02, INK[tone], mid.x, mid.y, mid.z, {seg: 9, cast: false, line: 0.75})
      const ring = k.cyl(r * slim * 1.25, r * slim * 1.25, 0.03, INK[tone ? tone - 1 : 0], b.x, b.y, b.z, {seg: 9, cast: false, line: 0.4})
      for (const mesh of [piece, ring]) mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), up.clone().normalize())
      if (j < 2 || k.rand() < 0.15) continue
      // A twig, and a few loose leaves fanning from its tip, the middle ones longest.
      const way = k.rand() * PI * 2
      const reach = 0.16 + k.rand() * 0.26
      const tip = new THREE.Vector3(b.x + Math.cos(way) * reach, b.y + 0.1 + k.rand() * 0.1, b.z + Math.sin(way) * reach)
      k.limb([b.x, b.y, b.z], [tip.x, tip.y, tip.z], 0.007, INK[tone], {outline: false, cast: false})
      // Which side of the stem the twig is on, as the seat sees it.
      const side = Math.sign((tip.x - b.x) * (EYE[2] - z) + (tip.z - b.z) * x) || 1
      const leaves = 3 + Math.floor(k.rand() * 3)
      const open = 1.3 + k.rand() * 0.8
      for (let n = 0; n < leaves; n++) {
        const t = n / (leaves - 1) - 0.5
        const turn = side * (0.5 + t * open + (k.rand() - 0.5) * 0.35)
        leaf(tip, turn, (0.34 + k.rand() * 0.26) * (1.15 - Math.abs(t) * 0.6), 0.85 + k.rand() * 0.4, INK[(n + j) % 3 ? tone : tone + 1])
      }
    }
  }
}

const boat = (k: Kit) => {
  const g = new THREE.Group()
  g.position.set(7.4, WATER, -11.4)
  g.rotation.y = 0.16
  k.root.add(g)
  k.batch(() => {
    const o = {parent: g, cast: false}
    const hull = new THREE.BoxGeometry(3.1, 0.34, 0.8, 18, 1, 1)
    const {position} = hull.attributes
    for (let i = 0; i < position.count; i++) {
      const t = position.getX(i) / 1.55
      const high = position.getY(i) > 0
      position.setZ(i, position.getZ(i) * (1 - Math.abs(t) ** 2.4 * 0.75) * (high ? 1 : 0.72))
      position.setY(i, position.getY(i) + Math.abs(t) ** 3 * 0.42)
    }
    hull.computeVertexNormals()
    k.add(hull, INK[0], 0, 0.17, 0, {...o, line: 1.3})
    k.box(2.3, 0.05, 0.86, INK[2], 0, 0.36, 0, {...o, line: 0.7})
    // A mat roof on hoops.
    const roof = new THREE.CylinderGeometry(0.46, 0.46, 1.15, 18, 1, false, PI, PI).rotateZ(PI / 2).rotateX(PI)
    k.add(roof, INK[3], 0.35, 0.42, 0, {...o, line: 1.1}).rotation.x = PI / 2
    for (const x of [-0.22, 0.35, 0.92]) k.add(new THREE.TorusGeometry(0.47, 0.022, 6, 18, PI), INK[1], x, 0.42, 0, {...o, ry: PI / 2, line: 0.5})
    // The boatman, poling from the stern.
    k.add(loft([[0, 0.16, 0.13], [0.3, 0.14, 0.12], [0.62, 0.17, 0.12], [0.76, 0.06, 0.06]], {power: 2, seg: 14}), INK[1], -0.95, 0.42, 0, o)
    k.ball(0.09, PAPER, -0.95, 1.26, 0, {...o, line: 0.6})
    k.cone(0.27, 0.17, INK[0], -0.95, 1.4, 0, {...o, seg: 16})
    k.limb([-0.98, 1.05, 0.12], [-1.28, 0.98, 0.24], 0.045, INK[1], o)
    k.limb([-1.12, 2.2, 0.2], [-1.42, -0.1, 0.34], 0.02, INK[0], {...o, line: 0.6})
    // A red paper lamp hung from the bow.
    k.limb([1.3, 0.5, 0], [1.42, 1.15, 0], 0.018, INK[0], {...o, line: 0.6})
    k.ball(0.13, k.mat(RED, {emissive: RED, power: 0.35}), 1.42, 0.98, 0, o).scale.y = 1.2
  }, g)
  k.tick(time => {
    g.position.y = WATER + Math.sin(time * 0.9) * 0.025
    g.position.x = 7.4 - Math.sin(time * 0.07) * 0.9
    g.rotation.z = Math.sin(time * 0.7) * 0.018
  })
}

/** Cranes, white with black tips, that beat their wings as they cross the sun. */
const cranes = (k: Kit) => {
  const flock = new THREE.Group()
  k.root.add(flock)
  // Each wing is a white sheet edged in black before and behind, so it shows on paper as well as on the sun.
  const wing = (corners: Dot[]) => {
    const shape = new THREE.BufferGeometry()
    shape.setAttribute('position', new THREE.Float32BufferAttribute(corners.flatMap(([x, z]) => [x, x * 0.08, z]), 3))
    shape.setIndex([0, 1, 2, 0, 2, 3])
    shape.computeVertexNormals()
    return shape
  }
  const flat = (c: Col) => new THREE.MeshBasicMaterial({color: c, side: THREE.DoubleSide, fog: false})
  const [white, black, red] = [flat('#fbf7ec'), flat(INK[0]), flat(RED)]
  const wings: THREE.Group[] = []
  for (const [x, y, z, s] of [[0, 0, 0, 1.15], [1.9, 0.75, -1, 0.95], [3.3, -0.35, 0.6, 0.85], [4.4, 0.95, -0.5, 0.75]]) {
    const bird = new THREE.Group()
    bird.position.set(x, y, z)
    bird.scale.setScalar(s)
    // Flying to the left, a little towards the seat so that both wings show.
    bird.rotation.set(0.35, 0.3, 0.05)
    flock.add(bird)
    k.batch(() => {
      const o = {parent: bird, cast: false, outline: false}
      k.add(loft([[-0.42, 0.02, 0.02], [-0.2, 0.09, 0.09], [0.12, 0.11, 0.1], [0.36, 0.03, 0.03]], {power: 2, seg: 10}).rotateZ(PI / 2), white, 0, 0, 0, {...o, outline: true, line: 2.4})
      k.add(tube([[-0.3, 0.02, 0], [-0.55, 0.05, 0], [-0.78, 0.1, 0]], [0.045, 0.03, 0.03], 7, 3), black, 0, 0, 0, o)
      k.ball(0.045, red, -0.8, 0.125, 0, o)
      k.cone(0.022, 0.2, black, -0.93, 0.1, 0, {...o, rz: PI / 2 + 0.1, seg: 6})
      k.add(tube([[0.35, 0, 0.02], [0.72, -0.03, 0.03], [1.0, -0.05, 0.03]], [0.02, 0.014, 0.012], 5, 2), black, 0, 0, 0, o)
    }, bird)
    for (const side of [-1, 1]) {
      const g = new THREE.Group()
      g.rotation.y = -side * PI / 2
      const flap = new THREE.Group()
      g.add(flap)
      bird.add(g)
      k.batch(() => {
        const o = {parent: flap, cast: false, outline: false}
        k.add(wing([[0, -0.2], [0.72, -0.2], [0.66, 0.12], [0, 0.16]]), white, 0, 0.03, 0, o)
        k.add(wing([[0, -0.235], [0.72, -0.235], [0.72, -0.2], [0, -0.2]]), black, 0, 0.03, 0, o)
        k.add(wing([[0.1, 0.155], [0.66, 0.12], [0.72, 0.27], [0.06, 0.3]]), black, 0, 0.03, 0, o)
        k.add(wing([[0.72, -0.235], [1.22, -0.03], [0.98, 0.24], [0.66, 0.2]]), black, 0, 0.03, 0, o)
      }, flap)
      wings.push(flap)
    }
  }
  k.tick(time => {
    flock.position.set(17 - ((time * 0.7 + 7) % 42), 5.6 + Math.sin(time * 0.4) * 0.25, -24)
    wings.forEach((flap, i) => (flap.rotation.z = 0.25 + Math.sin(time * 3.2 - Math.floor(i / 2) * 0.9) * 0.5))
  })
}

// --- The stage -----------------------------------------------------------------------

const [SIDE, BACK, FRONT] = [3.45, -3.35, 4]

const floorBoards = () =>
  painting(2048, 2048, c => {
    // One unit is a pixel; the floor is 6.9 m by 7.35 m.
    const deep = 2048 / 14
    for (let row = 0; row < 14; row++) {
      let x = -((row * 377) % 700)
      let n = 0
      while (x < 2048) {
        const long = 560 + 200 * noise(row * 3 + n, 6)
        const y = row * deep
        c.fillStyle = ['#d3cab7', '#cac1ad', '#dad1be', '#cfc6b2'][Math.abs((row * 5 + n * 3) % 4)]
        c.fillRect(x, y, long, deep)
        // Grain, in a brush nearly out of ink.
        for (let i = 0; i < 5; i++) {
          const gy = y + deep * (0.14 + i * 0.18) + noise(row * 7 + i + n * 3, 2) * 9
          const from = x + 20 + 110 * Math.abs(noise(i * 3 + row + n, 4))
          const to = x + long - 20 - 180 * Math.abs(noise(i * 5 + row * 2 + n, 5))
          stroke(c, [[from, gy], [(from + to) / 2, gy + noise(row + i * 2 + n, 7) * 9], [to, gy]], 6, '#b9b09b', row * 9 + i + n, 0.85, [0.4, 0.2])
        }
        stroke(c, [[x, y + 4], [x + 2, y + deep / 2], [x, y + deep - 4]], 6, INK[1], row + n, 0.2, [0.8, 0.6])
        for (const py of [0.25, 0.75]) {
          c.fillStyle = INK[1]
          c.beginPath()
          c.arc(x + 17, y + deep * py, 4.5, 0, PI * 2)
          c.fill()
        }
        x += long
        n++
      }
    }
    for (let row = 1; row < 14; row++) {
      for (let part = 0; part < 3; part++) stroke(c, [[part * 690 - 8, row * deep], [part * 690 + 345, row * deep + noise(row + part, 9) * 3], [part * 690 + 706, row * deep]], 7, INK[1], row * 3 + part, 0.3, [0.6, 0.5])
    }
    // Ink spilt while the world was being painted.
    for (let i = 0; i < 26; i++) {
      c.fillStyle = INK[i % 3 ? 1 : 0]
      c.beginPath()
      c.arc(330 + noise(i * 1.3, 51) * 190, 1010 + noise(i * 1.9, 52) * 260, 3 + 11 * noise(i * 2.7, 53) ** 2, 0, PI * 2)
      c.fill()
    }
  })

const stage = (k: Kit) => {
  const deep = FRONT - BACK
  k.add(new THREE.PlaneGeometry(SIDE * 2, deep), k.mat('#ffffff', {map: floorBoards()}), 0, 0, (FRONT + BACK) / 2, {rx: -PI / 2, outline: false, cast: false})
  // A lacquered kerb with a red line, and a low rail outside it.
  const run = (x: number, z: number, long: number, ry: number) => {
    const g = new THREE.Group()
    g.position.set(x, 0, z)
    g.rotation.y = ry
    k.root.add(g)
    const o = {parent: g}
    k.box(long, 0.42, 0.2, INK[0], 0, -0.15, -0.1, o)
    k.box(long - 0.1, 0.012, 0.05, RED, 0, 0.064, -0.06, {...o, outline: false, cast: false})
    const posts = Math.round(long / 1.15)
    for (let i = 0; i <= posts; i++) {
      const px = (i / posts - 0.5) * (long - 0.2)
      k.box(0.075, 0.42, 0.075, INK[0], px, 0.27, -0.13, {...o, line: 0.8})
      k.cyl(0.05, 0.05, 0.03, RED, px, 0.495, -0.13, {...o, seg: 12, line: 0.5})
      k.ball(0.045, RED, px, 0.545, -0.13, {...o, line: 0.6})
      k.cone(0.022, 0.05, RED, px, 0.6, -0.13, {...o, seg: 10, line: 0.4})
    }
    k.cyl(0.03, 0.03, long, INK[1], 0, 0.43, -0.13, {...o, rz: PI / 2, seg: 10, line: 0.7})
    k.box(long, 0.045, 0.03, INK[1], 0, 0.23, -0.13, {...o, line: 0.6})
  }
  run(0, BACK, SIDE * 2 + 0.2, 0)
  run(-SIDE, (FRONT + BACK) / 2, deep, PI / 2)
  run(SIDE, (FRONT + BACK) / 2, deep, -PI / 2)
}

/** A finished scroll on a stand, at the player's left. */
const scroll = (k: Kit) => {
  const g = new THREE.Group()
  g.position.set(-2.65, 0, 0.1)
  g.rotation.y = 1.14
  k.root.add(g)
  const o = {parent: g}
  for (const s of [-1, 1]) {
    k.box(0.05, 1.86, 0.05, INK[0], s * 0.44, 0.96, 0, {...o, line: 0.8})
    k.box(0.09, 0.05, 0.46, INK[0], s * 0.44, 0.04, 0, {...o, line: 0.8})
    k.ball(0.04, RED, s * 0.44, 1.92, 0, {...o, line: 0.6})
  }
  k.box(1.1, 0.05, 0.05, INK[0], 0, 1.8, 0, {...o, line: 0.8})
  k.box(0.9, 0.04, 0.04, INK[0], 0, 0.22, 0, {...o, line: 0.6})
  for (const s of [-1, 1]) k.limb([s * 0.25, 1.68, 0.03], [0, 1.8, 0.03], 0.006, RED, {...o, outline: false})
  k.box(0.66, 1.22, 0.012, INK[1], 0, 1.06, 0.03, {...o, line: 0.8})
  const map = painting(620, 1024, c => {
    c.fillStyle = '#f4eee0'
    c.fillRect(0, 0, 620, 1024)
    c.fillStyle = '#dcd3c0'
    for (let i = 0; i < 9; i++) c.fillRect(0, 160 + i * 100, 620, 2)
    c.fillStyle = '#d9d0bd'
    c.beginPath()
    c.arc(400, 300, 150, 0, PI * 2)
    c.fill()
    bamboo(c, 230, 1000, 900, 46, INK[1], INK[0], 3)
    bamboo(c, 400, 1000, 660, 30, INK[3], INK[2], 8)
    stroke(c, [[40, 985], [300, 965], [590, 990]], 34, INK[1], 5, 0.8)
    seal(c, 535, 890, 74)
  })
  k.add(new THREE.PlaneGeometry(0.58, 0.96), k.mat('#ffffff', {map}), 0, 1.07, 0.038, {...o, outline: false, cast: false})
  for (const y of [1.68, 0.44]) {
    k.cyl(0.024, 0.024, 0.72, INK[0], 0, y, 0.035, {...o, rz: PI / 2, seg: 12, line: 0.7})
    for (const s of [-1, 1]) k.cyl(0.032, 0.032, 0.05, RED, s * 0.38, y, 0.035, {...o, rz: PI / 2, seg: 12, line: 0.5})
  }
}

/** A brush: bamboo handle, collar and a loaded tip, standing on its point at 0,0,0. */
const brush = (k: Kit, long: number, thick: number, place: (g: THREE.Group) => void, parent: THREE.Object3D, wet: Col = INK[0]) => {
  const g = new THREE.Group()
  parent.add(g)
  place(g)
  const o = {parent: g, line: 0.45, cast: false}
  k.add(loft([[0, 0.05, 0.05], [long * 0.07, thick * 0.9, thick * 0.9], [long * 0.15, thick * 1.35, thick * 1.35], [long * 0.22, thick, thick]].map(([y, w, d], i) => (i ? [y, w, d] : [y, thick * 0.1, thick * 0.1]) as [number, number, number]), {power: 2, seg: 14}), wet, 0, 0, 0, o)
  k.cyl(thick * 1.1, thick * 1.1, long * 0.06, RED, 0, long * 0.24, 0, {...o, seg: 14})
  k.cyl(thick * 0.75, thick * 0.85, long * 0.73, INK[4], 0, long * 0.635, 0, {...o, seg: 12})
  for (const t of [0.45, 0.7]) k.cyl(thick * 0.92, thick * 0.92, long * 0.012, INK[2], 0, long * t, 0, {...o, seg: 12, outline: false})
  k.cyl(thick * 0.85, thick * 0.85, long * 0.03, INK[0], 0, long * 1.0, 0, {...o, seg: 12})
}

/** The painter's low desk at the player's right, with today's sheet still wet. */
const desk = (k: Kit) => {
  const g = new THREE.Group()
  g.position.set(2.6, 0, 0.05)
  g.rotation.y = -1.1
  k.root.add(g)
  const o = {parent: g}
  k.box(1.25, 0.05, 0.62, INK[0], 0, 0.52, 0, o)
  k.box(1.1, 0.07, 0.5, RED, 0, 0.46, 0, {...o, line: 0.6})
  for (const x of [-0.5, 0.5]) for (const z of [-0.22, 0.22]) {
    k.cyl(0.032, 0.045, 0.44, INK[0], x, 0.23, z, {...o, seg: 10, line: 0.8})
    k.foot(0.045, x, 0, z, {parent: g, line: 0.8})
  }
  const map = painting(640, 420, c => {
    c.fillStyle = '#f7f2e6'
    c.fillRect(0, 0, 640, 420)
    const turn: Dot[] = Array.from({length: 15}, (_, i) => [320 + Math.cos(2 + i * 0.41) * 135, 210 + Math.sin(2 + i * 0.41) * 135])
    stroke(c, turn, 44, INK[0], 4, 0.55, [0.8, 0.3])
    seal(c, 555, 350, 58)
  })
  k.add(new THREE.PlaneGeometry(0.62, 0.41), k.mat('#ffffff', {map}), -0.12, 0.549, 0.04, {...o, rx: -PI / 2, outline: false, cast: false})
  for (const x of [-0.45, 0.21]) k.box(0.03, 0.025, 0.4, INK[1], x, 0.558, 0.04, {...o, line: 0.4})
  // The ink stone, the water pot, the rolled sheets and the jar of brushes.
  k.box(0.17, 0.035, 0.24, INK[1], 0.38, 0.562, 0.12, {...o, line: 0.5})
  k.cyl(0.055, 0.055, 0.006, INK[0], 0.38, 0.581, 0.14, {...o, seg: 18, outline: false, cast: false})
  k.cyl(0.07, 0.055, 0.17, '#e4dccb', 0.45, 0.63, -0.14, {...o, seg: 18, line: 0.6})
  k.cyl(0.072, 0.072, 0.03, INK[1], 0.45, 0.68, -0.14, {...o, seg: 18, outline: false})
  for (const [x, z, tip] of [[0.43, -0.15, 0.24], [0.47, -0.12, -0.2], [0.455, -0.17, 0.03]]) {
    brush(k, 0.36, 0.016, b => (b.position.set(x - tip * 0.32, 0.95, z), (b.rotation.z = PI + tip)), g)
  }
  // Finished sheets, rolled up and tied in one bundle on the floor.
  const [thick, long, middle] = [0.055, 0.6, -0.24]
  const end = k.mat('#ffffff', {
    map: painting(128, 128, c => {
      c.fillStyle = '#e9e2d0'
      c.fillRect(0, 0, 128, 128)
      c.strokeStyle = INK[1]
      c.lineWidth = 6
      c.beginPath()
      for (let i = 0; i <= 90; i++) {
        const a = (i / 90) * PI * 6.4
        c.lineTo(64 + Math.cos(a) * (6 + a * 2.6), 64 + Math.sin(a) * (6 + a * 2.6))
      }
      c.stroke()
    }),
  })
  const rolls: Dot[] = [[middle - thick, thick], [middle + thick, thick], [middle, thick * 2.73]]
  rolls.forEach(([x, y], i) => {
    const z = [0.02, 0.05, 0.03][i]
    k.cyl(thick, thick, long, '#e9e2d0', x, y, z, {...o, rx: PI / 2, seg: 20, line: 0.55})
    for (const s of [-1, 1]) k.add(new THREE.CircleGeometry(thick * 0.97, 20), end, x, y, z + s * (long / 2 + 0.002), {...o, ry: s > 0 ? 0 : PI, outline: false, cast: false})
    if (i < 2) k.foot([thick, long], x, 0, z, {parent: g, line: 0.55})
  })
  // One red cord round all three, knotted on top.
  const snug = thick + 0.005
  const cord = [90, 30, -30, -90].map((deg): Dot => [deg, deg > 0 ? 2 : 1])
  const loop: Vec[] = [...cord, ...cord.map(([deg, i]): Dot => [180 - deg, i === 1 ? 0 : 2]).reverse()].map(([deg, i]) => {
    const a = (deg * PI) / 180
    return [rolls[i][0] + Math.cos(a) * snug, rolls[i][1] + Math.sin(a) * snug, 0.13]
  })
  k.add(tube(loop, loop.map(() => 0.009), 8, 5), RED, 0, 0, 0, {...o, line: 0.35, cast: false})
  const knot: Vec = [middle, thick * 3.73 + 0.012, 0.13]
  k.ball(0.017, RED, ...knot, {...o, line: 0.35, cast: false})
  for (const s of [-1, 1]) k.add(tube([knot, [knot[0] + s * 0.035, knot[1] + 0.012, 0.145], [knot[0] + s * 0.06, knot[1] - 0.022, 0.155]], [0.006, 0.009, 0.007], 8, 4), RED, 0, 0, 0, {...o, line: 0.35, cast: false})
}

/** A paper floor lamp. */
const lamp = (k: Kit, x: number, z: number) => {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(0.035, 0.92, 0.035, INK[0], x + sx * 0.15, 0.48, z + sz * 0.15, {line: 0.6})
  for (const y of [0.3, 0.9]) k.box(0.34, 0.035, 0.34, INK[0], x, y, z, {line: 0.6})
  k.box(0.27, 0.57, 0.27, k.mat('#f7efdc', {emissive: '#ffd9a0', power: 0.22}), x, 0.6, z, {outline: false, cast: false})
  for (const y of [0.5, 0.7]) k.box(0.285, 0.014, 0.285, INK[1], x, y, z, {outline: false, cast: false})
  k.box(0.012, 0.57, 0.285, INK[1], x, 0.6, z, {outline: false, cast: false})
  k.cyl(0.05, 0.08, 0.05, RED, x, 0.945, z, {seg: 12, line: 0.5})
}

// --- The dealer and the table ------------------------------------------------------------

/** Where the light of the red sun comes from, seen from the dealer: low, behind and to the player's right. */
const SUNWARD = new THREE.Vector3(0.72, 0.2, -0.62).normalize()

/**
 * Edges a dark material in red on the sun's side: one flat tone with a crisp edge, as an artist would ink it.
 * A lamp behind the dealer would spill on to the felt and the floor as well. Only what lies right of the
 * dealer's chest gets it, because the body shades the rest.
 * `from` is how squarely a surface must face the sun, 0 to 1.
 */
const sunlit = (material: THREE.Material, from = 0.38) => {
  const cel = material.onBeforeCompile
  material.onBeforeCompile = (shader, renderer) => {
    cel.call(material, shader, renderer)
    const last = 'vec3 outgoingLight = lit + totalEmissiveRadiance;'
    if (!shader.fragmentShader.includes(last)) throw new Error('the toon shader has changed: no place for the red edge')
    const [r, g, b] = new THREE.Color(RED).multiplyScalar(1.25).toArray().map(v => v.toFixed(4))
    const [x, y, z] = SUNWARD.toArray().map(v => v.toFixed(4))
    shader.fragmentShader = shader.fragmentShader.replace(last, `${last}
	float sunFacing = dot( normalize( normal ), ( viewMatrix * vec4( ${x}, ${y}, ${z}, 0.0 ) ).xyz );
	float sunEdge = clamp( fwidth( sunFacing ), 0.001, 0.05 );
	float sunX = cameraPosition.x - dot( viewMatrix[ 0 ].xyz, vViewPosition );
	outgoingLight = mix( outgoingLight, vec3( ${r}, ${g}, ${b} ), smoothstep( ${from.toFixed(2)} - sunEdge, ${from.toFixed(2)} + sunEdge, sunFacing ) * step( 0.17, sunX ) );`)
  }
  // Three shares a shader between materials whose patches read the same, and `from` does not show in the patch.
  material.customProgramCacheKey = () => `sunlit ${from}`
  return material
}

const costume = (k: Kit) => {
  const {body, head, arms} = k.dealer!
  // Black that gives off nothing: a copy of its own, or everything inked in these tones would catch the sun.
  // The hat's slope is shallow and never faces a low sun as squarely as the sleeve and the hair do.
  const straw = sunlit(k.mat(INK[1], {emissive: '#000000'}), 0.24)
  const hair = sunlit(k.mat(INK[0], {emissive: '#000000'}))
  sunlit(k.mat(CLOTH))
  k.batch(() => {
    const o = {parent: head, cast: false}
    // A wide lacquered hat. It throws no shadow, or the mask would never see the light.
    k.add(loft([[0.07, 0.37, 0.37], [0.082, 0.38, 0.38], [0.13, 0.262, 0.262], [0.188, 0.13, 0.13], [0.232, 0.016, 0.016]], {power: 2, seg: 44}), straw, 0, 0.012, 0, o)
    for (const [y, r] of [[0.1, 0.342], [0.14, 0.245], [0.178, 0.158]]) k.add(new THREE.TorusGeometry(r, 0.005, 6, 44), INK[0], 0, y + 0.012, 0, {...o, rx: PI / 2, outline: false})
    k.ball(0.026, RED, 0, 0.256, 0, {...o, line: 0.5})
    k.cyl(0.366, 0.366, 0.012, RED, 0, 0.078, 0, {...o, seg: 44, outline: false})
    for (const s of [-1, 1]) {
      // Red cords tied under the chin, and long hair down to the chest.
      k.add(tube([[s * 0.165, 0.08, 0.06], [s * 0.158, -0.05, 0.085], [s * 0.1, -0.165, 0.1], [s * 0.012, -0.212, 0.115]], [0.0095, 0.0095, 0.0095, 0.0095], 8, 5), RED, 0, 0, 0, {...o, line: 0.35})
      k.add(tube([[s * 0.15, 0.07, -0.02], [s * 0.19, -0.08, 0], [s * 0.185, -0.22, 0.05], [s * 0.172, -0.37, 0.125], [s * 0.15, -0.47, 0.13]], [0.03, 0.044, 0.042, 0.03, 0.006], 10, 5), hair, 0, 0, 0, {...o, line: 0.6})
      k.add(tube([[s * 0.012, -0.215, 0.12], [s * 0.022, -0.27, 0.14], [s * 0.026, -0.32, 0.15]], [0.008, 0.012, 0.018], 8, 4), RED, 0, 0, 0, {...o, line: 0.35})
      k.cyl(0.03, 0.03, 0.022, RED, s * 0.178, -0.3, 0.092, {...o, rx: 0.5, seg: 12, line: 0.4})
    }
    k.ball(0.02, RED, 0, -0.212, 0.122, {...o, line: 0.4})
  }, head)
  k.batch(() => {
    const o = {parent: body, cast: false}
    // The great brush that painted this place, slung across the back.
    brush(k, 1.3, 0.036, b => (b.position.set(-0.66, 2.03, -0.2), (b.rotation.z = PI + 0.46)), body)
    // Its strap comes over the shoulder, crosses the chest clear of the collar and goes round the ribs to the back.
    const front = chestOf(k.def.dealer)
    const chest = (x: number, y: number, lift: number): Vec => [x, y, front(x, y) + lift]
    const strap: Vec[] = [[-0.325, 1.345, -0.18], [-0.262, 1.401, -0.045], [-0.225, 1.394, 0.035], [-0.19, 1.352, 0.09], chest(-0.15, 1.31, 0.016), chest(-0.07, 1.243, 0.026), chest(0.01, 1.18, 0.034), chest(0.1, 1.115, 0.024), chest(0.165, 1.073, 0.013), [0.216, 1.045, 0.035], [0.208, 1.03, -0.05], [0.13, 1.01, -0.125]]
    const out = (at: THREE.Vector3) => new THREE.Vector3(at.x * 16, 60 * Math.min(1, Math.max(0, (at.y - 1.3) / 0.08)) * 0.15, at.z * 45).normalize()
    k.add(ribbon(strap, strap.map(() => 0.0145), out, {thick: 0.0045, steps: 5}), INK[4], 0, 0, 0, {...o, line: 0.4})
    // A white crest on the breast.
    k.cyl(0.032, 0.032, 0.012, PAPER, 0.165, 1.245, 0.137, {...o, rx: PI / 2 - 0.1, ry: 0.2, seg: 20, line: 0.4})
    k.ball(0.017, RED, 0.166, 1.246, 0.142, {...o, outline: false})
  }, body)
  k.batch(() => {
    const o = {parent: arms}
    // Hanging sleeves, edged in red, that rest on the felt. They are hollow: past the rim a dark wall runs
    // back to a red under-sleeve, and the wrist comes out of that. The opening leans out at the top.
    // The far end follows the arm inside it, so that the two run into each other without a step.
    const cloth = (rings: Ring[], open = true) => {
      const shape = loft(rings, {power: 2.4, seg: 28, steps: 1, open}).rotateX(PI / 2)
      const {position} = shape.attributes
      for (let i = 0; i < position.count; i++) {
        const z = position.getZ(i)
        position.setZ(i, z + position.getY(i) * 0.2 * Math.min(1, Math.max(0, z / 0.3)))
      }
      shape.computeVertexNormals()
      return shape
    }
    for (const s of [-1, 1]) {
      const [x, y, z] = [s * 0.443, 0.919, 0.39]
      k.add(cloth([[0, 0.062, 0.062, -0.047], [0.07, 0.069, 0.07, -0.03], [0.15, 0.079, 0.083, -0.015], [0.25, 0.091, 0.098, -0.002], [0.36, 0.097, 0.105]]), CLOTH, x, y, z, o)
      k.add(cloth([[0.35, 0.098, 0.106], [0.352, 0.1, 0.108], [0.376, 0.1, 0.108], [0.38, 0.097, 0.105], [0.379, 0.09, 0.098], [0.374, 0.0885, 0.0965]]), RED, x, y, z, {...o, line: 0.5, cast: false})
      // From the rim backwards, which turns the wall to face inwards. The end one is the dark at the bottom.
      k.add(cloth([[0.376, 0.0895, 0.0975], [0.334, 0.086, 0.093]]), INK[1], x, y, z, {...o, outline: false, cast: false})
      k.add(cloth([[0.33, 0.087, 0.094], [0.336, 0.087, 0.094]], false), INK[0], x, y, z, {...o, outline: false, cast: false})
      const cuff = (points: Dot[], c: Col, line: number) => {
        const ring = k.add(new THREE.LatheGeometry(points.map(([r, h]) => new THREE.Vector2(r, h)), 24), c, s * 0.4415, 0.899, 0.715, {...o, cast: false, outline: line > 0, line})
        ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, -0.42, 1).normalize())
      }
      cuff([[0.05, 0], [0.052, 0.036], [0.051, 0.039], [0.046, 0.039], [0.045, 0.035]], DEEP_RED, 0.4)
      cuff([[0.046, 0.034], [0, 0.034]], INK[0], 0)
      // The glove runs on over the wrist and covers the seam where hand and forearm meet.
      k.add(tube([[s * 0.443, 0.888, 0.745], [s * 0.44, 0.866, 0.77], [s * 0.436, 0.838, 0.8]], [0.041, 0.037, 0.034], 12, 4), PAPER, 0, 0, 0, {...o, line: 0.45, cast: false})
    }
  }, arms)
}

/** An ink stone with its stick of ink, a resting brush and a seal, by the player's right hand. */
const tableware = (k: Kit) => {
  const o = {parent: k.table!, line: 0.45}
  k.box(0.13, 0.03, 0.18, INK[1], 0.68, 0.818, -0.03, {...o, ry: -0.25})
  k.box(0.105, 0.004, 0.15, INK[2], 0.68, 0.835, -0.03, {...o, ry: -0.25, outline: false, cast: false})
  k.cyl(0.043, 0.043, 0.004, INK[0], 0.682, 0.8375, -0.015, {...o, seg: 20, outline: false, cast: false})
  k.box(0.022, 0.02, 0.075, INK[0], 0.7, 0.848, -0.085, {...o, ry: 0.9})
  k.foot([0.13, 0.18], 0.68, 0.8, -0.03, {parent: k.table!, line: 0.45, ry: -0.25})
  k.foot([0.038, 0.038], 0.79, 0.8, 0.03, {parent: k.table!, line: 0.45, ry: 0.3})
  // The brush leans on the edge of the stone, its handle on the felt.
  const lie = new THREE.Vector3(-0.09, -0.03, 0.27).normalize()
  brush(k, 0.29, 0.0115, b => (b.position.set(0.655, 0.848, -0.02), b.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), lie)), k.table!)
  k.box(0.038, 0.06, 0.038, DEEP_RED, 0.79, 0.832, 0.03, {...o, ry: 0.3})
  k.ball(0.017, RED, 0.79, 0.87, 0.03, o)
}

/** Lets every ink line swell and thin like a brush line. Corners stay shut, since the weight depends only on the place. */
const brushLines = (k: Kit) => {
  const near = new Set<THREE.Object3D>()
  k.table!.traverse(object => near.add(object))
  k.root.traverse(object => {
    const mesh = object as THREE.Mesh
    if (mesh.material !== k.ink || !mesh.geometry.attributes.ink) return
    const {position, ink} = mesh.geometry.attributes
    // The band where the rail meets the felt hides one line width and no more, so lines there only thin.
    const [most, sway] = near.has(mesh) ? [0.82, 0.22] : [1, 0.73]
    for (let i = 0; i < ink.count; i++) {
      const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)]
      const press = most + sway * (0.75 * noise(x * 2.3 + y * 3.1 + z * 1.7 + 40, 2) + 0.25 * noise(x * 7 - y * 6 + z * 5 + 90, 6))
      ink.setXYZ(i, ink.getX(i) * press, ink.getY(i) * press, ink.getZ(i) * press)
    }
  })
}

export const inkWashStage: SceneDef = {
  ...base,
  name: 'Ink Wash Stage',
  mood: 'A brush painting you can sit inside. Paper white, ink black, one red sun.',
  sky: [PAPER, PAPER, PAPER],
  fog: [PAPER, 0.034],
  // The light comes from the sun's side: warm from the right, with cool paper-grey shade.
  hemi: ['#f0f2f4', '#d8cdb8', 1.05],
  key: {color: '#fff4e4', power: 2.15, pos: [5.5, 6.6, 1.6]},
  exposure: 1.24,
  bloom: [0, 0.4, 1],
  steps: 3,
  floor: 0.34,
  outline: ['#141210', 0.015],
  table: {
    shape: 'round',
    felt: '#cdc3ae',
    rim: '#35322d',
    leg: '#5f5a51',
    trim: '#a8231d',
    line: '#8f1d19',
    chips: [RED, '#34312c', '#8f897b', '#ece4d2', '#5f5a51'],
    chipMark: '#efe8d8',
    shoe: '#45413a',
    tray: '#2b2824',
    paint: c => {
      c.lineCap = c.lineJoin = 'round'
      // One great circle in a single breath, breaking up where the brush ran dry.
      const turn: Dot[] = Array.from({length: 25}, (_, i) => {
        const a = 2.2 + (i / 24) * 5.75
        return [Math.cos(a) * 610, -330 + Math.sin(a) * 545]
      })
      stroke(c, turn, 150, '#b2a894', 12, 0.6, [0.55, 0.35])
    },
  },
  dealer: {
    head: 'mask', hat: 'none', outfit: 'robe', expression: 'calm',
    skin: '#f4eee0', cloth: CLOTH, accent: RED, hair: INK[0], eye: '#43130f', shirt: '#f4eee0', gloves: '#f4eee0',
  },
  cardBack: '#2b2824',
  // A dry-brush circle round a sun.
  cardArt: c => {
    const turn: Dot[] = Array.from({length: 17}, (_, i) => [Math.cos(2 + i * 0.36) * 118, Math.sin(2 + i * 0.36) * 118])
    stroke(c, turn, 46, '#e6dfcf', 7, 0.55, [0.8, 0.3])
    c.fillStyle = RED
    c.beginPath()
    c.arc(0, 0, 48, 0, PI * 2)
    c.fill()
  },
  build: k => {
    k.root.add(wrap(backdrop(), 62))
    const haze = wrap(mist(), 58, true)
    haze.renderOrder = -2
    k.root.add(haze)
    k.tick(time => (haze.rotation.y = Math.sin(time * 0.045) * 0.09))

    // Still water is bare paper. It is not lit, so it runs into the painting without a seam.
    const paper = painting(1024, 1024, c => {
      c.fillStyle = PAPER
      c.fillRect(0, 0, 1024, 1024)
      fibres(c, 1024, 1024, 420, 9)
    })
    paper.wrapS = paper.wrapT = THREE.RepeatWrapping
    paper.repeat.set(40, 40)
    k.add(new THREE.PlaneGeometry(130, 130), new THREE.MeshBasicMaterial({map: paper, fog: false}), 0, WATER, 0, {rx: -PI / 2, outline: false, cast: false})

    k.batch(() => {
      stage(k)
      gate(k)
      plum(k)
      scroll(k)
      desk(k)
      lamp(k, 2.75, -2.75)
      grove(k, [
        [5.0, -3.6, 5.6, 0], [5.5, -4.1, 5.2, 1], [4.5, -4.5, 5.9, 0, true], [5.9, -3.4, 5.4, 1], [6.6, -4.6, 5.8, 2], [5.3, -2.6, 5.5, 0, true],
        [6.3, -0.7, 5.6, 0], [6.9, -1.4, 5.2, 1, true], [7.3, -0.4, 5.7, 2], [7.8, -2.4, 5.6, 2, true], [5.8, 0.4, 5.3, 0, true], [5.25, -5.9, 5.4, 2, true],
        [-7.2, -1.0, 5.4, 1], [-7.9, -0.4, 5.7, 2], [-6.9, 0.3, 5.2, 0, true], [-8.4, -1.8, 5.5, 2, true],
      ])
      stone(k, 5.2, -0.38, -3.7, 1.25, 0.42, 0.8, INK[1], {cast: false, line: 1.3})
      stone(k, 6.6, -0.4, -4.4, 0.8, 0.5, 0.6, INK[2], {cast: false})
      stone(k, 6.6, -0.4, -0.6, 1.1, 0.36, 0.9, INK[1], {cast: false, line: 1.3})
      stone(k, -7.4, -0.4, -0.7, 1.1, 0.4, 0.9, INK[2], {cast: false, line: 1.2})
      rings(k, 5.6, -3.9, 1.9, 1.3, 4, 0.045)
      rings(k, 6.6, -0.6, 1.4, 1.2, 3, 0.045)
      rings(k, -7.4, -0.7, 1.4, 1.2, 3, 0.045)
      // Two stones alone in open water, one on each side.
      for (const [x, z, s] of [[-9.4, -6.4, 0.75], [-10.3, -6.9, 0.45], [2.6, -9.2, 0.4], [10.6, -6.2, 0.7], [-2.7, -7.6, 0.42]]) {
        stone(k, x, WATER, z, s, s * 0.75, s * 0.7, INK[s > 0.6 ? 1 : 2], {cast: false})
        rings(k, x, z, s * 1.25, s, 3, 0.04)
      }
      // Long level strokes that lay the water flat.
      for (let i = 0; i < 70; i++) {
        const a = (k.rand() - 0.5) * 3.1
        const d = 6.2 + k.rand() ** 1.5 * 26
        const [x, z] = [Math.sin(a) * d, EYE[2] - Math.cos(a) * d]
        const long = (0.3 + k.rand() * 0.7) * (0.6 + d * 0.09)
        ripple(k, [[x - long, WATER + 0.013, z], [x - long * 0.3, WATER + 0.013, z + 0.05], [x + long * 0.4, WATER + 0.013, z - 0.04], [x + long, WATER + 0.013, z]], 0.028 + d * 0.0035, INK[i % 4 ? 4 : 3])
      }
    })
    boat(k)
    cranes(k)
    costume(k)
    k.batch(() => tableware(k), k.table!)
    brushLines(k)
    k.particles(46, RED, 0.085, [-1, 2, -3], [10, 4.6, 6.5], [0.28, -0.26, 0.05], {sway: 0.45, sprite: 'petal'})
  },
}
