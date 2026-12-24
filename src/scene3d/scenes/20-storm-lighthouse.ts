import * as THREE from 'three'
import {sleeveOf} from '../dealer.ts'
import type {Col, Kit, SceneDef, Vec} from '../kit.ts'
import {frontOf, loft, tube, type Ring} from '../shapes.ts'
import {PI, base} from './props.ts'

// The palette: black, slate and foam white, with lamp yellow kept for whatever gives or wears light.
const IRON = '#3c556c'
const DARK_IRON = '#213242'
const PALE_IRON = '#7890a6'
const BRASS = '#c4963a'
const FOAM = '#e3ebe8'
const OILSKIN = '#f0b51e'
const LAMP = '#ffd880'

/** The middle of the round lamp room, and how far out its glass stands. */
const MID = -1
const GLASS = 4.8
/** Where the great lens stands: right of the dealer, clear of his head. */
const LENS: Vec = [2.2, 1.97, -3.7]

/** A place on a circle round the room. Angles run from straight ahead towards the left. */
const round = (r: number, a: number): [number, number] => [-r * Math.sin(a), MID - r * Math.cos(a)]

// --- The storm outside --------------------------------------------------------
// The sea and the clouds are cut-out rings standing round the tower one behind another, painted in
// flat tones like a woodblock print. Each ring is one mesh, so the whole storm costs a few draws.

/** A point on a ring: its angle and its height. */
type At = [a: number, y: number]
type Band = {top: At[]; low: At[]; r: number; color: Col}

const cutOut = (bands: Band[]): THREE.BufferGeometry => {
  const position: number[] = []
  const color: number[] = []
  const index: number[] = []
  for (const {top, low, r, color: c} of bands) {
    const start = position.length / 3
    const {r: red, g, b} = new THREE.Color(c)
    top.forEach((_, i) => {
      for (const [a, y] of [top[i], low[i]]) {
        position.push(-r * Math.sin(a), y, -r * Math.cos(a))
        color.push(red, g, b)
      }
      const at = start + i * 2
      if (i) index.push(at - 2, at - 1, at, at - 1, at + 1, at)
    })
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3))
  geometry.setIndex(index)
  return geometry
}

/** The same edge moved sideways by `w` metres, for the ink line along it. */
const moved = (edge: At[], r: number, w: number): At[] =>
  edge.map(([a, y], i) => {
    const [a0, y0] = edge[Math.max(0, i - 1)]
    const [a1, y1] = edge[Math.min(edge.length - 1, i + 1)]
    const along = Math.hypot((a1 - a0) * r, y1 - y0) || 1
    return [a - ((y1 - y0) / along) * (w / r), y + (((a1 - a0) * r) / along) * w]
  })

/** One breaking wave from trough to trough: up its back, over the crest, and down inside the curl. */
const BREAKER = new THREE.SplineCurve(
  [[0, 0], [0.2, 0.06], [0.37, 0.24], [0.5, 0.52], [0.6, 0.82], [0.71, 0.99], [0.83, 0.97], [0.92, 0.82], [0.95, 0.66], [0.87, 0.77], [0.79, 0.68], [0.74, 0.47], [0.76, 0.23], [0.86, 0.06], [1, 0]].map(
    ([x, y]) => new THREE.Vector2(x, y),
  ),
).getPoints(42)

/** A ring of breaking waves, curling the way the wind blows. */
const swell = (k: Kit, r: number, low: number, high: number, count: number, [body, face, foam]: [Col, Col, Col], ink: number) => {
  const top: At[] = []
  const spine: At[] = []
  const lit: At[] = []
  const froth: At[] = []
  const streaks: Band[] = []
  const wide = (PI * 2) / count
  const last = BREAKER.length - 1
  for (let n = 0; n < count; n++) {
    const h = (high - low) * (0.45 + k.rand() * 0.55)
    // The tall ones break; the small ones only heave.
    const curl = Math.min(1, (h / (high - low) - 0.4) * 2.2)
    const wave = BREAKER.map(({x, y}, i): At => [(n + (i / last) * 0.92 * (1 - curl) + x * curl + (1 - curl) * 0.08 * x) * wide, low + y * h])
    const inner = (depth: (i: number, y: number) => number) =>
      wave.map((_, i) => moved(wave, r, -depth(i, BREAKER[i].y) * h)[i])
    top.push(...wave)
    spine.push(...wave.map((_, i): At => [(n + (i / last) * 0.94 + 0.03 * (i / last)) * wide, low - 0.1 * h]))
    lit.push(...inner((_, y) => 0.03 + y * 0.2))
    // Foam runs over the crest in fingers.
    froth.push(...inner((i, y) => 0.012 + y * (0.035 + 0.075 * Math.abs(Math.sin(i * 0.95)))))
    // Lines of old foam drawn up the back of the wave.
    for (const f of [0.3, 0.55]) {
      const line = wave.slice(5, 17).map(([a, y]): At => [a + wide * (0.75 - f) * 0.16, low + (y - low) * f])
      streaks.push({top: line, low: line.map(([a, y], i) => [a, y - Math.sin((i / 11) * PI) * 0.045 * h]), r: r - 0.45, color: foam})
    }
    // Drops flung off the crest.
    if (curl < 0.6) continue
    for (let d = 0; d < 6; d++) {
      const [a, y] = [(n + 0.72 + k.rand() * 0.42) * wide, low + h * (0.92 + k.rand() * 0.32)]
      const size = h * (0.012 + k.rand() * 0.022)
      const arc = (way: number) => [0, 1, 2, 3, 4, 5, 6].map((i): At => [a - (Math.cos((i / 6) * PI) * size) / r, y + way * Math.sin((i / 6) * PI) * size])
      streaks.push({top: arc(1), low: arc(-1), r: r - 0.3, color: foam})
    }
  }
  return cutOut([
    {top: moved(top, r, ink), low: top, r: r + 0.15, color: '#04080b'},
    {top, low: spine, r, color: body},
    {top: spine, low: spine.map(([a]) => [a, low - 16]), r, color: body},
    {top, low: lit, r: r - 0.15, color: face},
    ...streaks,
    {top, low: froth, r: r - 0.3, color: foam},
  ])
}

/** A ring of storm cloud with a billowing underside. */
const cloudBank = (k: Kit, r: number, low: number, count: number, body: Col, edge: Col) => {
  const under: At[] = []
  let a = 0
  while (a < PI * 2) {
    const wide = ((0.5 + k.rand()) * PI * 2) / count
    const deep = wide * r * (0.22 + k.rand() * 0.16)
    const lift = k.rand() * 3
    for (let i = 0; i <= 10; i++) {
      const t = i / 10
      under.push([a + wide * t, low + lift + deep * (1 - Math.sqrt(1 - (2 * t - 1) ** 2))])
    }
    a += wide
  }
  const lifted = (by: (i: number) => number): At[] => under.map(([angle, y], i) => [angle, y + by(i)])
  return cutOut([
    {top: under, low: moved(under, r, -0.28), r: r + 0.15, color: '#05090d'},
    {top: under.map(([angle]) => [angle, 62]), low: under, r, color: body},
    {top: lifted(i => 0.35 + Math.sin(((i % 11) / 10) * PI) * 0.9), low: under, r: r - 0.15, color: edge},
  ])
}

/** What the storm's paint reacts to: lightning from one side, and the beam passing over. */
const weather = {
  flash: {value: 0},
  bolt: {value: new THREE.Vector2(0, -1)},
  beam: {value: new THREE.Vector2(0, -1)},
}

const stormPaint = () => {
  const material = new THREE.MeshBasicMaterial({vertexColors: true, side: THREE.DoubleSide})
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, weather)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vFrom;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvFrom = ( modelMatrix * vec4( position, 1.0 ) ).xz - vec2( ${LENS[0].toFixed(2)}, ${LENS[2].toFixed(2)} );`)
    // Both lights fall in hard steps, like everything else in the scene.
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vFrom;\nuniform float flash;\nuniform vec2 bolt;\nuniform vec2 beam;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec2 way = normalize( vFrom );
        float swept = abs( dot( way, beam ) );
        diffuseColor.rgb *= 1.0 + 0.55 * step( 0.988, swept ) + 0.75 * step( 0.9965, swept );
        float near = dot( way, bolt );
        diffuseColor.rgb = min( diffuseColor.rgb * ( 1.0 + flash * ( 0.6 + 0.7 * step( 0.8, near ) + 1.1 * step( 0.965, near ) ) ), vec3( 1.0 ) );`,
      )
  }
  return material
}

