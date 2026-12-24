import * as THREE from 'three'
import type {Col, Kit, SceneDef, Vec} from '../kit.ts'
import {celShade} from '../shading.ts'
import {loft, oval, tube} from '../shapes.ts'
import {PI, base, orb} from './props.ts'

// The idea of the scene: one wind from the left leans on everything, from the grass to the
// dealer's scarf, and the three-blade rotor turns up at every size, on the ridges, the fence,
// the felt, the card backs and the dealer's coat.

const EYE: Vec = [0, 1.4, 1.31]
const RAD = PI / 180
/** Which way cloth, grass and seeds are blown. */
const WIND = new THREE.Vector3(0.92, 0, -0.39)
/** Rotors look into the wind, turned a little so the player sees their faces. */
const ROTOR_YAW = -0.6
/** Where the sun stands as the player sees it, in degrees right of the dealer and above the horizon. */
const SUN = {yaw: 34, up: 5.6}

const CREAM = '#f6efdf'
const WHITE = '#fbf6ee'
const CORAL = '#ee6a4c'
const TEAL = '#1c7f97'
const GOLD = '#eeb04a'
const BRASS = '#c9964a'
const WOOD = '#a5744e'

/** A spot on the ground, by degrees to the right and metres from the player. */
const spot = (yaw: number, far: number): [number, number] => [Math.sin(yaw * RAD) * far, EYE[2] - Math.cos(yaw * RAD) * far]

const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** The hilltop: flat at the table, a little uneven further out, then falling away on every side. */
const height = (x: number, z: number): number => {
  const far = Math.hypot(x, z - EYE[2])
  const yaw = Math.abs(Math.atan2(x, EYE[2] - z)) / RAD
  const brow = 8.6 + 4 * smooth(34, 58, yaw) + Math.sin(yaw * 0.21 + x) * 0.25
  const uneven = smooth(3, 6, far) * (Math.sin(x * 0.8 + 1) * Math.cos(z * 0.6) * 0.1 + Math.sin(x * 0.33 - z * 0.5) * 0.08)
  return uneven - Math.max(0, far - brow) ** 2 * 0.06
}

/** Loose stones round the table: across, forward, size. */
const STONES: Vec[] = [[-2.5, -0.25, 0.1], [-2.3, -0.02, 0.06], [-2.05, 0.4, 0.045], [-2.6, -1.9, 0.24], [1.72, -0.55, 0.12], [1.55, 0.5, 0.1], [-1.1, 0.95, 0.07], [3.5, -1.6, 0.2], [-0.5, 0.42, 0.05], [0.52, 0.3, 0.06]]

/** The dirt path runs from beside the player through the gap in the fence. */
const PATH = new THREE.CatmullRomCurve3(
  [[2.7, 1.6], [2.15, 0.2], [2.5, -1.6], [2.95, -3.4], [4.1, -5.4], [6.2, -6.6], [8.4, -5.2]].map(([x, z]) => new THREE.Vector3(x, 0, z)),
)
const PATH_POINTS = PATH.getPoints(60)
const onPath = (x: number, z: number, room = 0.42) => PATH_POINTS.some(p => Math.hypot(p.x - x, p.z - z) < room)

const shapeOf = (positions: number[], index: number[]) => {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return geometry
}

// --- Sky -------------------------------------------------------------------------

/** The dawn sky, painted in flat bands of colour with streaks of cloud, as in a printed poster. */
const paintSky = (k: Kit) => {
  const [left, right, low, high] = [-105, 105, -12, 62]
  const canvas = document.createElement('canvas')
  canvas.width = 4096
  canvas.height = 1444
  const c = canvas.getContext('2d')!
  // From here on one unit is a degree: x to the right of the dealer, y above the horizon. A sphere
  // seen from inside is mirrored, so the picture is too.
  c.setTransform(-canvas.width / (right - left), 0, 0, -canvas.height / (high - low), (canvas.width * right) / (right - left), (canvas.height * high) / (high - low))
  c.fillStyle = '#7f8fe0'
  c.fillRect(left, low, right - left, high - low)
  const bands: [number, string][] = [[41, '#9a97e2'], [31, '#b8a0e0'], [23, '#d5a6d6'], [16.5, '#eeaac4'], [11.5, '#ffa9a4'], [7.4, '#ffaf80'], [4, '#ffc083'], [1.4, '#ffd596']]
  bands.forEach(([edge, color], i) => {
    c.fillStyle = color
    c.beginPath()
    c.moveTo(left, low)
    for (let x = left; x <= right; x += 1) {
      // Each band swells towards the sun.
      const near = Math.exp(-(((x - SUN.yaw) / 34) ** 2))
      c.lineTo(x, edge * (0.86 + near * 0.32) + Math.sin(x * 0.09 + i * 2) * 0.35 + Math.sin(x * 0.23 + i) * 0.16)
    }
    c.lineTo(right, low)
    c.fill()
  })
  for (const [r, color] of [[13, 'rgba(255,214,130,0.3)'], [8.4, 'rgba(255,222,140,0.5)'], [5.2, 'rgba(255,236,170,0.8)']] as const) {
    c.fillStyle = color
    c.beginPath()
    c.arc(SUN.yaw, SUN.up, r, 0, PI * 2)
    c.fill()
  }
  // Clouds combed out by the wind: a warm lit streak with a mauve one lying under it.
  const streak = (x: number, y: number, w: number, h: number) => {
    c.beginPath()
    c.moveTo(x - w * 0.5, y)
    c.bezierCurveTo(x - w * 0.25, y + h * 0.9, x - w * 0.05, y + h * 1.1, x + w * 0.1, y + h * 0.55)
    c.bezierCurveTo(x + w * 0.2, y + h * 0.95, x + w * 0.34, y + h * 0.5, x + w * 0.62, y + h * 0.35)
    c.bezierCurveTo(x + w * 0.3, y + h * 0.02, x + w * 0.1, y - h * 0.12, x - w * 0.5, y)
    c.fill()
  }
  const clouds: [number, number, number, number][] = [
    [-29, 8.6, 21, 1.5], [-10, 12.4, 14, 1], [17, 12.2, 17, 1.2], [47, 10.6, 22, 1.5], [70, 7.6, 20, 1.4], [-58, 11, 24, 1.8], [-78, 6.4, 20, 1.3],
    [-36, 18, 26, 2], [6, 22, 28, 2.2], [36, 19, 20, 1.6], [-14, 27, 24, 2], [62, 21, 28, 2.2], [-70, 22, 28, 2.4], [30, 30, 30, 2.4], [-46, 34, 30, 2.6],
  ]
  for (const [x, y, w, h] of clouds) {
    c.fillStyle = y > 15 ? '#a992d6' : '#e49ab8'
    streak(x + w * 0.05, y - h * 0.34, w, h)
    c.fillStyle = y > 15 ? '#f3c3d8' : '#ffe0c4'
    streak(x, y, w, h)
  }
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  const dome = new THREE.SphereGeometry(66, 60, 24, (270 - right) * RAD, (right - left) * RAD, (90 - high) * RAD, (high - low) * RAD)
  const sky = k.add(dome, new THREE.MeshBasicMaterial({map, side: THREE.BackSide, fog: false, depthWrite: false}), ...EYE, {outline: false, cast: false})
  sky.renderOrder = -0.5
}

/** A flat strip standing in a ring round the player, its top edge given in degrees above the horizon. */
const strip = (k: Kit, far: number, top: (yaw: number) => number, c: Col, parent: THREE.Object3D, bottom = -17) => {
  const positions: number[] = []
  const index: number[] = []
  const count = 720
  for (let i = 0; i <= count; i++) {
    const yaw = (i / count) * 360 - 180
    const [x, z] = [Math.sin(yaw * RAD) * far, -Math.cos(yaw * RAD) * far]
    positions.push(x, Math.tan(bottom * RAD) * far, z, x, Math.tan(top(yaw) * RAD) * far, z)
    if (i < count) index.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3)
  }
  k.add(shapeOf(positions, index), k.glow(c, 1, {fog: false}), 0, 0, 0, {parent, outline: false, cast: false})
}

