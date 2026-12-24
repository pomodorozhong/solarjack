// The table: a printed felt inside a padded rail, on a proper base, with the
// chips, the card shoe and the rest the dealer's cards lean on.

import * as THREE from 'three'
import {backMaterial} from './hand.ts'
import type {Col, Kit, TableDef} from './kit.ts'
import {CHIP_SPOTS, HOLD, NEAR, RAIL, REST, TOP} from './layout.ts'
import {arcs, contrast, loft, oval, sheet, sweep, type Edge, type Step} from './shapes.ts'

const {PI} = Math

/** The outer edge of each table. */
export const edgeOf = (shape: TableDef['shape']): Edge[] => {
  if (shape === 'round') return oval(NEAR - 0.955, 1.16, 0.955)
  if (shape === 'half') {
    // The classic blackjack table: the dealer at the straight side, the player at the curve.
    const [r, z, corner] = [1.45, NEAR - 1.45, 0.17]
    return arcs([
      [0, z, r, 0, PI, 60],
      [corner - r, z, corner, PI, PI * 1.5, 8],
      [r - corner, z, corner, PI * 1.5, PI * 2, 8],
    ])
  }
  const [w, back, corner] = [1.34, -1.17, 0.18]
  return arcs([
    [w - corner, NEAR - corner, corner, 0, PI / 2, 8],
    [corner - w, NEAR - corner, corner, PI / 2, PI, 8],
    [corner - w, back + corner, corner, PI, PI * 1.5, 8],
    [w - corner, back + corner, corner, PI * 1.5, PI * 2, 8],
  ])
}

/** The printed layout, drawn as one see-through sheet over the felt. */
const print = (k: Kit, t: TableDef, edge: Edge[]): THREE.Mesh => {
  const [wide, deep, middle] = [2.4, 1.7, -0.35]
  const canvas = document.createElement('canvas')
  canvas.width = 2048
  canvas.height = Math.round((2048 * deep) / wide)
  const c = canvas.getContext('2d')!
  const scale = 2048 / (wide * 1000)
  c.setTransform(scale, 0, 0, scale, 1024, (deep / 2 - middle) * 1000 * scale)
  c.beginPath()
  for (const p of edge) c.lineTo((p.x - p.nx * RAIL) * 1000, (p.z - p.nz * RAIL) * 1000)
  c.closePath()
  c.clip()
  c.save()
  t.paint?.(c)
  c.restore()

  const color = new THREE.Color(t.line).getStyle()
  c.strokeStyle = c.fillStyle = color
  c.lineCap = 'round'
  // A band curving round the dealer, open in the middle for the betting circle.
  const [cy, r, open, end] = [-1350, 1200, 0.115, 0.47]
  for (const side of [-1, 1]) {
    const [a, b] = [PI / 2 - side * open, PI / 2 - side * end]
    for (const [radius, width] of [[r + 62, 7], [r - 62, 7], [r + 76, 2.5], [r - 76, 2.5]]) {
      c.lineWidth = width
      c.beginPath()
      c.arc(0, cy, radius, a, b, side > 0)
      c.stroke()
    }
    // Finish each end with a diamond.
    c.save()
    c.translate(0, cy)
    c.rotate(-side * (end + 0.022))
    c.translate(0, r)
    c.beginPath()
    for (const [x, y] of [[0, -50], [15, 0], [0, 50], [-15, 0]]) c.lineTo(x, y)
    c.fill()
    c.restore()
    const word = (t.words ?? ['BLACKJACK', 'PAYS 3 TO 2'])[side < 0 ? 0 : 1]
    const step = (end - open - 0.05) / Math.max(8, word.length)
    ;[...word].forEach((letter, i) => {
      c.save()
      c.translate(0, cy)
      c.rotate(-(side * (open + end)) / 2 - (i - (word.length - 1) / 2) * step)
      // Letters are drawn tall because the player sees them lying down.
      c.translate(0, r)
      c.scale(1, 1.6)
      c.font = '800 50px system-ui, sans-serif'
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillText(letter, 0, 2)
      c.restore()
    })
  }
  // The betting circle.
  for (const [radius, width] of [[72, 8], [58, 2.5]]) {
    c.lineWidth = width
    c.beginPath()
    c.arc(0, HOLD.bet * 1000, radius, 0, PI * 2)
    c.stroke()
  }
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 16
  return k.add(new THREE.PlaneGeometry(wide, deep), k.mat('#ffffff', {map, opacity: 1}), 0, TOP + 0.002, middle, {rx: -PI / 2, receive: true, parent: k.table})
}

const CHIP_R = 0.047
const CHIP_H = 0.013

