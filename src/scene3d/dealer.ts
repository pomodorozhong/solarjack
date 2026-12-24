// The dealer: a body that breathes, arms resting on the table, and one of five
// heads with its own face. Everything that keeps still within its part is merged.

import * as THREE from 'three'
import type {Col, DealerDef, Expression, Kit, Vec} from './kit.ts'
import {DEALER_Z, TOP} from './layout.ts'
import {contrast, drape, frontOf, loft, ribbon, sweep, tint, tube, type Front, type Hem, type Ring} from './shapes.ts'

const {PI} = Math

/** A little figure: `tilt` lifts the inner ends of the brows, `lid` lowers the eyelids, `smile` bends the mouth. */
type Look = {lift: number; tilt: number; lid: number; smile: number; wide: number; open?: boolean; skew?: number}

const LOOKS: Record<Expression, Look> = {
  warm: {lift: 0.004, tilt: 0.3, lid: 0.1, smile: 1, wide: 0.044},
  grin: {lift: 0.01, tilt: 0.3, lid: 0, smile: 1.2, wide: 0.05, open: true},
  calm: {lift: 0, tilt: 0.16, lid: 0.32, smile: 0.45, wide: 0.036},
  stern: {lift: -0.012, tilt: -0.34, lid: 0.26, smile: -0.5, wide: 0.038},
  sly: {lift: 0.002, tilt: -0.1, lid: 0.36, smile: 0.9, wide: 0.042, skew: 0.5},
  weary: {lift: 0, tilt: 0.62, lid: 0.42, smile: -0.15, wide: 0.034},
}

/** Heights on the standing dealer, from the floor. */
const HEAD_Y = 1.665
/** The body's rings, in `k.dealer.body`. `chestOf` gives its front for a scene to lay clothes on. */
export const CHEST: Ring[] = [
  [0.4, 0.2, 0.135],
  [0.75, 0.188, 0.126],
  [0.95, 0.196, 0.13],
  [1.15, 0.236, 0.15, 0.006],
  [1.28, 0.25, 0.142, 0.002],
  [1.37, 0.198, 0.112, -0.004],
  [1.42, 0.12, 0.088, -0.004],
  [1.46, 0.074, 0.07],
]

/** The head's rings, in `k.dealer.head`, for human and masked dealers. `faceOf` gives its front. */
export const SKULL: Ring[] = [
  [-0.182, 0.028, 0.03, 0.03],
  [-0.172, 0.062, 0.07, 0.02],
  [-0.12, 0.118, 0.126, 0.008],
  [-0.05, 0.151, 0.154],
  [0.03, 0.161, 0.163],
  [0.1, 0.146, 0.152, -0.004],
  [0.15, 0.1, 0.108, -0.008],
  [0.176, 0.036, 0.04, -0.01],
]

/** How far forward the chest is at a point. A robot's is squarer. */
export const chestOf = (d: DealerDef): Front => frontOf(CHEST, d.head === 'robot' ? 3.4 : 2.5)
/** How far forward the face is at a point. */
export const faceOf = (): Front => frontOf(SKULL, 2.2)

const EYE = {x: 0.061, y: 0.006}

/** Shuts the eyes for a moment every few seconds, sometimes twice. Each part comes with its height when shut, where 1 is open and 0 is gone. */
const blinker = (k: Kit, parts: [part: THREE.Object3D, shut: number][]) =>
  k.tick(time => {
    const beat = time % 7.3
    const near = Math.max(0, ...[2.1, 5.6, 5.95].map(at => 1 - Math.abs(beat - at) / 0.09))
    for (const [part, shut] of parts) {
      const height = 1 - (1 - shut) * Math.min(1, near * 1.6)
      // Something flat still shows as a broken thread, and a height of exactly 0 has no right way up.
      part.visible = height !== 0
      part.scale.y = height || 0.01
    }
  })

export const buildDealer = (k: Kit, d: DealerDef) => {
  // The body breathes and carries the head. The arms stay put, so the hands never leave the table.
  const body = new THREE.Group()
  const arms = new THREE.Group()
  const head = new THREE.Group()
  const eyes = new THREE.Group()
  body.position.z = arms.position.z = DEALER_Z
  head.position.set(0, HEAD_Y, 0.02)
  head.scale.setScalar(1.1)
  head.add(eyes)
  body.add(head)
  k.root.add(body, arms)
  k.dealer = {body, head, arms, eyes}

  k.batch(() => buildBody(k, d, body), body)
  buildArms(k, d, arms)
  k.batch(() => {
    buildHead(k, d, head, eyes)
    buildHat(k, d, head)
  }, head)

  // Slow idle: breathing, a glance between the cards and the player, a tilt of the head.
  k.tick(time => {
    body.position.y = Math.sin(time * 1.4) * 0.004
    body.rotation.z = Math.sin(time * 0.31) * 0.012
    head.rotation.y = Math.sin(time * 0.37) * 0.2
    head.rotation.x = 0.05 + Math.sin(time * 0.53) * 0.06
    head.rotation.z = Math.sin(time * 0.29 + 1) * 0.045
  })
}

// --- Body --------------------------------------------------------------------

const outfitOf = (d: DealerDef) => d.outfit ?? (d.head === 'diver' ? 'coat' : 'vest')

