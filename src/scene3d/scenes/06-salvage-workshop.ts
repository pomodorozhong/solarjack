import * as THREE from 'three'
import type {Col, SceneDef} from '../kit.ts'
import {PI, base, ground, lantern, shelf} from './props.ts'

export const salvageWorkshop: SceneDef = {
  ...base,
  name: 'Salvage Workshop',
  mood: 'One bulb over a bench in a room full of mended things. Cosy and cluttered.',
  sky: ['#120e0a', '#1a140e', '#221810'],
  fog: ['#1a130d', 0.04],
  hemi: ['#6a5238', '#241a10', 0.75],
  key: {color: '#ffd08a', power: 34, pos: [0, 2.7, -0.2], spot: true},
  bloom: [0.6, 0.6, 0.85],
  floor: 0.16,
  table: {shape: 'rect', felt: '#5c6a4a', rim: '#7a5230', leg: '#4a3220', line: '#e8c46a'},
  dealer: {head: 'robot', hat: 'none', skin: '#b87a4a', cloth: '#7a5230', accent: '#c8743c', hair: '#3a2a20', eye: '#ffb03a'},
  cardBack: '#c8743c',
  build: k => {
    ground(k, '#4a3626')
    for (let i = 0; i < 12; i++) k.box(0.9, 0.012, 14, i % 2 ? '#523c2a' : '#46321f', -5 + i * 0.92, 0.006, -3, {outline: false, cast: false})
    k.box(14, 5, 0.3, '#6a5440', 0, 2.5, -4.3, {outline: false})
    for (const side of [-1, 1]) k.box(0.3, 5, 12, '#5e4a38', side * 5.2, 2.5, 0, {outline: false})
    const junk: Col[] = ['#c8743c', '#4a8a8a', '#d9b44a', '#8a3a2e', '#5a6a7a', '#d8d0b8', '#3f7a4a']
    for (let row = 0; row < 4; row++) {
      shelf(k, -2.6, 0.9 + row * 0.75, -4, 3.2, 0, '#3a2a1c', junk)
      shelf(k, 2.6, 0.9 + row * 0.75, -4, 3.2, 0, '#3a2a1c', junk)
      shelf(k, -4.9, 1 + row * 0.75, -1.6, 3.6, PI / 2, '#3a2a1c', junk)
    }
    k.box(1.4, 1.6, 0.04, '#8a7458', 0, 2.2, -4.12)
    for (let i = 0; i < 7; i++) k.rbox(0.05, 0.3 + k.rand() * 0.4, 0.04, i % 2 ? '#8a8a8a' : '#c8743c', -0.55 + i * 0.18, 2.3, -4.08, {rz: (k.rand() - 0.5) * 0.3})
    const gear = k.add(new THREE.TorusGeometry(0.42, 0.07, 6, 12), '#8a8a8a', 4.9, 2.6, -2.2, {ry: PI / 2})
    const small = k.add(new THREE.TorusGeometry(0.24, 0.05, 6, 9), '#c8743c', 4.9, 2.05, -1.72, {ry: PI / 2})
    k.tick((_, delta) => {
      gear.rotation.x += delta * 0.4
      small.rotation.x -= delta * 0.7
    })
    k.cyl(0.006, 0.006, 1.6, '#1a1a1a', 0, 3.55, -0.2, {seg: 4, outline: false})
    k.cone(0.24, 0.16, '#3f6a5a', 0, 2.78, -0.2, {seg: 16})
    k.ball(0.06, k.glow('#ffd9a0', 4), 0, 2.68, -0.2, {outline: false, cast: false})
    for (let i = 0; i < 4; i++) k.rbox(0.5 + k.rand() * 0.3, 0.4 + k.rand() * 0.3, 0.5, i % 2 ? '#6a5a3a' : '#7a4a30', 3.2 + (i % 2) * 0.7, 0.25 + Math.floor(i / 2) * 0.5, -3.2)
    k.cyl(0.3, 0.3, 0.8, '#4a6a7a', -3.6, 0.4, -3.2, {seg: 14})
    lantern(k, -4.6, 2.6, 1.2, '#ff9a4a', 3)
    k.particles(120, '#ffe6b8', 0.025, [0, 1.8, -0.4], [3, 2.6, 3], [0.01, -0.02, 0], {sway: 0.05, add: true, opacity: 0.7})
  },
}
