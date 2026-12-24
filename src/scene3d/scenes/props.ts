// Scenery pieces and default settings shared by several scenes.

import * as THREE from 'three'
import type {Col, Kit} from '../kit.ts'

export const PI = Math.PI

// --- Scenery pieces shared by several scenes -------------------------------
// Pieces that do not move batch themselves, and join the batch when called inside one.

export const ground = (k: Kit, c: Col | THREE.Material, y = 0, size = 120) =>
  k.add(new THREE.PlaneGeometry(size, size), c, 0, y, 0, {rx: -PI / 2, outline: false, cast: false})

/** A glowing disc in the sky: a sun or a moon. */
export const orb = (k: Kit, c: Col, power: number, r: number, x: number, y: number, z: number) =>
  k.ball(r, k.glow(c, power, {fog: false}), x, y, z, {outline: false, cast: false})

export const stars = (k: Kit, count: number, c: Col = '#ffffff') =>
  k.particles(count, c, 0.22, [0, 26, -30], [130, 40, 60], [0, 0, 0], {fog: false, add: true})

export const plant = (k: Kit, x: number, z: number, s: number, leaf: Col, pot: Col) => {
  k.batch(() => {
    k.cyl(0.17 * s, 0.12 * s, 0.26 * s, pot, x, 0.13 * s, z, {seg: 10})
    for (let i = 0; i < 4; i++) {
      k.ball((0.15 + k.rand() * 0.1) * s, leaf, x + (k.rand() - 0.5) * 0.26 * s, (0.38 + k.rand() * 0.3) * s, z + (k.rand() - 0.5) * 0.26 * s)
    }
  })
}

export const tree = (k: Kit, x: number, z: number, h: number, trunk: Col, leaves: Col[], pointed = false) => {
  k.batch(() => {
    k.cyl(0.05 * h, 0.08 * h, h * 0.55, trunk, x, h * 0.275, z, {seg: 7})
    for (let i = 0; i < 4; i++) {
      const leaf = leaves[i % leaves.length]
      if (pointed) k.cone((0.34 - i * 0.06) * h, 0.36 * h, leaf, x, (0.5 + i * 0.17) * h, z, {seg: 8})
      else k.ball((0.2 + k.rand() * 0.1) * h, leaf, x + (k.rand() - 0.5) * 0.3 * h, (0.6 + k.rand() * 0.3) * h, z + (k.rand() - 0.5) * 0.3 * h)
    }
  })
}

/** `step` and `distance` are for the lamp inside, as for `k.point`. */
export const lantern = (k: Kit, x: number, y: number, z: number, c: Col, power = 5, o: {step?: boolean; distance?: number} = {}) => {
  k.batch(() => {
    k.box(0.17, 0.035, 0.17, '#2a2420', x, y + 0.13, z)
    k.box(0.17, 0.035, 0.17, '#2a2420', x, y - 0.13, z)
    k.rbox(0.13, 0.23, 0.13, k.glow(c, 2.4), x, y, z, {outline: false, cast: false})
    if (power > 0) k.point(c, power, x, y, z, o.distance ?? 7, o)
  })
}

/** A row of distant buildings with a few lit windows. */
export const skyline = (k: Kit, z: number, count: number, width: number, colors: Col[], windows: Col | null) => {
  k.batch(() => {
    for (let i = 0; i < count; i++) {
      const w = 1.5 + k.rand() * 2.5
      const h = 3 + k.rand() * 11
      const x = (i / (count - 1) - 0.5) * width + (k.rand() - 0.5) * 2
      const depth = z - k.rand() * 6
      k.box(w, h, w, colors[i % colors.length], x, h / 2, depth, {cast: false, outline: false})
      if (!windows) continue
      // Windows sit on the building's front face, in columns and storeys.
      const columns = Math.max(2, Math.floor(w / 0.55))
      const storeys = Math.max(1, Math.floor((h - 1.2) / 0.8))
      for (let n = 0; n < 5; n++) {
        const column = Math.floor(k.rand() * columns)
        const storey = Math.floor(k.rand() * storeys)
        const wx = x + ((column + 0.5) / columns - 0.5) * w * 0.86
        k.box(0.25, 0.35, 0.05, k.glow(windows, 1.8), wx, 1 + storey * 0.8, depth + w / 2 + 0.02, {outline: false, cast: false})
      }
    }
  })
}