const buildBody = (k: Kit, d: DealerDef, body: THREE.Group) => {
  const outfit = outfitOf(d)
  const robot = d.head === 'robot'
  const power = robot ? 3.4 : 2.5
  const front = chestOf(d)
  const o = {parent: body}
  // Cloth lies on the body, so it needs no shadow of its own.
  const on = {...o, cast: false, line: 0.45}
  const small = {...on, line: 0.35}
  const shirt = d.shirt ?? '#f2ece0'
  const metal = d.metal ?? '#d9b45a'
  const lapel = contrast(d.cloth, 0.32)
  const tie = d.tie ?? d.accent
  // Each layer is a thin sheet that hangs clear of the one below. A thick one would reach down into it and take its own outline along.
  const lay = (hems: Hem[], c: Col, lift: number, line = 0.45, under = front) =>
    k.add(drape(under, hems, lift, Math.max(0.003, Math.min(0.004, lift - 0.005))), c, 0, 0, 0, {...on, line})
  const both = (hems: Hem[], c: Col, lift: number, line = 0.45) => {
    lay(hems, c, lift, line)
    lay(hems.map(([y, left, right]) => [y, -right, -left]), c, lift, line)
  }

  k.add(loft(CHEST, {power}), d.cloth, 0, 0, 0, o)
  k.add(loft([[0.02, 0.17, 0.12], [0.42, 0.185, 0.125]], {power: 3}), contrast(d.cloth, 0.45), 0, 0, 0, {...o, line: 0.6})
  // The neck.
  const skin = robot ? contrast(d.shell ?? d.skin, 0.6) : d.head === 'human' ? d.skin : contrast(d.cloth, 0.45)
  k.add(loft([[1.42, 0.058, 0.058], [1.5, 0.056, 0.056], [1.58, 0.06, 0.06]], {power: 2}), skin, 0, 0, 0.004, {...o, line: 0.6})
  if (robot) for (let i = 0; i < 3; i++) k.add(new THREE.TorusGeometry(0.062, 0.009, 8, 20), skin, 0, 1.47 + i * 0.024, 0.004, {...small, rx: PI / 2})

  if (outfit === 'vest') {
    // The waistcoat, the shirt in its opening, and the jacket's lapels over both.
    lay([[0.78, -0.125, 0.125], [1.0, -0.115, 0.115], [1.2, -0.12, 0.12], [1.36, -0.09, 0.09]], d.accent, 0.006)
    lay([[1.1, -0.004, 0.004], [1.25, -0.045, 0.045], [1.4, -0.075, 0.075]], shirt, 0.013, 0.45)
    both([[0.84, 0.116, 0.122], [1.0, 0.1, 0.135], [1.2, 0.082, 0.16], [1.268, 0.078, 0.165]], lapel, 0.02, 0.6)
    // The collar lies over the top of the lapel, which draws the notch.
    both([[1.262, 0.077, 0.142], [1.34, 0.066, 0.13], [1.41, 0.05, 0.085]], lapel, 0.0305, 0.6)
    for (let i = 0; i < 3; i++) k.ball(0.0125, metal, 0, 1.055 - i * 0.075, front(0, 1.055 - i * 0.075) + 0.007, small).scale.z = 0.6
    // A folded square in the breast pocket.
    lay([[1.172, 0.176, 0.206], [1.2, 0.182, 0.194]], d.accent, 0.008, 0.35)
  } else if (outfit === 'coat') {
    // A uniform coat, buttoned across, with shoulder straps and a belt.
    lay([[0.74, -0.09, 0.13], [1.0, -0.09, 0.125], [1.22, -0.11, 0.14], [1.33, -0.1, 0.12]], d.cloth, 0.01)
    both([[1.19, 0.07, 0.155], [1.27, 0.05, 0.165], [1.4, 0.035, 0.085]], lapel, 0.0225, 0.55)
    lay([[1.24, -0.004, 0.004], [1.41, -0.055, 0.055]], shirt, 0.0155, 0.45)
    for (const x of [-0.055, 0.085]) {
      for (let i = 0; i < 4; i++) k.ball(0.014, metal, x, 1.15 - i * 0.078, front(x, 1.15 - i * 0.078) + 0.014, small).scale.z = 0.6
    }
    for (const side of [-1, 1]) {
      k.rbox(0.1, 0.018, 0.075, d.accent, side * 0.205, 1.382, 0, {...on, rz: side * -0.5})
      k.ball(0.011, metal, side * 0.17, 1.408, 0, small)
    }
    k.add(loft([[0.9, 0.208, 0.15], [0.955, 0.212, 0.154]], {power}), d.accent, 0, 0, 0, on)
    k.rbox(0.06, 0.055, 0.02, metal, 0.01, 0.928, 0.156, small)
  } else {
    // A robe: its long edges cross on the chest, left over right, with a pale collar inside and a sash below.
    if (d.hat !== 'hood') {
      // The lower strip sinks to the body and ends out of sight beneath the upper one. A hood's cape covers both this and the shirt.
      const beneath: Front = (x, y) => front(x, y) - 0.01 * Math.min(1, Math.max(0, (1.27 - y) / 0.05))
      lay([[1.2, -0.004, 0.004], [1.42, -0.06, 0.06]], shirt, 0.008, 0.4)
      lay([[1.205, -0.014, 0.008], [1.25, -0.04, 0.012], [1.42, -0.102, -0.05]], d.accent, 0.015, 0.6, beneath)
    }
    // The upper strip sinks to the body too, to pass under the sash.
    const tucked: Front = (x, y) => front(x, y) - 0.026 * Math.max(0, (1.07 - y) / 0.07) ** 2
    lay([[0.98, -0.112, -0.06], [1.08, -0.0752, -0.0232], [1.42, 0.05, 0.102]], d.accent, 0.024, 0.6, tucked)
    k.add(loft([[0.84, 0.198, 0.137], [0.92, 0.206, 0.144], [1.0, 0.208, 0.143]], {power}), contrast(d.accent, 0.4), 0, 0, 0, on)
    k.add(loft([[0.905, 0.21, 0.148], [0.93, 0.21, 0.148]], {power}), d.accent, 0, 0, 0, small)
  }

  if (robot) {
    // A lit dial on the breast. Its case is deep enough to stand clear of a lapel, whose edge runs behind it.
    const [x, y] = [-0.173, 1.2]
    const deep = outfit === 'robe' ? 0.012 : 0.028
    const back = front(x, y) - 0.006
    k.cyl(0.024, 0.024, deep + 0.006, skin, x, y, back + (deep + 0.006) / 2, {...small, rx: PI / 2, seg: 20})
    k.cyl(0.0165, 0.0165, 0.004, k.glow(d.eye, 1.6), x, y, front(x, y) + deep - 0.001, {...o, rx: PI / 2, seg: 18, outline: false, cast: false})
  }

  // The collar, and what is worn at it.
  const neck = d.neck ?? (outfit === 'vest' ? 'bow' : 'none')
  const high = front(0, 1.4)
  if (outfit !== 'robe') {
    k.add(loft([[1.395, 0.1, 0.09], [1.455, 0.082, 0.082]], {power: 2, open: true}), outfit === 'coat' ? d.accent : shirt, 0, 0, 0.004, {...on, line: 0.4})
    if (outfit === 'vest') both([[1.332, 0.047, 0.051], [1.4, 0.012, 0.072]], shirt, 0.021, 0.35)
  }
  if (neck === 'bow') {
    const y = 1.397
    for (const side of [-1, 1]) {
      k.add(tube([[side * 0.006, y, high + 0.026], [side * 0.03, y, high + 0.028], [side * 0.058, y, high + 0.018]], [0.011, 0.021, 0.029], 10), tie, 0, 0, 0, {...on, line: 0.4})
    }
    k.rbox(0.024, 0.032, 0.026, contrast(tie, 0.35), 0, y, high + 0.03, small)
  } else if (neck === 'tie') {
    lay([[1.02, -0.006, 0.006], [1.06, -0.032, 0.032], [1.36, -0.016, 0.016]], tie, 0.022, 0.5)
    k.add(loft([[1.355, 0.014, 0.012], [1.395, 0.023, 0.016]], {power: 3, seg: 14}), contrast(tie, 0.25), 0, 0, high + 0.022, small)
  } else if (neck === 'scarf') {
    k.add(new THREE.TorusGeometry(0.086, 0.034, 10, 26), tie, 0, 1.43, 0.012, {...o, rx: PI / 2 + 0.18, line: 0.6})
    // The hanging end: a flat strip with a fold down it and a fringe.
    const hang = (across: number, y: number, clear: number): Vec => {
      const x = 0.056 + (1.41 - y) * 0.13
      return [x + across, y, front(x, y) + clear + 0.009]
    }
    const [end, out]: [number, Vec] = [1.19, [0.28, 0.1, 1]]
    k.add(ribbon([[0.05, 1.415, high + 0.026], hang(0, 1.33, 0.05), hang(0, 1.25, 0.05), hang(0, end, 0.05)], [0.026, 0.032, 0.039, 0.046], out, {thick: 0.009}), tie, 0, 0, 0, {...on, line: 0.55})
    const fold = contrast(tie, 0.42)
    k.add(ribbon([hang(0.004, 1.375, 0.057), hang(0.01, 1.29, 0.0595), hang(0.012, end + 0.03, 0.0585)], [0.0015, 0.003, 0.0012], out, {thick: 0.002, round: true}), fold, 0, 0, 0, {...on, outline: false})
    for (let i = 0; i < 6; i++) {
      const x = (i - 2.5) * 0.0155
      k.add(tube([hang(x, end + 0.004, 0.05 - x * 0.28), hang(x * 1.12, end - 0.034, 0.048 - x * 0.28)], [0.0062, 0.0048], 6, 2), i % 2 ? tie : fold, 0, 0, 0, {...on, line: 0.3})
    }
  }

  if (d.head === 'diver') {
    // The brass collar the helmet bolts on to.
    const brass = d.shell ?? '#c08a3a'
    k.add(loft([[1.3, 0.222, 0.165], [1.345, 0.225, 0.165], [1.4, 0.18, 0.15], [1.47, 0.15, 0.145]], {power: 2.2}), brass, 0, 0, 0.004, {...o, line: 0.7})
    for (let i = 0; i < 7; i++) {
      const a = PI * (0.14 + (i / 6) * 0.72)
      k.ball(0.013, contrast(brass, 0.4), Math.cos(a) * 0.222, 1.335, Math.sin(a) * 0.167 + 0.004, small)
    }
  }
  if (d.hat === 'hood') {
    // The hood's shoulder cape. It hangs clear over both sleeves, lower at the sides than in front, with a border along the hem.
    const cape = (rings: Ring[]) => {
      const geometry = loft(rings, {power: 2.5, seg: 40})
      const {position} = geometry.attributes
      for (let i = 0; i < position.count; i++) {
        const y = position.getY(i)
        position.setY(i, y - 0.055 * Math.min(1, Math.abs(position.getX(i)) / 0.37) ** 2 * Math.min(1, Math.max(0, (1.42 - y) / 0.16)))
      }
      geometry.computeVertexNormals()
      return geometry
    }
    k.add(cape([[1.25, 0.422, 0.176], [1.3, 0.388, 0.173], [1.35, 0.334, 0.163], [1.4, 0.225, 0.146], [1.45, 0.15, 0.13], [1.5, 0.13, 0.125, -0.01]]), d.cloth, 0, 0, 0, {...o, line: 0.8})
    k.add(cape([[1.246, 0.428, 0.181], [1.264, 0.421, 0.18]]), d.hem ?? contrast(d.cloth, 0.28), 0, 0, 0, {...on, line: 0.5})
    // Looking down at an overhang, its outline is lost behind what it hangs over. Draw the line under the hem as a band.
    k.add(cape([[1.247 - k.def.outline[1] * 0.8, 0.427, 0.18], [1.2465, 0.4275, 0.1805]]), k.glow(k.ink.color.getStyle(), 1), 0, 0, 0, {...o, outline: false, cast: false})
    k.ball(0.02, metal, 0, 1.385, 0.162, small)
  }
}

