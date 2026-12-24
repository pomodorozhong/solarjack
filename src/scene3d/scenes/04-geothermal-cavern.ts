import * as THREE from 'three'
import type {Col, Kit, Opt, SceneDef, Vec} from '../kit.ts'
import {TOP} from '../layout.ts'
import {chestOf} from '../dealer.ts'
import {drape, loft, ribbon as strap, sweep, tube, type Front} from '../shapes.ts'
import {edgeOf} from '../table.ts'
import {PI, base} from './props.ts'

// The idea: everything is hexagonal basalt, near things are cool and dark, and the far end of the cave
// glows. Magma lights the rock from below, painted on as flat tiers of heat: hot, warm, cold.

const COLD = '#6f6778'
const COLD2 = '#5a5266'
const IRON = '#3b3742'
const COPPER = '#c8743c'
const GREEN = '#3f8f82'
const LEATHER = '#8a4c2c'

/** Lava lies this far below the ledge the table stands on. */
const LAKE = -0.45
const ROOF = 7.2

type Pen = CanvasRenderingContext2D

const picture = (w: number, h: number, draw: (c: Pen) => void) => {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d')!)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.anisotropy = 8
  return map
}

/** A surface that shows a painted picture as it is, whatever the light. */
const painted = (map: THREE.Texture, power: number, fog = true) =>
  new THREE.MeshBasicMaterial({map, color: new THREE.Color(power, power, power), fog, side: THREE.DoubleSide})

const hexagon = (c: Pen, x: number, y: number, r: number, wobble: (i: number) => number = () => 1) => {
  c.beginPath()
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * PI * 2 + PI / 6
    c.lineTo(x + Math.cos(a) * r * wobble(i), y + Math.sin(a) * r * wobble(i))
  }
  c.closePath()
}

/** Plates of dark crust drifting on orange lava, with a yellow core showing in the widest gaps. */
const crustMap = (k: Kit) =>
  picture(1024, 1024, c => {
    c.fillStyle = '#ff8a1e'
    c.fillRect(0, 0, 1024, 1024)
    const n = 6
    const step = 1024 / n
    const plates: {x: number; y: number; size: number; bend: number[]}[] = []
    for (let row = 0; row < n; row++) {
      for (let col = 0; col < n; col++) {
        plates.push({x: (col + (row % 2) / 2) * step, y: row * step, size: k.rand() < 0.24 ? 0 : 0.34 + k.rand() * 0.2, bend: Array.from({length: 6}, () => 0.82 + k.rand() * 0.3)})
      }
    }
    // Each layer in turn, and every plate again past the edges, so the picture repeats without a seam.
    const layer = (color: string, grow: number, bare: boolean) => {
      c.fillStyle = color
      for (const {x, y, size, bend} of plates) {
        if (bare !== (size === 0)) continue
        for (const dx of [-1024, 0, 1024]) {
          for (const dy of [-1024, 0, 1024]) {
            hexagon(c, x + dx, y + dy, step * ((size || 0.4) + grow), i => bend[i])
            c.fill()
          }
        }
      }
    }
    layer('#ffd04a', 0, true)
    layer('#e8440c', 0.09, false)
    layer('#7a1c0c', 0.03, false)
    layer('#3a1714', -0.03, false)
  })

/** Long drips of three flat tones, for lava running down. */
const dripMap = (k: Kit) =>
  picture(512, 1024, c => {
    c.fillStyle = '#ff7418'
    c.fillRect(0, 0, 512, 1024)
    const drips = (color: string, count: number, wide: number, long: number) => {
      c.fillStyle = color
      for (let i = 0; i < count; i++) {
        const x = ((i + 0.2 + k.rand() * 0.6) / count) * 512
        const y = k.rand() * 1024
        const w = wide * (0.6 + k.rand() * 0.7)
        const h = long * (0.6 + k.rand() * 0.7)
        for (const dy of [-1024, 0]) {
          c.beginPath()
          c.moveTo(x, y + dy)
          c.bezierCurveTo(x + w * 0.3, y + dy + h * 0.4, x + w, y + dy + h * 0.7, x + w * 0.6, y + dy + h)
          c.quadraticCurveTo(x, y + dy + h * 1.08, x - w * 0.6, y + dy + h)
          c.bezierCurveTo(x - w, y + dy + h * 0.7, x - w * 0.3, y + dy + h * 0.4, x, y + dy)
          c.fill()
        }
      }
    }
    drips('#d8380a', 7, 34, 620)
    drips('#ffae30', 8, 30, 560)
    drips('#ffe27a', 5, 15, 420)
  })

/** The far end of the cave: more basalt, seen through the heat. Each column steps from dark to blazing at its foot. */
const farGlow = (k: Kit) =>
  picture(2048, 1024, c => {
    c.fillStyle = '#4a1414'
    c.fillRect(0, 0, 2048, 1024)
    const tiers: [string, string, number, number][] = [
      ['#64201a', '#581a17', 330, 90], ['#8c3018', '#7c2915', 500, 80], ['#bd4c1a', '#aa4116', 625, 60], ['#e27226', '#d06420', 735, 40], ['#f8a844', '#ee9836', 805, 22],
    ]
    for (let x = 0; x < 2048; ) {
      const w = 26 + k.rand() * 14
      const jut = k.rand() - 0.5
      for (const [front, side, top, uneven] of tiers) {
        // Every column's tiers move together, and all of them swell in the middle, where the cave opens.
        const y = top - Math.cos((x / 2048 - 0.5) * PI) * 50 + (jut + (k.rand() - 0.5) * 0.5) * uneven
        c.fillStyle = front
        c.fillRect(x, y, w, 1024)
        c.fillStyle = side
        c.fillRect(x, y + 5, w * 0.3, 1024)
      }
      x += w
    }
  })

