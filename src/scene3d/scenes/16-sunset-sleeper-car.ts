import * as THREE from 'three'
import type {SceneDef} from '../kit.ts'
import {base, ground, orb} from './props.ts'

export const sunsetSleeperCar: SceneDef = {
  ...base,
  name: 'Sunset Sleeper Car',
  mood: 'A train crossing the plains at dusk. Bars of orange light sweep the table.',
  sky: ['#3a3a7a', '#ff8a4a', '#ffc98a'],
  fog: ['#3a2418', 0.022],
  hemi: ['#ffb680', '#2c1c16', 0.85],
  key: {color: '#ff8a3c', power: 4, pos: [-9, 2.3, -1.2]},
  bloom: [0.6, 0.7, 0.85],
  floor: 0.16,
  table: {shape: 'rect', felt: '#2a4a5a', rim: '#7a4a2a', leg: '#4a2e1c', line: '#f2c97a'},
  dealer: {head: 'human', hat: 'cap', skin: '#d8a27a', cloth: '#22324a', accent: '#b5371e', hair: '#3a2418', eye: '#1a1410'},
  cardBack: '#22324a',
  build: k => {
    const W = 2.5
    k.box(W * 2, 0.1, 30, '#5a3a2a', 0, -0.05, -8, {outline: false})
    k.box(1.2, 0.012, 30, '#7a2a2a', 0, 0.008, -8, {outline: false, cast: false})
    k.box(W * 2, 0.1, 30, '#d8c8a8', 0, 3.05, -8, {outline: false})
    for (const side of [-1, 1]) {
      k.box(0.12, 1, 30, '#7a4a2a', side * W, 0.5, -8)
      k.box(0.12, 0.55, 30, '#7a4a2a', side * W, 2.75, -8)
      for (let i = 0; i < 12; i++) {
        const z = 3.4 - i * 2.4
        k.box(0.14, 1.5, 0.5, '#7a4a2a', side * W, 1.75, z)
        k.rbox(0.16, 0.08, 1.9, '#b08a3a', side * (W - 0.02), 1.02, z - 1.2)
        k.rbox(0.05, 0.4, 0.5, '#8a2a2a', side * (W - 0.09), 2.25, z - 0.5)
        k.rbox(0.05, 0.4, 0.5, '#8a2a2a', side * (W - 0.09), 2.25, z - 1.9)
        if (i > 0 && i % 2 === 0) {
          k.rbox(0.9, 0.45, 0.7, '#8a2a2a', side * 1.9, 0.3, z)
          k.rbox(0.9, 1.1, 0.16, '#8a2a2a', side * 1.9, 0.85, z + 0.3)
        }
      }
      k.rbox(0.5, 0.04, 28, '#b08a3a', side * (W - 0.3), 2.42, -8)
    }
    for (let i = 0; i < 7; i++) {
      k.cyl(0.14, 0.14, 0.05, k.glow('#ffe2b0', 2), 0, 2.97, 1 - i * 3.2, {seg: 14, outline: false, cast: false})
      if (i < 3) k.point('#ffd8a0', 2.5, 0, 2.6, 1 - i * 3.2, 5)
    }
    k.box(W * 2, 3, 0.12, '#7a4a2a', 0, 1.5, -23)
    k.rbox(0.9, 2.1, 0.06, '#5a3a2a', 0, 1.05, -22.9)
    k.box(0.5, 0.6, 0.02, k.glow('#ffb06a', 1.6), 0, 1.6, -22.85, {outline: false, cast: false})
    // The land outside rushes past: poles close by, trees farther off.
    ground(k, '#a8743a', -1.2)
    const moving: {mesh: THREE.Object3D; speed: number; span: number}[] = []
    for (let i = 0; i < 6; i++) {
      const pole = k.rbox(0.22, 9, 0.22, '#3a2418', -5.5, 3, -36 + i * 12)
      k.rbox(1.6, 0.14, 0.14, '#3a2418', 0, 3.6, 0, {parent: pole})
      moving.push({mesh: pole, speed: 16, span: 72})
    }
    for (let i = 0; i < 14; i++) {
      const side = i % 2 ? 1 : -1
      const clump = new THREE.Group()
      clump.position.set(side * (14 + k.rand() * 14), -1.2, -40 + i * 5.5)
      k.root.add(clump)
      k.cyl(0.2, 0.3, 2.4, '#3a2418', 0, 1.2, 0, {parent: clump, seg: 6, cast: false})
      k.ball(1.4 + k.rand(), i % 3 ? '#7a5a2a' : '#5a6a2a', 0, 3.2, 0, {parent: clump, cast: false})
      moving.push({mesh: clump, speed: 7, span: 77})
    }
    k.tick((_, delta) => {
      for (const item of moving) {
        item.mesh.position.z += item.speed * delta
        if (item.mesh.position.z > 30) item.mesh.position.z -= item.span
      }
    })
    orb(k, '#ffd08a', 4.5, 3, -52, 9, -8)
    k.particles(80, '#ffd8a8', 0.03, [-0.6, 1.6, -1.5], [3.4, 2.4, 6], [0.02, -0.01, 0.05], {sway: 0.05, add: true, opacity: 0.7})
  },
}
