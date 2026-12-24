import * as THREE from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import type {Col, Kit, Opt, SceneDef, Vec} from '../kit.ts'
import {chestOf} from '../dealer.ts'
import {drape, loft, ribbon, tube} from '../shapes.ts'
import {PI, base} from './props.ts'

// Copper and verdigris: warm metal and wood under one bulb, against walls of old teal paint.
// Few colours, used again and again, because the batch costs one draw for each.
const C = {
  teal: '#3f929a', deep: '#24525a', copper: '#c9743f', brass: '#d9a441', iron: '#3a3f44', steel: '#93a09f',
  cream: '#eadcb8', red: '#b8432c', wood: '#a06a3a', dark: '#5a3a24', leather: '#7d4a2a',
}
const MINT = '#8ff5dd'
const AMBER = '#ffb04a'

// The room, in metres. Small enough that the clutter is always close.
const [SIDE, BACK, FRONT, HIGH] = [3.2, -3.6, 2.4, 2.9]
const LAMP: Vec = [0.78, 1.87, -0.78]

/** A place to build something: pieces added with its `o` stand in its own coordinates, front towards +z. */
const spot = (parent: THREE.Object3D, x: number, y: number, z: number, ry = 0, s = 1) => {
  const g = new THREE.Group()
  g.position.set(x, y, z)
  g.rotation.y = ry
  g.scale.setScalar(s)
  parent.add(g)
  const o: Opt = {parent: g, line: 0.6}
  return {g, o, fine: {...o, line: 0.4, cast: false} as Opt, flat: {...o, outline: false, cast: false} as Opt}
}

// The toolkit's own rounded box and ball are fine enough for a close-up. There are hundreds of each here,
// mostly small or far away, so these are cut from far fewer triangles.
const block = (k: Kit, w: number, h: number, d: number, c: Col | THREE.Material, x: number, y: number, z: number, o?: Opt) =>
  k.add(new RoundedBoxGeometry(w, h, d, 1, Math.min(w, h, d) * 0.2), c, x, y, z, o)
const bead = (k: Kit, r: number, c: Col | THREE.Material, x: number, y: number, z: number, o?: Opt) =>
  k.add(new THREE.SphereGeometry(r, r > 0.02 ? 14 : 8, r > 0.02 ? 10 : 6), c, x, y, z, o)

type Place = [k: Kit, parent: THREE.Object3D, x: number, y: number, z: number, ry?: number, s?: number]

// --- Mended things -----------------------------------------------------------

/** A riveted plate over a hole: the mark of this workshop. */
const patch = (k: Kit, o: Opt, x: number, y: number, z: number, w: number, h: number, c: Col = C.copper, rz = 0.12) => {
  const plate = k.box(w, h, 0.008, c, x, y, z, {...o, rz, line: 0.35, cast: false})
  for (const i of [-1, 1]) for (const j of [-1, 1]) bead(k, 0.006, C.brass, i * (w / 2 - 0.012), j * (h / 2 - 0.012), 0.005, {parent: plate, outline: false, cast: false})
}

/** The paper label tied to every finished repair. */
const tag = (k: Kit, o: Opt, x: number, y: number, z: number) => {
  k.box(0.004, 0.07, 0.004, C.red, x, y + 0.055, z, {...o, outline: false, cast: false})
  k.box(0.05, 0.075, 0.004, C.cream, x, y - 0.012, z, {...o, rz: 0.15, line: 0.35, cast: false})
}

const radio = (c: Col, ...[k, parent, x, y, z, ry, s]: Place) => {
  const {o, fine, flat} = spot(parent, x, y, z, ry, s)
  block(k, 0.4, 0.25, 0.16, c, 0, 0.14, 0, o)
  k.cyl(0.085, 0.085, 0.012, C.cream, -0.09, 0.14, 0.081, {...fine, rx: PI / 2, seg: 24})
  for (let i = 0; i < 5; i++) k.box(0.15 - Math.abs(i - 2) * 0.03, 0.008, 0.006, C.dark, -0.09, 0.09 + i * 0.025, 0.09, flat)
  k.box(0.13, 0.045, 0.008, k.glow(AMBER, 1.15), 0.1, 0.19, 0.082, flat)
  k.box(0.004, 0.04, 0.01, C.red, 0.12, 0.19, 0.084, flat)
  for (const i of [0, 1]) k.cyl(0.02, 0.022, 0.025, C.brass, 0.065 + i * 0.07, 0.09, 0.09, {...fine, rx: PI / 2, seg: 14})
  for (const i of [-1, 1]) k.box(0.05, 0.02, 0.12, C.dark, i * 0.14, 0.008, 0, flat)
  k.limb([0.15, 0.26, -0.04], [0.29, 0.58, -0.06], 0.005, C.steel, fine)
  tag(k, o, -0.17, 0.02, 0.095)
}

const television = (...[k, parent, x, y, z, ry, s]: Place) => {
  const {o, fine, flat} = spot(parent, x, y, z, ry, s)
  block(k, 0.56, 0.44, 0.34, C.wood, 0, 0.28, 0, o)
  block(k, 0.39, 0.34, 0.03, C.cream, -0.06, 0.29, 0.165, fine)
  block(k, 0.33, 0.27, 0.03, k.glow('#1f6f69', 1), -0.06, 0.29, 0.172, flat)
  // The picture is one bright trace, like a heartbeat.
  const trace = [0, 0, 0.3, -0.2, 1, -0.9, 0.35, 0, 0].map((v, i): Vec => [-0.2 + i * 0.035, 0.29 + v * 0.085, 0.19])
  k.add(tube(trace, trace.map(() => 0.0055), 6, 3), k.glow(MINT, 1.7), 0, 0, 0, flat)
  for (const i of [0, 1, 2]) k.cyl(0.022, 0.024, 0.03, i ? C.brass : C.red, 0.21, 0.4 - i * 0.075, 0.175, {...fine, rx: PI / 2, seg: 14})
  for (let i = 0; i < 3; i++) k.box(0.07, 0.007, 0.01, C.dark, 0.21, 0.19 - i * 0.02, 0.17, flat)
  for (const i of [-1, 1]) {
    k.cyl(0.016, 0.01, 0.07, C.dark, i * 0.2, 0.035, 0.08, {...fine, seg: 8})
    k.limb([0, 0.5, -0.04], [i * 0.2, 0.8, -0.06], 0.005, C.steel, fine)
  }
  bead(k, 0.035, C.iron, 0, 0.5, -0.04, fine)
  patch(k, o, -0.21, 0.49, 0.172, 0.09, 0.05)
}

const alarmClock = (c: Col, ...[k, parent, x, y, z, ry, s]: Place) => {
  const {o, fine, flat} = spot(parent, x, y, z, ry, s)
  k.cyl(0.12, 0.12, 0.09, c, 0, 0.15, 0, {...o, rx: PI / 2, seg: 28})
  k.cyl(0.1, 0.1, 0.01, C.cream, 0, 0.15, 0.046, {...fine, rx: PI / 2, seg: 28})
  for (let i = 0; i < 12; i++) k.box(0.007, i % 3 ? 0.012 : 0.022, 0.004, C.iron, Math.sin((i * PI) / 6) * 0.084, 0.15 + Math.cos((i * PI) / 6) * 0.084, 0.053, {...flat, rz: (-i * PI) / 6})
  k.box(0.01, 0.055, 0.005, C.iron, -0.018, 0.168, 0.054, {...flat, rz: 0.8})
  k.box(0.007, 0.075, 0.005, C.red, 0.02, 0.18, 0.055, {...flat, rz: -0.6})
  for (const i of [-1, 1]) {
    k.add(new THREE.SphereGeometry(0.045, 14, 8, 0, PI * 2, 0, PI / 2), C.brass, i * 0.065, 0.268, 0, {...fine, rz: i * -0.5})
    k.limb([i * 0.07, 0.05, 0], [i * 0.095, 0.01, 0.01], 0.01, C.iron, fine)
  }
  k.limb([0, 0.27, 0], [0, 0.315, 0], 0.007, C.iron, fine)
}

const kettle = (c: Col, ...[k, parent, x, y, z, ry, s]: Place) => {
  const {o, fine} = spot(parent, x, y, z, ry, s)
  k.add(loft([[0.005, 0.12, 0.12], [0.03, 0.135, 0.135], [0.1, 0.125, 0.125], [0.17, 0.075, 0.075], [0.19, 0.06, 0.06]], {power: 2, seg: 24}), c, 0, 0, 0, o)
  k.cyl(0.055, 0.06, 0.014, C.iron, 0, 0.195, 0, {...fine, seg: 18})
  bead(k, 0.018, C.brass, 0, 0.22, 0, fine)
  k.add(tube([[0.11, 0.07, 0], [0.17, 0.1, 0], [0.2, 0.17, 0]], [0.027, 0.02, 0.014], 10), c, 0, 0, 0, o)
  k.add(new THREE.TorusGeometry(0.095, 0.009, 8, 20, PI), C.iron, 0, 0.18, 0, o)
  patch(k, o, -0.02, 0.085, 0.13, 0.08, 0.06, c === C.copper ? C.steel : C.copper)
}

const toaster = (...[k, parent, x, y, z, ry, s]: Place) => {
  const {o, fine, flat} = spot(parent, x, y, z, ry, s)
  block(k, 0.3, 0.2, 0.17, C.steel, 0, 0.12, 0, o)
  k.box(0.31, 0.03, 0.18, C.iron, 0, 0.02, 0, o)
  for (const i of [-1, 1]) {
    k.box(0.22, 0.004, 0.03, C.iron, 0, 0.221, i * 0.035, flat)
    block(k, 0.17, 0.09, 0.02, C.brass, i * 0.012, 0.235, i * 0.035, fine)
  }
  k.box(0.02, 0.09, 0.006, C.iron, 0.151, 0.13, 0, flat)
  block(k, 0.03, 0.02, 0.05, C.red, 0.165, 0.16, 0, fine)
  patch(k, o, -0.06, 0.11, 0.087, 0.09, 0.07)
}