// --- Arms and hands ------------------------------------------------------------

const HAND: Vec = [0.435, TOP + 0.03, 0.8]

/** The line down the middle of a sleeve from shoulder to cuff, and how thick it is, in `k.dealer.arms`. Turn x round for the other arm. */
export const sleeveOf = (d: DealerDef): {path: Vec[]; radii: number[]} => {
  const path: Vec[] = [[0.15, 1.325, -0.01], [0.24, 1.29, 0], [0.335, 1.14, 0.07], [0.43, 1.0, 0.25]]
  return outfitOf(d) === 'robe'
    ? {path: [...path, [0.445, 0.945, 0.48], [0.442, 0.917, 0.66]], radii: [0.066, 0.082, 0.072, 0.066, 0.069, 0.075]}
    : {path: [...path, [0.445, 0.92, 0.5], [0.44, 0.88, 0.68]], radii: [0.066, 0.082, 0.072, 0.066, 0.056, 0.05]}
}

const buildArms = (k: Kit, d: DealerDef, arms: THREE.Group) => {
  const robot = d.head === 'robot'
  const outfit = outfitOf(d)
  const shell = d.shell ?? d.skin
  const joint = contrast(shell, 0.6)
  const skin = d.gloves ?? (robot ? shell : d.skin)
  const tap = new THREE.Group()
  arms.add(tap)

  const hand = (side: number, moving: THREE.Group | null) => {
    const g = new THREE.Group()
    g.position.set(side * HAND[0], HAND[1], HAND[2])
    g.rotation.y = side * -0.2
    arms.add(g)
    const o = {parent: g, line: 0.45}
    if (robot) k.rbox(0.088, 0.036, 0.09, skin, 0, 0.004, 0, o)
    else k.ball(1, skin, 0, 0, 0, o).scale.set(0.05, 0.027, 0.062)
    const finger = (i: number, parent: THREE.Object3D) => {
      const x = (i - 1.5) * 0.0235
      const reach = [0.94, 1.06, 1.02, 0.86][side > 0 ? i : 3 - i]
      const f = {...o, parent, cast: !moving || parent === g}
      if (robot) {
        k.rbox(0.018, 0.02, 0.04 * reach, skin, x * 1.05, 0.006, 0.066, f)
        k.rbox(0.017, 0.018, 0.036 * reach, skin, x * 1.1, -0.004, 0.066 + 0.038 * reach, {...f, rx: 0.4})
        k.ball(0.0105, joint, x * 1.05, 0.005, 0.044, {...f, outline: false})
      } else {
        k.add(tube([[x, 0.008, 0.03], [x * 1.12, 0.012, 0.03 + 0.042 * reach], [x * 1.2, -0.006, 0.03 + 0.078 * reach], [x * 1.22, -0.015, 0.03 + 0.092 * reach]], [0.013, 0.0135, 0.012, 0.0105], 10, 4), skin, 0, 0, 0, f)
      }
    }
    for (let i = 0; i < 4; i++) if (!moving || i > 1) finger(i, g)
    const thumb: Vec[] = [[-0.03, 0.002, -0.012], [-0.062, 0, 0.012], [-0.068, -0.01, 0.046]]
    k.add(tube(thumb.map(([x, y, z]) => [x * side, y, z]), [0.018, 0.0155, 0.012], 10, 4), skin, 0, 0, 0, o)
    if (moving) {
      moving.position.copy(g.position).add(new THREE.Vector3(0, 0.008, 0.03).applyEuler(g.rotation))
      moving.rotation.y = g.rotation.y
      const inner = new THREE.Group()
      inner.position.set(0, -0.008, -0.03)
      moving.add(inner)
      k.batch(() => {
        for (let i = 0; i < 2; i++) finger(i, inner)
      }, moving)
    }
  }

  k.batch(() => {
    const o = {parent: arms}
    for (const side of [-1, 1]) {
      const at = (points: Vec[]): Vec[] => points.map(([x, y, z]) => [x * side, y, z])
      if (robot) {
        // Shoulder, elbow and wrist joints with plated tubes between them.
        k.ball(0.082, shell, side * 0.262, 1.305, 0, o)
        k.add(tube(at([[0.29, 1.25, 0.03], [0.36, 1.12, 0.12], [0.43, 1.0, 0.24]]), [0.048, 0.05, 0.044]), shell, 0, 0, 0, o)
        k.cyl(0.052, 0.052, 0.1, joint, side * 0.452, 0.98, 0.29, {...o, rz: PI / 2, ry: side * 0.3, line: 0.7, seg: 18})
        k.cyl(0.026, 0.026, 0.108, skin, side * 0.452, 0.98, 0.29, {...o, rz: PI / 2, ry: side * 0.3, line: 0.4, seg: 14, cast: false})
        k.add(tube(at([[0.456, 0.955, 0.35], [0.45, 0.91, 0.54], [0.442, 0.875, 0.68]]), [0.04, 0.05, 0.04]), shell, 0, 0, 0, o)
        k.add(tube(at([[0.44, 0.868, 0.7], [0.437, 0.852, 0.75]]), [0.03, 0.027], 12), joint, 0, 0, 0, {...o, line: 0.5})
        continue
      }
      const wide = outfit === 'robe'
      const {path, radii} = sleeveOf(d)
      k.add(tube(at(path), radii, 16, 6, wide), d.cloth, 0, 0, 0, o)
      const down = new THREE.Vector3(0, -0.12, 1).normalize()
      const band = (z: number, y: number, r: number, h: number, c: Col, line = 0.45) => {
        const ring = k.cyl(r, r, h, c, side * 0.44, y, z, {...o, cast: false, seg: 22, line})
        ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), down)
      }
      if (wide) {
        // An open cuff that flares and tips towards the table, dark inside, with the forearm coming out of the middle.
        const cuff = (points: [number, number][], c: Col, opt: object) => {
          const ring = k.add(new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), 28), c, side * 0.442, 0.914, 0.648, {...o, cast: false, ...opt})
          ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, -0.2, 1).normalize())
        }
        cuff([[0.073, 0], [0.079, 0.002], [0.087, 0.062], [0.086, 0.066], [0.08, 0.066], [0.0785, 0.062]], d.accent, {line: 0.5})
        cuff([[0.079, 0.063], [0.068, 0.012], [0, 0.012]], contrast(d.accent, 0.68), {outline: false})
        k.add(tube(at([[0.442, 0.912, 0.66], [0.44, 0.887, 0.735], [0.436, 0.84, 0.788]]), [0.036, 0.0355, 0.031], 14), skin, 0, 0, 0, {...o, line: 0.45})
      } else {
        // The turned-back end of the sleeve, a shirt cuff showing past it, and a link.
        band(0.69, 0.879, 0.054, 0.05, outfit === 'coat' ? d.accent : contrast(d.cloth, 0.32))
        band(0.725, 0.872, 0.046, 0.04, d.shirt ?? '#f2ece0')
        k.ball(0.009, d.metal ?? '#d9b45a', side * 0.44, 0.93, 0.692, {...o, cast: false, line: 0.3})
        k.add(tube(at([[0.44, 0.862, 0.72], [0.436, 0.838, 0.785]]), [0.032, 0.03], 12), skin, 0, 0, 0, {...o, line: 0.45})
      }
    }
    hand(-1, null)
    hand(1, tap)
  }, arms)

  // Two fingers drum on the felt now and then.
  k.tick(time => {
    const beat = time % 6.1
    tap.rotation.x = beat < 1.2 ? -Math.max(0, Math.sin(beat * 15.7)) * 0.22 : 0
  })
}

