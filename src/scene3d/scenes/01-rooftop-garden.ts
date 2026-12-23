import type {SceneDef} from '../kit.ts'
import {base, bulbs, ground, orb, plant, skyline} from './props.ts'

export const rooftopGarden: SceneDef = {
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
}