const gramophone = (...[k, parent, x, y, z, ry, s]: Place) => {
  const {o, fine, flat} = spot(parent, x, y, z, ry, s)
  block(k, 0.36, 0.14, 0.32, C.wood, 0, 0.08, 0, o)
  k.box(0.38, 0.02, 0.34, C.dark, 0, 0.155, 0, fine)
  k.cyl(0.13, 0.13, 0.012, C.iron, 0.02, 0.175, 0.02, {...fine, seg: 26})
  k.cyl(0.045, 0.045, 0.014, C.red, 0.02, 0.177, 0.02, {...flat, seg: 18})
  k.add(tube([[-0.14, 0.16, -0.1], [-0.15, 0.32, -0.12], [-0.07, 0.42, -0.06]], [0.014, 0.017, 0.026], 10), C.brass, 0, 0, 0, o)
  // The horn opens towards the room, so its dark throat shows.
  const horn = new THREE.Group()
  horn.position.set(-0.07, 0.42, -0.06)
  horn.rotation.set(1.15, 0, -0.45)
  o.parent!.add(horn)
  k.add(loft([[0, 0.024, 0.024], [0.12, 0.05, 0.05], [0.24, 0.11, 0.11], [0.31, 0.2, 0.2]], {power: 2, seg: 24}), C.copper, 0, 0, 0, {...o, parent: horn})
  k.add(new THREE.TorusGeometry(0.2, 0.01, 8, 28), C.brass, 0, 0.312, 0, {...fine, parent: horn, rx: PI / 2})
  k.cyl(0.185, 0.185, 0.004, C.leather, 0, 0.312, 0, {...flat, parent: horn, seg: 24})
  k.cyl(0.075, 0.075, 0.004, C.dark, 0, 0.315, 0, {...flat, parent: horn, seg: 20})
  k.limb([0.18, 0.08, 0], [0.24, 0.08, 0], 0.008, C.iron, fine)
  k.limb([0.24, 0.08, 0], [0.24, 0.02, 0], 0.008, C.iron, fine)
}

const sewingMachine = (...[k, parent, x, y, z, ry, s]: Place) => {
  const {o, fine} = spot(parent, x, y, z, ry, s)
  block(k, 0.42, 0.05, 0.18, C.wood, 0, 0.025, 0, o)
  block(k, 0.09, 0.24, 0.1, C.iron, 0.13, 0.16, 0, o)
  block(k, 0.33, 0.085, 0.09, C.iron, 0, 0.27, 0, o)
  block(k, 0.075, 0.15, 0.085, C.iron, -0.14, 0.215, 0, o)
  k.cyl(0.005, 0.005, 0.1, C.steel, -0.14, 0.1, 0, {...fine, seg: 6})
  k.cyl(0.075, 0.075, 0.022, C.brass, 0.2, 0.25, 0, {...o, rz: PI / 2, seg: 20})
  k.cyl(0.024, 0.024, 0.06, C.red, 0.04, 0.345, 0, {...fine, seg: 12})
  k.box(0.2, 0.012, 0.004, C.brass, -0.02, 0.27, 0.047, {...fine, outline: false})
}

const typewriter = (...[k, parent, x, y, z, ry, s]: Place) => {
  const {o, fine, flat} = spot(parent, x, y, z, ry, s)
  block(k, 0.36, 0.06, 0.34, C.deep, 0, 0.035, 0, o)
  block(k, 0.34, 0.13, 0.15, C.deep, 0, 0.12, -0.08, o)
  k.box(0.2, 0.012, 0.006, C.brass, 0, 0.13, -0.004, flat)
  // Three rows of keys, each a step higher than the one in front.
  for (let row = 0; row < 3; row++) {
    k.box(0.3, 0.02, 0.036, C.iron, 0, 0.07 + row * 0.017, 0.135 - row * 0.045, flat)
    for (let i = 0; i < 7; i++) k.cyl(0.015, 0.015, 0.014, row || i !== 6 ? C.cream : C.red, (i - 3) * 0.041 + (row - 1) * 0.008, 0.088 + row * 0.017, 0.135 - row * 0.045, {...fine, line: 0.3, seg: 12})
  }
  // The roller, with a letter half written.
  k.cyl(0.03, 0.03, 0.4, C.iron, 0, 0.21, -0.09, {...o, rz: PI / 2, seg: 16})
  for (const i of [-1, 1]) k.cyl(0.036, 0.036, 0.025, C.brass, i * 0.21, 0.21, -0.09, {...fine, rz: PI / 2, seg: 14})
  k.box(0.21, 0.2, 0.005, C.cream, 0, 0.31, -0.115, {...fine, rx: -0.2, cast: true})
  for (let i = 0; i < 3; i++) k.box(i < 2 ? 0.15 : 0.08, 0.008, 0.003, C.iron, i < 2 ? 0 : -0.035, 0.37 - i * 0.032, -0.122 + i * 0.0064, {...flat, rx: -0.2})
}

/** A folding camera, its bellows drawn out. */
const camera = (...[k, parent, x, y, z, ry, s]: Place) => {
  const {o, fine, flat} = spot(parent, x, y, z, ry, s)
  block(k, 0.28, 0.24, 0.09, C.leather, 0, 0.13, -0.07, o)
  k.box(0.26, 0.02, 0.24, C.wood, 0, 0.02, 0.07, o)
  for (let i = 0; i < 4; i++) k.box(0.19 - i * 0.018, 0.17 - i * 0.018, 0.02, i % 2 ? C.iron : C.red, 0, 0.13, -0.012 + i * 0.024, {...fine, cast: i === 0})
  block(k, 0.17, 0.18, 0.022, C.wood, 0, 0.125, 0.09, o)
  k.cyl(0.052, 0.056, 0.05, C.brass, 0, 0.135, 0.122, {...fine, rx: PI / 2, seg: 22})
  k.cyl(0.036, 0.036, 0.004, C.deep, 0, 0.135, 0.149, {...flat, rx: PI / 2, seg: 20})
  k.box(0.012, 0.012, 0.003, C.cream, -0.012, 0.149, 0.152, flat)
  block(k, 0.07, 0.045, 0.06, C.brass, 0, 0.268, -0.07, fine)
}

const jar = (fill: Col, ...[k, parent, x, y, z, ry, s]: Place) => {
  const {o, fine, flat} = spot(parent, x, y, z, ry, s)
  k.cyl(0.05, 0.05, 0.12, '#a9c9bd', 0, 0.062, 0, {...o, line: 0.5, seg: 18})
  k.cyl(0.0515, 0.0515, 0.06, fill, 0, 0.037, 0, {...flat, seg: 18})
  for (let i = 0; i < 9; i++) k.box(0.008, 0.022, 0.006, i % 2 ? C.steel : C.dark, Math.sin(i * 0.7) * 0.051, 0.025 + (i % 3) * 0.015, Math.cos(i * 0.7) * 0.051, {...flat, rz: i, ry: i * 0.7})
  k.cyl(0.052, 0.052, 0.02, C.brass, 0, 0.13, 0, {...fine, seg: 18})
}

const toyRobot = (c: Col, ...[k, parent, x, y, z, ry, s]: Place) => {
  const {o, fine, flat} = spot(parent, x, y, z, ry, s)
  block(k, 0.14, 0.15, 0.09, c, 0, 0.15, 0, o)
  block(k, 0.11, 0.09, 0.09, C.steel, 0, 0.28, 0, o)
  for (const i of [-1, 1]) {
    k.box(0.022, 0.022, 0.006, k.glow(AMBER, 1.3), i * 0.026, 0.285, 0.046, flat)
    block(k, 0.05, 0.08, 0.07, C.iron, i * 0.037, 0.04, 0.005, o)
    k.limb([i * 0.085, 0.2, 0], [i * 0.11, 0.12, 0.03], 0.014, C.steel, fine)
  }
  k.cyl(0.02, 0.02, 0.01, C.brass, 0, 0.16, 0.048, {...fine, rx: PI / 2, seg: 14})
  k.limb([0, 0.32, 0], [0, 0.37, 0], 0.004, C.iron, fine)
  bead(k, 0.012, C.red, 0, 0.38, 0, fine)
}

/** An amplifier with glowing valves. */
const amplifier = (...[k, parent, x, y, z, ry, s]: Place) => {
  const {o, fine, flat} = spot(parent, x, y, z, ry, s)
  block(k, 0.44, 0.1, 0.22, C.iron, 0, 0.06, 0, o)
  k.cyl(0.032, 0.032, 0.012, C.cream, -0.13, 0.06, 0.112, {...fine, rx: PI / 2, seg: 18})
  for (const i of [0, 1, 2]) k.cyl(0.014, 0.016, 0.02, C.brass, 0.01 + i * 0.065, 0.06, 0.115, {...fine, rx: PI / 2, seg: 12})
  for (let i = 0; i < 4; i++) {
    k.cyl(0.026, 0.03, 0.025, C.brass, -0.16 + i * 0.075, 0.12, 0.02, {...fine, seg: 14})
    k.add(loft([[0.13, 0.024, 0.024], [0.2, 0.026, 0.026], [0.225, 0.012, 0.012]], {power: 2, seg: 14}), k.glow('#ff8a3a', 1.35), -0.16 + i * 0.075, 0, 0.02, flat)
  }
  block(k, 0.09, 0.1, 0.12, C.copper, 0.16, 0.16, 0, o)
}

/** A clock like a small house. Its pendulum is hung separately, because it swings. */
const mantelClock = (...[k, parent, x, y, z, ry, s]: Place) => {
  const {g, o, fine, flat} = spot(parent, x, y, z, ry, s)
  k.box(0.3, 0.33, 0.15, C.wood, 0, 0.185, 0, o)
  block(k, 0.36, 0.035, 0.2, C.dark, 0, 0.018, 0, o)
  for (const i of [-1, 1]) k.box(0.235, 0.025, 0.2, C.red, i * 0.088, 0.395, 0, {...o, rz: i * -0.62})
  k.cyl(0.1, 0.1, 0.012, C.brass, 0, 0.26, 0.077, {...fine, rx: PI / 2, seg: 26})
  k.cyl(0.085, 0.085, 0.014, C.cream, 0, 0.26, 0.08, {...flat, rx: PI / 2, seg: 26})
  for (let i = 0; i < 12; i++) k.box(0.006, 0.014, 0.003, C.iron, Math.sin((i * PI) / 6) * 0.07, 0.26 + Math.cos((i * PI) / 6) * 0.07, 0.088, {...flat, rz: (-i * PI) / 6})
  k.box(0.007, 0.06, 0.004, C.iron, 0.014, 0.284, 0.089, {...flat, rz: -0.5})
  k.box(0.009, 0.045, 0.004, C.iron, -0.02, 0.264, 0.089, {...flat, rz: 1.35})
  k.box(0.15, 0.11, 0.006, C.iron, 0, 0.095, 0.076, flat)
  const pendulum = new THREE.Group()
  pendulum.position.set(0, 0.16, 0.085)
  g.add(pendulum)
  k.batch(() => {
    k.box(0.006, 0.09, 0.004, C.brass, 0, -0.04, 0, {parent: pendulum, outline: false, cast: false})
    k.cyl(0.02, 0.02, 0.006, C.brass, 0, -0.085, 0, {parent: pendulum, rx: PI / 2, outline: false, cast: false, seg: 16})
  }, pendulum)
  k.tick(time => (pendulum.rotation.z = Math.sin(time * 4.2) * 0.5))
}