/** A strip of falling lava. `path` runs from its lip to its foot; its edges waver. */
const ribbon = (path: Vec[], width: number, side: THREE.Vector3, bulge: number): THREE.BufferGeometry => {
  const curve = new THREE.CatmullRomCurve3(path.map(p => new THREE.Vector3(...p)), false, 'centripetal')
  const out = new THREE.Vector3(-side.z, 0, side.x)
  const [rows, cols] = [36, 8]
  const positions: number[] = []
  const uvs: number[] = []
  const index: number[] = []
  for (let r = 0; r <= rows; r++) {
    const t = r / rows
    const at = curve.getPoint(t)
    const wide = width * (0.8 + 0.34 * t * t + Math.sin(t * 17 + width * 5) * 0.06)
    for (let i = 0; i <= cols; i++) {
      const s = i / cols - 0.5
      const p = at.clone().addScaledVector(side, s * wide + Math.sin(t * 9) * 0.05).addScaledVector(out, Math.cos(s * PI) * bulge)
      positions.push(p.x, p.y, p.z)
      uvs.push(i / cols, 1 - t * 1.3)
      if (r < rows && i < cols) {
        const a = r * (cols + 1) + i
        index.push(a, a + cols + 1, a + 1, a + 1, a + cols + 1, a + cols + 2)
      }
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return geometry
}

/** Centres of a honeycomb of columns with this radius. */
const honeycomb = (r: number, x0: number, x1: number, z0: number, z1: number, each: (x: number, z: number) => void) => {
  const [dx, dz] = [r * Math.sqrt(3), r * 1.5]
  for (let row = 0, z = z0; z <= z1; row++, z += dz) for (let x = x0 + (row % 2) * dx * 0.5; x <= x1; x += dx) each(x, z)
}

const rocks = (k: Kit) => ({
  cold: k.mat(COLD, {emissive: '#1a1526', power: 1}),
  cold2: k.mat(COLD2, {emissive: '#15111f', power: 1}),
  warm: k.mat('#a4705a', {emissive: '#3a1a14', power: 1}),
  hot: k.mat('#e0874a', {emissive: '#a8460e', power: 1}),
})
type Rocks = ReturnType<typeof rocks>

/** How high the table's ledge reaches: its shape seen from above. */
const onLedge = (x: number, z: number) =>
  (x / 3.3) ** 2 + ((z + 0.3) / 3.1) ** 2 < 1 || Math.hypot(x + 3.9, z + 3.3) < 1.75 || Math.hypot(x + 3.9, z - 0.3) < 1.3 || Math.hypot(x - 3.5, z + 1.6) < 1.75

/** 1 on the line where the cave wall stands, more behind it. */
const wallAt = (x: number, z: number) => Math.hypot(x / 6.7, (z + 1) / 8.6)

const FALL: Vec = [4.7, 5.3, -7.3]
const FALL2: Vec = [-6.35, 4.6, -1.9]

const buildCave = (k: Kit, rock: Rocks) => {
  // The ledge: hexagonal column heads, a little uneven, with embers in the cracks towards the lava.
  honeycomb(0.4, -6.4, 6.4, -6, 3.4, (x, z) => {
    if (!onLedge(x, z)) return
    const near = Math.hypot(x / 1.7, (z + 0.4) / 1.7) < 1
    const edge = !onLedge(x * 1.17, (z + 0.3) * 1.17 - 0.3)
    const top = near ? -k.rand() * 0.012 : -0.03 + Math.floor(k.rand() * 3) * 0.03
    const c = edge ? rock.warm : k.rand() < 0.45 ? rock.cold2 : rock.cold
    k.cyl(0.365, 0.385, 0.7, c, x, top - 0.35, z, {seg: 6, line: 0.6, cast: false})
    // Broken stumps stand along the rim, clear of the machines.
    if (edge && k.rand() < 0.4 && !(x < -2.4 && z < -1.6) && !(x > 2 && z > -3)) {
      const h = 0.15 + k.rand() * 0.45
      k.cyl(0.3, 0.32, h, rock.cold, x, h / 2, z, {seg: 6, line: 0.8})
    }
  })
  // The joints are dark under the table and near the seat, and glow only under the machines, where the lava is close.
  const [dark, ember] = [k.glow('#17121a', 1), k.glow('#e05a14', 0.9)]
  for (const [x, z, rx, rz, c] of [[0, -0.3, 3, 2.8, dark], [-3.9, 0.3, 1, 1, dark], [-3.9, -3.3, 1.45, 1.45, ember], [3.5, -1.6, 1.45, 1.45, ember]] as const) {
    k.add(new THREE.CircleGeometry(1, 40), c, x, c === dark ? -0.12 : -0.13, z, {rx: -PI / 2, outline: false, cast: false}).scale.set(rx, rz, 1)
  }

  // The walls: packed columns that climb in steps from the lava to the roof, hottest at the foot.
  honeycomb(0.52, -12, 12, -13.5, 5, (x, z) => {
    const e = wallAt(x, z)
    if (e < 1 || e > 1.52) return
    // The far end is open behind the dealer.
    const gap = Math.abs(x) / 3.6
    if (z < -6 && gap < 1) return
    const fall = Math.min(Math.hypot(x - FALL[0], (z - FALL[2] + 1.4) * 0.8), Math.hypot((x - FALL2[0] + 1.2) * 0.8, z - FALL2[2]))
    let top = e < 1.09 ? 0.1 + k.rand() * 1.1 : e < 1.2 ? 1.3 + k.rand() * 1.9 : ROOF + 0.3
    if (fall < 1.1) top = Math.min(top, FALL[1] - 0.5 - k.rand() * 0.4)
    top = Math.round(top / 0.22) * 0.22 + 0.04
    const c = k.rand() < 0.5 ? rock.cold : rock.cold2
    const turn = {seg: 6, outline: false, cast: false}
    const hot = Math.min(top - 0.08, LAKE + 0.45 + k.rand() * 0.5)
    const warm = Math.min(top - 0.04, hot + 0.5 + k.rand() * 0.9)
    const low = LAKE - 0.2
    k.cyl(0.49, 0.5, hot - low, rock.hot, x, (hot + low) / 2, z, turn)
    k.cyl(0.49, 0.49, warm - hot, rock.warm, x, (warm + hot) / 2, z, turn)
    const crown = k.cyl(0.49, 0.49, top - warm, c, x, (top + warm) / 2, z, turn)
    // One line round the whole column, not one round each tier.
    const whole = new THREE.CylinderGeometry(0.49, 0.5, top - low, 6).translate(0, (top + low) / 2 - (top + warm) / 2, 0)
    crown.add(k.outline(whole, 1.1))
    // Tall columns are cracked across, as real ones are.
    for (let y = warm + 0.6 + k.rand(); y < top - 0.4 && e > 1.09; y += 0.9 + k.rand() * 1.4) k.cyl(0.503, 0.503, 0.03, '#231d2c', x, y, z, turn)
  })

  // The roof: columns hanging like organ pipes, their ends warmed from below.
  honeycomb(0.62, -9.5, 9.5, -20.4, 2, (x, z) => {
    const e = wallAt(x, z)
    if (e > 1.32 && !(z < -8 && Math.abs(x) < 6)) return
    const middle = Math.max(0, 1 - Math.abs(x) / 3.4)
    let drop = 0.5 + k.rand() * 1.3 + Math.min(0.9, Math.max(0, e - 0.5)) * 1.5
    if (z < -5) drop = drop * (1 - middle * 0.55) + (1 - middle) * k.rand() * 0.8
    if (k.rand() < 0.12) drop += 0.9
    if (Math.hypot(x - FALL[0], z - FALL[2]) < 1.5) drop = 0.4
    const end = ROOF - drop
    const o = {seg: 6, outline: false, cast: false}
    const tip = 0.16 + k.rand() * 0.28
    k.cyl(0.585, 0.585, drop - tip + 0.4, k.rand() < 0.5 ? rock.cold : rock.cold2, x, (end + tip + ROOF + 0.4) / 2, z, o).add(
      k.outline(new THREE.CylinderGeometry(0.585, 0.52, drop + 0.4, 6).translate(0, -tip / 2, 0), 1.1),
    )
    k.cyl(0.585, 0.52, tip, rock.warm, x, end + tip / 2, z, o)
    // A few long drips of rock hang among them.
    if (k.rand() < 0.3 && middle < 0.4) {
      const h = 0.7 + k.rand() * 1.1
      k.cone(0.2, h, rock.cold2, x, end - h / 2 + 0.05, z, {rx: PI, seg: 6, cast: false})
    }
  })
  k.add(new THREE.PlaneGeometry(40, 40), '#1d1622', 0, ROOF + 0.2, -6, {rx: PI / 2, outline: false, cast: false})

  // Beyond the opening: islands and pillars that fade into the glow, kept low behind the dealer's head.
  for (const [x, z, h, r] of [[-4.6, -14, 3.4, 0.8], [-6, -15, 6, 1], [-3.2, -16, 1.6, 0.7], [4.4, -14.5, 2.4, 0.8], [6, -15, 5.4, 1], [2.9, -17, 1.3, 0.7], [-7.5, -17, 9, 1.4], [8, -17, 9, 1.4]]) {
    pillar(k, rock, x, z, h, r)
    pillar(k, rock, x + r * 1.5, z + 0.3, h * 0.7, r * 0.8)
  }
}

/** A pillar out in the lake: the walls' three tiers of heat, with a lighter tone on the side that faces the blaze. */
const pillar = (k: Kit, rock: Rocks, x: number, z: number, h: number, r: number) => {
  const o = {seg: 6, ry: PI / 6, outline: false, cast: false}
  const hot = Math.min(h * 0.45, 0.5 + h * 0.08)
  const warm = Math.min(h * 0.75, hot + 0.5 + h * 0.12)
  const whole = new THREE.CylinderGeometry(r, r, h, 6).translate(0, h / 2 - (h + warm) / 2, 0)
  const tiers = [[0, hot, rock.hot, '#ffa35a', '#c8581a'], [hot, warm, rock.warm, '#c0806a', '#55261c'], [warm, h, rock.cold2, '#7f6f8c', '#33202c']] as const
  for (const [low, high, c, light, glow] of tiers) {
    const [tall, y] = [high - low, LAKE + (low + high) / 2]
    const tier = k.cyl(r, r, tall, c, x, y, z, o)
    if (high === h) tier.add(k.outline(whole, 1.1))
    k.add(new THREE.CylinderGeometry(r * 1.006, r * 1.006, tall, 2, 1, true, x < 0 ? 0 : -PI, (PI * 2) / 3), k.mat(light, {emissive: glow, power: 1}), x, y, z, o)
  }
}

const buildLava = (k: Kit, rock: Rocks) => {
  const flat = {outline: false, cast: false}
  const crust = crustMap(k)
  crust.repeat.set(5, 5)
  k.add(new THREE.PlaneGeometry(44, 44), painted(crust, 1.2), 0, LAKE, -8, {...flat, rx: -PI / 2})
  k.add(new THREE.PlaneGeometry(60, 30), painted(farGlow(k), 0.95, false), 0, 7.5, -30, flat)

  const drips = dripMap(k)
  const lava = painted(drips, 1.22)
  const under = k.glow('#b8300a', 1)
  const fall = ([x, y, z]: Vec, width: number, ry: number) => {
    // `back` points into the wall, `side` along it.
    const [back, side] = [new THREE.Vector3(-Math.sin(ry), 0, -Math.cos(ry)), new THREE.Vector3(Math.cos(ry), 0, -Math.sin(ry))]
    const at = (inwards: number, height: number): Vec => [x + back.x * inwards, height, z + back.z * inwards]
    const path = (off: number) => [at(1.6 + off, y + 0.12), at(0.7 + off, y + 0.06), at(0.15 + off, y - 0.35), at(off, y - 1.4), at(off - 0.05, y - 3), at(off - 0.15, LAKE - 0.1)]
    k.add(ribbon(path(0.12), width * 1.25, side, 0.1), under, 0, 0, 0, flat)
    k.add(ribbon(path(0), width, side, 0.22), lava, 0, 0, 0, flat)
    // Where it lands the lava heaps up in rings.
    for (const [r, h, c] of [[0.95, 0.05, '#ff7a1e'], [0.72, 0.13, '#ffae34'], [0.45, 0.2, '#ffe48a']] as const) {
      k.cyl(r * width * 0.8, r * width, h, k.glow(c, 1.15), x, LAKE + h / 2, z + 0.15, {...flat, seg: 14})
    }
    // It breaks out from under a cluster of hanging columns, the outer ones longer, which hide where it starts.
    k.batch(() => {
      for (const [along, inwards, drop] of [[-1.32, 0.1, 1.1], [-0.44, 0.28, 0.3], [0.44, 0.22, 0.45], [1.32, 0.12, 0.85]]) {
        const [px, , pz] = at(inwards, 0)
        const [cx, cz, end, tip] = [px + side.x * along, pz + side.z * along, y - drop, 0.26]
        const o = {seg: 6, ry, outline: false, cast: false}
        const crown = k.cyl(0.5, 0.5, ROOF - end - tip, along < 0 ? rock.cold : rock.cold2, cx, (ROOF + end + tip) / 2, cz, o)
        crown.add(k.outline(new THREE.CylinderGeometry(0.5, 0.45, ROOF - end, 6).translate(0, -tip / 2, 0), 1.1))
        k.cyl(0.5, 0.45, tip, drop < 0.5 ? rock.hot : rock.warm, cx, end + tip / 2, cz, o)
      }
    })
  }
  fall(FALL, 1.5, -0.35)
  fall(FALL2, 0.85, PI / 2)
  k.tick((_, delta) => {
    drips.offset.y += delta * 0.11
    crust.offset.y += delta * 0.004
    crust.offset.x += delta * 0.0022
  })
}

/** A small stud. It has few sides, because there are so many of them. */
const rivet = (k: Kit, r: number, c: Col, x: number, y: number, z: number, o: Opt) => k.add(new THREE.SphereGeometry(r, 10, 6), c, x, y, z, o)

/** A pipe through some points, with bolted flanges where it turns. */
const pipe = (k: Kit, points: Vec[], r: number, c: Col, o: Opt = {}) => {
  points.forEach((p, i) => {
    if (i > 0 && i < points.length - 1) k.ball(r * 1.12, c, ...p, {line: 0.7, ...o})
    if (i === 0) return
    const [a, b] = [new THREE.Vector3(...points[i - 1]), new THREE.Vector3(...p)]
    const way = b.clone().sub(a)
    const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.clone().normalize())
    const piece = (radius: number, h: number, t: number, color: Col, line: number) => {
      const at = a.clone().addScaledVector(way, t)
      k.cyl(radius, radius, h, color, at.x, at.y, at.z, {seg: 16, line, ...o}).quaternion.copy(turn)
    }
    const length = way.length()
    piece(r, length, 0.5, c, 0.8)
    if (length < r * 5) return
    for (const t of [(r * 1.7) / length, 1 - (r * 1.7) / length]) piece(r * 1.35, r * 0.55, t, COPPER, 0.5)
  })
}

/** A round dial facing +z in its group, with a needle that trembles. */
const gauge = (k: Kit, parent: THREE.Object3D, r: number, speed: number) => {
  const o = {parent, cast: false}
  k.batch(() => {
    k.cyl(r, r, r * 0.5, COPPER, 0, 0, 0, {...o, rx: PI / 2, seg: 24, line: 0.45})
    k.cyl(r * 0.8, r * 0.8, r * 0.5, '#f1e4c8', 0, 0, r * 0.03, {...o, rx: PI / 2, seg: 24, outline: false})
    for (let i = 0; i < 9; i++) {
      const a = PI * (1.2 - (i / 8) * 1.4)
      k.box(r * 0.2, r * 0.07, r * 0.02, i > 5 ? '#d8380a' : '#2b2530', Math.cos(a) * r * 0.64, Math.sin(a) * r * 0.64, r * 0.285, {...o, rz: a, outline: false})
    }
  }, parent)
  const needle = new THREE.Group()
  needle.position.z = r * 0.31
  parent.add(needle)
  k.batch(() => {
    k.box(r * 0.6, r * 0.09, r * 0.03, '#c02a0c', r * 0.24, 0, 0, {parent: needle, outline: false, cast: false})
    k.cyl(r * 0.12, r * 0.12, r * 0.06, IRON, 0, 0, 0, {parent: needle, rx: PI / 2, seg: 12, outline: false, cast: false})
  }, needle)
  k.tick(time => (needle.rotation.z = 0.45 + Math.sin(time * speed) * 0.22 + Math.sin(time * speed * 7.3) * 0.05))
}

const standing = (parent: THREE.Object3D, x: number, y: number, z: number, ry = 0) => {
  const g = new THREE.Group()
  g.position.set(x, y, z)
  g.rotation.y = ry
  parent.add(g)
  return g
}

/** The hand wheel of a valve, facing +z. */
const wheel = (k: Kit, parent: THREE.Object3D, r: number, x: number, y: number, z: number, o: Opt = {}) => {
  const g = {parent, line: 0.6, ...o}
  k.add(new THREE.TorusGeometry(r, r * 0.13, 8, 24), '#c23a1a', x, y, z, g)
  for (let i = 0; i < 3; i++) k.rbox(r * 1.9, r * 0.16, r * 0.12, '#c23a1a', x, y, z, {...g, rz: (i / 3) * PI, line: 0.4})
  k.cyl(r * 0.24, r * 0.24, r * 0.5, IRON, x, y, z, {...g, rx: PI / 2, seg: 12})
}

/** Left: the well that taps the heat, which is why anyone is down here at all. */
const buildWell = (k: Kit) => {
  const g = standing(k.root, -3.55, 0, -3.7, 0.5)
  const o = {parent: g}
  k.batch(() => {
    k.cyl(0.72, 0.8, 0.22, IRON, 0, 0.12, 0, {...o, seg: 6})
    for (let i = 0; i < 6; i++) k.ball(0.05, COPPER, Math.cos((i / 6) * PI * 2 + 0.5) * 0.58, 0.25, Math.sin((i / 6) * PI * 2 + 0.5) * 0.58, {...o, line: 0.5})
    // The wellhead: a fat boiler with bands, a dome and a chimney.
    k.cyl(0.42, 0.42, 1.25, GREEN, 0, 0.85, 0, {...o, seg: 24})
    k.add(new THREE.SphereGeometry(0.42, 24, 10, 0, PI * 2, 0, PI / 2), GREEN, 0, 1.47, 0, o)
    for (const y of [0.32, 0.85, 1.42]) k.cyl(0.455, 0.455, 0.09, COPPER, 0, y, 0, {...o, seg: 24, line: 0.6})
    for (let i = 0; i < 12; i++) for (const y of [0.32, 1.42]) rivet(k, 0.022, '#e8b074', Math.cos((i / 12) * PI * 2) * 0.46, y, Math.sin((i / 12) * PI * 2) * 0.46, {...o, line: 0.35, cast: false})
    k.cyl(0.11, 0.13, 0.55, IRON, 0, 2.05, 0, {...o, seg: 14})
    k.cyl(0.18, 0.13, 0.12, COPPER, 0, 2.34, 0, {...o, seg: 14, line: 0.6})
    // A firebox door with the heat showing through its slots.
    k.rbox(0.36, 0.34, 0.08, IRON, 0, 0.58, 0.41, {...o, line: 0.7})
    for (let i = 0; i < 3; i++) k.rbox(0.25, 0.04, 0.03, k.glow('#ff8a2a', 1.6), 0, 0.49 + i * 0.09, 0.45, {...o, outline: false})
    wheel(k, g, 0.17, 0.72, 1.05, 0.26, {cast: false})
    k.cyl(0.05, 0.05, 0.3, IRON, 0.72, 1.05, 0.12, {...o, rx: PI / 2, seg: 10, line: 0.6})
    pipe(k, [[0.38, 1.05, 0], [1.05, 1.05, 0], [1.05, -0.4, 0]], 0.1, COPPER, o)
    pipe(k, [[-0.38, 1.2, 0], [-1, 1.2, 0], [-1, 3.2, -0.3], [-2.2, 3.2, -1.6]], 0.13, GREEN, o)
  })
  const dial = new THREE.Group()
  dial.position.set(0, 1.13, 0.47)
  g.add(dial)
  gauge(k, dial, 0.19, 1.9)

  k.batch(() => {
    // The main runs along the left wall on trestles.
    pipe(k, [[-4.2, 0.62, -2.9], [-4.35, 0.62, -0.8], [-4.35, 0.62, 1.3], [-4.35, 2.4, 1.6], [-5.6, 2.4, 2.4]], 0.17, GREEN)
    pipe(k, [[-4.2, 0.28, -2.9], [-4.4, 0.28, 1.2], [-5.5, 0.28, 2.2]], 0.09, COPPER)
    for (const z of [-2, -0.2, 1]) {
      k.rbox(0.09, 0.62, 0.09, IRON, -4.08, 0.31, z, {line: 0.7})
      k.rbox(0.62, 0.08, 0.1, IRON, -4.3, 0.42, z, {line: 0.7})
      k.rbox(0.24, 0.05, 0.2, IRON, -4.08, 0.04, z, {line: 0.6})
    }
    // A guard rail between the table and the drop, and spare gas bottles beside it.
    for (const [x, z] of [[-2.75, -2.55], [-3.35, -1.85]]) {
      k.cyl(0.035, 0.045, 1, IRON, x, 0.5, z, {seg: 8, line: 0.7})
      k.ball(0.055, COPPER, x, 1.02, z, {line: 0.5})
    }
    for (const y of [0.5, 0.92]) k.limb([-2.75, y, -2.55], [-3.35, y, -1.85], 0.024, IRON, {line: 0.6})
    for (const [x, z, c] of [[-3.45, 0.05, '#c23a1a'], [-3.2, 0.32, GREEN], [-3.62, 0.42, '#c23a1a']] as const) {
      k.add(loft([[0.02, 0.12, 0.12], [0.62, 0.125, 0.125], [0.74, 0.09, 0.09], [0.79, 0.04, 0.04]], {power: 2, seg: 18}), c, x, 0, z)
      k.cyl(0.03, 0.03, 0.1, COPPER, x, 0.83, z, {seg: 10, line: 0.5})
      k.cyl(0.128, 0.128, 0.07, '#e9dcc0', x, 0.45, z, {seg: 18, outline: false, cast: false})
      k.rbox(0.1, 0.025, 0.03, IRON, x, 0.885, z, {line: 0.4})
    }
    // A coil of hose.
    for (let i = 0; i < 3; i++) k.add(new THREE.TorusGeometry(0.24 - i * 0.012, 0.035, 8, 26), '#c8603a', -2.35, 0.05 + i * 0.06, 0.25, {rx: PI / 2, line: 0.6})
    // A crate of tools.
    k.rbox(0.62, 0.36, 0.42, '#7a4a30', -3.05, 0.2, -0.75, {ry: 0.5})
    for (const y of [0.1, 0.3]) k.rbox(0.65, 0.045, 0.45, IRON, -3.05, y, -0.75, {ry: 0.5, line: 0.5, cast: false})
    k.limb([-3.2, 0.42, -0.72], [-2.85, 0.44, -0.86], 0.025, '#b9a58c', {line: 0.5})
    k.limb([-3.1, 0.42, -0.9], [-2.95, 0.43, -0.6], 0.03, COPPER, {line: 0.5})
  })
}

/** Right: an ore cart on its rails under a hoist, with its load still hot. */
const buildCart = (k: Kit) => {
  const g = standing(k.root, 3.25, 0, -2.3, -0.42)
  const o = {parent: g}
  k.batch(() => {
    for (const x of [-0.3, 0.3]) k.rbox(0.05, 0.07, 4.4, '#6e6472', x, 0.12, 0.9, {...o, line: 0.6})
    for (let i = 0; i < 8; i++) k.rbox(0.95, 0.07, 0.16, '#6a3f2a', 0, 0.06, -1.15 + i * 0.56, {...o, line: 0.6})
    for (const x of [-0.3, 0.3]) {
      for (const z of [-0.32, 0.32]) {
        k.cyl(0.15, 0.15, 0.06, IRON, x, 0.3, z, {...o, rz: PI / 2, seg: 18, line: 0.7})
        k.cyl(0.05, 0.05, 0.09, COPPER, x, 0.3, z, {...o, rz: PI / 2, seg: 10, line: 0.5})
      }
    }
    // The tub widens upwards; four sides and a rim.
    const tub = k.cyl(0.62, 0.44, 0.55, '#9a6248', 0, 0.68, 0, {...o, seg: 4, ry: PI / 4})
    tub.scale.z = 1.25
    for (const [w, d, x, z] of [[0.96, 0.07, 0, 0.55], [0.96, 0.07, 0, -0.55], [0.07, 1.16, 0.45, 0], [0.07, 1.16, -0.45, 0]]) k.rbox(w, 0.08, d, IRON, x, 0.96, z, {...o, line: 0.7})
    for (const z of [-0.3, 0, 0.3]) for (const s of [-1, 1]) k.rbox(0.03, 0.5, 0.07, IRON, s * 0.4, 0.68, z, {...o, rz: s * -0.22, line: 0.5, cast: false})
    for (let i = 0; i < 13; i++) {
      const [x, z] = [(k.rand() - 0.5) * 0.66, (k.rand() - 0.5) * 0.85]
      const hot = i % 3 === 0
      const lump = new THREE.DodecahedronGeometry(0.12 + k.rand() * 0.07, 0)
      k.add(lump, hot ? k.mat('#ff9a3a', {emissive: '#e8640c', power: 1}) : COLD2, x, 1.0 + k.rand() * 0.12 + (0.35 - Math.abs(z)) * 0.2, z, {...o, rx: k.rand() * 3, ry: k.rand() * 3, line: 0.6, cast: false})
    }
  })
  k.batch(() => {
    // The hoist: two legs, a beam, and a hook on its chain.
    for (const z of [-3.35, 0.35]) {
      const top: Vec = [4.03, 2.75, z * 0.8 - 0.3]
      for (const [x, out] of [[4.35, 0], [3.05, z < 0 ? -0.35 : 0.15]]) {
        const foot: Vec = [x, 0.05, z + out]
        const leg = k.limb(foot, top, 0.065, '#625970', {line: 0.8})
        // Bolted copper bands, and a plate on the rock. Where the ledge ends the foot has a column to itself.
        const way = new THREE.Vector3(...top).sub(new THREE.Vector3(...foot))
        for (const t of [0.2, 0.52]) {
          const at = new THREE.Vector3(...foot).addScaledVector(way, t)
          k.cyl(0.08, 0.08, 0.11, COPPER, at.x, at.y, at.z, {seg: 14, line: 0.5, cast: false}).quaternion.copy(leg.quaternion)
          rivet(k, 0.02, '#e8b074', at.x - 0.05, at.y, at.z + 0.065, {line: 0.35, cast: false})
        }
        k.cyl(0.17, 0.19, 0.06, COPPER, x, 0.05, z + out, {seg: 6, line: 0.6})
        if (!onLedge(x, z + out)) k.cyl(0.36, 0.38, 0.75, '#a4705a', x, -0.36, z + out, {seg: 6, line: 0.8, cast: false})
      }
    }
    k.rbox(0.16, 0.2, 3.7, '#8a4c36', 4.03, 2.85, -1.5)
    for (let i = 0; i < 9; i++) rivet(k, 0.022, COPPER, 3.94, 2.85, -3.1 + i * 0.4, {line: 0.4, cast: false})
    k.rbox(0.28, 0.24, 0.32, IRON, 3.98, 2.62, -1.35, {line: 0.8})
    for (let i = 0; i < 9; i++) k.add(new THREE.TorusGeometry(0.036, 0.011, 6, 12), COPPER, 3.98, 2.46 - i * 0.056, -1.35, {ry: i % 2 ? 0 : PI / 2, line: 0.4, cast: false}).scale.y = 1.25
    k.add(new THREE.TorusGeometry(0.1, 0.026, 8, 18, PI * 1.45), COPPER, 3.98, 1.88, -1.35, {rz: 2.6, ry: -0.9, line: 0.6, cast: false})
    // A pickaxe leaning on the stumps.
    k.limb([2.62, 0.05, 0.9], [3.0, 1.15, 1.1], 0.024, '#9a6a44', {line: 0.6})
    k.add(new THREE.TorusGeometry(0.36, 0.028, 6, 18, 1.7), '#8d8694', 2.88, 0.82, 1.03, {rz: 0.55, line: 0.6})
  })
}

/** The one electric lamp, hung on a chain beside the table. The scene's main light shines from inside it. */
const LAMP: Vec = [1.76, 1.88, -0.95]
const buildLamp = (k: Kit) => {
  const [x, y, z] = LAMP
  // Nothing here throws a shadow, because the light would be shut in by its own cage.
  const o = {cast: false, line: 0.6}
  k.batch(() => {
    k.add(loft([[0.05, 0.2, 0.2], [0.09, 0.17, 0.17], [0.17, 0.085, 0.085], [0.24, 0.06, 0.06]], {power: 2, seg: 24, steps: 2}), '#8a4c36', x, y, z, o)
    k.ball(0.062, k.glow('#ffe0a8', 2.6), x, y - 0.02, z, {outline: false, cast: false})
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * PI * 2
      k.limb([x + Math.cos(a) * 0.12, y + 0.06, z + Math.sin(a) * 0.12], [x + Math.cos(a) * 0.09, y - 0.13, z + Math.sin(a) * 0.09], 0.007, IRON, {cast: false, line: 0.35})
    }
    for (const [r, h] of [[0.125, -0.03], [0.09, -0.135]]) k.add(new THREE.TorusGeometry(r, 0.008, 6, 24), IRON, x, y + h, z, {rx: PI / 2, cast: false, line: 0.35})
    for (let i = 0; i < 74; i++) k.add(new THREE.TorusGeometry(0.026, 0.008, 5, 10), IRON, x, y + 0.27 + i * 0.062, z, {ry: i % 2 ? 0 : PI / 2, cast: false, line: 0.4}).scale.y = 1.4
  })
}