/** One of the pale blocks set into a chip's edge. Its outer side follows the chip, or its corners would dent the outline. */
const chipInlay = () => {
  const block = new THREE.BoxGeometry(0.018, CHIP_H - 0.002, 0.012, 4, 1, 1)
  const {position} = block.attributes
  for (let i = 0; i < position.count; i++) {
    const [x, z] = [position.getX(i), position.getZ(i)]
    if (z > 0) position.setZ(i, Math.sqrt((CHIP_R + 0.0004) ** 2 - x * x) - (CHIP_R - 0.0052))
  }
  block.computeVertexNormals()
  return block
}

/** A stack of chips with one outline round all of it and a hairline between chips. */
const chipStack = (k: Kit, colors: Col[], mark: Col, x: number, y: number, z: number, count: number, turn: number) => {
  const o = {parent: k.table, outline: false}
  const height = count * CHIP_H
  k.foot(CHIP_R, x, y, z, {parent: k.table, line: 0.5, seg: 24})
  // The core also throws the shadow for the whole stack.
  const core = k.cyl(CHIP_R - 0.003, CHIP_R - 0.003, height - 0.002, k.ink.color.getStyle(), x, y + height / 2, z, {...o, seg: 20})
  core.add(k.outline(new THREE.CylinderGeometry(CHIP_R, CHIP_R, height, 24), 0.5))
  const inlay = chipInlay()
  for (let i = 0; i < count; i++) {
    const at = y + (i + 0.5) * CHIP_H
    // Real stacks are never quite straight.
    const [dx, dz] = [Math.sin(i * 2.3 + turn) * 0.0008, Math.cos(i * 3.1 + turn) * 0.0008]
    k.cyl(CHIP_R, CHIP_R, CHIP_H - 0.0025, colors[i % colors.length], x + dx, at, z + dz, {...o, seg: 24, cast: false})
    for (let n = 0; n < 6; n++) {
      const a = turn + i * 0.4 + (n / 6) * PI * 2
      k.add(inlay, mark, x + dx + Math.cos(a) * (CHIP_R - 0.0052), at, z + dz + Math.sin(a) * (CHIP_R - 0.0052), {...o, ry: PI / 2 - a, cast: false})
    }
  }
  const top = {...o, cast: false, seg: 20}
  k.cyl(0.029, 0.029, 0.001, mark, x, y + height, z, top)
  k.cyl(0.024, 0.024, 0.002, colors[(count - 1) % colors.length], x, y + height, z, top)
}

/** A shape cut from a board: a side profile in depth and height, `w` thick. */
const board = (profile: Step[], w: number): THREE.BufferGeometry => {
  const shape = new THREE.Shape(profile.map(([z, y]) => new THREE.Vector2(-z, y)))
  const geometry = new THREE.ExtrudeGeometry(shape, {depth: w, bevelEnabled: false})
  return geometry.translate(0, 0, -w / 2).rotateY(PI / 2)
}

/** The box the cards are dealt from: two cheeks, a stack leaning between them, and a lip with a card in it. */
const shoe = (k: Kit, c: Col, x: number, z: number, turn: number) => {
  const g = new THREE.Group()
  g.position.set(x, TOP, z)
  g.rotation.y = turn
  k.table!.add(g)
  const o = {parent: g, line: 0.7}
  const [wall, inside] = [0.016, 0.228]
  const side: Step[] = [[-0.19, 0], [0.19, 0], [0.19, 0.05], [0.13, 0.085], [-0.13, 0.205], [-0.19, 0.205]]
  for (const s of [-1, 1]) k.add(board(side, wall), c, s * (inside + wall) * 0.5, 0, 0, o)
  k.foot([inside + wall * 2, 0.38], 0, 0, 0, o)
  k.rbox(inside, 0.2, 0.02, c, 0, 0.1, -0.18, o)
  k.rbox(inside, 0.045, 0.024, contrast(c, 0.35), 0, 0.034, 0.178, {...o, cast: false})
  k.box(inside, 0.012, 0.36, c, 0, 0.012, 0, {...o, outline: false})
  // The cards inside, seen from the back, with their edges showing below.
  const slope = Math.atan2(0.12, 0.26)
  k.box(inside - 0.006, 0.05, 0.29, '#e9e2d0', 0, 0.112, 0.004, {...o, rx: slope, outline: false, cast: false})
  for (let i = 0; i < 4; i++) k.box(inside - 0.004, 0.0025, 0.292, '#a89f8a', 0, 0.096 + i * 0.011, 0.005 + i * 0.004, {...o, rx: slope, outline: false, cast: false})
  const back = new THREE.PlaneGeometry(inside - 0.008, 0.29).rotateX(-PI / 2)
  k.add(back, backMaterial(k), 0, 0.1365, 0.0165, {...o, rx: slope, outline: false, cast: false})
  // The next card, already half out of the slot.
  k.box(0.2, 0.004, 0.09, '#e9e2d0', 0, 0.008, 0.215, {...o, line: 0.3, cast: false})
}