// --- Heads -----------------------------------------------------------------------

const buildHead = (k: Kit, d: DealerDef, head: THREE.Group, eyes: THREE.Group) => {
  const o = {parent: head}
  const flat = {...o, outline: false, cast: false}
  const small = {...o, cast: false, line: 0.35}
  const look = LOOKS[d.expression ?? 'warm']
  const face = faceOf()
  eyes.position.y = EYE.y
  const inEyes = {parent: eyes, outline: false, cast: false}
  // The head is one batch, which would take the eyes into itself and leave the blink nothing to move.
  // So whatever blinks is batched again under its own group, both sides at once to save draws.
  const blinking = (make: (side: number) => void, group = eyes) => k.batch(() => [-1, 1].forEach(make), group)
  let blink: [THREE.Object3D, number][] = [[eyes, 0.14]]
  /** A flattened ball: eyes, cheeks, painted spots. */
  const spot = (c: Col | THREE.Material, x: number, y: number, z: number, w: number, h: number, thick: number, opt: object = flat) => {
    const mesh = k.ball(1, c, x, y, z, opt)
    mesh.scale.set(w, h, thick)
    return mesh
  }
  const stroke = (points: [number, number][], radii: number[], c: Col, lift = 0.002, opt: object = flat, on = face) =>
    k.add(tube(points.map(([x, y]) => [x, y, on(x, y) + lift]), radii, 8, 4), c, 0, 0, 0, opt)
  const mouth = (y: number, c: Col, lift = 0.001, on = face) => {
    const {wide, smile, skew = 0} = look
    const curve = (x: number): [number, number] => [x, y + ((x / wide) ** 2 - 0.5) * 0.02 * smile + (x / wide) * 0.008 * skew]
    return stroke([-1, -0.5, 0, 0.5, 1].map(t => curve(t * wide)), [0.0035, 0.0058, 0.0065, 0.0058, 0.0035], c, lift, flat, on)
  }

  switch (d.head) {
    case 'human': {
      k.add(softFace(loft(SKULL, {power: 2.2, seg: 36})), d.skin, 0, 0, 0, o)
      const dark = contrast(d.skin, 0.45)
      const lash = '#1d1512'
      for (const side of [-1, 1]) {
        spot(d.skin, side * 0.16, -0.012, -0.012, 0.022, 0.036, 0.024, {...o, line: 0.6})
        spot(dark, side * 0.168, -0.012, 0.004, 0.01, 0.02, 0.012)
        // Brows.
        const by = 0.064 + look.lift
        const brow = (x0: number): [number, number] => [side * x0, by + look.tilt * (0.062 - x0) * 0.55 - ((x0 - 0.062) / 0.036) ** 2 * 0.007]
        stroke([brow(0.028), brow(0.062), brow(0.098)], [0.0082, 0.0082, 0.004], d.hair, 0.003)
      }
      // The eyeballs with their lids, and the lash lines along the edges of the lids.
      const [balls, lashes] = [new THREE.Group(), new THREE.Group()]
      eyes.add(balls, lashes)
      const low = 0.034 - look.lid * 0.05
      const socket = (group: THREE.Group, side: number) => {
        const x = side * EYE.x
        const eye = new THREE.Group()
        eye.position.set(x, 0, face(x, EYE.y) - 0.004)
        eye.rotation.y = side * 0.32
        group.add(eye)
        return {...inEyes, parent: eye}
      }
      blinking(side => {
        const e = socket(balls, side)
        spot('#fbf7ee', 0, 0, 0, 0.0285, 0.035, 0.011, e)
        spot(d.eye, -side * 0.004, -0.002, 0.005, 0.0185, 0.0255, 0.0095, e)
        spot(k.glow('#ffffff', 0.95), -side * 0.004 + 0.007, 0.0085, 0.0125, 0.0062, 0.0072, 0.004, e)
        if (look.lid > 0.05) spot(d.skin, 0, (0.038 + low) / 2, 0.002, 0.0295, (0.038 - low) / 2 + 0.003, 0.0125, e)
      }, balls)
      blinking(side => {
        const lashAt = (t: number): Vec => [t * 0.03, low - t * t * 0.02, 0.012 - t * t * 0.007]
        k.add(tube([-1, -0.5, 0, 0.5, 1].map(lashAt), [0.0035, 0.005, 0.0056, 0.005, 0.0035], 8, 3), lash, 0, 0, 0, socket(lashes, side))
      }, lashes)
      // Shut, the eyeball is gone and the lash line has come down over it, curving the other way.
      blink = [[balls, 0], [lashes, -0.6]]
      k.add(tube([[0, 0.004, face(0, 0) - 0.006], [0, -0.028, face(0, -0.03) + 0.009], [0, -0.041, face(0, -0.04) + 0.011]], [0.009, 0.013, 0.0165], 10), d.skin, 0, 0, 0, {...small, line: 0.3})
      if (look.open) {
        const w = look.wide
        k.add(drape(face, [[-0.127, -0.012, 0.012], [-0.119, -w * 0.62, w * 0.62], [-0.103, -w * 0.92, w * 0.92], [-0.088, -w, w]], 0.002, 0.008), d.mouth ?? '#6e2420', 0, 0, 0, {...flat})
        k.add(drape(face, [[-0.102, -w * 0.84, w * 0.84], [-0.09, -w * 0.92, w * 0.92]], 0.004, 0.006), '#fbf7ee', 0, 0, 0, flat)
      } else mouth(-0.1, d.mouth ?? '#6e2a24')
      buildHair(k, d, head)
      break
    }
    case 'robot': {
      const shell = d.shell ?? d.skin
      const dark = contrast(shell, 0.6)
      const screen = tint(shell, -0.94)
      const glow = k.glow(d.eye, 2.2)
      k.rbox(0.3, 0.24, 0.27, shell, 0, 0.02, 0, o)
      k.rbox(0.2, 0.07, 0.22, shell, 0, -0.125, 0.008, {...o, line: 0.7})
      k.rbox(0.255, 0.135, 0.012, dark, 0, 0.03, 0.1425, {...o, cast: false, line: 0.5})
      k.rbox(0.23, 0.11, 0.03, screen, 0, 0.03, 0.136, {...flat})
      eyes.position.set(0, 0.034, 0)
      // The shape of the lit eyes carries the expression.
      blinking(side => k.rbox(0.042, 0.05 * (1 - look.lid * 0.9), 0.012, glow, side * 0.056, 0, 0.149, {...inEyes, rz: side * (0.12 - look.tilt) * 0.8}))
      for (const side of [-1, 1]) {
        k.cyl(0.042, 0.042, 0.03, dark, side * 0.16, 0.02, 0, {...o, rz: PI / 2, seg: 20, line: 0.6})
        k.cyl(0.024, 0.024, 0.042, shell, side * 0.162, 0.02, 0, {...small, rz: PI / 2, seg: 16})
        for (const y of [-0.075, 0.112]) k.ball(0.008, dark, side * 0.128, y, 0.13, {...flat})
      }
      const {wide, smile} = look
      k.add(tube([-1, -0.5, 0, 0.5, 1].map(t => [t * wide * 0.9, -0.122 + (t * t - 0.5) * 0.02 * smile, 0.119]), [0.0045, 0.0045, 0.0045, 0.0045, 0.0045], 8, 3), k.glow(d.eye, 1.5), 0, 0, 0, flat)
      if (d.hat === 'none' || d.hat === 'halo') {
        k.cyl(0.03, 0.036, 0.022, dark, 0.075, 0.148, 0, {...small, seg: 14})
        k.cyl(0.006, 0.006, 0.08, dark, 0.075, 0.19, 0, {...o, cast: false, line: 0.3, seg: 8})
        k.ball(0.017, glow, 0.075, 0.24, 0, flat)
      }
      break
    }
    case 'mask': {
      k.add(loft(SKULL, {power: 2.2}), contrast(d.cloth, 0.3), 0, 0, 0, o)
      // A painted mask standing a little off the face.
      const paint = '#231a1c'
      k.add(
        softFace(drape(face, [[-0.176, -0.034, 0.034], [-0.15, -0.082, 0.082], [-0.09, -0.12, 0.12], [0, -0.142, 0.142], [0.08, -0.134, 0.134], [0.125, -0.1, 0.1], [0.145, -0.052, 0.052]], 0.022, 0.03)),
        d.skin, 0, 0, 0, {...o, line: 0.8},
      )
      for (const side of [-1, 1]) {
        const x = side * 0.06
        const z = face(x, EYE.y) + 0.023
        const slant = side * (0.11 - look.tilt * 0.4)
        spot(paint, x, 0.004, z - 0.002, 0.036, 0.0165 * (1.1 - look.lid * 0.5), 0.008, {...flat, rz: slant})
        stroke([[side * 0.024, 0.006], [x, 0.0245], [side * 0.1, 0.008]], [0.003, 0.0055, 0.0025], paint, 0.024)
        spot(d.accent, x, 0.082 + look.lift, face(x, 0.082) + 0.022, 0.021, 0.0105, 0.005, {...flat, rz: slant})
        stroke([[side * 0.112, -0.03], [side * 0.082, -0.05], [side * 0.106, -0.078]], [0.002, 0.0062, 0.002], d.accent, 0.022)
      }
      blinking(side => spot(k.glow(d.eye, 1.9), side * 0.057, 0, face(0.06, EYE.y) + 0.026, 0.0125, 0.0115, 0.0065, inEyes))
      k.add(tube([[0, 0.03, face(0, 0.03) + 0.018], [0, -0.03, face(0, -0.03) + 0.032], [0, -0.046, face(0, -0.046) + 0.03]], [0.008, 0.013, 0.016], 10), d.skin, 0, 0, 0, {...small, line: 0.3})
      spot(d.accent, 0, -0.103, face(0, -0.1) + 0.021, 0.026, 0.0125, 0.007)
      mouth(-0.101, d.mouth ?? paint, 0.027)
      k.add(drape(face, [[0.082, -0.002, 0.002], [0.104, -0.012, 0.012], [0.126, -0.002, 0.002]], 0.027, 0.008), d.accent, 0, 0, 0, flat)
      break
    }
    case 'lantern': {
      const frame = d.shell ?? '#2a2622'
      // Lit glass, a flame low inside it, and a dark face against the light. The front pane is wide enough for the whole face.
      const corners: [number, number][] = [[0.118, 0], [0.084, 0.099], [-0.084, 0.099], [-0.118, 0], [-0.084, -0.099], [0.084, -0.099]]
      const pane = new THREE.Shape(corners.map(([x, z]) => new THREE.Vector2(x * 0.96, z * 0.96)))
      k.add(new THREE.ExtrudeGeometry(pane, {depth: 0.25, bevelEnabled: false}).rotateX(PI / 2), k.glow(d.eye, 0.75), 0, 0.125, 0, flat)
      // Orange outside and pale in the middle, or it would be lost on the glass.
      const orange = `#${new THREE.Color(d.eye).lerp(new THREE.Color('#ff4a08'), 0.8).getHexString()}`
      const flame = (rings: Ring[]) => loft(rings.map(([y, w, deep]): Ring => [(y + 0.12) * (d.flame ?? 1) - 0.12, w, deep]), {power: 2, seg: 16})
      k.add(flame([[-0.12, 0.022, 0.008], [-0.105, 0.036, 0.009], [-0.09, 0.026, 0.009], [-0.082, 0.01, 0.006], [-0.074, 0.002, 0.002]]), k.glow(orange, 1.05), 0, 0, 0.098, flat)
      k.add(flame([[-0.118, 0.01, 0.004], [-0.105, 0.019, 0.005], [-0.098, 0.011, 0.005], [-0.088, 0.002, 0.002]]), k.glow('#ffe9a8', 1.25), 0, 0, 0.106, flat)
      const dark = k.glow('#24130a', 1)
      eyes.position.y = 0.03
      blinking(side => {
        spot(dark, side * 0.036, 0, 0.1, 0.0145, 0.024 * (1.1 - look.lid * 0.7), 0.006, inEyes)
        spot(k.glow('#ffffff', 0.95), side * 0.036 + 0.004, 0.009, 0.106, 0.0045, 0.0055, 0.002, inEyes)
      })
      for (const side of [-1, 1]) {
        k.add(tube([[side * 0.016, 0.068 + look.lift + look.tilt * 0.02, 0.1], [side * 0.052, 0.068 + look.lift - look.tilt * 0.02, 0.1]], [0.005, 0.0035], 8), dark, 0, 0, 0, flat)
      }
      k.add(tube([-1, 0, 1].map(t => [t * 0.022, -0.012 + (t * t - 0.5) * 0.014 * look.smile, 0.101]), [0.003, 0.0045, 0.003], 8), dark, 0, 0, 0, flat)
      // A bar at each corner of the glass, so that both eyes sit clear between the front two.
      for (const [x, z] of corners) k.rbox(0.016, 0.27, 0.016, frame, x, 0, z, {...o, line: 0.6, ry: -Math.atan2(z, x)})
      const lid: Ring[] = [[0.125, 0.15, 0.15], [0.145, 0.15, 0.15], [0.175, 0.095, 0.095], [0.215, 0.05, 0.05], [0.225, 0.045, 0.045]]
      if (d.hat === 'none') {
        k.add(loft(lid, {power: 2, seg: 24, steps: 3}), frame, 0, 0, 0, o)
        k.add(new THREE.TorusGeometry(0.034, 0.007, 8, 20), frame, 0, 0.255, 0, {...small, line: 0.5})
      } else k.cyl(0.13, 0.145, 0.025, frame, 0, 0.135, 0, {...o, seg: 24, line: 0.7})
      k.cyl(0.142, 0.12, 0.03, frame, 0, -0.135, 0, {...o, seg: 24, line: 0.7})
      k.cyl(0.08, 0.1, 0.03, contrast(frame, 0.4), 0, -0.163, 0, {...o, seg: 20, line: 0.6})
      const light = new THREE.PointLight(d.eye, 0.6, 4, 1.8)
      light.position.z = 0.16
      head.add(light)
      k.tick(time => (light.intensity = 0.6 + Math.sin(time * 9) * 0.06 + Math.sin(time * 23) * 0.04))
      break
    }
    case 'diver': {
      const brass = d.shell ?? '#c08a3a'
      const dark = contrast(brass, 0.45)
      k.add(loft([[-0.175, 0.145, 0.145], [-0.1, 0.182, 0.182], [0, 0.198, 0.198], [0.1, 0.17, 0.17], [0.165, 0.1, 0.1], [0.192, 0.03, 0.03]], {power: 2, seg: 36}), brass, 0, 0, 0, o)
      k.add(new THREE.TorusGeometry(0.165, 0.02, 10, 36), dark, 0, -0.165, 0, {...o, rx: PI / 2, line: 0.7})
      // The front window, with two eyes looking out of dark water.
      k.cyl(0.118, 0.128, 0.05, dark, 0, 0, 0.175, {...o, rx: PI / 2, seg: 32, line: 0.7})
      k.cyl(0.098, 0.098, 0.052, k.mat(tint(d.eye, -0.86), {emissive: d.eye, power: 0.07}), 0, 0, 0.178, {...flat, rx: PI / 2, seg: 32})
      const glow = k.glow(d.eye, 1.35)
      blinking(side => spot(glow, side * 0.038, 0, 0.204, 0.0155, 0.026 * (1.1 - look.lid * 0.7), 0.005, inEyes))
      k.add(tube([-1, 0, 1].map(t => [t * 0.026, -0.045 + (t * t - 0.5) * 0.018 * look.smile, 0.204]), [0.003, 0.0045, 0.003], 8), glow, 0, 0, 0, flat)
      // A curved gleam on the glass.
      k.add(tube([[-0.076, 0.012, 0.207], [-0.062, 0.05, 0.207], [-0.03, 0.074, 0.207]], [0.003, 0.0065, 0.003], 8), '#f4fbff', 0, 0, 0, flat)
      for (let i = 0; i < 8; i++) {
        const a = ((i + 0.5) / 8) * PI * 2
        k.ball(0.011, brass, Math.cos(a) * 0.112, Math.sin(a) * 0.112, 0.2, {...small, line: 0.3})
      }
      for (const side of [-1, 1]) {
        k.cyl(0.055, 0.062, 0.04, dark, side * 0.188, 0.01, 0, {...o, rz: side * -PI / 2, seg: 22, line: 0.6})
        k.cyl(0.04, 0.04, 0.044, tint(d.eye, -0.7), side * 0.19, 0.01, 0, {...flat, rz: PI / 2, seg: 18})
      }
      // The valve on top.
      k.cyl(0.03, 0.036, 0.035, dark, 0, 0.2, 0, {...small, seg: 16})
      k.rbox(0.07, 0.016, 0.016, brass, 0, 0.222, 0, small)
      break
    }
  }
  blinker(k, blink)
}

