import * as THREE from 'three'
import type {SceneDef} from '../kit.ts'
import {PI, base, ground, orb, stars, tree} from './props.ts'

export const orbitalGarden: SceneDef = {
  ...base,
  name: 'Orbital Garden',
  mood: 'A ring station above a blue planet. Sterile, weightless, vast outside.',
  sky: ['#000004', '#02030e', '#050918'],
  fog: ['#03050e', 0.008],
  hemi: ['#a3bbff', '#20302a', 0.8],
  key: {color: '#ffffff', power: 4.2, pos: [-2, 3, -9]},
  bloom: [0.7, 0.6, 0.85],
  floor: 0.12,
  outline: ['#0a0e18', 0.01],
  table: {shape: 'round', felt: '#e8ecf2', rim: '#ff7a3a', leg: '#aab2c0', line: '#3a5a8a'},
  dealer: {head: 'robot', hat: 'none', skin: '#d8dce6', cloth: '#f2f4f8', accent: '#ff7a3a', hair: '#888', eye: '#5ad8ff'},
  cardBack: '#3a5a8a',
  build: k => {
    ground(k, '#d8dce6', 0, 16)
    for (let i = 0; i < 9; i++) k.box(0.02, 0.006, 16, '#8a94a6', -4 + i, 0.004, -2, {outline: false, cast: false})
    k.add(new THREE.TorusGeometry(3.2, 0.26, 10, 48), '#e8ecf2', 0, 2.2, -5.2)
    k.add(new THREE.TorusGeometry(3.2, 0.1, 8, 48), '#ff7a3a', 0, 2.2, -4.95)
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * PI * 2
      k.rbox(0.2, 0.5, 0.3, '#aab2c0', Math.cos(a) * 3.2, 2.2 + Math.sin(a) * 3.2, -5.05, {rz: a})
    }
    for (const side of [-1, 1]) {
      k.box(0.3, 6, 12, '#e8ecf2', side * 5, 3, -1, {outline: false, cast: false})
      k.box(4, 6, 0.3, '#e8ecf2', side * 5.4, 3, -5.2, {outline: false, cast: false})
      for (let i = 0; i < 5; i++) {
        k.rbox(0.05, 0.12, 1.6, k.glow('#bfe6ff', 2.4), side * 4.82, 4.4, 2.4 - i * 1.9, {outline: false, cast: false})
        k.rbox(0.1, 1.6, 1.2, '#c8d0dc', side * 4.8, 1.4, 2.4 - i * 1.9)
      }
      k.rbox(0.9, 0.6, 5, '#aab2c0', side * 3.9, 0.3, -2.2)
      for (let i = 0; i < 6; i++) tree(k, side * 3.9, -0.2 - i * 0.8, 1 + k.rand() * 0.8, '#6a5a4a', ['#3fa86a', '#62c87a'])
    }
    k.box(10.4, 0.3, 12, '#e8ecf2', 0, 6, -1, {outline: false, cast: false})
    k.point('#bfe6ff', 8, 0, 4.6, -1, 10)
    // Outside the window: the planet, a moon and a slow outer ring.
    const planet = k.ball(26, k.mat('#2a6ad8', {emissive: '#0a2a6a', power: 0.5}), 10, -18, -62, {outline: false, cast: false})
    ;(planet.material as THREE.MeshToonMaterial).fog = false
    k.ball(26.4, k.glow('#5a9aff', 0.9, {fog: false, opacity: 0.18}), 10, -18, -62, {outline: false, cast: false})
    orb(k, '#e8e8f0', 1.6, 1.4, -14, 10, -58)
    const ring = k.add(new THREE.TorusGeometry(15, 0.5, 6, 60), '#c8d0dc', 0, 2.2, -24, {outline: false, cast: false})
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * PI * 2
      k.box(1.4, 0.3, 1.2, k.glow('#ffd27a', 1.6, {fog: false}), Math.cos(a) * 15, Math.sin(a) * 15, 0.5, {parent: ring, rz: a + PI / 2, outline: false, cast: false})
    }
    k.tick((_, delta) => (ring.rotation.z += delta * 0.05))
    stars(k, 900)
    k.particles(40, '#ffffff', 0.03, [0, 2, -1], [8, 3.5, 8], [0.01, 0.01, 0], {sway: 0.03, opacity: 0.6})
  },
}
