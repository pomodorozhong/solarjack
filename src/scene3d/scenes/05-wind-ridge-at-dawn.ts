import type {SceneDef} from '../kit.ts'
import {base, ground, orb, tree, turbine} from './props.ts'

export const windRidgeAtDawn: SceneDef = {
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
}
