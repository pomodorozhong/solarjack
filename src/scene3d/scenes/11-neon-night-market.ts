import type {Col, SceneDef} from '../kit.ts'
import {PI, base, ground, skyline} from './props.ts'

export const neonNightMarket: SceneDef = {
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
}