/** Ridge behind ridge, with a sea of cloud lying in the valleys between them, all below the table. */
const distance = (k: Kit) => {
  const still = new THREE.Group()
  still.position.set(...EYE)
  k.root.add(still)
  // Whole waves round the circle, so the ends meet.
  const wave = (yaw: number, seed: number) => {
    const a = yaw * RAD
    return Math.sin(a * 7 + seed) * 0.5 + Math.sin(a * 13 + seed * 2.3) * 0.3 + Math.sin(a * 29 + seed * 3.1) * 0.13 + Math.sin(a * 61 + seed) * 0.05
  }
  k.batch(() => {
    const ridges: [number, number, number, number, string, string][] = [
      // Metres away, height and swing in degrees, seed, lit colour, shaded colour.
      [62, 1.2, 1.5, 1.2, '#f7b9ac', '#eaa5b4'],
      [57, -0.5, 1.3, 4.1, '#dda0ae', '#c391b8'],
      [49, -2.4, 1.2, 2.6, '#b59ab0', '#957fae'],
      [39, -4.5, 1.2, 5.3, '#8fae8c', '#5f8f8a'],
    ]
    for (const [far, y, swing, seed, lit, shade] of ridges) {
      const top = (yaw: number) => y + wave(yaw, seed) * swing
      strip(k, far, top, lit, still)
      // The shaded side: the same ridge a little nearer and slipped away from the sun.
      strip(k, far - 0.5, yaw => top(yaw + (yaw < SUN.yaw ? 1.5 : -1.5)) - 0.34 - Math.abs(Math.sin(yaw * 0.31 + seed)) * 0.45, shade, still)
    }
  }, still)
  // The cloud sea drifts slowly round.
  const banks: [number, number, number, string, string, number][] = [
    [53, -2.1, 1.3, '#ffe3c4', '#f3b6bc', 0.0016],
    [44, -4.2, 1.8, '#ffead2', '#eab0c4', 0.0026],
    [33, -7, 2.7, '#fff2e0', '#dcaed0', 0.004],
  ]
  for (const [far, y, swell, lit, shade, speed] of banks) {
    const bank = new THREE.Group()
    bank.position.set(...EYE)
    k.root.add(bank)
    const puffs = Array.from({length: 110}, (_, i) => ({at: (i / 110) * 360 - 180 + (k.rand() - 0.5) * 3, wide: 1.5 + k.rand() ** 2 * 3.6, high: (0.2 + k.rand() * 0.8) * swell}))
    const top = (yaw: number) => {
      let best = 0
      for (const {at, wide, high} of puffs) {
        const off = Math.abs(((yaw - at + 540) % 360) - 180) / wide
        if (off < 1) best = Math.max(best, high * Math.sqrt(1 - off * off))
      }
      return y + best
    }
    k.batch(() => {
      strip(k, far, top, lit, bank)
      strip(k, far - 0.3, yaw => top((((yaw + 1.1 + 540) % 360) - 180)) - 0.24 * swell - 0.1, shade, bank)
    }, bank)
    k.tick((_, delta) => (bank.rotation.y -= delta * speed))
  }
}

// --- The hilltop -----------------------------------------------------------------

const LAWN = '#7da564'
/** The deeper green in the lawn. It stays well short of a cast shadow, so that only real shadows look like one. */
const SHADY = '#749c5c'

/** Builds the ground. The answer is a function that gives the colour of the lawn at a spot. */
const hilltop = (k: Kit) => {
  const [rings, spokes] = [64, 144]
  const positions: number[] = [EYE[0], 0, EYE[2]]
  const index: number[] = []
  for (let r = 1; r <= rings; r++) {
    for (let s = 0; s < spokes; s++) {
      const [x, z] = spot((s / spokes) * 360, (r / rings) ** 1.3 * 24)
      positions.push(x, height(x, z), z)
      const [a, b] = [1 + (r - 1) * spokes + s, 1 + (r - 1) * spokes + ((s + 1) % spokes)]
      if (r === 1) index.push(0, b, a)
      else index.push(a - spokes, b - spokes, a, b - spokes, b, a)
    }
  }
  const o = {outline: false, cast: false}
  k.add(shapeOf(positions, index), LAWN, 0, 0, 0, o)

  // Blots of other greens lie just over the ground, so their edges are as crisp as the shadows.
  const blots: {c: Col; lift: number; holds: (x: number, z: number) => boolean}[] = []
  const blot = (c: Col, x: number, z: number, wide: number, deep: number, lift: number, turn: number) => {
    const at: number[] = [x, height(x, z) + lift, z]
    const tri: number[] = []
    const [round, out] = [44, 4]
    const seed = k.rand() * 9
    const edgeAt = (a: number) => 1 + Math.sin(a * 3 + seed) * 0.16 + Math.sin(a * 5 + seed * 2) * 0.11 + Math.sin(a * 11 + seed) * 0.05
    // The table's shadow falls here. A second green inside it would look like a second shadow.
    if (Math.hypot(x + 1.13, z - 1.28) < 1.3 + wide * 1.3) return
    blots.push({c, lift, holds: (px, pz) => {
      const [dx, dz] = [px - x, pz - z]
      const [u, v] = [(dx * Math.cos(turn) + dz * Math.sin(turn)) / wide, (dz * Math.cos(turn) - dx * Math.sin(turn)) / deep]
      return Math.hypot(u, v) < edgeAt(Math.atan2(v, u))
    }})
    for (let r = 1; r <= out; r++) {
      for (let i = 0; i < round; i++) {
        const a = (i / round) * PI * 2
        const edge = edgeAt(a)
        const [u, v] = [(Math.cos(a) * wide * edge * r) / out, (Math.sin(a) * deep * edge * r) / out]
        const [px, pz] = [x + u * Math.cos(turn) - v * Math.sin(turn), z + u * Math.sin(turn) + v * Math.cos(turn)]
        at.push(px, height(px, pz) + lift, pz)
        const [p, q] = [1 + (r - 1) * round + i, 1 + (r - 1) * round + ((i + 1) % round)]
        if (r === 1) tri.push(0, q, p)
        else tri.push(p - round, q - round, p, q - round, q, p)
      }
    }
    k.add(shapeOf(at, tri), c, 0, 0, 0, o)
  }
  for (let i = 0; i < 46; i++) {
    const [x, z] = spot((k.rand() - 0.5) * 200, 1.6 + k.rand() * 8)
    blot(i % 2 ? '#94b566' : SHADY, x, z, 0.5 + k.rand() * 1.1, 0.25 + k.rand() * 0.5, 0.008 + (i % 8) * 0.0012, -0.4 + k.rand() * 0.5)
  }
  const near: [number, number, number, number, number][] = [[-1.5, 0.35, 0.5, 0.26, 0], [-0.75, 0.75, 0.5, 0.2, 1], [0.7, 0.8, 0.46, 0.2, 0], [1.5, 0.15, 0.36, 0.5, 1], [-2.1, -0.9, 0.7, 0.36, 1], [0, 0.35, 0.36, 0.14, 0]]
  for (const [x, z, wide, deep, tone] of near) blot(tone ? '#94b566' : SHADY, x, z, wide, deep, 0.019, -0.2)

  // The path: a worn strip, with a paler tread down the middle and a few flat stones.
  for (const [c, half, lift] of [['#a98a68', 0.34, 0.024], ['#c8a67e', 0.2, 0.03]] as const) {
    const at: number[] = []
    const tri: number[] = []
    const points = PATH.getPoints(110)
    points.forEach((p, i) => {
      const along = PATH.getTangent(i / 110)
      const w = half * (1 + Math.sin(i * 0.9) * 0.14 + Math.sin(i * 0.37 + half * 20) * 0.16)
      for (const s of [-1, 0, 1]) {
        const [x, z] = [p.x - along.z * w * s, p.z + along.x * w * s]
        at.push(x, height(x, z) + lift, z)
      }
      if (i < 110) for (const n of [0, 1]) tri.push(i * 3 + n, i * 3 + n + 3, i * 3 + n + 1, i * 3 + n + 1, i * 3 + n + 3, i * 3 + n + 4)
    })
    const strip = shapeOf(at, tri)
    if (strip.attributes.normal.getY(4) < 0) {
      strip.setIndex(tri.reverse())
      strip.computeVertexNormals()
    }
    k.add(strip, c, 0, 0, 0, o)
  }
  for (let i = 0; i < 26; i++) {
    const p = PATH_POINTS[Math.floor(k.rand() * 48)]
    const [x, z] = [p.x + (k.rand() - 0.5) * 0.9, p.z + (k.rand() - 0.5) * 0.4]
    stone(k, x, z, 0.03 + k.rand() * 0.05, i % 2 ? '#b8aab0' : '#9a8f9e', 0.5)
  }
  blots.sort((a, b) => b.lift - a.lift)
  return (x: number, z: number): Col => blots.find(b => b.holds(x, z))?.c ?? LAWN
}

const stone = (k: Kit, x: number, z: number, r: number, c: Col, line = 0.8) => {
  const mesh = k.add(new THREE.DodecahedronGeometry(r, 0), c, x, height(x, z) + r * 0.15, z, {rx: k.rand() * 3, ry: k.rand() * 3, line})
  mesh.scale.set(1.25, 0.8, 1)
}

/** Everything the wind moves in place: grass and pennants, one mesh bent in the vertex shader. */
class Meadow {
  private readonly at: number[] = []
  private readonly tint: number[] = []
  private readonly bend: number[] = []

  /** A triangle that keeps the light of the ground, seen from both sides. */
  tri(points: [Vec, number][], c: THREE.Color) {
    for (const order of [[0, 1, 2], [0, 2, 1]]) {
      for (const i of order) {
        this.at.push(...points[i][0])
        this.bend.push(points[i][1])
        this.tint.push(c.r, c.g, c.b)
      }
    }
  }

