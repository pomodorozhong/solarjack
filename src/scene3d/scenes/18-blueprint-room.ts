import * as THREE from 'three'
import type {SceneDef} from '../kit.ts'
import {PI, base, ground} from './props.ts'

export const blueprintRoom: SceneDef = {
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
}