const dressTable = (k: Kit) => {
  const table = k.table!
  const o = {parent: table}
  const edge = edgeOf('round')
  k.batch(() => {
    // Organ pipes of basalt hang all round under the rail, with heat between them.
    for (let i = 0; i < edge.length; i += 2) {
      const [a, p, b] = [edge[i], edge[i + 1], edge[(i + 2) % edge.length]]
      const h = 0.125 + (((i / 2) * 7) % 5) * 0.026
      const r = Math.hypot(b.x - a.x, b.z - a.z) * 0.72
      // A sixth of a turn less a half, so that a flat side faces out.
      k.cyl(r, r * 0.96, h, i % 3 ? COLD : '#857b90', p.x - p.nx * (0.004 + r * 0.866), TOP - 0.06 - h / 2, p.z - p.nz * (0.004 + r * 0.866), {...o, seg: 6, ry: Math.atan2(p.nx, p.nz) + PI / 6, line: 0.45, cast: false})
    }
    k.add(sweep(edge, [[-0.016, TOP - 0.19], [-0.016, TOP - 0.03]]), k.glow('#f0641a', 1), 0, 0, 0, {...o, outline: false, cast: false})
    // An iron band under the studs covers the joint between the pipes and the rail.
    k.add(sweep(edge, [[-0.03, TOP - 0.078], [0.013, TOP - 0.078], [0.013, TOP - 0.046], [-0.03, TOP - 0.046]], {closed: true, hard: true}), '#4a4250', 0, 0, 0, {...o, line: 0.5, cast: false})
    // More of them, standing, make the foot.
    const foot = -0.405
    for (let ring = 0; ring < 2; ring++) {
      const count = ring ? 15 : 10
      for (let i = 0; i < count; i++) {
        const a = (i / count) * PI * 2 + ring * 0.2
        const r = ring ? 0.44 : 0.28
        const h = ring ? 0.1 + ((i * 5) % 4) * 0.05 : 0.34 + ((i * 3) % 4) * 0.055
        k.cyl(0.088, 0.092, h, (i + ring) % 3 ? COLD : '#7b7088', Math.cos(a) * r, h / 2 + 0.012, foot + Math.sin(a) * r, {...o, seg: 6, line: 0.45, cast: ring === 1})
      }
    }
    // A last ring stands wide enough to show below the skirt, in an unbroken circle of heat.
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * PI * 2
      const h = 0.1 + ((i * 5) % 4) * 0.035
      k.cyl(0.082, 0.086, h, i % 3 ? COLD : '#7b7088', Math.cos(a) * 0.62, h / 2 + 0.012, foot + Math.sin(a) * 0.62, {...o, seg: 6, line: 0.45, cast: false})
    }
    k.cyl(0.74, 0.74, 0.012, k.glow('#e8480e', 1), 0, 0.008, foot, {...o, seg: 40, outline: false, cast: false})
  }, table)

  // A pressure gauge on its own little stand, so the dealer can keep an eye on the well.
  const stand = standing(table, 0.66, TOP, 0.03, -0.42)
  k.batch(() => {
    k.foot(0.058, 0, 0, 0, {parent: stand, seg: 6, line: 0.5})
    k.cyl(0.05, 0.058, 0.018, IRON, 0, 0.01, 0, {parent: stand, seg: 6, line: 0.5})
    k.cyl(0.012, 0.016, 0.05, COPPER, 0, 0.04, 0, {parent: stand, seg: 10, line: 0.4})
  }, stand)
  const dial = new THREE.Group()
  dial.position.y = 0.105
  dial.rotation.x = -0.45
  stand.add(dial)
  gauge(k, dial, 0.056, 2.3)
}

