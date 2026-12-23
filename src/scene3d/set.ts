// The things every scene shares: the table, the dealer and the cards.

import * as THREE from 'three'
import {SUIT_INFO, type Card} from '../lib/blackjack/cards.ts'
import type {Round} from '../lib/blackjack/engine.ts'
import type {Col, DealerDef, Kit, TableDef} from './kit.ts'

/** Height of the playing surface. */
export const TOP = 0.8
const DEALER_Z = -1.5

export const buildTable = (k: Kit, t: TableDef) => {
  const flat = {rx: Math.PI / 2}
  const line = k.mat(t.line)
  if (t.shape === 'half') {
    // The classic blackjack table: the dealer at the straight edge, the player at the curve.
    const z = -0.95
    const arc = [-Math.PI / 2, Math.PI] as const
    k.add(new THREE.CylinderGeometry(1.35, 1.35, 0.06, 48, 1, false, ...arc), t.felt, 0, TOP - 0.03, z, {outline: false})
    k.add(new THREE.CylinderGeometry(1.3, 1.2, 0.14, 48, 1, false, ...arc), t.leg, 0, TOP - 0.13, z)
    k.add(new THREE.TorusGeometry(1.35, 0.065, 10, 48, Math.PI), t.rim, 0, TOP, z, flat)
    k.rbox(2.84, 0.13, 0.13, t.rim, 0, TOP, z)
    k.add(new THREE.RingGeometry(0.84, 0.86, 48, 1, Math.PI, Math.PI), line, 0, TOP + 0.002, z, {rx: -Math.PI / 2, outline: false, cast: false})
    k.cyl(0.2, 0.42, 0.66, t.leg, 0, 0.33, -0.45, {seg: 10})
  } else if (t.shape === 'round') {
    const z = -0.35
    k.cyl(1, 1, 0.06, t.felt, 0, TOP - 0.03, z, {seg: 48, outline: false})
    k.cyl(0.96, 0.86, 0.14, t.leg, 0, TOP - 0.13, z, {seg: 48})
    k.add(new THREE.TorusGeometry(1, 0.06, 10, 64), t.rim, 0, TOP, z, flat)
    k.add(new THREE.RingGeometry(0.6, 0.62, 64), line, 0, TOP + 0.002, z, {rx: -Math.PI / 2, outline: false, cast: false})
    k.cyl(0.16, 0.45, 0.66, t.leg, 0, 0.33, z, {seg: 10})
  } else {
    const z = -0.35
    k.rbox(2.6, 0.1, 1.7, t.rim, 0, TOP - 0.06, z)
    k.box(2.36, 0.02, 1.46, t.felt, 0, TOP - 0.01, z, {outline: false})
    k.box(1.8, 0.002, 0.015, line, 0, TOP + 0.002, z, {outline: false, cast: false})
    for (const x of [-1.1, 1.1]) for (const dz of [-0.65, 0.65]) k.rbox(0.12, 0.7, 0.12, t.leg, x, 0.35, z + dz)
  }

  // The card shoe and the dealer's chip tray.
  k.rbox(0.26, 0.13, 0.36, '#2b2b30', 0.78, TOP + 0.065, -0.62, {ry: -0.25})
  k.box(0.2, 0.1, 0.28, '#f4efe2', 0.775, TOP + 0.085, -0.6, {ry: -0.25, outline: false})
  const chipColors: Col[] = ['#d8443c', '#2f6fd0', '#2e9e62', '#e9e2cf', '#1f1f24']
  for (let stack = 0; stack < 5; stack++) {
    const count = 3 + Math.floor(k.rand() * 6)
    for (let i = 0; i < count; i++) {
      k.cyl(0.045, 0.045, 0.012, chipColors[(stack + (i % 2 ? 3 : 0)) % 5], -0.86 + stack * 0.105, TOP + 0.007 + i * 0.013, -0.62, {seg: 16})
    }
  }
  // The player's own chips.
  for (let stack = 0; stack < 3; stack++) {
    for (let i = 0; i < 4 + stack * 2; i++) {
      k.cyl(0.045, 0.045, 0.012, chipColors[stack], -0.52 + stack * 0.1, TOP + 0.007 + i * 0.013, 0.2 - stack * 0.03, {seg: 16})
    }
  }
}

