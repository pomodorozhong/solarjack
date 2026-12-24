import * as THREE from 'three'
import {mulberry32} from '../../lib/blackjack/cards.ts'
import type {Col, Kit, Opt, SceneDef, Vec} from '../kit.ts'
import {loft, sweep, tube, type Step} from '../shapes.ts'
import {edgeOf} from '../table.ts'
import {PI, base} from './props.ts'

const PINK = '#ff2f9e'
const CYAN = '#2fe6ff'
const YELLOW = '#ffd52f'
const LIME = '#7dff4a'
const ORANGE = '#ff7a2f'
const VIOLET = '#a86bff'
const NEON = [PINK, CYAN, YELLOW, LIME, ORANGE, VIOLET]

/** Where the player's eyes are. The wet floor's reflections are painted for this one spot. */
const EYE: Vec = [0, 1.4, 1.31]
/** The fronts of the houses stand this far to each side; stalls fill the space before them. */
const WALL = 4.9

// --- Painting with solids ---------------------------------------------------------
// Every solid carries its colour in its corners, so the whole alley shares two materials
// and costs a handful of draws however many colours it has.

const dye = (geometry: THREE.BufferGeometry, color: Col, power = 1) => {
  const {r, g, b} = new THREE.Color(color).multiplyScalar(power)
  const count = geometry.attributes.position.count
  const colors = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) colors.set([r, g, b], i * 3)
  return geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
}

const block = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d)
const rod = (top: number, bottom: number, h: number, seg = 12) => new THREE.CylinderGeometry(top, bottom, h, seg)
const globe = (r: number, seg = 12) => new THREE.SphereGeometry(r, seg, Math.ceil(seg * 0.7))

const brushes = (k: Kit) => {
  const paint = k.mat('#fffffe')
  paint.vertexColors = true
  const light = new THREE.MeshBasicMaterial({vertexColors: true})
  return {
    /** A shaded, outlined solid. Shadows reach 7 m, so what stands beyond that is spared the work of throwing one. */
    solid: (geometry: THREE.BufferGeometry, c: Col, x: number, y: number, z: number, o?: Opt) =>
      k.add(dye(geometry, c), paint, x, y, z, z < -8.3 ? {...o, cast: false} : o),
    /** Something that gives off light. Below a power of 1 it is lit but does not bloom. */
    lit: (geometry: THREE.BufferGeometry, c: Col, power: number, x: number, y: number, z: number, o?: Opt) =>
      k.add(dye(geometry, c, power), light, x, y, z, {outline: false, cast: false, ...o}),
  }
}
type Brushes = ReturnType<typeof brushes>

const picture = (w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) => {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d')!)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 16
  return map
}

// --- Sign faces -------------------------------------------------------------------

type Line = [number, number][]

/** Invented characters, as strokes in a square from 0 to 1. They belong to no real language. */
const GLYPHS: Line[][] = [
  [[[0.1, 0.2], [0.9, 0.2]], [[0.5, 0.04], [0.5, 0.6]], [[0.2, 0.42], [0.8, 0.42]], [[0.5, 0.6], [0.14, 0.95]], [[0.5, 0.6], [0.88, 0.95]]],
  [[[0.14, 0.12], [0.86, 0.12], [0.86, 0.5], [0.14, 0.5], [0.14, 0.12]], [[0.5, 0.12], [0.5, 0.95]], [[0.2, 0.74], [0.8, 0.74]]],
  [[[0.25, 0.05], [0.12, 0.4]], [[0.22, 0.24], [0.9, 0.24]], [[0.56, 0.24], [0.56, 0.95]], [[0.3, 0.58], [0.84, 0.58]], [[0.1, 0.95], [0.92, 0.95]]],
  [[[0.1, 0.1], [0.9, 0.1]], [[0.24, 0.1], [0.24, 0.92]], [[0.24, 0.45], [0.8, 0.45], [0.8, 0.92], [0.62, 0.86]], [[0.5, 0.62], [0.5, 0.9]]],
  [[[0.5, 0.03], [0.5, 0.25]], [[0.1, 0.42], [0.12, 0.25], [0.88, 0.25], [0.9, 0.42]], [[0.24, 0.58], [0.76, 0.58]], [[0.5, 0.58], [0.5, 0.94]], [[0.12, 0.94], [0.88, 0.94]]],
  [[[0.3, 0.05], [0.3, 0.95]], [[0.08, 0.3], [0.48, 0.3]], [[0.6, 0.12], [0.92, 0.12], [0.6, 0.5], [0.92, 0.5], [0.58, 0.94]]],
  [[[0.12, 0.18], [0.88, 0.18]], [[0.3, 0.04], [0.3, 0.32]], [[0.7, 0.04], [0.7, 0.32]], [[0.2, 0.48], [0.8, 0.48], [0.8, 0.9], [0.2, 0.9], [0.2, 0.48]], [[0.2, 0.69], [0.8, 0.69]]],
]

/** Bends a glass tube along some lines: a soft halo, the colour, and a pale hot core. */
const neon = (c: CanvasRenderingContext2D, color: string, width: number, lines: Line[]) => {
  c.lineCap = c.lineJoin = 'round'
  const pale = `#${new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.55).getHexString()}`
  for (const [style, wide, alpha] of [[color, 3.2, 0.16], [color, 2, 0.24], [color, 1, 1], [pale, 0.34, 1]] as const) {
    c.strokeStyle = style
    c.lineWidth = width * wide
    c.globalAlpha = alpha
    for (const line of lines) {
      c.beginPath()
      for (const [x, y] of line) c.lineTo(x, y)
      c.stroke()
    }
  }
  c.globalAlpha = 1
}

const ring = (x: number, y: number, rx: number, ry = rx, from = 0, to = PI * 2): Line =>
  Array.from({length: 33}, (_, i) => {
    const a = from + ((to - from) * i) / 32
    return [x + Math.cos(a) * rx, y + Math.sin(a) * ry]
  })

/** Pictures in a square from 0 to 1, as tubes of several colours. */
const PICTURES: Record<string, [string, Line[]][]> = {
  bowl: [
    [PINK, [[[0.12, 0.5], [0.88, 0.5]], ring(0.5, 0.5, 0.36, 0.34, 0, PI), [[0.36, 0.88], [0.64, 0.88]]]],
    [YELLOW, [[[0.3, 0.42], [0.36, 0.34], [0.44, 0.42], [0.52, 0.34], [0.6, 0.42]], [[0.56, 0.44], [0.86, 0.1]], [[0.66, 0.44], [0.93, 0.18]]]],
    [CYAN, [[[0.24, 0.28], [0.29, 0.2], [0.24, 0.12]], [[0.42, 0.24], [0.47, 0.16], [0.42, 0.08]]]],
  ],
  fish: [
    [CYAN, [ring(0.42, 0.5, 0.31, 0.21), [[0.7, 0.42], [0.92, 0.26], [0.86, 0.5], [0.92, 0.74], [0.7, 0.58]]]],
    [ORANGE, [ring(0.26, 0.45, 0.03), ring(0.4, 0.5, 0.09, 0.13, -1.1, 1.1), ring(0.53, 0.5, 0.08, 0.11, -1.1, 1.1), [[0.34, 0.24], [0.48, 0.14], [0.56, 0.27]]]],
  ],
  skewers: [
    [ORANGE, [ring(0.3, 0.27, 0.1), ring(0.3, 0.48, 0.1), ring(0.3, 0.69, 0.1), ring(0.67, 0.27, 0.1), ring(0.67, 0.48, 0.1), ring(0.67, 0.69, 0.1)]],
    [YELLOW, [[[0.3, 0.8], [0.3, 0.95]], [[0.67, 0.8], [0.67, 0.95]], [[0.3, 0.06], [0.3, 0.16]], [[0.67, 0.06], [0.67, 0.16]]]],
  ],
  cup: [
    [LIME, [[[0.24, 0.32], [0.32, 0.92], [0.66, 0.92], [0.74, 0.32], [0.24, 0.32]]]],
    [PINK, [[[0.54, 0.3], [0.66, 0.06], [0.82, 0.06]], ring(0.42, 0.78, 0.045), ring(0.56, 0.8, 0.045), ring(0.49, 0.66, 0.045)]],
  ],
}

type Cell = [x: number, y: number, w: number, h: number]
const SHEET = 2048
const cells = {
  tall: (i: number): Cell => [i * 256, 0, 256, 768],
  wide: (i: number): Cell => [(i % 4) * 512, 768 + Math.floor(i / 4) * 256, 512, 256],
  square: (i: number): Cell => [i * 512, 1280, 512, 512],
  small: (i: number): Cell => [i * 256, 1792, 256, 256],
}

/** Every sign in the alley, painted on one sheet, so they all share one material. */
const signSheet = () =>
  picture(SHEET, SHEET, c => {
    const cell = ([x, y, w, h]: Cell, back: string, draw: () => void) => {
      c.save()
      c.beginPath()
      c.rect(x, y, w, h)
      c.clip()
      c.translate(x, y)
      c.fillStyle = back
      c.fillRect(0, 0, w, h)
      draw()
      c.restore()
    }
    const frame = (color: string, w: number, h: number, inset: number, width = 7) =>
      neon(c, color, width, [[[inset, inset], [w - inset, inset], [w - inset, h - inset], [inset, h - inset], [inset, inset]]])
    const glyph = (n: number, x: number, y: number, size: number, color: string, width: number) =>
      neon(c, color, width, GLYPHS[n % GLYPHS.length].map(line => line.map(([a, b]) => [x + a * size, y + b * size])))
    const words = (text: string, x: number, y: number, size: number, color: string) => {
      c.font = `900 ${size}px system-ui, sans-serif`
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillStyle = color
      c.fillText(text, x, y)
    }

    // Hanging signs: three characters each. Some are tubes on a dark board, some are lit boxes.
    const tall: [string, string, string][] = [
      ['#1b0b33', PINK, CYAN], ['#07243a', CYAN, PINK], ['#c4155f', '#fff0c8', '#fff0c8'], ['#2b1405', ORANGE, YELLOW],
      ['#0d2b14', LIME, YELLOW], ['#d98a12', '#4a0f3a', '#4a0f3a'], ['#1f1048', VIOLET, CYAN], ['#0f7f9c', '#eaffff', '#eaffff'],
    ]
    tall.forEach(([back, ink, edge], i) =>
      cell(cells.tall(i), back, () => {
        frame(edge, 256, 768, 20, 8)
        for (let n = 0; n < 3; n++) glyph(i * 3 + n, 50, 62 + n * 226, 156, ink, 17)
      }),
    )
    // Name boards.
    cell(cells.wide(0), '#c4155f', () => (words('NOODLE', 256, 112, 112, '#fff0c8'), neon(c, YELLOW, 8, [[[60, 206], [452, 206]]])))
    cell(cells.wide(1), '#07243a', () => (frame(CYAN, 512, 256, 18), words('24H', 256, 134, 150, '#ff6fc0')))
    cell(cells.wide(2), '#d98a12', () => (words('GRILL', 256, 134, 140, '#5a1030'), frame('#5a1030', 512, 256, 20, 6)))
    cell(cells.wide(3), '#1b0b33', () => (frame(PINK, 512, 256, 18), glyph(3, 60, 52, 150, CYAN, 16), glyph(0, 300, 52, 150, CYAN, 16)))
    cell(cells.wide(4), '#0d6f5c', () => (words('FRUIT', 256, 134, 140, '#e8ffd0'), frame('#e8ffd0', 512, 256, 20, 6)))
    cell(cells.wide(5), '#2b1405', () =>
      neon(c, YELLOW, 18, [[[60, 128], [330, 128]], [[250, 52], [330, 128], [250, 204]], [[350, 52], [430, 128], [350, 204]]]))
    cell(cells.wide(6), '#1f1048', () => (frame(LIME, 512, 256, 18), words('FISH', 256, 134, 150, '#9dff7a')))
    cell(cells.wide(7), '#7a1fb0', () => (words('RADIO', 256, 134, 135, '#d8fbff'), frame('#d8fbff', 512, 256, 20, 6)))
    // Picture signs.
    Object.values(PICTURES).forEach((parts, i) =>
      cell(cells.square(i), ['#1b0b33', '#0a1440', '#2b0a26', '#0a2430'][i], () => {
        frame([CYAN, PINK, YELLOW, VIOLET][i], 512, 512, 20, 9)
        for (const [color, lines] of parts) neon(c, color, 17, lines.map(line => line.map(([x, y]) => [66 + x * 380, 66 + y * 380])))
      }),
    )
    // Menu cards and the dealer's badge: a price, a line of scribble, a lucky number.
    for (let i = 0; i < 7; i++) {
      cell(cells.small(i), ['#ffe9b8', '#ff5fa8', '#c8fff2', '#ffd23f', '#e9d8ff', '#ff8a4a', '#b8ff8a'][i], () => {
        c.strokeStyle = '#3a1466'
        c.lineWidth = 13
        c.lineCap = c.lineJoin = 'round'
        for (const [n, left] of [[i, 26], [i + 3, 138]]) {
          for (const line of GLYPHS[n % GLYPHS.length]) (c.beginPath(), line.forEach(([a, b]) => c.lineTo(left + a * 92, 22 + b * 92)), c.stroke())
        }
        words(`${[8, 12, 5, 20, 15, 9, 30][i]}`, 128, 188, 112, '#3a1466')
      })
    }
    cell(cells.small(7), '#ff2f9e', () => (words('21', 128, 138, 170, '#fff6da'), frame('#fff6da', 256, 256, 18, 8)))
  })