/** A plume of cartoon steam: balls that swell as they rise and shrink away at the top, close enough to share one outline. */
const steam = (k: Kit, [x, y, z]: Vec, size: number, lean: number) => {
  const c = k.mat('#c4b0b4', {emissive: '#5a3c40', power: 1})
  const puffs = Array.from({length: 15}, () => k.ball(0.34 * size, c, x, y, z, {cast: false, receive: false, line: 0.8}))
  k.tick(time =>
    puffs.forEach((puff, i) => {
      const t = (time * 0.11 + i / puffs.length) % 1
      puff.position.set(x + (t * lean + Math.sin(i * 2.4) * 0.16 * t) * 2 * size, y + t * 2.3 * size, z + Math.cos(i * 3.1) * 0.15 * t)
      puff.scale.setScalar(Math.max(0.01, (0.45 + t * 1.1) * Math.min(1, (1 - t) * 3.2)))
    }),
  )
}

/** What the dealer wears to work beside a well: a leather apron, plates on the shoulders and long gauntlets. */
const dressDealer = (k: Kit) => {
  const {body, arms} = k.dealer!
  const front = chestOf(k.def.dealer)
  const o = {parent: body, cast: false, line: 0.5}
  k.batch(() => {
    k.add(drape(front, [[0.76, -0.17, 0.17], [1, -0.165, 0.165], [1.235, -0.172, 0.172]], 0.034, 0.022), LEATHER, 0, 0, 0, {...o, line: 0.7})
    k.add(drape(front, [[1.2, -0.174, 0.174], [1.238, -0.172, 0.172]], 0.046, 0.006), '#5e3220', 0, 0, 0, o)
    // Its straps go up under the cape, and its ties run round the waist.
    for (const x of [-0.14, 0.14]) k.add(drape(front, [[1.2, x - 0.02, x + 0.02], [1.3, x - 0.02, x + 0.02]], 0.026, 0.006), '#5e3220', 0, 0, 0, o)
    k.add(loft([[0.888, 0.216, 0.157], [0.967, 0.219, 0.16]], {power: 2.5}), '#5e3220', 0, 0, 0, o)
    // A pocket with a spanner in it.
    k.rbox(0.028, 0.1, 0.012, '#a79db0', -0.077, 1.088, front(-0.077, 1.088) + 0.043, {...o, rz: 0.12, line: 0.35})
    k.add(new THREE.TorusGeometry(0.02, 0.008, 6, 14, PI * 1.5), '#a79db0', -0.083, 1.138, front(-0.08, 1.13) + 0.043, {...o, rz: -0.6, line: 0.35})
    k.add(drape(front, [[0.88, -0.135, 0.06], [1.045, -0.135, 0.06]], 0.058, 0.03), '#713c24', 0, 0, 0, o)
    for (const x of [-0.118, 0.043]) rivet(k, 0.009, COPPER, x, 1.03, front(x, 1.03) + 0.052, {...o, line: 0.3})
    for (const s of [-1, 1]) {
      rivet(k, 0.017, COPPER, s * 0.14, 1.218, front(0.14, 1.218) + 0.049, {...o, line: 0.35}).scale.z = 0.6
      // Two overlapping plates on each shoulder, riveted, over the hood's cape.
      for (const [r, x, y, tilt, c] of [[0.125, 0.325, 1.262, 0.95, '#7c4630'], [0.13, 0.27, 1.325, 0.6, '#a8603a']] as const) {
        const plate = k.add(new THREE.SphereGeometry(r, 22, 10, 0, PI * 2, 0, PI * 0.46), c, s * x, y, 0, {...o, rz: s * -tilt, receive: false, line: 0.7})
        plate.scale.set(1, 0.72, 1.12)
      }
    }
  }, body)
  const dial = new THREE.Group()
  dial.position.set(0.078, 1.14, front(0.078, 1.14) + 0.045)
  dial.rotation.y = 0.2
  body.add(dial)
  gauge(k, dial, 0.043, 1.6)

  k.batch(() => {
    const down = new THREE.Vector3(0, -0.12, 1).normalize()
    for (const s of [-1, 1]) {
      const ring = (z: number, y: number, wide: number, narrow: number, h: number, c: Col, line: number) =>
        k.cyl(narrow, wide, h, c, s * 0.441, y, z, {parent: arms, cast: false, seg: 22, line}).quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), down)
      ring(0.6, 0.896, 0.094, 0.06, 0.2, LEATHER, 0.7)
      ring(0.51, 0.907, 0.1, 0.098, 0.022, '#5e3220', 0.5)
      ring(0.705, 0.88, 0.063, 0.061, 0.024, COPPER, 0.4)
    }
  }, arms)
  dressHead(k)
  // Nothing but his coat and hood is made of this cloth.
  edgeLit(k.mat(k.def.dealer.cloth), '#d2561c', 0.9)
}