/** A jagged bolt with two branches, drawn on the ring of the farthest clouds. */
const lightning = (k: Kit, angle: number, r: number) => {
  const wide: Band[] = []
  const core: Band[] = []
  const fork = (a: number, y: number, end: number, thick: number, drift: number, depth: number) => {
    const line: At[] = [[a, y]]
    while (y > end) {
      y -= 1 + k.rand() * 1.9
      a += (k.rand() - 0.5) * 0.075 + drift
      line.push([a, y])
      if (depth && line.length % 4 === 0) fork(a, y, Math.max(end, y - 4 - k.rand() * 4), thick * 0.55, (k.rand() < 0.5 ? -1 : 1) * 0.03, depth - 1)
    }
    for (const [list, w, near, color] of [[wide, 1, 0, '#8fb6d8'], [core, 0.42, 0.2, '#ffffff']] as const) {
      const half = (i: number) => (thick * w * (1.15 - i / line.length)) / r
      list.push({top: line.map(([p, q], i) => [p - half(i), q]), low: line.map(([p, q], i) => [p + half(i), q]), r: r - near, color})
    }
  }
  fork(angle, 27, 3, 0.52, 0, 1)
  const material = new THREE.MeshBasicMaterial({vertexColors: true, side: THREE.DoubleSide, fog: false, transparent: true, depthWrite: false})
  material.color.setScalar(2.1)
  const bolt = k.add(cutOut([...wide, ...core]), material, 0, 0, MID, {outline: false, cast: false})
  bolt.visible = false
  return bolt
}

const buildStorm = (k: Kit) => {
  const ring = (geometry: THREE.BufferGeometry) => k.add(geometry, paint, 0, 0, MID, {outline: false, cast: false, receive: false})
  const paint = stormPaint()

  // Seas piling up towards the horizon, darkest close by. All of them run before the wind, to the left.
  const seas = [
    ring(swell(k, 15, -1.7, 0.75, 14, ['#0a141b', '#17303c', '#dfe9e8'], 0.05)),
    ring(swell(k, 21, -1.2, 2.1, 15, ['#0c1820', '#1b3644', '#cfdcdd'], 0.07)),
    ring(swell(k, 29, -0.6, 3.6, 16, ['#101f28', '#223f4d', '#b0c3c8'], 0.09)),
    ring(swell(k, 40, 0.2, 5.2, 17, ['#162831', '#2b4957', '#8fa6ae'], 0.12)),
    ring(swell(k, 51, 1.2, 6.2, 19, ['#1e323d', '#33505d', '#718a94'], 0.13)),
  ]
  const clouds = [
    ring(cloudBank(k, 62, 11, 17, '#1d2c37', '#33485a')),
    ring(cloudBank(k, 58, 17, 13, '#131f28', '#26384a')),
    ring(cloudBank(k, 54, 23, 11, '#0b131a', '#1a2836')),
  ]
  k.tick((time, delta) => {
    seas.forEach((sea, i) => {
      sea.rotation.y += (delta * 1.5) / (15 + i * 9)
      sea.position.y = Math.sin(time * (0.95 - i * 0.12) + i * 2.1) * (0.32 + i * 0.05)
    })
    clouds.forEach((cloud, i) => (cloud.rotation.y += delta * 0.006 * (i + 1)))
  })

  // Sea stacks, each facet painted in one of three tones, with surf climbing them. Far things need
  // a thicker line to keep any line at all.
  k.batch(() => {
    const tones = ['#0a1218', '#132029', '#24394a'].map(c => new THREE.Color(c))
    const stack = (a: number, r: number, h: number, w: number) => {
      const [x, z] = round(r, a)
      const rings: [number, number, number, number][] = [[-6, 1.5, 1.4, 0], [0, 1.2, 1.1, 0], [h * 0.3, 0.98, 0.9, 0.1], [h * 0.55, 0.8, 0.74, 0], [h * 0.8, 0.56, 0.5, -0.05], [h, 0.24, 0.26, -0.1]]
      const smooth = loft(rings.map(([y, rx, rz, off]) => [y, rx * w, rz * w, off * w]), {power: 2.4, seg: 11, steps: 1})
      // Knock every corner about, so no side is straight.
      const at = smooth.attributes.position
      for (let i = 0; i < at.count; i++) at.setXYZ(i, at.getX(i) * (0.84 + k.rand() * 0.32), at.getY(i) + (k.rand() - 0.5) * h * 0.09, at.getZ(i) * (0.84 + k.rand() * 0.32))
      const shape = smooth.toNonIndexed()
      shape.computeVertexNormals()
      const {normal} = shape.attributes
      const color = new Float32Array(normal.count * 3)
      for (let i = 0; i < normal.count; i++) {
        const facing = normal.getX(i) * -0.5 + normal.getY(i) * 0.75 + normal.getZ(i) * 0.25
        tones[facing > 0.42 ? 2 : facing > -0.05 ? 1 : 0].toArray(color, i * 3)
      }
      shape.setAttribute('color', new THREE.BufferAttribute(color, 3))
      k.add(shape, paint, x, 0, z, {cast: false, receive: false, outline: true, line: 6})
    }
    // Right of the lens, and off to both sides for when the head is turned.
    stack(-0.7, 25, 6.4, 2.3)
    stack(-0.83, 25.5, 4, 1.7)
    stack(-1.3, 25, 8.6, 3)
    stack(-1.46, 24.8, 4.6, 2)
    stack(0.95, 25, 5.2, 2.1)
    stack(1.08, 25.5, 9.4, 2.9)
    stack(1.21, 25, 3.8, 1.9)
  })
  for (const [a, late] of [[-0.74, 0], [-1.34, 2.2], [1.02, 3.4]]) {
    const [x, z] = round(22.2, a)
    const surf = new THREE.Group()
    surf.position.set(x, -1.2, z)
    surf.rotation.y = a
    k.root.add(surf)
    k.batch(() => {
      // Wide and heavy at the foot, breaking into fine drops at the top.
      const foam = k.glow('#c3d3d6', 0.9)
      for (let i = 0; i < 46; i++) {
        const up = (i / 45) ** 1.3
        const size = 0.6 * (1 - up) ** 2.6 + 0.045 + k.rand() * 0.04
        const lean = (k.rand() * 2 - 1) * (3.4 - up * 1.6)
        k.add(new THREE.IcosahedronGeometry(size, 1), foam, lean + up * -0.8, up * (4.6 - Math.abs(lean) * 0.7), k.rand() * 0.5, {parent: surf, cast: false, outline: true, line: 4})
      }
    }, surf)
    k.tick(time => {
      const beat = ((time + late) % 5) / 5
      surf.scale.y = 0.3 + Math.sin(Math.min(1, beat * 1.5) * PI) * 0.8
    })
  }

  // A small steamer making heavy weather of it, left of the dealer.
  const [sx, sz] = round(34.5, 0.5)
  const ship = new THREE.Group()
  ship.position.set(sx, 2.3, sz)
  ship.scale.setScalar(1.25)
  k.root.add(ship)
  k.batch(() => {
    const o = {parent: ship, cast: false, receive: false, line: 6}
    const hull = new THREE.Shape([[-3.4, 1.1], [-2.8, -0.9], [2.4, -0.9], [3.5, 1.4], [2.2, 0.8], [-2.2, 0.75]].map(([x, y]) => new THREE.Vector2(x, y)))
    k.add(new THREE.ExtrudeGeometry(hull, {depth: 1.4, bevelEnabled: false}), '#1a242c', 0, 0, -0.7, o)
    k.box(5.6, 0.22, 1.5, '#8c2f28', -0.2, -0.75, 0.02, {...o, outline: false})
    k.box(2, 0.9, 1, '#d3dfe1', -0.5, 1.15, 0, o)
    k.box(1, 0.7, 0.9, '#d3dfe1', 0.1, 1.9, 0, o)
    k.cyl(0.3, 0.34, 1.5, OILSKIN, -1.05, 2.2, 0, {...o, seg: 10})
    k.cyl(0.32, 0.32, 0.35, '#1a242c', -1.05, 2.95, 0, {...o, seg: 10})
    for (const [x, h] of [[1.9, 3.4], [-2.4, 2.6]]) k.cyl(0.05, 0.07, h, '#1a242c', x, 0.8 + h / 2, 0, {...o, seg: 6, line: 3})
    const window = k.glow(LAMP, 1.5, {fog: false})
    for (const x of [-1.1, -0.5, 0.1]) k.box(0.28, 0.28, 0.1, window, x, 1.2, 0.52, {...o, outline: false})
    k.box(0.6, 0.3, 0.1, window, 0.15, 1.95, 0.47, {...o, outline: false})
    k.ball(0.17, k.glow(LAMP, 2.6, {fog: false}), 1.9, 4.3, 0, {...o, outline: false})
  }, ship)
  k.tick(time => {
    ship.rotation.set(Math.sin(time * 0.6) * 0.1, 0.35, Math.sin(time * 0.8) * 0.17 + 0.05)
    ship.position.y = 2.3 + Math.sin(time * 0.8 + 1.4) * 0.55
  })

  // Rain driven hard to the left, all of it outside the glass, and spray torn off the crests.
  const rain = {opacity: 0.42, sprite: 'streak'} as const
  k.particles(650, '#c4d4da', 1.15, [0, 3.5, -13], [44, 15, 13], [-9, -15, 0], rain)
  for (const side of [-1, 1]) k.particles(230, '#c4d4da', 1.15, [side * 13, 3.5, -1], [13, 15, 18], [-9, -15, 0], rain)
  k.particles(90, '#dbe6e8', 1.6, [0, 0.6, -15], [46, 3.2, 12], [-6, 0.5, 0], {sway: 0.6, opacity: 0.13, sprite: 'puff'})

  // Lightning. Every strike comes down in the clear sky beside the dealer and off to the other side at
  // once, so that wherever the player looks the bolt is in view.
  const flash = new THREE.DirectionalLight('#cfe2ff', 0)
  k.root.add(flash)
  const spots = [0.25, -0.25, 1.3, -1.1]
  const bolts = spots.map(a => lightning(k, a, 53))
  let strike = -1
  let pair = [0, 2]
  k.tick(time => {
    if (strike < 0) strike = time + 2
    if (time > strike + 1.8) {
      strike = time + 0.5 + k.rand() * 0.7
      pair = k.rand() < 0.5 ? [0, 3] : [1, 2]
      const [x, z] = round(53, spots[pair[0]])
      flash.position.set(x, 22, z)
      weather.bolt.value.set(x - LENS[0], z - LENS[2]).normalize()
    }
    // One hard stroke, a weaker second, then it dies away: bright, but not a strobe.
    const since = time - strike
    const glow = since < 0 ? 0 : since < 0.28 ? 1 : since < 0.36 ? 0.45 : Math.max(0, 0.85 - (since - 0.36) * 0.95)
    // The bolt itself hangs in the eye a little longer than the light it throws.
    const left = since < 0 ? 0 : Math.min(1, Math.max(0, (1.75 - since) * 1.1))
    weather.flash.value = glow
    flash.intensity = glow * 1.1
    bolts.forEach((bolt, i) => {
      bolt.visible = left > 0 && pair.includes(i)
      ;(bolt.material as THREE.MeshBasicMaterial).opacity = left
    })
  })
}

