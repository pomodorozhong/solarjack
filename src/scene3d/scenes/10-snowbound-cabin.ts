import type {SceneDef} from '../kit.ts'
import {PI, base, ground, lantern, shelf} from './props.ts'

export const snowboundCabin: SceneDef = {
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
}