/**
 * Orange light from the lake on a material, as one crisp band where a surface turns outwards and back. A real
 * lamp behind the dealer strong enough to show on dark cloth would also flood the floor and the machines.
 */
const edgeLit = (material: THREE.Material, color: Col, power: number) => {
  const shade = material.onBeforeCompile
  material.onBeforeCompile = (shader, renderer) => {
    shade.call(material, shader, renderer)
    const end = 'vec3 outgoingLight = lit + totalEmissiveRadiance;'
    if (!shader.fragmentShader.includes(end)) throw new Error('the cel shader has no place for the edge light')
    shader.uniforms.edgeColor = {value: new THREE.Color(color).multiplyScalar(power)}
    shader.fragmentShader = `uniform vec3 edgeColor;\n${shader.fragmentShader}`.replace(
      end,
      `${end}
      vec3 turned = inverseTransformDirection( normal, viewMatrix );
      // The lake lies on both sides of him, so the light comes from the left and from the right.
      float facing = dot( vec3( abs( turned.x ), turned.yz ), normalize( vec3( 0.8, 0.1, -0.5 ) ) ) - 0.36;
      float soft = clamp( fwidth( facing ), 0.001, 0.1 );
      outgoingLight = mix( outgoingLight, edgeColor, smoothstep( -soft, soft, facing ) );`,
    )
  }
}

