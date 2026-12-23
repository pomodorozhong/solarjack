import * as THREE from 'three'
import type {SceneDef} from '../kit.ts'
import {PI, base, ground, tree} from './props.ts'

export const glasshouseAtNoon: SceneDef = {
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
}