// --- The lamp room -------------------------------------------------------------

/** Turns a shape inside out, for a roof seen from below. */
const inwards = (geometry: THREE.BufferGeometry) => {
  const index = geometry.index!
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i)
    index.setX(i, index.getX(i + 1))
    index.setX(i + 1, a)
  }
  geometry.computeVertexNormals()
  return geometry
}

/**
 * How far water on the glass drifts sideways as it falls: with the wind, which blows to
 * the left. The picture is seen from its back, so left is towards the higher numbers.
 */
const LEAN = 0.2

/** Water running down the panes, painted once and slid downwards. */
const runs = (k: Kit) => {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1024
  const c = canvas.getContext('2d')!
  c.strokeStyle = '#dce9ec'
  c.lineCap = 'round'
  // Each run wanders, leans with the wind, and thickens from nothing to its heavy lower end.
  const run = (x: number, y: number, long: number, thick: number) => {
    const [phase, bend] = [k.rand() * 6, 2 + k.rand() * 3]
    const at = (t: number): [number, number] => [x + LEAN * long * t + (Math.sin(t * long * 0.026 + phase) - Math.sin(phase)) * bend * Math.min(1, t * 3), y + long * t]
    const steps = Math.ceil(long / 7)
    for (let i = 0; i < steps; i++) {
      c.lineWidth = thick * (0.1 + 0.9 * ((i + 1) / steps) ** 1.4)
      c.beginPath()
      c.moveTo(...at(i / steps))
      c.lineTo(...at((i + 1) / steps))
      c.stroke()
    }
    return at
  }
  for (let i = 0; i < 10; i++) {
    const long = 90 + k.rand() ** 1.5 * 190
    const main = run(130 + k.rand() * 800, 20 + k.rand() * (960 - long), long, 4 + k.rand() * 2)
    if (i % 3) continue
    // A thinner one that runs into it from the side.
    const [x, y] = main(0.62)
    const [side, up] = [i % 2 ? -1 : 1, long * 0.36]
    c.lineWidth = 1.6
    c.beginPath()
    c.moveTo(x + side * 9 - LEAN * up, y - up)
    c.bezierCurveTo(x + side * 10, y - up * 0.6, x + side * 3, y - up * 0.35, x, y)
    c.stroke()
  }
  for (const [r, speed, opacity, repeat] of [[4.7, 0.16, 0.34, 8], [4.68, 0.06, 0.2, 6]]) {
    const map = new THREE.CanvasTexture(canvas)
    map.colorSpace = THREE.SRGBColorSpace
    map.wrapS = map.wrapT = THREE.RepeatWrapping
    map.repeat.set(repeat, 1)
    const wet = new THREE.MeshBasicMaterial({map, transparent: true, opacity, side: THREE.BackSide, depthWrite: false})
    k.add(new THREE.CylinderGeometry(r, r, 3, 48, 1, true), wet, 0, 2.1, MID, {outline: false, cast: false})
    k.tick((_, delta) => (map.offset.y = (map.offset.y + delta * speed) % 1))
  }
}

/** A raised stud of the tread plate: where it lies, and how far it is turned. */
type Tread = [x: number, z: number, turn: number]

/** All the studs as one flat shape, pointed at both ends, moved `down` metres towards the player. */
const studs = (list: Tread[], down: number): THREE.BufferGeometry => {
  const position: number[] = []
  const index: number[] = []
  for (const [x, z, turn] of list) {
    const start = position.length / 3
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)]
    for (const [a, b] of [[-0.052, 0], [-0.022, 0.014], [0.022, 0.014], [0.052, 0], [0.022, -0.014], [-0.022, -0.014]]) position.push(x + a * cos + b * sin, 0, z - a * sin + b * cos + down)
    for (let i = 1; i < 5; i++) index.push(start, start + i, start + i + 1)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(position.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
  geometry.setIndex(index)
  return geometry
}

/** The part of a flat shape that lies inside a circle round 0,0. */
const inCircle = (shape: [number, number][], r: number): [number, number][] => {
  const sides = 48
  for (let i = 0; i < sides; i++) {
    const [nx, nz] = [Math.cos((i / sides) * PI * 2), Math.sin((i / sides) * PI * 2)]
    const past = ([x, z]: [number, number]) => x * nx + z * nz - r
    shape = shape.flatMap((p, j): [number, number][] => {
      const q = shape[(j + 1) % shape.length]
      const [a, b] = [past(p), past(q)]
      const cut: [number, number] = [p[0] + ((q[0] - p[0]) * a) / (a - b), p[1] + ((q[1] - p[1]) * a) / (a - b)]
      return [...(a <= 0 ? [p] : []), ...(a > 0 !== b > 0 ? [cut] : [])]
    })
  }
  return shape
}