/** The heat hood: a peaked cowl over the plain one, edged with riveted leather, a copper brow plate and a throat strap. */
const dressHead = (k: Kit) => {
  const {head} = k.dealer!
  const o = {parent: head, cast: false}
  const [cols, from] = [48, -0.32]
  /** One pointed arch round the face: how far forward, half its width, its height and its peak. */
  type Arch = [z: number, w: number, h: number, peak: number, lift?: number]
  const cowl = (arches: Arch[], hard: boolean) => {
    const positions: number[] = []
    const index: number[] = []
    const row = ([z, w, h, peak, lift = 0]: Arch) => {
      const start = positions.length / 3
      for (let i = 0; i <= cols; i++) {
        const a = PI * (from + (i / cols) * (1 - 2 * from))
        const up = Math.max(0, Math.sin(a))
        positions.push(Math.cos(a) * w, 0.006 + lift + Math.sin(a) * h + peak * Math.max(0, 1 - Math.abs(a - PI / 2) / 0.75) ** 1.3, z + up * 0.032)
      }
      return start
    }
    const join = (a: number, b: number) => {
      for (let i = 0; i < cols; i++) index.push(a + i, b + i, a + i + 1, a + i + 1, b + i, b + i + 1)
    }
    if (hard) for (let i = 0; i < arches.length - 1; i++) join(row(arches[i]), row(arches[i + 1]))
    else arches.map(row).forEach((start, i, all) => i > 0 && join(all[i - 1], start))
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geometry.setIndex(index)
    geometry.computeVertexNormals()
    return geometry
  }
  k.batch(() => {
    k.add(cowl([[0.095, 0.2, 0.228, 0.055], [0.07, 0.232, 0.256, 0.065], [0.02, 0.246, 0.266, 0.08], [-0.05, 0.25, 0.268, 0.092], [-0.13, 0.226, 0.25, 0.095, 0.01], [-0.21, 0.16, 0.19, 0.11, 0.03], [-0.29, 0.05, 0.07, 0.08, 0.07], [-0.31, 0.004, 0.004, 0.01, 0.1]], false), k.def.dealer.cloth, 0, 0, 0, {...o, line: 0.8})
    k.add(cowl([[0.07, 0.157, 0.187, 0.04], [0.114, 0.157, 0.187, 0.04], [0.114, 0.206, 0.234, 0.07], [0.075, 0.21, 0.238, 0.072]], true), LEATHER, 0, 0, 0, {...o, line: 0.6})
    for (const s of [-1, 1]) {
      for (const a of [-0.42, 0.02, 0.46, 0.88]) rivet(k, 0.0115, COPPER, s * Math.cos(a) * 0.182, 0.006 + Math.sin(a) * 0.211, 0.114 + Math.max(0, Math.sin(a)) * 0.032, {...o, line: 0.35})
    }
    const brow: Front = x => 0.173 - x * x * 1.5
    k.add(drape(brow, [[0.158, -0.012, 0.012], [0.188, -0.078, 0.078], [0.226, -0.066, 0.066], [0.29, -0.022, 0.022], [0.314, -0.004, 0.004]], 0, 0.014), COPPER, 0, 0, 0, {...o, line: 0.6})
    for (const [x, y] of [[-0.052, 0.206], [0.052, 0.206], [0, 0.268]]) rivet(k, 0.0095, '#e8b074', x, y, brow(x, y) + 0.002, {...o, line: 0.35})
    // The strap covers the ends of the hood's edge.
    const round = [-1.75, -1.2, -0.6, 0, 0.6, 1.2, 1.75].map((a): Vec => [Math.sin(a) * 0.182, -0.187, 0.012 + Math.cos(a) * 0.172])
    k.add(strap(round, round.map(() => 0.025), at => new THREE.Vector3(at.x, 0, at.z - 0.012).normalize(), {thick: 0.007}), '#5e3220', 0, 0, 0, {...o, line: 0.6})
    k.rbox(0.07, 0.066, 0.012, COPPER, 0, -0.187, 0.195, {...o, line: 0.5})
    k.rbox(0.044, 0.04, 0.012, '#3a1f14', 0, -0.187, 0.198, {...o, outline: false})
    k.rbox(0.008, 0.056, 0.008, '#e8b074', 0.004, -0.187, 0.206, {...o, outline: false})
    // The lantern's own face is small. Heavier brows and a crooked scowl are laid over it.
    const paint = k.glow('#24130a', 1)
    const flat = {...o, outline: false}
    for (const s of [-1, 1]) k.add(tube([[s * 0.011, 0.047, 0.103], [s * 0.04, 0.06, 0.103], [s * 0.07, 0.078, 0.101]], [0.007, 0.0085, 0.004], 8), paint, 0, 0, 0, flat)
    k.add(tube([[-0.046, -0.028, 0.107], [-0.022, -0.0165, 0.109], [0, -0.0095, 0.109], [0.022, -0.0135, 0.109], [0.046, -0.004, 0.107]], [0.0035, 0.006, 0.007, 0.006, 0.0035], 8), paint, 0, 0, 0, flat)
  }, head)
}

