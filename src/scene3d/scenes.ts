// Twenty places to play. Each one sets its own light, palette, shading style,
// table, dealer and surroundings. The player sits at +z looking towards -z;
// the dealer is at z = -1.5, so most scenery lives beyond that and to the sides.

import * as THREE from 'three'
import type {Col, Kit, SceneDef} from './kit.ts'

const PI = Math.PI

// --- Scenery pieces shared by several scenes -------------------------------

const ground = (k: Kit, c: Col | THREE.Material, y = 0, size = 120) =>
  k.add(new THREE.PlaneGeometry(size, size), c, 0, y, 0, {rx: -PI / 2, outline: false, cast: false})

/** A glowing disc in the sky: a sun or a moon. */
const orb = (k: Kit, c: Col, power: number, r: number, x: number, y: number, z: number) =>
  k.ball(r, k.glow(c, power, {fog: false}), x, y, z, {outline: false, cast: false})

const stars = (k: Kit, count: number, c: Col = '#ffffff') =>
  k.particles(count, c, 0.22, [0, 26, -30], [130, 40, 60], [0, 0, 0], {fog: false, add: true})

const plant = (k: Kit, x: number, z: number, s: number, leaf: Col, pot: Col) => {
  k.cyl(0.17 * s, 0.12 * s, 0.26 * s, pot, x, 0.13 * s, z, {seg: 10})
  for (let i = 0; i < 4; i++) {
    k.ball((0.15 + k.rand() * 0.1) * s, leaf, x + (k.rand() - 0.5) * 0.26 * s, (0.38 + k.rand() * 0.3) * s, z + (k.rand() - 0.5) * 0.26 * s)
  }
}

const tree = (k: Kit, x: number, z: number, h: number, trunk: Col, leaves: Col[], pointed = false) => {
  k.cyl(0.05 * h, 0.08 * h, h * 0.55, trunk, x, h * 0.275, z, {seg: 7})
  for (let i = 0; i < 4; i++) {
    const leaf = leaves[i % leaves.length]
    if (pointed) k.cone((0.34 - i * 0.06) * h, 0.36 * h, leaf, x, (0.5 + i * 0.17) * h, z, {seg: 8})
    else k.ball((0.2 + k.rand() * 0.1) * h, leaf, x + (k.rand() - 0.5) * 0.3 * h, (0.6 + k.rand() * 0.3) * h, z + (k.rand() - 0.5) * 0.3 * h)
  }
}

const lantern = (k: Kit, x: number, y: number, z: number, c: Col, power = 5) => {
  k.box(0.17, 0.035, 0.17, '#2a2420', x, y + 0.13, z)
  k.box(0.17, 0.035, 0.17, '#2a2420', x, y - 0.13, z)
  k.rbox(0.13, 0.23, 0.13, k.glow(c, 2.4), x, y, z, {outline: false, cast: false})
  if (power > 0) k.point(c, power, x, y, z, 7)
}

/** A row of distant buildings with a few lit windows. */
const skyline = (k: Kit, z: number, count: number, width: number, colors: Col[], windows: Col | null) => {
  for (let i = 0; i < count; i++) {
    const w = 1.5 + k.rand() * 2.5
    const h = 3 + k.rand() * 11
    const x = (i / (count - 1) - 0.5) * width + (k.rand() - 0.5) * 2
    k.box(w, h, w, colors[i % colors.length], x, h / 2, z - k.rand() * 6, {cast: false, outline: false})
    if (!windows) continue
    for (let n = 0; n < 5; n++) {
      k.box(0.25, 0.35, 0.05, k.glow(windows, 1.8), x + (k.rand() - 0.5) * w * 0.7, 1 + k.rand() * (h - 1.5), z + w / 2 + 0.1, {outline: false, cast: false})
    }
  }
}

const turbine = (k: Kit, x: number, z: number, h: number, c: Col, speed: number) => {
  k.cyl(0.04 * h, 0.07 * h, h, c, x, h / 2, z, {seg: 8})
  const hub = k.ball(0.07 * h, c, x, h, z + 0.08 * h)
  for (let i = 0; i < 3; i++) {
    const blade = new THREE.Group()
    blade.rotation.z = (i / 3) * PI * 2
    hub.add(blade)
    k.rbox(0.05 * h, 0.42 * h, 0.012 * h, c, 0, 0.23 * h, 0, {parent: blade})
  }
  k.tick((_, delta) => (hub.rotation.z += delta * speed))
}

const mushroom = (k: Kit, x: number, z: number, h: number, stem: Col, cap: Col, light: Col | null) => {
  k.cyl(0.07 * h, 0.11 * h, h, stem, x, h / 2, z, {seg: 9})
  k.add(new THREE.SphereGeometry(0.42 * h, 18, 10, 0, PI * 2, 0, PI / 2), cap, x, h * 0.96, z)
  if (light) {
    k.cyl(0.38 * h, 0.38 * h, 0.02, k.glow(light, 2.2), x, h * 0.955, z, {seg: 18, outline: false, cast: false})
    for (let i = 0; i < 5; i++) {
      const a = k.rand() * PI * 2
      k.ball(0.035 * h, k.glow(light, 2.6), x + Math.cos(a) * 0.25 * h, h * (1.12 + k.rand() * 0.2), z + Math.sin(a) * 0.25 * h, {outline: false, cast: false})
    }
  }
}

const shelf = (k: Kit, x: number, y: number, z: number, w: number, ry: number, wood: Col, items: Col[]) => {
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
}

const rock = (k: Kit, x: number, y: number, z: number, r: number, c: Col) =>
  k.add(new THREE.DodecahedronGeometry(r, 0), c, x, y, z, {ry: k.rand() * 3, rx: k.rand()})

/** Bulbs hanging on a sagging wire between two points. */
const bulbs = (k: Kit, a: [number, number, number], b: [number, number, number], count: number, c: Col) => {
  for (let i = 0; i <= count; i++) {
    const t = i / count
    const sag = Math.sin(t * PI) * 0.35
    k.ball(0.045, k.glow(c, 3), a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag, a[2] + (b[2] - a[2]) * t, {outline: false, cast: false})
  }
}

const base = {
  exposure: 1,
  bloom: [0.45, 0.6, 0.9] as [number, number, number],
  steps: 3,
  floor: 0.28,
  outline: ['#1a1410', 0.012] as [Col, number],
}

