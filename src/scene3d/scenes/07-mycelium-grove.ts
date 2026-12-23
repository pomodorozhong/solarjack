import * as THREE from 'three'
import type {Col, SceneDef} from '../kit.ts'
import {PI, base, ground, mushroom} from './props.ts'

export const myceliumGrove: SceneDef = {
  ...base,
  name: 'Mycelium Grove',
  mood: 'A night forest of giant glowing mushrooms. Dreamy, strange, alive.',
  sky: ['#0a0920', '#1d1244', '#15283c'],
  fog: ['#171238', 0.042],
  hemi: ['#6a58c8', '#103232', 0.9],
  key: {color: '#93dcff', power: 2, pos: [-3, 8, -2]},
  bloom: [1.0, 0.9, 0.7],
  floor: 0.16,
  outline: ['#06041a', 0.012],
  table: {shape: 'round', felt: '#2a2450', rim: '#d8cfe8', leg: '#8a7ab0', line: '#7ff5d0'},
  dealer: {head: 'mask', hat: 'hood', skin: '#d8cfe8', cloth: '#3a2a6a', accent: '#7ff5d0', hair: '#111', eye: '#7ff5d0'},
  cardBack: '#5a3fa8',
  build: k => {
    ground(k, '#14262a')
    const caps: [Col, Col][] = [['#3a8a9a', '#5ff5e0'], ['#8a3a9a', '#ff7af0'], ['#5a4ab8', '#9a9aff'], ['#2a7a6a', '#8affc0']]
    const spots: [number, number, number][] = [[-3.2, -3.4, 3.4], [2.8, -4.4, 4.4], [-1, -7, 5.6], [5.4, -2.4, 2.6], [-6, -1.6, 2.2], [0.6, -11, 7], [-7.5, -8, 6], [8, -8, 5.2]]
    spots.forEach(([x, z, h], i) => {
      const [cap, light] = caps[i % caps.length]
      mushroom(k, x, z, h, '#d8d0c0', cap, light)
      if (i < 5) k.point(light, 5 + h, x, h * 0.75, z, 9)
    })
    for (let i = 0; i < 26; i++) {
      const [cap, light] = caps[i % caps.length]
      mushroom(k, (k.rand() - 0.5) * 14, -2 - k.rand() * 8, 0.2 + k.rand() * 0.5, '#d8d0c0', cap, i % 3 ? null : light)
    }
    for (let i = 0; i < 8; i++) {
      const x = (i % 2 ? 1 : -1) * (7 + k.rand() * 8)
      k.cyl(0.7, 1, 18, '#1a1630', x, 9, -8 - k.rand() * 14, {seg: 9, outline: false})
    }
    for (let i = 0; i < 16; i++) {
      k.add(new THREE.PlaneGeometry(0.03, 3 + k.rand() * 4), k.glow(i % 2 ? '#5ff5e0' : '#ff7af0', 1.6), (k.rand() - 0.5) * 10, 0.015, -3 - k.rand() * 7, {rx: -PI / 2, rz: k.rand() * PI, outline: false, cast: false})
    }
    k.particles(200, '#9ff5e6', 0.05, [0, 2, -4], [16, 5, 14], [0, 0.12, 0], {sway: 0.25, add: true})
    k.particles(80, '#ff9af0', 0.04, [0, 2, -4], [16, 5, 14], [0, 0.08, 0], {sway: 0.3, add: true})
  },
}