export const geothermalCavern: SceneDef = {
  ...base,
  name: 'Geothermal Cavern',
  mood: 'Deep underground, lit from below by magma. Hot, tense, dangerous.',
  sky: ['#1a0a10', '#5a1812', '#3a0f08'],
  fog: ['#8a2c14', 0.04],
  // Cool light from the dark roof, orange from the lava underneath.
  hemi: ['#a9a0c4', '#ff9456', 1],
  key: {color: '#ffd8ac', power: 9.5, pos: LAMP, spot: true},
  bloom: [0.38, 0.45, 1],
  floor: 0.24,
  outline: ['#120b14', 0.013],
  table: {
    shape: 'round',
    felt: '#3a3145',
    rim: '#57495c',
    leg: '#544a60',
    trim: '#7a4a38',
    line: '#ff9a4a',
    chips: ['#e2561e', '#2f8a7c', '#ecdcbc', '#4a4058', '#b8622e'],
    chipMark: '#fff0d0',
    shoe: '#4a3a40',
    tray: '#6a3c2c',
    studs: '#e09a58',
    words: ['DEEP HEAT', 'PAYS 3 TO 2'],
    paint: c => {
      // The cloth repeats the floor: a honeycomb, with heat breaking through towards the rail.
      const r = 105
      for (let row = -11; row < 6; row++) {
        for (let col = -8; col < 9; col++) {
          const [x, y] = [(col + (Math.abs(row) % 2) / 2) * r * 1.732, row * r * 1.5]
          const out = Math.hypot(x / 1030, (y + 405) / 825)
          hexagon(c, x, y, r * 0.96)
          c.fillStyle = ['#3a3145', '#40364d', '#352c3f'][Math.abs(row * 5 + col * 3) % 3]
          c.fill()
          c.lineWidth = out > 0.86 ? 9 : 5
          c.strokeStyle = out > 0.86 ? '#d2500f' : '#2a2233'
          c.stroke()
        }
      }
    },
  },
  dealer: {
    head: 'lantern',
    hat: 'hood',
    outfit: 'coat',
    expression: 'stern',
    skin: '#3a2a26',
    cloth: '#45405a',
    accent: '#a8401e',
    hair: '#111',
    eye: '#ff9a2c',
    flame: 1.9,
    hem: LEATHER,
    shirt: '#c9b79c',
    gloves: LEATHER,
    metal: '#e09a58',
    shell: '#4a3530',
  },
  cardBack: '#8e2f16',
  cardArt: c => {
    // A flame rising out of nested hexagons.
    c.lineWidth = 9
    for (const r of [175, 145]) {
      hexagon(c, 0, 0, r)
      c.stroke()
    }
    c.beginPath()
    c.moveTo(0, -115)
    c.bezierCurveTo(25, -55, 88, -30, 72, 40)
    c.bezierCurveTo(62, 95, -62, 95, -72, 40)
    c.bezierCurveTo(-80, 5, -52, -12, -46, -45)
    c.bezierCurveTo(-28, -30, -10, -70, 0, -115)
    c.fill()
  },
  build: k => {
    const rock = rocks(k)
    k.batch(() => buildCave(k, rock))
    buildLava(k, rock)
    buildWell(k)
    buildCart(k)
    buildLamp(k)
    dressTable(k)
    dressDealer(k)

    // Magma light, low down, beside each piece of lava. All of it breathes together.
    const fires: [THREE.PointLight, number][] = (
      [
        [9, 3.6, 0.7, -6, 9],
        [7, -3, 0.3, -6.4, 8],
        [6, -5.2, 0.5, -1.4, 6.5],
        [6, 5, 0.3, -0.6, 6.5],
        [1.6, -1.5, 0.7, -2.4, 3.4],
        [1.4, 1.5, 0.5, -2.7, 3.2],
      ] as const
    ).map(([power, x, y, z, reach]) => [k.point('#ff8c46', power, x, y, z, reach), power])
    k.tick(time => fires.forEach(([light, power], i) => (light.intensity = power * (1 + Math.sin(time * 2.3 + i) * 0.1 + Math.sin(time * 7.1 + i * 2) * 0.05))))

    const spark = {sway: 0.35, add: true}
    k.particles(80, '#ffae52', 0.05, [0, 2, -7], [12, 5, 7], [0.05, 0.55, 0.1], spark)
    k.particles(36, '#ffc070', 0.035, [0, 1.8, -2.6], [7, 3.6, 3], [0, 0.4, 0], spark)
    steam(k, [-3.55, 2.45, -3.7], 1, 0.3)
    steam(k, [-4.35, 0.8, -0.3], 0.55, 0.15)
  },
}
