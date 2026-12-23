import * as THREE from 'three'
import type {SceneDef} from '../kit.ts'
import {PI, base, ground, plant} from './props.ts'

export const monsoonTerrace: SceneDef = {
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
}