const clockworkCat = (...[k, parent, x, y, z, ry, s]: Place) => {
  const {o, fine, flat} = spot(parent, x, y, z, ry, s)
  // Curled up asleep, tail round its feet.
  k.ball(1, C.steel, 0, 0.09, 0, o).scale.set(0.17, 0.1, 0.13)
  k.add(tube([[-0.14, 0.05, -0.03], [-0.18, 0.035, 0.08], [-0.06, 0.03, 0.15], [0.05, 0.03, 0.15]], [0.026, 0.028, 0.026, 0.02], 10), C.copper, 0, 0, 0, o)
  block(k, 0.13, 0.1, 0.1, C.steel, 0.13, 0.1, 0.09, o)
  for (const i of [-1, 1]) {
    k.cone(0.03, 0.05, C.copper, 0.13 + i * 0.042, 0.168, 0.085, {...fine, seg: 4})
    k.box(0.028, 0.006, 0.004, C.iron, 0.13 + i * 0.03, 0.11, 0.142, flat)
    k.box(0.05, 0.003, 0.003, C.cream, 0.13 + i * 0.05, 0.085, 0.143, {...flat, rz: i * 0.15})
  }
  bead(k, 0.009, C.red, 0.13, 0.09, 0.143, flat)
  k.add(new THREE.TorusGeometry(0.03, 0.009, 8, 16), C.brass, -0.03, 0.22, -0.01, fine)
  k.cyl(0.008, 0.008, 0.05, C.brass, -0.03, 0.18, -0.01, fine)
  k.box(0.07, 0.05, 0.006, C.teal, -0.03, 0.13, 0.117, {...fine, rx: -0.45})
}

const wheel = (k: Kit, o: Opt, x: number, y: number, z: number, r: number) => {
  k.add(new THREE.TorusGeometry(r, 0.018, 8, 40), C.iron, x, y, z, {...o, line: 0.7})
  k.add(new THREE.TorusGeometry(r - 0.024, 0.008, 6, 40), C.cream, x, y, z, {...o, outline: false})
  for (let i = 0; i < 9; i++) k.box(0.005, r * 1.92, 0.005, C.steel, x, y, z, {...o, rz: (i * PI) / 9, outline: false})
  k.cyl(0.024, 0.024, 0.05, C.brass, x, y, z, {...o, rx: PI / 2, seg: 12, line: 0.4})
}

const bicycle = (...[k, parent, x, y, z, ry, s]: Place) => {
  const {o, fine} = spot(parent, x, y, z, ry, s)
  wheel(k, o, -0.5, 0, 0, 0.31)
  wheel(k, o, 0.5, 0, 0, 0.31)
  const [rear, crank, seat, neck, front]: Vec[] = [[-0.5, 0, 0.02], [-0.08, -0.02, 0.02], [-0.2, 0.38, 0.02], [0.32, 0.4, 0.02], [0.5, 0, 0.02]]
  // One tube is a different colour: it came off another bicycle.
  for (const [a, b, c] of [[rear, crank, C.red], [rear, seat, C.red], [crank, seat, C.red], [crank, neck, C.red], [seat, neck, C.brass], [front, neck, C.red]] as const) k.limb(a, b, 0.017, c, o)
  k.limb(seat, [-0.225, 0.47, 0.02], 0.013, C.steel, fine)
  block(k, 0.2, 0.045, 0.1, C.leather, -0.23, 0.49, 0.02, o)
  k.limb(neck, [0.29, 0.52, 0.02], 0.013, C.steel, fine)
  k.add(tube([[0.29, 0.52, -0.06], [0.29, 0.53, 0.06], [0.37, 0.52, 0.16], [0.28, 0.5, 0.2]], [0.013, 0.013, 0.013, 0.02], 8), C.steel, 0, 0, 0, o)
  k.add(new THREE.TorusGeometry(0.075, 0.012, 6, 22), C.brass, -0.08, -0.02, 0.045, fine)
  k.limb([-0.08, -0.02, 0.06], [0, -0.13, 0.06], 0.011, C.steel, fine)
}

const crate = (load: Col, ...[k, parent, x, y, z, ry, s]: Place) => {
  const {o, fine} = spot(parent, x, y, z, ry, s)
  k.box(0.52, 0.34, 0.36, C.dark, 0, 0.19, 0, {...o, outline: false})
  for (const i of [0, 1, 2]) {
    for (const j of [-1, 1]) {
      k.box(0.56, 0.1, 0.02, C.wood, 0, 0.075 + i * 0.125, j * 0.19, o)
      k.box(0.02, 0.1, 0.38, C.wood, j * 0.28, 0.075 + i * 0.125, 0, o)
    }
  }
  k.limb([-0.12, 0.3, 0.05], [-0.2, 0.66, -0.02], 0.026, C.copper, o)
  k.limb([0, 0.3, -0.08], [0.07, 0.56, -0.1], 0.02, C.steel, o)
  k.add(new THREE.TorusGeometry(0.1, 0.028, 8, 20), load, 0.13, 0.42, 0.04, {...o, ry: 0.5})
  bead(k, 0.075, C.teal, -0.02, 0.4, 0.09, fine)
}

const toolbox = (...[k, parent, x, y, z, ry, s]: Place) => {
  const {o, fine} = spot(parent, x, y, z, ry, s)
  block(k, 0.46, 0.17, 0.24, C.red, 0, 0.1, 0, o)
  // Trays folded out on both sides, with a tool in each.
  for (const i of [-1, 1]) {
    block(k, 0.44, 0.05, 0.13, C.red, 0, 0.25, i * 0.15, o)
    k.box(0.4, 0.006, 0.09, C.dark, 0, 0.276, i * 0.15, {...fine, outline: false})
    k.limb([-0.14, 0.29, i * 0.15], [0.1, 0.29, i * 0.16], 0.011, i > 0 ? C.steel : C.brass, fine)
    for (const e of [-1, 1]) k.limb([e * 0.235, 0.14, 0], [e * 0.235, 0.25, i * 0.13], 0.008, C.steel, fine)
  }
  k.limb([-0.2, 0.36, 0], [0.2, 0.36, 0], 0.013, C.iron, o)
  for (const e of [-1, 1]) k.limb([e * 0.2, 0.17, 0], [e * 0.2, 0.36, 0], 0.01, C.iron, fine)
}

const stool = (...[k, parent, x, y, z, ry, s]: Place) => {
  const {o} = spot(parent, x, y, z, ry, s)
  k.cyl(0.18, 0.17, 0.05, C.leather, 0, 0.62, 0, {...o, seg: 24})
  k.cyl(0.165, 0.165, 0.03, C.iron, 0, 0.585, 0, {...o, seg: 24})
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * PI * 2 + 0.6
    k.limb([Math.cos(a) * 0.12, 0.57, Math.sin(a) * 0.12], [Math.cos(a) * 0.21, 0.03, Math.sin(a) * 0.21], 0.016, i ? C.teal : C.copper, o)
  }
  k.add(new THREE.TorusGeometry(0.175, 0.011, 8, 28), C.steel, 0, 0.24, 0, {...o, rx: PI / 2})
}

const mug = (...[k, parent, x, y, z, ry, s]: Place) => {
  const {o, fine, flat} = spot(parent, x, y, z, ry, s)
  k.cyl(0.042, 0.038, 0.095, C.cream, 0, 0.05, 0, {...o, line: 0.5, seg: 22})
  k.cyl(0.0425, 0.0425, 0.009, C.red, 0, 0.096, 0, {...flat, seg: 22})
  k.cyl(0.036, 0.036, 0.002, C.dark, 0, 0.101, 0, {...flat, seg: 20})
  k.add(new THREE.TorusGeometry(0.026, 0.007, 8, 16), C.cream, 0.05, 0.05, 0, fine)
}

// --- Tools ---------------------------------------------------------------------

const screwdriver = (k: Kit, o: Opt, c: Col) => {
  k.add(loft([[-0.1, 0.014, 0.014], [-0.085, 0.019, 0.019], [-0.03, 0.016, 0.016], [0, 0.012, 0.012]], {power: 2.6, seg: 12}), c, 0, 0, 0, o)
  k.cyl(0.005, 0.005, 0.12, C.steel, 0, 0.06, 0, {...o, seg: 8})
  k.box(0.013, 0.02, 0.004, C.steel, 0, 0.125, 0, {...o, outline: false})
}

const spanner = (k: Kit, o: Opt) => {
  const shape = new THREE.Shape()
  shape.moveTo(0.011, -0.09)
  shape.lineTo(0.011, 0.09)
  shape.lineTo(0.03, 0.115)
  shape.lineTo(0.034, 0.15)
  shape.lineTo(0.014, 0.16)
  shape.lineTo(0.012, 0.128)
  shape.lineTo(-0.012, 0.128)
  shape.lineTo(-0.014, 0.16)
  shape.lineTo(-0.034, 0.15)
  shape.lineTo(-0.03, 0.115)
  shape.lineTo(-0.011, 0.09)
  shape.lineTo(-0.011, -0.09)
  k.add(new THREE.ExtrudeGeometry(shape, {depth: 0.01, bevelEnabled: false}), C.steel, 0, 0, 0, o)
  k.add(new THREE.TorusGeometry(0.024, 0.01, 8, 20), C.steel, 0, -0.112, 0.005, o)
}

const hammer = (k: Kit, o: Opt) => {
  k.add(loft([[-0.15, 0.016, 0.012], [-0.05, 0.013, 0.01], [0.12, 0.011, 0.009]], {power: 3, seg: 12}), C.wood, 0, 0, 0.012, o)
  block(k, 0.1, 0.04, 0.034, C.iron, -0.015, 0.13, 0.012, o)
  k.cyl(0.024, 0.024, 0.026, C.iron, -0.075, 0.13, 0.012, {...o, rz: PI / 2, seg: 14})
  k.limb([0.035, 0.135, 0.012], [0.08, 0.115, 0.012], 0.009, C.iron, o)
}

const saw = (k: Kit, o: Opt) => {
  const blade = new THREE.Shape([[-0.02, 0.05], [-0.02, -0.05], [0.4, -0.012], [0.4, 0.035]].map(([x, y]) => new THREE.Vector2(x, y)))
  k.add(new THREE.ExtrudeGeometry(blade, {depth: 0.006, bevelEnabled: false}), C.steel, 0, 0, 0.004, o)
  for (let i = 0; i < 14; i++) k.cone(0.011, 0.016, C.steel, 0.01 + i * 0.028, -0.052 + i * 0.0026, 0.007, {...o, rx: PI, seg: 4, outline: false, cast: false})
  k.add(new THREE.TorusGeometry(0.045, 0.017, 8, 18), C.copper, -0.055, 0, 0.012, o)
}