export const buildDealer = (k: Kit, d: DealerDef) => {
  const body = new THREE.Group()
  body.position.set(0, 0, DEALER_Z)
  k.root.add(body)
  const o = {parent: body}
  const glow = k.glow(d.eye, 3)

  // Torso, vest and bow tie.
  k.rbox(0.56, 0.66, 0.32, d.cloth, 0, 1.12, 0, o)
  k.rbox(0.44, 0.5, 0.05, d.accent, 0, 1.1, 0.15, o)
  k.rbox(0.16, 0.34, 0.03, '#f2ece0', 0, 1.2, 0.175, o)
  k.cone(0.045, 0.08, d.accent, -0.04, 1.36, 0.2, {...o, rz: -Math.PI / 2, seg: 8})
  k.cone(0.045, 0.08, d.accent, 0.04, 1.36, 0.2, {...o, rz: Math.PI / 2, seg: 8})
  for (let i = 0; i < 3; i++) k.ball(0.014, '#f2ece0', 0.1, 1.2 - i * 0.1, 0.18, o)
  k.rbox(0.5, 0.3, 0.3, d.cloth, 0, 0.72, 0, o)

  // Arms reach forward to rest the hands on the table edge.
  for (const side of [-1, 1]) {
    k.ball(0.115, d.cloth, side * 0.32, 1.38, 0, o)
    k.limb([side * 0.34, 1.36, 0], [side * 0.42, 1.02, 0.22], 0.075, d.cloth, o)
    k.limb([side * 0.42, 1.02, 0.22], [side * 0.27, TOP + 0.06, 0.62], 0.062, d.cloth, o)
    k.rbox(0.13, 0.03, 0.02, '#f2ece0', side * 0.285, TOP + 0.075, 0.56, {...o, rx: 0.5})
    k.ball(0.062, d.skin, side * 0.26, TOP + 0.05, 0.68, o)
  }

  const head = new THREE.Group()
  head.position.set(0, 1.68, 0.02)
  body.add(head)
  const ho = {parent: head}
  k.cyl(0.065, 0.075, 0.12, d.head === 'robot' ? '#55585f' : d.skin, 0, 1.5, 0, o)

  switch (d.head) {
    case 'human':
      k.ball(0.17, d.skin, 0, 0, 0, ho)
      k.add(new THREE.SphereGeometry(0.178, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.42), d.hair, 0, 0.012, -0.012, {...ho, rx: -0.25})
      for (const side of [-1, 1]) {
        k.ball(0.021, d.eye, side * 0.062, 0.015, 0.155, {...ho, outline: false})
        k.box(0.055, 0.012, 0.012, d.hair, side * 0.062, 0.058, 0.158, {...ho, rz: side * -0.12, outline: false})
        k.ball(0.03, d.skin, side * 0.17, 0, 0, ho)
      }
      k.cone(0.02, 0.05, d.skin, 0, -0.02, 0.175, {...ho, rx: Math.PI / 2, seg: 6})
      k.box(0.06, 0.008, 0.01, '#7a3a34', 0, -0.075, 0.158, {...ho, outline: false})
      break
    case 'robot':
      k.rbox(0.3, 0.26, 0.26, '#c9ccd2', 0, 0, 0, ho)
      k.rbox(0.24, 0.07, 0.02, '#15171c', 0, 0.02, 0.13, ho)
      for (const side of [-1, 1]) k.ball(0.022, glow, side * 0.06, 0.02, 0.14, {...ho, outline: false})
      k.box(0.12, 0.012, 0.01, '#15171c', 0, -0.075, 0.131, {...ho, outline: false})
      for (const side of [-1, 1]) k.cyl(0.03, 0.03, 0.04, '#55585f', side * 0.165, 0, 0, {...ho, rz: Math.PI / 2, seg: 10})
      k.cyl(0.008, 0.008, 0.14, '#55585f', 0.08, 0.2, 0, {...ho, seg: 6})
      k.ball(0.022, glow, 0.08, 0.28, 0, {...ho, outline: false})
      break
    case 'mask':
      k.ball(0.17, d.cloth, 0, 0, 0, ho)
      k.add(new THREE.SphereGeometry(0.176, 20, 14, Math.PI * 0.2, Math.PI * 0.6, Math.PI * 0.2, Math.PI * 0.6), '#f4efe6', 0, 0, 0.004, {...ho, ry: -Math.PI / 2})
      for (const side of [-1, 1]) k.box(0.05, 0.014, 0.01, glow, side * 0.06, 0.02, 0.172, {...ho, rz: side * 0.25, outline: false})
      k.cone(0.012, 0.04, d.accent, 0, 0.1, 0.165, {...ho, rx: Math.PI, seg: 5, outline: false})
      break
    case 'lantern': {
      k.cyl(0.13, 0.1, 0.04, '#2a2622', 0, 0.14, 0, {...ho, seg: 8})
      k.cyl(0.1, 0.13, 0.04, '#2a2622', 0, -0.14, 0, {...ho, seg: 8})
      k.cyl(0.11, 0.11, 0.26, k.glow(d.eye, 2.4), 0, 0, 0, {...ho, seg: 8, outline: false, cast: false})
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4
        k.box(0.016, 0.28, 0.016, '#2a2622', Math.cos(a) * 0.115, 0, Math.sin(a) * 0.115, ho)
      }
      const light = new THREE.PointLight(d.eye, 2.5, 5, 1.8)
      head.add(light)
      k.tick(time => (light.intensity = 2.5 + Math.sin(time * 9) * 0.25 + Math.sin(time * 23) * 0.15))
      break
    }
    case 'diver':
      k.ball(0.2, '#c08a3a', 0, 0, 0, ho)
      k.cyl(0.11, 0.11, 0.04, '#8a5a1e', 0, 0, 0.18, {...ho, rx: Math.PI / 2, seg: 16})
      k.cyl(0.09, 0.09, 0.045, k.glow(d.eye, 1.6), 0, 0, 0.185, {...ho, rx: Math.PI / 2, seg: 16, outline: false, cast: false})
      for (const side of [-1, 1]) k.cyl(0.05, 0.05, 0.03, '#8a5a1e', side * 0.195, 0, 0, {...ho, rz: Math.PI / 2, seg: 12})
      k.cyl(0.21, 0.23, 0.05, '#8a5a1e', 0, -0.18, 0, {...ho, seg: 16})
      break
  }

  switch (d.hat) {
    case 'top':
      k.cyl(0.24, 0.24, 0.02, d.hair, 0, 0.14, 0, {...ho, seg: 20})
      k.cyl(0.14, 0.15, 0.22, d.hair, 0, 0.26, 0, {...ho, seg: 20})
      k.cyl(0.152, 0.152, 0.04, d.accent, 0, 0.18, 0, {...ho, seg: 20, outline: false})
      break
    case 'visor':
      k.add(new THREE.TorusGeometry(0.172, 0.018, 8, 24), d.accent, 0, 0.075, 0, {...ho, rx: Math.PI / 2})
      k.add(new THREE.CylinderGeometry(0.26, 0.26, 0.012, 20, 1, false, -Math.PI / 3, (Math.PI * 2) / 3), k.mat('#1f8f5a', {opacity: 0.75}), 0, 0.07, 0.02, ho)
      break
    case 'straw':
      k.cone(0.36, 0.14, '#d9b96a', 0, 0.17, 0, {...ho, seg: 24})
      k.cyl(0.17, 0.17, 0.02, d.accent, 0, 0.125, 0, {...ho, seg: 20, outline: false})
      break
    case 'hood':
      k.add(new THREE.SphereGeometry(0.21, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.62), d.cloth, 0, 0.01, -0.03, {...ho, rx: -0.35})
      k.cone(0.1, 0.2, d.cloth, 0, 0.1, -0.22, {...ho, rx: -1.9, seg: 8})
      break
    case 'leaf':
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2
        k.cone(0.035, 0.13, i % 2 ? '#4f9a3f' : '#7cc254', Math.cos(a) * 0.165, 0.1, Math.sin(a) * 0.165, {...ho, rx: Math.sin(a) * 0.7, rz: -Math.cos(a) * 0.7, seg: 5})
      }
      break
    case 'cap':
      k.add(new THREE.SphereGeometry(0.182, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.4), d.accent, 0, 0.02, 0, ho)
      k.rbox(0.2, 0.02, 0.16, d.accent, 0, 0.075, 0.2, ho)
      break
    case 'halo':
      k.add(new THREE.TorusGeometry(0.15, 0.014, 8, 32), k.glow(d.eye, 3), 0, 0.3, 0, {...ho, rx: Math.PI / 2, outline: false, cast: false})
      break
    case 'none':
      break
  }

  // A slow idle: breathing, and the head drifting between the cards and the player.
  k.tick(time => {
    body.position.y = Math.sin(time * 1.4) * 0.006
    head.rotation.y = Math.sin(time * 0.37) * 0.28
    head.rotation.x = 0.1 + Math.sin(time * 0.53) * 0.07
  })
}