export const buildTable = (k: Kit, t: TableDef) => {
  const table = new THREE.Group()
  k.root.add(table)
  k.table = table
  const o = {parent: table}
  // Mouldings stand in the shadow of what they decorate, so they throw none of their own.
  const quiet = {...o, cast: false}
  const plain = {...o, outline: false, cast: false}
  const edge = edgeOf(t.shape)
  const trim = t.trim ?? contrast(t.leg, 0.35)
  const ink = k.glow(k.ink.color.getStyle(), 1)

  k.batch(() => {
    // The rail's outline reaches this far over the felt. A flat dark band fills it, or it would come and go.
    const dark = RAIL + k.def.outline[1] * 0.95
    // The top: felt, an inlaid line, and the padded rail with one clean dark line where it meets the felt.
    k.add(sheet(edge, -RAIL + 0.03, TOP), t.felt, 0, 0, 0, plain)
    // The line lies far enough in for the rail not to hide it from the seat on the near side.
    k.add(sweep(edge, [[-dark - 0.025, TOP + 0.0025], [-dark - 0.035, TOP + 0.0025]]), t.line, 0, 0, 0, plain)
    k.add(sweep(edge, [[-RAIL + 0.02, TOP + 0.0025], [-dark, TOP + 0.0025]]), ink, 0, 0, 0, plain)
    const rail: Step[] = Array.from({length: 18}, (_, i) => {
      const a = (i / 18) * PI * 2 - PI / 2
      const soft = (v: number) => Math.sign(v) * Math.abs(v) ** 0.8
      return [-RAIL / 2 + (soft(Math.cos(a)) * RAIL) / 2, TOP - 0.014 + soft(Math.sin(a)) * 0.044]
    })
    k.add(sweep(edge, rail, {closed: true}), t.rim, 0, 0, 0, o)
    // A seam along the top of the padding.
    k.add(sweep(edge, [[-RAIL / 2 + 0.005, TOP + 0.0305], [-RAIL / 2 - 0.005, TOP + 0.0305]]), contrast(t.rim, 0.4), 0, 0, 0, plain)
    // The frame under it, with a moulding along the bottom and blocks that break up its long front.
    k.add(sweep(edge, [[-0.2, TOP - 0.17], [-0.045, TOP - 0.17], [-0.035, TOP - 0.03]], {hard: true}), t.leg, 0, 0, 0, o)
    // Shadows are thrown by the sides facing away from the light, so without an underside the top would throw only a ring.
    k.add(sheet(edge, -0.15, TOP - 0.17, true), t.leg, 0, 0, 0, {...o, outline: false})
    k.add(sweep(edge, [[-0.06, TOP - 0.185], [-0.028, TOP - 0.185], [-0.028, TOP - 0.16], [-0.06, TOP - 0.16]], {closed: true, hard: true}), trim, 0, 0, 0, {...o, line: 0.6, cast: false})
    let run = 0
    let studs = 0
    edge.forEach((p, i) => {
      const next = edge[(i + 1) % edge.length]
      const length = Math.hypot(next.x - p.x, next.z - p.z)
      const along = (out: number, at: number): [number, number, number] => {
        const s = (at - run) / length
        return [p.x + (next.x - p.x) * s + p.nx * out, p.z + (next.z - p.z) * s + p.nz * out, Math.atan2(p.nx, p.nz)]
      }
      for (; studs * 0.09 < run + length; studs++) {
        if (t.studs) {
          const [x, z] = along(-0.002, studs * 0.09)
          k.ball(0.013, t.studs, x, TOP - 0.02, z, {...o, line: 0.3, cast: false})
        }
        if (studs % 4 === 0) {
          const [x, z, ry] = along(-0.036, studs * 0.09)
          k.rbox(0.05, 0.1, 0.02, trim, x, TOP - 0.1, z, {...o, ry, line: 0.5, cast: false})
        }
      }
      run += length
    })

    // The base. Feet stand a line's width off the floor so that their outline closes.
    const up = Math.max(0.012, k.def.outline[1])
    if (t.shape === 'rect') {
      for (const x of [-1.12, 1.12]) {
        for (const z of [-0.95, 0.33]) {
          k.add(loft([[up + 0.02, 0.034, 0.034], [0.3, 0.045, 0.045], [0.56, 0.058, 0.058], [0.64, 0.058, 0.058]], {power: 6, seg: 24}), t.leg, x, 0, z, o)
          k.rbox(0.11, 0.05, 0.11, trim, x, up + 0.025, z, quiet)
          k.rbox(0.15, 0.04, 0.15, trim, x, 0.6, z, {...quiet, line: 0.6})
        }
        k.rbox(0.05, 0.07, 1.22, t.leg, x, 0.2, -0.31, o)
      }
      k.rbox(2.2, 0.07, 0.05, t.leg, 0, 0.2, -0.31, o)
    } else {
      const z = t.shape === 'half' ? -0.35 : NEAR - 0.955
      const wide = t.shape === 'half' ? 1.35 : 1
      const post = k.add(loft([[0.08, 0.27, 0.27], [0.13, 0.2, 0.2], [0.24, 0.115, 0.115], [0.4, 0.105, 0.105], [0.54, 0.15, 0.15], [0.66, 0.25, 0.25]], {power: 2, seg: 32}), t.leg, 0, 0, z, o)
      const foot = k.add(loft([[up, 0.41, 0.41], [up + 0.05, 0.41, 0.41], [up + 0.085, 0.3, 0.3]], {power: 2, seg: 36, steps: 3}), trim, 0, 0, z, quiet)
      post.scale.x = foot.scale.x = wide
      for (const [y, r] of [[0.2, 0.15], [0.52, 0.155]]) {
        const collar = k.add(new THREE.TorusGeometry(r, 0.022, 10, 32), trim, 0, y, z, {...quiet, rx: PI / 2, line: 0.6})
        collar.scale.x = wide
      }
    }

    // The sloping rest that shows the dealer's cards to the player.
    const {half, low, high, near, far} = REST
    k.add(board([[far, 0], [near, 0], [near, low], [far, high]], half * 2), t.rim, 0, TOP, REST.z, {...o, line: 0.5})
    k.foot([half * 2, near - far + 0.016], 0, TOP, REST.z + (near + far + 0.016) / 2, {...o, line: 0.5})
    k.rbox(half * 2, 0.02, 0.014, trim, 0, TOP + 0.011, REST.z + near + 0.009, {...quiet, line: 0.5})

    // The dealer's chips in their tray.
    const chips = t.chips ?? ['#d8443c', '#2f6fd0', '#2e9e62', '#e9e2cf', '#1f1f24']
    const mark = t.chipMark ?? '#f4ecd8'
    const tray = t.tray ?? t.leg
    const [trayX, trayZ] = [-0.735, -0.6]
    k.foot([0.56, 0.164], trayX, TOP, trayZ, {...o, line: 0.7})
    k.rbox(0.56, 0.022, 0.14, tray, trayX, TOP + 0.011, trayZ, {...o, line: 0.7})
    for (const z of [-0.075, 0.075]) k.rbox(0.56, 0.045, 0.014, tray, trayX, TOP + 0.023, trayZ + z, {...o, line: 0.7})
    for (let stack = 0; stack < 5; stack++) {
      const c = chips[stack % chips.length]
      chipStack(k, [c], c === mark ? contrast(mark, 0.4) : mark, trayX + (stack - 2) * 0.106, TOP + 0.022, trayZ, 3 + Math.floor(k.rand() * 6), stack)
    }
    // The player's own, and a bet in the circle.
    CHIP_SPOTS.forEach(([x, z, count], i) => chipStack(k, [chips[i % chips.length]], mark, x, TOP + 0.002, z, count, i + 0.5))
    chipStack(k, [chips[0], chips[1 % chips.length]], mark, 0, TOP + 0.002, HOLD.bet, 2, 0.3)

    const box = t.shoe ?? '#2b2b30'
    shoe(k, box, 0.765, -0.5, -0.42)
    // Cards already played lie face down in an open box behind the player's chips.
    const discard = new THREE.Group()
    discard.position.set(-0.83, TOP, -0.33)
    discard.rotation.y = 0.3
    table.add(discard)
    const d = {parent: discard, line: 0.6}
    k.foot([0.254, 0.172], 0, 0, -0.001, d)
    k.rbox(0.25, 0.014, 0.17, box, 0, 0.009, 0, d)
    for (const x of [-0.12, 0.12]) k.rbox(0.014, 0.06, 0.17, box, x, 0.035, 0, d)
    k.rbox(0.25, 0.06, 0.014, box, 0, 0.035, -0.08, d)
    k.box(0.21, 0.03, 0.145, '#e9e2d0', 0, 0.031, 0.004, {...d, line: 0.3, cast: false})
    k.add(new THREE.PlaneGeometry(0.145, 0.205).rotateZ(PI / 2).rotateX(-PI / 2), backMaterial(k), 0, 0.0468, 0.004, {...d, outline: false, cast: false})
  }, table)
  print(k, t, edge)
}