  blade(x: number, z: number, h: number, w: number, turn: number, lean: number, root: THREE.Color, tip: THREE.Color) {
    const y = height(x, z) - 0.01
    const point = (t: number, side: number): [Vec, number] => {
      const push = lean * h * t * t
      const wide = (w * (1 - t) * side) / 2
      return [[x + WIND.x * push + Math.cos(turn) * wide, y + h * t * (1 - 0.18 * lean * t), z + WIND.z * push + Math.sin(turn) * wide], h * 0.2 * t * t]
    }
    const [a, b, c, d, e] = [point(0, -1), point(0, 1), point(0.55, -1.3), point(0.55, 1.3), point(1, 0)]
    this.tri([a, b, c], root)
    this.tri([b, d, c], root)
    this.tri([c, d, e], tip)
  }

  /** A blade seen from above: it starts as a point, is broadest a third of the way up and leans well over. */
  leaf(x: number, z: number, h: number, w: number, dx: number, dz: number, root: THREE.Color, tip: THREE.Color) {
    const y = height(x, z) - 0.004
    const long = Math.hypot(dx, dz) || 1
    const point = (t: number, side: number): [Vec, number] => {
      const out = h * t ** 1.5
      return [[x + dx * out - (dz / long) * w * side, y + h * t * (1 - 0.25 * t), z + dz * out + (dx / long) * w * side], h * 0.16 * t * t]
    }
    const [a, b, c, d] = [point(0, 0), point(0.38, -0.5), point(0.38, 0.5), point(1, 0)]
    this.tri([a, b, c], root)
    this.tri([b, d, c], tip)
  }