/** Turns a face's shading partly to the front, as an animator would, so light falls on it in one clean shape. */
const softFace = (geometry: THREE.BufferGeometry) => {
  const {position, normal} = geometry.attributes
  const n = new THREE.Vector3()
  for (let i = 0; i < normal.count; i++) {
    n.fromBufferAttribute(normal, i)
    if (position.getZ(i) > 0) n.set(n.x * 0.9, n.y * 0.5 + 0.06, n.z + 0.25).normalize()
    normal.setXYZ(i, n.x, n.y, n.z)
  }
  return geometry
}

const buildHair = (k: Kit, d: DealerDef, head: THREE.Group) => {
  const o = {parent: head, line: 0.7}
  const face = faceOf()
  const lock = (points: Vec[], radii: number[]) => k.add(tube(points, radii, 10, 4), d.hair, 0, 0, 0, {...o, line: 0.45, cast: false})
  const style = d.hairStyle ?? 'short'
  const covered = d.hat !== 'none' && d.hat !== 'halo' && d.hat !== 'leaf'
  // A cap that starts high on the forehead, and hair down the back of the head to the nape.
  k.add(loft([[0.078, 0.163, 0.167], [0.105, 0.158, 0.165], [0.15, 0.121, 0.13], [0.178, 0.066, 0.072], [0.194, 0.018, 0.02]], {power: 2.2}).rotateX(-0.16), d.hair, 0, 0.004, -0.004, o)
  k.add(loft([[-0.12, 0.1, 0.08, -0.05], [-0.07, 0.146, 0.118, -0.05], [0.01, 0.17, 0.134, -0.043], [0.1, 0.162, 0.14, -0.03], [0.13, 0.13, 0.12, -0.02]], {power: 2.2}), d.hair, 0, 0, 0, o)
  for (const side of [-1, 1]) lock([[side * 0.15, 0.09, 0.03], [side * 0.158, 0.045, 0.034], [side * 0.157, -0.004, 0.036]], [0.022, 0.018, 0.007])
  const swept = d.hat === 'hood' || (style === 'bun' && d.hat === 'none')
  if (d.fringe === false) {
    // The scene covers the forehead itself.
  } else if (swept) {
    // Combed back from a parting off centre in two flat waves each side, the lower one over the edge of the cap.
    const out = (at: THREE.Vector3) => at.clone().normalize()
    const on = (turn: number, up: number): Vec => {
      const r = 0.175 + 0.021 * Math.sin(up)
      return [Math.sin(turn) * Math.cos(up) * r, Math.sin(up) * r, Math.cos(turn) * Math.cos(up) * r]
    }
    const part = 0.16
    for (const side of [-1, 1]) {
      const wave = (points: [number, number][], widths: number[]) =>
        k.add(ribbon(points.map(([turn, up]) => on(part + side * turn, up)), widths, out, {thick: 0.009, round: true}), d.hair, 0, 0, 0, {...o, line: 0.6, cast: false})
      wave([[0.1, 1.02], [0.5, 0.95], [1.0, 0.72], [1.5, 0.5]], [0.016, 0.028, 0.032, 0.02])
      wave([[0.07, 0.78], [0.42, 0.7], [0.85, 0.5], [1.25, 0.26], [1.6, 0.12]], [0.013, 0.025, 0.029, 0.027, 0.014])
    }
  } else if (!covered) {
    // A swept fringe, parted off centre.
    for (const [from, to, drop] of [[0.045, -0.02, 0.092], [0.035, -0.06, 0.082], [0.02, -0.102, 0.07], [0.06, 0.07, 0.09], [0.075, 0.112, 0.068]]) {
      const mid = (from + to) / 2
      lock([[from, 0.165, 0.06], [mid, 0.142, face(mid, 0.142) + 0.012], [to, drop, face(to, drop) + 0.01]], [0.03, 0.029, 0.008])
    }
  }
  if (style === 'bob') {
    k.add(loft([[-0.2, 0.15, 0.08, -0.07], [-0.15, 0.178, 0.105, -0.06], [-0.02, 0.182, 0.13, -0.045], [0.07, 0.165, 0.13, -0.03]], {power: 2.3}), d.hair, 0, 0, 0, o)
    for (const side of [-1, 1]) lock([[side * 0.148, 0.08, 0.045], [side * 0.172, -0.03, 0.05], [side * 0.16, -0.16, 0.04]], [0.024, 0.032, 0.02])
  } else if (style === 'curly') {
    for (let i = 0; i < 15; i++) {
      const a = PI * (-0.06 + (i / 14) * 1.12)
      const row = i % 2
      if (covered && Math.sin(a) > 0.45) continue
      k.ball(0.05 + row * 0.008, d.hair, Math.cos(a) * 0.158, 0.035 + Math.sin(a) * 0.135, 0.03 - row * 0.05, {...o, line: 0.55, cast: false})
    }
  } else if (style === 'bun' && d.hat === 'none') {
    k.ball(0.066, d.hair, 0, 0.225, -0.05, o)
    k.add(new THREE.TorusGeometry(0.044, 0.014, 8, 20), d.accent, 0, 0.18, -0.04, {...o, rx: PI / 2 - 0.2, line: 0.4, cast: false})
  }
  if (d.facialHair) {
    for (const side of [-1, 1]) lock([[side * 0.004, -0.066, face(0, -0.066) + 0.007], [side * 0.03, -0.072, face(0.03, -0.072) + 0.009], [side * 0.06, -0.088, face(0.06, -0.088) + 0.004]], [0.0115, 0.0135, 0.004])
  }
  if (d.facialHair === 'beard') {
    const beard: Hem[] = [[-0.215, -0.02, 0.02], [-0.19, -0.075, 0.075], [-0.15, -0.105, 0.105], [-0.122, -0.122, 0.122]]
    k.add(drape((x, y) => face(x, Math.max(y, -0.15)), beard, 0.014, 0.04), d.hair, 0, 0, 0, {...o, line: 0.5})
    for (const side of [-1, 1]) lock([[side * 0.156, 0, 0.03], [side * 0.143, -0.07, 0.05], [side * 0.1, -0.14, 0.085]], [0.013, 0.02, 0.026])
  }
}

