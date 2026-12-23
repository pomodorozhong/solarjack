import * as THREE from 'three'
import type {Col, SceneDef} from '../kit.ts'
import {PI, base, ground, rock} from './props.ts'

export const inkWashStage: SceneDef = {
  ...base,
  name: 'Ink Wash Stage',
  mood: 'A brush painting you can sit inside. Paper white, ink black, one red sun.',
  sky: ['#f2ede0', '#ebe4d2', '#ddd4be'],
  fog: ['#e8e1cf', 0.036],
  hemi: ['#ffffff', '#bcb39c', 1.7],
  key: {color: '#ffffff', power: 2.4, pos: [-4, 6, 3]},
  bloom: [0.15, 0.4, 0.98],
  steps: 2,
  floor: 0.38,
  outline: ['#0c0c0c', 0.02],
  table: {shape: 'round', felt: '#f4efe2', rim: '#1a1a1a', leg: '#2a2a2a', line: '#b5231e'},
  dealer: {head: 'mask', hat: 'none', skin: '#f4efe2', cloth: '#1a1a1a', accent: '#b5231e', hair: '#111', eye: '#b5231e'},
  cardBack: '#1a1a1a',
  build: k => {
    ground(k, '#efe9da')
    const greys: Col[] = ['#3a3a3a', '#6a6a66', '#9a9a92', '#bcb8ac']
    for (let layer = 0; layer < 4; layer++) {
      for (let i = 0; i < 7; i++) {
        const h = 5 + k.rand() * 9 - layer
        k.cone(3 + k.rand() * 3, h, greys[layer], -30 + i * 10 + k.rand() * 4, h / 2 - 0.5, -12 - layer * 8, {seg: 5, outline: layer === 0, cast: false, ry: k.rand()})
      }
    }
    k.cyl(3.2, 3.2, 0.1, new THREE.MeshBasicMaterial({color: '#c8281e', fog: false}), 9, 13, -46, {rx: PI / 2, seg: 40, outline: false, cast: false})
    // A red gate behind the dealer.
    for (const x of [-2.3, 2.3]) k.cyl(0.16, 0.18, 3.8, '#b5231e', x, 1.9, -4.6, {seg: 12})
    k.rbox(6, 0.26, 0.36, '#1a1a1a', 0, 3.95, -4.6)
    k.rbox(5.2, 0.2, 0.26, '#b5231e', 0, 3.3, -4.6)
    for (let i = 0; i < 26; i++) {
      const x = (i % 2 ? 1 : -1) * (3.4 + k.rand() * 5)
      const z = -1 - k.rand() * 8
      const h = 4 + k.rand() * 4
      k.cyl(0.05, 0.06, h, '#2a2a2a', x, h / 2, z, {seg: 6, rz: (k.rand() - 0.5) * 0.08})
      for (let n = 0; n < 3; n++) k.cone(0.06, 0.6, '#3a3a3a', x + 0.2, h * (0.5 + n * 0.16), z, {seg: 3, rz: -1.2})
    }
    for (let i = 0; i < 6; i++) rock(k, (k.rand() - 0.5) * 10, 0.2, -2.5 - k.rand() * 3, 0.3 + k.rand() * 0.4, '#4a4a48')
    // Cranes crossing the sky.
    const flock = new THREE.Group()
    k.root.add(flock)
    for (let i = 0; i < 5; i++) {
      k.cone(0.2, 1.1, '#1a1a1a', -6 + i * 1.3, 9 + Math.abs(i - 2) * -0.5, -30 + Math.abs(i - 2) * 1.2, {parent: flock, seg: 3, rz: -PI / 2, outline: false, cast: false})
    }
    k.tick(time => (flock.position.x = ((time * 0.8) % 50) - 25))
    k.particles(50, '#b5231e', 0.07, [0, 2.5, -3], [12, 5, 9], [0.25, -0.3, 0], {sway: 0.4})
  },
}