const buildRoom = (k: Kit) => {
  // The floor: straight rows of iron plates with dark seams, bolted at the corners. No seam is round,
  // or it would look like the side of something standing under the round table.
  k.cyl(5, 5, 0.2, '#0e161c', 0, -0.112, MID, {seg: 48, outline: false, cast: false})
  const [long, deep, gap, reach] = [1.5, 1.12, 0.026, 4.72]
  const lift: Tread[] = []
  for (let row = -5; row < 5; row++) {
    for (let col = -4; col < 4; col++) {
      const [x, z] = [(col + (row & 1) * 0.5 + 0.25) * long, (row + 0.3) * deep]
      const [x1, z1] = [x + long - gap, z + deep - gap]
      const outline = inCircle([[x, z], [x1, z], [x1, z1], [x, z1]], reach)
      if (outline.length < 3) continue
      const treaded = (row + col) & 1
      const plate = new THREE.ShapeGeometry(new THREE.Shape(outline.map(([px, pz]) => new THREE.Vector2(px, -pz))))
      k.add(plate, treaded ? '#3c5369' : '#31465a', 0, 0, MID, {rx: -PI / 2, outline: false, cast: false})
      const corners = [x + 0.1, x1 - 0.1].flatMap(px => [z + 0.1, z1 - 0.1].map((pz): [number, number] => [px, pz]))
      for (const [px, pz] of corners) if (Math.hypot(px, pz) < reach - 0.1) k.cyl(0.018, 0.024, 0.014, PALE_IRON, px, 0.007, MID + pz, {seg: 8, line: 0.4, cast: false})
      if (!treaded) continue
      // Every other plate is tread plate, so boots hold on a wet floor: raised studs that turn about.
      const [across, down] = [11, 8]
      for (let u = 0; u < across; u++) {
        for (let v = 0; v < down; v++) {
          const px = x + ((u + 0.5) / across) * (long - gap)
          const pz = z + ((v + 0.5) / down) * (deep - gap)
          if (Math.hypot(px, pz) > reach - 0.1 || corners.some(([cx, cz]) => Math.hypot(px - cx, pz - cz) < 0.07)) continue
          lift.push([px, pz, (u + v) & 1 ? 0.785 : -0.785])
        }
      }
    }
  }
  // Each stud is a light shape over a dark one that shows along its lower side.
  k.add(studs(lift, 0.009), '#16232f', 0, 0.002, MID, {outline: false, cast: false})
  k.add(studs(lift, 0), '#5a7590', 0, 0.004, MID, {outline: false, cast: false})

  // A low iron wall with a brass sill, then glass held in a lattice of slanting bars, as on the old
  // Scottish lights. One whole diamond frames the dealer's head.
  for (let i = 0; i < 24; i++) {
    const a = ((i + 0.5) / 24) * PI * 2
    const [x, z] = round(GLASS + 0.03, a)
    k.box(1.25, 0.56, 0.1, IRON, x, 0.292, z, {ry: a, cast: false})
    const [px, pz] = round(GLASS - 0.04, a)
    k.box(0.86, 0.3, 0.04, DARK_IRON, px, 0.3, pz, {ry: a, line: 0.6, cast: false})
    if (i % 3 === 1) for (let n = -2; n <= 2; n++) k.box(0.62, 0.022, 0.03, BRASS, ...raise(round(GLASS - 0.07, a), 0.3 + n * 0.05), {ry: a, line: 0.4, cast: false})
    for (const s of [-1, 1]) {
      for (const y of [0.12, 0.47]) rivet(k, 0.02, PALE_IRON, raise(round(GLASS - 0.025, a + s * 0.108), y), 0.5)
    }
  }
  k.add(new THREE.TorusGeometry(GLASS - 0.02, 0.05, 8, 72), BRASS, 0, 0.6, MID, {rx: PI / 2})
  const [foot, middle, head] = [0.62, 2.12, 3.62]
  const wide = PI / 6
  for (let i = 0; i < 12; i++) {
    const a = i * wide
    const node = (angle: number, y: number): Vec => raise(round(GLASS, angle), y)
    for (const s of [-0.5, 0.5]) {
      k.limb(node(a, foot), node(a + s * wide, middle), 0.034, DARK_IRON, {receive: false, cast: false})
      k.limb(node(a + s * wide, middle), node(a, head), 0.034, DARK_IRON, {receive: false, cast: false})
    }
    k.ball(0.075, BRASS, ...node(a + wide / 2, middle), {line: 0.8, cast: false})
    k.ball(0.075, BRASS, ...node(a, foot + 0.05), {line: 0.8, cast: false})
  }
  k.add(new THREE.TorusGeometry(GLASS, 0.1, 8, 72), IRON, 0, head, MID, {rx: PI / 2})
  k.add(new THREE.TorusGeometry(GLASS - 0.1, 0.03, 6, 72), BRASS, 0, head - 0.1, MID, {rx: PI / 2, line: 0.6, cast: false})

  // The roof, from inside: plates between ribs, a stiffening hoop, and the ventilator at the top.
  for (let i = 0; i < 12; i++) {
    for (const [low, high] of [[0, 0.47], [0.47, 1]]) {
      const across = (t: number) => GLASS + 0.05 - t * 4.15
      const plate = inwards(new THREE.CylinderGeometry(across(high), across(low), (high - low) * 1.75, 4, 1, true, (i + 0.5) * wide, wide))
      k.add(plate, (i + (low ? 1 : 0)) % 2 ? '#5d7c98' : '#4f6b85', 0, head + (low + high) * 0.875, MID, {outline: false, cast: false})
    }
  }
  for (let i = 0; i < 12; i++) {
    const a = (i + 0.5) * wide
    k.limb(raise(round(GLASS - 0.05, a), head + 0.02), raise(round(0.72, a), head + 1.68), 0.045, PALE_IRON, {cast: false})
    for (const t of [0.25, 0.5, 0.75]) rivet(k, 0.03, BRASS, raise(round(GLASS - 0.12 - t * 4, a), head - 0.02 + t * 1.66), 0.5)
  }
  k.add(new THREE.TorusGeometry(2.7, 0.035, 6, 48), PALE_IRON, 0, head + 0.82, MID, {rx: PI / 2, line: 0.8, cast: false})
  k.cyl(0.72, 0.78, 0.3, BRASS, 0, head + 1.72, MID, {seg: 24, cast: false})
}

/** A bolt head. There are hundreds, so they are made of few faces. */
const rivet = (k: Kit, r: number, c: Col, [x, y, z]: Vec, line: number) =>
  k.add(new THREE.SphereGeometry(r, 8, 5), c, x, y, z, {line, cast: false})

const raise = ([x, z]: [number, number], y: number): Vec => [x, y, z]

/** The great lens: rings of glass round a small bright flame, turning on its clockwork. */
const buildLens = (k: Kit) => {
  const [x, y, z] = LENS
  k.batch(() => {
    // The iron stand, with a window on to the gears.
    k.cyl(0.62, 0.68, 0.1, DARK_IRON, x, 0.065, z, {seg: 24})
    k.add(loft([[0.1, 0.52, 0.52], [0.2, 0.42, 0.42], [0.95, 0.38, 0.38], [1.08, 0.5, 0.5], [1.16, 0.54, 0.54]], {power: 2, seg: 24}), IRON, x, 0, z)
    for (const [h, r] of [[0.22, 0.435], [0.93, 0.395]]) k.add(new THREE.TorusGeometry(r, 0.025, 8, 32), BRASS, x, h, z, {rx: PI / 2, line: 0.7})
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * PI * 2
      k.cyl(0.026, 0.026, 0.03, IRON, x + Math.cos(a) * 0.6, 0.13, z + Math.sin(a) * 0.6, {seg: 6, line: 0.5, cast: false})
    }
  })
  const front = Math.atan2(0 - x, 1.3 - z)
  const box = new THREE.Group()
  box.position.set(x + Math.sin(front) * 0.38, 0.58, z + Math.cos(front) * 0.38)
  box.rotation.y = front
  k.root.add(box)
  k.batch(() => {
    k.rbox(0.5, 0.5, 0.1, DARK_IRON, 0, 0, 0, {parent: box})
    k.rbox(0.42, 0.42, 0.04, '#0b1217', 0, 0, 0.05, {parent: box, line: 0.5, cast: false})
  }, box)
  const wheel = (r: number, px: number, py: number, teeth: number, speed: number) => {
    const g = new THREE.Group()
    g.position.set(px, py, 0.085)
    box.add(g)
    k.batch(() => {
      const o = {parent: g, line: 0.35, cast: false}
      k.add(new THREE.TorusGeometry(r, r * 0.16, 6, 24), BRASS, 0, 0, 0, o)
      for (let i = 0; i < teeth; i++) {
        const a = (i / teeth) * PI * 2
        k.box(r * 0.28, r * 0.2, 0.025, BRASS, Math.cos(a) * r * 1.2, Math.sin(a) * r * 1.2, 0, {...o, rz: a, outline: false})
      }
      for (let i = 0; i < 3; i++) k.box(r * 1.9, r * 0.14, 0.02, BRASS, 0, 0, 0, {...o, rz: (i / 3) * PI, outline: false})
    }, g)
    k.tick((_, delta) => (g.rotation.z += delta * speed))
  }
  wheel(0.105, -0.06, -0.04, 14, 0.7)
  wheel(0.058, 0.115, 0.075, 8, -1.27)

  const turning = new THREE.Group()
  turning.position.set(x, y, z)
  turning.scale.setScalar(0.92)
  k.root.add(turning)
  k.batch(() => {
    const o = {parent: turning}
    const glass = k.mat('#d9d2a8', {emissive: '#ffc848', power: 0.42})
    const pale = k.mat('#e8e4c8', {emissive: '#ffd870', power: 0.62})
    k.cyl(0.4, 0.4, 1.3, k.glow('#ffc23c', 1.05), 0, 0, 0, {...o, seg: 20, outline: false, cast: false})
    // The barrel: prisms that step in towards the top and bottom, each with a line of its own.
    const rows = 13
    for (let i = 0; i < rows; i++) {
      const t = (i / (rows - 1)) * 2 - 1
      const r = 0.36 + 0.24 * Math.sqrt(1 - (t * 0.86) ** 2)
      const [low, high] = t < -0.1 ? [r - 0.05, r] : t > 0.1 ? [r, r - 0.05] : [r, r]
      k.cyl(high, low, 0.088, i % 2 ? glass : pale, 0, t * 0.66, 0, {...o, seg: 28, line: 0.75, cast: false})
    }
    for (let i = 0; i < 8; i++) {
      const a = ((i + 0.5) / 8) * PI * 2
      const bar = [-1, -0.5, 0, 0.5, 1].map((t): Vec => {
        const r = 0.39 + 0.24 * Math.sqrt(1 - (t * 0.86) ** 2)
        return [Math.cos(a) * r, t * 0.7, Math.sin(a) * r]
      })
      k.add(tube(bar, bar.map(() => 0.017), 8, 3), BRASS, 0, 0, 0, {...o, line: 0.6, cast: false})
    }
    // Two bull's-eyes, one for each beam.
    for (const s of [-1, 1]) {
      const eye = {...o, rz: PI / 2, cast: false}
      k.cyl(0.33, 0.33, 0.1, BRASS, s * 0.57, 0, 0, {...eye, seg: 32})
      for (const [r, out, c] of [[0.295, 0.6, glass], [0.225, 0.615, pale], [0.155, 0.63, glass]] as const) k.cyl(r, r, 0.07, c, s * out, 0, 0, {...eye, seg: 32, line: 0.6})
      k.cyl(0.085, 0.085, 0.08, k.glow('#ffe6a0', 2.4), s * 0.645, 0, 0, {...eye, seg: 24, outline: false})
    }
    for (const s of [-1, 1]) k.cyl(0.47, 0.47, 0.07, BRASS, 0, s * 0.74, 0, {...o, seg: 32, cast: false})
    k.add(loft([[0.77, 0.4, 0.4], [0.87, 0.26, 0.26], [0.94, 0.1, 0.1], [1.02, 0.07, 0.07]], {power: 2, seg: 28}), BRASS, 0, 0, 0, {...o, cast: false})
    k.cyl(0.56, 0.56, 0.06, DARK_IRON, 0, -0.85, 0, {...o, seg: 28, cast: false})
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * PI * 2
      k.box(0.05, 0.05, 0.06, BRASS, Math.cos(a) * 0.58, -0.85, Math.sin(a) * 0.58, {...o, ry: -a, line: 0.4, cast: false})
    }
  }, turning)

  // The beams: three cones one inside another, brightest and shortest in the middle, all gone a few
  // metres past the glass. The storm's own paint takes over from there. They are laid over the
  // night, not added to it: yellow added to blue is khaki. They tilt up enough to pass over the
  // player's head.
  const ray = (long: number, near: number, far: number, strength: number, c: Col) => {
    const geometry = new THREE.CylinderGeometry(near, far, long, 36, 16, true).rotateZ(PI / 2).translate(long / 2, 0, 0)
    const at = geometry.attributes.position
    const color = new Float32Array(at.count * 4)
    const lamp = new THREE.Color(c)
    for (let i = 0; i < at.count; i++) color.set([lamp.r, lamp.g, lamp.b, strength * Math.max(0, 1 - at.getX(i) / long) ** 1.7], i * 4)
    geometry.setAttribute('color', new THREE.BufferAttribute(color, 4))
    return geometry
  }
  const light = new THREE.MeshBasicMaterial({vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false})
  const rays = [ray(13, 0.25, 0.78, 0.08, '#ffd040'), ray(9.5, 0.17, 0.4, 0.22, '#ffcb30'), ray(6.5, 0.08, 0.15, 0.42, '#ffe27a')]
  for (const s of [-1, 1]) {
    const beam = new THREE.Group()
    beam.rotation.set(0, s < 0 ? PI : 0, 0.05)
    beam.position.x = s * 0.6
    turning.add(beam)
    for (const geometry of rays) k.add(geometry, light, 0, 0, 0, {parent: beam, outline: false, cast: false})
  }
  const lamp = k.point('#ffe2b0', 9, x - 0.5, y, z + 0.75, 11)
  turning.rotation.y = 2.5
  k.tick((_, delta) => {
    turning.rotation.y += delta * 0.32
    const a = turning.rotation.y
    weather.beam.value.set(Math.cos(a), -Math.sin(a))
    // The room brightens a little as a bull's-eye swings past it.
    lamp.intensity = 8 + 4 * Math.abs(Math.cos(a - 1.05)) ** 6
  })
}

