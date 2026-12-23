import * as THREE from 'three'
import type {Col, SceneDef} from '../kit.ts'
import {PI, base, ground, plant, rock} from './props.ts'

export const underseaDome: SceneDef = {
  ...base,
  name: 'Undersea Dome',
  mood: 'A glass dome on the sea floor. Blue light ripples down; everything drifts.',
  sky: ['#02223f', '#05528c', '#0a7aa8'],
  fog: ['#06528a', 0.04],
  hemi: ['#5ccaff', '#05324f', 1.2],
  key: {color: '#c2f4ff', power: 2.8, pos: [1, 10, -1]},
  bloom: [0.6, 0.8, 0.85],
  floor: 0.25,
  outline: ['#01162c', 0.011],
  table: {shape: 'half', felt: '#0f6a7a', rim: '#f2c94a', leg: '#c08a3a', line: '#bff3ff'},
  dealer: {head: 'diver', hat: 'none', skin: '#c9a27a', cloth: '#d9652e', accent: '#f2c94a', hair: '#111', eye: '#bff3ff'},
  cardBack: '#0f6a7a',
  build: k => {
    ground(k, '#c9b88a')
    for (let i = 0; i < 6; i++) k.add(new THREE.TorusGeometry(7, 0.1, 8, 40, PI), '#c08a3a', 0, 0, -2, {ry: (i / 6) * PI})
    k.add(new THREE.TorusGeometry(7, 0.12, 8, 48), '#c08a3a', 0, 0.06, -2, {rx: PI / 2})
    k.add(new THREE.TorusGeometry(4.95, 0.08, 8, 48), '#c08a3a', 0, 4.95, -2, {rx: PI / 2})
    const coral: Col[] = ['#ff7a8a', '#ff9a4a', '#f2c94a', '#b86ad8', '#ff5a7a']
    for (let i = 0; i < 40; i++) {
      const a = k.rand() * PI * 2
      const r = 7.6 + k.rand() * 9
      const x = Math.sin(a) * r
      const z = -2 - Math.abs(Math.cos(a)) * r
      const c = coral[i % coral.length]
      if (i % 3 === 0) for (let n = 0; n < 4; n++) k.cone(0.12, 0.6 + k.rand() * 0.9, c, x + (k.rand() - 0.5) * 0.5, 0.4, z + (k.rand() - 0.5) * 0.5, {seg: 6, rz: (k.rand() - 0.5) * 0.5})
      else if (i % 3 === 1) k.ball(0.3 + k.rand() * 0.5, c, x, 0.2, z)
      else rock(k, x, 0.2, z, 0.4 + k.rand() * 0.6, '#7a8a8a')
    }
    for (let i = 0; i < 18; i++) {
      const a = k.rand() * PI * 2
      const kelp = k.rbox(0.12, 3 + k.rand() * 3, 0.03, i % 2 ? '#2f8a5a' : '#4aa86a', Math.sin(a) * (8 + k.rand() * 4), 2, -2 - Math.abs(Math.cos(a)) * (8 + k.rand() * 4))
      k.tick(time => (kelp.rotation.z = Math.sin(time * 0.8 + i) * 0.12))
    }
    const school = new THREE.Group()
    school.position.set(0, 3.4, -2)
    k.root.add(school)
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * PI * 2
      k.cone(0.07, 0.3, i % 3 ? '#f2c94a' : '#ff7a4a', Math.cos(a) * (8.5 + (i % 3) * 0.5), (i % 5) * 0.4 - 1, Math.sin(a) * (8.5 + (i % 3) * 0.5), {parent: school, seg: 5, rx: PI / 2, ry: -a})
    }
    k.tick((_, delta) => (school.rotation.y += delta * 0.12))
    for (let i = 0; i < 5; i++) k.shaft(-3 + i * 1.6, 9, -3 - (i % 2) * 2, 1.6, 9, '#bff3ff', 0.06, {rz: 0.12})
    plant(k, -3.4, -3.6, 1.6, '#3fb890', '#c08a3a')
    plant(k, 3.4, -3.6, 1.6, '#3fb890', '#c08a3a')
    k.particles(140, '#dff8ff', 0.05, [0, 4, -4], [22, 9, 18], [0, 0.35, 0], {sway: 0.2, opacity: 0.7})
  },
}