/** A flat face showing one cell of the sheet. */
const face = ([x, y, w, h]: Cell, wide: number, high = (wide * h) / w) => {
  const geometry = new THREE.PlaneGeometry(wide, high)
  const uv = geometry.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (x + 2 + uv.getX(i) * (w - 4)) / SHEET, 1 - (y + 2 + (1 - uv.getY(i)) * (h - 4)) / SHEET)
  return geometry
}

// --- People -------------------------------------------------------------------------

type Look = {coat: Col; trim: Col; skin: Col; hair: Col; hat?: 'cone' | 'cap' | 'band' | 'hood'; umbrella?: Col; short?: 'counter' | 'sit'}

/** Someone in the market, about 1.65 m tall, facing +z. */
const person = ({solid}: Brushes, g: THREE.Group, look: Look) => {
  const o = {parent: g, line: 0.7}
  const flat = {parent: g, outline: false, cast: false}
  const small = {parent: g, line: 0.4, cast: false}
  const low = look.short === 'sit' ? 0.56 : 0.48
  if (look.short === 'sit') for (const s of [-1, 1]) {
    solid(tube([[s * 0.09, 0.6, 0.1], [s * 0.1, 0.57, 0.3], [s * 0.1, 0.28, 0.33]], [0.075, 0.07, 0.05], 8, 3), '#33246b', 0, 0, 0, o)
    solid(block(0.1, 0.07, 0.2), look.trim, s * 0.1, 0.22, 0.37, small)
  }
  if (!look.short) for (const s of [-1, 1]) {
    solid(rod(0.06, 0.05, 0.5, 8), '#33246b', s * 0.085, 0.28, 0, o)
    solid(block(0.11, 0.08, 0.22), look.trim, s * 0.09, 0.055, 0.03, o)
  }
  solid(loft([[low, 0.245, 0.17], [0.8, 0.215, 0.145], [1.15, 0.22, 0.14], [1.32, 0.15, 0.11], [1.38, 0.07, 0.07]], {seg: 16, steps: 2}), look.coat, 0, 0, 0, o)
  solid(loft([[0.93, 0.222, 0.15], [0.99, 0.222, 0.15]], {seg: 16, steps: 1}), look.trim, 0, 0, 0, small)
  // One arm holds the umbrella up; without one both hands are busy in front.
  const up = Boolean(look.umbrella)
  for (const s of [-1, 1]) {
    const hand: Vec = up && s > 0 ? [0.17, 1.12, 0.24] : [s * 0.17, 0.95, 0.26]
    solid(tube([[s * 0.17, 1.27, 0], [s * 0.27, 1.04, 0.06], hand], [0.07, 0.066, 0.055], 9, 3), look.coat, 0, 0, 0, o)
    solid(globe(0.05, 8), look.skin, ...hand, small)
  }
  solid(globe(0.15, 16), look.skin, 0, 1.52, 0.005, o).scale.set(0.96, 1.08, 0.98)
  for (const s of [-1, 1]) {
    solid(globe(0.018, 8), '#24104a', s * 0.053, 1.525, 0.139, flat).scale.set(1, 1.4, 0.5)
    solid(globe(0.024, 8), '#ff7a8a', s * 0.09, 1.482, 0.117, flat).scale.set(1, 0.6, 0.4)
  }
  solid(tube([[-0.03, 1.468, 0.143], [0, 1.459, 0.146], [0.03, 1.468, 0.143]], [0.005, 0.006, 0.005], 6, 2), '#24104a', 0, 0, 0, flat)
  if (look.hat === 'hood') solid(new THREE.SphereGeometry(0.185, 16, 10, 0, PI * 2, 0, PI * 0.62), look.coat, 0, 1.53, -0.035, {...o, rx: -0.5})
  else solid(new THREE.SphereGeometry(0.162, 16, 9, 0, PI * 2, 0, PI * 0.55), look.hair, 0, 1.545, -0.02, {...o, rx: -0.35})
  if (look.hat === 'cone') solid(new THREE.ConeGeometry(0.29, 0.17, 18), YELLOW, 0, 1.71, 0, o)
  if (look.hat === 'cap') {
    solid(new THREE.SphereGeometry(0.17, 16, 6, 0, PI * 2, 0, PI * 0.45), look.trim, 0, 1.56, 0, o)
    solid(rod(0.12, 0.12, 0.02, 14), look.trim, 0, 1.6, 0.13, small)
  }
  if (look.hat === 'band') solid(new THREE.TorusGeometry(0.155, 0.022, 8, 20), '#fff0e0', 0, 1.6, 0, {...small, rx: PI / 2 + 0.12})
  if (look.umbrella) {
    solid(rod(0.011, 0.011, 1.0, 6), '#e8dcff', 0.17, 1.56, 0.24, small)
    solid(new THREE.SphereGeometry(0.72, 10, 3, 0, PI * 2, 0, PI * 0.31), look.umbrella, 0.12, 1.42, 0.16, o)
    solid(rod(0.004, 0.014, 0.09, 6), '#e8dcff', 0.12, 2.17, 0.16, small)
  }
}

// --- The scene --------------------------------------------------------------------------