const pliers = (k: Kit, o: Opt) => {
  for (const i of [-1, 1]) {
    k.add(tube([[0, 0.02, 0.01], [i * 0.028, -0.03, 0.01], [i * 0.024, -0.12, 0.01]], [0.009, 0.011, 0.01], 8), C.red, 0, 0, 0, o)
    k.add(tube([[0, 0.02, 0.01], [i * 0.015, 0.05, 0.01], [i * 0.006, 0.095, 0.01]], [0.013, 0.012, 0.006], 8), C.steel, 0, 0, 0, o)
  }
  k.cyl(0.013, 0.013, 0.03, C.iron, 0, 0.02, 0.01, {...o, rx: PI / 2, seg: 12})
}

/** Tools hung on a board, each on its own hook. */
const toolBoard = (small: boolean, ...[k, parent, x, y, z, ry, s]: Place) => {
  const {g, o, fine, flat} = spot(parent, x, y, z, ry, s)
  block(k, 1.2, 0.86, 0.03, '#c99a5c', 0, 0, 0, o)
  for (const j of [-1, 1]) k.box(1.26, 0.04, 0.05, C.dark, 0, j * 0.43, 0.005, o)
  for (let i = 0; i < 11; i++) for (let j = 0; j < 7; j++) k.box(0.009, 0.009, 0.003, C.dark, -0.5 + i * 0.1, -0.33 + j * 0.11, 0.016, flat)
  const hang = (tx: number, ty: number, rz: number, size: number, make: (k: Kit, o: Opt) => void) => {
    const tool = new THREE.Group()
    tool.position.set(tx, ty, 0.03)
    tool.rotation.z = rz
    tool.scale.setScalar(size)
    g.add(tool)
    make(k, {parent: tool, line: 0.45})
    bead(k, 0.011, C.brass, tx, ty + 0.05, 0.035, fine)
  }
  if (small) {
    hang(-0.47, 0.24, 0, 0.95, (kk, oo) => screwdriver(kk, {...oo, rx: PI}, C.brass))
    hang(-0.36, 0.24, 0, 1.1, (kk, oo) => screwdriver(kk, {...oo, rx: PI}, C.red))
    hang(-0.18, 0.2, 0.05, 1.2, pliers)
    hang(0.44, 0.2, -0.06, 1.2, hammer)
    // A set square, and wheels waiting for a machine.
    k.box(0.035, 0.26, 0.014, C.steel, 0.05, 0.2, 0.03, o)
    k.box(0.2, 0.035, 0.022, C.leather, 0.13, 0.085, 0.032, o)
    for (const [cx, cy, r, teeth, c] of [[-0.42, -0.21, 0.11, 11, C.copper], [-0.18, -0.23, 0.08, 9, C.steel], [0, -0.21, 0.06, 7, C.brass]] as const) {
      const wheelOf = k.add(cog(r * 4, teeth, r * 1.6, 0.06), c, cx, cy, 0.02, {...o, line: 0.45})
      wheelOf.scale.setScalar(0.25)
      bead(k, 0.014, C.brass, cx, cy + r * 0.3, 0.035, fine)
    }
    // The painted outline of a saw that somebody has borrowed.
    k.box(0.3, 0.075, 0.003, C.cream, 0.36, -0.2, 0.0165, flat)
    k.box(0.28, 0.055, 0.003, '#b0854c', 0.36, -0.2, 0.018, flat)
    k.add(new THREE.TorusGeometry(0.05, 0.008, 6, 20), C.cream, 0.16, -0.2, 0.012, flat)
    return
  }
  hang(-0.44, 0.2, 0.06, 1.2, hammer)
  hang(-0.24, 0.2, -0.05, 1.15, spanner)
  hang(-0.08, 0.21, 0.04, 0.9, spanner)
  hang(0.1, 0.2, 0.03, 1.3, pliers)
  hang(0.27, 0.24, 0, 1.15, (kk, oo) => screwdriver(kk, {...oo, rx: PI}, C.red))
  hang(0.37, 0.24, 0, 1.05, (kk, oo) => screwdriver(kk, {...oo, rx: PI}, C.teal))
  hang(0.47, 0.24, 0, 0.95, (kk, oo) => screwdriver(kk, {...oo, rx: PI}, C.brass))
  hang(-0.4, -0.2, 0.03, 1.15, saw)
  k.add(new THREE.TorusGeometry(0.09, 0.022, 8, 24), C.copper, 0.33, -0.2, 0.035, o)
  k.add(new THREE.TorusGeometry(0.055, 0.016, 8, 20), C.red, 0.33, -0.2, 0.05, fine)
}

// --- Machinery -------------------------------------------------------------------

const DEPTH = 0.075

// One tooth: where its corners are, as a share of the step from tooth to tooth and of the depth. Meshing teeth
// stay 2 cm apart all the way round, so the ink of both shows with a little daylight between.
const TOOTH = [[-0.25, -0.5], [-0.13, 0.3], [0.13, 0.3], [0.25, -0.5]]

/** The flat outline of a gear, with a tooth centred on +x. */
const cog = (r: number, teeth: number, hole: number, thick: number) => {
  const shape = new THREE.Shape()
  const step = (PI * 2) / teeth
  for (let i = 0; i < teeth; i++) {
    for (const [at, out] of TOOTH) {
      const a = (i + at) * step
      const radius = r + out * DEPTH
      if (i || at > TOOTH[0][0]) shape.lineTo(Math.cos(a) * radius, Math.sin(a) * radius)
      else shape.moveTo(Math.cos(a) * radius, Math.sin(a) * radius)
    }
  }
  const middle = new THREE.Path()
  middle.absarc(0, 0, hole, 0, PI * 2, true)
  shape.holes.push(middle)
  return new THREE.ExtrudeGeometry(shape, {depth: thick, bevelEnabled: false, curveSegments: 40})
}

/**
 * A cover of another metal for the tooth on +x, a hair bigger than the tooth all round. The gear's own outline
 * goes round both, so the join is a change of colour and not a second line.
 */
const newTooth = (r: number, teeth: number, thick: number) => {
  const more = 0.0015
  const corners = TOOTH.map(([at, out]) => {
    const radius = r + out * DEPTH + (out > 0 ? more : 0)
    const a = (at * PI * 2) / teeth + (Math.sign(at) * more) / radius
    return new THREE.Vector2(Math.cos(a) * radius, Math.sin(a) * radius)
  })
  return new THREE.ExtrudeGeometry(new THREE.Shape(corners), {depth: thick + more * 2, bevelEnabled: false}).translate(0, 0, -more)
}

type Gear = {g: THREE.Group; x: number; y: number; teeth: number; drives?: {gear: Gear; way: number}[]}

const gear = (k: Kit, x: number, y: number, z: number, r: number, teeth: number, c: Col, arms: number, armColor: Col): Gear => {
  const g = new THREE.Group()
  g.position.set(x, y, z)
  k.root.add(g)
  const rim = r > 0.6 ? 0.12 : 0.085
  k.batch(() => {
    k.add(cog(r, teeth, r - rim, 0.07), c, 0, 0, 0, {parent: g, line: 0.7})
    for (let i = 0; i < arms; i++) {
      const a = (i / arms) * PI * 2
      const long = r - rim * 0.8
      k.box(long, r > 0.6 ? 0.055 : 0.05, 0.03, armColor, (Math.cos(a) * long) / 2, (Math.sin(a) * long) / 2, 0.03, {parent: g, rz: a, line: 0.6})
      bead(k, 0.018, C.brass, Math.cos(a) * (r - rim * 0.62), Math.sin(a) * (r - rim * 0.62), 0.072, {parent: g, line: 0.4, cast: false})
    }
    k.cyl(0.075, 0.075, 0.1, armColor, 0, 0, 0.04, {parent: g, rx: PI / 2, seg: 20, line: 0.7})
    k.cyl(0.035, 0.035, 0.13, C.brass, 0, 0, 0.05, {parent: g, rx: PI / 2, seg: 6, line: 0.5})
    // One tooth was cut again from another metal.
    k.add(newTooth(r, teeth, 0.07), c === C.steel ? C.copper : C.steel, 0, 0, 0, {parent: g, outline: false, cast: false})
  }, g)
  return {g, x, y, teeth}
}

/** Turns a chain of gears so that every tooth falls between two of its neighbour's. */
const turn = (from: Gear, angle: number) => {
  from.g.rotation.z = angle
  for (const {gear: next, way} of from.drives ?? []) {
    turn(next, way + PI - (PI - (way - angle) * from.teeth) / next.teeth)
  }
}

const clockwork = (k: Kit) => {
  const z = BACK + 0.1
  const main = gear(k, 0, 1.84, z, 0.8, 32, C.brass, 6, C.deep)
  const mesh = (from: Gear, way: number, r: number, teeth: number, c: Col, arms: number): Gear => {
    const reach = (from.teeth + teeth) * 0.025 + 0.008
    const next = gear(k, from.x + Math.cos(way) * reach, from.y + Math.sin(way) * reach, z, r, teeth, c, arms, C.iron)
    ;(from.drives ??= []).push({gear: next, way})
    return next
  }
  const right = mesh(main, -0.5, 0.3, 12, C.copper, 4)
  mesh(right, 0.75, 0.45, 18, C.steel, 5)
  const left = mesh(main, PI + 0.42, 0.35, 14, C.copper, 4)
  mesh(left, PI / 2 + 0.25, 0.25, 10, C.steel, 3)
  turn(main, 0)
  k.tick(time => turn(main, time * 0.09))
}

// --- The room ----------------------------------------------------------------------

/** A wall of upright boards in old paint, with a skirting and a rail. */
const boards = (k: Kit, parent: THREE.Object3D, from: number, to: number) => {
  const flat: Opt = {parent, outline: false, cast: false}
  const wide = 0.27
  k.box(to - from, HIGH, 0.1, '#18303a', (from + to) / 2, HIGH / 2, -0.09, flat)
  const paint = ['#4a8a90', '#427e85', '#539399']
  for (let i = 0, x = from; x < to; i++, x += wide) {
    k.box(wide - 0.014, HIGH, 0.03, paint[Math.floor(k.rand() * 3)], x + wide / 2, HIGH / 2, -0.03, flat)
    // Paint has flaked off here and there, down to the wood.
    if (k.rand() < 0.4) {
      const y = 0.5 + k.rand() * 1.9
      for (let n = 0; n < 4; n++) k.box(0.022, 0.09 + k.rand() * 0.16, 0.004, '#7d6a50', x + 0.02 + n * 0.02, y + (k.rand() - 0.5) * 0.08, -0.0135, flat)
    }
  }
  k.box(to - from, 0.16, 0.05, C.dark, (from + to) / 2, 0.08, 0.005, {parent, line: 0.7, cast: false})
}