export const SCENES: SceneDef[] = [
  {
    ...base,
    name: 'Rooftop Garden',
    mood: 'Golden hour above the city. Warm, hopeful, the Solarpunk postcard.',
    sky: ['#2c4c93', '#f6a35c', '#ffd9a0'],
    fog: ['#f0b47c', 0.014],
    hemi: ['#ffdcae', '#6a4d38', 1.3],
    key: {color: '#ffb066', power: 3.8, pos: [-7, 4, -8]},
    table: {shape: 'half', felt: '#2f7d5b', rim: '#8a5a2b', leg: '#5c3a1c', line: '#bfe3c9'},
    dealer: {head: 'human', hat: 'straw', skin: '#c98a5e', cloth: '#f2ead8', accent: '#d9652e', hair: '#3a2416', eye: '#2a1a10'},
    cardBack: '#d9652e',
    build: k => {
      ground(k, '#b9825a')
      k.box(18, 0.9, 0.35, '#d9c3a0', 0, 0.45, -5.2)
      k.box(18, 0.08, 0.5, '#8a5a2b', 0, 0.94, -5.2)
      for (let i = 0; i < 9; i++) plant(k, -6 + i * 1.5, -4.6, 1.1 + k.rand() * 0.6, i % 2 ? '#4f9a3f' : '#7cc254', '#b5523a')
      for (const x of [-3.2, 3.2]) {
        k.rbox(0.14, 2.7, 0.14, '#8a5a2b', x, 1.35, -3)
        k.rbox(0.14, 2.7, 0.14, '#8a5a2b', x, 1.35, 1.5)
        k.rbox(0.12, 0.12, 4.8, '#8a5a2b', x, 2.7, -0.75)
      }
      for (let i = 0; i < 6; i++) k.rbox(6.8, 0.08, 0.1, '#a8713a', 0, 2.8, -2.8 + i * 0.85)
      bulbs(k, [-3.2, 2.6, -3], [3.2, 2.6, -3], 12, '#ffd27a')
      k.point('#ffcf7a', 4, 0, 2.3, -2.6, 7)
      for (let i = 0; i < 4; i++) {
        k.rbox(1.5, 0.05, 0.9, '#23405e', 4.6 + (i % 2) * 1.7, 0.75, -3.6 + Math.floor(i / 2) * 1.3, {rx: -0.5})
        k.box(0.08, 0.7, 0.08, '#5a5a5a', 4.6 + (i % 2) * 1.7, 0.35, -3.5 + Math.floor(i / 2) * 1.3)
      }
      k.rbox(1.6, 0.5, 0.6, '#8a5a2b', -4.8, 0.25, -2.5)
      for (let i = 0; i < 5; i++) k.cone(0.12, 0.5, '#7cc254', -5.4 + i * 0.3, 0.75, -2.5, {seg: 6})
      skyline(k, -34, 16, 90, ['#c9865a', '#a8663f', '#8f5a4a'], '#ffe2a0')
      orb(k, '#ffd28a', 4, 3.2, -24, 9, -52)
      k.particles(60, '#ffe6b0', 0.035, [0, 1.6, -1], [8, 2.5, 6], [0.05, 0.02, 0], {sway: 0.12, add: true, opacity: 0.7})
    },
  },
  {
    ...base,
    name: 'Tidal Lagoon',
    mood: 'A pier at night over glowing water. Calm, cold, a little lonely.',
    sky: ['#040a1c', '#0d2a52', '#0f3a5c'],
    fog: ['#0a1e38', 0.028],
    hemi: ['#3d70b3', '#0a2a3a', 0.9],
    key: {color: '#a9c8ff', power: 2.4, pos: [5, 7, -6]},
    bloom: [0.8, 0.8, 0.8],
    floor: 0.18,
    outline: ['#030814', 0.012],
    table: {shape: 'round', felt: '#124c66', rim: '#c9d6e2', leg: '#3a4a5c', line: '#6fe0d8'},
    dealer: {head: 'diver', hat: 'none', skin: '#c9a27a', cloth: '#1f3a5c', accent: '#6fe0d8', hair: '#111', eye: '#7ff5ea'},
    cardBack: '#1f6f9c',
    build: k => {
      const sea = ground(k, k.mat('#0b3a55', {emissive: '#0a5c6a', power: 0.6}), -0.5)
      k.tick(time => (sea.position.y = -0.5 + Math.sin(time * 0.6) * 0.03))
      for (let i = 0; i < 14; i++) k.box(5.2, 0.08, 0.42, i % 2 ? '#5a4634' : '#6a523c', 0, -0.02, 2.4 - i * 0.46, {rz: (k.rand() - 0.5) * 0.01})
      for (const x of [-2.5, 2.5]) {
        for (let i = 0; i < 4; i++) {
          k.cyl(0.09, 0.1, 2.2, '#3a2e24', x, 0.5, 1.6 - i * 1.7, {seg: 8})
          if (i % 2 === 0) lantern(k, x, 1.75, 1.6 - i * 1.7, '#6fe0d8', 3.5)
        }
        k.rbox(0.06, 0.06, 6, '#3a2e24', x, 1.05, -0.9)
      }
      for (let i = 0; i < 6; i++) {
        const x = -16 + i * 6.4 + k.rand() * 2
        const z = -14 - k.rand() * 10
        k.rbox(2.2, 1.3, 2, '#2a3c52', x, 1.6, z)
        k.cone(1.9, 1, '#1b2a3c', x, 2.75, z, {seg: 4, ry: PI / 4})
        for (const dx of [-0.8, 0.8]) k.cyl(0.07, 0.07, 1.6, '#1b2a3c', x + dx, 0.3, z + 0.7, {seg: 6})
        k.box(0.4, 0.4, 0.05, k.glow('#ffcf8a', 2), x, 1.7, z + 1.02, {outline: false, cast: false})
      }
      orb(k, '#dbe9ff', 2.6, 3, 16, 20, -50)
      stars(k, 500)
      k.particles(220, '#6ff5e6', 0.06, [0, -0.42, -8], [40, 0.05, 30], [0.08, 0, 0.03], {sway: 0.2, add: true})
      k.particles(40, '#9ff5ee', 0.04, [0, 0.8, -2], [10, 2, 8], [0, 0.06, 0], {sway: 0.15, add: true, opacity: 0.6})
    },
  },
  {
    ...base,
    name: 'Glasshouse at Noon',
    mood: 'Bright, humid and green. Clean daylight through white ribs.',
    sky: ['#bfe6ff', '#eafcec', '#d8f2d0'],
    fog: ['#e2f6e2', 0.016],
    hemi: ['#ffffff', '#86b56f', 1.9],
    key: {color: '#fffbe8', power: 3.3, pos: [3, 9, 4]},
    exposure: 1.05,
    floor: 0.45,
    outline: ['#2a4030', 0.01],
    table: {shape: 'rect', felt: '#dff0d8', rim: '#f5f5f0', leg: '#b8c4b8', line: '#5aa36a'},
    dealer: {head: 'human', hat: 'leaf', skin: '#e3b48f', cloth: '#f7f7f2', accent: '#3f9a5a', hair: '#5a3a22', eye: '#27402e'},
    cardBack: '#3f9a5a',
    build: k => {
      ground(k, '#e6e2d6')
      for (let i = 0; i < 7; i++) {
        const z = 2 - i * 2.2
        k.add(new THREE.TorusGeometry(4.4, 0.07, 8, 40, PI), '#f5f5f0', 0, 0.9, z)
        for (const x of [-4.4, 4.4]) k.rbox(0.14, 0.9, 0.14, '#f5f5f0', x, 0.45, z)
      }
      k.rbox(0.1, 0.1, 16, '#f5f5f0', 0, 5.3, -5)
      for (const side of [-1, 1]) {
        k.rbox(1.1, 0.5, 14, '#c9bfa8', side * 3.5, 0.25, -5)
        for (let i = 0; i < 14; i++) {
          const z = 1.4 - i
          if (i % 3 === 0) tree(k, side * 3.5, z, 1.6 + k.rand(), '#6a4a2e', ['#3f9a5a', '#62b85a', '#2f7d4a'])
          else k.cone(0.22, 0.7 + k.rand() * 0.5, i % 2 ? '#62b85a' : '#8fd06a', side * (3.3 + k.rand() * 0.4), 0.85, z, {seg: 6})
          if (i % 4 === 1) k.ball(0.08, '#ff7a9a', side * 3.2, 1.1 + k.rand() * 0.3, z)
        }
      }
      for (let i = 0; i < 6; i++) {
        const x = (i % 2 ? 1 : -1) * (1.4 + k.rand() * 1.2)
        const z = -1 - i * 1.6
        const y = 3 + k.rand() * 0.6
        k.cyl(0.006, 0.006, 5.3 - y, '#8a8a80', x, (5.3 + y) / 2, z, {seg: 4, outline: false})
        k.add(new THREE.SphereGeometry(0.24, 14, 8, 0, PI * 2, PI / 2, PI / 2), '#b5523a', x, y, z)
        for (let n = 0; n < 5; n++) k.ball(0.11, n % 2 ? '#62b85a' : '#3f9a5a', x + (k.rand() - 0.5) * 0.4, y + (k.rand() - 0.6) * 0.3, z + (k.rand() - 0.5) * 0.4)
      }
      for (let i = 0; i < 4; i++) k.shaft(-1.5 + i * 1.2, 5.4, -2 - i * 1.5, 1.1, 5.4, '#fffbe0', 0.05)
      k.particles(24, '#ffd24a', 0.07, [0, 1.8, -3], [7, 2, 8], [0.12, 0, 0.05], {sway: 0.7})
    },
  },
  {
    ...base,
    name: 'Geothermal Cavern',
    mood: 'Deep underground, lit from below by magma. Hot, tense, dangerous.',
    sky: ['#070304', '#190907', '#3a0f08'],
    fog: ['#1c0906', 0.05],
    hemi: ['#3a1c16', '#ff5a1e', 0.9],
    key: {color: '#ff8a48', power: 28, pos: [0.3, 2.6, 0.9], spot: true},
    bloom: [0.9, 0.7, 0.75],
    floor: 0.12,
    outline: ['#050202', 0.014],
    table: {shape: 'round', felt: '#3a1a16', rim: '#1f1f24', leg: '#2a2a30', line: '#ff7a3a'},
    dealer: {head: 'lantern', hat: 'hood', skin: '#3a2a26', cloth: '#2a1f22', accent: '#b5371e', hair: '#111', eye: '#ff7a2a'},
    cardBack: '#b5371e',
    build: k => {
      ground(k, '#1d1614')
      const lava = k.glow('#ff5a14', 2.4)
      k.add(new THREE.CircleGeometry(3.4, 28), lava, 0.8, 0.02, -7, {rx: -PI / 2, outline: false, cast: false})
      k.add(new THREE.PlaneGeometry(0.7, 9), lava, -3.6, 0.02, -4, {rx: -PI / 2, rz: 0.5, outline: false, cast: false})
      const fire = k.point('#ff5a1e', 30, 0.8, 0.8, -6.5, 16)
      k.point('#ff7a2a', 8, -3.4, 0.5, -3.5, 8)
      k.tick(time => (fire.intensity = 30 + Math.sin(time * 2.3) * 5 + Math.sin(time * 7.1) * 2))
      for (let i = 0; i < 46; i++) {
        const a = (i / 46) * PI * 2
        const r = 5 + k.rand() * 5
        if (Math.cos(a) * r > -2 && Math.cos(a) * r < 2 && Math.sin(a) * r > 0) continue
        const h = 1 + k.rand() * 5
        k.cyl(0.45, 0.45, h, i % 3 ? '#2b2422' : '#3a2f2a', Math.sin(a) * r, h / 2, -2 + Math.cos(a) * r * -1, {seg: 6, ry: k.rand()})
      }
      for (let i = 0; i < 22; i++) k.cone(0.2 + k.rand() * 0.3, 1 + k.rand() * 2.4, '#2b2422', (k.rand() - 0.5) * 14, 6.4, -1 - k.rand() * 10, {rx: PI, seg: 6})
      k.add(new THREE.PlaneGeometry(40, 40), '#140e0c', 0, 6.6, -4, {rx: PI / 2, outline: false, cast: false})
      for (let i = 0; i < 9; i++) rock(k, (k.rand() - 0.5) * 9, 0.15, -3 - k.rand() * 3, 0.25 + k.rand() * 0.3, '#2b2422')
      k.particles(90, '#ffb07a', 0.05, [0.8, 1.6, -6.5], [7, 3.2, 6], [0, 0.5, 0], {sway: 0.3, add: true})
      k.particles(40, '#d9c9c0', 0.3, [-3, 2, -4], [4, 4, 4], [0, 0.25, 0], {sway: 0.2, opacity: 0.12})
    },
  },
  {
    ...base,
    name: 'Wind Ridge at Dawn',
    mood: 'A hilltop at first light with turbines turning. Open, fresh, quiet.',
    sky: ['#6a80d4', '#f7a8ba', '#ffe3c6'],
    fog: ['#f3c6cb', 0.011],
    hemi: ['#ffd8e2', '#62804e', 1.4],
    key: {color: '#ffcaa8', power: 3.2, pos: [8, 3, -6]},
    floor: 0.4,
    outline: ['#3a2a3a', 0.011],
    table: {shape: 'round', felt: '#e9f0f5', rim: '#8fd3e8', leg: '#7a8a92', line: '#1f6f87'},
    dealer: {head: 'human', hat: 'cap', skin: '#d9a57e', cloth: '#f5f7f8', accent: '#1f8fb0', hair: '#c9a24a', eye: '#1f4a5a'},
    cardBack: '#1f8fb0',
    build: k => {
      ground(k, '#7fae5c')
      for (let i = 0; i < 7; i++) {
        const hill = k.ball(1, i % 2 ? '#6f9e52' : '#8fbe66', -30 + i * 10 + k.rand() * 4, -2, -22 - k.rand() * 16, {outline: false, cast: false})
        hill.scale.set(9 + k.rand() * 5, 3 + k.rand() * 2.5, 7)
      }
      const spots: [number, number, number][] = [[-7, -10, 5], [4, -14, 6.5], [10, -9, 4.5], [-14, -20, 7], [18, -24, 8], [-2, -26, 7.5]]
      spots.forEach(([x, z, h], i) => turbine(k, x, z, h, '#f5f5f5', 0.9 + i * 0.13))
      for (let i = 0; i < 12; i++) {
        k.rbox(0.09, 0.9, 0.09, '#8a6a48', -6.6 + i * 1.2, 0.45, -4)
        if (i < 11) k.rbox(1.2, 0.05, 0.05, '#8a6a48', -6 + i * 1.2, 0.62, -4)
      }
      for (let i = 0; i < 90; i++) {
        const x = (k.rand() - 0.5) * 16
        const z = -1.5 - k.rand() * 9
        k.cone(0.05, 0.25 + k.rand() * 0.25, i % 3 ? '#9fce72' : '#5f8e44', x, 0.15, z, {seg: 4, outline: false, cast: false})
        if (i % 6 === 0) k.ball(0.05, i % 12 ? '#fff2a0' : '#ff9ab0', x + 0.1, 0.3, z, {outline: false})
      }
      tree(k, -4.2, -3, 2.6, '#6a4a2e', ['#5f9e4a', '#7fbe5c'])
      orb(k, '#fff0d0', 4, 2.6, 30, 7, -50)
      k.particles(70, '#ffffff', 0.05, [0, 1.5, -3], [14, 3, 10], [0.5, 0.03, 0.1], {sway: 0.3, opacity: 0.8})
    },
  },
  {
    ...base,
    name: 'Salvage Workshop',
    mood: 'One bulb over a bench in a room full of mended things. Cosy and cluttered.',
    sky: ['#120e0a', '#1a140e', '#221810'],
    fog: ['#1a130d', 0.04],
    hemi: ['#6a5238', '#241a10', 0.75],
    key: {color: '#ffd08a', power: 34, pos: [0, 2.7, -0.2], spot: true},
    bloom: [0.6, 0.6, 0.85],
    floor: 0.16,
    table: {shape: 'rect', felt: '#5c6a4a', rim: '#7a5230', leg: '#4a3220', line: '#e8c46a'},
    dealer: {head: 'robot', hat: 'none', skin: '#b87a4a', cloth: '#7a5230', accent: '#c8743c', hair: '#3a2a20', eye: '#ffb03a'},
    cardBack: '#c8743c',
    build: k => {
      ground(k, '#4a3626')
      for (let i = 0; i < 12; i++) k.box(0.9, 0.012, 14, i % 2 ? '#523c2a' : '#46321f', -5 + i * 0.92, 0.006, -3, {outline: false, cast: false})
      k.box(14, 5, 0.3, '#6a5440', 0, 2.5, -4.3, {outline: false})
      for (const side of [-1, 1]) k.box(0.3, 5, 12, '#5e4a38', side * 5.2, 2.5, 0, {outline: false})
      const junk: Col[] = ['#c8743c', '#4a8a8a', '#d9b44a', '#8a3a2e', '#5a6a7a', '#d8d0b8', '#3f7a4a']
      for (let row = 0; row < 4; row++) {
        shelf(k, -2.6, 0.9 + row * 0.75, -4, 3.2, 0, '#3a2a1c', junk)
        shelf(k, 2.6, 0.9 + row * 0.75, -4, 3.2, 0, '#3a2a1c', junk)
        shelf(k, -4.9, 1 + row * 0.75, -1.6, 3.6, PI / 2, '#3a2a1c', junk)
      }
      k.box(1.4, 1.6, 0.04, '#8a7458', 0, 2.2, -4.12)
      for (let i = 0; i < 7; i++) k.rbox(0.05, 0.3 + k.rand() * 0.4, 0.04, i % 2 ? '#8a8a8a' : '#c8743c', -0.55 + i * 0.18, 2.3, -4.08, {rz: (k.rand() - 0.5) * 0.3})
      const gear = k.add(new THREE.TorusGeometry(0.42, 0.07, 6, 12), '#8a8a8a', 4.9, 2.6, -2.2, {ry: PI / 2})
      const small = k.add(new THREE.TorusGeometry(0.24, 0.05, 6, 9), '#c8743c', 4.9, 2.05, -1.72, {ry: PI / 2})
      k.tick((_, delta) => {
        gear.rotation.x += delta * 0.4
        small.rotation.x -= delta * 0.7
      })
      k.cyl(0.006, 0.006, 1.6, '#1a1a1a', 0, 3.55, -0.2, {seg: 4, outline: false})
      k.cone(0.24, 0.16, '#3f6a5a', 0, 2.78, -0.2, {seg: 16})
      k.ball(0.06, k.glow('#ffd9a0', 4), 0, 2.68, -0.2, {outline: false, cast: false})
      for (let i = 0; i < 4; i++) k.rbox(0.5 + k.rand() * 0.3, 0.4 + k.rand() * 0.3, 0.5, i % 2 ? '#6a5a3a' : '#7a4a30', 3.2 + (i % 2) * 0.7, 0.25 + Math.floor(i / 2) * 0.5, -3.2)
      k.cyl(0.3, 0.3, 0.8, '#4a6a7a', -3.6, 0.4, -3.2, {seg: 14})
      lantern(k, -4.6, 2.6, 1.2, '#ff9a4a', 3)
      k.particles(120, '#ffe6b8', 0.025, [0, 1.8, -0.4], [3, 2.6, 3], [0.01, -0.02, 0], {sway: 0.05, add: true, opacity: 0.7})
    },
  },
  {
    ...base,
    name: 'Mycelium Grove',
    mood: 'A night forest of giant glowing mushrooms. Dreamy, strange, alive.',
    sky: ['#0a0920', '#1d1244', '#15283c'],
    fog: ['#171238', 0.042],
    hemi: ['#6a58c8', '#103232', 0.9],
    key: {color: '#93dcff', power: 2, pos: [-3, 8, -2]},
    bloom: [1.0, 0.9, 0.7],
    floor: 0.16,
    outline: ['#06041a', 0.012],
    table: {shape: 'round', felt: '#2a2450', rim: '#d8cfe8', leg: '#8a7ab0', line: '#7ff5d0'},
    dealer: {head: 'mask', hat: 'hood', skin: '#d8cfe8', cloth: '#3a2a6a', accent: '#7ff5d0', hair: '#111', eye: '#7ff5d0'},
    cardBack: '#5a3fa8',
    build: k => {
      ground(k, '#14262a')
      const caps: [Col, Col][] = [['#3a8a9a', '#5ff5e0'], ['#8a3a9a', '#ff7af0'], ['#5a4ab8', '#9a9aff'], ['#2a7a6a', '#8affc0']]
      const spots: [number, number, number][] = [[-3.2, -3.4, 3.4], [2.8, -4.4, 4.4], [-1, -7, 5.6], [5.4, -2.4, 2.6], [-6, -1.6, 2.2], [0.6, -11, 7], [-7.5, -8, 6], [8, -8, 5.2]]
      spots.forEach(([x, z, h], i) => {
        const [cap, light] = caps[i % caps.length]
        mushroom(k, x, z, h, '#d8d0c0', cap, light)
        if (i < 5) k.point(light, 5 + h, x, h * 0.75, z, 9)
      })
      for (let i = 0; i < 26; i++) {
        const [cap, light] = caps[i % caps.length]
        mushroom(k, (k.rand() - 0.5) * 14, -2 - k.rand() * 8, 0.2 + k.rand() * 0.5, '#d8d0c0', cap, i % 3 ? null : light)
      }
      for (let i = 0; i < 8; i++) {
        const x = (i % 2 ? 1 : -1) * (7 + k.rand() * 8)
        k.cyl(0.7, 1, 18, '#1a1630', x, 9, -8 - k.rand() * 14, {seg: 9, outline: false})
      }
      for (let i = 0; i < 16; i++) {
        k.add(new THREE.PlaneGeometry(0.03, 3 + k.rand() * 4), k.glow(i % 2 ? '#5ff5e0' : '#ff7af0', 1.6), (k.rand() - 0.5) * 10, 0.015, -3 - k.rand() * 7, {rx: -PI / 2, rz: k.rand() * PI, outline: false, cast: false})
      }
      k.particles(200, '#9ff5e6', 0.05, [0, 2, -4], [16, 5, 14], [0, 0.12, 0], {sway: 0.25, add: true})
      k.particles(80, '#ff9af0', 0.04, [0, 2, -4], [16, 5, 14], [0, 0.08, 0], {sway: 0.3, add: true})
    },
  },
  {
    ...base,
    name: 'Undersea Dome',
    mood: 'A glass dome on the sea floor. Blue light ripples down; everything drifts.',
    sky: ['#02223f', '#05528c', '#0a7aa8'],
    fog: ['#06528a', 0.04],
    hemi: ['#5ccaff', '#05324f', 1.2],
    key: {color: '#c2f4ff', power: 2.8, pos: [1, 10, -1]},
    bloom: [0.6, 0.8, 0.85],
    floor: 0.25,
    outline: ['#01162c', 0.011],
    table: {shape: 'half', felt: '#0f6a7a', rim: '#f2c94a', leg: '#c08a3a', line: '#bff3ff'},
    dealer: {head: 'diver', hat: 'none', skin: '#c9a27a', cloth: '#d9652e', accent: '#f2c94a', hair: '#111', eye: '#bff3ff'},
    cardBack: '#0f6a7a',
    build: k => {
      ground(k, '#c9b88a')
      for (let i = 0; i < 6; i++) k.add(new THREE.TorusGeometry(7, 0.1, 8, 40, PI), '#c08a3a', 0, 0, -2, {ry: (i / 6) * PI})
      k.add(new THREE.TorusGeometry(7, 0.12, 8, 48), '#c08a3a', 0, 0.06, -2, {rx: PI / 2})
      k.add(new THREE.TorusGeometry(4.95, 0.08, 8, 48), '#c08a3a', 0, 4.95, -2, {rx: PI / 2})
      const coral: Col[] = ['#ff7a8a', '#ff9a4a', '#f2c94a', '#b86ad8', '#ff5a7a']
      for (let i = 0; i < 40; i++) {
        const a = k.rand() * PI * 2
        const r = 7.6 + k.rand() * 9
        const x = Math.sin(a) * r
        const z = -2 - Math.abs(Math.cos(a)) * r
        const c = coral[i % coral.length]
        if (i % 3 === 0) for (let n = 0; n < 4; n++) k.cone(0.12, 0.6 + k.rand() * 0.9, c, x + (k.rand() - 0.5) * 0.5, 0.4, z + (k.rand() - 0.5) * 0.5, {seg: 6, rz: (k.rand() - 0.5) * 0.5})
        else if (i % 3 === 1) k.ball(0.3 + k.rand() * 0.5, c, x, 0.2, z)
        else rock(k, x, 0.2, z, 0.4 + k.rand() * 0.6, '#7a8a8a')
      }
      for (let i = 0; i < 18; i++) {
        const a = k.rand() * PI * 2
        const kelp = k.rbox(0.12, 3 + k.rand() * 3, 0.03, i % 2 ? '#2f8a5a' : '#4aa86a', Math.sin(a) * (8 + k.rand() * 4), 2, -2 - Math.abs(Math.cos(a)) * (8 + k.rand() * 4))
        k.tick(time => (kelp.rotation.z = Math.sin(time * 0.8 + i) * 0.12))
      }
      const school = new THREE.Group()
      school.position.set(0, 3.4, -2)
      k.root.add(school)
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * PI * 2
        k.cone(0.07, 0.3, i % 3 ? '#f2c94a' : '#ff7a4a', Math.cos(a) * (8.5 + (i % 3) * 0.5), (i % 5) * 0.4 - 1, Math.sin(a) * (8.5 + (i % 3) * 0.5), {parent: school, seg: 5, rx: PI / 2, ry: -a})
      }
      k.tick((_, delta) => (school.rotation.y += delta * 0.12))
      for (let i = 0; i < 5; i++) k.shaft(-3 + i * 1.6, 9, -3 - (i % 2) * 2, 1.6, 9, '#bff3ff', 0.06, {rz: 0.12})
      plant(k, -3.4, -3.6, 1.6, '#3fb890', '#c08a3a')
      plant(k, 3.4, -3.6, 1.6, '#3fb890', '#c08a3a')
      k.particles(140, '#dff8ff', 0.05, [0, 4, -4], [22, 9, 18], [0, 0.35, 0], {sway: 0.2, opacity: 0.7})
    },
  },
  {
    ...base,
    name: 'Solar Desert',
    mood: 'High noon under a shade sail, mirrors blazing all around. Stark and hard-edged.',
    sky: ['#2a7fd6', '#bfe3ff', '#f7e2b0'],
    fog: ['#f3dfb0', 0.007],
    hemi: ['#ffffff', '#e0b56c', 1.7],
    key: {color: '#ffffff', power: 4.8, pos: [2, 10, 3]},
    exposure: 1.05,
    bloom: [0.5, 0.5, 0.92],
    steps: 2,
    floor: 0.5,
    outline: ['#3a2410', 0.012],
    table: {shape: 'rect', felt: '#f5ecd6', rim: '#d9652e', leg: '#8a5a2b', line: '#d9652e'},
    dealer: {head: 'human', hat: 'visor', skin: '#a8683e', cloth: '#fdf6e6', accent: '#f5b301', hair: '#1a1410', eye: '#1a1410'},
    cardBack: '#f5b301',
    build: k => {
      ground(k, '#e6c98a')
      for (let i = 0; i < 9; i++) {
        const dune = k.ball(1, i % 2 ? '#e0c080' : '#ecd29a', -40 + i * 10, -1.6, -26 - k.rand() * 14, {outline: false, cast: false})
        dune.scale.set(10, 2.6 + k.rand() * 2, 8)
      }
      for (const [x, z] of [[-2.6, -3.2], [2.6, -3.2], [-2.6, 1.8], [2.6, 1.8]]) k.cyl(0.05, 0.05, 3.2, '#8a5a2b', x, 1.6, z, {seg: 8})
      k.box(5.6, 0.03, 5.4, '#f5ecd6', 0, 3.2, -0.7, {rz: 0.05, outline: false})
      k.cyl(0.5, 0.8, 16, '#d8d0c0', 3, 8, -34, {seg: 10})
      k.ball(1, k.glow('#fff6d8', 5), 3, 16.6, -34, {outline: false, cast: false})
      for (let row = 0; row < 5; row++) {
        for (let i = 0; i < 13; i++) {
          const x = -15 + i * 2.5 + (row % 2) * 1.2
          const z = -8 - row * 3.4
          if (Math.abs(x) < 2 && row === 0) continue
          k.cyl(0.05, 0.05, 1, '#6a6a6a', x, 0.5, z, {seg: 6, cast: false})
          k.box(1.5, 1, 0.05, '#7a8a9a', x, 1.3, z, {rx: -0.55, ry: -x * 0.04})
          k.box(1.36, 0.86, 0.01, k.glow('#dff2ff', 1.5), x, 1.3 + 0.014, z + 0.024, {rx: -0.55, ry: -x * 0.04, outline: false, cast: false})
        }
      }
      for (let i = 0; i < 6; i++) {
        const x = (i % 2 ? 1 : -1) * (4 + k.rand() * 3)
        const z = -2 - k.rand() * 4
        k.rbox(0.3, 1.2 + k.rand(), 0.3, '#4f8a4a', x, 0.7, z)
        k.rbox(0.16, 0.5, 0.16, '#4f8a4a', x + 0.3, 0.9, z)
        k.rbox(0.16, 0.4, 0.16, '#4f8a4a', x - 0.3, 0.7, z)
      }
      for (let i = 0; i < 10; i++) rock(k, (k.rand() - 0.5) * 16, 0.1, -2 - k.rand() * 5, 0.15 + k.rand() * 0.25, '#b89a6a')
      orb(k, '#ffffff', 6, 2.2, 8, 46, 14)
    },
  },
  {
    ...base,
    name: 'Snowbound Cabin',
    mood: 'Firelight inside, a blizzard at the window. Safe, warm, shut in.',
    sky: ['#1b2238', '#3a4a6e', '#7284a6'],
    fog: ['#2a221c', 0.03],
    hemi: ['#8fa6d6', '#3a2a1e', 0.7],
    key: {color: '#ffb05a', power: 30, pos: [2.6, 1.5, -1.6], spot: true},
    bloom: [0.7, 0.7, 0.8],
    floor: 0.15,
    table: {shape: 'round', felt: '#7a2a26', rim: '#6a4a2e', leg: '#4a3220', line: '#f2d9a0'},
    dealer: {head: 'human', hat: 'none', skin: '#e0b08a', cloth: '#8a2e2a', accent: '#2f4a3a', hair: '#e8e4dc', eye: '#3a2a20'},
    cardBack: '#8a2e2a',
    build: k => {
      ground(k, '#5a4230')
      k.cyl(1.9, 1.9, 0.02, '#8a3a2e', 0, 0.012, -0.4, {seg: 32, outline: false})
      k.cyl(1.5, 1.5, 0.022, '#c9a46a', 0, 0.014, -0.4, {seg: 32, outline: false})
      // Log walls with a window opening behind the dealer.
      for (let i = 0; i < 14; i++) {
        const y = 0.16 + i * 0.31
        const open = y > 1.1 && y < 2.5
        if (open) {
          k.cyl(0.16, 0.16, 3.4, '#6a4a2e', -3.5, y, -4, {rz: PI / 2, seg: 10})
          k.cyl(0.16, 0.16, 3.4, '#6a4a2e', 3.5, y, -4, {rz: PI / 2, seg: 10})
        } else {
          k.cyl(0.16, 0.16, 10.6, i % 2 ? '#6a4a2e' : '#5c4028', 0, y, -4, {rz: PI / 2, seg: 10})
        }
        for (const side of [-1, 1]) k.cyl(0.16, 0.16, 9, i % 2 ? '#5c4028' : '#6a4a2e', side * 5.1, y, 0, {rx: PI / 2, seg: 10})
      }
      k.box(3.7, 1.5, 0.05, k.glow('#6f86b8', 1.1), 0, 1.8, -4.2, {outline: false, cast: false})
      k.rbox(0.09, 1.5, 0.09, '#3a2a1c', 0, 1.8, -3.95)
      k.rbox(3.7, 0.09, 0.09, '#3a2a1c', 0, 1.8, -3.95)
      k.rbox(4, 0.12, 0.3, '#3a2a1c', 0, 1.02, -3.9)
      k.particles(300, '#ffffff', 0.05, [0, 1.8, -4.05], [3.6, 1.4, 0.05], [-0.5, -0.9, 0], {sway: 0.4, fog: false})
      // The fireplace.
      k.rbox(2.2, 2.6, 0.8, '#6a6660', 4.5, 1.3, -1.6)
      k.box(1.1, 1, 0.5, '#1a1410', 4.25, 0.6, -1.6, {outline: false})
      k.rbox(2.5, 0.14, 1, '#3a2a1c', 4.45, 2.1, -1.6)
      const flame = k.cone(0.26, 0.6, k.glow('#ff8a2a', 3.4), 4.05, 0.5, -1.6, {seg: 7, outline: false, cast: false})
      k.cone(0.16, 0.4, k.glow('#ffd27a', 4), 4.05, 0.42, -1.45, {seg: 7, outline: false, cast: false})
      for (let i = 0; i < 3; i++) k.cyl(0.07, 0.07, 0.7, '#3a2418', 4.1, 0.14 + i * 0.05, -1.75 + i * 0.15, {rx: PI / 2, rz: 0.3 * i, seg: 7})
      const fire = k.point('#ff8a3a', 16, 3.7, 0.8, -1.6, 10)
      k.tick(time => {
        const flicker = Math.sin(time * 11) * 0.5 + Math.sin(time * 27) * 0.3
        fire.intensity = 16 + flicker * 4
        k.keyLight.intensity = 30 + flicker * 5
        flame.scale.y = 1 + flicker * 0.12
      })
      for (let i = 0; i < 7; i++) k.rbox(10.4, 0.2, 0.2, '#3a2a1c', 0, 4.4, -3.6 + i * 1.2)
      shelf(k, -3.2, 2.5, -3.75, 2.2, 0, '#3a2a1c', ['#8a2e2a', '#2f4a3a', '#c9a46a', '#3a4a6e'])
      k.rbox(1.2, 0.7, 0.8, '#7a2a26', -3.8, 0.4, -2.2)
      k.rbox(1.2, 1.1, 0.2, '#7a2a26', -3.8, 0.95, -2.65)
      lantern(k, -4.7, 2.4, 0.6, '#ffb05a', 3)
      k.particles(50, '#ffb07a', 0.035, [4.05, 1.2, -1.5], [0.6, 1.6, 0.5], [0, 0.6, 0], {sway: 0.3, add: true})
    },
  },
  {
    ...base,
    name: 'Neon Night Market',
    mood: 'Rain, signs and steam in a crowded alley. Loud, electric, restless.',
    sky: ['#06030e', '#1a0b2e', '#2b0f3a'],
    fog: ['#190b2a', 0.034],
    hemi: ['#7d40ff', '#0c1c2c', 0.8],
    key: {color: '#ff58da', power: 2.2, pos: [-4, 5, -3]},
    bloom: [1.1, 0.8, 0.7],
    floor: 0.14,
    outline: ['#05020c', 0.012],
    table: {shape: 'half', felt: '#1a1430', rim: '#ff3fb4', leg: '#2a2440', line: '#3ff5ff'},
    dealer: {head: 'robot', hat: 'halo', skin: '#b8a0d8', cloth: '#1a1a24', accent: '#ff3fb4', hair: '#111', eye: '#3ff5ff'},
    cardBack: '#ff3fb4',
    build: k => {
      ground(k, k.mat('#15121e', {emissive: '#2a1040', power: 0.35}))
      const neon: Col[] = ['#ff3fb4', '#3ff5ff', '#ffe23f', '#7dff5a', '#ff6a3f']
      for (let i = 0; i < 10; i++) {
        const side = i % 2 ? 1 : -1
        const z = 0.5 - Math.floor(i / 2) * 2.6
        const x = side * 4.2
        const c = neon[i % neon.length]
        k.rbox(2.2, 1, 2, '#2a2438', x, 0.5, z)
        k.rbox(2.6, 0.1, 2.4, i % 3 ? '#8a2a4a' : '#2a5a8a', x - side * 0.2, 2.3, z, {rz: side * 0.16})
        for (const dz of [-1, 1]) k.cyl(0.04, 0.04, 2.3, '#3a3448', x - side * 1.1, 1.15, z + dz, {seg: 6})
        k.rbox(0.08, 0.5 + k.rand() * 0.5, 1.2 + k.rand() * 0.6, k.glow(c, 2.6), x - side * 1.3, 2.9 + k.rand() * 0.6, z, {outline: false, cast: false})
        if (i < 6) k.point(c, 7, x - side * 1.5, 2.6, z, 7)
        for (let n = 0; n < 4; n++) k.ball(0.09, neon[(i + n) % 5], x - side * 0.6, 1.1, z - 0.6 + n * 0.4)
      }
      for (let i = 0; i < 5; i++) {
        const z = -2 - i * 2.5
        k.cyl(0.008, 0.008, 8.4, '#111', 0, 3.9 - i * 0.05, z, {rz: PI / 2, seg: 4, outline: false, cast: false})
        for (let n = 0; n < 9; n++) k.ball(0.06, k.glow(neon[(n + i) % 5], 3), -3.6 + n * 0.9, 3.8 - Math.sin((n / 8) * PI) * 0.25 - i * 0.05, z, {outline: false, cast: false})
      }
      k.rbox(3.4, 1.1, 0.12, '#1a1424', 0, 4.6, -13)
      k.rbox(3, 0.7, 0.05, k.glow('#3ff5ff', 2.6), 0, 4.6, -12.9, {outline: false, cast: false})
      skyline(k, -22, 14, 60, ['#1a1030', '#241440', '#120a24'], '#ff8ad8')
      k.particles(700, '#b8c8ff', 0.035, [0, 3, -4], [16, 7, 16], [-0.6, -9, 0], {opacity: 0.55})
      k.particles(40, '#e8d8ff', 0.3, [-3.2, 1.6, -2], [1.5, 2, 6], [0, 0.4, 0], {sway: 0.3, opacity: 0.1})
    },
  },
  {
    ...base,
    name: 'Lamp-lit Library',
    mood: 'A reading room after closing. Hushed, dusty, scholarly.',
    sky: ['#14100a', '#1e160e', '#2a1e12'],
    fog: ['#1e160e', 0.03],
    hemi: ['#74593a', '#1c140c', 0.8],
    key: {color: '#ffe2a8', power: 30, pos: [0.9, 2.5, 0.6], spot: true},
    bloom: [0.55, 0.6, 0.85],
    floor: 0.16,
    table: {shape: 'rect', felt: '#1f5a3a', rim: '#4a2e1c', leg: '#3a2416', line: '#d9b44a'},
    dealer: {head: 'human', hat: 'top', skin: '#d8a882', cloth: '#2a2a3a', accent: '#7a2a2a', hair: '#1a1a22', eye: '#1a1a22'},
    cardBack: '#1f5a3a',
    build: k => {
      ground(k, '#3a2a1c')
      for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
        if ((i + j) % 2) k.box(1.2, 0.01, 1.2, '#5a4630', -4.2 + i * 1.2, 0.006, -6 + j * 1.2, {outline: false, cast: false})
      }
      const books: Col[] = ['#7a2a2a', '#2a4a6a', '#2f5a3a', '#8a6a2a', '#4a2a5a', '#c9b48a', '#3a3a3a']
      for (let row = 0; row < 8; row++) {
        const y = 0.3 + row * 0.56
        shelf(k, -2.9, y, -4.6, 3.4, 0, '#4a2e1c', books)
        shelf(k, 2.9, y, -4.6, 3.4, 0, '#4a2e1c', books)
        if (row < 6) {
          shelf(k, -4.7, y, -1.6, 5.4, PI / 2, '#4a2e1c', books)
          shelf(k, 4.7, y, -1.6, 5.4, -PI / 2, '#4a2e1c', books)
        }
      }
      for (const x of [-4.7, -1.15, 1.15, 4.7]) k.rbox(0.18, 4.8, 0.4, '#3a2416', x, 2.4, -4.6)
      // A tall arched window between the shelves, with moonlight coming through.
      k.box(1.9, 3.4, 0.05, k.glow('#8fa8d8', 1.3), 0, 2.2, -4.85, {outline: false, cast: false})
      k.add(new THREE.CircleGeometry(0.95, 20, 0, PI), k.glow('#8fa8d8', 1.3), 0, 3.9, -4.85, {outline: false, cast: false})
      k.rbox(0.07, 4.4, 0.07, '#3a2416', 0, 2.6, -4.78)
      for (let i = 0; i < 3; i++) k.rbox(1.9, 0.07, 0.07, '#3a2416', 0, 1.3 + i * 1.1, -4.78)
      k.shaft(0, 4.4, -2.4, 1.6, 4.6, '#a8c0f0', 0.07, {rx: 0.5})
      k.point('#8fa8d8', 6, 0, 2.4, -3.8, 7)
      // The banker's lamp on the table and a ladder against the shelves.
      k.cyl(0.07, 0.09, 0.02, '#b08a3a', 0.95, 0.81, -0.75, {seg: 12})
      k.cyl(0.012, 0.012, 0.26, '#b08a3a', 0.95, 0.94, -0.75, {seg: 6})
      k.add(new THREE.CylinderGeometry(0.07, 0.07, 0.28, 12, 1, false, 0, PI), k.mat('#1f7a4a', {emissive: '#1f9a5a', power: 0.9}), 0.95, 1.08, -0.75, {rz: PI / 2, ry: PI})
      k.point('#d8ffc0', 2.2, 0.95, 1, -0.7, 3)
      for (const dx of [-0.25, 0.25]) k.rbox(0.05, 4.2, 0.05, '#6a4a2e', 3.3 + dx, 2, -4.1, {rx: 0.16})
      for (let i = 0; i < 9; i++) k.rbox(0.5, 0.04, 0.05, '#6a4a2e', 3.3, 0.4 + i * 0.42, -3.82 - i * 0.068)
      k.cyl(0.03, 0.2, 0.9, '#3a2416', -3.6, 0.45, -3.4, {seg: 8})
      k.ball(0.34, '#3f7a8a', -3.6, 1.2, -3.4)
      k.add(new THREE.TorusGeometry(0.38, 0.015, 6, 24), '#b08a3a', -3.6, 1.2, -3.4, {rx: 0.4})
      k.particles(160, '#fff0c8', 0.025, [0, 2.4, -2.6], [2.4, 4, 3.4], [0.01, -0.015, 0.01], {sway: 0.04, add: true, opacity: 0.8})
    },
  },
  {
    ...base,
    name: 'Orbital Garden',
    mood: 'A ring station above a blue planet. Sterile, weightless, vast outside.',
    sky: ['#000004', '#02030e', '#050918'],
    fog: ['#03050e', 0.008],
    hemi: ['#a3bbff', '#20302a', 0.8],
    key: {color: '#ffffff', power: 4.2, pos: [-2, 3, -9]},
    bloom: [0.7, 0.6, 0.85],
    floor: 0.12,
    outline: ['#0a0e18', 0.01],
    table: {shape: 'round', felt: '#e8ecf2', rim: '#ff7a3a', leg: '#aab2c0', line: '#3a5a8a'},
    dealer: {head: 'robot', hat: 'none', skin: '#d8dce6', cloth: '#f2f4f8', accent: '#ff7a3a', hair: '#888', eye: '#5ad8ff'},
    cardBack: '#3a5a8a',
    build: k => {
      ground(k, '#d8dce6', 0, 16)
      for (let i = 0; i < 9; i++) k.box(0.02, 0.006, 16, '#8a94a6', -4 + i, 0.004, -2, {outline: false, cast: false})
      k.add(new THREE.TorusGeometry(3.2, 0.26, 10, 48), '#e8ecf2', 0, 2.2, -5.2)
      k.add(new THREE.TorusGeometry(3.2, 0.1, 8, 48), '#ff7a3a', 0, 2.2, -4.95)
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * PI * 2
        k.rbox(0.2, 0.5, 0.3, '#aab2c0', Math.cos(a) * 3.2, 2.2 + Math.sin(a) * 3.2, -5.05, {rz: a})
      }
      for (const side of [-1, 1]) {
        k.box(0.3, 6, 12, '#e8ecf2', side * 5, 3, -1, {outline: false, cast: false})
        k.box(4, 6, 0.3, '#e8ecf2', side * 5.4, 3, -5.2, {outline: false, cast: false})
        for (let i = 0; i < 5; i++) {
          k.rbox(0.05, 0.12, 1.6, k.glow('#bfe6ff', 2.4), side * 4.82, 4.4, 2.4 - i * 1.9, {outline: false, cast: false})
          k.rbox(0.1, 1.6, 1.2, '#c8d0dc', side * 4.8, 1.4, 2.4 - i * 1.9)
        }
        k.rbox(0.9, 0.6, 5, '#aab2c0', side * 3.9, 0.3, -2.2)
        for (let i = 0; i < 6; i++) tree(k, side * 3.9, -0.2 - i * 0.8, 1 + k.rand() * 0.8, '#6a5a4a', ['#3fa86a', '#62c87a'])
      }
      k.box(10.4, 0.3, 12, '#e8ecf2', 0, 6, -1, {outline: false, cast: false})
      k.point('#bfe6ff', 8, 0, 4.6, -1, 10)
      // Outside the window: the planet, a moon and a slow outer ring.
      const planet = k.ball(26, k.mat('#2a6ad8', {emissive: '#0a2a6a', power: 0.5}), 10, -18, -62, {outline: false, cast: false})
      ;(planet.material as THREE.MeshToonMaterial).fog = false
      k.ball(26.4, k.glow('#5a9aff', 0.9, {fog: false, opacity: 0.18}), 10, -18, -62, {outline: false, cast: false})
      orb(k, '#e8e8f0', 1.6, 1.4, -14, 10, -58)
      const ring = k.add(new THREE.TorusGeometry(15, 0.5, 6, 60), '#c8d0dc', 0, 2.2, -24, {outline: false, cast: false})
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * PI * 2
        k.box(1.4, 0.3, 1.2, k.glow('#ffd27a', 1.6, {fog: false}), Math.cos(a) * 15, Math.sin(a) * 15, 0.5, {parent: ring, rz: a + PI / 2, outline: false, cast: false})
      }
      k.tick((_, delta) => (ring.rotation.z += delta * 0.05))
      stars(k, 900)
      k.particles(40, '#ffffff', 0.03, [0, 2, -1], [8, 3.5, 8], [0.01, 0.01, 0], {sway: 0.03, opacity: 0.6})
    },
  },
  {
    ...base,
    name: 'Monsoon Terrace',
    mood: 'Under a tiled roof while the rain comes down in sheets. Grey, lush, soothing.',
    sky: ['#3a434b', '#61716c', '#7f8e82'],
    fog: ['#68776f', 0.045],
    hemi: ['#adc1b8', '#303c32', 1.2],
    key: {color: '#dbe9e2', power: 1.6, pos: [3, 8, 3]},
    bloom: [0.6, 0.8, 0.82],
    floor: 0.3,
    outline: ['#141c18', 0.012],
    table: {shape: 'rect', felt: '#3a5a4a', rim: '#5a3a26', leg: '#3a2618', line: '#f2c97a'},
    dealer: {head: 'human', hat: 'straw', skin: '#c99a70', cloth: '#3a5a6a', accent: '#f2c97a', hair: '#1a1a1a', eye: '#1a1a1a'},
    cardBack: '#3a5a6a',
    build: k => {
      ground(k, '#4a5a4a', -0.3)
      k.box(9, 0.3, 8, '#6a4a32', 0, -0.15, -0.6, {outline: false})
      for (let i = 0; i < 16; i++) k.box(0.02, 0.004, 8, '#3a2618', -4.2 + i * 0.56, 0.004, -0.6, {outline: false, cast: false})
      for (const x of [-4.2, 4.2]) for (const z of [-4.3, -0.6, 3]) k.cyl(0.14, 0.16, 3.3, '#5a3a26', x, 1.65, z, {seg: 10})
      for (let i = 0; i < 10; i++) k.rbox(0.14, 0.2, 9.4, '#5a3a26', -4.5 + i, 3.42 + Math.abs(i - 4.5) * -0.08, -0.6)
      k.box(10.4, 0.12, 9.8, '#3a4a50', 0, 3.6, -0.6, {outline: false})
      k.rbox(8.4, 0.1, 0.12, '#5a3a26', 0, 0.95, -4.3)
      for (let i = 0; i < 15; i++) k.rbox(0.06, 0.9, 0.06, '#5a3a26', -4 + i * 0.57, 0.48, -4.3)
      for (const [x, z] of [[-2.8, -3.6], [2.8, -3.6], [-3.9, -1], [3.9, -1]] as const) {
        k.cyl(0.005, 0.005, 0.6, '#111', x, 3.1, z, {seg: 4, outline: false})
        k.ball(0.2, k.glow('#ffb86a', 2.2), x, 2.65, z, {outline: false, cast: false})
        k.cyl(0.09, 0.09, 0.04, '#7a2a2a', x, 2.86, z, {seg: 10})
        k.cyl(0.09, 0.09, 0.04, '#7a2a2a', x, 2.44, z, {seg: 10})
        k.point('#ffb86a', 5, x, 2.6, z, 6)
      }
      for (let i = 0; i < 22; i++) {
        const x = (k.rand() - 0.5) * 22
        const z = -6 - k.rand() * 12
        const h = 2 + k.rand() * 4
        k.cyl(0.1, 0.14, h, '#4a5a3a', x, h / 2 - 0.3, z, {seg: 7})
        for (let n = 0; n < 5; n++) {
          const a = (n / 5) * PI * 2
          k.cone(0.34, 1.8, n % 2 ? '#3f7a4a' : '#5a9a5a', x + Math.cos(a) * 0.7, h, z + Math.sin(a) * 0.7, {seg: 5, rz: -Math.cos(a) * 1.1, rx: Math.sin(a) * 1.1})
        }
      }
      for (let i = 0; i < 8; i++) plant(k, -3.9 + (i % 4) * 2.6, i < 4 ? -4 : 2.6, 1.2, '#4f9a5a', '#8a4a3a')
      for (let i = 0; i < 6; i++) k.add(new THREE.CircleGeometry(0.4 + k.rand() * 0.5, 16), k.mat('#8a9a94', {opacity: 0.5}), (k.rand() - 0.5) * 12, -0.29, -6 - k.rand() * 4, {rx: -PI / 2})
      k.particles(1400, '#d8e6e0', 0.035, [0, 3, -9], [26, 9, 12], [-0.8, -11, 0], {opacity: 0.5})
      k.particles(260, '#d8e6e0', 0.035, [0, 1.6, -4.7], [9, 3.4, 0.3], [0, -8, 0], {opacity: 0.6})
    },
  },
  {
    ...base,
    name: 'Ink Wash Stage',
    mood: 'A brush painting you can sit inside. Paper white, ink black, one red sun.',
    sky: ['#f2ede0', '#ebe4d2', '#ddd4be'],
    fog: ['#e8e1cf', 0.036],
    hemi: ['#ffffff', '#bcb39c', 1.7],
    key: {color: '#ffffff', power: 2.4, pos: [-4, 6, 3]},
    bloom: [0.15, 0.4, 0.98],
    steps: 2,
    floor: 0.38,
    outline: ['#0c0c0c', 0.02],
    table: {shape: 'round', felt: '#f4efe2', rim: '#1a1a1a', leg: '#2a2a2a', line: '#b5231e'},
    dealer: {head: 'mask', hat: 'none', skin: '#f4efe2', cloth: '#1a1a1a', accent: '#b5231e', hair: '#111', eye: '#b5231e'},
    cardBack: '#1a1a1a',
    build: k => {
      ground(k, '#efe9da')
      const greys: Col[] = ['#3a3a3a', '#6a6a66', '#9a9a92', '#bcb8ac']
      for (let layer = 0; layer < 4; layer++) {
        for (let i = 0; i < 7; i++) {
          const h = 5 + k.rand() * 9 - layer
          k.cone(3 + k.rand() * 3, h, greys[layer], -30 + i * 10 + k.rand() * 4, h / 2 - 0.5, -12 - layer * 8, {seg: 5, outline: layer === 0, cast: false, ry: k.rand()})
        }
      }
      k.cyl(3.2, 3.2, 0.1, new THREE.MeshBasicMaterial({color: '#c8281e', fog: false}), 9, 13, -46, {rx: PI / 2, seg: 40, outline: false, cast: false})
      // A red gate behind the dealer.
      for (const x of [-2.3, 2.3]) k.cyl(0.16, 0.18, 3.8, '#b5231e', x, 1.9, -4.6, {seg: 12})
      k.rbox(6, 0.26, 0.36, '#1a1a1a', 0, 3.95, -4.6)
      k.rbox(5.2, 0.2, 0.26, '#b5231e', 0, 3.3, -4.6)
      for (let i = 0; i < 26; i++) {
        const x = (i % 2 ? 1 : -1) * (3.4 + k.rand() * 5)
        const z = -1 - k.rand() * 8
        const h = 4 + k.rand() * 4
        k.cyl(0.05, 0.06, h, '#2a2a2a', x, h / 2, z, {seg: 6, rz: (k.rand() - 0.5) * 0.08})
        for (let n = 0; n < 3; n++) k.cone(0.06, 0.6, '#3a3a3a', x + 0.2, h * (0.5 + n * 0.16), z, {seg: 3, rz: -1.2})
      }
      for (let i = 0; i < 6; i++) rock(k, (k.rand() - 0.5) * 10, 0.2, -2.5 - k.rand() * 3, 0.3 + k.rand() * 0.4, '#4a4a48')
      // Cranes crossing the sky.
      const flock = new THREE.Group()
      k.root.add(flock)
      for (let i = 0; i < 5; i++) {
        k.cone(0.2, 1.1, '#1a1a1a', -6 + i * 1.3, 9 + Math.abs(i - 2) * -0.5, -30 + Math.abs(i - 2) * 1.2, {parent: flock, seg: 3, rz: -PI / 2, outline: false, cast: false})
      }
      k.tick(time => (flock.position.x = ((time * 0.8) % 50) - 25))
      k.particles(50, '#b5231e', 0.07, [0, 2.5, -3], [12, 5, 9], [0.25, -0.3, 0], {sway: 0.4})
    },
  },
  {
    ...base,
    name: 'Sunset Sleeper Car',
    mood: 'A train crossing the plains at dusk. Bars of orange light sweep the table.',
    sky: ['#3a3a7a', '#ff8a4a', '#ffc98a'],
    fog: ['#3a2418', 0.022],
    hemi: ['#ffb680', '#2c1c16', 0.85],
    key: {color: '#ff8a3c', power: 4, pos: [-9, 2.3, -1.2]},
    bloom: [0.6, 0.7, 0.85],
    floor: 0.16,
    table: {shape: 'rect', felt: '#2a4a5a', rim: '#7a4a2a', leg: '#4a2e1c', line: '#f2c97a'},
    dealer: {head: 'human', hat: 'cap', skin: '#d8a27a', cloth: '#22324a', accent: '#b5371e', hair: '#3a2418', eye: '#1a1410'},
    cardBack: '#22324a',
    build: k => {
      const W = 2.5
      k.box(W * 2, 0.1, 30, '#5a3a2a', 0, -0.05, -8, {outline: false})
      k.box(1.2, 0.012, 30, '#7a2a2a', 0, 0.008, -8, {outline: false, cast: false})
      k.box(W * 2, 0.1, 30, '#d8c8a8', 0, 3.05, -8, {outline: false})
      for (const side of [-1, 1]) {
        k.box(0.12, 1, 30, '#7a4a2a', side * W, 0.5, -8)
        k.box(0.12, 0.55, 30, '#7a4a2a', side * W, 2.75, -8)
        for (let i = 0; i < 12; i++) {
          const z = 3.4 - i * 2.4
          k.box(0.14, 1.5, 0.5, '#7a4a2a', side * W, 1.75, z)
          k.rbox(0.16, 0.08, 1.9, '#b08a3a', side * (W - 0.02), 1.02, z - 1.2)
          k.rbox(0.05, 0.4, 0.5, '#8a2a2a', side * (W - 0.09), 2.25, z - 0.5)
          k.rbox(0.05, 0.4, 0.5, '#8a2a2a', side * (W - 0.09), 2.25, z - 1.9)
          if (i > 0 && i % 2 === 0) {
            k.rbox(0.9, 0.45, 0.7, '#8a2a2a', side * 1.9, 0.3, z)
            k.rbox(0.9, 1.1, 0.16, '#8a2a2a', side * 1.9, 0.85, z + 0.3)
          }
        }
        k.rbox(0.5, 0.04, 28, '#b08a3a', side * (W - 0.3), 2.42, -8)
      }
      for (let i = 0; i < 7; i++) {
        k.cyl(0.14, 0.14, 0.05, k.glow('#ffe2b0', 2), 0, 2.97, 1 - i * 3.2, {seg: 14, outline: false, cast: false})
        if (i < 3) k.point('#ffd8a0', 2.5, 0, 2.6, 1 - i * 3.2, 5)
      }
      k.box(W * 2, 3, 0.12, '#7a4a2a', 0, 1.5, -23)
      k.rbox(0.9, 2.1, 0.06, '#5a3a2a', 0, 1.05, -22.9)
      k.box(0.5, 0.6, 0.02, k.glow('#ffb06a', 1.6), 0, 1.6, -22.85, {outline: false, cast: false})
      // The land outside rushes past: poles close by, trees farther off.
      ground(k, '#a8743a', -1.2)
      const moving: {mesh: THREE.Object3D; speed: number; span: number}[] = []
      for (let i = 0; i < 6; i++) {
        const pole = k.rbox(0.22, 9, 0.22, '#3a2418', -5.5, 3, -36 + i * 12)
        k.rbox(1.6, 0.14, 0.14, '#3a2418', 0, 3.6, 0, {parent: pole})
        moving.push({mesh: pole, speed: 16, span: 72})
      }
      for (let i = 0; i < 14; i++) {
        const side = i % 2 ? 1 : -1
        const clump = new THREE.Group()
        clump.position.set(side * (14 + k.rand() * 14), -1.2, -40 + i * 5.5)
        k.root.add(clump)
        k.cyl(0.2, 0.3, 2.4, '#3a2418', 0, 1.2, 0, {parent: clump, seg: 6, cast: false})
        k.ball(1.4 + k.rand(), i % 3 ? '#7a5a2a' : '#5a6a2a', 0, 3.2, 0, {parent: clump, cast: false})
        moving.push({mesh: clump, speed: 7, span: 77})
      }
      k.tick((_, delta) => {
        for (const item of moving) {
          item.mesh.position.z += item.speed * delta
          if (item.mesh.position.z > 30) item.mesh.position.z -= item.span
        }
      })
      orb(k, '#ffd08a', 4.5, 3, -52, 9, -8)
      k.particles(80, '#ffd8a8', 0.03, [-0.6, 1.6, -1.5], [3.4, 2.4, 6], [0.02, -0.01, 0.05], {sway: 0.05, add: true, opacity: 0.7})
    },
  },
  {
    ...base,
    name: 'Stained Glass Nave',
    mood: 'A dark hall cut by shafts of coloured light. Solemn and ceremonial.',
    sky: ['#0a0812', '#140f20', '#1c1628'],
    fog: ['#130f1e', 0.03],
    hemi: ['#514a7c', '#1c1624', 0.8],
    key: {color: '#fff2d8', power: 2.4, pos: [0, 9, -8]},
    bloom: [0.9, 0.8, 0.75],
    floor: 0.14,
    outline: ['#06040c', 0.012],
    table: {shape: 'half', felt: '#3a1f4a', rim: '#c9a24a', leg: '#5a5466', line: '#f2d98a'},
    dealer: {head: 'human', hat: 'hood', skin: '#d8b8a0', cloth: '#f2ecdc', accent: '#c9a24a', hair: '#888', eye: '#3a2a4a'},
    cardBack: '#5a2a7a',
    build: k => {
      ground(k, '#4a4654')
      for (let i = 0; i < 7; i++) for (let j = 0; j < 9; j++) {
        if ((i + j) % 2) k.box(1.3, 0.01, 1.3, '#5c5868', -3.9 + i * 1.3, 0.006, -9 + j * 1.3, {outline: false, cast: false})
      }
      for (let i = 0; i < 6; i++) {
        const z = 2 - i * 3
        for (const side of [-1, 1]) {
          k.cyl(0.36, 0.42, 9, '#6a6478', side * 3.6, 4.5, z, {seg: 10})
          k.rbox(1, 0.3, 1, '#7a7488', side * 3.6, 0.15, z)
          k.rbox(0.95, 0.3, 0.95, '#7a7488', side * 3.6, 8.9, z)
        }
        k.add(new THREE.TorusGeometry(3.6, 0.2, 8, 24, PI), '#6a6478', 0, 9, z)
      }
      k.box(16, 12, 0.4, '#3a3646', 0, 6, -15.4, {outline: false})
      const glass: Col[] = ['#ff4a4a', '#ffb83a', '#4ad87a', '#3a8aff', '#b85aff']
      glass.forEach((c, i) => {
        const x = -4.4 + i * 2.2
        const tall = 5.5 - Math.abs(i - 2) * 0.7
        k.box(1.3, tall, 0.05, k.glow(c, 2.2), x, 2.4 + tall / 2, -15.1, {outline: false, cast: false})
        k.add(new THREE.CircleGeometry(0.65, 16, 0, PI), k.glow(c, 2.2), x, 2.4 + tall, -15.1, {outline: false, cast: false})
        k.rbox(0.06, tall, 0.08, '#1a1624', x, 2.4 + tall / 2, -15)
        for (let n = 1; n < 4; n++) k.rbox(1.3, 0.06, 0.08, '#1a1624', x, 2.4 + (tall * n) / 4, -15)
        k.shaft(x * 0.75, 6.6, -9.5, 1.1, 7.4, c, 0.1, {rx: 0.72})
        k.point(c, 9, x * 0.6, 1.4, -5.5, 8)
      })
      k.add(new THREE.CircleGeometry(1.5, 28), k.glow('#ffe6b0', 2), 0, 10.2, -15.1, {outline: false, cast: false})
      for (let i = 0; i < 8; i++) k.rbox(0.07, 3, 0.09, '#1a1624', 0, 10.2, -15, {rz: (i / 8) * PI})
      for (const side of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          const z = -2.6 - i * 2.4
          k.cyl(0.03, 0.12, 1.3, '#c9a24a', side * 2.4, 0.65, z, {seg: 8})
          k.cyl(0.03, 0.03, 0.2, '#f2ecdc', side * 2.4, 1.4, z, {seg: 8})
          k.cone(0.03, 0.09, k.glow('#ffc86a', 4), side * 2.4, 1.56, z, {seg: 6, outline: false, cast: false})
          if (i === 0) k.point('#ffc86a', 3, side * 2.4, 1.6, z, 5)
        }
        for (let i = 0; i < 4; i++) k.rbox(2, 0.9, 0.5, '#4a3626', side * 2, 0.45, -4.5 - i * 1.6)
      }
      k.particles(260, '#fff2d8', 0.03, [0, 3.5, -7], [8, 7, 10], [0.01, -0.02, 0.01], {sway: 0.05, add: true, opacity: 0.7})
    },
  },
  {
    ...base,
    name: 'Blueprint Room',
    mood: 'The game as a technical drawing. White lines on blue, nothing but structure.',
    sky: ['#0a3a8c', '#0e48ac', '#0a3a8c'],
    fog: ['#0c42a0', 0.028],
    hemi: ['#ffffff', '#0b3d91', 1.9],
    key: {color: '#ffffff', power: 1.6, pos: [3, 7, 5]},
    bloom: [0.5, 0.5, 0.8],
    steps: 2,
    floor: 0.62,
    outline: ['#eaf2ff', 0.012],
    table: {shape: 'half', felt: '#0e48ac', rim: '#1456c8', leg: '#0c42a0', line: '#eaf2ff'},
    dealer: {head: 'robot', hat: 'none', skin: '#1456c8', cloth: '#0e48ac', accent: '#1a62e0', hair: '#eaf2ff', eye: '#ffffff'},
    cardBack: '#0e48ac',
    build: k => {
      ground(k, '#0c42a0')
      const line = k.glow('#eaf2ff', 1.3)
      const faint = k.glow('#7fa8ee', 1)
      for (let i = -20; i <= 20; i++) {
        const major = i % 5 === 0
        k.box(major ? 0.03 : 0.012, 0.004, 44, major ? line : faint, i, 0.004, -8, {outline: false, cast: false})
        k.box(40, 0.004, major ? 0.03 : 0.012, major ? line : faint, 0, 0.004, -8 + i, {outline: false, cast: false})
      }
      // Machine parts drawn as outlines: gears, a column, a truss.
      const blue = '#0e48ac'
      const big = k.add(new THREE.TorusGeometry(2.2, 0.16, 6, 18), blue, -5, 3, -8)
      const mid = k.add(new THREE.TorusGeometry(1.3, 0.14, 6, 12), blue, -2.2, 4.8, -8)
      const little = k.add(new THREE.TorusGeometry(0.8, 0.12, 6, 9), blue, -6.6, 5.6, -8)
      for (const [gear, n, r] of [[big, 18, 2.2], [mid, 12, 1.3], [little, 9, 0.8]] as const) {
        for (let i = 0; i < n; i++) {
          const a = (i / n) * PI * 2
          k.box(0.26, 0.34, 0.3, blue, Math.cos(a) * (r + 0.26), Math.sin(a) * (r + 0.26), 0, {parent: gear, rz: a + PI / 2})
        }
        k.cyl(0.2, 0.2, 0.4, blue, 0, 0, 0, {parent: gear, rx: PI / 2, seg: 10})
      }
      k.tick((_, delta) => {
        big.rotation.z += delta * 0.2
        mid.rotation.z -= delta * 0.34
        little.rotation.z -= delta * 0.55
      })
      for (let i = 0; i < 6; i++) {
        k.rbox(0.16, 6, 0.16, blue, 3 + i * 1.3, 3, -7)
        if (i < 5) {
          k.limb([3 + i * 1.3, 0.3, -7], [4.3 + i * 1.3, 5.7, -7], 0.05, blue)
          k.limb([3 + i * 1.3, 5.7, -7], [4.3 + i * 1.3, 0.3, -7], 0.05, blue)
        }
      }
      k.rbox(8, 0.16, 0.16, blue, 6.2, 6, -7)
      k.cone(0.8, 2.4, blue, 5.5, 1.2, -3.6, {seg: 4})
      k.ball(0.7, blue, -4.2, 0.7, -3.2)
      k.box(1, 1, 1, blue, -5.6, 0.5, -1.6, {ry: 0.5})
      // Dimension lines with end ticks, and a title block.
      for (const [x1, x2, y, z] of [[-1.4, 1.4, 2.3, -2], [-3, 3, 0.2, 1.2]] as const) {
        k.box(x2 - x1, 0.012, 0.012, line, (x1 + x2) / 2, y, z, {outline: false, cast: false})
        for (const x of [x1, x2]) k.box(0.012, 0.22, 0.012, line, x, y, z, {outline: false, cast: false})
      }
      k.box(0.012, 1.5, 0.012, line, 1.9, 1.55, -1.5, {outline: false, cast: false})
      k.box(2.6, 1.2, 0.02, blue, 5.2, 0.9, -1.4, {ry: -0.6})
      for (let i = 0; i < 4; i++) k.box(2 - i * 0.3, 0.05, 0.01, line, 5.2, 1.3 - i * 0.22, -1.38, {ry: -0.6, outline: false, cast: false})
      k.particles(120, '#eaf2ff', 0.04, [0, 3, -5], [20, 6, 14], [0, 0, 0], {add: true, opacity: 0.5})
    },
  },
  {
    ...base,
    name: 'Autumn Courtyard',
    mood: 'Dusk in a walled garden as the maples drop their leaves. Wistful and still.',
    sky: ['#2b2a4c', '#c9643c', '#f3b46c'],
    fog: ['#b66c4a', 0.02],
    hemi: ['#ffc592', '#4c3024', 1.1],
    key: {color: '#ff9c5c', power: 2.8, pos: [7, 3.2, -5]},
    bloom: [0.6, 0.7, 0.85],
    floor: 0.24,
    table: {shape: 'round', felt: '#5a2a26', rim: '#2a1c16', leg: '#3a2a22', line: '#f2c97a'},
    dealer: {head: 'mask', hat: 'straw', skin: '#f4efe6', cloth: '#3a2a4a', accent: '#d9652e', hair: '#111', eye: '#ffb03a'},
    cardBack: '#b5371e',
    build: k => {
      ground(k, '#8a7a6a')
      for (let i = 0; i < 40; i++) k.cyl(0.4 + k.rand() * 0.3, 0.4, 0.03, i % 2 ? '#9a8a78' : '#7a6c5e', (k.rand() - 0.5) * 12, 0.015, -1 - k.rand() * 8, {seg: 7, outline: false, cast: false})
      k.box(22, 2.4, 0.4, '#e8dcc8', 0, 1.2, -9)
      for (let i = 0; i < 22; i++) k.cyl(0.26, 0.26, 1, '#3a3640', -10.5 + i, 2.6, -9, {rz: PI / 2, seg: 8})
      k.rbox(22, 0.16, 0.9, '#2a2630', 0, 2.42, -9)
      const leaves: Col[] = ['#d9452e', '#f08a2e', '#b5281e', '#f2b83a']
      for (const [x, z, h] of [[-4.6, -5.4, 5], [4, -6.4, 5.8], [-1.4, -8, 4.4], [7.4, -4, 4.6], [-8, -3.4, 5.2]] as const) tree(k, x, z, h, '#3a2620', leaves)
      for (const [x, z] of [[-2.8, -3.4], [2.8, -3.4], [-5.6, -1.2]] as const) {
        k.cyl(0.14, 0.2, 0.9, '#8a867e', x, 0.45, z, {seg: 6})
        k.rbox(0.42, 0.1, 0.42, '#8a867e', x, 0.94, z)
        k.rbox(0.28, 0.3, 0.28, k.glow('#ffb04a', 2.4), x, 1.14, z, {outline: false, cast: false})
        k.cone(0.4, 0.3, '#6a665e', x, 1.44, z, {seg: 4, ry: PI / 4})
        k.point('#ffb04a', 6, x, 1.15, z, 6)
      }
      // A koi pond and a little bridge.
      k.cyl(2.2, 2.2, 0.04, k.mat('#2a4a4a', {emissive: '#1a3a4a', power: 0.5}), 5, 0.02, -2.6, {seg: 28, outline: false, cast: false})
      for (let i = 0; i < 10; i++) rock(k, 5 + Math.cos(i) * 2.3, 0.12, -2.6 + Math.sin(i) * 2.3, 0.22 + k.rand() * 0.2, '#6a665e')
      const koi = new THREE.Group()
      koi.position.set(5, 0.05, -2.6)
      k.root.add(koi)
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * PI * 2
        k.cone(0.07, 0.34, k.glow(i % 2 ? '#ff7a2a' : '#fff2e0', 1.4), Math.cos(a) * (0.8 + i * 0.2), 0, Math.sin(a) * (0.8 + i * 0.2), {parent: koi, seg: 5, rx: PI / 2, ry: -a, outline: false, cast: false})
      }
      k.tick((_, delta) => (koi.rotation.y += delta * 0.25))
      k.rbox(2.2, 0.4, 0.5, '#4a3226', -5.4, 0.3, -3.6)
      orb(k, '#ffcf9a', 3.4, 2.6, 34, 6, -50)
      k.particles(160, '#f08a2e', 0.09, [0, 3, -4], [18, 6, 12], [0.3, -0.5, 0.1], {sway: 0.6})
      k.particles(80, '#d9452e', 0.08, [0, 3, -4], [18, 6, 12], [0.2, -0.4, 0.1], {sway: 0.7})
    },
  },
  {
    ...base,
    name: 'Storm Lighthouse',
    mood: 'The lamp room in a gale. Black sea, a sweeping beam, lightning.',
    sky: ['#04060a', '#101926', '#1c2b3a'],
    fog: ['#101a24', 0.04],
    hemi: ['#506680', '#0a1016', 0.75],
    key: {color: '#a8c0e0', power: 1.2, pos: [-5, 6, -4]},
    bloom: [1.0, 0.8, 0.75],
    floor: 0.12,
    outline: ['#020406', 0.013],
    table: {shape: 'round', felt: '#1f3a4a', rim: '#b08a3a', leg: '#3a4048', line: '#f2e2a0'},
    dealer: {head: 'lantern', hat: 'cap', skin: '#3a3a3a', cloth: '#d9b93a', accent: '#1f2a3a', hair: '#111', eye: '#fff0b0'},
    cardBack: '#1f3a4a',
    build: k => {
      k.cyl(5, 5, 0.2, '#3a4048', 0, -0.1, -1, {seg: 16, outline: false})
      k.add(new THREE.RingGeometry(4.3, 4.4, 48), k.mat('#b08a3a'), 0, 0.006, -1, {rx: -PI / 2, outline: false, cast: false})
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * PI * 2
        const x = Math.cos(a) * 4.8
        const z = -1 + Math.sin(a) * 4.8
        k.rbox(0.12, 4.2, 0.12, '#2a3038', x, 2.1, z)
        k.rbox(0.07, 1, 0.07, '#b08a3a', Math.cos(a + 0.196) * 4.8, 0.5, -1 + Math.sin(a + 0.196) * 4.8)
      }
      k.add(new THREE.TorusGeometry(4.8, 0.07, 6, 48), '#b08a3a', 0, 1, -1, {rx: PI / 2})
      k.add(new THREE.TorusGeometry(4.8, 0.12, 6, 48), '#2a3038', 0, 4.2, -1, {rx: PI / 2})
      k.cone(5.4, 2.2, '#2a3038', 0, 5.3, -1, {seg: 16, outline: false, cast: false})
      // The lamp, with a beam that sweeps round.
      k.cyl(0.5, 0.7, 1.1, '#2a3038', 0, 0.55, -3.6, {seg: 12})
      k.cyl(0.42, 0.42, 1, k.glow('#fff0b0', 3.2), 0, 1.8, -3.6, {seg: 12, outline: false, cast: false})
      k.cyl(0.5, 0.5, 0.12, '#b08a3a', 0, 1.26, -3.6, {seg: 12})
      k.cyl(0.5, 0.3, 0.3, '#b08a3a', 0, 2.44, -3.6, {seg: 12})
      const lamp = k.point('#fff0b0', 10, 0, 1.8, -3.6, 12)
      const sweep = new THREE.Group()
      sweep.position.set(0, 1.8, -3.6)
      k.root.add(sweep)
      for (const side of [-1, 1]) k.shaft(side * 15, 15, 0, 3.6, 30, '#fff0b0', 0.1, {parent: sweep, rz: side * (PI / 2)})
      k.tick((time, delta) => {
        sweep.rotation.y += delta * 0.7
        lamp.intensity = 10 + Math.sin(time * 0.7 * 2) * 3
      })
      const sea = ground(k, k.mat('#0c1820', {emissive: '#0a1420', power: 0.4}), -14)
      k.tick(time => (sea.position.y = -14 + Math.sin(time * 0.9) * 0.5))
      for (let i = 0; i < 14; i++) rock(k, (k.rand() - 0.5) * 60, -13, -20 - k.rand() * 30, 2 + k.rand() * 4, '#141c22')
      // Lightning: a hard white flash from outside every few seconds.
      const flash = new THREE.DirectionalLight('#dfe8ff', 0)
      flash.position.set(8, 9, -14)
      k.root.add(flash)
      const bolt = k.add(new THREE.PlaneGeometry(0.5, 30), k.glow('#f0f4ff', 6, {fog: false}), 16, 8, -55, {rz: 0.12, outline: false, cast: false})
      let strike = 3
      k.tick(time => {
        if (time > strike + 0.25) strike = time + 3 + k.rand() * 6
        const lit = time >= strike ? (Math.sin(time * 60) > 0 ? 1 : 0.4) : 0
        flash.intensity = lit * 7
        bolt.visible = lit > 0
      })
      k.particles(1500, '#b8c8d8', 0.04, [0, 3, -9], [34, 12, 16], [-5, -13, 0], {opacity: 0.5})
      k.particles(200, '#d8e2ea', 0.3, [0, -1, -12], [40, 4, 10], [-2, 0.3, 0], {sway: 0.5, opacity: 0.08})
    },
  },
]