const CARD_W = 0.21
const CARD_D = 0.3

const drawFace = (card: Card): THREE.CanvasTexture => {
  const suit = SUIT_INFO[card.suit]
  const canvas = document.createElement('canvas')
  canvas.width = 280
  canvas.height = 400
  const c = canvas.getContext('2d')!
  c.fillStyle = '#fbf8ee'
  c.fillRect(0, 0, 280, 400)
  c.strokeStyle = suit.color
  c.lineWidth = 16
  c.strokeRect(8, 8, 264, 384)
  c.strokeStyle = suit.ink
  c.lineWidth = 2
  c.strokeRect(24, 24, 232, 352)
  c.fillStyle = suit.ink
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.font = 'bold 84px system-ui, sans-serif'
  c.fillText(card.rank, 70, 78)
  c.font = '150px system-ui, sans-serif'
  c.fillText(suit.glyph, 140, 220)
  c.save()
  c.translate(210, 322)
  c.rotate(Math.PI)
  c.font = 'bold 84px system-ui, sans-serif'
  c.fillText(card.rank, 0, 0)
  c.restore()
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

const drawBack = (color: Col): THREE.CanvasTexture => {
  const canvas = document.createElement('canvas')
  canvas.width = 280
  canvas.height = 400
  const c = canvas.getContext('2d')!
  const base = new THREE.Color(color)
  c.fillStyle = '#fbf8ee'
  c.fillRect(0, 0, 280, 400)
  c.fillStyle = base.getStyle()
  c.fillRect(16, 16, 248, 368)
  c.strokeStyle = base.clone().lerp(new THREE.Color('#ffffff'), 0.45).getStyle()
  c.lineWidth = 3
  for (let i = -400; i < 400; i += 28) {
    c.beginPath()
    c.moveTo(i, 0)
    c.lineTo(i + 400, 400)
    c.moveTo(i + 400, 0)
    c.lineTo(i, 400)
    c.stroke()
  }
  c.fillStyle = '#fbf8ee'
  c.beginPath()
  for (let i = 0; i < 6; i++) c.lineTo(140 + Math.cos((i / 6) * Math.PI * 2) * 52, 200 + Math.sin((i / 6) * Math.PI * 2) * 52)
  c.fill()
  c.fillStyle = base.getStyle()
  c.beginPath()
  c.arc(140, 200, 24, 0, Math.PI * 2)
  c.fill()
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

/** The cards on the table. Rebuilt whenever the hand changes. */
export class CardLayer {
  private readonly group = new THREE.Group()
  private readonly kit: Kit
  private readonly geometry = new THREE.BoxGeometry(CARD_W, 0.004, CARD_D)
  private readonly edge: THREE.Material
  private readonly back: THREE.Material
  private readonly faces = new Map<number, THREE.Material>()

  constructor(kit: Kit, backColor: Col) {
    this.kit = kit
    this.edge = kit.mat('#f1ecdf')
    this.back = kit.mat('#ffffff', {map: drawBack(backColor)})
    kit.root.add(this.group)
  }

  private place(card: Card, x: number, z: number, faceUp: boolean, turn: number, lift: number) {
    let face = this.faces.get(card.id)
    if (!face) {
      face = this.kit.mat('#ffffff', {map: drawFace(card)})
      this.faces.set(card.id, face)
    }
    const {edge, back} = this
    const mesh = new THREE.Mesh(this.geometry, [edge, edge, faceUp ? face : back, faceUp ? back : face, edge, edge])
    mesh.position.set(x, TOP + 0.004 + lift, z)
    mesh.rotation.y = turn
    mesh.castShadow = mesh.receiveShadow = true
    mesh.add(new THREE.Mesh(this.geometry, this.kit.ink))
    this.group.add(mesh)
  }

  show(round: Round | null) {
    this.group.clear()
    if (!round) return
    const over = round.phase === 'done'
    // Hands fan out from the middle, each card overlapping the last a little.
    const spread = (count: number) => Math.min(0.235, 1.1 / Math.max(1, count))
    round.dealer.forEach((card, i) => {
      const gap = spread(round.dealer.length)
      this.place(card, (i - (round.dealer.length - 1) / 2) * gap, -0.68, over || i === 0, (i % 2 ? -1 : 1) * 0.04, i * 0.0045)
    })
    round.player.forEach(({card}, i) => {
      const gap = spread(round.player.length)
      this.place(card, (i - (round.player.length - 1) / 2) * gap, 0.1, true, (i % 2 ? 1 : -1) * 0.05, i * 0.0045)
    })
  }

  /** Frees the card pictures, including cards no longer on the table. */
  dispose() {
    for (const material of [...this.faces.values(), this.back]) {
      ;(material as THREE.MeshToonMaterial).map?.dispose()
      material.dispose()
    }
    this.geometry.dispose()
  }
}