  build(k: Kit) {
    const geometry = new THREE.BufferGeometry()
    const count = this.at.length / 3
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.at, 3))
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({length: count * 3}, (_, i) => (i % 3 === 1 ? 1 : 0)), 3))
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.tint, 3))
    geometry.setAttribute('bend', new THREE.Float32BufferAttribute(this.bend, 1))
    const material = new THREE.MeshToonMaterial({vertexColors: true, gradientMap: k.gradient})
    const clock = {value: 0}
    material.onBeforeCompile = shader => {
      celShade(shader)
      shader.uniforms.windClock = clock
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float bend;\nuniform float windClock;')
        // Gusts cross the hilltop as broad waves, and the grass they press down catches the light.
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
	float gust = 0.5 + 0.5 * sin( dot( position.xz, vec2( 1.0, -0.42 ) ) * 1.15 + sin( position.z * 0.9 ) * 0.7 - windClock * 1.7 );
	float shiver = sin( windClock * 8.0 + position.x * 13.0 + position.z * 7.0 ) * 0.14;
	float blown = bend * ( gust * 1.5 + shiver );
	transformed.xz += vec2( 0.92, -0.39 ) * blown;
	transformed.y -= blown * 0.35;
	vColor.rgb *= 1.0 + 0.14 * step( 0.8, gust ) * step( 0.001, bend );`,
        )
    }
    k.tick(time => (clock.value = time))
    k.add(geometry, material, 0, 0, 0, {outline: false, cast: false})
  }
}

const grass = (k: Kit, meadow: Meadow, lawnAt: (x: number, z: number) => Col) => {
  const roots = ['#5d8a5e', '#6c9860', '#7da564'].map(c => new THREE.Color(c))
  const tips = ['#a3bf68', '#b5c870', '#86b06a', '#c8cc78'].map(c => new THREE.Color(c))
  const tuft = (x: number, z: number, size: number) => {
    if (onPath(x, z) || Math.hypot(x, z - EYE[2]) < 0.95 || Math.hypot(x, z + 0.4) < 0.45) return
    const [root, tip] = [roots[Math.floor(k.rand() * 3)], tips[Math.floor(k.rand() * 4)]]
    if (Math.hypot(x, z - EYE[2]) < 3.4) {
      // The player looks down on these. Their blades fan out from one spot and take the colour of the ground there.
      const lawn = new THREE.Color(lawnAt(x, z))
      const [low, high] = [lawn.clone().lerp(tip, 0.25), lawn.lerp(tip, 0.72)]
      for (let i = 0; i < 7; i++) {
        const [a, out] = [(i / 7) * PI * 2 + k.rand() * 0.6, 0.12 + k.rand() * 0.24]
        const h = size * (0.65 + k.rand() * 0.55)
        meadow.leaf(x, z, h, 0.013 + size * 0.055, Math.cos(a) * out + WIND.x * 0.5, Math.sin(a) * out * 0.8 + WIND.z * 0.5, low, high)
      }
      return
    }
    for (let i = 0; i < 6; i++) {
      const h = size * (0.6 + k.rand() * 0.6)
      meadow.blade(x + (k.rand() - 0.5) * size * 0.5, z + (k.rand() - 0.5) * size * 0.4, h, 0.02 + size * 0.085, (k.rand() - 0.5) * 1.2, 0.12 + k.rand() * 0.42, root, tip)
    }
  }
  for (let i = 0; i < 170; i++) {
    const [cx, cz] = spot((k.rand() - 0.5) * 190, 1.4 + k.rand() ** 0.8 * 9.2)
    const size = 0.1 + k.rand() * 0.2
    for (let n = 0; n < 6; n++) tuft(cx + (k.rand() - 0.5) * 1.1, cz + (k.rand() - 0.5) * 0.7, size * (0.7 + k.rand() * 0.6))
  }
  // Grass grows longest where a stone shelters it.
  for (const [x, z, r] of STONES) for (let i = 0; i < 5; i++) tuft(x + (i - 2) * r * 0.6, z + r * (1 - Math.abs(i - 2) * 0.25), 0.05 + r * 0.7)
  // A ring round the foot of the table, where the mower cannot reach.
  for (let i = 0; i < 34; i++) {
    const a = (i / 34) * PI * 2
    tuft(Math.cos(a) * (0.54 + k.rand() * 0.1), -0.4 + Math.sin(a) * (0.52 + k.rand() * 0.1), 0.1 + k.rand() * 0.07)
  }
}

/** Little triangles on a sagging cord, each with a dark edge, blown out by the same gusts as the grass. */
const pennants = (k: Kit, meadow: Meadow, from: Vec, to: Vec, count: number, sag: number) => {
  const at = (t: number): Vec => [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t - Math.sin(t * PI) * sag, from[2] + (to[2] - from[2]) * t]
  const ink = new THREE.Color('#40284a')
  const colors = [CORAL, CREAM, '#2a9bb0', GOLD].map(c => new THREE.Color(c))
  k.add(tube(Array.from({length: 9}, (_, i) => at(i / 8)), Array(9).fill(0.009), 6, 2), '#40284a', 0, 0, 0, {outline: false, cast: false})
  for (let i = 0; i < count; i++) {
    const [a, b] = [at((i + 0.14) / count), at((i + 0.86) / count)]
    const drop = 0.19
    const face = (grow: number, back: number, c: THREE.Color) =>
      meadow.tri([
        [[a[0] - grow, a[1] + grow * 0.6, a[2] - back], 0],
        [[b[0] + grow, b[1] + grow * 0.6, b[2] - back], 0],
        [[(a[0] + b[0]) / 2 + 0.07, (a[1] + b[1]) / 2 - drop - grow * 2, (a[2] + b[2]) / 2 - back], 0.1],
      ], c)
    face(0.014, 0.012, ink)
    face(0, 0, colors[i % 4])
  }
}

const flower = (k: Kit, x: number, z: number, h: number, petal: Col, heart: Col) => {
  const y = height(x, z)
  const top: Vec = [x + WIND.x * h * 0.35, y + h, z + WIND.z * h * 0.35]
  k.add(tube([[x, y - 0.02, z], [x + WIND.x * h * 0.1, y + h * 0.55, z], top], [0.006, 0.005, 0.005], 5, 2), '#4f7f58', 0, 0, 0, {outline: false, cast: false})
  const o = {line: 0.35, cast: false}
  const r = 0.026
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * PI * 2 + x * 7
    const leaf = k.add(new THREE.SphereGeometry(r, 7, 5), petal, top[0] + Math.cos(a) * r * 1.15, top[1] + Math.sin(a) * r * 0.75, top[2] + Math.sin(a) * r * -0.7, o)
    leaf.scale.set(1, 0.85, 0.75)
  }
  k.add(new THREE.SphereGeometry(r * 0.75, 7, 5), heart, top[0], top[1] + 0.012, top[2] + 0.02, {outline: false, cast: false})
}

const flowers = (k: Kit) => {
  const kinds: [Col, Col][] = [['#fff6ea', GOLD], ['#f48a8a', '#ffe6a8'], ['#fff6ea', GOLD], ['#8f8ee0', '#fff0c0'], [GOLD, '#b5653a']]
  for (let i = 0; i < 16; i++) {
    const [cx, cz] = spot(-88 + i * 11.6 + (k.rand() - 0.5) * 6, 2.5 + k.rand() * 3.2)
    const [petal, heart] = kinds[i % kinds.length]
    for (let n = 0; n < 5; n++) {
      const [x, z] = [cx + (k.rand() - 0.5) * 0.7, cz + (k.rand() - 0.5) * 0.6]
      if (!onPath(x, z, 0.4) && Math.hypot(x / 1.3, (z + 0.4) / 1.1) > 1) flower(k, x, z, 0.14 + k.rand() * 0.16, petal, heart)
    }
  }
}

// --- Turbines ----------------------------------------------------------------------

/** One blade a metre long: round at the root, broadest near it, thinning and untwisting to the tip. */
const bladeShape = (from: number, to: number, fat = 1) => {
  const at = (y: number): [number, number] => {
    const rings = [[0, 0.036, 0.036], [0.07, 0.036, 0.036], [0.22, 0.074, 0.024], [0.6, 0.048, 0.015], [1, 0.013, 0.007]]
    let i = 0
    while (i < rings.length - 2 && rings[i + 1][0] < y) i++
    const t = (y - rings[i][0]) / (rings[i + 1][0] - rings[i][0])
    return [(rings[i][1] + (rings[i + 1][1] - rings[i][1]) * t) * fat, (rings[i][2] + (rings[i + 1][2] - rings[i][2]) * t) * fat]
  }
  const levels = [0, 0.07, 0.14, 0.22, 0.4, 0.6, 0.8, 1].filter(y => y > from && y < to)
  const geometry = loft([from, ...levels, to].map(y => [y, ...at(y)]), {power: 2, seg: 10, steps: 1})
  const {position} = geometry.attributes
  const p = new THREE.Vector3()
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i)
    const t = smooth(0.05, 0.25, p.y)
    // One edge runs straight and the other bellies out.
    p.x += t * (at(p.y)[0] / fat) * 0.7
    p.applyAxisAngle(new THREE.Vector3(0, 1, 0), t * (1 - p.y) * 0.5)
    position.setXYZ(i, p.x, p.y, p.z)
  }
  geometry.computeVertexNormals()
  return geometry
}

/** A rotor on its own axle, `r` metres from the middle to a tip. */
const rotor = (k: Kit, parent: THREE.Object3D, r: number, speed: number, start: number, o: {line: number; cast: boolean}) => {
  const spin = new THREE.Group()
  spin.rotation.z = start
  parent.add(spin)
  k.batch(() => {
    for (let i = 0; i < 3; i++) {
      const arm = new THREE.Group()
      arm.rotation.z = (i / 3) * PI * 2
      arm.scale.setScalar(r)
      spin.add(arm)
      k.add(bladeShape(0.03, 1), WHITE, 0, 0, 0, {parent: arm, ...o})
      k.add(bladeShape(0.72, 0.88, 1.16), CORAL, 0, 0, 0, {parent: arm, outline: false, cast: false})
    }
    const nose = k.add(new THREE.SphereGeometry(0.075 * r, 14, 10), WHITE, 0, 0, 0.01 * r, {parent: spin, ...o})
    nose.scale.z = 1.5
  }, spin)
  k.tick((_, delta) => (spin.rotation.z -= delta * speed))
}

/** A whole turbine, placed by where the player sees its hub: degrees right, metres away, degrees up, reach in degrees. */
const turbine = (k: Kit, yaw: number, far: number, up: number, reach: number, speed: number, foot = -9) => {
  const [x, z] = spot(yaw, far)
  const y = EYE[1] + Math.tan(up * RAD) * far
  const r = Math.tan(reach * RAD) * far
  // Lines are in metres, so a far one needs a heavier line to show at all.
  const o = {line: Math.min(4, Math.max(1, far / 9)), cast: false}
  const head = new THREE.Group()
  head.position.set(x, y, z)
  head.rotation.y = ROTOR_YAW
  k.root.add(head)
  k.batch(() => {
    const tall = y - foot
    k.cyl(0.042 * r, 0.042 * r + tall * 0.018, tall, WHITE, x, foot + tall / 2, z, {...o, seg: 16})
    k.cyl(0.05 * r + 0.002, 0.052 * r + 0.004, 0.12 * r, CORAL, x, y - 0.5 * r, z, {outline: false, cast: false, seg: 16})
    k.rbox(0.13 * r, 0.14 * r, 0.42 * r, WHITE, 0, 0.02 * r, -0.05 * r, {parent: head, ...o})
    k.rbox(0.135 * r, 0.04 * r, 0.36 * r, '#c9bcd0', 0, -0.03 * r, -0.06 * r, {parent: head, outline: false, cast: false})
  })
  const axle = new THREE.Group()
  axle.position.set(0, 0.02 * r, 0.24 * r)
  head.add(axle)
  rotor(k, axle, r, speed, k.rand() * 2, o)
}

/** The nearest turbine, close enough to see how its tower is made. */
const greatTurbine = (k: Kit) => {
  const [x, z] = spot(61, 10.4)
  const y = height(x, z)
  const top = 6.4
  const toPlayer = Math.atan2(EYE[0] - x, EYE[2] - z)
  const head = new THREE.Group()
  head.position.set(x, top, z)
  head.rotation.y = ROTOR_YAW
  const g = new THREE.Group()
  g.position.set(x, y, z)
  g.rotation.y = toPlayer
  k.root.add(head, g)
  const o = {parent: g}
  const wall = (h: number) => 0.62 - ((h - 0.2) / 6) * 0.34
  k.batch(() => {
    k.cyl(1.15, 1.25, 0.3, '#b9b0bd', 0, 0.02, 0, {...o, seg: 28})
    k.cyl(wall(top), 0.62, top - 0.2, WHITE, 0, (top + 0.2) / 2, 0, {...o, seg: 28})
    // Flanges where the sections of the tower are bolted together.
    for (const h of [0.24, 2.2, 4.3]) k.cyl(wall(h) + 0.06, wall(h) + 0.06, 0.1, '#d5cbd6', 0, h, 0, {...o, seg: 28})
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * PI * 2
      for (const h of [0.31, 2.27]) k.cyl(0.022, 0.022, 0.05, '#8d8296', Math.cos(a) * (wall(h) + 0.03), h, Math.sin(a) * (wall(h) + 0.03), {...o, seg: 6, line: 0.3, cast: false})
    }
    for (const h of [2.75, 3.15]) k.cyl(wall(h + 0.1) + 0.012, wall(h - 0.1) + 0.012, 0.22, CORAL, 0, h, 0, {...o, seg: 28, line: 0.6, cast: false})
    // The door, its frame, a vent, and the steps up to it.
    k.rbox(0.56, 1.12, 0.12, '#d5cbd6', 0, 0.98, 0.56, o)
    k.rbox(0.44, 0.98, 0.08, TEAL, 0, 0.95, 0.61, {...o, line: 0.6})
    for (let i = 0; i < 4; i++) k.box(0.26, 0.022, 0.02, '#145f72', 0, 1.18 + i * 0.05, 0.655, {...o, outline: false, cast: false})
    k.ball(0.025, GOLD, 0.15, 0.92, 0.66, {...o, line: 0.4, cast: false})
    for (let i = 0; i < 3; i++) k.rbox(0.7, 0.1, 0.24, '#a89dae', 0, 0.32 - i * 0.12, 0.84 + i * 0.22, o)
    for (const s of [-0.36, 0.36]) {
      k.limb([s, 0.3, 0.8], [s, 1.0, 0.8], 0.018, GOLD, {...o, line: 0.5})
      k.limb([s, 1.0, 0.8], [s, 0.62, 1.36], 0.018, GOLD, {...o, line: 0.5})
      k.limb([s, 0.0, 1.36], [s, 0.62, 1.36], 0.018, GOLD, {...o, line: 0.5})
    }
    k.rbox(0.6, 0.62, 1.8, WHITE, 0, 0.06, -0.3, {parent: head})
    k.rbox(0.62, 0.14, 1.5, '#c9bcd0', 0, -0.14, -0.32, {parent: head, outline: false, cast: false})
  })
  const axle = new THREE.Group()
  axle.position.set(0, 0.06, 0.86)
  head.add(axle)
  rotor(k, axle, 3.5, 0.5, 0.35, {line: 1, cast: true})
}

/** A toy rotor on a stick: the big ones' shape again in bright colours. */
const pinwheel = (k: Kit, x: number, y: number, z: number, r: number, speed: number, parent: THREE.Object3D = k.root) => {
  const axle = new THREE.Group()
  axle.position.set(x, y, z)
  axle.rotation.y = ROTOR_YAW * 0.6
  parent.add(axle)
  const spin = new THREE.Group()
  axle.add(spin)
  k.batch(() => {
    const vane = new THREE.Shape()
    vane.moveTo(0, 0)
    vane.bezierCurveTo(-0.1, 0.3, -0.02, 0.8, 0.12, 1)
    vane.bezierCurveTo(0.5, 0.8, 0.5, 0.3, 0, 0)
    const cut = new THREE.ExtrudeGeometry(vane, {depth: 0.05, bevelEnabled: false, curveSegments: 6})
    ;[CORAL, CREAM, '#2a9bb0'].forEach((c, i) => {
      const mesh = k.add(cut, c, 0, 0, 0, {parent: spin, rz: (i / 3) * PI * 2, line: 0.6, cast: false})
      mesh.scale.setScalar(r)
    })
    k.ball(r * 0.13, GOLD, 0, 0, r * 0.08, {parent: spin, line: 0.4, cast: false})
  }, spin)
  k.tick((time, delta) => (spin.rotation.z -= delta * speed * (1 + Math.sin(time * 0.9 + x) * 0.45)))
}

/** Three cups on a spindle, which measure the wind. */
const cups = (k: Kit, x: number, y: number, z: number, size: number, parent: THREE.Object3D, c: Col = CORAL) => {
  const spin = new THREE.Group()
  spin.position.set(x, y, z)
  parent.add(spin)
  k.batch(() => {
    k.ball(0.18 * size, GOLD, 0, 0, 0, {parent: spin, line: 0.5, cast: false})
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * PI * 2
      const [cx, cz] = [Math.cos(a) * size, Math.sin(a) * size]
      k.limb([0, 0, 0], [cx, 0, cz], 0.045 * size, '#5a4a62', {parent: spin, outline: false, cast: false})
      k.add(new THREE.SphereGeometry(0.32 * size, 12, 8), c, cx, 0, cz, {parent: spin, line: 0.5, cast: false})
    }
  }, spin)
  k.tick((time, delta) => (spin.rotation.y -= delta * (4.5 + Math.sin(time * 0.8) * 1.8)))
}

// --- Things on the hilltop ------------------------------------------------------------

const fence = (k: Kit, meadow: Meadow) => {
  const place = (yaw: number) => spot(yaw, 5.7 + 2.2 * (1 - Math.cos(yaw * RAD)))
  const yaws = Array.from({length: 17}, (_, i) => -88 + i * 11)
  yaws.forEach((yaw, i) => {
    const [x, z] = place(yaw)
    const y = height(x, z)
    const gate = yaw === 22 || yaw === 33
    const tall = gate ? 1.18 : 0.86 + k.rand() * 0.08
    // Years of wind have pushed the posts over.
    k.rbox(0.11, tall, 0.1, WOOD, x, y + tall / 2 - 0.04, z, {rz: -0.05 - k.rand() * 0.07, ry: -yaw * RAD})
    k.rbox(0.135, 0.05, 0.125, '#8a5c40', x + tall * 0.035, y + tall - 0.03, z, {ry: -yaw * RAD, line: 0.7, cast: false})
    if (yaw === 22 || i === yaws.length - 1) return
    const [x2, z2] = place(yaws[i + 1])
    const y2 = height(x2, z2)
    for (const h of [0.34, 0.64]) {
      const [a, b] = [new THREE.Vector3(x, y + h, z), new THREE.Vector3(x2, y2 + h + (k.rand() - 0.5) * 0.06, z2)]
      const mid = a.clone().add(b).multiplyScalar(0.5)
      const rail = k.rbox(a.distanceTo(b) + 0.1, 0.075, 0.045, h > 0.5 ? '#b98560' : WOOD, mid.x, mid.y, mid.z + 0.05, {line: 0.8})
      rail.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), b.sub(a).normalize())
    }
  })
  const topOf = (yaw: number, h: number): Vec => {
    const [x, z] = place(yaw)
    return [x, height(x, z) + h, z]
  }
  for (const [yaw, r] of [[33, 0.2], [-33, 0.17], [-77, 0.18], [66, 0.18]]) {
    const [x, y, z] = topOf(yaw, yaw === 33 ? 1.38 : 1.18)
    k.limb([x, y - 0.45, z + 0.03], [x, y, z + 0.03], 0.012, CREAM, {line: 0.5})
    pinwheel(k, x, y, z + 0.08, r, 3.2 + r)
  }
  pennants(k, meadow, topOf(33, 1.12), [spot(47, 6.6)[0], 1.75, spot(47, 6.6)[1]], 7, 0.2)
}

/** A thorn tree the wind has combed to one side, with its leaves in flat layers. */
const bentTree = (k: Kit, meadow: Meadow) => {
  const [x, z] = spot(-42.5, 6.4)
  const y = height(x, z)
  const at = (dx: number, dy: number, dz = 0): Vec => [x + dx, y + dy, z + dz]
  const bark = '#7a5560'
  k.add(tube([at(-0.1, -0.1), at(-0.12, 0.5), at(0.12, 1.05), at(0.62, 1.5), at(1.15, 1.78)], [0.2, 0.13, 0.115, 0.085, 0.04], 10, 5), bark, 0, 0, 0)
  k.add(tube([at(0.05, 0.95), at(-0.02, 1.4, 0.05), at(0.28, 1.85, 0.05)], [0.09, 0.065, 0.035], 8, 4), bark, 0, 0, 0)
  k.add(tube([at(0.4, 1.33), at(0.75, 1.35, 0.15), at(1.15, 1.42, 0.2)], [0.06, 0.045, 0.025], 8, 4), bark, 0, 0, 0)
  for (const [dx, dz] of [[-0.3, 0.12], [0.16, 0.2], [0.1, -0.2]]) k.add(tube([at(-0.08, 0.14), at(dx, -0.04, dz)], [0.08, 0.04], 8, 3), bark, 0, 0, 0)
  // Each layer is a flat cushion with a blunt edge to the wind and a long tail behind it.
  const layer = (dx: number, dy: number, dz: number, long: number, thick: number, c: Col) => {
    const cushion = new THREE.SphereGeometry(1, 26, 14)
    const {position} = cushion.attributes
    for (let i = 0; i < position.count; i++) {
      const [px, py, pz] = [position.getX(i), position.getY(i), position.getZ(i)]
      const tail = Math.max(0, px)
      const lobes = 1 + Math.sin(px * 7 + pz * 5 + dx * 9) * 0.07
      position.setXYZ(i, px * (1 + tail * 0.5), (py * (py < 0 ? 0.45 : 1) * lobes + tail * 0.35) * (1 - tail * 0.45), pz * (1 - tail * 0.5) * lobes)
    }
    cushion.computeVertexNormals()
    k.add(cushion, c, ...at(dx, dy, dz), {rz: 0.1}).scale.set(long, thick, long * 0.62)
  }
  const cushions: [number, number, number, number, number, Col][] = [
    [1.3, 1.42, 0.2, 0.34, 0.13, '#5c8f6a'], [0.86, 1.5, 0.32, 0.26, 0.11, '#5c8f6a'], [0.14, 1.84, 0.1, 0.42, 0.18, '#5c8f6a'], [0.98, 1.84, -0.1, 0.5, 0.18, '#6b9d68'],
    [1.42, 1.88, 0.1, 0.36, 0.14, '#7bab68'], [0.42, 2.08, 0, 0.46, 0.19, '#7bab68'], [0.92, 2.16, 0.05, 0.44, 0.17, '#93bd6c'], [0.5, 2.32, 0, 0.3, 0.13, '#a3c870'],
  ]
  for (const [dx, dy, dz, long, thick, c] of cushions) {
    layer(dx, dy, dz, long, thick, c)
    // Loose leaves along the edge, all pointing down the wind.
    for (let i = 0; i < 9; i++) {
      const a = -1.5 + (i / 8) * 3.3
      const [u, v] = [Math.cos(a) * long * (Math.cos(a) > 0 ? 1.32 : 1), Math.sin(a) * long * 0.2]
      const leaf = k.add(new THREE.SphereGeometry(1, 8, 5), c, ...at(dx + u, dy + v * 0.5 + Math.max(0, Math.cos(a)) * thick * 0.5 + (k.rand() - 0.4) * 0.05, dz + long * 0.42 - i * 0.01), {rz: 0.1 + k.rand() * 0.5, line: 0.6})
      leaf.scale.set(0.1 + k.rand() * 0.04, 0.03, 0.035)
    }
  }
  // A string of pennants runs from the tree to a pole by the fence.
  const [px, pz] = spot(-13.5, 6.2)
  k.limb([px, height(px, pz), pz], [px, 1.58, pz], 0.03, WOOD, {line: 0.8})
  k.ball(0.05, GOLD, px, 1.62, pz, {line: 0.5})
  pennants(k, meadow, at(1.0, 1.66), [px, 1.55, pz], 9, 0.24)
}

/** The keeper's hut, with a lamp still lit in its window. */
const hut = (k: Kit) => {
  const [x, z] = spot(-67, 8.4)
  const g = new THREE.Group()
  g.position.set(x, height(x, z), z)
  g.rotation.y = 0.85
  k.root.add(g)
  const o = {parent: g}
  k.batch(() => {
    k.rbox(2.5, 0.22, 2, '#a89dae', 0, 0.05, 0, o)
    // The walls are one solid whose top follows the slope of the roof, so no side is left open.
    const under = (x: number) => 1.97 + x * Math.tan(0.2)
    const walls = new THREE.Shape([[-1.1, 0.15], [1.1, 0.15], [1.1, under(1.1)], [-1.1, under(-1.1)]].map(([x, y]) => new THREE.Vector2(x, y)))
    k.add(new THREE.ExtrudeGeometry(walls, {depth: 1.7, bevelEnabled: false}), '#e9dccb', 0, 0, -0.85, o)
    const bead = (h: number, x: number, z: number) => k.box(0.02, h - 0.16, 0.02, '#c4aea4', x, (h + 0.16) / 2, z, {...o, outline: false, cast: false})
    for (let i = 0; i < 9; i++) bead(under(-0.98 + i * 0.245), -0.98 + i * 0.245, 0.853)
    for (let i = 0; i < 6; i++) bead(under(1.1), 1.103, -0.61 + i * 0.245)
    for (const s of [-1.1, 1.1]) {
      const h = under(s) - 0.14
      for (const z of [-0.84, 0.84]) k.rbox(0.1, h, 0.1, CREAM, s, 0.13 + h / 2, z, {...o, line: 0.6})
    }
    // A lean-to roof of ribbed sheet, low on the windward side.
    const roof = new THREE.Group()
    roof.position.set(0, 2.0, 0)
    roof.rotation.z = 0.2
    g.add(roof)
    k.rbox(2.75, 0.09, 2.2, TEAL, 0, 0, 0, {parent: roof})
    for (let i = 0; i < 12; i++) k.rbox(0.05, 0.05, 2.22, '#2a9bb0', -1.25 + i * 0.227, 0.055, 0, {parent: roof, outline: false, cast: false})
    k.rbox(1.1, 0.03, 0.7, '#3a3f78', -0.2, 0.2, 0.3, {parent: roof, rx: 0.35, line: 0.7})
    for (let i = 0; i < 3; i++) k.box(0.012, 0.004, 0.68, '#aeb4ee', -0.47 + i * 0.27, 0.218, 0.3, {parent: roof, rx: 0.35, outline: false, cast: false})
    // Door and window.
    k.rbox(0.66, 1.3, 0.08, CREAM, -0.52, 0.83, 0.87, {...o, line: 0.7})
    k.rbox(0.54, 1.18, 0.08, CORAL, -0.52, 0.8, 0.89, {...o, line: 0.6})
    k.ball(0.03, GOLD, -0.33, 0.8, 0.95, {...o, line: 0.4})
    k.rbox(0.78, 0.62, 0.07, CREAM, 0.5, 1.12, 0.87, {...o, line: 0.7})
    k.box(0.64, 0.48, 0.04, k.glow('#ffcf7a', 1.25), 0.5, 1.12, 0.892, {...o, outline: false, cast: false})
    k.box(0.03, 0.48, 0.03, CREAM, 0.5, 1.12, 0.92, {...o, outline: false, cast: false})
    k.box(0.64, 0.03, 0.03, CREAM, 0.5, 1.12, 0.92, {...o, outline: false, cast: false})
    k.rbox(0.8, 0.13, 0.18, WOOD, 0.5, 0.75, 0.95, {...o, line: 0.6})
    for (let i = 0; i < 5; i++) k.ball(0.07, i % 2 ? '#f48a8a' : '#fff6ea', 0.2 + i * 0.15, 0.87, 0.95, {...o, line: 0.4, cast: false})
    k.rbox(0.8, 0.1, 0.4, '#a89dae', -0.52, 0.12, 1.15, o)
    // Things left out by the wall.
    k.rbox(0.5, 0.42, 0.42, WOOD, 1.0, 0.3, 1.2, {...o, ry: 0.3})
    k.rbox(0.36, 0.3, 0.34, '#b98560', 1.02, 0.67, 1.2, {...o, ry: -0.2})
    k.cyl(0.14, 0.11, 0.24, '#2a9bb0', 0.45, 0.2, 1.25, {...o, seg: 14})
    k.cyl(0.03, 0.03, 1.3, '#8d8296', 0.85, 2.7, -0.3, {...o, seg: 8, line: 0.7})
  })
  cups(k, 0.85, 3.38, -0.3, 0.26, g)
}

/** Boulders with a striped windsock standing among them. */
const windsock = (k: Kit) => {
  const [x, z] = spot(47, 6.6)
  const y = height(x, z)
  k.batch(() => {
    k.cyl(0.03, 0.045, 2.6, CREAM, x, y + 1.3, z, {seg: 10})
    k.ball(0.055, GOLD, x, y + 2.62, z, {line: 0.6})
    for (const [dx, dz, r, c] of [[0.35, 0.2, 0.42, '#b1a3b4'], [-0.3, 0.34, 0.3, '#9a8da4'], [0.95, 0.35, 0.26, '#b1a3b4'], [0.05, 0.7, 0.17, '#c2b3bd'], [0.7, 0.8, 0.14, '#9a8da4']] as const) {
      stone(k, x + dx, z + dz, r, c, 1)
    }
  })
  const sock = new THREE.Group()
  sock.position.set(x, y + 2.42, z)
  k.root.add(sock)
  k.batch(() => {
    k.add(new THREE.TorusGeometry(0.17, 0.014, 8, 22), '#5a4a62', 0.05, 0, 0, {parent: sock, ry: PI / 2, line: 0.5, cast: false})
    for (let i = 0; i < 5; i++) {
      const [r1, r2] = [0.165 - i * 0.02, 0.165 - (i + 1) * 0.02]
      k.cyl(r2, r1, 0.24, i % 2 ? CREAM : CORAL, 0.17 + i * 0.235, -i * i * 0.012, 0, {parent: sock, rz: -PI / 2 - i * 0.035, seg: 18, line: 0.7})
    }
  }, sock)
  k.tick(time => {
    sock.rotation.y = 0.36 + Math.sin(time * 1.1) * 0.14
    sock.rotation.z = -0.1 + Math.sin(time * 2.3) * 0.06 + Math.sin(time * 5.1) * 0.025
  })
}

/** A diamond kite on a long line, dipping and climbing. */
const kite = (k: Kit) => {
  const g = new THREE.Group()
  const [x, z] = spot(-55, 13)
  g.position.set(x, 4.6, z)
  k.root.add(g)
  k.batch(() => {
    const [w, up, down] = [0.55, 0.5, 0.85]
    const quarter = (sx: number, sy: number, c: Col) => {
      const at: Vec[] = [[0, 0, 0.06], [sx * w, 0, 0], [0, sy > 0 ? up : -down, 0]]
      k.add(shapeOf((sx * sy > 0 ? at : [at[0], at[2], at[1]]).flat(), [0, 1, 2]), c, 0, 0, 0, {parent: g, line: 1.6, cast: false})
    }
    quarter(1, 1, CORAL)
    quarter(-1, 1, CREAM)
    quarter(-1, -1, CORAL)
    quarter(1, -1, TEAL)
    k.add(tube([[0, -down, 0], [0.2, -down - 0.4, 0], [0.12, -down - 0.8, 0], [0.4, -down - 1.2, 0]], [0.014, 0.014, 0.014, 0.01], 6, 5), '#5a4a62', 0, 0, 0, {parent: g, outline: false, cast: false})
    for (const [tx, ty] of [[0.19, 0.38], [0.12, 0.78], [0.4, 1.18]]) k.rbox(0.24, 0.09, 0.02, GOLD, tx, -down - ty, 0, {parent: g, rz: 0.4, line: 1, cast: false})
  }, g)
  k.tick(time => {
    g.position.y = 4.6 + Math.sin(time * 0.7) * 0.35
    g.position.x = x + Math.sin(time * 0.43) * 0.6
    g.rotation.z = -0.35 + Math.sin(time * 0.9) * 0.2
  })
}

/** Long pale strokes that draw themselves across the air and curl over, as in a brush drawing of wind. */
const windLines = (k: Kit) => {
  const lines: [number, number, number, number, number][] = [[-5.7, 2.3, -6.5, 3.2, 0], [1.3, 2.75, -7.5, 3.6, 0.9], [-9, 2.5, -4.5, 5, 1.3], [5.6, 2.1, -4.6, 5, 0.4], [-2.4, 4.4, -9, 7, 1.6]]
  const count = 64
  const white = new THREE.MeshBasicMaterial({color: '#fffaf0', vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false})
  for (const [x, y, z, long, wait] of lines) {
    const loop = 0.09 * long
    const path = Array.from({length: count + 1}, (_, i): [number, number] => {
      const t = i / count
      // Run along, turn once over the top, run on.
      const turn = Math.min(1, Math.max(0, (t - 0.55) / 0.27))
      const a = turn * PI * 2
      const run = Math.min(t, 0.55) + Math.max(0, t - 0.82) + turn * 0.05
      return [run * long * 1.2 + Math.sin(a) * loop, Math.sin(run * 6) * 0.05 * long + (1 - Math.cos(a)) * loop * 0.8]
    })
    const at: number[] = []
    const tri: number[] = []
    path.forEach(([px, py], i) => {
      const [a, b] = [path[Math.max(0, i - 1)], path[Math.min(count, i + 1)]]
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
      const w = (0.028 * Math.sin((i / count) * PI) ** 0.5) / (Math.hypot(dx, dy) || 1)
      at.push(px - dy * w, py + dx * w, 0, px + dy * w, py - dx * w, 0)
      if (i < count) tri.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
    })
    const geometry = shapeOf(at, tri)
    const tint = new THREE.Float32BufferAttribute(new Float32Array((count + 1) * 8).fill(1), 4)
    geometry.setAttribute('color', tint)
    const mesh = k.add(geometry, white, x, y, z, {outline: false, cast: false, ry: 0.12})
    k.tick(time => {
      const front = (time * 0.3 + wait) % 2.2
      mesh.visible = front < 1.95
      if (!mesh.visible) return
      for (let i = 0; i <= count; i++) {
        const behind = front - i / count
        const alpha = behind < 0 ? 0 : Math.min(1, behind * 14) * Math.max(0, 1 - behind / 0.95) * 0.9
        tint.setW(i * 2, alpha)
        tint.setW(i * 2 + 1, alpha)
      }
      tint.needsUpdate = true
    })
  }
}

// --- The dealer and the table ------------------------------------------------------------

/** Three curved blades round a hub, drawn on a canvas `r` units wide. */
const drawRotor = (c: CanvasRenderingContext2D, x: number, y: number, r: number, turn: number) => {
  for (let i = 0; i < 3; i++) {
    c.save()
    c.translate(x, y)
    c.rotate(turn + (i / 3) * PI * 2)
    c.beginPath()
    c.moveTo(-r * 0.05, -r * 0.12)
    c.bezierCurveTo(-r * 0.09, -r * 0.5, -r * 0.04, -r * 0.8, 0, -r)
    c.bezierCurveTo(r * 0.14, -r * 0.7, r * 0.24, -r * 0.4, r * 0.07, -r * 0.12)
    c.fill()
    c.restore()
  }
  c.beginPath()
  c.arc(x, y, r * 0.1, 0, PI * 2)
  c.fill()
}

/** A wind-farm keeper: flying goggles, a badge, and a scarf and hair that will not lie down. */
const dressDealer = (k: Kit) => {
  const {body, head} = k.dealer!
  k.batch(() => {
    const o = {parent: head, line: 0.4, cast: false}
    // Goggles pushed up on the cap.
    for (const s of [-1, 1]) {
      k.add(new THREE.TorusGeometry(0.041, 0.0115, 10, 24), BRASS, s * 0.053, 0.166, 0.184, {...o, rx: -0.32, ry: s * 0.24})
      const lens = k.add(new THREE.SphereGeometry(0.038, 16, 10), '#8fe0ea', s * 0.053, 0.166, 0.182, {...o, outline: false, rx: -0.32, ry: s * 0.24})
      lens.scale.z = 0.44
      k.add(tube([[s * 0.026, 0.172, 0.204], [s * 0.058, 0.186, 0.203]], [0.004, 0.0025], 6, 2), WHITE, 0, 0, 0, {...o, outline: false})
      k.add(tube([[s * 0.094, 0.16, 0.166], [s * 0.165, 0.152, 0.1], [s * 0.196, 0.142, 0]], [0.013, 0.013, 0.012], 8, 4), '#5a3a44', 0, 0, 0, o)
      // Cheeks pinched pink by the cold.
      const cheek = k.add(new THREE.SphereGeometry(1, 12, 8), '#e88a74', s * 0.092, -0.052, 0.128, {...o, outline: false, ry: s * 0.62})
      cheek.scale.set(0.021, 0.012, 0.005)
    }
    // The cap's band sits a little proud, so that no hair comes through between it and the peak.
    k.add(loft([[0.06, 0.187, 0.19], [0.12, 0.187, 0.193]], {power: 2, seg: 36}), '#12586a', 0, 0.004, 0, {...o, rx: -0.27})
    k.limb([-0.014, 0.166, 0.194], [0.014, 0.166, 0.194], 0.008, BRASS, o)
    // Hair blown out to the lee side.
    for (const [y, reach, drop] of [[0.03, 0.25, -0.02], [-0.045, 0.31, -0.035], [-0.115, 0.3, -0.03]]) {
      k.add(tube([[0.12, y + 0.03, -0.03], [0.19, y - 0.012, -0.035], [reach - 0.04, y - drop - 0.012, -0.05], [reach, y - drop + 0.03, -0.06]], [0.046, 0.038, 0.022, 0.004], 12, 5), k.def.dealer.hair, 0, 0, 0, {...o, line: 0.5})
    }
  }, head)

  k.batch(() => {
    const o = {parent: body, line: 0.45, cast: false}
    // The scarf, wound twice.
    for (const [y, r, thick, tip, c] of [[1.425, 0.098, 0.036, 0.16, CORAL], [1.468, 0.086, 0.031, -0.06, '#f47f5c']] as const) {
      k.add(new THREE.TorusGeometry(r, thick, 12, 30), c, 0, y, 0.014, {...o, rx: PI / 2 + tip, line: 0.6})
    }
    k.add(new THREE.SphereGeometry(0.042, 14, 10), '#f47f5c', 0.075, 1.415, 0.095, o)
    // A cloth patch on the chest with a toy rotor sewn on it.
    const [x, y, z] = [-0.165, 1.12, 0.142]
    k.rbox(0.092, 0.092, 0.03, TEAL, x, y, z - 0.008, o)
    for (let i = 0; i < 3; i++) {
      const arm = new THREE.Group()
      arm.position.set(x, y, z + 0.008)
      arm.rotation.z = (i / 3) * PI * 2 + 0.3
      arm.scale.setScalar(0.037)
      body.add(arm)
      k.add(bladeShape(0.03, 1, 3.4), i ? CREAM : CORAL, 0, 0, 0, {parent: arm, outline: false, cast: false})
    }
  }, body)

  // The loose end of the scarf streams out over the shoulder. It is a ribbon whose points are moved each frame.
  const rings = 22
  const at = new Array<number>((rings + 1) * 12).fill(0)
  const tri: number[] = []
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < 4; j++) {
      const [a, b] = [i * 4 + j, i * 4 + ((j + 1) % 4)]
      tri.push(a, b, a + 4, b, b + 4, a + 4)
    }
  }
  tri.push(0, 2, 1, 0, 3, 2, rings * 4, rings * 4 + 1, rings * 4 + 2, rings * 4, rings * 4 + 2, rings * 4 + 3)
  const ribbon = shapeOf(at, tri)
  const {position} = ribbon.attributes as {position: THREE.BufferAttribute}
  const blow = (time: number) => {
    for (let i = 0; i <= rings; i++) {
      const t = i / rings
      const loose = t * (0.4 + t * 0.6)
      const wave = Math.sin(time * 4.2 - t * 7) * 0.055 * loose + Math.sin(time * 2.1 - t * 4) * 0.03 * loose
      const x = 0.08 + t * 0.56
      const y = 1.425 + t * 0.13 - t * t * 0.03 + wave
      const z = 0.085 - Math.min(1, t * 3) * 0.13 + Math.sin(time * 3.3 - t * 6) * 0.045 * loose - t * 0.06
      const half = 0.034 + t * 0.03
      const tilt = Math.sin(time * 3 - t * 5) * 0.02 * loose
      ;[[-1, 0.007], [-1, -0.007], [1, -0.007], [1, 0.007]].forEach(([side, thick], j) => position.setXYZ(i * 4 + j, x - wave * side * 0.3, y + half * side, z + thick + tilt * side))
    }
    position.needsUpdate = true
    ribbon.computeVertexNormals()
  }
  blow(0)
  const tail = k.add(ribbon, CORAL, 0, 0, 0, {parent: body, line: 0.6, cast: false})
  for (const part of [tail, ...tail.children]) part.frustumCulled = false
  k.tick(blow)
}

const dressTable = (k: Kit) => {
  const table = k.table!
  const o = {parent: table, cast: false}
  k.batch(() => {
    // Iron straps hold the bent timbers of the rail together.
    const edge = oval(0.55 - 0.955, 1.16, 0.955)
    for (let i = 3; i < edge.length; i += 6) {
      const p = edge[i]
      const strap = new THREE.TorusGeometry(0.0665, 0.004, 6, 26).scale(1, 0.72, 5)
      const at = {...o, ry: Math.atan2(p.nx, p.nz) + PI / 2, line: 0.4}
      k.add(strap, '#6a5a78', p.x - p.nx * 0.065, 0.786, p.z - p.nz * 0.065, at)
      for (const out of [0.038, 0.092]) k.ball(0.0085, BRASS, p.x - p.nx * out, 0.836, p.z - p.nz * out, {...at, line: 0.3}).scale.y = 0.6
    }
    // An enamel mug.
    const [x, z] = [0.63, 0.1]
    k.foot(0.042, x, 0.8, z, {parent: table, line: 0.5})
    k.cyl(0.046, 0.042, 0.095, CREAM, x, 0.85, z, {...o, cast: true, seg: 24, line: 0.5})
    k.add(new THREE.TorusGeometry(0.046, 0.0045, 8, 26), TEAL, x, 0.8985, z, {...o, rx: PI / 2, line: 0.25})
    k.cyl(0.041, 0.041, 0.002, '#7a4a34', x, 0.8985, z, {...o, seg: 22, outline: false})
    k.add(new THREE.TorusGeometry(0.027, 0.0065, 8, 18), CREAM, x + 0.05, 0.85, z + 0.012, {...o, ry: -0.3, line: 0.4})
    k.cyl(0.0445, 0.0435, 0.014, TEAL, x, 0.835, z, {...o, seg: 24, outline: false})
    // The stand of a little wind gauge.
    k.foot(0.05, 0.84, 0.8, -0.1, {parent: table, line: 0.5})
    k.cyl(0.04, 0.05, 0.022, TEAL, 0.84, 0.813, -0.1, {...o, cast: true, seg: 20, line: 0.5})
    k.cyl(0.0065, 0.0065, 0.13, BRASS, 0.84, 0.885, -0.1, {...o, seg: 8, line: 0.4})
  }, table)
  cups(k, 0.84, 0.955, -0.1, 0.05, table)
  k.particles(16, '#fff6ee', 0.12, [0.69, 1.0, 0.07], [0.16, 0.24, 0.06], [0.07, 0.1, -0.02], {sway: 0.05, opacity: 0.26, sprite: 'puff'})
}

export const windRidgeAtDawn: SceneDef = {
  ...base,
  name: 'Wind Ridge at Dawn',
  mood: 'A hilltop at first light with turbines turning. Open, fresh, quiet.',
  sky: ['#7f8fe0', '#ffd3a8', '#ffe4bc'],
  fog: ['#ffd0b8', 0.009],
  hemi: ['#d6d4ff', '#8f9ab0', 1.15],
  // On the same bearing as the sun in the sky, but higher, so that the table top is still lit.
  key: {color: '#ffcf9e', power: 2.15, pos: [0.52, 0.367, -0.771], area: 9},
  exposure: 1.22,
  bloom: [0.32, 0.55, 1],
  floor: 0.4,
  outline: ['#40284a', 0.0105],
  table: {
    shape: 'round', felt: '#4d95a0', rim: '#d9a873', leg: '#ece4e2', line: '#f6efdf', trim: CORAL,
    chips: [CORAL, TEAL, GOLD, '#f6efdf', '#5a4a7a'], chipMark: '#fff6ea', shoe: '#7a5560', tray: WOOD,
    words: ['BLACKJACK', 'PAYS 3 TO 2'],
    paint: c => {
      // Air streaming over the felt, parting round the compass that rings the bet.
      const [middle, clear, ring] = [-150, 132, 102]
      c.save()
      // The words lie on plain cloth, so the streams stop at the lines that frame them.
      c.beginPath()
      c.rect(-1300, -1200, 2600, 2000)
      for (const side of [-1, 1]) {
        const [from, to] = [PI / 2 - side * 0.115, PI / 2 - side * 0.485]
        c.moveTo(Math.cos(from) * 1276, Math.sin(from) * 1276 - 1350)
        c.arc(0, -1350, 1276, from, to, side > 0)
        c.arc(0, -1350, 1124, to, from, side < 0)
        c.closePath()
      }
      c.clip('evenodd')
      c.strokeStyle = '#64a9b1'
      c.lineWidth = 9
      for (let i = -9; i < 9; i++) {
        const far = Math.abs(i + 0.5) * 88
        c.beginPath()
        for (let x = -1100; x <= 1100; x += 20) {
          // The streamline that runs `far` from the middle once it is well clear of the ring.
          let [low, high] = [far, far + clear]
          for (let n = 0; n < 14; n++) {
            const d = (low + high) / 2
            if (d * (1 - clear ** 2 / (x * x + d * d)) < far) low = d
            else high = d
          }
          const swell = Math.sin(x * 0.0042 + i * 0.35) * 40 * (1 - Math.exp(-((x / 330) ** 2)))
          c.lineTo(x, middle + Math.sign(i + 0.5) * low + swell)
        }
        c.stroke()
      }
      c.restore()
      // The compass is small enough to stand whole between the two words.
      const deep = '#3d818e'
      c.fillStyle = deep
      c.beginPath()
      c.arc(0, middle, ring, 0, PI * 2)
      c.fill()
      c.strokeStyle = c.fillStyle = '#a5d3cd'
      c.lineWidth = 5
      c.beginPath()
      c.arc(0, middle, ring, 0, PI * 2)
      c.stroke()
      for (let i = 0; i < 32; i++) {
        const a = (i / 32) * PI * 2
        const at = (r: number, turn = 0): [number, number] => [Math.cos(a + turn) * r, middle + Math.sin(a + turn) * r]
        c.beginPath()
        if (i % 8) {
          c.moveTo(...at(ring - 4))
          c.lineTo(...at(ring - (i % 4 ? 12 : 18)))
          c.stroke()
        } else {
          c.moveTo(...at(81))
          c.lineTo(...at(ring, -0.09))
          c.lineTo(...at(ring, 0.09))
          c.fill()
        }
      }
      // A whole rotor on the open cloth at either side, drawn tall because the player sees it lying down.
      for (const side of [-1, 1]) {
        c.save()
        c.translate(side * 455, -22)
        c.scale(1, 1.25)
        c.fillStyle = deep
        c.beginPath()
        c.arc(0, 0, 88, 0, PI * 2)
        c.fill()
        c.stroke()
        c.fillStyle = '#a5d3cd'
        drawRotor(c, 0, 0, 74, side * 0.3)
        c.restore()
      }
    },
  },
  dealer: {
    head: 'human', hat: 'cap', skin: '#e0a57c', cloth: '#efe0c0', accent: TEAL, hair: '#b0522f', eye: '#1f5a66',
    outfit: 'coat', neck: 'none', expression: 'warm', hairStyle: 'bob', gloves: GOLD, shirt: '#8ccbd0', metal: BRASS,
  },
  cardBack: '#1c7f97',
  cardArt: c => {
    drawRotor(c, 0, 0, 168, 0.35)
    c.lineWidth = 9
    c.beginPath()
    c.arc(0, 0, 184, 0, PI * 2)
    c.stroke()
    // A curl of wind above and below.
    for (const s of [-1, 1]) {
      c.save()
      c.scale(s, s)
      c.beginPath()
      c.moveTo(-150, 262)
      c.bezierCurveTo(-40, 232, 40, 286, 104, 254)
      c.bezierCurveTo(140, 232, 112, 200, 88, 222)
      c.stroke()
      c.restore()
    }
  },
  build: k => {
    paintSky(k)
    const [sx, sz] = spot(SUN.yaw, 60)
    orb(k, '#ffc45c', 2.6, 2.9, sx, EYE[1] + Math.tan(SUN.up * RAD) * 60, sz)
    distance(k)

    const meadow = new Meadow()
    let lawnAt = (_x: number, _z: number): Col => LAWN
    k.batch(() => {
      lawnAt = hilltop(k)
      flowers(k)
      fence(k, meadow)
      bentTree(k, meadow)
      for (const [x, z, r] of STONES) stone(k, x, z, r, k.rand() < 0.5 ? '#b1a3b4' : '#9a8da4')
    })
    grass(k, meadow, lawnAt)
    meadow.build(k)

    // Each is placed by eye so that its whole rotor clears the frame, the dealer's head and the sun.
    turbine(k, 21, 17, 5.2, 7, 0.75)
    turbine(k, 41.5, 31, 5.4, 4, 0.95)
    turbine(k, -20, 23, 3.3, 4.7, 0.85)
    turbine(k, -12.6, 37, 2.6, 2.6, 1.1)
    turbine(k, -50, 27, 5.6, 5, 0.8)
    turbine(k, -84, 24, 5.5, 6, 0.75)
    turbine(k, 78, 28, 5, 5, 0.85)
    greatTurbine(k)
    hut(k)
    windsock(k)
    kite(k)
    windLines(k)

    dressDealer(k)
    dressTable(k)
    // The bright cloud below the ridge throws a little light back on the dealer's shaded side.
    k.point('#ffd2c0', 2.2, -1.5, 2.3, -0.75, 3)

    // Thistledown and a few petals on the wind.
    k.particles(90, '#fffaf0', 0.045, [0, 1.6, -3.5], [16, 3.2, 9], [1.1, 0.05, -0.45], {sway: 0.35, opacity: 0.85})
    k.particles(36, '#f7a6a0', 0.075, [0, 1.5, -3.5], [16, 3, 8], [1.35, -0.06, -0.5], {sway: 0.6, sprite: 'petal'})
  },
}