/** A shelf plank on iron brackets. */
const plank = (k: Kit, parent: THREE.Object3D, x: number, y: number, w: number, depth = 0.34) => {
  k.box(w, 0.045, depth, C.wood, x, y - 0.0225, depth / 2, {parent, line: 0.8})
  k.box(w, 0.012, 0.006, C.copper, x, y - 0.022, depth + 0.002, {parent, outline: false, cast: false})
  for (const i of [-1, 1]) {
    k.box(0.025, 0.2, 0.02, C.iron, x + i * (w / 2 - 0.14), y - 0.14, 0.02, {parent, line: 0.5, cast: false})
    k.limb([x + i * (w / 2 - 0.14), y - 0.22, 0.03], [x + i * (w / 2 - 0.14), y - 0.05, depth - 0.06], 0.01, C.iron, {parent, line: 0.5, cast: false})
  }
}

/** A chest of little drawers, one kind of screw in each. */
const drawers = (k: Kit, parent: THREE.Object3D, x: number, y: number, columns: number, rows: number) => {
  const [w, h] = [0.2, 0.145]
  k.box(columns * w + 0.06, rows * h + 0.06, 0.4, C.dark, x, y + (rows * h) / 2 + 0.03, 0.22, {parent})
  for (let i = 0; i < columns; i++) {
    for (let j = 0; j < rows; j++) {
      const open = k.rand() < 0.14 ? 0.09 : 0
      const c = [C.wood, C.wood, C.teal, C.wood, C.brass, C.copper][Math.floor(k.rand() * 6)]
      const [dx, dy] = [x + (i - (columns - 1) / 2) * w, y + 0.03 + (j + 0.5) * h]
      k.box(w - 0.018, h - 0.018, 0.06 + open, c, dx, dy, 0.42 + open / 2, {parent, line: 0.5, cast: open > 0})
      k.box(0.075, 0.035, 0.006, C.cream, dx, dy + 0.025, 0.452 + open, {parent, outline: false, cast: false})
      bead(k, 0.013, C.brass, dx, dy - 0.025, 0.46 + open, {parent, line: 0.4, cast: false})
    }
  }
}

const sign = (k: Kit, parent: THREE.Object3D, x: number, y: number) => {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 256
  const c = canvas.getContext('2d')!
  c.fillStyle = C.cream
  c.fillRect(0, 0, 512, 256)
  c.strokeStyle = c.fillStyle = C.red
  c.lineWidth = 10
  c.strokeRect(16, 16, 480, 224)
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.font = '800 84px system-ui, sans-serif'
  c.fillText('WE MEND', 256, 88)
  c.fillStyle = C.deep
  c.font = '700 56px system-ui, sans-serif'
  c.fillText('ANYTHING', 256, 172)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  k.box(0.58, 0.31, 0.03, C.red, x, y, 0.03, {parent, line: 0.7})
  k.add(new THREE.PlaneGeometry(0.55, 0.28), k.mat('#ffffff', {map}), x, y, 0.047, {parent, outline: false, cast: false})
}

/** A small window with the night outside, the one cool light in the room. */
const nightWindow = (k: Kit, parent: THREE.Object3D, x: number, y: number) => {
  const flat: Opt = {parent, outline: false, cast: false}
  k.box(0.86, 0.86, 0.02, k.glow('#3f6496', 1), x, y, 0.012, flat)
  k.cyl(0.09, 0.09, 0.01, k.glow('#e6efff', 1.25), x + 0.2, y + 0.2, 0.024, {...flat, rx: PI / 2, seg: 26})
  for (const [dx, w, h] of [[-0.32, 0.2, 0.3], [-0.12, 0.22, 0.2], [0.1, 0.24, 0.36], [0.31, 0.2, 0.24]]) k.box(w, h, 0.01, k.glow('#1a2c48', 1), x + dx, y - 0.43 + h / 2, 0.026, flat)
  for (const [dx, dy] of [[-0.34, -0.22], [0.07, -0.15], [0.15, -0.24]]) k.box(0.035, 0.05, 0.01, k.glow(AMBER, 1.2), x + dx, y + dy, 0.03, flat)
  for (const i of [-1, 1]) {
    k.box(0.09, 1.04, 0.07, C.wood, x + i * 0.47, y, 0.035, {parent, line: 0.8})
    k.box(1.03, 0.09, 0.07, C.wood, x, y + i * 0.47, 0.035, {parent, line: 0.8})
  }
  k.box(0.035, 0.86, 0.04, C.wood, x, y, 0.035, {parent, line: 0.5})
  k.box(0.86, 0.035, 0.04, C.wood, x, y, 0.035, {parent, line: 0.5})
  k.box(1.14, 0.04, 0.2, C.wood, x, y - 0.53, 0.1, {parent, line: 0.8})
}

const room = (k: Kit) => {
  const flat: Opt = {outline: false, cast: false}
  // The floor: long boards towards the back wall, with dark gaps between them.
  k.box(7, 0.02, 7, '#22150c', 0, -0.022, -0.6, flat)
  for (let i = 0; i < 24; i++) {
    const x = -SIDE + 0.13 + i * 0.27
    const cut = BACK + 0.8 + k.rand() * 4
    const c = ['#80583a', '#8b613f', '#755035'][i % 3]
    k.box(0.258, 0.02, cut - BACK - 0.006, c, x, -0.01, (cut + BACK) / 2, flat)
    k.box(0.258, 0.02, FRONT - cut - 0.006, c, x, -0.01, (cut + FRONT) / 2, flat)
    for (const dx of [-0.08, 0.08]) k.box(0.014, 0.002, 0.014, C.iron, x + dx, 0.001, cut - 0.05, flat)
  }
  // A rug sewn from scraps, each with its own weave, and the big stitches that hold them together.
  // It is thin enough to stay under the table's feet, so their outline shows.
  const scraps = ['#3d7f88', '#a8473a', '#c99a48', '#cdbd98', '#2f5c66', '#b06a42']
  const [size, across, down] = [0.36, 11, 8]
  k.box(across * size + 0.12, 0.014, down * size + 0.12, C.dark, 0, 0, -0.3, {cast: false, line: 0.6})
  for (let i = 0; i < across; i++) {
    for (let j = 0; j < down; j++) {
      const [x, z] = [(i - (across - 1) / 2) * size, -0.3 + (j - (down - 1) / 2) * size]
      const n = (i * 2 + j * 3 + ((i * j) % 3)) % 6
      const other = scraps[(n + 3) % 6]
      k.box(size - 0.006, 0.006, size - 0.006, scraps[n], x, 0.005, z, flat)
      if ((i + j) % 3 === 0) for (const s of [-1, 0, 1]) k.box(size - 0.09, 0.004, 0.035, other, x, 0.0075, z + s * 0.09, {...flat, ry: j % 2 ? PI / 2 : 0})
      if ((i + j) % 3 === 1) k.box(0.15, 0.004, 0.15, other, x, 0.0075, z, {...flat, ry: PI / 4})
      for (let t = 0; t < 4; t++) {
        const along = (t - 1.5) * 0.085
        if (i) k.box(0.04, 0.003, 0.009, C.cream, x - size / 2, 0.0095, z + along, flat)
        if (j) k.box(0.009, 0.003, 0.04, C.cream, x + along, 0.0095, z - size / 2, flat)
      }
    }
  }
  // The ceiling and its beams.
  k.box(7, 0.06, 7, '#6b4a30', 0, HIGH + 0.03, -0.6, flat)
  for (let i = 0; i < 13; i++) k.box(0.02, 0.01, 7, C.dark, -3 + i * 0.5, HIGH - 0.004, -0.6, flat)
  for (const z of [-2.75, -1.35, 0.05]) k.box(6.5, 0.2, 0.17, C.wood, 0, HIGH - 0.1, z, {cast: false})
}

const backWall = (k: Kit) => {
  const wall = new THREE.Group()
  wall.position.z = BACK
  k.root.add(wall)
  boards(k, wall, -SIDE, SIDE)

  // Left of the dealer: shelves of finished repairs.
  for (const y of [0.62, 1.14, 1.7, 2.28]) plank(k, wall, -2.3, y, 1.6)
  mantelClock(k, wall, -2.7, 1.14, 0.18, 0.12, 1.05)
  radio(C.red, k, wall, -2.02, 1.14, 0.18, 0.1, 1.05)
  toyRobot(C.brass, k, wall, -1.64, 1.14, 0.17, 0.2, 1)
  alarmClock(C.teal, k, wall, -2.85, 1.7, 0.18, 0.2, 1.25)
  amplifier(k, wall, -2.38, 1.7, 0.18, 0.05, 0.95)
  kettle(C.red, k, wall, -1.82, 1.7, 0.18, 0, 1.2)
  toaster(k, wall, -2.75, 0.62, 0.18, 0.1, 1.2)
  sewingMachine(k, wall, -2.18, 0.62, 0.18, 0, 1.2)
  for (let i = 0; i < 3; i++) jar(i % 2 ? C.copper : C.steel, k, wall, -1.8 + i * 0.13, 0.62, 0.18, i, 1.15)
  radio(C.teal, k, wall, -2.75, 2.28, 0.18, 0, 1)
  block(k, 0.5, 0.26, 0.28, C.wood, -2.1, 2.42, 0.18, {parent: wall})
  k.box(0.2, 0.09, 0.006, C.cream, -2.1, 2.42, 0.322, {parent: wall, line: 0.4, cast: false})

  // Right of the dealer: the chest of drawers, with more on top of it and the tools above.
  drawers(k, wall, 2.28, 0, 8, 7)
  amplifier(k, wall, 1.75, 1.08, 0.26, -0.1, 1)
  alarmClock(C.red, k, wall, 2.18, 1.08, 0.28, -0.15, 1.1)
  kettle(C.copper, k, wall, 2.5, 1.08, 0.24, PI, 1.1)
  radio(C.wood, k, wall, 2.9, 1.08, 0.24, -0.25, 0.95)
  toolBoard(true, k, wall, 2.62, 1.86, 0.03, 0, 0.86)
  sign(k, wall, 2.88, 2.5)

  // Copper pipes along the top and down beside the gears.
  const pipe: Opt = {parent: wall, line: 0.6}
  k.add(tube([[-3.1, 2.68, 0.09], [-1.4, 2.68, 0.09], [1.1, 2.68, 0.09], [1.26, 2.6, 0.09], [1.28, 2.3, 0.09]], [0.032, 0.032, 0.032, 0.032, 0.032], 10), C.copper, 0, 0, 0, pipe)
  for (const x of [-2.9, -1.35, 0.2]) k.cyl(0.045, 0.045, 0.06, C.brass, x, 2.68, 0.09, {...pipe, rz: PI / 2, seg: 16})
}