export const turbine = (k: Kit, x: number, z: number, h: number, c: Col, speed: number) => {
  k.cyl(0.04 * h, 0.07 * h, h, c, x, h / 2, z, {seg: 8})
  // The blades turn, so they are merged into their own hub and never into the scenery.
  const hub = new THREE.Group()
  hub.position.set(x, h, z + 0.08 * h)
  k.root.add(hub)
  k.batch(() => {
    k.ball(0.07 * h, c, 0, 0, 0, {parent: hub})
    for (let i = 0; i < 3; i++) {
      const blade = new THREE.Group()
      blade.rotation.z = (i / 3) * PI * 2
      hub.add(blade)
      k.rbox(0.05 * h, 0.42 * h, 0.012 * h, c, 0, 0.23 * h, 0, {parent: blade})
    }
  }, hub)
  k.tick((_, delta) => (hub.rotation.z += delta * speed))
}

export const mushroom = (k: Kit, x: number, z: number, h: number, stem: Col, cap: Col, light: Col | null) => {
  k.batch(() => {
    k.cyl(0.07 * h, 0.11 * h, h, stem, x, h / 2, z, {seg: 9})
    k.add(new THREE.SphereGeometry(0.42 * h, 18, 10, 0, PI * 2, 0, PI / 2), cap, x, h * 0.96, z)
    if (light) {
      k.cyl(0.38 * h, 0.38 * h, 0.02, k.glow(light, 2.2), x, h * 0.955, z, {seg: 18, outline: false, cast: false})
      for (let i = 0; i < 5; i++) {
        const a = k.rand() * PI * 2
        k.ball(0.035 * h, k.glow(light, 2.6), x + Math.cos(a) * 0.25 * h, h * (1.12 + k.rand() * 0.2), z + Math.sin(a) * 0.25 * h, {outline: false, cast: false})
      }
    }
  })
}

export const shelf = (k: Kit, x: number, y: number, z: number, w: number, ry: number, wood: Col, items: Col[]) => {
  k.batch(() => {
    const g = new THREE.Group()
    g.position.set(x, y, z)
    g.rotation.y = ry
    k.root.add(g)
    k.box(w, 0.05, 0.32, wood, 0, 0, 0, {parent: g})
    let at = -w / 2 + 0.08
    while (at < w / 2 - 0.1) {
      const bw = 0.04 + k.rand() * 0.14
      const bh = 0.14 + k.rand() * 0.2
      const c = items[Math.floor(k.rand() * items.length)]
      if (k.rand() < 0.75) k.box(bw, bh, 0.2, c, at + bw / 2, 0.025 + bh / 2, 0, {parent: g, rz: (k.rand() - 0.5) * 0.08})
      else k.cyl(bw * 0.7, bw * 0.7, bh * 0.7, c, at + bw / 2, 0.025 + bh * 0.35, 0, {parent: g, seg: 10})
      at += bw + 0.012 + k.rand() * 0.03
    }
  })
}

export const rock = (k: Kit, x: number, y: number, z: number, r: number, c: Col) =>
  k.add(new THREE.DodecahedronGeometry(r, 0), c, x, y, z, {ry: k.rand() * 3, rx: k.rand()})

/** Bulbs hanging on a sagging wire between two points. */
export const bulbs = (k: Kit, a: [number, number, number], b: [number, number, number], count: number, c: Col) => {
  k.batch(() => {
    for (let i = 0; i <= count; i++) {
      const t = i / count
      const sag = Math.sin(t * PI) * 0.35
      k.ball(0.045, k.glow(c, 3), a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag, a[2] + (b[2] - a[2]) * t, {outline: false, cast: false})
    }
  })
}

export const base = {
  exposure: 1,
  bloom: [0.45, 0.6, 0.9] as [number, number, number],
  steps: 3,
  floor: 0.28,
  outline: ['#1a1410', 0.012] as [Col, number],
}