/** What a keeper needs through a long night, set round both sides of the room. */
const buildGear = (k: Kit) => {
  const wood = '#5a4a3e'
  const place = (x: number, z: number, ry: number, make: (o: {parent: THREE.Object3D}) => void) => {
    const g = new THREE.Group()
    g.position.set(x, 0.012, z)
    g.rotation.y = ry
    k.root.add(g)
    make({parent: g})
  }

  // Left: the desk, with the log, a lamp, charts and the glass, which is falling.
  place(-3.15, -2.75, 0.95, o => {
    k.rbox(1.35, 0.06, 0.62, wood, 0, 0.77, 0, o)
    for (const s of [-1, 1]) {
      k.rbox(0.36, 0.68, 0.54, '#46392f', s * 0.46, 0.39, 0, o)
      for (const y of [0.2, 0.42, 0.62]) {
        k.rbox(0.28, 0.17, 0.02, wood, s * 0.46, y, 0.275, {...o, line: 0.5, cast: false})
        k.ball(0.018, BRASS, s * 0.46, y, 0.295, {...o, line: 0.4, cast: false})
      }
    }
    for (const s of [-1, 1]) k.rbox(0.23, 0.03, 0.3, FOAM, s * 0.115 - 0.05, 0.825, 0.05, {...o, rz: s * -0.07, line: 0.5})
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) k.box(0.15, 0.004, 0.012, '#33444f', s * 0.115 - 0.05, 0.845, -0.03 + i * 0.05, {...o, rz: s * -0.07, outline: false, cast: false})
    k.cyl(0.07, 0.085, 0.03, BRASS, -0.45, 0.815, -0.1, {...o, line: 0.6})
    k.cyl(0.055, 0.06, 0.09, BRASS, -0.45, 0.87, -0.1, {...o, line: 0.6})
    k.add(loft([[0.92, 0.035, 0.035], [0.98, 0.06, 0.06], [1.05, 0.04, 0.04], [1.13, 0.03, 0.03]], {power: 2, seg: 16}), k.glow('#ffc650', 1.45), -0.45, 0, -0.1, {...o, outline: false, cast: false})
    for (const [cx, h] of [[0.42, 0.05], [0.5, 0.05], [0.46, 0.115]]) k.cyl(0.035, 0.035, 0.5, '#cfd8d4', cx, 0.8 + h, 0, {...o, rx: PI / 2, ry: 0, line: 0.5, seg: 12})
    // The barometer on its board.
    k.rbox(0.34, 0.62, 0.05, '#46392f', 0.12, 1.12, -0.26, o)
    k.cyl(0.13, 0.13, 0.05, BRASS, 0.12, 1.2, -0.22, {...o, rx: PI / 2, line: 0.7, seg: 28})
    k.cyl(0.105, 0.105, 0.052, FOAM, 0.12, 1.2, -0.217, {...o, rx: PI / 2, outline: false, cast: false, seg: 28})
    k.box(0.012, 0.09, 0.008, '#8c2f28', 0.1, 1.17, -0.187, {...o, rz: -0.6, outline: false, cast: false})
    k.cyl(0.035, 0.035, 0.04, BRASS, 0.12, 0.96, -0.22, {...o, rx: PI / 2, line: 0.5})
    // A stool pushed back from it.
    k.cyl(0.19, 0.17, 0.05, wood, 0.1, 0.48, 0.62, o)
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * PI * 2
      k.limb([0.1 + Math.cos(a) * 0.1, 0.46, 0.62 + Math.sin(a) * 0.1], [0.1 + Math.cos(a) * 0.2, 0.03, 0.62 + Math.sin(a) * 0.2], 0.02, wood, {...o, line: 0.7})
    }
  })
  k.point('#ffc650', 1.6, -2.75, 1.25, -2.75, 4)

  // A brass telescope on its tripod, trained on the ship.
  place(-1.85, -4.35, 0.42, o => {
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * PI * 2 + 0.5
      k.limb([Math.cos(a) * 0.05, 1.18, Math.sin(a) * 0.05], [Math.cos(a) * 0.36, 0.02, Math.sin(a) * 0.36], 0.022, wood, o)
    }
    k.cyl(0.06, 0.07, 0.1, DARK_IRON, 0, 1.22, 0, o)
    const barrel = new THREE.Group()
    barrel.position.y = 1.34
    barrel.rotation.set(-1.45, 0, 0.5)
    o.parent.add(barrel)
    const b = {parent: barrel, line: 0.8}
    k.cyl(0.075, 0.075, 0.5, BRASS, 0, 0.2, 0, b)
    k.cyl(0.095, 0.085, 0.09, DARK_IRON, 0, 0.48, 0, b)
    k.cyl(0.055, 0.055, 0.34, FOAM, 0, -0.18, 0, b)
    k.cyl(0.042, 0.05, 0.18, BRASS, 0, -0.42, 0, b)
    k.cyl(0.055, 0.04, 0.05, DARK_IRON, 0, -0.52, 0, b)
  })

  // Oil for the lamp, a coil of rope, and a lifebuoy against the wall.
  const can = (x: number, z: number, s: number, c: Col) =>
    place(x, z, 0.7 + x, o => {
      k.add(loft([[0, 0.15 * s, 0.15 * s], [0.34 * s, 0.15 * s, 0.15 * s], [0.44 * s, 0.05 * s, 0.05 * s], [0.5 * s, 0.045 * s, 0.045 * s]], {power: 2, seg: 20, steps: 1}), c, 0, 0, 0, o)
      k.add(tube([[0.1 * s, 0.28 * s, 0], [0.26 * s, 0.4 * s, 0], [0.32 * s, 0.56 * s, 0]], [0.03 * s, 0.02 * s, 0.014 * s], 8), c, 0, 0, 0, {...o, line: 0.6})
      k.add(new THREE.TorusGeometry(0.1 * s, 0.014 * s, 6, 16, PI), DARK_IRON, -0.03 * s, 0.46 * s, 0, {...o, line: 0.5})
      k.cyl(0.153 * s, 0.153 * s, 0.05 * s, BRASS, 0, 0.17 * s, 0, {...o, line: 0.4, cast: false})
    })
  can(-3.95, -1.35, 1.15, '#8c2f28')
  can(-3.6, -1.05, 0.85, PALE_IRON)
  can(3.3, -3.1, 1, PALE_IRON)
  place(-2.75, -0.5, 0, o => {
    for (let i = 0; i < 5; i++) k.add(new THREE.TorusGeometry(0.3 - (i % 2) * 0.03, 0.042, 8, 30), i % 2 ? '#b5a98c' : '#c9bd9e', Math.sin(i) * 0.02, 0.045 + i * 0.066, Math.cos(i) * 0.02, {...o, rx: PI / 2, line: 0.6})
    k.add(tube([[0.26, 0.3, 0.1], [0.36, 0.12, 0.24], [0.44, 0.04, 0.42], [0.3, 0.04, 0.62]], [0.036, 0.036, 0.036, 0.036], 8), '#c9bd9e', 0, 0, 0, {...o, line: 0.6})
  })
  const buoy = (a: number) => {
    const [x, z] = round(GLASS - 0.27, a)
    place(x, z, a, o => {
      const ring = new THREE.Group()
      ring.position.y = 0.42
      ring.rotation.x = -0.28
      o.parent.add(ring)
      const b = {parent: ring}
      k.add(new THREE.TorusGeometry(0.31, 0.085, 12, 36), FOAM, 0, 0, 0, b)
      for (let i = 0; i < 4; i++) k.add(new THREE.TorusGeometry(0.31, 0.092, 12, 8, 0.42), '#b5372c', 0, 0, 0, {...b, rz: i * (PI / 2) + 0.57, line: 0.6, cast: false})
    })
  }
  buoy(1.63)
  buoy(-1.02)

  // Right: the hatch to the stairs, standing open with light coming up.
  place(2.75, -1.35, -0.5, o => {
    k.box(0.98, 0.012, 0.98, k.glow('#e59a2a', 0.8), 0, 0.012, 0, {...o, outline: false, cast: false})
    for (const s of [-1, 1]) {
      k.rbox(0.1, 0.09, 1.16, BRASS, s * 0.53, 0.045, 0, o)
      k.rbox(1.16, 0.09, 0.1, BRASS, 0, 0.045, s * 0.53, o)
      k.add(tube([[s * 0.3, 0.02, 0.36], [s * 0.3, 0.7, 0.3], [s * 0.3, 0.86, 0.1], [s * 0.3, 0.72, -0.08], [s * 0.3, 0.02, -0.12]], [0.022, 0.022, 0.022, 0.022, 0.022], 8), PALE_IRON, 0, 0, 0, o)
    }
    // Treads going down out of the light, darker the deeper they are.
    for (const [z, c] of [[0.3, '#2b2a26'], [0.06, '#4a3a1e'], [-0.18, '#7a5620']] as const) k.box(0.7, 0.012, 0.13, k.glow(c, 1), 0, 0.024, z, {...o, outline: false, cast: false})
    const lid = new THREE.Group()
    lid.position.set(0, 0.08, -0.56)
    lid.rotation.x = -0.95
    o.parent.add(lid)
    const d = {parent: lid}
    k.rbox(1.02, 1, 0.06, IRON, 0, 0.5, 0, d)
    for (const y of [0.22, 0.78]) k.rbox(0.92, 0.07, 0.03, PALE_IRON, 0, y, 0.045, {...d, line: 0.6, cast: false})
    for (const px of [-0.42, -0.14, 0.14, 0.42]) for (const y of [0.22, 0.78]) k.ball(0.018, BRASS, px, y, 0.064, {...d, line: 0.4, cast: false})
    k.add(new THREE.TorusGeometry(0.075, 0.014, 6, 20), BRASS, 0, 0.5, 0.05, {...d, line: 0.5, cast: false})
  })
  k.point('#ffb444', 1.7, 2.75, 0.5, -1.35, 3)

  // The fog signal: a brass horn on its air tank, aimed out to sea.
  place(4.0, -2.35, 1.9, o => {
    k.cyl(0.24, 0.24, 0.72, '#8c2f28', 0, 0.42, 0, o)
    for (const y of [0.12, 0.72]) k.cyl(0.255, 0.255, 0.05, BRASS, 0, y, 0, {...o, line: 0.6, cast: false})
    k.cyl(0.2, 0.24, 0.07, '#8c2f28', 0, 0.8, 0, o)
    k.add(tube([[0, 0.82, 0], [0, 1.02, 0], [0, 1.12, 0.12], [0, 1.16, 0.3]], [0.045, 0.045, 0.05, 0.055], 12), BRASS, 0, 0, 0, o)
    k.add(loft([[0, 0.06, 0.06], [0.26, 0.09, 0.09], [0.4, 0.17, 0.17], [0.46, 0.25, 0.25], [0.48, 0.25, 0.25]], {power: 2, seg: 28}), BRASS, 0, 1.16, 0.26, {...o, rx: PI / 2 - 0.1})
    k.cyl(0.21, 0.21, 0.02, '#0b1217', 0, 1.205, 0.745, {...o, rx: PI / 2 - 0.1, outline: false, cast: false})
    k.cyl(0.075, 0.075, 0.04, FOAM, 0, 0.5, 0.24, {...o, rx: PI / 2, line: 0.6, cast: false})
  })

  // A locker of signal flags and spare glass chimneys, by the player's right hand.
  place(4.02, -0.35, -1.45, o => {
    k.rbox(1.1, 0.5, 0.5, '#46392f', 0, 0.27, 0, o)
    k.rbox(1.18, 0.06, 0.56, wood, 0, 0.55, 0, o)
    for (const px of [-0.28, 0.28]) k.rbox(0.44, 0.34, 0.02, wood, px, 0.27, 0.255, {...o, line: 0.5, cast: false})
    for (const [px, c] of [[-0.38, OILSKIN], [-0.24, '#3f6d86'], [-0.1, '#b5372c']] as const) k.cyl(0.055, 0.055, 0.34, c, px, 0.64, 0, {...o, rx: PI / 2, line: 0.6, seg: 14})
    for (const px of [0.18, 0.36]) k.add(loft([[0.58, 0.05, 0.05], [0.68, 0.085, 0.085], [0.8, 0.05, 0.05], [0.96, 0.042, 0.042]], {power: 2, seg: 16}), '#bcd0d2', px, 0, 0, {...o, line: 0.6})
  })
}