const leftWall = (k: Kit) => {
  // Local x runs from the player's side towards the back wall; +z points into the room.
  const wall = new THREE.Group()
  wall.position.x = -SIDE
  wall.rotation.y = PI / 2
  k.root.add(wall)
  boards(k, wall, -FRONT, -BACK)
  bicycle(k, wall, 1, 1.86, 0.14, 0, 1.08)
  for (const x of [0.46, 1.54]) k.limb([x, 2.22, 0], [x, 2.22, 0.2], 0.016, C.iron, {parent: wall, line: 0.6})
  // A long cupboard under it.
  k.box(3.6, 0.05, 0.5, C.wood, 0.95, 0.9, 0.26, {parent: wall})
  k.box(3.5, 0.72, 0.42, C.deep, 0.95, 0.5, 0.22, {parent: wall})
  for (let i = 0; i < 5; i++) {
    const x = -0.45 + i * 0.7
    k.box(0.64, 0.6, 0.025, i === 3 ? C.copper : C.teal, x, 0.5, 0.44, {parent: wall, line: 0.6, cast: false})
    k.box(0.48, 0.44, 0.012, i === 3 ? C.leather : C.deep, x, 0.5, 0.455, {parent: wall, line: 0.4, cast: false})
    bead(k, 0.022, C.brass, x + 0.27, 0.56, 0.47, {parent: wall, line: 0.5, cast: false})
  }
  television(k, wall, 2.42, 0.925, 0.26, -0.25, 1.05)
  kettle(C.teal, k, wall, 1.8, 0.925, 0.26, 0.2, 1.15)
  radio(C.brass, k, wall, 1.18, 0.925, 0.25, 0.12, 1.1)
  alarmClock(C.copper, k, wall, 0.78, 0.925, 0.27, 0.3, 1.1)
  camera(k, wall, 0.38, 0.925, 0.26, 0.3, 1.05)
  typewriter(k, wall, -0.05, 0.925, 0.27, 0.2, 1)
  toyRobot(C.red, k, wall, -0.4, 0.925, 0.26, 0.5, 1.1)
}

const rightWall = (k: Kit) => {
  // Local x runs from the back wall towards the player's side.
  const wall = new THREE.Group()
  wall.position.x = SIDE
  wall.rotation.y = -PI / 2
  k.root.add(wall)
  boards(k, wall, BACK, FRONT)
  // The mending bench, with the night window over it.
  k.box(3.3, 0.07, 0.66, C.wood, -0.95, 0.88, 0.33, {parent: wall})
  k.box(3.3, 0.1, 0.03, C.copper, -0.95, 0.8, 0.64, {parent: wall, line: 0.6, cast: false})
  for (const x of [-2.5, -0.95, 0.6]) for (const z of [0.08, 0.58]) block(k, 0.09, 0.82, 0.09, C.teal, x, 0.425, z, {parent: wall})
  k.box(3, 0.04, 0.5, C.dark, -0.95, 0.28, 0.32, {parent: wall})
  nightWindow(k, wall, -1.5, 1.86)
  toolBoard(false, k, wall, -0.1, 1.78, 0.03, 0, 1.02)
  plank(k, wall, -2.72, 1.72, 0.9, 0.26)
  gramophone(k, wall, -2.85, 1.72, 0.15, 0.3, 0.95)
  jar(C.copper, k, wall, -2.45, 1.72, 0.14)

  // A ladder and a broom in the corner by the player.
  const lean: Opt = {parent: wall, line: 0.7}
  for (const x of [0.98, 1.36]) k.limb([x, 0.03, 0.42], [x, 2.35, 0.07], 0.024, C.brass, lean)
  for (let i = 1; i < 8; i++) k.limb([0.98, i * 0.29, 0.42 - i * 0.0437], [1.36, i * 0.29, 0.42 - i * 0.0437], 0.015, C.wood, lean)
  k.limb([0.83, 0.2, 0.3], [0.8, 1.55, 0.05], 0.014, C.red, lean)
  k.add(loft([[0.02, 0.13, 0.05], [0.16, 0.08, 0.035], [0.22, 0.03, 0.02]], {power: 3}), '#c99a5c', 0.83, 0, 0.32, lean)

  // On the bench: another robot, half finished, waiting for its face.
  const {o, fine, flat} = spot(wall, -1.42, 0.915, 0.32, 0.25)
  k.add(loft([[0, 0.13, 0.1], [0.14, 0.17, 0.12], [0.22, 0.13, 0.1], [0.26, 0.05, 0.05]], {power: 3.2}), C.steel, 0, 0, 0, o)
  k.cyl(0.035, 0.035, 0.09, C.iron, 0, 0.29, 0, o)
  block(k, 0.23, 0.2, 0.2, C.steel, 0, 0.42, 0, {...o, rz: 0.12})
  k.box(0.18, 0.13, 0.01, C.iron, 0, 0.42, 0.1, {...flat, rz: 0.12})
  k.cyl(0.026, 0.026, 0.02, k.glow(MINT, 1.6), -0.045, 0.42, 0.105, {...flat, rx: PI / 2, seg: 16})
  k.cyl(0.026, 0.026, 0.02, C.brass, 0.05, 0.43, 0.105, {...fine, rx: PI / 2, seg: 16})
  for (let i = 0; i < 3; i++) {
    const c = [C.red, C.brass, C.teal][i]
    k.add(tube([[0.05 + i * 0.02, 0.5, 0], [0.16 + i * 0.03, 0.58 - i * 0.04, 0.05], [0.24, 0.3, 0.1], [0.3 + i * 0.05, 0.01, 0.12]], [0.007, 0.007, 0.007, 0.007], 6), c, 0, 0, 0, fine)
  }
  patch(k, o, 0.06, 0.13, 0.122, 0.09, 0.08)
  amplifier(k, wall, -0.78, 0.915, 0.3, 0.1, 1.05)
  radio(C.teal, k, wall, -2.2, 0.915, 0.3, 0.3, 1.1)
  toolbox(k, wall, -0.12, 0.915, 0.34, 0.15, 1)
  mug(k, wall, 0.32, 0.915, 0.4)
  for (let i = 0; i < 4; i++) jar([C.brass, C.steel, C.copper, C.red][i], k, wall, 0.32 + i * 0.13, 0.915, 0.16, i, 1.05)
  crate(C.red, k, wall, -1.9, 0.3, 0.32, 0.05, 0.85)
  crate(C.brass, k, wall, -0.3, 0.3, 0.32, -0.05, 0.85)
  k.add(new THREE.TorusGeometry(0.2, 0.05, 8, 24), C.iron, -1.1, 0.36, 0.3, {parent: wall, rx: PI / 2})
  k.add(new THREE.TorusGeometry(0.17, 0.05, 8, 24), C.copper, -1.1, 0.45, 0.3, {parent: wall, rx: PI / 2})
}

const middleOfRoom = (k: Kit) => {
  stool(k, k.root, -2.05, 0, -0.75, 0.3)
  toolbox(k, k.root, -2.05, 0.645, -0.75, 1.1, 0.8)
  crate(C.brass, k, k.root, -2.2, 0, -1.75, 0.5, 1.05)
  crate(C.red, k, k.root, 1.95, 0, -1.6, -0.4, 1.05)
  stool(k, k.root, 2.05, 0, -0.35, 0)
  // A drum of cable, some of it run out over the boards.
  const drum: Opt = {parent: k.root, line: 0.7}
  for (const y of [0.03, 0.31]) k.cyl(0.24, 0.24, 0.035, C.wood, -2.25, y, 0.02, {...drum, seg: 28})
  k.cyl(0.16, 0.16, 0.25, C.copper, -2.25, 0.17, 0.02, {...drum, seg: 24})
  for (let i = 0; i < 5; i++) k.add(new THREE.TorusGeometry(0.165, 0.022, 8, 26), C.copper, -2.25, 0.075 + i * 0.047, 0.02, {...drum, rx: PI / 2, line: 0.4, cast: false})
  k.cyl(0.05, 0.05, 0.01, C.iron, -2.25, 0.331, 0.02, {...drum, line: 0.4, seg: 14})
  k.add(tube([[-2.15, 0.06, 0.17], [-2.3, 0.022, 0.42], [-2.6, 0.022, 0.5], [-2.62, 0.022, 0.25], [-2.78, 0.022, 0.1]], [0.016, 0.016, 0.016, 0.016, 0.016], 8), C.copper, 0, 0, 0, {...drum, line: 0.4})
  // Hung from the beams, where they show above the shelves.
  const hook: Opt = {line: 0.5, cast: false}
  const hang = (x: number, z: number, y: number) => k.box(0.008, HIGH - 0.2 - y, 0.008, C.iron, x, (HIGH - 0.2 + y) / 2, z, {...hook, outline: false})
  hang(-1.12, -2.75, 2.5)
  wheel(k, {}, -1.12, 2.26, -2.75, 0.24)
  for (const [i, c] of [C.copper, C.red, C.iron].entries()) k.add(new THREE.TorusGeometry(0.15 - i * 0.012, 0.017, 8, 26), c, 2.05, 2.52 - i * 0.02, -1.24 + i * 0.035, {rz: i, ry: 0.3, line: 0.6, cast: false})
  // A toy aeroplane on threads, back in the air after a hard landing.
  const {g, o, fine} = spot(k.root, -1.25, 2.36, -1.35, 0.7, 1.15)
  g.rotation.z = 0.16
  k.add(tube([[0, 0, 0.26], [0, 0, 0], [0, 0.03, -0.34]], [0.055, 0.06, 0.018], 12), C.red, 0, 0, 0, {...o, cast: false})
  for (const y of [-0.05, 0.12]) block(k, 0.82, 0.014, 0.15, y > 0 ? C.brass : C.cream, 0, y, 0.09, {...o, cast: false})
  for (const x of [-0.3, 0.3]) for (const z of [0.04, 0.14]) k.limb([x, -0.05, z], [x, 0.12, z], 0.006, C.wood, fine)
  block(k, 0.28, 0.01, 0.09, C.brass, 0, 0.03, -0.31, fine)
  block(k, 0.012, 0.13, 0.09, C.teal, 0, 0.09, -0.32, fine)
  block(k, 0.03, 0.3, 0.012, C.wood, 0, 0, 0.33, {...fine, rz: 0.5})
  bead(k, 0.028, C.brass, 0, 0, 0.33, fine)
  for (const x of [-0.09, 0.09]) k.add(new THREE.TorusGeometry(0.035, 0.012, 8, 16), C.iron, x, -0.14, 0.14, {...fine, ry: PI / 2})
  for (const x of [-0.1, 0.1]) k.box(0.004, 0.34, 0.004, C.cream, x, 0.28, 0.06, {...fine, outline: false})
  // Under the table, a clockwork cat, where no other view cuts it in half.
  clockworkCat(k, k.root, -0.67, 0.016, 0.2, 0.3, 0.76)
}

// --- The table and the dealer ----------------------------------------------------------

