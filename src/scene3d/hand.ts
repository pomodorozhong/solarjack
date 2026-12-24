// The cards: their pictures, painted in code, and how the two hands lie on the table.

import * as THREE from 'three'
import {SUIT_INFO, type Card, type Suit} from '../lib/blackjack/cards.ts'
import type {Round} from '../lib/blackjack/engine.ts'
import type {Kit} from './kit.ts'
import {CARD_D, CARD_W, fan, HOLD, REST, TOP} from './layout.ts'
import {tint} from './shapes.ts'

type Pen = CanvasRenderingContext2D

const PAPER = '#f8f3e6'
const [W, H] = [512, 720]
/** Width of the dark line painted round a card, and how round its corners are. */
const LINE = 9
const ROUND = 40

/** Wind's own sky blue is nearly as light as the paper, so a card wears it deeper. The other suits stand out as they are. */
const INKS: Record<Suit, {color: string; ink: string}> = {...SUIT_INFO, wind: {color: '#38A6CC', ink: '#0F4A60'}}

const box = (c: Pen, inset: number, radius: number) => {
  c.beginPath()
  c.roundRect(inset, inset, W - inset * 2, H - inset * 2, radius)
}

// Each suit's sign, about 100 units from its middle to its edge.
const signs: Record<Suit, (c: Pen, color: string, ink: string) => void> = {
  solar: (c, color, ink) => {
    // A hexagon panel with its rays.
    for (let i = 0; i < 12; i++) {
      c.save()
      c.rotate((i / 12) * Math.PI * 2)
      c.beginPath()
      for (const [x, y] of [[-13, -62], [0, i % 2 ? -88 : -102], [13, -62]]) c.lineTo(x, y)
      c.closePath()
      c.fill()
      c.stroke()
      c.restore()
    }
    c.beginPath()
    for (let i = 0; i < 6; i++) c.lineTo(Math.cos((i / 6) * Math.PI * 2) * 60, Math.sin((i / 6) * Math.PI * 2) * 60)
    c.closePath()
    c.fillStyle = color
    c.fill()
    c.stroke()
    c.beginPath()
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI
      c.moveTo(Math.cos(a) * 52, Math.sin(a) * 52)
      c.lineTo(-Math.cos(a) * 52, -Math.sin(a) * 52)
    }
    c.strokeStyle = ink
    c.stroke()
  },
  tidal: c => {
    // Three rolling waves.
    for (let row = 0; row < 3; row++) {
      const y = -48 + row * 50
      c.beginPath()
      c.moveTo(-96, y + 26)
      for (let i = 0; i < 2; i++) {
        const x = -96 + i * 96
        c.bezierCurveTo(x + 20, y - 46, x + 74, y - 44, x + 78, y - 6)
        c.bezierCurveTo(x + 62, y - 20, x + 46, y + 4, x + 96, y + 26)
      }
      c.closePath()
      c.fill()
      c.stroke()
    }
  },
  recycle: c => {
    // Three arrows chasing each other round.
    for (let i = 0; i < 3; i++) {
      c.save()
      c.rotate((i / 3) * Math.PI * 2)
      c.beginPath()
      c.arc(0, 0, 84, -2.5, -1.05)
      c.lineTo(Math.cos(-1.05) * 104, Math.sin(-1.05) * 104)
      c.lineTo(Math.cos(-0.5) * 68, Math.sin(-0.5) * 68)
      c.lineTo(Math.cos(-1.05) * 30, Math.sin(-1.05) * 30)
      c.lineTo(Math.cos(-1.05) * 50, Math.sin(-1.05) * 50)
      c.arc(0, 0, 50, -1.05, -2.5, true)
      c.closePath()
      c.fill()
      c.stroke()
      c.restore()
    }
  },
  biomass: (c, _, ink) => {
    // A sprout with two leaves.
    c.beginPath()
    c.moveTo(0, 98)
    c.quadraticCurveTo(-8, 40, 0, 0)
    c.strokeStyle = ink
    c.lineWidth *= 2
    c.stroke()
    c.lineWidth /= 2
    for (const side of [-1, 1]) {
      const y = side < 0 ? 20 : -4
      c.beginPath()
      c.moveTo(0, y)
      c.bezierCurveTo(side * 10, y - 70, side * 66, y - 96, side * 98, y - 84)
      c.bezierCurveTo(side * 100, y - 30, side * 60, y + 14, 0, y)
      c.closePath()
      c.fill()
      c.stroke()
      c.beginPath()
      c.moveTo(0, y)
      c.quadraticCurveTo(side * 34, y - 40, side * 68, y - 58)
      c.stroke()
    }
  },
  geothermal: c => {
    // Steam over a glowing vent.
    c.beginPath()
    c.ellipse(0, 62, 88, 34, 0, 0, Math.PI * 2)
    c.fill()
    c.stroke()
    for (let i = -1; i <= 1; i++) {
      const [x, y] = [i * 44, i ? 40 : 52]
      c.beginPath()
      c.moveTo(x - 11, y)
      c.bezierCurveTo(x - 40, y - 50, x + 22, y - 70, x - 8, y - 132)
      c.bezierCurveTo(x + 46, y - 84, x - 14, y - 50, x + 11, y)
      c.closePath()
      c.fill()
      c.stroke()
    }
  },
  wind: c => {
    // A pinwheel of four curled blades.
    for (let i = 0; i < 4; i++) {
      c.save()
      c.rotate((i / 4) * Math.PI * 2)
      c.beginPath()
      c.moveTo(0, 0)
      c.bezierCurveTo(-34, -40, -30, -98, 22, -100)
      c.bezierCurveTo(70, -92, 62, -34, 0, 0)
      c.closePath()
      c.fill()
      c.stroke()
      c.restore()
    }
    c.beginPath()
    c.arc(0, 0, 15, 0, Math.PI * 2)
    c.fillStyle = PAPER
    c.fill()
    c.stroke()
  },
}

