import * as THREE from 'three'
import type {Col, SceneDef} from '../kit.ts'
import {PI, base, ground} from './props.ts'

export const stainedGlassNave: SceneDef = {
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
}