const dressTable = (k: Kit) => {
  const table = k.table!
  k.batch(() => {
    const on = (x: number, z: number, ry = 0) => spot(table, x, 0.803, z, ry)
    // A vice bolted to the far corner, side on, so that its jaws and screw show.
    {
      const {o, fine} = on(-0.99, -0.95, PI / 2 - 0.35)
      block(k, 0.15, 0.03, 0.13, C.teal, 0, 0.016, 0, o)
      k.cyl(0.04, 0.05, 0.05, C.teal, 0, 0.055, 0, o)
      block(k, 0.13, 0.08, 0.06, C.teal, 0, 0.115, -0.035, o)
      block(k, 0.13, 0.08, 0.04, C.teal, 0, 0.115, 0.055, o)
      for (const z of [-0.002, 0.032]) k.box(0.12, 0.028, 0.008, C.steel, 0, 0.145, z, fine)
      k.limb([0, 0.095, 0.05], [0, 0.095, 0.15], 0.012, C.steel, fine)
      k.limb([0, 0.045, 0.15], [0, 0.145, 0.15], 0.007, C.brass, fine)
    }
    // An oil can at the other end.
    {
      const {o, fine} = on(1.12, -0.6, 0.4)
      k.add(loft([[0, 0.05, 0.05], [0.05, 0.05, 0.05], [0.09, 0.018, 0.018]], {power: 2, seg: 20}), C.copper, 0, 0, 0, o)
      k.limb([0, 0.09, 0], [0.05, 0.19, 0], 0.006, C.copper, fine)
      k.add(new THREE.TorusGeometry(0.03, 0.006, 8, 16), C.brass, -0.055, 0.045, 0, fine)
    }
    jar(C.steel, k, table, -1.13, 0.802, -0.62, 0, 0.95)
    jar(C.copper, k, table, -1.1, 0.802, -0.78, 1, 0.95)
    // A coil of copper wire.
    for (let i = 0; i < 3; i++) k.add(new THREE.TorusGeometry(0.065 - (i % 2) * 0.004, 0.011, 8, 26), C.copper, 1.1, 0.814 + i * 0.018, -0.26, {parent: table, rx: PI / 2, line: 0.4, cast: i === 1})
    // The watch being mended, with its back off, and the driver for it.
    {
      const {g, o, fine, flat} = on(0.7, 0.05, -0.3)
      k.cyl(0.062, 0.062, 0.018, C.brass, 0, 0.01, 0, {...o, line: 0.4, seg: 28})
      k.cyl(0.053, 0.053, 0.004, C.deep, 0, 0.019, 0, {...flat, seg: 28})
      const wheels: [number, number, number, number, Col][] = [[-0.017, 0.012, 0.026, 14, C.copper], [0.022, 0.018, 0.017, 10, C.steel], [0.012, -0.024, 0.02, 12, C.brass]]
      for (const [x, z, r, teeth, c] of wheels) {
        const small = k.add(cog(r * 8, teeth, r * 2, 0.02), c, x, 0.022, z, {parent: g, rx: -PI / 2, outline: false, cast: false})
        small.scale.set(0.125, 0.125, 0.125)
      }
      k.add(new THREE.TorusGeometry(0.014, 0.004, 8, 16), C.brass, 0, 0.012, -0.075, {...fine, rx: PI / 2})
      const tool = new THREE.Group()
      tool.position.set(0.13, 0.016, 0.03)
      tool.rotation.set(PI / 2, 0, -0.35)
      g.add(tool)
      screwdriver(k, {parent: tool, line: 0.4}, C.red)
      k.cyl(0.055, 0.055, 0.007, C.brass, 0.02, 0.005, 0.15, {...o, line: 0.4, seg: 26})
    }
    mug(k, table, 1.08, 0.802, 0.18, -0.5, 1.05)
    // A spanner and two loose nuts at the player's left hand.
    {
      const {g, fine} = on(-1.04, 0.2, 0.5)
      const tool = new THREE.Group()
      tool.rotation.x = -PI / 2
      g.add(tool)
      spanner(k, {parent: tool, line: 0.4})
      for (const [x, z] of [[0.09, 0.04], [0.12, -0.02]]) k.cyl(0.016, 0.016, 0.012, C.brass, x, 0.007, z, {...fine, seg: 6})
    }
    // The ink line where the round things stand on the bench.
    for (const [x, z, r] of [[1.08, 0.18, 0.04], [1.12, -0.6, 0.05], [-1.13, -0.62, 0.0475], [-1.1, -0.78, 0.0475]]) k.foot(r, x, 0.8, z, {parent: table, line: 0.5})
    // Plates that hold the rail together where it has split.
    for (const [x, ry] of [[-0.62, 0], [0.98, 0]] as const) {
      const {o, flat} = spot(table, x, 0, 0.55, ry)
      block(k, 0.2, 0.072, 0.012, C.steel, 0, 0.787, 0.01, {...o, line: 0.5, cast: false})
      for (const i of [-1, 1]) for (const j of [-1, 1]) bead(k, 0.008, C.brass, i * 0.08, 0.787 + j * 0.022, 0.017, flat)
    }
  }, table)
  // Steam from the mug.
  k.particles(9, '#fff2dc', 0.09, [1.08, 1.02, 0.18], [0.05, 0.22, 0.05], [0, 0.05, 0], {sway: 0.02, opacity: 0.22, sprite: 'puff'})
}

const dressDealer = (k: Kit) => {
  const {body, head, arms} = k.dealer!
  k.batch(() => {
    const front = chestOf(k.def.dealer)
    const o: Opt = {parent: body, line: 0.5, cast: false}
    // A leather apron over everything, with a pocket of tools.
    k.add(drape(front, [[0.76, -0.17, 0.17], [1.02, -0.165, 0.165], [1.1, -0.13, 0.13], [1.23, -0.105, 0.105]], 0.034, 0.012), C.leather, 0, 0, 0, o)
    k.add(drape(front, [[1.205, -0.107, 0.107], [1.23, -0.105, 0.105]], 0.037, 0.01), C.copper, 0, 0, 0, {...o, line: 0.35})
    k.add(drape(front, [[0.88, -0.1, 0.1], [1.03, -0.105, 0.105]], 0.042, 0.012), '#96602f', 0, 0, 0, {...o, line: 0.4})
    k.box(0.004, 0.14, 0.004, C.dark, 0.01, 0.955, front(0, 0.955) + 0.045, {...o, outline: false})
    for (const s of [-1, 1]) {
      // Flat straps that lie clear of the collar and go over the shoulders to the back.
      const over = (at: THREE.Vector3) => {
        const up = Math.min(1, Math.max(0, (at.y - 1.31) / 0.1))
        return new THREE.Vector3(s * 0.25 * up, up, 1 - up)
      }
      k.add(ribbon([[s * 0.092, 1.215, front(0.092, 1.215) + 0.044], [s * 0.114, 1.31, front(0.114, 1.31) + 0.043], [s * 0.134, 1.375, front(0.134, 1.375) + 0.036], [s * 0.144, 1.425, 0.01], [s * 0.144, 1.39, -0.07]], [0.012, 0.012, 0.012, 0.012, 0.012], over, {thick: 0.006}), C.leather, 0, 0, 0, o)
      bead(k, 0.014, C.brass, s * 0.09, 1.215, front(0.09, 1.215) + 0.05, {...o, line: 0.35})
    }
    // The lit dial on the breast gets a rim that lies over the edge of the lapel, so the two do not cut each other.
    const dial = {x: -0.176, y: 1.2, z: front(0.176, 1.2) + 0.026}
    k.cyl(0.026, 0.026, 0.008, C.brass, dial.x, dial.y, dial.z, {...o, rx: PI / 2, line: 0.4, seg: 22})
    k.cyl(0.018, 0.018, 0.01, k.glow(MINT, 1.6), dial.x, dial.y, dial.z + 0.001, {...o, rx: PI / 2, outline: false, seg: 18})
    const z = front(0, 1.03) + 0.032
    k.limb([-0.07, 1, z], [-0.075, 1.085, z], 0.011, C.red, {...o, line: 0.4})
    k.limb([-0.035, 1, z], [-0.032, 1.1, z], 0.007, C.brass, {...o, line: 0.4})
    block(k, 0.03, 0.09, 0.01, C.steel, 0.055, 1.06, z, {...o, line: 0.4, rz: -0.1})
  }, body)

  k.batch(() => {
    const o: Opt = {parent: head, line: 0.45, cast: false}
    // A plate over an old dent, in the metal that was to hand.
    patch(k, {parent: head, rx: -0.6}, -0.072, 0.114, 0.13, 0.088, 0.044, C.teal, -0.06)
    // A jeweller's loupe on an arm, over one eye.
    k.add(new THREE.TorusGeometry(0.043, 0.0095, 10, 28), C.brass, 0.056, 0.034, 0.172, o)
    k.add(new THREE.TorusGeometry(0.035, 0.005, 8, 28), C.iron, 0.056, 0.034, 0.182, {...o, outline: false})
    k.add(tube([[0.098, 0.044, 0.17], [0.15, 0.07, 0.15], [0.172, 0.055, 0.06], [0.17, 0.03, 0]], [0.006, 0.006, 0.006, 0.006], 8), C.brass, 0, 0, 0, o)
    // One ear was lost, and an ear trumpet took its place.
    const horn = new THREE.Group()
    horn.position.set(-0.17, 0.025, 0)
    horn.rotation.set(0.35, 0, 1.05)
    head.add(horn)
    k.add(loft([[0, 0.02, 0.02], [0.045, 0.024, 0.024], [0.09, 0.045, 0.045], [0.12, 0.08, 0.08]], {power: 2, seg: 22}), C.brass, 0, 0, 0, {parent: horn, line: 0.6})
    k.cyl(0.068, 0.068, 0.004, C.dark, 0, 0.121, 0, {parent: horn, outline: false, cast: false, seg: 20})
    // Wire wound round the mended aerial.
    for (let i = 0; i < 4; i++) k.add(new THREE.TorusGeometry(0.011, 0.004, 6, 12), C.copper, 0.075, 0.172 + i * 0.011, 0, {...o, rx: PI / 2 + 0.2, outline: false})
  }, head)

  k.batch(() => {
    const o: Opt = {parent: arms, line: 0.55}
    // A shoulder plate from some other machine, and tape round the other forearm.
    k.add(new THREE.SphereGeometry(0.099, 22, 10, 0, PI * 2, 0, PI * 0.5), C.steel, 0.27, 1.305, 0, {...o, rz: -0.5, line: 0.7})
    for (const [x, y, z] of [[0.24, 1.36, 0.075], [0.315, 1.32, 0.075]]) bead(k, 0.01, C.brass, x, y, z, {...o, line: 0.35, cast: false})
    for (const t of [0, 1, 2]) {
      const ring = k.cyl(0.055, 0.055, 0.03, t === 1 ? C.red : C.cream, -0.45, 0.922 - t * 0.0075, 0.5 + t * 0.035, {...o, line: 0.35, cast: false})
      ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, -0.21, 1).normalize())
    }
  }, arms)
}