// --- Hats --------------------------------------------------------------------------

const buildHat = (k: Kit, d: DealerDef, head: THREE.Group) => {
  const o = {parent: head, line: 0.8}
  const small = {...o, line: 0.4, cast: false}
  const ring = (y: number, rx: number, rz: number, h: number, thick: number, c: Col, tip = 0) =>
    k.add(sweep(ellipse(rx, rz), [[0, y], [thick, y], [thick, y + h], [0, y + h]], {closed: true, hard: true}), c, 0, 0, 0, {...small, rx: tip})
  // Square heads, helmets and masks need a bigger size.
  const size = d.head === 'human' || d.head === 'lantern' ? 1 : 1.12
  const low = d.head === 'lantern' ? 0.05 : d.head === 'robot' ? 0.02 : 0

  switch (d.hat) {
    case 'top': {
      const g = {...o, rx: -0.06}
      k.add(loft([[0.086, 0.262, 0.262], [0.09, 0.268, 0.268], [0.096, 0.262, 0.262]], {power: 2, seg: 36, steps: 2}), d.hair, 0, low, 0, g)
      k.add(loft([[0.09, 0.166 * size, 0.172 * size], [0.13, 0.16 * size, 0.166 * size], [0.22, 0.158, 0.163], [0.275, 0.171, 0.176], [0.282, 0.165, 0.17]], {power: 2, seg: 36}), d.hair, 0, low, 0, g)
      k.add(loft([[0.1, 0.171 * size, 0.177 * size], [0.14, 0.166 * size, 0.172 * size]], {power: 2, seg: 36}), d.accent, 0, low, 0, {...small, rx: -0.06})
      break
    }
    case 'visor':
      ring(0.082, 0.163 * size, 0.169 * size, 0.034, 0.012, d.accent, 0.04)
      brim(k, 0.15 * size, 0.28, 0.1 + low, '#1f8f5a', 0.72, 0.1, {...o, line: 0.5})
      break
    case 'straw': {
      // Woven rounds, closer together towards the point.
      k.add(loft([[0.066, 0.352, 0.352], [0.074, 0.362, 0.362], [0.13, 0.245, 0.245], [0.19, 0.125, 0.125], [0.245, 0.016, 0.016]], {power: 2, seg: 40}), '#dcbd72', 0, low, 0, o)
      for (const [y, r] of [[0.1, 0.309], [0.13, 0.246], [0.163, 0.179], [0.198, 0.111]]) k.add(new THREE.TorusGeometry(r, 0.0042, 6, 44), '#b08a42', 0, y + low, 0, {...small, rx: PI / 2, outline: false})
      ring(0.054, 0.168 * size, 0.174 * size, 0.022, 0.01, d.accent)
      break
    }
    case 'hood': {
      const s = size
      // Lofted from the peak behind the head to the opening round the face.
      const rings: Ring[] = [[-0.3, 0.016, 0.016, 0.1], [-0.24, 0.085, 0.09, 0.07], [-0.15, 0.185 * s, 0.205 * s, 0.03], [-0.03, 0.218 * s, 0.243 * s, 0.01], [0.04, 0.208 * s, 0.234 * s, 0.008], [0.085, 0.176 * s, 0.204 * s, 0.006]]
      // Laid along z, with what was "forward" now up.
      k.add(loft(rings, {power: 2.1, seg: 32, open: true}).applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0))), d.cloth, 0, 0, 0, o)
      const lip = Array.from({length: 29}, (_, i): Vec => {
        const a = PI * (-0.32 + (i / 28) * 1.64)
        return [Math.cos(a) * 0.178 * s, 0.006 + Math.sin(a) * 0.206 * s, 0.08 + Math.max(0, Math.sin(a)) * 0.03]
      })
      k.add(tube(lip, lip.map(() => 0.016), 10, 2), d.hem ?? contrast(d.cloth, 0.28), 0, 0, 0, {...o, line: 0.6})
      break
    }
    case 'leaf':
      for (let i = 0; i < 15; i++) {
        const a = (i / 15) * PI * 2 + 0.1
        const high = i % 3 === 0
        const leaf = k.add(leafShape(high ? 0.12 : 0.095), ['#4f9a3f', '#7cc254', '#38803a'][i % 3], Math.sin(a) * 0.166, 0.088 + (i % 2) * 0.012, Math.cos(a) * 0.168, {...small, line: 0.4})
        leaf.rotation.set(high ? 0.35 : 0.75, a, i % 2 ? 0.55 : -0.5, 'YXZ')
      }
      for (let i = 0; i < 5; i++) k.ball(0.015, d.accent === '#3f9a5a' ? '#e8604a' : d.accent, Math.sin(i * 0.5 - 1) * 0.182, 0.1, Math.cos(i * 0.5 - 1) * 0.184, small)
      break
    case 'cap': {
      const s = size
      const y = low + 0.022
      k.add(loft([[0.066, 0.17 * s, 0.176 * s], [0.1, 0.176 * s, 0.184 * s], [0.135, 0.2 * s, 0.208 * s, -0.004], [0.162, 0.19 * s, 0.196 * s, -0.008], [0.186, 0.11, 0.115, -0.01], [0.192, 0.03, 0.03, -0.01]], {power: 2, seg: 36}), d.accent, 0, y, 0, {...o, rx: -0.1})
      k.add(loft([[0.07, 0.174 * s, 0.18 * s], [0.108, 0.18 * s, 0.187 * s]], {power: 2, seg: 36}), contrast(d.accent, 0.4), 0, y, 0, {...small, rx: -0.1})
      k.ball(0.014, contrast(d.accent, 0.4), 0, 0.195 + y, 0.01, small)
      k.ball(0.022, d.metal ?? '#d9b45a', 0, 0.112 + y, 0.188 * s, small).scale.z = 0.4
      brim(k, 0.16 * s, 0.262 * s, 0.083 + y, contrast(d.accent, 0.4), 1, 0.16, {...o, line: 0.5})
      break
    }
    case 'halo':
      k.add(new THREE.TorusGeometry(0.155, 0.012, 10, 40), k.glow(d.eye, 2.2), 0, 0.275, -0.02, {parent: head, rx: PI / 2 + 0.16, outline: false, cast: false})
      break
    case 'none':
      break
  }
}

