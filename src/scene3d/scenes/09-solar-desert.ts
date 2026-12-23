import type {SceneDef} from '../kit.ts'
import {base, ground, orb, rock} from './props.ts'

export const solarDesert: SceneDef = {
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
}