/** The storm lantern over the table. It is the light the game is played by, and it never hangs still. */
const buildHangingLamp = (k: Kit) => {
  const [x, y, z] = k.def.key.pos
  const hook = 4.6
  const swing = new THREE.Group()
  swing.position.set(x, hook, z)
  k.root.add(swing)
  const at = y - hook
  // The light sits inside the lantern, so close that it would wash out any tone. Paint the iron flat.
  const iron = k.glow('#1a2833', 1)
  k.batch(() => {
    const o = {parent: swing, cast: false, outline: true}
    for (let i = 0; i < 17; i++) k.add(new THREE.TorusGeometry(0.03, 0.009, 6, 12), PALE_IRON, 0, at + 0.36 + i * 0.085, 0, {...o, ry: i % 2 ? PI / 2 : 0, line: 0.5}).scale.y = 1.7
    k.add(new THREE.TorusGeometry(0.1, 0.012, 6, 20, PI), BRASS, 0, at + 0.22, 0, {...o, line: 0.6})
    k.add(loft([[0.12, 0.17, 0.17], [0.15, 0.17, 0.17], [0.22, 0.08, 0.08], [0.27, 0.05, 0.05]], {power: 2, seg: 24, steps: 2}), iron, 0, at, 0, o)
    k.cyl(0.085, 0.085, 0.22, k.glow('#ffd478', 1.7), 0, at, 0, {...o, outline: false})
    k.cyl(0.12, 0.14, 0.07, iron, 0, at - 0.15, 0, o)
    for (let i = 0; i < 4; i++) k.cyl(0.009, 0.009, 0.26, iron, Math.cos(i * PI / 2 + 0.6) * 0.115, at, Math.sin(i * PI / 2 + 0.6) * 0.115, {...o, line: 0.5, seg: 6})
  }, swing)
  const bulb = new THREE.Vector3()
  k.tick(time => {
    // The tower shudders in the gusts, and the shadows on the table with it.
    swing.rotation.z = Math.sin(time * 1.25) * 0.05 + Math.sin(time * 0.41) * 0.03
    swing.rotation.x = Math.sin(time * 1.05 + 1) * 0.035
    k.keyLight.position.copy(bulb.set(0, at, 0).applyEuler(swing.rotation).add(swing.position))
  })
}

// --- The keeper and his table ----------------------------------------------------