export const neonNightMarket: SceneDef = {
  ...base,
  name: 'Neon Night Market',
  mood: 'Rain, signs and steam in a crowded alley. Loud, electric, restless.',
  sky: ['#0d0730', '#3a1670', '#3a1670'],
  fog: ['#29105c', 0.05],
  hemi: ['#7f70ff', '#8a2f9a', 0.75],
  // The pink-white tubes under the canopy, up to the left of the player's shoulder.
  key: {color: '#ffc4e6', power: 1.9, pos: [-3, 6, 3.1]},
  bloom: [0.42, 0.35, 1],
  steps: 3,
  floor: 0.24,
  outline: ['#1c0a4a', 0.011],
  table: {
    shape: 'half', felt: '#241a5c', rim: '#5a2f9e', leg: '#4a3a94', line: '#3ff5ff', trim: '#8a5ad0',
    chips: [PINK, '#18b8d8', '#ffc52f', '#5fd83a', '#8a4af0'], chipMark: '#fff2dc', shoe: '#38207a', tray: '#38207a',
    words: ['LUCKY RAIN', 'OPEN LATE'],
    paint: c => {
      // Rain rings on a wet street, and a big koi swimming round them.
      c.lineCap = 'round'
      c.strokeStyle = '#3d2d8c'
      c.lineWidth = 5
      for (const [x, y, r] of [[-930, -160, 210], [960, -60, 220], [-445, 205, 180], [445, 205, 180], [0, -800, 260]]) {
        for (let i = 1; i <= 4; i++) (c.beginPath(), c.arc(x, y, (r * i) / 4, 0, PI * 2), c.stroke())
      }
      // The koi swim in the rings either side of the player's cards, clear of the chips and the bowl.
      c.lineJoin = 'round'
      for (const s of [-1, 1]) {
        c.save()
        c.translate(s * 450, 205)
        c.scale(s * 0.46, 0.46)
        c.rotate(-0.5)
        c.fillStyle = '#7a2a8c'
        c.strokeStyle = '#d64aac'
        c.lineWidth = 9
        c.beginPath()
        for (const way of [-1, 1]) (c.moveTo(-90, way * 50), c.quadraticCurveTo(-50, way * 130, 10, way * 125), c.quadraticCurveTo(0, way * 85, -20, way * 55))
        c.moveTo(130, 0)
        c.quadraticCurveTo(170, -80, 235, -85)
        c.quadraticCurveTo(200, 0, 225, 75)
        c.quadraticCurveTo(165, 65, 130, 0)
        c.fill()
        c.stroke()
        c.beginPath()
        c.moveTo(-190, 0)
        c.bezierCurveTo(-120, -95, 60, -85, 130, 0)
        c.bezierCurveTo(60, 70, -110, 85, -190, 0)
        c.fill()
        c.stroke()
        c.beginPath()
        c.moveTo(-105, -48)
        c.quadraticCurveTo(-70, 0, -105, 48)
        c.stroke()
        for (const x of [-30, 25, 75]) (c.beginPath(), c.arc(x - 30, 0, 34, -1, 1), c.stroke())
        c.restore()
      }
    },
  },
  dealer: {
    head: 'robot', hat: 'halo', outfit: 'robe', expression: 'grin', skin: '#cfc2f5', shell: '#cfc2f5', cloth: '#1c9aa8', accent: PINK,
    shirt: '#fff0d8', hair: '#111', eye: '#3ff5ff', metal: YELLOW,
  },
  cardBack: '#e0218a',
  cardArt: c => {
    // A paper lantern, solid and pale with a dark edge, so it stands clear of the rays from the seat.
    const pale = c.fillStyle
    const lantern = () => {
      c.beginPath()
      c.ellipse(0, 0, 112, 122, 0, 0, PI * 2)
      c.rect(-50, -150, 100, 34)
      c.rect(-50, 116, 100, 34)
    }
    const strings = () => {
      c.beginPath()
      c.moveTo(0, -150), c.lineTo(0, -200)
      for (const [x, y] of [[-26, 196], [0, 212], [26, 196]]) (c.moveTo(x, 150), c.lineTo(x, y))
      c.stroke()
    }
    c.strokeStyle = '#6a0f5a'
    c.lineWidth = 34
    strings()
    c.lineWidth = 26
    lantern()
    c.stroke()
    c.strokeStyle = pale
    c.lineWidth = 13
    strings()
    lantern()
    c.fill()
    // Its ribs and the spark inside, in the pink of the card.
    c.strokeStyle = c.fillStyle = '#e0218a'
    c.lineWidth = 9
    for (const y of [-76, 76]) (c.beginPath(), c.ellipse(0, y, 86, 15, 0, 0, PI), c.stroke())
    for (const y of [-116, 116]) (c.beginPath(), c.moveTo(-50, y), c.lineTo(50, y), c.stroke())
    c.beginPath()
    for (const [x, y] of [[20, -62], [-42, 14], [-6, 14], [-20, 68], [42, -10], [6, -10]]) c.lineTo(x, y)
    c.fill()
  },
  build: k => {
    const tools = brushes(k)
    const {solid, lit} = tools
    const sheet = signSheet()
    const signs = new THREE.MeshBasicMaterial({map: sheet, color: new THREE.Color(1.4, 1.4, 1.4)})
    const paper = new THREE.MeshBasicMaterial({map: sheet, color: new THREE.Color(0.8, 0.76, 0.86)})
    const pick = <T>(list: T[]) => list[Math.floor(k.rand() * list.length)]

    /** Everything bright enough to show in the wet floor. */
    const shine: {x: number; z: number; low: number; high: number; w: number; c: Col}[] = []
    /** Where steam comes from, and how big its puffs grow. */
    const steam: [Vec, number][] = []

    /** A framed sign. `ry` turns it; with no turn it faces the player down the alley. */
    const sign = (cell: Cell, x: number, y: number, z: number, w: number, c: Col, o: {ry?: number; mat?: THREE.Material; arm?: boolean} = {}) => {
      const h = (w * cell[3]) / cell[2]
      const ry = o.ry ?? 0
      solid(block(w + 0.09, h + 0.09, 0.13), '#4a3590', x, y, z, {ry, cast: false})
      const out = 0.071
      const front = k.add(face(cell, w), o.mat ?? signs, x + Math.sin(ry) * out, y, z + Math.cos(ry) * out, {ry, outline: false, cast: false})
      if (o.arm !== false) {
        const s = Math.sign(x)
        const reach = WALL - Math.abs(x) - w / 2
        for (const at of [-0.36, 0.36]) solid(block(reach, 0.045, 0.045), '#6a55b0', s * (WALL - reach / 2), y + at * h, z, {cast: false, line: 0.5})
      }
      shine.push({x, z, low: y - h / 2, high: y + h / 2, w: Math.max(0.12, w * Math.abs(Math.cos(ry))), c})
      return front
    }

    const paperLantern = (x: number, y: number, z: number, c: Col, r = 0.13) => {
      lit(globe(r, 12), c, 1.15, x, y, z).scale.y = 1.15
      for (const s of [-1, 1]) solid(rod(r * 0.5, r * 0.5, 0.035, 10), '#33206e', x, y + s * r * 1.12, z, {line: 0.4, cast: false})
      for (const at of [-0.4, 0.4]) lit(new THREE.TorusGeometry(r * 0.93, 0.006, 4, 14), c, 0.5, x, y + at * r, z, {rx: PI / 2})
      solid(rod(0.004, 0.004, 0.2, 4), '#33206e', x, y + r * 1.15 + 0.1, z, {outline: false, cast: false})
    }

    /** A small bottle with a neck and a cap, `size` 1 being a shelf bottle 32 cm tall. */
    const bottle = (x: number, y: number, z: number, c: Col, cap: Col, size = 1, label = true) => {
      const r = 0.046 * size
      solid(loft([[0, r, r], [0.16 * size, r, r], [0.215 * size, r * 0.42, r * 0.42], [0.29 * size, r * 0.38, r * 0.38]], {power: 2, seg: 14, steps: 3}), c, x, y, z, {line: 0.45, cast: false})
      solid(rod(r * 0.5, r * 0.5, 0.035 * size, 10), cap, x, y + 0.3 * size, z, {line: 0.3, cast: false})
      if (label) solid(rod(r * 1.05, r * 1.05, 0.08 * size, 14), '#fff0d8', x, y + 0.085 * size, z, {outline: false, cast: false})
    }

    type Good = 'bottle' | 'jar' | 'tin' | 'bowls' | 'cat' | 'pineapple'
    /** How much shelf each kind takes up. */
    const ROOM: Record<Good, number> = {bottle: 0.115, jar: 0.15, tin: 0.145, bowls: 0.21, cat: 0.25, pineapple: 0.19}
    /** One thing on a shelf, facing across the alley. */
    const good = (kind: Good, x: number, y: number, z: number, c: Col, c2: Col, ry: number) => {
      const o = {line: 0.45, cast: false}
      const flat = {outline: false, cast: false}
      if (kind === 'bottle') bottle(x, y, z, c, c2)
      else if (kind === 'jar') {
        solid(loft([[0, 0.058, 0.058], [0.02, 0.064, 0.064], [0.12, 0.064, 0.064], [0.15, 0.05, 0.05]], {power: 2, seg: 16, steps: 2}), c, x, y, z, o)
        solid(rod(0.056, 0.056, 0.036, 16), c2, x, y + 0.165, z, {...o, line: 0.4})
        solid(rod(0.0665, 0.0665, 0.055, 16), '#fff0d8', x, y + 0.07, z, flat)
      } else if (kind === 'tin') {
        solid(rod(0.061, 0.061, 0.17, 16), '#d8ccff', x, y + 0.085, z, o)
        solid(rod(0.0635, 0.0635, 0.125, 16), c, x, y + 0.085, z, flat)
        solid(rod(0.0655, 0.0655, 0.04, 16), c2, x, y + 0.09, z, flat)
      } else if (kind === 'bowls') {
        for (let i = 0; i < 4; i++) solid(rod(0.092, 0.05, 0.055, 16), i % 2 ? c2 : c, x, y + 0.03 + i * 0.045, z, o)
      } else if (kind === 'pineapple') {
        solid(loft([[0, 0.05, 0.05], [0.07, 0.076, 0.076], [0.15, 0.07, 0.07], [0.2, 0.035, 0.035]], {power: 2, seg: 14, steps: 3}), c, x, y, z, o)
        for (const h of [0.05, 0.095, 0.14]) solid(new THREE.TorusGeometry(h > 0.12 ? 0.071 : 0.075, 0.004, 5, 18), '#a8501f', x, y + h, z, {...flat, rx: PI / 2})
        for (let i = 0; i < 5; i++) solid(new THREE.ConeGeometry(0.02, 0.13, 6), c2, x + Math.cos(i * 1.257) * 0.022, y + 0.25, z + Math.sin(i * 1.257) * 0.022, {...o, line: 0.35, rx: Math.sin(i * 1.257) * 0.45, rz: -Math.cos(i * 1.257) * 0.45})
      } else {
        // The lucky cat, one paw up.
        const g = new THREE.Group()
        g.position.set(x, y, z)
        g.rotation.y = ry
        k.root.add(g)
        const on = {...o, parent: g}
        const plain = {...flat, parent: g}
        solid(loft([[0, 0.078, 0.066], [0.07, 0.084, 0.07], [0.15, 0.055, 0.05]], {power: 2, seg: 18, steps: 3}), c, 0, 0, 0, on)
        solid(globe(0.074, 16), c, 0, 0.205, 0.005, on).scale.set(1.12, 0.88, 0.92)
        for (const side of [-1, 1]) {
          solid(new THREE.ConeGeometry(0.026, 0.05, 8), c, side * 0.05, 0.273, 0, {...on, line: 0.35, rz: side * -0.35})
          solid(globe(0.0085, 8), '#24104a', side * 0.03, 0.212, 0.07, plain).scale.y = 1.4
          solid(globe(0.012, 8), '#ff7a8a', side * 0.052, 0.188, 0.055, plain).scale.set(1, 0.6, 0.6)
          solid(globe(0.022, 8), c, side * 0.04, 0.018, 0.06, {...on, line: 0.35})
        }
        solid(globe(0.007, 8), PINK, 0, 0.196, 0.075, plain)
        solid(tube([[0.066, 0.1, 0.03], [0.108, 0.15, 0.04], [0.108, 0.24, 0.045]], [0.022, 0.022, 0.027], 10, 4), c, 0, 0, 0, on)
        solid(rod(0.06, 0.062, 0.016, 16), PINK, 0, 0.145, 0.003, plain)
        solid(rod(0.026, 0.026, 0.012, 14), c2, 0, 0.1, 0.073, {...on, line: 0.35, rx: PI / 2})
      }
    }
    /** What the stalls nearest the player keep on their two shelves: a kind, how many, and its colours. */
    const SHELVES: Record<Wares, [Good, number, Col, Col][][]> = {
      noodles: [
        [['tin', 3, '#d83a4a', YELLOW], ['bowls', 2, '#2fb8d0', '#fff0d8'], ['jar', 4, ORANGE, '#d83a4a'], ['bottle', 5, '#3a8a4a', YELLOW]],
        [['bottle', 4, '#a83a2a', '#fff0d8'], ['bowls', 1, PINK, '#fff0d8'], ['jar', 3, '#58c23a', YELLOW], ['cat', 1, '#fff6e8', YELLOW], ['tin', 4, '#2f8ad0', '#fff0d8']],
      ],
      fruit: [
        [['jar', 4, '#d83a6a', '#fff0d8'], ['pineapple', 2, '#ffb52f', '#3fa83a'], ['bottle', 5, ORANGE, '#58c23a'], ['jar', 3, '#8a5af0', YELLOW]],
        [['bottle', 4, '#58c23a', PINK], ['cat', 1, '#ffd23f', '#fff0d8'], ['tin', 3, '#2f9ab8', YELLOW], ['pineapple', 2, '#ffb52f', '#3fa83a'], ['jar', 3, ORANGE, '#fff0d8']],
      ],
      fish: [
        [['tin', 5, '#2f6fd0', '#fff0d8'], ['bottle', 5, '#1c9aa8', ORANGE], ['jar', 4, '#ff8a4a', '#fff0d8']],
        [['jar', 4, '#d83a6a', YELLOW], ['tin', 4, ORANGE, '#fff0d8'], ['bowls', 2, '#2fb8d0', '#fff0d8'], ['bottle', 3, '#8a5af0', YELLOW]],
      ],
      grill: [
        [['bottle', 5, '#a83a2a', YELLOW], ['tin', 4, '#d9a03a', '#d83a4a'], ['jar', 4, '#8a5af0', '#fff0d8']],
        [['jar', 3, '#58c23a', '#fff0d8'], ['bowls', 2, PINK, '#fff0d8'], ['bottle', 4, '#2f9ab8', '#fff0d8'], ['tin', 4, '#d83a8a', YELLOW]],
      ],
      radio: [],
    }

    type Wares = 'noodles' | 'fruit' | 'grill' | 'fish' | 'radio'

    /** A stall against the wall on one side. `s` is -1 for the left, 1 for the right. */
    const stall = (s: number, z: number, wares: Wares, board: number, stripes: [Col, Col], glow: Col, body: Col) => {
      const turn = s * -PI / 2
      const [half, front] = [1.25, 2.95]
      const at = (d: number) => s * d
      // The counter: planked front, a worktop, a kick board and a tube of light under the lip.
      solid(block(0.78, 0.86, half * 2), body, at(front + 0.42), 0.45, z)
      for (let i = 0; i < 5; i++) solid(block(0.035, 0.62, 0.42), i % 2 ? stripes[0] : stripes[1], at(front + 0.02), 0.5, z + (i - 2) * 0.485, {line: 0.6, cast: false})
      solid(block(0.96, 0.06, half * 2 + 0.1), '#c9a0e8', at(front + 0.4), 0.91, z, {line: 0.8})
      lit(block(0.025, 0.03, half * 2), glow, 1.5, at(front - 0.02), 0.85, z)
      // Beside the table the reflection is seen from its foot, where the counter meets the water.
      const low = z > -2 ? 0.06 : 0.3
      shine.push({x: at(front - 0.3), z: z + 0.5, low, high: 0.85, w: 0.5, c: glow}, {x: at(front - 0.3), z: z - 0.6, low, high: 0.85, w: 0.5, c: glow})
      // Posts and a striped awning with a scalloped edge.
      for (const dz of [-half, half]) for (const d of [front, 4.6]) solid(block(0.07, 2.7, 0.07), '#7a62c0', at(d), 1.36, z + dz, {line: 0.7})
      const wide = (half * 2 + 0.3) / 9
      for (let i = 0; i < 9; i++) {
        const dz = z + (i - 4) * wide
        const c = i % 2 ? stripes[0] : stripes[1]
        solid(block(2.15, 0.035, wide), c, at(3.65), 2.58, dz, {rz: s * 0.2, line: 0.5})
        solid(new THREE.CylinderGeometry(wide / 2, wide / 2, 0.03, 12, 1, false, PI, PI), c, at(2.6), 2.33, dz, {rz: PI / 2, line: 0.5, cast: false})
      }
      // The lit back wall, with shelves of stock.
      lit(block(0.05, 1.5, half * 2), glow === CYAN ? '#1f7fa0' : '#d9763a', 0.62, at(4.83), 1.65, z)
      const stock = [PINK, '#2fb8d0', YELLOW, '#58c23a', ORANGE, '#8a5af0', '#fff0d0']
      // From a few metres off the stock is seen one thing at a time; further down the alley blocks of colour do.
      const close = z > -5
      for (const [n, y] of [1.25, 1.72].entries()) {
        solid(block(0.32, 0.04, half * 2), '#6a3f9a', at(4.66), y, z, {line: 0.6, cast: false})
        for (let dz = -half + 0.14; dz < half - 0.1; dz += 0.15 + k.rand() * 0.08) {
          const h = 0.13 + k.rand() * 0.17
          const thing = k.rand() < 0.5 ? block(0.13, h, 0.11) : rod(0.035 + k.rand() * 0.02, 0.06, h, 7)
          const c = pick(stock)
          if (!close) solid(thing, c, at(4.62), y + 0.02 + h / 2, z + dz, {line: 0.45, cast: false})
        }
        if (!close) continue
        const row = SHELVES[wares][n].flatMap(([kind, count, c, c2]) => Array.from({length: count}, () => ({kind, c, c2})))
        const gap = (half * 2 - 0.16 - row.reduce((sum, {kind}) => sum + ROOM[kind], 0)) / (row.length - 1)
        let dz = half - 0.08
        for (const {kind, c, c2} of row) {
          good(kind, at(4.61), y + 0.02, z + dz - ROOM[kind] / 2, c, c2, turn)
          dz -= ROOM[kind] + gap
        }
      }
      for (const dz of [-0.85, 0, 0.85]) paperLantern(at(2.82), 2.0, z + dz, dz ? glow : YELLOW, dz ? 0.11 : 0.14)
      // Menu cards pinned along the lip, and a name board on the awning.
      for (let i = 0; i < 4; i++) k.add(face(cells.small(Math.floor(k.rand() * 7)), 0.25), paper, at(front - 0.005), 0.5 + (i % 2) * 0.05, z - 0.92 + i * 0.6, {ry: turn, rz: (k.rand() - 0.5) * 0.12, outline: false, cast: false})
      if (z !== -6.8) sign(cells.wide(board), at(2.78), 2.72, z, 1.1, glow, {ry: turn, arm: false})

      const top = 0.94
      if (wares === 'noodles') {
        for (const dz of [-0.75, -0.2]) {
          solid(rod(0.2, 0.18, 0.28, 18), '#b8b0e8', at(3.35), top + 0.15, z + dz, {line: 0.8})
          solid(new THREE.TorusGeometry(0.2, 0.016, 6, 20), '#e8e0ff', at(3.35), top + 0.29, z + dz, {rx: PI / 2, line: 0.4, cast: false})
          solid(rod(0.18, 0.18, 0.01, 16), '#ffb84a', at(3.35), top + 0.28, z + dz, {outline: false, cast: false})
          solid(rod(0.01, 0.01, 0.36, 6), '#e8e0ff', at(3.28), top + 0.4, z + dz + 0.05, {rz: 0.5, line: 0.4, cast: false})
          steam.push([[at(3.35), top + 0.34, z + dz], 0.17])
        }
        for (let n = 0; n < 3; n++) for (let i = 0; i < 4 - n; i++) solid(rod(0.1, 0.055, 0.06, 14), n % 2 ? '#fff0e0' : PINK, at(3.2 + (n % 2) * 0.24), top + 0.035 + i * 0.045, z + 0.28 + n * 0.23, {line: 0.45})
        for (let i = 0; i < 3; i++) bottle(at(3.1), top, z + 0.98 + i * 0.1, [ORANGE, '#58c23a', '#d83a4a'][i], '#fff0d0', 0.8)
      } else if (wares === 'fruit') {
        // Tilted crates, each heaped with one kind of fruit.
        ;[ORANGE, '#58d23a', PINK, YELLOW].forEach((c, n) => {
          const dz = z + (n - 1.5) * 0.58
          solid(block(0.66, 0.14, 0.52), '#a86a4a', at(3.32), top + 0.12, dz, {rz: s * 0.2, line: 0.7})
          for (let i = 0; i < 16; i++) {
            const d = (i % 4) * 0.15 - 0.23
            solid(globe(0.075, 8), c, at(3.32 + d), top + 0.22 + d * 0.2 + (i % 3) * 0.02, dz - 0.18 + Math.floor(i / 4) * 0.12, {line: 0.45, cast: false})
          }
          k.add(face(cells.small(n), 0.17), paper, at(2.95), top + 0.2, dz, {ry: turn, outline: false, cast: false})
        })
      } else if (wares === 'grill') {
        solid(block(0.5, 0.2, 1.5), '#5a4aa0', at(3.3), top + 0.1, z - 0.25)
        lit(block(0.4, 0.02, 1.4), '#ff5a1f', 1.6, at(3.3), top + 0.2, z - 0.25)
        for (let i = 0; i < 9; i++) {
          const dz = z - 0.88 + i * 0.16
          solid(rod(0.006, 0.006, 0.6, 5), '#ffe0b0', at(3.22), top + 0.25, dz, {rz: PI / 2, outline: false, cast: false})
          for (let n = 0; n < 4; n++) solid(globe(0.042, 8), n % 2 ? '#c2502a' : pick(['#e8a03a', '#58a83a', '#d83a4a']), at(3.12 + n * 0.09), top + 0.255, dz, {line: 0.4, cast: false})
        }
        steam.push([[at(3.3), top + 0.34, z - 0.6], 0.2], [[at(3.3), top + 0.34, z + 0.1], 0.16])
        for (let i = 0; i < 4; i++) solid(rod(0.05, 0.05, 0.14, 10), i % 2 ? '#d83a4a' : '#ffc84a', at(3.2 + (i % 2) * 0.16), top + 0.08, z + 0.72 + i * 0.1, {line: 0.4})
      } else if (wares === 'fish') {
        // Fish on ice, and a glowing tank.
        solid(block(0.7, 0.12, 1.4), '#c8ecff', at(3.32), top + 0.1, z + 0.35, {rz: s * 0.16, line: 0.7})
        for (let i = 0; i < 6; i++) {
          const dz = z - 0.2 + i * 0.22
          const c = pick([ORANGE, '#5ab8e8', '#e86a9a'])
          solid(globe(0.1, 10), c, at(3.28), top + 0.19, dz, {line: 0.5, rz: s * 0.16}).scale.set(2.1, 0.55, 0.75)
          solid(new THREE.ConeGeometry(0.075, 0.13, 4), c, at(3.53), top + 0.24, dz, {rz: s * PI / 2, line: 0.4, cast: false})
          lit(globe(0.014, 6), '#ffffff', 0.9, at(3.13), top + 0.2, dz + 0.055)
        }
        lit(block(0.5, 0.5, 0.75), '#1fb0d8', 0.85, at(3.35), top + 0.27, z - 0.8)
        for (const y of [0.01, 0.54]) solid(block(0.56, 0.05, 0.81), '#6a55b0', at(3.35), top + y, z - 0.8, {line: 0.6})
        for (let i = 0; i < 5; i++) lit(globe(0.045, 8), i % 2 ? ORANGE : YELLOW, 1, at(3.085), top + 0.13 + (i % 3) * 0.13, z - 1.05 + i * 0.12).scale.set(0.5, 0.7, 1.4)
      } else {
        // Salvaged radios and little screens.
        for (let i = 0; i < 5; i++) {
          const dz = z - 0.95 + i * 0.47
          const h = 0.24 + (i % 2) * 0.14
          solid(block(0.26, h, 0.38), pick(['#8a5af0', '#d83a8a', '#2f9ab8', '#d9a03a']), at(3.28), top + h / 2 + 0.01, dz, {line: 0.7})
          lit(block(0.02, h * 0.55, 0.2), NEON[i], 0.95, at(3.142), top + h * 0.55, dz - 0.05)
          for (let n = 0; n < 2; n++) solid(rod(0.022, 0.022, 0.02, 8), '#fff0d0', at(3.14), top + h * (0.35 + n * 0.32), dz + 0.13, {rz: PI / 2, line: 0.3, cast: false})
          solid(rod(0.005, 0.005, 0.3, 4), '#e8e0ff', at(3.3), top + h + 0.14, dz + 0.1, {rx: 0.3, outline: false, cast: false})
        }
      }
    }

    // --- Houses ---

    const house = (s: number, from: number, to: number, high: number, wall: Col, band: Col) => {
      const long = from - to
      const mid = (from + to) / 2
      const x = s * WALL
      solid(block(2, high, long), wall, x + s, high / 2, mid, {cast: false})
      solid(block(2.3, 0.22, long + 0.1), band, x + s, high, mid, {cast: false})
      solid(block(0.16, 0.16, long), band, x, 2.95, mid, {cast: false, line: 0.7})
      // A rolled-down shutter at street level.
      for (let y = 0.2; y < 2.8; y += 0.2) solid(block(0.05, 0.035, long - 0.5), band, x - s * 0.02, y, mid, {cast: false, outline: false})
      const columns = Math.max(1, Math.round((long - 0.3) / 1.35))
      for (let y = 3.85; y < high - 0.7; y += 1.5) {
        solid(block(0.08, 0.06, long), band, x, y - 0.72, mid, {cast: false, outline: false})
        for (let i = 0; i < columns; i++) {
          const z = to + ((i + 0.5) / columns) * long
          const on = k.rand()
          solid(block(0.12, 1.02, 0.86), band, x - s * 0.03, y, z, {cast: false, line: 0.6})
          if (on < 0.68) lit(block(0.04, 0.84, 0.68), pick(['#ffab4a', '#ffab4a', '#ff5fa8', '#3fc8e0', '#a87aff']), 0.85, x - s * 0.09, y, z)
          else solid(block(0.04, 0.84, 0.68), '#2a1a66', x - s * 0.09, y, z, {cast: false, outline: false})
          solid(block(0.05, 0.84, 0.045), band, x - s * 0.1, y, z, {cast: false, outline: false})
          solid(block(0.05, 0.045, 0.68), band, x - s * 0.1, y + 0.12, z, {cast: false, outline: false})
          if (on > 0.4 && on < 0.6) for (let n = 0; n < 5; n++) solid(block(0.03, 0.03, 0.68), '#3a2480', x - s * 0.115, y + 0.38 - n * 0.07, z, {cast: false, outline: false})
          const extra = k.rand()
          if (extra < 0.36) {
            // An air conditioner on brackets, with its fan.
            solid(block(0.36, 0.42, 0.66), '#a99be0', x - s * 0.2, y - 0.82, z, {cast: false, line: 0.7})
            solid(rod(0.15, 0.15, 0.03, 14), '#4a3a94', x - s * 0.39, y - 0.82, z - 0.1, {rz: PI / 2, cast: false, line: 0.4})
          } else if (extra < 0.62) {
            // A balcony with washing on the rail.
            solid(block(0.62, 0.07, 1.16), band, x - s * 0.3, y - 0.62, z, {cast: false, line: 0.7})
            solid(block(0.04, 0.04, 1.16), '#8f7ad8', x - s * 0.6, y - 0.2, z, {cast: false, line: 0.5})
            for (let n = 0; n < 7; n++) solid(block(0.025, 0.42, 0.025), '#8f7ad8', x - s * 0.6, y - 0.41, z - 0.55 + n * 0.183, {cast: false, outline: false})
            for (let n = 0; n < 3; n++) solid(block(0.02, 0.36, 0.24), pick([PINK, '#fff0d8', '#2fb8d0', YELLOW]), x - s * 0.63, y - 0.36, z - 0.36 + n * 0.34, {cast: false, line: 0.5})
          }
        }
      }
      // Pipes and a junction box between the houses.
      for (const d of [0.12, 0.28]) solid(rod(0.045, 0.045, high, 8), '#8068c8', x - s * 0.07, high / 2, to + d, {cast: false, line: 0.6})
      solid(block(0.16, 0.4, 0.34), '#d86a4a', x - s * 0.1, 3.3, to + 0.55, {cast: false, line: 0.6})
    }

    k.batch(() => {
      house(-1, 3, -2.3, 7.4, '#5a3aa8', '#7a55cc')
      house(-1, -2.3, -6.6, 9.4, '#8a2f86', '#b04aa4')
      house(-1, -6.6, -11, 7.8, '#34409e', '#5266c8')
      house(-1, -11, -16, 10, '#5a2f98', '#7a4ac0')
      house(1, 3, -2.9, 8.8, '#2f4a9c', '#4a6cc4')
      house(1, -2.9, -7.2, 7.2, '#6a34a4', '#8f55cc')
      house(1, -7.2, -11.4, 9.8, '#8a2f72', '#b04a94')
      house(1, -11.4, -16, 8, '#34409e', '#5266c8')

      stall(-1, -0.9, 'noodles', 0, [PINK, '#fff0d8'], YELLOW, '#8a3a7a')
      stall(-1, -3.85, 'fish', 6, ['#1c9aa8', '#d8f4ff'], CYAN, '#2f5a9c')
      stall(-1, -6.8, 'radio', 7, ['#8a4af0', '#ffc52f'], PINK, '#5a3a9c')
      stall(-1, -9.75, 'grill', 2, [ORANGE, '#fff0d8'], ORANGE, '#8a3a4a')
      stall(-1, -12.7, 'fruit', 4, ['#58c23a', '#fff0d8'], LIME, '#3a6a5a')
      stall(1, -0.9, 'fruit', 4, ['#58c23a', '#fff0d8'], LIME, '#3a7a6a')
      stall(1, -3.85, 'grill', 2, [ORANGE, '#ffe05a'], ORANGE, '#9a3a5a')
      stall(1, -6.8, 'noodles', 0, ['#e0218a', '#8a4af0'], PINK, '#6a3a9c')
      stall(1, -9.75, 'radio', 7, ['#1c9aa8', '#ffe05a'], CYAN, '#2f5a9c')
      stall(1, -12.7, 'fish', 6, [PINK, '#fff0d8'], VIOLET, '#6a3a9c')

      // Signs that hang out over the alley and face the player.
      sign(cells.tall(0), -3.35, 3.95, -8.3, 0.78, PINK)
      sign(cells.wide(1), -3.7, 3.55, -5.35, 1.1, CYAN)
      sign(cells.tall(5), -2.3, 3.45, -11.2, 0.7, YELLOW)
      sign(cells.tall(7), -3.9, 5.2, -5.4, 0.72, CYAN)
      sign(cells.tall(3), -3.4, 5.9, -9.6, 0.8, ORANGE)
      sign(cells.tall(1), 3.3, 3.95, -8.4, 0.78, CYAN)
      sign(cells.wide(3), 3.7, 3.55, -5.45, 1.1, PINK)
      sign(cells.tall(6), 3.9, 5.3, -5.6, 0.72, VIOLET)
      sign(cells.square(3), 3.2, 6.0, -9.4, 1.2, LIME)

      // The house that closes the alley: dark in the middle, so the dealer's head stands clear of it.
      solid(block(12, 11, 2), '#3f2490', 0, 5.5, -17, {cast: false})
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) for (const d of [2.4, 3.9]) {
        solid(block(1.1, 1.2, 0.1), '#6a48c0', s * d, 2.2 + i * 1.9, -15.98, {cast: false})
        lit(block(0.9, 1, 0.05), pick(['#ffab4a', '#ff5fa8', '#3fc8e0']), 0.8, s * d, 2.2 + i * 1.9, -15.92)
      }
      // A gate across the far end.
      for (const s of [-1, 1]) solid(rod(0.14, 0.17, 5, 12), '#d8327a', s * 2.05, 2.5, -13.9, {cast: false})
      solid(block(5.4, 0.24, 0.3), '#d8327a', 0, 5, -13.9, {cast: false})
      solid(block(4.5, 0.16, 0.2), '#a02a7a', 0, 4.45, -13.9, {cast: false})
      for (const s of [-1, 1]) for (const d of [1.1, 1.65]) paperLantern(s * d, 4.05, -13.9, d > 1.5 ? ORANGE : YELLOW, 0.19)

      // Cables slung between the houses.
      for (const [a, b, z, y] of [[-1, 1, -4.6, 4.6], [-1, 1, -4.9, 4.9], [-1, 1, -8.9, 5.4], [-1, 1, -6.2, 6.2], [-1, 1, -11, 6]]) {
        solid(tube([[a * WALL, y + 0.4, z], [0, y, z + 0.3], [b * WALL, y + 0.6, z + 0.5]], [0.016, 0.016, 0.016], 6, 6), '#1c0a4a', 0, 0, 0, {outline: false, cast: false})
      }

      // Street clutter near the table: crates, a hydrant, bins, bags, a cat's saucer of light.
      for (const [x, y, z, c, ry] of [[-2.45, 0.17, -2.55, '#d8803a', 0.2], [-2.42, 0.49, -2.6, '#2f9ab8', -0.15], [-2.85, 0.17, -2.4, '#d83a8a', 0.5], [2.5, 0.17, -2.45, '#8a5af0', -0.2], [2.85, 0.17, -2.5, '#58a83a', 0.3], [2.66, 0.49, -2.48, '#d8803a', 0.05], [2.3, 0.17, 0.55, '#d83a8a', 0.3]] as const) {
        solid(block(0.42, 0.3, 0.34), c, x, y, z, {ry, line: 0.8})
        for (const d of [-0.085, 0, 0.085]) solid(block(0.428, 0.022, 0.348), '#2a1466', x, y + d, z, {ry, outline: false, cast: false})
        solid(block(0.36, 0.02, 0.28), '#2a1466', x, y + 0.145, z, {ry, outline: false, cast: false})
        for (let i = 0; i < 6; i++) bottle(x + ((i % 3) - 1) * 0.11, y + 0.1, z + (i < 3 ? -0.065 : 0.065), i % 2 ? '#3fb87a' : '#e8963a', '#fff0d0', 0.62, false)
      }
      for (const [x, z, seat] of [[-2.3, -0.35, PINK], [-2.3, -1.45, CYAN], [2.3, -1.5, LIME], [2.32, -0.5, YELLOW], [-2.3, -4.3, CYAN], [2.3, -4.4, ORANGE]] as const) {
        solid(rod(0.17, 0.16, 0.07, 16), seat, x, 0.5, z, {line: 0.7})
        for (let i = 0; i < 3; i++) solid(rod(0.018, 0.018, 0.48, 6), '#c9b8ff', x + Math.cos(i * 2.1) * 0.12, 0.25, z + Math.sin(i * 2.1) * 0.12, {line: 0.5})
      }
      // Customers on the stools with their backs to the alley.
      for (const [x, z, coat, trim, hair, hat] of [[-2.32, -4.3, '#8a5af0', PINK, '#2a1466', 'hood'], [2.32, -4.4, '#1c9aa8', YELLOW, '#e8d8ff', undefined]] as const) {
        const g = new THREE.Group()
        g.position.set(x, 0.02, z)
        g.rotation.y = Math.sign(x) * PI / 2
        k.root.add(g)
        person(tools, g, {coat, trim, hair, hat, skin: '#e8a884', short: 'sit'})
      }

      // Lit pictures and pasted bills where the walls run on past the player.
      for (const s of [-1, 1]) {
        sign(cells.square(s < 0 ? 3 : 2), s * 4.78, 1.95, 0.95, 0.95, s < 0 ? LIME : ORANGE, {ry: s * -PI / 2, arm: false})
        for (let i = 0; i < 4; i++) k.add(face(cells.small(i + 1), 0.4), paper, s * (4.84 - i * 0.002), 0.75 + (i % 2) * 0.32, 0.55 + i * 0.27, {ry: s * -PI / 2, rz: (k.rand() - 0.5) * 0.2, outline: false, cast: false})
      }

      // The canopy that keeps the rain off the table, with the tubes that light it.
      for (let i = 0; i < 9; i++) {
        const c = i % 2 ? '#ff4fae' : '#5a2f9e'
        solid(block(0.5, 0.04, 4), c, (i - 4) * 0.5, 3.3, -0.4, {cast: false, line: 0.5})
        solid(new THREE.CylinderGeometry(0.25, 0.25, 0.03, 16, 1, false, -PI / 2, PI), c, (i - 4) * 0.5, 3.29, -2.41, {rx: PI / 2, cast: false, line: 0.6})
      }
      for (const s of [-1, 1]) {
        solid(rod(0.045, 0.055, 3.3, 10), '#8a5ad0', s * 2.17, 1.65, -2.36)
        solid(rod(0.12, 0.15, 0.12, 12), '#4a3a94', s * 2.17, 0.07, -2.36)
        for (let i = 0; i < 6; i++) lit(new THREE.TorusGeometry(0.058, 0.012, 6, 16), i % 2 ? PINK : CYAN, 1.5, s * 2.17, 1.05 + i * 0.34, -2.36, {rx: PI / 2 + 0.3})
        paperLantern(s * 1.25, 2.93, -2.3, s < 0 ? ORANGE : CYAN, 0.16)
      }
      for (const x of [-2.05, -1.2]) lit(rod(0.025, 0.025, 2.4, 8), '#ff8ac8', 1.6, x, 3.2, 0, {rx: PI / 2})
    })

    // Signs that misbehave: each has a face of its own.
    const loud: {mat: THREE.MeshBasicMaterial; how: (t: number) => number}[] = []
    const restless = (how: (t: number) => number) => {
      const mat = new THREE.MeshBasicMaterial({map: sheet})
      loud.push({mat, how})
      return mat
    }
    const buzz = (t: number, seed: number) => (Math.sin(Math.floor(t * 14 + seed) * 127.1) > 0.35 && Math.sin(t * 0.9 + seed) > 0.25 ? 0.35 : 1.35)
    sign(cells.square(0), -2.6, 2.85, -7.3, 0.92, PINK, {mat: restless(t => buzz(t, 19))})
    sign(cells.square(1), 2.6, 2.85, -7.3, 0.92, CYAN, {mat: restless(t => buzz(t, 3))})
    sign(cells.tall(2), 2.3, 3.45, -11.4, 0.7, PINK, {mat: restless(t => (t % 2.2 < 0.22 || (t % 2.2 > 0.4 && t % 2.2 < 0.5) ? 0.5 : 1.35))})
    sign(cells.square(2), 3.3, 5.1, -7.3, 1.1, ORANGE)
    sign(cells.tall(4), -2.75, 4.7, -7.5, 0.72, LIME, {mat: restless(t => buzz(t, 11))})
    sign(cells.wide(5), 2.9, 4.3, -6.1, 0.95, YELLOW, {mat: restless(t => (t % 0.9 < 0.5 ? 1.5 : 0.45))})

    // Bulbs on the wires and round the canopy, chasing in three phases.
    const chase = [PINK, YELLOW, CYAN].map(c => ({c: new THREE.Color(c), mat: k.glow(c, 2.4)}))
    chase.forEach(({mat}, phase) =>
      k.batch(() => {
        for (const [y, z] of [[3.75, -5], [4.0, -7.7], [4.35, -10.4]]) {
          for (let i = phase; i < 21; i += 3) {
            const t = i / 20
            k.add(globe(0.05, 8), mat, (t - 0.5) * 9.4, y + (2 * t - 1) ** 2 * 0.75, z, {outline: false, cast: false})
          }
        }
        for (let i = phase; i < 24; i += 3) k.add(globe(0.03, 8), mat, -2.12 + i * 0.184, 3.0, -2.44, {outline: false, cast: false})
      }),
    )
    k.batch(() => {
      for (const [y, z] of [[3.75, -5], [4.0, -7.7], [4.35, -10.4]]) {
        const wire = Array.from({length: 9}, (_, i): Vec => [(i / 8 - 0.5) * 9.8, y + 0.05 + (i / 4 - 1) ** 2 * 0.78, z])
        solid(tube(wire, wire.map(() => 0.012), 5, 3), '#1c0a4a', 0, 0, 0, {outline: false, cast: false})
      }
    })

    // --- The table's own lights and what stands on it ---

    const edge = edgeOf('half')
    const pipe = (out: number, y: number, r: number): Step[] =>
      Array.from({length: 10}, (_, i) => {
        const a = (i / 10) * PI * 2 - PI / 2
        return [out + Math.cos(a) * r, y + Math.sin(a) * r]
      })
    k.batch(() => {
      const o = {parent: k.table}
      const quiet = {...o, cast: false}
      // A pink tube let into the rail, with its light painted on the padding either side, and cyan under the skirt.
      const flat = {...quiet, outline: false}
      solid(sweep(edge, [[-0.024, 0.8285], [-0.104, 0.8285]]), '#c42a9a', 0, 0.002, 0, flat)
      lit(sweep(edge, pipe(-0.064, 0.832, 0.013), {closed: true}), PINK, 1.75, 0, 0, 0, o)
      lit(sweep(edge, pipe(0.006, 0.762, 0.011), {closed: true}), PINK, 1.6, 0, 0, 0, o)
      lit(sweep(edge, pipe(-0.018, 0.612, 0.011), {closed: true}), CYAN, 1.5, 0, 0, 0, o)
      const foot = lit(new THREE.TorusGeometry(0.42, 0.014, 6, 40), CYAN, 1.5, 0, 0.03, -0.35, {...o, rx: PI / 2})
      foot.scale.x = 1.35

      // A bowl of noodles.
      const [bx, bz] = [0.7, 0.04]
      k.foot(0.045, bx, 0.8, bz, {...o, line: 0.6})
      k.foot(0.027, 0.97, 0.8, -0.13, {...o, line: 0.6})
      k.foot([0.13, 0.09], -1.1, 0.8, -0.52, {...o, ry: 0.55, line: 0.5})
      solid(loft([[0.803, 0.045, 0.045], [0.812, 0.045, 0.045], [0.84, 0.082, 0.082], [0.885, 0.1, 0.1]], {power: 2, seg: 24, steps: 3}), '#fff0e0', bx, 0, bz, {...o, line: 0.6})
      solid(new THREE.TorusGeometry(0.1, 0.007, 6, 28), PINK, bx, 0.885, bz, {...quiet, rx: PI / 2, line: 0.3})
      solid(rod(0.093, 0.093, 0.004, 24), '#e88a3a', bx, 0.886, bz, flat)
      for (let i = 0; i < 6; i++) solid(new THREE.TorusGeometry(0.025 + (i % 3) * 0.014, 0.006, 5, 16), '#ffe08a', bx - 0.02 + Math.cos(i * 2) * 0.025, 0.889, bz + Math.sin(i * 2) * 0.025, {...flat, rx: PI / 2})
      solid(globe(0.03, 12), '#fffaf0', bx + 0.045, 0.888, bz - 0.03, {...quiet, line: 0.3}).scale.y = 0.45
      solid(globe(0.014, 10), '#ffa62f', bx + 0.045, 0.899, bz - 0.03, flat).scale.y = 0.5
      for (let i = 0; i < 5; i++) solid(block(0.014, 0.005, 0.006), '#58c23a', bx - 0.05 + i * 0.012, 0.893, bz + 0.05 - (i % 2) * 0.03, {...flat, ry: i})
      for (const d of [0, 0.022]) solid(rod(0.004, 0.0055, 0.27, 6), '#d83a4a', bx + 0.03 + d, 0.905, bz + 0.03 + d * 0.4, {...quiet, rz: PI / 2 - 0.1, ry: 0.45, line: 0.35})
      // A paper cup, a lit price card on a stand, and stickers on the shoe.
      solid(rod(0.036, 0.027, 0.095, 18), '#ffc52f', 0.97, 0.85, -0.13, {...o, line: 0.6})
      solid(rod(0.039, 0.039, 0.012, 18), '#fff0e0', 0.97, 0.902, -0.13, {...quiet, line: 0.4})
      solid(rod(0.0275, 0.0275, 0.02, 18), PINK, 0.97, 0.85, -0.13, flat).scale.set(1.2, 1, 1.2)
      solid(rod(0.004, 0.004, 0.13, 6), '#ff6fc0', 0.985, 0.95, -0.13, {...quiet, rz: -0.2, line: 0.4})
      solid(block(0.2, 0.2, 0.025), '#6a48c0', -1.1, 0.91, -0.52, {...o, ry: 0.55, rx: -0.12, line: 0.7})
      solid(block(0.13, 0.018, 0.09), '#6a48c0', -1.1, 0.81, -0.52, {...quiet, ry: 0.55, line: 0.5})
      k.add(face(cells.small(7), 0.18), signs, -1.0925, 0.912, -0.508, {...flat, ry: 0.55, rx: -0.12})
    }, k.table)
    steam.push([[0.7, 0.93, 0.02], 0.035])

    // --- The dealer's market gear ---

    const {body, head, arms} = k.dealer!
    k.batch(() => {
      const o = {parent: head}
      const quiet = {...o, cast: false}
      // Headphones and a rolled headband.
      solid(new THREE.TorusGeometry(0.187, 0.015, 8, 28, PI), PINK, 0, 0.03, -0.02, {...quiet, line: 0.6})
      for (const s of [-1, 1]) {
        solid(rod(0.06, 0.066, 0.05, 20), PINK, s * 0.187, 0.02, -0.01, {...quiet, rz: s * -PI / 2, line: 0.6})
        solid(rod(0.044, 0.044, 0.054, 18), '#fff0d8', s * 0.189, 0.02, -0.01, {...quiet, rz: PI / 2, outline: false})
      }
      solid(block(0.312, 0.038, 0.284), '#fff0d8', 0, 0.118, 0, {...quiet, line: 0.5})
      solid(rod(0.021, 0.021, 0.01, 18), PINK, 0, 0.118, 0.144, {...quiet, rx: PI / 2, outline: false})
      // A knot, with its ends sticking up.
      for (const s of [-1, 1]) solid(globe(0.03, 12), '#fff0d8', 0.105 + s * 0.026, 0.142, 0.148, {...quiet, rz: s * 0.6, line: 0.4}).scale.set(1.15, 0.6, 0.5)
      // Cheek lamps.
      for (const s of [-1, 1]) lit(globe(0.017, 10), PINK, 1.3, s * 0.076, -0.108, 0.114, quiet).scale.set(1.3, 0.7, 0.5)
    }, head)
    const ears = k.glow(CYAN, 1.8)
    k.batch(() => {
      for (const s of [-1, 1]) k.add(new THREE.TorusGeometry(0.045, 0.008, 8, 24), ears, s * 0.216, 0.02, -0.01, {parent: head, ry: PI / 2, outline: false, cast: false})
      for (const s of [-1, 1]) k.add(new THREE.TorusGeometry(0.064, 0.007, 8, 24), ears, s * 0.2, 0.02, -0.01, {parent: head, ry: PI / 2, outline: false, cast: false})
    }, head)
    k.batch(() => {
      const o = {parent: body, cast: false}
      // A lit number on the chest and a towel round the neck.
      solid(block(0.125, 0.125, 0.02), YELLOW, 0.142, 1.2, 0.158, {...o, ry: 0.2, line: 0.5})
      k.add(face(cells.small(7), 0.108), signs, 0.1445, 1.2, 0.1695, {...o, ry: 0.2, outline: false})
      solid(tube([[-0.125, 1.28, 0.16], [-0.115, 1.36, 0.13], [-0.075, 1.45, 0.02], [0, 1.465, -0.06], [0.075, 1.45, 0.02], [0.115, 1.36, 0.13], [0.12, 1.29, 0.158]], [0.03, 0.032, 0.032, 0.03, 0.032, 0.032, 0.03], 18, 4), '#fff0d8', 0, 0, 0, {...o, line: 0.5})
      solid(tube([[-0.1235, 1.298, 0.1545], [-0.1215, 1.314, 0.1485]], [0.0335, 0.034], 18, 2), PINK, 0, 0, 0, {...o, outline: false})
    }, body)
    // Short wide sleeves, with a glowing hem, on the arms that keep still.
    k.batch(() => {
      const o = {parent: arms}
      for (const s of [-1, 1]) {
        const at = (x: number, y: number, z: number): Vec => [s * x, y, z]
        solid(tube([at(0.17, 1.35, -0.01), at(0.27, 1.31, 0), at(0.335, 1.18, 0.065), at(0.375, 1.09, 0.13)], [0.075, 0.098, 0.102, 0.108], 32, 10), '#1c9aa8', 0, 0, 0, o)
        const hem = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(s * 0.04, -0.09, 0.065).normalize())
        solid(new THREE.TorusGeometry(0.106, 0.02, 8, 26), PINK, s * 0.372, 1.095, 0.127, {...o, cast: false, line: 0.5}).quaternion.copy(hem)
        lit(new THREE.TorusGeometry(0.112, 0.008, 8, 26), CYAN, 1.6, s * 0.358, 1.125, 0.105, o).quaternion.copy(hem)
        lit(tube([at(0.13, 1.427, -0.005), at(0.25, 1.408, 0), at(0.33, 1.34, 0.01), at(0.39, 1.24, 0.04)], [0.008, 0.008, 0.008, 0.008], 6, 5), CYAN, 1.6, 0, 0, 0, o)
      }
    }, arms)

    // --- Vendors and passers-by ---

    const vendors = ([
      [-1, -0.9, {coat: '#fff0d8', trim: PINK, skin: '#e8a884', hair: '#2a1466', hat: 'band'}],
      [-1, -3.85, {coat: '#2f6fd0', trim: YELLOW, skin: '#b87850', hair: '#1c0a4a', hat: 'cap'}],
      [1, -0.9, {coat: '#ff8a4a', trim: '#58c23a', skin: '#c98a64', hair: '#5a2a1a', hat: 'cone'}],
      [1, -3.85, {coat: '#d83a5a', trim: '#fff0d8', skin: '#f0b890', hair: '#2a1466', hat: 'band'}],
      [-1, -6.8, {coat: '#58c23a', trim: PINK, skin: '#e8a884', hair: '#d8c8ff'}],
      [1, -6.8, {coat: '#fff0d8', trim: CYAN, skin: '#b87850', hair: '#1c0a4a', hat: 'cap'}],
    ] as [number, number, Look][]).map(([s, z, look]) => {
      const g = new THREE.Group()
      g.position.set(s * 4.1, 0.1, z + 0.15)
      g.rotation.y = s * -PI / 2
      k.root.add(g)
      k.batch(() => person(tools, g, {...look, short: 'counter'}), g)
      return g
    })

    // People without umbrellas go round and round the alley, low enough to pass behind the dealer's
    // shoulders. Umbrellas stand as high as his head and would break its outline, so they keep to the
    // sides, and none is pink like his headphones.
    const lane = (r: number, near: number, far: number, corner: number) =>
      new THREE.Path()
        .moveTo(-r, far + corner)
        .lineTo(-r, near - corner)
        .quadraticCurveTo(-r, near, -r + corner, near)
        .lineTo(r - corner, near)
        .quadraticCurveTo(r, near, r, near - corner)
        .lineTo(r, far + corner)
        .quadraticCurveTo(r, far, r - corner, far)
        .lineTo(-r + corner, far)
        .quadraticCurveTo(-r, far, -r, far + corner)
    const loop = lane(1.1, -6.6, -11.4, 0.6)
    const lap = loop.getLength()
    const passer = (look: Look) => {
      const g = new THREE.Group()
      k.root.add(g)
      k.batch(() => person(tools, g, look), g)
      return g
    }
    const walkers = ([
      [0.05, {coat: '#ffc52f', trim: PINK, skin: '#e8a884', hair: '#2a1466', hat: 'hood'}],
      [0.3, {coat: '#8a5af0', trim: LIME, skin: '#b87850', hair: '#1c0a4a', hat: 'hood'}],
      [0.55, {coat: '#e8e0ff', trim: ORANGE, skin: '#c98a64', hair: '#1c0a4a', hat: 'cap'}],
      [0.8, {coat: '#1c9a6a', trim: YELLOW, skin: '#f0b890', hair: '#5a2a1a'}],
    ] as [number, Look][]).map(([at, look]) => ({g: passer(look), at}))
    // Shoppers stroll between two stalls on their own side, stop to look at each, and stroll back.
    const shoppers = ([
      [-1, -8.8, -10.6, 0.1, {coat: '#d83a5a', trim: YELLOW, skin: '#f0b890', hair: '#2a1466', umbrella: '#ffd84a'}],
      [1, -8.9, -10.7, 0.62, {coat: '#58c23a', trim: PINK, skin: '#e8a884', hair: '#e8d8ff', umbrella: '#a87aff'}],
      [1, -12, -13.2, 0.3, {coat: '#e8e0ff', trim: VIOLET, skin: '#c98a64', hair: '#1c0a4a', umbrella: '#ff8a3f'}],
      [-1, -11.9, -13.2, 0.75, {coat: '#2f9ab8', trim: YELLOW, skin: '#f0b890', hair: '#5a2a1a', umbrella: '#38d8f0'}],
    ] as [number, number, number, number, Look][]).map(([s, near, far, at, look]) => ({g: passer(look), s, near, far, at}))
    // Two people with umbrellas are choosing at the stalls, clear of the dealer on either side.
    const waiting = ([
      [-1.75, -6.5, -PI / 2 + 0.7, {coat: '#ff7a4a', trim: CYAN, skin: '#e8a884', hair: '#e8d8ff', umbrella: '#7df05a'}],
      [1.95, -6.4, PI / 2 - 0.5, {coat: '#d83a8a', trim: YELLOW, skin: '#f0b890', hair: '#2a1466', umbrella: '#38c8f0'}],
    ] as [number, number, number, Look][]).map(([x, z, turn, look]) => {
      const g = passer(look)
      g.position.set(x, 0, z)
      return {g, turn}
    })
    const walk = (time: number) => {
      for (const {g, at} of walkers) {
        const t = (at + (time * 0.6) / lap) % 1
        const [spot, ahead] = [loop.getPoint(t), loop.getTangent(t)]
        const step = time * 3.1 + at * 40
        g.position.set(spot.x, Math.abs(Math.sin(step)) * 0.035, spot.y)
        g.rotation.set(0, Math.atan2(ahead.x, ahead.y), Math.sin(step) * 0.035)
      }
      const ease = THREE.MathUtils.smoothstep
      for (const {g, s, near, far, at} of shoppers) {
        const t = (at + time / 16) % 1
        const z = far + (near - far) * (ease(t, 0, 0.35) - ease(t, 0.5, 0.85))
        // Half a turn takes in the look at the stall: towards it, a pause, then on round.
        const turn = ease(t, 0.35, 0.39) + ease(t, 0.46, 0.5) - ease(t, 0.85, 0.89) - ease(t, 0.96, 1)
        g.position.set(s * 1.9, Math.abs(Math.sin(z * 5.2)) * 0.035, z)
        g.rotation.set(0, (s * turn * PI) / 2, Math.sin(z * 5.2) * 0.035)
      }
      waiting.forEach(({g, turn}, i) => g.rotation.set(0, turn + Math.sin(time * 0.7 + i * 2) * 0.22, Math.sin(time * 1.3 + i) * 0.03))
    }
    walk(0)

    // --- The wet street ---

    const [wide, long, back] = [10.4, 19, -16]
    const px = (x: number) => ((x + wide / 2) / wide) * 2048
    const py = (z: number) => ((z - back) / long) * 2048
    const rough = mulberry32(41)
    /** The outline of a puddle, in metres. */
    const puddle = (c: CanvasRenderingContext2D, [x, z, rx, rz]: number[], bumps: number[], grow = 1, to = (u: number, v: number) => [px(u), py(v)]) => {
      for (let a = 0; a < PI * 2; a += 0.08) {
        const w = grow * (1 + 0.16 * Math.sin(a * 2 + bumps[0]) + 0.1 * Math.sin(a * 3 + bumps[1]))
        c.lineTo(...(to(x + Math.cos(a) * rx * w, z + Math.sin(a) * rz * w) as [number, number]))
      }
      c.closePath()
    }
    /** The two that lie beside the table, in front of the nearest stalls, and catch their light. */
    const pools: [number[], number[]][] = [[[-2.12, -0.42, 0.62, 0.95], [1.9, 4]], [[2.12, -0.42, 0.62, 0.95], [4.4, 1]]]
    const street = picture(2048, 2048, c => {
      c.fillStyle = '#38286e'
      c.fillRect(0, 0, 2048, 2048)
      // Paving, laid in staggered rows of a few close shades.
      let row = 0
      for (let z = back; z < back + long; z += 0.62) {
        for (let x = -wide / 2 - (row % 2) * 0.45; x < wide / 2; x += 0.9) {
          c.fillStyle = ['#44327f', '#4b3789', '#3f2d78', '#51398f'][Math.floor(rough() * 4)]
          c.fillRect(px(x) + 4, py(z) + 3, px(x + 0.9) - px(x) - 8, py(z + 0.62) - py(z) - 5)
        }
        row++
      }
      // Puddles: flat dark shapes with one pale rim.
      const water = (spot: number[], bumps: number[]) => {
        for (const [grow, color] of [[1.05, '#7a5fd0'], [1, '#241463']] as const) {
          c.fillStyle = color
          c.beginPath()
          puddle(c, spot, bumps, grow)
          c.fill()
        }
      }
      for (let i = 0; i < 26; i++) {
        const [x, y, r] = [px((rough() - 0.5) * 6.4), py(1.8 - rough() * 15), 50 + rough() * 110]
        const bumps = Array.from({length: 4}, () => rough() * 6)
        const spot = [(x / 2048 - 0.5) * wide, back + (y / 2048) * long, (r * 1.15 * wide) / 2048, (r * 0.62 * long) / 2048]
        if (pools.some(([[a, b]]) => Math.hypot(spot[0] - a, spot[1] - b) < 1.6)) continue
        water(spot, bumps)
      }
      // Drains along both gutters.
      for (const x of [-2.55, 2.55]) for (const z of [-0.2, -3.3, -7]) {
        c.fillStyle = '#8a72d8'
        c.fillRect(px(x) - 34, py(z) - 30, 68, 60)
        c.fillStyle = '#1c0a4a'
        for (let i = 0; i < 5; i++) c.fillRect(px(x) - 28 + i * 12, py(z) - 24, 7, 48)
      }
    })
    k.add(new THREE.PlaneGeometry(wide, long), k.mat('#ffffff', {map: street}), 0, 0, back + long / 2, {rx: -PI / 2, outline: false, cast: false})
    // What the signs throw on the water: broken bars where a mirror would show them from the player's seat.
    const gleam = picture(2048, 2048, c => {
      c.fillStyle = '#000000'
      c.fillRect(0, 0, 2048, 2048)
      c.globalCompositeOperation = 'lighter'
      for (const {x, z, low, high, w, c: color} of shine) {
        const hit = (y: number) => EYE[1] / (EYE[1] + y)
        // Reflections of the highest signs would fall under the table, where they only look like spots.
        const [from, to] = [Math.max(0.27, hit(high * 1.35)), hit(low)]
        if (to <= from) continue
        if (Math.hypot(x, z - EYE[2]) * to < 3.9) continue // Close by: drawn below, on the pools.
        const count = Math.ceil((Math.hypot(x, z - EYE[2]) * (to - from)) / 0.115)
        c.fillStyle = new THREE.Color(color).getStyle()
        for (let i = 0; i < count; i++) {
          const t = from + ((to - from) * (i + 0.5)) / count
          const fade = Math.min(1, (i + 1) / count + 0.25)
          const bar = w * t * (0.5 + rough() * 0.75)
          c.globalAlpha = (0.35 + rough() * 0.35) * fade
          const [cx, cy] = [px(x * t + (rough() - 0.5) * 0.07), py(EYE[2] + (z - EYE[2]) * t)]
          c.save()
          c.translate(cx, cy)
          c.scale(2048 / wide, 2048 / long)
          c.rotate(Math.atan2(x, EYE[2] - z))
          c.beginPath()
          c.ellipse(0, 0, bar / 2, Math.min(bar * 0.3, 0.026 + rough() * 0.02), 0, 0, PI * 2)
          c.fill()
          c.restore()
        }
      }
      // The table's own tubes light the ground round it in flat rings.
      for (const [r, color, alpha] of [[2.3, PINK, 0.1], [1.95, PINK, 0.14], [1.0, CYAN, 0.14], [0.75, CYAN, 0.2]] as const) {
        c.globalAlpha = alpha
        c.fillStyle = color
        c.beginPath()
        c.ellipse(px(0), py(-0.4), (r / wide) * 2048, ((r * 0.82) / long) * 2048, 0, 0, PI * 2)
        c.fill()
      }
    })
    const water = new THREE.MeshBasicMaterial({map: gleam, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false})
    k.add(new THREE.PlaneGeometry(wide, long), water, 0, 0.006, back + long / 2, {rx: -PI / 2, outline: false, cast: false})

    // The two pools beside the table are seen from a step away, so each has a sharper picture of its own:
    // the water, and on it the light of the stall.
    const [across, along] = [1.75, 2.5]
    for (const [spot, bumps] of pools) {
      const [x0, z0] = [spot[0] - across / 2, spot[1] - along / 2]
      const to = (x: number, z: number) => [((x - x0) / across) * 1024, ((z - z0) / along) * 1536]
      const lay = (mat: THREE.Material, y: number) => k.add(new THREE.PlaneGeometry(across, along), mat, spot[0], y, spot[1], {rx: -PI / 2, outline: false, cast: false})
      const surface = picture(1024, 1536, c => {
        for (const [grow, color] of [[1.04, '#7a5fd0'], [1, '#241463']] as const) {
          c.fillStyle = color
          c.beginPath()
          puddle(c, spot, bumps, grow, to)
          c.fill()
        }
        // The drain the pool is standing over.
        const bar = (x: number, z: number, w: number, d: number) => {
          const [[u, v], [u2, v2]] = [to(x, z), to(x + w, z + d)]
          c.fillRect(u, v, u2 - u, v2 - v)
        }
        const gutter = Math.sign(spot[0]) * 2.55
        c.fillStyle = '#8a72d8'
        bar(gutter - 0.173, -0.478, 0.346, 0.556)
        c.fillStyle = '#1c0a4a'
        for (let i = 0; i < 5; i++) bar(gutter - 0.142 + i * 0.061, -0.423, 0.036, 0.446)
      })
      const pond = k.mat('#ffffff', {map: surface})
      pond.transparent = true
      pond.depthWrite = false
      lay(pond, 0.004).renderOrder = -2
      const light = picture(1024, 1536, c => {
        c.fillStyle = '#000000'
        c.fillRect(0, 0, 1024, 1536)
        c.beginPath()
        puddle(c, spot, bumps, 1, to)
        c.clip()
        const [ox, oy] = to(0, 0)
        c.setTransform(1024 / across, 0, 0, 1536 / along, ox, oy)
        // Ripples run a light together into one column with a pale core. It is brightest under the stall, and
        // breaks up and fades towards the player.
        for (const {x, z, low, high, w, c: color} of shine) {
          if (x * spot[0] < 0 || z < -2 || Math.abs(x) > 3) continue
          const [near, far] = [EYE[1] / (EYE[1] + high), EYE[1] / (EYE[1] + low)]
          const full = Math.hypot(x, z - EYE[2])
          const turn = Math.atan2(x, EYE[2] - z)
          for (const [a, b, size, power] of [[0, 0.55, 1, 0.62], [0.6, 0.79, 0.74, 0.4], [0.85, 0.96, 0.45, 0.28]]) {
            const count = Math.ceil(((b - a) * (far - near) * full) / 0.006)
            // A faint core must stay coloured, or it turns grey on the dark water.
            const core = new THREE.Color(color).lerp(new THREE.Color('#ffffff'), power * 0.85).multiplyScalar(1.25)
            for (const [part, shade] of [[1, new THREE.Color(color)], [0.4, core]] as const) {
              if (part < 1 && power < 0.3) continue
              c.fillStyle = shade.multiplyScalar(power).getStyle()
              const sides = [-1, 1].map(side =>
                Array.from({length: count + 1}, (_, i): [number, number] => {
                  const t = far - (a + ((b - a) * i) / count) * (far - near)
                  const run = (far - t) * full
                  // Both edges wave, each in its own time; the ends close to a point.
                  const wave = 0.74 + 0.2 * Math.sin(run * 62 + side * 0.9 + z * 3) + 0.1 * Math.sin(run * 27 + side * 2)
                  const half = w * 0.4 * size * part * wave * Math.min(1, Math.sqrt(Math.min(i, count - i) / 5))
                  const off = side * half + Math.sin(run * 21 + z * 5) * 0.03
                  return [x * t + Math.cos(turn) * off, EYE[2] + (z - EYE[2]) * t + Math.sin(turn) * off]
                }),
              )
              c.beginPath()
              for (const [u, v] of [...sides[0], ...sides[1].reverse()]) c.lineTo(u, v)
              c.fill()
            }
          }
        }
      })
      lay(new THREE.MeshBasicMaterial({map: light, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false}), 0.008)
    }

    // --- Rain, ripples and steam ---

    const rain = {opacity: 0.62, sprite: 'streak' as const}
    k.particles(850, '#a9dcff', 0.42, [0, 3.5, -8.4], [5.4, 7, 11], [-1, -9.5, 0], rain)
    k.particles(320, '#ffb0e0', 0.42, [0, 6, -8], [9.4, 6, 11], [-1, -9.5, 0], rain)
    for (const s of [-1, 1]) k.particles(70, '#a9dcff', 0.36, [s * 2.45, 2.6, -0.8], [0.7, 5.2, 4], [-0.8, -9, 0], rain)

    const spin = new THREE.Object3D()
    const tone = new THREE.Color()
    const drops = Array.from({length: 70}, (_, i) => {
      const side = i % 3 === 0
      const x = side ? (i % 2 ? 1 : -1) * (2.0 + k.rand() * 0.7) : (k.rand() - 0.5) * 5
      return {x, z: side ? 1 - k.rand() * 3.5 : -2.7 - k.rand() * 9, at: k.rand(), c: new THREE.Color(i % 2 ? '#7ad8ff' : '#ff8ad0')}
    })
    const ripples = new THREE.InstancedMesh(
      new THREE.RingGeometry(0.82, 1, 20).rotateX(-PI / 2),
      new THREE.MeshBasicMaterial({transparent: true, blending: THREE.AdditiveBlending, depthWrite: false}),
      drops.length,
    )
    ripples.frustumCulled = false
    k.root.add(ripples)

    // Steam is drawn as an animator would: solid puffs that swell, drift and shrink to nothing.
    const PUFFS = 7
    const clouds = new THREE.InstancedMesh(globe(1, 12), k.mat('#d9ccff', {emissive: '#6a4ac0', power: 0.5}), steam.length * PUFFS)
    clouds.frustumCulled = false
    k.root.add(clouds)

    const weather = (time: number) => {
      drops.forEach(({x, z, at, c}, i) => {
        const t = (time * 1.3 + at) % 1
        spin.position.set(x, 0.012, z)
        spin.rotation.set(0, 0, 0)
        spin.scale.setScalar(0.02 + t * 0.17)
        spin.updateMatrix()
        ripples.setMatrixAt(i, spin.matrix)
        ripples.setColorAt(i, tone.copy(c).multiplyScalar(0.75 * (1 - t)))
      })
      ripples.instanceMatrix.needsUpdate = true
      if (ripples.instanceColor) ripples.instanceColor.needsUpdate = true
      steam.forEach(([[x, y, z], r], n) => {
        for (let i = 0; i < PUFFS; i++) {
          const t = (time * 0.3 + i / PUFFS + n * 0.37) % 1
          const swing = Math.sin(i * 2.4 + n + time * 0.8) * r * 0.7 * t
          spin.position.set(x + swing, y + t * r * 6, z + Math.cos(i * 1.9 + n) * r * 0.6 * t)
          spin.scale.setScalar(Math.max(0.0001, r * Math.sin(PI * t ** 0.8)))
          spin.updateMatrix()
          clouds.setMatrixAt(n * PUFFS + i, spin.matrix)
        }
      })
      clouds.instanceMatrix.needsUpdate = true
    }
    weather(0)

    // --- Lamps ---

    const left = k.point(PINK, 5, -2.1, 2.2, -2.7, 7)
    const right = k.point(CYAN, 5, 2.1, 2.2, -2.7, 7)
    k.point('#ffa04a', 4.5, -3.4, 2.1, -0.9, 5)
    k.point('#b8ff6a', 4, 3.4, 2.1, -0.9, 5)
    k.point('#ff5ab8', 9, 0, 4.2, -8, 11)

    k.tick(time => {
      for (const {mat, how} of loud) mat.color.setScalar(how(time))
      chase.forEach(({c, mat}, i) => mat.color.copy(c).multiplyScalar(Math.floor(time * 3) % 3 === i ? 3 : 0.7))
      ears.color.set(CYAN).lerp(tone.set(PINK), 0.5 + 0.5 * Math.sin(time * 2.2)).multiplyScalar(1.8)
      left.intensity = 5 * (0.85 + 0.15 * Math.sin(time * 3.1))
      right.intensity = 5 * (0.85 + 0.15 * Math.sin(time * 2.3 + 2))
      vendors.forEach((g, i) => {
        g.rotation.z = Math.sin(time * 1.7 + i * 1.3) * 0.045
        g.rotation.x = Math.sin(time * 2.6 + i) * 0.03
      })
      walk(time)
      weather(time)
    })
  },
}
