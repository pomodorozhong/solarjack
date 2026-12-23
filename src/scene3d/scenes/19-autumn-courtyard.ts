import * as THREE from 'three'
import type {Col, SceneDef} from '../kit.ts'
import {PI, base, ground, orb, rock, tree} from './props.ts'

export const autumnCourtyard: SceneDef = {
  ...base,
  name: 'Autumn Courtyard',
  mood: 'Dusk in a walled garden as the maples drop their leaves. Wistful and still.',
  sky: ['#2b2a4c', '#c9643c', '#f3b46c'],
  fog: ['#b66c4a', 0.02],
  hemi: ['#ffc592', '#4c3024', 1.1],
  key: {color: '#ff9c5c', power: 2.8, pos: [7, 3.2, -5]},
  bloom: [0.6, 0.7, 0.85],
  floor: 0.24,
  table: {shape: 'round', felt: '#5a2a26', rim: '#2a1c16', leg: '#3a2a22', line: '#f2c97a'},
  dealer: {head: 'mask', hat: 'straw', skin: '#f4efe6', cloth: '#3a2a4a', accent: '#d9652e', hair: '#111', eye: '#ffb03a'},
  cardBack: '#b5371e',
  build: k => {
    ground(k, '#8a7a6a')
    for (let i = 0; i < 40; i++) k.cyl(0.4 + k.rand() * 0.3, 0.4, 0.03, i % 2 ? '#9a8a78' : '#7a6c5e', (k.rand() - 0.5) * 12, 0.015, -1 - k.rand() * 8, {seg: 7, outline: false, cast: false})
    k.box(22, 2.4, 0.4, '#e8dcc8', 0, 1.2, -9)
    for (let i = 0; i < 22; i++) k.cyl(0.26, 0.26, 1, '#3a3640', -10.5 + i, 2.6, -9, {rz: PI / 2, seg: 8})
    k.rbox(22, 0.16, 0.9, '#2a2630', 0, 2.42, -9)
    const leaves: Col[] = ['#d9452e', '#f08a2e', '#b5281e', '#f2b83a']
    for (const [x, z, h] of [[-4.6, -5.4, 5], [4, -6.4, 5.8], [-1.4, -8, 4.4], [7.4, -4, 4.6], [-8, -3.4, 5.2]] as const) tree(k, x, z, h, '#3a2620', leaves)
    for (const [x, z] of [[-2.8, -3.4], [2.8, -3.4], [-5.6, -1.2]] as const) {
      k.cyl(0.14, 0.2, 0.9, '#8a867e', x, 0.45, z, {seg: 6})
      k.rbox(0.42, 0.1, 0.42, '#8a867e', x, 0.94, z)
      k.rbox(0.28, 0.3, 0.28, k.glow('#ffb04a', 2.4), x, 1.14, z, {outline: false, cast: false})
      k.cone(0.4, 0.3, '#6a665e', x, 1.44, z, {seg: 4, ry: PI / 4})
      k.point('#ffb04a', 6, x, 1.15, z, 6)
    }
    // A koi pond and a little bridge.
    k.cyl(2.2, 2.2, 0.04, k.mat('#2a4a4a', {emissive: '#1a3a4a', power: 0.5}), 5, 0.02, -2.6, {seg: 28, outline: false, cast: false})
    for (let i = 0; i < 10; i++) rock(k, 5 + Math.cos(i) * 2.3, 0.12, -2.6 + Math.sin(i) * 2.3, 0.22 + k.rand() * 0.2, '#6a665e')
    const koi = new THREE.Group()
    koi.position.set(5, 0.05, -2.6)
    k.root.add(koi)
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * PI * 2
      k.cone(0.07, 0.34, k.glow(i % 2 ? '#ff7a2a' : '#fff2e0', 1.4), Math.cos(a) * (0.8 + i * 0.2), 0, Math.sin(a) * (0.8 + i * 0.2), {parent: koi, seg: 5, rx: PI / 2, ry: -a, outline: false, cast: false})
    }
    k.tick((_, delta) => (koi.rotation.y += delta * 0.25))
    k.rbox(2.2, 0.4, 0.5, '#4a3226', -5.4, 0.3, -3.6)
    orb(k, '#ffcf9a', 3.4, 2.6, 34, 6, -50)
    k.particles(160, '#f08a2e', 0.09, [0, 3, -4], [18, 6, 12], [0.3, -0.5, 0.1], {sway: 0.6})
    k.particles(80, '#d9452e', 0.08, [0, 3, -4], [18, 6, 12], [0.2, -0.4, 0.1], {sway: 0.7})
  },
}