const sign = (c: Pen, suit: Suit, x: number, y: number, size: number) => {
  const {color, ink} = INKS[suit]
  c.save()
  c.translate(x, y)
  c.scale(size / 100, size / 100)
  c.fillStyle = color
  c.strokeStyle = ink
  c.lineWidth = 9
  c.lineJoin = c.lineCap = 'round'
  signs[suit](c, color, ink)
  c.restore()
}

const picture = (paint: (c: Pen) => void): THREE.CanvasTexture => {
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  paint(canvas.getContext('2d')!)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 16
  return map
}

const drawFace = (card: Card, line: string) =>
  picture(c => {
    const {color, ink} = INKS[card.suit]
    // The whole canvas is the line's colour, so the card's thin sides come out dark as well.
    c.fillStyle = line
    c.fillRect(0, 0, W, H)
    c.fillStyle = PAPER
    box(c, LINE, ROUND - LINE)
    c.fill()
    // A panel in the suit's colour tells suits apart from across the table.
    c.fillStyle = tint(color, 0.72)
    c.strokeStyle = color
    c.lineWidth = 12
    c.beginPath()
    c.roundRect(212, 44, W - 212 - 36, H - 88, 26)
    c.fill()
    c.stroke()
    const court = card.rank === 'J' || card.rank === 'Q' || card.rank === 'K'
    sign(c, card.suit, 344, court ? 420 : 360, 116)
    if (court) {
      c.fillStyle = color
      c.strokeStyle = ink
      c.lineWidth = 10
      c.lineJoin = 'round'
      c.beginPath()
      for (const [x, y] of [[276, 196], [264, 112], [308, 148], [344, 92], [380, 148], [424, 112], [412, 196]]) c.lineTo(x, y)
      c.closePath()
      c.fill()
      c.stroke()
    }
    // The rank is drawn tall, because the player sees the card lying down.
    c.fillStyle = tint(ink, -0.72)
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.save()
    c.translate(112, 178)
    c.scale(1, 1.42)
    c.font = `900 ${card.rank === '10' ? 168 : 204}px system-ui, "Arial Black", sans-serif`
    c.fillText(card.rank, 0, 0, 176)
    c.restore()
    sign(c, card.suit, 112, 408, 66)
    // The far corner reads the right way up from the dealer's side.
    c.save()
    c.translate(112, 604)
    c.rotate(Math.PI)
    c.font = '900 96px system-ui, "Arial Black", sans-serif'
    c.fillText(card.rank, 0, 0, 130)
    c.restore()
  })