const dressDealer = (k: Kit) => {
  const {body, head} = k.dealer!
  // The light of his face sits right against the bars and turns them pale. Hold it a little way off.
  head.traverse(part => {
    if ((part as THREE.PointLight).isPointLight) part.position.set(0, -0.12, 0.42)
  })
  k.batch(() => {
    const o = {parent: head, line: 0.8}
    // A sou'wester of oiled cloth: the brim turned up in front and hanging long over the neck.
    const hat = {...o, rx: -0.1}
    const brim = loft([[0.112, 0.17, 0.178], [0.106, 0.225, 0.238], [0.11, 0.268, 0.285], [0.118, 0.274, 0.292], [0.126, 0.266, 0.283], [0.13, 0.225, 0.238], [0.15, 0.17, 0.178]], {power: 2, seg: 48, steps: 3})
    const at = brim.attributes.position
    for (let i = 0; i < at.count; i++) {
      const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)]
      const r = Math.hypot(x, z) || 1
      const out = Math.min(1, Math.max(0, (r - 0.17) / 0.11))
      const [ahead, behind] = [THREE.MathUtils.smoothstep(z / r, 0.1, 1), THREE.MathUtils.smoothstep(-z / r, -0.25, 1)]
      const pull = 1 - 0.14 * out * ahead
      at.setXYZ(i, x * pull * (1 - 0.1 * out * behind), y + out ** 1.6 * (0.075 * ahead - 0.03 - 0.15 * behind), z * pull * (1 + 0.12 * out * behind))
    }
    brim.computeVertexNormals()
    k.add(brim, OILSKIN, 0, 0, 0, hat)
    const crown: Ring[] = [[0.143, 0.172, 0.18], [0.18, 0.168, 0.176], [0.235, 0.147, 0.155], [0.285, 0.1, 0.106], [0.312, 0.034, 0.036]]
    k.add(loft(crown, {power: 2, seg: 36}), OILSKIN, 0, 0, 0, hat)
    // The seams where its six pieces are sewn together.
    for (let i = 0; i < 6; i++) {
      const a = PI / 2 + (i / 6) * PI * 2
      k.add(tube(crown.slice(0, 4).concat([[0.313, 0.02, 0.02]]).map(([y, w, deep]): Vec => [Math.cos(a) * w, y, Math.sin(a) * deep]), [0.006, 0.006, 0.006, 0.006, 0.005], 6, 4), '#d6970f', 0, 0, 0, {...hat, line: 0.3, cast: false})
    }
    // Brighter glass than a lantern head has by itself: he is lit from within, and it shows.
    k.cyl(0.1133, 0.1133, 0.24, k.glow('#ffcd62', 1.12), 0, 0, 0, {...o, seg: 6, ry: PI / 6, outline: false, cast: false})
    // The white beard of forty winters, hung from the lantern's foot.
    const hair = {...o, line: 0.5, cast: false}
    for (const [i, t] of [-1, -0.68, 0.68, 1, -0.36, 0.36, 0].entries()) {
      const long = 0.17 - t * t * 0.09
      const z = Math.sqrt(1 - (t * 0.8) ** 2) * 0.135
      k.add(tube([[t * 0.115, -0.128, z], [t * 0.12, -0.15 - long * 0.45, z + 0.02], [t * 0.07, -0.15 - long, z * 0.8 + 0.035]], [0.03, 0.036, 0.006], 10), i % 2 ? '#cfd9d8' : FOAM, 0, 0, 0, hair)
    }
    for (const s of [-1, 1]) k.add(tube([[s * 0.004, -0.098, 0.135], [s * 0.045, -0.1, 0.137], [s * 0.098, -0.076, 0.118]], [0.019, 0.022, 0.005], 10), FOAM, 0, 0, 0, hair)
  }, head)
  k.batch(() => {
    const o = {parent: body, line: 0.4, cast: false}
    // The oilskin's shoulder cape. It hangs clear over the shoulder straps and both sleeves, lower at
    // the sides than in front, with a hem along its edge and one dark line under that.
    const rings: Ring[] = [[1.192, 0.428, 0.19], [1.27, 0.408, 0.182], [1.33, 0.355, 0.17], [1.39, 0.25, 0.15], [1.44, 0.155, 0.132], [1.48, 0.12, 0.118]]
    const cape = (list: Ring[]) => {
      const geometry = loft(list, {power: 2.5, seg: 40})
      const {position} = geometry.attributes
      for (let i = 0; i < position.count; i++) {
        const y = position.getY(i)
        position.setY(i, y - 0.03 * Math.min(1, Math.abs(position.getX(i)) / 0.37) ** 2 * Math.min(1, Math.max(0, (1.42 - y) / 0.16)))
      }
      geometry.computeVertexNormals()
      return geometry
    }
    k.add(cape(rings), '#d9980f', 0, 0, 0, {parent: body, line: 0.8})
    k.add(cape([[1.188, 0.434, 0.195], [1.205, 0.43, 0.194]]), '#b0740c', 0, 0, 0, o)
    k.add(cape([[1.177, 0.433, 0.194], [1.1885, 0.4335, 0.1945]]), k.glow('#04080b', 1), 0, 0, 0, {...o, outline: false})
    // A whistle on a cord round his neck.
    const front = frontOf(rings, 2.5)
    const on = (x: number, y: number): Vec => [x, y, front(x, y) + 0.008]
    for (const side of [-1, 1]) k.add(tube([on(side * 0.07, 1.36), on(side * 0.042, 1.3), on(side * 0.008, 1.255)], [0.004, 0.004, 0.004], 6), FOAM, 0, 0, 0, {...o, line: 0.3})
    k.cyl(0.012, 0.012, 0.05, BRASS, 0, 1.228, front(0, 1.24) + 0.018, {...o, seg: 12})
    k.ball(0.017, BRASS, 0, 1.2, front(0, 1.215) + 0.018, o)
  }, body)
  dressSleeves(k)
}

/** The shaded underside of each sleeve, and the folds at the elbow. */
const dressSleeves = (k: Kit) => {
  const {arms} = k.dealer!
  const {path, radii} = sleeveOf(k.def.dealer)
  const spans = path.length - 1
  k.batch(() => {
    const o = {parent: arms, outline: false, cast: false}
    for (const side of [-1, 1]) {
      const curve = new THREE.CatmullRomCurve3(path.map(([x, y, z]) => new THREE.Vector3(x * side, y, z)), false, 'centripetal')
      /** A point on the sleeve: how far along, how far round from its underside, how far off the cloth. */
      const on = (t: number, turn: number, lift: number): Vec => {
        const from = Math.min(spans - 1, Math.floor(t * spans))
        const mix = t * spans - from
        const r = radii[from] + (radii[from + 1] - radii[from]) * mix * mix * (3 - 2 * mix) + lift
        const along = curve.getTangent(t)
        const under = new THREE.Vector3(0, -1, 0).addScaledVector(along, along.y).normalize()
        const across = new THREE.Vector3().crossVectors(along, under)
        return curve.getPoint(t).addScaledVector(under, Math.cos(turn) * r).addScaledVector(across, Math.sin(turn) * r).toArray()
      }
      const [rows, cols] = [40, 16]
      const position: number[] = []
      const index: number[] = []
      for (let i = 0; i <= rows; i++) {
        // It reaches further round on the side the player sees, and narrows to nothing at the cuff.
        const narrow = Math.min(1, ((rows - i) / rows) * 4) ** 0.6
        const [from, to] = side > 0 ? [-2.1, 1.3] : [-1.3, 2.1]
        for (let j = 0; j <= cols; j++) position.push(...on(0.2 + (i / rows) * 0.76, narrow * (from + ((to - from) * j) / cols), 0.0028))
      }
      for (let i = 0; i < rows; i++) {
        for (let j = 0; j < cols; j++) {
          const a = i * (cols + 1) + j
          index.push(a, a + 1, a + cols + 1, a + 1, a + cols + 2, a + cols + 1)
        }
      }
      const shade = new THREE.BufferGeometry()
      shade.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
      shade.setIndex(index)
      shade.computeVertexNormals()
      k.add(shade, '#c4820f', 0, 0, 0, o)
      // The folds start at the inside of the elbow and die out across the front of the arm.
      for (const [t, end, bend] of [[0.5, 2.05, 0.035], [0.565, 2.45, 0.012], [0.635, 2.1, -0.02]]) {
        const fold = [0, 0.33, 0.67, 1].map(u => on(t + bend * u * u, -side * (1 + (end - 1) * u), 0.0045))
        k.add(tube(fold, [0.002, 0.0042, 0.003, 0.0008], 6, 4), k.glow('#04080b', 1), 0, 0, 0, o)
      }
    }
  }, arms)
}

