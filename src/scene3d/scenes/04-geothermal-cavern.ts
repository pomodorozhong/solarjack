import * as THREE from 'three'
import type {SceneDef} from '../kit.ts'
import {PI, base, ground, rock} from './props.ts'

export const geothermalCavern: SceneDef = {
  ...base,
  name: 'Geothermal Cavern',
  mood: 'Deep underground, lit from below by magma. Hot, tense, dangerous.',
  sky: ['#070304', '#190907', '#3a0f08'],
  fog: ['#1c0906', 0.05],
  hemi: ['#3a1c16', '#ff5a1e', 0.9],
  key: {color: '#ff8a48', power: 28, pos: [0.3, 2.6, 0.9], spot: true},
  bloom: [0.9, 0.7, 0.75],
  floor: 0.12,
  outline: ['#050202', 0.014],
  table: {shape: 'round', felt: '#3a1a16', rim: '#1f1f24', leg: '#2a2a30', line: '#ff7a3a'},
  dealer: {head: 'lantern', hat: 'hood', skin: '#3a2a26', cloth: '#2a1f22', accent: '#b5371e', hair: '#111', eye: '#ff7a2a'},
  cardBack: '#b5371e',
  build: k => {
    ground(k, '#1d1614')
    const lava = k.glow('#ff5a14', 2.4)
    k.add(new THREE.CircleGeometry(3.4, 28), lava, 0.8, 0.02, -7, {rx: -PI / 2, outline: false, cast: false})
    k.add(new THREE.PlaneGeometry(0.7, 9), lava, -3.6, 0.02, -4, {rx: -PI / 2, rz: 0.5, outline: false, cast: false})
    const fire = k.point('#ff5a1e', 30, 0.8, 0.8, -6.5, 16)
    k.point('#ff7a2a', 8, -3.4, 0.5, -3.5, 8)
    k.tick(time => (fire.intensity = 30 + Math.sin(time * 2.3) * 5 + Math.sin(time * 7.1) * 2))
    for (let i = 0; i < 46; i++) {
      const a = (i / 46) * PI * 2
      const r = 5 + k.rand() * 5
      if (Math.cos(a) * r > -2 && Math.cos(a) * r < 2 && Math.sin(a) * r > 0) continue
      const h = 1 + k.rand() * 5
      k.cyl(0.45, 0.45, h, i % 3 ? '#2b2422' : '#3a2f2a', Math.sin(a) * r, h / 2, -2 + Math.cos(a) * r * -1, {seg: 6, ry: k.rand()})
    }
    for (let i = 0; i < 22; i++) k.cone(0.2 + k.rand() * 0.3, 1 + k.rand() * 2.4, '#2b2422', (k.rand() - 0.5) * 14, 6.4, -1 - k.rand() * 10, {rx: PI, seg: 6})
    k.add(new THREE.PlaneGeometry(40, 40), '#140e0c', 0, 6.6, -4, {rx: PI / 2, outline: false, cast: false})
    for (let i = 0; i < 9; i++) rock(k, (k.rand() - 0.5) * 9, 0.15, -3 - k.rand() * 3, 0.25 + k.rand() * 0.3, '#2b2422')
    k.particles(90, '#ffb07a', 0.05, [0.8, 1.6, -6.5], [7, 3.2, 6], [0, 0.5, 0], {sway: 0.3, add: true})
    k.particles(40, '#d9c9c0', 0.3, [-3, 2, -4], [4, 4, 4], [0, 0.25, 0], {sway: 0.2, opacity: 0.12})
  },
}