const ellipse = (rx: number, rz: number) =>
  Array.from({length: 40}, (_, i) => {
    const a = (i / 40) * PI * 2
    return {x: Math.cos(a) * rx, z: Math.sin(a) * rz, nx: Math.cos(a), nz: Math.sin(a)}
  })

/** The peak of a cap or visor: it follows the forehead, dips at the front and curves down at the sides. */
const brim = (k: Kit, inner: number, outer: number, y: number, c: Col, opacity: number, dip: number, o: object) => {
  const positions: number[] = []
  const index: number[] = []
  const [across, rows] = [18, 4]
  // The top and the underside, joined round the edge.
  for (const under of [0, 1]) {
    for (let r = 0; r <= rows; r++) {
      for (let i = 0; i <= across; i++) {
        const t = i / across - 0.5
        const a = t * PI * 0.86
        // The front edge comes back to the head at both ends.
        const reach = inner + (outer - inner) * (r / rows) * Math.cos(t * PI) ** 0.6
        const drop = (reach - inner) * dip * 2 + (t * 2) ** 2 * 0.02
        positions.push(Math.sin(a) * reach, y - drop - under * 0.009, Math.cos(a) * reach)
      }
    }
  }
  const side = (across + 1) * (rows + 1)
  for (let r = 0; r < rows; r++) {
    for (let i = 0; i < across; i++) {
      const a = r * (across + 1) + i
      const b = a + across + 1
      index.push(a, b, a + 1, b, b + 1, a + 1)
      index.push(side + a, side + a + 1, side + b, side + b, side + a + 1, side + b + 1)
    }
  }
  for (let i = 0; i < across; i++) {
    const a = rows * (across + 1) + i
    index.push(a, side + a, a + 1, side + a, side + a + 1, a + 1)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  k.add(geometry, opacity < 1 ? k.mat(c, {opacity}) : c, 0, 0, 0, {...o, cast: opacity === 1})
}

/** A pointed leaf standing on its stem, folded along the middle. */
const leafShape = (length: number): THREE.BufferGeometry =>
  drape((x, _y) => -Math.abs(x) * 0.5, [[0, -0.004, 0.004], [length * 0.3, -length * 0.22, length * 0.22], [length * 0.55, -length * 0.22, length * 0.22], [length * 0.8, -length * 0.11, length * 0.11], [length, -0.001, 0.001]], 0.004, 0.008)