const dressTable = (k: Kit) => {
  const mid = -0.405
  k.batch(() => {
    const o = {parent: k.table!, line: 0.45, cast: false}
    // Brass straps bolted over the joints of the iron rail.
    for (let i = 0; i < 10; i++) {
      const a = ((i + 0.5) / 10) * PI * 2
      const [ex, ez] = [Math.cos(a), Math.sin(a)]
      const turn = -Math.atan2(ez / 0.955, ex / 1.16)
      const strap = new THREE.Group()
      strap.position.set(ex * 1.16 - Math.cos(turn) * 0.065, 0.786, mid + ez * 0.955 + Math.sin(turn) * 0.065)
      strap.rotation.y = turn
      k.table!.add(strap)
      const s = {...o, parent: strap}
      k.add(new THREE.CylinderGeometry(1, 1, 0.05, 20).rotateX(PI / 2), BRASS, 0, 0, 0, s).scale.set(0.071, 0.05, 1)
      for (const n of [-0.032, 0.032]) k.ball(0.009, '#ecc56a', n, 0.047, 0, {...s, line: 0.3})
    }
    // The iron plinth the column is bolted down to, which shows where the table really stands.
    k.cyl(0.6, 0.63, 0.045, '#4a6072', 0, 0.0365, mid, {...o, seg: 40, line: 1})
    for (let i = 0; i < 12; i++) k.cyl(0.02, 0.02, 0.022, PALE_IRON, Math.cos((i / 12) * PI * 2) * 0.52, 0.07, mid + Math.sin((i / 12) * PI * 2) * 0.52, {...o, seg: 6})
    // Gussets and foundation bolts on the column.
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * PI * 2
      k.cyl(0.024, 0.024, 0.03, BRASS, Math.cos(a + 0.2) * 0.35, 0.09, mid + Math.sin(a + 0.2) * 0.35, {...o, seg: 6})
      if (i % 2) k.rbox(0.13, 0.17, 0.025, IRON, Math.cos(a) * 0.18, 0.19, mid + Math.sin(a) * 0.18, {...o, ry: -a})
    }
    // An enamel mug and a pocket spyglass at the player's right.
    k.foot(0.042, 0.72, 0.8, -0.13, {parent: k.table!, line: 0.45})
    k.cyl(0.046, 0.042, 0.098, FOAM, 0.72, 0.851, -0.13, {...o, cast: true})
    k.cyl(0.048, 0.048, 0.01, '#2f5468', 0.72, 0.9, -0.13, {...o, line: 0.3})
    k.cyl(0.04, 0.04, 0.003, '#3a2416', 0.72, 0.906, -0.13, {...o, outline: false})
    k.add(new THREE.TorusGeometry(0.03, 0.008, 8, 18), FOAM, 0.772, 0.852, -0.12, {...o, ry: 0.2})
    const glass = new THREE.Group()
    glass.position.set(0.69, 0.834, 0.08)
    glass.rotation.set(0, 0.5, PI / 2)
    k.table!.add(glass)
    const g = {...o, parent: glass, cast: true}
    k.cyl(0.031, 0.031, 0.12, '#7a2f26', 0, -0.05, 0, g)
    k.cyl(0.025, 0.025, 0.09, BRASS, 0, 0.05, 0, g)
    k.cyl(0.02, 0.02, 0.07, BRASS, 0, 0.12, 0, g)
    for (const [y, r] of [[-0.11, 0.034], [0.01, 0.033], [0.094, 0.027], [0.157, 0.025]]) k.cyl(r, r, 0.014, '#ecc56a', 0, y, 0, g)
  }, k.table!)
  k.particles(9, '#dfe8e8', 0.09, [0.72, 1.0, -0.13], [0.03, 0.17, 0.03], [0, 0.07, 0], {sway: 0.02, opacity: 0.22, sprite: 'puff'})
}

/** The felt is a sea chart: depth lines, soundings, and a compass rose under the betting circle. */
const chart = (c: CanvasRenderingContext2D) => {
  c.strokeStyle = '#2f5163'
  c.fillStyle = '#4b7185'
  c.lineWidth = 2.5
  for (let x = -1200; x <= 1200; x += 240) (c.beginPath(), c.moveTo(x, -1400), c.lineTo(x, 500), c.stroke())
  for (let y = -1320; y <= 480; y += 240) (c.beginPath(), c.moveTo(-1200, y), c.lineTo(1200, y), c.stroke())
  // Two shoals, drawn as rings that follow each other's shape.
  for (const [cx, cy, seed] of [[-760, 330, 1], [800, 260, 4]]) {
    for (let n = 1; n <= 4; n++) {
      c.lineWidth = 4
      c.beginPath()
      for (let i = 0; i <= 60; i++) {
        const a = (i / 60) * PI * 2
        const r = n * 62 * (1 + 0.2 * Math.sin(a * 3 + seed) + 0.1 * Math.sin(a * 5 + seed * 2))
        c.lineTo(cx + Math.cos(a) * r * 1.5, cy + Math.sin(a) * r)
      }
      c.stroke()
    }
  }
  c.font = 'italic 600 30px Georgia, serif'
  for (const [text, x, y] of [['17', -520, 330], ['9', -360, 270], ['23', 420, 330], ['11', 560, 120], ['31', -470, -250], ['28', 470, -170]] as const) c.fillText(text, x, y)
  // The rose.
  c.translate(0, -150)
  c.strokeStyle = '#38606f'
  for (const [r, w] of [[232, 5], [214, 2.5], [150, 2.5]]) {
    c.lineWidth = w
    c.beginPath()
    c.arc(0, 0, r, 0, PI * 2)
    c.stroke()
  }
  c.lineWidth = 3
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * PI * 2
    c.beginPath()
    c.moveTo(Math.cos(a) * 214, Math.sin(a) * 214)
    c.lineTo(Math.cos(a) * (i % 9 ? 224 : 200), Math.sin(a) * (i % 9 ? 224 : 200))
    c.stroke()
  }
  for (const [turn, long, light, dark] of [[PI / 4, 150, '#3d6478', '#29495a'], [0, 300, '#c9a04a', '#7d6431']] as const) {
    for (let i = 0; i < 4; i++) {
      c.save()
      c.rotate(turn + (i * PI) / 2)
      for (const s of [-1, 1]) {
        c.fillStyle = s < 0 ? light : dark
        c.beginPath()
        c.moveTo(0, 0)
        c.lineTo(s * 40, -40)
        // The arms towards the words are short, to keep the print clear, and so is the one towards the
        // player, or it would come out between the cards.
        c.lineTo(0, turn || !i ? -long : i === 2 ? -100 : -118)
        c.fill()
      }
      c.restore()
    }
  }
}

/** The card backs show the lighthouse itself, with its two beams. */
const lighthouse = (c: CanvasRenderingContext2D) => {
  c.save()
  c.fillStyle = '#e8bb48'
  for (const s of [-1, 1]) {
    c.beginPath()
    for (const [x, y] of [[s * 14, -108], [s * 158, -168], [s * 158, -66]]) c.lineTo(x, y)
    c.fill()
  }
  c.restore()
  const tower = (y0: number, y1: number) => {
    const half = (y: number) => 26 + ((y + 78) / 208) * 26
    c.beginPath()
    for (const [x, y] of [[-half(y0), y0], [half(y0), y0], [half(y1), y1], [-half(y1), y1]]) c.lineTo(x, y)
    c.fill()
  }
  for (const y of [-78, 6, 90]) tower(y, y + 42)
  c.fillRect(-38, -92, 76, 10)
  c.fillRect(-20, -132, 40, 36)
  c.beginPath()
  for (const [x, y] of [[-30, -134], [0, -166], [30, -134]]) c.lineTo(x, y)
  c.fill()
  c.lineWidth = 9
  for (const y of [152, 180]) {
    c.beginPath()
    for (let i = 0; i <= 24; i++) c.lineTo(-140 + (i / 24) * 280, y - Math.abs(Math.sin((i / 24) * PI * 4)) * 20)
    c.stroke()
  }
}

export const stormLighthouse: SceneDef = {
  ...base,
  name: 'Storm Lighthouse',
  mood: 'The lamp room in a gale. Black sea, a sweeping beam, lightning.',
  sky: ['#05080c', '#3a5260', '#101a22'],
  fog: ['#2a3f4c', 0.008],
  hemi: ['#8fb0c8', '#33434e', 0.85],
  // The storm lantern over the table. Its shadows are the ones that count.
  key: {color: '#fff0d6', power: 8.8, pos: [-1.2, 2.72, -0.95], spot: true},
  bloom: [0.32, 0.4, 1],
  steps: 4,
  floor: 0.17,
  // Heavy ink, for the look of a storm print.
  outline: ['#04080b', 0.015],
  table: {
    shape: 'round',
    felt: '#17303e',
    rim: '#566c79',
    leg: '#4d616d',
    line: '#dfe3d2',
    trim: '#a87f34',
    chips: ['#b5372c', '#e3ab26', '#3f6d86', '#c9d4d4', '#1d272e'],
    chipMark: '#f1eee2',
    shoe: '#2b3b46',
    tray: '#2b3b46',
    paint: chart,
  },
  dealer: {
    head: 'lantern',
    hat: 'none',
    outfit: 'coat',
    expression: 'warm',
    skin: '#3a3a3a',
    cloth: OILSKIN,
    accent: '#22313d',
    hair: '#111',
    eye: '#ffc85c',
    gloves: '#dfe5e2',
    shirt: '#dfe5e2',
    metal: '#e0b04a',
    shell: '#16202a',
  },
  cardBack: '#17303e',
  cardArt: lighthouse,
  build: k => {
    buildStorm(k)
    k.batch(() => {
      buildRoom(k)
      buildGear(k)
    })
    runs(k)
    buildLens(k)
    buildHangingLamp(k)
    dressDealer(k)
    dressTable(k)
  },
}