/** The one bulb: an enamel shade on a cloth cord. It hangs just inside the resting view. */
const hangLamp = (k: Kit) => {
  const [x, y, z] = LAMP
  const lamp = new THREE.Group()
  lamp.position.set(x, HIGH, z)
  k.root.add(lamp)
  const at = (h: number) => h - HIGH
  k.batch(() => {
    const o: Opt = {parent: lamp, cast: false, line: 0.6}
    const side: [number, number][] = [[0.21, 0.02], [0.2, 0.045], [0.14, 0.11], [0.06, 0.15], [0.045, 0.2], [0, 0.205]]
    const profile = side.map(([r, h]) => new THREE.Vector2(r, h))
    k.add(new THREE.LatheGeometry(profile, 32), '#358a92', 0, at(y), 0, o)
    // The inside of the shade, lit by the bulb.
    const inner = k.glow('#ffd792', 1.05)
    inner.side = THREE.BackSide
    k.add(new THREE.LatheGeometry(profile.slice(0, 4), 32), inner, 0, at(y) - 0.003, 0, {...o, outline: false})
    k.add(new THREE.TorusGeometry(0.21, 0.009, 8, 40), C.brass, 0, at(y) + 0.02, 0, {...o, rx: PI / 2, line: 0.5})
    k.cyl(0.03, 0.03, 0.06, C.brass, 0, at(y) + 0.09, 0, o)
    k.cyl(0.009, 0.009, HIGH - y - 0.2, C.red, 0, (at(y) + 0.2) / 2, 0, {...o, seg: 8, line: 0.4})
    k.add(loft([[-0.055, 0.02, 0.02], [-0.03, 0.046, 0.046], [0.01, 0.05, 0.05], [0.07, 0.022, 0.022]], {power: 2, seg: 20}), k.glow('#ffe2a8', 2.4), 0, at(y), 0, {...o, outline: false})
  }, lamp)

  // A drawn picture has flat pools of light. So the lamp fades gently, just enough
  // to leave the corners a tone below the bench, and its shade cuts it off cleanly.
  const key = k.keyLight as THREE.SpotLight
  key.decay = 0.8
  key.angle = 1.36
  key.penumbra = 0.03
  key.target.position.set(x - 0.25, y - 1, z - 0.12)
  // The cone is wide, so its shadows need more detail to stay sharp on the walls.
  key.shadow.mapSize.set(4096, 4096)
  // What the pale shade and the table throw back, up to the ceiling and round the walls.
  const spill = k.point('#ffcf94', 0.5, x, y - 0.05, z, 9)
  spill.decay = 0
  // A draught swings it a little, and every shadow in the room with it.
  const swing = new THREE.Vector3()
  k.tick(time => {
    lamp.rotation.set(Math.sin(time * 0.9) * 0.012, 0, Math.sin(time * 0.7 + 1) * 0.016)
    swing.set(0, y - HIGH, 0).applyEuler(lamp.rotation).add(lamp.position)
    key.position.copy(swing)
  })
}

/** A desk fan, turning. */
const fan = (k: Kit, x: number, y: number, z: number, ry: number) => {
  const {g, o, fine} = spot(k.root, x, y, z, ry)
  const blades = new THREE.Group()
  blades.position.set(0, 0.27, 0.02)
  g.add(blades)
  k.batch(() => {
    k.cyl(0.08, 0.1, 0.03, C.teal, 0, 0.016, 0, o)
    k.cyl(0.014, 0.018, 0.2, C.brass, 0, 0.12, -0.03, fine)
    k.cyl(0.045, 0.045, 0.1, C.teal, 0, 0.27, -0.04, {...o, rx: PI / 2})
    for (const [r, dz] of [[0.16, 0.05], [0.165, 0], [0.1, 0.06]]) k.add(new THREE.TorusGeometry(r, 0.005, 6, 32), C.brass, 0, 0.27, dz, fine)
    for (let i = 0; i < 6; i++) k.box(0.005, 0.32, 0.004, C.brass, 0, 0.27, 0.058, {...fine, rz: (i * PI) / 6, outline: false})
  }, g)
  k.batch(() => {
    for (let i = 0; i < 4; i++) {
      const a = (i * PI) / 2
      k.ball(1, C.copper, Math.cos(a) * 0.075, Math.sin(a) * 0.075, 0, {parent: blades, rz: a, line: 0.4, cast: false}).scale.set(0.065, 0.04, 0.008)
    }
  }, blades)
  k.tick((_, delta) => (blades.rotation.z -= delta * 5))
}

/** The bench top: worn planks, and a cutting mat to deal on. Drawn in millimetres. */
const paintBench = (c: CanvasRenderingContext2D) => {
  c.lineCap = 'round'
  for (let y = -1100, i = 0; y < 500; y += 170, i++) {
    c.fillStyle = i % 2 ? '#a9713f' : '#b87d47'
    c.fillRect(-1250, y, 2500, 170)
    c.fillStyle = '#5f3a20'
    c.fillRect(-1250, y, 2500, 6)
  }
  c.strokeStyle = '#8a5a30'
  c.lineWidth = 4
  for (let i = 0; i < 46; i++) {
    const [x, y] = [-1200 + ((i * 397) % 2200), -1060 + ((i * 263) % 1500)]
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(x + 120 + ((i * 71) % 180), y + 4)
    c.stroke()
  }
  // The ring a mug left.
  c.strokeStyle = '#6b4022'
  c.lineWidth = 7
  c.beginPath()
  c.arc(1100, 330, 44, 0.4, 5.6)
  c.stroke()

  const [x, y, w, h] = [-980, -900, 1960, 1240]
  c.fillStyle = '#1c4650'
  c.beginPath()
  c.roundRect(x, y, w, h, 40)
  c.fill()
  c.fillStyle = '#2a6a75'
  c.beginPath()
  c.roundRect(x + 14, y + 14, w - 28, h - 28, 28)
  c.fill()
  for (let i = 0; i <= 36; i++) {
    const major = i % 4 === 2
    c.fillStyle = major ? '#4a8c95' : '#367984'
    c.fillRect(-900 + i * 50 - 1.5, y + 60, major ? 4 : 3, h - 120)
    if (i <= 22) c.fillRect(-900, y + 60 + i * 50.9, 1800, major ? 4 : 3)
    // A ruler along the player's edge.
    c.fillStyle = '#e4cf98'
    c.fillRect(-900 + i * 50 - 2, 310 - (major ? 34 : 18), 4, major ? 34 : 18)
  }
  // Old cuts, and a square of canvas sewn over the worst one.
  c.strokeStyle = '#1f525c'
  c.lineWidth = 5
  for (const [x1, y1, x2, y2] of [[500, 60, 640, 230], [-420, 210, -300, 120], [-930, 230, -820, 90], [840, -160, 930, -60]]) {
    c.beginPath()
    c.moveTo(x1, y1)
    c.lineTo(x2, y2)
    c.stroke()
  }
  c.save()
  c.translate(800, 215)
  c.rotate(-0.12)
  c.fillStyle = '#b5653a'
  c.fillRect(-75, -50, 150, 100)
  c.strokeStyle = '#f0d9a4'
  c.setLineDash([14, 12])
  c.strokeRect(-64, -39, 128, 78)
  c.restore()
}

/** A gear with a spanner across it. */
const paintBack = (c: CanvasRenderingContext2D) => {
  for (let i = 0; i < 10; i++) {
    c.save()
    c.rotate((i / 10) * PI * 2)
    c.fillRect(-20, -148, 40, 40)
    c.restore()
  }
  c.lineWidth = 26
  c.beginPath()
  c.arc(0, 0, 104, 0, PI * 2)
  c.stroke()
  c.lineWidth = 12
  c.beginPath()
  for (let i = 0; i <= 6; i++) c.lineTo(Math.cos((i / 6) * PI * 2) * 44, Math.sin((i / 6) * PI * 2) * 44)
  c.stroke()
  for (const s of [-1, 1]) for (const x of [-100, 100]) (c.beginPath(), c.arc(x, s * 205, 13, 0, PI * 2), c.fill())
}

export const salvageWorkshop: SceneDef = {
  ...base,
  name: 'Salvage Workshop',
  mood: 'One bulb over a bench in a room full of mended things. Cosy and cluttered.',
  sky: ['#120e0a', '#1a140e', '#221810'],
  fog: ['#1c2a28', 0.02],
  hemi: ['#a3b4ac', '#8a6242', 0.7],
  key: {color: '#ffdfae', power: 2.78, pos: LAMP, spot: true},
  bloom: [0.35, 0.5, 1],
  floor: 0.24,
  exposure: 1.12,
  outline: ['#20130e', 0.011],
  table: {
    shape: 'rect', felt: '#b07842', rim: '#b8693a', leg: '#2f646c', line: '#f0dba6', trim: C.brass, studs: C.brass,
    chips: ['#c8653a', '#2f8792', '#e0a83c', '#eadcb8', '#3a3f44'], chipMark: '#f4e8c8', shoe: '#4a3426', tray: '#7d4a2a',
    paint: paintBench,
  },
  dealer: {
    head: 'robot', hat: 'none', expression: 'warm', outfit: 'vest', neck: 'scarf',
    skin: '#d07c46', shell: '#d07c46', cloth: '#d0a350', accent: '#b8432c', hair: '#3a2a20', eye: MINT, shirt: '#eadcb8', metal: C.brass,
  },
  cardBack: '#2f7c86',
  cardArt: paintBack,
  build: k => {
    k.batch(() => {
      room(k)
      backWall(k)
      leftWall(k)
      rightWall(k)
      middleOfRoom(k)
    })
    clockwork(k)
    fan(k, -2.75, 0.925, 0.85, PI / 2 - 0.3)
    dressTable(k)
    dressDealer(k)
    hangLamp(k)
    // Three small glows that belong to things on the shelves: the two screens, the valves and the moon.
    k.point('#5fe0cc', 0.7, -2.5, 1.3, -2.5, 2.2).decay = 0.4
    k.point('#7fa6f0', 1, 2.5, 1.9, -1.5, 2.6).decay = 0.4
    k.point('#ff9a4a', 0.8, 2.5, 1.2, -0.75, 1.8).decay = 0.4
    // Dust, only where the lamp catches it.
    k.particles(70, '#ffe6b8', 0.012, [0.5, 1.4, -1], [2.2, 1.1, 1.2], [0.01, -0.015, 0], {sway: 0.04, add: true, opacity: 0.6})
  },
}