const drawBack = (kit: Kit) =>
  picture(c => {
    const {cardBack, cardArt} = kit.def
    const pale = new THREE.Color(cardBack).lerp(new THREE.Color(PAPER), 0.72).getStyle()
    const mid = new THREE.Color(cardBack).lerp(new THREE.Color(PAPER), 0.2).getStyle()
    c.fillStyle = kit.ink.color.getStyle()
    c.fillRect(0, 0, W, H)
    c.fillStyle = PAPER
    box(c, LINE, ROUND - LINE)
    c.fill()
    c.fillStyle = new THREE.Color(cardBack).getStyle()
    box(c, 34, 18)
    c.fill()
    c.save()
    c.clip()
    // Rays from the middle, in two close shades.
    c.translate(W / 2, H / 2)
    c.fillStyle = mid
    for (let i = 0; i < 24; i += 2) {
      c.beginPath()
      c.moveTo(0, 0)
      for (const step of [0, 1]) c.lineTo(Math.cos(((i + step) / 24) * Math.PI * 2) * 500, Math.sin(((i + step) / 24) * Math.PI * 2) * 500)
      c.fill()
    }
    c.restore()
    c.strokeStyle = pale
    c.lineWidth = 7
    box(c, 54, 10)
    c.stroke()
    c.save()
    c.translate(W / 2, H / 2)
    c.strokeStyle = c.fillStyle = pale
    c.lineWidth = 12
    c.lineJoin = c.lineCap = 'round'
    if (cardArt) cardArt(c)
    else {
      for (let i = 0; i < 12; i++) {
        c.save()
        c.rotate((i / 12) * Math.PI * 2)
        c.beginPath()
        for (const [x, y] of [[-17, -104], [0, i % 2 ? -140 : -170], [17, -104]]) c.lineTo(x, y)
        c.fill()
        c.restore()
      }
      c.beginPath()
      for (let i = 0; i < 6; i++) c.lineTo(Math.cos((i / 6) * Math.PI * 2) * 84, Math.sin((i / 6) * Math.PI * 2) * 84)
      c.closePath()
      c.stroke()
      c.beginPath()
      c.arc(0, 0, 34, 0, Math.PI * 2)
      c.fill()
    }
    c.restore()
  })

const backs = new WeakMap<Kit, THREE.Material>()

/** The card back, one material for the whole scene: the cards, the shoe and the discards. */
export const backMaterial = (kit: Kit): THREE.Material => {
  let back = backs.get(kit)
  if (!back) backs.set(kit, (back = kit.mat('#ffffff', {map: drawBack(kit)})))
  return back
}

/**
 * A card lying flat with its picture on top. The sides take their colour from the picture's dark
 * border, so a card is a single draw and its outline can never come loose from it.
 */
const cardShape = (): THREE.BufferGeometry => {
  const r = (ROUND / W) * CARD_W
  const [w, d] = [CARD_W / 2 - r, CARD_D / 2 - r]
  const shape = new THREE.Shape()
  shape.absarc(w, d, r, 0, Math.PI / 2)
  shape.absarc(-w, d, r, Math.PI / 2, Math.PI)
  shape.absarc(-w, -d, r, Math.PI, Math.PI * 1.5)
  shape.absarc(w, -d, r, Math.PI * 1.5, Math.PI * 2)
  const card = new THREE.ExtrudeGeometry(shape, {depth: 0.003, bevelEnabled: false, curveSegments: 5})
  const {position, uv} = card.attributes
  for (let i = 0; i < position.count; i++) uv.setXY(i, position.getX(i) / CARD_W + 0.5, position.getY(i) / CARD_D + 0.5)
  card.clearGroups()
  return card.rotateX(-Math.PI / 2)
}

/** The cards on the table. Rebuilt whenever the hand changes. */
export class CardLayer {
  private readonly group = new THREE.Group()
  /** Leans back with the dealer's card rest. */
  private readonly rest = new THREE.Group()
  private readonly kit: Kit
  private readonly geometry = cardShape()
  private readonly back: THREE.Material
  private readonly faces = new Map<number, THREE.Material>()

  constructor(kit: Kit) {
    this.kit = kit
    this.back = backMaterial(kit)
    this.rest.position.set(0, TOP + REST.low + REST.near * Math.tan(REST.tilt) + 0.002, REST.z)
    this.rest.rotation.x = REST.tilt
    kit.root.add(this.group, this.rest)
  }

  private place(card: Card, parent: THREE.Group, faceUp: boolean, x: number, y: number, z: number, turn: number) {
    let face = this.faces.get(card.id)
    if (faceUp && !face) {
      face = this.kit.mat('#ffffff', {map: drawFace(card, this.kit.ink.color.getStyle())})
      this.faces.set(card.id, face)
    }
    const mesh = new THREE.Mesh(this.geometry, faceUp ? face : this.back)
    mesh.position.set(x, y, z)
    mesh.rotation.y = turn
    // A card is too thin for its shadow to show, and its dark border already sets it off.
    mesh.receiveShadow = true
    parent.add(mesh)
  }

  show(round: Round | null) {
    this.group.clear()
    this.rest.clear()
    if (!round) return
    const over = round.phase === 'done'
    fan(round.dealer.length, 'dealer').forEach(({x, turn}, i) => {
      this.place(round.dealer[i], this.rest, over || i === 0, x, i * 0.0035, 0, turn)
    })
    fan(round.player.length, 'player').forEach(({x, turn}, i) => {
      this.place(round.player[i].card, this.group, true, x, TOP + 0.003 + i * 0.0035, HOLD.player + Math.abs(x) * 0.03, turn)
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
