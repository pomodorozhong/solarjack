import type {SceneDef} from '../kit.ts'
import {PI, base, ground, lantern, orb, stars} from './props.ts'

export const tidalLagoon: SceneDef = {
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
}
